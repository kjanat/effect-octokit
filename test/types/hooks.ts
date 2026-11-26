import { Context, Effect } from 'effect';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import type { Hooks } from '../../src/octokit/hooks.ts';

declare const hooks: Hooks;
hooks.before('request', (options) =>
	Effect.sync(() => {
		options.headers.accept = 'application/json';
	}),
);
hooks.after('request', (response) => Effect.sync(() => response.status));
hooks.error('request', (error) => Effect.fail(error));
// @ts-expect-error Request error recovery must return an Octokit response.
hooks.error('request', () => Effect.succeed('not a response'));
hooks.wrap('request', (request, options) => Effect.promise(() => Promise.resolve(request(options))));
const result: Effect.Effect<unknown, OctokitError> = hooks('custom', (_options, signal) => {
	signal.throwIfAborted();
	return 42;
});
void result;
// @ts-expect-error A custom hook can replace the method's numeric result.
const numberResult: Effect.Effect<number, OctokitError> = hooks('custom', () => 42);
void numberResult;
class RequiredService extends Context.Service<RequiredService, string>()('test/RequiredService') {}
const withService: Effect.Effect<unknown, OctokitError, RequiredService> = hooks(
	'custom',
	() => RequiredService,
);
// @ts-expect-error The callback's required service is needed to run the invocation.
Effect.runPromise(withService);
