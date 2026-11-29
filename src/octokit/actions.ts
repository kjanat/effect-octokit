import { Octokit } from '@octokit/action';
import { createActionAuth } from '@octokit/auth-action';
import { Effect } from 'effect';
import type { OctokitError } from '../effect/errors/index.ts';
import { classifyError } from '../effect/errors/index.ts';
import type { GitHubClient } from '../index.ts';
import { fromOctokit } from '../index.ts';
import type { BoundStrategy } from './auth/strategies.ts';
import { createStrategy } from './auth/strategies.ts';

export { customFetch, getProxyAgent } from '@octokit/action';
export { createActionAuth };

type ActionAuth = Effect.Effect<BoundStrategy<ReturnType<typeof createActionAuth>>, OctokitError>;
export const actionAuth: ActionAuth = createStrategy(createActionAuth);
/** @deprecated Yield actionAuth directly. */
export const makeActionAuth = (...options: Parameters<typeof createActionAuth>): ActionAuth =>
	createStrategy(createActionAuth, ...options);
export const makeActionsClient = (
	options?: ConstructorParameters<typeof Octokit>[0],
): Effect.Effect<GitHubClient<InstanceType<typeof Octokit>>, OctokitError> =>
	Effect.try({
		try: () => fromOctokit(new Octokit(options)),
		catch: classifyError,
	});
