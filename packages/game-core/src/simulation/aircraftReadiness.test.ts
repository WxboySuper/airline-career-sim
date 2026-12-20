import { describe, expect, it } from "vitest";

import { aircraftTypes } from "@airline-career-sim/game-data";
import type { AircraftInstance } from "@airline-career-sim/shared";

import {
  AIRCRAFT_LOW_CONDITION_THRESHOLD,
  calculateAircraftCancellationRisk,
  calculateAircraftEffectiveReliability,
  evaluateAircraftReadiness,
  isAircraftMaintenanceBlocked,
  listStarterAircraft
} from "../index";

const makeAircraft = (
  overrides: Partial<
    Pick<AircraftInstance, "condition" | "reliabilityModifier" | "maintenanceStatus">
  > = {}
) => ({
  condition: 80,
  reliabilityModifier: 0,
  maintenanceStatus: "available" as const,
  ...overrides
});

describe("aircraft operational readiness", () => {
  it("blocks only grounded and in-maintenance aircraft", () => {
    for (const maintenanceStatus of ["available", "inspection-due", "maintenance-due"] as const) {
      expect(isAircraftMaintenanceBlocked(maintenanceStatus)).toBe(false);
    }
    for (const maintenanceStatus of ["grounded", "in-maintenance"] as const) {
      expect(isAircraftMaintenanceBlocked(maintenanceStatus)).toBe(true);
    }
  });

  it("reports a healthy aircraft as ready without a warning", () => {
    const readiness = evaluateAircraftReadiness(makeAircraft({ condition: 100 }), {
      reliabilityRating: 100
    });

    expect(readiness).toMatchObject({
      status: "ready",
      schedulable: true,
      reasonCode: null,
      reason: null,
      effectiveReliability: 100,
      cancellationRisk: 0
    });
  });

  it("warns on very low condition without blocking scheduling and reports added cancellation risk", () => {
    const readiness = evaluateAircraftReadiness(makeAircraft({ condition: 5 }), {
      reliabilityRating: 60
    });

    expect(readiness).toMatchObject({
      status: "ready-with-warning",
      schedulable: true,
      reasonCode: "low-condition",
      effectiveReliability: 60
    });
    if (readiness.status !== "ready-with-warning") {
      throw new Error("Expected low-condition readiness warning.");
    }
    expect(readiness.reason).toContain("5/100");
    expect(readiness.addedCancellationRisk).toBeCloseTo(0.19);
    expect(readiness.cancellationRisk).toBeCloseTo(0.23);

    const healthy = evaluateAircraftReadiness(makeAircraft({ condition: 100 }), {
      reliabilityRating: 60
    });
    expect(readiness.cancellationRisk).toBeGreaterThan(healthy.cancellationRisk);
  });

  it("starts warning at the low-condition threshold and not above it", () => {
    const atThreshold = evaluateAircraftReadiness(
      makeAircraft({ condition: AIRCRAFT_LOW_CONDITION_THRESHOLD }),
      { reliabilityRating: 70 }
    );
    const aboveThreshold = evaluateAircraftReadiness(
      makeAircraft({ condition: AIRCRAFT_LOW_CONDITION_THRESHOLD + 1 }),
      { reliabilityRating: 70 }
    );

    expect(atThreshold.status).toBe("ready-with-warning");
    expect(aboveThreshold.status).toBe("ready");
  });

  it("reports a reason for grounded and in-maintenance aircraft even at low condition", () => {
    for (const maintenanceStatus of ["grounded", "in-maintenance"] as const) {
      const readiness = evaluateAircraftReadiness(
        makeAircraft({ condition: 1, maintenanceStatus }),
        { reliabilityRating: 70 }
      );

      expect(readiness).toMatchObject({
        status: "blocked",
        schedulable: false,
        reasonCode: maintenanceStatus
      });
      expect(readiness.reason.length).toBeGreaterThan(0);
    }
  });

  it("applies the instance reliability modifier and clamps effective reliability", () => {
    expect(
      calculateAircraftEffectiveReliability(makeAircraft({ reliabilityModifier: 30 }), {
        reliabilityRating: 90
      })
    ).toBe(100);
    expect(
      calculateAircraftEffectiveReliability(makeAircraft({ reliabilityModifier: -30 }), {
        reliabilityRating: 10
      })
    ).toBe(0);
    expect(
      calculateAircraftCancellationRisk(makeAircraft({ condition: 80, reliabilityModifier: -10 }), {
        reliabilityRating: 60
      })
    ).toBeCloseTo(0.09);
  });

  it("shows the rugged expensive starter aircraft as more reliable than the budget starter", () => {
    const [aster, kestrel] = listStarterAircraft(aircraftTypes);
    if (!aster || !kestrel) {
      throw new Error("Expected two starter aircraft types.");
    }

    expect(kestrel.purchasePrice).toBeGreaterThan(aster.purchasePrice);
    expect(kestrel.reliabilityRating).toBeGreaterThan(aster.reliabilityRating);

    const aircraft = makeAircraft({ condition: 70 });
    const budgetReadiness = evaluateAircraftReadiness(aircraft, aster);
    const ruggedReadiness = evaluateAircraftReadiness(aircraft, kestrel);

    expect(ruggedReadiness.status).toBe("ready");
    expect(budgetReadiness.status).toBe("ready");
    expect(ruggedReadiness.effectiveReliability).toBeGreaterThan(
      budgetReadiness.effectiveReliability
    );
    expect(ruggedReadiness.cancellationRisk).toBeLessThan(budgetReadiness.cancellationRisk);
  });
});
