import type { Scope } from 'effect';
import { Effect } from 'effect';
import type { Octokit } from 'octokit';
import { register } from '../effect/callbacks/index.ts';
import type { OctokitError } from '../effect/errors/index.ts';
import { toHookFailure } from '../effect/errors/index.ts';
import { operation } from '../effect/execution/index.ts';

declare const upstreamHook: Octokit['hook'];
type RequestBefore = Parameters<typeof upstreamHook.before<'request'>>[1];
type RequestAfter = Parameters<typeof upstreamHook.after<'request'>>[1];
type RequestErrorHook = Parameters<typeof upstreamHook.error<'request'>>[1];
type RequestWrap = Parameters<typeof upstreamHook.wrap<'request'>>[1];
type Options<N extends string> = N extends 'request' ? Parameters<RequestBefore>[0] : unknown;
type Result<N extends string> = N extends 'request' ? Parameters<RequestAfter>[0] : unknown;
type HookError<N extends string> = N extends 'request' ? Parameters<RequestErrorHook>[0] : unknown;
type Method<N extends string> = N extends 'request'
	? Parameters<RequestWrap>[0]
	: (options: unknown) => unknown;

export type Hooks = {
	<N extends string, E, R>(
		name: N | N[],
		method: (options: Options<N>, signal: AbortSignal) => Effect.Effect<Result<N>, E, R>,
		options?: Options<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<Result<N>, OctokitError, R>;
	<N extends string>(
		name: N | N[],
		method: (options: Options<N>, signal: AbortSignal) => Result<N> | PromiseLike<Result<N>>,
		options?: Options<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<Result<N>, OctokitError>;
	before<N extends string, A, E, R>(
		name: N,
		handler: (options: Options<N>) => Effect.Effect<A, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	after<N extends string, A, E, R>(
		name: N,
		handler: (result: Result<N>, options: Options<N>) => Effect.Effect<A, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	error<N extends string, E, R>(
		name: N,
		handler: (error: HookError<N>, options: Options<N>) => Effect.Effect<Result<N>, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	wrap<N extends string, E, R>(
		name: N,
		handler: (
			next: (options: Options<N>) => Effect.Effect<Result<N>, OctokitError>,
			options: Options<N>,
		) => Effect.Effect<Result<N>, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	wrapRaw<N extends string, E, R>(
		name: N,
		handler: (method: Method<N>, options: Options<N>) => Effect.Effect<Result<N>, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	remove: Octokit['hook']['remove'];
};

const isRequestOptions = (value: unknown): value is Options<'request'> =>
	typeof value === 'object' && value !== null && 'url' in value;

const isHookEffect = <A, E, R>(
	value: A | PromiseLike<A> | Effect.Effect<A, E, R>,
): value is Effect.Effect<A, E, R> => Effect.isEffect(value);

/** Bind scoped Effect handlers to an Octokit hook collection. */
export const bindHook = (client: Pick<Octokit, 'hook'>): Hooks => {
	const hook = client.hook;
	const invoke = <A, E, R>(
		name: string | string[],
		method: (options: unknown, signal: AbortSignal) => A | PromiseLike<A> | Effect.Effect<A, E, R>,
		options?: unknown,
		callerSignal?: AbortSignal,
	) =>
		Effect.flatMap(Effect.context<R>(), (context) =>
			operation(
				(signal) =>
					hook.call(
						client,
						Array.isArray(name) ? [...name] : name,
						(value) => {
							const result = method(value, signal);
							return isHookEffect(result) ? Effect.runPromiseWith(context)(result, { signal }) : result;
						},
						options,
					),
				callerSignal,
			),
		);
	return Object.assign(invoke, {
		before: <E, R>(name: string, handler: (options: unknown) => Effect.Effect<void, E, R>) =>
			register((callback: (options: unknown) => Promise<void>) => {
				hook.before(name, callback);
				return () => hook.remove(name, callback);
			}, handler),
		after: <E, R>(name: string, handler: (result: unknown, options: unknown) => Effect.Effect<void, E, R>) =>
			register((callback: (result: unknown, options: unknown) => Promise<void>) => {
				hook.after(name, callback);
				return () => hook.remove(name, callback);
			}, handler),
		error: <E, R>(
			name: string,
			handler: (error: unknown, options: unknown) => Effect.Effect<unknown, E, R>,
		) =>
			register((callback: (error: unknown, options: unknown) => Promise<unknown>) => {
				hook.error(name, callback);
				return () => hook.remove(name, callback);
			}, handler),
		wrap: <E, R>(
			name: string,
			handler: (
				next: (options: unknown) => Effect.Effect<unknown, OctokitError>,
				options: unknown,
			) => Effect.Effect<unknown, E, R>,
		) =>
			register(
				(callback: (method: (options: unknown) => unknown, options: unknown) => Promise<unknown>) => {
					const wrapped = (...args: Parameters<typeof callback>) =>
						callback(...args).catch((cause: unknown) => {
							throw toHookFailure(cause);
						});
					hook.wrap(name, wrapped);
					return () => hook.remove(name, wrapped);
				},
				(method, options) =>
					handler(
						(value) =>
							operation(
								async (signal) => {
									if (name !== 'request' || !isRequestOptions(value)) return method(value);
									const original = value.request?.signal;
									const combined = original ? AbortSignal.any([original, signal]) : signal;
									return method({ ...value, request: { ...value.request, signal: combined } });
								},
								name === 'request' && isRequestOptions(value) ? value.request?.signal : undefined,
							),
						options,
					),
			),
		wrapRaw: <E, R>(
			name: string,
			handler: (method: (options: unknown) => unknown, options: unknown) => Effect.Effect<unknown, E, R>,
		) =>
			register((callback: (method: (options: unknown) => unknown, options: unknown) => Promise<unknown>) => {
				hook.wrap(name, callback);
				return () => hook.remove(name, callback);
			}, handler),
		remove: hook.remove.bind(hook),
	}) as unknown as Hooks;
};
