import type { SaveGame, ScheduleId } from "@airline-career-sim/shared";

/** Stable failure codes for activating an aircraft schedule. */
export type ScheduleActivationErrorCode = "schedule-missing" | "schedule-invalid";

/** Actionable failure returned when a schedule cannot be activated. */
export type ScheduleActivationError = {
  code: ScheduleActivationErrorCode;
  message: string;
  entityId?: ScheduleId;
};

/** Result of activating a schedule and the routes it flies. */
export type ScheduleActivationResult =
  { ok: true; value: SaveGame } | { ok: false; errors: ScheduleActivationError[] };

/**
 * Activates a schedule so its flights are eligible for simulated operating days.
 * Draft or paused flights become active, the schedule becomes active, and every route flown by
 * the schedule becomes active. Already active schedules are returned as an equal save.
 * An invalid schedule and a missing schedule are refused without changing the input.
 *
 * @param save - Save state containing the schedule. It is not mutated.
 * @param scheduleId - Schedule to activate.
 * @returns A new save with the schedule, its flights, and its routes active, or a failure.
 */
export const activateSchedule = (
  save: SaveGame,
  scheduleId: ScheduleId
): ScheduleActivationResult => {
  const schedule = save.schedules.find((candidate) => candidate.id === scheduleId);
  if (!schedule) {
    return {
      ok: false,
      errors: [
        {
          code: "schedule-missing",
          message: "Schedule to activate must exist in the save.",
          entityId: scheduleId
        }
      ]
    };
  }
  if (schedule.status === "invalid") {
    return {
      ok: false,
      errors: [
        {
          code: "schedule-invalid",
          message: "An invalid schedule cannot be activated; fix its conflicts first.",
          entityId: scheduleId
        }
      ]
    };
  }

  const activeFlights = schedule.flights.map((flight) =>
    flight.status === "active" ? flight : { ...flight, status: "active" as const }
  );
  const routeIds = new Set(activeFlights.map((flight) => flight.routeId));
  const nextSchedule = { ...schedule, status: "active" as const, flights: activeFlights };
  const nextRoutes = save.routes.map((route) =>
    routeIds.has(route.id) && route.status !== "active"
      ? { ...route, status: "active" as const }
      : route
  );
  return {
    ok: true,
    value: {
      ...save,
      schedules: save.schedules.map((candidate) =>
        candidate.id === scheduleId ? nextSchedule : candidate
      ),
      routes: nextRoutes
    }
  };
};
