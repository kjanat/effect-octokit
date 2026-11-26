# rest.users

Octokit exposes these methods on `octokit.rest.users`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                                          | Upstream route                                                          | Pagination | SDK behavior                                                     |
| ----------------------------------------------- | ----------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------- |
| `addEmailForAuthenticated`                      | `POST /user/emails`                                                     | —          | renamed to `users.addEmailForAuthenticatedUser`                  |
| `addEmailForAuthenticatedUser`                  | `POST /user/emails`                                                     | —          | —                                                                |
| `addSocialAccountForAuthenticatedUser`          | `POST /user/social_accounts`                                            | —          | —                                                                |
| `block`                                         | `PUT /user/blocks/{username}`                                           | —          | —                                                                |
| `checkBlocked`                                  | `GET /user/blocks/{username}`                                           | —          | —                                                                |
| `checkFollowingForUser`                         | `GET /users/{username}/following/{target_user}`                         | —          | —                                                                |
| `checkPersonIsFollowedByAuthenticated`          | `GET /user/following/{username}`                                        | —          | —                                                                |
| `createGpgKeyForAuthenticated`                  | `POST /user/gpg_keys`                                                   | —          | renamed to `users.createGpgKeyForAuthenticatedUser`              |
| `createGpgKeyForAuthenticatedUser`              | `POST /user/gpg_keys`                                                   | —          | —                                                                |
| `createPublicSshKeyForAuthenticated`            | `POST /user/keys`                                                       | —          | renamed to `users.createPublicSshKeyForAuthenticatedUser`        |
| `createPublicSshKeyForAuthenticatedUser`        | `POST /user/keys`                                                       | —          | —                                                                |
| `createSshSigningKeyForAuthenticatedUser`       | `POST /user/ssh_signing_keys`                                           | —          | —                                                                |
| `deleteAttestationsBulk`                        | `POST /users/{username}/attestations/delete-request`                    | —          | —                                                                |
| `deleteAttestationsById`                        | `DELETE /users/{username}/attestations/{attestation_id}`                | —          | —                                                                |
| `deleteAttestationsBySubjectDigest`             | `DELETE /users/{username}/attestations/digest/{subject_digest}`         | —          | —                                                                |
| `deleteEmailForAuthenticated`                   | `DELETE /user/emails`                                                   | —          | renamed to `users.deleteEmailForAuthenticatedUser`               |
| `deleteEmailForAuthenticatedUser`               | `DELETE /user/emails`                                                   | —          | —                                                                |
| `deleteGpgKeyForAuthenticated`                  | `DELETE /user/gpg_keys/{gpg_key_id}`                                    | —          | renamed to `users.deleteGpgKeyForAuthenticatedUser`              |
| `deleteGpgKeyForAuthenticatedUser`              | `DELETE /user/gpg_keys/{gpg_key_id}`                                    | —          | —                                                                |
| `deletePublicSshKeyForAuthenticated`            | `DELETE /user/keys/{key_id}`                                            | —          | renamed to `users.deletePublicSshKeyForAuthenticatedUser`        |
| `deletePublicSshKeyForAuthenticatedUser`        | `DELETE /user/keys/{key_id}`                                            | —          | —                                                                |
| `deleteSocialAccountForAuthenticatedUser`       | `DELETE /user/social_accounts`                                          | —          | —                                                                |
| `deleteSshSigningKeyForAuthenticatedUser`       | `DELETE /user/ssh_signing_keys/{ssh_signing_key_id}`                    | —          | —                                                                |
| `follow`                                        | `PUT /user/following/{username}`                                        | —          | —                                                                |
| `getAuthenticated`                              | `GET /user`                                                             | —          | —                                                                |
| `getById`                                       | `GET /user/{account_id}`                                                | —          | —                                                                |
| `getByUsername`                                 | `GET /users/{username}`                                                 | —          | —                                                                |
| `getContextForUser`                             | `GET /users/{username}/hovercard`                                       | —          | —                                                                |
| `getGpgKeyForAuthenticated`                     | `GET /user/gpg_keys/{gpg_key_id}`                                       | —          | renamed to `users.getGpgKeyForAuthenticatedUser`                 |
| `getGpgKeyForAuthenticatedUser`                 | `GET /user/gpg_keys/{gpg_key_id}`                                       | —          | —                                                                |
| `getPublicSshKeyForAuthenticated`               | `GET /user/keys/{key_id}`                                               | —          | renamed to `users.getPublicSshKeyForAuthenticatedUser`           |
| `getPublicSshKeyForAuthenticatedUser`           | `GET /user/keys/{key_id}`                                               | —          | —                                                                |
| `getSshSigningKeyForAuthenticatedUser`          | `GET /user/ssh_signing_keys/{ssh_signing_key_id}`                       | —          | —                                                                |
| `list`                                          | `GET /users`                                                            | yes        | —                                                                |
| `listAttestations`                              | `GET /users/{username}/attestations/{subject_digest}`                   | yes        | —                                                                |
| `listAttestationsBulk`                          | `POST /users/{username}/attestations/bulk-list{?per_page,before,after}` | —          | —                                                                |
| `listBlockedByAuthenticated`                    | `GET /user/blocks`                                                      | yes        | renamed to `users.listBlockedByAuthenticatedUser`                |
| `listBlockedByAuthenticatedUser`                | `GET /user/blocks`                                                      | yes        | —                                                                |
| `listEmailsForAuthenticated`                    | `GET /user/emails`                                                      | yes        | renamed to `users.listEmailsForAuthenticatedUser`                |
| `listEmailsForAuthenticatedUser`                | `GET /user/emails`                                                      | yes        | —                                                                |
| `listFollowedByAuthenticated`                   | `GET /user/following`                                                   | yes        | renamed to `users.listFollowedByAuthenticatedUser`               |
| `listFollowedByAuthenticatedUser`               | `GET /user/following`                                                   | yes        | —                                                                |
| `listFollowersForAuthenticatedUser`             | `GET /user/followers`                                                   | yes        | —                                                                |
| `listFollowersForUser`                          | `GET /users/{username}/followers`                                       | yes        | —                                                                |
| `listFollowingForUser`                          | `GET /users/{username}/following`                                       | yes        | —                                                                |
| `listGpgKeysForAuthenticated`                   | `GET /user/gpg_keys`                                                    | yes        | renamed to `users.listGpgKeysForAuthenticatedUser`               |
| `listGpgKeysForAuthenticatedUser`               | `GET /user/gpg_keys`                                                    | yes        | —                                                                |
| `listGpgKeysForUser`                            | `GET /users/{username}/gpg_keys`                                        | yes        | —                                                                |
| `listPublicEmailsForAuthenticated`              | `GET /user/public_emails`                                               | yes        | renamed to `users.listPublicEmailsForAuthenticatedUser`          |
| `listPublicEmailsForAuthenticatedUser`          | `GET /user/public_emails`                                               | yes        | —                                                                |
| `listPublicKeysForUser`                         | `GET /users/{username}/keys`                                            | yes        | —                                                                |
| `listPublicSshKeysForAuthenticated`             | `GET /user/keys`                                                        | yes        | renamed to `users.listPublicSshKeysForAuthenticatedUser`         |
| `listPublicSshKeysForAuthenticatedUser`         | `GET /user/keys`                                                        | yes        | —                                                                |
| `listSocialAccountsForAuthenticatedUser`        | `GET /user/social_accounts`                                             | yes        | —                                                                |
| `listSocialAccountsForUser`                     | `GET /users/{username}/social_accounts`                                 | yes        | —                                                                |
| `listSshSigningKeysForAuthenticatedUser`        | `GET /user/ssh_signing_keys`                                            | yes        | —                                                                |
| `listSshSigningKeysForUser`                     | `GET /users/{username}/ssh_signing_keys`                                | yes        | —                                                                |
| `setPrimaryEmailVisibilityForAuthenticated`     | `PATCH /user/email/visibility`                                          | —          | renamed to `users.setPrimaryEmailVisibilityForAuthenticatedUser` |
| `setPrimaryEmailVisibilityForAuthenticatedUser` | `PATCH /user/email/visibility`                                          | —          | —                                                                |
| `unblock`                                       | `DELETE /user/blocks/{username}`                                        | —          | —                                                                |
| `unfollow`                                      | `DELETE /user/following/{username}`                                     | —          | —                                                                |
| `updateAuthenticated`                           | `PATCH /user`                                                           | —          | —                                                                |
