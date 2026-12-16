"""Bundle the native panel and shared evidence collector for CLO's script editor."""

import argparse
from hashlib import sha256
import json
from pathlib import Path

from clo_panel import SITE, SUPABASE_URL, site_origin


def build(output, origin, supabase_url=SUPABASE_URL):
    repository = Path(__file__).resolve().parents[2]
    diagnostic = repository / "diagnostics/clo-connect"
    guard = '\nif __name__ == "__main__":\n'
    paths = [Path(__file__).with_name("updater.py"), diagnostic / "clo_diagnostic.py", diagnostic / "run_clo_desktop.py",
             Path(__file__).with_name("library.py"), Path(__file__).with_name("style_browser.py"),
             Path(__file__).with_name("clo_panel.py")]
    sources = [path.read_text(encoding="utf-8").rsplit(guard, 1)[0] for path in paths]
    sources[2] = sources[2].replace("from clo_diagnostic import inspect_file, run_diagnostic, write_json\n", "")
    sources[-1] = sources[-1].replace("from run_clo_desktop import compare_dxf_exports, run_desktop\n", "")
    sources[-1] = sources[-1].replace("from library import choose_asset, pull_download\n", "")
    sources[-1] = sources[-1].replace("from style_browser import StyleBrowser\n", "")
    site, supabase = site_origin(origin), site_origin(supabase_url)
    # Build 1039: the plug-in opens the newest copy from its own coreOS site.
    # Its id is the hash of everything else in the file, so any change to the
    # plug-in (or the site it talks to) makes CLO fetch it on the next open.
    launch = ("_COREOS_PANEL_ID = \"%s\"\n"
              "run_current(%r, _COREOS_PANEL_ID, globals(), lambda: open_panel(%r, %r))\n")
    body = "\n\n".join(sources) + "\n\n"
    panel_id = sha256((body + launch % ("", site, site, supabase)).encode("utf-8")).hexdigest()
    script = body + launch % (panel_id, site, site, supabase)
    compile(script, str(output), "exec")
    output.write_text(script, encoding="utf-8")
    return panel_id


def write_manifest(panel, build=""):
    """clo-panel.json: which plug-in is current, so CLO can update itself."""
    data = panel.read_bytes()
    panel_id = data.decode("utf-8").rsplit('\n_COREOS_PANEL_ID = "', 1)[1][:64]
    manifest = panel.with_name("clo-panel.json")
    manifest.write_text(json.dumps({"id": panel_id, "sha256": sha256(data).hexdigest(),
                                    "bytes": len(data), "build": str(build)}), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--site", default=SITE)
    parser.add_argument("--supabase-url", default=SUPABASE_URL)
    args = parser.parse_args()
    build(args.output, args.site, args.supabase_url)
