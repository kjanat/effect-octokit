import type { Schema } from 'effect';
import type { WebhookPayloads } from '../generated/endpoints.ts';
import { components, webhookReferences } from '../generated/rest/webhooks.ts';
import { schemaCompiler } from './operation.ts';

export type { WebhookPayloads };

const { reference } = schemaCompiler(components);
export function webhookSchema<K extends keyof WebhookPayloads>(key: K): Schema.Codec<WebhookPayloads[K]> {
	return reference(webhookReferences[key]) as Schema.Codec<WebhookPayloads[K]>;
}
