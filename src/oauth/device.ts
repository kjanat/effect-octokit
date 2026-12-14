import { Duration, Effect, Schedule, Schema } from 'effect';
import type { OAuthTransport } from './transport.ts';
import { decode, exchange, OAuthError, send } from './transport.ts';

export type DeviceOptions = OAuthTransport &
	(
		| { readonly clientType?: 'oauth-app'; readonly scopes?: readonly string[] }
		| { readonly clientType: 'github-app'; readonly scopes?: never }
	);
const seconds = Schema.Int.check(Schema.isGreaterThan(0));
const Challenge = Schema.Struct({
	device_code: Schema.NonEmptyString,
	user_code: Schema.NonEmptyString,
	verification_uri: Schema.NonEmptyString,
	expires_in: seconds,
	interval: seconds,
});
export type DeviceVerification = typeof Challenge.Type;
export const createDeviceCode = (options: DeviceOptions) =>
	send(options, '/login/device/code', {
		client_id: options.clientId,
		scope: options.scopes?.join(' '),
	}).pipe(Effect.flatMap(decode(Challenge)));
export const exchangeDeviceCode = (options: OAuthTransport, deviceCode: string) =>
	exchange(options, {
		device_code: deviceCode,
		grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
	});

export const authenticateDevice = Effect.fn('GitHub.OAuth.authenticateDevice')(function* <E, R>(
	options: DeviceOptions,
	onVerification: (challenge: DeviceVerification) => Effect.Effect<unknown, E, R>,
) {
	const challenge = yield* createDeviceCode(options);
	let interval = challenge.interval;
	const poll = exchangeDeviceCode(options, challenge.device_code).pipe(
		Effect.retry({
			while: (error) => {
				return error.code === 'authorization_pending' || error.code === 'slow_down';
			},
			schedule: Schedule.forever.pipe(
				Schedule.addDelay(({ input }: Schedule.Metadata<number, OAuthError>) => {
					if (input.code === 'slow_down') interval = Math.max(interval + 5, input.interval ?? 0);
					return Effect.succeed(Duration.seconds(interval));
				}),
			),
		}),
	);
	return yield* onVerification(challenge).pipe(
		Effect.andThen(Effect.sleep(Duration.seconds(interval))),
		Effect.andThen(poll),
		Effect.timeoutOrElse({
			duration: Duration.seconds(challenge.expires_in),
			orElse: () => Effect.fail(new OAuthError({ code: 'expired_token' })),
		}),
	);
});
