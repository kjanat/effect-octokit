import type { App } from '@octokit/app';
import { Effect, Stream } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';
import { fromIterator } from '../../effect/streams/index.ts';
import type { GitHubClient } from '../../index.ts';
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
	octokit: GitHubClient<T['octokit']>;
	log: T['log'];
	readonly oauth: OAuthFacade<T['oauth']>;
	readonly webhooks: ReturnType<
		typeof fromWebhooks<T['webhooks'] extends import('@octokit/webhooks').Webhooks<infer U> ? U : never>
	>;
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
		Effect.try({ try: () => callback(row), catch: classifyError }).pipe(
			Effect.flatMap((result): Effect.Effect<unknown, E | OctokitError, R> =>
				Effect.isEffect(result) ? result : operation(() => Promise.resolve(result)),
			),
		);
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
		octokit: fromOctokit(app.octokit),
		log: app.log,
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
