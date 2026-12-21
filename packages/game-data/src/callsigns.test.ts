import { describe, expect, it } from "vitest";

import { CALL_SIGN_POOL, pickCallSign } from "./callsigns";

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

  it("never hands back the call sign already entered", () => {
    const first = CALL_SIGN_POOL[0] ?? "";

    expect(pickCallSign(first.toUpperCase(), () => 0)).not.toBe(first);
    expect(pickCallSign("", () => 0)).toBe(first);
  });
});
