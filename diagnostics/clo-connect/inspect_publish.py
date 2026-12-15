"""Inspect a diagnostic package against the proposed coreOS publish contract locally."""
import argparse
import json
from pathlib import Path
from uuid import UUID

from clo_diagnostic import EXPORTS, READS
from verify_fixture import evidence_file, read_json, verify_file


RELATION_TYPES = ("fabric", "trim", "block", "pattern")
NATIVE_EXPORTS = {"project", "garment", "digital_fabric"}
CAPABILITIES = (*READS, *EXPORTS)


def canonical_id(value):
    if not isinstance(value, str):
        return False
    try:
        identifier = UUID(value)
        return str(identifier) == value and identifier.int != 0
    except ValueError:
        return False


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def catalog_revisions(catalog, workspace):
    if not isinstance(catalog, dict) or catalog.get("schema") != 1:
        raise ValueError("unsupported catalog snapshot schema")
    if catalog.get("workspace_id") != workspace:
        raise ValueError("catalog snapshot belongs to a different workspace")
    records = catalog.get("revisions")
    if not isinstance(records, list):
        raise ValueError("catalog snapshot revisions must be a list")
    revisions = {}
    asset_kinds = {}
    for record in records:
        if (not isinstance(record, dict) or record.get("kind") not in RELATION_TYPES
                or not canonical_id(record.get("asset_id"))
                or not canonical_id(record.get("revision_id"))):
            raise ValueError("invalid catalog revision record")
        revision = record["revision_id"]
        asset = record["asset_id"]
        kind = record["kind"]
        if revision in revisions:
            raise ValueError("duplicate revision in catalog snapshot")
        if asset_kinds.setdefault(asset, kind) != kind:
            raise ValueError("asset kind changes between catalog revisions")
        revisions[revision] = (asset, kind)
    return revisions


def inspect_associations(intent, catalog, findings):
    entries = intent["associations"]
    if not isinstance(entries, list):
        raise ValueError("intent associations must be a list")
    references = None if catalog is None else catalog_revisions(catalog, intent["workspace_id"])
    seen = set()
    resolved = []
    if not entries:
        findings.append({
            "severity": "review", "code": "NO_ASSOCIATIONS_DECLARED",
            "message": "Confirm which library assets were used before publishing.",
        })
    for entry in entries:
        if (not isinstance(entry, dict) or entry.get("kind") not in RELATION_TYPES
                or not nonempty(entry.get("subject"))):
            raise ValueError("association needs a supported kind and a project-local subject")
        kind, subject = entry["kind"], entry["subject"]
        if (kind, subject) in seen:
            raise ValueError("duplicate association for " + kind + " " + subject)
        seen.add((kind, subject))
        asset, revision = entry.get("asset_id"), entry.get("revision_id")
        reason = entry.get("unresolved_reason")
        base = {"kind": kind, "subject": subject}
        if reason is not None:
            if not nonempty(reason) or asset is not None or revision is not None:
                raise ValueError("unresolved association needs a reason and no canonical IDs: " + subject)
            resolved.append({**base, "status": "unresolved", "reason": reason})
            findings.append({
                "severity": "blocking", "code": "UNRESOLVED_ASSOCIATION", "subject": subject,
                "message": reason,
            })
            continue
        if not canonical_id(asset) or not canonical_id(revision):
            raise ValueError("association must identify the exact asset and revision: " + subject)
        base.update(asset_id=asset, revision_id=revision)
        if references is None:
            resolved.append({**base, "status": "unchecked"})
            findings.append({
                "severity": "blocking", "code": "CATALOG_SNAPSHOT_MISSING", "subject": subject,
                "message": "The asset/revision pair has no workspace catalog evidence.",
            })
        elif references.get(revision) != (asset, kind):
            resolved.append({**base, "status": "unmatched"})
            findings.append({
                "severity": "blocking", "code": "CATALOG_REVISION_MISMATCH", "subject": subject,
                "message": "The supplied workspace snapshot does not contain this asset, kind and revision together.",
            })
        else:
            resolved.append({**base, "status": "matched_snapshot"})
    return resolved


def inspect_artifacts(root, entries, findings):
    files = []
    paths = set()
    for entry in entries:
        capability = entry["capability"]
        if entry.get("status") != "captured":
            continue
        if capability in READS:
            inputs = [entry]
            provenance = "scripted_read"
        else:
            inputs = entry.get("files")
            provenance = entry.get("provenance")
            if provenance not in ("manual_file_copy", "scripted") or not isinstance(inputs, list) or not inputs:
                raise ValueError("captured export needs files and provenance: " + capability)
        for item in inputs:
            if not isinstance(item, dict) or not nonempty(item.get("path")):
                raise ValueError("captured evidence has no file path: " + capability)
            relative = item["path"]
            if relative in paths:
                raise ValueError("duplicate evidence path: " + relative)
            paths.add(relative)
            try:
                in_expected_location = (
                    relative == f"extracted/{capability}.json" if capability in READS
                    else relative.startswith(f"exports/{capability}/")
                )
                if not in_expected_location:
                    raise ValueError("file is outside its capability's evidence location")
                if type(item.get("bytes")) is not int or item["bytes"] <= 0:
                    raise ValueError("missing or invalid captured file length")
                path = evidence_file(root, relative)
                checksum = verify_file(path, item)
            except (OSError, ValueError) as exc:
                findings.append({
                    "severity": "blocking", "code": "EVIDENCE_INVALID", "subject": relative,
                    "message": str(exc),
                })
                continue
            if capability in READS:
                role = "diagnostic_evidence"
            elif path.suffix.lower() not in EXPORTS[capability]:
                role = "companion"
            elif capability in NATIVE_EXPORTS:
                role = "native_original"
            elif capability in ("thumbnail", "schematic", "schematic_garment"):
                role = "preview"
            else:
                role = "derived"
            files.append({
                "capability": capability, "path": relative, "role": role,
                "bytes": item["bytes"], "sha256": checksum, "provenance": provenance,
            })
    projects = [file for file in files if file["role"] == "native_original"
                and file["capability"] == "project"]
    if len(projects) != 1:
        findings.append({
            "severity": "blocking", "code": "NATIVE_PROJECT_REQUIRED",
            "message": "Exactly one verified native project (.zprj) is required.",
        })
    return files


def inspect_publish(package, intent, catalog=None):
    if (not isinstance(intent, dict) or intent.get("schema") != 1
            or not all(nonempty(intent.get(key)) for key in ("workspace_id", "product_id", "project_key"))
            or "base_revision_id" not in intent or "associations" not in intent
            or (intent["base_revision_id"] is not None and not canonical_id(intent["base_revision_id"]))):
        raise ValueError("intent needs schema 1, workspace_id, product_id, project_key, base_revision_id and associations")
    root = Path(package)
    report = read_json(evidence_file(root, "report.json"))
    if not isinstance(report, dict) or report.get("schema") != 1 or not isinstance(report.get("results"), list):
        raise ValueError("unsupported diagnostic report schema")
    entries = report["results"]
    captured = {}
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError("invalid capability in diagnostic report")
        capability = entry.get("capability")
        if (not isinstance(capability, str) or capability not in CAPABILITIES
                or capability in captured):
            raise ValueError("unknown or repeated capability in diagnostic report")
        if entry.get("kind") != ("read" if capability in READS else "export"):
            raise ValueError("unexpected report kind for " + capability)
        state = entry.get("status")
        if state not in ("captured", "not_run", "no_evidence", "failed"):
            raise ValueError("unexpected report status for " + capability)
        captured[capability] = state

    findings = []
    files = inspect_artifacts(root, entries, findings)
    associations = inspect_associations(intent, catalog, findings)
    status = "blocked" if any(finding["severity"] == "blocking" for finding in findings) else "local_checks_passed"
    verified = {file["capability"] for file in files}
    gaps = []
    for capability in CAPABILITIES:
        if capability not in verified:
            state = captured.get(capability, "not_run")
            gaps.append({"capability": capability, "status": "invalid" if state == "captured" else state})
    return {
        "schema": 1,
        "status": status,
        "workspace_id": intent["workspace_id"],
        "product_id": intent["product_id"],
        "project_key": intent["project_key"],
        "base_revision_id": intent["base_revision_id"],
        "capture": {key: report.get(key) for key in ("runtime", "host_build", "fixture")},
        "files": files,
        "associations": associations,
        "capture_gaps": gaps,
        "findings": findings,
        "interpretation": "Local checks cover package integrity and supplied catalog references. Production authorization, product state, and fixture fidelity require separate verification.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, help="directory containing report.json")
    parser.add_argument("intent", type=Path)
    parser.add_argument("--catalog", type=Path, help="local snapshot of exact canonical revisions")
    args = parser.parse_args()
    try:
        catalog = read_json(args.catalog) if args.catalog else None
        result = inspect_publish(args.package, read_json(args.intent), catalog)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False))
    return int(result["status"] == "blocked")


if __name__ == "__main__":
    raise SystemExit(main())
