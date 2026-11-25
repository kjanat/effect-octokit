# rest.markdown

Method names below are relative to `github.rest.markdown`. The binding invokes the original method, including any listed defaults or decorations.

[Catalogue and sources](README.md)

| Method | Upstream route | Pagination | SDK behavior |
| --- | --- | --- | --- |
| `render` | `POST /markdown` | — | — |
| `renderRaw` | `POST /markdown/raw` | — | defaults `{"headers":{"content-type":"text/plain; charset=utf-8"}}` |
