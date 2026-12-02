# rest.billing

Octokit exposes these methods on `octokit.rest.billing`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                          | Upstream route                                                     | Pagination | SDK behavior |
| ----------------------------------------------- | ------------------------------------------------------------------ | ---------- | ------------ |
| `deleteBudgetOrg`                               | `DELETE /organizations/{org}/settings/billing/budgets/{budget_id}` | —          | —            |
| `getAllBudgetsOrg`                              | `GET /organizations/{org}/settings/billing/budgets`                | yes        | —            |
| `getBudgetOrg`                                  | `GET /organizations/{org}/settings/billing/budgets/{budget_id}`    | —          | —            |
| `getGithubBillingPremiumRequestUsageReportOrg`  | `GET /organizations/{org}/settings/billing/premium_request/usage`  | —          | —            |
| `getGithubBillingPremiumRequestUsageReportUser` | `GET /users/{username}/settings/billing/premium_request/usage`     | —          | —            |
| `getGithubBillingUsageReportOrg`                | `GET /organizations/{org}/settings/billing/usage`                  | —          | —            |
| `getGithubBillingUsageReportUser`               | `GET /users/{username}/settings/billing/usage`                     | —          | —            |
| `getGithubBillingUsageSummaryReportOrg`         | `GET /organizations/{org}/settings/billing/usage/summary`          | —          | —            |
| `getGithubBillingUsageSummaryReportUser`        | `GET /users/{username}/settings/billing/usage/summary`             | —          | —            |
| `updateBudgetOrg`                               | `PATCH /organizations/{org}/settings/billing/budgets/{budget_id}`  | —          | —            |
