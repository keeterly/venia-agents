"""Native CLO Connect publishing panel. Build the single-file launcher for CLO."""

import http.client
import json
import os
from pathlib import Path
from queue import Empty, Queue
import re
import secrets
import tempfile
from threading import Thread
from urllib.error import HTTPError
from urllib.parse import parse_qs, quote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import webbrowser
from zipfile import ZipFile

from run_clo_desktop import compare_dxf_exports, run_desktop

SITE = "https://creator.veniacollection.com"
SUPABASE_URL = "https://unxfaeqjskzzmhyrekqx.supabase.co"
TITLE = "coreOS Connect for CLO"
MAX_ARCHIVE = 250 * 1024 * 1024


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def site_origin(value):
    parsed = urlsplit(value.rstrip("/"))
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or parsed.path or parsed.query or parsed.fragment):
        raise ValueError("Enter the HTTPS address of your coreOS deployment.")
    return parsed.geturl()


def device_request(supabase_url, secret, action, size=None):
    headers = {"X-CLO-Device": secret}
    if size is not None:
        headers["X-CLO-Archive-Bytes"] = str(size)
    request = Request(supabase_url + "/functions/v1/clo-connect?action=" + action,
                      headers=headers, method="POST")
    try:
        with build_opener(NoRedirects()).open(request, timeout=15) as response:
            result = json.load(response)
    except HTTPError as error:
        try:
            result = json.load(error)
        except (ValueError, OSError):
            raise RuntimeError("Could not reach the coreOS Connect endpoint.") from None
        if not result.get("state"):
            raise RuntimeError(result.get("error") or "coreOS Connect request failed.") from None
    return result


def upload_archive(url, archive):
    endpoint = urlsplit(url)
    if (endpoint.scheme != "https" or not endpoint.hostname or endpoint.username or endpoint.password
            or not endpoint.path.startswith("/storage/v1/object/upload/sign/venia-clo-connect/staging/")
            or not parse_qs(endpoint.query).get("token")):
        raise ValueError("coreOS did not return a valid storage upload address.")
    connection = http.client.HTTPSConnection(endpoint.hostname, endpoint.port, timeout=90)
    try:
        with archive.open("rb") as body:
            connection.request("PUT", endpoint.path + "?" + endpoint.query, body=body, headers={
                "Content-Type": "application/zip", "Content-Length": str(archive.stat().st_size),
                "x-upsert": "false",
            })
            response = connection.getresponse()
            if not 200 <= response.status < 300:
                raise RuntimeError("Storage rejected the upload (HTTP %d). Retry the same package." % response.status)
    finally:
        connection.close()


STATE_MESSAGES = {
    "waiting": "Approve the workspace and Product style in the browser, then check the connection again.",
    "expired": "This connection expired. Click Connect to start again.",
    "revoked": "Publishing access changed. Check workspace access and connect again.",
    "missing_style": "The Product style is no longer available. Connect again and choose a style.",
    "incomplete": "The upload is incomplete. Click Publish to retry this package.",
    "different_archive": "This connection is linked to another package. Click Connect to start again.",
}


def require_published(result):
    state = result.get("state")
    if state != "published":
        raise RuntimeError(STATE_MESSAGES.get(state, "coreOS could not publish this package. Try again."))
    return result["id"]


def publish_package(supabase_url, secret, archive):
    prepared = device_request(supabase_url, secret, "prepare", archive.stat().st_size)
    if prepared.get("state") != "approved":
        return require_published(prepared)
    if not prepared.get("staged"):
        upload_archive(prepared.get("uploadUrl", ""), archive)
    return require_published(device_request(supabase_url, secret, "publish"))


def prepare_package(directory, collect=run_desktop):
    report_path = collect(directory)
    root = report_path.parent
    report = json.loads(report_path.read_text(encoding="utf-8"))
    captured = {}
    findings = []
    for entry in report["results"]:
        name = entry["capability"]
        if entry["status"] == "captured":
            captured[name] = entry
        elif entry["status"] != "not_run":
            findings.append({"capability": name, "status": entry["status"]})
    if "project" not in captured:
        raise RuntimeError("CLO could not export the native ZPRJ. Save a test copy and try again.")
    if report["desktop_probe"]["source_unchanged_on_disk"] is not True:
        raise RuntimeError("Could not confirm that the saved source file stayed intact. Check the source project.")
    if report["desktop_probe"]["active_project_matches_source"] is not True:
        raise RuntimeError("CLO changed the active project. Reopen the original project and prepare again.")
    manifest = {
        "schema": 1,
        "source_application": "CLO",
        "source_build": report["host_build"],
        "export_settings": {key: report["desktop_probe"][key] for key in ("native_project", "dxf")},
        "files": [],
        "findings": findings,
        "limitations": [
            "DXF grading and curve fidelity require review.",
            "GLB is a visual reference.",
            "Imported evidence requires review before updating manufacturing records.",
        ],
    }
    archive = directory / "garment.zip"
    with ZipFile(archive, "w", allowZip64=False) as output:
        for capability, entry in captured.items():
            if entry["kind"] == "read":
                files = [{k: entry[k] for k in ("path", "sha256", "bytes")}]
            else:
                files = entry["files"]
            for file in files:
                output.write(root / file["path"], file["path"])
                manifest["files"].append({"capability": capability, **file})
        output.writestr("manifest.json", json.dumps(manifest, indent=2))
    if archive.stat().st_size > MAX_ARCHIVE:
        raise RuntimeError("The package exceeds the 250 MiB pilot upload limit.")
    return archive, manifest


def open_panel(site=SITE, supabase_url=SUPABASE_URL):
    from hashlib import sha256

    import gui_api

    if not gui_api.IsGuiAvailable():
        raise RuntimeError("Open CLO’s desktop window to use coreOS Connect.")
    site = site_origin(site)
    supabase_url = site_origin(supabase_url)
    browser = site + "/modules/clo-connect/"
    window = gui_api.CreateToolWindow(TITLE, 535, 500)
    label = gui_api.AddLabel(window, "Connect to coreOS to choose your workspace and style.")
    actions = gui_api.AddRow(window)
    details = gui_api.AddTextArea(window, "", True)
    state = {"secret": None, "destination": None, "folder": None,
             "archive": None, "manifest": None, "worker": None, "receipt": None}
    results = Queue()
    buttons = {}

    def show(message):
        gui_api.SetWidgetText(label, message)

    def render():
        busy = state["worker"] is not None
        ready = state["destination"] is not None
        available = state["archive"] is not None and state["receipt"] is None
        for key, enabled in {
            "connect": not busy, "check": bool(state["secret"]) and not busy and not ready,
            "prepare": ready and not busy and not available and state["receipt"] is None,
            "publish": available and not busy,
            "progress": busy,
            "compare": not busy,
        }.items():
            gui_api.SetWidgetEnabled(buttons[key], enabled)

    def connect():
        state.update(secret=secrets.token_hex(32), destination=None, archive=None, manifest=None, receipt=None)
        state["folder"] = None
        device = sha256(state["secret"].encode("ascii")).hexdigest()
        webbrowser.open(browser + "#" + device)
        show("Confirm the code in coreOS, then click Check connection.")
        gui_api.SetWidgetValue(details, "Confirmation code: " + device[:8].upper() + "\n" + site)
        render()

    def check():
        try:
            result = device_request(supabase_url, state["secret"], "status")
            if result.get("state") == "approved":
                state["destination"] = result
                show("Connected. Save your project in CLO, then prepare the package.")
                gui_api.SetWidgetValue(details, "Workspace: " + result["workspaceName"] + "\nDestination: " + result["style"])
            else:
                show(STATE_MESSAGES.get(result.get("state"), "Start a new connection in CLO."))
        except Exception as error:
            show(str(error))
        render()

    def prepare():
        try:
            state["folder"] = tempfile.TemporaryDirectory(prefix="coreos-clo-")
            archive, manifest = prepare_package(Path(state["folder"].name))
            state.update(archive=archive, manifest=manifest)
            sizes = {}
            for item in manifest["files"]:
                suffix = Path(item["path"]).suffix.lstrip(".").upper()
                sizes[suffix] = sizes.get(suffix, 0) + 1
            target = state["destination"]
            lines = ["Workspace: " + target["workspaceName"], "Destination: " + target["style"],
                     "Package: " + ", ".join("%s × %d" % entry for entry in sorted(sizes.items())),
                     "Total: %.1f MiB" % (archive.stat().st_size / (1024 * 1024))]
            if "DXF" in sizes:
                lines.append("DXF grading and pattern geometry still need review.")
            lines.extend(item["capability"] + ": " + item["status"] for item in manifest["findings"])
            gui_api.SetWidgetValue(details, "\n".join(lines))
            show("Review the package, then click Publish.")
        except Exception as error:
            state["folder"] = None
            show(str(error))
        render()

    def progress():
        try:
            success, message = results.get_nowait()
        except Empty:
            show("Uploading to coreOS. You can keep working and check again shortly.")
            return
        state["worker"] = None
        if success:
            state.update(receipt=message, archive=None, folder=None)
            show("Published to coreOS.")
            gui_api.SetWidgetValue(details, "Revision: " + message)
        else:
            show(message)
        render()

    def publish():
        target = state["destination"]
        if not gui_api.AskConfirm(TITLE, "Publish this package to %s in %s?" %
                                  (target["style"], target["workspaceName"]), "Publish revision", "Cancel"):
            return
        secret, folder = state["secret"], state["folder"]
        archive_name = state["archive"].name

        def upload():
            # CLO host APIs stay on the GUI thread. Only HTTP and file reads run here.
            try:
                results.put((True, publish_package(supabase_url, secret, Path(folder.name) / archive_name)))
            except Exception as error:
                results.put((False, str(error)))

        state["worker"] = Thread(target=upload, daemon=True)
        state["worker"].start()
        show("Uploading to coreOS. Click Check upload for the result.")
        render()

    def revisions():
        target = state["destination"]
        webbrowser.open(browser + ("?workspace=" + quote(target["workspace"]) if target else ""))

    def compare():
        try:
            directory = Path(tempfile.mkdtemp(prefix="coreos-dxf-"))
            compare_dxf_exports(directory)
            show("Saved both DXFs for a local reimport comparison.")
            gui_api.SetWidgetValue(details, str(directory))
            if hasattr(os, "startfile"):
                os.startfile(str(directory))
        except Exception as error:
            show(str(error))

    for key, label_text, callback in [
        ("connect", "Connect", connect), ("check", "Check connection", check),
        ("prepare", "Prepare package", prepare), ("publish", "Publish", publish),
        ("progress", "Check upload", progress), ("revisions", "View revisions", revisions),
        ("compare", "Compare DXF exports", compare),
    ]:
        parent = actions if key in ("connect", "check", "prepare") else window
        buttons[key] = gui_api.AddButton(parent, label_text, callback)
    render()
    gui_api.ShowWindow(window)


if __name__ == "__main__":
    open_panel()
