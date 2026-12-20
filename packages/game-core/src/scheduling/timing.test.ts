import { describe, expect, it } from "vitest";

import {
  DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES,
  DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES,
  calculateBlockTimeMinutes,
  calculateMinimumTurnTimeMinutes,
  estimateBlockTimeMinutes
} from "../index";

describe("scheduled flight block time", () => {
  it("estimates normal block time with the default taxi allowance", () => {
    expect(DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES).toBe(12);
    expect(calculateBlockTimeMinutes({ distanceNm: 120, cruiseSpeedKtas: 120 })).toEqual({
      ok: true,
      value: 72
    });
  });

  it("adds a custom taxi allowance to the rounded enroute time", () => {
    expect(
      calculateBlockTimeMinutes({
        distanceNm: 90,
        cruiseSpeedKtas: 120,
        taxiBufferMinutes: 20
      })
    ).toEqual({ ok: true, value: 65 });
  });

  it("rounds fractional enroute minutes up to the next whole minute", () => {
    expect(
      calculateBlockTimeMinutes({
        distanceNm: 100,
        cruiseSpeedKtas: 130,
        taxiBufferMinutes: 0
      })
    ).toEqual({ ok: true, value: 47 });
  });

  it("truncates fractional taxi buffers and clamps negative buffers to zero", () => {
    expect(
      calculateBlockTimeMinutes({
        distanceNm: 10,
        cruiseSpeedKtas: 120,
        taxiBufferMinutes: 15.9
      })
    ).toEqual({ ok: true, value: 20 });
    expect(
      calculateBlockTimeMinutes({
        distanceNm: 10,
        cruiseSpeedKtas: 120,
        taxiBufferMinutes: -5
      })
    ).toEqual({ ok: true, value: 5 });
  });

  it("refuses non-positive or non-finite route distances", () => {
    for (const distanceNm of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(calculateBlockTimeMinutes({ distanceNm, cruiseSpeedKtas: 120 })).toEqual({
        ok: false,
        error: {
          code: "block-time-distance-invalid",
          field: "distanceNm",
          message: "Route distance must be a finite number greater than zero."
        }
      });
    }
  });

  it("refuses non-positive or non-finite cruise speeds", () => {
    for (const cruiseSpeedKtas of [0, -120, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(calculateBlockTimeMinutes({ distanceNm: 120, cruiseSpeedKtas })).toEqual({
        ok: false,
        error: {
          code: "block-time-cruise-speed-invalid",
          field: "cruiseSpeedKtas",
          message: "Aircraft cruise speed must be a finite number greater than zero."
        }
      });
    }
  });

  it("refuses non-finite taxi buffers", () => {
    for (const taxiBufferMinutes of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY
    ]) {
      expect(
        calculateBlockTimeMinutes({
          distanceNm: 120,
          cruiseSpeedKtas: 120,
          taxiBufferMinutes
        })
      ).toEqual({
        ok: false,
        error: {
          code: "block-time-taxi-buffer-invalid",
          field: "taxiBufferMinutes",
          message: "Taxi buffer must be a finite number of minutes."
        }
      });
    }
  });
});

describe("legacy scheduled flight block time estimation", () => {
  it("delegates normal, custom buffer, rounding, and negative buffer cases", () => {
    expect(estimateBlockTimeMinutes(120, 120)).toBe(72);
    expect(estimateBlockTimeMinutes(90, 120, 20)).toBe(65);
    expect(estimateBlockTimeMinutes(100, 130, 0)).toBe(47);
    expect(estimateBlockTimeMinutes(10, 120, -5)).toBe(5);
  });

  it("keeps the legacy fallback for inputs rejected by the structured helper", () => {
    expect(estimateBlockTimeMinutes(0, 120)).toBe(12);
    expect(estimateBlockTimeMinutes(120, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(estimateBlockTimeMinutes(120, 120, Number.NaN)).toBeNaN();
  });
});

describe("scheduled flight minimum turn time", () => {
  it("keeps the global minimum when the aircraft turn time is lower or equal", () => {
    expect(DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES).toBe(20);
    expect(calculateMinimumTurnTimeMinutes({ turnTimeMinutes: 10 })).toEqual({
      ok: true,
      value: 20
    });
    expect(calculateMinimumTurnTimeMinutes({ turnTimeMinutes: 20 })).toEqual({
      ok: true,
      value: 20
    });
  });

  it("uses the aircraft turn time when it is above the global minimum", () => {
    expect(calculateMinimumTurnTimeMinutes({ turnTimeMinutes: 25 })).toEqual({
      ok: true,
      value: 25
    });
  });

  it("refuses negative or non-finite aircraft turn times", () => {
    for (const turnTimeMinutes of [
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY
    ]) {
      expect(calculateMinimumTurnTimeMinutes({ turnTimeMinutes })).toEqual({
        ok: false,
        error: {
          code: "minimum-turn-time-invalid",
          field: "turnTimeMinutes",
          message: "Aircraft turn time must be a finite number of minutes that is zero or greater."
        }
      });
    }
  });
});
