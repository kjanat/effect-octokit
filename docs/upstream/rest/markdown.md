# rest.markdown

Octokit exposes these methods on `octokit.rest.markdown`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method      | Upstream route       | Pagination | SDK behavior                                                        |
| ----------- | -------------------- | ---------- | ------------------------------------------------------------------- |
| `render`    | `POST /markdown`     | —          | —                                                                   |
| `renderRaw` | `POST /markdown/raw` | —          | defaults `{"headers":{"content-type":"text/plain; charset=utf-8"}}` |
