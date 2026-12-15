import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock

from clo_diagnostic import run_diagnostic
from verify_fixture import main, verify_fixture


class FixtureVerificationTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.work = Path(work.name)
        native = self.work / "fixture.zprj"
        native.write_bytes(b"synthetic native file")
        self.package = run_diagnostic(
            self.work / "results", runtime="synthetic_test", host_build="fixture-build",
            fixture="check-1", manual_files={"project": [native]},
            readers={
                "patterns": ("synthetic fixture", lambda: {
                    "units": "mm", "pieces": [{"width": 240.25, "mirrored": True}]
                }),
                "grading": ("synthetic fixture", lambda: {"sizes": ["S", "M", "L"]}),
            },
        )
        self.profile = {"schema": 1, "runtime": "synthetic_test", "fixture": "check-1",
                        "host_build": "fixture-build"}

    def values(self, capability, path, expected, **extra):
        return {"name": capability, "capability": capability, "kind": "value",
                "path": path, "expected": expected, **extra}

    def artifact(self, provenance="manual_file_copy", **extra):
        return {"name": "project", "capability": "project", "kind": "artifact",
                "suffix": ".zprj", "provenance": provenance, **extra}

    def verify(self, *checks):
        return verify_fixture(self.package, {**self.profile, "checks": list(checks)})

    def test_values_with_tolerance_and_verified_artifact(self):
        result = self.verify(
            self.values("patterns", ["pieces", 0, "width"], 240, abs_tolerance=0.5),
            self.values("grading", ["sizes"], ["S", "M", "L"]),
            self.artifact(),
        )
        self.assertEqual(result["status_counts"], {"passed": 3})

    def test_wrong_value_missing_field_and_uncaptured_capability(self):
        result = self.verify(
            self.values("patterns", ["pieces", 0, "mirrored"], 1),
            self.values("grading", ["rules"], None),
            self.values("nesting", ["pieces"], []),
        )
        self.assertEqual(result["status_counts"], {"failed": 2, "blocked": 1})
        self.assertEqual(result["checks"][1]["detail"], "expected field is missing")

    def test_manual_copy_does_not_prove_sdk_export(self):
        self.assertEqual(self.verify(self.artifact("scripted"))["status_counts"], {"blocked": 1})

    def test_artifact_checksum_can_be_pinned_to_fixture(self):
        result = self.verify(self.artifact(sha256="0" * 64))
        self.assertEqual(result["status_counts"], {"failed": 1})
        self.assertIn("known fixture checksum", result["checks"][0]["detail"])

    def test_changed_files_fail_integrity_checks(self):
        (self.package / "exports/project/fixture.zprj").write_bytes(b"changed native content")
        (self.package / "extracted/patterns.json").write_text('{"units":"mm"}')
        result = self.verify(self.artifact(), self.values("patterns", ["units"], "mm"))
        self.assertEqual(result["status_counts"], {"failed": 2})
        self.assertTrue(all("differs from captured evidence" in check["detail"]
                            for check in result["checks"]))

    def test_paths_outside_package_are_rejected(self):
        report_path = self.package / "report.json"
        report = json.loads(report_path.read_text())
        next(x for x in report["results"] if x["capability"] == "patterns")["path"] = "../external.json"
        report_path.write_text(json.dumps(report))
        result = self.verify(self.values("patterns", ["units"], "mm"))
        self.assertIn("invalid package-relative evidence path", result["checks"][0]["detail"])

    def test_wrong_runtime_and_bad_expectations_are_rejected(self):
        checks = [self.artifact()]
        with self.assertRaisesRegex(ValueError, "runtime"):
            verify_fixture(self.package, {**self.profile, "runtime": "clo_desktop", "checks": checks})
        with self.assertRaisesRegex(ValueError, "abs_tolerance"):
            self.verify(self.values("patterns", ["units"], "mm", abs_tolerance=0.1))
        with self.assertRaisesRegex(ValueError, "unique"):
            self.verify(self.artifact(), self.artifact())

    def test_cli_prints_result_and_returns_unsuccessful_for_blocked_check(self):
        expectations = self.work / "expectations.json"
        expectations.write_text(json.dumps({**self.profile, "checks": [self.artifact("scripted")]}))
        output = io.StringIO()
        with mock.patch("sys.argv", ["verify_fixture", str(self.package), str(expectations)]):
            with contextlib.redirect_stdout(output):
                self.assertEqual(main(), 1)
        self.assertEqual(json.loads(output.getvalue())["status_counts"], {"blocked": 1})


if __name__ == "__main__":
    unittest.main()
