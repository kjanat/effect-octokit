// Exercise npm's directory publish path against a private loopback registry.

import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { Console, Effect, FileSystem, Schema } from 'effect';
import { runCommand, runMain, ToolValidationError } from './runtime.ts';

const digest = (bytes: Uint8Array) => createHash('sha512').update(bytes).digest('base64');
const decodePackageManifest = Schema.decodeUnknownEffect(
	Schema.fromJsonString(Schema.Struct({ name: Schema.String, version: Schema.String })),
);
const isPublishedDocument = Schema.is(
	Schema.Struct({
		versions: Schema.Record(Schema.String, Schema.Struct({ name: Schema.String })),
		_attachments: Schema.Record(Schema.String, Schema.Struct({ data: Schema.String })),
	}),
);

runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const [input] = process.argv.slice(2);
		if (!input) return yield* new ToolValidationError({ message: 'Pass the npm release tarball path' });
		const temp = yield* fs.makeTempDirectoryScoped({ prefix: 'octokit-publish-' });
		const archive = resolve(input);
		const expected = digest(yield* fs.readFile(archive));
		yield* runCommand('tar', ['-xzf', archive, '-C', temp]);
		const cwd = join(temp, 'package');
		const pkg = yield* decodePackageManifest(yield* fs.readFileString(join(cwd, 'package.json')));
		let received: string | undefined;
		const registry = yield* Effect.acquireRelease(
			Effect.sync(() =>
				Bun.serve({
					hostname: '127.0.0.1',
					port: 0,
					async fetch(request) {
						if (
							decodeURIComponent(new URL(request.url).pathname) !== `/${pkg.name}` ||
							request.method !== 'PUT'
						) {
							return Response.json({ error: 'not found' }, { status: 404 });
						}
						const body: unknown = await request.json();
						if (!isPublishedDocument(body)) {
							return Response.json({ error: 'unexpected document' }, { status: 400 });
						}
						const attachments = Object.values(body._attachments);
						if (body.versions[pkg.version]?.name !== pkg.name || attachments.length !== 1) {
							return Response.json({ error: 'unexpected package' }, { status: 400 });
						}
						received = digest(Buffer.from(attachments[0].data, 'base64'));
						return Response.json({ ok: true }, { status: 201 });
					},
				}),
			),
			(server) => Effect.promise(() => server.stop(true)),
		);
		const origin = registry.url.origin;
		const userconfig = join(temp, 'npmrc');
		yield* fs.writeFileString(
			userconfig,
			`registry=${origin}/\n@kjanat:registry=${origin}/\n//127.0.0.1:${registry.port}/:_authToken=local-fixture\n`,
		);
		yield* runCommand(
			'npm',
			[
				'publish',
				'--workspaces=false',
				'--access',
				'public',
				'--ignore-scripts',
				'--provenance=false',
				'--registry',
				origin,
				'--userconfig',
				userconfig,
			],
			{ cwd },
		);
		if (received !== expected) {
			return yield* new ToolValidationError({
				message: 'Registry upload differs from verified release tarball',
			});
		}
		yield* Console.log(`Loopback registry received ${pkg.name}@${pkg.version} with matching SHA-512`);
	}),
);
