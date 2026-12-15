"""Native CLO Connect publishing panel. Build the single-file launcher for CLO."""

import http.client
import importlib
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

from library import choose_asset, pull_download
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


def library_request(site, secret, action, **fields):
    request = Request(site + "/.netlify/functions/clo-library",
                      headers={"X-CLO-Library": secret, "Content-Type": "application/json"},
                      data=json.dumps(dict(action=action, **fields)).encode("utf-8"))
    with build_opener(NoRedirects()).open(request, timeout=15) as response:
        return json.load(response)


def fetch_revision(info, origin, path):
    size = int(info["bytes"])
    if not (0 < size <= MAX_ARCHIVE) or not info["url"].startswith(
            origin + "/storage/v1/object/sign/venia-clo-connect/revisions/"):
        raise ValueError("Unexpected library file.")
    with build_opener(NoRedirects()).open(info["url"], timeout=60) as response, path.open("wb") as out:
        while chunk := response.read(1024 * 1024):
            size -= len(chunk)
            if size < 0:
                raise ValueError("Unexpected library size.")
            out.write(chunk)
    if size:
        raise ValueError("Incomplete library file.")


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
    "waiting": "Approve in your browser, then try again.",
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
    for key in ("schematic", "schematic_garment"):
        settings = report["desktop_probe"][key]
        if settings.get("avatars_restored") is False:
            raise RuntimeError("Check your avatars in CLO. Their original visibility could not be restored.")
        if settings.get("restored") is False:
            raise RuntimeError("Check Schematic Render in CLO. Its original setting could not be restored.")
        if key in captured and len(captured[key]["files"]) < settings["requested_views"]:
            findings.append({"capability": key, "status": "incomplete"})
    if (report["desktop_probe"]["schematic_garment"].get("visible_before")
            and "schematic" in captured and "schematic_garment" in captured):
        # Some renderers can ignore viewport visibility. Never identify a
        # byte-for-byte repeat of the avatar views as a clean garment set.
        def image_hashes(key):
            return sorted(f["sha256"] for f in captured[key]["files"])
        if image_hashes("schematic") == image_hashes("schematic_garment"):
            del captured["schematic_garment"]
            findings.append({"capability": "schematic_garment", "status": "identical to original views"})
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
        "export_settings": {key: report["desktop_probe"][key] for key in ("native_project", "dxf", "schematic", "schematic_garment")},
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
    preview = bool(re.fullmatch(r"deploy-preview-\d+--[^.]+\.netlify\.app", urlsplit(site).hostname, re.I))
    dock = getattr(gui_api, "CreateDockPanel", None)
    window = (dock("CLO Connect", "right", "coreos_clo_connect") if dock else 0)
    if not window:
        window = gui_api.CreateToolWindow(TITLE, 410, 560)
    publish_group = gui_api.AddGroup(window, "Publish")
    header = gui_api.AddLabel(publish_group, "")
    meter = gui_api.AddProgressBar(publish_group, 0)
    details = gui_api.AddLabel(publish_group, "")
    results = Queue()
    state = {}

    def show(message):
        import textwrap
        lines = [textwrap.fill(line, 34) for line in message.replace("<", "‹").splitlines()]
        gui_api.SetWidgetText(details, "\n".join(lines))

    def step(name, title, action):
        state["step"] = name
        gui_api.SetWidgetText(header, title)
        gui_api.SetWidgetValue(meter, {"start": "0", "pair": "25", "review": "60", "upload": "85", "done": "100"}[name])
        # The native API exposes button text, not a pixel height property.
        gui_api.SetWidgetText(primary, action)
        gui_api.SetWidgetVisible(reset, name not in ("start", "upload"))
        gui_api.SetWidgetVisible(tools, name in ("start", "done"))
        gui_api.SetWidgetVisible(secondary, name != "upload")

    def start():
        if "folder" in state:
            state["folder"].cleanup()
        state.clear()
        gui_api.SetWidgetText(reset, "Start over")
        step("start", "Test upload" if preview else "Publish a revision", "Connect to coreOS")
        show(("Private test · No Product style will change." if preview else "Choose your style in coreOS.") +
             "\n\nSave your project, then connect to review the files before sending.")

    def connect():
        state["secret"] = secrets.token_hex(32)
        device = sha256(state["secret"].encode("ascii")).hexdigest()
        step("pair", "1 / 3   Approve in your browser", "Prepare saved project")
        state["code"] = device[:8].upper()
        show("Match this code in coreOS\n\n" + state["code"] + "\n\nReturn here after approval.")
        webbrowser.open(browser + "#" + device)

    def prepare():
        target = device_request(supabase_url, state["secret"], "status")
        if target.get("state") != "approved":
            show(state["code"] + "\n\n" + STATE_MESSAGES.get(target.get("state"), "Connect again."))
            return
        if preview and target["style"] != "Test upload":
            raise RuntimeError("Only test uploads are allowed in this preview. Start over.")
        folder = tempfile.TemporaryDirectory(prefix="coreos-clo-")
        try:
            archive, manifest = prepare_package(Path(folder.name))
        except Exception:
            folder.cleanup()
            raise
        state.update(folder=folder, archive=archive, destination=target)
        files = manifest["files"]
        formats = sorted({Path(f["path"]).suffix[1:].upper() for f in files})
        views = sum(f["capability"] == "schematic" for f in files)
        garment_views = sum(f["capability"] == "schematic_garment" for f in files)
        lines = [target["workspaceName"] + "  /  " + target["style"],
                 "CLO " + manifest["source_build"] + "  ·  %.1f MiB" % (archive.stat().st_size / 1048576),
                 "", "  ·  ".join(formats), "%d schematic views" % views, "%d garment-only views" % garment_views]
        if "DXF" in formats:
            lines.append("Check DXF grades and curves before use.")
        labels = {"pom": "Measurements", "glb": "3D model", "schematic": "Schematic views"}
        labels.update(schematic_garment="Garment-only views", digital_fabric="Fabric files")
        for item in manifest["findings"]:
            key = item["capability"]
            lines.append(labels.get(key, key.title()) + " — " + item["status"])
        state["summary"] = "\n".join(lines)
        step("review", "2 / 3   Review your package", "Send test upload" if preview else "Publish revision")
        show(state["summary"])

    def review_url(target, receipt=None):
        url = browser + "?workspace=" + quote(target["workspace"], safe="")
        return url + ("&revision=" + quote(receipt, safe="") if receipt else "")

    def publish():
        target = state["destination"]
        if not gui_api.AskConfirm(TITLE, "Send this package to %s in %s?" %
                                  (target["style"], target["workspaceName"]), "Send", "Cancel"):
            return
        secret, folder = state["secret"], state["folder"]
        filename = state["archive"].name

        def upload():
            # Keep the temporary directory alive even if the panel closes.
            try:
                receipt = publish_package(supabase_url, secret, Path(folder.name) / filename)
            except Exception as error:
                results.put((False, str(error)))
                return
            results.put((True, receipt))
            webbrowser.open(review_url(target, receipt))

        step("upload", "3 / 3   Sending to coreOS", "Check upload")
        show("Your revision will open in the browser when ready. You can keep working in CLO.")
        Thread(target=upload, daemon=True).start()

    def progress():
        try:
            success, message = results.get_nowait()
        except Empty:
            show("Still uploading. Your revision will open in coreOS when ready.")
            return
        if success:
            state["receipt"] = message
            state.pop("folder").cleanup()
            step("done", "Sent to coreOS", "View revision")
            gui_api.SetWidgetText(reset, "New upload")
            show("Revision " + message[:8] + "\n\n" + state["summary"])
        else:
            step("review", "Upload interrupted", "Retry upload")
            show(message + "\n\n" + state["summary"])

    def revisions():
        target = state.get("destination")
        webbrowser.open(review_url(target, state.get("receipt")) if target else browser)

    def compare():
        try:
            directory = Path(tempfile.mkdtemp(prefix="coreos-dxf-"))
            compare_dxf_exports(directory)
            if hasattr(os, "startfile"):
                os.startfile(str(directory))
            else:
                show(str(directory))
        except Exception as error:
            show(str(error) + "\n\n" + state.get("summary", ""))

    def advance():
        gui_api.SetWidgetEnabled(primary, False)
        try:
            {"start": connect, "pair": prepare, "review": publish,
             "upload": progress, "done": revisions}[state["step"]]()
        except Exception as error:
            show(str(error))
        finally:
            gui_api.SetWidgetEnabled(primary, True)

    def pull():
        try:
            result = pull_download(gui_api, importlib.import_module)
            if result:
                show(result + "\n\nReview the project before saving.")
        except Exception as error:
            show("Import stopped. " + str(error))

    # Library approval is independent of the publish destination. Keep its
    # secret only in this panel and perform all network work off the UI thread.
    session = {}
    pending = Queue()

    def library_status(message, action="Find a style"):
        import textwrap
        gui_api.SetWidgetText(library_note, "\n".join(textwrap.fill(line, 34) for line in message.splitlines()))
        gui_api.SetWidgetText(search_button, action)

    def lookup(action, **fields):
        session["pending"] = True
        secret = session["secret"]
        progress_label = {"download": "Downloading files…", "styles": "Searching styles…",
                          "revisions": "Finding revisions…"}[action]
        library_status(progress_label + " Check again in a moment.", "Check library")

        def worker():
            folder = None
            try:
                result = library_request(site, secret, action, **fields)
                if action == "download":
                    folder = tempfile.TemporaryDirectory(prefix="coreos-library-")
                    path = Path(folder.name) / ("clo-" + fields["revision"] + ".zip")
                    fetch_revision(result, supabase_url, path)
                    result = (folder, path)
                pending.put((action, result))
            except HTTPError as error:
                if folder:
                    folder.cleanup()
                pending.put(("expired" if error.code == 403 else "error", None))
            except Exception:
                if folder:
                    folder.cleanup()
                pending.put(("error", None))

        task = Thread(target=worker, daemon=True)
        task.start()
        # Fast lookups show their choices immediately. CLO requires all widget
        # calls on the main thread, so never wait on a slow network or download.
        task.join(timeout=0.25)
        if not task.is_alive():
            find_style()

    def select_style(result):
        matches = result["styles"]
        if not matches:
            library_status("No matches. Try a different name or code.")
            return
        labels = [" · ".join(filter(None, (s["code"], s["name"]))) for s in matches]
        choice = gui_api.AskChoice("coreOS styles", result["workspace"] + " · Choose a style", labels, 0)
        if choice.accepted:
            session["label"] = labels[choice.selectedIndex]
            lookup("revisions", style=matches[choice.selectedIndex]["id"])

    def find_style():
        if not session.get("secret"):
            session["secret"] = secrets.token_hex(32)
            device = sha256(session["secret"].encode("ascii")).hexdigest()
            library_status("Approve " + device[:8].upper() + " in coreOS, then search here.", "Search styles")
            webbrowser.open(browser + "?library=1#" + device)
            return
        if not session.get("pending"):
            lookup("styles", query=gui_api.GetWidgetValue(query).strip()[:120])
            return
        try:
            action, result = pending.get_nowait()
        except Empty:
            library_status("Still working. Check again shortly.", "Check library")
            return
        session.pop("pending")
        library_status("Search by style name or code.")
        if action == "styles":
            select_style(result)
        elif action == "revisions":
            revisions_list = result["revisions"]
            if not revisions_list:
                library_status(session["label"] + "\nNo CLO revisions for this style.")
                return
            labels = [r["created_at"][:16].replace("T", " ") + " UTC · " + r["id"][:8] for r in revisions_list]
            choice = gui_api.AskChoice(session["label"], "Choose a revision · newest first", labels, 0)
            if choice.accepted:
                lookup("download", revision=revisions_list[choice.selectedIndex]["id"])
        elif action == "download":
            folder, path = result
            with folder:
                message = choose_asset(path, gui_api, importlib.import_module)
                if message:
                    library_status(message + "\nReview before saving.")
        elif action == "expired":
            session.clear()
            library_status("Check approval or reconnect.", "Reconnect library")
        else:
            library_status("Library request failed. Try again or use Downloads.")

    def browse():
        try:
            find_style()
        except Exception as error:
            library_status("Library stopped. " + str(error))

    primary = gui_api.AddButton(publish_group, "Connect to coreOS", advance)
    reset = gui_api.AddButton(publish_group, "Start over", start)
    gui_api.AddSeparator(window)
    tools = gui_api.AddGroup(window, "Library")
    library_note = gui_api.AddLabel(tools, "Search by style name or code.")
    query = gui_api.AddTextInput(tools, "", "Style name or code")
    search_button = gui_api.AddButton(tools, "Find a style", browse)
    gui_api.AddButton(tools, "Add from Downloads", pull)
    secondary = gui_api.AddGroup(window, "Tools")
    gui_api.AddButton(secondary, "View uploads in coreOS", revisions)
    gui_api.AddButton(secondary, "Compare DXF exports", compare)
    start()
    gui_api.ShowWindow(window)


if __name__ == "__main__":
    open_panel()
