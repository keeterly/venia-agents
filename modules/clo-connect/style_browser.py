"""Non-modal, native CLO catalog. Only the CLO thread touches GUI handles."""

from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path
import hashlib
import struct
import tempfile
import textwrap
import time
import zlib

PAGE_SIZE = 6


def compact_label(value, limit=28):
    label = " ".join(str(value).split()).replace("<", "‹")
    return label if len(label) <= limit else label[:limit - 1] + "…"


def match_styles(styles, query, season, linked):
    terms = query.casefold().split()
    matches = []
    for style in styles:
        if linked and not style["revisions"]:
            continue
        if season and style["season"] != season:
            continue
        fields = " ".join(style[k] for k in ("code", "name", "season", "colors", "fabric", "category")).casefold()
        if all(term in fields for term in terms):
            matches.append(style)
    return matches


def empty_photo():
    # A neutral tile keeps cards aligned when a photo is missing. AddImage
    # needs a real local PNG even before the first thumbnails have arrived.
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    header = struct.pack(">2I5B", 152, 124, 8, 2, 0, 0, 0)
    rows = (b"\0" + b"\x41\x41\x44" * 152) * 124
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


class StyleBrowser:
    def __init__(self, gui, catalog, initial, fetch_photo, download, on_close):
        self.gui = gui
        self.styles = sorted(catalog["styles"], key=lambda s: (s["name"].casefold(), s["code"], s["id"]))
        self.expires = catalog["expires"] / 1000
        self.fetch_photo, self.download, self.on_close = fetch_photo, download, on_close
        self.seasons = [""] + sorted({s["season"] for s in self.styles if s["season"]})
        self.term, self.season, self.linked, self.page = initial, "", False, 0
        self.selected, self.busy = None, False
        self.folder = tempfile.TemporaryDirectory(prefix="coreos-thumbs-")
        self.blank = Path(self.folder.name) / "empty.png"
        self.blank.write_bytes(empty_photo())
        self.pool = ThreadPoolExecutor(max_workers=PAGE_SIZE)
        self.jobs = {}
        self.painted = {}
        self.window = gui.CreateToolWindow("coreOS  /  " + compact_label(catalog["workspace"]) + "  /  Styles", 840, 660)
        if not self.window:
            self.dispose()
            raise RuntimeError("CLO could not open the style library.")
        gui.SetWindowCloseCallback(self.window, self.dispose)
        self.search = gui.AddRow(self.window)
        self.field = gui.AddTextInput(self.search, initial, "Name, code, colour or fabric", self.search_changed)
        self.season_filter = gui.AddDropdown(self.search, ["All seasons"] + self.seasons[1:], 0, self.season_changed)
        self.check = gui.AddCheckBox(self.search, "With CLO files", False, self.linked_changed)
        gui.AddButton(self.search, "Clear filters", self.clear)
        self.summary = gui.AddLabel(self.window, "")
        self.cards = []
        for i in range(PAGE_SIZE):
            if i % 3 == 0:
                row = gui.AddRow(self.window)
            box = gui.AddGroup(row, "")
            image = gui.AddImage(box, str(self.blank), 200, 124)
            title = gui.AddLabel(box, "")
            meta = gui.AddLabel(box, "")
            action = gui.AddButton(box, "View style", lambda index=i: self.select(index))
            self.cards.append((box, image, title, meta, action))
        self.nav = gui.AddRow(self.window)
        self.prev = gui.AddButton(self.nav, "‹ Previous", lambda: self.move(-1))
        self.pages = gui.AddLabel(self.nav, "")
        self.next = gui.AddButton(self.nav, "Next ›", lambda: self.move(1))
        self.photos = gui.AddButton(self.nav, "Load photos", self.retry_photos)
        self.detail = gui.AddGroup(self.window, "Style details")
        self.large = gui.AddImage(self.detail, str(self.blank), 340, 270)
        self.info = gui.AddLabel(self.detail, "")
        self.revisions = gui.AddDropdown(self.detail, ["No linked revisions"], 0)
        actions = gui.AddRow(self.detail)
        self.back = gui.AddButton(actions, "‹ Back to results", self.results)
        self.add = gui.AddButton(actions, "Choose files", self.open_revision)
        self.notice = gui.AddLabel(self.window, "")
        self.results()
        gui.ShowWindow(self.window)

    def dispose(self):
        if self.window is None:
            return
        self.window = None
        for task in self.jobs.values():
            task.cancel()
        self.pool.shutdown(wait=False)
        self.jobs.clear()
        self.painted.clear()
        self.styles = []
        self.visible = []
        self.selected = None
        self.fetch_photo = self.download = None
        self.folder.cleanup()
        self.on_close()

    def valid(self):
        if self.window and time.time() >= self.expires:
            self.gui.CloseWindow(self.window)
            return False
        return bool(self.window)

    def search_changed(self, text):
        self.term = text
        self.page = 0
        self.results(typing=True)

    def season_changed(self, index):
        self.season = self.seasons[max(0, index)]
        self.page = 0
        self.results()

    def linked_changed(self, enabled):
        self.linked, self.page = enabled, 0
        self.results()

    def clear(self):
        self.gui.SetWidgetValue(self.field, "")
        self.gui.SetWidgetSelectedIndex(self.season_filter, 0)
        self.gui.SetWidgetValue(self.check, "false")
        self.term, self.season, self.linked, self.page = "", "", False, 0
        self.results()

    def move(self, step):
        self.page = max(0, self.page + step)
        self.results()

    def status(self, message):
        self.gui.SetWidgetText(self.notice, textwrap.fill(message.replace("<", "‹"), 85))

    def results(self, typing=False):
        if not self.valid() or self.busy:
            return
        gui = self.gui
        self.selected = None
        gui.SetWidgetVisible(self.detail, False)
        gui.SetWidgetVisible(self.nav, True)
        gui.SetWidgetVisible(self.search, True)
        matches = match_styles(self.styles, self.term, self.season, self.linked)
        pages = max(1, (len(matches) + PAGE_SIZE - 1) // PAGE_SIZE)
        self.page = min(self.page, pages - 1)
        start = self.page * PAGE_SIZE
        self.visible = matches[start:start + PAGE_SIZE]
        gui.SetWidgetText(self.summary, ("%d of %d styles" % (len(matches), len(self.styles))) if matches else
                          "No matching styles. Try a different name or clear the filters.")
        gui.SetWidgetText(self.pages, "Page %d of %d" % (self.page + 1, pages))
        gui.SetWidgetEnabled(self.prev, self.page > 0)
        gui.SetWidgetEnabled(self.next, self.page + 1 < pages)
        for i, (box, image, title, meta, action) in enumerate(self.cards):
            gui.SetWidgetVisible(box, i < len(self.visible))
            if i >= len(self.visible):
                continue
            style = self.visible[i]
            gui.SetWidgetText(title, compact_label(style["name"]))
            count = len(style["revisions"])
            gui.SetWidgetText(action, ("View %d revision%s" % (count, "s" if count != 1 else "")) if count else "Style details")
        self.paint_photos(0.04 if typing else 0.65)

    def paint_photos(self, timeout):
        # Only fetch visible images. Jobs return bytes, never handles or file
        # paths, so late responses cannot paint the previous search or touch a
        # window's files after it closes.
        urls = {s["photo"] for s in self.visible if s["photo"]}
        for url, task in list(self.jobs.items()):
            if url not in urls and (task.cancel() or len(self.jobs) > 18):
                self.jobs.pop(url)
        for url in urls:
            if url not in self.jobs:
                self.jobs[url] = self.pool.submit(self.fetch_photo, url)
        wait([self.jobs[url] for url in urls], timeout=timeout)
        missing = False
        for i, style in enumerate(self.visible):
            box, image, title, meta, action = self.cards[i]
            loaded = self.set_photo(image, style)
            missing |= bool(style["photo"] and not loaded)
            identity = " · ".join(filter(None, (style["code"], style["season"])))
            variant = " · ".join(filter(None, (style["colors"], style["fabric"])))
            photo_note = "" if loaded else ("Photo unavailable" if style["photo"] else "No photo")
            lines = [compact_label(identity or style["category"]), compact_label(variant)]
            if photo_note:
                lines.append(photo_note)
            self.gui.SetWidgetText(meta, "\n".join(filter(None, lines)))
        self.gui.SetWidgetVisible(self.photos, missing)
        self.status("Choose Load photos for images still loading." if missing else "")

    def set_photo(self, widget, style):
        url = style["photo"]
        if url and self.painted.get(widget) == url:
            return True
        self.painted.pop(widget, None)
        self.gui.SetWidgetValue(widget, str(self.blank))
        task = self.jobs.get(url)
        if not task or not task.done() or task.cancelled() or task.exception():
            return False
        data = task.result()
        if not data:
            return False
        # A path per photo avoids native pixmap caches reusing the old tile.
        filename = hashlib.sha256(url.encode()).hexdigest() + (".png" if data.startswith(b"\x89PNG") else ".jpg")
        path = Path(self.folder.name) / filename
        try:
            if not path.exists():
                path.write_bytes(data)
            if self.gui.SetWidgetValue(widget, str(path)):
                self.painted[widget] = url
                return True
        except OSError:
            pass
        return False

    def retry_photos(self):
        if not self.valid():
            return
        for url, task in list(self.jobs.items()):
            if task.done() and (task.cancelled() or task.exception() or not task.result()):
                self.jobs.pop(url)
        self.paint_photos(1)

    def select(self, index):
        if not self.valid() or self.busy or index >= len(self.visible):
            return
        gui = self.gui
        self.selected = s = self.visible[index]
        for card in self.cards:
            gui.SetWidgetVisible(card[0], False)
        gui.SetWidgetVisible(self.search, False)
        gui.SetWidgetVisible(self.nav, False)
        gui.SetWidgetVisible(self.detail, True)
        gui.SetWidgetText(self.summary, compact_label(s["name"], 75))
        if s["photo"] in self.jobs:
            wait([self.jobs[s["photo"]]], timeout=0.5)
        gui.SetWidgetVisible(self.large, self.set_photo(self.large, s))
        details = " · ".join(filter(None, (s["code"], s["season"], s["category"], s["colors"], s["fabric"])))
        gui.SetWidgetText(self.info, textwrap.fill(details.replace("<", "‹"), 78))
        labels = [r["created_at"][:16].replace("T", " ") + " UTC  ·  " + r["id"][:8] +
                  "  ·  %.1f MB" % (r["bytes"] / 1048576) for r in s["revisions"]]
        gui.SetWidgetVisible(self.revisions, bool(labels))
        gui.SetWidgetVisible(self.add, bool(labels))
        if labels:
            gui.SetWidgetItems(self.revisions, labels)
            gui.SetWidgetSelectedIndex(self.revisions, 0)
        self.status("Newest first. Choose a revision to see its files." if labels else
                    "No CLO files linked to this style. Test uploads stay separate.")

    def open_revision(self):
        if not self.valid() or not self.selected or not self.selected["revisions"]:
            return
        index = self.gui.GetWidgetSelectedIndex(self.revisions)
        if 0 <= index < len(self.selected["revisions"]):
            self.download(self.selected["revisions"][index]["id"])

    def downloading(self, busy):
        self.busy = busy
        self.gui.SetWidgetEnabled(self.revisions, not busy)
        self.gui.SetWidgetEnabled(self.back, not busy)
        self.gui.SetWidgetText(self.add, "Check download" if busy else "Choose files")
