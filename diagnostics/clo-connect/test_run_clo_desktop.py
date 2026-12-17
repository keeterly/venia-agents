import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

from run_clo_desktop import compare_dxf_exports, run_desktop
from test_clo_diagnostic import glb_fixture


class DesktopTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.source = self.folder / "scratch.zprj"
        self.source.write_bytes(b"test source")
        self.current = str(self.source)
        self.dirty = False
        self.schematic = False
        self.dxf_bounds = []
        self.avatars = [True, False, True]
        self.views = {}
        self.modules = {
            "utility_api": SimpleNamespace(
                IsShowAvatar=lambda i: self.avatars[i],
                SetShowHideAvatar=lambda shown, i: self.avatars.__setitem__(i, shown),
                GetProjectFilePath=lambda: self.current,
                CheckZPRJForUnsavedChanges=lambda: self.dirty,
                GetSchematicRender=lambda: self.schematic,
                SetSchematicRender=lambda enabled: setattr(self, "schematic", enabled),
                GetMajorVersion=lambda: 2026,
                GetMinorVersion=lambda: 2,
                GetPatchVersion=lambda: 202,
                GetTrimStyleListWithIndex=lambda: '[{"index":0,"name":"Button"}]',
            ),
            "pattern_api": SimpleNamespace(
                GetPatternPieceArea=lambda i: 1200.0,
                GetPatternCount=lambda: 1,
                GetPatternPieceName=lambda index: "Front",
                GetPatternOutlinePoints=lambda index: [[0.0, 0.0], [10.0, 0.0]],
                GetPatternPieceFabricIndex=lambda index: 0,
                GetGradingSizeNameList=lambda: ["S", "M", "L"],
            ),
            "fabric_api": SimpleNamespace(
                ExportZFab=lambda path, color, index: self.write(path, b"material"),
                GetFabricWidth=lambda color, i: 1450,
                GetFabricCount=lambda current_colorway: int(current_colorway),
                GetFabricName=lambda index: "Shell",
            ),
            "export_api": SimpleNamespace(
                GetAvatarCount=lambda: len(self.avatars),
                GetColorwayNameList=lambda: ["Ivory", "Black"],
                GetCurrentColorwayIndex=lambda: 1,
                ExportTurntableImages=self.turntable,
                ExportPOM=lambda include_3d, path: self.write(path, b"Length,100") if include_3d else "",
                ExportDXF=self.export_dxf,
                ExportGLB=self.export_glb,
                ExportThumbnail3D=lambda path: self.write(
                    path, b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
                ),
            ),
            "ApiTypes": SimpleNamespace(
                ExportDxfOption=lambda: SimpleNamespace(m_ExportBBType=1),
                ImportExportOption=SimpleNamespace,
            ),
        }

    def write(self, path, data):
        Path(path).write_bytes(data)
        return path

    def turntable(self, path, count, width, height, start):
        self.assertTrue(self.schematic)
        self.views[Path(path).parent.name] = self.avatars.copy()
        self.assertEqual((count, width, height, start), (4, 1600, 1600, 0))
        marker = b"visible" if any(self.avatars) else b"hidden"
        return [self.write(str(Path(path).with_name(f"view{i}.png")),
                           b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + marker) for i in range(count)]

    def export_dxf(self, path, options):
        self.assertEqual(options.m_ExportDXFFormatType, 1)
        self.assertTrue(options.m_bMetric)
        self.assertFalse(options.m_bExportWithoutGrading)
        self.assertFalse(options.m_bExportWithoutBaselines)
        self.assertFalse(options.m_bOptimizeCurvePoints)
        self.assertFalse(options.m_bCheckedConvertCtoS)
        self.dxf_bounds.append(options.m_ExportBBType)
        return self.write(path, b"0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n")

    def export_glb(self, path, options):
        self.assertTrue(options.bExportGarment)
        self.assertFalse(options.bExportAvatar)
        return [self.write(path, glb_fixture())]

    def run_probe(self):
        path = run_desktop(self.folder / "reports", self.modules.__getitem__)
        report = json.loads(path.read_text())
        return path.parent, report, {r["capability"]: r["status"] for r in report["results"]}

    def test_collects_inventory_and_exports(self):
        folder, report, statuses = self.run_probe()
        self.assertEqual(report["host_build"], "2026.2.202")
        self.assertTrue(report["desktop_probe"]["source_unchanged_on_disk"])
        self.assertTrue(report["desktop_probe"]["active_project_matches_source"])
        self.assertEqual(report["status_counts"]["captured"], 14)
        self.assertEqual(len(list((folder / "exports/schematic").glob("*.png"))), 4)
        self.assertFalse(self.schematic)
        self.assertTrue(report["desktop_probe"]["schematic"]["restored"])
        self.assertEqual(json.loads((folder / "extracted/colorways.json").read_text())["current"], 1)
        self.assertEqual(json.loads((folder / "extracted/fabrics.json").read_text())["fabrics"][0]["width_mm"], 1450)
        self.assertEqual(self.views["schematic"], [True, False, True])
        self.assertEqual(self.views["schematic_garment"], [False, False, False])
        self.assertEqual(self.avatars, [True, False, True])
        self.assertEqual(self.dxf_bounds, [2])
        self.assertEqual(report["desktop_probe"]["native_project"], "saved_file_copy")
        self.assertEqual((folder / "exports/project/fixture.zprj").read_bytes(), self.source.read_bytes())
        self.assertEqual(self.current, str(self.source))
        self.assertEqual(statuses["nesting"], "not_run")
        pattern = json.loads((folder / "extracted/patterns.json").read_text())
        self.assertEqual(pattern["outline_endpoints_mm"]["status"], "captured")
        self.assertEqual(self.source.read_bytes(), b"test source")

    def test_schematic_failure_still_restores_and_captures_regular_thumbnail(self):
        def fail(*args):
            raise RuntimeError("export error")
        self.modules["export_api"].ExportTurntableImages = fail
        _, report, statuses = self.run_probe()
        self.assertFalse(self.schematic)
        self.assertTrue(report["desktop_probe"]["schematic"]["restored"])
        self.assertEqual(statuses["schematic"], "failed")
        self.assertEqual(statuses["thumbnail"], "captured")

    def test_avatar_state_restored_on_render_failure(self):
        original = self.avatars.copy()
        def fail(path, *args):
            if "schematic_garment" in path:
                raise RuntimeError("capture aborted")
            return self.turntable(path, *args)
        self.modules["export_api"].ExportTurntableImages = fail
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["schematic"], "captured")
        self.assertEqual(statuses["schematic_garment"], "failed")
        self.assertTrue(report["desktop_probe"]["schematic_garment"]["avatars_restored"])
        self.assertEqual(self.avatars, original)
        self.assertFalse(self.schematic)

    def test_missing_visibility_api_does_not_mislabel_images(self):
        del self.modules["utility_api"].IsShowAvatar
        _, _, statuses = self.run_probe()
        self.assertEqual(statuses["schematic_garment"], "failed")
        self.assertEqual(statuses["schematic"], "captured")
        self.assertNotIn("schematic_garment", self.views)

    def test_leaves_already_enabled_schematic_on(self):
        self.schematic = True
        _, _, statuses = self.run_probe()
        self.assertEqual(statuses["schematic"], "captured")
        self.assertTrue(self.schematic)

    def test_unknown_schematic_state_never_toggles_or_labels_an_image(self):
        del self.modules["utility_api"].GetSchematicRender
        _, _, statuses = self.run_probe()
        self.assertFalse(self.schematic)
        self.assertEqual(statuses["schematic"], "failed")
        self.assertEqual(statuses["thumbnail"], "captured")

    def test_missing_outline_method_preserves_piece_inventory(self):
        del self.modules["pattern_api"].GetPatternOutlinePoints
        folder, _, statuses = self.run_probe()
        self.assertEqual(statuses["patterns"], "captured")
        pattern = json.loads((folder / "extracted/patterns.json").read_text())
        self.assertEqual(pattern["outline_endpoints_mm"]["status"], "failed")

    def test_project_switch_during_dxf_blocks_native_copy(self):
        def switch_project(path, options):
            self.current = self.write(self.folder / "other.zprj", b"another project")
            return self.export_dxf(path, options)

        self.modules["export_api"].ExportDXF = switch_project
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["project"], "failed")
        self.assertEqual(statuses["dxf"], "captured")
        self.assertEqual(statuses["glb"], "failed")
        self.assertFalse(report["desktop_probe"]["active_project_matches_source"])

    def test_other_export_forms_are_tried_and_reasons_kept(self):
        # Build 1047: the first real CLO run sent no DXF, 3D model, fabric
        # files or measurements. Other documented forms are tried, a file CLO
        # wrote counts even when its answer differs, and the reason is kept.
        del self.modules["export_api"].ExportGLB
        self.modules["export_api"].ExportGLTF = lambda path, options, binary: [self.write(path, glb_fixture())] if binary else []
        self.modules["export_api"].ExportPOM = lambda path: self.write(path, b"Length,100") and True
        self.modules["fabric_api"].ExportZFab = lambda path, index: self.write(path, b"material") and ""

        def no_dxf(path, options=None):
            raise RuntimeError("DXF export is not available in this licence")
        self.modules["export_api"].ExportDXF = no_dxf
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["glb"], "captured")
        self.assertEqual(statuses["pom"], "captured")
        self.assertEqual(statuses["digital_fabric"], "captured")
        self.assertEqual(statuses["dxf"], "failed")
        detail = next(r["detail"] for r in report["results"] if r["capability"] == "dxf")
        self.assertIn("not available in this licence", detail)

    def test_rejects_reported_path_outside_export_folder(self):
        self.modules["export_api"].ExportDXF = lambda path, options: str(self.source)
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["project"], "captured")
        self.assertEqual(statuses["dxf"], "failed")
        self.assertTrue(report["desktop_probe"]["source_unchanged_on_disk"])

    def test_refuses_unsaved_project_before_export(self):
        self.dirty = True
        with self.assertRaisesRegex(ValueError, "Save your changes in CLO"):
            self.run_probe()
        self.assertFalse(self.dxf_bounds)

    def test_refuses_when_save_state_cannot_be_verified(self):
        del self.modules["utility_api"].CheckZPRJForUnsavedChanges
        with self.assertRaisesRegex(RuntimeError, "save state"):
            self.run_probe()
        self.assertFalse(self.dxf_bounds)

    def test_saved_project_changed_during_export_is_not_packaged(self):
        def overwrite_project(path, options):
            self.source.write_bytes(b"changed source")
            return self.export_dxf(path, options)

        self.modules["export_api"].ExportDXF = overwrite_project
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["project"], "failed")
        self.assertFalse(report["desktop_probe"]["source_unchanged_on_disk"])

    def test_dxf_comparison_runs_both_modes_against_the_same_project(self):
        compare_dxf_exports(self.folder, self.modules.__getitem__)
        self.assertEqual(self.dxf_bounds, [1, 2])
        self.assertEqual(self.current, str(self.source))
        for name in ("one-box", "box-per-pattern"):
            self.assertTrue((self.folder / name / (name + ".dxf")).is_file())
        comparison = json.loads((self.folder / "comparison.json").read_text())
        self.assertEqual(comparison, {
            "default_bounding_box_mode": 1, "modes": {"one-box": 1, "box-per-pattern": 2},
        })

    def test_requires_saved_zprj(self):
        self.current = "NULL"
        with self.assertRaisesRegex(ValueError, "saved ZPRJ"):
            self.run_probe()
