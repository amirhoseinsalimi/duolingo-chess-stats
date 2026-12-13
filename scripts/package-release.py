"""Package an already built, reviewed checkout without author or local file metadata."""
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
    return f"{sha256(path.read_bytes()).hexdigest()}  {filename}\n"


def main():
    if git("status", "--porcelain", "--untracked-files=no"):
        raise SystemExit("Commit or restore tracked changes before packaging.")
    manifest = (BUILD / "manifest.json").read_bytes()
    if manifest != git("show", "HEAD:apps/extension/manifest.json"):
        raise SystemExit("Build the checked-out release before packaging.")
    stem = "duolingo-chess-stats-" + loads(manifest)["version"]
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
    source = {}
    for entry in git("ls-tree", "-r", "-z", "HEAD").split(b"\0"):
        if not entry:
            continue
        metadata, name = entry.decode().split("\t", 1)
        if not metadata.startswith("100644 blob "):
            raise SystemExit(f"Review special file {name}")
        source[stem + "/" + name] = git("cat-file", "blob", metadata.split()[2])
    OUT.mkdir(exist_ok=True)
    hashes = package(stem + ".zip", files) + package(stem + "-source.zip", source)
    (OUT / (stem + "-SHA256SUMS")).write_text(hashes, encoding="utf-8")
    print(hashes, end="")


if __name__ == "__main__":
    main()
