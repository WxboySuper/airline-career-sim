import { describe, expect, it } from "vitest";
import {
  actOneFeatureUnlocks,
  aircraftTypes,
  sampleRoutes,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import { routeSchema } from "@airline-career-sim/shared";
import type { FeatureUnlockId, Route, SaveGame } from "@airline-career-sim/shared";
import { createNewAirlineSave } from "../index.js";
import { canOpenRoute, evaluateRouteAuthority } from "./authority.js";

const SECOND_ROUTE_PERMISSION: FeatureUnlockId = "unlock:second-route-permission";
const PRIVATE_CONTRACTS: FeatureUnlockId = "unlock:private-contracts";
const ALL_ACT_ONE_UNLOCKS = actOneFeatureUnlocks.map((unlock) => unlock.id);

/**
 * Builds a fresh founder save with the same starter inputs the other game-core tests use.
 *
 * @returns A new Act 1 save.
 */
const freshSave = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:local-founder",
    airlineName: "Cedar Valley Air",
    airlineCode: "CVA",
    founderName: "Local Founder",
    starterAirportId: startingAirportChoices[0]?.id,
    starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: "2026-05-04T08:00:00.000-05:00",
    currentGameTime: "2026-05-04T08:00:00.000-05:00"
  });

/**
 * Adds unlocks to the airline's granted unlock list.
 *
 * @param save - Save to extend.
 * @param unlockIds - Unlocks to grant.
 * @returns A copy of the save with the unlocks granted.
 */
const withUnlocks = (save: SaveGame, unlockIds: readonly FeatureUnlockId[]): SaveGame => ({
  ...save,
  airline: {
    ...save.airline,
    featureUnlocks: [...save.airline.featureUnlocks, ...unlockIds]
  }
});

/**
 * Builds a valid route record of the given kind from the sample fixture.
 *
 * @param routeType - Route kind to give the record.
 * @param index - Distinguishes route IDs within one save.
 * @returns A parsed route record.
 */
const routeOfType = (routeType: Route["routeType"], index: number): Route => {
  const [template] = sampleRoutes;
  if (!template) {
    throw new Error("sampleRoutes must contain at least one route fixture.");
  }
  return routeSchema.parse({ ...template, id: `route:authority-${index}`, routeType });
};

/**
 * Adds route records of the given kinds to a save.
 *
 * @param save - Save to extend.
 * @param routeTypes - Kinds of routes to append, in order.
 * @returns A copy of the save with the routes appended.
 */
const withRoutes = (save: SaveGame, routeTypes: readonly Route["routeType"][]): SaveGame => ({
  ...save,
  routes: routeTypes.map((routeType, index) => routeOfType(routeType, index))
});

describe("route authority at the start of Act 1", () => {
  it("starts with one scheduled slot, no routes, and only scheduled routes granted", () => {
    const status = evaluateRouteAuthority(freshSave());

    expect(status.scheduledRouteCount).toBe(0);
    expect(status.scheduledRouteLimit).toBe(1);
    expect(status.grantedRouteTypes).toEqual(["scheduled"]);
  });

  it("allows the founder to open the first scheduled route", () => {
    const result = canOpenRoute(freshSave(), { routeType: "scheduled" });

    expect(result.ok).toBe(true);
  });

  it("refuses private contract routes until the private contract unlock is held", () => {
    const save = freshSave();
    const result = canOpenRoute(save, { routeType: "private_contract" });

    expect(result).toEqual({
      ok: false,
      error: { code: "authority-insufficient", routeType: "private_contract" }
    });
    expect(
      canOpenRoute(withUnlocks(save, [PRIVATE_CONTRACTS]), { routeType: "private_contract" }).ok
    ).toBe(true);
  });
});

describe("scheduled route limit", () => {
  it("refuses a second scheduled route while the single slot is in use", () => {
    const save = withRoutes(freshSave(), ["scheduled"]);
    const result = canOpenRoute(save, { routeType: "scheduled" });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "route-limit-reached",
        routeType: "scheduled",
        scheduledRouteCount: 1,
        scheduledRouteLimit: 1
      }
    });
  });

  it("loosens to two slots once the second route permission is held", () => {
    const save = withUnlocks(withRoutes(freshSave(), ["scheduled"]), [SECOND_ROUTE_PERMISSION]);
    const status = evaluateRouteAuthority(save);

    expect(status.scheduledRouteLimit).toBe(2);
    expect(canOpenRoute(save, { routeType: "scheduled" }).ok).toBe(true);
  });

  it("tightens again when both permitted slots are full", () => {
    const save = withUnlocks(withRoutes(freshSave(), ["scheduled", "scheduled"]), [
      SECOND_ROUTE_PERMISSION
    ]);
    const result = canOpenRoute(save, { routeType: "scheduled" });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "route-limit-reached",
        routeType: "scheduled",
        scheduledRouteCount: 2,
        scheduledRouteLimit: 2
      }
    });
  });

  it("does not count private contract routes against scheduled slots", () => {
    const save = withUnlocks(withRoutes(freshSave(), ["scheduled", "private_contract"]), [
      PRIVATE_CONTRACTS
    ]);
    const status = evaluateRouteAuthority(save);

    expect(status.scheduledRouteCount).toBe(1);
    expect(canOpenRoute(save, { routeType: "private_contract" }).ok).toBe(true);
    expect(canOpenRoute(save, { routeType: "scheduled" }).ok).toBe(false);
  });
});

describe("route kinds outside Act 1 authority", () => {
  it("never grants partner, charter, or training routes, even with every Act 1 unlock held", () => {
    const save = withUnlocks(freshSave(), ALL_ACT_ONE_UNLOCKS);
    const status = evaluateRouteAuthority(save);

    expect(status.grantedRouteTypes).not.toContain("partner");
    expect(status.grantedRouteTypes).not.toContain("charter");
    expect(status.grantedRouteTypes).not.toContain("training");
    for (const routeType of ["partner", "charter", "training"] as const) {
      expect(canOpenRoute(save, { routeType })).toEqual({
        ok: false,
        error: { code: "authority-insufficient", routeType }
      });
    }
  });
});

describe("route authority is a read-only check", () => {
  it("leaves the save unchanged when evaluating or checking a route", () => {
    const save = withUnlocks(withRoutes(freshSave(), ["scheduled"]), [SECOND_ROUTE_PERMISSION]);
    const before = structuredClone(save);

    evaluateRouteAuthority(save);
    canOpenRoute(save, { routeType: "scheduled" });
    canOpenRoute(save, { routeType: "private_contract" });

    expect(save).toEqual(before);
  });
});

describe("route authority data consistency", () => {
  it("gates on unlocks that exist in the Act 1 catalog", () => {
    expect(ALL_ACT_ONE_UNLOCKS).toContain(SECOND_ROUTE_PERMISSION);
    expect(ALL_ACT_ONE_UNLOCKS).toContain(PRIVATE_CONTRACTS);
  });

  it("starts without the second route permission or private contracts", () => {
    const save = freshSave();

    expect(save.airline.featureUnlocks).not.toContain(SECOND_ROUTE_PERMISSION);
    expect(save.airline.featureUnlocks).not.toContain(PRIVATE_CONTRACTS);
  });
});
