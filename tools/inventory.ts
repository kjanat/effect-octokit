import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as cloud from '@octokit/plugin-enterprise-cloud';
import * as server from '@octokit/plugin-enterprise-server';
import { paginatingEndpoints as standalonePagination } from '@octokit/plugin-paginate-rest';
import { restEndpointMethods } from '@octokit/plugin-rest-endpoint-methods';
import { emitterEventNames } from '@octokit/webhooks';
import { Console, Effect, FileSystem, Schema } from 'effect';
import { Octokit } from 'octokit';
import root from '../package.json' with { type: 'json' };
import profile from './package.json' with { type: 'json' };
import { runMain } from './runtime.ts';

const base = dirname(fileURLToPath(import.meta.url));
const pins: Readonly<Record<string, string>> = root.catalogs.research;
const typePackages = new Set(['@octokit/types', '@octokit/openapi-types', '@octokit/openapi-webhooks-types']);
const directory = (name: string) =>
	FileSystem.FileSystem.use((fs) => fs.realPath(join(base, 'node_modules', name)));
const decodeManifest = Schema.decodeUnknownEffect(
	Schema.fromJsonString(Schema.Struct({ name: Schema.String, version: Schema.String })),
);
const manifestAt = (file: string) =>
	FileSystem.FileSystem.use((fs) => fs.readFileString(file).pipe(Effect.flatMap(decodeManifest)));
const loadModule = (specifier: string) => Effect.tryPromise(() => import(specifier));

const readExports = Effect.fn('inventory.readExports')(function* () {
	const packages: Record<string, { version: string; values: string[] }> = {};
	for (const name of Object.keys(profile.devDependencies)) {
		if (name !== 'octokit' && !name.startsWith('@octokit/')) continue;
		const manifest = yield* manifestAt(join(yield* directory(name), 'package.json'));
		if (manifest.version !== pins[name]) {
			return yield* Effect.fail(
				Error(
					`Reinstall the research profile for ${name}: expected ${pins[name]}, found ${manifest.version}`,
				),
			);
		}
		const values = typePackages.has(name) ? [] : Object.keys(yield* loadModule(name)).sort();
		packages[name] = { version: manifest.version, values };
	}
	return packages;
});

const readRoutes = Effect.fn('inventory.readRoutes')(function* (consumer: string, baseDir?: string) {
	const fs = yield* FileSystem.FileSystem;
	// Nested copies can expose different Endpoints interfaces in the same install.
	const require = createRequire(join(baseDir ?? (yield* directory(consumer)), 'package.json'));
	const manifestFile = yield* Effect.try(() => require.resolve('@octokit/types/package.json'));
	const { version } = yield* manifestAt(manifestFile);
	const file = join(dirname(manifestFile), 'dist-types/generated/Endpoints.d.ts');
	const source = yield* fs.readFileString(file);
	const body = /export interface Endpoints \{([\s\S]*?)\n\}/.exec(source);
	if (!body) return yield* Effect.fail(Error(`Cannot locate Endpoints in ${file}`));
	const routes = Array.from(body[1].matchAll(/^\s*"([^"\n]+)":/gm), (match) => match[1]);
	if (
		!routes.length ||
		routes.some((route) => !/^[A-Z]+ \S/.test(route)) ||
		new Set(routes).size !== routes.length
	) {
		return yield* Effect.fail(Error(`Invalid or duplicate endpoint declaration in ${file}`));
	}
	return { version, routes };
});

const MethodOptionsSchema = Schema.Record(Schema.String, Schema.Unknown);
const MethodSpecSchema = Schema.Tuple([
	Schema.String,
	Schema.optionalKey(MethodOptionsSchema),
	Schema.optionalKey(MethodOptionsSchema),
]);
const MethodTableSchema = Schema.Record(Schema.String, Schema.Record(Schema.String, MethodSpecSchema));
export type MethodSpec = typeof MethodSpecSchema.Type;
export type MethodTable = typeof MethodTableSchema.Type;
const decodeMethodTable = Schema.decodeUnknownEffect(MethodTableSchema);
const table = Effect.fn('inventory.table')(function* (name: string, filename: string, baseDir?: string) {
	const file = join(baseDir ?? (yield* directory(name)), 'dist-src/generated', filename);
	const module = yield* loadModule(pathToFileURL(file).href);
	return yield* decodeMethodTable(module.default);
});

function verifyMethods(expected: MethodTable, actual: Record<string, object>) {
	assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), 'namespace mismatch');
	for (const [namespace, methods] of Object.entries(expected)) {
		assert.deepEqual(Object.keys(actual[namespace]).sort(), Object.keys(methods).sort(), namespace);
	}
}

const readEnterprise = Effect.fn('inventory.readEnterprise')(function* (client: Octokit) {
	const profiles: Record<string, { pkg: string; filename: string; methods: MethodTable }> = {};
	for (const [name, plugin] of Object.entries({ ...cloud, ...server })) {
		const isCloud = name === 'enterpriseCloud';
		const match = /^enterpriseServer(\d+)(Admin)?$/.exec(name);
		if (!isCloud && !match) return yield* Effect.fail(Error(`Unclassified enterprise export: ${name}`));
		const key = match ? match[1] + (match[2] ? '-admin' : '') : 'cloud';
		const pkg = isCloud ? '@octokit/plugin-enterprise-cloud' : '@octokit/plugin-enterprise-server';
		const filename = isCloud ? 'endpoints.js' : `ghe-${key}-endpoints.js`;
		const methods = yield* table(pkg, filename);
		yield* Effect.try(() => verifyMethods(methods, plugin(client)));
		profiles[key] = { pkg, filename, methods };
	}
	return profiles;
});

export const collectInventory = Effect.fn('inventory.collect')(function* () {
	const fs = yield* FileSystem.FileSystem;
	const client = new Octokit({
		request: {
			fetch() {
				throw Error('Unexpected network request during indexing');
			},
		},
	});
	const resolveUmbrella = createRequire(join(yield* directory('octokit'), 'package.json')).resolve;
	const methodPkg = '@octokit/plugin-rest-endpoint-methods',
		pagePkg = '@octokit/plugin-paginate-rest';
	// Both pinned plugins put the public entry one directory below the package root.
	const methodRoot = dirname(dirname(yield* Effect.try(() => resolveUmbrella(methodPkg))));
	const pageRoot = dirname(dirname(yield* Effect.try(() => resolveUmbrella(pagePkg))));
	const manifest = Effect.fnUntraced(function* (dir: string, name: string) {
		const json = yield* manifestAt(join(dir, 'package.json'));
		if (json.name !== name) {
			return yield* Effect.fail(Error(`Expected ${name} at ${dir}, found ${json.name}`));
		}
		return json.version;
	});
	const standardVersions: Record<string, string> = {
		[methodPkg]: yield* manifest(methodRoot, methodPkg),
		[pagePkg]: yield* manifest(pageRoot, pagePkg),
	};
	const endpoints = yield* table(methodPkg, 'endpoints.js', methodRoot);
	const standardPagination: string[] = (yield* loadModule(
		pathToFileURL(yield* Effect.try(() => resolveUmbrella(pagePkg))).href,
	)).paginatingEndpoints;
	const standaloneEndpoints = yield* table(methodPkg, 'endpoints.js');
	yield* Effect.try(() => verifyMethods(standaloneEndpoints, restEndpointMethods(client).rest));
	yield* Effect.try(() => verifyMethods(endpoints, client.rest));
	const types: Record<string, Effect.Success<ReturnType<typeof readRoutes>>> = {};
	for (const name of [
		'octokit',
		'@octokit/request',
		'@octokit/plugin-rest-endpoint-methods',
		'@octokit/plugin-paginate-rest',
	]) {
		types[name] = yield* readRoutes(name);
	}
	types[`octokit → ${methodPkg}`] = yield* readRoutes(methodPkg, methodRoot);
	types[`octokit → ${pagePkg}`] = yield* readRoutes(pagePkg, pageRoot);
	const enterprise = yield* readEnterprise(client);
	const enterpriseTables = yield* fs.readDirectory(
		join(yield* directory('@octokit/plugin-enterprise-server'), 'dist-src/generated'),
	);
	const exportedTables = new Set(Object.values(enterprise).map((profile) => profile.filename));
	const enterpriseUnexported = enterpriseTables
		.filter((file) => /^ghe-\d+(?:-admin)?-endpoints\.js$/.test(file) && !exportedTables.has(file))
		.sort();
	return {
		packages: yield* readExports(),
		endpoints,
		types,
		paginatingEndpoints: standardPagination,
		standardVersions,
		standaloneEndpoints,
		standalonePagination,
		emitterEventNames,
		enterprise,
		enterpriseUnexported,
	};
});
export type Inventory = Effect.Success<ReturnType<typeof collectInventory>>;
if (import.meta.main) {
	runMain(Effect.flatMap(collectInventory(), (data) => Console.log(JSON.stringify(data))));
}
