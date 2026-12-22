import { describe, expect, it } from "vitest";

import type { AirportId, RouteId, SaveGame, ScheduleId, UserId } from "@airline-career-sim/shared";

import {
  addRouteToSave,
  addScheduleToSave,
  createNewAirlineSave,
  createRoundTripSchedule,
  createRoutePlan
} from "../index";
import { activateSchedule } from "./activation";

const createScheduledSave = (): { save: SaveGame; scheduleId: ScheduleId } => {
  const base = createNewAirlineSave({
    userId: "user:schedule-action-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kccy" as AirportId,
    createdAt: "2026-05-11T08:00:00.000Z",
    currentGameTime: "2026-05-11T08:00:00.000Z"
  });
  const aircraft = base.aircraft[0];
  if (!aircraft) throw new Error("Starter aircraft is missing.");
  const routePlan = createRoutePlan(base, {
    originAirportId: "airport:kccy" as AirportId,
    destinationAirportId: "airport:kmcw" as AirportId,
    aircraftInstanceId: aircraft.id
  });
  if (!routePlan.ok) throw new Error("Route planning failed.");
  const withRoute = addRouteToSave(base, routePlan.value);
  if (!withRoute.ok) throw new Error("Route add failed.");
  const roundTrip = createRoundTripSchedule(withRoute.value, {
    aircraftInstanceId: aircraft.id,
    routeId: routePlan.value.id,
    firstDepartureTimeLocal: "08:00",
    turnTimeMinutes: 35
  });
  if (!roundTrip.ok) throw new Error("Round trip failed.");
  const withSchedule = addScheduleToSave(withRoute.value, roundTrip.value);
  if (!withSchedule.ok) throw new Error("Schedule add failed.");
  return { save: withSchedule.value, scheduleId: roundTrip.value.id };
};

describe("activateSchedule", () => {
  it("activates the schedule, its draft flights, and its planned route", () => {
    const { save, scheduleId } = createScheduledSave();
    const before = structuredClone(save);

    const result = activateSchedule(save, scheduleId);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const schedule = result.value.schedules.find((item) => item.id === scheduleId);
    expect(schedule?.status).toBe("active");
    expect(schedule?.flights.every((flight) => flight.status === "active")).toBe(true);
    expect(result.value.routes.every((route) => route.status === "active")).toBe(true);
    expect(save).toEqual(before);
  });

  it("keeps already active flights, other schedules, and unrelated routes intact", () => {
    const { save, scheduleId } = createScheduledSave();
    const active = activateSchedule(save, scheduleId);
    if (!active.ok) throw new Error("Activation failed.");

    const second = activateSchedule(active.value, scheduleId);

    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value).toEqual(active.value);

    const otherSchedule = {
      ...active.value.schedules[0],
      id: "schedule:other" as ScheduleId,
      flights: []
    } as unknown as AircraftSchedule;
    const unrelatedRouteId = "route:other" as RouteId;
    const withExtras: SaveGame = {
      ...active.value,
      schedules: [...active.value.schedules, otherSchedule],
      routes: [
        ...active.value.routes,
        {
          ...active.value.routes[0],
          id: unrelatedRouteId,
          status: "closed"
        }
      ]
    };
    const unchanged = activateSchedule(withExtras, scheduleId);
    expect(unchanged.ok).toBe(true);
    if (!unchanged.ok) return;
    expect(unchanged.value.schedules.find((item) => item.id === "schedule:other")).toEqual(
      otherSchedule
    );
    expect(unchanged.value.routes.find((route) => route.id === unrelatedRouteId)?.status).toBe(
      "closed"
    );
  });

  it("refuses a missing schedule without mutating the save", () => {
    const { save } = createScheduledSave();
    const snapshot = structuredClone(save);

    const result = activateSchedule(save, "schedule:missing" as ScheduleId);

    expect(result).toMatchObject({
      ok: false,
      errors: [{ code: "schedule-missing", entityId: "schedule:missing" }]
    });
    expect(save).toEqual(snapshot);
  });

  it("refuses an invalid schedule", () => {
    const { save, scheduleId } = createScheduledSave();
    const invalidSave: SaveGame = {
      ...save,
      schedules: save.schedules.map((schedule) =>
        schedule.id === scheduleId ? { ...schedule, status: "invalid" as const } : schedule
      )
    };

    const result = activateSchedule(invalidSave, scheduleId);

    expect(result).toMatchObject({
      ok: false,
      errors: [{ code: "schedule-invalid", entityId: scheduleId }]
    });
  });

  it("activates a paused flight without changing routes that are not referenced", () => {
    const { save, scheduleId } = createScheduledSave();
    const pausedFlightSave: SaveGame = {
      ...save,
      schedules: save.schedules.map((schedule) =>
        schedule.id === scheduleId
          ? {
              ...schedule,
              status: "paused",
              flights: schedule.flights.map((flight, index) =>
                index === 0 ? { ...flight, status: "paused" as const } : flight
              )
            }
          : schedule
      )
    };

    const result = activateSchedule(pausedFlightSave, scheduleId);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.schedules[0]?.flights[0]?.status).toBe("active");
    expect(result.value.routes.every((route) => route.status === "active")).toBe(true);
  });

  it("skips route updates when no route record matches the schedule flights", () => {
    const { save, scheduleId } = createScheduledSave();
    const missingRouteSave: SaveGame = {
      ...save,
      routes: [],
      schedules: save.schedules.map((schedule) =>
        schedule.id === scheduleId
          ? {
              ...schedule,
              status: "paused",
              flights: schedule.flights.map((flight) => ({
                ...flight,
                routeId: "route:missing" as RouteId,
                status: "paused" as const
              }))
            }
          : schedule
      )
    };

    const result = activateSchedule(missingRouteSave, scheduleId);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.routes).toEqual([]);
    expect(result.value.schedules[0]?.status).toBe("active");
  });
});
