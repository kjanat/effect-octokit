import type { Scope } from 'effect';
import { Effect, Predicate } from 'effect';
import type { Octokit } from 'octokit';
import { register } from '../effect/callbacks/index.ts';
import type { OctokitError } from '../effect/errors/index.ts';
import { toHookFailure } from '../effect/errors/index.ts';
import { operation } from '../effect/execution/index.ts';

declare const upstreamHook: Octokit['hook'];
type HookOptions<N extends string> = Parameters<Parameters<typeof upstreamHook.before<N>>[1]>[0];
type HookResult<N extends string> = Parameters<Parameters<typeof upstreamHook.after<N>>[1]>[0];
type HookError<N extends string> = Parameters<Parameters<typeof upstreamHook.error<N>>[1]>[0];
type HookMethod<N extends string> = Parameters<Parameters<typeof upstreamHook.wrap<N>>[1]>[0];

export type Hooks = {
	<N extends string, E, R>(
		name: N | N[],
		method: (options: HookOptions<N>, signal: AbortSignal) => Effect.Effect<HookResult<N>, E, R>,
		options?: HookOptions<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<HookResult<N>, OctokitError, R>;
	<N extends string>(
		name: N | N[],
		method: (options: HookOptions<N>, signal: AbortSignal) => HookResult<N> | PromiseLike<HookResult<N>>,
		options?: HookOptions<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<HookResult<N>, OctokitError>;
	before<N extends string, A, E, R>(
		name: N,
		handler: (options: HookOptions<N>) => Effect.Effect<A, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	after<N extends string, A, E, R>(
		name: N,
		handler: (result: HookResult<N>, options: HookOptions<N>) => Effect.Effect<A, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	error<N extends string, E, R>(
		name: N,
		handler: (error: HookError<N>, options: HookOptions<N>) => Effect.Effect<HookResult<N>, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	wrap<N extends string, E, R>(
		name: N,
		handler: (
			next: (options: HookOptions<N>) => Effect.Effect<HookResult<N>, OctokitError>,
			options: HookOptions<N>,
		) => Effect.Effect<HookResult<N>, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	wrapRaw<N extends string, E, R>(
		name: N,
		handler: (method: HookMethod<N>, options: HookOptions<N>) => Effect.Effect<HookResult<N>, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	remove: Octokit['hook']['remove'];
};

const isRequestOptions = (value: unknown): value is HookOptions<'request'> =>
	Predicate.isObject(value) && 'url' in value;

/** Bind scoped Effect handlers to an Octokit hook collection. */
export const bindHook = (client: Pick<Octokit, 'hook'>, receiver: object = client): Hooks => {
	const hook = client.hook;
	const invokeUpstreamHook = hook.bind(receiver);
	function invokeHook<N extends string, E, R>(
		name: N | N[],
		method: (options: HookOptions<N>, signal: AbortSignal) => Effect.Effect<HookResult<N>, E, R>,
		options?: HookOptions<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<HookResult<N>, OctokitError, R>;
	function invokeHook<N extends string>(
		name: N | N[],
		method: (options: HookOptions<N>, signal: AbortSignal) => HookResult<N> | PromiseLike<HookResult<N>>,
		options?: HookOptions<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<HookResult<N>, OctokitError>;
	function invokeHook<N extends string, E, R>(
		name: N | N[],
		method: (
			options: HookOptions<N>,
			signal: AbortSignal,
		) => HookResult<N> | PromiseLike<HookResult<N>> | Effect.Effect<HookResult<N>, E, R>,
		options?: HookOptions<N>,
		callerSignal?: AbortSignal,
	): Effect.Effect<HookResult<N>, OctokitError, R> {
		return Effect.flatMap(Effect.context<R>(), (context) =>
			operation(
				(signal) =>
					invokeUpstreamHook(
						Array.isArray(name) ? [...name] : name,
						async (value) => {
							const result = method(value, signal);
							return Effect.isEffect(result) ? Effect.runPromiseWith(context)(result, { signal }) : result;
						},
						options,
					),
				callerSignal,
			),
		);
	}
	return Object.assign(invokeHook, {
		before: <N extends string, A, E, R>(
			name: N,
			handler: (options: HookOptions<N>) => Effect.Effect<A, E, R>,
		) =>
			register(
				(callback: (options: HookOptions<N>) => Promise<void>) => {
					hook.before(name, callback);
					return () => hook.remove(name, callback);
				},
				(options) => Effect.asVoid(handler(options)),
			),
		after: <N extends string, A, E, R>(
			name: N,
			handler: (result: HookResult<N>, options: HookOptions<N>) => Effect.Effect<A, E, R>,
		) =>
			register(
				(callback: (result: HookResult<N>, options: HookOptions<N>) => Promise<void>) => {
					hook.after(name, callback);
					return () => hook.remove(name, callback);
				},
				(result, options) => Effect.asVoid(handler(result, options)),
			),
		error: <N extends string, E, R>(
			name: N,
			handler: (error: HookError<N>, options: HookOptions<N>) => Effect.Effect<HookResult<N>, E, R>,
		) =>
			register((callback: (error: HookError<N>, options: HookOptions<N>) => Promise<HookResult<N>>) => {
				hook.error(name, callback);
				return () => hook.remove(name, callback);
			}, handler),
		wrap: <N extends string, E, R>(
			name: N,
			handler: (
				next: (options: HookOptions<N>) => Effect.Effect<HookResult<N>, OctokitError>,
				options: HookOptions<N>,
			) => Effect.Effect<HookResult<N>, E, R>,
		) =>
			register(
				(callback: (method: HookMethod<N>, options: HookOptions<N>) => Promise<HookResult<N>>) => {
					const wrapped = (...args: Parameters<typeof callback>) =>
						callback(...args).catch((cause: unknown) => {
							throw toHookFailure(cause);
						});
					hook.wrap(name, wrapped);
					return () => hook.remove(name, wrapped);
				},
				(method: HookMethod<N>, options: HookOptions<N>) =>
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
		wrapRaw: <N extends string, E, R>(
			name: N,
			handler: (method: HookMethod<N>, options: HookOptions<N>) => Effect.Effect<HookResult<N>, E, R>,
		) =>
			register((callback: (method: HookMethod<N>, options: HookOptions<N>) => Promise<HookResult<N>>) => {
				hook.wrap(name, callback);
				return () => hook.remove(name, callback);
			}, handler),
		remove: hook.remove.bind(hook),
	});
};
