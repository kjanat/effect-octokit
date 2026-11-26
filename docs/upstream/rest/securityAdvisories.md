# rest.securityAdvisories

Octokit exposes these methods on `octokit.rest.securityAdvisories`. The last column lists defaults and decorations applied by the SDK.

[Catalogue and sources](README.md)

| Method                               | Upstream route                                                   | Pagination | SDK behavior |
| ------------------------------------ | ---------------------------------------------------------------- | ---------- | ------------ |
| `createFork`                         | `POST /repos/{owner}/{repo}/security-advisories/{ghsa_id}/forks` | —          | —            |
| `createPrivateVulnerabilityReport`   | `POST /repos/{owner}/{repo}/security-advisories/reports`         | —          | —            |
| `createRepositoryAdvisory`           | `POST /repos/{owner}/{repo}/security-advisories`                 | —          | —            |
| `createRepositoryAdvisoryCveRequest` | `POST /repos/{owner}/{repo}/security-advisories/{ghsa_id}/cve`   | —          | —            |
| `getGlobalAdvisory`                  | `GET /advisories/{ghsa_id}`                                      | —          | —            |
| `getRepositoryAdvisory`              | `GET /repos/{owner}/{repo}/security-advisories/{ghsa_id}`        | —          | —            |
| `listGlobalAdvisories`               | `GET /advisories`                                                | yes        | —            |
| `listOrgRepositoryAdvisories`        | `GET /orgs/{org}/security-advisories`                            | yes        | —            |
| `listRepositoryAdvisories`           | `GET /repos/{owner}/{repo}/security-advisories`                  | yes        | —            |
| `updateRepositoryAdvisory`           | `PATCH /repos/{owner}/{repo}/security-advisories/{ghsa_id}`      | —          | —            |
