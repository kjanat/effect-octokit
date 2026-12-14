# Development tools

Run these commands from the repository root with Bun.

| Command                        | What it checks                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `bun run research:check`       | Workspace dependencies, Markdown links, tool tests and the request, pagination and failure examples. |
| `bun run docs:build`           | The documentation build and internal links in the rendered site.                                     |
| `bun run build`                | The distributable JavaScript modules and declarations.                                               |
| `bun tools/measure-bundles.ts` | The size of bundled entry points.                                                                    |

The [release guide](../CONTRIBUTING.md#publishing-a-release) covers package verification. The [documentation site](../site/README.md) describes how to preview the guides and render the intro.

## Regenerate the REST definitions

Fetch the revision listed in `src/generated/routes.ts`. Run the generator with that local GitHub OpenAPI document. The documentation build reads the new route map directly.

```sh
gh api -H 'Accept: application/vnd.github.raw+json' 'repos/github/rest-api-description/contents/descriptions/api.github.com/api.github.com.2026-03-10.json?ref=0c949b6ae5e662b4f8bbb697f0a73bb543e400fc' > spec.json
bun tools/generate-rest.ts spec.json
```
