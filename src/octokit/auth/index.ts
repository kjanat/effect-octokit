import { operation } from '../../effect/execution/index.ts';
import type { EffectAuthenticator } from './strategies.ts';

export function bindAuth<A extends (...args: never[]) => Promise<unknown>>(client: {
	auth: A;
}): EffectAuthenticator<A> {
	return ((...args: Parameters<A>) => operation(() => client.auth(...args))) as EffectAuthenticator<A>;
}
