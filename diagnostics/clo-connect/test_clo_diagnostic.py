import contextlib
import hashlib
import io
import json
from pathlib import Path
import struct
import tempfile
import unittest
from unittest import mock

from clo_diagnostic import EXPORTS, READS, run_diagnostic, main


def glb_fixture():
    chunk = b'{"asset":{"version":"2.0"}} '
    return struct.pack("<4sIII4s", b"glTF", 2, 20+len(chunk), len(chunk), b"JSON") + chunk


class DiagnosticTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)

    def run_report(self, **kwargs):
        root = run_diagnostic(self.directory / "reports", runtime="synthetic_test", **kwargs)
        report = json.loads((root / "report.json").read_text(encoding="utf-8"))
        return root, report, {entry["capability"]: entry for entry in report["results"]}

    def test_unconfigured_is_not_a_pass_and_output_is_fresh(self):
        a, report, _ = self.run_report()
        b, _, _ = self.run_report()
        self.assertNotEqual(a, b)
        self.assertEqual(report["status_counts"], {"not_run": len(READS)+len(EXPORTS)})

    def test_extract_json_without_truncation_and_surface_invalid_data(self):
        evidence = {"pieces": [{"id": "front", "grade_deltas_mm": [0, 2, 7]}]}
        root, _, outcomes = self.run_report(readers={
            "patterns": ("synthetic fixture reader", lambda: evidence),
            "grading": ("synthetic invalid reader", lambda: float("nan")),
            "trims": ("synthetic absent reader", lambda: None),
        })
        self.assertEqual(json.loads((root / outcomes["patterns"]["path"]).read_text()), evidence)
        self.assertEqual(outcomes["grading"]["status"], "failed")
        self.assertEqual(outcomes["trims"]["status"], "no_evidence")

    def test_native_copy_and_derived_export_have_distinct_provenance(self):
        native = self.directory / "original.zprj"
        native.write_bytes(b"opaque synthetic fixture")
        _, _, outcomes = self.run_report(
            manual_files={"project": [native]},
            exporters={"glb": ("synthetic fixture exporter", lambda path:
                               (path / "view.glb").write_bytes(glb_fixture()))},
        )
        export = outcomes["project"]
        self.assertEqual(export["provenance"], "manual_file_copy")
        self.assertEqual(export["files"][0]["validation"], "bytes_only")
        self.assertEqual(export["files"][0]["sha256"], hashlib.sha256(native.read_bytes()).hexdigest())
        self.assertEqual(outcomes["glb"]["provenance"], "scripted")
        self.assertEqual(outcomes["glb"]["files"][0]["validation"], "container_header")

    def test_invalid_container_missing_file_and_host_failure(self):
        _, _, outcomes = self.run_report(exporters={
            "glb": ("synthetic invalid GLB", lambda path: (path / "view.glb").write_bytes(b"no")),
            "dxf": ("synthetic no DXF", lambda path: None),
            "garment": ("synthetic host returned false", lambda path: False),
        })
        for name in ("glb", "dxf", "garment"):
            self.assertEqual(outcomes[name]["status"], "failed")

    def test_native_export_preserves_colorway_image_and_skips_clo_session_files(self):
        def export_project(folder):
            (folder / "fixture.zprj").write_bytes(b"native project")
            (folder / ".fixture.zprj.live").touch()
            (folder / ".fixture.zprj.lock").write_bytes(b"session lock")
            (folder / "fixture_Colorway A.png").write_bytes(
                b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
            )

        _, _, outcomes = self.run_report(exporters={"project": ("synthetic exporter", export_project)})
        self.assertEqual(outcomes["project"]["status"], "captured")
        self.assertEqual(
            {Path(entry["path"]).name for entry in outcomes["project"]["files"]},
            {"fixture.zprj", "fixture_Colorway A.png"},
        )

    def test_duplicate_names_do_not_overwrite_a_copy(self):
        a = self.directory / "fixture.zprj"
        a.write_bytes(b"first")
        sub = self.directory / "other"
        sub.mkdir()
        b = sub / a.name
        b.write_bytes(b"second")
        root, _, outcomes = self.run_report(manual_files={"project": [a, b]})
        self.assertEqual(outcomes["project"]["status"], "failed")
        self.assertEqual((root / "exports/project" / a.name).read_bytes(), b"first")

    def test_clo_label_requires_build_and_fixture(self):
        with self.assertRaisesRegex(ValueError, "CLO build"):
            run_diagnostic(self.directory, runtime="clo_desktop")

    def test_cli_reports_failure_for_corrupt_manual_export(self):
        payload = self.directory / "invalid.glb"
        payload.write_bytes(b"not a GLB")
        files = self.directory / "files.json"
        files.write_text(json.dumps({"glb": [str(payload)]}))
        output = io.StringIO()
        with mock.patch("sys.argv", ["clo_diagnostic", "--output", str(self.directory),
                                              "--files", str(files)]), contextlib.redirect_stdout(output):
            self.assertEqual(main(), 1)
        report = json.loads(Path(output.getvalue().strip()).read_text())
        self.assertEqual(report["runtime"], "offline_packager")
        self.assertEqual(report["status_counts"]["failed"], 1)


if __name__ == "__main__":
    unittest.main()
