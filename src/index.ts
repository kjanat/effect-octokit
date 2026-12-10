import { Config, Context, Effect, Layer, Predicate, Redacted } from 'effect';
import { Octokit } from 'octokit';
import type { Secret } from './effect/credentials.ts';
import { secretValue } from './effect/credentials.ts';
import type { OctokitError } from './effect/errors/index.ts';
import { classifyError } from './effect/errors/index.ts';
import { operation } from './effect/execution/index.ts';
import { bindAuth } from './octokit/auth/index.ts';
import type { Request } from './octokit/client/index.ts';
import { bindRequest, isRequestInterface } from './octokit/client/index.ts';
import type { GraphqlOfClient } from './octokit/graphql/index.ts';
import { bindGraphql } from './octokit/graphql/index.ts';
import { bindHook } from './octokit/hooks.ts';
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

type Auth = (...args: never[]) => unknown;
const facadeCapabilityNames = [
	'use',
	'request',
	'auth',
	'rest',
	'hook',
	'graphql',
	'paginate',
	'pages',
	'items',
	'log',
	'retry',
] as const;
const facadeCapabilityKeys = new Set<PropertyKey>(facadeCapabilityNames);
type LegacyRestAliases<C, R> = Partial<
	Pick<Rest<R>, Exclude<Extract<keyof C, keyof R>, (typeof facadeCapabilityNames)[number]>>
>;
export type GitHubClient<C extends object> = {
	use<A>(callback: (client: C, signal: AbortSignal) => A | PromiseLike<A>): Effect.Effect<A, OctokitError>;
} & (C extends { request: Octokit['request'] } ? { request: Request } : object) &
	(C extends { auth: infer A extends Auth } ? { auth: ReturnType<typeof bindAuth<A>> } : object) &
	(C extends { rest: infer R extends object } ? { rest: Rest<R> } : object) &
	(C extends Parameters<typeof bindGraphql>[0] ? { graphql: GraphqlOfClient<C> } : object) &
	(C extends Pick<Octokit, 'paginate' | 'request'> ? ReturnType<typeof bindPagination> : object) &
	(C extends { rest: infer R extends object } ? LegacyRestAliases<C, R> : object) &
	(C extends Pick<Octokit, 'hook'> ? { hook: ReturnType<typeof bindHook> } : object) &
	Pick<C, Extract<'log' | 'retry', keyof C>>;

function isFunction(value: unknown): value is (...args: never[]) => unknown {
	return Predicate.isFunction(value);
}

function isHookCollection(value: unknown): value is Octokit['hook'] {
	return (
		Predicate.isFunction(value) &&
		Predicate.hasProperty(value, 'before') &&
		Predicate.isFunction(value.before) &&
		Predicate.hasProperty(value, 'after') &&
		Predicate.isFunction(value.after) &&
		Predicate.hasProperty(value, 'error') &&
		Predicate.isFunction(value.error) &&
		Predicate.hasProperty(value, 'wrap') &&
		Predicate.isFunction(value.wrap) &&
		Predicate.hasProperty(value, 'remove') &&
		Predicate.isFunction(value.remove)
	);
}

function isGraphqlClient(value: unknown): value is Octokit['graphql'] {
	return isRequestInterface(value);
}

function hasRestPagination(client: object): client is Pick<Octokit, 'paginate' | 'request'> {
	const value: unknown = Reflect.get(client, 'paginate');
	return (
		isRequestInterface(Reflect.get(client, 'request')) &&
		Predicate.isFunction(value) &&
		Predicate.hasProperty(value, 'iterator') &&
		Predicate.isFunction(value.iterator)
	);
}

function bindRestAndLegacyAliases(client: object, rawRest: object) {
	const rest = bindRest({ rest: rawRest });
	return { ...bindLegacy(client, rawRest, rest, facadeCapabilityKeys), rest };
}

export function fromOctokit<C extends object>(client: C): GitHubClient<C>;
export function fromOctokit(client: object): object {
	const request: unknown = Reflect.get(client, 'request');
	const auth: unknown = Reflect.get(client, 'auth');
	const rest: unknown = Reflect.get(client, 'rest');
	const hook: unknown = Reflect.get(client, 'hook');
	const graphql: unknown = Reflect.get(client, 'graphql');
	return {
		use: <A>(callback: (client: object, signal: AbortSignal) => A | PromiseLike<A>) =>
			operation(async (signal) => callback(client, signal)),
		...(isRequestInterface(request) ? { request: bindRequest({ request }) } : {}),
		...(isFunction(auth) ? { auth: bindAuth({ auth: auth.bind(client) }) } : {}),
		...(Predicate.isObjectOrArray(rest) ? bindRestAndLegacyAliases(client, rest) : {}),
		...(isHookCollection(hook) ? { hook: bindHook({ hook }, client) } : {}),
		...(isGraphqlClient(graphql) ? { graphql: bindGraphql({ graphql }) } : {}),
		...(hasRestPagination(client) ? bindPagination(client) : {}),
		...(Predicate.hasProperty(client, 'log') ? { log: client.log } : {}),
		...(Predicate.hasProperty(client, 'retry') ? { retry: client.retry } : {}),
	};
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
