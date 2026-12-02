# rest.teams

Octokit exposes these methods on `octokit.rest.teams`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                              | Upstream route                                                                                   | Pagination | SDK behavior |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ | ---------- | ------------ |
| `addOrUpdateMembershipForUserInOrg` | `PUT /orgs/{org}/teams/{team_slug}/memberships/{username}`                                       | —          | —            |
| `addOrUpdateRepoPermissionsInOrg`   | `PUT /orgs/{org}/teams/{team_slug}/repos/{owner}/{repo}`                                         | —          | —            |
| `checkPermissionsForRepoInOrg`      | `GET /orgs/{org}/teams/{team_slug}/repos/{owner}/{repo}`                                         | —          | —            |
| `create`                            | `POST /orgs/{org}/teams`                                                                         | —          | —            |
| `createDiscussionCommentInOrg`      | `POST /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments`                    | —          | —            |
| `createDiscussionInOrg`             | `POST /orgs/{org}/teams/{team_slug}/discussions`                                                 | —          | —            |
| `deleteDiscussionCommentInOrg`      | `DELETE /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}` | —          | —            |
| `deleteDiscussionInOrg`             | `DELETE /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}`                           | —          | —            |
| `deleteInOrg`                       | `DELETE /orgs/{org}/teams/{team_slug}`                                                           | —          | —            |
| `getByName`                         | `GET /orgs/{org}/teams/{team_slug}`                                                              | —          | —            |
| `getDiscussionCommentInOrg`         | `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}`    | —          | —            |
| `getDiscussionInOrg`                | `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}`                              | —          | —            |
| `getMembershipForUserInOrg`         | `GET /orgs/{org}/teams/{team_slug}/memberships/{username}`                                       | —          | —            |
| `list`                              | `GET /orgs/{org}/teams`                                                                          | yes        | —            |
| `listChildInOrg`                    | `GET /orgs/{org}/teams/{team_slug}/teams`                                                        | yes        | —            |
| `listDiscussionCommentsInOrg`       | `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments`                     | —          | —            |
| `listDiscussionsInOrg`              | `GET /orgs/{org}/teams/{team_slug}/discussions`                                                  | —          | —            |
| `listForAuthenticatedUser`          | `GET /user/teams`                                                                                | yes        | —            |
| `listMembersInOrg`                  | `GET /orgs/{org}/teams/{team_slug}/members`                                                      | yes        | —            |
| `listPendingInvitationsInOrg`       | `GET /orgs/{org}/teams/{team_slug}/invitations`                                                  | yes        | —            |
| `listReposInOrg`                    | `GET /orgs/{org}/teams/{team_slug}/repos`                                                        | yes        | —            |
| `removeMembershipForUserInOrg`      | `DELETE /orgs/{org}/teams/{team_slug}/memberships/{username}`                                    | —          | —            |
| `removeRepoInOrg`                   | `DELETE /orgs/{org}/teams/{team_slug}/repos/{owner}/{repo}`                                      | —          | —            |
| `updateDiscussionCommentInOrg`      | `PATCH /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}`  | —          | —            |
| `updateDiscussionInOrg`             | `PATCH /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}`                            | —          | —            |
| `updateInOrg`                       | `PATCH /orgs/{org}/teams/{team_slug}`                                                            | —          | —            |
