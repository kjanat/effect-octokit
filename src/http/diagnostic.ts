import type { GitHubError } from './model.ts';
export function safeDiagnostic(error: GitHubError) {
	return { _tag: error._tag, status: error.status, requestId: error.headers?.['x-github-request-id'] };
}
