# rest.dependencyGraph

Octokit exposes these methods on `octokit.rest.dependencyGraph`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                     | Upstream route                                                  | Pagination | SDK behavior |
| -------------------------- | --------------------------------------------------------------- | ---------- | ------------ |
| `createRepositorySnapshot` | `POST /repos/{owner}/{repo}/dependency-graph/snapshots`         | —          | —            |
| `diffRange`                | `GET /repos/{owner}/{repo}/dependency-graph/compare/{basehead}` | —          | —            |
| `exportSbom`               | `GET /repos/{owner}/{repo}/dependency-graph/sbom`               | —          | —            |
