import { describe, expect, it } from "vitest";

import { aircraftTypes } from "@airline-career-sim/game-data";
import type { AircraftType, AircraftTypeId, AirportId, SaveId } from "@airline-career-sim/shared";

import { createNewAirlineSave } from "../index";
import {
  createStarterAircraftInstance,
  type StarterAircraftInstanceInput
} from "./starterAircraftInstance";

const findAircraftType = (id: string): AircraftType => {
  const aircraftType = aircraftTypes.find((candidate) => candidate.id === id);
  if (!aircraftType) {
    throw new Error(`Missing test aircraft type: ${id}`);
  }
  return aircraftType as AircraftType;
};

const aster = findAircraftType("aircraft-type:aster-a8-courier");
const kestrel = findAircraftType("aircraft-type:kestrel-k10-trail");
const bridgeJet = findAircraftType("aircraft-type:hawthorne-hj72-bridge");

const baseInput: StarterAircraftInstanceInput = {
  saveId: "save:cedar-valley-air-kalo" as SaveId,
  airlineCode: "CVA",
  assignedBase: "airport:kalo" as AirportId
};

const expectStarterInstance = (
  aircraftType: AircraftType,
  input: StarterAircraftInstanceInput = baseInput
) => {
  const result = createStarterAircraftInstance(aircraftType, input);
  if (!result.ok) {
    throw new Error(`Expected starter instance, got ${result.error.code}`);
  }
  return result.value;
};

describe("createStarterAircraftInstance", () => {
  it("builds every catalog starter type from its starter profile and ownership rules", () => {
    for (const aircraftType of [aster, kestrel]) {
      const profile = aircraftType.starterProfile;
      if (!profile) {
        throw new Error(`Starter type ${aircraftType.id} is missing its starter profile.`);
      }

      const result = createStarterAircraftInstance(aircraftType, baseInput);

      expect(result).toEqual({
        ok: true,
        value: {
          id: "aircraft:cedar-valley-air-kalo",
          aircraftTypeId: aircraftType.id,
          registration: `CVA-${aircraftType.modelCode}`,
          ageYears: profile.ageYears,
          flightHours: profile.flightHours,
          cycles: profile.cycles,
          condition: profile.condition,
          cabinCondition: profile.cabinCondition,
          reliabilityModifier: profile.reliabilityModifier,
          maintenanceStatus: "available",
          ownership: {
            acquisitionType: "starting-aircraft",
            legalOwner: "player-airline",
            paymentResponsibleParty: "player-airline",
            operationalControl: "player-airline",
            restrictedToContractIds: [],
            canBeRetainedAfterSeparation: true,
            mustReturnOnSeparation: false
          },
          monthlyPayment: 0,
          residualValue: Math.round(aircraftType.purchasePrice * 0.55),
          assignedBase: "airport:kalo",
          contractRestrictions: []
        }
      });
    }
  });

  it("creates identical instances for the same inputs", () => {
    const first = expectStarterInstance(aster);
    const second = expectStarterInstance(aster);

    expect(second).toEqual(first);
    expect(second).not.toBe(first);
  });

  it("uses an explicit registration override while keeping the derived id", () => {
    const instance = expectStarterInstance(aster, {
      ...baseInput,
      registration: "NC-101AS"
    });

    expect(instance.id).toBe("aircraft:cedar-valley-air-kalo");
    expect(instance.registration).toBe("NC-101AS");
  });

  it("falls back to documented starter defaults when a type has no starter profile", () => {
    const instance = expectStarterInstance({
      ...aster,
      starterProfile: undefined
    });

    expect(instance).toMatchObject({
      ageYears: 0,
      flightHours: 0,
      cycles: 0,
      condition: 80,
      cabinCondition: 70,
      reliabilityModifier: 0,
      monthlyPayment: 0
    });
  });

  it("refuses aircraft types not flagged as starter aircraft", () => {
    const result = createStarterAircraftInstance(bridgeJet, baseInput);

    expect(result).toEqual({
      ok: false,
      error: {
        code: "not-starter-aircraft",
        field: "aircraftType",
        message: `Aircraft type ${bridgeJet.id} is not flagged as a starter aircraft.`
      }
    });
  });

  it("refuses starter aircraft types that are not allowed in Act 1", () => {
    const result = createStarterAircraftInstance(
      {
        ...aster,
        act1Allowed: false
      },
      baseInput
    );

    expect(result).toEqual({
      ok: false,
      error: {
        code: "not-act1-allowed",
        field: "aircraftType",
        message: `Starter aircraft type ${aster.id} is not allowed in Act 1.`
      }
    });
  });

  it("refuses malformed aircraft type records without throwing", () => {
    const malformedType = {
      ...aster,
      id: "not-an-aircraft-type-id"
    } as unknown as AircraftType;

    const result = createStarterAircraftInstance(malformedType, baseInput);

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected malformed aircraft type to be refused.");
    }
    expect(result.error.code).toBe("invalid-aircraft-type");
    expect(result.error.field).toBe("aircraftType");
    expect(result.error.message).toContain("Starter aircraft type is invalid:");
  });

  it.each([
    {
      label: "invalid save id",
      input: { ...baseInput, saveId: "not-a-save-id" as SaveId },
      code: "invalid-save-id",
      field: "saveId"
    },
    {
      label: "blank airline code",
      input: { ...baseInput, airlineCode: "   " },
      code: "invalid-airline-code",
      field: "airlineCode"
    },
    {
      label: "invalid assigned base",
      input: { ...baseInput, assignedBase: "not-an-airport-id" as AirportId },
      code: "invalid-assigned-base",
      field: "assignedBase"
    },
    {
      label: "blank registration override",
      input: { ...baseInput, registration: "   " },
      code: "invalid-registration",
      field: "registration"
    }
  ])("refuses $label with a structured failure", ({ input, code, field }) => {
    const result = createStarterAircraftInstance(aster, input);

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected invalid starter input to be refused.");
    }
    expect(result.error).toMatchObject({ code, field });
    expect(result.error.message.length).toBeGreaterThan(0);
  });
});

describe("starter aircraft bootstrap integration", () => {
  it("uses the starter aircraft rules for new airline saves", () => {
    const expected = expectStarterInstance(aster, {
      saveId: "save:cedar-valley-air-kalo" as SaveId,
      airlineCode: "CVA",
      assignedBase: "airport:kalo" as AirportId
    });

    const save = createNewAirlineSave({
      userId: "user:starter-rules" as never,
      airlineName: "Cedar Valley Air",
      airlineCode: "CVA",
      founderName: "Jordan Lee",
      starterAirportId: "airport:kalo" as AirportId,
      starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
      difficulty: "standard",
      createdAt: "2026-05-11T08:00:00.000-05:00",
      currentGameTime: "2026-05-11T08:00:00.000-05:00"
    });

    expect(save.aircraft).toEqual([expected]);
  });

  it("surfaces starter aircraft failures from new airline saves", () => {
    expect(() =>
      createNewAirlineSave({
        userId: "user:starter-rules" as never,
        airlineName: "Cedar Valley Air",
        airlineCode: "CVA",
        founderName: "Jordan Lee",
        starterAirportId: "airport:kalo" as AirportId,
        starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
        aircraftRegistration: "   ",
        createdAt: "2026-05-11T08:00:00.000-05:00",
        currentGameTime: "2026-05-11T08:00:00.000-05:00"
      })
    ).toThrow("Starter aircraft registration must be a non-empty string.");
  });
});
