"""Exercise the actual designer download with an in-memory CLO host."""

from pathlib import Path
import sys
from threading import Event
import unittest
from unittest.mock import Mock, patch
from zipfile import ZipFile

import test_run_clo_desktop as desktop

MODULE = Path(__file__).resolve().parents[2] / "modules" / "clo-connect"
with patch.object(sys, "path", [str(MODULE), *sys.path]):
    from build_download import build_download

PREVIEW = "https://deploy-preview-572--venia-creator.netlify.app"


class PluginTests(unittest.TestCase):
    def setUp(self):
        self.host = desktop.DesktopTests()
        self.host.setUp()
        self.addCleanup(self.host.doCleanups)
        folder = self.host.folder
        build_download(folder / "admin.zip", PREVIEW)
        with ZipFile(folder / "clo-connect-plugin.zip") as package:
            self.assertEqual(set(package.namelist()), {"Start here.txt", "coreos_clo_connect.py"})
            code = package.read("coreos_clo_connect.py")
        self.gui = Mock()
        self.gui.AddButton.side_effect = lambda parent, label, callback: callback
        self.gui.AskConfirm.return_value = True
        browser = Mock()
        self.opened = Event()
        browser.open.side_effect = lambda url: self.opened.set() if "revision=" in url else True
        self.browser = browser
        self.env = {}
        modules = patch.dict(sys.modules, {"gui_api": self.gui, "webbrowser": browser, **self.host.modules})
        modules.start()
        self.addCleanup(modules.stop)
        exec(compile(code, "coreos_clo_connect.py", "exec"), self.env)
        self.advance = self.gui.AddButton.call_args_list[0].args[2]
        self.destination = {"state": "approved", "workspaceName": "Studio",
                            "workspace": "studio", "style": "Test upload"}
        self.env["device_request"] = Mock(return_value=self.destination)
        self.env["publish_package"] = Mock(return_value="receipt")

    def test_review_then_explicit_send_and_auto_open(self):
        self.gui.CreateDockPanel.assert_called_once()
        self.advance()
        self.assertTrue(self.browser.open.call_args.args[0].startswith(PREVIEW + "/modules/clo-connect/#"))
        self.advance()
        self.assertIn("4 schematic views", self.gui.SetWidgetValue.call_args.args[1])
        self.gui.AskConfirm.return_value = False
        self.advance()
        self.env["publish_package"].assert_not_called()
        self.gui.AskConfirm.return_value = True
        self.advance()
        self.assertTrue(self.opened.wait(2))
        self.browser.open.assert_called_with(PREVIEW + "/modules/clo-connect/?workspace=studio&revision=receipt")
        archive = self.env["publish_package"].call_args.args[2]
        with ZipFile(archive) as package:
            self.assertIn("exports/schematic/view3.png", package.namelist())
            self.assertIn("exports/pom/measurements.csv", package.namelist())
        self.advance()
        self.assertFalse(archive.exists())

    def test_restore_failure_blocks_package(self):
        def only_enable(enabled):
            self.host.schematic = True
        self.host.modules["utility_api"].SetSchematicRender = only_enable
        self.advance()
        self.advance()
        self.assertIn("could not be restored", self.gui.SetWidgetValue.call_args.args[1])
        self.env["publish_package"].assert_not_called()

    def test_preview_rejects_style_destination(self):
        self.destination["style"] = "Live sample"
        self.advance()
        self.advance()
        self.assertIn("Only test uploads", self.gui.SetWidgetValue.call_args.args[1])
        self.assertFalse(self.host.dxf_bounds)
