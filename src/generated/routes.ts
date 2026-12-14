// @generated from github/rest-api-description@0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json by tools/generate-rest.ts.
export const routes = {
	'meta/root': 'GET /',
	'security-advisories/list-global-advisories': 'GET /advisories',
	'security-advisories/get-global-advisory': 'GET /advisories/{ghsa_id}',
	'agent-automations/list-automations': 'GET /agents/automations',
	'agent-automations/list-repo-automation-tags': 'GET /agents/repos/{owner}/{repo}/automation-tags',
	'agent-automations/create-repo-automation-tag': 'POST /agents/repos/{owner}/{repo}/automation-tags',
	'agent-automations/get-repo-automation-tag': 'GET /agents/repos/{owner}/{repo}/automation-tags/{tag_id}',
	'agent-automations/update-repo-automation-tag':
		'PATCH /agents/repos/{owner}/{repo}/automation-tags/{tag_id}',
	'agent-automations/delete-repo-automation-tag':
		'DELETE /agents/repos/{owner}/{repo}/automation-tags/{tag_id}',
	'agent-automations/list-repo-automations': 'GET /agents/repos/{owner}/{repo}/automations',
	'agent-automations/create-repo-automation': 'POST /agents/repos/{owner}/{repo}/automations',
	'agent-automations/list-available-repo-automation-tools':
		'GET /agents/repos/{owner}/{repo}/automations/available-tools',
	'agent-automations/list-available-repo-automation-triggers':
		'GET /agents/repos/{owner}/{repo}/automations/available-triggers',
	'agent-automations/get-repo-automation-configuration':
		'GET /agents/repos/{owner}/{repo}/automations/configuration',
	'agent-automations/get-repo-automation': 'GET /agents/repos/{owner}/{repo}/automations/{automation_id}',
	'agent-automations/edit-repo-automation': 'PATCH /agents/repos/{owner}/{repo}/automations/{automation_id}',
	'agent-automations/delete-repo-automation':
		'DELETE /agents/repos/{owner}/{repo}/automations/{automation_id}',
	'agent-automations/list-automation-revisions':
		'GET /agents/repos/{owner}/{repo}/automations/{automation_id}/revisions',
	'agent-automations/get-automation-revision':
		'GET /agents/repos/{owner}/{repo}/automations/{automation_id}/revisions/{revision_id}',
	'agent-automations/attach-automation-tag':
		'PUT /agents/repos/{owner}/{repo}/automations/{automation_id}/tags/{tag_id}',
	'agent-automations/detach-automation-tag':
		'DELETE /agents/repos/{owner}/{repo}/automations/{automation_id}/tags/{tag_id}',
	'agent-automations/list-repo-automation-tasks':
		'GET /agents/repos/{owner}/{repo}/automations/{automation_id}/tasks',
	'agent-automations/create-repo-automation-task':
		'POST /agents/repos/{owner}/{repo}/automations/{automation_id}/tasks',
	'agent-merge/get-agent-merge-enrollment':
		'GET /agents/repos/{owner}/{repo}/pulls/{pull_number}/agent-merge',
	'agent-merge/put-agent-merge-enrollment':
		'PUT /agents/repos/{owner}/{repo}/pulls/{pull_number}/agent-merge',
	'agent-merge/delete-agent-merge-enrollment':
		'DELETE /agents/repos/{owner}/{repo}/pulls/{pull_number}/agent-merge',
	'agent-tasks/list-tasks-for-repo': 'GET /agents/repos/{owner}/{repo}/tasks',
	'agent-tasks/create-task-in-repo': 'POST /agents/repos/{owner}/{repo}/tasks',
	'agent-tasks/get-task-by-repo-and-id': 'GET /agents/repos/{owner}/{repo}/tasks/{task_id}',
	'agent-tasks/list-tasks': 'GET /agents/tasks',
	'agent-tasks/get-task-by-id': 'GET /agents/tasks/{task_id}',
	'apps/get-authenticated': 'GET /app',
	'apps/create-from-manifest': 'POST /app-manifests/{code}/conversions',
	'apps/get-webhook-config-for-app': 'GET /app/hook/config',
	'apps/update-webhook-config-for-app': 'PATCH /app/hook/config',
	'apps/list-webhook-deliveries': 'GET /app/hook/deliveries',
	'apps/get-webhook-delivery': 'GET /app/hook/deliveries/{delivery_id}',
	'apps/redeliver-webhook-delivery': 'POST /app/hook/deliveries/{delivery_id}/attempts',
	'apps/list-installation-requests-for-authenticated-app': 'GET /app/installation-requests',
	'apps/list-installations': 'GET /app/installations',
	'apps/get-installation': 'GET /app/installations/{installation_id}',
	'apps/delete-installation': 'DELETE /app/installations/{installation_id}',
	'apps/create-installation-access-token': 'POST /app/installations/{installation_id}/access_tokens',
	'apps/suspend-installation': 'PUT /app/installations/{installation_id}/suspended',
	'apps/unsuspend-installation': 'DELETE /app/installations/{installation_id}/suspended',
	'apps/delete-authorization': 'DELETE /applications/{client_id}/grant',
	'apps/check-token': 'POST /applications/{client_id}/token',
	'apps/reset-token': 'PATCH /applications/{client_id}/token',
	'apps/delete-token': 'DELETE /applications/{client_id}/token',
	'apps/scope-token': 'POST /applications/{client_id}/token/scoped',
	'apps/get-by-slug': 'GET /apps/{app_slug}',
	'classroom/get-an-assignment': 'GET /assignments/{assignment_id}',
	'classroom/list-accepted-assignments-for-an-assignment':
		'GET /assignments/{assignment_id}/accepted_assignments',
	'classroom/get-assignment-grades': 'GET /assignments/{assignment_id}/grades',
	'classroom/list-classrooms': 'GET /classrooms',
	'classroom/get-a-classroom': 'GET /classrooms/{classroom_id}',
	'classroom/list-assignments-for-a-classroom': 'GET /classrooms/{classroom_id}/assignments',
	'codes-of-conduct/get-all-codes-of-conduct': 'GET /codes_of_conduct',
	'codes-of-conduct/get-conduct-code': 'GET /codes_of_conduct/{key}',
	'credentials/revoke': 'POST /credentials/revoke',
	'emojis/get': 'GET /emojis',
	'actions/get-actions-cache-retention-limit-for-enterprise':
		'GET /enterprises/{enterprise}/actions/cache/retention-limit',
	'actions/set-actions-cache-retention-limit-for-enterprise':
		'PUT /enterprises/{enterprise}/actions/cache/retention-limit',
	'actions/get-actions-cache-storage-limit-for-enterprise':
		'GET /enterprises/{enterprise}/actions/cache/storage-limit',
	'actions/set-actions-cache-storage-limit-for-enterprise':
		'PUT /enterprises/{enterprise}/actions/cache/storage-limit',
	'oidc/list-oidc-custom-property-inclusions-for-enterprise':
		'GET /enterprises/{enterprise}/actions/oidc/customization/properties/repo',
	'oidc/create-oidc-custom-property-inclusion-for-enterprise':
		'POST /enterprises/{enterprise}/actions/oidc/customization/properties/repo',
	'oidc/delete-oidc-custom-property-inclusion-for-enterprise':
		'DELETE /enterprises/{enterprise}/actions/oidc/customization/properties/repo/{custom_property_name}',
	'code-security/get-configurations-for-enterprise':
		'GET /enterprises/{enterprise}/code-security/configurations',
	'code-security/create-configuration-for-enterprise':
		'POST /enterprises/{enterprise}/code-security/configurations',
	'code-security/get-default-configurations-for-enterprise':
		'GET /enterprises/{enterprise}/code-security/configurations/defaults',
	'code-security/get-single-configuration-for-enterprise':
		'GET /enterprises/{enterprise}/code-security/configurations/{configuration_id}',
	'code-security/update-enterprise-configuration':
		'PATCH /enterprises/{enterprise}/code-security/configurations/{configuration_id}',
	'code-security/delete-configuration-for-enterprise':
		'DELETE /enterprises/{enterprise}/code-security/configurations/{configuration_id}',
	'code-security/attach-enterprise-configuration':
		'POST /enterprises/{enterprise}/code-security/configurations/{configuration_id}/attach',
	'code-security/set-configuration-as-default-for-enterprise':
		'PUT /enterprises/{enterprise}/code-security/configurations/{configuration_id}/defaults',
	'code-security/get-repositories-for-enterprise-configuration':
		'GET /enterprises/{enterprise}/code-security/configurations/{configuration_id}/repositories',
	'copilot/copilot-enterprise-one-day-usage-metrics':
		'GET /enterprises/{enterprise}/copilot/metrics/reports/enterprise-1-day',
	'copilot/copilot-enterprise-usage-metrics':
		'GET /enterprises/{enterprise}/copilot/metrics/reports/enterprise-28-day/latest',
	'copilot/copilot-enterprise-repos-one-day-report':
		'GET /enterprises/{enterprise}/copilot/metrics/reports/repos-1-day',
	'copilot/copilot-enterprise-user-teams-one-day-report':
		'GET /enterprises/{enterprise}/copilot/metrics/reports/user-teams-1-day',
	'copilot/copilot-users-one-day-usage-metrics':
		'GET /enterprises/{enterprise}/copilot/metrics/reports/users-1-day',
	'copilot/copilot-users-usage-metrics':
		'GET /enterprises/{enterprise}/copilot/metrics/reports/users-28-day/latest',
	'copilot/get-enterprise-code-review-policy': 'GET /enterprises/{enterprise}/copilot/policies/code-review',
	'copilot/set-enterprise-code-review-policy': 'PUT /enterprises/{enterprise}/copilot/policies/code-review',
	'copilot/set-enterprise-coding-agent-policy': 'PUT /enterprises/{enterprise}/copilot/policies/coding_agent',
	'copilot/add-organizations-to-enterprise-coding-agent-policy':
		'POST /enterprises/{enterprise}/copilot/policies/coding_agent/organizations',
	'copilot/remove-organizations-from-enterprise-coding-agent-policy':
		'DELETE /enterprises/{enterprise}/copilot/policies/coding_agent/organizations',
	'dependabot/list-alerts-for-enterprise': 'GET /enterprises/{enterprise}/dependabot/alerts',
	'dependabot/repository-access-for-enterprise': 'GET /enterprises/{enterprise}/dependabot/repository-access',
	'dependabot/update-repository-access-for-enterprise':
		'PATCH /enterprises/{enterprise}/dependabot/repository-access',
	'dependabot/set-repository-access-default-level-for-enterprise':
		'PUT /enterprises/{enterprise}/dependabot/repository-access/default-level',
	'activity/list-public-events': 'GET /events',
	'activity/get-feeds': 'GET /feeds',
	'gists/list': 'GET /gists',
	'gists/create': 'POST /gists',
	'gists/list-public': 'GET /gists/public',
	'gists/list-starred': 'GET /gists/starred',
	'gists/get': 'GET /gists/{gist_id}',
	'gists/update': 'PATCH /gists/{gist_id}',
	'gists/delete': 'DELETE /gists/{gist_id}',
	'gists/list-comments': 'GET /gists/{gist_id}/comments',
	'gists/create-comment': 'POST /gists/{gist_id}/comments',
	'gists/get-comment': 'GET /gists/{gist_id}/comments/{comment_id}',
	'gists/update-comment': 'PATCH /gists/{gist_id}/comments/{comment_id}',
	'gists/delete-comment': 'DELETE /gists/{gist_id}/comments/{comment_id}',
	'gists/list-commits': 'GET /gists/{gist_id}/commits',
	'gists/list-forks': 'GET /gists/{gist_id}/forks',
	'gists/fork': 'POST /gists/{gist_id}/forks',
	'gists/check-is-starred': 'GET /gists/{gist_id}/star',
	'gists/star': 'PUT /gists/{gist_id}/star',
	'gists/unstar': 'DELETE /gists/{gist_id}/star',
	'gists/get-revision': 'GET /gists/{gist_id}/{sha}',
	'gitignore/get-all-templates': 'GET /gitignore/templates',
	'gitignore/get-template': 'GET /gitignore/templates/{name}',
	'apps/list-repos-accessible-to-installation': 'GET /installation/repositories',
	'apps/revoke-installation-access-token': 'DELETE /installation/token',
	'issues/list': 'GET /issues',
	'licenses/get-all-commonly-used': 'GET /licenses',
	'licenses/get': 'GET /licenses/{license}',
	'markdown/render': 'POST /markdown',
	'markdown/render-raw': 'POST /markdown/raw',
	'apps/get-subscription-plan-for-account': 'GET /marketplace_listing/accounts/{account_id}',
	'apps/list-plans': 'GET /marketplace_listing/plans',
	'apps/list-accounts-for-plan': 'GET /marketplace_listing/plans/{plan_id}/accounts',
	'apps/get-subscription-plan-for-account-stubbed': 'GET /marketplace_listing/stubbed/accounts/{account_id}',
	'apps/list-plans-stubbed': 'GET /marketplace_listing/stubbed/plans',
	'apps/list-accounts-for-plan-stubbed': 'GET /marketplace_listing/stubbed/plans/{plan_id}/accounts',
	'meta/get': 'GET /meta',
	'activity/list-public-events-for-repo-network': 'GET /networks/{owner}/{repo}/events',
	'activity/list-notifications-for-authenticated-user': 'GET /notifications',
	'activity/mark-notifications-as-read': 'PUT /notifications',
	'activity/get-thread': 'GET /notifications/threads/{thread_id}',
	'activity/mark-thread-as-read': 'PATCH /notifications/threads/{thread_id}',
	'activity/mark-thread-as-done': 'DELETE /notifications/threads/{thread_id}',
	'activity/get-thread-subscription-for-authenticated-user':
		'GET /notifications/threads/{thread_id}/subscription',
	'activity/set-thread-subscription': 'PUT /notifications/threads/{thread_id}/subscription',
	'activity/delete-thread-subscription': 'DELETE /notifications/threads/{thread_id}/subscription',
	'meta/get-octocat': 'GET /octocat',
	'orgs/list': 'GET /organizations',
	'actions/get-actions-cache-retention-limit-for-organization':
		'GET /organizations/{org}/actions/cache/retention-limit',
	'actions/set-actions-cache-retention-limit-for-organization':
		'PUT /organizations/{org}/actions/cache/retention-limit',
	'actions/get-actions-cache-storage-limit-for-organization':
		'GET /organizations/{org}/actions/cache/storage-limit',
	'actions/set-actions-cache-storage-limit-for-organization':
		'PUT /organizations/{org}/actions/cache/storage-limit',
	'billing/get-github-billing-ai-credit-usage-report-org':
		'GET /organizations/{org}/settings/billing/ai_credit/usage',
	'billing/get-all-budgets-org': 'GET /organizations/{org}/settings/billing/budgets',
	'billing/create-organization-budget': 'POST /organizations/{org}/settings/billing/budgets',
	'billing/get-budget-org': 'GET /organizations/{org}/settings/billing/budgets/{budget_id}',
	'billing/update-budget-org': 'PATCH /organizations/{org}/settings/billing/budgets/{budget_id}',
	'billing/delete-budget-org': 'DELETE /organizations/{org}/settings/billing/budgets/{budget_id}',
	'billing/get-github-billing-premium-request-usage-report-org':
		'GET /organizations/{org}/settings/billing/premium_request/usage',
	'billing/get-github-billing-usage-report-org': 'GET /organizations/{org}/settings/billing/usage',
	'billing/get-github-billing-usage-summary-report-org':
		'GET /organizations/{org}/settings/billing/usage/summary',
	'orgs/get': 'GET /orgs/{org}',
	'orgs/update': 'PATCH /orgs/{org}',
	'orgs/delete': 'DELETE /orgs/{org}',
	'actions/get-actions-cache-usage-for-org': 'GET /orgs/{org}/actions/cache/usage',
	'actions/get-actions-cache-usage-by-repo-for-org': 'GET /orgs/{org}/actions/cache/usage-by-repository',
	'actions/list-hosted-runners-for-org': 'GET /orgs/{org}/actions/hosted-runners',
	'actions/create-hosted-runner-for-org': 'POST /orgs/{org}/actions/hosted-runners',
	'actions/list-custom-images-for-org': 'GET /orgs/{org}/actions/hosted-runners/images/custom',
	'actions/get-custom-image-for-org':
		'GET /orgs/{org}/actions/hosted-runners/images/custom/{image_definition_id}',
	'actions/delete-custom-image-from-org':
		'DELETE /orgs/{org}/actions/hosted-runners/images/custom/{image_definition_id}',
	'actions/list-custom-image-versions-for-org':
		'GET /orgs/{org}/actions/hosted-runners/images/custom/{image_definition_id}/versions',
	'actions/get-custom-image-version-for-org':
		'GET /orgs/{org}/actions/hosted-runners/images/custom/{image_definition_id}/versions/{version}',
	'actions/delete-custom-image-version-from-org':
		'DELETE /orgs/{org}/actions/hosted-runners/images/custom/{image_definition_id}/versions/{version}',
	'actions/get-hosted-runners-github-owned-images-for-org':
		'GET /orgs/{org}/actions/hosted-runners/images/github-owned',
	'actions/get-hosted-runners-partner-images-for-org':
		'GET /orgs/{org}/actions/hosted-runners/images/partner',
	'actions/get-hosted-runners-limits-for-org': 'GET /orgs/{org}/actions/hosted-runners/limits',
	'actions/get-hosted-runners-machine-specs-for-org': 'GET /orgs/{org}/actions/hosted-runners/machine-sizes',
	'actions/get-hosted-runners-platforms-for-org': 'GET /orgs/{org}/actions/hosted-runners/platforms',
	'actions/get-hosted-runner-for-org': 'GET /orgs/{org}/actions/hosted-runners/{hosted_runner_id}',
	'actions/update-hosted-runner-for-org': 'PATCH /orgs/{org}/actions/hosted-runners/{hosted_runner_id}',
	'actions/delete-hosted-runner-for-org': 'DELETE /orgs/{org}/actions/hosted-runners/{hosted_runner_id}',
	'oidc/list-oidc-custom-property-inclusions-for-org':
		'GET /orgs/{org}/actions/oidc/customization/properties/repo',
	'oidc/create-oidc-custom-property-inclusion-for-org':
		'POST /orgs/{org}/actions/oidc/customization/properties/repo',
	'oidc/delete-oidc-custom-property-inclusion-for-org':
		'DELETE /orgs/{org}/actions/oidc/customization/properties/repo/{custom_property_name}',
	'oidc/get-oidc-custom-sub-template-for-org': 'GET /orgs/{org}/actions/oidc/customization/sub',
	'oidc/update-oidc-custom-sub-template-for-org': 'PUT /orgs/{org}/actions/oidc/customization/sub',
	'actions/get-github-actions-permissions-organization': 'GET /orgs/{org}/actions/permissions',
	'actions/set-github-actions-permissions-organization': 'PUT /orgs/{org}/actions/permissions',
	'actions/get-artifact-and-log-retention-settings-organization':
		'GET /orgs/{org}/actions/permissions/artifact-and-log-retention',
	'actions/set-artifact-and-log-retention-settings-organization':
		'PUT /orgs/{org}/actions/permissions/artifact-and-log-retention',
	'actions/get-fork-pr-contributor-approval-permissions-organization':
		'GET /orgs/{org}/actions/permissions/fork-pr-contributor-approval',
	'actions/set-fork-pr-contributor-approval-permissions-organization':
		'PUT /orgs/{org}/actions/permissions/fork-pr-contributor-approval',
	'actions/get-private-repo-fork-pr-workflows-settings-organization':
		'GET /orgs/{org}/actions/permissions/fork-pr-workflows-private-repos',
	'actions/set-private-repo-fork-pr-workflows-settings-organization':
		'PUT /orgs/{org}/actions/permissions/fork-pr-workflows-private-repos',
	'actions/list-selected-repositories-enabled-github-actions-organization':
		'GET /orgs/{org}/actions/permissions/repositories',
	'actions/set-selected-repositories-enabled-github-actions-organization':
		'PUT /orgs/{org}/actions/permissions/repositories',
	'actions/enable-selected-repository-github-actions-organization':
		'PUT /orgs/{org}/actions/permissions/repositories/{repository_id}',
	'actions/disable-selected-repository-github-actions-organization':
		'DELETE /orgs/{org}/actions/permissions/repositories/{repository_id}',
	'actions/get-allowed-actions-organization': 'GET /orgs/{org}/actions/permissions/selected-actions',
	'actions/set-allowed-actions-organization': 'PUT /orgs/{org}/actions/permissions/selected-actions',
	'actions/get-self-hosted-runners-permissions-organization':
		'GET /orgs/{org}/actions/permissions/self-hosted-runners',
	'actions/set-self-hosted-runners-permissions-organization':
		'PUT /orgs/{org}/actions/permissions/self-hosted-runners',
	'actions/list-selected-repositories-self-hosted-runners-organization':
		'GET /orgs/{org}/actions/permissions/self-hosted-runners/repositories',
	'actions/set-selected-repositories-self-hosted-runners-organization':
		'PUT /orgs/{org}/actions/permissions/self-hosted-runners/repositories',
	'actions/enable-selected-repository-self-hosted-runners-organization':
		'PUT /orgs/{org}/actions/permissions/self-hosted-runners/repositories/{repository_id}',
	'actions/disable-selected-repository-self-hosted-runners-organization':
		'DELETE /orgs/{org}/actions/permissions/self-hosted-runners/repositories/{repository_id}',
	'actions/get-github-actions-default-workflow-permissions-organization':
		'GET /orgs/{org}/actions/permissions/workflow',
	'actions/set-github-actions-default-workflow-permissions-organization':
		'PUT /orgs/{org}/actions/permissions/workflow',
	'actions/get-org-actions-policies': 'GET /orgs/{org}/actions/policies',
	'actions/create-org-actions-policy': 'POST /orgs/{org}/actions/policies',
	'actions/get-org-actions-policy': 'GET /orgs/{org}/actions/policies/{policy_id}',
	'actions/update-org-actions-policy': 'PUT /orgs/{org}/actions/policies/{policy_id}',
	'actions/delete-org-actions-policy': 'DELETE /orgs/{org}/actions/policies/{policy_id}',
	'actions/list-self-hosted-runner-groups-for-org': 'GET /orgs/{org}/actions/runner-groups',
	'actions/create-self-hosted-runner-group-for-org': 'POST /orgs/{org}/actions/runner-groups',
	'actions/get-self-hosted-runner-group-for-org': 'GET /orgs/{org}/actions/runner-groups/{runner_group_id}',
	'actions/update-self-hosted-runner-group-for-org':
		'PATCH /orgs/{org}/actions/runner-groups/{runner_group_id}',
	'actions/delete-self-hosted-runner-group-from-org':
		'DELETE /orgs/{org}/actions/runner-groups/{runner_group_id}',
	'actions/list-github-hosted-runners-in-group-for-org':
		'GET /orgs/{org}/actions/runner-groups/{runner_group_id}/hosted-runners',
	'actions/list-repo-access-to-self-hosted-runner-group-in-org':
		'GET /orgs/{org}/actions/runner-groups/{runner_group_id}/repositories',
	'actions/set-repo-access-to-self-hosted-runner-group-in-org':
		'PUT /orgs/{org}/actions/runner-groups/{runner_group_id}/repositories',
	'actions/add-repo-access-to-self-hosted-runner-group-in-org':
		'PUT /orgs/{org}/actions/runner-groups/{runner_group_id}/repositories/{repository_id}',
	'actions/remove-repo-access-to-self-hosted-runner-group-in-org':
		'DELETE /orgs/{org}/actions/runner-groups/{runner_group_id}/repositories/{repository_id}',
	'actions/list-self-hosted-runners-in-group-for-org':
		'GET /orgs/{org}/actions/runner-groups/{runner_group_id}/runners',
	'actions/set-self-hosted-runners-in-group-for-org':
		'PUT /orgs/{org}/actions/runner-groups/{runner_group_id}/runners',
	'actions/add-self-hosted-runner-to-group-for-org':
		'PUT /orgs/{org}/actions/runner-groups/{runner_group_id}/runners/{runner_id}',
	'actions/remove-self-hosted-runner-from-group-for-org':
		'DELETE /orgs/{org}/actions/runner-groups/{runner_group_id}/runners/{runner_id}',
	'actions/list-self-hosted-runners-for-org': 'GET /orgs/{org}/actions/runners',
	'actions/get-runner-version-deprecation-for-org': 'GET /orgs/{org}/actions/runners/deprecations/{version}',
	'actions/list-runner-applications-for-org': 'GET /orgs/{org}/actions/runners/downloads',
	'actions/generate-runner-jitconfig-for-org': 'POST /orgs/{org}/actions/runners/generate-jitconfig',
	'actions/create-registration-token-for-org': 'POST /orgs/{org}/actions/runners/registration-token',
	'actions/create-remove-token-for-org': 'POST /orgs/{org}/actions/runners/remove-token',
	'actions/get-self-hosted-runner-for-org': 'GET /orgs/{org}/actions/runners/{runner_id}',
	'actions/delete-self-hosted-runner-from-org': 'DELETE /orgs/{org}/actions/runners/{runner_id}',
	'actions/list-labels-for-self-hosted-runner-for-org': 'GET /orgs/{org}/actions/runners/{runner_id}/labels',
	'actions/add-custom-labels-to-self-hosted-runner-for-org':
		'POST /orgs/{org}/actions/runners/{runner_id}/labels',
	'actions/set-custom-labels-for-self-hosted-runner-for-org':
		'PUT /orgs/{org}/actions/runners/{runner_id}/labels',
	'actions/remove-all-custom-labels-from-self-hosted-runner-for-org':
		'DELETE /orgs/{org}/actions/runners/{runner_id}/labels',
	'actions/remove-custom-label-from-self-hosted-runner-for-org':
		'DELETE /orgs/{org}/actions/runners/{runner_id}/labels/{name}',
	'actions/list-org-secrets': 'GET /orgs/{org}/actions/secrets',
	'actions/get-org-public-key': 'GET /orgs/{org}/actions/secrets/public-key',
	'actions/get-org-secret': 'GET /orgs/{org}/actions/secrets/{secret_name}',
	'actions/create-or-update-org-secret': 'PUT /orgs/{org}/actions/secrets/{secret_name}',
	'actions/delete-org-secret': 'DELETE /orgs/{org}/actions/secrets/{secret_name}',
	'actions/list-selected-repos-for-org-secret': 'GET /orgs/{org}/actions/secrets/{secret_name}/repositories',
	'actions/set-selected-repos-for-org-secret': 'PUT /orgs/{org}/actions/secrets/{secret_name}/repositories',
	'actions/add-selected-repo-to-org-secret':
		'PUT /orgs/{org}/actions/secrets/{secret_name}/repositories/{repository_id}',
	'actions/remove-selected-repo-from-org-secret':
		'DELETE /orgs/{org}/actions/secrets/{secret_name}/repositories/{repository_id}',
	'actions/list-org-variables': 'GET /orgs/{org}/actions/variables',
	'actions/create-org-variable': 'POST /orgs/{org}/actions/variables',
	'actions/get-org-variable': 'GET /orgs/{org}/actions/variables/{name}',
	'actions/update-org-variable': 'PATCH /orgs/{org}/actions/variables/{name}',
	'actions/delete-org-variable': 'DELETE /orgs/{org}/actions/variables/{name}',
	'actions/list-selected-repos-for-org-variable': 'GET /orgs/{org}/actions/variables/{name}/repositories',
	'actions/set-selected-repos-for-org-variable': 'PUT /orgs/{org}/actions/variables/{name}/repositories',
	'actions/add-selected-repo-to-org-variable':
		'PUT /orgs/{org}/actions/variables/{name}/repositories/{repository_id}',
	'actions/remove-selected-repo-from-org-variable':
		'DELETE /orgs/{org}/actions/variables/{name}/repositories/{repository_id}',
	'agents/list-org-secrets': 'GET /orgs/{org}/agents/secrets',
	'agents/get-org-public-key': 'GET /orgs/{org}/agents/secrets/public-key',
	'agents/get-org-secret': 'GET /orgs/{org}/agents/secrets/{secret_name}',
	'agents/create-or-update-org-secret': 'PUT /orgs/{org}/agents/secrets/{secret_name}',
	'agents/delete-org-secret': 'DELETE /orgs/{org}/agents/secrets/{secret_name}',
	'agents/list-selected-repos-for-org-secret': 'GET /orgs/{org}/agents/secrets/{secret_name}/repositories',
	'agents/set-selected-repos-for-org-secret': 'PUT /orgs/{org}/agents/secrets/{secret_name}/repositories',
	'agents/add-selected-repo-to-org-secret':
		'PUT /orgs/{org}/agents/secrets/{secret_name}/repositories/{repository_id}',
	'agents/remove-selected-repo-from-org-secret':
		'DELETE /orgs/{org}/agents/secrets/{secret_name}/repositories/{repository_id}',
	'agents/list-org-variables': 'GET /orgs/{org}/agents/variables',
	'agents/create-org-variable': 'POST /orgs/{org}/agents/variables',
	'agents/get-org-variable': 'GET /orgs/{org}/agents/variables/{name}',
	'agents/update-org-variable': 'PATCH /orgs/{org}/agents/variables/{name}',
	'agents/delete-org-variable': 'DELETE /orgs/{org}/agents/variables/{name}',
	'agents/list-selected-repos-for-org-variable': 'GET /orgs/{org}/agents/variables/{name}/repositories',
	'agents/set-selected-repos-for-org-variable': 'PUT /orgs/{org}/agents/variables/{name}/repositories',
	'agents/add-selected-repo-to-org-variable':
		'PUT /orgs/{org}/agents/variables/{name}/repositories/{repository_id}',
	'agents/remove-selected-repo-from-org-variable':
		'DELETE /orgs/{org}/agents/variables/{name}/repositories/{repository_id}',
	'orgs/create-artifact-deployment-record': 'POST /orgs/{org}/artifacts/metadata/deployment-record',
	'orgs/set-cluster-deployment-records':
		'POST /orgs/{org}/artifacts/metadata/deployment-record/cluster/{cluster}',
	'orgs/create-cluster-deployment-records-job':
		'POST /orgs/{org}/artifacts/metadata/deployment-record/cluster/{cluster}/jobs',
	'orgs/get-cluster-deployment-records-job':
		'GET /orgs/{org}/artifacts/metadata/deployment-record/cluster/{cluster}/jobs/{job_id}',
	'orgs/create-artifact-storage-record': 'POST /orgs/{org}/artifacts/metadata/storage-record',
	'orgs/list-artifact-deployment-records':
		'GET /orgs/{org}/artifacts/{subject_digest}/metadata/deployment-records',
	'orgs/list-artifact-storage-records': 'GET /orgs/{org}/artifacts/{subject_digest}/metadata/storage-records',
	'orgs/list-attestations-bulk': 'POST /orgs/{org}/attestations/bulk-list',
	'orgs/delete-attestations-bulk': 'POST /orgs/{org}/attestations/delete-request',
	'orgs/delete-attestations-by-subject-digest': 'DELETE /orgs/{org}/attestations/digest/{subject_digest}',
	'orgs/list-attestation-repositories': 'GET /orgs/{org}/attestations/repositories',
	'orgs/delete-attestations-by-id': 'DELETE /orgs/{org}/attestations/{attestation_id}',
	'orgs/list-attestations': 'GET /orgs/{org}/attestations/{subject_digest}',
	'orgs/list-blocked-users': 'GET /orgs/{org}/blocks',
	'orgs/check-blocked-user': 'GET /orgs/{org}/blocks/{username}',
	'orgs/block-user': 'PUT /orgs/{org}/blocks/{username}',
	'orgs/unblock-user': 'DELETE /orgs/{org}/blocks/{username}',
	'campaigns/list-org-campaigns': 'GET /orgs/{org}/campaigns',
	'campaigns/create-campaign': 'POST /orgs/{org}/campaigns',
	'campaigns/get-campaign-summary': 'GET /orgs/{org}/campaigns/{campaign_number}',
	'campaigns/update-campaign': 'PATCH /orgs/{org}/campaigns/{campaign_number}',
	'campaigns/delete-campaign': 'DELETE /orgs/{org}/campaigns/{campaign_number}',
	'code-scanning/get-ai-scan-enablement-for-org': 'GET /orgs/{org}/code-scanning/ai-scan',
	'code-scanning/update-ai-scan-enablement-for-org': 'PATCH /orgs/{org}/code-scanning/ai-scan',
	'code-scanning/list-alerts-for-org': 'GET /orgs/{org}/code-scanning/alerts',
	'code-security/get-configurations-for-org': 'GET /orgs/{org}/code-security/configurations',
	'code-security/create-configuration': 'POST /orgs/{org}/code-security/configurations',
	'code-security/get-default-configurations': 'GET /orgs/{org}/code-security/configurations/defaults',
	'code-security/detach-configuration': 'DELETE /orgs/{org}/code-security/configurations/detach',
	'code-security/get-configuration': 'GET /orgs/{org}/code-security/configurations/{configuration_id}',
	'code-security/update-configuration': 'PATCH /orgs/{org}/code-security/configurations/{configuration_id}',
	'code-security/delete-configuration': 'DELETE /orgs/{org}/code-security/configurations/{configuration_id}',
	'code-security/attach-configuration':
		'POST /orgs/{org}/code-security/configurations/{configuration_id}/attach',
	'code-security/set-configuration-as-default':
		'PUT /orgs/{org}/code-security/configurations/{configuration_id}/defaults',
	'code-security/get-repositories-for-configuration':
		'GET /orgs/{org}/code-security/configurations/{configuration_id}/repositories',
	'codespaces/list-in-organization': 'GET /orgs/{org}/codespaces',
	'codespaces/set-codespaces-access': 'PUT /orgs/{org}/codespaces/access',
	'codespaces/set-codespaces-access-users': 'POST /orgs/{org}/codespaces/access/selected_users',
	'codespaces/delete-codespaces-access-users': 'DELETE /orgs/{org}/codespaces/access/selected_users',
	'codespaces/list-org-secrets': 'GET /orgs/{org}/codespaces/secrets',
	'codespaces/get-org-public-key': 'GET /orgs/{org}/codespaces/secrets/public-key',
	'codespaces/get-org-secret': 'GET /orgs/{org}/codespaces/secrets/{secret_name}',
	'codespaces/create-or-update-org-secret': 'PUT /orgs/{org}/codespaces/secrets/{secret_name}',
	'codespaces/delete-org-secret': 'DELETE /orgs/{org}/codespaces/secrets/{secret_name}',
	'codespaces/list-selected-repos-for-org-secret':
		'GET /orgs/{org}/codespaces/secrets/{secret_name}/repositories',
	'codespaces/set-selected-repos-for-org-secret':
		'PUT /orgs/{org}/codespaces/secrets/{secret_name}/repositories',
	'codespaces/add-selected-repo-to-org-secret':
		'PUT /orgs/{org}/codespaces/secrets/{secret_name}/repositories/{repository_id}',
	'codespaces/remove-selected-repo-from-org-secret':
		'DELETE /orgs/{org}/codespaces/secrets/{secret_name}/repositories/{repository_id}',
	'copilot-spaces/list-for-org': 'GET /orgs/{org}/copilot-spaces',
	'copilot-spaces/create-for-org': 'POST /orgs/{org}/copilot-spaces',
	'copilot-spaces/get-for-org': 'GET /orgs/{org}/copilot-spaces/{space_number}',
	'copilot-spaces/update-for-org': 'PUT /orgs/{org}/copilot-spaces/{space_number}',
	'copilot-spaces/delete-for-org': 'DELETE /orgs/{org}/copilot-spaces/{space_number}',
	'copilot-spaces/list-collaborators-for-org': 'GET /orgs/{org}/copilot-spaces/{space_number}/collaborators',
	'copilot-spaces/add-collaborator-for-org': 'POST /orgs/{org}/copilot-spaces/{space_number}/collaborators',
	'copilot-spaces/update-collaborator-for-org':
		'PUT /orgs/{org}/copilot-spaces/{space_number}/collaborators/{actor_type}/{actor_identifier}',
	'copilot-spaces/remove-collaborator-for-org':
		'DELETE /orgs/{org}/copilot-spaces/{space_number}/collaborators/{actor_type}/{actor_identifier}',
	'copilot-spaces/list-resources-for-org': 'GET /orgs/{org}/copilot-spaces/{space_number}/resources',
	'copilot-spaces/create-resource-for-org': 'POST /orgs/{org}/copilot-spaces/{space_number}/resources',
	'copilot-spaces/get-resource-for-org':
		'GET /orgs/{org}/copilot-spaces/{space_number}/resources/{space_resource_id}',
	'copilot-spaces/update-resource-for-org':
		'PUT /orgs/{org}/copilot-spaces/{space_number}/resources/{space_resource_id}',
	'copilot-spaces/delete-resource-for-org':
		'DELETE /orgs/{org}/copilot-spaces/{space_number}/resources/{space_resource_id}',
	'copilot/get-copilot-organization-details': 'GET /orgs/{org}/copilot/billing',
	'copilot/list-copilot-seats': 'GET /orgs/{org}/copilot/billing/seats',
	'copilot/add-copilot-seats-for-teams': 'POST /orgs/{org}/copilot/billing/selected_teams',
	'copilot/cancel-copilot-seat-assignment-for-teams': 'DELETE /orgs/{org}/copilot/billing/selected_teams',
	'copilot/add-copilot-seats-for-users': 'POST /orgs/{org}/copilot/billing/selected_users',
	'copilot/cancel-copilot-seat-assignment-for-users': 'DELETE /orgs/{org}/copilot/billing/selected_users',
	'copilot/get-organization-code-review-runner': 'GET /orgs/{org}/copilot/code-review/runner',
	'copilot/set-organization-code-review-runner': 'PUT /orgs/{org}/copilot/code-review/runner',
	'copilot/get-organization-code-review-settings': 'GET /orgs/{org}/copilot/code-review/settings',
	'copilot/update-organization-code-review-settings': 'PATCH /orgs/{org}/copilot/code-review/settings',
	'copilot/get-copilot-coding-agent-permissions-organization':
		'GET /orgs/{org}/copilot/coding-agent/permissions',
	'copilot/set-copilot-coding-agent-permissions-organization':
		'PUT /orgs/{org}/copilot/coding-agent/permissions',
	'copilot/list-copilot-coding-agent-selected-repositories-for-organization':
		'GET /orgs/{org}/copilot/coding-agent/permissions/repositories',
	'copilot/set-copilot-coding-agent-selected-repositories-for-organization':
		'PUT /orgs/{org}/copilot/coding-agent/permissions/repositories',
	'copilot/enable-copilot-coding-agent-for-repository-in-organization':
		'PUT /orgs/{org}/copilot/coding-agent/permissions/repositories/{repository_id}',
	'copilot/disable-copilot-coding-agent-for-repository-in-organization':
		'DELETE /orgs/{org}/copilot/coding-agent/permissions/repositories/{repository_id}',
	'copilot/copilot-content-exclusion-for-organization': 'GET /orgs/{org}/copilot/content_exclusion',
	'copilot/set-copilot-content-exclusion-for-organization': 'PUT /orgs/{org}/copilot/content_exclusion',
	'copilot/copilot-organization-one-day-usage-metrics':
		'GET /orgs/{org}/copilot/metrics/reports/organization-1-day',
	'copilot/copilot-organization-usage-metrics':
		'GET /orgs/{org}/copilot/metrics/reports/organization-28-day/latest',
	'copilot/copilot-organization-repos-one-day-report': 'GET /orgs/{org}/copilot/metrics/reports/repos-1-day',
	'copilot/copilot-organization-user-teams-one-day-report':
		'GET /orgs/{org}/copilot/metrics/reports/user-teams-1-day',
	'copilot/copilot-organization-users-one-day-usage-metrics':
		'GET /orgs/{org}/copilot/metrics/reports/users-1-day',
	'copilot/copilot-organization-users-usage-metrics':
		'GET /orgs/{org}/copilot/metrics/reports/users-28-day/latest',
	'copilot/get-organization-code-review-policy': 'GET /orgs/{org}/copilot/policies/code-review',
	'copilot/set-organization-code-review-policy': 'PUT /orgs/{org}/copilot/policies/code-review',
	'dependabot/list-alerts-for-org': 'GET /orgs/{org}/dependabot/alerts',
	'dependabot/repository-access-for-org': 'GET /orgs/{org}/dependabot/repository-access',
	'dependabot/update-repository-access-for-org': 'PATCH /orgs/{org}/dependabot/repository-access',
	'dependabot/set-repository-access-default-level':
		'PUT /orgs/{org}/dependabot/repository-access/default-level',
	'dependabot/list-org-secrets': 'GET /orgs/{org}/dependabot/secrets',
	'dependabot/get-org-public-key': 'GET /orgs/{org}/dependabot/secrets/public-key',
	'dependabot/get-org-secret': 'GET /orgs/{org}/dependabot/secrets/{secret_name}',
	'dependabot/create-or-update-org-secret': 'PUT /orgs/{org}/dependabot/secrets/{secret_name}',
	'dependabot/delete-org-secret': 'DELETE /orgs/{org}/dependabot/secrets/{secret_name}',
	'dependabot/list-selected-repos-for-org-secret':
		'GET /orgs/{org}/dependabot/secrets/{secret_name}/repositories',
	'dependabot/set-selected-repos-for-org-secret':
		'PUT /orgs/{org}/dependabot/secrets/{secret_name}/repositories',
	'dependabot/add-selected-repo-to-org-secret':
		'PUT /orgs/{org}/dependabot/secrets/{secret_name}/repositories/{repository_id}',
	'dependabot/remove-selected-repo-from-org-secret':
		'DELETE /orgs/{org}/dependabot/secrets/{secret_name}/repositories/{repository_id}',
	'packages/list-docker-migration-conflicting-packages-for-organization': 'GET /orgs/{org}/docker/conflicts',
	'activity/list-public-org-events': 'GET /orgs/{org}/events',
	'orgs/list-failed-invitations': 'GET /orgs/{org}/failed_invitations',
	'orgs/list-webhooks': 'GET /orgs/{org}/hooks',
	'orgs/create-webhook': 'POST /orgs/{org}/hooks',
	'orgs/get-webhook': 'GET /orgs/{org}/hooks/{hook_id}',
	'orgs/update-webhook': 'PATCH /orgs/{org}/hooks/{hook_id}',
	'orgs/delete-webhook': 'DELETE /orgs/{org}/hooks/{hook_id}',
	'orgs/get-webhook-config-for-org': 'GET /orgs/{org}/hooks/{hook_id}/config',
	'orgs/update-webhook-config-for-org': 'PATCH /orgs/{org}/hooks/{hook_id}/config',
	'orgs/list-webhook-deliveries': 'GET /orgs/{org}/hooks/{hook_id}/deliveries',
	'orgs/get-webhook-delivery': 'GET /orgs/{org}/hooks/{hook_id}/deliveries/{delivery_id}',
	'orgs/redeliver-webhook-delivery': 'POST /orgs/{org}/hooks/{hook_id}/deliveries/{delivery_id}/attempts',
	'orgs/ping-webhook': 'POST /orgs/{org}/hooks/{hook_id}/pings',
	'api-insights/get-route-stats-by-actor': 'GET /orgs/{org}/insights/api/route-stats/{actor_type}/{actor_id}',
	'api-insights/get-subject-stats': 'GET /orgs/{org}/insights/api/subject-stats',
	'api-insights/get-summary-stats': 'GET /orgs/{org}/insights/api/summary-stats',
	'api-insights/get-summary-stats-by-user': 'GET /orgs/{org}/insights/api/summary-stats/users/{user_id}',
	'api-insights/get-summary-stats-by-actor':
		'GET /orgs/{org}/insights/api/summary-stats/{actor_type}/{actor_id}',
	'api-insights/get-time-stats': 'GET /orgs/{org}/insights/api/time-stats',
	'api-insights/get-time-stats-by-user': 'GET /orgs/{org}/insights/api/time-stats/users/{user_id}',
	'api-insights/get-time-stats-by-actor': 'GET /orgs/{org}/insights/api/time-stats/{actor_type}/{actor_id}',
	'api-insights/get-user-stats': 'GET /orgs/{org}/insights/api/user-stats/{user_id}',
	'apps/get-org-installation': 'GET /orgs/{org}/installation',
	'orgs/list-app-installations': 'GET /orgs/{org}/installations',
	'interactions/get-restrictions-for-org': 'GET /orgs/{org}/interaction-limits',
	'interactions/set-restrictions-for-org': 'PUT /orgs/{org}/interaction-limits',
	'interactions/remove-restrictions-for-org': 'DELETE /orgs/{org}/interaction-limits',
	'interactions/get-pull-request-creation-cap-for-org':
		'GET /orgs/{org}/interaction-limits/pulls/creation-cap',
	'interactions/update-pull-request-creation-cap-for-org':
		'PATCH /orgs/{org}/interaction-limits/pulls/creation-cap',
	'orgs/list-pending-invitations': 'GET /orgs/{org}/invitations',
	'orgs/create-invitation': 'POST /orgs/{org}/invitations',
	'orgs/cancel-invitation': 'DELETE /orgs/{org}/invitations/{invitation_id}',
	'orgs/list-invitation-teams': 'GET /orgs/{org}/invitations/{invitation_id}/teams',
	'orgs/list-issue-fields': 'GET /orgs/{org}/issue-fields',
	'orgs/create-issue-field': 'POST /orgs/{org}/issue-fields',
	'orgs/update-issue-field': 'PATCH /orgs/{org}/issue-fields/{issue_field_id}',
	'orgs/delete-issue-field': 'DELETE /orgs/{org}/issue-fields/{issue_field_id}',
	'orgs/list-issue-types': 'GET /orgs/{org}/issue-types',
	'orgs/create-issue-type': 'POST /orgs/{org}/issue-types',
	'orgs/update-issue-type': 'PUT /orgs/{org}/issue-types/{issue_type_id}',
	'orgs/delete-issue-type': 'DELETE /orgs/{org}/issue-types/{issue_type_id}',
	'issues/list-for-org': 'GET /orgs/{org}/issues',
	'orgs/list-members': 'GET /orgs/{org}/members',
	'orgs/check-membership-for-user': 'GET /orgs/{org}/members/{username}',
	'orgs/remove-member': 'DELETE /orgs/{org}/members/{username}',
	'codespaces/get-codespaces-for-user-in-org': 'GET /orgs/{org}/members/{username}/codespaces',
	'codespaces/delete-from-organization': 'DELETE /orgs/{org}/members/{username}/codespaces/{codespace_name}',
	'codespaces/stop-in-organization': 'POST /orgs/{org}/members/{username}/codespaces/{codespace_name}/stop',
	'copilot/get-copilot-seat-details-for-user': 'GET /orgs/{org}/members/{username}/copilot',
	'orgs/get-membership-for-user': 'GET /orgs/{org}/memberships/{username}',
	'orgs/set-membership-for-user': 'PUT /orgs/{org}/memberships/{username}',
	'orgs/remove-membership-for-user': 'DELETE /orgs/{org}/memberships/{username}',
	'migrations/list-for-org': 'GET /orgs/{org}/migrations',
	'migrations/start-for-org': 'POST /orgs/{org}/migrations',
	'migrations/get-status-for-org': 'GET /orgs/{org}/migrations/{migration_id}',
	'migrations/download-archive-for-org': 'GET /orgs/{org}/migrations/{migration_id}/archive',
	'migrations/delete-archive-for-org': 'DELETE /orgs/{org}/migrations/{migration_id}/archive',
	'migrations/unlock-repo-for-org': 'DELETE /orgs/{org}/migrations/{migration_id}/repos/{repo_name}/lock',
	'migrations/list-repos-for-org': 'GET /orgs/{org}/migrations/{migration_id}/repositories',
	'orgs/list-org-roles': 'GET /orgs/{org}/organization-roles',
	'orgs/revoke-all-org-roles-team': 'DELETE /orgs/{org}/organization-roles/teams/{team_slug}',
	'orgs/assign-team-to-org-role': 'PUT /orgs/{org}/organization-roles/teams/{team_slug}/{role_id}',
	'orgs/revoke-org-role-team': 'DELETE /orgs/{org}/organization-roles/teams/{team_slug}/{role_id}',
	'orgs/revoke-all-org-roles-user': 'DELETE /orgs/{org}/organization-roles/users/{username}',
	'orgs/assign-user-to-org-role': 'PUT /orgs/{org}/organization-roles/users/{username}/{role_id}',
	'orgs/revoke-org-role-user': 'DELETE /orgs/{org}/organization-roles/users/{username}/{role_id}',
	'orgs/get-org-role': 'GET /orgs/{org}/organization-roles/{role_id}',
	'orgs/list-org-role-teams': 'GET /orgs/{org}/organization-roles/{role_id}/teams',
	'orgs/list-org-role-users': 'GET /orgs/{org}/organization-roles/{role_id}/users',
	'orgs/list-outside-collaborators': 'GET /orgs/{org}/outside_collaborators',
	'orgs/convert-member-to-outside-collaborator': 'PUT /orgs/{org}/outside_collaborators/{username}',
	'orgs/remove-outside-collaborator': 'DELETE /orgs/{org}/outside_collaborators/{username}',
	'packages/list-packages-for-organization': 'GET /orgs/{org}/packages',
	'packages/get-package-for-organization': 'GET /orgs/{org}/packages/{package_type}/{package_name}',
	'packages/delete-package-for-org': 'DELETE /orgs/{org}/packages/{package_type}/{package_name}',
	'packages/restore-package-for-org': 'POST /orgs/{org}/packages/{package_type}/{package_name}/restore',
	'packages/get-all-package-versions-for-package-owned-by-org':
		'GET /orgs/{org}/packages/{package_type}/{package_name}/versions',
	'packages/get-package-version-for-organization':
		'GET /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}',
	'packages/delete-package-version-for-org':
		'DELETE /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}',
	'packages/restore-package-version-for-org':
		'POST /orgs/{org}/packages/{package_type}/{package_name}/versions/{package_version_id}/restore',
	'orgs/list-pat-grant-requests': 'GET /orgs/{org}/personal-access-token-requests',
	'orgs/review-pat-grant-requests-in-bulk': 'POST /orgs/{org}/personal-access-token-requests',
	'orgs/review-pat-grant-request': 'POST /orgs/{org}/personal-access-token-requests/{pat_request_id}',
	'orgs/list-pat-grant-request-repositories':
		'GET /orgs/{org}/personal-access-token-requests/{pat_request_id}/repositories',
	'orgs/list-pat-grants': 'GET /orgs/{org}/personal-access-tokens',
	'orgs/update-pat-accesses': 'POST /orgs/{org}/personal-access-tokens',
	'orgs/update-pat-access': 'POST /orgs/{org}/personal-access-tokens/{pat_id}',
	'orgs/list-pat-grant-repositories': 'GET /orgs/{org}/personal-access-tokens/{pat_id}/repositories',
	'private-registries/list-org-private-registries': 'GET /orgs/{org}/private-registries',
	'private-registries/create-org-private-registry': 'POST /orgs/{org}/private-registries',
	'private-registries/get-org-public-key': 'GET /orgs/{org}/private-registries/public-key',
	'private-registries/get-org-private-registry': 'GET /orgs/{org}/private-registries/{secret_name}',
	'private-registries/update-org-private-registry': 'PATCH /orgs/{org}/private-registries/{secret_name}',
	'private-registries/delete-org-private-registry': 'DELETE /orgs/{org}/private-registries/{secret_name}',
	'projects/list-for-org': 'GET /orgs/{org}/projectsV2',
	'projects/get-for-org': 'GET /orgs/{org}/projectsV2/{project_number}',
	'projects/create-draft-item-for-org': 'POST /orgs/{org}/projectsV2/{project_number}/drafts',
	'projects/list-fields-for-org': 'GET /orgs/{org}/projectsV2/{project_number}/fields',
	'projects/add-field-for-org': 'POST /orgs/{org}/projectsV2/{project_number}/fields',
	'projects/get-field-for-org': 'GET /orgs/{org}/projectsV2/{project_number}/fields/{field_id}',
	'projects/list-items-for-org': 'GET /orgs/{org}/projectsV2/{project_number}/items',
	'projects/add-item-for-org': 'POST /orgs/{org}/projectsV2/{project_number}/items',
	'projects/get-org-item': 'GET /orgs/{org}/projectsV2/{project_number}/items/{item_id}',
	'projects/update-item-for-org': 'PATCH /orgs/{org}/projectsV2/{project_number}/items/{item_id}',
	'projects/delete-item-for-org': 'DELETE /orgs/{org}/projectsV2/{project_number}/items/{item_id}',
	'projects/create-view-for-org': 'POST /orgs/{org}/projectsV2/{project_number}/views',
	'projects/list-view-items-for-org': 'GET /orgs/{org}/projectsV2/{project_number}/views/{view_number}/items',
	'orgs/external-properties-for-repos-get-organization-app-installations':
		'GET /orgs/{org}/properties/installations',
	'orgs/external-properties-for-repos-register-organization-app-installation':
		'POST /orgs/{org}/properties/installations',
	'orgs/external-properties-for-repos-get-organization-definitions':
		'GET /orgs/{org}/properties/installations/schema',
	'orgs/external-properties-for-repos-create-or-update-organization-values':
		'PATCH /orgs/{org}/properties/installations/values',
	'orgs/external-properties-for-repos-create-or-update-values-for-organization-property':
		'PATCH /orgs/{org}/properties/installations/values/{property_name}',
	'orgs/external-properties-for-repos-delete-organization-values':
		'DELETE /orgs/{org}/properties/installations/values/{property_name}',
	'orgs/custom-properties-for-repos-get-organization-definitions': 'GET /orgs/{org}/properties/schema',
	'orgs/custom-properties-for-repos-create-or-update-organization-definitions':
		'PATCH /orgs/{org}/properties/schema',
	'orgs/custom-properties-for-repos-get-organization-definition':
		'GET /orgs/{org}/properties/schema/{custom_property_name}',
	'orgs/custom-properties-for-repos-create-or-update-organization-definition':
		'PUT /orgs/{org}/properties/schema/{custom_property_name}',
	'orgs/custom-properties-for-repos-delete-organization-definition':
		'DELETE /orgs/{org}/properties/schema/{custom_property_name}',
	'orgs/custom-properties-for-repos-get-organization-values': 'GET /orgs/{org}/properties/values',
	'orgs/custom-properties-for-repos-create-or-update-organization-values':
		'PATCH /orgs/{org}/properties/values',
	'orgs/list-public-members': 'GET /orgs/{org}/public_members',
	'orgs/check-public-membership-for-user': 'GET /orgs/{org}/public_members/{username}',
	'orgs/set-public-membership-for-authenticated-user': 'PUT /orgs/{org}/public_members/{username}',
	'orgs/remove-public-membership-for-authenticated-user': 'DELETE /orgs/{org}/public_members/{username}',
	'repos/list-for-org': 'GET /orgs/{org}/repos',
	'repos/create-in-org': 'POST /orgs/{org}/repos',
	'repos/get-org-rulesets': 'GET /orgs/{org}/rulesets',
	'repos/create-org-ruleset': 'POST /orgs/{org}/rulesets',
	'repos/get-org-rule-suites': 'GET /orgs/{org}/rulesets/rule-suites',
	'repos/get-org-rule-suite': 'GET /orgs/{org}/rulesets/rule-suites/{rule_suite_id}',
	'repos/get-org-ruleset': 'GET /orgs/{org}/rulesets/{ruleset_id}',
	'repos/update-org-ruleset': 'PUT /orgs/{org}/rulesets/{ruleset_id}',
	'repos/delete-org-ruleset': 'DELETE /orgs/{org}/rulesets/{ruleset_id}',
	'orgs/get-org-ruleset-history': 'GET /orgs/{org}/rulesets/{ruleset_id}/history',
	'orgs/get-org-ruleset-version': 'GET /orgs/{org}/rulesets/{ruleset_id}/history/{version_id}',
	'secret-scanning/list-alerts-for-org': 'GET /orgs/{org}/secret-scanning/alerts',
	'secret-scanning/list-org-custom-patterns': 'GET /orgs/{org}/secret-scanning/custom-patterns',
	'secret-scanning/bulk-create-org-custom-patterns': 'POST /orgs/{org}/secret-scanning/custom-patterns',
	'secret-scanning/bulk-delete-org-custom-patterns': 'DELETE /orgs/{org}/secret-scanning/custom-patterns',
	'secret-scanning/bulk-dry-run-org-custom-patterns':
		'POST /orgs/{org}/secret-scanning/custom-patterns/dry-runs',
	'secret-scanning/get-bulk-dry-run-org-custom-patterns':
		'GET /orgs/{org}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}',
	'secret-scanning/cancel-bulk-dry-run-org-custom-patterns':
		'DELETE /orgs/{org}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}',
	'secret-scanning/update-org-custom-pattern':
		'PATCH /orgs/{org}/secret-scanning/custom-patterns/{pattern_id}',
	'secret-scanning/list-org-pattern-configs': 'GET /orgs/{org}/secret-scanning/pattern-configurations',
	'secret-scanning/update-org-pattern-configs': 'PATCH /orgs/{org}/secret-scanning/pattern-configurations',
	'security-advisories/list-org-repository-advisories': 'GET /orgs/{org}/security-advisories',
	'orgs/list-security-manager-teams': 'GET /orgs/{org}/security-managers',
	'orgs/add-security-manager-team': 'PUT /orgs/{org}/security-managers/teams/{team_slug}',
	'orgs/remove-security-manager-team': 'DELETE /orgs/{org}/security-managers/teams/{team_slug}',
	'orgs/get-immutable-releases-settings': 'GET /orgs/{org}/settings/immutable-releases',
	'orgs/set-immutable-releases-settings': 'PUT /orgs/{org}/settings/immutable-releases',
	'orgs/get-immutable-releases-settings-repositories':
		'GET /orgs/{org}/settings/immutable-releases/repositories',
	'orgs/set-immutable-releases-settings-repositories':
		'PUT /orgs/{org}/settings/immutable-releases/repositories',
	'orgs/enable-selected-repository-immutable-releases-organization':
		'PUT /orgs/{org}/settings/immutable-releases/repositories/{repository_id}',
	'orgs/disable-selected-repository-immutable-releases-organization':
		'DELETE /orgs/{org}/settings/immutable-releases/repositories/{repository_id}',
	'hosted-compute/list-network-configurations-for-org': 'GET /orgs/{org}/settings/network-configurations',
	'hosted-compute/create-network-configuration-for-org': 'POST /orgs/{org}/settings/network-configurations',
	'hosted-compute/get-network-configuration-for-org':
		'GET /orgs/{org}/settings/network-configurations/{network_configuration_id}',
	'hosted-compute/update-network-configuration-for-org':
		'PATCH /orgs/{org}/settings/network-configurations/{network_configuration_id}',
	'hosted-compute/delete-network-configuration-from-org':
		'DELETE /orgs/{org}/settings/network-configurations/{network_configuration_id}',
	'hosted-compute/get-network-settings-for-org':
		'GET /orgs/{org}/settings/network-settings/{network_settings_id}',
	'teams/list': 'GET /orgs/{org}/teams',
	'teams/create': 'POST /orgs/{org}/teams',
	'teams/get-by-name': 'GET /orgs/{org}/teams/{team_slug}',
	'teams/update-in-org': 'PATCH /orgs/{org}/teams/{team_slug}',
	'teams/delete-in-org': 'DELETE /orgs/{org}/teams/{team_slug}',
	'copilot/get-copilot-team-customizations': 'GET /orgs/{org}/teams/{team_slug}/copilot/customizations',
	'copilot/set-copilot-team-customizations': 'PUT /orgs/{org}/teams/{team_slug}/copilot/customizations',
	'copilot/delete-copilot-team-customizations': 'DELETE /orgs/{org}/teams/{team_slug}/copilot/customizations',
	'teams/list-pending-invitations-in-org': 'GET /orgs/{org}/teams/{team_slug}/invitations',
	'teams/list-members-in-org': 'GET /orgs/{org}/teams/{team_slug}/members',
	'teams/get-membership-for-user-in-org': 'GET /orgs/{org}/teams/{team_slug}/memberships/{username}',
	'teams/add-or-update-membership-for-user-in-org':
		'PUT /orgs/{org}/teams/{team_slug}/memberships/{username}',
	'teams/remove-membership-for-user-in-org': 'DELETE /orgs/{org}/teams/{team_slug}/memberships/{username}',
	'teams/list-repos-in-org': 'GET /orgs/{org}/teams/{team_slug}/repos',
	'teams/check-permissions-for-repo-in-org': 'GET /orgs/{org}/teams/{team_slug}/repos/{owner}/{repo}',
	'teams/add-or-update-repo-permissions-in-org': 'PUT /orgs/{org}/teams/{team_slug}/repos/{owner}/{repo}',
	'teams/remove-repo-in-org': 'DELETE /orgs/{org}/teams/{team_slug}/repos/{owner}/{repo}',
	'teams/list-child-in-org': 'GET /orgs/{org}/teams/{team_slug}/teams',
	'orgs/enable-or-disable-security-product-on-all-org-repos':
		'POST /orgs/{org}/{security_product}/{enablement}',
	'rate-limit/get': 'GET /rate_limit',
	'repos/get': 'GET /repos/{owner}/{repo}',
	'repos/update': 'PATCH /repos/{owner}/{repo}',
	'repos/delete': 'DELETE /repos/{owner}/{repo}',
	'actions/list-artifacts-for-repo': 'GET /repos/{owner}/{repo}/actions/artifacts',
	'actions/get-artifact': 'GET /repos/{owner}/{repo}/actions/artifacts/{artifact_id}',
	'actions/delete-artifact': 'DELETE /repos/{owner}/{repo}/actions/artifacts/{artifact_id}',
	'actions/download-artifact': 'GET /repos/{owner}/{repo}/actions/artifacts/{artifact_id}/{archive_format}',
	'actions/get-actions-cache-retention-limit-for-repository':
		'GET /repos/{owner}/{repo}/actions/cache/retention-limit',
	'actions/set-actions-cache-retention-limit-for-repository':
		'PUT /repos/{owner}/{repo}/actions/cache/retention-limit',
	'actions/get-actions-cache-storage-limit-for-repository':
		'GET /repos/{owner}/{repo}/actions/cache/storage-limit',
	'actions/set-actions-cache-storage-limit-for-repository':
		'PUT /repos/{owner}/{repo}/actions/cache/storage-limit',
	'actions/get-actions-cache-usage': 'GET /repos/{owner}/{repo}/actions/cache/usage',
	'actions/get-actions-cache-list': 'GET /repos/{owner}/{repo}/actions/caches',
	'actions/delete-actions-cache-by-key': 'DELETE /repos/{owner}/{repo}/actions/caches',
	'actions/delete-actions-cache-by-id': 'DELETE /repos/{owner}/{repo}/actions/caches/{cache_id}',
	'actions/list-concurrency-groups-for-repository': 'GET /repos/{owner}/{repo}/actions/concurrency_groups',
	'actions/get-concurrency-group-for-repository':
		'GET /repos/{owner}/{repo}/actions/concurrency_groups/{concurrency_group_name}',
	'actions/get-job-for-workflow-run': 'GET /repos/{owner}/{repo}/actions/jobs/{job_id}',
	'actions/download-job-logs-for-workflow-run': 'GET /repos/{owner}/{repo}/actions/jobs/{job_id}/logs',
	'actions/re-run-job-for-workflow-run': 'POST /repos/{owner}/{repo}/actions/jobs/{job_id}/rerun',
	'actions/download-step-logs-for-workflow-run-job':
		'GET /repos/{owner}/{repo}/actions/jobs/{job_id}/steps/{step_number}/logs',
	'actions/get-custom-oidc-sub-claim-for-repo': 'GET /repos/{owner}/{repo}/actions/oidc/customization/sub',
	'actions/set-custom-oidc-sub-claim-for-repo': 'PUT /repos/{owner}/{repo}/actions/oidc/customization/sub',
	'actions/list-repo-organization-secrets': 'GET /repos/{owner}/{repo}/actions/organization-secrets',
	'actions/list-repo-organization-variables': 'GET /repos/{owner}/{repo}/actions/organization-variables',
	'actions/get-github-actions-permissions-repository': 'GET /repos/{owner}/{repo}/actions/permissions',
	'actions/set-github-actions-permissions-repository': 'PUT /repos/{owner}/{repo}/actions/permissions',
	'actions/get-workflow-access-to-repository': 'GET /repos/{owner}/{repo}/actions/permissions/access',
	'actions/set-workflow-access-to-repository': 'PUT /repos/{owner}/{repo}/actions/permissions/access',
	'actions/get-artifact-and-log-retention-settings-repository':
		'GET /repos/{owner}/{repo}/actions/permissions/artifact-and-log-retention',
	'actions/set-artifact-and-log-retention-settings-repository':
		'PUT /repos/{owner}/{repo}/actions/permissions/artifact-and-log-retention',
	'actions/get-fork-pr-contributor-approval-permissions-repository':
		'GET /repos/{owner}/{repo}/actions/permissions/fork-pr-contributor-approval',
	'actions/set-fork-pr-contributor-approval-permissions-repository':
		'PUT /repos/{owner}/{repo}/actions/permissions/fork-pr-contributor-approval',
	'actions/get-private-repo-fork-pr-workflows-settings-repository':
		'GET /repos/{owner}/{repo}/actions/permissions/fork-pr-workflows-private-repos',
	'actions/set-private-repo-fork-pr-workflows-settings-repository':
		'PUT /repos/{owner}/{repo}/actions/permissions/fork-pr-workflows-private-repos',
	'actions/get-allowed-actions-repository': 'GET /repos/{owner}/{repo}/actions/permissions/selected-actions',
	'actions/set-allowed-actions-repository': 'PUT /repos/{owner}/{repo}/actions/permissions/selected-actions',
	'actions/get-github-actions-default-workflow-permissions-repository':
		'GET /repos/{owner}/{repo}/actions/permissions/workflow',
	'actions/set-github-actions-default-workflow-permissions-repository':
		'PUT /repos/{owner}/{repo}/actions/permissions/workflow',
	'actions/get-repo-actions-policies': 'GET /repos/{owner}/{repo}/actions/policies',
	'actions/create-repo-actions-policy': 'POST /repos/{owner}/{repo}/actions/policies',
	'actions/get-repo-actions-policy': 'GET /repos/{owner}/{repo}/actions/policies/{policy_id}',
	'actions/update-repo-actions-policy': 'PUT /repos/{owner}/{repo}/actions/policies/{policy_id}',
	'actions/delete-repo-actions-policy': 'DELETE /repos/{owner}/{repo}/actions/policies/{policy_id}',
	'actions/list-self-hosted-runners-for-repo': 'GET /repos/{owner}/{repo}/actions/runners',
	'actions/get-runner-version-deprecation-for-repo':
		'GET /repos/{owner}/{repo}/actions/runners/deprecations/{version}',
	'actions/list-runner-applications-for-repo': 'GET /repos/{owner}/{repo}/actions/runners/downloads',
	'actions/generate-runner-jitconfig-for-repo':
		'POST /repos/{owner}/{repo}/actions/runners/generate-jitconfig',
	'actions/create-registration-token-for-repo':
		'POST /repos/{owner}/{repo}/actions/runners/registration-token',
	'actions/create-remove-token-for-repo': 'POST /repos/{owner}/{repo}/actions/runners/remove-token',
	'actions/get-self-hosted-runner-for-repo': 'GET /repos/{owner}/{repo}/actions/runners/{runner_id}',
	'actions/delete-self-hosted-runner-from-repo': 'DELETE /repos/{owner}/{repo}/actions/runners/{runner_id}',
	'actions/list-labels-for-self-hosted-runner-for-repo':
		'GET /repos/{owner}/{repo}/actions/runners/{runner_id}/labels',
	'actions/add-custom-labels-to-self-hosted-runner-for-repo':
		'POST /repos/{owner}/{repo}/actions/runners/{runner_id}/labels',
	'actions/set-custom-labels-for-self-hosted-runner-for-repo':
		'PUT /repos/{owner}/{repo}/actions/runners/{runner_id}/labels',
	'actions/remove-all-custom-labels-from-self-hosted-runner-for-repo':
		'DELETE /repos/{owner}/{repo}/actions/runners/{runner_id}/labels',
	'actions/remove-custom-label-from-self-hosted-runner-for-repo':
		'DELETE /repos/{owner}/{repo}/actions/runners/{runner_id}/labels/{name}',
	'actions/list-workflow-runs-for-repo': 'GET /repos/{owner}/{repo}/actions/runs',
	'actions/get-workflow-run': 'GET /repos/{owner}/{repo}/actions/runs/{run_id}',
	'actions/delete-workflow-run': 'DELETE /repos/{owner}/{repo}/actions/runs/{run_id}',
	'actions/get-reviews-for-run': 'GET /repos/{owner}/{repo}/actions/runs/{run_id}/approvals',
	'actions/approve-workflow-run': 'POST /repos/{owner}/{repo}/actions/runs/{run_id}/approve',
	'actions/list-workflow-run-artifacts': 'GET /repos/{owner}/{repo}/actions/runs/{run_id}/artifacts',
	'actions/get-workflow-run-attempt':
		'GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt_number}',
	'actions/list-jobs-for-workflow-run-attempt':
		'GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt_number}/jobs',
	'actions/download-workflow-run-attempt-logs':
		'GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt_number}/logs',
	'actions/cancel-workflow-run': 'POST /repos/{owner}/{repo}/actions/runs/{run_id}/cancel',
	'actions/list-concurrency-groups-for-workflow-run':
		'GET /repos/{owner}/{repo}/actions/runs/{run_id}/concurrency_groups',
	'actions/review-custom-gates-for-run':
		'POST /repos/{owner}/{repo}/actions/runs/{run_id}/deployment_protection_rule',
	'actions/force-cancel-workflow-run': 'POST /repos/{owner}/{repo}/actions/runs/{run_id}/force-cancel',
	'actions/list-jobs-for-workflow-run': 'GET /repos/{owner}/{repo}/actions/runs/{run_id}/jobs',
	'actions/download-workflow-run-logs': 'GET /repos/{owner}/{repo}/actions/runs/{run_id}/logs',
	'actions/delete-workflow-run-logs': 'DELETE /repos/{owner}/{repo}/actions/runs/{run_id}/logs',
	'actions/get-pending-deployments-for-run':
		'GET /repos/{owner}/{repo}/actions/runs/{run_id}/pending_deployments',
	'actions/review-pending-deployments-for-run':
		'POST /repos/{owner}/{repo}/actions/runs/{run_id}/pending_deployments',
	'actions/re-run-workflow': 'POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun',
	'actions/re-run-workflow-failed-jobs': 'POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs',
	'actions/get-workflow-run-usage': 'GET /repos/{owner}/{repo}/actions/runs/{run_id}/timing',
	'actions/list-repo-secrets': 'GET /repos/{owner}/{repo}/actions/secrets',
	'actions/get-repo-public-key': 'GET /repos/{owner}/{repo}/actions/secrets/public-key',
	'actions/get-repo-secret': 'GET /repos/{owner}/{repo}/actions/secrets/{secret_name}',
	'actions/create-or-update-repo-secret': 'PUT /repos/{owner}/{repo}/actions/secrets/{secret_name}',
	'actions/delete-repo-secret': 'DELETE /repos/{owner}/{repo}/actions/secrets/{secret_name}',
	'actions/list-repo-variables': 'GET /repos/{owner}/{repo}/actions/variables',
	'actions/create-repo-variable': 'POST /repos/{owner}/{repo}/actions/variables',
	'actions/get-repo-variable': 'GET /repos/{owner}/{repo}/actions/variables/{name}',
	'actions/update-repo-variable': 'PATCH /repos/{owner}/{repo}/actions/variables/{name}',
	'actions/delete-repo-variable': 'DELETE /repos/{owner}/{repo}/actions/variables/{name}',
	'actions/list-repo-workflows': 'GET /repos/{owner}/{repo}/actions/workflows',
	'actions/get-workflow': 'GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}',
	'actions/disable-workflow': 'PUT /repos/{owner}/{repo}/actions/workflows/{workflow_id}/disable',
	'actions/create-workflow-dispatch': 'POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches',
	'actions/enable-workflow': 'PUT /repos/{owner}/{repo}/actions/workflows/{workflow_id}/enable',
	'actions/list-workflow-runs': 'GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}/runs',
	'actions/get-workflow-usage': 'GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}/timing',
	'repos/list-activities': 'GET /repos/{owner}/{repo}/activity',
	'agents/list-repo-organization-secrets': 'GET /repos/{owner}/{repo}/agents/organization-secrets',
	'agents/list-repo-organization-variables': 'GET /repos/{owner}/{repo}/agents/organization-variables',
	'agents/list-repo-secrets': 'GET /repos/{owner}/{repo}/agents/secrets',
	'agents/get-repo-public-key': 'GET /repos/{owner}/{repo}/agents/secrets/public-key',
	'agents/get-repo-secret': 'GET /repos/{owner}/{repo}/agents/secrets/{secret_name}',
	'agents/create-or-update-repo-secret': 'PUT /repos/{owner}/{repo}/agents/secrets/{secret_name}',
	'agents/delete-repo-secret': 'DELETE /repos/{owner}/{repo}/agents/secrets/{secret_name}',
	'agents/list-repo-variables': 'GET /repos/{owner}/{repo}/agents/variables',
	'agents/create-repo-variable': 'POST /repos/{owner}/{repo}/agents/variables',
	'agents/get-repo-variable': 'GET /repos/{owner}/{repo}/agents/variables/{name}',
	'agents/update-repo-variable': 'PATCH /repos/{owner}/{repo}/agents/variables/{name}',
	'agents/delete-repo-variable': 'DELETE /repos/{owner}/{repo}/agents/variables/{name}',
	'issues/list-assignees': 'GET /repos/{owner}/{repo}/assignees',
	'issues/check-user-can-be-assigned': 'GET /repos/{owner}/{repo}/assignees/{assignee}',
	'repos/create-attestation': 'POST /repos/{owner}/{repo}/attestations',
	'repos/list-attestations': 'GET /repos/{owner}/{repo}/attestations/{subject_digest}',
	'repos/list-autolinks': 'GET /repos/{owner}/{repo}/autolinks',
	'repos/create-autolink': 'POST /repos/{owner}/{repo}/autolinks',
	'repos/get-autolink': 'GET /repos/{owner}/{repo}/autolinks/{autolink_id}',
	'repos/delete-autolink': 'DELETE /repos/{owner}/{repo}/autolinks/{autolink_id}',
	'repos/check-automated-security-fixes': 'GET /repos/{owner}/{repo}/automated-security-fixes',
	'repos/enable-automated-security-fixes': 'PUT /repos/{owner}/{repo}/automated-security-fixes',
	'repos/disable-automated-security-fixes': 'DELETE /repos/{owner}/{repo}/automated-security-fixes',
	'repos/list-branches': 'GET /repos/{owner}/{repo}/branches',
	'repos/get-branch': 'GET /repos/{owner}/{repo}/branches/{branch}',
	'repos/get-branch-protection': 'GET /repos/{owner}/{repo}/branches/{branch}/protection',
	'repos/update-branch-protection': 'PUT /repos/{owner}/{repo}/branches/{branch}/protection',
	'repos/delete-branch-protection': 'DELETE /repos/{owner}/{repo}/branches/{branch}/protection',
	'repos/get-admin-branch-protection':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/enforce_admins',
	'repos/set-admin-branch-protection':
		'POST /repos/{owner}/{repo}/branches/{branch}/protection/enforce_admins',
	'repos/delete-admin-branch-protection':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/enforce_admins',
	'repos/get-pull-request-review-protection':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/required_pull_request_reviews',
	'repos/update-pull-request-review-protection':
		'PATCH /repos/{owner}/{repo}/branches/{branch}/protection/required_pull_request_reviews',
	'repos/delete-pull-request-review-protection':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/required_pull_request_reviews',
	'repos/get-commit-signature-protection':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/required_signatures',
	'repos/create-commit-signature-protection':
		'POST /repos/{owner}/{repo}/branches/{branch}/protection/required_signatures',
	'repos/delete-commit-signature-protection':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/required_signatures',
	'repos/get-status-checks-protection':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks',
	'repos/update-status-check-protection':
		'PATCH /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks',
	'repos/remove-status-check-protection':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks',
	'repos/get-all-status-check-contexts':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks/contexts',
	'repos/add-status-check-contexts':
		'POST /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks/contexts',
	'repos/set-status-check-contexts':
		'PUT /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks/contexts',
	'repos/remove-status-check-contexts':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks/contexts',
	'repos/get-access-restrictions': 'GET /repos/{owner}/{repo}/branches/{branch}/protection/restrictions',
	'repos/delete-access-restrictions':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/restrictions',
	'repos/get-apps-with-access-to-protected-branch':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/apps',
	'repos/add-app-access-restrictions':
		'POST /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/apps',
	'repos/set-app-access-restrictions':
		'PUT /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/apps',
	'repos/remove-app-access-restrictions':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/apps',
	'repos/get-teams-with-access-to-protected-branch':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/teams',
	'repos/add-team-access-restrictions':
		'POST /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/teams',
	'repos/set-team-access-restrictions':
		'PUT /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/teams',
	'repos/remove-team-access-restrictions':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/teams',
	'repos/get-users-with-access-to-protected-branch':
		'GET /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/users',
	'repos/add-user-access-restrictions':
		'POST /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/users',
	'repos/set-user-access-restrictions':
		'PUT /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/users',
	'repos/remove-user-access-restrictions':
		'DELETE /repos/{owner}/{repo}/branches/{branch}/protection/restrictions/users',
	'repos/rename-branch': 'POST /repos/{owner}/{repo}/branches/{branch}/rename',
	'checks/create': 'POST /repos/{owner}/{repo}/check-runs',
	'checks/get': 'GET /repos/{owner}/{repo}/check-runs/{check_run_id}',
	'checks/update': 'PATCH /repos/{owner}/{repo}/check-runs/{check_run_id}',
	'checks/list-annotations': 'GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations',
	'checks/rerequest-run': 'POST /repos/{owner}/{repo}/check-runs/{check_run_id}/rerequest',
	'checks/create-suite': 'POST /repos/{owner}/{repo}/check-suites',
	'checks/set-suites-preferences': 'PATCH /repos/{owner}/{repo}/check-suites/preferences',
	'checks/get-suite': 'GET /repos/{owner}/{repo}/check-suites/{check_suite_id}',
	'checks/list-for-suite': 'GET /repos/{owner}/{repo}/check-suites/{check_suite_id}/check-runs',
	'checks/rerequest-suite': 'POST /repos/{owner}/{repo}/check-suites/{check_suite_id}/rerequest',
	'code-quality/list-findings-for-repo': 'GET /repos/{owner}/{repo}/code-quality/findings',
	'code-quality/get-finding': 'GET /repos/{owner}/{repo}/code-quality/findings/{finding_number}',
	'code-quality/get-setup': 'GET /repos/{owner}/{repo}/code-quality/setup',
	'code-quality/update-setup': 'PATCH /repos/{owner}/{repo}/code-quality/setup',
	'code-scanning/get-ai-scan-enablement': 'GET /repos/{owner}/{repo}/code-scanning/ai-scan',
	'code-scanning/update-ai-scan-enablement': 'PATCH /repos/{owner}/{repo}/code-scanning/ai-scan',
	'code-scanning/list-alerts-for-repo': 'GET /repos/{owner}/{repo}/code-scanning/alerts',
	'code-scanning/get-alert': 'GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}',
	'code-scanning/update-alert': 'PATCH /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}',
	'code-scanning/get-autofix': 'GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/autofix',
	'code-scanning/create-autofix': 'POST /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/autofix',
	'code-scanning/commit-autofix':
		'POST /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/autofix/commits',
	'code-scanning/list-alert-instances':
		'GET /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}/instances',
	'code-scanning/list-recent-analyses': 'GET /repos/{owner}/{repo}/code-scanning/analyses',
	'code-scanning/get-analysis': 'GET /repos/{owner}/{repo}/code-scanning/analyses/{analysis_id}',
	'code-scanning/delete-analysis': 'DELETE /repos/{owner}/{repo}/code-scanning/analyses/{analysis_id}',
	'code-scanning/list-codeql-databases': 'GET /repos/{owner}/{repo}/code-scanning/codeql/databases',
	'code-scanning/get-codeql-database': 'GET /repos/{owner}/{repo}/code-scanning/codeql/databases/{language}',
	'code-scanning/delete-codeql-database':
		'DELETE /repos/{owner}/{repo}/code-scanning/codeql/databases/{language}',
	'code-scanning/create-variant-analysis': 'POST /repos/{owner}/{repo}/code-scanning/codeql/variant-analyses',
	'code-scanning/get-variant-analysis':
		'GET /repos/{owner}/{repo}/code-scanning/codeql/variant-analyses/{codeql_variant_analysis_id}',
	'code-scanning/get-variant-analysis-repo-task':
		'GET /repos/{owner}/{repo}/code-scanning/codeql/variant-analyses/{codeql_variant_analysis_id}/repos/{repo_owner}/{repo_name}',
	'code-scanning/get-default-setup': 'GET /repos/{owner}/{repo}/code-scanning/default-setup',
	'code-scanning/update-default-setup': 'PATCH /repos/{owner}/{repo}/code-scanning/default-setup',
	'code-scanning/upload-sarif': 'POST /repos/{owner}/{repo}/code-scanning/sarifs',
	'code-scanning/get-sarif': 'GET /repos/{owner}/{repo}/code-scanning/sarifs/{sarif_id}',
	'code-security/get-configuration-for-repository': 'GET /repos/{owner}/{repo}/code-security-configuration',
	'repos/codeowners-errors': 'GET /repos/{owner}/{repo}/codeowners/errors',
	'codespaces/list-in-repository-for-authenticated-user': 'GET /repos/{owner}/{repo}/codespaces',
	'codespaces/create-with-repo-for-authenticated-user': 'POST /repos/{owner}/{repo}/codespaces',
	'codespaces/list-devcontainers-in-repository-for-authenticated-user':
		'GET /repos/{owner}/{repo}/codespaces/devcontainers',
	'codespaces/repo-machines-for-authenticated-user': 'GET /repos/{owner}/{repo}/codespaces/machines',
	'codespaces/pre-flight-with-repo-for-authenticated-user': 'GET /repos/{owner}/{repo}/codespaces/new',
	'codespaces/check-permissions-for-devcontainer': 'GET /repos/{owner}/{repo}/codespaces/permissions_check',
	'codespaces/list-repo-secrets': 'GET /repos/{owner}/{repo}/codespaces/secrets',
	'codespaces/get-repo-public-key': 'GET /repos/{owner}/{repo}/codespaces/secrets/public-key',
	'codespaces/get-repo-secret': 'GET /repos/{owner}/{repo}/codespaces/secrets/{secret_name}',
	'codespaces/create-or-update-repo-secret': 'PUT /repos/{owner}/{repo}/codespaces/secrets/{secret_name}',
	'codespaces/delete-repo-secret': 'DELETE /repos/{owner}/{repo}/codespaces/secrets/{secret_name}',
	'repos/list-collaborators': 'GET /repos/{owner}/{repo}/collaborators',
	'repos/check-collaborator': 'GET /repos/{owner}/{repo}/collaborators/{username}',
	'repos/add-collaborator': 'PUT /repos/{owner}/{repo}/collaborators/{username}',
	'repos/remove-collaborator': 'DELETE /repos/{owner}/{repo}/collaborators/{username}',
	'repos/get-collaborator-permission-level': 'GET /repos/{owner}/{repo}/collaborators/{username}/permission',
	'repos/list-commit-comments-for-repo': 'GET /repos/{owner}/{repo}/comments',
	'repos/get-commit-comment': 'GET /repos/{owner}/{repo}/comments/{comment_id}',
	'repos/update-commit-comment': 'PATCH /repos/{owner}/{repo}/comments/{comment_id}',
	'repos/delete-commit-comment': 'DELETE /repos/{owner}/{repo}/comments/{comment_id}',
	'reactions/list-for-commit-comment': 'GET /repos/{owner}/{repo}/comments/{comment_id}/reactions',
	'reactions/create-for-commit-comment': 'POST /repos/{owner}/{repo}/comments/{comment_id}/reactions',
	'reactions/delete-for-commit-comment':
		'DELETE /repos/{owner}/{repo}/comments/{comment_id}/reactions/{reaction_id}',
	'repos/list-commits': 'GET /repos/{owner}/{repo}/commits',
	'repos/list-branches-for-head-commit': 'GET /repos/{owner}/{repo}/commits/{commit_sha}/branches-where-head',
	'repos/list-comments-for-commit': 'GET /repos/{owner}/{repo}/commits/{commit_sha}/comments',
	'repos/create-commit-comment': 'POST /repos/{owner}/{repo}/commits/{commit_sha}/comments',
	'repos/list-pull-requests-associated-with-commit': 'GET /repos/{owner}/{repo}/commits/{commit_sha}/pulls',
	'repos/get-commit': 'GET /repos/{owner}/{repo}/commits/{ref}',
	'checks/list-for-ref': 'GET /repos/{owner}/{repo}/commits/{ref}/check-runs',
	'checks/list-suites-for-ref': 'GET /repos/{owner}/{repo}/commits/{ref}/check-suites',
	'repos/get-combined-status-for-ref': 'GET /repos/{owner}/{repo}/commits/{ref}/status',
	'repos/list-commit-statuses-for-ref': 'GET /repos/{owner}/{repo}/commits/{ref}/statuses',
	'repos/get-community-profile-metrics': 'GET /repos/{owner}/{repo}/community/profile',
	'repos/compare-commits': 'GET /repos/{owner}/{repo}/compare/{basehead}',
	'repos/get-content': 'GET /repos/{owner}/{repo}/contents/{path}',
	'repos/create-or-update-file-contents': 'PUT /repos/{owner}/{repo}/contents/{path}',
	'repos/delete-file': 'DELETE /repos/{owner}/{repo}/contents/{path}',
	'repos/list-contributors': 'GET /repos/{owner}/{repo}/contributors',
	'copilot/get-copilot-cloud-agent-configuration':
		'GET /repos/{owner}/{repo}/copilot/cloud-agent/configuration',
	'copilot/get-repository-code-review-settings': 'GET /repos/{owner}/{repo}/copilot/code-review/settings',
	'copilot/update-repository-code-review-settings':
		'PATCH /repos/{owner}/{repo}/copilot/code-review/settings',
	'dependabot/list-alerts-for-repo': 'GET /repos/{owner}/{repo}/dependabot/alerts',
	'dependabot/get-alert': 'GET /repos/{owner}/{repo}/dependabot/alerts/{alert_number}',
	'dependabot/update-alert': 'PATCH /repos/{owner}/{repo}/dependabot/alerts/{alert_number}',
	'dependabot/get-repository-runner-settings': 'GET /repos/{owner}/{repo}/dependabot/runner-settings',
	'dependabot/set-repository-runner-settings': 'PUT /repos/{owner}/{repo}/dependabot/runner-settings',
	'dependabot/list-repo-secrets': 'GET /repos/{owner}/{repo}/dependabot/secrets',
	'dependabot/get-repo-public-key': 'GET /repos/{owner}/{repo}/dependabot/secrets/public-key',
	'dependabot/get-repo-secret': 'GET /repos/{owner}/{repo}/dependabot/secrets/{secret_name}',
	'dependabot/create-or-update-repo-secret': 'PUT /repos/{owner}/{repo}/dependabot/secrets/{secret_name}',
	'dependabot/delete-repo-secret': 'DELETE /repos/{owner}/{repo}/dependabot/secrets/{secret_name}',
	'dependency-graph/diff-range': 'GET /repos/{owner}/{repo}/dependency-graph/compare/{basehead}',
	'dependency-graph/export-sbom': 'GET /repos/{owner}/{repo}/dependency-graph/sbom',
	'dependency-graph/fetch-sbom-report':
		'GET /repos/{owner}/{repo}/dependency-graph/sbom/fetch-report/{sbom_uuid}',
	'dependency-graph/generate-sbom-report': 'GET /repos/{owner}/{repo}/dependency-graph/sbom/generate-report',
	'dependency-graph/create-repository-snapshot': 'POST /repos/{owner}/{repo}/dependency-graph/snapshots',
	'repos/list-deployments': 'GET /repos/{owner}/{repo}/deployments',
	'repos/create-deployment': 'POST /repos/{owner}/{repo}/deployments',
	'repos/get-deployment': 'GET /repos/{owner}/{repo}/deployments/{deployment_id}',
	'repos/delete-deployment': 'DELETE /repos/{owner}/{repo}/deployments/{deployment_id}',
	'repos/list-deployment-statuses': 'GET /repos/{owner}/{repo}/deployments/{deployment_id}/statuses',
	'repos/create-deployment-status': 'POST /repos/{owner}/{repo}/deployments/{deployment_id}/statuses',
	'repos/get-deployment-status': 'GET /repos/{owner}/{repo}/deployments/{deployment_id}/statuses/{status_id}',
	'repos/create-dispatch-event': 'POST /repos/{owner}/{repo}/dispatches',
	'repos/get-all-environments': 'GET /repos/{owner}/{repo}/environments',
	'repos/get-environment': 'GET /repos/{owner}/{repo}/environments/{environment_name}',
	'repos/create-or-update-environment': 'PUT /repos/{owner}/{repo}/environments/{environment_name}',
	'repos/delete-an-environment': 'DELETE /repos/{owner}/{repo}/environments/{environment_name}',
	'repos/list-deployment-branch-policies':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies',
	'repos/create-deployment-branch-policy':
		'POST /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies',
	'repos/get-deployment-branch-policy':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies/{branch_policy_id}',
	'repos/update-deployment-branch-policy':
		'PUT /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies/{branch_policy_id}',
	'repos/delete-deployment-branch-policy':
		'DELETE /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies/{branch_policy_id}',
	'repos/get-all-deployment-protection-rules':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/deployment_protection_rules',
	'repos/create-deployment-protection-rule':
		'POST /repos/{owner}/{repo}/environments/{environment_name}/deployment_protection_rules',
	'repos/list-custom-deployment-rule-integrations':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/deployment_protection_rules/apps',
	'repos/get-custom-deployment-protection-rule':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/deployment_protection_rules/{protection_rule_id}',
	'repos/disable-deployment-protection-rule':
		'DELETE /repos/{owner}/{repo}/environments/{environment_name}/deployment_protection_rules/{protection_rule_id}',
	'actions/list-environment-secrets': 'GET /repos/{owner}/{repo}/environments/{environment_name}/secrets',
	'actions/get-environment-public-key':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/public-key',
	'actions/get-environment-secret':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}',
	'actions/create-or-update-environment-secret':
		'PUT /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}',
	'actions/delete-environment-secret':
		'DELETE /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}',
	'actions/list-environment-variables': 'GET /repos/{owner}/{repo}/environments/{environment_name}/variables',
	'actions/create-environment-variable':
		'POST /repos/{owner}/{repo}/environments/{environment_name}/variables',
	'actions/get-environment-variable':
		'GET /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}',
	'actions/update-environment-variable':
		'PATCH /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}',
	'actions/delete-environment-variable':
		'DELETE /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}',
	'activity/list-repo-events': 'GET /repos/{owner}/{repo}/events',
	'repos/list-forks': 'GET /repos/{owner}/{repo}/forks',
	'repos/create-fork': 'POST /repos/{owner}/{repo}/forks',
	'git/create-blob': 'POST /repos/{owner}/{repo}/git/blobs',
	'git/get-blob': 'GET /repos/{owner}/{repo}/git/blobs/{file_sha}',
	'git/create-commit': 'POST /repos/{owner}/{repo}/git/commits',
	'git/get-commit': 'GET /repos/{owner}/{repo}/git/commits/{commit_sha}',
	'git/list-matching-refs': 'GET /repos/{owner}/{repo}/git/matching-refs/{ref}',
	'git/get-ref': 'GET /repos/{owner}/{repo}/git/ref/{ref}',
	'git/create-ref': 'POST /repos/{owner}/{repo}/git/refs',
	'git/update-ref': 'PATCH /repos/{owner}/{repo}/git/refs/{ref}',
	'git/delete-ref': 'DELETE /repos/{owner}/{repo}/git/refs/{ref}',
	'git/create-tag': 'POST /repos/{owner}/{repo}/git/tags',
	'git/get-tag': 'GET /repos/{owner}/{repo}/git/tags/{tag_sha}',
	'git/create-tree': 'POST /repos/{owner}/{repo}/git/trees',
	'git/get-tree': 'GET /repos/{owner}/{repo}/git/trees/{tree_sha}',
	'repos/get-hash-algorithm': 'GET /repos/{owner}/{repo}/hash-algorithm',
	'repos/list-webhooks': 'GET /repos/{owner}/{repo}/hooks',
	'repos/create-webhook': 'POST /repos/{owner}/{repo}/hooks',
	'repos/get-webhook': 'GET /repos/{owner}/{repo}/hooks/{hook_id}',
	'repos/update-webhook': 'PATCH /repos/{owner}/{repo}/hooks/{hook_id}',
	'repos/delete-webhook': 'DELETE /repos/{owner}/{repo}/hooks/{hook_id}',
	'repos/get-webhook-config-for-repo': 'GET /repos/{owner}/{repo}/hooks/{hook_id}/config',
	'repos/update-webhook-config-for-repo': 'PATCH /repos/{owner}/{repo}/hooks/{hook_id}/config',
	'repos/list-webhook-deliveries': 'GET /repos/{owner}/{repo}/hooks/{hook_id}/deliveries',
	'repos/get-webhook-delivery': 'GET /repos/{owner}/{repo}/hooks/{hook_id}/deliveries/{delivery_id}',
	'repos/redeliver-webhook-delivery':
		'POST /repos/{owner}/{repo}/hooks/{hook_id}/deliveries/{delivery_id}/attempts',
	'repos/ping-webhook': 'POST /repos/{owner}/{repo}/hooks/{hook_id}/pings',
	'repos/test-push-webhook': 'POST /repos/{owner}/{repo}/hooks/{hook_id}/tests',
	'repos/check-immutable-releases': 'GET /repos/{owner}/{repo}/immutable-releases',
	'repos/enable-immutable-releases': 'PUT /repos/{owner}/{repo}/immutable-releases',
	'repos/disable-immutable-releases': 'DELETE /repos/{owner}/{repo}/immutable-releases',
	'migrations/get-import-status': 'GET /repos/{owner}/{repo}/import',
	'migrations/start-import': 'PUT /repos/{owner}/{repo}/import',
	'migrations/update-import': 'PATCH /repos/{owner}/{repo}/import',
	'migrations/cancel-import': 'DELETE /repos/{owner}/{repo}/import',
	'migrations/get-commit-authors': 'GET /repos/{owner}/{repo}/import/authors',
	'migrations/map-commit-author': 'PATCH /repos/{owner}/{repo}/import/authors/{author_id}',
	'migrations/get-large-files': 'GET /repos/{owner}/{repo}/import/large_files',
	'migrations/set-lfs-preference': 'PATCH /repos/{owner}/{repo}/import/lfs',
	'apps/get-repo-installation': 'GET /repos/{owner}/{repo}/installation',
	'interactions/get-restrictions-for-repo': 'GET /repos/{owner}/{repo}/interaction-limits',
	'interactions/set-restrictions-for-repo': 'PUT /repos/{owner}/{repo}/interaction-limits',
	'interactions/remove-restrictions-for-repo': 'DELETE /repos/{owner}/{repo}/interaction-limits',
	'interactions/get-pull-request-bypass-list-for-repo':
		'GET /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list',
	'interactions/set-pull-request-bypass-list-for-repo':
		'PUT /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list',
	'interactions/remove-pull-request-bypass-list-for-repo':
		'DELETE /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list',
	'interactions/get-pull-request-creation-cap-for-repo':
		'GET /repos/{owner}/{repo}/interaction-limits/pulls/creation-cap',
	'interactions/update-pull-request-creation-cap-for-repo':
		'PATCH /repos/{owner}/{repo}/interaction-limits/pulls/creation-cap',
	'repos/list-invitations': 'GET /repos/{owner}/{repo}/invitations',
	'repos/update-invitation': 'PATCH /repos/{owner}/{repo}/invitations/{invitation_id}',
	'repos/delete-invitation': 'DELETE /repos/{owner}/{repo}/invitations/{invitation_id}',
	'repos/list-issue-types': 'GET /repos/{owner}/{repo}/issue-types',
	'issues/list-for-repo': 'GET /repos/{owner}/{repo}/issues',
	'issues/create': 'POST /repos/{owner}/{repo}/issues',
	'issues/list-comments-for-repo': 'GET /repos/{owner}/{repo}/issues/comments',
	'issues/get-comment': 'GET /repos/{owner}/{repo}/issues/comments/{comment_id}',
	'issues/update-comment': 'PATCH /repos/{owner}/{repo}/issues/comments/{comment_id}',
	'issues/delete-comment': 'DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}',
	'issues/pin-comment': 'PUT /repos/{owner}/{repo}/issues/comments/{comment_id}/pin',
	'issues/unpin-comment': 'DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}/pin',
	'reactions/list-for-issue-comment': 'GET /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions',
	'reactions/create-for-issue-comment': 'POST /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions',
	'reactions/delete-for-issue-comment':
		'DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions/{reaction_id}',
	'issues/list-events-for-repo': 'GET /repos/{owner}/{repo}/issues/events',
	'issues/get-event': 'GET /repos/{owner}/{repo}/issues/events/{event_id}',
	'issues/get': 'GET /repos/{owner}/{repo}/issues/{issue_number}',
	'issues/update': 'PATCH /repos/{owner}/{repo}/issues/{issue_number}',
	'issues/list-issue-artifacts': 'GET /repos/{owner}/{repo}/issues/{issue_number}/artifacts',
	'issues/create-issue-artifact': 'POST /repos/{owner}/{repo}/issues/{issue_number}/artifacts',
	'issues/get-issue-artifact': 'GET /repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}',
	'issues/update-issue-artifact':
		'PATCH /repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}',
	'issues/delete-issue-artifact':
		'DELETE /repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}',
	'issues/add-assignees': 'POST /repos/{owner}/{repo}/issues/{issue_number}/assignees',
	'issues/remove-assignees': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/assignees',
	'issues/check-user-can-be-assigned-to-issue':
		'GET /repos/{owner}/{repo}/issues/{issue_number}/assignees/{assignee}',
	'issues/list-comments': 'GET /repos/{owner}/{repo}/issues/{issue_number}/comments',
	'issues/create-comment': 'POST /repos/{owner}/{repo}/issues/{issue_number}/comments',
	'issues/list-dependencies-blocked-by':
		'GET /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by',
	'issues/add-blocked-by-dependency':
		'POST /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by',
	'issues/remove-dependency-blocked-by':
		'DELETE /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by/{issue_id}',
	'issues/list-dependencies-blocking':
		'GET /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocking',
	'issues/list-events': 'GET /repos/{owner}/{repo}/issues/{issue_number}/events',
	'issues/list-issue-field-values-for-issue':
		'GET /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values',
	'issues/add-issue-field-values': 'POST /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values',
	'issues/set-issue-field-values': 'PUT /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values',
	'issues/delete-issue-field-value':
		'DELETE /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values/{issue_field_id}',
	'issues/list-labels-on-issue': 'GET /repos/{owner}/{repo}/issues/{issue_number}/labels',
	'issues/add-labels': 'POST /repos/{owner}/{repo}/issues/{issue_number}/labels',
	'issues/set-labels': 'PUT /repos/{owner}/{repo}/issues/{issue_number}/labels',
	'issues/remove-all-labels': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels',
	'issues/remove-label': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}',
	'issues/lock': 'PUT /repos/{owner}/{repo}/issues/{issue_number}/lock',
	'issues/unlock': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/lock',
	'issues/get-parent': 'GET /repos/{owner}/{repo}/issues/{issue_number}/parent',
	'reactions/list-for-issue': 'GET /repos/{owner}/{repo}/issues/{issue_number}/reactions',
	'reactions/create-for-issue': 'POST /repos/{owner}/{repo}/issues/{issue_number}/reactions',
	'reactions/delete-for-issue': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/reactions/{reaction_id}',
	'issues/list-relates-to': 'GET /repos/{owner}/{repo}/issues/{issue_number}/relates_to',
	'issues/add-relates-to': 'POST /repos/{owner}/{repo}/issues/{issue_number}/relates_to',
	'issues/remove-relates-to': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/relates_to/{issue_id}',
	'issues/remove-sub-issue': 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/sub_issue',
	'issues/list-sub-issues': 'GET /repos/{owner}/{repo}/issues/{issue_number}/sub_issues',
	'issues/add-sub-issue': 'POST /repos/{owner}/{repo}/issues/{issue_number}/sub_issues',
	'issues/reprioritize-sub-issue': 'PATCH /repos/{owner}/{repo}/issues/{issue_number}/sub_issues/priority',
	'issues/list-suggestions': 'GET /repos/{owner}/{repo}/issues/{issue_number}/suggestions',
	'issues/approve-suggestion':
		'POST /repos/{owner}/{repo}/issues/{issue_number}/suggestions/{suggestion_id}/approve',
	'issues/dismiss-suggestion':
		'POST /repos/{owner}/{repo}/issues/{issue_number}/suggestions/{suggestion_id}/dismiss',
	'issues/list-events-for-timeline': 'GET /repos/{owner}/{repo}/issues/{issue_number}/timeline',
	'repos/list-deploy-keys': 'GET /repos/{owner}/{repo}/keys',
	'repos/create-deploy-key': 'POST /repos/{owner}/{repo}/keys',
	'repos/get-deploy-key': 'GET /repos/{owner}/{repo}/keys/{key_id}',
	'repos/delete-deploy-key': 'DELETE /repos/{owner}/{repo}/keys/{key_id}',
	'issues/list-labels-for-repo': 'GET /repos/{owner}/{repo}/labels',
	'issues/create-label': 'POST /repos/{owner}/{repo}/labels',
	'issues/get-label': 'GET /repos/{owner}/{repo}/labels/{name}',
	'issues/update-label': 'PATCH /repos/{owner}/{repo}/labels/{name}',
	'issues/delete-label': 'DELETE /repos/{owner}/{repo}/labels/{name}',
	'repos/list-languages': 'GET /repos/{owner}/{repo}/languages',
	'licenses/get-for-repo': 'GET /repos/{owner}/{repo}/license',
	'repos/merge-upstream': 'POST /repos/{owner}/{repo}/merge-upstream',
	'repos/merge': 'POST /repos/{owner}/{repo}/merges',
	'issues/list-milestones': 'GET /repos/{owner}/{repo}/milestones',
	'issues/create-milestone': 'POST /repos/{owner}/{repo}/milestones',
	'issues/get-milestone': 'GET /repos/{owner}/{repo}/milestones/{milestone_number}',
	'issues/update-milestone': 'PATCH /repos/{owner}/{repo}/milestones/{milestone_number}',
	'issues/delete-milestone': 'DELETE /repos/{owner}/{repo}/milestones/{milestone_number}',
	'issues/list-labels-for-milestone': 'GET /repos/{owner}/{repo}/milestones/{milestone_number}/labels',
	'activity/list-repo-notifications-for-authenticated-user': 'GET /repos/{owner}/{repo}/notifications',
	'activity/mark-repo-notifications-as-read': 'PUT /repos/{owner}/{repo}/notifications',
	'repos/get-pages': 'GET /repos/{owner}/{repo}/pages',
	'repos/create-pages-site': 'POST /repos/{owner}/{repo}/pages',
	'repos/update-information-about-pages-site': 'PUT /repos/{owner}/{repo}/pages',
	'repos/delete-pages-site': 'DELETE /repos/{owner}/{repo}/pages',
	'repos/list-pages-builds': 'GET /repos/{owner}/{repo}/pages/builds',
	'repos/request-pages-build': 'POST /repos/{owner}/{repo}/pages/builds',
	'repos/get-latest-pages-build': 'GET /repos/{owner}/{repo}/pages/builds/latest',
	'repos/get-pages-build': 'GET /repos/{owner}/{repo}/pages/builds/{build_id}',
	'repos/create-pages-deployment': 'POST /repos/{owner}/{repo}/pages/deployments',
	'repos/get-pages-deployment': 'GET /repos/{owner}/{repo}/pages/deployments/{pages_deployment_id}',
	'repos/cancel-pages-deployment':
		'POST /repos/{owner}/{repo}/pages/deployments/{pages_deployment_id}/cancel',
	'repos/get-pages-health-check': 'GET /repos/{owner}/{repo}/pages/health',
	'repos/list-planning-statuses': 'GET /repos/{owner}/{repo}/planning-statuses',
	'repos/check-private-vulnerability-reporting': 'GET /repos/{owner}/{repo}/private-vulnerability-reporting',
	'repos/enable-private-vulnerability-reporting': 'PUT /repos/{owner}/{repo}/private-vulnerability-reporting',
	'repos/disable-private-vulnerability-reporting':
		'DELETE /repos/{owner}/{repo}/private-vulnerability-reporting',
	'repos/custom-properties-for-repos-get-repository-values': 'GET /repos/{owner}/{repo}/properties/values',
	'repos/custom-properties-for-repos-create-or-update-repository-values':
		'PATCH /repos/{owner}/{repo}/properties/values',
	'pulls/list': 'GET /repos/{owner}/{repo}/pulls',
	'pulls/create': 'POST /repos/{owner}/{repo}/pulls',
	'pulls/list-review-comments-for-repo': 'GET /repos/{owner}/{repo}/pulls/comments',
	'pulls/get-review-comment': 'GET /repos/{owner}/{repo}/pulls/comments/{comment_id}',
	'pulls/update-review-comment': 'PATCH /repos/{owner}/{repo}/pulls/comments/{comment_id}',
	'pulls/delete-review-comment': 'DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}',
	'reactions/list-for-pull-request-review-comment':
		'GET /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions',
	'reactions/create-for-pull-request-review-comment':
		'POST /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions',
	'reactions/delete-for-pull-request-comment':
		'DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions/{reaction_id}',
	'pulls/get': 'GET /repos/{owner}/{repo}/pulls/{pull_number}',
	'pulls/update': 'PATCH /repos/{owner}/{repo}/pulls/{pull_number}',
	'codespaces/create-with-pr-for-authenticated-user':
		'POST /repos/{owner}/{repo}/pulls/{pull_number}/codespaces',
	'pulls/list-review-comments': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/comments',
	'pulls/create-review-comment': 'POST /repos/{owner}/{repo}/pulls/{pull_number}/comments',
	'pulls/create-reply-for-review-comment':
		'POST /repos/{owner}/{repo}/pulls/{pull_number}/comments/{comment_id}/replies',
	'pulls/list-commits': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/commits',
	'pulls/request-copilot-code-review': 'POST /repos/{owner}/{repo}/pulls/{pull_number}/copilot-code-review',
	'pulls/list-files': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/files',
	'pulls/check-if-merged': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/merge',
	'pulls/merge': 'PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge',
	'pulls/merge-async': 'PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge-async',
	'pulls/get-merge-async-result': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/merge-async/{uuid}',
	'pulls/list-requested-reviewers': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers',
	'pulls/request-reviewers': 'POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers',
	'pulls/remove-requested-reviewers': 'DELETE /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers',
	'pulls/rerequest-reviewers': 'POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers/rerequest',
	'pulls/list-reviews': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews',
	'pulls/create-review': 'POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews',
	'pulls/get-review': 'GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}',
	'pulls/update-review': 'PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}',
	'pulls/delete-pending-review': 'DELETE /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}',
	'pulls/list-comments-for-review':
		'GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/comments',
	'pulls/dismiss-review': 'PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/dismissals',
	'pulls/submit-review': 'POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/events',
	'pulls/update-branch': 'PUT /repos/{owner}/{repo}/pulls/{pull_number}/update-branch',
	'repos/get-readme': 'GET /repos/{owner}/{repo}/readme',
	'repos/get-readme-in-directory': 'GET /repos/{owner}/{repo}/readme/{dir}',
	'repos/list-releases': 'GET /repos/{owner}/{repo}/releases',
	'repos/create-release': 'POST /repos/{owner}/{repo}/releases',
	'repos/get-release-asset': 'GET /repos/{owner}/{repo}/releases/assets/{asset_id}',
	'repos/update-release-asset': 'PATCH /repos/{owner}/{repo}/releases/assets/{asset_id}',
	'repos/delete-release-asset': 'DELETE /repos/{owner}/{repo}/releases/assets/{asset_id}',
	'repos/generate-release-notes': 'POST /repos/{owner}/{repo}/releases/generate-notes',
	'repos/get-latest-release': 'GET /repos/{owner}/{repo}/releases/latest',
	'repos/get-release-by-tag': 'GET /repos/{owner}/{repo}/releases/tags/{tag}',
	'repos/get-release': 'GET /repos/{owner}/{repo}/releases/{release_id}',
	'repos/update-release': 'PATCH /repos/{owner}/{repo}/releases/{release_id}',
	'repos/delete-release': 'DELETE /repos/{owner}/{repo}/releases/{release_id}',
	'repos/list-release-assets': 'GET /repos/{owner}/{repo}/releases/{release_id}/assets',
	'repos/upload-release-asset': 'POST /repos/{owner}/{repo}/releases/{release_id}/assets',
	'reactions/list-for-release': 'GET /repos/{owner}/{repo}/releases/{release_id}/reactions',
	'reactions/create-for-release': 'POST /repos/{owner}/{repo}/releases/{release_id}/reactions',
	'reactions/delete-for-release':
		'DELETE /repos/{owner}/{repo}/releases/{release_id}/reactions/{reaction_id}',
	'repos/get-branch-rules': 'GET /repos/{owner}/{repo}/rules/branches/{branch}',
	'repos/get-repo-rulesets': 'GET /repos/{owner}/{repo}/rulesets',
	'repos/create-repo-ruleset': 'POST /repos/{owner}/{repo}/rulesets',
	'repos/get-repo-rule-suites': 'GET /repos/{owner}/{repo}/rulesets/rule-suites',
	'repos/get-repo-rule-suite': 'GET /repos/{owner}/{repo}/rulesets/rule-suites/{rule_suite_id}',
	'repos/get-repo-ruleset': 'GET /repos/{owner}/{repo}/rulesets/{ruleset_id}',
	'repos/update-repo-ruleset': 'PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}',
	'repos/delete-repo-ruleset': 'DELETE /repos/{owner}/{repo}/rulesets/{ruleset_id}',
	'repos/get-repo-ruleset-history': 'GET /repos/{owner}/{repo}/rulesets/{ruleset_id}/history',
	'repos/get-repo-ruleset-version': 'GET /repos/{owner}/{repo}/rulesets/{ruleset_id}/history/{version_id}',
	'secret-scanning/list-alerts-for-repo': 'GET /repos/{owner}/{repo}/secret-scanning/alerts',
	'secret-scanning/get-alert': 'GET /repos/{owner}/{repo}/secret-scanning/alerts/{alert_number}',
	'secret-scanning/update-alert': 'PATCH /repos/{owner}/{repo}/secret-scanning/alerts/{alert_number}',
	'secret-scanning/list-locations-for-alert':
		'GET /repos/{owner}/{repo}/secret-scanning/alerts/{alert_number}/locations',
	'secret-scanning/list-repo-custom-patterns': 'GET /repos/{owner}/{repo}/secret-scanning/custom-patterns',
	'secret-scanning/bulk-create-repo-custom-patterns':
		'POST /repos/{owner}/{repo}/secret-scanning/custom-patterns',
	'secret-scanning/bulk-delete-repo-custom-patterns':
		'DELETE /repos/{owner}/{repo}/secret-scanning/custom-patterns',
	'secret-scanning/bulk-dry-run-repo-custom-patterns':
		'POST /repos/{owner}/{repo}/secret-scanning/custom-patterns/dry-runs',
	'secret-scanning/get-bulk-dry-run-repo-custom-patterns':
		'GET /repos/{owner}/{repo}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}',
	'secret-scanning/cancel-bulk-dry-run-repo-custom-patterns':
		'DELETE /repos/{owner}/{repo}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}',
	'secret-scanning/update-repo-custom-pattern':
		'PATCH /repos/{owner}/{repo}/secret-scanning/custom-patterns/{pattern_id}',
	'secret-scanning/create-push-protection-bypass':
		'POST /repos/{owner}/{repo}/secret-scanning/push-protection-bypasses',
	'secret-scanning/get-scan-history': 'GET /repos/{owner}/{repo}/secret-scanning/scan-history',
	'security-advisories/list-repository-advisories': 'GET /repos/{owner}/{repo}/security-advisories',
	'security-advisories/create-repository-advisory': 'POST /repos/{owner}/{repo}/security-advisories',
	'security-advisories/create-private-vulnerability-report':
		'POST /repos/{owner}/{repo}/security-advisories/reports',
	'security-advisories/get-repository-advisory': 'GET /repos/{owner}/{repo}/security-advisories/{ghsa_id}',
	'security-advisories/update-repository-advisory':
		'PATCH /repos/{owner}/{repo}/security-advisories/{ghsa_id}',
	'security-advisories/list-repository-advisory-comments':
		'GET /repos/{owner}/{repo}/security-advisories/{ghsa_id}/comments',
	'security-advisories/create-repository-advisory-comment':
		'POST /repos/{owner}/{repo}/security-advisories/{ghsa_id}/comments',
	'security-advisories/get-repository-advisory-comment':
		'GET /repos/{owner}/{repo}/security-advisories/{ghsa_id}/comments/{comment_id}',
	'security-advisories/update-repository-advisory-comment':
		'PATCH /repos/{owner}/{repo}/security-advisories/{ghsa_id}/comments/{comment_id}',
	'security-advisories/create-repository-advisory-cve-request':
		'POST /repos/{owner}/{repo}/security-advisories/{ghsa_id}/cve',
	'security-advisories/create-fork': 'POST /repos/{owner}/{repo}/security-advisories/{ghsa_id}/forks',
	'pull-request-stacks/list': 'GET /repos/{owner}/{repo}/stacks',
	'pull-request-stacks/create': 'POST /repos/{owner}/{repo}/stacks',
	'pull-request-stacks/get': 'GET /repos/{owner}/{repo}/stacks/{stack_number}',
	'pull-request-stacks/add': 'POST /repos/{owner}/{repo}/stacks/{stack_number}/add',
	'pull-request-stacks/unstack': 'POST /repos/{owner}/{repo}/stacks/{stack_number}/unstack',
	'activity/list-stargazers-for-repo': 'GET /repos/{owner}/{repo}/stargazers',
	'activity/get-stargazer-count-for-repo': 'GET /repos/{owner}/{repo}/stargazers/count',
	'activity/get-stargazer-history-for-repo': 'GET /repos/{owner}/{repo}/stargazers/history',
	'repos/get-code-frequency-stats': 'GET /repos/{owner}/{repo}/stats/code_frequency',
	'repos/get-commit-activity-stats': 'GET /repos/{owner}/{repo}/stats/commit_activity',
	'repos/get-contributors-stats': 'GET /repos/{owner}/{repo}/stats/contributors',
	'repos/get-participation-stats': 'GET /repos/{owner}/{repo}/stats/participation',
	'repos/get-punch-card-stats': 'GET /repos/{owner}/{repo}/stats/punch_card',
	'repos/create-commit-status': 'POST /repos/{owner}/{repo}/statuses/{sha}',
	'activity/list-watchers-for-repo': 'GET /repos/{owner}/{repo}/subscribers',
	'activity/get-repo-subscription': 'GET /repos/{owner}/{repo}/subscription',
	'activity/set-repo-subscription': 'PUT /repos/{owner}/{repo}/subscription',
	'activity/delete-repo-subscription': 'DELETE /repos/{owner}/{repo}/subscription',
	'repos/list-tags': 'GET /repos/{owner}/{repo}/tags',
	'repos/download-tarball-archive': 'GET /repos/{owner}/{repo}/tarball/{ref}',
	'repos/list-teams': 'GET /repos/{owner}/{repo}/teams',
	'repos/get-all-topics': 'GET /repos/{owner}/{repo}/topics',
	'repos/replace-all-topics': 'PUT /repos/{owner}/{repo}/topics',
	'repos/get-clones': 'GET /repos/{owner}/{repo}/traffic/clones',
	'repos/get-top-paths': 'GET /repos/{owner}/{repo}/traffic/popular/paths',
	'repos/get-top-referrers': 'GET /repos/{owner}/{repo}/traffic/popular/referrers',
	'repos/get-views': 'GET /repos/{owner}/{repo}/traffic/views',
	'repos/transfer': 'POST /repos/{owner}/{repo}/transfer',
	'repos/check-vulnerability-alerts': 'GET /repos/{owner}/{repo}/vulnerability-alerts',
	'repos/enable-vulnerability-alerts': 'PUT /repos/{owner}/{repo}/vulnerability-alerts',
	'repos/disable-vulnerability-alerts': 'DELETE /repos/{owner}/{repo}/vulnerability-alerts',
	'repos/download-zipball-archive': 'GET /repos/{owner}/{repo}/zipball/{ref}',
	'repos/create-using-template': 'POST /repos/{template_owner}/{template_repo}/generate',
	'repos/list-public': 'GET /repositories',
	'search/code': 'GET /search/code',
	'search/commits': 'GET /search/commits',
	'search/issues-and-pull-requests': 'GET /search/issues',
	'search/labels': 'GET /search/labels',
	'search/repos': 'GET /search/repositories',
	'search/topics': 'GET /search/topics',
	'search/users': 'GET /search/users',
	'teams/get-legacy': 'GET /teams/{team_id}',
	'teams/update-legacy': 'PATCH /teams/{team_id}',
	'teams/delete-legacy': 'DELETE /teams/{team_id}',
	'teams/list-pending-invitations-legacy': 'GET /teams/{team_id}/invitations',
	'teams/list-members-legacy': 'GET /teams/{team_id}/members',
	'teams/get-member-legacy': 'GET /teams/{team_id}/members/{username}',
	'teams/add-member-legacy': 'PUT /teams/{team_id}/members/{username}',
	'teams/remove-member-legacy': 'DELETE /teams/{team_id}/members/{username}',
	'teams/get-membership-for-user-legacy': 'GET /teams/{team_id}/memberships/{username}',
	'teams/add-or-update-membership-for-user-legacy': 'PUT /teams/{team_id}/memberships/{username}',
	'teams/remove-membership-for-user-legacy': 'DELETE /teams/{team_id}/memberships/{username}',
	'teams/list-repos-legacy': 'GET /teams/{team_id}/repos',
	'teams/check-permissions-for-repo-legacy': 'GET /teams/{team_id}/repos/{owner}/{repo}',
	'teams/add-or-update-repo-permissions-legacy': 'PUT /teams/{team_id}/repos/{owner}/{repo}',
	'teams/remove-repo-legacy': 'DELETE /teams/{team_id}/repos/{owner}/{repo}',
	'teams/list-child-legacy': 'GET /teams/{team_id}/teams',
	'users/get-authenticated': 'GET /user',
	'users/update-authenticated': 'PATCH /user',
	'users/list-blocked-by-authenticated-user': 'GET /user/blocks',
	'users/check-blocked': 'GET /user/blocks/{username}',
	'users/block': 'PUT /user/blocks/{username}',
	'users/unblock': 'DELETE /user/blocks/{username}',
	'codespaces/list-for-authenticated-user': 'GET /user/codespaces',
	'codespaces/create-for-authenticated-user': 'POST /user/codespaces',
	'codespaces/list-secrets-for-authenticated-user': 'GET /user/codespaces/secrets',
	'codespaces/get-public-key-for-authenticated-user': 'GET /user/codespaces/secrets/public-key',
	'codespaces/get-secret-for-authenticated-user': 'GET /user/codespaces/secrets/{secret_name}',
	'codespaces/create-or-update-secret-for-authenticated-user': 'PUT /user/codespaces/secrets/{secret_name}',
	'codespaces/delete-secret-for-authenticated-user': 'DELETE /user/codespaces/secrets/{secret_name}',
	'codespaces/list-repositories-for-secret-for-authenticated-user':
		'GET /user/codespaces/secrets/{secret_name}/repositories',
	'codespaces/set-repositories-for-secret-for-authenticated-user':
		'PUT /user/codespaces/secrets/{secret_name}/repositories',
	'codespaces/add-repository-for-secret-for-authenticated-user':
		'PUT /user/codespaces/secrets/{secret_name}/repositories/{repository_id}',
	'codespaces/remove-repository-for-secret-for-authenticated-user':
		'DELETE /user/codespaces/secrets/{secret_name}/repositories/{repository_id}',
	'codespaces/get-for-authenticated-user': 'GET /user/codespaces/{codespace_name}',
	'codespaces/update-for-authenticated-user': 'PATCH /user/codespaces/{codespace_name}',
	'codespaces/delete-for-authenticated-user': 'DELETE /user/codespaces/{codespace_name}',
	'codespaces/export-for-authenticated-user': 'POST /user/codespaces/{codespace_name}/exports',
	'codespaces/get-export-details-for-authenticated-user':
		'GET /user/codespaces/{codespace_name}/exports/{export_id}',
	'codespaces/codespace-machines-for-authenticated-user': 'GET /user/codespaces/{codespace_name}/machines',
	'codespaces/publish-for-authenticated-user': 'POST /user/codespaces/{codespace_name}/publish',
	'codespaces/start-for-authenticated-user': 'POST /user/codespaces/{codespace_name}/start',
	'codespaces/stop-for-authenticated-user': 'POST /user/codespaces/{codespace_name}/stop',
	'packages/list-docker-migration-conflicting-packages-for-authenticated-user': 'GET /user/docker/conflicts',
	'users/set-primary-email-visibility-for-authenticated-user': 'PATCH /user/email/visibility',
	'users/list-emails-for-authenticated-user': 'GET /user/emails',
	'users/add-email-for-authenticated-user': 'POST /user/emails',
	'users/delete-email-for-authenticated-user': 'DELETE /user/emails',
	'users/list-followers-for-authenticated-user': 'GET /user/followers',
	'users/list-followed-by-authenticated-user': 'GET /user/following',
	'users/check-person-is-followed-by-authenticated': 'GET /user/following/{username}',
	'users/follow': 'PUT /user/following/{username}',
	'users/unfollow': 'DELETE /user/following/{username}',
	'users/list-gpg-keys-for-authenticated-user': 'GET /user/gpg_keys',
	'users/create-gpg-key-for-authenticated-user': 'POST /user/gpg_keys',
	'users/get-gpg-key-for-authenticated-user': 'GET /user/gpg_keys/{gpg_key_id}',
	'users/delete-gpg-key-for-authenticated-user': 'DELETE /user/gpg_keys/{gpg_key_id}',
	'apps/list-installations-for-authenticated-user': 'GET /user/installations',
	'apps/list-installation-repos-for-authenticated-user':
		'GET /user/installations/{installation_id}/repositories',
	'apps/add-repo-to-installation-for-authenticated-user':
		'PUT /user/installations/{installation_id}/repositories/{repository_id}',
	'apps/remove-repo-from-installation-for-authenticated-user':
		'DELETE /user/installations/{installation_id}/repositories/{repository_id}',
	'interactions/get-restrictions-for-authenticated-user': 'GET /user/interaction-limits',
	'interactions/set-restrictions-for-authenticated-user': 'PUT /user/interaction-limits',
	'interactions/remove-restrictions-for-authenticated-user': 'DELETE /user/interaction-limits',
	'users/list-issue-fields-for-authenticated-user': 'GET /user/issue-fields',
	'users/create-issue-field-for-authenticated-user': 'POST /user/issue-fields',
	'users/update-issue-field-for-authenticated-user': 'PATCH /user/issue-fields/{issue_field_id}',
	'users/delete-issue-field-for-authenticated-user': 'DELETE /user/issue-fields/{issue_field_id}',
	'users/list-issue-types-for-authenticated-user': 'GET /user/issue-types',
	'users/create-issue-type-for-authenticated-user': 'POST /user/issue-types',
	'users/update-issue-type-for-authenticated-user': 'PUT /user/issue-types/{issue_type_id}',
	'users/delete-issue-type-for-authenticated-user': 'DELETE /user/issue-types/{issue_type_id}',
	'issues/list-for-authenticated-user': 'GET /user/issues',
	'users/list-public-ssh-keys-for-authenticated-user': 'GET /user/keys',
	'users/create-public-ssh-key-for-authenticated-user': 'POST /user/keys',
	'users/get-public-ssh-key-for-authenticated-user': 'GET /user/keys/{key_id}',
	'users/delete-public-ssh-key-for-authenticated-user': 'DELETE /user/keys/{key_id}',
	'apps/list-subscriptions-for-authenticated-user': 'GET /user/marketplace_purchases',
	'apps/list-subscriptions-for-authenticated-user-stubbed': 'GET /user/marketplace_purchases/stubbed',
	'orgs/list-memberships-for-authenticated-user': 'GET /user/memberships/orgs',
	'orgs/get-membership-for-authenticated-user': 'GET /user/memberships/orgs/{org}',
	'orgs/update-membership-for-authenticated-user': 'PATCH /user/memberships/orgs/{org}',
	'migrations/list-for-authenticated-user': 'GET /user/migrations',
	'migrations/start-for-authenticated-user': 'POST /user/migrations',
	'migrations/get-status-for-authenticated-user': 'GET /user/migrations/{migration_id}',
	'migrations/get-archive-for-authenticated-user': 'GET /user/migrations/{migration_id}/archive',
	'migrations/delete-archive-for-authenticated-user': 'DELETE /user/migrations/{migration_id}/archive',
	'migrations/unlock-repo-for-authenticated-user':
		'DELETE /user/migrations/{migration_id}/repos/{repo_name}/lock',
	'migrations/list-repos-for-authenticated-user': 'GET /user/migrations/{migration_id}/repositories',
	'orgs/list-for-authenticated-user': 'GET /user/orgs',
	'packages/list-packages-for-authenticated-user': 'GET /user/packages',
	'packages/get-package-for-authenticated-user': 'GET /user/packages/{package_type}/{package_name}',
	'packages/delete-package-for-authenticated-user': 'DELETE /user/packages/{package_type}/{package_name}',
	'packages/restore-package-for-authenticated-user':
		'POST /user/packages/{package_type}/{package_name}/restore',
	'packages/get-all-package-versions-for-package-owned-by-authenticated-user':
		'GET /user/packages/{package_type}/{package_name}/versions',
	'packages/get-package-version-for-authenticated-user':
		'GET /user/packages/{package_type}/{package_name}/versions/{package_version_id}',
	'packages/delete-package-version-for-authenticated-user':
		'DELETE /user/packages/{package_type}/{package_name}/versions/{package_version_id}',
	'packages/restore-package-version-for-authenticated-user':
		'POST /user/packages/{package_type}/{package_name}/versions/{package_version_id}/restore',
	'users/list-public-emails-for-authenticated-user': 'GET /user/public_emails',
	'repos/list-for-authenticated-user': 'GET /user/repos',
	'repos/create-for-authenticated-user': 'POST /user/repos',
	'repos/list-invitations-for-authenticated-user': 'GET /user/repository_invitations',
	'repos/accept-invitation-for-authenticated-user': 'PATCH /user/repository_invitations/{invitation_id}',
	'repos/decline-invitation-for-authenticated-user': 'DELETE /user/repository_invitations/{invitation_id}',
	'users/list-social-accounts-for-authenticated-user': 'GET /user/social_accounts',
	'users/add-social-account-for-authenticated-user': 'POST /user/social_accounts',
	'users/delete-social-account-for-authenticated-user': 'DELETE /user/social_accounts',
	'users/list-ssh-signing-keys-for-authenticated-user': 'GET /user/ssh_signing_keys',
	'users/create-ssh-signing-key-for-authenticated-user': 'POST /user/ssh_signing_keys',
	'users/get-ssh-signing-key-for-authenticated-user': 'GET /user/ssh_signing_keys/{ssh_signing_key_id}',
	'users/delete-ssh-signing-key-for-authenticated-user': 'DELETE /user/ssh_signing_keys/{ssh_signing_key_id}',
	'activity/list-repos-starred-by-authenticated-user': 'GET /user/starred',
	'activity/check-repo-is-starred-by-authenticated-user': 'GET /user/starred/{owner}/{repo}',
	'activity/star-repo-for-authenticated-user': 'PUT /user/starred/{owner}/{repo}',
	'activity/unstar-repo-for-authenticated-user': 'DELETE /user/starred/{owner}/{repo}',
	'activity/list-watched-repos-for-authenticated-user': 'GET /user/subscriptions',
	'teams/list-for-authenticated-user': 'GET /user/teams',
	'users/get-by-id': 'GET /user/{account_id}',
	'projects/create-draft-item-for-authenticated-user':
		'POST /user/{user_id}/projectsV2/{project_number}/drafts',
	'users/list': 'GET /users',
	'projects/create-view-for-user': 'POST /users/{user_id}/projectsV2/{project_number}/views',
	'users/get-by-username': 'GET /users/{username}',
	'users/list-attestations-bulk': 'POST /users/{username}/attestations/bulk-list',
	'users/delete-attestations-bulk': 'POST /users/{username}/attestations/delete-request',
	'users/delete-attestations-by-subject-digest':
		'DELETE /users/{username}/attestations/digest/{subject_digest}',
	'users/delete-attestations-by-id': 'DELETE /users/{username}/attestations/{attestation_id}',
	'users/list-attestations': 'GET /users/{username}/attestations/{subject_digest}',
	'copilot-spaces/list-for-user': 'GET /users/{username}/copilot-spaces',
	'copilot-spaces/create-for-user': 'POST /users/{username}/copilot-spaces',
	'copilot-spaces/get-for-user': 'GET /users/{username}/copilot-spaces/{space_number}',
	'copilot-spaces/update-for-user': 'PUT /users/{username}/copilot-spaces/{space_number}',
	'copilot-spaces/delete-for-user': 'DELETE /users/{username}/copilot-spaces/{space_number}',
	'copilot-spaces/list-collaborators-for-user':
		'GET /users/{username}/copilot-spaces/{space_number}/collaborators',
	'copilot-spaces/add-collaborator-for-user':
		'POST /users/{username}/copilot-spaces/{space_number}/collaborators',
	'copilot-spaces/update-collaborator-for-user':
		'PUT /users/{username}/copilot-spaces/{space_number}/collaborators/{actor_type}/{actor_identifier}',
	'copilot-spaces/remove-collaborator-for-user':
		'DELETE /users/{username}/copilot-spaces/{space_number}/collaborators/{actor_type}/{actor_identifier}',
	'copilot-spaces/list-resources-for-user': 'GET /users/{username}/copilot-spaces/{space_number}/resources',
	'copilot-spaces/create-resource-for-user': 'POST /users/{username}/copilot-spaces/{space_number}/resources',
	'copilot-spaces/get-resource-for-user':
		'GET /users/{username}/copilot-spaces/{space_number}/resources/{space_resource_id}',
	'copilot-spaces/update-resource-for-user':
		'PUT /users/{username}/copilot-spaces/{space_number}/resources/{space_resource_id}',
	'copilot-spaces/delete-resource-for-user':
		'DELETE /users/{username}/copilot-spaces/{space_number}/resources/{space_resource_id}',
	'packages/list-docker-migration-conflicting-packages-for-user': 'GET /users/{username}/docker/conflicts',
	'activity/list-events-for-authenticated-user': 'GET /users/{username}/events',
	'activity/list-org-events-for-authenticated-user': 'GET /users/{username}/events/orgs/{org}',
	'activity/list-public-events-for-user': 'GET /users/{username}/events/public',
	'users/list-followers-for-user': 'GET /users/{username}/followers',
	'users/list-following-for-user': 'GET /users/{username}/following',
	'users/check-following-for-user': 'GET /users/{username}/following/{target_user}',
	'gists/list-for-user': 'GET /users/{username}/gists',
	'users/list-gpg-keys-for-user': 'GET /users/{username}/gpg_keys',
	'users/get-context-for-user': 'GET /users/{username}/hovercard',
	'apps/get-user-installation': 'GET /users/{username}/installation',
	'users/list-public-keys-for-user': 'GET /users/{username}/keys',
	'orgs/list-for-user': 'GET /users/{username}/orgs',
	'packages/list-packages-for-user': 'GET /users/{username}/packages',
	'packages/get-package-for-user': 'GET /users/{username}/packages/{package_type}/{package_name}',
	'packages/delete-package-for-user': 'DELETE /users/{username}/packages/{package_type}/{package_name}',
	'packages/restore-package-for-user':
		'POST /users/{username}/packages/{package_type}/{package_name}/restore',
	'packages/get-all-package-versions-for-package-owned-by-user':
		'GET /users/{username}/packages/{package_type}/{package_name}/versions',
	'packages/get-package-version-for-user':
		'GET /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}',
	'packages/delete-package-version-for-user':
		'DELETE /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}',
	'packages/restore-package-version-for-user':
		'POST /users/{username}/packages/{package_type}/{package_name}/versions/{package_version_id}/restore',
	'projects/list-for-user': 'GET /users/{username}/projectsV2',
	'projects/get-for-user': 'GET /users/{username}/projectsV2/{project_number}',
	'projects/list-fields-for-user': 'GET /users/{username}/projectsV2/{project_number}/fields',
	'projects/add-field-for-user': 'POST /users/{username}/projectsV2/{project_number}/fields',
	'projects/get-field-for-user': 'GET /users/{username}/projectsV2/{project_number}/fields/{field_id}',
	'projects/list-items-for-user': 'GET /users/{username}/projectsV2/{project_number}/items',
	'projects/add-item-for-user': 'POST /users/{username}/projectsV2/{project_number}/items',
	'projects/get-user-item': 'GET /users/{username}/projectsV2/{project_number}/items/{item_id}',
	'projects/update-item-for-user': 'PATCH /users/{username}/projectsV2/{project_number}/items/{item_id}',
	'projects/delete-item-for-user': 'DELETE /users/{username}/projectsV2/{project_number}/items/{item_id}',
	'projects/list-view-items-for-user':
		'GET /users/{username}/projectsV2/{project_number}/views/{view_number}/items',
	'activity/list-received-events-for-user': 'GET /users/{username}/received_events',
	'activity/list-received-public-events-for-user': 'GET /users/{username}/received_events/public',
	'repos/list-for-user': 'GET /users/{username}/repos',
	'billing/get-github-billing-ai-credit-usage-report-user':
		'GET /users/{username}/settings/billing/ai_credit/usage',
	'billing/get-github-billing-premium-request-usage-report-user':
		'GET /users/{username}/settings/billing/premium_request/usage',
	'billing/get-github-billing-usage-report-user': 'GET /users/{username}/settings/billing/usage',
	'billing/get-github-billing-usage-summary-report-user':
		'GET /users/{username}/settings/billing/usage/summary',
	'users/list-social-accounts-for-user': 'GET /users/{username}/social_accounts',
	'users/list-ssh-signing-keys-for-user': 'GET /users/{username}/ssh_signing_keys',
	'activity/list-repos-starred-by-user': 'GET /users/{username}/starred',
	'activity/list-repos-watched-by-user': 'GET /users/{username}/subscriptions',
	'meta/get-all-versions': 'GET /versions',
	'meta/get-zen': 'GET /zen',
} as const;
