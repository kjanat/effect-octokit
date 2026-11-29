import type { App } from '@octokit/app';
import { App as SDKApp } from '@octokit/app';
import type { Webhooks } from '@octokit/webhooks';
import type { EmitterWebhookEvent, EmitterWebhookEventName } from '@octokit/webhooks/types';
import type { Scope } from 'effect';
import { Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import type { Secret } from '../../effect/credentials.ts';
import { secretValue } from '../../effect/credentials.ts';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';
import { fromIterator } from '../../effect/streams/index.ts';
import type { GitHubClient, GitHubOptions } from '../../index.ts';
import { fromOctokit } from '../../index.ts';
import type { OAuthFacade } from '../oauth/index.ts';
import { fromOAuthApp } from '../oauth/index.ts';
import { fromWebhooks } from '../webhooks/index.ts';

type AppLike = Pick<
	App,
	| 'octokit'
	| 'log'
	| 'oauth'
	| 'webhooks'
	| 'getInstallationOctokit'
	| 'getInstallationUrl'
	| 'eachInstallation'
	| 'eachRepository'
>;

type Row<F extends (...args: never[]) => AsyncIterable<{ octokit: object }>> = Awaited<
	ReturnType<F> extends AsyncIterable<infer A> ? A : never
>;
type WrappedRow<A> = A extends { octokit: object }
	? Omit<A, 'octokit'> & { octokit: GitHubClient<A['octokit']> }
	: never;
type InstallationRow<T extends AppLike> = WrappedRow<Row<T['eachInstallation']['iterator']>>;
type RepositoryRow<T extends AppLike> = WrappedRow<Row<T['eachRepository']['iterator']>>;
// biome-ignore lint/suspicious/noConfusingVoidType: upstream accepts synchronous listeners with no return value.
type Callback<A, E = never, R = never> = (row: A) => Effect.Effect<unknown, E, R> | Promise<unknown> | void;
export type AppFacade<T extends AppLike> = {
	readonly raw: T;
	octokit: GitHubClient<T['octokit']>;
	log: T['log'];
	onWebhook<N extends EmitterWebhookEventName, E, R>(
		names: N | N[],
		handler: (
			event: EmitterWebhookEvent<N> & { octokit: GitHubClient<T['octokit']> },
		) => Effect.Effect<unknown, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	readonly oauth: OAuthFacade<T['oauth']>;
	readonly webhooks: ReturnType<typeof fromWebhooks<T['webhooks'] extends Webhooks<infer U> ? U : never>>;
	getInstallationOctokit(
		id: number,
	): Effect.Effect<GitHubClient<Awaited<ReturnType<T['getInstallationOctokit']>>>, OctokitError>;
	getInstallationUrl(options?: Parameters<T['getInstallationUrl']>[0]): Effect.Effect<string, OctokitError>;
	eachInstallation: (<E = never, R = never>(
		callback: Callback<InstallationRow<T>, E, R>,
	) => Effect.Effect<void, OctokitError | E, R>) & {
		iterator(): Stream.Stream<InstallationRow<T>, OctokitError>;
	};
	eachRepository: {
		<E = never, R = never>(
			callback: Callback<RepositoryRow<T>, E, R>,
		): Effect.Effect<void, OctokitError | E, R>;
		<E = never, R = never>(
			query: NonNullable<Parameters<T['eachRepository']['iterator']>[0]>,
			callback: Callback<RepositoryRow<T>, E, R>,
		): Effect.Effect<void, OctokitError | E, R>;
		iterator(
			query?: Parameters<T['eachRepository']['iterator']>[0],
		): Stream.Stream<RepositoryRow<T>, OctokitError>;
	};
};

export const fromApp = <T extends AppLike>(app: T): AppFacade<T> => {
	const eachInstallationIterator = () =>
		fromIterator(() => app.eachInstallation.iterator()).pipe(
			Stream.map(({ octokit, ...row }) => ({ ...row, octokit: fromOctokit(octokit) })),
		);
	const eachRepositoryIterator = (query?: Parameters<T['eachRepository']['iterator']>[0]) =>
		fromIterator(() => app.eachRepository.iterator(query)).pipe(
			Stream.map(({ octokit, ...row }) => ({ ...row, octokit: fromOctokit(octokit) })),
		);
	type RepositoryRow = Stream.Success<ReturnType<typeof eachRepositoryIterator>>;
	type RepositoryCallback = Callback<RepositoryRow>;
	const invoke = <A, E, R>(callback: Callback<A, E, R>, row: A) =>
		Effect.try({
			try: (): Effect.Effect<unknown, E | OctokitError, R> => {
				const result = callback(row);
				return Effect.isEffect(result) ? result : operation(() => Promise.resolve(result));
			},
			catch: classifyError,
		}).pipe(Effect.flatten);
	function eachRepository(callback: RepositoryCallback): Effect.Effect<void, OctokitError>;
	function eachRepository(
		query: NonNullable<Parameters<T['eachRepository']['iterator']>[0]>,
		callback: RepositoryCallback,
	): Effect.Effect<void, OctokitError>;
	function eachRepository(
		...args:
			[RepositoryCallback] | [NonNullable<Parameters<T['eachRepository']['iterator']>[0]>, RepositoryCallback]
	) {
		return args.length === 1
			? Stream.runForEach(eachRepositoryIterator(), (row) => invoke(args[0], row))
			: Stream.runForEach(eachRepositoryIterator(args[0]), (row) => invoke(args[1], row));
	}
	return {
		raw: app,
		octokit: fromOctokit(app.octokit),
		log: app.log,
		onWebhook: <N extends EmitterWebhookEventName, E, R>(
			names: N | N[],
			handler: (
				event: EmitterWebhookEvent<N> & { octokit: GitHubClient<T['octokit']> },
			) => Effect.Effect<unknown, E, R>,
		) =>
			fromWebhooks(app.webhooks).on(names, (event) =>
				handler({ ...event, octokit: fromOctokit(event.octokit as T['octokit']) }),
			),
		get oauth() {
			return fromOAuthApp(app.oauth);
		},
		get webhooks() {
			return fromWebhooks(app.webhooks);
		},
		getInstallationOctokit: (id: number) =>
			operation(() => app.getInstallationOctokit(id)).pipe(Effect.map(fromOctokit)),
		getInstallationUrl: (options?: Parameters<T['getInstallationUrl']>[0]) =>
			operation(() => app.getInstallationUrl(options)),
		eachInstallation: Object.assign(
			(callback: Callback<Stream.Success<ReturnType<typeof eachInstallationIterator>>>) =>
				Stream.runForEach(eachInstallationIterator(), (row) => invoke(callback, row)),
			{ iterator: eachInstallationIterator },
		),
		eachRepository: Object.assign(eachRepository, { iterator: eachRepositoryIterator }),
	} as unknown as AppFacade<T>;
};

export { App } from 'octokit';

export interface AppOptions {
	appId: string | number;
	privateKey: Secret;
	webhooks?: { secret: Secret };
	oauth?: { clientId: string; clientSecret: Secret; allowSignup?: boolean };
	clientOptions?: GitHubOptions;
	log?: ConstructorParameters<typeof SDKApp>[0]['log'];
}

export const makeApp = (
	options: AppOptions,
): Effect.Effect<AppFacade<SDKApp<{ Octokit: typeof Octokit }>>, OctokitError> =>
	Effect.try({
		try: () =>
			fromApp(
				new SDKApp({
					appId: options.appId,
					privateKey: secretValue(options.privateKey),
					Octokit: options.clientOptions ? Octokit.defaults(options.clientOptions) : Octokit,
					log: options.log,
					webhooks: options.webhooks && { secret: secretValue(options.webhooks.secret) },
					oauth: options.oauth && { ...options.oauth, clientSecret: secretValue(options.oauth.clientSecret) },
				}),
			),
		catch: classifyError,
	});
