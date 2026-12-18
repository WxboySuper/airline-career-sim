import { describe, expect, it } from "vitest";
import { sampleSaveGame } from "../../game-data/src/index";

import {
  acquisitionOptionSchema,
  acquisitionTypeSchema,
  aircraftInstanceSchema,
  difficultySchema,
  saveGameSchema,
  productName,
  ownershipControlSchema,
  simulationPaceSchema
} from "./index";

describe("shared package", () => {
  it("exports the product name", () => {
    expect(productName).toBe("Airline Career Simulator");
  });

  it("normalizes the legacy relaxed difficulty to easy and keeps other presets", () => {
    expect(difficultySchema.parse("relaxed")).toBe("easy");
    expect(difficultySchema.parse("hard")).toBe("hard");
  });

  it("validates fixed simulation pace settings", () => {
    expect(
      simulationPaceSchema.parse({
        id: "standard",
        displayName: "Standard",
        realMinutesPerGameDay: 60,
        catchUpEnabled: true,
        catchUpCapGameDays: 7
      })
    ).toMatchObject({
      id: "standard",
      catchUpEnabled: true
    });
  });

  it("rejects save data whose current game time predates airline founding", () => {
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "2020-01-01T00:00:00.000Z"
      }).success
    ).toBe(false);
  });

  it("validates aircraft ownership and partner control metadata", () => {
    const aircraft = aircraftInstanceSchema.parse({
      id: "aircraft:partner-bridge-1",
      aircraftTypeId: "aircraft-type:hawthorne-hj72-bridge",
      registration: "NC-772PB",
      ageYears: 2,
      flightHours: 1200,
      cycles: 820,
      condition: 92,
      cabinCondition: 88,
      reliabilityModifier: 4,
      maintenanceStatus: "available",
      ownership: {
        acquisitionType: "partner-financed",
        legalOwner: "player-airline",
        paymentResponsibleParty: "shared",
        operationalControl: "shared",
        partnerId: "partner:northstar",
        partnerContractId: "contract:northstar-feed",
        restrictedToContractIds: ["contract:northstar-feed"],
        canBeRetainedAfterSeparation: true,
        buyoutPrice: 1800000,
        mustReturnOnSeparation: false
      },
      monthlyPayment: 42000,
      residualValue: 2400000,
      assignedBase: "airport:kalo",
      contractRestrictions: ["contract:northstar-feed"]
    });

    expect(aircraft.ownership.acquisitionType).toBe("partner-financed");
    expect(aircraft.ownership.canBeRetainedAfterSeparation).toBe(true);
  });

  it("validates acquisition option metadata for every supported structure", () => {
    expect(acquisitionTypeSchema.options).toEqual([
      "starting-aircraft",
      "new-purchase",
      "used-purchase",
      "operating-lease",
      "wet-lease",
      "finance-lease",
      "partner-owned",
      "partner-financed"
    ]);

    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "partner-owned",
        upfrontCost: 0,
        monthlyPayment: 0,
        deliveryTimeDays: 0,
        legalOwner: "partner-airline",
        paymentResponsibleParty: "partner-airline",
        operationalControl: "shared",
        partnerId: "partner:northstar",
        partnerContractId: "contract:northstar-feed",
        restrictedToContractIds: ["contract:northstar-feed"],
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      })
    ).not.toThrow();
  });

  it("requires a partner identity for partner-owned and partner-financed acquisitions", () => {
    for (const acquisitionType of ["partner-owned", "partner-financed"] as const) {
      expect(
        acquisitionOptionSchema.safeParse({
          acquisitionType,
          upfrontCost: 0,
          monthlyPayment: 0,
          deliveryTimeDays: 0,
          legalOwner: "partner-airline",
          paymentResponsibleParty: "partner-airline",
          operationalControl: "partner-airline",
          canBeRetainedAfterSeparation: false,
          mustReturnOnSeparation: true
        }).success
      ).toBe(false);
    }

    expect(
      ownershipControlSchema.safeParse({
        acquisitionType: "partner-owned",
        legalOwner: "partner-airline",
        paymentResponsibleParty: "partner-airline",
        operationalControl: "partner-airline",
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      }).success
    ).toBe(false);

    expect(
      acquisitionOptionSchema.safeParse({
        acquisitionType: "new-purchase",
        upfrontCost: 0,
        monthlyPayment: 0,
        deliveryTimeDays: 0,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      }).success
    ).toBe(true);
  });

  it("enforces constraints on acquisition option fields", () => {
    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "new-purchase",
        upfrontCost: -1,
        monthlyPayment: 0,
        deliveryTimeDays: 0,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      })
    ).toThrow();

    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "new-purchase",
        upfrontCost: 0,
        monthlyPayment: -500,
        deliveryTimeDays: 0,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      })
    ).toThrow();

    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "new-purchase",
        upfrontCost: 0,
        monthlyPayment: 0,
        deliveryTimeDays: -1,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      })
    ).toThrow();
  });
});
