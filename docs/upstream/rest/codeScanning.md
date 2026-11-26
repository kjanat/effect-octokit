# rest.codeScanning

Octokit exposes these methods on `octokit.rest.codeScanning`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                       | Upstream route                                                                                                                | Pagination | SDK behavior                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------- |
| `commitAutofix`              | `POST /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/autofix/commits`                                              | —          | —                                                 |
| `createAutofix`              | `POST /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/autofix`                                                      | —          | —                                                 |
| `createVariantAnalysis`      | `POST /repos/{owner}/{repo}/code-scanning/codeql/variant-analyses`                                                            | —          | —                                                 |
| `deleteAnalysis`             | `DELETE /repos/{owner}/{repo}/code-scanning/analyses/{analysis_id}{?confirm_delete}`                                          | —          | —                                                 |
| `deleteCodeqlDatabase`       | `DELETE /repos/{owner}/{repo}/code-scanning/codeql/databases/{language}`                                                      | —          | —                                                 |
| `getAlert`                   | `GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}`                                                               | —          | `renamedParameters` `{"alert_id":"alert_number"}` |
| `getAnalysis`                | `GET /repos/{owner}/{repo}/code-scanning/analyses/{analysis_id}`                                                              | —          | —                                                 |
| `getAutofix`                 | `GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/autofix`                                                       | —          | —                                                 |
| `getCodeqlDatabase`          | `GET /repos/{owner}/{repo}/code-scanning/codeql/databases/{language}`                                                         | —          | —                                                 |
| `getDefaultSetup`            | `GET /repos/{owner}/{repo}/code-scanning/default-setup`                                                                       | —          | —                                                 |
| `getSarif`                   | `GET /repos/{owner}/{repo}/code-scanning/sarifs/{sarif_id}`                                                                   | —          | —                                                 |
| `getVariantAnalysis`         | `GET /repos/{owner}/{repo}/code-scanning/codeql/variant-analyses/{codeql_variant_analysis_id}`                                | —          | —                                                 |
| `getVariantAnalysisRepoTask` | `GET /repos/{owner}/{repo}/code-scanning/codeql/variant-analyses/{codeql_variant_analysis_id}/repos/{repo_owner}/{repo_name}` | —          | —                                                 |
| `listAlertInstances`         | `GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/instances`                                                     | yes        | —                                                 |
| `listAlertsForOrg`           | `GET /orgs/{org}/code-scanning/alerts`                                                                                        | yes        | —                                                 |
| `listAlertsForRepo`          | `GET /repos/{owner}/{repo}/code-scanning/alerts`                                                                              | yes        | —                                                 |
| `listAlertsInstances`        | `GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/instances`                                                     | yes        | renamed to `codeScanning.listAlertInstances`      |
| `listCodeqlDatabases`        | `GET /repos/{owner}/{repo}/code-scanning/codeql/databases`                                                                    | —          | —                                                 |
| `listRecentAnalyses`         | `GET /repos/{owner}/{repo}/code-scanning/analyses`                                                                            | yes        | —                                                 |
| `updateAlert`                | `PATCH /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}`                                                             | —          | —                                                 |
| `updateDefaultSetup`         | `PATCH /repos/{owner}/{repo}/code-scanning/default-setup`                                                                     | —          | —                                                 |
| `uploadSarif`                | `POST /repos/{owner}/{repo}/code-scanning/sarifs`                                                                             | —          | —                                                 |
