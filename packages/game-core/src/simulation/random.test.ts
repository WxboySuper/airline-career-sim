import { describe, expect, it } from "vitest";

import { createSeededRandomSource } from "./random";

const drawSequence = (seed: number, count: number): number[] => {
  const random = createSeededRandomSource(seed);
  return Array.from({ length: count }, () => random());
};

describe("createSeededRandomSource", () => {
  it("repeats the same sequence for the same seed, so a run can be reproduced", () => {
    expect(drawSequence(20260511, 50)).toEqual(drawSequence(20260511, 50));
  });

  it("produces different sequences for different seeds, so runs are not fixed", () => {
    expect(drawSequence(1, 20)).not.toEqual(drawSequence(2, 20));
  });

  it("keeps every value in the half-open range [0, 1) that the flight rules expect", () => {
    const values = drawSequence(7, 2000);

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("continues one stream across calls rather than restarting for each day", () => {
    const shared = createSeededRandomSource(99);
    const firstDay = [shared(), shared()];
    const secondDay = [shared(), shared()];

    expect([...firstDay, ...secondDay]).toEqual(drawSequence(99, 4));
  });
});
