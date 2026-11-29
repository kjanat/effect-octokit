import { Redacted } from 'effect';
export type Secret = string | Redacted.Redacted<string>;
export const secretValue = (secret: Secret): string =>
	typeof secret === 'string' ? secret : Redacted.value(secret);
