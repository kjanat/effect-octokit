# rest.pulls

Octokit exposes these methods on `octokit.rest.pulls`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                        | Upstream route                                                                 | Pagination | SDK behavior |
| ----------------------------- | ------------------------------------------------------------------------------ | ---------- | ------------ |
| `checkIfMerged`               | `GET /repos/{owner}/{repo}/pulls/{pull_number}/merge`                          | —          | —            |
| `create`                      | `POST /repos/{owner}/{repo}/pulls`                                             | —          | —            |
| `createReplyForReviewComment` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/comments/{comment_id}/replies` | —          | —            |
| `createReview`                | `POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews`                       | —          | —            |
| `createReviewComment`         | `POST /repos/{owner}/{repo}/pulls/{pull_number}/comments`                      | —          | —            |
| `deletePendingReview`         | `DELETE /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}`         | —          | —            |
| `deleteReviewComment`         | `DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}`                     | —          | —            |
| `dismissReview`               | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/dismissals` | —          | —            |
| `get`                         | `GET /repos/{owner}/{repo}/pulls/{pull_number}`                                | —          | —            |
| `getReview`                   | `GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}`            | —          | —            |
| `getReviewComment`            | `GET /repos/{owner}/{repo}/pulls/comments/{comment_id}`                        | —          | —            |
| `list`                        | `GET /repos/{owner}/{repo}/pulls`                                              | yes        | —            |
| `listCommentsForReview`       | `GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/comments`   | yes        | —            |
| `listCommits`                 | `GET /repos/{owner}/{repo}/pulls/{pull_number}/commits`                        | yes        | —            |
| `listFiles`                   | `GET /repos/{owner}/{repo}/pulls/{pull_number}/files`                          | yes        | —            |
| `listRequestedReviewers`      | `GET /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers`            | —          | —            |
| `listReviewComments`          | `GET /repos/{owner}/{repo}/pulls/{pull_number}/comments`                       | yes        | —            |
| `listReviewCommentsForRepo`   | `GET /repos/{owner}/{repo}/pulls/comments`                                     | yes        | —            |
| `listReviews`                 | `GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews`                        | yes        | —            |
| `merge`                       | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge`                          | —          | —            |
| `removeRequestedReviewers`    | `DELETE /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers`         | —          | —            |
| `requestReviewers`            | `POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers`           | —          | —            |
| `submitReview`                | `POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/events`    | —          | —            |
| `update`                      | `PATCH /repos/{owner}/{repo}/pulls/{pull_number}`                              | —          | —            |
| `updateBranch`                | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/update-branch`                  | —          | —            |
| `updateReview`                | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}`            | —          | —            |
| `updateReviewComment`         | `PATCH /repos/{owner}/{repo}/pulls/comments/{comment_id}`                      | —          | —            |
