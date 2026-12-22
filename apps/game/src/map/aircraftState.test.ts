import { describe, expect, it } from "vitest";

import type {
  AircraftTypeId,
  AirportId,
  ObjectiveId,
  RouteId,
  SaveGame
} from "@airline-career-sim/shared";

import {
  buildFirstSchedule,
  claimObjective,
  createCareerSave,
  openFirstRoute
} from "../game/actions";
import {
  deriveMapAircraft,
  deriveMapAircraftFleet,
  getUtcMinutesOfDay,
  parseScheduleMinutes
} from "./aircraftState";
import { mapStateFromSave } from "./saveMapState";

const NOW = "2026-05-04T08:00:00.000Z";
const HOME_ID = "airport:kccy" as AirportId;
const DESTINATION_ID = "airport:kmcw" as AirportId;
const ROUTE_ID = "route:kccy-kmcw" as RouteId;
const AIRCRAFT_TYPE_ID = "aircraft-type:aster-a8-courier" as AircraftTypeId;
const OBJECTIVE_CHOOSE = "objective:choose-first-route" as ObjectiveId;
const OBJECTIVE_SCHEDULE = "objective:build-first-schedule" as ObjectiveId;

const plusMinutes = (iso: string, minutes: number): string =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

const unwrap = <T extends { ok: true } | { ok: false; message: string }>(
  result: T
): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(result.message);
  return result as Extract<T, { ok: true }>;
};

const createScheduledSave = (): SaveGame => {
  const created = createCareerSave(
    {
      airlineName: "Cedar Valley Air",
      founderName: "Jordan Vale",
      starterAirportId: HOME_ID,
      starterAircraftTypeId: AIRCRAFT_TYPE_ID,
      simulationPaceId: "standard",
      difficulty: "standard",
      livery: { colorId: "teal", emblemId: "current" }
    },
    NOW
  );
  if (!created.ok) throw new Error(created.message);
  const opened = unwrap(openFirstRoute(created.save, DESTINATION_ID)).save;
  const claimedOne = unwrap(claimObjective(opened, OBJECTIVE_CHOOSE)).save;
  const scheduled = unwrap(buildFirstSchedule(claimedOne, ROUTE_ID, "08:00", 35)).save;
  return unwrap(claimObjective(scheduled, OBJECTIVE_SCHEDULE)).save;
};

const atTime = (save: SaveGame, iso: string): SaveGame => ({ ...save, currentGameTime: iso });

describe("schedule time helpers", () => {
  it("parses valid HH:MM values and rejects malformed times", () => {
    expect(parseScheduleMinutes("08:00")).toBe(480);
    expect(parseScheduleMinutes("23:59")).toBe(1439);
    expect(parseScheduleMinutes("24:00")).toBeNull();
    expect(parseScheduleMinutes("8:00")).toBeNull();
    expect(parseScheduleMinutes("08:60")).toBeNull();
    expect(parseScheduleMinutes("bad")).toBeNull();
  });

  it("reads UTC minutes of day from timestamps", () => {
    expect(getUtcMinutesOfDay("2026-05-04T08:15:30.000Z")).toBeCloseTo(495.5, 5);
    expect(getUtcMinutesOfDay("not-a-date")).toBeNull();
  });
});

describe("aircraft map position from real flight state", () => {
  it("parks an unscheduled aircraft at its assigned base", () => {
    const created = createCareerSave(
      {
        airlineName: "Cedar Valley Air",
        founderName: "Jordan Vale",
        starterAirportId: HOME_ID,
        starterAircraftTypeId: AIRCRAFT_TYPE_ID,
        simulationPaceId: "standard",
        difficulty: "standard"
      },
      NOW
    );
    if (!created.ok) throw new Error(created.message);
    const aircraft = created.save.aircraft[0];
    if (!aircraft) throw new Error("Expected starter aircraft.");
    const located = deriveMapAircraft(created.save, aircraft);

    expect(located).toMatchObject({
      status: "parked",
      airportId: HOME_ID,
      aircraftTypeId: AIRCRAFT_TYPE_ID
    });
    const home = created.save.airports.find((airport) => airport.id === HOME_ID);
    expect(located?.latitude).toBeCloseTo(home?.latitude ?? 0, 6);
  });

  it("parks at home before departure, flies the outbound leg, and parks at the destination", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    const schedule = save.schedules[0];
    const outbound = schedule?.flights[0];
    if (!aircraft || !outbound) throw new Error("Expected schedule and aircraft.");
    const block = outbound.blockTimeMinutes;

    const beforeDeparture = deriveMapAircraft(atTime(save, "2026-05-04T07:30:00.000Z"), aircraft);
    expect(beforeDeparture).toMatchObject({ status: "parked", airportId: HOME_ID });

    const airborne = deriveMapAircraft(
      atTime(save, plusMinutes(NOW, Math.round(block / 2))),
      aircraft
    );
    expect(airborne).toMatchObject({
      status: "airborne",
      routeId: ROUTE_ID,
      originCode: "CCY",
      destinationCode: "MCW"
    });
    expect(airborne?.headingDegrees).toBeGreaterThanOrEqual(0);
    expect(airborne?.headingDegrees).toBeLessThan(360);
    expect(airborne?.livery).toEqual({ colorId: "teal", emblemId: "current" });
    const home = save.airports.find((airport) => airport.id === HOME_ID);
    const destination = save.airports.find((airport) => airport.id === DESTINATION_ID);
    if (home && destination && airborne) {
      expect(airborne.latitude).not.toBeCloseTo(home.latitude, 4);
      expect(airborne.latitude).not.toBeCloseTo(destination.latitude, 4);
      expect(airborne.longitude).not.toBeCloseTo(home.longitude, 4);
    }

    const afterArrival = deriveMapAircraft(atTime(save, plusMinutes(NOW, block + 10)), aircraft);
    expect(afterArrival).toMatchObject({
      status: "parked",
      airportId: DESTINATION_ID
    });
  });

  it("returns the aircraft to base after the full round trip and handles invalid clocks", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    const schedule = save.schedules[0];
    const lastFlight = schedule?.flights[schedule.flights.length - 1];
    if (!aircraft || !lastFlight) throw new Error("Expected round trip flights.");

    const parkedAtHome = deriveMapAircraft(atTime(save, "2026-05-04T23:00:00.000Z"), aircraft);
    expect(parkedAtHome).toMatchObject({ status: "parked", airportId: HOME_ID });

    const invalidClock = deriveMapAircraft(atTime(save, "not-a-timestamp"), aircraft);
    expect(invalidClock).toMatchObject({ status: "parked", airportId: HOME_ID });

    const pausedSchedule: SaveGame = {
      ...save,
      schedules: save.schedules.map((item) => ({ ...item, status: "paused" as const }))
    };
    expect(deriveMapAircraft(atTime(pausedSchedule, NOW), aircraft)).toMatchObject({
      status: "parked",
      airportId: HOME_ID
    });
  });

  it("derives map state aircraft and livery alongside airports and routes", () => {
    const save = createScheduledSave();
    const fleet = deriveMapAircraftFleet(save);
    const mapState = mapStateFromSave(save);

    expect(fleet).toHaveLength(1);
    expect(mapState.aircraft).toEqual(fleet);
    expect(mapState.livery).toEqual({ colorId: "teal", emblemId: "current" });
  });
});
