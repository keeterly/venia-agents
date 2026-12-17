"""Native CLO Connect publishing panel. Build the single-file launcher for CLO."""

import base64
import http.client
import importlib
import json
import os
from pathlib import Path
from queue import Empty, Queue
import re
import secrets
import socket
import tempfile
import time
from threading import Thread
from urllib.error import HTTPError
from urllib.parse import parse_qs, quote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import webbrowser
from zipfile import ZipFile

from library import choose_asset, pull_download
from style_browser import StyleBrowser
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


def chosen_index(choice):
    """Build 1038: CLO's AskChoice answers with a CloApiGuiChoiceResult
    (accepted, selectedIndex), not a number. None means nothing was picked."""
    if choice is None or isinstance(choice, bool):
        return None
    if isinstance(choice, int):
        return choice if choice >= 0 else None
    if not getattr(choice, "accepted", False):
        return None
    try:
        index = int(getattr(choice, "selectedIndex", -1))
    except (TypeError, ValueError):
        return None
    return index if index >= 0 else None


class LibraryEnded(Exception):
    """The computer's 24-hour connection ended, was disconnected or is gone."""


class LibraryWaiting(Exception):
    """The computer's code has not been typed in coreOS yet."""


def computer_library(supabase_url, secret, action, revision=None, style=None):
    # Build 1039: browsing rides on the same 24-hour computer connection as
    # sending, through coreOS's own CLO endpoint, so it no longer stops after
    # 30 minutes or breaks when the plug-in's site address differs.
    extra = {"X-CLO-Library": action}
    if revision:
        extra["X-CLO-Revision"] = revision
    if style:
        extra["X-CLO-Style"] = style
    result = device_request(supabase_url, secret, "library", extra=extra)
    state = result.get("state")
    if state == "waiting":
        raise LibraryWaiting()
    if state != "approved":
        raise LibraryEnded(state)
    return result


def fetch_photo(url, origin):
    # Product uploads are public JPEG/PNG files. No desktop grant, arbitrary
    # external URLs, redirects or local paths are passed to the image loader.
    limit = 3 * 1024 * 1024
    if url.startswith(("data:image/png;base64,", "data:image/jpeg;base64,")):
        if len(url) > 240000:
            return None
        data = base64.b64decode(url.split(",", 1)[1], validate=True)
    else:
        if not url.startswith((origin + "/storage/v1/object/public/venia-photos/",
                               "https://cdn.shopify.com/s/files/")):
            return None
        with build_opener(NoRedirects()).open(url, timeout=5) as response:
            data = response.read(limit + 1)
    if len(data) <= limit and data.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")):
        return data
    return None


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


def device_request(supabase_url, secret, action, size=None, extra=None):
    headers = {"X-CLO-Device": secret}
    if size is not None:
        headers["X-CLO-Archive-Bytes"] = str(size)
    headers.update(extra or {})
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


# Build 1018: a computer approved in coreOS's CLO module stays connected for
# 24 hours. Its secret is kept only on this computer, in the user's own
# app-data folder, and coreOS can end it any time with Disconnect.
def computer_file():
    return Path(os.environ.get("APPDATA") or Path.home()) / "coreOS" / "clo-connect.json"


def load_computer():
    try:
        data = json.loads(computer_file().read_text(encoding="utf-8"))
        if re.fullmatch(r"[a-f0-9]{64}", str(data.get("secret", ""))) and float(data.get("until", 0)) > time.time():
            return data["secret"]
    except (OSError, ValueError, TypeError, AttributeError):
        pass
    return None


def save_computer(secret, until):
    try:
        stamp = time.time() + 86400
        if until:
            from datetime import datetime
            stamp = min(stamp, datetime.fromisoformat(str(until).replace("Z", "+00:00")).timestamp())
        path = computer_file()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"secret": secret, "until": stamp}), encoding="utf-8")
    except (OSError, ValueError):
        pass


def forget_computer():
    try:
        computer_file().unlink()
    except OSError:
        pass


# Build 1021: the first send of a CLO file picks its product; later sends of
# the same file go to it without asking. Kept on this computer only, by a hash
# of the workspace and the file's path, and never sent to coreOS.
def product_memory_file():
    return Path(os.environ.get("APPDATA") or Path.home()) / "coreOS" / "clo-products.json"


def project_key(workspace):
    try:
        raw = importlib.import_module("utility_api").GetProjectFilePath()
        if not raw or raw == "NULL":
            return ""
        path = str(Path(raw).resolve()).lower()
    except Exception:
        return ""
    from hashlib import sha256
    return sha256((str(workspace) + "|" + path).encode("utf-8")).hexdigest()


def load_products_memory():
    try:
        data = json.loads(product_memory_file().read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def recall_product(key):
    entry = load_products_memory().get(key) if key else None
    return entry.get("id") if isinstance(entry, dict) and isinstance(entry.get("id"), str) else None


def recent_products(limit=6):
    """Build 1041: products this computer sent to lately, newest first."""
    out = []
    for _key, entry in sorted(load_products_memory().items(), key=lambda item: -float((item[1] or {}).get("at", 0))):
        pid = entry.get("id") if isinstance(entry, dict) else None
        if isinstance(pid, str) and pid not in out:
            out.append(pid)
        if len(out) >= limit:
            break
    return out


def remember_product(key, product_id):
    if not key:
        return
    data = load_products_memory()
    if product_id:
        data[key] = {"id": product_id, "at": time.time()}
    else:
        data.pop(key, None)
    # Keep the newest 300 files.
    keep = sorted(data.items(), key=lambda item: -float((item[1] or {}).get("at", 0)))[:300]
    try:
        path = product_memory_file()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(dict(keep)), encoding="utf-8")
    except OSError:
        pass


def computer_name():
    return re.sub(r"[^A-Za-z0-9 ._()-]", "", socket.gethostname() or "")[:60]


STATE_MESSAGES = {
    "waiting": "Type the code in coreOS (open CLO there), approve it, then try again.",
    "ended": "This computer was disconnected in coreOS. Click Start over to connect again.",
    "expired": "This connection expired. Click Connect to start again.",
    "revoked": "Publishing access changed. Check workspace access and connect again.",
    "missing_style": "That product is no longer in coreOS. Connect again and choose another.",
    "incomplete": "Sending didn't finish. Click Try again to send the same garment.",
    "different_archive": "This connection belongs to another garment. Click Start over and connect again.",
}


def require_published(result):
    state = result.get("state")
    if state != "published":
        raise RuntimeError(STATE_MESSAGES.get(state, "coreOS couldn't take this version. Try again."))
    return result["id"]


def publish_package(supabase_url, secret, archive):
    prepared = device_request(supabase_url, secret, "prepare", archive.stat().st_size)
    if prepared.get("state") != "approved":
        return require_published(prepared)
    if not prepared.get("staged"):
        upload_archive(prepared.get("uploadUrl", ""), archive)
    return require_published(device_request(supabase_url, secret, "publish"))


# Build 1046: what each export is, in words.
EXPORT_NAMES = {"project": "CLO project", "thumbnail": "picture", "dxf": "pattern DXF", "glb": "3D model",
                "pom": "measurements", "digital_fabric": "fabric files", "schematic": "views",
                "schematic_garment": "views without avatar"}


def package_contents(files):
    counts = {}
    for f in files:
        counts[f["capability"]] = counts.get(f["capability"], 0) + 1
    words = []
    for key in ("project", "thumbnail", "dxf", "glb", "pom", "digital_fabric", "schematic", "schematic_garment"):
        if key in counts:
            many = key in ("schematic", "schematic_garment")
            words.append(("%d " % counts[key] if many else "") + EXPORT_NAMES[key])
    if any(key not in EXPORT_NAMES for key in counts):
        words.append("pattern and fabric details")
    return words or ["nothing yet"]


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
            finding = {"capability": name, "status": entry["status"]}
            if entry.get("detail"):
                # Build 1047: keep CLO's reason so the panel and coreOS can say why.
                finding["detail"] = " ".join(str(entry["detail"]).split())[:160]
            findings.append(finding)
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


def compact_name(product):
    label = " · ".join(str(x) for x in (product.get("code"), product.get("name")) if x)
    return label[:60] or str(product.get("id", ""))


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
    # Build 955: one word for one thing. CLO sends a "version" to coreOS.
    publish_group = gui_api.AddGroup(window, "Send to coreOS")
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
        # Build 1038: Your products stays in reach while you connect and check.
        gui_api.SetWidgetVisible(tools, name != "upload")
        gui_api.SetWidgetVisible(secondary, name != "upload")
        gui_api.SetWidgetVisible(change, name == "review" and bool(state.get("products")) and bool(state.get("computer")))

    def start():
        if "folder" in state:
            state["folder"].cleanup()
        state.clear()
        gui_api.SetWidgetText(reset, "Start over")
        step("start", "Test upload" if preview else "Send a version", "Connect to coreOS")
        show(("Private test. No product will change." if preview else
              "In coreOS you pick the product, or Not linked yet.") +
             "\n\nSave your project, then connect. You check the files before anything is sent.")

    def connect():
        if preview:
            return connect_in_browser()
        # Build 1018: approve this computer once in coreOS's CLO module; it
        # stays connected for 24 hours, so later sends go straight through.
        saved = load_computer()
        if saved:
            try:
                if device_request(supabase_url, saved, "connected").get("state") == "approved":
                    state["computer"] = saved
                    step("pair", "1 / 3   Connected for today", "Check my garment")
                    return prepare()
            except Exception:
                pass
            forget_computer()
        state["computer"] = secrets.token_hex(32)
        answer = device_request(supabase_url, state["computer"], "hello", extra={"X-CLO-Computer": computer_name()})
        if answer.get("state") == "approved":
            step("pair", "1 / 3   Connected for today", "Check my garment")
            return prepare()
        state["code"] = answer.get("code") or sha256(state["computer"].encode("ascii")).hexdigest()[:8].upper()
        step("pair", "1 / 3   Approve in coreOS", "Check my garment")
        show("In coreOS, open CLO and type this code\n\n" + state["code"] +
             "\n\nOne approval connects this computer for 24 hours. Then click Check my garment.")
        webbrowser.open(site + "/?cloOpen=1")

    def connect_in_browser():
        # Preview sites keep the browser approval for private test uploads.
        # Build 956: one approval covers sending and browsing your products.
        state["secret"] = secrets.token_hex(32)
        device = sha256(state["secret"].encode("ascii")).hexdigest()
        step("pair", "1 / 3   Approve in your browser", "Check my garment")
        state["code"] = device[:8].upper()
        if not session.get("secret"):
            session["secret"] = state["secret"]
        show("Match this code in coreOS\n\n" + state["code"] + "\n\nReturn here after approving.")
        webbrowser.open(browser + "#" + device)

    def send_from_computer():
        computer = state["computer"]
        answer = device_request(supabase_url, computer, "connected")
        if answer.get("state") != "approved":
            show(state.get("code", "") + "\n\n" + STATE_MESSAGES.get(answer.get("state"), "Connect again."))
            if answer.get("state") in ("ended", "expired", "revoked"):
                forget_computer()
            return False
        save_computer(computer, answer.get("until"))
        state.pop("products", None)
        state.pop("remembered", None)
        if state.get("ask"):
            return check_new_product()
        if answer.get("live"):
            products = device_request(supabase_url, computer, "products").get("products") or []
            if products:
                state["products"] = products
                state["project_key"] = project_key(answer.get("workspace", ""))
                known = recall_product(state["project_key"])
                if any(p.get("id") == known for p in products):
                    state["remembered"] = True
                    return send_to(known)
                # Build 1041: choose in the coreOS library, not a long list.
                library_pick(picked_for_send, can_new=True)
                show("Choose where this garment goes in the coreOS library window.")
                return False
        return send_to("")

    def picked_for_send(choice):
        try:
            if choice is None:
                show("Nothing was sent. Click Check my garment when you're ready.")
                return
            if isinstance(choice, dict) and choice.get("new"):
                return ask_new_product(choice)
            style = choice["id"] if isinstance(choice, dict) else ""
            if style:
                remember_product(state.get("project_key", ""), style)
            if send_to(style):
                finish_prepare()
        except Exception as error:
            show(str(error))

    def ask_new_product(choice):
        # Build 1042: coreOS makes the product once someone there chooses
        # Create product; then Check my garment sends to it.
        answer = device_request(supabase_url, state["computer"], "new-product", extra={
            "X-CLO-New": "ask", "X-CLO-Name": quote(choice["name"], safe=""),
            "X-CLO-Season": quote(choice.get("season", ""), safe=""),
            "X-CLO-Category": quote(choice.get("category", ""), safe=""), "X-CLO-Computer": computer_name()})
        if answer.get("state") != "approved":
            show(STATE_MESSAGES.get(answer.get("state"), answer.get("error") or "Connect again."))
            return
        state["ask"] = {"id": answer["ask"], "name": answer.get("name") or choice["name"]}
        show("In coreOS, open CLO and choose Create product for " + state["ask"]["name"] +
             ". Then click Check my garment here.")
        webbrowser.open(site + "/?cloOpen=1")

    def check_new_product():
        ask = state["ask"]
        answer = device_request(supabase_url, state["computer"], "new-product",
                                extra={"X-CLO-New": "check", "X-CLO-Ask": ask["id"]})
        result = answer.get("state")
        if result in ("dismissed", "expired", "missing"):
            state.pop("ask")
            show(ask["name"] + " wasn't made in coreOS. Click Check my garment to choose again.")
            return False
        if result != "approved":
            show(STATE_MESSAGES.get(result, "Connect again."))
            return False
        if not answer.get("done") or not answer.get("style"):
            show("Waiting for coreOS. Open CLO there and choose Create product for " + ask["name"] +
                 ", then click Check my garment here.")
            return False
        try:
            sent = send_to(answer["style"])
        except RuntimeError as error:
            if "no longer in coreOS" in str(error):
                show("coreOS is still saving " + ask["name"] + ". Click Check my garment again in a moment.")
                return False
            raise
        if sent:
            state.pop("ask")
            remember_product(state.get("project_key", ""), answer["style"])
        return sent

    def send_to(style):
        state["secret"] = secrets.token_hex(32)
        state["style"] = style
        sent = device_request(supabase_url, state["computer"], "send",
                              extra={"X-CLO-Send": state["secret"], "X-CLO-Style": style})
        if sent.get("state") != "approved":
            show(STATE_MESSAGES.get(sent.get("state"), sent.get("error") or "Connect again."))
            return False
        return True

    def change_product():
        # Build 1021: send this garment somewhere else, and remember that.
        # Build 1041: chosen in the coreOS library window.
        if state.get("step") != "review" or not state.get("products") or not state.get("computer"):
            return
        library_pick(changed_to, can_new=False)
        show("Choose where this garment goes in the coreOS library window.\n\n" + state["summary"])

    def changed_to(choice):
        try:
            if choice is None or state.get("step") != "review":
                if state.get("summary"):
                    show(state["summary"])
                return
            style = choice["id"] if isinstance(choice, dict) and not choice.get("new") else ""
            if style == (state.get("style") or ""):
                show(state["summary"])
                return
            if not send_to(style):
                return
            remember_product(state.get("project_key", ""), style)
            state["remembered"] = False
            target = device_request(supabase_url, state["secret"], "status")
            if target.get("state") != "approved":
                show(STATE_MESSAGES.get(target.get("state"), "Connect again."))
                return
            place = "Not linked yet" if target["style"] == "Test upload" else target["style"]
            lines = state["summary"].split("\n")
            lines[0] = target["workspaceName"] + "  /  " + place
            lines = [line for line in lines if not line.startswith("Same product as")]
            state.update(destination=target, place=place, summary="\n".join(lines))
            show(state["summary"])
        except Exception as error:
            show(str(error))

    def prepare():
        if state.get("computer"):
            if not send_from_computer():
                return
        finish_prepare()

    def finish_prepare():
        target = device_request(supabase_url, state["secret"], "status")
        if target.get("state") != "approved":
            show(state.get("code", "") + "\n\n" + STATE_MESSAGES.get(target.get("state"), "Connect again."))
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
        place = "Not linked yet" if target["style"] == "Test upload" else target["style"]
        files = manifest["files"]
        lines = [target["workspaceName"] + "  /  " + place,
                 "CLO " + manifest["source_build"] + "  ·  %.1f MB" % (archive.stat().st_size / 1048576)]
        # Build 1046: say what goes to coreOS in plain words, and what CLO
        # left out with its reason (Build 1047), not a list of file types.
        lines += ["", "Includes " + ", ".join(package_contents(files)) + "."]
        missing = [item for item in manifest["findings"] if item["capability"] in EXPORT_NAMES]
        if missing:
            lines += ["", "Not included: " + ", ".join(EXPORT_NAMES[i["capability"]] for i in missing) + "."]
            for item in missing:
                if item.get("detail"):
                    lines.append(EXPORT_NAMES[item["capability"]].capitalize() + ": " + item["detail"][:90])
        if any(f["capability"] == "dxf" for f in files):
            lines += ["", "Check DXF grades and curves before use."]
        if state.get("remembered"):
            lines.insert(1, "Same product as this file's last send. Change product to pick another.")
        state["summary"] = "\n".join(lines)
        state["place"] = place
        step("review", "2 / 3   Check before sending", "Send test upload" if preview else "Send")
        show(state["summary"])

    def review_url(target, receipt=None):
        # Build 957: open the version in coreOS itself (Product > 3D). Test
        # previews keep the standalone page, which only lists test versions.
        if preview:
            url = browser + "?workspace=" + quote(target["workspace"], safe="")
            return url + ("&revision=" + quote(receipt, safe="") if receipt else "")
        if not receipt:
            return site + "/?cloOpen=1"
        return site + "/?cloWorkspace=" + quote(target["workspace"], safe="") + "&cloRevision=" + quote(receipt, safe="")

    def publish():
        target = state["destination"]
        if not gui_api.AskConfirm(TITLE, "Send this version to %s in %s?" %
                                  (state["place"], target["workspaceName"]), "Send", "Cancel"):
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
        show("It opens in your browser when it arrives. You can keep working in CLO.")
        Thread(target=upload, daemon=True).start()

    def progress():
        try:
            success, message = results.get_nowait()
        except Empty:
            show("Still sending. It opens in coreOS when it arrives.")
            return
        if success:
            state["receipt"] = message
            state.pop("folder").cleanup()
            step("done", "Sent to coreOS", "View in coreOS")
            gui_api.SetWidgetText(reset, "Send another")
            show("It's in coreOS now.\n\n" + state["summary"])
        else:
            step("review", "Sending stopped", "Try again")
            show(message + "\n\n" + state["summary"])

    def revisions():
        target = state.get("destination")
        webbrowser.open(review_url(target, state.get("receipt")) if target else
                        (browser if preview else site + "/?cloOpen=1"))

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

    def library_pick(pick, can_new):
        # Build 1041: sending picks a product in the same library window you
        # browse. It opens (or comes forward) in pick mode.
        gallery = session.get("gallery")
        if gallery and gallery.valid():
            gallery.set_pick(pick, can_new)
            gui_api.ShowWindow(gallery.window)
            return
        session["pick"] = (pick, can_new)
        if not session.get("pending"):
            session["secret"] = state["computer"]
            lookup("catalog")

    def drop_pick():
        waiting = session.pop("pick", None)
        if waiting:
            waiting[0](None)

    def library_status(message, action="Open coreOS library"):
        import textwrap
        gui_api.SetWidgetText(library_note, textwrap.fill(message, 34))
        gui_api.SetWidgetText(search_button, action)

    def close_gallery():
        session.pop("gallery", None)
        # Detached workers own their own results queue. A later window cannot
        # consume an earlier download even if the previous request is in flight.
        session.pop("pending", None)
        library_status("Browse products, get files or start a new one.")

    def lookup(action, **fields):
        pending = session["pending"] = Queue()
        secret = session["secret"]
        computer_secret = not preview and secret == (state.get("computer") or load_computer())
        if action == "catalog":
            library_status("Loading products. Check again in a moment.", "Show results")
        else:
            session["gallery"].downloading(True)
            session["gallery"].status("Downloading files. Use Check download in a moment.")

        def worker():
            folder = None
            try:
                if computer_secret:
                    result = computer_library(supabase_url, secret, action, **fields)
                else:
                    result = library_request(site, secret, action, **fields)
                if action == "download":
                    folder = tempfile.TemporaryDirectory(prefix="coreos-library-")
                    path = Path(folder.name) / ("clo-" + fields["revision"] + ".zip")
                    fetch_revision(result, supabase_url, path)
                    result = (folder, path)
                pending.put((action, result))
            except Exception as error:
                if folder:
                    folder.cleanup()
                if isinstance(error, LibraryWaiting):
                    pending.put(("waiting", None))
                elif isinstance(error, LibraryEnded) or (isinstance(error, HTTPError) and error.code == 403):
                    pending.put(("expired", None))
                else:
                    pending.put(("error", None))

        task = Thread(target=worker, daemon=True)
        task.start()
        task.join(timeout=0.65)
        if not task.is_alive():
            finish_lookup()

    def finish_lookup():
        gallery = session.get("gallery")
        try:
            action, result = session["pending"].get_nowait()
        except Empty:
            if gallery:
                gallery.status("Still downloading. Check again shortly.")
            else:
                library_status("Still loading. Check again shortly.", "Show results")
            return
        session.pop("pending")
        if gallery:
            gallery.downloading(False)
        if action == "catalog":
            initial = session.pop("term", "").strip()
            grant = session["secret"]
            by_computer = not preview and grant == (state.get("computer") or load_computer())

            def details(style_id):
                return computer_library(supabase_url, grant, "details", style=style_id) if by_computer else {}

            def thumbnail(url):
                if url.startswith("inline:"):
                    if by_computer:
                        url = computer_library(supabase_url, grant, "inline-photo", style=url[7:])["photo"]
                    else:
                        url = library_request(site, grant, "inline-photo", style=url[7:])["photo"]
                return fetch_photo(url, supabase_url)

            pick, can_new = session.pop("pick", (None, False))
            session["gallery"] = StyleBrowser(gui_api, result, initial, thumbnail, request_files, close_gallery,
                                              recent=recent_products(), details=details if by_computer else None)
            if pick:
                session["gallery"].set_pick(pick, can_new and result.get("live") is True)
            library_status("The coreOS library is open in CLO.", "Show coreOS library")
        elif action == "download":
            folder, path = result
            with folder:
                if gallery and gallery.valid():
                    message = choose_asset(path, gui_api, importlib.import_module)
                    gallery.status(message + " · Review before saving." if message else "No files added.")
        elif action == "waiting":
            drop_pick()
            library_status("Type " + (state.get("code") or "the code") +
                           " in coreOS (open CLO there), then choose Open coreOS library.", "Open coreOS library")
        elif action == "expired":
            drop_pick()
            if gallery:
                gui_api.CloseWindow(gallery.window)
            used = session.get("secret")
            session.clear()
            session["dead"] = used if used and used == (state.get("computer") or load_computer()) else state.get("secret")
            library_status("The connection ended. Connect again to browse.", "Connect")
        elif gallery:
            gallery.status("Download failed. Try again or use Add from Downloads.")
        else:
            drop_pick()
            library_status("Library request failed. Try again or use Downloads.")

    def request_files(revision):
        try:
            if session.get("pending"):
                finish_lookup()
            else:
                lookup("download", revision=revision)
        except Exception as error:
            if session.get("gallery"):
                session["gallery"].status("Could not add files. " + str(error))

    def browse():
        try:
            gallery = session.get("gallery")
            if gallery and gallery.valid():
                if "term" in session and not gallery.busy:
                    term = session.pop("term").strip()
                    gui_api.SetWidgetValue(gallery.field, term)
                    gallery.search_changed(term)
                gui_api.ShowWindow(gallery.window)
            elif not session.get("secret"):
                # Build 956: browsing uses the same connection as sending. Reuse
                # one that is waiting or approved; otherwise start one.
                if state.get("step") == "upload":
                    library_status("Wait until sending finishes, then browse.")
                    return
                if not preview:
                    # Build 1039: browsing rides on this computer's 24-hour
                    # approval. Once it ends, a new code approves it again.
                    computer = state.get("computer") or load_computer()
                    if computer and computer != session.get("dead"):
                        session["secret"] = computer
                        lookup("catalog")
                        return
                    if computer:
                        forget_computer()
                    start()
                    connect()
                    session["secret"] = state["computer"]
                    library_status("Type " + state.get("code", "") + " in coreOS (open CLO there), then choose Open coreOS library.",
                                   "Open coreOS library")
                    return
                live = state.get("secret") and state.get("step") in ("pair", "review") and state.get("secret") != session.get("dead")
                if not live:
                    start()
                    connect()
                session["secret"] = state["secret"]
                library_status("Approve " + state["code"] + " in coreOS, then choose Open coreOS library.", "Open coreOS library")
            elif session.get("pending"):
                finish_lookup()
            else:
                lookup("catalog")
        except Exception as error:
            library_status("Library stopped. " + str(error))

    primary = gui_api.AddButton(publish_group, "Connect to coreOS", advance)
    reset = gui_api.AddButton(publish_group, "Start over", start)
    change = gui_api.AddButton(publish_group, "Change product", change_product)
    gui_api.AddSeparator(window)
    # Build 1041: one coreOS library for sending and getting files.
    # Build 1046: the library window has the search, so the panel doesn't repeat it.
    tools = gui_api.AddGroup(window, "coreOS library")
    library_note = gui_api.AddLabel(tools, "Browse products, get files or start a new one.")
    search_button = gui_api.AddButton(tools, "Open coreOS library", browse)
    gui_api.AddButton(tools, "Add from Downloads", pull)
    secondary = gui_api.AddGroup(window, "Tools")
    gui_api.AddButton(secondary, "See versions in coreOS", revisions)
    gui_api.AddButton(secondary, "Compare DXF exports", compare)
    start()
    gui_api.ShowWindow(window)


if __name__ == "__main__":
    open_panel()
