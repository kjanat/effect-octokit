import type { InstallationTokenGrantErrorReason } from '../credentials/installation-token-grant.ts';
import type { GitHubError } from './model.ts';

export const installationGrantReasons = new WeakMap<GitHubError, InstallationTokenGrantErrorReason>();

export function safeDiagnostic(error: GitHubError) {
	const reason = installationGrantReasons.get(error);
	return {
		_tag: error._tag,
		status: error.status,
		requestId: error.headers?.['x-github-request-id'],
		...(reason === undefined ? {} : { reason }),
	};
}
