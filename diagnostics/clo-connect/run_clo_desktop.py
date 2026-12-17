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
        raise ValueError("Open a saved ZPRJ project in CLO first.")
    source = Path(raw_path).resolve()
    if source.suffix.lower() != ".zprj" or not source.is_file():
        raise ValueError("Open a saved ZPRJ project in CLO first.")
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


def short_reason(exc):
    text = " ".join(str(exc).split())
    return (type(exc).__name__ + (": " + text if text else ""))[:110]


def exported(directory, suffix, attempts, target):
    """Build 1047: CLO builds differ in how these exports take arguments and
    in what they return. Try each documented form in turn, and accept the
    file once CLO has written it into this export's own folder."""
    reasons = []
    for attempt in attempts:
        try:
            result = attempt()
        except Exception as exc:
            reasons.append(short_reason(exc))
            continue
        try:
            checked_output(directory, result, suffix)
            return
        except Exception as exc:  # a bool or None answer is a TypeError here
            if target.is_file() and target.stat().st_size > 0:
                return
            reasons.append(short_reason(exc))
    # A failed try can leave an empty file behind; it must not be packaged.
    if target.is_file() and not target.stat().st_size:
        target.unlink()
    raise RuntimeError("; ".join(dict.fromkeys(reasons)) or "CLO wrote no " + suffix + " file")


def dxf_options(load_module, bounding_box=DXF_BOUNDS_PER_PATTERN):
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
    return options


def export_clo_dxf(path, load_module, bounding_box=DXF_BOUNDS_PER_PATTERN):
    result = load_module("export_api").ExportDXF(str(path), dxf_options(load_module, bounding_box))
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

    def optional_number(method, *args):
        try:
            number = method(*args)
            if isinstance(number, (int, float)) and 0 < number < float("inf"):
                return number
        except Exception:
            pass
        return None  # Preserve the inventory when a measurement is unavailable.

    def read_patterns():
        pattern = load_module("pattern_api")
        pieces = [
            {"index": index, "name": pattern.GetPatternPieceName(index),
             "area_mm2": optional_number(getattr(pattern, "GetPatternPieceArea", None), index)}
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
        try:
            current = load_module("export_api").GetCurrentColorwayIndex()
        except Exception:
            current = None
        width = getattr(fabric, "GetFabricWidth", None)
        return {"scope": "current colorway", "fabrics": [
            {"index": index, "name": fabric.GetFabricName(index),
             "width_mm": optional_number(width, current, index) if current is not None else None}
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
        api, target = load_module("export_api"), directory / "fixture.dxf"
        path = str(target)
        # Build 1047: if this CLO refuses the ASTM settings, take its own defaults.
        exported(directory, ".dxf", [lambda: api.ExportDXF(path, dxf_options(load_module)),
                                     lambda: api.ExportDXF(path)], target)

    def export_glb(directory):
        require_source_project()
        api, target = load_module("export_api"), directory / "fixture.glb"
        path = str(target)

        def options():
            value = load_module("ApiTypes").ImportExportOption()
            value.bExportGarment = True
            value.bExportAvatar = False
            value.bSaveInZip = False
            value.scale = 0.001  # Millimeters to meters
            return value
        # Build 1047: builds without ExportGLB write binary glTF (.glb) instead.
        exported(directory, ".glb", [lambda: api.ExportGLB(path, options()),
                                     lambda: api.ExportGLTF(path, options(), True)], target)

    def export_thumbnail(directory):
        require_source_project()
        result = load_module("export_api").ExportThumbnail3D(str(directory / "fixture.png"))
        checked_output(directory, result, ".png")

    def export_pom(directory):
        require_source_project()
        api, target = load_module("export_api"), directory / "measurements.csv"
        path = str(target)
        exported(directory, ".csv", [lambda: api.ExportPOM(True, path), lambda: api.ExportPOM(path)], target)

    def export_fabrics(directory):
        require_source_project()
        fabric = load_module("fabric_api")
        colorway = load_module("export_api").GetCurrentColorwayIndex()
        count = fabric.GetFabricCount(True)
        for index in range(count):
            target = directory / ("fabric-%d.zfab" % index)
            path = str(target)
            exported(directory, ".zfab", [lambda: fabric.ExportZFab(path, colorway, index),
                                          lambda: fabric.ExportZFab(path, index)], target)
        if len(list(directory.glob("*.zfab"))) != count:
            raise ValueError("Fabric file count differs from the current colorway.")

    schematic = {"requested_views": 4, "status": "unavailable"}
    garment_only = {"requested_views": 4, "status": "unavailable", "avatar": "hidden"}

    def export_schematic(directory, settings=schematic):
        require_source_project()
        api = load_module("export_api")
        previous = utility.GetSchematicRender()
        if not isinstance(previous, bool):
            raise RuntimeError("Cannot read the original Schematic Render setting.")
        settings["status"] = "failed"
        try:
            if not previous:
                utility.SetSchematicRender(True)
            if utility.GetSchematicRender() is not True:
                raise RuntimeError("CLO could not enable Schematic Render.")
            result = api.ExportTurntableImages(str(directory / "schematic.png"), 4, 1600, 1600, 0)
            if not result:
                raise ValueError("CLO returned no schematic images.")
            for image in ([result] if isinstance(result, str) else result):
                suffix = Path(image).suffix.lower()
                if suffix not in (".png", ".jpg", ".jpeg"):
                    raise ValueError("Unsupported turntable image format.")
                checked_output(directory, image, suffix)
            if utility.GetSchematicRender() is not True:
                raise RuntimeError("Schematic Render changed during capture.")
            settings["status"] = "captured"
        finally:
            # run_diagnostic records optional failures. Restoration failure must
            # also block the package, even when the image export itself failed.
            settings["restored"] = False
            if not previous or utility.GetSchematicRender() is not previous:
                utility.SetSchematicRender(previous)
            settings["restored"] = utility.GetSchematicRender() is previous

    def export_garment_only(directory):
        require_source_project()
        api = load_module("export_api")
        count = api.GetAvatarCount()
        if type(count) is not int or count < 0:
            raise RuntimeError("Unknown avatar count")
        visible = [utility.IsShowAvatar(i) for i in range(count)]
        if any(type(value) is not bool for value in visible):
            raise RuntimeError("Unknown avatar visibility")
        garment_only["visible_before"] = sum(visible)
        if schematic.get("restored") is False:
            raise RuntimeError("Check the original render setting first")

        def check_hidden():
            if api.GetAvatarCount() != count or any(utility.IsShowAvatar(i) is not False for i in range(count)):
                raise RuntimeError("Could not confirm that all avatars were hidden")

        try:
            for index, shown in enumerate(visible):
                if shown:
                    utility.SetShowHideAvatar(False, index)
            check_hidden()
            export_schematic(directory, garment_only)
            check_hidden()
        finally:
            # Try every avatar even if an earlier restore fails. Never hide a
            # failure inside an optional export that can still be published.
            garment_only["avatars_restored"] = False
            if active_project_is_source() and api.GetAvatarCount() == count:
                restored = True
                for index, shown in enumerate(visible):
                    try:
                        if utility.IsShowAvatar(index) is not shown:
                            utility.SetShowHideAvatar(shown, index)
                        restored &= utility.IsShowAvatar(index) is shown
                    except Exception:
                        restored = False
                garment_only["avatars_restored"] = restored

    readers = {
        "colorways": (API_INDEX + " · GetColorwayNameList, GetCurrentColorwayIndex", lambda: {
            "names": load_module("export_api").GetColorwayNameList(),
            "current": load_module("export_api").GetCurrentColorwayIndex(),
        }),
        "patterns": (API_INDEX + " · GetPatternCount, GetPatternPieceName, GetPatternPieceArea, GetPatternOutlinePoints", read_patterns),
        "grading": (API_INDEX + " · GetGradingSizeNameList", lambda: {
            "size_names": load_module("pattern_api").GetGradingSizeNameList(),
            "limitations": ["Size names only"],
        }),
        "fabrics": (API_INDEX + " · GetFabricCount, GetFabricName, GetFabricWidth", read_fabrics),
        "assignments": (API_INDEX + " · GetPatternPieceFabricIndex", read_assignments),
        "trims": (API_INDEX + " · GetTrimStyleListWithIndex", lambda: {
            "project_trim_styles": json.loads(utility.GetTrimStyleListWithIndex()),
            "limitations": ["Style inventory only"],
        }),
    }
    exporters = {
        "digital_fabric": (API_INDEX + " · ExportZFab", export_fabrics),
        "schematic_garment": (API_INDEX + " · GetAvatarCount, IsShowAvatar, SetShowHideAvatar, ExportTurntableImages", export_garment_only),
        "project": (API_INDEX + " · GetProjectFilePath and CheckZPRJForUnsavedChanges", export_project),
        "dxf": (API_INDEX + " · ExportDXF; " + OPTIONS + " · ExportDxfOption", export_dxf),
        "glb": (API_INDEX + " · ExportGLB; " + OPTIONS + " · ImportExportOption", export_glb),
        "pom": (API_INDEX + " · ExportPOM", export_pom),
        "schematic": (API_INDEX + " · GetSchematicRender, SetSchematicRender, ExportTurntableImages", export_schematic),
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
        "schematic": schematic,
        "schematic_garment": garment_only,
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
