# rest.secretScanning

Octokit exposes these methods on `octokit.rest.secretScanning`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                       | Upstream route                                                              | Pagination | SDK behavior |
| ---------------------------- | --------------------------------------------------------------------------- | ---------- | ------------ |
| `createPushProtectionBypass` | `POST /repos/{owner}/{repo}/secret-scanning/push-protection-bypasses`       | —          | —            |
| `getAlert`                   | `GET /repos/{owner}/{repo}/secret-scanning/alerts/{alert_number}`           | —          | —            |
| `getScanHistory`             | `GET /repos/{owner}/{repo}/secret-scanning/scan-history`                    | —          | —            |
| `listAlertsForOrg`           | `GET /orgs/{org}/secret-scanning/alerts`                                    | yes        | —            |
| `listAlertsForRepo`          | `GET /repos/{owner}/{repo}/secret-scanning/alerts`                          | yes        | —            |
| `listLocationsForAlert`      | `GET /repos/{owner}/{repo}/secret-scanning/alerts/{alert_number}/locations` | yes        | —            |
| `listOrgPatternConfigs`      | `GET /orgs/{org}/secret-scanning/pattern-configurations`                    | —          | —            |
| `updateAlert`                | `PATCH /repos/{owner}/{repo}/secret-scanning/alerts/{alert_number}`         | —          | —            |
| `updateOrgPatternConfigs`    | `PATCH /orgs/{org}/secret-scanning/pattern-configurations`                  | —          | —            |
