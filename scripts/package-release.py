"""Package an already built, reviewed checkout without author or local file metadata."""
from argparse import ArgumentParser
from hashlib import sha256
from json import dumps, loads
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
BUILD = ROOT / "apps/extension/dist"


def git(*args):
    return check_output(["git", *args], cwd=ROOT)


def package(filename, items):
    path = OUT / filename
    with ZipFile(path, "w") as archive:
        for name, data in sorted(items.items()):
            info = ZipInfo(name)
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(path) as archive:
        if archive.testzip() or any(archive.read(k) != v for k, v in items.items()):
            raise RuntimeError(f"Archive verification failed for {filename}")
    return f"{sha256(path.read_bytes()).hexdigest()}  {path.name}\n"


def main():
    parser = ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Package local test builds without a source archive")
    preview = parser.parse_args().preview
    if not preview and git("status", "--porcelain", "--untracked-files=no"):
        raise SystemExit("Commit or restore tracked changes before packaging.")
    manifest = (BUILD / "manifest.json").read_bytes()
    if not preview and manifest != git("show", "HEAD:apps/extension/manifest.json"):
        raise SystemExit("Build the checked-out release before packaging.")
    stem = "duolingo-chess-stats-" + loads(manifest)["version"]
    if preview:
        stem = "preview/" + stem
    files = {f.relative_to(BUILD).as_posix(): f.read_bytes()
             for f in BUILD.rglob("*") if f.is_file() and not f.is_symlink()}
    # Chrome Web Store rejects the development-only key field. Keep it in the
    # unpacked build for a stable local ID, and omit it from the store ZIP.
    store_manifest = loads(files["manifest.json"])
    store_manifest.pop("key", None)
    files["manifest.json"] = (dumps(store_manifest, indent=2) + "\n").encode()
    expected = {"app.html", "app.js", "manifest.json", "popup.html", "popup.js",
                "theme-init.js", "observer.js", "relay.js", "worker.js", "LICENSE",
                "Nunito-OFL.txt", "THIRD-PARTY-NOTICES.txt", "app/app.css", "popup/popup.css",
                "app/nunito.woff2", "popup/nunito.woff2", "popup-icon.png",
                *(f"icons/{n}.png" for n in (16, 32, 48, 128))}
    if set(files) != expected:
        raise SystemExit(f"Review changed bundle entries {set(files) ^ expected}")
    variants = {"": files}
    for target in ("edge", "firefox"):
        directory = OUT / target
        variant = {f.relative_to(directory).as_posix(): f.read_bytes()
                   for f in directory.rglob("*") if f.is_file() and not f.is_symlink()}
        config = loads(variant["manifest.json"])
        if target == "firefox":
            gecko = config.pop("browser_specific_settings")["gecko"]
            if not gecko.get("id") or not gecko.get("data_collection_permissions"):
                raise SystemExit("Missing Firefox signing ID or data disclosure")
            if config["background"] != {"scripts": ["worker.js"], "type": "module"}:
                raise SystemExit("Unexpected Firefox background entry")
            config["background"] = store_manifest["background"]
            config["minimum_chrome_version"] = store_manifest["minimum_chrome_version"]
        if config != store_manifest or {**variant, "manifest.json": files["manifest.json"]} != files:
            raise SystemExit(f"Review unexpected {target} build differences")
        variants["-" + target] = variant

    (OUT / stem).parent.mkdir(exist_ok=True, parents=True)
    hashes = "".join(package(stem + suffix + ".zip", items) for suffix, items in variants.items())
    if not preview:
        hashes += package(stem + "-source.zip", source_files(stem))
    (OUT / (stem + "-SHA256SUMS")).write_text(hashes, encoding="utf-8")
    print(hashes, end="")


def source_files(stem):
    source = {}
    for entry in git("ls-tree", "-r", "-z", "HEAD").split(b"\0"):
        if not entry:
            continue
        metadata, name = entry.decode().split("\t", 1)
        if not metadata.startswith("100644 blob "):
            raise SystemExit(f"Review special file {name}")
        source[stem + "/" + name] = git("cat-file", "blob", metadata.split()[2])
    return source


if __name__ == "__main__":
    main()
