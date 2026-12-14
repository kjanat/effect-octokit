import { Effect, Schema } from 'effect';
import type { Definition } from './generated/definition.ts';
import type { Endpoints, WebhookPayloads } from './generated/endpoints.ts';
import { routes } from './generated/routes.ts';
import metadata from './generated/schemas.json' with { type: 'json' };
import type { GitHubError, GitHubResponse } from './index.ts';
import { GitHub } from './index.ts';

export type { Components, Endpoints, WebhookPayloads } from './generated/endpoints.ts';
export { routes };

const specifications = metadata as unknown as {
	components: Record<string, Definition>;
	operations: Record<string, { parameters: Definition; response: Definition }>;
	webhookReferences: Record<string, string>;
};
const componentSchemas = new Map<string, Schema.Codec<unknown>>();
function reference(name: string): Schema.Codec<unknown> {
	const cached = componentSchemas.get(name);
	if (cached) return cached;
	const schema = Schema.suspend(() => compile(specifications.components[name]));
	componentSchemas.set(name, schema);
	return schema;
}

function compile(definition: Definition): Schema.Codec<unknown> {
	if (definition.nullable) return Schema.NullOr(compile({ ...definition, nullable: false }));
	if (definition.$ref) return reference(definition.$ref);
	if (definition.enum?.length)
		return Schema.Union(
			definition.enum.map((value) => (value === null ? Schema.Null : Schema.Literal(value))),
		);
	if (definition.allOf) {
		const checks = definition.allOf.map((member) => Schema.is(compile(member)));
		return Schema.Unknown.check(
			Schema.makeFilter(
				(value) => checks.every((check) => check(value)) || 'Expected all schema conditions to match',
			),
		);
	}
	const alternatives = definition.oneOf ?? definition.anyOf;
	if (alternatives) return Schema.Union(alternatives.map(compile));
	if (definition.format === 'binary') return Schema.Uint8Array;
	if (definition.properties) {
		const fields: Record<string, Schema.Codec<unknown> | Schema.optionalKey<Schema.Codec<unknown>>> = {};
		for (const [name, field] of Object.entries(definition.properties)) {
			const schema = compile(field);
			fields[name] = definition.required?.includes(name) ? schema : Schema.optionalKey(schema);
		}
		return Schema.StructWithRest(Schema.Struct(fields), [Schema.Record(Schema.String, Schema.Unknown)]);
	}
	switch (definition.type) {
		case 'array':
			return Schema.Array(compile(definition.items ?? {}));
		case 'object':
			return Schema.Record(
				Schema.String,
				typeof definition.additionalProperties === 'object'
					? compile(definition.additionalProperties)
					: Schema.Unknown,
			);
		case 'string':
			return Schema.String;
		case 'integer':
			return Schema.Int;
		case 'boolean':
			return Schema.Boolean;
		case 'number':
			return Schema.Finite;
		case 'null':
			return Schema.Null;
		case 'undefined':
			return Schema.Undefined;
		default:
			return Schema.Unknown;
	}
}
function requestParameters(definition: Definition) {
	const keys = new Set<string>();
	function collectFields(schema: Definition) {
		if (schema.$ref) return collectFields(specifications.components[schema.$ref]);
		for (const key of Object.keys(schema.properties ?? {})) keys.add(key);
		schema.allOf?.forEach(collectFields);
		schema.oneOf?.forEach(collectFields);
		schema.anyOf?.forEach(collectFields);
	}
	collectFields(definition);
	return Schema.Record(Schema.String, Schema.Unknown)
		.pipe(Schema.decodeTo(compile(definition)))
		.check(
			Schema.makeFilter((value) => {
				if (!value || typeof value !== 'object') return false;
				const extra = Object.keys(value).find((key) => !keys.has(key));
				return extra === undefined || `Unexpected request field: ${extra}`;
			}),
		);
}

export function webhookSchema<K extends keyof WebhookPayloads>(key: K): Schema.Codec<WebhookPayloads[K]> {
	return reference(specifications.webhookReferences[key]) as Schema.Codec<WebhookPayloads[K]>;
}

export type OperationId = keyof typeof routes;
type Route<K extends OperationId> = (typeof routes)[K];
type ParametersFor<K extends OperationId> = Endpoints[Route<K>]['parameters'];
type ResponseFor<K extends OperationId> = Endpoints[Route<K>]['response']['data'];

export interface Operation<K extends OperationId> {
	readonly route: Route<K>;
	readonly parameters: Schema.Codec<ParametersFor<K>>;
	readonly response: Schema.Codec<ResponseFor<K>>;
	readonly execute: (
		...args: Record<never, never> extends ParametersFor<K>
			? [parameters?: ParametersFor<K>]
			: [parameters: ParametersFor<K>]
	) => Effect.Effect<GitHubResponse<ResponseFor<K>>, GitHubError | Schema.SchemaError, GitHub>;
}

/** Resolve an OpenAPI operation and validate both sides of the HTTP exchange. */
export function operation<K extends OperationId>(id: K): Operation<K> {
	const route = routes[id];
	const definition = specifications.operations[route];
	const parameters = requestParameters(definition.parameters) as Schema.Codec<ParametersFor<K>>;
	const response = compile(definition.response) as Schema.Codec<ResponseFor<K>>;
	const execute = Effect.fn('GitHub.Rest.execute')(function* (input: unknown = {}) {
		const fields = yield* Schema.decodeUnknownEffect(parameters)(input);
		const github = yield* GitHub;
		const result = yield* github.raw(route, fields);
		const data = yield* Schema.decodeUnknownEffect(response)(result.data);
		return { ...result, data };
	});
	return { route, parameters, response, execute };
}
