import { Config, Context, Effect, Layer, Redacted } from 'effect';
import { Octokit } from 'octokit';
import type { Secret } from './effect/credentials.ts';
import { secretValue } from './effect/credentials.ts';
import type { OctokitError } from './effect/errors/index.ts';
import { classifyError } from './effect/errors/index.ts';
import { operation } from './effect/execution/index.ts';
import { bindAuth } from './octokit/auth/index.ts';
import type { Request } from './octokit/client/index.ts';
import { bindRequest } from './octokit/client/index.ts';
import type { Graphql } from './octokit/graphql/index.ts';
import { bindGraphql } from './octokit/graphql/index.ts';
import { bindHook } from './octokit/hooks.ts';
import type { bindGraphqlPagination } from './octokit/pagination/index.ts';
import { bindPagination } from './octokit/pagination/index.ts';
import { bindLegacy } from './octokit/plugins/profiles.ts';
import type { Rest } from './octokit/rest/index.ts';
import { bindRest } from './octokit/rest/index.ts';
import type { ReadCredentialMode } from './reads/identity.ts';
import { recordReadCredentialMode } from './reads/identity.ts';

export type { Endpoints } from '@octokit/types';
export type { PageInfoBackward, PageInfoForward } from 'octokit';
export { bodyStream } from './effect/body.ts';
export type { Secret } from './effect/credentials.ts';
export type { OctokitError, OctokitError as GitHubError } from './effect/errors/index.ts';
export { classifyError, safeDiagnostic } from './effect/errors/index.ts';
export { traceRequest } from './effect/tracing/index.ts';
export type { BoundAppStrategy, BoundOAuthAppStrategy, BoundStrategy } from './octokit/auth/strategies.ts';
export {
	bindAppStrategy,
	bindOAuthAppStrategy,
	bindStrategy,
	createStrategy,
} from './octokit/auth/strategies.ts';
export type { PullRequestChecksObservation, PullRequestChecksOptions } from './octokit/checks.ts';
export { PullRequestChecksTimedOut, waitForPullRequestChecks } from './octokit/checks.ts';
export type { Hooks } from './octokit/hooks.ts';
export {
	composeCreateOrUpdateTextFile,
	createOrUpdateTextFile,
	extend,
	extensionTools,
} from './octokit/plugins/extensions.ts';
export { bindEnterprise } from './octokit/plugins/profiles.ts';

type Auth = (...args: never[]) => Promise<unknown>;
export type GitHubClient<C extends object> = {
	use<A>(callback: (client: C, signal: AbortSignal) => A | PromiseLike<A>): Effect.Effect<A, OctokitError>;
} & (C extends { request: Octokit['request'] } ? { request: Request } : object) &
	(C extends { auth: infer A extends Auth } ? { auth: ReturnType<typeof bindAuth<A>> } : object) &
	(C extends { rest: infer R } ? { rest: Rest<R> } : object) &
	(C extends Parameters<typeof bindGraphql>[0]
		? {
				graphql: Graphql &
					(C extends { graphql: { paginate: unknown } }
						? { paginate: ReturnType<typeof bindGraphqlPagination> }
						: object);
			}
		: object) &
	(C extends Pick<Octokit, 'paginate' | 'request'> ? ReturnType<typeof bindPagination> : object) &
	(C extends { rest: infer R } ? Pick<Rest<R>, Extract<keyof C, keyof R>> : object) &
	(C extends Pick<Octokit, 'hook'> ? { hook: ReturnType<typeof bindHook> } : object) &
	Pick<C, Extract<'log' | 'retry', keyof C>>;

export function fromOctokit<C extends object>(client: C): GitHubClient<C> {
	const raw = client as Partial<Octokit>;
	const facade = {
		use: <A>(callback: (client: C, signal: AbortSignal) => A | PromiseLike<A>) =>
			operation(async (signal) => callback(client, signal)),
	};
	if (raw.request) Object.assign(facade, { request: bindRequest({ request: raw.request }) });
	if (raw.auth) Object.assign(facade, { auth: bindAuth(raw as Pick<Octokit, 'auth'>) });
	if (raw.rest) {
		const rest = bindRest({ rest: raw.rest });
		Object.assign(facade, bindLegacy(raw as Pick<Octokit, 'rest'>, rest), { rest });
	}
	if (raw.hook) Object.assign(facade, { hook: bindHook(raw as Pick<Octokit, 'hook'>) });
	if (raw.graphql) Object.assign(facade, { graphql: bindGraphql({ graphql: raw.graphql }) });
	if (raw.request && raw.paginate) {
		Object.assign(facade, bindPagination(raw as Pick<Octokit, 'request' | 'paginate'>));
	}
	if (raw.log) Object.assign(facade, { log: raw.log });
	if (raw.retry) Object.assign(facade, { retry: raw.retry });
	return facade as GitHubClient<C>;
}

const serviceId = '@kjanat/effect-octokit/GitHub' as const;
const StandardService: Context.ServiceClass<
	GitHub,
	typeof serviceId,
	GitHubClient<Octokit>
> = Context.Service<GitHub, GitHubClient<Octokit>>()(serviceId);
export type GitHubOptions = ConstructorParameters<typeof Octokit>[0];
function readCredentialModeOfOptions(options?: GitHubOptions): ReadCredentialMode {
	if (options?.authStrategy || options?.request?.headers || options?.headers) return 'dynamic';
	if (typeof options?.auth === 'string' && options.auth.length) return 'token';
	return options?.auth ? 'dynamic' : 'anonymous';
}
export function makeGitHub(options?: GitHubOptions): Effect.Effect<GitHubClient<Octokit>, OctokitError> {
	return Effect.try({
		try: () =>
			recordReadCredentialMode(fromOctokit(new Octokit(options)), readCredentialModeOfOptions(options)),
		catch: classifyError,
	});
}

export class GitHub extends StandardService {
	static layer(options?: GitHubOptions) {
		return Layer.effect(GitHub, makeGitHub(options));
	}
	static layerToken(token: Secret, options?: GitHubOptions) {
		return Layer.effect(
			GitHub,
			Effect.suspend(() => makeGitHub({ ...options, auth: secretValue(token) })),
		);
	}
	static layerConfig(token = Config.Redacted('GITHUB_TOKEN'), options?: GitHubOptions) {
		return Layer.effect(
			GitHub,
			Effect.flatMap(token, (value) => makeGitHub({ ...options, auth: Redacted.value(value) })),
		);
	}
}
export const layerFromOctokit = (client: Octokit) => Layer.succeed(GitHub, fromOctokit(client));

export const layerFromConstructor = <Args extends unknown[]>(
	Constructor: new (...args: Args) => Octokit,
	...args: Args
) =>
	Layer.effect(
		GitHub,
		Effect.sync(() => fromOctokit(new Constructor(...args))),
	);

export const layerFor = <C extends object, I>(key: Context.Key<I, GitHubClient<C>>, client: C) =>
	Layer.succeed(key, fromOctokit(client));
