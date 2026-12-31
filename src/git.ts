import { Data, Effect, Redacted } from 'effect';
import type { Transport } from 'ply';
import { buildPack, createTransport, fail, receiveCaps, WORKER_LIMITS } from 'ply';
import { checkPushCaps } from 'ply/client';
import type { Command, ParsedCommands } from 'ply/push';
import {
	classifyReport,
	decideOutcome,
	outcomeResult,
	parseCommands,
	pushBody,
	requestCaps,
	streamFinish,
	streamInit,
	streamStep,
} from 'ply/push';
import { clientSpan, frames, spanned } from 'ply/transport';
import { gitAccess } from './http/client.ts';
import { GitHub } from './index.ts';

export interface RefUpdate {
	readonly ref: string;
	/** Raw object ID, or null to require a new ref. */
	readonly expected: string | null;
	readonly oid: string;
}

const zero = '0'.repeat(40);
const validOid = (oid: string) => /^[0-9a-f]{40}$/.test(oid) && oid !== zero;

export class GitWriteError extends Data.TaggedError('GitWriteError')<{
	readonly reason:
		'InvalidInput' | 'Rejected' | 'Transport' | 'UnknownOutcome' | 'ObjectMismatch' | 'Unverified';
	readonly code?: string;
	readonly message: string;
}> {}

const invalid = () => new GitWriteError({ reason: 'InvalidInput', message: 'Invalid Git write parameters' });

// These objects are already on GitHub. Keep the exchange receive-only: an ambiguous
// report must be reconciled against the caller's raw ref IDs, never commit ancestry.
async function pushExistingObjects(transport: Transport, commands: ParsedCommands) {
	const advertised = await receiveCaps(transport);
	if (!advertised.ok) return advertised;
	const checked = checkPushCaps(advertised.value, { atomic: true });
	if (!checked.ok) return checked;
	if (!advertised.value.has('report-status'))
		return fail('unsupported', 'Git server does not advertise report-status', {
			caps: [...advertised.value],
		});
	const sideband = advertised.value.has('side-band-64k');
	const caps = requestCaps(commands, { sideband }, checked.value);
	const body = pushBody({ commands, caps }, (await buildPack([])).pack);
	if (!body.ok) return body;
	return spanned(transport, 'git.push', clientSpan(transport), async (span) => {
		let state = streamInit(sideband);
		let bytes = 0;
		let progress = 0;
		for await (const frame of frames(transport, 'git-receive-pack', body.value, span)) {
			if (frame.kind === 'data') {
				bytes += frame.payload.byteLength;
				if (sideband && frame.payload[0] === 2) {
					progress += frame.payload.byteLength;
					if (progress > WORKER_LIMITS.maxReportProgressBytes) throw new Error('Git progress too large');
				}
			}
			if (bytes > WORKER_LIMITS.maxPackBytes) throw new Error('Git response too large');
			const step = streamStep(state, frame);
			if (!step.ok) return step;
			if (step.value.tag !== 'reading' || step.value.lines.length > commands.length + 1)
				throw new Error('Invalid Git report');
			state = step.value;
		}
		const stream = streamFinish(state);
		const shape = stream.tag === 'broken' ? stream : classifyReport(stream.lines, commands);
		const outcome = decideOutcome(shape, { atomic: true });
		return outcomeResult(
			outcome,
			{
				report: shape.tag === 'statuses' || shape.tag === 'unpackFailed' ? shape : null,
				hookOutput: state.band2,
				remote: null,
				commands,
			},
			transport.scrub,
		);
	});
}

export interface PushOptions {
	readonly owner: string;
	readonly repo: string;
	readonly updates: readonly RefUpdate[];
}

/** One receive-pack transaction. Never retry a write on a lost response. */
export function pushRefs(options: PushOptions) {
	return Effect.gen(function* () {
		const { owner, repo, updates } = options;
		if (![owner, repo].every((part) => /^[\w.-]+$/.test(part) && part !== '.' && part !== '..'))
			return yield* invalid();
		if (updates.length > WORKER_LIMITS.maxRefs) return yield* invalid();
		const seen = new Set<string>();
		const commands: Command[] = [];
		for (const { ref, oid, expected } of updates) {
			if (
				!/^refs\/(heads|tags)\//.test(ref) ||
				seen.has(ref) ||
				!validOid(oid) ||
				(expected !== null && !validOid(expected))
			)
				return yield* invalid();
			seen.add(ref);
			commands.push({ ref, oldOid: expected ?? zero, newOid: oid });
		}
		if (!commands.length) return;
		const parsed = parseCommands(commands);
		if (!parsed.ok) return yield* invalid();
		const access = gitAccess.get(yield* GitHub);
		if (!access?.token) return yield* invalid();
		const secret = yield* access.token;
		const token = typeof secret === 'string' ? secret : secret && Redacted.value(secret);
		if (!token?.trim())
			return yield* new GitWriteError({ reason: 'InvalidInput', message: 'Git pushes require a token' });
		const base = `https://github.com/${owner}/${repo}.git`;
		let sent = false;
		const failure = (code?: string) =>
			new GitWriteError({
				reason: sent ? 'UnknownOutcome' : 'Transport',
				code,
				message: sent ? 'Check raw ref IDs before retrying the push' : 'Git push could not start',
			});
		const result = yield* Effect.tryPromise({
			try: async (signal) => {
				const transport = createTransport(base, {
					auth: { token },
					signal,
					limits: WORKER_LIMITS,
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
						return access.fetch ? access.fetch(request, params) : fetch(request, params);
					},
				});
				if (!transport.ok) return transport;
				return pushExistingObjects(transport.value, parsed.value);
			},
			catch: () => failure(),
		});
		if (result.ok) return;
		const { error } = result;
		const { code } = error;
		if (code === 'ambiguous') return yield* failure(code);
		const report = 'report' in error ? error.report : undefined;
		const hookOutput = 'hookOutput' in error ? error.hookOutput : undefined;
		const refused = report?.refs.filter((r) => !r.ok && r.reason !== 'atomic push failure');
		if (!refused?.length) return yield* failure(code);
		const reasons = refused.map((r) => `${r.ref} refused (${r.reason})`).join(', ');
		const detail = [reasons, hookOutput?.trim()].filter(Boolean).join(': ');
		return yield* new GitWriteError({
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

/** Create and verify a signed tag object without creating a ref. The signer returns detached ASCII armor. */
export const createSignedTag = Effect.fn('GitHub.createSignedTag')(function* <E, R>(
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
		catch: () => new GitWriteError({ reason: 'ObjectMismatch', message: 'Cannot compute Git tag object ID' }),
	});
	const oid = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
	const client = yield* GitHub;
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
		return yield* new GitWriteError({
			reason: 'ObjectMismatch',
			message: 'GitHub returned a different tag object or target',
		});
	if (data.verification?.verified !== true)
		return yield* new GitWriteError({
			reason: 'Unverified',
			message: 'GitHub did not verify the tag signature',
		});
	return { oid, tag, commit };
});
