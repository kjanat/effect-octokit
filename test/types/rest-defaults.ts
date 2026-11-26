import { Octokit } from 'octokit';
import { fromOctokit } from '../../src/index.ts';

const upstream = new Octokit();
const adapted = fromOctokit(upstream);
const rawDefault = upstream.rest.pulls.get.defaults({ url: '/status' as const });
const defaulted = adapted.rest.pulls.get.defaults({ url: '/status' as const });
rawDefault({});
defaulted({});
const rawUrl: '/status' = rawDefault.endpoint.DEFAULTS.url;
const adaptedUrl: '/status' = defaulted.endpoint.DEFAULTS.url;
rawDefault.endpoint({});
defaulted.endpoint({});
// @ts-expect-error Upstream requires an options or route argument even when URL is defaulted.
rawDefault();
// @ts-expect-error The adapter preserves that required argument.
defaulted();
// @ts-expect-error A URL is required without a default.
adapted.rest.pulls.get.defaults({})({});
void [rawUrl, adaptedUrl];
