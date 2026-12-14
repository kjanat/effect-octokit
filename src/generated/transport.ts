// @generated from github/rest-api-description@0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json by tools/generate-rest.ts.
export const queryParametersByRoute: Readonly<Record<string, readonly string[]>> = {
	'DELETE /agents/repos/{owner}/{repo}/automation-tags/{tag_id}': ['expected_tag_version'],
	'DELETE /agents/repos/{owner}/{repo}/automations/{automation_id}/tags/{tag_id}': [
		'expected_tag_membership_version',
	],
	'POST /orgs/{org}/attestations/bulk-list': ['per_page', 'before', 'after'],
	'POST /orgs/{org}/packages/{package_type}/{package_name}/restore': ['token'],
	'DELETE /repos/{owner}/{repo}/actions/caches': ['key', 'ref'],
	'DELETE /repos/{owner}/{repo}/code-scanning/analyses/{analysis_id}': ['confirm_delete'],
	'POST /repos/{owner}/{repo}/releases/{release_id}/assets': ['name', 'label'],
	'POST /user/packages/{package_type}/{package_name}/restore': ['token'],
	'POST /users/{username}/attestations/bulk-list': ['per_page', 'before', 'after'],
	'POST /users/{username}/packages/{package_type}/{package_name}/restore': ['token'],
};
export const jsonBodyMethods: Readonly<Record<string, readonly string[]>> = {
	'/orgs/{org}/actions/variables/{name}': ['PATCH'],
	'/orgs/{org}/agents/variables/{name}': ['PATCH'],
	'/orgs/{org}/copilot/content_exclusion': ['PUT'],
	'/repos/{owner}/{repo}/actions/variables/{name}': ['PATCH'],
	'/repos/{owner}/{repo}/agents/variables/{name}': ['PATCH'],
	'/repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks/contexts': [
		'POST',
		'PUT',
		'DELETE',
	],
	'/repos/{owner}/{repo}/branches/{branch}/protection/restrictions/teams': ['POST', 'PUT', 'DELETE'],
	'/repos/{owner}/{repo}/environments/{environment_name}/variables/{name}': ['PATCH'],
	'/repos/{owner}/{repo}/issues/{issue_number}/labels': ['POST', 'PUT'],
	'/user/emails': ['POST', 'DELETE'],
};
export const directBodyRoutes: readonly string[] = [
	'POST /markdown/raw',
	'POST /repos/{owner}/{repo}/releases/{release_id}/assets',
];
