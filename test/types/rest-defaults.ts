import { Octokit } from 'octokit';
import { fromOctokit } from '../../src/index.ts';
import { expectEffect } from './assertions.ts';

const upstream = new Octokit();
const adapted = fromOctokit(upstream);
const rawDefault = upstream.rest.pulls.get.defaults({ url: '/status' as const });
const defaulted = adapted.rest.pulls.get.defaults({ url: '/status' as const });
void rawDefault({});
expectEffect(defaulted({}));
const rawUrl: '/status' = rawDefault.endpoint.DEFAULTS.url;
const adaptedUrl: '/status' = defaulted.endpoint.DEFAULTS.url;
rawDefault.endpoint({});
defaulted.endpoint({});
// @ts-expect-error Upstream requires an options or route argument even when URL is defaulted.
void rawDefault();
// @ts-expect-error The adapter preserves that required argument.
expectEffect(defaulted());
// @ts-expect-error A URL is required without a default.
expectEffect(adapted.rest.pulls.get.defaults({})({}));

export { adaptedUrl, rawUrl };
