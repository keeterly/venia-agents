from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest

from clo_diagnostic import run_diagnostic
from inspect_publish import inspect_publish


class PublishInspectionTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.work = Path(temporary.name)
        self.project = self.work / "fixture.zprj"
        self.project.write_bytes(b"opaque, synthetic project")
        self.dxf = self.work / "fixture.dxf"
        self.dxf.write_bytes(b"0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n")
        self.package = self.capture({"project": [self.project], "dxf": [self.dxf]})
        examples = Path(__file__).parent
        self.intent = json.loads((examples / "publish-intent.example.json").read_text())
        self.catalog = json.loads((examples / "catalog-snapshot.example.json").read_text())

    def capture(self, files):
        return run_diagnostic(
            self.work / "captures", runtime="synthetic_test", fixture="sample",
            readers={"patterns": ("synthetic fixture", lambda: {"pieces": ["front"]})},
            manual_files=files,
        )

    def test_package_distinguishes_native_derived_and_diagnostic_evidence(self):
        result = inspect_publish(self.package, self.intent, self.catalog)
        self.assertEqual(result["status"], "local_checks_passed")
        roles = {file["capability"]: file["role"] for file in result["files"]}
        self.assertEqual(roles, {"patterns": "diagnostic_evidence",
                                 "project": "native_original", "dxf": "derived"})
        self.assertTrue(all(a["status"] == "matched_snapshot" for a in result["associations"]))
        self.assertIn({"capability": "grading", "status": "not_run"}, result["capture_gaps"])

    def test_derived_only_cannot_replace_native(self):
        package = self.capture({"dxf": [self.dxf]})
        result = inspect_publish(package, self.intent, self.catalog)
        self.assertEqual(result["status"], "blocked")
        self.assertIn("NATIVE_PROJECT_REQUIRED", [finding["code"] for finding in result["findings"]])

    def test_tampered_native_bytes_are_blocked(self):
        (self.package / "exports/project/fixture.zprj").write_bytes(b"changed")
        result = inspect_publish(self.package, self.intent, self.catalog)
        self.assertEqual(result["status"], "blocked")
        self.assertIn("EVIDENCE_INVALID", [finding["code"] for finding in result["findings"]])
        self.assertIn({"capability": "project", "status": "invalid"}, result["capture_gaps"])

    def test_exact_revision_and_workspace_are_required(self):
        stale = deepcopy(self.intent)
        stale["associations"][0]["revision_id"] = self.catalog["revisions"][1]["revision_id"]
        result = inspect_publish(self.package, stale, self.catalog)
        self.assertEqual(result["associations"][0]["status"], "unmatched")
        self.assertEqual(result["findings"][0]["code"], "CATALOG_REVISION_MISMATCH")
        with self.assertRaisesRegex(ValueError, "different workspace"):
            inspect_publish(self.package, self.intent, {**self.catalog, "workspace_id": "another"})

    def test_unresolved_or_unchecked_associations_block_the_proof(self):
        unresolved = deepcopy(self.intent)
        unresolved["associations"][0] = {
            "kind": "block", "subject": "foundation", "unresolved_reason": "Two candidate blocks",
        }
        result = inspect_publish(self.package, unresolved)
        self.assertEqual(result["status"], "blocked")
        self.assertEqual([a["status"] for a in result["associations"]], ["unresolved", "unchecked"])
        self.assertEqual([f["code"] for f in result["findings"]],
                         ["UNRESOLVED_ASSOCIATION", "CATALOG_SNAPSHOT_MISSING"])

    def test_duplicate_associations_are_rejected(self):
        repeated = deepcopy(self.intent)
        repeated["associations"].append(repeated["associations"][0])
        with self.assertRaisesRegex(ValueError, "duplicate association"):
            inspect_publish(self.package, repeated, self.catalog)

    def test_mislabelled_capture_path_does_not_pass(self):
        report_path = self.package / "report.json"
        report = json.loads(report_path.read_text())
        project = next(entry for entry in report["results"] if entry["capability"] == "project")
        project["files"][0]["path"] = "exports/dxf/mislabelled.zprj"
        report_path.write_text(json.dumps(report))
        result = inspect_publish(self.package, self.intent, self.catalog)
        self.assertEqual(result["status"], "blocked")
        self.assertIn("outside its capability", result["findings"][0]["message"])


if __name__ == "__main__":
    unittest.main()
