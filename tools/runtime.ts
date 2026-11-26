import * as BunRuntime from '@effect/platform-bun/BunRuntime';
import * as BunServices from '@effect/platform-bun/BunServices';
import type { Scope } from 'effect';
import { Effect, Schema, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

export function runMain<A, E>(program: Effect.Effect<A, E, BunServices.BunServices | Scope.Scope>) {
	BunRuntime.runMain(program.pipe(Effect.scoped, Effect.provide(BunServices.layer)));
}

class CommandFailed extends Schema.TaggedError<CommandFailed>()('CommandFailed', {
	command: Schema.String,
	exitCode: Schema.Number,
	output: Schema.String,
}) {
	override get message() {
		return `${this.command} exited with code ${this.exitCode}\n${this.output.trimEnd()}`;
	}
}

export const runCommand = Effect.fn('tools.runCommand')(function* (
	executable: string,
	args: readonly string[],
	options: Pick<ChildProcess.CommandOptions, 'cwd' | 'env' | 'stdin'> = {},
) {
	const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
	const child = yield* spawner.spawn(
		ChildProcess.make(executable, args, { ...options, extendEnv: true, stderr: 'inherit' }),
	);
	const [output, exitCode] = yield* Effect.all(
		[Stream.mkString(Stream.decodeText(child.stdout)), child.exitCode],
		{ concurrency: 'unbounded' },
	);
	if (exitCode !== 0) {
		return yield* new CommandFailed({ command: [executable, ...args].join(' '), exitCode, output });
	}
	return output;
}, Effect.scoped);
