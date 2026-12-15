"""Phase 0 probes for CLO's embedded Python runner, using the vendor API index."""

import importlib
import json
from pathlib import Path
import shutil

from clo_diagnostic import inspect_file, run_diagnostic, write_json


TARGET_BUILD = "2026.2.202"
API_INDEX = "https://developer.clo3d.com/list.html"
OPTIONS = "https://developer.clo3d.com/optiontype.html"
HOST_MODULES = ("utility_api", "pattern_api", "fabric_api", "export_api", "ApiTypes")
DXF_BOUNDS_PER_PATTERN = 2


def saved_project(utility):
    raw_path = utility.GetProjectFilePath()
    if not raw_path or raw_path == "NULL":
        raise ValueError("Open a saved, disposable ZPRJ project before running the diagnostic.")
    source = Path(raw_path).resolve()
    if source.suffix.lower() != ".zprj" or not source.is_file():
        raise ValueError("Open a saved, disposable ZPRJ project before running the diagnostic.")
    check = getattr(utility, "CheckZPRJForUnsavedChanges", None)
    if not callable(check):
        raise RuntimeError("CLO cannot verify the project's save state on this build.")
    if check():
        raise ValueError("Save your changes in CLO before preparing the package.")
    return source


def checked_output(directory, reported, suffix):
    """Check the SDK's returned paths before the collector packages the files."""
    outputs = [reported] if isinstance(reported, str) else reported
    if not outputs:
        raise ValueError("CLO returned no output paths")
    primary_found = False
    for output in outputs:
        path = Path(output)
        if not path.is_absolute():
            path = directory / path
        if directory.resolve() not in path.resolve().parents or not path.is_file():
            raise ValueError("CLO returned an output missing from the export directory")
        primary_found |= path.suffix.lower() == suffix
    if not primary_found:
        raise ValueError("CLO did not return a " + suffix + " file")


def export_clo_dxf(path, load_module, bounding_box=DXF_BOUNDS_PER_PATTERN):
    options = load_module("ApiTypes").ExportDxfOption()
    options.m_ExportDXFFormatType = 1  # ASTM
    options.m_ExportBBType = bounding_box
    options.m_bMetric = True
    options.m_fScale = 1.0
    options.m_RotateAngle = 0.0
    options.m_bExportWithoutGrading = False
    options.m_bExportWithoutBaselines = False
    options.m_bExportSelectedPatterns = False
    options.m_bOptimizeCurvePoints = False
    options.m_bCheckedConvertCtoS = False
    result = load_module("export_api").ExportDXF(str(path), options)
    checked_output(path.parent, result, ".dxf")


def compare_dxf_exports(directory, load_module=importlib.import_module):
    """Write two local exports with identical settings except for the bounding box."""
    utility = load_module("utility_api")
    source = saved_project(utility)
    modes = {"one-box": 1, "box-per-pattern": DXF_BOUNDS_PER_PATTERN}
    default_mode = getattr(load_module("ApiTypes").ExportDxfOption(), "m_ExportBBType", None)
    for name, mode in modes.items():
        target = directory / name
        target.mkdir(parents=True)
        export_clo_dxf(target / (name + ".dxf"), load_module, mode)
        if saved_project(utility) != source:
            raise RuntimeError("CLO switched projects while comparing DXFs.")
    write_json(directory / "comparison.json", {"default_bounding_box_mode": default_mode, "modes": modes})


def run_desktop(output_dir, load_module=importlib.import_module):
    utility = load_module("utility_api")
    source = saved_project(utility)
    before = inspect_file(source)
    host_build = ".".join(str(value) for value in (
        utility.GetMajorVersion(), utility.GetMinorVersion(), utility.GetPatchVersion(),
    ))

    def active_project_is_source():
        current = utility.GetProjectFilePath()
        return bool(current and current != "NULL" and Path(current).resolve() == source)

    def require_source_project():
        if not active_project_is_source():
            raise RuntimeError("CLO switched the active project during the diagnostic")

    def read_patterns():
        pattern = load_module("pattern_api")
        pieces = [
            {"index": index, "name": pattern.GetPatternPieceName(index)}
            for index in range(pattern.GetPatternCount())
        ]
        try:
            # CLO documents these indices in real-pattern order. The inventory
            # and outline ordering must be compared on the same known fixture.
            outlines = []
            for index in range(len(pieces)):
                points = pattern.GetPatternOutlinePoints(index)
                if points:
                    outlines.append({"real_pattern_index": index, "points": points})
            outline_evidence = {"status": "captured" if outlines else "empty",
                                "outlines": outlines}
        except Exception as exc:
            outline_evidence = {"status": "failed", "error": type(exc).__name__,
                                "detail": str(exc)}
        return {
            "pieces": pieces,
            "outline_endpoints_mm": outline_evidence,
            "outline_coordinate_frame": "Pattern bounding box top-left, Y down",
            "limitations": ["Outline endpoints exclude curve controls",
                            "Confirm real-pattern index mapping against the fixture"],
        }

    def read_fabrics():
        fabric = load_module("fabric_api")
        return {"scope": "current colorway", "fabrics": [
            {"index": index, "name": fabric.GetFabricName(index)}
            for index in range(fabric.GetFabricCount(True))
        ]}

    def read_assignments():
        pattern = load_module("pattern_api")
        return {"pattern_to_fabric_indices": [
            {"pattern_index": index, "fabric_index": pattern.GetPatternPieceFabricIndex(index)}
            for index in range(pattern.GetPatternCount())
        ]}

    def export_project(directory):
        if saved_project(utility) != source:
            raise RuntimeError("CLO switched the active project during the diagnostic.")
        destination = directory / "fixture.zprj"
        shutil.copyfile(source, destination)
        if inspect_file(destination) != before:
            raise RuntimeError("The saved project changed during collection. Prepare the package again.")

    def export_dxf(directory):
        require_source_project()
        export_clo_dxf(directory / "fixture.dxf", load_module)

    def export_glb(directory):
        require_source_project()
        options = load_module("ApiTypes").ImportExportOption()
        options.bExportGarment = True
        options.bExportAvatar = False
        options.bSaveInZip = False
        options.scale = 0.001  # Millimeters to meters
        result = load_module("export_api").ExportGLB(str(directory / "fixture.glb"), options)
        checked_output(directory, result, ".glb")

    def export_thumbnail(directory):
        require_source_project()
        result = load_module("export_api").ExportThumbnail3D(str(directory / "fixture.png"))
        checked_output(directory, result, ".png")

    readers = {
        "patterns": (API_INDEX + " · GetPatternCount, GetPatternPieceName, GetPatternOutlinePoints", read_patterns),
        "grading": (API_INDEX + " · GetGradingSizeNameList", lambda: {
            "size_names": load_module("pattern_api").GetGradingSizeNameList(),
            "limitations": ["Size names only"],
        }),
        "fabrics": (API_INDEX + " · GetFabricCount, GetFabricName", read_fabrics),
        "assignments": (API_INDEX + " · GetPatternPieceFabricIndex", read_assignments),
        "trims": (API_INDEX + " · GetTrimStyleListWithIndex", lambda: {
            "project_trim_styles": json.loads(utility.GetTrimStyleListWithIndex()),
            "limitations": ["Style inventory only"],
        }),
    }
    exporters = {
        "project": (API_INDEX + " · GetProjectFilePath and CheckZPRJForUnsavedChanges", export_project),
        "dxf": (API_INDEX + " · ExportDXF; " + OPTIONS + " · ExportDxfOption", export_dxf),
        "glb": (API_INDEX + " · ExportGLB; " + OPTIONS + " · ImportExportOption", export_glb),
        "thumbnail": (API_INDEX + " · ExportThumbnail3D", export_thumbnail),
    }
    root = run_diagnostic(
        output_dir, runtime="clo_desktop", host_build=host_build, fixture="desktop-first-run",
        readers=readers, exporters=exporters, module_names=HOST_MODULES,
    )
    report_path = root / "report.json"
    report = json.loads(report_path.read_text(encoding="utf-8"))
    report["desktop_probe"] = {
        "target_build": TARGET_BUILD,
        "source_before": before,
        "native_project": "saved_file_copy",
        "dxf": {"format": "ASTM", "units": "mm", "bounding_box": "per_pattern"},
    }
    try:
        report["desktop_probe"]["source_unchanged_on_disk"] = inspect_file(source) == before
    except (OSError, ValueError):
        report["desktop_probe"]["source_unchanged_on_disk"] = None
    try:
        report["desktop_probe"]["active_project_matches_source"] = active_project_is_source()
    except Exception:
        report["desktop_probe"]["active_project_matches_source"] = None
    write_json(report_path, report)
    return report_path


def run_from_clo():
    print("coreOS CLO diagnostic report:", run_desktop(Path.home() / "coreos-clo-phase0"))


if __name__ == "__main__":
    run_from_clo()
