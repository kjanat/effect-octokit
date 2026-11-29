import type { Effect, Stream } from 'effect';

// These fixtures are compiled without executing their operations.
export function expectEffect<A, E, R>(_value: Effect.Effect<A, E, R>): void {}
export function expectStream<A, E, R>(_value: Stream.Stream<A, E, R>): void {}
