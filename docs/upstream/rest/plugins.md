# Compare REST plugins

The umbrella client uses endpoint methods 17.0.0 and pagination 14.0.0. The research installation also includes standalone methods 18.0.0 and pagination 16.0.0. Both method lists are checked against their runtime exports. An em dash in place of a route means that method is absent.

[Standard client methods](README.md) · [Package versions](../profiles.md)

| Method                                                 | Umbrella route and behavior                                         | Standalone route and behavior                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `actions.getActionsCacheRetentionLimitForEnterprise`   | —                                                                   | `GET /enterprises/{enterprise}/actions/cache/retention-limit` —             |
| `actions.getActionsCacheRetentionLimitForOrganization` | —                                                                   | `GET /organizations/{org}/actions/cache/retention-limit` —                  |
| `actions.getActionsCacheRetentionLimitForRepository`   | —                                                                   | `GET /repos/{owner}/{repo}/actions/cache/retention-limit` —                 |
| `actions.getActionsCacheStorageLimitForEnterprise`     | —                                                                   | `GET /enterprises/{enterprise}/actions/cache/storage-limit` —               |
| `actions.getActionsCacheStorageLimitForOrganization`   | —                                                                   | `GET /organizations/{org}/actions/cache/storage-limit` —                    |
| `actions.getActionsCacheStorageLimitForRepository`     | —                                                                   | `GET /repos/{owner}/{repo}/actions/cache/storage-limit` —                   |
| `actions.setActionsCacheRetentionLimitForEnterprise`   | —                                                                   | `PUT /enterprises/{enterprise}/actions/cache/retention-limit` —             |
| `actions.setActionsCacheRetentionLimitForOrganization` | —                                                                   | `PUT /organizations/{org}/actions/cache/retention-limit` —                  |
| `actions.setActionsCacheRetentionLimitForRepository`   | —                                                                   | `PUT /repos/{owner}/{repo}/actions/cache/retention-limit` —                 |
| `actions.setActionsCacheStorageLimitForEnterprise`     | —                                                                   | `PUT /enterprises/{enterprise}/actions/cache/storage-limit` —               |
| `actions.setActionsCacheStorageLimitForOrganization`   | —                                                                   | `PUT /organizations/{org}/actions/cache/storage-limit` —                    |
| `actions.setActionsCacheStorageLimitForRepository`     | —                                                                   | `PUT /repos/{owner}/{repo}/actions/cache/storage-limit` —                   |
| `billing.deleteBudgetOrg`                              | —                                                                   | `DELETE /organizations/{org}/settings/billing/budgets/{budget_id}` —        |
| `billing.getAllBudgetsOrg`                             | —                                                                   | `GET /organizations/{org}/settings/billing/budgets` —                       |
| `billing.getBudgetOrg`                                 | —                                                                   | `GET /organizations/{org}/settings/billing/budgets/{budget_id}` —           |
| `billing.getGithubActionsBillingOrg`                   | `GET /orgs/{org}/settings/billing/actions` —                        | —                                                                           |
| `billing.getGithubActionsBillingUser`                  | `GET /users/{username}/settings/billing/actions` —                  | —                                                                           |
| `billing.getGithubBillingUsageSummaryReportOrg`        | —                                                                   | `GET /organizations/{org}/settings/billing/usage/summary` —                 |
| `billing.getGithubBillingUsageSummaryReportUser`       | —                                                                   | `GET /users/{username}/settings/billing/usage/summary` —                    |
| `billing.getGithubPackagesBillingOrg`                  | `GET /orgs/{org}/settings/billing/packages` —                       | —                                                                           |
| `billing.getGithubPackagesBillingUser`                 | `GET /users/{username}/settings/billing/packages` —                 | —                                                                           |
| `billing.getSharedStorageBillingOrg`                   | `GET /orgs/{org}/settings/billing/shared-storage` —                 | —                                                                           |
| `billing.getSharedStorageBillingUser`                  | `GET /users/{username}/settings/billing/shared-storage` —           | —                                                                           |
| `billing.updateBudgetOrg`                              | —                                                                   | `PATCH /organizations/{org}/settings/billing/budgets/{budget_id}` —         |
| `orgs.addSecurityManagerTeam`                          | `PUT /orgs/{org}/security-managers/teams/{team_slug}` deprecated    | —                                                                           |
| `orgs.createArtifactDeploymentRecord`                  | —                                                                   | `POST /orgs/{org}/artifacts/metadata/deployment-record` —                   |
| `orgs.listArtifactDeploymentRecords`                   | —                                                                   | `GET /orgs/{org}/artifacts/{subject_digest}/metadata/deployment-records` —  |
| `orgs.listSecurityManagerTeams`                        | `GET /orgs/{org}/security-managers` deprecated                      | —                                                                           |
| `orgs.removeSecurityManagerTeam`                       | `DELETE /orgs/{org}/security-managers/teams/{team_slug}` deprecated | —                                                                           |
| `orgs.setClusterDeploymentRecords`                     | —                                                                   | `POST /orgs/{org}/artifacts/metadata/deployment-record/cluster/{cluster}` — |
| `projects.addFieldForOrg`                              | —                                                                   | `POST /orgs/{org}/projectsV2/{project_number}/fields` —                     |
| `projects.addFieldForUser`                             | —                                                                   | `POST /users/{username}/projectsV2/{project_number}/fields` —               |
| `projects.createDraftItemForAuthenticatedUser`         | —                                                                   | `POST /user/{user_id}/projectsV2/{project_number}/drafts` —                 |
| `projects.createDraftItemForOrg`                       | —                                                                   | `POST /orgs/{org}/projectsV2/{project_number}/drafts` —                     |

## Pagination differences

| Route                                                                                                   | Umbrella | Standalone |
| ------------------------------------------------------------------------------------------------------- | -------- | ---------- |
| `GET /agents/repos/{owner}/{repo}/tasks`                                                                | —        | yes        |
| `GET /agents/tasks`                                                                                     | —        | yes        |
| `GET /enterprises/{enterprise}/dependabot/repository-access`                                            | —        | yes        |
| `GET /organizations/{org}/dependabot/repository-access`                                                 | yes      | —          |
| `GET /organizations/{org}/settings/billing/budgets`                                                     | —        | yes        |
| `GET /orgs/{org}/agents/secrets`                                                                        | —        | yes        |
| `GET /orgs/{org}/agents/secrets/{secret_name}/repositories`                                             | —        | yes        |
| `GET /orgs/{org}/agents/variables`                                                                      | —        | yes        |
| `GET /orgs/{org}/agents/variables/{name}/repositories`                                                  | —        | yes        |
| `GET /orgs/{org}/copilot-spaces`                                                                        | —        | yes        |
| `GET /orgs/{org}/copilot/coding-agent/permissions/repositories`                                         | —        | yes        |
| `GET /orgs/{org}/copilot/metrics`                                                                       | yes      | —          |
| `GET /orgs/{org}/dependabot/repository-access`                                                          | —        | yes        |
| `GET /orgs/{org}/projects`                                                                              | yes      | —          |
| `GET /orgs/{org}/projectsV2/{project_number}/views/{view_number}/items`                                 | —        | yes        |
| `GET /orgs/{org}/secret-scanning/custom-patterns`                                                       | —        | yes        |
| `GET /orgs/{org}/team/{team_slug}/copilot/metrics`                                                      | yes      | —          |
| `GET /orgs/{org}/teams/{team_slug}/discussions`                                                         | yes      | —          |
| `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments`                            | yes      | —          |
| `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}/reactions` | yes      | —          |
| `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/reactions`                           | yes      | —          |
| `GET /orgs/{org}/teams/{team_slug}/projects`                                                            | yes      | —          |
| `GET /projects/{project_id}/collaborators`                                                              | yes      | —          |
| `GET /repos/{owner}/{repo}/actions/concurrency_groups`                                                  | —        | yes        |
| `GET /repos/{owner}/{repo}/actions/runs/{run_id}/concurrency_groups`                                    | —        | yes        |
| `GET /repos/{owner}/{repo}/agents/organization-secrets`                                                 | —        | yes        |
| `GET /repos/{owner}/{repo}/agents/organization-variables`                                               | —        | yes        |
| `GET /repos/{owner}/{repo}/agents/secrets`                                                              | —        | yes        |
| `GET /repos/{owner}/{repo}/agents/variables`                                                            | —        | yes        |
| `GET /repos/{owner}/{repo}/code-quality/findings`                                                       | —        | yes        |
| `GET /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values`                                    | —        | yes        |
| `GET /repos/{owner}/{repo}/issues/{issue_number}/suggestions`                                           | —        | yes        |
| `GET /repos/{owner}/{repo}/projects`                                                                    | yes      | —          |
| `GET /repos/{owner}/{repo}/secret-scanning/custom-patterns`                                             | —        | yes        |
| `GET /repos/{owner}/{repo}/stacks`                                                                      | —        | yes        |
| `GET /teams/{team_id}/discussions`                                                                      | yes      | —          |
| `GET /teams/{team_id}/discussions/{discussion_number}/comments`                                         | yes      | —          |
| `GET /teams/{team_id}/discussions/{discussion_number}/comments/{comment_number}/reactions`              | yes      | —          |
| `GET /teams/{team_id}/discussions/{discussion_number}/reactions`                                        | yes      | —          |
| `GET /teams/{team_id}/projects`                                                                         | yes      | —          |
| `GET /users/{username}/copilot-spaces`                                                                  | —        | yes        |
| `GET /users/{username}/projects`                                                                        | yes      | —          |
| `GET /users/{username}/projectsV2/{project_number}/views/{view_number}/items`                           | —        | yes        |
