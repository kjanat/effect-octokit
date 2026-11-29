import { operation } from '../../effect/execution/index.ts';
import type { EffectAuthenticator } from './strategies.ts';

export function bindAuth<A extends (...args: never[]) => unknown>(client: {
	auth: A;
}): EffectAuthenticator<A>;
export function bindAuth(client: { auth: (...args: never[]) => unknown }) {
	return (...args: never[]) => operation(async () => client.auth(...args));
}
