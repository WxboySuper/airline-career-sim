import { useState, type FormEvent } from "react";

import type { AircraftSchedule, RouteId, SaveGame } from "@airline-career-sim/shared";

import type { GameStore } from "../game/store";

/** Props for the shared daily round-trip schedule builder. */
export interface ScheduleFormProps {
  routeId: RouteId;
  store: GameStore;
}

/**
 * Finds every saved schedule that includes at least one flight on a route.
 *
 * @param save - Current save supplying schedules.
 * @param routeId - Route to inspect.
 * @returns Schedules that fly the route.
 */
export function getRouteSchedules(save: SaveGame, routeId: RouteId): AircraftSchedule[] {
  return save.schedules.filter((schedule) =>
    schedule.flights.some((flight) => flight.routeId === routeId)
  );
}

/**
 * Daily round-trip builder shared by the route drawer and the Schedule Board. Game-core
 * validates the departure, turn time, route endpoints, aircraft suitability, and overlaps
 * through the store action; this component only collects input and surfaces failures.
 *
 * @param props - Route to schedule and the store API.
 * @returns Schedule builder form.
 */
export function ScheduleForm({ routeId, store }: ScheduleFormProps) {
  const [departureTime, setDepartureTime] = useState("08:00");
  const [turnTime, setTurnTime] = useState("35");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSchedule = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const built = await store.buildFirstSchedule(routeId, departureTime, Number(turnTime));
      if (!built) {
        setError(
          store.getState().error ??
            "The daily round trip could not be built. Check the departure time and turn time, then try again."
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? `The daily round trip could not be built: ${caught.message}`
          : "The daily round trip could not be built. Try again."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="schedule-form" onSubmit={(event) => void handleSchedule(event)}>
      <p className="drawer-action__copy">
        Build the simplified Act 1 daily round trip with your first aircraft. Game-core validates
        turn time, route endpoints, and aircraft suitability.
      </p>
      <div className="form-grid">
        <label className="field">
          <span className="field__label">First departure (HH:MM)</span>
          <input
            className="field__input"
            type="time"
            value={departureTime}
            onChange={(event) => setDepartureTime(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span className="field__label">Turn time (min)</span>
          <input
            className="field__input"
            type="number"
            min={25}
            max={240}
            step={5}
            value={turnTime}
            onChange={(event) => setTurnTime(event.target.value)}
            required
          />
        </label>
      </div>
      {error ? (
        <p className="schedule-form__error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="primary-button primary-button--compact" type="submit" disabled={busy}>
        {busy ? "Building schedule…" : "Build daily round trip"}
      </button>
    </form>
  );
}
