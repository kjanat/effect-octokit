import { join, resolve } from 'node:path';
import { Console, Effect, FileSystem, Predicate, Schema } from 'effect';
import { version } from 'effect/package.json' with { type: 'json' };
import { runCommand, runMain, ToolValidationError } from './runtime.ts';

// Follow local component references in the operation, including the published response examples.
function at(value: unknown, ...path: string[]): unknown {
	return path.reduce<unknown>((node, key) => {
		if (!Predicate.isObject(node) || !Object.hasOwn(node, key))
			throw Error(`Missing OpenAPI field ${path.join('/')}`);
		return node[key];
	}, value);
}
function selectUser(spec: unknown) {
	const components: Record<string, Record<string, unknown>> = Object.create(null);
	function visit(node: unknown): void {
		if (Array.isArray(node)) {
			for (const child of node) visit(child);
			return;
		}
		if (!Predicate.isObject(node)) return;
		for (const [key, value] of Object.entries(node)) {
			if (key !== '$ref') {
				visit(value);
				continue;
			}
			if (typeof value !== 'string') throw Error('Invalid $ref');
			const match = /^#\/components\/([^/]+)\/([^/]+)$/.exec(value);
			if (!match) throw Error(`Unsupported reference ${value}`);
			const [, kind, id] = match;
			components[kind] ??= Object.create(null);
			const section = components[kind];
			if (Object.hasOwn(section, id)) continue;
			section[id] = at(spec, 'components', kind, id);
			visit(section[id]);
		}
	}
	const get = at(spec, 'paths', '/user', 'get');
	visit(get);
	return {
		openapi: at(spec, 'openapi'),
		info: at(spec, 'info'),
		servers: at(spec, 'servers'),
		paths: { '/user': { get } },
		components,
	};
}

runMain(
	Effect.gen(function* () {
		const input = process.argv[2];
		if (!input)
			return yield* new ToolValidationError({
				message: 'Usage: bun tools/probe-openapi.ts <bundled api.github.com.json> [openapigen executable]',
			});
		const file = resolve(input);
		const binary = process.argv[3];
		const fs = yield* FileSystem.FileSystem;
		const cwd = yield* fs.makeTempDirectoryScoped({ directory: import.meta.dirname, prefix: '.openapi-' });
		const generate = (spec: string, format: string) =>
			binary
				? runCommand(resolve(binary), ['-s', spec, '-f', format, '-n', 'GitHub'], { cwd })
				: runCommand(
						'bunx',
						[
							'--package',
							`@effect/openapi-generator@${version}`,
							'openapigen',
							'-s',
							spec,
							'-f',
							format,
							'-n',
							'GitHub',
						],
						{ cwd },
					);
		for (const format of ['httpclient', 'httpclient-type-only']) {
			yield* generate(file, format).pipe(
				Effect.matchEffect({
					onSuccess: (source) =>
						Console.log(format, 'full document generated', Buffer.byteLength(source), 'source bytes'),
					onFailure: (error) =>
						Console.log(format, 'full document failed:', error.message.split('\n').slice(0, 4).join('\n')),
				}),
			);
		}
		const spec = yield* fs
			.readFileString(file)
			.pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))));
		const slice = yield* Effect.try(() => selectUser(spec));
		yield* fs.writeFileString(join(cwd, 'slice.json'), JSON.stringify(slice));
		const source = yield* generate(join(cwd, 'slice.json'), 'httpclient');
		yield* fs.writeFileString(join(cwd, 'user.ts'), source);
		const examples = at(
			slice.paths['/user'].get,
			'responses',
			'200',
			'content',
			'application/json',
			'examples',
		);
		if (!Predicate.isObject(examples))
			return yield* new ToolValidationError({ message: 'Missing success examples' });
		const samples = Object.fromEntries(
			Object.entries(examples).map(([name, example]) => {
				const ref = at(example, '$ref');
				if (typeof ref !== 'string' || !ref.startsWith('#/components/examples/'))
					throw Error('Expected an example reference');
				return [name, at(slice.components, 'examples', ref.slice('#/components/examples/'.length), 'value')];
			}),
		);
		yield* fs.writeFileString(join(cwd, 'samples.json'), JSON.stringify(samples));
		yield* fs.writeFileString(
			join(cwd, 'probe.ts'),
			`
import {Effect} from 'effect';
import {HttpClient,HttpClientRequest,HttpClientResponse} from 'effect/http';
import {make} from './user.ts';
import samples from './samples.json' with {type:'json'};
for(const [name,body] of Object.entries(samples)){
	const mock=HttpClient.make(req=>Effect.succeed(HttpClientResponse.fromWeb(req,Response.json(body))));
	const client=HttpClient.mapRequest(mock,HttpClientRequest.prependUrl('https://api.github.com'));
	const result=await Effect.runPromiseExit(make(client).usersGetAuthenticated());
	console.log(name,result._tag,result._tag==='Failure'?String(result.cause):result.value?.login);
}
`,
		);
		yield* Console.log('GET /user generated', Buffer.byteLength(source), 'source bytes');
		yield* Console.log((yield* runCommand(process.execPath, ['probe.ts'], { cwd })).trim());
	}),
);
