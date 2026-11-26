"""Validate internal links and assets in the built site, including project-site prefixes."""

import os
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1] / "dist"
BASE = os.environ.get("DOCS_BASE", "/").rstrip("/") + "/"


class References(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.url = "https://local.invalid" + BASE + page.relative_to(ROOT).as_posix()
        self.errors = []

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key not in {"href", "src"} or not value or value.startswith("#"):
                continue
            url = urlsplit(urljoin(self.url, value))
            if url.netloc != "local.invalid":
                continue
            path = unquote(url.path)
            if path.startswith(BASE):
                target = ROOT / path[len(BASE):]
                if target.is_file() or (target / "index.html").is_file():
                    continue
            self.errors.append(f"{self.page.relative_to(ROOT)} → {path}")


def main():
    pages = sorted(ROOT.rglob("*.html"))
    if not (ROOT / "index.html").is_file() or not (ROOT / "pagefind/pagefind.js").is_file():
        raise SystemExit("The documentation build needs a homepage and search index")
    errors = []
    for page in pages:
        parser = References(page)
        parser.feed(page.read_text())
        errors.extend(parser.errors)
    if errors:
        raise SystemExit("\n".join(sorted(set(errors))))
    print(f"Verified internal links and assets on {len(pages)} pages at {BASE}")


if __name__ == "__main__":
    main()
