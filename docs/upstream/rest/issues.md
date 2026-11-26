# rest.issues

Octokit exposes these methods on `octokit.rest.issues`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                          | Upstream route                                                                          | Pagination | SDK behavior |
| ------------------------------- | --------------------------------------------------------------------------------------- | ---------- | ------------ |
| `addAssignees`                  | `POST /repos/{owner}/{repo}/issues/{issue_number}/assignees`                            | —          | —            |
| `addBlockedByDependency`        | `POST /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by`              | —          | —            |
| `addLabels`                     | `POST /repos/{owner}/{repo}/issues/{issue_number}/labels`                               | —          | —            |
| `addSubIssue`                   | `POST /repos/{owner}/{repo}/issues/{issue_number}/sub_issues`                           | —          | —            |
| `checkUserCanBeAssigned`        | `GET /repos/{owner}/{repo}/assignees/{assignee}`                                        | —          | —            |
| `checkUserCanBeAssignedToIssue` | `GET /repos/{owner}/{repo}/issues/{issue_number}/assignees/{assignee}`                  | —          | —            |
| `create`                        | `POST /repos/{owner}/{repo}/issues`                                                     | —          | —            |
| `createComment`                 | `POST /repos/{owner}/{repo}/issues/{issue_number}/comments`                             | —          | —            |
| `createLabel`                   | `POST /repos/{owner}/{repo}/labels`                                                     | —          | —            |
| `createMilestone`               | `POST /repos/{owner}/{repo}/milestones`                                                 | —          | —            |
| `deleteComment`                 | `DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}`                             | —          | —            |
| `deleteLabel`                   | `DELETE /repos/{owner}/{repo}/labels/{name}`                                            | —          | —            |
| `deleteMilestone`               | `DELETE /repos/{owner}/{repo}/milestones/{milestone_number}`                            | —          | —            |
| `get`                           | `GET /repos/{owner}/{repo}/issues/{issue_number}`                                       | —          | —            |
| `getComment`                    | `GET /repos/{owner}/{repo}/issues/comments/{comment_id}`                                | —          | —            |
| `getEvent`                      | `GET /repos/{owner}/{repo}/issues/events/{event_id}`                                    | —          | —            |
| `getLabel`                      | `GET /repos/{owner}/{repo}/labels/{name}`                                               | —          | —            |
| `getMilestone`                  | `GET /repos/{owner}/{repo}/milestones/{milestone_number}`                               | —          | —            |
| `getParent`                     | `GET /repos/{owner}/{repo}/issues/{issue_number}/parent`                                | —          | —            |
| `list`                          | `GET /issues`                                                                           | yes        | —            |
| `listAssignees`                 | `GET /repos/{owner}/{repo}/assignees`                                                   | yes        | —            |
| `listComments`                  | `GET /repos/{owner}/{repo}/issues/{issue_number}/comments`                              | yes        | —            |
| `listCommentsForRepo`           | `GET /repos/{owner}/{repo}/issues/comments`                                             | yes        | —            |
| `listDependenciesBlockedBy`     | `GET /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by`               | yes        | —            |
| `listDependenciesBlocking`      | `GET /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocking`                 | yes        | —            |
| `listEvents`                    | `GET /repos/{owner}/{repo}/issues/{issue_number}/events`                                | yes        | —            |
| `listEventsForRepo`             | `GET /repos/{owner}/{repo}/issues/events`                                               | yes        | —            |
| `listEventsForTimeline`         | `GET /repos/{owner}/{repo}/issues/{issue_number}/timeline`                              | yes        | —            |
| `listForAuthenticatedUser`      | `GET /user/issues`                                                                      | yes        | —            |
| `listForOrg`                    | `GET /orgs/{org}/issues`                                                                | yes        | —            |
| `listForRepo`                   | `GET /repos/{owner}/{repo}/issues`                                                      | yes        | —            |
| `listLabelsForMilestone`        | `GET /repos/{owner}/{repo}/milestones/{milestone_number}/labels`                        | yes        | —            |
| `listLabelsForRepo`             | `GET /repos/{owner}/{repo}/labels`                                                      | yes        | —            |
| `listLabelsOnIssue`             | `GET /repos/{owner}/{repo}/issues/{issue_number}/labels`                                | yes        | —            |
| `listMilestones`                | `GET /repos/{owner}/{repo}/milestones`                                                  | yes        | —            |
| `listSubIssues`                 | `GET /repos/{owner}/{repo}/issues/{issue_number}/sub_issues`                            | yes        | —            |
| `lock`                          | `PUT /repos/{owner}/{repo}/issues/{issue_number}/lock`                                  | —          | —            |
| `removeAllLabels`               | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels`                             | —          | —            |
| `removeAssignees`               | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/assignees`                          | —          | —            |
| `removeDependencyBlockedBy`     | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by/{issue_id}` | —          | —            |
| `removeLabel`                   | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}`                      | —          | —            |
| `removeSubIssue`                | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/sub_issue`                          | —          | —            |
| `reprioritizeSubIssue`          | `PATCH /repos/{owner}/{repo}/issues/{issue_number}/sub_issues/priority`                 | —          | —            |
| `setLabels`                     | `PUT /repos/{owner}/{repo}/issues/{issue_number}/labels`                                | —          | —            |
| `unlock`                        | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/lock`                               | —          | —            |
| `update`                        | `PATCH /repos/{owner}/{repo}/issues/{issue_number}`                                     | —          | —            |
| `updateComment`                 | `PATCH /repos/{owner}/{repo}/issues/comments/{comment_id}`                              | —          | —            |
| `updateLabel`                   | `PATCH /repos/{owner}/{repo}/labels/{name}`                                             | —          | —            |
| `updateMilestone`               | `PATCH /repos/{owner}/{repo}/milestones/{milestone_number}`                             | —          | —            |
