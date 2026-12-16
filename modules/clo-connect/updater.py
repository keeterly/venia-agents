"""Build 1039: the CLO plug-in keeps itself current.

Keeter, Dec 16: "we should probably build the coreOS clo plugin as self
updating so we dont need to keep installing the plugin manually".

Each time the panel opens, it asks the coreOS site it belongs to which
plug-in is current (a small JSON file). When that differs from the copy that
is running, it downloads the new plug-in from the same site, checks it, keeps
it in the user's coreOS app-data folder and opens that instead. Offline, or
if anything about the download looks wrong, it opens the last good copy, or
the installed one. Only the site the plug-in was built for is ever asked,
over HTTPS with no redirects, so it trusts exactly what downloading the
plug-in from coreOS by hand trusts.
"""

import hashlib as _hashlib
import json as _json
import os as _os
from pathlib import Path as _Path
import re as _re
from urllib.request import HTTPRedirectHandler as _Redirects, build_opener as _opener

PANEL_FILE = "coreos_clo_connect.py"
MANIFEST_FILE = "clo-panel.json"
MAX_PANEL = 2 * 1024 * 1024


class _NoRedirects(_Redirects):
    def redirect_request(self, *_args, **_kwargs):
        return None


def update_folder():
    return _Path(_os.environ.get("APPDATA") or _Path.home()) / "coreOS" / "clo-plugin"


def _fetch(url, limit, timeout):
    with _opener(_NoRedirects()).open(url, timeout=timeout) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Too large.")
    return data


def _checked(data, panel_id, digest):
    """The plug-in code if it is exactly what the manifest describes, else None."""
    if _hashlib.sha256(data).hexdigest() != digest:
        return None
    text = data.decode("utf-8")
    if ('\n_COREOS_PANEL_ID = "%s"\n' % panel_id) not in text:
        return None
    compile(text, PANEL_FILE, "exec")
    return text


def newer_panel(site, running_id, fetch=_fetch, folder=None):
    """Return (code, build) of a newer plug-in to run, or None to keep this one."""
    folder = folder or update_folder()
    cached = None
    try:
        meta = _json.loads((folder / "current.json").read_text(encoding="utf-8"))
        text = _checked((folder / PANEL_FILE).read_bytes(), meta["id"], meta["sha256"])
        if text:
            cached = (meta, text)
    except (OSError, ValueError, KeyError, TypeError, SyntaxError, UnicodeDecodeError):
        cached = None
    try:
        manifest = _json.loads(_fetch_manifest(site, fetch))
        panel_id, digest = str(manifest["id"]), str(manifest["sha256"])
        if not (_re.fullmatch(r"[a-f0-9]{64}", panel_id) and _re.fullmatch(r"[a-f0-9]{64}", digest)):
            raise ValueError("Bad manifest.")
    except Exception:
        # Offline or the site did not answer: use the newest good copy we have.
        if cached and cached[0]["id"] != running_id:
            return cached[1], cached[0].get("build", "")
        return None
    if panel_id == running_id:
        return None
    build = str(manifest.get("build", ""))[:12]
    if cached and cached[0]["id"] == panel_id:
        return cached[1], build
    try:
        text = _checked(fetch(site + "/modules/clo-connect/downloads/" + PANEL_FILE, MAX_PANEL, 20),
                        panel_id, digest)
    except Exception:
        text = None
    if not text:
        return (cached[1], cached[0].get("build", "")) if cached and cached[0]["id"] != running_id else None
    try:
        folder.mkdir(parents=True, exist_ok=True)
        part = folder / (PANEL_FILE + ".part")
        part.write_text(text, encoding="utf-8")
        _os.replace(part, folder / PANEL_FILE)
        (folder / "current.json").write_text(_json.dumps({"id": panel_id, "sha256": digest, "build": build}),
                                             encoding="utf-8")
    except OSError:
        pass
    return text, build


def _fetch_manifest(site, fetch):
    return fetch(site + "/modules/clo-connect/downloads/" + MANIFEST_FILE, 4096, 4).decode("utf-8")


def forget_update(folder=None):
    folder = folder or update_folder()
    for name in ("current.json", PANEL_FILE):
        try:
            (folder / name).unlink()
        except OSError:
            pass


def run_current(site, running_id, scope, open_installed):
    """Open the newest plug-in. Code run from an update never updates again."""
    if scope.get("__coreos_updated__"):
        return open_installed()
    try:
        found = newer_panel(site, running_id)
    except Exception:
        found = None
    if not found:
        return open_installed()
    code, build = found
    try:
        exec(compile(code, PANEL_FILE, "exec"), {"__name__": "coreos_clo_connect", "__coreos_updated__": True,
                                                 "__coreos_build__": build})
    except Exception:
        # A newer copy that cannot open must never leave CLO without the panel.
        forget_update()
        open_installed()
