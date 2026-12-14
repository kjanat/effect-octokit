import { Config, Effect, Layer } from 'effect';
import type { GitHubOptions } from './index.ts';
import { GitHub, makeGitHub } from './index.ts';

export const actionAuth = Config.Redacted('GITHUB_TOKEN');

export const makeActionsClient = Effect.fn('GitHub.makeActionsClient')(function* (
	options: GitHubOptions = {},
) {
	const baseUrl =
		options.baseUrl ??
		(yield* Config.String('GITHUB_API_URL').pipe(Config.withDefault('https://api.github.com')));
	if (options.token) return yield* makeGitHub({ ...options, baseUrl });
	const auth = options.auth ?? (yield* actionAuth);
	return yield* makeGitHub({ ...options, baseUrl, auth });
});

export const actionsLayer = (options?: GitHubOptions) => Layer.effect(GitHub, makeActionsClient(options));

export * from './actions/oidc.ts';
