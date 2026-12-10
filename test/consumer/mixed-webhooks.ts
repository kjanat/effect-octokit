import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fromApp, makeApp } from '@kjanat/effect-octokit/app';
import { fromWebhooks, makeWebhooks } from '@kjanat/effect-octokit/webhooks';
import { App } from '@octokit/app';
import { Effect } from 'effect';

const require = createRequire(import.meta.url);
const appRequire = createRequire(require.resolve('@octokit/app'));
const adapterRequire = createRequire(require.resolve('@kjanat/effect-octokit/webhooks'));
assert.equal(appRequire.resolve('@octokit/webhooks'), require.resolve('@octokit/webhooks'));
assert.notEqual(adapterRequire.resolve('@octokit/webhooks'), appRequire.resolve('@octokit/webhooks'));

const options = { appId: 1, privateKey: 'unused', webhooks: { secret: 'test-secret' } };
const rawApp = new App(options);
const borrowed = fromApp(rawApp);
assert.equal(borrowed.webhooks.raw, rawApp.webhooks);
assert.equal(fromWebhooks<{ octokit: typeof rawApp.octokit }>(rawApp.webhooks).raw, rawApp.webhooks);

const app = await Effect.runPromise(makeApp(options));
type Assert<T extends true> = T;
export type AppParserCanBeAbsent = Assert<
	undefined extends typeof app.webhooks.raw.verifyAndParse ? true : false
>;
assert.equal(typeof app.webhooks.raw.verifyAndParse, 'undefined');

const webhook = await Effect.runPromise(makeWebhooks({ secret: 'test-secret' }));
export type StandaloneParserIsPresent = Assert<
	undefined extends typeof webhook.raw.verifyAndParse ? false : true
>;
assert.equal(typeof webhook.raw.verifyAndParse, 'function');
const payload = '{"zen":"test","hook_id":1}';
const signature = await Effect.runPromise(app.webhooks.sign(payload));
assert.equal(await Effect.runPromise(app.webhooks.verify(payload, signature)), true);
