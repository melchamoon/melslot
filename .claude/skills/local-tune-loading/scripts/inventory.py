"""Read local sizes only. Never open audio files or emit their contents."""

import argparse
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[4]
public = root / "public"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=root, text=True)


def report(label, files):
    paths = set(files)
    missing = sorted(p for p in paths if not p.is_file())
    size = sum(p.stat().st_size for p in paths if p.is_file())
    print(f"{label:24} {size:>12,} B  {len(paths) - len(missing)}/{len(paths)}")
    for path in missing:
        print("  手元にない素材", path.relative_to(root))
    return len(missing)


def changes(base):
    sha = git("rev-parse", "--verify", "--end-of-options", base + "^{commit}").strip()
    before = {}
    for row in git("ls-tree", "-rlz", sha, "--", "public").split("\0"):
        if row:
            info, name = row.split("\t", 1)
            if info.startswith("100"):
                before[name] = int(info.split()[-1])
    names = git("ls-files", "-co", "--exclude-standard", "-z", "--", "public")
    after = {n: (root / n).stat().st_size for n in names.split("\0")
             if n and (root / n).is_file() and not (root / n).is_symlink()}
    print(f"public の容量差（Git 管理対象と未追跡、無視ファイルを除く） {sha[:8]} → 作業中")
    diff = [(after.get(n, 0) - before.get(n, 0), n) for n in before.keys() | after.keys()]
    print(f"合計 {sum(d for d, _ in diff):+,} B、増加上位15件")
    for delta, name in sorted(diff, reverse=True)[:15]:
        if delta > 0:
            print(f"{delta:+12,} B  {name}")
    if git("diff", "--name-only", sha, "--", "private-assets.sha"):
        print("音源の指定版も変更あり。非公開音源の差分は上記に含まない。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="公開素材の容量を比較するコミット")
    args = parser.parse_args()
    if args.base:
        changes(args.base)
    print("現物の容量（転送量・起動時の取得量ではない）と存在数/対象数")
    missing = 0
    for name in ("basic.sfx", "cabinet.sfx", "stage.score"):
        missing += report(name, [root / "assets" / name])
    missing += report("shrine", [public / "assets" / name for name in
                                 ("shrine.webp", "shrine-miko.webp")])
    missing += report("parody shared fonts", [public / "fonts" / (name + ".woff2")
                                             for name in ("KitDela", "KitDot", "KitRock")])
    library = json.loads((root / "src/parody/library.json").read_text())
    for key, data in sorted(library.items()):
        missing += report(key + " images", [public / f for f in data["img"].values()])
        missing += report(key + " audio", [public / "audio" / (key + ".parody")])
    return int(missing > 0)


if __name__ == "__main__":
    raise SystemExit(main())
