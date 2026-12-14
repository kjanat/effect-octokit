import type { Definition } from '../src/generated/definition.ts';

export type { Definition } from '../src/generated/definition.ts';
export interface Parameter {
	readonly example?: string;
	readonly $ref?: string;
	readonly in: string;
	readonly name: string;
	readonly required?: boolean;
	readonly schema: Definition;
}
export interface Payload {
	readonly $ref?: string;
	readonly required?: boolean;
	readonly content?: Record<string, { schema?: Definition }>;
}
export interface Operation {
	readonly operationId: string;
	readonly parameters?: Parameter[];
	readonly requestBody?: Payload;
	readonly responses: Record<string, Payload>;
}
export interface Specification {
	readonly 'x-webhooks': Record<string, { post: Operation }>;
	readonly paths: Record<string, Record<string, Operation>>;
	readonly components: {
		readonly parameters: Record<string, Parameter>;
		readonly schemas: Record<string, Definition>;
		readonly responses: Record<string, Payload>;
	};
}
export function keyOfReference(ref: string) {
	const key = ref.split('/').at(-1);
	if (!key) throw Error(`Invalid reference: ${ref}`);
	return key;
}
export const readOperations = (spec: Specification) =>
	Object.entries(spec.paths).flatMap(([path, methods]) =>
		Object.entries(methods).map(([method, op]) => {
			const route = `${method.toUpperCase()} ${path}`;
			const parameters = (op.parameters ?? []).map((p) =>
				p.$ref ? spec.components.parameters[keyOfReference(p.$ref)] : p,
			);
			const content = op.requestBody?.content;
			const body = content && (content['application/json'] ?? Object.values(content)[0])?.schema;
			const resolved = body?.$ref ? spec.components.schemas[keyOfReference(body.$ref)] : body;
			const alternatives = resolved?.oneOf ?? resolved?.anyOf;
			const directBody = resolved?.type === 'string' || resolved?.type === 'array';
			const jsonBody =
				(!resolved?.properties && !!resolved?.additionalProperties) ||
				parameters.some((p) => Object.hasOwn(resolved?.properties ?? {}, p.name)) ||
				alternatives?.some((choice) => choice.type === 'array' || choice.type === 'string');
			return { route, method, op, parameters, body: resolved, directBody, jsonBody };
		}),
	);
// Some OpenAPI choices only require fields declared in the enclosing schema.
function flattenRequestBody(body: Definition, required: boolean): Definition {
	const { oneOf, anyOf, ...shared } = body;
	const alternatives = oneOf ?? anyOf;
	if (!alternatives || !shared.properties) return body;
	if (!required) return shared;
	return {
		anyOf: alternatives.map((choice) => {
			const properties = { ...shared.properties, ...choice.properties };
			const requiredNames = [...(shared.required ?? []), ...(choice.required ?? [])];
			for (const name of requiredNames) properties[name] ??= {};
			return { ...shared, properties, required: requiredNames };
		}),
	};
}
export function operationSchemas(
	spec: Specification,
	{ op, parameters, body, directBody, jsonBody }: ReturnType<typeof readOperations>[number],
) {
	const fields: Definition = {
		type: 'object',
		properties: Object.fromEntries(parameters.map((p) => [p.name, p.schema])),
		required: parameters.filter((p) => p.required).map((p) => p.name),
	};
	const content =
		body &&
		(directBody || jsonBody
			? { type: 'object', properties: { body }, required: op.requestBody?.required ? ['body'] : [] }
			: flattenRequestBody(body, !!op.requestBody?.required));
	const values = Object.entries(op.responses)
		.filter(([status]) => status.startsWith('2'))
		.map(([, raw]) => {
			const response = raw.$ref ? spec.components.responses[keyOfReference(raw.$ref)] : raw;
			if (!response?.content) return { type: 'undefined' };
			const value = response.content['application/json'] ?? Object.values(response.content)[0];
			return value.schema ?? {};
		});
	return {
		parameters: content ? { allOf: [fields, content] } : fields,
		response: values.length ? { anyOf: values } : {},
	} satisfies Record<string, Definition>;
}
export function generateEndpoints(
	input: unknown,
	include: (route: string) => boolean = () => true,
	webhookReferences: Record<string, string> = {},
): string {
	const spec = input as Specification;
	const keys = new Set<string>();
	const q = (s: string) => JSON.stringify(s);
	function emit(d: Definition): string {
		if (d.nullable) return `(${emit({ ...d, nullable: false })} | null)`;
		if (d.$ref) {
			const key = keyOfReference(d.$ref);
			keys.add(key);
			return `Components[${q(key)}]`;
		}
		if (d.enum?.length) return d.enum.map((v) => JSON.stringify(v)).join(' | ');
		if (d.allOf) return `(${d.allOf.map(emit).join(' & ')})`;
		const union = d.oneOf ?? d.anyOf;
		if (union) return `(${union.map(emit).join(' | ')})`;
		if (d.format === 'binary') return 'Uint8Array';
		if (d.type === 'array') return `ReadonlyArray<${emit(d.items ?? {})}>`;
		if (d.properties && Object.keys(d.properties).length)
			return (
				'{ ' +
				Object.entries(d.properties)
					.map(([k, v]) => `${q(k) + (d.required?.includes(k) ? '' : '?')}: ${emit(v)}`)
					.join('; ') +
				' }'
			);
		if (d.type === 'object')
			return d.properties
				? 'Record<never, never>'
				: 'Record<string, ' +
						(typeof d.additionalProperties === 'object' ? emit(d.additionalProperties) : 'unknown') +
						'>';
		if (d.type === 'integer') return 'number';
		return d.type ?? 'unknown';
	}
	const endpoints = readOperations(spec)
		.filter((r) => include(r.route))
		.map((r) => {
			const schemas = operationSchemas(spec, r);
			return (
				q(r.route) +
				': { parameters: ' +
				emit(schemas.parameters) +
				'; response: { data: ' +
				emit(schemas.response) +
				' } };'
			);
		});
	const webhooks = Object.entries(webhookReferences).map(([k, v]) => {
		keys.add(v);
		return `${q(k)}: Components[${q(v)}];`;
	});
	const components = [];
	for (const key of keys) components.push(`${q(key)}: ${emit(spec.components.schemas[key])};`);
	return [
		'export interface Components {',
		...components,
		'}',
		'export interface Endpoints {',
		...endpoints,
		'}',
		...(webhooks.length ? ['export interface WebhookPayloads {', ...webhooks, '}'] : []),
	].join('\n');
}
