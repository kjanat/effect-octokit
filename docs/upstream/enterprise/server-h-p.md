# Enterprise methods · server-h-p

[Profile definitions and source tables](README.md)

| Method | Exact SDK route | Profiles | SDK behavior |
| --- | --- | --- | --- |
| `issues.addAssignees` | `POST /repos/{owner}/{repo}/issues/{issue_number}/assignees` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.addLabels` | `POST /repos/{owner}/{repo}/issues/{issue_number}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.checkUserCanBeAssigned` | `GET /repos/{owner}/{repo}/assignees/{assignee}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.checkUserCanBeAssignedToIssue` | `GET /repos/{owner}/{repo}/issues/{issue_number}/assignees/{assignee}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.create` | `POST /repos/{owner}/{repo}/issues` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.createComment` | `POST /repos/{owner}/{repo}/issues/{issue_number}/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.createLabel` | `POST /repos/{owner}/{repo}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.createMilestone` | `POST /repos/{owner}/{repo}/milestones` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.deleteComment` | `DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.deleteLabel` | `DELETE /repos/{owner}/{repo}/labels/{name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.deleteMilestone` | `DELETE /repos/{owner}/{repo}/milestones/{milestone_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.get` | `GET /repos/{owner}/{repo}/issues/{issue_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.getComment` | `GET /repos/{owner}/{repo}/issues/comments/{comment_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.getEvent` | `GET /repos/{owner}/{repo}/issues/events/{event_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.getLabel` | `GET /repos/{owner}/{repo}/labels/{name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.getMilestone` | `GET /repos/{owner}/{repo}/milestones/{milestone_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.list` | `GET /issues` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listAssignees` | `GET /repos/{owner}/{repo}/assignees` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listComments` | `GET /repos/{owner}/{repo}/issues/{issue_number}/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listCommentsForRepo` | `GET /repos/{owner}/{repo}/issues/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listEvents` | `GET /repos/{owner}/{repo}/issues/{issue_number}/events` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listEventsForRepo` | `GET /repos/{owner}/{repo}/issues/events` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listEventsForTimeline` | `GET /repos/{owner}/{repo}/issues/{issue_number}/timeline` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listForAuthenticatedUser` | `GET /user/issues` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listForOrg` | `GET /orgs/{org}/issues` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listForRepo` | `GET /repos/{owner}/{repo}/issues` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listLabelsForMilestone` | `GET /repos/{owner}/{repo}/milestones/{milestone_number}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listLabelsForRepo` | `GET /repos/{owner}/{repo}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listLabelsOnIssue` | `GET /repos/{owner}/{repo}/issues/{issue_number}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.listMilestones` | `GET /repos/{owner}/{repo}/milestones` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.lock` | `PUT /repos/{owner}/{repo}/issues/{issue_number}/lock` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.removeAllLabels` | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.removeAssignees` | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/assignees` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.removeLabel` | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.setLabels` | `PUT /repos/{owner}/{repo}/issues/{issue_number}/labels` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.unlock` | `DELETE /repos/{owner}/{repo}/issues/{issue_number}/lock` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.update` | `PATCH /repos/{owner}/{repo}/issues/{issue_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.updateComment` | `PATCH /repos/{owner}/{repo}/issues/comments/{comment_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.updateLabel` | `PATCH /repos/{owner}/{repo}/labels/{name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `issues.updateMilestone` | `PATCH /repos/{owner}/{repo}/milestones/{milestone_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `licenses.get` | `GET /licenses/{license}` | 3.13, 3.14, 3.15, 3.16 | — |
| `licenses.getAllCommonlyUsed` | `GET /licenses` | 3.13, 3.14, 3.15, 3.16 | — |
| `licenses.getForRepo` | `GET /repos/{owner}/{repo}/license` | 3.13, 3.14, 3.15, 3.16 | — |
| `markdown.render` | `POST /markdown` | 3.13, 3.14, 3.15, 3.16 | — |
| `markdown.renderRaw` | `POST /markdown/raw` | 3.13, 3.14, 3.15, 3.16 | defaults `{"headers":{"content-type":"text/plain; charset=utf-8"}}` |
| `meta.get` | `GET /meta` | 3.13, 3.14, 3.15, 3.16 | — |
| `meta.getOctocat` | `GET /octocat` | 3.13, 3.14, 3.15, 3.16 | — |
| `meta.getZen` | `GET /zen` | 3.13, 3.14, 3.15, 3.16 | — |
| `meta.root` | `GET /` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.deleteArchiveForOrg` | `DELETE /orgs/{org}/migrations/{migration_id}/archive` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.downloadArchiveForOrg` | `GET /orgs/{org}/migrations/{migration_id}/archive` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.getArchiveForAuthenticatedUser` | `GET /user/migrations/{migration_id}/archive` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.getStatusForOrg` | `GET /orgs/{org}/migrations/{migration_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.listForAuthenticatedUser` | `GET /user/migrations` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.listForOrg` | `GET /orgs/{org}/migrations` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.listReposForAuthenticatedUser` | `GET /user/migrations/{migration_id}/repositories` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.listReposForOrg` | `GET /orgs/{org}/migrations/{migration_id}/repositories` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.listReposForUser` | `GET /user/migrations/{migration_id}/repositories` | 3.13, 3.14, 3.15, 3.16 | renamed to `migrations.listReposForAuthenticatedUser` |
| `migrations.startForAuthenticatedUser` | `POST /user/migrations` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.startForOrg` | `POST /orgs/{org}/migrations` | 3.13, 3.14, 3.15, 3.16 | — |
| `migrations.unlockRepoForOrg` | `DELETE /orgs/{org}/migrations/{migration_id}/repos/{repo_name}/lock` | 3.13, 3.14, 3.15, 3.16 | — |
| `oidc.getOidcCustomSubTemplateForOrg` | `GET /orgs/{org}/actions/oidc/customization/sub` | 3.13, 3.14, 3.15, 3.16 | — |
| `oidc.updateOidcCustomSubTemplateForOrg` | `PUT /orgs/{org}/actions/oidc/customization/sub` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.addSecurityManagerTeam` | `PUT /orgs/{org}/security-managers/teams/{team_slug}` | 3.16 | deprecated |
| `orgs.addSecurityManagerTeam` | `PUT /orgs/{org}/security-managers/teams/{team_slug}` | 3.13, 3.14, 3.15 | — |
| `orgs.assignTeamToOrgRole` | `PUT /orgs/{org}/organization-roles/teams/{team_slug}/{role_id}` | 3.14, 3.15, 3.16 | — |
| `orgs.assignUserToOrgRole` | `PUT /orgs/{org}/organization-roles/users/{username}/{role_id}` | 3.14, 3.15, 3.16 | — |
| `orgs.checkMembershipForUser` | `GET /orgs/{org}/members/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.checkPublicMembershipForUser` | `GET /orgs/{org}/public_members/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.convertMemberToOutsideCollaborator` | `PUT /orgs/{org}/outside_collaborators/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.createOrUpdateCustomProperties` | `PATCH /orgs/{org}/properties/schema` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.createOrUpdateCustomPropertiesValuesForRepos` | `PATCH /orgs/{org}/properties/values` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.createOrUpdateCustomProperty` | `PUT /orgs/{org}/properties/schema/{custom_property_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.createWebhook` | `POST /orgs/{org}/hooks` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.delete` | `DELETE /orgs/{org}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.deleteWebhook` | `DELETE /orgs/{org}/hooks/{hook_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.enableOrDisableSecurityProductOnAllOrgRepos` | `POST /orgs/{org}/{security_product}/{enablement}` | 3.14, 3.15, 3.16 | deprecated |
| `orgs.enableOrDisableSecurityProductOnAllOrgRepos` | `POST /orgs/{org}/{security_product}/{enablement}` | 3.13 | — |
| `orgs.get` | `GET /orgs/{org}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getAllCustomProperties` | `GET /orgs/{org}/properties/schema` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getCustomProperty` | `GET /orgs/{org}/properties/schema/{custom_property_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getMembershipForAuthenticatedUser` | `GET /user/memberships/orgs/{org}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getMembershipForUser` | `GET /orgs/{org}/memberships/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getOrgRole` | `GET /orgs/{org}/organization-roles/{role_id}` | 3.14, 3.15, 3.16 | — |
| `orgs.getWebhook` | `GET /orgs/{org}/hooks/{hook_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getWebhookConfigForOrg` | `GET /orgs/{org}/hooks/{hook_id}/config` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.getWebhookDelivery` | `GET /orgs/{org}/hooks/{hook_id}/deliveries/{delivery_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.list` | `GET /organizations` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listAppInstallations` | `GET /orgs/{org}/installations` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listCustomPropertiesValuesForRepos` | `GET /orgs/{org}/properties/values` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listForAuthenticatedUser` | `GET /user/orgs` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listForUser` | `GET /users/{username}/orgs` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listMembers` | `GET /orgs/{org}/members` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listMembershipsForAuthenticatedUser` | `GET /user/memberships/orgs` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listOrgRoleTeams` | `GET /orgs/{org}/organization-roles/{role_id}/teams` | 3.14, 3.15, 3.16 | — |
| `orgs.listOrgRoleUsers` | `GET /orgs/{org}/organization-roles/{role_id}/users` | 3.14, 3.15, 3.16 | — |
| `orgs.listOrgRoles` | `GET /orgs/{org}/organization-roles` | 3.14, 3.15, 3.16 | — |
| `orgs.listOrganizationFineGrainedPermissions` | `GET /orgs/{org}/organization-fine-grained-permissions` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listOutsideCollaborators` | `GET /orgs/{org}/outside_collaborators` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listPatGrantRepositories` | `GET /orgs/{org}/personal-access-tokens/{pat_id}/repositories` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listPatGrantRequestRepositories` | `GET /orgs/{org}/personal-access-token-requests/{pat_request_id}/repositories` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listPatGrantRequests` | `GET /orgs/{org}/personal-access-token-requests` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listPatGrants` | `GET /orgs/{org}/personal-access-tokens` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listPublicMembers` | `GET /orgs/{org}/public_members` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listSecurityManagerTeams` | `GET /orgs/{org}/security-managers` | 3.16 | deprecated |
| `orgs.listSecurityManagerTeams` | `GET /orgs/{org}/security-managers` | 3.13, 3.14, 3.15 | — |
| `orgs.listWebhookDeliveries` | `GET /orgs/{org}/hooks/{hook_id}/deliveries` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.listWebhooks` | `GET /orgs/{org}/hooks` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.pingWebhook` | `POST /orgs/{org}/hooks/{hook_id}/pings` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.redeliverWebhookDelivery` | `POST /orgs/{org}/hooks/{hook_id}/deliveries/{delivery_id}/attempts` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.removeCustomProperty` | `DELETE /orgs/{org}/properties/schema/{custom_property_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.removeMember` | `DELETE /orgs/{org}/members/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.removeMembershipForUser` | `DELETE /orgs/{org}/memberships/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.removeOutsideCollaborator` | `DELETE /orgs/{org}/outside_collaborators/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.removePublicMembershipForAuthenticatedUser` | `DELETE /orgs/{org}/public_members/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.removeSecurityManagerTeam` | `DELETE /orgs/{org}/security-managers/teams/{team_slug}` | 3.16 | deprecated |
| `orgs.removeSecurityManagerTeam` | `DELETE /orgs/{org}/security-managers/teams/{team_slug}` | 3.13, 3.14, 3.15 | — |
| `orgs.reviewPatGrantRequest` | `POST /orgs/{org}/personal-access-token-requests/{pat_request_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.reviewPatGrantRequestsInBulk` | `POST /orgs/{org}/personal-access-token-requests` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.revokeAllOrgRolesTeam` | `DELETE /orgs/{org}/organization-roles/teams/{team_slug}` | 3.14, 3.15, 3.16 | — |
| `orgs.revokeAllOrgRolesUser` | `DELETE /orgs/{org}/organization-roles/users/{username}` | 3.14, 3.15, 3.16 | — |
| `orgs.revokeOrgRoleTeam` | `DELETE /orgs/{org}/organization-roles/teams/{team_slug}/{role_id}` | 3.14, 3.15, 3.16 | — |
| `orgs.revokeOrgRoleUser` | `DELETE /orgs/{org}/organization-roles/users/{username}/{role_id}` | 3.14, 3.15, 3.16 | — |
| `orgs.setMembershipForUser` | `PUT /orgs/{org}/memberships/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.setPublicMembershipForAuthenticatedUser` | `PUT /orgs/{org}/public_members/{username}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.update` | `PATCH /orgs/{org}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.updateMembershipForAuthenticatedUser` | `PATCH /user/memberships/orgs/{org}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.updatePatAccess` | `POST /orgs/{org}/personal-access-tokens/{pat_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.updatePatAccesses` | `POST /orgs/{org}/personal-access-tokens` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.updateWebhook` | `PATCH /orgs/{org}/hooks/{hook_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `orgs.updateWebhookConfigForOrg` | `PATCH /orgs/{org}/hooks/{hook_id}/config` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.deletePackageForAuthenticatedUser` | `DELETE /user/packages/{package_type}/{package_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.deletePackageForOrg` | `DELETE /orgs/{org}/packages/{package_type}/{package_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.deletePackageForUser` | `DELETE /users/{username}/packages/{package_type}/{package_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.deletePackageVersionForAuthenticatedUser` | `DELETE /user/packages/{package_type}/{package_name}/versions/{package_version_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.deletePackageVersionForOrg` | `DELETE /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.deletePackageVersionForUser` | `DELETE /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getAllPackageVersionsForAPackageOwnedByAnOrg` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions` | 3.13, 3.14, 3.15, 3.16 | renamed to `packages.getAllPackageVersionsForPackageOwnedByOrg` |
| `packages.getAllPackageVersionsForAPackageOwnedByTheAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}/versions` | 3.13, 3.14, 3.15, 3.16 | renamed to `packages.getAllPackageVersionsForPackageOwnedByAuthenticatedUser` |
| `packages.getAllPackageVersionsForPackageOwnedByAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}/versions` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getAllPackageVersionsForPackageOwnedByOrg` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getAllPackageVersionsForPackageOwnedByUser` | `GET /users/{username}/packages/{package_type}/{package_name}/versions` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getPackageForAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getPackageForOrganization` | `GET /orgs/{org}/packages/{package_type}/{package_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getPackageForUser` | `GET /users/{username}/packages/{package_type}/{package_name}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getPackageVersionForAuthenticatedUser` | `GET /user/packages/{package_type}/{package_name}/versions/{package_version_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getPackageVersionForOrganization` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.getPackageVersionForUser` | `GET /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.listDockerMigrationConflictingPackagesForAuthenticatedUser` | `GET /user/docker/conflicts` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.listDockerMigrationConflictingPackagesForOrganization` | `GET /orgs/{org}/docker/conflicts` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.listDockerMigrationConflictingPackagesForUser` | `GET /users/{username}/docker/conflicts` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.listPackagesForAuthenticatedUser` | `GET /user/packages` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.listPackagesForOrganization` | `GET /orgs/{org}/packages` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.listPackagesForUser` | `GET /users/{username}/packages` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.restorePackageForAuthenticatedUser` | `POST /user/packages/{package_type}/{package_name}/restore{?token}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.restorePackageForOrg` | `POST /orgs/{org}/packages/{package_type}/{package_name}/restore{?token}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.restorePackageForUser` | `POST /users/{username}/packages/{package_type}/{package_name}/restore{?token}` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.restorePackageVersionForAuthenticatedUser` | `POST /user/packages/{package_type}/{package_name}/versions/{package_version_id}/restore` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.restorePackageVersionForOrg` | `POST /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}/restore` | 3.13, 3.14, 3.15, 3.16 | — |
| `packages.restorePackageVersionForUser` | `POST /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}/restore` | 3.13, 3.14, 3.15, 3.16 | — |
| `privateRegistries.createOrgPrivateRegistry` | `POST /orgs/{org}/private-registries` | 3.16 | — |
| `privateRegistries.deleteOrgPrivateRegistry` | `DELETE /orgs/{org}/private-registries/{secret_name}` | 3.16 | — |
| `privateRegistries.getOrgPrivateRegistry` | `GET /orgs/{org}/private-registries/{secret_name}` | 3.16 | — |
| `privateRegistries.getOrgPublicKey` | `GET /orgs/{org}/private-registries/public-key` | 3.16 | — |
| `privateRegistries.listOrgPrivateRegistries` | `GET /orgs/{org}/private-registries` | 3.16 | — |
| `privateRegistries.updateOrgPrivateRegistry` | `PATCH /orgs/{org}/private-registries/{secret_name}` | 3.16 | — |
| `projects.addCollaborator` | `PUT /projects/{project_id}/collaborators/{username}` | 3.15, 3.16 | deprecated |
| `projects.addCollaborator` | `PUT /projects/{project_id}/collaborators/{username}` | 3.13, 3.14 | — |
| `projects.createCard` | `POST /projects/columns/{column_id}/cards` | 3.15, 3.16 | deprecated |
| `projects.createCard` | `POST /projects/columns/{column_id}/cards` | 3.13, 3.14 | — |
| `projects.createColumn` | `POST /projects/{project_id}/columns` | 3.15, 3.16 | deprecated |
| `projects.createColumn` | `POST /projects/{project_id}/columns` | 3.13, 3.14 | — |
| `projects.createForAuthenticatedUser` | `POST /user/projects` | 3.15, 3.16 | deprecated |
| `projects.createForAuthenticatedUser` | `POST /user/projects` | 3.13, 3.14 | — |
| `projects.createForOrg` | `POST /orgs/{org}/projects` | 3.15, 3.16 | deprecated |
| `projects.createForOrg` | `POST /orgs/{org}/projects` | 3.13, 3.14 | — |
| `projects.createForRepo` | `POST /repos/{owner}/{repo}/projects` | 3.15, 3.16 | deprecated |
| `projects.createForRepo` | `POST /repos/{owner}/{repo}/projects` | 3.13, 3.14 | — |
| `projects.delete` | `DELETE /projects/{project_id}` | 3.15, 3.16 | deprecated |
| `projects.delete` | `DELETE /projects/{project_id}` | 3.13, 3.14 | — |
| `projects.deleteCard` | `DELETE /projects/columns/cards/{card_id}` | 3.15, 3.16 | deprecated |
| `projects.deleteCard` | `DELETE /projects/columns/cards/{card_id}` | 3.13, 3.14 | — |
| `projects.deleteColumn` | `DELETE /projects/columns/{column_id}` | 3.15, 3.16 | deprecated |
| `projects.deleteColumn` | `DELETE /projects/columns/{column_id}` | 3.13, 3.14 | — |
| `projects.get` | `GET /projects/{project_id}` | 3.15, 3.16 | deprecated |
| `projects.get` | `GET /projects/{project_id}` | 3.13, 3.14 | — |
| `projects.getCard` | `GET /projects/columns/cards/{card_id}` | 3.15, 3.16 | deprecated |
| `projects.getCard` | `GET /projects/columns/cards/{card_id}` | 3.13, 3.14 | — |
| `projects.getColumn` | `GET /projects/columns/{column_id}` | 3.15, 3.16 | deprecated |
| `projects.getColumn` | `GET /projects/columns/{column_id}` | 3.13, 3.14 | — |
| `projects.getPermissionForUser` | `GET /projects/{project_id}/collaborators/{username}/permission` | 3.15, 3.16 | deprecated |
| `projects.getPermissionForUser` | `GET /projects/{project_id}/collaborators/{username}/permission` | 3.13, 3.14 | — |
| `projects.listCards` | `GET /projects/columns/{column_id}/cards` | 3.15, 3.16 | deprecated |
| `projects.listCards` | `GET /projects/columns/{column_id}/cards` | 3.13, 3.14 | — |
| `projects.listCollaborators` | `GET /projects/{project_id}/collaborators` | 3.15, 3.16 | deprecated |
| `projects.listCollaborators` | `GET /projects/{project_id}/collaborators` | 3.13, 3.14 | — |
| `projects.listColumns` | `GET /projects/{project_id}/columns` | 3.15, 3.16 | deprecated |
| `projects.listColumns` | `GET /projects/{project_id}/columns` | 3.13, 3.14 | — |
| `projects.listForOrg` | `GET /orgs/{org}/projects` | 3.15, 3.16 | deprecated |
| `projects.listForOrg` | `GET /orgs/{org}/projects` | 3.13, 3.14 | — |
| `projects.listForRepo` | `GET /repos/{owner}/{repo}/projects` | 3.15, 3.16 | deprecated |
| `projects.listForRepo` | `GET /repos/{owner}/{repo}/projects` | 3.13, 3.14 | — |
| `projects.listForUser` | `GET /users/{username}/projects` | 3.15, 3.16 | deprecated |
| `projects.listForUser` | `GET /users/{username}/projects` | 3.13, 3.14 | — |
| `projects.moveCard` | `POST /projects/columns/cards/{card_id}/moves` | 3.15, 3.16 | deprecated |
| `projects.moveCard` | `POST /projects/columns/cards/{card_id}/moves` | 3.13, 3.14 | — |
| `projects.moveColumn` | `POST /projects/columns/{column_id}/moves` | 3.15, 3.16 | deprecated |
| `projects.moveColumn` | `POST /projects/columns/{column_id}/moves` | 3.13, 3.14 | — |
| `projects.removeCollaborator` | `DELETE /projects/{project_id}/collaborators/{username}` | 3.15, 3.16 | deprecated |
| `projects.removeCollaborator` | `DELETE /projects/{project_id}/collaborators/{username}` | 3.13, 3.14 | — |
| `projects.update` | `PATCH /projects/{project_id}` | 3.15, 3.16 | deprecated |
| `projects.update` | `PATCH /projects/{project_id}` | 3.13, 3.14 | — |
| `projects.updateCard` | `PATCH /projects/columns/cards/{card_id}` | 3.15, 3.16 | deprecated |
| `projects.updateCard` | `PATCH /projects/columns/cards/{card_id}` | 3.13, 3.14 | — |
| `projects.updateColumn` | `PATCH /projects/columns/{column_id}` | 3.15, 3.16 | deprecated |
| `projects.updateColumn` | `PATCH /projects/columns/{column_id}` | 3.13, 3.14 | — |
| `pulls.checkIfMerged` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/merge` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.create` | `POST /repos/{owner}/{repo}/pulls` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.createReplyForReviewComment` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/comments/{comment_id}/replies` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.createReview` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.createReviewComment` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.deletePendingReview` | `DELETE /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.deleteReviewComment` | `DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.dismissReview` | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/dismissals` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.get` | `GET /repos/{owner}/{repo}/pulls/{pull_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.getReview` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.getReviewComment` | `GET /repos/{owner}/{repo}/pulls/comments/{comment_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.list` | `GET /repos/{owner}/{repo}/pulls` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listCommentsForReview` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listCommits` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/commits` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listFiles` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/files` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listRequestedReviewers` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listReviewComments` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listReviewCommentsForRepo` | `GET /repos/{owner}/{repo}/pulls/comments` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.listReviews` | `GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.merge` | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.removeRequestedReviewers` | `DELETE /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.requestReviewers` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.submitReview` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/events` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.update` | `PATCH /repos/{owner}/{repo}/pulls/{pull_number}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.updateBranch` | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/update-branch` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.updateReview` | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}` | 3.13, 3.14, 3.15, 3.16 | — |
| `pulls.updateReviewComment` | `PATCH /repos/{owner}/{repo}/pulls/comments/{comment_id}` | 3.13, 3.14, 3.15, 3.16 | — |
