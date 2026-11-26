import { Context, Effect } from 'effect';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import type { Hooks } from '../../src/octokit/hooks.ts';
import { expectEffect } from './assertions.ts';

declare const hooks: Hooks;
expectEffect(
	hooks.before('request', (options) =>
		Effect.sync(() => {
			options.headers.accept = 'application/json';
		}),
	),
);
expectEffect(hooks.after('request', (response) => Effect.sync(() => response.status)));
expectEffect(hooks.error('request', (error) => Effect.fail(error)));
// @ts-expect-error Request error recovery must return an Octokit response.
expectEffect(hooks.error('request', () => Effect.succeed('not a response')));
expectEffect(hooks.wrap('request', (request, options) => request(options)));
const result: Effect.Effect<unknown, OctokitError> = hooks('custom', (_options, signal) => {
	signal.throwIfAborted();
	return 42;
});

export { result };

// @ts-expect-error A custom hook can replace the method's numeric result.
const numberResult: Effect.Effect<number, OctokitError> = hooks('custom', () => 42);

export { numberResult };

class RequiredService extends Context.Service<RequiredService, string>()('test/RequiredService') {}
const withService: Effect.Effect<unknown, OctokitError, RequiredService> = hooks(
	'custom',
	() => RequiredService,
);
// @ts-expect-error The callback's required service is needed to run the invocation.
void Effect.runPromise(withService);
