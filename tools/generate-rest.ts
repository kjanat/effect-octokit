import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Schema } from 'effect';
import { generateRestDomains } from './generate-rest-domains.ts';
import type { Definition, Specification } from './rest-types.ts';
import { generateEndpoints, keyOfReference, operationSchemas, readOperations } from './rest-types.ts';

const revision = '0c949b6ae5e662b4f8bbb697f0a73bb543e400fc';
const sha256 = 'd4f76e375e011394bea25d9f33a360a1171e4c528cac0ca1dce192a6be95d38f';
const source = `github/rest-api-description@${revision}/descriptions/api.github.com/api.github.com.2026-03-10.json`;
const banner = `// @generated from ${source} by tools/generate-rest.ts.\n`;
const output = join(import.meta.dirname, '../src/generated');
const write = (file: string, value: string) => writeFile(join(output, file), `${banner + value}\n`);

const input = process.argv[2];
if (!input) throw Error(`Usage: bun tools/generate-rest.ts <${source}>`);
const bytes = await readFile(input);
if (createHash('sha256').update(bytes).digest('hex') !== sha256)
	throw Error(`Expected the pinned specification ${source}`);
const spec = Schema.decodeSync(Schema.fromJsonString(Schema.Unknown))(bytes.toString()) as Specification;
const routes = readOperations(spec);
const queryParametersByRoute = Object.fromEntries(
	routes
		.filter((r) => r.method !== 'get' && r.method !== 'head' && r.parameters.some((p) => p.in === 'query'))
		.map((r) => [r.route, r.parameters.filter((p) => p.in === 'query').map((p) => p.name)]),
);
const jsonBodyMethods: Record<string, string[]> = {};
for (const { route, jsonBody } of routes) {
	if (!jsonBody) continue;
	const separator = route.indexOf(' ');
	const path = route.slice(separator + 1);
	jsonBodyMethods[path] ??= [];
	jsonBodyMethods[path].push(route.slice(0, separator));
}
const directBodyRoutes = routes.filter((r) => r.directBody).map((r) => r.route);
await write(
	'transport.ts',
	`export const queryParametersByRoute: Readonly<Record<string, readonly string[]>> = ${JSON.stringify(queryParametersByRoute)};\nexport const jsonBodyMethods: Readonly<Record<string, readonly string[]>> = ${JSON.stringify(jsonBodyMethods)};\nexport const directBodyRoutes: readonly string[] = ${JSON.stringify(directBodyRoutes)};`,
);
const operationRoutes = Object.fromEntries(routes.map((r) => [r.op.operationId, r.route]));
if (Object.keys(operationRoutes).length !== routes.length) throw Error('Duplicate operation ID');
await write('routes.ts', `export const routes = ${JSON.stringify(operationRoutes, null, 2)} as const;`);
const webhookReferences: Record<string, string> = {};
for (const { post } of Object.values(spec['x-webhooks'])) {
	const event = post.operationId.split('/')[0].replaceAll('-', '_');
	const ref = post.requestBody?.content?.['application/json'].schema?.$ref;
	if (!event || !ref) throw Error(`Unknown webhook ${post.operationId}`);
	const component = keyOfReference(ref);
	const schema = spec.components.schemas[component];
	const action = schema.properties?.action?.enum?.[0] ?? schema.oneOf?.[0]?.properties?.action?.enum?.[0];
	const name = action ? `${event}.${String(action)}` : event;
	if (Object.hasOwn(webhookReferences, name)) throw Error(`Duplicate webhook ${name}`);
	webhookReferences[name] = component;
}
await write(
	'webhook-names.ts',
	`export const webhookNames = ${JSON.stringify(Object.keys(webhookReferences), null, 2)} as const;`,
);
await write('endpoints.ts', generateEndpoints(spec, undefined, webhookReferences));
function compact(d: Definition): Definition {
	const {
		$ref,
		nullable,
		type,
		format,
		properties,
		required,
		items,
		additionalProperties,
		allOf,
		anyOf,
		oneOf,
	} = d;
	return {
		$ref: $ref && keyOfReference($ref),
		type,
		nullable,
		enum: d.enum,
		format: format === 'binary' ? format : undefined,
		required,
		properties: properties && Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, compact(v)])),
		items: items && compact(items),
		additionalProperties:
			typeof additionalProperties === 'object' ? compact(additionalProperties) : additionalProperties,
		allOf: allOf?.map(compact),
		anyOf: anyOf?.map(compact),
		oneOf: oneOf?.map(compact),
	};
}
const components = Object.fromEntries(
	Object.entries(spec.components.schemas).map(([k, v]) => [k, compact(v)]),
);
// Keep /app independent of the REST and webhook component bundles.
const permissionFields = components['app-permissions'].properties;
if (!permissionFields) throw Error('Missing app-permissions properties');
const permissionLevels = Object.fromEntries(
	Object.entries(permissionFields).map(([name, field]) => {
		if (!field.enum?.length || field.enum.some((level) => typeof level !== 'string'))
			throw Error(`Expected permission levels for ${name}`);
		return [name, field.enum];
	}),
);
await write(
	'app-permissions.ts',
	`export const appPermissionLevels = ${JSON.stringify(permissionLevels)} as const;`,
);
const operations = Object.fromEntries(
	routes.map((r) => {
		const { parameters, response } = operationSchemas(spec, r);
		return [r.route, { parameters: compact(parameters), response: compact(response) }];
	}),
);
await generateRestDomains(
	join(output, 'rest'),
	banner,
	operationRoutes,
	operations,
	components,
	webhookReferences,
);
execFileSync(process.execPath, [
	'fmt',
	'--no-script',
	'--ignore-path=/dev/null',
	...['app-permissions.ts', 'endpoints.ts', 'routes.ts', 'webhook-names.ts', 'transport.ts'].map((f) =>
		join(output, f),
	),
]);
