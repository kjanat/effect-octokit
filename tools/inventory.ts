import * as cloud from '@octokit/plugin-enterprise-cloud';
import * as server from '@octokit/plugin-enterprise-server';
import { restEndpointMethods } from '@octokit/plugin-rest-endpoint-methods';
import { paginatingEndpoints as standalonePagination } from '@octokit/plugin-paginate-rest';
import { emitterEventNames } from '@octokit/webhooks';
import assert from 'node:assert/strict';
import { readdir, readFile, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Octokit } from 'octokit';

const base = dirname(fileURLToPath(import.meta.url));
const profile = JSON.parse(await readFile(join(base, 'package.json'), 'utf8'));
const { catalogs } = JSON.parse(await readFile(join(base, '../package.json'), 'utf8'));
const typePackages = new Set(['@octokit/types', '@octokit/openapi-types', '@octokit/openapi-webhooks-types']);
const directory = (name: string) => realpath(join(base, 'node_modules', name));

async function readExports() {
	const packages: Record<string, { version: string; values: string[] }> = {};
	for (const name of Object.keys(profile.devDependencies)) {
		if (name !== 'octokit' && !name.startsWith('@octokit/')) continue;
		const manifest = JSON.parse(await readFile(join(await directory(name), 'package.json'), 'utf8'));
		assert.equal(manifest.version, catalogs.research[name], `Reinstall the research profile for ${name}`);
		const values = typePackages.has(name) ? [] : Object.keys(await import(name)).sort();
		packages[name] = { version: manifest.version, values };
	}
	return packages;
}

async function readRoutes(consumer: string, baseDir?: string) {
	// Nested copies can expose different Endpoints interfaces in the same install.
	const require = createRequire(join(baseDir ?? (await directory(consumer)), 'package.json'));
	const manifestFile = require.resolve('@octokit/types/package.json');
	const { version }: { version: string } = JSON.parse(await readFile(manifestFile, 'utf8'));
	const file = join(dirname(manifestFile), 'dist-types/generated/Endpoints.d.ts');
	const source = await readFile(file, 'utf8');
	const body = /export interface Endpoints \{([\s\S]*?)\n\}/.exec(source);
	assert.ok(body, `Cannot locate Endpoints in ${file}`);
	const routes = Array.from(body[1].matchAll(/^\s*"([^"\n]+)":/gm), (match) => match[1]);
	assert.ok(routes.length && routes.every((route) => /^[A-Z]+ \S/.test(route)), file);
	assert.equal(new Set(routes).size, routes.length, file);
	return { version, routes };
}

export type MethodSpec = [string, Record<string, unknown>?, Record<string, unknown>?];
export type MethodTable = Record<string, Record<string, MethodSpec>>;
async function table(name: string, filename: string, baseDir?: string): Promise<MethodTable> {
	const file = join(baseDir ?? (await directory(name)), 'dist-src/generated', filename);
	return (await import(pathToFileURL(file).href)).default;
}

function verifyMethods(expected: MethodTable, actual: Record<string, object>) {
	assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), 'namespace mismatch');
	for (const [namespace, methods] of Object.entries(expected)) {
		assert.deepEqual(Object.keys(actual[namespace]).sort(), Object.keys(methods).sort(), namespace);
	}
}

async function readEnterprise(client: Octokit) {
	const profiles: Record<string, { pkg: string; filename: string; methods: MethodTable }> = {};
	for (const [name, plugin] of Object.entries({ ...cloud, ...server })) {
		const isCloud = name === 'enterpriseCloud';
		const match = /^enterpriseServer(\d+)(Admin)?$/.exec(name);
		if (!isCloud && !match) throw Error(`Unclassified enterprise export: ${name}`);
		const key = match ? match[1] + (match[2] ? '-admin' : '') : 'cloud';
		const pkg = isCloud ? '@octokit/plugin-enterprise-cloud' : '@octokit/plugin-enterprise-server';
		const filename = isCloud ? 'endpoints.js' : `ghe-${key}-endpoints.js`;
		const methods = await table(pkg, filename);
		verifyMethods(methods, plugin(client));
		profiles[key] = { pkg, filename, methods };
	}
	return profiles;
}

export async function collectInventory() {
	const client = new Octokit({
		request: {
			fetch() {
				throw Error('Unexpected network request during indexing');
			},
		},
	});
	const resolveUmbrella = createRequire(join(await directory('octokit'), 'package.json')).resolve;
	const methodPkg = '@octokit/plugin-rest-endpoint-methods',
		pagePkg = '@octokit/plugin-paginate-rest';
	// Both pinned plugins put the public entry one directory below the package root.
	const methodRoot = dirname(dirname(resolveUmbrella(methodPkg)));
	const pageRoot = dirname(dirname(resolveUmbrella(pagePkg)));
	const manifest = async (dir: string, name: string): Promise<string> => {
		const json = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
		assert.equal(json.name, name);
		return json.version;
	};
	const standardVersions: Record<string, string> = {
		[methodPkg]: await manifest(methodRoot, methodPkg),
		[pagePkg]: await manifest(pageRoot, pagePkg),
	};
	const endpoints = await table(methodPkg, 'endpoints.js', methodRoot);
	const standardPagination: string[] = (await import(pathToFileURL(resolveUmbrella(pagePkg)).href))
		.paginatingEndpoints;
	const standaloneEndpoints = await table(methodPkg, 'endpoints.js');
	verifyMethods(standaloneEndpoints, restEndpointMethods(client).rest);
	verifyMethods(endpoints, client.rest);
	const types: Record<string, Awaited<ReturnType<typeof readRoutes>>> = {};
	for (const name of [
		'octokit',
		'@octokit/request',
		'@octokit/plugin-rest-endpoint-methods',
		'@octokit/plugin-paginate-rest',
	]) {
		types[name] = await readRoutes(name);
	}
	types[`octokit → ${methodPkg}`] = await readRoutes(methodPkg, methodRoot);
	types[`octokit → ${pagePkg}`] = await readRoutes(pagePkg, pageRoot);
	const enterprise = await readEnterprise(client);
	const enterpriseTables = await readdir(
		join(await directory('@octokit/plugin-enterprise-server'), 'dist-src/generated'),
	);
	const exportedTables = new Set(Object.values(enterprise).map((profile) => profile.filename));
	const enterpriseUnexported = enterpriseTables
		.filter((file) => /^ghe-\d+(?:-admin)?-endpoints\.js$/.test(file) && !exportedTables.has(file))
		.sort();
	return {
		packages: await readExports(),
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
}
export type Inventory = Awaited<ReturnType<typeof collectInventory>>;
if (import.meta.main) console.log(JSON.stringify(await collectInventory()));
