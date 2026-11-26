# rest.privateRegistries

Octokit exposes these methods on `octokit.rest.privateRegistries`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                     | Upstream route                                        | Pagination | SDK behavior |
| -------------------------- | ----------------------------------------------------- | ---------- | ------------ |
| `createOrgPrivateRegistry` | `POST /orgs/{org}/private-registries`                 | —          | —            |
| `deleteOrgPrivateRegistry` | `DELETE /orgs/{org}/private-registries/{secret_name}` | —          | —            |
| `getOrgPrivateRegistry`    | `GET /orgs/{org}/private-registries/{secret_name}`    | —          | —            |
| `getOrgPublicKey`          | `GET /orgs/{org}/private-registries/public-key`       | —          | —            |
| `listOrgPrivateRegistries` | `GET /orgs/{org}/private-registries`                  | yes        | —            |
| `updateOrgPrivateRegistry` | `PATCH /orgs/{org}/private-registries/{secret_name}`  | —          | —            |
