import { expectTypeOf } from 'bun:test';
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

const preservedRestUrl = adapted.rest.meta.get.defaults({ url: undefined });
expectEffect(preservedRestUrl({}));
preservedRestUrl.endpoint.DEFAULTS.url.toUpperCase();

const withoutDefaultUrl = adapted.request.defaults({ url: undefined });
// @ts-expect-error An undefined default cannot supply a URL.
expectEffect(withoutDefaultUrl({ method: 'GET' }));
expectEffect(withoutDefaultUrl({ url: '/status' }));
const withDefaultUrl = withoutDefaultUrl
	.defaults({ url: '/old' as const })
	.defaults({ url: '/new' as const });
expectEffect(withDefaultUrl({}));
expectEffect(withDefaultUrl.defaults({ url: undefined })({}));
expectTypeOf(withDefaultUrl.endpoint.DEFAULTS.url).toEqualTypeOf<'/new'>();
expectTypeOf(withDefaultUrl.defaults({ url: undefined }).endpoint.DEFAULTS.url).toEqualTypeOf<'/new'>();

const merged = withDefaultUrl
	.defaults({
		headers: { 'x-first': 'one' as const, 'x-shared': 'old' as const },
		request: { custom: { first: 'one' as const }, retries: 1 as const },
	})
	.defaults({
		headers: { 'x-first': undefined, 'x-second': 'two' as const, 'x-shared': 'new' as const },
		request: { custom: { second: 'two' as const }, retries: undefined },
	});
expectTypeOf(merged.endpoint.DEFAULTS.headers['x-first']).toEqualTypeOf<'one'>();
expectTypeOf(merged.endpoint.DEFAULTS.headers['x-second']).toEqualTypeOf<'two'>();
expectTypeOf(merged.endpoint.DEFAULTS.headers['x-shared']).toEqualTypeOf<'new'>();
expectTypeOf(merged.endpoint.DEFAULTS.request.custom.first).toEqualTypeOf<'one'>();
expectTypeOf(merged.endpoint.DEFAULTS.request.custom.second).toEqualTypeOf<'two'>();
expectTypeOf(merged.endpoint.DEFAULTS.request.retries).toEqualTypeOf<undefined>();

declare const optionalDefault: { url?: string };
// @ts-expect-error An optional URL may be absent from the defaults.
expectEffect(adapted.request.defaults(optionalDefault)({}));

export { adaptedUrl, rawUrl };

declare const overlay: { marker?: 'present' };
const normalized = adapted.request
	.defaults({ headers: { 'X-Example': 'old' as const } })
	.defaults({ ...overlay, headers: { 'x-example': 'new' as const } }).endpoint.DEFAULTS;
expectTypeOf(normalized.headers['x-example']).toEqualTypeOf<'new'>();
expectTypeOf(normalized.headers['X-Example']).not.toEqualTypeOf<'old'>();
expectTypeOf<Pick<typeof normalized, 'marker'>>().toEqualTypeOf<{ marker?: 'present' }>();
