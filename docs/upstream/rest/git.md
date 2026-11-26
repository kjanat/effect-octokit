# rest.git

Octokit exposes these methods on `octokit.rest.git`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method             | Upstream route                                       | Pagination | SDK behavior |
| ------------------ | ---------------------------------------------------- | ---------- | ------------ |
| `createBlob`       | `POST /repos/{owner}/{repo}/git/blobs`               | —          | —            |
| `createCommit`     | `POST /repos/{owner}/{repo}/git/commits`             | —          | —            |
| `createRef`        | `POST /repos/{owner}/{repo}/git/refs`                | —          | —            |
| `createTag`        | `POST /repos/{owner}/{repo}/git/tags`                | —          | —            |
| `createTree`       | `POST /repos/{owner}/{repo}/git/trees`               | —          | —            |
| `deleteRef`        | `DELETE /repos/{owner}/{repo}/git/refs/{ref}`        | —          | —            |
| `getBlob`          | `GET /repos/{owner}/{repo}/git/blobs/{file_sha}`     | —          | —            |
| `getCommit`        | `GET /repos/{owner}/{repo}/git/commits/{commit_sha}` | —          | —            |
| `getRef`           | `GET /repos/{owner}/{repo}/git/ref/{ref}`            | —          | —            |
| `getTag`           | `GET /repos/{owner}/{repo}/git/tags/{tag_sha}`       | —          | —            |
| `getTree`          | `GET /repos/{owner}/{repo}/git/trees/{tree_sha}`     | —          | —            |
| `listMatchingRefs` | `GET /repos/{owner}/{repo}/git/matching-refs/{ref}`  | —          | —            |
| `updateRef`        | `PATCH /repos/{owner}/{repo}/git/refs/{ref}`         | —          | —            |
