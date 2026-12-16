import { Predicate, Schema } from 'effect';
import { OidcMetadata } from '../credentials/oidc.ts';

export const actionsOidcIssuer = 'https://token.actions.githubusercontent.com';

const commonClaims = {
	...OidcMetadata.fields,
	iss: Schema.Literal(actionsOidcIssuer),
	// The Actions profile uses integer NumericDates.
	iat: Schema.Int,
	nbf: Schema.Int,
	exp: Schema.Int,
	repository: Schema.NonEmptyString,
	repository_id: Schema.NonEmptyString,
	repository_owner_id: Schema.NonEmptyString,
	ref: Schema.NonEmptyString,
	sha: Schema.NonEmptyString,
	run_id: Schema.NonEmptyString,
	run_attempt: Schema.NonEmptyString,
	event_name: Schema.NonEmptyString,
	job_workflow_ref: Schema.optional(Schema.NonEmptyString),
	job_workflow_sha: Schema.optional(Schema.NonEmptyString),
	environment: Schema.optional(Schema.NonEmptyString),
};

export const KnownActionsOidcClaims = Schema.Struct({
	...commonClaims,
	workflow_ref: Schema.optional(Schema.NonEmptyString),
	workflow_sha: Schema.optional(Schema.NonEmptyString),
	actor: Schema.optional(Schema.NonEmptyString),
	actor_id: Schema.optional(Schema.NonEmptyString),
	repository_owner: Schema.optional(Schema.NonEmptyString),
	enterprise: Schema.optional(Schema.NonEmptyString),
	enterprise_id: Schema.optional(Schema.NonEmptyString),
	issuer_scope: Schema.optional(Schema.NonEmptyString),
	run_number: Schema.optional(Schema.NonEmptyString),
	check_run_id: Schema.optional(Schema.NonEmptyString),
	runner_environment: Schema.optional(Schema.Literals(['github-hosted', 'self-hosted'])),
	workflow: Schema.optional(Schema.NonEmptyString),
	head_ref: Schema.optional(Schema.String),
	base_ref: Schema.optional(Schema.String),
	ref_type: Schema.optional(Schema.Literals(['branch', 'tag'])),
	ref_protected: Schema.optional(Schema.Literals(['true', 'false'])),
	environment_node_id: Schema.optional(Schema.NonEmptyString),
	repository_visibility: Schema.optional(Schema.Literals(['internal', 'private', 'public'])),
});

// The released repository verifier requires both caller fields and projects only its original claims.
export const RepositoryBoundActionsOidcClaims = Schema.Struct({
	...commonClaims,
	workflow_ref: Schema.NonEmptyString,
	workflow_sha: Schema.NonEmptyString,
});

const RepositoryPropertyClaim = Schema.TemplateLiteral(['repo_property_', Schema.NonEmptyString]);
const isRepositoryPropertyClaim = Schema.is(RepositoryPropertyClaim);

/** The advertised GitHub Actions claims and any configured repository properties. */
export const ActionsOidcClaims = Schema.StructWithRest(KnownActionsOidcClaims, [
	Schema.Record(RepositoryPropertyClaim, Schema.UndefinedOr(Schema.String)),
]);
export type ActionsOidcClaims = typeof ActionsOidcClaims.Type;

type ClaimValue<Value> = Exclude<Value, undefined>;

type ClaimMatch<Value> =
	| ClaimValue<Value>
	| readonly [ClaimValue<Value>, ...ClaimValue<Value>[]]
	| { readonly presence: 'required' | (undefined extends Value ? 'absent' : never); readonly test?: never }
	| { readonly test: Predicate.Predicate<ClaimValue<Value>>; readonly presence?: never };

export type ActionsOidcConditions = {
	readonly [Claim in keyof ActionsOidcClaims]?: ClaimMatch<ActionsOidcClaims[Claim]>;
};

function matchClaim(condition: unknown): Predicate.Predicate<unknown> {
	if (typeof condition === 'string' || typeof condition === 'number') return (value) => value === condition;
	if (Array.isArray(condition)) {
		const values = new Set<unknown>(condition);
		return (value) => value !== undefined && values.has(value);
	}
	if (Predicate.isObject(condition)) {
		if ('test' in condition && !('presence' in condition) && Predicate.isFunction(condition.test)) {
			const test = condition.test as Predicate.Predicate<unknown>;
			return (value) => value !== undefined && test(value) === true;
		}
		if ('presence' in condition && !('test' in condition)) {
			if (condition.presence === 'required') return Predicate.isNotUndefined;
			if (condition.presence === 'absent') return Predicate.isUndefined;
		}
	}
	return () => false;
}

/** Requires all listed conditions of an already verified Actions identity. */
export function actionsOidcPolicy(conditions: ActionsOidcConditions): Predicate.Predicate<ActionsOidcClaims> {
	const entries: [string, unknown][] = Object.entries(conditions);
	const checks = entries.map(([name, condition]) => ({
		name: name as keyof ActionsOidcClaims,
		known: Object.hasOwn(KnownActionsOidcClaims.fields, name) || isRepositoryPropertyClaim(name),
		matches: matchClaim(condition),
	}));
	return (claims) =>
		checks.length > 0 &&
		checks.every(
			({ name, known, matches }) => known && matches(Object.hasOwn(claims, name) ? claims[name] : undefined),
		);
}
