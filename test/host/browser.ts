import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Option, Schema } from 'effect';

const dir = await mkdtemp(join(tmpdir(), 'effect-octokit-host-'));
let browser: Bun.Subprocess | undefined;
let server: Bun.Server<undefined> | undefined;
try {
	const build = await Bun.build({
		entrypoints: ['./test/host/smoke.ts'],
		target: 'browser',
		outdir: dir,
		naming: 'bundle.mjs',
	});
	if (!build.success) throw new AggregateError(build.logs, 'browser bundle failed');
	await writeFile(
		join(dir, 'index.html'),
		'<!doctype html><script type="module" src="/bundle.mjs"></script>',
	);
	const OutcomeSchema = Schema.Union([
		Schema.Struct({ ok: Schema.Literal(true), main: Schema.String, worker: Schema.String }),
		Schema.Struct({ ok: Schema.Literal(false), message: Schema.String }),
	]);
	type Outcome = typeof OutcomeSchema.Type;
	const decodeOutcome = Schema.decodeUnknownOption(OutcomeSchema);
	const malformedOutcome: Outcome = { ok: false, message: 'The browser reported a malformed outcome' };
	const { promise: result, resolve: settle } = Promise.withResolvers<Outcome>();
	server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		async fetch(request) {
			const path = new URL(request.url).pathname;
			if (path === '/result' && request.method === 'POST') {
				settle(Option.getOrElse(decodeOutcome(await request.json()), () => malformedOutcome));
				return new Response('ok');
			}
			if (path === '/') {
				return new Response(Bun.file(join(dir, 'index.html')), { headers: { 'content-type': 'text/html' } });
			}
			if (path === '/bundle.mjs') {
				return new Response(Bun.file(join(dir, 'bundle.mjs')), {
					headers: { 'content-type': 'text/javascript' },
				});
			}
			return new Response('Not found', { status: 404 });
		},
	});
	const executable =
		process.env.CHROME_BIN ||
		Bun.which('google-chrome') ||
		Bun.which('chromium') ||
		Bun.which('chromium-browser');
	if (!executable) throw new Error('Chromium or Chrome executable not found');
	browser = Bun.spawn(
		[
			executable,
			'--headless',
			'--no-sandbox',
			'--disable-gpu',
			'--disable-background-networking',
			`--user-data-dir=${dir}/profile`,
			`http://127.0.0.1:${server.port}/`,
		],
		{ stdout: 'ignore', stderr: 'ignore' },
	);
	const timeout = AbortSignal.timeout(30_000);
	const outcome = await Promise.race([
		result,
		new Promise<never>((_, reject) =>
			timeout.addEventListener('abort', () => reject(new Error('browser smoke timed out')), { once: true }),
		),
		browser.exited.then((code) => {
			throw new Error(`browser exited before result: ${code}`);
		}),
	]);
	if (!outcome.ok) throw new Error(outcome.message);
	console.log(`Chromium main: ${outcome.main}; Worker: ${outcome.worker}`);
	const deno = Bun.spawn(['deno', 'run', `--allow-read=${dir}`, join(dir, 'bundle.mjs')], {
		stdout: 'inherit',
		stderr: 'inherit',
	});
	if ((await deno.exited) !== 0) throw new Error('Deno smoke failed');
} finally {
	browser?.kill();
	if (browser) await browser.exited;
	await server?.stop(true);
	await rm(dir, { recursive: true, force: true });
}
