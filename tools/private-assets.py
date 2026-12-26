"""Restore the pinned audio files from a separate, authorized Git checkout."""

from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main_checkout():
    # Worktrees live elsewhere, so look beside the checkout that owns .git.
    common = subprocess.run(["git", "-C", ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir"],
                            capture_output=True, text=True)
    return Path(common.stdout.strip()).parent if common.returncode == 0 else ROOT


SOURCE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else main_checkout().parent / "melslot-private-assets"
REV = (ROOT / "private-assets.sha").read_text().strip()


def git(*args, **kwargs):
    return subprocess.check_output(["git", "-C", SOURCE, *args], **kwargs)


def known(*args):
    return subprocess.run(["git", "-C", SOURCE, "cat-file", "-e", *args], capture_output=True).returncode == 0


if not re.fullmatch(r"[0-9a-f]{40}", REV):
    sys.exit("Expected a full Git SHA in private-assets.sha")
if not SOURCE.is_dir():
    sys.exit(f"Clone melslot-private-assets first or pass its path: {SOURCE}")
if git("rev-parse", "--show-toplevel").decode().strip() != str(SOURCE):
    sys.exit("Expected the root of the private assets checkout")
if not known(f"{REV}^{{commit}}"):
    git("fetch", "--quiet", "origin")
paths = git("ls-tree", "-r", "--name-only", REV, "--", "assets", "public/audio").decode().splitlines()
pending = []
matched = set()
for name in paths:
    path = Path(name)
    if not ((path.parent == Path("assets") and path.suffix in {".encore", ".sfx", ".score"})
            or (path.parent == Path("public/audio") and path.suffix in {".mp3", ".parody"})):
        continue
    matched.add(path)
    target = ROOT / path
    if target.resolve() != target:
        sys.exit(f"Refusing to write through a symlink: {name}")
    data = git("show", f"{REV}:{name}")
    if target.exists():
        if target.read_bytes() == data:
            continue
        # An older published version can be fetched again, so only local edits are kept.
        if not known(git("hash-object", "--no-filters", "--stdin", input=target.read_bytes()).decode().strip()):
            sys.exit(f"Local audio differs. Back it up and move it aside first: {name}")
    pending.append((target, data))
if not matched:
    sys.exit("No private assets found")
# Remove retired distribution tracks from older pins, including existing worktrees.
obsolete = []
for target in (ROOT / "public/audio").glob("*"):
    if target.suffix not in {".mp3", ".parody"}:
        continue
    path = target.relative_to(ROOT)
    if path in matched:
        continue
    if target.resolve() != target:
        sys.exit(f"Refusing to remove a symlink: {path}")
    if not known(git("hash-object", "--no-filters", "--stdin", input=target.read_bytes()).decode().strip()):
        sys.exit(f"Local audio differs. Back it up and move it aside first: {path}")
    obsolete.append(target)
for target, data in pending:
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(".partial-" + target.name)  # Keeps the ignored suffix.
    temporary.write_bytes(data)
    temporary.replace(target)
for target in obsolete:
    target.unlink()
print(f"Restored {len(pending)} private files, removed {len(obsolete)} retired tracks")
