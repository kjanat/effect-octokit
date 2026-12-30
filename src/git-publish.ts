import { Data, Effect, Redacted } from 'effect';
import type { GitHubClient, Secret } from './index.ts';

export interface RefUpdate {
	readonly ref: string;
	/** Raw object ID, or null to require a new ref. */
	readonly expected: string | null;
	readonly oid: string;
}

const zero = '0'.repeat(40);
const validOid = (oid: string) => /^[0-9a-f]{40}$/.test(oid) && oid !== zero;

export class PublicationError extends Data.TaggedError('PublicationError')<{
	readonly reason:
		'InvalidInput' | 'Rejected' | 'Transport' | 'UnknownOutcome' | 'ObjectMismatch' | 'Unverified';
	readonly code?: string;
	readonly message: string;
}> {}

const invalid = () =>
	new PublicationError({ reason: 'InvalidInput', message: 'Invalid Git publication parameters' });

interface Command {
	ref: string;
	oldOid: string;
	newOid: string;
}
interface Failure {
	code: string;
	hookOutput?: string;
	report?: { refs: readonly { ref: string; ok: boolean; reason: string }[] } | null;
}
type Result<T> = { ok: true; value: T } | { ok: false; error: Failure };

// Accept the caller's Ply module without requiring Git transport in REST-only Workers.
export interface PushDriver<T, L> {
	WORKER_LIMITS: L;
	parseRefname: (ref: string) => { ok: boolean };
	createTransport: (
		url: string,
		options: {
			auth: { token: string };
			signal: AbortSignal;
			limits: L;
			fetchImpl: (url: string | URL, init: RequestInit) => Promise<Response>;
		},
	) => Result<T>;
	pushWithOptions: (
		transport: T,
		options: {
			commands: [Command, ...Command[]];
			objects: never[];
			atomic: true;
		},
	) => Promise<Result<unknown>>;
}

export interface PushOptions {
	readonly owner: string;
	readonly repo: string;
	readonly token: Secret;
	readonly updates: readonly RefUpdate[];
	readonly fetch?: (url: string, init: RequestInit) => Promise<Response>;
}

/** One receive-pack transaction. Never retry a write on a lost response. */
export function pushRefs<T, L>(driver: PushDriver<T, L>, options: PushOptions) {
	return Effect.gen(function* () {
		const { owner, repo, updates } = options;
		const token = typeof options.token === 'string' ? options.token : Redacted.value(options.token);
		if (
			!token.trim() ||
			![owner, repo].every((part) => /^[\w.-]+$/.test(part) && part !== '.' && part !== '..')
		)
			return yield* invalid();
		const seen = new Set<string>();
		const commands: Command[] = [];
		for (const { ref, oid, expected } of updates) {
			if (
				!/^refs\/(heads|tags)\//.test(ref) ||
				!driver.parseRefname(ref).ok ||
				seen.has(ref) ||
				!validOid(oid) ||
				(expected !== null && !validOid(expected))
			)
				return yield* invalid();
			seen.add(ref);
			commands.push({ ref, oldOid: expected ?? zero, newOid: oid });
		}
		const [first, ...rest] = commands;
		if (!first) return;
		const base = `https://github.com/${owner}/${repo}.git`;
		let sent = false;
		const failure = (code?: string) =>
			new PublicationError({
				reason: sent ? 'UnknownOutcome' : 'Transport',
				code,
				message: sent ? 'Check raw ref IDs before retrying the push' : 'Git push could not start',
			});
		const result = yield* Effect.tryPromise({
			try: async (signal) => {
				const transport = driver.createTransport(base, {
					auth: { token },
					signal,
					limits: driver.WORKER_LIMITS,
					fetchImpl: async (url, init) => {
						const request = String(url);
						if (request === `${base}/git-receive-pack` && init.method === 'POST' && !sent) sent = true;
						else if (
							request !== `${base}/info/refs?service=git-receive-pack` ||
							(init.method ?? 'GET') !== 'GET' ||
							sent
						)
							throw new Error('Unexpected Git request');
						const params = { ...init, credentials: 'omit', redirect: 'error' } as const;
						return options.fetch ? options.fetch(request, params) : fetch(request, params);
					},
				});
				if (!transport.ok) return transport;
				return driver.pushWithOptions(transport.value, {
					commands: [first, ...rest],
					objects: [],
					atomic: true,
				});
			},
			catch: () => failure(),
		});
		if (result.ok) return;
		const { code, report, hookOutput } = result.error;
		const refused = report?.refs.filter((r) => !r.ok && r.reason !== 'atomic push failure');
		if (!refused?.length) return yield* failure(code);
		const reasons = refused.map((r) => `${r.ref} refused (${r.reason})`).join(', ');
		const detail = [reasons, hookOutput?.trim()].filter(Boolean).join(': ');
		return yield* new PublicationError({
			reason: 'Rejected',
			code,
			message: detail.replaceAll(token, '[REDACTED]').slice(0, 4096),
		});
	});
}

/** Supply an explicit null for an absent ref. Missing observations cannot confirm a write. */
export function classifyRefUpdates(
	updates: readonly RefUpdate[],
	observed: ReadonlyMap<string, string | null>,
) {
	if (updates.some((u) => observed.get(u.ref) === undefined)) return 'unknown';
	if (updates.every((u) => observed.get(u.ref) === u.oid)) return 'applied';
	if (updates.every((u) => observed.get(u.ref) === u.expected)) return 'unchanged';
	return 'conflict';
}

export interface SignedTag {
	readonly owner: string;
	readonly repo: string;
	readonly tag: string;
	readonly commit: string;
	readonly message: string;
	readonly tagger: { readonly name: string; readonly email: string; readonly seconds: number };
}

/** Create and verify a signed tag object without publishing a ref. The signer returns detached ASCII armor. */
export const createSignedTag = Effect.fn('GitHub.createSignedTag')(function* <E, R>(
	client: GitHubClient,
	input: SignedTag,
	sign: (payload: string) => Effect.Effect<string, E, R>,
) {
	const {
		owner,
		repo,
		tag,
		commit,
		message,
		tagger: { name, email, seconds },
	} = input;
	if (
		!validOid(commit) ||
		!tag ||
		/[\s\0]/.test(tag) ||
		!name.trim() ||
		!email.trim() ||
		[name, email].some((field) => /[\0\r\n<>]/.test(field)) ||
		message.includes('\0') ||
		!Number.isSafeInteger(seconds) ||
		seconds < 0 ||
		seconds > 253402300799
	)
		return yield* invalid();
	const text = message.endsWith('\n') ? message : `${message}\n`;
	const header = `object ${commit}\ntype commit\ntag ${tag}\ntagger ${name} <${email}> ${seconds} +0000\n\n`;
	const payload = header + text;
	const signature = yield* sign(payload);
	if (
		!signature.startsWith('-----BEGIN PGP SIGNATURE-----') ||
		!signature.trimEnd().endsWith('-----END PGP SIGNATURE-----')
	)
		return yield* invalid();
	const signed = text + signature + (signature.endsWith('\n') ? '' : '\n');
	const encoder = new TextEncoder();
	const body = header + signed;
	// Git hashes a type and UTF-8 byte count followed by NUL and the exact object bytes.
	const bytes = encoder.encode(`tag ${encoder.encode(body).length}\0${body}`);
	const digest = yield* Effect.tryPromise({
		try: () => crypto.subtle.digest('SHA-1', bytes),
		catch: () =>
			new PublicationError({ reason: 'ObjectMismatch', message: 'Cannot compute Git tag object ID' }),
	});
	const oid = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
	const { data } = yield* client.request('POST /repos/{owner}/{repo}/git/tags', {
		owner,
		repo,
		tag,
		message: signed,
		object: commit,
		type: 'commit',
		tagger: { name, email, date: new Date(seconds * 1000).toISOString().replace('.000Z', 'Z') },
	});
	if (data?.sha !== oid || data.tag !== tag || data.object?.type !== 'commit' || data.object.sha !== commit)
		return yield* new PublicationError({
			reason: 'ObjectMismatch',
			message: 'GitHub returned a different tag object or target',
		});
	if (data.verification?.verified !== true)
		return yield* new PublicationError({
			reason: 'Unverified',
			message: 'GitHub did not verify the tag signature',
		});
	return { oid, tag, commit };
});
