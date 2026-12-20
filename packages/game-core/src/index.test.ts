import { describe, expect, it } from "vitest";

import { aircraftTypes, sampleSaveGame } from "@airline-career-sim/game-data";
import {
  acquisitionOptionSchema,
  saveGameSchema,
  type AircraftInstanceId,
  type AircraftManufacturerId,
  type AircraftTypeId,
  type AirportId,
  type ContractId,
  type FeatureUnlockId,
  type ObjectiveId,
  type ObjectiveProgressId,
  type ReportId,
  type RouteId,
  type ScheduleId
} from "@airline-career-sim/shared";

import {
  addRouteToSave,
  addScheduleToSave,
  calculateAirportDistanceNm,
  canAddRouteForCurrentAct,
  checkBuildFirstScheduleRequirement,
  checkChooseFirstRouteRequirement,
  checkOperationsReadiness,
  checkAircraftRouteSuitability,
  compareAircraftInSameCategory,
  createAircraftInstanceFromAcquisition,
  createLeasedAircraftInstance,
  createNewAirlineSave,
  createOperationsReadinessReport,
  createRoundTripSchedule,
  createRoutePlan,
  createStartingAircraftInstance,
  createUsedAircraftInstance,
  findAircraftById,
  getActiveRoutes,
  getAirlineRoutes,
  isAircraftAllowedForAct1,
  isRunwayCompatible,
  listAircraftByCategory,
  listAircraftByManufacturer,
  listStarterAircraft,
  runActOneOpeningCoreLoop,
  simulationModuleStatus,
  validateScheduledFlight,
  validateSaveGameRelationships
} from "./index";

describe("game-core package", () => {
  it("keeps the foundation marker", () => {
    expect(simulationModuleStatus).toBe("foundation-ready");
  });

  it("validates relationship integrity for the sample save", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);

    expect(validateSaveGameRelationships(parsedSave)).toEqual([]);
  });

  it("rejects a new save whose game clock predates airline founding", () => {
    expect(() =>
      createNewAirlineSave({
        userId: "user:before-founding" as never,
        airlineName: "Before Founding Air",
        founderName: "Test Founder",
        airlineCode: "BFA",
        createdAt: "2026-05-04T08:00:00.000Z",
        currentGameTime: "2020-01-01T00:00:00.000Z"
      })
    ).toThrow();
  });

  it("rejects parsed saves whose game clock predates airline founding", () => {
    expect(() =>
      saveGameSchema.parse({
        ...sampleSaveGame,
        currentGameTime: "2020-01-01T00:00:00.000Z"
      })
    ).toThrow();
  });

  it("reports missing save references without mutating the save", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      airline: {
        ...parsedSave.airline,
        routeIds: ["route:missing" as RouteId]
      }
    };

    expect(validateSaveGameRelationships(brokenSave)).toEqual([
      {
        path: "airline.routeIds",
        message: "Airline route reference is missing: route:missing"
      }
    ]);
    expect(parsedSave.airline.routeIds).toEqual(["route:kalo-kmcw"]);
  });

  it("reports missing activeTrackedObjectiveId", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      airline: {
        ...parsedSave.airline,
        activeTrackedObjectiveId: "objective:missing" as ObjectiveId
      }
    };

    expect(validateSaveGameRelationships(brokenSave)).toContainEqual({
      path: "airline.activeTrackedObjectiveId",
      message: "Airline active tracked objective must exist in save objectives."
    });
  });

  it("reports missing partnerContractId in aircraft ownership", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const aircraftId = parsedSave.aircraft[0].id;
    const brokenSave = {
      ...parsedSave,
      aircraft: parsedSave.aircraft.map((a) =>
        a.id === aircraftId
          ? {
              ...a,
              ownership: {
                ...a.ownership,
                partnerContractId: "contract:missing" as ContractId
              }
            }
          : a
      )
    };

    expect(validateSaveGameRelationships(brokenSave)).toContainEqual({
      path: `aircraft.${aircraftId}.ownership.partnerContractId`,
      message: "Aircraft ownership partner contract must exist."
    });
  });

  it("reports missing knownAirportIds and unlockedAirportIds", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      knownAirportIds: ["airport:missing" as AirportId],
      unlockedAirportIds: ["airport:missing2" as AirportId]
    };

    expect(validateSaveGameRelationships(brokenSave)).toContainEqual({
      path: "knownAirportIds",
      message: "Known airport reference is missing: airport:missing"
    });
    expect(validateSaveGameRelationships(brokenSave)).toContainEqual({
      path: "unlockedAirportIds",
      message: "Unlocked airport reference is missing: airport:missing2"
    });
  });

  it("reports missing references in contracts and requirements", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      contracts: [
        {
          ...parsedSave.contracts[0],
          relatedRouteId: "route:missing" as RouteId,
          trackableObjectiveId: "objective:missing" as ObjectiveId,
          relatedAirportIds: ["airport:missing" as AirportId],
          requirements: [
            {
              ...parsedSave.contracts[0].requirements[0],
              routeId: "route:missing" as RouteId,
              airportIds: ["airport:missing" as AirportId]
            }
          ]
        }
      ],
      objectiveProgress: [
        {
          ...parsedSave.objectiveProgress[0],
          objectiveId: "objective:missing" as ObjectiveId
        }
      ]
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Contract route must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Contract trackable objective must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Contract related airport reference is missing: airport:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Contract requirement route reference is missing: route:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Contract requirement airport reference is missing: airport:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Objective progress target must exist." })
    );
  });

  it("reports missing references in inbox messages and reports", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      inboxMessages: [
        {
          ...parsedSave.inboxMessages[0],
          relatedObjectiveId: "objective:missing" as ObjectiveId,
          relatedContractId: "contract:missing" as ContractId,
          relatedRouteId: "route:missing" as RouteId,
          relatedAircraftId: "aircraft:missing" as AircraftInstanceId,
          rewardUnlockId: "unlock:missing" as FeatureUnlockId
        }
      ],
      reports: [
        {
          ...parsedSave.reports[0],
          id: "report:test" as ReportId,
          aircraftConditionChanges: [
            {
              aircraftId: "aircraft:missing" as AircraftInstanceId,
              conditionBefore: 100,
              conditionAfter: 90
            }
          ]
        }
      ]
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Inbox message objective must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Inbox message contract must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Inbox message route must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Inbox message aircraft must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Inbox message reward unlock must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Report aircraft reference is missing: aircraft:missing" })
    );
  });

  it("reports missing references in finance state transaction history", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      financeState: {
        ...parsedSave.financeState,
        transactionHistory: [
          {
            id: "tx:1",
            amount: 100,
            date: "2026-05-04T08:00:00.000-05:00",
            category: "other",
            description: "Test",
            relatedAircraftId: "aircraft:missing" as AircraftInstanceId,
            relatedContractId: "contract:missing" as ContractId,
            relatedRouteId: "route:missing" as RouteId
          }
        ]
      }
    };

    const issues = validateSaveGameRelationships(brokenSave as SaveGame);
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Finance state transaction aircraft must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Finance state transaction contract must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Finance state transaction route must exist." })
    );
  });

  it("reports missing references in objective state progress and completed", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      objectiveState: {
        ...parsedSave.objectiveState,
        activeObjectiveIds: ["objective:missing" as ObjectiveId],
        completedObjectiveIds: ["objective:missing" as ObjectiveId],
        objectiveProgressIds: ["objective-progress:missing" as ObjectiveProgressId]
      }
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Objective state active objective reference is missing: objective:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Objective state completed objective reference is missing: objective:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Objective state progress reference is missing: objective-progress:missing"
      })
    );
  });

  it("reports missing references in routes, schedules, and flights", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      routes: [
        {
          ...parsedSave.routes[0],
          originAirportId: "airport:missing" as AirportId,
          destinationAirportId: "airport:missing" as AirportId,
          assignedScheduleIds: ["schedule:missing" as ScheduleId],
          relatedContractIds: ["contract:missing" as ContractId]
        }
      ],
      schedules: [
        {
          ...parsedSave.schedules[0],
          aircraftInstanceId: "aircraft:missing" as AircraftInstanceId,
          baseAirportId: "airport:missing" as AirportId,
          flights: [
            {
              ...parsedSave.schedules[0].flights[0],
              routeId: "route:missing" as RouteId,
              aircraftInstanceId: "aircraft:missing" as AircraftInstanceId
            }
          ]
        }
      ]
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Route origin airport must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Route destination airport must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Route schedule reference is missing: schedule:missing" })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Route related contract reference is missing: contract:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Schedule aircraft must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Schedule base airport must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Scheduled flight route must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Scheduled flight aircraft must exist." })
    );
  });

  it("reports missing references in airline collections and aircraft entities", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      airline: {
        ...parsedSave.airline,
        contractIds: ["contract:missing" as ContractId],
        objectiveProgressIds: ["objective-progress:missing" as ObjectiveProgressId],
        featureUnlocks: ["unlock:missing" as FeatureUnlockId]
      },
      aircraftTypes: [
        {
          ...parsedSave.aircraftTypes[0],
          manufacturerId: "manufacturer:missing" as AircraftManufacturerId
        }
      ],
      aircraft: [
        {
          ...parsedSave.aircraft[0],
          aircraftTypeId: "aircraft-type:missing" as AircraftTypeId,
          assignedBase: "airport:missing" as AirportId,
          assignedScheduleId: "schedule:missing" as ScheduleId
        }
      ]
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Airline contract reference is missing: contract:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Airline objective progress reference is missing: objective-progress:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Airline unlock reference is missing: unlock:missing" })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Aircraft type manufacturer must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Aircraft instance type must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Aircraft assigned base must exist." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Aircraft assigned schedule must exist." })
    );
  });

  it("reports missing restricted contract ID on aircraft ownership and instance", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const targetAircraft = parsedSave.aircraft[0];
    if (!targetAircraft) throw new Error("No aircraft found in sample save");

    const brokenSave = {
      ...parsedSave,
      aircraft: [
        {
          ...targetAircraft,
          ownership: {
            ...targetAircraft.ownership,
            restrictedToContractIds: ["contract:missing" as ContractId]
          },
          contractRestrictions: ["contract:missing" as ContractId]
        }
      ]
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Aircraft ownership contract restriction is missing: contract:missing"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        message: "Aircraft contract restriction is missing: contract:missing"
      })
    );
  });

  it("reports missing home airport and tracked objective", () => {
    const parsedSave = saveGameSchema.parse(sampleSaveGame);
    const brokenSave = {
      ...parsedSave,
      trackedObjectiveId: "objective:missing" as ObjectiveId,
      airline: {
        ...parsedSave.airline,
        homeAirportId: "airport:missing" as AirportId
      }
    };

    const issues = validateSaveGameRelationships(brokenSave);
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Airline home airport must exist in save airports." })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ message: "Tracked objective must exist in save objectives." })
    );
  });

  it("finds and filters aircraft catalog entries", () => {
    expect(
      findAircraftById(aircraftTypes, "aircraft-type:aster-a8-courier" as AircraftTypeId)?.name
    ).toBe("Aster A-8 Courier");
    expect(
      listAircraftByCategory(aircraftTypes, "founder").map((aircraft) => aircraft.name)
    ).toEqual(["Aster A-8 Courier", "Kestrel K-10 Trail"]);
    expect(
      listAircraftByManufacturer(
        aircraftTypes,
        "manufacturer:hawthorne" as AircraftManufacturerId
      ).map((aircraft) => aircraft.name)
    ).toEqual(["Hawthorne H-56 Connector", "Hawthorne HJ-48 Link", "Hawthorne HJ-72 Bridge"]);
  });

  it("lists only the two Act 1 starter aircraft", () => {
    expect(listStarterAircraft(aircraftTypes).map((aircraft) => aircraft.name)).toEqual([
      "Aster A-8 Courier",
      "Kestrel K-10 Trail"
    ]);
  });

  it("keeps both starter choices viable with distinct tradeoffs", () => {
    const [aster, kestrel] = listStarterAircraft(aircraftTypes);

    expect(aster.purchasePrice).toBeLessThan(kestrel.purchasePrice);
    expect(aster.monthlyLeasePrice).toBeLessThan(kestrel.monthlyLeasePrice);
    expect(kestrel.reliabilityRating).toBeGreaterThan(aster.reliabilityRating);
    expect(kestrel.maintenanceCostRating).toBeGreaterThan(aster.maintenanceCostRating);
    expect(kestrel.airportRunwayRequirement).toBe("short");
  });

  it("compares aircraft in the same category", () => {
    const comparison = compareAircraftInSameCategory(aircraftTypes, "small-regional-jet");

    expect(comparison).toEqual([
      expect.objectContaining({
        aircraftTypeId: "aircraft-type:aster-aj44-swift",
        capacity: 44,
        purchasePrice: 12300000
      }),
      expect.objectContaining({
        aircraftTypeId: "aircraft-type:hawthorne-hj48-link",
        capacity: 48,
        comfortRating: 78
      })
    ]);
  });

  it("checks Act 1 aircraft allowance and runway compatibility", () => {
    const starter = findAircraftById(
      aircraftTypes,
      "aircraft-type:kestrel-k10-trail" as AircraftTypeId
    );
    const jet = findAircraftById(
      aircraftTypes,
      "aircraft-type:hawthorne-hj72-bridge" as AircraftTypeId
    );

    expect(starter && isAircraftAllowedForAct1(starter)).toBe(true);
    expect(jet && isAircraftAllowedForAct1(jet)).toBe(false);
    expect(starter && isRunwayCompatible(starter, "short")).toBe(true);
    expect(jet && isRunwayCompatible(jet, "regional")).toBe(false);
    expect(jet && isRunwayCompatible(jet, "mainline")).toBe(true);
  });

  it("creates a deterministic starting aircraft instance", () => {
    const aster = findAircraftById(
      aircraftTypes,
      "aircraft-type:aster-a8-courier" as AircraftTypeId
    );
    if (!aster) {
      throw new Error("Aster A-8 Courier not found in catalog");
    }

    const instance = createStartingAircraftInstance(aster, {
      id: "aircraft:nc101as" as AircraftInstanceId,
      registration: "NC-101AS",
      assignedBase: "airport:kalo" as AirportId
    });

    expect(instance).toMatchObject({
      aircraftTypeId: "aircraft-type:aster-a8-courier",
      condition: 78,
      reliabilityModifier: -5,
      monthlyPayment: 0,
      ownership: {
        acquisitionType: "starting-aircraft",
        legalOwner: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true
      }
    });
  });

  it("applies used purchase condition and reliability penalties", () => {
    const kestrel = findAircraftById(
      aircraftTypes,
      "aircraft-type:kestrel-k19-harbor" as AircraftTypeId
    );
    if (!kestrel) {
      throw new Error("Kestrel K-19 Harbor not found in catalog");
    }

    const instance = createUsedAircraftInstance(kestrel, {
      id: "aircraft:nc219kh" as AircraftInstanceId,
      registration: "NC-219KH",
      assignedBase: "airport:kalo" as AirportId,
      ageYears: 16,
      flightHours: 7200,
      cycles: 4800,
      condition: 70,
      cabinCondition: 64
    });

    expect(instance.condition).toBe(70);
    expect(instance.cabinCondition).toBe(64);
    expect(instance.reliabilityModifier).toBeLessThan(0);
    expect(instance.residualValue).toBeLessThan(kestrel.purchasePrice);
    expect(instance.ownership.acquisitionType).toBe("used-purchase");
  });

  it("caps reliability penalty at -35 for very old/damaged aircraft", () => {
    const kestrel = findAircraftById(
      aircraftTypes,
      "aircraft-type:kestrel-k19-harbor" as AircraftTypeId
    );
    if (!kestrel) {
      throw new Error("Kestrel K-19 Harbor not found in catalog");
    }
    const instance = createUsedAircraftInstance(kestrel, {
      id: "aircraft:old" as AircraftInstanceId,
      registration: "N-OLD",
      assignedBase: "airport:kalo" as AirportId,
      ageYears: 100,
      flightHours: 100000,
      cycles: 80000,
      condition: 0,
      cabinCondition: 0
    });

    expect(instance.reliabilityModifier).toBe(-35);
  });

  it("creates leased aircraft instances", () => {
    const hawthorne = findAircraftById(
      aircraftTypes,
      "aircraft-type:hawthorne-h56-connector" as AircraftTypeId
    );
    if (!hawthorne) {
      throw new Error("Hawthorne H-56 Connector not found in catalog");
    }

    const instance = createLeasedAircraftInstance(hawthorne, {
      id: "aircraft:nc556hc" as AircraftInstanceId,
      registration: "NC-556HC",
      assignedBase: "airport:kalo" as AirportId
    });

    expect(instance.monthlyPayment).toBe(hawthorne.monthlyLeasePrice);
    expect(instance.ownership).toMatchObject({
      acquisitionType: "operating-lease",
      legalOwner: "lessor",
      paymentResponsibleParty: "player-airline",
      mustReturnOnSeparation: true
    });
  });

  it("creates wet-lease and finance-lease aircraft instances", () => {
    const kestrel = findAircraftById(
      aircraftTypes,
      "aircraft-type:kestrel-k32-range" as AircraftTypeId
    );
    if (!kestrel) {
      throw new Error("Kestrel K-32 Range not found in catalog");
    }

    const wetLease = createLeasedAircraftInstance(
      kestrel,
      {
        id: "aircraft:wet" as AircraftInstanceId,
        registration: "N-WET",
        assignedBase: "airport:kalo" as AirportId
      },
      "wet-lease"
    );
    expect(wetLease.monthlyPayment).toBeGreaterThan(kestrel.monthlyLeasePrice);
    expect(wetLease.ownership.acquisitionType).toBe("wet-lease");

    const financeLease = createLeasedAircraftInstance(
      kestrel,
      {
        id: "aircraft:finance" as AircraftInstanceId,
        registration: "N-FIN",
        assignedBase: "airport:kalo" as AirportId
      },
      "finance-lease"
    );
    expect(financeLease.ownership.legalOwner).toBe("player-airline");
    expect(financeLease.ownership.canBeRetainedAfterSeparation).toBe(true);
  });

  it("validates acquisition options and partner-connected ownership metadata", () => {
    const aircraftType = findAircraftById(
      aircraftTypes,
      "aircraft-type:hawthorne-hj72-bridge" as AircraftTypeId
    );
    if (!aircraftType) {
      throw new Error("Hawthorne HJ-72 Bridge not found in catalog");
    }

    const option = acquisitionOptionSchema.parse({
      acquisitionType: "partner-financed",
      upfrontCost: 250000,
      monthlyPayment: 165000,
      deliveryTimeDays: 45,
      condition: 94,
      cabinCondition: 91,
      reliabilityModifier: 3,
      legalOwner: "player-airline",
      paymentResponsibleParty: "shared",
      operationalControl: "shared",
      partnerId: "partner:northstar",
      partnerContractId: "contract:northstar-feed",
      restrictedToContractIds: ["contract:northstar-feed"],
      canBeRetainedAfterSeparation: true,
      buyoutPrice: 3600000,
      mustReturnOnSeparation: false
    });

    const instance = createAircraftInstanceFromAcquisition(aircraftType, option, {
      id: "aircraft:nc772pb" as AircraftInstanceId,
      registration: "NC-772PB",
      assignedBase: "airport:kalo" as AirportId
    });

    expect(instance.ownership).toMatchObject({
      acquisitionType: "partner-financed",
      legalOwner: "player-airline",
      paymentResponsibleParty: "shared",
      operationalControl: "shared",
      partnerId: "partner:northstar",
      partnerContractId: "contract:northstar-feed",
      restrictedToContractIds: ["contract:northstar-feed"],
      canBeRetainedAfterSeparation: true,
      buyoutPrice: 3600000,
      mustReturnOnSeparation: false
    });
    expect(instance.contractRestrictions).toEqual(["contract:northstar-feed"]);
  });

  it("rejects partner acquisition options without an identity when creating aircraft", () => {
    const aircraftType = findAircraftById(
      aircraftTypes,
      "aircraft-type:hawthorne-hj72-bridge" as AircraftTypeId
    );
    if (!aircraftType) throw new Error("Hawthorne HJ-72 Bridge not found in catalog");
    const option = {
      acquisitionType: "partner-owned",
      upfrontCost: 0,
      monthlyPayment: 0,
      deliveryTimeDays: 0,
      legalOwner: "partner-airline",
      paymentResponsibleParty: "partner-airline",
      operationalControl: "partner-airline",
      canBeRetainedAfterSeparation: false,
      mustReturnOnSeparation: true
    } as Parameters<typeof createAircraftInstanceFromAcquisition>[1];

    expect(() =>
      createAircraftInstanceFromAcquisition(aircraftType, option, {
        id: "aircraft:missing-partner" as AircraftInstanceId,
        registration: "N-MISS",
        assignedBase: "airport:kalo" as AirportId
      })
    ).toThrow("partnerId");
  });

  const buildStarterSave = () =>
    createNewAirlineSave({
      userId: "user:goal07" as never,
      airlineName: "Goal Seven Air",
      founderName: "Casey Morgan",
      airlineCode: "G7",
      starterAirportId: "airport:kalo" as AirportId,
      createdAt: "2026-05-11T08:00:00.000-05:00",
      currentGameTime: "2026-05-11T08:00:00.000-05:00"
    });

  it("calculates airport distance and rejects invalid coordinates", () => {
    const save = buildStarterSave();
    const origin = save.airports.find((airport) => airport.id === "airport:kalo");
    const destination = save.airports.find((airport) => airport.id === "airport:kmcw");
    if (!origin || !destination) throw new Error("Starter airports missing");

    expect(calculateAirportDistanceNm(origin, destination)).toMatchObject({
      ok: true,
      value: expect.any(Number)
    });
    const invalid = calculateAirportDistanceNm({ ...origin, latitude: Number.NaN }, destination);
    expect(invalid.ok).toBe(false);
  });

  it("creates, stores, and inspects a valid Act 1 starter route immutably", () => {
    const save = buildStarterSave();
    const plan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) throw new Error("Expected a valid route plan");

    const updated = addRouteToSave(save, plan.value);
    expect(updated.ok).toBe(true);
    if (!updated.ok) throw new Error("Expected route add to succeed");

    expect(save.routes).toEqual([]);
    expect(updated.value.routes).toHaveLength(1);
    expect(updated.value.airline.routeIds).toEqual([plan.value.id]);
    expect(getAirlineRoutes(updated.value)).toHaveLength(1);
    expect(getActiveRoutes(updated.value)).toHaveLength(0); // status is "planned", not "active"
    expect(canAddRouteForCurrentAct(updated.value).allowed).toBe(false);
    expect(
      createRoutePlan(updated.value, {
        originAirportId: "airport:kmcw" as AirportId,
        destinationAirportId: "airport:kalo" as AirportId,
        aircraftInstanceId: updated.value.aircraft[0].id
      })
    ).toMatchObject({ ok: false });
    const unlockedSecondRouteSave = {
      ...updated.value,
      airline: {
        ...updated.value.airline,
        featureUnlocks: [
          ...updated.value.airline.featureUnlocks,
          "unlock:second-route-permission" as FeatureUnlockId
        ]
      }
    };
    expect(
      createRoutePlan(unlockedSecondRouteSave, {
        originAirportId: "airport:kmcw" as AirportId,
        destinationAirportId: "airport:kalo" as AirportId,
        aircraftInstanceId: updated.value.aircraft[0].id
      })
    ).toMatchObject({ ok: false });
  });

  it("rejects invalid route creation cases required by Act 1", () => {
    const save = buildStarterSave();
    const aircraftId = save.aircraft[0].id;
    expect(
      createRoutePlan(save, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kalo" as AirportId,
        aircraftInstanceId: aircraftId
      })
    ).toMatchObject({ ok: false });
    expect(
      createRoutePlan(save, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:missing" as AirportId,
        aircraftInstanceId: aircraftId
      })
    ).toMatchObject({ ok: false });
    expect(
      createRoutePlan(save, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: aircraftId,
        excludedAirportIds: ["airport:kmcw" as AirportId]
      })
    ).toMatchObject({ ok: false });
    expect(
      createRoutePlan(save, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: aircraftId,
        playableAirportIds: ["airport:kalo" as AirportId]
      })
    ).toMatchObject({ ok: false });
  });

  it("checks suitability failures for range and runway constraints", () => {
    const save = buildStarterSave();
    const origin = save.airports[0];
    const destination = save.airports[1];
    const starterType = save.aircraftTypes.find(
      (aircraftType) => aircraftType.id === save.aircraft[0].aircraftTypeId
    );
    if (!origin || !destination || !starterType) throw new Error("Fixture data missing");

    expect(
      checkAircraftRouteSuitability(starterType, starterType.rangeNm + 1, origin, destination)
    ).toMatchObject({ ok: false });
    expect(
      checkAircraftRouteSuitability(
        { ...starterType, airportRunwayRequirement: "heavy" },
        50,
        origin,
        destination
      )
    ).toMatchObject({ ok: false });

    const tooShortRangeSave = {
      ...save,
      aircraftTypes: save.aircraftTypes.map((aircraftType) =>
        aircraftType.id === starterType.id ? { ...aircraftType, rangeNm: 1 } : aircraftType
      )
    };
    expect(
      createRoutePlan(tooShortRangeSave, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: save.aircraft[0].id
      })
    ).toMatchObject({ ok: false });

    const runwayBlockedSave = {
      ...save,
      aircraftTypes: save.aircraftTypes.map((aircraftType) =>
        aircraftType.id === starterType.id
          ? { ...aircraftType, airportRunwayRequirement: "heavy" as const }
          : aircraftType
      )
    };
    expect(
      createRoutePlan(runwayBlockedSave, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: save.aircraft[0].id
      })
    ).toMatchObject({ ok: false });
  });

  it("rejects Act 1 route planning for an aircraft type that is not allowed", () => {
    const save = buildStarterSave();
    const starterType = save.aircraftTypes.find(
      (aircraftType) => aircraftType.id === save.aircraft[0].aircraftTypeId
    );
    if (!starterType) throw new Error("Starter aircraft type missing");
    const ineligibleSave = {
      ...save,
      aircraftTypes: save.aircraftTypes.map((aircraftType) =>
        aircraftType.id === starterType.id ? { ...aircraftType, act1Allowed: false } : aircraftType
      )
    };

    expect(
      createRoutePlan(ineligibleSave, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: save.aircraft[0].id
      })
    ).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ code: "act1-aircraft-not-allowed" })
      ])
    });
  });

  it("builds schedules, catches overlaps, and updates progression hooks", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");

    expect(checkChooseFirstRouteRequirement(save).met).toBe(false);
    expect(checkChooseFirstRouteRequirement(withRoute.value).met).toBe(true);

    const roundTrip = createRoundTripSchedule(withRoute.value, {
      aircraftInstanceId: save.aircraft[0].id,
      routeId: routePlan.value.id,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 30
    });
    expect(roundTrip.ok).toBe(true);
    if (!roundTrip.ok) throw new Error("Round trip schedule failed");

    // Directionality check
    const [outbound, inbound] = roundTrip.value.flights;
    expect(outbound.originAirportId).toBe("airport:kalo");
    expect(outbound.destinationAirportId).toBe("airport:kmcw");
    expect(inbound.originAirportId).toBe("airport:kmcw");
    expect(inbound.destinationAirportId).toBe("airport:kalo");

    const withSchedule = addScheduleToSave(withRoute.value, roundTrip.value);
    expect(withSchedule.ok).toBe(true);
    if (!withSchedule.ok) throw new Error("Schedule add failed");

    // Overlap with existing schedule
    expect(
      validateScheduledFlight(withSchedule.value, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:15",
        turnTimeMinutes: 30
      })
    ).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ code: "schedule-overlap-detected" })
      ])
    });

    expect(checkBuildFirstScheduleRequirement(withRoute.value).met).toBe(false);
    expect(checkBuildFirstScheduleRequirement(withSchedule.value).met).toBe(true);
  });

  it("rejects flight endpoints outside the referenced route", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");
    const extraAirport = {
      ...save.airports[0],
      id: "airport:extra" as AirportId,
      icao: "KEXT",
      name: "Extra Field"
    };
    const withExtraAirport = {
      ...withRoute.value,
      airports: [...withRoute.value.airports, extraAirport]
    };

    expect(
      validateScheduledFlight(withExtraAirport, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:extra" as AirportId,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 30
      })
    ).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ code: "schedule-route-airports-mismatch" })
      ])
    });
    expect(
      validateScheduledFlight(withRoute.value, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        originAirportId: "airport:kmcw" as AirportId,
        destinationAirportId: "airport:kalo" as AirportId,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 30
      }).ok
    ).toBe(true);
  });

  it("rejects non-finite scheduled flight turn times", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");

    for (const turnTimeMinutes of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY
    ]) {
      expect(
        validateScheduledFlight(withRoute.value, {
          aircraftInstanceId: save.aircraft[0].id,
          routeId: routePlan.value.id,
          departureTimeLocal: "08:00",
          turnTimeMinutes
        })
      ).toMatchObject({
        ok: false,
        errors: expect.arrayContaining([
          expect.objectContaining({ code: "schedule-turn-time-invalid" })
        ])
      });
    }
  });

  it("checks schedule overlaps only on shared operating days", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");
    const mondayFlight = validateScheduledFlight(withRoute.value, {
      aircraftInstanceId: save.aircraft[0].id,
      routeId: routePlan.value.id,
      departureTimeLocal: "08:00",
      turnTimeMinutes: 30,
      daysOfOperation: ["mon"]
    });
    if (!mondayFlight.ok) throw new Error("Monday flight validation failed");

    const tuesdayFlight = validateScheduledFlight(
      withRoute.value,
      {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 30,
        daysOfOperation: ["tue"]
      },
      [mondayFlight.value]
    );
    expect(tuesdayFlight.ok).toBe(true);

    const overlappingMondayFlight = validateScheduledFlight(
      withRoute.value,
      {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 30,
        daysOfOperation: ["mon", "tue"]
      },
      [mondayFlight.value]
    );
    expect(overlappingMondayFlight).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ code: "schedule-overlap-detected" })
      ])
    });
  });

  it("blocks grounded or in-maintenance aircraft but allows low-condition available aircraft", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");
    const roundTrip = createRoundTripSchedule(withRoute.value, {
      aircraftInstanceId: save.aircraft[0].id,
      routeId: routePlan.value.id,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 30
    });
    if (!roundTrip.ok) throw new Error("Round trip schedule failed");
    const withSchedule = addScheduleToSave(withRoute.value, roundTrip.value);
    if (!withSchedule.ok) throw new Error("Schedule add failed");

    for (const maintenanceStatus of ["grounded", "in-maintenance"] as const) {
      const blockedSave = {
        ...withRoute.value,
        aircraft: withRoute.value.aircraft.map((aircraft) =>
          aircraft.id === save.aircraft[0].id ? { ...aircraft, maintenanceStatus } : aircraft
        )
      };
      expect(
        validateScheduledFlight(blockedSave, {
          aircraftInstanceId: save.aircraft[0].id,
          routeId: routePlan.value.id,
          departureTimeLocal: "08:00",
          turnTimeMinutes: 30
        })
      ).toMatchObject({
        ok: false,
        errors: expect.arrayContaining([
          expect.objectContaining({ code: "schedule-aircraft-unavailable" })
        ])
      });

      const blockedScheduledSave = {
        ...withSchedule.value,
        aircraft: blockedSave.aircraft
      };
      expect(checkOperationsReadiness(blockedScheduledSave)).toMatchObject({
        ready: false,
        errors: expect.arrayContaining([
          expect.stringMatching(/^Aircraft .* is grounded or in maintenance\.$/)
        ])
      });
    }

    const lowConditionSave = {
      ...withSchedule.value,
      aircraft: withSchedule.value.aircraft.map((aircraft) =>
        aircraft.id === save.aircraft[0].id
          ? { ...aircraft, condition: 1, maintenanceStatus: "available" as const }
          : aircraft
      )
    };
    expect(
      validateScheduledFlight(lowConditionSave, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "18:00",
        turnTimeMinutes: 30
      }).ok
    ).toBe(true);
    expect(checkOperationsReadiness(lowConditionSave).ready).toBe(true);
  });

  it("enforces aircraft turn-time requirements while keeping the Act 1 minimum", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");
    const starterType = save.aircraftTypes.find(
      (aircraftType) => aircraftType.id === save.aircraft[0].aircraftTypeId
    );
    if (!starterType) throw new Error("Starter aircraft type missing");
    expect(starterType.turnTimeMinutes).toBe(25);

    expect(
      validateScheduledFlight(withRoute.value, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 20
      })
    ).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ code: "schedule-turn-time-too-short" })
      ])
    });
    expect(
      validateScheduledFlight(withRoute.value, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 25
      }).ok
    ).toBe(true);

    const lowMinimumSave = {
      ...withRoute.value,
      aircraftTypes: withRoute.value.aircraftTypes.map((aircraftType) =>
        aircraftType.id === starterType.id ? { ...aircraftType, turnTimeMinutes: 10 } : aircraftType
      )
    };
    expect(
      validateScheduledFlight(lowMinimumSave, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 19
      }).ok
    ).toBe(false);
    expect(
      validateScheduledFlight(lowMinimumSave, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "08:00",
        turnTimeMinutes: 20
      }).ok
    ).toBe(true);
  });

  it("rejects duplicate route and schedule identifiers", () => {
    const save = buildStarterSave();
    const aircraftId = save.aircraft[0].id;
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: aircraftId
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");

    const secondRouteSave = {
      ...withRoute.value,
      airline: {
        ...withRoute.value.airline,
        featureUnlocks: [
          ...withRoute.value.airline.featureUnlocks,
          "unlock:second-route-permission" as FeatureUnlockId
        ]
      }
    };
    expect(
      createRoutePlan(secondRouteSave, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: aircraftId
      })
    ).toMatchObject({
      ok: false,
      errors: [expect.objectContaining({ code: "route-already-exists" })]
    });

    const roundTrip = createRoundTripSchedule(withRoute.value, {
      aircraftInstanceId: aircraftId,
      routeId: routePlan.value.id,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 30
    });
    if (!roundTrip.ok) throw new Error("Round trip schedule failed");
    const withSchedule = addScheduleToSave(withRoute.value, roundTrip.value);
    if (!withSchedule.ok) throw new Error("Schedule add failed");

    expect(
      createRoundTripSchedule(withSchedule.value, {
        aircraftInstanceId: aircraftId,
        routeId: routePlan.value.id,
        firstDepartureTimeLocal: "14:00",
        turnTimeMinutes: 30
      })
    ).toMatchObject({
      ok: false,
      errors: [expect.objectContaining({ code: "schedule-id-duplicate" })]
    });
    expect(addScheduleToSave(withSchedule.value, roundTrip.value)).toMatchObject({
      ok: false,
      errors: [expect.objectContaining({ code: "schedule-id-duplicate" })]
    });
  });

  it("reports readiness errors when a scheduled flight exceeds aircraft range", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");
    const roundTrip = createRoundTripSchedule(withRoute.value, {
      aircraftInstanceId: save.aircraft[0].id,
      routeId: routePlan.value.id,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 30
    });
    if (!roundTrip.ok) throw new Error("Round trip schedule failed");
    const withSchedule = addScheduleToSave(withRoute.value, roundTrip.value);
    if (!withSchedule.ok) throw new Error("Schedule add failed");

    const overRangeSave = {
      ...withSchedule.value,
      routes: withSchedule.value.routes.map((route) => ({
        ...route,
        distanceNm: route.distanceNm + 10000
      }))
    };
    const readiness = checkOperationsReadiness(overRangeSave);
    expect(readiness.ready).toBe(false);
    expect(readiness.errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /^Flight .+: Aircraft range is shorter than the planned route distance\.$/
        )
      ])
    );
  });

  it("creates a placeholder operations readiness report", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");
    const roundTrip = createRoundTripSchedule(withRoute.value, {
      aircraftInstanceId: save.aircraft[0].id,
      routeId: routePlan.value.id,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 30
    });
    if (!roundTrip.ok) throw new Error("Round trip schedule failed");
    const withSchedule = addScheduleToSave(withRoute.value, roundTrip.value);
    if (!withSchedule.ok) throw new Error("Schedule add failed");

    const readiness = checkOperationsReadiness(withSchedule.value);
    const report = createOperationsReadinessReport(
      withSchedule.value,
      withSchedule.value.currentGameTime
    );

    expect(readiness.ready).toBe(true);
    expect(report.reportType).toBe("readiness-report");
    expect(report.ready).toBe(true);
    expect(report.routesChecked).toContain(routePlan.value.id);
    expect(report.schedulesChecked).toContain(roundTrip.value.id);
  });

  it("runs the Act 1 opening core loop end-to-end with deterministic output", () => {
    const options = {
      userId: "user:opening-harness" as never,
      airlineName: "Harness Air",
      founderName: "Jordan Lee",
      airlineCode: "HAR",
      starterAirportId: "airport:kalo" as AirportId,
      starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
      createdAt: "2026-05-11T08:00:00.000-05:00",
      currentGameTime: "2026-05-11T08:00:00.000-05:00",
      destinationAirportId: "airport:kmcw" as AirportId,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 30
    };

    const first = runActOneOpeningCoreLoop(options);
    const second = runActOneOpeningCoreLoop(options);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) throw new Error("Opening core loop failed");

    expect(validateSaveGameRelationships(first.value.finalSave)).toEqual([]);
    expect(first.value.objectiveCheckResults.chooseFirstRoute.met).toBe(true);
    expect(first.value.objectiveCheckResults.buildFirstSchedule.met).toBe(true);
    expect(first.value.summary.chooseFirstRouteMet).toBe(true);
    expect(first.value.summary.buildFirstScheduleMet).toBe(true);
    expect(first.value.finalSave.routes).toHaveLength(1);
    expect(first.value.finalSave.schedules).toHaveLength(1);
    expect(first.value.createdRoute.id).toBe(first.value.summary.routeId);
    expect(first.value.createdSchedule.id).toBe(first.value.summary.scheduleId);
    expect(first.value.finalSave.id).toBe(second.value.finalSave.id);
    expect(first.value.createdRoute.id).toBe(second.value.createdRoute.id);
    expect(first.value.createdSchedule.id).toBe(second.value.createdSchedule.id);
  });

  it("fails the opening core loop cleanly for invalid route choices", () => {
    const result = runActOneOpeningCoreLoop({
      userId: "user:opening-harness-invalid" as never,
      airlineName: "Harness Invalid Air",
      founderName: "Jordan Lee",
      airlineCode: "HIA",
      starterAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kalo" as AirportId
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected invalid opening loop to fail");
    expect(result.errors).toContainEqual(
      expect.objectContaining({ code: "route-airports-identical" })
    );
  });

  it("enforces Act 1 route limits and hub-style restrictions", () => {
    const save = buildStarterSave();
    const route1 = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!route1.ok) throw new Error("Route 1 failed");
    const withRoute1 = addRouteToSave(save, route1.value);
    if (!withRoute1.ok) throw new Error("Add route 1 failed");

    // Limit check
    const route2 = createRoutePlan(withRoute1.value, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kcin" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    expect(route2.ok).toBe(false);
    expect(route2.errors).toContainEqual(
      expect.objectContaining({ code: "act1-route-limit-reached" })
    );

    // Hub-style check (origin must be home airport)
    const hubStyleRoute = createRoutePlan(withRoute1.value, {
      originAirportId: "airport:kmcw" as AirportId,
      destinationAirportId: "airport:kcin" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    expect(hubStyleRoute.ok).toBe(false);
    expect(hubStyleRoute.errors).toContainEqual(
      expect.objectContaining({ code: "act1-hub-style-origin-blocked" })
    );
  });

  it("catches batch overlaps within a single schedule", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");

    // Force overlap by using tiny turn time that wouldn't clear the block
    const roundTripOverlap = createRoundTripSchedule(withRoute.value, {
      aircraftInstanceId: save.aircraft[0].id,
      routeId: routePlan.value.id,
      firstDepartureTimeLocal: "08:00",
      turnTimeMinutes: 1
    });
    expect(roundTripOverlap.ok).toBe(false);
  });

  it("wires all routes in a multi-route schedule to the save", () => {
    const save = buildStarterSave();
    const route1Plan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });

    const mockKcin: (typeof save.airports)[0] = {
      ...save.airports[0],
      id: "airport:kcin" as AirportId,
      icao: "KCIN",
      name: "Mock Carroll",
      latitude: 42.0456,
      longitude: -94.789,
      runwayClass: "short"
    };

    const expandedSave = {
      ...save,
      airports: [...save.airports, mockKcin],
      unlockedAirportIds: [...save.unlockedAirportIds, "airport:kcin" as AirportId],
      airline: {
        ...save.airline,
        featureUnlocks: [
          ...save.airline.featureUnlocks,
          "unlock:second-route-permission" as FeatureUnlockId
        ]
      }
    };

    const route2Plan = createRoutePlan(expandedSave, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kcin" as AirportId,
      aircraftInstanceId: save.aircraft[0].id,
      playableAirportIds: ["airport:kalo", "airport:kmcw", "airport:kcin"] as AirportId[]
    });

    expect(route1Plan.ok).toBe(true);
    expect(route2Plan.ok).toBe(true);
    if (!route1Plan.ok || !route2Plan.ok) {
      throw new Error("Route planning failed");
    }
    let withRoutes = addRouteToSave(expandedSave, route1Plan.value).value;
    withRoutes = addRouteToSave(withRoutes, route2Plan.value).value;

    const schedule: AircraftSchedule = {
      id: "schedule:multi" as ScheduleId,
      airlineId: save.airline.id as AirlineId,
      aircraftInstanceId: save.aircraft[0].id,
      baseAirportId: save.airline.homeAirportId,
      flights: [
        {
          id: "flight:1" as FlightId,
          routeId: route1Plan.value.id,
          aircraftInstanceId: save.aircraft[0].id,
          originAirportId: "airport:kalo" as AirportId,
          destinationAirportId: "airport:kmcw" as AirportId,
          departureTimeLocal: "08:00",
          arrivalTimeLocal: "08:45",
          blockTimeMinutes: 45,
          turnTimeMinutes: 30,
          daysOfOperation: ["mon"],
          status: "active",
          warnings: []
        },
        {
          id: "flight:2" as FlightId,
          routeId: route2Plan.value.id,
          aircraftInstanceId: save.aircraft[0].id,
          originAirportId: "airport:kmcw" as AirportId,
          destinationAirportId: "airport:kcin" as AirportId,
          departureTimeLocal: "10:00",
          arrivalTimeLocal: "10:45",
          blockTimeMinutes: 45,
          turnTimeMinutes: 30,
          daysOfOperation: ["mon"],
          status: "active",
          warnings: []
        }
      ],
      status: "draft",
      warnings: []
    };

    const withSchedule = addScheduleToSave(withRoutes, schedule);
    expect(withSchedule.ok).toBe(true);
    if (!withSchedule.ok) throw new Error("Schedule add failed");

    const r1 = withSchedule.value.routes.find((r) => r.id === route1Plan.value.id);
    const r2 = withSchedule.value.routes.find((r) => r.id === route2Plan.value.id);
    expect(r1?.assignedScheduleIds).toContain("schedule:multi");
    expect(r2?.assignedScheduleIds).toContain("schedule:multi");
  });

  it("rejects schedule time, turn time, and aircraft or route mismatch errors", () => {
    const save = buildStarterSave();
    const routePlan = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!routePlan.ok) throw new Error("Route planning failed");
    const withRoute = addRouteToSave(save, routePlan.value);
    if (!withRoute.ok) throw new Error("Route add failed");

    expect(
      validateScheduledFlight(withRoute.value, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "99:00",
        turnTimeMinutes: 30
      })
    ).toMatchObject({ ok: false });
    expect(
      validateScheduledFlight(withRoute.value, {
        aircraftInstanceId: save.aircraft[0].id,
        routeId: routePlan.value.id,
        departureTimeLocal: "09:00",
        turnTimeMinutes: 5
      })
    ).toMatchObject({ ok: false });
    expect(
      validateScheduledFlight(withRoute.value, {
        aircraftInstanceId: "aircraft:missing" as AircraftInstanceId,
        routeId: "route:missing" as RouteId,
        departureTimeLocal: "09:00",
        turnTimeMinutes: 30
      })
    ).toMatchObject({ ok: false });
  });

  it("exercises exhaustive route validation edge cases", () => {
    const save = buildStarterSave();
    const homeId = save.airline.homeAirportId;
    const otherId = "airport:kmcw" as AirportId;
    const aircraftId = save.aircraft[0].id;

    // 1. Identical airports
    expect(
      createRoutePlan(save, {
        originAirportId: homeId,
        destinationAirportId: homeId,
        aircraftInstanceId: aircraftId
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "route-airports-identical" }));

    // 2. Excluded airports
    expect(
      createRoutePlan(save, {
        originAirportId: homeId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId,
        excludedAirportIds: [otherId]
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "destination-airport-excluded" }));

    expect(
      createRoutePlan(save, {
        originAirportId: homeId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId,
        excludedAirportIds: [homeId]
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "origin-airport-excluded" }));

    // 3. Locked airports
    const lockedSave = { ...save, unlockedAirportIds: [homeId] };
    expect(
      createRoutePlan(lockedSave, {
        originAirportId: homeId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "destination-airport-locked" }));

    // 4. Playable airports mismatch
    expect(
      createRoutePlan(save, {
        originAirportId: homeId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId,
        playableAirportIds: [homeId]
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "destination-airport-not-app-ready" }));

    // 5. Unsupported route type
    expect(
      createRoutePlan(save, {
        originAirportId: homeId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId,
        routeType: "charter" as Route["routeType"]
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "route-type-not-supported-yet" }));

    // 6. First route home airport requirement
    const emptySave = { ...save, routes: [] };
    expect(
      createRoutePlan(emptySave, {
        originAirportId: otherId,
        destinationAirportId: homeId,
        aircraftInstanceId: aircraftId
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "first-route-must-use-home-airport" }));

    // 7. Aircraft range check
    const longDistanceSave = {
      ...save,
      airports: save.airports.map((a) =>
        a.id === otherId ? { ...a, latitude: 0, longitude: 0 } : a
      )
    };
    expect(
      createRoutePlan(longDistanceSave, {
        originAirportId: homeId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "aircraft-range-too-short" }));

    // 8. Missing airports
    expect(
      createRoutePlan(save, {
        originAirportId: "airport:missing" as AirportId,
        destinationAirportId: otherId,
        aircraftInstanceId: aircraftId
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "origin-airport-missing" }));

    expect(
      createRoutePlan(save, {
        originAirportId: homeId,
        destinationAirportId: "airport:missing" as AirportId,
        aircraftInstanceId: aircraftId
      }).errors
    ).toContainEqual(expect.objectContaining({ code: "destination-airport-missing" }));
  });

  it("refuses a private contract route until the private contracts unlock is held", () => {
    const save = buildStarterSave();
    const planPrivateContract = (candidate: typeof save) =>
      createRoutePlan(candidate, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: candidate.aircraft[0].id,
        routeType: "private_contract"
      });

    expect(planPrivateContract(save)).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ code: "route-authority-insufficient" })
      ])
    });

    const withPrivateContracts = {
      ...save,
      airline: {
        ...save.airline,
        featureUnlocks: [
          ...save.airline.featureUnlocks,
          "unlock:private-contracts" as FeatureUnlockId
        ]
      }
    };
    expect(planPrivateContract(withPrivateContracts)).toMatchObject({ ok: true });
  });

  it("keeps private contracts off the scheduled slot limit at creation", () => {
    const save = buildStarterSave();
    const route1 = createRoutePlan(save, {
      originAirportId: "airport:kalo" as AirportId,
      destinationAirportId: "airport:kmcw" as AirportId,
      aircraftInstanceId: save.aircraft[0].id
    });
    if (!route1.ok) throw new Error("Route 1 failed");
    const withScheduledRoute = addRouteToSave(save, route1.value);
    if (!withScheduledRoute.ok) throw new Error("Add route 1 failed");
    const withPrivateContracts = {
      ...withScheduledRoute.value,
      airline: {
        ...withScheduledRoute.value.airline,
        featureUnlocks: [
          ...withScheduledRoute.value.airline.featureUnlocks,
          "unlock:private-contracts" as FeatureUnlockId
        ]
      }
    };

    // The scheduled slot is full, yet a private contract still opens: contracts use no slot.
    expect(
      createRoutePlan(withPrivateContracts, {
        originAirportId: "airport:kmcw" as AirportId,
        destinationAirportId: "airport:kalo" as AirportId,
        aircraftInstanceId: withPrivateContracts.aircraft[0].id,
        routeType: "private_contract"
      })
    ).toMatchObject({ ok: true });
  });

  it("refuses an unlocked airport whose class Act 1 does not serve", () => {
    const save = buildStarterSave();
    const commercialDestinationSave = {
      ...save,
      airports: save.airports.map((airport) =>
        airport.id === "airport:kmcw"
          ? { ...airport, airportClass: "commercial" as const }
          : airport
      )
    };

    expect(
      createRoutePlan(commercialDestinationSave, {
        originAirportId: "airport:kalo" as AirportId,
        destinationAirportId: "airport:kmcw" as AirportId,
        aircraftInstanceId: save.aircraft[0].id
      })
    ).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          code: "destination-airport-class-not-allowed",
          entityId: "airport:kmcw"
        })
      ])
    });
  });
});
