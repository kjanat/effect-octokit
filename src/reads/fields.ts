import { Schema, Struct } from 'effect';
import type { GraphQLClientError } from 'effect/graphql/GraphQLClientError';
import type { OctokitError } from '../effect/errors/index.ts';

interface ReadFieldDescriptor<FieldSchema extends Schema.Top> {
	readonly schema: FieldSchema;
	readonly restPropertyName: string;
	readonly selectableThroughGraphql: boolean;
}

function fieldReadableThroughRestAndGraphql<FieldSchema extends Schema.Top>(
	schema: FieldSchema,
	restPropertyName: string,
): ReadFieldDescriptor<FieldSchema> {
	return { schema, restPropertyName, selectableThroughGraphql: true };
}

function fieldReadableThroughRestOnly<FieldSchema extends Schema.Top>(
	schema: FieldSchema,
	restPropertyName: string,
): ReadFieldDescriptor<FieldSchema> {
	return { schema, restPropertyName, selectableThroughGraphql: false };
}

const issueFieldDescriptors = {
	number: fieldReadableThroughRestAndGraphql(Schema.Int, 'number'),
	title: fieldReadableThroughRestAndGraphql(Schema.String, 'title'),
	body: fieldReadableThroughRestAndGraphql(Schema.String, 'body'),
	url: fieldReadableThroughRestAndGraphql(Schema.String, 'html_url'),
	createdAt: fieldReadableThroughRestAndGraphql(Schema.String, 'created_at'),
	updatedAt: fieldReadableThroughRestAndGraphql(Schema.String, 'updated_at'),
	closed: fieldReadableThroughRestAndGraphql(Schema.Boolean, 'state'),
};

export const readFieldDescriptorsByEntityKind = {
	repository: {
		name: fieldReadableThroughRestAndGraphql(Schema.String, 'name'),
		description: fieldReadableThroughRestAndGraphql(Schema.NullOr(Schema.String), 'description'),
		url: fieldReadableThroughRestAndGraphql(Schema.String, 'html_url'),
		isPrivate: fieldReadableThroughRestAndGraphql(Schema.Boolean, 'private'),
		isArchived: fieldReadableThroughRestAndGraphql(Schema.Boolean, 'archived'),
		stargazerCount: fieldReadableThroughRestAndGraphql(Schema.Int, 'stargazers_count'),
		networkCount: fieldReadableThroughRestOnly(Schema.Int, 'network_count'),
	},
	issue: issueFieldDescriptors,
	pullRequest: {
		...issueFieldDescriptors,
		isDraft: fieldReadableThroughRestAndGraphql(Schema.Boolean, 'draft'),
		merged: fieldReadableThroughRestAndGraphql(Schema.Boolean, 'merged'),
		headRefName: fieldReadableThroughRestAndGraphql(Schema.String, 'head'),
		baseRefName: fieldReadableThroughRestAndGraphql(Schema.String, 'base'),
	},
};

interface SchemaOfReadFieldDescriptor extends Struct.Lambda {
	<Descriptor extends ReadFieldDescriptor<Schema.Top>>(descriptor: Descriptor): Descriptor['schema'];
	readonly '~lambda.out': this['~lambda.in'] extends ReadFieldDescriptor<infer FieldSchema>
		? FieldSchema
		: never;
}
const schemaOfReadFieldDescriptor = Struct.lambda<SchemaOfReadFieldDescriptor>(
	(descriptor) => descriptor.schema,
);

export const readModelSchemasByEntityKind = {
	repository: Schema.Struct(
		Struct.map(readFieldDescriptorsByEntityKind.repository, schemaOfReadFieldDescriptor),
	),
	issue: Schema.Struct(Struct.map(readFieldDescriptorsByEntityKind.issue, schemaOfReadFieldDescriptor)),
	pullRequest: Schema.Struct(
		Struct.map(readFieldDescriptorsByEntityKind.pullRequest, schemaOfReadFieldDescriptor),
	),
};

export type Kind = keyof typeof readFieldDescriptorsByEntityKind;
export type Model<K extends Kind> = (typeof readModelSchemasByEntityKind)[K]['Type'];
type ReadModelFieldSchemas<K extends Kind> = (typeof readModelSchemasByEntityKind)[K]['fields'];
export type Field<K extends Kind> = Extract<keyof ReadModelFieldSchemas<K>, string>;
export function decodeSelectedReadFields<
	FieldSchemas extends Schema.Struct.Fields,
	const SelectedFields extends ReadonlyArray<keyof FieldSchemas>,
>(model: Schema.Struct<FieldSchemas>, selectedFields: SelectedFields) {
	return Schema.decodeUnknownEffect(
		model.mapFields((fieldSchemas) => Struct.pick(fieldSchemas, selectedFields)),
	);
}

const GitHubOwnerOrRepositoryName = Schema.String.check(
	Schema.makeFilter(
		(name: string) =>
			(name.trim().length > 0 && !/[/\\?#]/.test(name) && name !== '.' && name !== '..') ||
			'Expected a GitHub owner or repository name',
	),
);
const GitHubIssueOrPullRequestNumber = Schema.Int.check(
	Schema.isBetween({ minimum: 1, maximum: 2147483647 }),
);

export const ReadTargetSchema = Schema.Union([
	Schema.Struct({
		kind: Schema.Literal('repository'),
		owner: GitHubOwnerOrRepositoryName,
		repo: GitHubOwnerOrRepositoryName,
	}),
	Schema.Struct({
		kind: Schema.Literals(['issue', 'pullRequest']),
		owner: GitHubOwnerOrRepositoryName,
		repo: GitHubOwnerOrRepositoryName,
		number: GitHubIssueOrPullRequestNumber,
	}),
]);
export type ReadTarget = typeof ReadTargetSchema.Type;

export const selectedFieldNamesSchemaByEntityKind = {
	repository: Schema.NonEmptyArray(Schema.Literals(Object.keys(readFieldDescriptorsByEntityKind.repository))),
	issue: Schema.NonEmptyArray(Schema.Literals(Object.keys(readFieldDescriptorsByEntityKind.issue))),
	pullRequest: Schema.NonEmptyArray(
		Schema.Literals(Object.keys(readFieldDescriptorsByEntityKind.pullRequest)),
	),
};

export interface Repo {
	readonly owner: string;
	readonly repo: string;
}
export interface Numbered extends Repo {
	readonly number: number;
}
export class InvalidRead extends Schema.TaggedError<InvalidRead, { readonly brand: unique symbol }>()(
	'InvalidRead',
	{
		message: Schema.String,
	},
) {}
export class ReadResponseError extends Schema.TaggedError<
	ReadResponseError,
	{ readonly brand: unique symbol }
>()('ReadResponseError', {
	message: Schema.String,
}) {}
export class ReadNotFound extends Schema.TaggedError<ReadNotFound, { readonly brand: unique symbol }>()(
	'ReadNotFound',
	{
		kind: Schema.String,
	},
) {}
export type ReadFailure =
	ReadNotFound | InvalidRead | ReadResponseError | OctokitError | GraphQLClientError | Schema.SchemaError;

export function readFieldDescriptor(kind: Kind, fieldName: string) {
	const descriptorsOfKind: Readonly<Record<string, ReadFieldDescriptor<Schema.Top>>> =
		readFieldDescriptorsByEntityKind[kind];
	return Object.hasOwn(descriptorsOfKind, fieldName) ? descriptorsOfKind[fieldName] : undefined;
}
