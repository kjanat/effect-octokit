import { Schema } from 'effect';

const text = Schema.String,
	count = Schema.Int,
	bool = Schema.Boolean;
const nullableText = Schema.NullOr(text);
function field<S extends Schema.Top>(schema: S, rest: string, graphql: string | null) {
	return { schema, rest, graphql };
}
const issueFields = {
	number: field(count, 'number', 'number'),
	title: field(text, 'title', 'title'),
	body: field(text, 'body', 'body'),
	url: field(text, 'html_url', 'url'),
	createdAt: field(text, 'created_at', 'createdAt'),
	updatedAt: field(text, 'updated_at', 'updatedAt'),
	closed: field(bool, 'state', 'closed'),
};
export const fields = {
	repository: {
		name: field(text, 'name', 'name'),
		description: field(nullableText, 'description', 'description'),
		url: field(text, 'html_url', 'url'),
		isPrivate: field(bool, 'private', 'isPrivate'),
		isArchived: field(bool, 'archived', 'isArchived'),
		stargazerCount: field(count, 'stargazers_count', 'stargazerCount'),
		networkCount: field(count, 'network_count', null),
	},
	issue: issueFields,
	pullRequest: {
		...issueFields,
		isDraft: field(bool, 'draft', 'isDraft'),
		merged: field(bool, 'merged', 'merged'),
		headRefName: field(text, 'head', 'headRefName'),
		baseRefName: field(text, 'base', 'baseRefName'),
	},
} as const;
export type Kind = keyof typeof fields;
export type Field<K extends Kind> = Extract<keyof (typeof fields)[K], string>;
export type Model<K extends Kind> = {
	[F in Field<K>]: (typeof fields)[K][F] extends { schema: infer S extends Schema.Top } ? S['Type'] : never;
};
export interface Repo {
	readonly owner: string;
	readonly repo: string;
}
export interface Numbered extends Repo {
	readonly number: number;
}
export type Target =
	(Repo & { readonly kind: 'repository' }) | (Numbered & { readonly kind: 'issue' | 'pullRequest' });
export type Read<K extends Kind> = <const F extends Field<K>>(
	target: K extends 'repository' ? Repo : Numbered,
	fields: readonly [F, ...F[]],
) => import('effect').Effect.Effect<Pick<Model<K>, F>, ReadFailure>;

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
	| ReadNotFound
	| InvalidRead
	| ReadResponseError
	| import('../index.ts').OctokitError
	| import('effect/graphql/GraphQLClientError').GraphQLClientError
	| Schema.SchemaError;

export function descriptor(kind: Kind, key: string) {
	const table: Readonly<
		Record<
			string,
			{
				schema: typeof text | typeof nullableText | typeof bool | typeof count;
				rest: string;
				graphql: string | null;
			}
		>
	> = fields[kind];
	return Object.hasOwn(table, key) ? table[key] : undefined;
}
export function validate(target: Target, keys: readonly string[]) {
	if (
		![target.owner, target.repo].every(
			(value) =>
				typeof value === 'string' &&
				value.trim().length > 0 &&
				!['/', '\\', '?', '#'].some((c) => value.includes(c)) &&
				value !== '.' &&
				value !== '..',
		)
	)
		return 'An owner and repository are required';
	if (
		target.kind !== 'repository' &&
		(!Number.isSafeInteger(target.number) || target.number < 1 || target.number > 2147483647)
	)
		return 'Expected a positive GitHub issue or pull request number';
	if (
		!Array.isArray(keys) ||
		!keys.length ||
		keys.some((key) => typeof key !== 'string' || !descriptor(target.kind, key))
	)
		return 'Select at least one supported field';
}
