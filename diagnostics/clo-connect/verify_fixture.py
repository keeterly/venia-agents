"""Compare a local diagnostic package with recorded fixture expectations."""
import argparse
from collections import Counter
from hashlib import sha256
import json
import math
from pathlib import Path
import sys


def read_json(path):
    def reject_nonfinite(value):
        raise ValueError("nonfinite JSON value: " + value)

    def finite_float(value):
        parsed = float(value)
        if not math.isfinite(parsed):
            reject_nonfinite(value)
        return parsed

    return json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_nonfinite,
                      parse_float=finite_float)


def evidence_file(root, relative):
    if not isinstance(relative, str) or not relative:
        raise ValueError("evidence path is missing")
    parts = relative.split("/")
    if any(part in ("", ".", "..") or "\\" in part or ":" in part for part in parts):
        raise ValueError("invalid package-relative evidence path")
    path = root
    for part in parts:
        path = path / part
        if path.is_symlink():
            raise ValueError("symlink in evidence path")
    if not path.is_file():
        raise ValueError("missing evidence file: " + relative)
    return path


def value_at(data, tokens):
    for token in tokens:
        if isinstance(data, dict) and isinstance(token, str):
            data = data[token]
        elif isinstance(data, list) and type(token) is int and token >= 0:
            data = data[token]
        else:
            raise KeyError(token)
    return data


def matches(actual, expected):
    if type(actual) in (int, float) and type(expected) in (int, float):
        return actual == expected
    if type(actual) is not type(expected):
        return False
    if isinstance(expected, list):
        return len(actual) == len(expected) and all(matches(a, b) for a, b in zip(actual, expected))
    if isinstance(expected, dict):
        return actual.keys() == expected.keys() and all(matches(actual[k], expected[k]) for k in expected)
    return actual == expected


def verify_file(path, entry):
    digest = sha256()
    size = 0
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
            size += len(chunk)
    checksum = digest.hexdigest()
    if not size or size != entry.get("bytes") or checksum != entry.get("sha256"):
        raise ValueError("file differs from captured evidence: " + entry["path"])
    return checksum


def check_value(root, entry, check):
    path = evidence_file(root, entry.get("path"))
    if "sha256" in entry or "bytes" in entry:
        verify_file(path, entry)
    try:
        actual = value_at(read_json(path), check["path"])
    except (KeyError, IndexError):
        return {"status": "failed", "detail": "expected field is missing"}
    expected = check["expected"]
    if "abs_tolerance" in check:
        equal = type(actual) in (int, float) and math.isclose(
            actual, expected, rel_tol=0, abs_tol=check["abs_tolerance"]
        )
    else:
        equal = matches(actual, expected)
    result = {"status": "passed" if equal else "failed"}
    if not equal:
        result.update(detail="recorded value differs", expected=expected, actual=actual)
    return result


def check_artifact(root, entry, check):
    provenance = entry.get("provenance")
    if provenance != check["provenance"]:
        return {"status": "blocked", "detail": "requires " + check["provenance"] + " evidence"}
    candidates = [
        artifact for artifact in entry.get("files", [])
        if Path(artifact["path"]).suffix.lower() == check["suffix"]
    ]
    if not candidates:
        return {"status": "failed", "detail": "expected artifact type is missing"}
    verified = [verify_file(evidence_file(root, artifact["path"]), artifact)
                for artifact in candidates]
    if "sha256" in check and check["sha256"] not in verified:
        return {"status": "failed", "detail": "no verified artifact matches the known fixture checksum"}
    return {"status": "passed", "files_checked": len(verified)}


def validate_checks(checks):
    if not isinstance(checks, list) or not checks:
        raise ValueError("expectations need a nonempty list of checks")
    names = set()
    for check in checks:
        if not isinstance(check, dict):
            raise ValueError("each check must be an object")
        name = check.get("name")
        if not isinstance(name, str) or not name.strip() or name in names:
            raise ValueError("checks need unique, nonempty names")
        names.add(name)
        if not isinstance(check.get("capability"), str) or not check["capability"]:
            raise ValueError("each check needs a capability")
        kind = check.get("kind")
        required = {"name", "capability", "kind"}
        if kind == "value":
            required |= {"path", "expected"}
            allowed = required | {"abs_tolerance"}
            path = check.get("path")
            if not isinstance(path, list) or not all(isinstance(token, str)
                    or (type(token) is int and token >= 0) for token in path):
                raise ValueError("value check path must contain object keys or array indices")
            if "abs_tolerance" in check:
                tolerance = check["abs_tolerance"]
                if type(tolerance) not in (int, float) or tolerance < 0 or not math.isfinite(tolerance):
                    raise ValueError("abs_tolerance must be a finite nonnegative number")
                if type(check.get("expected")) not in (int, float):
                    raise ValueError("abs_tolerance requires an expected number")
        elif kind == "artifact":
            required |= {"suffix", "provenance"}
            allowed = required | {"sha256"}
            suffix = check.get("suffix")
            if not isinstance(suffix, str) or not suffix.startswith(".") or not suffix[1:].isalnum() or suffix != suffix.lower():
                raise ValueError("artifact check needs a lowercase file extension")
            if check.get("provenance") not in ("manual_file_copy", "scripted"):
                raise ValueError("artifact check needs manual or scripted provenance")
            if "sha256" in check:
                checksum = check["sha256"]
                if not isinstance(checksum, str) or len(checksum) != 64 or any(c not in "0123456789abcdef" for c in checksum):
                    raise ValueError("artifact sha256 must be a lowercase SHA-256 digest")
        else:
            raise ValueError("unknown check kind")
        if required - check.keys() or check.keys() - allowed:
            raise ValueError("missing or unexpected fields in check: " + name)


def verify_fixture(root, expectations):
    root = Path(root)
    if not isinstance(expectations, dict) or expectations.get("schema") != 1:
        raise ValueError("unsupported expectation schema")
    for key in ("fixture", "runtime"):
        if not isinstance(expectations.get(key), str) or not expectations[key].strip():
            raise ValueError("expectations need a " + key)
    checks = expectations.get("checks")
    validate_checks(checks)
    report = read_json(evidence_file(root, "report.json"))
    if not isinstance(report, dict) or report.get("schema") != 1:
        raise ValueError("unsupported report schema")
    for key in ("fixture", "runtime", "host_build"):
        if key in expectations and report.get(key) != expectations[key]:
            raise ValueError("report " + key + " does not match expectations")
    entries = {}
    if not isinstance(report.get("results"), list):
        raise ValueError("report results must be a list")
    for entry in report["results"]:
        if not isinstance(entry, dict) or not isinstance(entry.get("capability"), str):
            raise ValueError("invalid capability result")
        if entry["capability"] in entries:
            raise ValueError("duplicate capability in report")
        entries[entry["capability"]] = entry

    results = []
    for check in checks:
        entry = entries.get(check["capability"])
        evidence_kind = "read" if check["kind"] == "value" else "export"
        if not entry or entry.get("status") != "captured" or entry.get("kind") != evidence_kind:
            outcome = {"status": "blocked", "detail": "required evidence was not captured"}
        else:
            try:
                evaluate = check_value if check["kind"] == "value" else check_artifact
                outcome = evaluate(root, entry, check)
            except (OSError, ValueError, KeyError, TypeError, OverflowError) as exc:
                outcome = {"status": "failed", "detail": str(exc)}
        results.append({"name": check["name"], "capability": check["capability"], **outcome})
    return {
        "fixture": report["fixture"],
        "runtime": report["runtime"],
        "host_build": report.get("host_build"),
        "status_counts": dict(Counter(item["status"] for item in results)),
        "checks": results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, help="directory that contains report.json")
    parser.add_argument("expectations", type=Path, help="fixture expectations JSON")
    args = parser.parse_args()
    try:
        result = verify_fixture(args.package, read_json(args.expectations))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False))
    return int(any(check["status"] != "passed" for check in result["checks"]))


if __name__ == "__main__":
    sys.exit(main())
