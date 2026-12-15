"""Bundle the native panel and shared evidence collector for CLO's script editor."""

import argparse
from pathlib import Path

from clo_panel import SITE, SUPABASE_URL, site_origin


def build(output, origin, supabase_url=SUPABASE_URL):
    repository = Path(__file__).resolve().parents[2]
    diagnostic = repository / "diagnostics/clo-connect"
    guard = '\nif __name__ == "__main__":\n'
    paths = [diagnostic / "clo_diagnostic.py", diagnostic / "run_clo_desktop.py",
             Path(__file__).with_name("library.py"), Path(__file__).with_name("style_browser.py"),
             Path(__file__).with_name("clo_panel.py")]
    sources = [path.read_text(encoding="utf-8").rsplit(guard, 1)[0] for path in paths]
    sources[1] = sources[1].replace("from clo_diagnostic import inspect_file, run_diagnostic, write_json\n", "")
    sources[-1] = sources[-1].replace("from run_clo_desktop import compare_dxf_exports, run_desktop\n", "")
    sources[-1] = sources[-1].replace("from library import choose_asset, pull_download\n", "")
    sources[-1] = sources[-1].replace("from style_browser import StyleBrowser\n", "")
    launch = "open_panel(%r, %r)" % (site_origin(origin), site_origin(supabase_url))
    script = "\n\n".join(sources) + "\n\n" + launch + "\n"
    compile(script, str(output), "exec")
    output.write_text(script, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--site", default=SITE)
    parser.add_argument("--supabase-url", default=SUPABASE_URL)
    args = parser.parse_args()
    build(args.output, args.site, args.supabase_url)
