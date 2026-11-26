import { Console, Effect, Schema } from 'effect';
import { runCommand, runMain, ToolValidationError } from './runtime.ts';

const flags = ['check', '--diagnostic-level=info', '--error-on-warnings'];
const decodeReport = Schema.decodeUnknownEffect(
	Schema.fromJsonString(
		Schema.Struct({
			summary: Schema.Struct({ infos: Schema.Int, warnings: Schema.Int, errors: Schema.Int }),
		}),
	),
);

runMain(
	Effect.gen(function* () {
		// Biome's exit status includes warnings and errors, but informational diagnostics also fail CI.
		const report = yield* runCommand('biome', [...flags, '--reporter=json', '.']).pipe(
			Effect.catchTag('CommandFailed', (failure) =>
				Effect.gen(function* () {
					yield* runCommand('biome', [...flags, '.']);
					return yield* failure;
				}),
			),
		);
		const { summary } = yield* decodeReport(report);
		if (summary.infos || summary.warnings || summary.errors) {
			yield* Console.log(yield* runCommand('biome', [...flags, '.']));
			return yield* new ToolValidationError({ message: 'Biome reported diagnostics' });
		}
		yield* Console.log('Biome: 0 errors, 0 warnings, 0 infos');
	}),
);
