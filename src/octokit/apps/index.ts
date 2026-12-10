import type {
	App,
	EachInstallationInterface,
	EachRepositoryInterface,
	GetInstallationOctokitInterface,
	GetInstallationUrlInterface,
} from '@octokit/app';
import { App as SDKApp } from '@octokit/app';
import type { ClientType, Options as OAuthAppOptionsOfClientType } from '@octokit/oauth-app';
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
import type { OAuthFacadeOf, OAuthLike } from '../oauth/index.ts';
import { fromOAuthApp } from '../oauth/index.ts';
import type { WebhookDispatcher } from '../webhooks/index.ts';
import { fromWebhooks } from '../webhooks/index.ts';

type OAuthAppOptions = OAuthAppOptionsOfClientType<ClientType>;

export interface AppLike<AppOctokit extends object, OAuthOptions extends OAuthAppOptions> {
	octokit: AppOctokit;
	log: App['log'];
	oauth: OAuthLike<OAuthOptions>;
	webhooks: WebhookDispatcher<{ octokit: AppOctokit }>;
	getInstallationOctokit: GetInstallationOctokitInterface<AppOctokit>;
	getInstallationUrl: GetInstallationUrlInterface;
	eachInstallation: EachInstallationInterface<AppOctokit>;
	eachRepository: EachRepositoryInterface<AppOctokit>;
}

type EachRepositoryQuery = NonNullable<Parameters<EachRepositoryInterface<object>['iterator']>[0]>;
// biome-ignore lint/suspicious/noConfusingVoidType: upstream accepts synchronous listeners with no return value.
type Callback<A, E = never, R = never> = (row: A) => Effect.Effect<unknown, E, R> | Promise<unknown> | void;

type IteratedRow<Iterator> = Iterator extends (...args: never[]) => AsyncIterable<infer Row> ? Row : never;
type RowWithClient<Row, AppOctokit extends object> = Omit<Row, 'octokit'> & {
	octokit: GitHubClient<AppOctokit>;
};
export type InstallationRow<AppOctokit extends object> = RowWithClient<
	IteratedRow<EachInstallationInterface<AppOctokit>['iterator']>,
	AppOctokit
>;
export type RepositoryRow<AppOctokit extends object> = RowWithClient<
	IteratedRow<EachRepositoryInterface<AppOctokit>['iterator']>,
	AppOctokit
>;

export type EachInstallationFacade<AppOctokit extends object> = (<E = never, R = never>(
	callback: Callback<InstallationRow<AppOctokit>, E, R>,
) => Effect.Effect<void, OctokitError | E, R>) & {
	iterator(): Stream.Stream<InstallationRow<AppOctokit>, OctokitError>;
};

export interface EachRepositoryFacade<AppOctokit extends object> {
	<E = never, R = never>(
		callback: Callback<RepositoryRow<AppOctokit>, E, R>,
	): Effect.Effect<void, OctokitError | E, R>;
	<E = never, R = never>(
		query: EachRepositoryQuery,
		callback: Callback<RepositoryRow<AppOctokit>, E, R>,
	): Effect.Effect<void, OctokitError | E, R>;
	readonly iterator: (query?: EachRepositoryQuery) => Stream.Stream<RepositoryRow<AppOctokit>, OctokitError>;
}

export interface AppFacadeOf<
	AppOctokit extends object,
	OAuthOptions extends OAuthAppOptions,
	Raw extends object = AppLike<AppOctokit, OAuthOptions>,
> {
	readonly raw: Raw;
	readonly octokit: GitHubClient<AppOctokit>;
	readonly log: App['log'];
	readonly onWebhook: <N extends EmitterWebhookEventName, E, R>(
		names: N | N[],
		handler: (
			event: EmitterWebhookEvent<N> & { octokit: GitHubClient<AppOctokit> },
		) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R | Scope.Scope>;
	readonly oauth: OAuthFacadeOf<OAuthOptions>;
	readonly webhooks: ReturnType<typeof fromWebhooks<{ octokit: AppOctokit }>>;
	readonly getInstallationOctokit: (id: number) => Effect.Effect<GitHubClient<AppOctokit>, OctokitError>;
	readonly getInstallationUrl: (
		options?: Parameters<GetInstallationUrlInterface>[0],
	) => Effect.Effect<string, OctokitError>;
	readonly eachInstallation: EachInstallationFacade<AppOctokit>;
	readonly eachRepository: EachRepositoryFacade<AppOctokit>;
}

export function fromApp<
	AppOctokit extends object,
	OAuthOptions extends OAuthAppOptions,
	Raw extends AppLike<AppOctokit, OAuthOptions> = AppLike<AppOctokit, OAuthOptions>,
>(app: AppLike<AppOctokit, OAuthOptions> & Raw): AppFacadeOf<AppOctokit, OAuthOptions, Raw> {
	const eachInstallationIterator = () =>
		fromIterator(() => app.eachInstallation.iterator()).pipe(
			Stream.map(({ octokit, ...row }) => ({ ...row, octokit: fromOctokit(octokit) })),
		);
	const eachRepositoryIterator = (query?: EachRepositoryQuery) =>
		fromIterator(() => app.eachRepository.iterator(query)).pipe(
			Stream.map(({ octokit, ...row }) => ({ ...row, octokit: fromOctokit(octokit) })),
		);
	const invokeCallback = <A, E, R>(callback: Callback<A, E, R>, row: A) =>
		Effect.try({
			try: (): Effect.Effect<unknown, E | OctokitError, R> => {
				const result = callback(row);
				return Effect.isEffect(result) ? result : operation(() => Promise.resolve(result));
			},
			catch: classifyError,
		}).pipe(Effect.flatten);
	function eachRepository<E = never, R = never>(
		callback: Callback<RepositoryRow<AppOctokit>, E, R>,
	): Effect.Effect<void, OctokitError | E, R>;
	function eachRepository<E = never, R = never>(
		query: EachRepositoryQuery,
		callback: Callback<RepositoryRow<AppOctokit>, E, R>,
	): Effect.Effect<void, OctokitError | E, R>;
	function eachRepository<E, R>(
		...args:
			| [Callback<RepositoryRow<AppOctokit>, E, R>]
			| [EachRepositoryQuery, Callback<RepositoryRow<AppOctokit>, E, R>]
	): Effect.Effect<void, OctokitError | E, R> {
		return args.length === 1
			? Stream.runForEach(eachRepositoryIterator(), (row) => invokeCallback(args[0], row))
			: Stream.runForEach(eachRepositoryIterator(args[0]), (row) => invokeCallback(args[1], row));
	}
	const eachInstallation = <E = never, R = never>(
		callback: Callback<InstallationRow<AppOctokit>, E, R>,
	): Effect.Effect<void, OctokitError | E, R> =>
		Stream.runForEach(eachInstallationIterator(), (row) => invokeCallback(callback, row));
	return {
		raw: app,
		octokit: fromOctokit(app.octokit),
		log: app.log,
		onWebhook: <N extends EmitterWebhookEventName, E, R>(
			names: N | N[],
			handler: (
				event: EmitterWebhookEvent<N> & { octokit: GitHubClient<AppOctokit> },
			) => Effect.Effect<unknown, E, R>,
		) =>
			fromWebhooks<{ octokit: AppOctokit }>(app.webhooks).on(names, (event) =>
				handler({ ...event, octokit: fromOctokit(event.octokit) }),
			),
		get oauth() {
			return fromOAuthApp(app.oauth);
		},
		get webhooks() {
			return fromWebhooks<{ octokit: AppOctokit }>(app.webhooks);
		},
		getInstallationOctokit: (id: number) =>
			operation(() => app.getInstallationOctokit(id)).pipe(Effect.map(fromOctokit)),
		getInstallationUrl: (options?: Parameters<GetInstallationUrlInterface>[0]) =>
			operation(() => app.getInstallationUrl(options)),
		eachInstallation: Object.assign(eachInstallation, { iterator: eachInstallationIterator }),
		eachRepository: Object.assign(eachRepository, { iterator: eachRepositoryIterator }),
	};
}

type AppOctokitOf<T> = T extends { octokit: infer AppOctokit extends object } ? AppOctokit : never;
type AppOAuthOptionsOf<T> = T extends { oauth: OAuthLike<infer OAuthOptions> } ? OAuthOptions : never;
export type AppFacade<T extends object> = AppFacadeOf<AppOctokitOf<T>, AppOAuthOptionsOf<T>, T>;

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
