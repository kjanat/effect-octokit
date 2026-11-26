# rest.enterpriseTeamOrganizations

Octokit exposes these methods on `octokit.rest.enterpriseTeamOrganizations`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method           | Upstream route                                                                 | Pagination | SDK behavior |
| ---------------- | ------------------------------------------------------------------------------ | ---------- | ------------ |
| `add`            | `PUT /enterprises/{enterprise}/teams/{enterprise-team}/organizations/{org}`    | —          | —            |
| `bulkAdd`        | `POST /enterprises/{enterprise}/teams/{enterprise-team}/organizations/add`     | —          | —            |
| `bulkRemove`     | `POST /enterprises/{enterprise}/teams/{enterprise-team}/organizations/remove`  | —          | —            |
| `delete`         | `DELETE /enterprises/{enterprise}/teams/{enterprise-team}/organizations/{org}` | —          | —            |
| `getAssignment`  | `GET /enterprises/{enterprise}/teams/{enterprise-team}/organizations/{org}`    | —          | —            |
| `getAssignments` | `GET /enterprises/{enterprise}/teams/{enterprise-team}/organizations`          | yes        | —            |
