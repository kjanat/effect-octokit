# rest.hostedCompute

Octokit exposes these methods on `octokit.rest.hostedCompute`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                              | Upstream route                                                                  | Pagination | SDK behavior |
| ----------------------------------- | ------------------------------------------------------------------------------- | ---------- | ------------ |
| `createNetworkConfigurationForOrg`  | `POST /orgs/{org}/settings/network-configurations`                              | —          | —            |
| `deleteNetworkConfigurationFromOrg` | `DELETE /orgs/{org}/settings/network-configurations/{network_configuration_id}` | —          | —            |
| `getNetworkConfigurationForOrg`     | `GET /orgs/{org}/settings/network-configurations/{network_configuration_id}`    | —          | —            |
| `getNetworkSettingsForOrg`          | `GET /orgs/{org}/settings/network-settings/{network_settings_id}`               | —          | —            |
| `listNetworkConfigurationsForOrg`   | `GET /orgs/{org}/settings/network-configurations`                               | yes        | —            |
| `updateNetworkConfigurationForOrg`  | `PATCH /orgs/{org}/settings/network-configurations/{network_configuration_id}`  | —          | —            |
