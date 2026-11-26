"""Check local Markdown file references in the repository's tracked documentation."""

from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


def main():
    paths = subprocess.check_output(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"],
        cwd=ROOT,
    ).decode().split("\0")
    broken = []
    for name in filter(None, paths):
        source = ROOT / name
        if not source.is_file():
            continue
        fence = None
        for number, line in enumerate(source.read_text().splitlines(), 1):
            delimiter = re.match(r"^\s*(`{3,}|~{3,})", line)
            if delimiter:
                marker = delimiter[1]
                if fence is None:
                    fence = marker
                elif marker.startswith(fence):
                    fence = None
                continue
            if fence:
                continue
            for target in re.findall(r"\]\((?:<([^>]+)>|([^\s)]+))\)", line):
                url = urlsplit(target[0] or target[1])
                if url.scheme or url.netloc or not url.path:
                    continue
                if not (source.parent / unquote(url.path)).exists():
                    broken.append(f"{name}:{number}: {url.path}")
    if broken:
        print("\n".join(broken), file=sys.stderr)
        return 1
    print("Local Markdown file links resolve")
    return 0


if __name__ == "__main__":
    sys.exit(main())
