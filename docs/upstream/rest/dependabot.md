# rest.dependabot

Octokit exposes these methods on `octokit.rest.dependabot`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                            | Upstream route                                                                     | Pagination | SDK behavior |
| --------------------------------- | ---------------------------------------------------------------------------------- | ---------- | ------------ |
| `addSelectedRepoToOrgSecret`      | `PUT /orgs/{org}/dependabot/secrets/{secret_name}/repositories/{repository_id}`    | —          | —            |
| `createOrUpdateOrgSecret`         | `PUT /orgs/{org}/dependabot/secrets/{secret_name}`                                 | —          | —            |
| `createOrUpdateRepoSecret`        | `PUT /repos/{owner}/{repo}/dependabot/secrets/{secret_name}`                       | —          | —            |
| `deleteOrgSecret`                 | `DELETE /orgs/{org}/dependabot/secrets/{secret_name}`                              | —          | —            |
| `deleteRepoSecret`                | `DELETE /repos/{owner}/{repo}/dependabot/secrets/{secret_name}`                    | —          | —            |
| `getAlert`                        | `GET /repos/{owner}/{repo}/dependabot/alerts/{alert_number}`                       | —          | —            |
| `getOrgPublicKey`                 | `GET /orgs/{org}/dependabot/secrets/public-key`                                    | —          | —            |
| `getOrgSecret`                    | `GET /orgs/{org}/dependabot/secrets/{secret_name}`                                 | —          | —            |
| `getRepoPublicKey`                | `GET /repos/{owner}/{repo}/dependabot/secrets/public-key`                          | —          | —            |
| `getRepoSecret`                   | `GET /repos/{owner}/{repo}/dependabot/secrets/{secret_name}`                       | —          | —            |
| `listAlertsForEnterprise`         | `GET /enterprises/{enterprise}/dependabot/alerts`                                  | yes        | —            |
| `listAlertsForOrg`                | `GET /orgs/{org}/dependabot/alerts`                                                | yes        | —            |
| `listAlertsForRepo`               | `GET /repos/{owner}/{repo}/dependabot/alerts`                                      | yes        | —            |
| `listOrgSecrets`                  | `GET /orgs/{org}/dependabot/secrets`                                               | yes        | —            |
| `listRepoSecrets`                 | `GET /repos/{owner}/{repo}/dependabot/secrets`                                     | yes        | —            |
| `listSelectedReposForOrgSecret`   | `GET /orgs/{org}/dependabot/secrets/{secret_name}/repositories`                    | yes        | —            |
| `removeSelectedRepoFromOrgSecret` | `DELETE /orgs/{org}/dependabot/secrets/{secret_name}/repositories/{repository_id}` | —          | —            |
| `repositoryAccessForOrg`          | `GET /organizations/{org}/dependabot/repository-access`                            | yes        | —            |
| `setRepositoryAccessDefaultLevel` | `PUT /organizations/{org}/dependabot/repository-access/default-level`              | —          | —            |
| `setSelectedReposForOrgSecret`    | `PUT /orgs/{org}/dependabot/secrets/{secret_name}/repositories`                    | —          | —            |
| `updateAlert`                     | `PATCH /repos/{owner}/{repo}/dependabot/alerts/{alert_number}`                     | —          | —            |
| `updateRepositoryAccessForOrg`    | `PATCH /organizations/{org}/dependabot/repository-access`                          | —          | —            |
