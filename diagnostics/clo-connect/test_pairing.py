"""Browser checks for the real CLO approval page with a local Supabase fixture."""

from pathlib import Path
import shutil
import unittest
from urllib.parse import parse_qs, urlsplit

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[2]
DEVICE = "a" * 64


@unittest.skipUnless(sync_playwright and shutil.which("chromium"), "Requires Playwright and Chromium")
class PairingTests(unittest.TestCase):
    def setUp(self):
        playwright = sync_playwright().start()
        self.addCleanup(playwright.stop)
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        self.addCleanup(browser.close)
        self.page = browser.new_page(service_workers="block")
        self.page.set_default_timeout(5000)
        self.page.add_init_script("""
            localStorage.setItem('venia-sb-url', location.origin);
            localStorage.setItem('venia-sb-key', 'fixture');
            localStorage.setItem('sb-' + location.hostname.split('.')[0] + '-auth-token',
              JSON.stringify({access_token:'fake',refresh_token:'fake',
                expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'user'}}));
        """)
        self.approvals = []
        self.page.route("**/*", self.serve)

    def serve(self, route):
        url = urlsplit(route.request.url)
        path = url.path.strip("/")
        if path == "modules/clo-connect":
            path += "/index.html"
        if path.startswith(("modules/", "vendor/")) and (ROOT / path).is_file():
            return route.fulfill(path=ROOT / path)
        if path == "rest/v1/rpc/venia_clo_workspaces":
            return route.fulfill(json=[dict(id=w, name=w, can_publish=True) for w in ("studio", "pilot")])
        if path == "rest/v1/venia_entitlements":
            enabled = parse_qs(url.query)["tenant_id"] == ["eq.studio"]
            return route.fulfill(json=[dict(status="on", until=None)] if enabled else [])
        if path == "rest/v1/rpc/venia_clo_styles":
            return route.fulfill(json=[dict(id="style1", code="S1", name="Sample")])
        if path == "rest/v1/venia_clo_revisions":
            return route.fulfill(json=[])
        if path.startswith("rest/v1/rpc/venia_clo_approve"):
            self.approvals.append((path.split("/")[-1], route.request.post_data_json))
            return route.fulfill(json="ok")
        route.abort()

    def open_pairing(self, host="app.example"):
        self.page.goto("https://" + host + "/modules/clo-connect/#" + DEVICE)
        self.page.wait_for_selector("#approve:visible")
        self.assertEqual(self.page.inner_text("#approve"), "Approve test upload")

    def approve(self, rpc, workspace, **extra):
        self.page.click("#approve")
        self.page.wait_for_selector("#pair", state="hidden")
        self.assertEqual(self.approvals, [(rpc, dict(device=DEVICE, workspace=workspace, **extra))])

    def test_main_defaults_to_private_even_with_live_access(self):
        self.open_pairing()
        self.assertTrue(self.page.is_visible("#destination"))
        self.approve("venia_clo_approve_test", "studio")

    def test_live_requires_explicit_style(self):
        self.open_pairing()
        self.page.select_option("#destination", "style")
        self.assertTrue(self.page.is_disabled("#approve"))
        self.page.select_option("#style", "style1")
        self.approve("venia_clo_approve", "studio", style="style1")

    def test_switch_drops_previous_workspace_style(self):
        self.open_pairing()
        self.page.select_option("#destination", "style")
        self.page.select_option("#style", "style1")
        self.page.select_option("#company", "pilot")
        self.page.wait_for_selector("#test-destination:visible")
        self.assertFalse(self.page.is_visible("#destination"))
        self.approve("venia_clo_approve_test", "pilot")

    def test_preview_always_uses_tests(self):
        self.open_pairing("deploy-preview-1--example.netlify.app")
        self.assertFalse(self.page.is_visible("#destination"))
        self.approve("venia_clo_approve_test", "studio")
