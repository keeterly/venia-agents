"""Local Phase 0 evidence collector. Uses only the Python standard library.

Call run_diagnostic from CLO's supported Python runner with callbacks bound to
the official documentation for the installed build. The CLI packages manual
exports and runs the exact same validation without loading CLO.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import re
import shutil
import struct
import sys
import tempfile


READS = (
    "gui_panel", "library_window", "patterns", "grading", "fabrics", "trims",
    "assignments", "colorways", "measurements", "nesting", "asset_identity",
)
EXPORTS = {
    "garment": {".zpac"},
    "dxf": {".dxf"},
    "glb": {".glb"},
    "digital_fabric": {".zfab", ".jfab"},
    "thumbnail": {".png"},
    "schematic": {".png", ".jpg", ".jpeg"},
    "schematic_garment": {".png", ".jpg", ".jpeg"},
    "pom": {".csv"},
    # Some hosts may change the active project when exporting a native copy.
    "project": {".zprj"},
}


def write_json(path, data):
    encoded = json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False)
    path.write_text(encoded + "\n", encoding="utf-8")


def inspect_file(path):
    """Check the container signature and describe the bytes. Semantics are separate."""
    length = path.stat().st_size
    if not length:
        raise ValueError("empty artifact")
    suffix = path.suffix.lower()
    with path.open("rb") as source:
        header = source.read(4096)
    checks = {
        ".glb": len(header) >= 20 and header[:4] == b"glTF"
        and struct.unpack_from("<II", header, 4) == (2, length)
        and struct.unpack_from("<I", header, 12)[0] <= length - 20
        and header[16:20] == b"JSON",
        ".dxf": header.startswith(b"AutoCAD Binary DXF\r\n\x1a\x00")
        or bool(re.match(rb"^\s*(?:999[^\S\r\n]*\r?\n[^\r\n]*\r?\n\s*)*0\s+SECTION\b", header)),
        ".png": header.startswith(b"\x89PNG\r\n\x1a\n") and header[12:16] == b"IHDR",
    }
    if suffix in checks and not checks[suffix]:
        raise ValueError("invalid " + suffix + " container header")
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return {
        "bytes": length,
        "sha256": digest.hexdigest(),
        "validation": "container_header" if suffix in checks else "bytes_only",
    }


def package_files(folder, root, allowed):
    entries = []
    for path in sorted(folder.rglob("*")):
        if path.is_symlink():
            raise ValueError("symlink in export directory")
        if ".zprj" in allowed and path.name.startswith(".") and path.suffix in {".live", ".lock"}:
            # CLO creates these session files beside a native project export.
            project = path.with_name(path.stem[1:])
            if project.suffix.lower() == ".zprj" and project.is_file():
                continue
        if path.is_file():
            entry = inspect_file(path)
            entry["path"] = path.relative_to(root).as_posix()
            entries.append(entry)
    if not any(Path(entry["path"]).suffix.lower() in allowed for entry in entries):
        raise ValueError("expected at least one file with suffix " + ", ".join(sorted(allowed)))
    return entries


def runtime_inventory(module_names):
    inventory = {}
    for name in sorted(set(module_names)):
        module = sys.modules.get(name)
        inventory[name] = {
            "loaded": module is not None,
            "public_callables": sorted(
                key for key, value in vars(module).items()
                if not key.startswith("_") and callable(value)
            ) if module is not None else [],
        }
    return inventory


def run_diagnostic(output_dir, *, runtime, host_build=None, fixture=None,
                   readers=None, exporters=None, manual_files=None, module_names=()):
    """Collect evidence into a fresh local directory and return its path.

    readers maps a capability to (SDK citation, zero-argument callback).
    Exporter callbacks receive a dedicated, empty destination directory.
    Supply only documented, non-mutating fixture probes for your CLO build.
    A manual_files entry is a list of existing local files for that export key.
    """
    if runtime not in ("clo_desktop", "offline_packager", "synthetic_test"):
        raise ValueError("unknown runtime")
    if runtime == "clo_desktop" and not (host_build and fixture):
        raise ValueError("record the CLO build and fixture identifier")
    readers, exporters, manual_files = readers or {}, exporters or {}, manual_files or {}
    unknown = (set(readers)-set(READS) | set(exporters)-set(EXPORTS)
               | set(manual_files)-set(EXPORTS))
    if unknown:
        raise ValueError("unknown capability: " + ", ".join(sorted(unknown)))
    if set(exporters) & set(manual_files):
        raise ValueError("choose scripted or manual evidence for each export")
    if runtime == "offline_packager" and (readers or exporters):
        raise ValueError("offline packaging accepts existing files only")
    for citation, callback in [*readers.values(), *exporters.values()]:
        if not isinstance(citation, str) or not citation.strip() or not callable(callback):
            raise ValueError("each probe needs an SDK reference and a callback")

    parent = Path(output_dir).expanduser()
    parent.mkdir(parents=True, exist_ok=True)
    root = Path(tempfile.mkdtemp(prefix="clo-evidence-", dir=parent))
    reports = []
    for capability in READS:
        entry = {"capability": capability, "kind": "read", "status": "not_run"}
        if capability in readers:
            citation, callback = readers[capability]
            entry["sdk_reference"] = citation
            try:
                value = callback()
                if value is None or value is False:
                    entry.update(status="no_evidence", detail="callback returned no evidence")
                else:
                    path = root / "extracted" / (capability + ".json")
                    path.parent.mkdir(exist_ok=True)
                    write_json(path, value)
                    entry.update(inspect_file(path), status="captured",
                                 path=path.relative_to(root).as_posix())
            except Exception as exc:
                entry.update(status="failed", detail=type(exc).__name__ + ": " + str(exc))
        reports.append(entry)

    for capability, extensions in EXPORTS.items():
        entry = {"capability": capability, "kind": "export", "status": "not_run"}
        if capability in exporters or capability in manual_files:
            directory = root / "exports" / capability
            directory.mkdir(parents=True)
            try:
                if capability in exporters:
                    citation, callback = exporters[capability]
                    entry.update(sdk_reference=citation, provenance="scripted")
                    if callback(directory) is False:
                        raise ValueError("export callback reported failure")
                else:
                    entry["provenance"] = "manual_file_copy"
                    for filename in manual_files[capability]:
                        source = Path(filename).expanduser()
                        if source.is_symlink() or not source.is_file():
                            raise ValueError("manual export must be a regular file")
                        destination = directory / source.name
                        if destination.exists():
                            raise ValueError("duplicate artifact filename")
                        shutil.copyfile(source, destination)
                entry.update(status="captured", files=package_files(directory, root, extensions))
            except Exception as exc:
                entry.update(status="failed", detail=type(exc).__name__ + ": " + str(exc))
        reports.append(entry)

    report = {
        "schema": 1,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "runtime": runtime,
        "host_build": host_build,
        "fixture": fixture,
        "platform": platform.system(),
        "architecture": platform.machine(),
        "python_version": platform.python_version(),
        "module_inventory": runtime_inventory(module_names),
        "results": reports,
        "status_counts": dict(Counter(item["status"] for item in reports)),
        "interpretation": "Captured means evidence collected. Evaluate its contents against the fixture before accepting support.",
    }
    write_json(root / "report.json", report)
    return root


def main():
    parser = argparse.ArgumentParser(description="Package local CLO diagnostic exports.")
    parser.add_argument("--output", required=True)
    parser.add_argument("--host-build", help="Build that generated the supplied files")
    parser.add_argument("--fixture")
    parser.add_argument("--files", type=Path, help="JSON object of export keys to lists of local paths")
    args = parser.parse_args()
    manual = json.loads(args.files.read_text(encoding="utf-8")) if args.files else {}
    if not isinstance(manual, dict) or not all(
        isinstance(paths, list) and all(isinstance(path, str) for path in paths)
        for paths in manual.values()
    ):
        parser.error("--files must map export keys to lists of paths")
    root = run_diagnostic(args.output, runtime="offline_packager", host_build=args.host_build,
                          fixture=args.fixture, manual_files=manual)
    print(root / "report.json")
    counts = json.loads((root / "report.json").read_text(encoding="utf-8"))["status_counts"]
    return 1 if counts.get("failed") else 0


if __name__ == "__main__":
    sys.exit(main())
