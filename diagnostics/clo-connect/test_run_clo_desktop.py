import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

from run_clo_desktop import run_desktop
from test_clo_diagnostic import glb_fixture


class DesktopTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.source = self.folder / "scratch.zprj"
        self.source.write_bytes(b"test source")
        self.current = str(self.source)
        self.modules = {
            "utility_api": SimpleNamespace(
                GetProjectFilePath=lambda: self.current,
                GetMajorVersion=lambda: 2026,
                GetMinorVersion=lambda: 2,
                GetPatchVersion=lambda: 202,
                GetTrimStyleListWithIndex=lambda: '[{"index":0,"name":"Button"}]',
            ),
            "pattern_api": SimpleNamespace(
                GetPatternCount=lambda: 1,
                GetPatternPieceName=lambda index: "Front",
                GetPatternOutlinePoints=lambda index: [[0.0, 0.0], [10.0, 0.0]],
                GetPatternPieceFabricIndex=lambda index: 0,
                GetGradingSizeNameList=lambda: ["S", "M", "L"],
            ),
            "fabric_api": SimpleNamespace(
                GetFabricCount=lambda current_colorway: int(current_colorway),
                GetFabricName=lambda index: "Shell",
            ),
            "export_api": SimpleNamespace(
                ExportZPrj=lambda path: self.write(path, b"native copy"),
                ExportDXF=self.export_dxf,
                ExportGLB=self.export_glb,
            ),
            "ApiTypes": SimpleNamespace(
                ExportDxfOption=SimpleNamespace, ImportExportOption=SimpleNamespace,
            ),
        }

    def write(self, path, data):
        Path(path).write_bytes(data)
        return path

    def export_dxf(self, path, options):
        self.assertEqual(options.m_ExportDXFFormatType, 1)
        self.assertTrue(options.m_bMetric)
        self.assertFalse(options.m_bExportWithoutGrading)
        return self.write(path, b"0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n")

    def export_glb(self, path, options):
        self.assertTrue(options.bExportGarment)
        self.assertFalse(options.bExportAvatar)
        return [self.write(path, glb_fixture())]

    def run_probe(self):
        path = run_desktop(self.folder / "reports", self.modules.__getitem__)
        report = json.loads(path.read_text())
        return path.parent, report, {r["capability"]: r["status"] for r in report["results"]}

    def test_collects_inventory_and_three_exports(self):
        folder, report, statuses = self.run_probe()
        self.assertEqual(report["host_build"], "2026.2.202")
        self.assertTrue(report["desktop_probe"]["source_unchanged_on_disk"])
        self.assertTrue(report["desktop_probe"]["active_project_matches_source"])
        self.assertEqual(report["status_counts"]["captured"], 8)
        self.assertEqual(statuses["nesting"], "not_run")
        pattern = json.loads((folder / "extracted/patterns.json").read_text())
        self.assertEqual(pattern["outline_endpoints_mm"]["status"], "captured")
        self.assertEqual(self.source.read_bytes(), b"test source")

    def test_missing_outline_method_preserves_piece_inventory(self):
        del self.modules["pattern_api"].GetPatternOutlinePoints
        folder, _, statuses = self.run_probe()
        self.assertEqual(statuses["patterns"], "captured")
        pattern = json.loads((folder / "extracted/patterns.json").read_text())
        self.assertEqual(pattern["outline_endpoints_mm"]["status"], "failed")

    def test_project_change_is_reported_after_other_exports(self):
        def switch_project(path):
            self.current = self.write(path, b"native copy")
            return self.current

        self.modules["export_api"].ExportZPrj = switch_project
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["project"], "captured")
        self.assertEqual(statuses["dxf"], "captured")
        self.assertEqual(statuses["glb"], "captured")
        self.assertFalse(report["desktop_probe"]["active_project_matches_source"])

    def test_rejects_reported_path_outside_export_folder(self):
        self.modules["export_api"].ExportZPrj = lambda path: str(self.source)
        _, report, statuses = self.run_probe()
        self.assertEqual(statuses["project"], "failed")
        self.assertEqual(statuses["dxf"], "captured")
        self.assertTrue(report["desktop_probe"]["source_unchanged_on_disk"])

    def test_requires_saved_zprj(self):
        self.current = "NULL"
        with self.assertRaisesRegex(ValueError, "saved, disposable ZPRJ"):
            self.run_probe()
