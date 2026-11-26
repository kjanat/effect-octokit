# rest.codeSecurity

Octokit exposes these methods on `octokit.rest.codeSecurity`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                      | Upstream route                                                                               | Pagination | SDK behavior |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------- | ------------ |
| `attachConfiguration`                       | `POST /orgs/{org}/code-security/configurations/{configuration_id}/attach`                    | —          | —            |
| `attachEnterpriseConfiguration`             | `POST /enterprises/{enterprise}/code-security/configurations/{configuration_id}/attach`      | —          | —            |
| `createConfiguration`                       | `POST /orgs/{org}/code-security/configurations`                                              | —          | —            |
| `createConfigurationForEnterprise`          | `POST /enterprises/{enterprise}/code-security/configurations`                                | —          | —            |
| `deleteConfiguration`                       | `DELETE /orgs/{org}/code-security/configurations/{configuration_id}`                         | —          | —            |
| `deleteConfigurationForEnterprise`          | `DELETE /enterprises/{enterprise}/code-security/configurations/{configuration_id}`           | —          | —            |
| `detachConfiguration`                       | `DELETE /orgs/{org}/code-security/configurations/detach`                                     | —          | —            |
| `getConfiguration`                          | `GET /orgs/{org}/code-security/configurations/{configuration_id}`                            | —          | —            |
| `getConfigurationForRepository`             | `GET /repos/{owner}/{repo}/code-security-configuration`                                      | —          | —            |
| `getConfigurationsForEnterprise`            | `GET /enterprises/{enterprise}/code-security/configurations`                                 | yes        | —            |
| `getConfigurationsForOrg`                   | `GET /orgs/{org}/code-security/configurations`                                               | yes        | —            |
| `getDefaultConfigurations`                  | `GET /orgs/{org}/code-security/configurations/defaults`                                      | —          | —            |
| `getDefaultConfigurationsForEnterprise`     | `GET /enterprises/{enterprise}/code-security/configurations/defaults`                        | —          | —            |
| `getRepositoriesForConfiguration`           | `GET /orgs/{org}/code-security/configurations/{configuration_id}/repositories`               | yes        | —            |
| `getRepositoriesForEnterpriseConfiguration` | `GET /enterprises/{enterprise}/code-security/configurations/{configuration_id}/repositories` | yes        | —            |
| `getSingleConfigurationForEnterprise`       | `GET /enterprises/{enterprise}/code-security/configurations/{configuration_id}`              | —          | —            |
| `setConfigurationAsDefault`                 | `PUT /orgs/{org}/code-security/configurations/{configuration_id}/defaults`                   | —          | —            |
| `setConfigurationAsDefaultForEnterprise`    | `PUT /enterprises/{enterprise}/code-security/configurations/{configuration_id}/defaults`     | —          | —            |
| `updateConfiguration`                       | `PATCH /orgs/{org}/code-security/configurations/{configuration_id}`                          | —          | —            |
| `updateEnterpriseConfiguration`             | `PATCH /enterprises/{enterprise}/code-security/configurations/{configuration_id}`            | —          | —            |
