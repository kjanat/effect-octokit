# rest.projects

Octokit exposes these methods on `octokit.rest.projects`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                | Upstream route                                                         | Pagination | SDK behavior |
| ------------------------------------- | ---------------------------------------------------------------------- | ---------- | ------------ |
| `addFieldForOrg`                      | `POST /orgs/{org}/projectsV2/{project_number}/fields`                  | —          | —            |
| `addFieldForUser`                     | `POST /users/{username}/projectsV2/{project_number}/fields`            | —          | —            |
| `addItemForOrg`                       | `POST /orgs/{org}/projectsV2/{project_number}/items`                   | —          | —            |
| `addItemForUser`                      | `POST /users/{username}/projectsV2/{project_number}/items`             | —          | —            |
| `createDraftItemForAuthenticatedUser` | `POST /user/{user_id}/projectsV2/{project_number}/drafts`              | —          | —            |
| `createDraftItemForOrg`               | `POST /orgs/{org}/projectsV2/{project_number}/drafts`                  | —          | —            |
| `deleteItemForOrg`                    | `DELETE /orgs/{org}/projectsV2/{project_number}/items/{item_id}`       | —          | —            |
| `deleteItemForUser`                   | `DELETE /users/{username}/projectsV2/{project_number}/items/{item_id}` | —          | —            |
| `getFieldForOrg`                      | `GET /orgs/{org}/projectsV2/{project_number}/fields/{field_id}`        | —          | —            |
| `getFieldForUser`                     | `GET /users/{username}/projectsV2/{project_number}/fields/{field_id}`  | —          | —            |
| `getForOrg`                           | `GET /orgs/{org}/projectsV2/{project_number}`                          | —          | —            |
| `getForUser`                          | `GET /users/{username}/projectsV2/{project_number}`                    | —          | —            |
| `getOrgItem`                          | `GET /orgs/{org}/projectsV2/{project_number}/items/{item_id}`          | —          | —            |
| `getUserItem`                         | `GET /users/{username}/projectsV2/{project_number}/items/{item_id}`    | —          | —            |
| `listFieldsForOrg`                    | `GET /orgs/{org}/projectsV2/{project_number}/fields`                   | yes        | —            |
| `listFieldsForUser`                   | `GET /users/{username}/projectsV2/{project_number}/fields`             | yes        | —            |
| `listForOrg`                          | `GET /orgs/{org}/projectsV2`                                           | yes        | —            |
| `listForUser`                         | `GET /users/{username}/projectsV2`                                     | yes        | —            |
| `listItemsForOrg`                     | `GET /orgs/{org}/projectsV2/{project_number}/items`                    | yes        | —            |
| `listItemsForUser`                    | `GET /users/{username}/projectsV2/{project_number}/items`              | yes        | —            |
| `updateItemForOrg`                    | `PATCH /orgs/{org}/projectsV2/{project_number}/items/{item_id}`        | —          | —            |
| `updateItemForUser`                   | `PATCH /users/{username}/projectsV2/{project_number}/items/{item_id}`  | —          | —            |
