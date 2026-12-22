import { describe, expect, it } from "vitest";
import { firstRegionalPartnerContractTerms, sampleRoutes } from "@airline-career-sim/game-data";
import {
  aircraftInstanceIdSchema,
  contractIdSchema,
  contractSchema,
  routeIdSchema,
  routeSchema
} from "@airline-career-sim/shared";
import type {
  AcquisitionType,
  Contract,
  PartnerContractTerms,
  Route,
  RouteId,
  SaveGame
} from "@airline-career-sim/shared";
import { calculateAircraftEffectiveReliability } from "../simulation/aircraftReadiness";
import {
  AIRCRAFT_MAINTENANCE_BLOCKED,
  AIRCRAFT_OWNERSHIP_NOT_ALLOWED,
  AIRCRAFT_RELIABILITY_BELOW_MINIMUM,
  AIRCRAFT_RESTRICTED_TO_OTHER_CONTRACT,
  CONTRACT_NOT_PARTNER,
  PARTNER_CONTRACT_NOT_ACTIVE,
  PARTNER_TERMS_INVALID,
  ROUTE_MISSING,
  ROUTE_NOT_LINKED_TO_CONTRACT,
  ROUTE_NOT_OPERABLE,
  ROUTE_NOT_PARTNER_KIND,
  checkPartnerRouteEligibility,
  checkPartnerScheduleEligibility,
  listUnsetAircraftTerms
} from "./partnerEligibility";
import { AIRPORT_LOCKED } from "../routes/eligibility";
import { makeContract, makeSave } from "./settlementFixtures";

const PARTNER_CONTRACT_ID = contractIdSchema.parse("contract:test-partner-shuttle");
const OTHER_PARTNER_CONTRACT_ID = contractIdSchema.parse("contract:test-other-partner");
const PARTNER_ROUTE_ID: RouteId = routeIdSchema.parse("route:partner-crest-shuttle");
const SCHEDULED_ROUTE_ID: RouteId = routeIdSchema.parse("route:scheduled-shuttle");
const OTHER_ROUTE_ID: RouteId = routeIdSchema.parse("route:other-partner-shuttle");

/** Partner terms with every restriction and penalty the first partner template sets. */
const TERMS: PartnerContractTerms = firstRegionalPartnerContractTerms;

/**
 * Builds a parsed partner contract, active by default, with the given aircraft requirements.
 *
 * @param overrides - Fields to replace on the contract, such as status or terms.
 * @returns A contract that passes the shared contract schema.
 */
const partnerContract = (overrides: Partial<Contract> = {}): Contract =>
  contractSchema.parse({
    ...makeContract({
      id: PARTNER_CONTRACT_ID,
      type: "partner",
      status: "active",
      requirements: [
        { type: "operate-route", description: "Fly the partner route.", targetValue: 2 }
      ]
    }),
    partnerTerms: TERMS,
    ...overrides
  });

/**
 * Builds a partner route on the sample KCCY to KMCW pair, linked to the given contract ids.
 *
 * @param overrides - Fields to replace on the route, such as routeType or status.
 * @returns A route that passes the shared route schema.
 */
const partnerRoute = (overrides: Partial<Route> = {}): Route =>
  routeSchema.parse({
    ...sampleRoutes[0],
    id: PARTNER_ROUTE_ID,
    routeType: "partner",
    status: "active",
    relatedContractIds: [PARTNER_CONTRACT_ID],
    ...overrides
  });

/**
 * Lists the two airports a route uses, so the fixture can unlock them.
 *
 * @param route - Route to read.
 * @returns Origin and destination airport ids.
 */
const airportIdsOf = (route: Route) => [route.originAirportId, route.destinationAirportId];

/**
 * Builds a save holding one partner contract and one partner route, plus the starter aircraft.
 *
 * @param contract - Partner contract to place on the save.
 * @param routes - Routes to place on the save. Defaults to one partner route.
 * @returns A save ready for partner eligibility checks.
 */
const partnerSave = (contract: Contract, routes: Route[] = [partnerRoute()]): SaveGame => {
  const base = makeSave([contract]);
  return {
    ...base,
    routes,
    unlockedAirportIds: [...base.unlockedAirportIds, ...routes.flatMap(airportIdsOf)]
  };
};

/**
 * Returns the save's starter aircraft instance, failing loudly if the fixture has none.
 *
 * @param save - Save to read.
 * @returns The first aircraft instance on the save.
 */
const starterAircraft = (save: SaveGame) => {
  const aircraft = save.aircraft[0];
  if (!aircraft) {
    throw new Error("Fixture save requires a starter aircraft.");
  }
  return aircraft;
};

/**
 * Replaces the starter aircraft on a save with the given fields.
 *
 * @param save - Save to change.
 * @param changes - Fields to replace on the aircraft instance.
 * @returns A copy of the save with the changed aircraft.
 */
const withAircraft = (save: SaveGame, changes: Partial<SaveGame["aircraft"][number]>): SaveGame => {
  const aircraft = starterAircraft(save);
  return { ...save, aircraft: [{ ...aircraft, ...changes }] };
};

/**
 * Sets the starter aircraft's acquisition type while keeping ownership consistent.
 *
 * @param save - Save to change.
 * @param acquisitionType - Acquisition type to give the aircraft.
 * @returns A copy of the save with the new acquisition type.
 */
const withAcquisition = (save: SaveGame, acquisitionType: AcquisitionType): SaveGame => {
  const aircraft = starterAircraft(save);
  return withAircraft(save, {
    ownership: { ...aircraft.ownership, acquisitionType }
  });
};

/**
 * Returns the aircraft id of the starter aircraft as a parsed id.
 *
 * @param save - Save to read.
 * @returns The starter aircraft id.
 */
const starterAircraftId = (save: SaveGame) =>
  aircraftInstanceIdSchema.parse(starterAircraft(save).id);

describe("checkPartnerRouteEligibility", () => {
  it("accepts a live partner route that names an active partner contract, with both airports", () => {
    const contract = partnerContract();
    const save = partnerSave(contract);

    const result = checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.route.id).toBe(PARTNER_ROUTE_ID);
      expect(result.value.origin.id).toBe(sampleRoutes[0].originAirportId);
      expect(result.value.destination.id).toBe(sampleRoutes[0].destinationAirportId);
    }
  });

  it("refuses a non-partner contract, so an ordinary contract never unlocks partner routes", () => {
    const contract = contractSchema.parse(makeContract({ type: "operational" }));
    const save = partnerSave(contract);

    expect(checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID)).toEqual({
      ok: false,
      error: {
        code: CONTRACT_NOT_PARTNER,
        contractId: contract.id,
        contractType: "operational"
      }
    });
  });

  it("refuses a partner contract with no partner terms, and names the terms failure", () => {
    const contract = partnerContract({ partnerTerms: undefined });
    const save = partnerSave(contract);

    const result = checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID);

    expect(result).toEqual({
      ok: false,
      error: {
        code: PARTNER_TERMS_INVALID,
        error: { code: "partner-terms-missing", contractId: contract.id }
      }
    });
  });

  it("refuses an offered partner contract, because a route only serves an accepted contract", () => {
    const contract = partnerContract({ status: "offered" });
    const save = partnerSave(contract);

    expect(checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID)).toEqual({
      ok: false,
      error: { code: PARTNER_CONTRACT_NOT_ACTIVE, contractId: contract.id, status: "offered" }
    });
  });

  it("refuses a route id that is not on the save", () => {
    const contract = partnerContract();
    const save = partnerSave(contract);

    expect(checkPartnerRouteEligibility(save, contract, OTHER_ROUTE_ID)).toEqual({
      ok: false,
      error: { code: ROUTE_MISSING, routeId: OTHER_ROUTE_ID }
    });
  });

  it("refuses an ordinary scheduled route, even one that names the contract", () => {
    const contract = partnerContract();
    const save = partnerSave(contract, [
      partnerRoute({ id: SCHEDULED_ROUTE_ID, routeType: "scheduled" })
    ]);

    expect(checkPartnerRouteEligibility(save, contract, SCHEDULED_ROUTE_ID)).toEqual({
      ok: false,
      error: {
        code: ROUTE_NOT_PARTNER_KIND,
        routeId: SCHEDULED_ROUTE_ID,
        routeType: "scheduled"
      }
    });
  });

  it("refuses a partner route that belongs to a different partner contract", () => {
    const contract = partnerContract();
    const save = partnerSave(contract, [
      partnerRoute({ id: OTHER_ROUTE_ID, relatedContractIds: [OTHER_PARTNER_CONTRACT_ID] })
    ]);

    expect(checkPartnerRouteEligibility(save, contract, OTHER_ROUTE_ID)).toEqual({
      ok: false,
      error: {
        code: ROUTE_NOT_LINKED_TO_CONTRACT,
        routeId: OTHER_ROUTE_ID,
        contractId: contract.id
      }
    });
  });

  it.each(["closed", "suspended"] as const)(
    "refuses a %s partner route, because it cannot be flown",
    (status) => {
      const contract = partnerContract();
      const save = partnerSave(contract, [partnerRoute({ status })]);

      expect(checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID)).toEqual({
        ok: false,
        error: { code: ROUTE_NOT_OPERABLE, routeId: PARTNER_ROUTE_ID, status }
      });
    }
  );

  it("refuses a partner route whose airport the airline has not unlocked, using the Act 1 airport rule", () => {
    const contract = partnerContract();
    const base = partnerSave(contract);
    const save = {
      ...base,
      unlockedAirportIds: base.unlockedAirportIds.filter(
        (id) => id !== sampleRoutes[0].destinationAirportId
      )
    };

    const result = checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID);

    expect(result).toEqual({
      ok: false,
      error: {
        code: AIRPORT_LOCKED,
        role: "destination",
        airportId: sampleRoutes[0].destinationAirportId
      }
    });
  });

  it("never changes the save or the contract it checks", () => {
    const contract = partnerContract();
    const save = partnerSave(contract);
    const before = JSON.stringify({ save, contract });

    checkPartnerRouteEligibility(save, contract, PARTNER_ROUTE_ID);

    expect(JSON.stringify({ save, contract })).toBe(before);
  });
});

describe("checkPartnerScheduleEligibility", () => {
  it("accepts an unrestricted aircraft on a partner route and lists every aircraft figure as unset", () => {
    const contract = partnerContract();
    const save = partnerSave(contract);

    const result = checkPartnerScheduleEligibility(save, contract, {
      aircraftInstanceId: starterAircraftId(save),
      routeId: PARTNER_ROUTE_ID
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.unsetTerms).toEqual([{ code: "aircraft-requirements-unset" }]);
    }
  });

  it("refuses an aircraft id that is not on the save", () => {
    const contract = partnerContract();
    const save = partnerSave(contract);
    const missingId = aircraftInstanceIdSchema.parse("aircraft:not-in-save");

    expect(
      checkPartnerScheduleEligibility(save, contract, {
        aircraftInstanceId: missingId,
        routeId: PARTNER_ROUTE_ID
      })
    ).toEqual({
      ok: false,
      error: { code: "aircraft-missing", aircraftInstanceId: missingId }
    });
  });

  it("refuses an aircraft restricted to a different contract, so it cannot serve this partner", () => {
    const contract = partnerContract();
    const base = partnerSave(contract);
    const save = withAircraft(base, {
      ownership: {
        ...starterAircraft(base).ownership,
        restrictedToContractIds: [OTHER_PARTNER_CONTRACT_ID]
      }
    });

    expect(
      checkPartnerScheduleEligibility(save, contract, {
        aircraftInstanceId: starterAircraftId(save),
        routeId: PARTNER_ROUTE_ID
      })
    ).toEqual({
      ok: false,
      error: {
        code: AIRCRAFT_RESTRICTED_TO_OTHER_CONTRACT,
        aircraftInstanceId: starterAircraftId(save),
        restrictedToContractIds: [OTHER_PARTNER_CONTRACT_ID]
      }
    });
  });

  it("accepts an aircraft restricted to this contract, so partner aircraft can fly partner routes", () => {
    const contract = partnerContract();
    const base = partnerSave(contract);
    const save = withAircraft(base, {
      ownership: { ...starterAircraft(base).ownership, restrictedToContractIds: [contract.id] }
    });

    const result = checkPartnerScheduleEligibility(save, contract, {
      aircraftInstanceId: starterAircraftId(save),
      routeId: PARTNER_ROUTE_ID
    });

    expect(result.ok).toBe(true);
  });

  it("refuses a grounded aircraft, as the flight block check does", () => {
    const contract = partnerContract();
    const base = partnerSave(contract);
    const save = withAircraft(base, { maintenanceStatus: "grounded" });

    expect(
      checkPartnerScheduleEligibility(save, contract, {
        aircraftInstanceId: starterAircraftId(save),
        routeId: PARTNER_ROUTE_ID
      })
    ).toEqual({
      ok: false,
      error: {
        code: AIRCRAFT_MAINTENANCE_BLOCKED,
        aircraftInstanceId: starterAircraftId(save),
        maintenanceStatus: "grounded"
      }
    });
  });

  it("refuses an aircraft whose acquisition type the partner contract does not allow", () => {
    const contract = partnerContract({
      partnerAircraftRequirements: {
        allowedOwnershipTypes: ["partner-owned"],
        restrictedToPartnerFlying: false
      }
    });
    const base = partnerSave(contract);
    const save = withAcquisition(base, "starting-aircraft");

    expect(
      checkPartnerScheduleEligibility(save, contract, {
        aircraftInstanceId: starterAircraftId(save),
        routeId: PARTNER_ROUTE_ID
      })
    ).toEqual({
      ok: false,
      error: {
        code: AIRCRAFT_OWNERSHIP_NOT_ALLOWED,
        aircraftInstanceId: starterAircraftId(save),
        acquisitionType: "starting-aircraft",
        allowedAcquisitionTypes: ["partner-owned"]
      }
    });
  });

  it("refuses an aircraft below the partner's minimum reliability, and accepts one at the minimum", () => {
    const base = partnerSave(partnerContract());
    const aircraftType = base.aircraftTypes.find(
      (item) => item.id === starterAircraft(base).aircraftTypeId
    );
    if (!aircraftType) {
      throw new Error("Fixture aircraft must have a type.");
    }
    const reliability = calculateAircraftEffectiveReliability(starterAircraft(base), aircraftType);
    const contractAt = (minimumReliability: number) =>
      partnerContract({
        partnerAircraftRequirements: {
          allowedOwnershipTypes: [starterAircraft(base).ownership.acquisitionType],
          minimumReliability,
          restrictedToPartnerFlying: false
        }
      });

    const below = contractAt(reliability + 1);
    expect(
      checkPartnerScheduleEligibility(partnerSave(below), below, {
        aircraftInstanceId: starterAircraftId(base),
        routeId: PARTNER_ROUTE_ID
      })
    ).toEqual({
      ok: false,
      error: {
        code: AIRCRAFT_RELIABILITY_BELOW_MINIMUM,
        aircraftInstanceId: starterAircraftId(base),
        reliability,
        minimumReliability: reliability + 1
      }
    });

    const atMinimum = contractAt(reliability);
    expect(
      checkPartnerScheduleEligibility(partnerSave(atMinimum), atMinimum, {
        aircraftInstanceId: starterAircraftId(base),
        routeId: PARTNER_ROUTE_ID
      }).ok
    ).toBe(true);
  });

  it("refuses a schedule whose route check fails, before any aircraft rule runs", () => {
    const contract = partnerContract();
    const save = partnerSave(contract, [partnerRoute({ status: "closed" })]);

    expect(
      checkPartnerScheduleEligibility(save, contract, {
        aircraftInstanceId: starterAircraftId(save),
        routeId: PARTNER_ROUTE_ID
      })
    ).toEqual({
      ok: false,
      error: { code: ROUTE_NOT_OPERABLE, routeId: PARTNER_ROUTE_ID, status: "closed" }
    });
  });
});

describe("listUnsetAircraftTerms", () => {
  it("reports unset minimum reliability and an unchecked minimum category, and never invents a figure", () => {
    const contract = partnerContract({
      partnerAircraftRequirements: {
        allowedOwnershipTypes: ["partner-owned"],
        minimumCategory: "commuter",
        restrictedToPartnerFlying: true
      }
    });

    expect(listUnsetAircraftTerms(contract)).toEqual([
      { code: "minimum-reliability-unset" },
      { code: "minimum-category-not-checked" },
      { code: "partner-flying-restriction-not-checked" }
    ]);
  });

  it("reports nothing when every aircraft figure the contract sets is fully specified", () => {
    const contract = partnerContract({
      partnerAircraftRequirements: {
        allowedOwnershipTypes: ["partner-owned"],
        minimumReliability: 70,
        restrictedToPartnerFlying: false
      }
    });

    expect(listUnsetAircraftTerms(contract)).toEqual([]);
  });
});
