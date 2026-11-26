import { Octokit } from '@octokit/action';
import { createActionAuth } from '@octokit/auth-action';
import { Effect } from 'effect';
import { classifyError } from '../effect/errors/index.ts';
import { fromOctokit } from '../index.ts';
import { createStrategy } from './auth/strategies.ts';

export { customFetch, getProxyAgent } from '@octokit/action';
export { createActionAuth };

type ActionAuth = Effect.Effect<
	import('./auth/strategies.ts').BoundStrategy<ReturnType<typeof createActionAuth>>,
	import('../effect/errors/index.ts').OctokitError
>;
export const actionAuth: ActionAuth = createStrategy(createActionAuth);
/** @deprecated Yield actionAuth directly. */
export const makeActionAuth = (...options: Parameters<typeof createActionAuth>): ActionAuth =>
	createStrategy(createActionAuth, ...options);
export const makeActionsClient = (
	options?: ConstructorParameters<typeof Octokit>[0],
): Effect.Effect<
	import('../index.ts').GitHubClient<InstanceType<typeof Octokit>>,
	import('../effect/errors/index.ts').OctokitError
> =>
	Effect.try({
		try: () => fromOctokit(new Octokit(options)),
		catch: classifyError,
	});
