# rest.packages

Method names below are relative to `github.rest.packages`. The binding invokes the original method, including any listed defaults or decorations.

[Catalogue and sources](README.md)

| Method | Upstream route | Pagination | SDK behavior |
| --- | --- | --- | --- |
| `deletePackageForAuthenticatedUser` | `DELETE /user/packages/{package_type}/{package_name}` | — | — |
| `deletePackageForOrg` | `DELETE /orgs/{org}/packages/{package_type}/{package_name}` | — | — |
| `deletePackageForUser` | `DELETE /users/{username}/packages/{package_type}/{package_name}` | — | — |
| `deletePackageVersionForAuthenticatedUser` | `DELETE /user/packages/{package_type}/{package_name}/versions/{package_version_id}` | — | — |
| `deletePackageVersionForOrg` | `DELETE /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}` | — | — |
| `deletePackageVersionForUser` | `DELETE /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}` | — | — |
| `getAllPackageVersionsForAPackageOwnedByAnOrg` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions` | yes | renamed to `packages.getAllPackageVersionsForPackageOwnedByOrg` |
| `getAllPackageVersionsForAPackageOwnedByTheAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}/versions` | yes | renamed to `packages.getAllPackageVersionsForPackageOwnedByAuthenticatedUser` |
| `getAllPackageVersionsForPackageOwnedByAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}/versions` | yes | — |
| `getAllPackageVersionsForPackageOwnedByOrg` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions` | yes | — |
| `getAllPackageVersionsForPackageOwnedByUser` | `GET /users/{username}/packages/{package_type}/{package_name}/versions` | — | — |
| `getPackageForAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}` | — | — |
| `getPackageForOrganization` | `GET /orgs/{org}/packages/{package_type}/{package_name}` | — | — |
| `getPackageForUser` | `GET /users/{username}/packages/{package_type}/{package_name}` | — | — |
| `getPackageVersionForAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}/versions/{package_version_id}` | — | — |
| `getPackageVersionForOrganization` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}` | — | — |
| `getPackageVersionForUser` | `GET /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}` | — | — |
| `listDockerMigrationConflictingPackagesForAuthenticatedUser` | `GET /user/docker/conflicts` | — | — |
| `listDockerMigrationConflictingPackagesForOrganization` | `GET /orgs/{org}/docker/conflicts` | — | — |
| `listDockerMigrationConflictingPackagesForUser` | `GET /users/{username}/docker/conflicts` | — | — |
| `listPackagesForAuthenticatedUser` | `GET /user/packages` | yes | — |
| `listPackagesForOrganization` | `GET /orgs/{org}/packages` | yes | — |
| `listPackagesForUser` | `GET /users/{username}/packages` | yes | — |
| `restorePackageForAuthenticatedUser` | `POST /user/packages/{package_type}/{package_name}/restore{?token}` | — | — |
| `restorePackageForOrg` | `POST /orgs/{org}/packages/{package_type}/{package_name}/restore{?token}` | — | — |
| `restorePackageForUser` | `POST /users/{username}/packages/{package_type}/{package_name}/restore{?token}` | — | — |
| `restorePackageVersionForAuthenticatedUser` | `POST /user/packages/{package_type}/{package_name}/versions/{package_version_id}/restore` | — | — |
| `restorePackageVersionForOrg` | `POST /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}/restore` | — | — |
| `restorePackageVersionForUser` | `POST /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}/restore` | — | — |
