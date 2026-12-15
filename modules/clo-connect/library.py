"""Read a designer-selected private coreOS download. Never unpack arbitrary ZIP paths."""

import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_STORED

ASSET_TYPES = {
    ("project", ".zprj"): "Garment · add without avatar",
    ("dxf", ".dxf"): "Pattern set · append DXF",
    ("digital_fabric", ".zfab"): "Fabric",
    ("digital_fabric", ".jfab"): "Fabric",
}


def verified_entry(package, item):
    info = package.getinfo(item["path"])
    if info.file_size != item["bytes"] or not info.file_size:
        raise ValueError("Library file size mismatch.")
    data = package.read(info)
    if hashlib.sha256(data).hexdigest() != item["sha256"]:
        raise ValueError("Library file failed its integrity check.")
    return data


def library_assets(package):
    entries = package.infolist()
    if (len(entries) > 1024 or len({x.filename for x in entries}) != len(entries)
            or sum(x.file_size for x in entries) > 250 * 1024 * 1024
            or any(x.compress_type != ZIP_STORED for x in entries)
            or package.getinfo("manifest.json").file_size > 1024 * 1024):
        raise ValueError("Choose an original CLO Connect download.")
    manifest = json.loads(package.read("manifest.json"))
    if manifest.get("schema") != 1 or manifest.get("source_application") != "CLO":
        raise ValueError("Unknown CLO Connect package.")
    labels = {}
    for item in manifest["files"]:
        if item["path"] == "extracted/fabrics.json":
            fabrics = json.loads(verified_entry(package, item))["fabrics"]
            labels = {"fabric-%d" % f["index"]: f["name"] for f in fabrics}
    assets = []
    for item in manifest["files"]:
        path = Path(item["path"])
        kind = item["capability"]
        label = ASSET_TYPES.get((kind, path.suffix.lower()))
        if label and item["path"].startswith("exports/" + kind + "/"):
            if kind == "digital_fabric":
                label += " · " + (labels.get(path.stem) or path.name)
            assets.append((label, item))
    return assets


def add_asset(package, item, load_module):
    """Import only the selected file, through CLO's additive API options."""
    suffix = Path(item["path"]).suffix.lower()
    if (item["capability"], suffix) not in ASSET_TYPES:
        raise ValueError("Unsupported CLO library file.")
    with TemporaryDirectory(prefix="coreos-import-") as folder:
        target = Path(folder) / ("asset" + suffix)
        target.write_bytes(verified_entry(package, item))
        if suffix in (".zfab", ".jfab"):
            result = load_module("fabric_api").AddFabric(str(target))
            if type(result) is not int or result < 0:
                raise RuntimeError("CLO could not add this fabric.")
            return
        api = load_module("import_api")
        types = load_module("ApiTypes")
        if suffix == ".dxf":
            for companion in json.loads(package.read("manifest.json"))["files"]:
                if companion["path"].lower() == item["path"][:-4].lower() + ".rul":
                    target.with_suffix(".rul").write_bytes(verified_entry(package, companion))
            options = types.ImportDxfOption()
            options.m_bAppend = True
            options.m_bOptimizeAllCurvePoints = False
            options.m_bRemoveNonGradingPoints = False
            if not options.m_bAppend or not api.ImportDXF(str(target), options):
                raise RuntimeError("CLO could not append these patterns.")
        else:
            options = types.ImportZPRJOption()
            options.bAppend = True
            options.bLoadGarment = True
            options.bLoadAvatar = False
            options.bLoadSceneAndProps = False
            options.bLoadDisplaySettings = False
            options.bLoadRenderProperties = False
            options.bLoadCustomView = False
            if not options.bAppend or not api.ImportZprj(str(target), options):
                raise RuntimeError("CLO could not append the garment.")


def pull_download(gui, load_module):
    downloads = Path.home() / "Downloads"
    choices = sorted(downloads.glob("clo-*.zip"), key=lambda f: f.stat().st_mtime, reverse=True)[:20]
    names = [f.name for f in choices] + ["Choose another ZIP by path…"]
    choice = gui.AskChoice("coreOS library", "Select your download · newest first", names, 0)
    if not choice.accepted:
        return
    if choice.selectedIndex == len(choices):
        value = gui.AskText("coreOS library", "Paste the full path to the downloaded ZIP")
        if not value.accepted:
            return
        path = Path(value.value.strip().strip('"'))
    else:
        path = choices[choice.selectedIndex]
    return choose_asset(path, gui, load_module)


def choose_asset(path, gui, load_module):
    with ZipFile(path) as package:
        assets = library_assets(package)
        if not assets:
            raise ValueError("This revision has no compatible library files.")
        selected = gui.AskChoice("Add to current project", path.name, [label for label, _ in assets], 0)
        if not selected.accepted:
            return
        label, item = assets[selected.selectedIndex]
        if not gui.AskConfirm("Add to current project", label + "\n\nUse a saved test copy. Only add files you trust. "
                              "Review scale and grading before saving.", "Add to project", "Cancel"):
            return
        add_asset(package, item, load_module)
        return "Added " + label + "\n" + path.name
