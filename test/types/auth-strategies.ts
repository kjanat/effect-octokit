import type { Effect } from 'effect';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import { bindStrategy } from '../../src/octokit/auth/strategies.ts';

const custom = Object.assign(async (_options: { factory: () => string }) => 123, {
	hook: async (_options: { factory: () => string }) => 456,
});
const auth = bindStrategy(custom);
const result: Effect.Effect<number, OctokitError> = auth({ factory: () => 'ignored' });
const hookResult: Effect.Effect<number, OctokitError> = auth.hook({ factory: () => 'ignored' });
// @ts-expect-error The custom strategy returns a number, regardless of its factory option.
const wrong: Effect.Effect<string, OctokitError> = result;
// @ts-expect-error A hook also retains its actual result type.
const wrongHook: Effect.Effect<string, OctokitError> = hookResult;

export { wrong, wrongHook };
