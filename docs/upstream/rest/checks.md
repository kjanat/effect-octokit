# rest.checks

Octokit exposes these methods on `octokit.rest.checks`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                 | Upstream route                                                       | Pagination | SDK behavior |
| ---------------------- | -------------------------------------------------------------------- | ---------- | ------------ |
| `create`               | `POST /repos/{owner}/{repo}/check-runs`                              | —          | —            |
| `createSuite`          | `POST /repos/{owner}/{repo}/check-suites`                            | —          | —            |
| `get`                  | `GET /repos/{owner}/{repo}/check-runs/{check_run_id}`                | —          | —            |
| `getSuite`             | `GET /repos/{owner}/{repo}/check-suites/{check_suite_id}`            | —          | —            |
| `listAnnotations`      | `GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations`    | yes        | —            |
| `listForRef`           | `GET /repos/{owner}/{repo}/commits/{ref}/check-runs`                 | yes        | —            |
| `listForSuite`         | `GET /repos/{owner}/{repo}/check-suites/{check_suite_id}/check-runs` | yes        | —            |
| `listSuitesForRef`     | `GET /repos/{owner}/{repo}/commits/{ref}/check-suites`               | yes        | —            |
| `rerequestRun`         | `POST /repos/{owner}/{repo}/check-runs/{check_run_id}/rerequest`     | —          | —            |
| `rerequestSuite`       | `POST /repos/{owner}/{repo}/check-suites/{check_suite_id}/rerequest` | —          | —            |
| `setSuitesPreferences` | `PATCH /repos/{owner}/{repo}/check-suites/preferences`               | —          | —            |
| `update`               | `PATCH /repos/{owner}/{repo}/check-runs/{check_run_id}`              | —          | —            |
