"""Exercise the actual designer download with an in-memory CLO host."""

from pathlib import Path
from itertools import count
import time
import sys
from threading import Event
import unittest
from unittest.mock import Mock, patch
from zipfile import ZipFile

import test_run_clo_desktop as desktop

MODULE = Path(__file__).resolve().parents[2] / "modules" / "clo-connect"
with patch.object(sys, "path", [str(MODULE), *sys.path]):
    from build_download import build_download, download_site

PREVIEW = "https://deploy-preview-572--venia-creator.netlify.app"


class PluginTests(unittest.TestCase):
    def setUp(self):
        self.host = desktop.DesktopTests()
        self.host.setUp()
        self.addCleanup(self.host.doCleanups)
        folder = self.host.folder
        build_download(folder / "admin.zip", PREVIEW)
        # Build 958: the database setup ZIP is never built for the site.
        self.assertFalse((folder / "admin.zip").exists())
        with ZipFile(folder / "clo-connect-plugin.zip") as package:
            self.assertEqual(set(package.namelist()), {"Start here.txt", "coreos_clo_connect.py"})
            code = package.read("coreos_clo_connect.py")
        self.assertEqual((folder / "coreos_clo_connect.py").read_bytes(), code)
        self.gui = Mock()
        self.gui.AddButton.side_effect = lambda parent, label, callback: callback
        self.gui.AskConfirm.return_value = True
        browser = Mock()
        self.opened = Event()
        browser.open.side_effect = lambda url: self.opened.set() if "revision=" in url else True
        self.browser = browser
        # Build 1039: these tests run the installed copy; updates are tested below.
        self.env = {"__coreos_updated__": True}
        modules = patch.dict(sys.modules, {"gui_api": self.gui, "webbrowser": browser, **self.host.modules})
        modules.start()
        self.addCleanup(modules.stop)
        exec(compile(code, "coreos_clo_connect.py", "exec"), self.env)
        self.advance = self.gui.AddButton.call_args_list[0].args[2]
        self.destination = {"state": "approved", "workspaceName": "Studio",
                            "workspace": "studio", "style": "Test upload"}
        self.env["device_request"] = Mock(return_value=self.destination)
        self.env["publish_package"] = Mock(return_value="receipt")

    def style_catalog(self):
        rows = [dict(id="s" + str(i), name=name, code="VN-" + str(i), colors="Blue", category="Top", fabric="Silk" if i == 9 else "Cotton",
                     season="SS27" if i % 2 else "Core", revisions=[], photo="")
                for i, name in enumerate(["Ada", "Atlas", "Dinah", "Eclipse", "Ethérea", "Fujin",
                                          "Karst Henley", "Karst Long Sleeve", "Tee", "Tee"])]
        rows[6]["revisions"] = [dict(id="r1", created_at="2026-12-15T12:00:00Z", bytes=10)]
        return dict(workspace="Studio", styles=rows, expires=(time.time() + 1800) * 1000)

    def test_plugin_updates_itself_from_its_own_site(self):
        # Build 1039: CLO opens the newest plug-in from coreOS, checks it,
        # keeps it, and falls back to the installed copy if anything is off.
        import json, tempfile
        with patch.object(sys, "path", [str(MODULE), *sys.path]):
            import updater
        folder = self.host.folder
        manifest = json.loads((folder / "clo-panel.json").read_text())
        installed = (folder / "coreos_clo_connect.py").read_bytes()
        self.assertIn('\n_COREOS_PANEL_ID = "%s"\n' % manifest["id"], installed.decode())
        newer = installed.replace(b"coreOS Connect for CLO", b"coreOS Connect for CLO 2")
        newer_id = "b" * 64
        newer = newer.replace(manifest["id"].encode(), newer_id.encode())
        served = {"manifest": json.dumps({"id": newer_id, "sha256": updater._hashlib.sha256(newer).hexdigest(),
                                          "build": "1040"}).encode(), "panel": newer}
        asked = []

        def fetch(url, limit, timeout):
            asked.append(url)
            if served.get("down"):
                raise OSError("offline")
            return served["manifest"] if url.endswith("/clo-panel.json") else served["panel"]
        cache = Path(tempfile.mkdtemp())
        self.addCleanup(__import__("shutil").rmtree, cache, True)
        # Same plug-in as the site: nothing is downloaded.
        same = dict(served, manifest=json.dumps({"id": manifest["id"], "sha256": manifest["sha256"]}).encode())
        self.assertIsNone(updater.newer_panel(PREVIEW, manifest["id"], lambda u, l, t: same["manifest"], cache))
        # Newer on the site: downloaded from that site only, checked and kept.
        code, build = updater.newer_panel(PREVIEW, manifest["id"], fetch, cache)
        self.assertEqual(build, "1040")
        self.assertIn("coreOS Connect for CLO 2", code)
        self.assertTrue(all(u.startswith(PREVIEW + "/modules/clo-connect/downloads/") for u in asked))
        self.assertTrue((cache / "coreos_clo_connect.py").exists())
        # Offline later: the kept copy opens without the network.
        served["down"] = True
        self.assertIn("CLO 2", updater.newer_panel(PREVIEW, manifest["id"], fetch, cache)[0])
        # A download that doesn't match the manifest is never run.
        served.pop("down")
        updater.forget_update(cache)
        served["panel"] = newer + b"\nprint('changed')\n"
        self.assertIsNone(updater.newer_panel(PREVIEW, manifest["id"], fetch, cache))
        self.assertFalse((cache / "coreos_clo_connect.py").exists())
        # A newer copy that fails to open still leaves CLO with the panel.
        opened = []
        with patch.object(updater, "newer_panel", return_value=("raise RuntimeError('x')", "1040")), \
                patch.object(updater, "forget_update") as forget:
            updater.run_current(PREVIEW, manifest["id"], {}, lambda: opened.append("installed"))
        self.assertEqual(opened, ["installed"])
        forget.assert_called_once()
        # Code opened from an update never checks for updates again.
        with patch.object(updater, "newer_panel") as check:
            updater.run_current(PREVIEW, manifest["id"], {"__coreos_updated__": True}, lambda: opened.append("again"))
        check.assert_not_called()

    def test_new_product_from_clo_waits_for_coreos(self):
        # Build 1042: CLO asks coreOS for a new product; it sends only once
        # someone in coreOS chose Create product.
        import json, os, tempfile
        from urllib.parse import unquote
        site = "https://creator.veniacollection.com"
        live = self.host.folder / "live-new"
        live.mkdir()
        build_download(live / "admin.zip", site)
        appdata = tempfile.TemporaryDirectory()
        self.addCleanup(appdata.cleanup)
        environ = patch.dict(os.environ, {"APPDATA": appdata.name})
        environ.start()
        self.addCleanup(environ.stop)
        computer = "c" * 64
        (Path(appdata.name) / "coreOS").mkdir()
        (Path(appdata.name) / "coreOS" / "clo-connect.json").write_text(json.dumps({"secret": computer, "until": time.time() + 3600}))
        self.gui.reset_mock()
        self.gui.AddButton.side_effect = lambda parent, label, callback: callback
        self.gui.AskConfirm.return_value = True
        self.gui.GetWidgetValue.return_value = ""
        self.gui.GetWidgetSelectedIndex.return_value = 0
        self.gui.AskText.return_value = Mock(accepted=True, value="  New   Coat ")
        self.gui.AskChoice.return_value = Mock(accepted=True, selectedIndex=0)
        self.browser.reset_mock()
        env = {"__coreos_updated__": True}
        exec(compile((live / "coreos_clo_connect.py").read_bytes(), "coreos_clo_connect.py", "exec"), env)
        advance = self.gui.AddButton.call_args_list[0].args[2]
        ask = {"done": False}
        calls = []

        def server(_url, secret, action, size=None, extra=None):
            calls.append((secret, action, dict(extra or {})))
            if action == "connected":
                return {"state": "approved", "live": True, "until": "2099-01-01T00:00:00Z"}
            if action == "products":
                return {"state": "approved", "products": [{"id": "s1", "name": "Ada", "code": "VN-1"}]}
            if action == "library":
                return {"state": "approved", "live": True, **self.style_catalog()}
            if action == "new-product" and extra["X-CLO-New"] == "ask":
                return {"state": "approved", "ask": "a" * 8 + "-aaaa-aaaa-aaaa-" + "a" * 12, "name": "New Coat"}
            if action == "new-product":
                return {"state": "approved", "name": "New Coat", "done": ask["done"], "style": "sNEW" if ask["done"] else None}
            if action == "send":
                return {"state": "approved"}
            if action == "status":
                return {"state": "approved", "workspaceName": "VENIA", "workspace": "main", "style": "New Coat"}
            raise AssertionError(action)

        env["device_request"] = Mock(side_effect=server)
        env["publish_package"] = Mock(return_value="receipt")
        advance()
        for _ in range(40):
            if self.gui.CreateToolWindow.call_count:
                break
            time.sleep(0.05)
        [c.args[2] for c in self.gui.AddButton.call_args_list if c.args[1] == "+ New product"][-1]()
        asked = [c for c in calls if c[1] == "new-product"]
        self.assertEqual(len(asked), 1)
        self.assertEqual(asked[0][0], computer)
        self.assertEqual(unquote(asked[0][2]["X-CLO-Name"]), "New Coat")
        self.assertEqual(asked[0][2]["X-CLO-Season"], "Core")
        self.assertEqual(asked[0][2]["X-CLO-Category"], "Top")
        self.browser.open.assert_called_with(site + "/?cloOpen=1")
        # Not made in coreOS yet: nothing is sent.
        advance()
        self.assertNotIn("send", [c[1] for c in calls])
        self.assertIn("Create product", " ".join(c.args[1] for c in self.gui.SetWidgetText.call_args_list[-3:]))
        ask["done"] = True
        advance()
        sent = [c for c in calls if c[1] == "send"]
        self.assertEqual([c[2]["X-CLO-Style"] for c in sent], ["sNEW"])
        memory = json.loads((Path(appdata.name) / "coreOS" / "clo-products.json").read_text())
        self.assertEqual([v["id"] for v in memory.values()], ["sNEW"])

    def test_product_details_show_the_measurement_chart(self):
        # Build 1043: a product's chart from coreOS, to read in CLO.
        lines = self.env["pom_lines"]({"style": {"sizes": "XS,S,M,L,XL"}, "pom": [
            {"id": "p1", "point": "Waist", "s": 31, "m": 33, "l": 35, "tol": 0.5},
            {"id": "p2", "point": "Hip <b>", "s": 38, "m": 40, "l": "", "tol": ""}]})
        self.assertEqual(lines[0], "Measurements · S  M  L  · tolerance")
        self.assertEqual(lines[1], "Waist   31  33  35   ±0.5")
        self.assertEqual(lines[2], "Hip ‹b>   38  40  –")
        self.assertEqual(self.env["pom_lines"]({"style": {}, "pom": []}), [])

    def test_choice_results_from_clo(self):
        # Build 1038: the real CLO crash was comparing this object with 0.
        pick = self.env["chosen_index"]
        self.assertEqual(pick(Mock(accepted=True, selectedIndex=3)), 3)
        self.assertIsNone(pick(Mock(accepted=False, selectedIndex=3)))
        self.assertIsNone(pick(Mock(accepted=True, selectedIndex=-1)))
        self.assertIsNone(pick(None))
        self.assertEqual(pick(0), 0)

    def test_live_plugin_points_at_the_live_address(self):
        # Build 1037: the live build must not use Netlify's main-- address.
        live = "https://creator.veniacollection.com"
        self.assertEqual(download_site({"CONTEXT": "production",
                                        "DEPLOY_PRIME_URL": "https://main--venia-creator.netlify.app"}), live)
        self.assertEqual(download_site({"CONTEXT": "deploy-preview", "DEPLOY_PRIME_URL": PREVIEW}), PREVIEW)
        self.assertEqual(download_site({}), live)

    def test_find_style_and_pull_without_changing_publish_target(self):
        def button(label):
            return next(c.args[2] for c in self.gui.AddButton.call_args_list if c.args[1] == label)
        browse = button("Open coreOS library")
        browse()
        # Build 956: browsing starts the same connection as sending.
        opened = self.browser.open.call_args.args[0]
        self.assertIn("/modules/clo-connect/#", opened)
        self.assertNotIn("library=1", opened)
        self.gui.GetWidgetValue.return_value = ""
        # Build 1046: the panel has no second search box; the window has it.
        self.gui.AddTextInput.assert_not_called()
        self.gui.GetWidgetSelectedIndex.return_value = 0
        self.env["library_request"] = Mock(side_effect=[self.style_catalog(), {"bytes": 10, "url": "signed"}])
        self.env["fetch_revision"] = Mock()
        self.env["choose_asset"] = Mock(return_value="Added pattern")
        browse()
        self.gui.CreateToolWindow.assert_called_once()
        self.addCleanup(self.gui.SetWindowCloseCallback.call_args.args[1])
        self.assertEqual(self.gui.AddImage.call_count, 9)
        self.gui.AskChoice.assert_not_called()
        self.gui.AddTextInput.call_args.args[-1]("karst")
        self.assertIn("2 of 10 products", [c.args[1] for c in self.gui.SetWidgetText.call_args_list])
        button("View style")()
        button("Get files")()
        requests = self.env["library_request"].call_args_list
        self.assertEqual([c.args[2] for c in requests], ["catalog", "download"])
        self.assertEqual([c.kwargs for c in requests], [{}, {"revision": "r1"}])
        self.env["choose_asset"].assert_called_once()
        self.browser.open.assert_called_once()
        self.env["device_request"].assert_not_called()
        self.env["publish_package"].assert_not_called()

    def test_one_connection_sends_and_browses(self):
        def button(label):
            return next(c.args[2] for c in self.gui.AddButton.call_args_list if c.args[1] == label)
        self.advance()
        self.assertEqual(self.browser.open.call_count, 1)
        self.env["library_request"] = Mock(return_value=self.style_catalog())
        browse = button("Open coreOS library")
        browse()
        browse()
        self.addCleanup(lambda: self.gui.SetWindowCloseCallback.call_args and self.gui.SetWindowCloseCallback.call_args.args[1]())
        # No second browser approval, and both use the one secret.
        self.assertEqual(self.browser.open.call_count, 1)
        self.advance()
        library_secret = self.env["library_request"].call_args_list[0].args[1]
        device_secret = self.env["device_request"].call_args_list[0].args[1]
        self.assertEqual(library_secret, device_secret)

    def gallery(self, photo=None):
        handles = count(100)
        for name in ("AddImage", "AddLabel", "AddRow", "AddGroup", "AddDropdown", "AddTextInput", "AddCheckBox"):
            getattr(self.gui, name).side_effect = lambda *args: next(handles)
        catalog = self.style_catalog()
        if photo:
            catalog["styles"][0]["photo"] = "image1"
            catalog["styles"][6]["photo"] = "image2"
        gallery = self.env["StyleBrowser"](self.gui, catalog, "", photo, Mock(), Mock())
        self.addCleanup(gallery.dispose)
        return gallery

    def test_browser_filters_and_preserves_position(self):
        view = self.gallery()
        self.assertEqual(len(view.visible), 8)
        view.next()
        self.assertEqual([s["id"] for s in view.visible], ["s8", "s9"])
        view.cards[1][4]()
        self.assertEqual(view.selected["id"], "s9")
        view.open_revision()
        view.download.assert_not_called()
        view.back()
        self.assertEqual(view.page, 1)
        view.prev()
        self.assertEqual(view.page, 0)
        change = self.gui.AddTextInput.call_args.args[-1]
        change(" KARST  blue ")
        self.assertEqual([s["id"] for s in view.visible], ["s6", "s7"])
        self.gui.AddCheckBox.call_args.args[-1](True)
        self.assertEqual([s["id"] for s in view.visible], ["s6"])
        self.gui.AddDropdown.call_args_list[0].args[-1](2)
        self.assertEqual(view.visible, [])
        view.clear()
        change("Tee silk")
        self.assertEqual([s["id"] for s in view.visible], ["s9"])
        change("vn-9")
        self.assertEqual([s["id"] for s in view.visible], ["s9"])
        self.gui.AskChoice.assert_not_called()

    def test_library_sorts_filters_and_tells_same_names_apart(self):
        # Build 1045: four across, category filter, order choice, and season
        # with colour first so products with one name are easy to tell apart.
        view = self.gallery()
        view.styles[3]["category"] = "Coat"
        view.categories = ["Coat", "Top"]
        view.category_changed(1)
        self.assertEqual([s["id"] for s in view.visible], ["s3"])
        view.category_changed(0)
        view.sort_changed(2)
        self.assertEqual([s["season"] for s in view.visible][:5], ["Core"] * 5)
        view.sort_changed(1)
        names = [s["name"] for s in view.visible]
        self.assertEqual(names, sorted(names, key=str.casefold))
        view.search_changed("tee")
        metas = [c.args[1] for c in self.gui.SetWidgetText.call_args_list if c.args[0] in (view.cards[0][3], view.cards[1][3])][-2:]
        self.assertEqual([m.splitlines()[0] for m in metas], ["Core · Blue", "SS27 · Blue"])

    def test_missing_exports_are_named_with_reasons(self):
        words = self.env["package_contents"]([{"capability": "project"}, {"capability": "thumbnail"},
                                               *[{"capability": "schematic"}] * 4, {"capability": "patterns"}])
        self.assertEqual(words, ["CLO project", "picture", "4 views", "pattern and fabric details"])

    def test_photo_tiles_replaced_and_cleaned_up(self):
        png = self.env["empty_photo"]()
        self.assertTrue(png.startswith(b"\x89PNG"))
        view = self.gallery(lambda url: png if url == "image1" else None)
        photo = view.cards[0][1]
        def last_path():
            return Path([c.args[1] for c in self.gui.SetWidgetValue.call_args_list if c.args[0] == photo][-1])
        self.assertEqual(last_path().read_bytes(), png)
        self.assertNotEqual(last_path(), view.blank)
        view.search_changed("karst")
        self.assertEqual(last_path(), view.blank)
        self.assertEqual(view.visible[0]["id"], "s6")
        view.expires = 0
        self.assertFalse(view.valid())
        self.gui.CloseWindow.assert_called_with(view.window)
        view.dispose()
        self.assertFalse(view.blank.exists())

    def test_late_photo_cannot_replace_a_new_search(self):
        release = Event()
        png = self.env["empty_photo"]()

        def slow_photo(url):
            if url == "image2":
                release.wait(3)
            return png

        view = self.gallery(slow_photo)
        self.addCleanup(release.set)
        first = view.cards[0][1]
        view.search_changed("Karst")
        self.assertNotIn(first, view.painted)
        task = view.jobs["image2"]
        view.search_changed("Ada")
        release.set()
        task.result(timeout=2)
        view.retry_photos()
        self.assertEqual(view.painted[first], "image1")
        self.assertEqual(view.visible[0]["name"], "Ada")

    def test_thumbnail_sources_and_size_are_bounded(self):
        import base64
        read = self.env["fetch_photo"]
        origin = "https://storage.test"
        photo = self.env["empty_photo"]()
        embedded = "data:image/png;base64," + base64.b64encode(photo).decode()
        self.assertEqual(read(embedded, origin), photo)
        self.env["build_opener"] = Mock()
        for url in ["file:///test.png", "https://other.test/style.jpg", origin + "/storage/v1/object/private/test",
                    "https://cdn.shopify.com.example.org/s/files/1.jpg"]:
            self.assertIsNone(read(url, origin))
        self.env["build_opener"].assert_not_called()
        response = self.env["build_opener"].return_value.open.return_value
        response.__enter__ = Mock(return_value=response)
        response.__exit__ = Mock(return_value=False)
        url = origin + "/storage/v1/object/public/venia-photos/style.jpg"
        for data in [photo + b"x" * (3 * 1024 * 1024), b"<html>"]:
            response.read.return_value = data
            self.assertIsNone(read(url, origin))
        response.read.return_value = photo
        self.assertEqual(read(url, origin), photo)

    def test_library_refuses_untrusted_url_or_oversized_files(self):
        for url, size in [("https://example.org/object", 4),
                          ("https://storage.test/storage/v1/object/sign/venia-clo-connect/revisions/x", 300*1024*1024)]:
            with self.assertRaises(ValueError):
                self.env["fetch_revision"]({"url": url, "bytes": size}, "https://storage.test", self.host.folder / "no.zip")

    def test_native_buttons_fit_fixed_height(self):
        self.advance()
        self.advance()
        buttons = self.gui.AddButton.call_args_list
        labels = [c.args[1] for c in buttons]
        labels.extend(c.args[1] for c in self.gui.SetWidgetText.call_args_list
                      if any(c.args[0] is b.args[2] for b in buttons))
        self.assertIn("Send test upload", labels)
        for label in labels:
            self.assertEqual(label.splitlines(), [label])
            self.assertEqual(label, label.strip())

    def test_review_then_explicit_send_and_auto_open(self):
        self.gui.CreateDockPanel.assert_called_once()
        self.advance()
        self.assertTrue(self.browser.open.call_args.args[0].startswith(PREVIEW + "/modules/clo-connect/#"))
        self.advance()
        shown = " ".join(self.gui.SetWidgetText.call_args.args[1].split())
        # Build 1046: plain words for what goes to coreOS.
        self.assertIn("Includes CLO project, picture, pattern DXF, 3D model", shown)
        self.assertIn("4 views, 4 views without avatar", shown)
        self.assertNotIn("Not included", shown)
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
            self.assertIn("exports/schematic_garment/view3.png", package.namelist())
            self.assertIn("exports/pom/measurements.csv", package.namelist())
        self.advance()
        self.assertFalse(archive.exists())

    def test_live_site_connects_this_computer_for_a_day(self):
        # Build 1018: on the live site CLO shows a code you type in coreOS's
        # CLO module. One approval lasts 24 hours; each send gets its own
        # one-garment pairing, and a disconnect makes CLO ask again.
        import json, os, tempfile
        site = "https://creator.veniacollection.com"
        live = self.host.folder / "live"
        live.mkdir()
        build_download(live / "admin.zip", site)
        appdata = tempfile.TemporaryDirectory()
        self.addCleanup(appdata.cleanup)
        environ = patch.dict(os.environ, {"APPDATA": appdata.name})
        environ.start()
        self.addCleanup(environ.stop)
        self.gui.reset_mock()
        self.gui.AddButton.side_effect = lambda parent, label, callback: callback
        self.gui.AskConfirm.return_value = True
        self.gui.GetWidgetValue.return_value = ""
        self.gui.GetWidgetSelectedIndex.return_value = 0
        self.browser.reset_mock()
        env = {"__coreos_updated__": True}
        exec(compile((live / "coreos_clo_connect.py").read_bytes(), "coreos_clo_connect.py", "exec"), env)
        advance = self.gui.AddButton.call_args_list[0].args[2]
        sessions = {"approved": False}
        calls = []

        def server(_url, secret, action, size=None, extra=None):
            calls.append((secret, action, dict(extra or {})))
            if action == "hello":
                return {"state": "waiting", "code": "ABCD1234"}
            if action == "connected":
                if not sessions["approved"]:
                    return {"state": "waiting"}
                if sessions["approved"] == "ended":
                    return {"state": "ended"}
                return {"state": "approved", "live": True, "until": "2099-01-01T00:00:00Z"}
            if action == "products":
                return {"state": "approved", "products": [{"id": "s1", "name": "Ada", "code": "VN-1"},
                                                          {"id": "s2", "name": "Dinah", "code": "VN-2"}]}
            if action == "send":
                return {"state": "approved"}
            if action == "status":
                return {"state": "approved", "workspaceName": "VENIA", "workspace": "main", "style": "Dinah"}
            if action == "library":
                return {"state": "approved", **self.style_catalog()}
            raise AssertionError(action)

        env["device_request"] = Mock(side_effect=server)
        env["publish_package"] = Mock(return_value="receipt")
        advance()
        self.browser.open.assert_called_once_with(site + "/?cloOpen=1")
        self.assertIn("ABCD1234", " ".join(c.args[1] for c in self.gui.SetWidgetText.call_args_list))
        computer = calls[0][0]
        self.assertEqual(calls[0][1], "hello")
        self.assertIn("X-CLO-Computer", calls[0][2])
        # Not approved yet: nothing is packaged or sent.
        advance()
        self.assertNotIn("send", [c[1] for c in calls])
        env["library_request"] = Mock(side_effect=AssertionError("old library grant"))

        def tap(label, nth=-1):
            [c.args[2] for c in self.gui.AddButton.call_args_list if c.args[1] == label][nth]()

        def library_open():
            for _ in range(40):
                if self.gui.CreateToolWindow.call_count:
                    return
                time.sleep(0.05)
        sessions["approved"] = True
        advance()
        # Build 1041: CLO asks where to send in the coreOS library, read over
        # this computer's 24-hour connection (not the old browser grant).
        library_open()
        self.assertNotIn("send", [c[1] for c in calls])
        library = [c for c in calls if c[1] == "library"]
        self.assertEqual([(c[0], c[2]["X-CLO-Library"]) for c in library], [(computer, "catalog")])
        self.assertIn("Studio  /  Library", " ".join(str(c.args[0]) for c in self.gui.CreateToolWindow.call_args_list))
        self.gui.AskChoice.assert_not_called()
        tap("Send here", 2)       # Dinah, third card
        sent = [c for c in calls if c[1] == "send"]
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0][0], computer)
        self.assertEqual(sent[0][2]["X-CLO-Style"], "s2")
        send_secret = sent[0][2]["X-CLO-Send"]
        self.assertNotEqual(send_secret, computer)
        self.assertEqual([c[0] for c in calls if c[1] == "status"], [send_secret])
        saved = json.loads((Path(appdata.name) / "coreOS" / "clo-connect.json").read_text())
        self.assertEqual(saved["secret"], computer)
        # A later connect in the same day goes straight through: no new code, no browser.
        start_over = next(c.args[2] for c in self.gui.AddButton.call_args_list if c.args[1] == "Start over")
        start_over()
        calls.clear()
        advance()
        self.assertEqual(self.browser.open.call_count, 1)
        self.assertNotIn("hello", [c[1] for c in calls])
        self.assertEqual(len([c for c in calls if c[1] == "send"]), 1)
        self.assertNotEqual([c for c in calls if c[1] == "send"][0][2]["X-CLO-Send"], send_secret)
        # Build 1021: the same CLO file goes to the same product without asking.
        self.assertEqual(self.gui.CreateToolWindow.call_count, 1)
        self.assertEqual([c for c in calls if c[1] == "send"][0][2]["X-CLO-Style"], "s2")
        self.assertIn("Same product", " ".join(c.args[1] for c in self.gui.SetWidgetText.call_args_list[-3:]))
        memory = json.loads((Path(appdata.name) / "coreOS" / "clo-products.json").read_text())
        self.assertEqual([v["id"] for v in memory.values()], ["s2"])
        self.assertNotIn(self.host.current if hasattr(self.host, "current") else "", json.dumps(memory))
        # Change product sends this garment elsewhere and remembers the new pick.
        change = next(c.args[2] for c in self.gui.AddButton.call_args_list if c.args[1] == "Change product")
        calls.clear()
        change()
        tap("Cancel")
        self.assertEqual(calls, [])  # Cancel in the library changes nothing.
        change()
        tap("Send here", 1)       # Atlas, s1
        self.assertEqual(self.gui.CreateToolWindow.call_count, 1)  # the same window, not a new one
        self.assertEqual([c[1] for c in calls], ["send", "status"])
        self.assertEqual(calls[0][2]["X-CLO-Style"], "s1")
        memory = json.loads((Path(appdata.name) / "coreOS" / "clo-products.json").read_text())
        self.assertEqual([v["id"] for v in memory.values()], ["s1"])
        env["library_request"].assert_not_called()
        # Disconnected in coreOS: CLO forgets the computer and shows a new code.
        sessions["approved"] = "ended"
        start_over()
        calls.clear()
        advance()
        self.assertFalse((Path(appdata.name) / "coreOS" / "clo-connect.json").exists())
        self.assertEqual([c[1] for c in calls], ["connected", "hello"])
        self.assertNotEqual(calls[1][0], computer)
        self.assertEqual(self.browser.open.call_count, 2)

    def test_renderer_ignoring_visibility_does_not_publish_duplicate_views(self):
        def duplicate(path, *args):
            return [self.host.modules["export_api"].ExportThumbnail3D(path)]
        self.host.modules["export_api"].ExportTurntableImages = duplicate
        archive, manifest = self.env["prepare_package"](self.host.folder)
        self.assertIn({"capability": "schematic_garment", "status": "identical to original views"},
                      manifest["findings"])
        with ZipFile(archive) as package:
            self.assertFalse(any("schematic_garment" in name for name in package.namelist()))

    def test_avatar_restore_failure_blocks_package(self):
        def hide_only(shown, index):
            self.host.avatars[index] = False
        self.host.modules["utility_api"].SetShowHideAvatar = hide_only
        self.advance()
        self.advance()
        self.assertIn("Check your avatars", self.gui.SetWidgetText.call_args.args[1])
        self.env["publish_package"].assert_not_called()

    def test_library_adds_only_selected_asset(self):
        from types import SimpleNamespace
        archive, manifest = self.env["prepare_package"](self.host.folder)
        calls = []
        self.host.modules["ApiTypes"].ImportZPRJOption = SimpleNamespace
        self.host.modules["ApiTypes"].ImportDxfOption = SimpleNamespace
        self.host.modules["import_api"] = SimpleNamespace(
            ImportZprj=lambda path, opts: calls.append(("garment", opts)) or True,
            ImportDXF=lambda path, opts: calls.append(("pattern", opts)) or True)
        self.host.modules["fabric_api"].AddFabric = lambda path: calls.append(("fabric", Path(path).read_bytes())) or 0
        with ZipFile(archive) as package:
            assets = self.env["library_assets"](package)
            self.assertEqual(len(assets), 3)
            for label, item in assets:
                self.env["add_asset"](package, item, self.host.modules.__getitem__)
            with self.assertRaisesRegex(ValueError, "integrity"):
                self.env["add_asset"](package, dict(assets[0][1], sha256="bad"), self.host.modules.__getitem__)
        self.assertEqual(len(calls), 3)
        self.assertTrue(dict(calls)["garment"].bAppend)
        self.assertFalse(dict(calls)["garment"].bLoadAvatar)
        self.assertTrue(dict(calls)["pattern"].m_bAppend)
        self.assertEqual(dict(calls)["fabric"], b"material")

    def test_restore_failure_blocks_package(self):
        def only_enable(enabled):
            self.host.schematic = True
        self.host.modules["utility_api"].SetSchematicRender = only_enable
        self.advance()
        self.advance()
        self.assertIn("could not be restored", " ".join(self.gui.SetWidgetText.call_args.args[1].split()))
        self.env["publish_package"].assert_not_called()

    def test_preview_rejects_style_destination(self):
        self.destination["style"] = "Live sample"
        self.advance()
        self.advance()
        self.assertIn("Only test uploads", " ".join(self.gui.SetWidgetText.call_args.args[1].split()))
        self.assertFalse(self.host.dxf_bounds)
