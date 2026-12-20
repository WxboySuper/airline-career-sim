import type { RandomSource } from "./types";

const MULBERRY_INCREMENT = 0x6d2b79f5;
const UINT32_RANGE = 4294967296;

/**
 * Creates a deterministic random source from a seed, so the same seed always yields the same
 * sequence of values in [0, 1). Callers that run several days in a row should create one source
 * and pass it to every day, so the days draw from a single continuous stream.
 *
 * @param seed - Integer seed; only its unsigned 32-bit value is used.
 * @returns A function that returns the next pseudo-random number in [0, 1).
 */
export const createSeededRandomSource = (seed: number): RandomSource => {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  };
};
