# rest.campaigns

Octokit exposes these methods on `octokit.rest.campaigns`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method               | Upstream route                                   | Pagination | SDK behavior |
| -------------------- | ------------------------------------------------ | ---------- | ------------ |
| `createCampaign`     | `POST /orgs/{org}/campaigns`                     | —          | —            |
| `deleteCampaign`     | `DELETE /orgs/{org}/campaigns/{campaign_number}` | —          | —            |
| `getCampaignSummary` | `GET /orgs/{org}/campaigns/{campaign_number}`    | —          | —            |
| `listOrgCampaigns`   | `GET /orgs/{org}/campaigns`                      | yes        | —            |
| `updateCampaign`     | `PATCH /orgs/{org}/campaigns/{campaign_number}`  | —          | —            |
