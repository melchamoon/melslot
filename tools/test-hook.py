"""PreToolUse for Codex and Claude Code. Never evaluate shell input."""

import json
from pathlib import Path
import shlex
import sys

ROOT = Path(__file__).resolve().parents[1]


def blocked(words):
    for i, word in enumerate(words):
        name = word.rsplit("/", 1)[-1]
        if name not in ("node", "playwright"):
            continue
        args = words[i + 1:]
        if name == "playwright" and "test" in args:
            return True
        if name != "node" or "--test" not in args:
            continue
        # Only accept explicit unit files. Globs, directories and implicit
        # discovery can otherwise start every test before a worker runs.
        files = []
        skip_output = False
        for arg in args:
            if skip_output:
                skip_output = False
                continue
            if arg.startswith((">", "1>", "2>")):
                skip_output = arg.lstrip("12") in (">", ">>")
                continue
            if not arg.startswith("-"):
                files.append(arg)
        if not files or any(not arg.endswith(".test.ts") or
                            any(c in arg for c in "*?[]{}$") for arg in files):
            return True
        selected = {Path(arg).resolve() for arg in files}
        return all(path in selected for path in (ROOT / "test").glob("*.test.ts"))
    return False


def commands(command):
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    lexer.commenters = ""
    words = []
    for token in lexer:
        if token and not token.strip(";&|()\n"):
            yield words
            words = []
        else:
            words.append(token)
    yield words


if __name__ == "__main__":
    command = json.load(sys.stdin)["tool_input"]["command"]
    try:
        denied = any(blocked(words) for words in commands(command))
    except ValueError:
        denied = "node" in command and "--test" in command
    if denied:
        print("全件は GitHub Actions 専用です。node --test test/<対象>.test.ts または "
              "npm run e2e -- e2e/<対象>.spec.ts を使ってください。", file=sys.stderr)
        sys.exit(2)
