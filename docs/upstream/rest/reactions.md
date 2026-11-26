# rest.reactions

Octokit exposes these methods on `octokit.rest.reactions`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                | Upstream route                                                                                                           | Pagination | SDK behavior |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------ |
| `createForCommitComment`              | `POST /repos/{owner}/{repo}/comments/{comment_id}/reactions`                                                             | —          | —            |
| `createForIssue`                      | `POST /repos/{owner}/{repo}/issues/{issue_number}/reactions`                                                             | —          | —            |
| `createForIssueComment`               | `POST /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions`                                                      | —          | —            |
| `createForPullRequestReviewComment`   | `POST /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions`                                                       | —          | —            |
| `createForRelease`                    | `POST /repos/{owner}/{repo}/releases/{release_id}/reactions`                                                             | —          | —            |
| `createForTeamDiscussionCommentInOrg` | `POST /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}/reactions`                 | —          | —            |
| `createForTeamDiscussionInOrg`        | `POST /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/reactions`                                           | —          | —            |
| `deleteForCommitComment`              | `DELETE /repos/{owner}/{repo}/comments/{comment_id}/reactions/{reaction_id}`                                             | —          | —            |
| `deleteForIssue`                      | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/reactions/{reaction_id}`                                             | —          | —            |
| `deleteForIssueComment`               | `DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions/{reaction_id}`                                      | —          | —            |
| `deleteForPullRequestComment`         | `DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions/{reaction_id}`                                       | —          | —            |
| `deleteForRelease`                    | `DELETE /repos/{owner}/{repo}/releases/{release_id}/reactions/{reaction_id}`                                             | —          | —            |
| `deleteForTeamDiscussion`             | `DELETE /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/reactions/{reaction_id}`                           | —          | —            |
| `deleteForTeamDiscussionComment`      | `DELETE /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}/reactions/{reaction_id}` | —          | —            |
| `listForCommitComment`                | `GET /repos/{owner}/{repo}/comments/{comment_id}/reactions`                                                              | yes        | —            |
| `listForIssue`                        | `GET /repos/{owner}/{repo}/issues/{issue_number}/reactions`                                                              | yes        | —            |
| `listForIssueComment`                 | `GET /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions`                                                       | yes        | —            |
| `listForPullRequestReviewComment`     | `GET /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions`                                                        | yes        | —            |
| `listForRelease`                      | `GET /repos/{owner}/{repo}/releases/{release_id}/reactions`                                                              | yes        | —            |
| `listForTeamDiscussionCommentInOrg`   | `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/comments/{comment_number}/reactions`                  | yes        | —            |
| `listForTeamDiscussionInOrg`          | `GET /orgs/{org}/teams/{team_slug}/discussions/{discussion_number}/reactions`                                            | yes        | —            |
