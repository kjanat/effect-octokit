# rest.copilot

Octokit exposes these methods on `octokit.rest.copilot`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                | Upstream route                                      | Pagination | SDK behavior |
| ------------------------------------- | --------------------------------------------------- | ---------- | ------------ |
| `addCopilotSeatsForTeams`             | `POST /orgs/{org}/copilot/billing/selected_teams`   | —          | —            |
| `addCopilotSeatsForUsers`             | `POST /orgs/{org}/copilot/billing/selected_users`   | —          | —            |
| `cancelCopilotSeatAssignmentForTeams` | `DELETE /orgs/{org}/copilot/billing/selected_teams` | —          | —            |
| `cancelCopilotSeatAssignmentForUsers` | `DELETE /orgs/{org}/copilot/billing/selected_users` | —          | —            |
| `copilotMetricsForOrganization`       | `GET /orgs/{org}/copilot/metrics`                   | yes        | —            |
| `copilotMetricsForTeam`               | `GET /orgs/{org}/team/{team_slug}/copilot/metrics`  | yes        | —            |
| `getCopilotOrganizationDetails`       | `GET /orgs/{org}/copilot/billing`                   | —          | —            |
| `getCopilotSeatDetailsForUser`        | `GET /orgs/{org}/members/{username}/copilot`        | —          | —            |
| `listCopilotSeats`                    | `GET /orgs/{org}/copilot/billing/seats`             | yes        | —            |
