# Documentation site

Astro 7 renders the landing page. Starlight renders the guides and API reference, with a Pagefind index for full-text search. Edit the public guides in [docs](../docs/README.md) and their navigation in [astro.config.ts](astro.config.ts). Keep contributor instructions in [CONTRIBUTING.md](../CONTRIBUTING.md) and project READMEs outside `docs/`. The [content integration](scripts/repository-docs.ts) derives page titles, routes and internal links from those files at build time. It generates resource pages from the [REST route map](../src/generated/routes.ts).

From the repository root, run `bun run docs:dev` for local development or `bun run docs:build` for static output in `site/dist/`. Use `bun run docs:preview` to serve the production build locally. `DOCS_ORIGIN` sets the canonical origin and `DOCS_BASE` sets the path prefix. Use `/` for a domain root or `/effect-octokit/` for a project site.

The [CI workflow](../.github/workflows/ci.yml) builds the site for pull requests. The [Pages workflow](../.github/workflows/pages.yml) builds and deploys on pushes to master and on manual dispatch to a repository configured for GitHub Actions Pages.

## Brand assets

[Glass octopus key art](public/brand/medusa.webp), [vector mark](public/brand/mark.svg), [touch icon](public/brand/touch-icon.png) and [favicon](public/favicon.ico) live with the site. The [MP4](public/brand/intro.mp4) uses H.264. The [README GIF](public/brand/intro.gif) uses a still background to keep its download small. Run `bun tools/brand/render.ts` at the repository root to rebuild both from the key art with FFmpeg and DejaVu Sans. The website plays the intro on demand.
