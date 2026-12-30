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

## Measure Cloudflare Worker bundles

Build first, then run Wrangler locally with Node 24. No Cloudflare account or deployment is needed.

```sh
bun run build
npx --yes --package=wrangler@4.177.0 -- node tools/measure-workers.mjs
```

Append fixture names to measure a subset, for example `runner request-token raw-file git ./rest/repos`.
Each public JavaScript entry keeps every runtime export reachable. Named fixtures keep only selected bindings.
The `beepboop` fixture combines imports from the application in one Worker and excludes application code.
Sizes include Effect and any emitted Wasm. Wrangler reports upload and gzip sizes in KiB.
The last three columns count minified JavaScript bytes attributed by esbuild and separate Wasm bytes.
The command fails on unexpected dependency inclusion or missing positive controls.
The legacy `raw-via-refs` fixture reports Git overhead without requiring it to persist.
