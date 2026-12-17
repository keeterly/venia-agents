"""Non-modal, native CLO catalog. Only the CLO thread touches GUI handles."""

from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path
import hashlib
import struct
import tempfile
import textwrap
import time
import zlib

# Build 1045: four across and two down, with photos big enough to tell
# garments apart, so 118 products take 15 pages instead of 20.
PAGE_SIZE = 8
COLUMNS = 4
SORTS = ["Recently sent first", "Name A to Z", "By season"]
CATEGORIES = ["Tops", "Bottoms", "Outerwear", "Dresses", "Accessories"]


def picked(choice):
    """The index CLO's AskChoice picked, or None. Build 1038: it answers with
    an object (accepted, selectedIndex); tests may pass a plain number."""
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


def compact_label(value, limit=28):
    label = " ".join(str(value).split()).replace("<", "‹")
    return label if len(label) <= limit else label[:limit - 1] + "…"


def match_styles(styles, query, season, linked, hide_archived=False, category=""):
    terms = query.casefold().split()
    matches = []
    for style in styles:
        if hide_archived and style.get("archived"):
            continue
        if linked and not style["revisions"]:
            continue
        if season and style["season"] != season:
            continue
        if category and style.get("category", "") != category:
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
    header = struct.pack(">2I5B", 120, 160, 8, 2, 0, 0, 0)
    rows = (b"\0" + b"\x3a\x3a\x3d" * 120) * 160
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def pom_lines(details, limit=40):
    """Build 1043: a product's measurement chart as text to read in CLO."""
    style = details.get("style") or {}
    sizes = [x.strip() for x in str(style.get("sizes") or "").split(",") if x.strip()]
    rows = [r for r in details.get("pom") or [] if isinstance(r, dict) and r.get("point")]
    if not rows:
        return []
    keys = [k for k in sizes if any(str(r.get(k.lower(), "")).strip() for r in rows)]
    if not keys:
        keys = sorted({k for r in rows for k in r if k not in ("id", "point", "tol", "comment")})
    lines = ["Measurements · " + "  ".join(k.upper() for k in keys) + "  · tolerance"]
    for row in rows[:limit]:
        values = "  ".join(str(row.get(k.lower(), row.get(k, "–")) or "–") for k in keys)
        tol = row.get("tol")
        lines.append(compact_label(row["point"], 26) + "   " + values + (("   ±" + str(tol)) if tol not in (None, "") else ""))
    if len(rows) > limit:
        lines.append("… %d more in coreOS" % (len(rows) - limit))
    return lines


class StyleBrowser:
    def __init__(self, gui, catalog, initial, fetch_photo, download, on_close, pick=None, recent=(), details=None):
        self.gui = gui
        # Build 1041: products you sent to from this computer come first.
        order = {sid: i for i, sid in enumerate(recent or ())}
        self.recent = set(order)
        self.order = order
        self.styles = sorted(catalog["styles"], key=self.sort_key(0))
        self.categories = sorted({s["category"] for s in self.styles if s.get("category")}) or CATEGORIES
        self.category, self.sort = "", 0
        self.fetch_details = details
        self.pick = None
        self.can_new = False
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
        self.window = gui.CreateToolWindow("coreOS  /  " + compact_label(catalog["workspace"]) + "  /  Library", 900, 760)
        if not self.window:
            self.dispose()
            raise RuntimeError("CLO could not open the style library.")
        gui.SetWindowCloseCallback(self.window, self.dispose)
        # Build 1041: sending opens this same library. This row says so and
        # holds the two choices that aren't one product.
        self.pick_row = gui.AddRow(self.window)
        self.pick_note = gui.AddLabel(self.pick_row, "Send this garment to…")
        self.unlinked = gui.AddButton(self.pick_row, "Not linked yet", lambda: self.choose(""))
        self.new_button = gui.AddButton(self.pick_row, "+ New product", self.new_product)
        gui.AddButton(self.pick_row, "Cancel", lambda: self.choose(None))
        self.search = gui.AddRow(self.window)
        self.field = gui.AddTextInput(self.search, initial, "Name, code, colour or fabric", self.search_changed)
        self.season_filter = gui.AddDropdown(self.search, ["All seasons"] + self.seasons[1:], 0, self.season_changed)
        # Build 1045: narrow by category and choose the order.
        self.category_filter = gui.AddDropdown(self.search, ["All categories"] + self.categories, 0, self.category_changed)
        self.sort_filter = gui.AddDropdown(self.search, SORTS, 0, self.sort_changed)
        self.check = gui.AddCheckBox(self.search, "With CLO files", False, self.linked_changed)
        gui.AddButton(self.search, "Clear", self.clear)
        self.summary = gui.AddLabel(self.window, "")
        self.cards = []
        for i in range(PAGE_SIZE):
            if i % COLUMNS == 0:
                row = gui.AddRow(self.window)
            box = gui.AddGroup(row, "")
            image = gui.AddImage(box, str(self.blank), 180, 210)
            title = gui.AddLabel(box, "")
            meta = gui.AddLabel(box, "")
            action = gui.AddButton(box, "View style", lambda index=i: self.select(index))
            send = gui.AddButton(box, "Send here", lambda index=i: self.send_card(index))
            self.cards.append((box, image, title, meta, action, send))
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
        self.add = gui.AddButton(actions, "Get files", self.open_revision)
        self.send_detail = gui.AddButton(actions, "Send this garment here", lambda: self.selected and self.choose(self.selected))
        self.notice = gui.AddLabel(self.window, "")
        self.set_pick(pick)
        gui.ShowWindow(self.window)

    def set_pick(self, pick, can_new=True):
        """Build 1041: pick(choice) gets "" (Not linked yet), a product, a new
        product ({"new": True, ...}) or None (cancelled). No pick: browsing."""
        self.pick, self.can_new = pick, bool(pick and can_new)
        if not self.window:
            return
        self.gui.SetWidgetVisible(self.pick_row, bool(pick))
        self.gui.SetWidgetVisible(self.new_button, self.can_new)
        self.gui.SetWidgetVisible(self.send_detail, bool(pick) and self.selected is not None)
        if self.selected is None:
            self.results()

    def choose(self, choice):
        pick, self.pick, self.can_new = self.pick, None, False
        if self.window:
            self.gui.SetWidgetVisible(self.pick_row, False)
            self.gui.SetWidgetVisible(self.send_detail, False)
            if self.selected is None:
                self.results()
        if pick:
            pick(choice)

    def send_card(self, index):
        if self.pick and self.valid() and index < len(self.visible):
            self.choose(self.visible[index])

    def new_product(self):
        # Build 1042: CLO asks coreOS for one new product; coreOS makes it
        # once someone there chooses Create product.
        if not self.pick or not self.can_new:
            return
        gui = self.gui
        answer = gui.AskText("New product", "Name for the new product")
        if not getattr(answer, "accepted", False):
            return
        name = " ".join(str(getattr(answer, "value", "")).split())[:60]
        if not name:
            self.status("Give the new product a name.")
            return
        seasons = self.seasons[1:]
        season = ""
        if seasons:
            index = picked(gui.AskChoice("New product", "Season for " + compact_label(name, 40), seasons + ["No season"], 0))
            if index is None:
                return
            season = seasons[index] if index < len(seasons) else ""
        index = picked(gui.AskChoice("New product", "Category for " + compact_label(name, 40), self.categories + ["Decide in coreOS"], 0))
        if index is None:
            return
        category = self.categories[index] if index < len(self.categories) else ""
        self.choose({"new": True, "name": name, "season": season, "category": category})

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
        self.fetch_photo = self.download = self.fetch_details = None
        self.folder.cleanup()
        pick, self.pick = self.pick, None
        self.on_close()
        if pick:
            pick(None)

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

    def sort_key(self, sort):
        recent = len(self.order)
        if sort == 1:
            return lambda s: (s["name"].casefold(), s["season"], s["code"], s["id"])
        if sort == 2:
            return lambda s: (not s["season"], s["season"].casefold(), s["name"].casefold(), s["code"], s["id"])
        # Products sent from this computer first, then by name, so products
        # that share a name sit side by side.
        return lambda s: (self.order.get(s["id"], recent), s["name"].casefold(), s["season"], s["code"], s["id"])

    def category_changed(self, index):
        options = [""] + self.categories
        self.category = options[index] if 0 <= index < len(options) else ""
        self.page = 0
        self.results()

    def sort_changed(self, index):
        self.sort = index if 0 <= index < len(SORTS) else 0
        self.styles.sort(key=self.sort_key(self.sort))
        self.page = 0
        self.results()

    def linked_changed(self, enabled):
        self.linked, self.page = enabled, 0
        self.results()

    def clear(self):
        self.gui.SetWidgetValue(self.field, "")
        self.gui.SetWidgetSelectedIndex(self.season_filter, 0)
        self.gui.SetWidgetSelectedIndex(self.category_filter, 0)
        self.gui.SetWidgetValue(self.check, "false")
        self.term, self.season, self.category, self.linked, self.page = "", "", "", False, 0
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
        matches = match_styles(self.styles, self.term, self.season, self.linked,
                               hide_archived=bool(self.pick), category=self.category)
        pages = max(1, (len(matches) + PAGE_SIZE - 1) // PAGE_SIZE)
        self.page = min(self.page, pages - 1)
        start = self.page * PAGE_SIZE
        self.visible = matches[start:start + PAGE_SIZE]
        gui.SetWidgetText(self.summary, ("%d of %d products" % (len(matches), len(self.styles))) if matches else
                          "No matching products. Try a different name or clear the filters.")
        gui.SetWidgetText(self.pages, "Page %d of %d" % (self.page + 1, pages))
        gui.SetWidgetEnabled(self.prev, self.page > 0)
        gui.SetWidgetEnabled(self.next, self.page + 1 < pages)
        for i, (box, image, title, meta, action, send) in enumerate(self.cards):
            gui.SetWidgetVisible(box, i < len(self.visible))
            if i >= len(self.visible):
                continue
            style = self.visible[i]
            gui.SetWidgetText(title, compact_label(style["name"], 24))
            count = len(style["revisions"])
            gui.SetWidgetText(action, ("Open · %d version%s" % (count, "s" if count != 1 else "")) if count else "Open")
            gui.SetWidgetVisible(send, bool(self.pick))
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
            box, image, title, meta, action, send = self.cards[i]
            loaded = self.set_photo(image, style)
            missing |= bool(style["photo"] and not loaded)
            # Build 1045: season and colour first, since that is what tells
            # products with the same name apart; fabric and code after.
            identity = " · ".join(filter(None, (style["season"], style["colors"])))
            variant = " · ".join(filter(None, (style["fabric"], style["code"])))
            photo_note = "" if loaded else ("Photo still loading" if style["photo"] else "No photo yet")
            lines = [compact_label(identity or style["category"], 26), compact_label(variant, 26)]
            if style["id"] in self.recent:
                lines.append("Sent from this computer")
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
        lines = [textwrap.fill(details.replace("<", "‹"), 78)]
        if s.get("sizes"):
            lines.append("Sizes " + s["sizes"].replace("<", "‹"))
        lines += [line.replace("<", "‹") for line in self.product_details(s)]
        gui.SetWidgetText(self.info, "\n".join(lines))
        gui.SetWidgetVisible(self.send_detail, bool(self.pick))
        labels = [r["created_at"][:16].replace("T", " ") + " UTC  ·  " + r["id"][:8] +
                  "  ·  %.1f MB" % (r["bytes"] / 1048576) for r in s["revisions"]]
        gui.SetWidgetVisible(self.revisions, bool(labels))
        gui.SetWidgetVisible(self.add, bool(labels))
        if labels:
            gui.SetWidgetItems(self.revisions, labels)
            gui.SetWidgetSelectedIndex(self.revisions, 0)
        self.status("Newest first. Choose a version, then Get files." if labels else
                    "No CLO versions on this product yet.")

    def product_details(self, style):
        # Build 1043: the measurement chart from coreOS, to read while you fit.
        if not self.fetch_details:
            return []
        try:
            task = self.pool.submit(self.fetch_details, style["id"])
            wait([task], timeout=2)
            if not task.done() or task.exception():
                return ["Measurements are still loading. Open this product again in a moment."]
            return pom_lines(task.result() or {})
        except Exception:
            return []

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
        self.gui.SetWidgetText(self.add, "Check download" if busy else "Get files")
