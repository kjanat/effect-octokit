# rest.enterpriseTeamMemberships

Octokit exposes these methods on `octokit.rest.enterpriseTeamMemberships`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method       | Upstream route                                                                    | Pagination | SDK behavior |
| ------------ | --------------------------------------------------------------------------------- | ---------- | ------------ |
| `add`        | `PUT /enterprises/{enterprise}/teams/{enterprise-team}/memberships/{username}`    | —          | —            |
| `bulkAdd`    | `POST /enterprises/{enterprise}/teams/{enterprise-team}/memberships/add`          | —          | —            |
| `bulkRemove` | `POST /enterprises/{enterprise}/teams/{enterprise-team}/memberships/remove`       | —          | —            |
| `get`        | `GET /enterprises/{enterprise}/teams/{enterprise-team}/memberships/{username}`    | —          | —            |
| `list`       | `GET /enterprises/{enterprise}/teams/{enterprise-team}/memberships`               | yes        | —            |
| `remove`     | `DELETE /enterprises/{enterprise}/teams/{enterprise-team}/memberships/{username}` | —          | —            |
