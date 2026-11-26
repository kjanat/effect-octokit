# Enterprise plugin coverage

Separate optional client profiles. The Enterprise Cloud plugin and each GHES regular/admin factory supply top-level SDK namespaces. Package version determines the available factories. A server release is never inferred from the existence of a method in the standard Octokit REST catalogue.

Each row counts the names in the endpoint table for an exported factory. The tarball also contains unexported tables `ghe-312-admin-endpoints.js`, `ghe-312-endpoints.js`.

| Factory profile | Named methods | Published endpoint data                                                                                                     |
| --------------- | ------------: | --------------------------------------------------------------------------------------------------------------------------- |
| 3.13            |           902 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-313-endpoints.js)       |
| 3.13 admin      |            91 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-313-admin-endpoints.js) |
| 3.14            |           912 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-314-endpoints.js)       |
| 3.14 admin      |            91 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-314-admin-endpoints.js) |
| 3.15            |           924 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-315-endpoints.js)       |
| 3.15 admin      |            91 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-315-admin-endpoints.js) |
| 3.16            |           940 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-316-endpoints.js)       |
| 3.16 admin      |            91 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/dist-src/generated/ghe-316-admin-endpoints.js) |
| Cloud           |           208 | [Published table](https://unpkg.com/@octokit/plugin-enterprise-cloud@15.2.1/dist-src/generated/endpoints.js)                |

Profiles with the same method, route and decoration share a row. A change of route or default gets a separate row.

- [admin](admin.md)
- [cloud](cloud.md)
- [server-a-g](server-a-g.md)
- [server-h-p](server-h-p.md)
- [server-q-z](server-q-z.md)
