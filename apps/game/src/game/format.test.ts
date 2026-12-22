import { describe, expect, it } from "vitest";

import {
  formatAirportClass,
  formatCountdown,
  formatDate,
  formatDateTime,
  formatMaintenanceStatus,
  formatMoney,
  formatObjectiveType,
  formatOperatingDate,
  formatPaceDetails,
  formatPercent,
  formatRunwayClass,
  formatSignedMoney,
  formatTransactionCategory
} from "./format";

describe("format helpers", () => {
  it("formats currency and signed amounts", () => {
    expect(formatMoney(125000)).toBe("$125,000");
    expect(formatMoney(-3500.4)).toBe("-$3,500");
    expect(formatMoney(0)).toBe("$0");
    expect(formatSignedMoney(900)).toBe("+$900");
    expect(formatSignedMoney(-250)).toBe("-$250");
    expect(formatSignedMoney(0)).toBe("$0");
  });

  it("formats UTC dates, times, and operating dates", () => {
    expect(formatDateTime("2026-05-04T08:05:00.000Z")).toBe("May 4, 2026 · 08:05 UTC");
    expect(formatDate("2026-05-04T08:05:00.000Z")).toBe("May 4, 2026");
    expect(formatOperatingDate("2026-05-04")).toBe("May 4, 2026");
    expect(formatDateTime("not-a-date")).toBe("not-a-date");
    expect(formatDate("not-a-date")).toBe("not-a-date");
    expect(formatOperatingDate("bad")).toBe("bad");
  });

  it("formats percentages, pace details, and countdowns", () => {
    expect(formatPercent(99.6)).toBe("100%");
    expect(
      formatPaceDetails({
        id: "standard",
        displayName: "Standard",
        realMinutesPerGameDay: 60,
        catchUpEnabled: true
      })
    ).toBe("Standard · 60 real min / game day");
    expect(formatCountdown(59_001)).toBe("01:00");
    expect(formatCountdown(3_665_000)).toBe("01:01:05");
    expect(formatCountdown(-50)).toBe("00:00");
  });

  it("formats catalog labels with fallbacks", () => {
    expect(formatObjectiveType("main-story")).toBe("Main Story");
    expect(formatObjectiveType("custom-type")).toBe("custom-type");
    expect(formatObjectiveType(undefined)).toBe("Objective");
    expect(formatTransactionCategory("passenger-revenue")).toBe("Passenger Revenue");
    expect(formatTransactionCategory("other")).toBe("Other");
    expect(formatAirportClass("community")).toBe("Community Airport");
    expect(formatAirportClass(undefined)).toBe("Unclassified");
    expect(formatMaintenanceStatus("available")).toBe("Available");
    expect(formatMaintenanceStatus("grounded")).toBe("Grounded");
    expect(formatRunwayClass("short")).toBe("Short");
    expect(formatRunwayClass("mystery")).toBe("mystery");
  });
});
