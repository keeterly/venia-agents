"""Read actual ZIP_STORED fixtures with the same JS archive module as the app."""

from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

from test_clo_diagnostic import glb_fixture

ROOT = Path(__file__).resolve().parents[2]


@unittest.skipUnless(shutil.which("node"), "Browser archive tests require Node 22")
class ArchiveTests(unittest.TestCase):
    def read(self, entries, corrupt=None):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "revision.zip"
            files = []
            with ZipFile(path, "w") as archive:
                for capability, name, data in entries:
                    archive.writestr(name, data)
                    digest = sha256(data).hexdigest() if name != corrupt else "0" * 64
                    files.append(dict(capability=capability, path=name, bytes=len(data), sha256=digest))
                archive.writestr("manifest.json", json.dumps(dict(schema=1, source_application="CLO", files=files)))
            result = subprocess.run(["node", "--input-type=module", "-e", """
                import {readFileSync} from 'node:fs';
                import {readArchive, readAsset} from './modules/clo-connect/archive.js';
                const zip = new Blob([readFileSync(process.argv[1])]);
                const {images, model, warnings, extracts, manifest} = await readArchive(zip);
                const project = manifest.files.find(f => f.path.endsWith('.zprj'));
                const native = project && await readAsset(zip, project).then(b => b.text(), () => null);
                console.log(JSON.stringify({views: images.map(i => i.schematic), garment: images.map(i => i.garment), native, glb: !!model, warnings, extracts}));
            """, str(path)], cwd=ROOT, text=True, capture_output=True, check=True)
            return json.loads(result.stdout)

    def test_garment_views_and_native_download(self):
        project = "exports/project/fixture.zprj"
        entries = [("project", project, b"original"),
                   ("schematic", "exports/schematic/view.png", b"full"),
                   ("schematic_garment", "exports/schematic_garment/view.png", b"hidden")]
        data = self.read(entries)
        self.assertEqual(data["garment"], [False, True])
        self.assertEqual(data["native"], "original")
        self.assertIsNone(self.read(entries, corrupt=project)["native"])

    def test_existing_colorway_and_model(self):
        data = self.read([
            ("project", "exports/project/fixture_Colorway A.png", b"thumbnail"),
            ("glb", "exports/glb/fixture.glb", glb_fixture()),
            ("grading", "extracted/grading.json", b'{"size_names":["Size 1"]}'),
        ])
        self.assertEqual(data["views"], [False])
        self.assertTrue(data["glb"])
        self.assertEqual(data["extracts"]["grading"]["size_names"], ["Size 1"])
        self.assertFalse(data["warnings"])

    def test_verified_snapshots_survive_model_hash_mismatch(self):
        path = "exports/glb/fixture.glb"
        data = self.read([
            ("glb", path, glb_fixture()),
            ("schematic", "exports/schematic/01.png", b"turntable"),
            ("pom", "exports/pom/measurements.csv", b"Length,100"),
        ], corrupt=path)
        self.assertFalse(data["glb"])
        self.assertEqual(data["views"], [True])
        self.assertIn(path, data["warnings"][0])
        self.assertEqual(data["extracts"]["pom"], "Length,100")
