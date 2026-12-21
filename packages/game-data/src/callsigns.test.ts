import { describe, expect, it } from "vitest";

import { CALL_SIGN_POOL, pickAirlineName } from "./callsigns";

describe("call sign pool", () => {
  it("is large enough that repeated generating keeps offering new names", () => {
    expect(CALL_SIGN_POOL.length).toBeGreaterThanOrEqual(200);
    expect(new Set(CALL_SIGN_POOL.map((name) => name.toLowerCase())).size).toBe(
      CALL_SIGN_POOL.length
    );
  });

  it("stays clear of well-known real airline call signs", () => {
    const real = ["speedbird", "cactus", "brickyard", "citrus", "clipper", "shamrock", "delta"];
    const pool = CALL_SIGN_POOL.map((name) => name.toLowerCase());

    for (const name of real) expect(pool).not.toContain(name);
  });

  it("fits in the call sign field", () => {
    for (const name of CALL_SIGN_POOL) expect(name.length).toBeLessThanOrEqual(24);
  });

  it("suggests an airline name that goes with its call sign", () => {
    for (const roll of [0, 0.37, 0.99]) {
      const { airlineName, callsign } = pickAirlineName("", () => roll);

      expect(airlineName.startsWith(`${callsign} `)).toBe(true);
      expect(airlineName.length).toBeLessThanOrEqual(48);
    }
  });

  it("never suggests the call sign already entered", () => {
    const first = CALL_SIGN_POOL[0] ?? "";

    expect(pickAirlineName(first.toUpperCase(), () => 0).callsign).not.toBe(first);
    expect(pickAirlineName("", () => 0).callsign).toBe(first);
  });

  it("works without arguments, and fails loudly if the random source is out of range", () => {
    expect(CALL_SIGN_POOL).toContain(pickAirlineName().callsign);
    expect(() => pickAirlineName("", () => 1)).toThrow(/no names/);
  });
});
