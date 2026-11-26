# rest.codespaces

Octokit exposes these methods on `octokit.rest.codespaces`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                              | Upstream route                                                                     | Pagination | SDK behavior                           |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------- | -------------------------------------- |
| `addRepositoryForSecretForAuthenticatedUser`        | `PUT /user/codespaces/secrets/{secret_name}/repositories/{repository_id}`          | —          | —                                      |
| `addSelectedRepoToOrgSecret`                        | `PUT /orgs/{org}/codespaces/secrets/{secret_name}/repositories/{repository_id}`    | —          | —                                      |
| `checkPermissionsForDevcontainer`                   | `GET /repos/{owner}/{repo}/codespaces/permissions_check`                           | —          | —                                      |
| `codespaceMachinesForAuthenticatedUser`             | `GET /user/codespaces/{codespace_name}/machines`                                   | —          | —                                      |
| `createForAuthenticatedUser`                        | `POST /user/codespaces`                                                            | —          | —                                      |
| `createOrUpdateOrgSecret`                           | `PUT /orgs/{org}/codespaces/secrets/{secret_name}`                                 | —          | —                                      |
| `createOrUpdateRepoSecret`                          | `PUT /repos/{owner}/{repo}/codespaces/secrets/{secret_name}`                       | —          | —                                      |
| `createOrUpdateSecretForAuthenticatedUser`          | `PUT /user/codespaces/secrets/{secret_name}`                                       | —          | —                                      |
| `createWithPrForAuthenticatedUser`                  | `POST /repos/{owner}/{repo}/pulls/{pull_number}/codespaces`                        | —          | —                                      |
| `createWithRepoForAuthenticatedUser`                | `POST /repos/{owner}/{repo}/codespaces`                                            | —          | —                                      |
| `deleteForAuthenticatedUser`                        | `DELETE /user/codespaces/{codespace_name}`                                         | —          | —                                      |
| `deleteFromOrganization`                            | `DELETE /orgs/{org}/members/{username}/codespaces/{codespace_name}`                | —          | —                                      |
| `deleteOrgSecret`                                   | `DELETE /orgs/{org}/codespaces/secrets/{secret_name}`                              | —          | —                                      |
| `deleteRepoSecret`                                  | `DELETE /repos/{owner}/{repo}/codespaces/secrets/{secret_name}`                    | —          | —                                      |
| `deleteSecretForAuthenticatedUser`                  | `DELETE /user/codespaces/secrets/{secret_name}`                                    | —          | —                                      |
| `exportForAuthenticatedUser`                        | `POST /user/codespaces/{codespace_name}/exports`                                   | —          | —                                      |
| `getCodespacesForUserInOrg`                         | `GET /orgs/{org}/members/{username}/codespaces`                                    | yes        | —                                      |
| `getExportDetailsForAuthenticatedUser`              | `GET /user/codespaces/{codespace_name}/exports/{export_id}`                        | —          | —                                      |
| `getForAuthenticatedUser`                           | `GET /user/codespaces/{codespace_name}`                                            | —          | —                                      |
| `getOrgPublicKey`                                   | `GET /orgs/{org}/codespaces/secrets/public-key`                                    | —          | —                                      |
| `getOrgSecret`                                      | `GET /orgs/{org}/codespaces/secrets/{secret_name}`                                 | —          | —                                      |
| `getPublicKeyForAuthenticatedUser`                  | `GET /user/codespaces/secrets/public-key`                                          | —          | —                                      |
| `getRepoPublicKey`                                  | `GET /repos/{owner}/{repo}/codespaces/secrets/public-key`                          | —          | —                                      |
| `getRepoSecret`                                     | `GET /repos/{owner}/{repo}/codespaces/secrets/{secret_name}`                       | —          | —                                      |
| `getSecretForAuthenticatedUser`                     | `GET /user/codespaces/secrets/{secret_name}`                                       | —          | —                                      |
| `listDevcontainersInRepositoryForAuthenticatedUser` | `GET /repos/{owner}/{repo}/codespaces/devcontainers`                               | yes        | —                                      |
| `listForAuthenticatedUser`                          | `GET /user/codespaces`                                                             | yes        | —                                      |
| `listInOrganization`                                | `GET /orgs/{org}/codespaces`                                                       | yes        | `renamedParameters` `{"org_id":"org"}` |
| `listInRepositoryForAuthenticatedUser`              | `GET /repos/{owner}/{repo}/codespaces`                                             | yes        | —                                      |
| `listOrgSecrets`                                    | `GET /orgs/{org}/codespaces/secrets`                                               | yes        | —                                      |
| `listRepoSecrets`                                   | `GET /repos/{owner}/{repo}/codespaces/secrets`                                     | yes        | —                                      |
| `listRepositoriesForSecretForAuthenticatedUser`     | `GET /user/codespaces/secrets/{secret_name}/repositories`                          | —          | —                                      |
| `listSecretsForAuthenticatedUser`                   | `GET /user/codespaces/secrets`                                                     | yes        | —                                      |
| `listSelectedReposForOrgSecret`                     | `GET /orgs/{org}/codespaces/secrets/{secret_name}/repositories`                    | yes        | —                                      |
| `preFlightWithRepoForAuthenticatedUser`             | `GET /repos/{owner}/{repo}/codespaces/new`                                         | —          | —                                      |
| `publishForAuthenticatedUser`                       | `POST /user/codespaces/{codespace_name}/publish`                                   | —          | —                                      |
| `removeRepositoryForSecretForAuthenticatedUser`     | `DELETE /user/codespaces/secrets/{secret_name}/repositories/{repository_id}`       | —          | —                                      |
| `removeSelectedRepoFromOrgSecret`                   | `DELETE /orgs/{org}/codespaces/secrets/{secret_name}/repositories/{repository_id}` | —          | —                                      |
| `repoMachinesForAuthenticatedUser`                  | `GET /repos/{owner}/{repo}/codespaces/machines`                                    | —          | —                                      |
| `setRepositoriesForSecretForAuthenticatedUser`      | `PUT /user/codespaces/secrets/{secret_name}/repositories`                          | —          | —                                      |
| `setSelectedReposForOrgSecret`                      | `PUT /orgs/{org}/codespaces/secrets/{secret_name}/repositories`                    | —          | —                                      |
| `startForAuthenticatedUser`                         | `POST /user/codespaces/{codespace_name}/start`                                     | —          | —                                      |
| `stopForAuthenticatedUser`                          | `POST /user/codespaces/{codespace_name}/stop`                                      | —          | —                                      |
| `stopInOrganization`                                | `POST /orgs/{org}/members/{username}/codespaces/{codespace_name}/stop`             | —          | —                                      |
| `updateForAuthenticatedUser`                        | `PATCH /user/codespaces/{codespace_name}`                                          | —          | —                                      |
