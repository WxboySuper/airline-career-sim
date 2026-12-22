import { Fragment, useState, type CSSProperties } from "react";

import {
  isAircraftMaintenanceBlocked,
  isFeatureUnlocked,
  validateScheduledFlight
} from "@airline-career-sim/game-core";
import type {
  AircraftInstance,
  AircraftSchedule,
  AirportId,
  SaveGame,
  ScheduledFlight
} from "@airline-career-sim/shared";

import { formatMaintenanceStatus, formatPercent } from "../game/format";
import type { GameStore } from "../game/store";
import { FEATURE_UNLOCK_IDS, LockedFeatureNotice } from "./LockedFeature";
import { getRouteSchedules, ScheduleForm } from "./ScheduleForm";

/** Props for the Schedule Board workspace. */
export interface ScheduleBoardPanelProps {
  save: SaveGame;
  store: GameStore;
}

type IssueKind = "conflict" | "blocked" | "warning";

interface FlightIssue {
  code: string;
  message: string;
  kind: IssueKind;
}

interface PlacedFlight {
  schedule: AircraftSchedule;
  flight: ScheduledFlight;
  startMinute: number;
  blockEndMinute: number;
  turnEndMinute: number;
  routeLabel: string;
  issues: FlightIssue[];
}

interface ScheduleAircraftRow {
  aircraft: AircraftInstance;
  typeName: string;
  maintenanceBlocked: boolean;
  schedules: AircraftSchedule[];
  flights: PlacedFlight[];
  utilizationPercent: number;
  hasConflict: boolean;
  hasBlocked: boolean;
}

interface BoardIssue extends FlightIssue {
  key: string;
  registration: string;
  detail: string;
}

interface ScheduleBoardModel {
  rows: ScheduleAircraftRow[];
  issues: BoardIssue[];
  flightCount: number;
}

const MINUTES_PER_DAY = 1440;
const HOUR_MARKS = [0, 3, 6, 9, 12, 15, 18, 21] as const;

const FLIGHT_STATUS_LABELS: Record<ScheduledFlight["status"], string> = {
  draft: "Draft",
  active: "Active",
  paused: "Paused",
  "maintenance-block": "Maintenance block"
};

/**
 * Parses a 24-hour HH:MM local time into minutes since midnight.
 *
 * @param value - Local time text from a saved flight.
 * @returns Minutes since midnight, or undefined when the text is not a valid time.
 */
function parseLocalTime(value: string): number | undefined {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return undefined;
  return hours * 60 + minutes;
}

/**
 * Resolves an airport ID to its display code for the board.
 *
 * @param save - Save supplying airport records.
 * @param airportId - Airport identifier.
 * @returns IATA code, ICAO code, or a stripped uppercase identifier.
 */
function airportCode(save: SaveGame, airportId: AirportId): string {
  const airport = save.airports.find((candidate) => candidate.id === airportId);
  return airport ? airport.iata || airport.icao : airportId.replace(/^airport:/, "").toUpperCase();
}

/**
 * Clamps a minute value to one operating day.
 *
 * @param value - Minute value to clamp.
 * @returns Minutes within 0 to 1440.
 */
function clampToDay(value: number): number {
  return Math.min(MINUTES_PER_DAY, Math.max(0, value));
}

/**
 * Runs game-core flight validation against the other saved flights to surface overlaps and
 * blocked reasons, plus any saved flight warnings or maintenance block.
 *
 * @param save - Current save state.
 * @param schedule - Schedule that owns the flight.
 * @param flight - Saved flight to check.
 * @returns Findings for the flight in game-core order.
 */
function validateBoardFlight(
  save: SaveGame,
  schedule: AircraftSchedule,
  flight: ScheduledFlight
): FlightIssue[] {
  const issues: FlightIssue[] = [];
  const schedulesWithoutFlight = save.schedules.map((candidate) =>
    candidate.id === schedule.id
      ? { ...candidate, flights: candidate.flights.filter((item) => item.id !== flight.id) }
      : candidate
  );
  const validation = validateScheduledFlight(
    { ...save, schedules: schedulesWithoutFlight },
    {
      aircraftInstanceId: flight.aircraftInstanceId,
      routeId: flight.routeId,
      departureTimeLocal: flight.departureTimeLocal,
      turnTimeMinutes: flight.turnTimeMinutes,
      originAirportId: flight.originAirportId,
      destinationAirportId: flight.destinationAirportId,
      daysOfOperation: flight.daysOfOperation
    }
  );
  if (!validation.ok) {
    for (const error of validation.errors) {
      issues.push({
        code: error.code,
        message: error.message,
        kind: error.code === "schedule-overlap-detected" ? "conflict" : "blocked"
      });
    }
  }
  if (flight.status === "maintenance-block") {
    issues.push({
      code: "flight-maintenance-block",
      message: flight.maintenanceBlock?.reason ?? "Flight is blocked for maintenance.",
      kind: "blocked"
    });
  }
  for (const warning of flight.warnings) {
    issues.push({ code: "flight-warning", message: warning, kind: "warning" });
  }
  return issues;
}

/**
 * Builds one aircraft row with placed flight and turn blocks, utilization, and flight checks.
 *
 * @param save - Current save state.
 * @param aircraft - Aircraft to build the row for.
 * @returns Board row for the aircraft.
 */
function buildAircraftRow(save: SaveGame, aircraft: AircraftInstance): ScheduleAircraftRow {
  const aircraftType = save.aircraftTypes.find(
    (candidate) => candidate.id === aircraft.aircraftTypeId
  );
  const schedules = save.schedules.filter(
    (schedule) => schedule.aircraftInstanceId === aircraft.id
  );
  const flights: PlacedFlight[] = [];
  for (const schedule of schedules) {
    for (const flight of schedule.flights) {
      const startMinute = parseLocalTime(flight.departureTimeLocal) ?? 0;
      const blockEndMinute = clampToDay(startMinute + Math.max(0, flight.blockTimeMinutes));
      const turnEndMinute = clampToDay(blockEndMinute + Math.max(0, flight.turnTimeMinutes));
      flights.push({
        schedule,
        flight,
        startMinute,
        blockEndMinute,
        turnEndMinute,
        routeLabel: `${airportCode(save, flight.originAirportId)} → ${airportCode(
          save,
          flight.destinationAirportId
        )}`,
        issues: validateBoardFlight(save, schedule, flight)
      });
    }
  }
  flights.sort(
    (left, right) =>
      left.startMinute - right.startMinute ||
      left.flight.departureTimeLocal.localeCompare(right.flight.departureTimeLocal)
  );
  const occupiedMinutes = flights.reduce(
    (total, placed) =>
      total +
      (placed.blockEndMinute - placed.startMinute) +
      (placed.turnEndMinute - placed.blockEndMinute),
    0
  );
  return {
    aircraft,
    typeName: aircraftType?.name ?? aircraft.aircraftTypeId,
    maintenanceBlocked: isAircraftMaintenanceBlocked(aircraft.maintenanceStatus),
    schedules,
    flights,
    utilizationPercent: Math.min(100, Math.round((occupiedMinutes / MINUTES_PER_DAY) * 100)),
    hasConflict: flights.some((placed) => placed.issues.some((issue) => issue.kind === "conflict")),
    hasBlocked: flights.some((placed) => placed.issues.some((issue) => issue.kind === "blocked"))
  };
}

/**
 * Builds the whole-fleet Schedule Board model from saved aircraft, routes, and schedules.
 *
 * @param save - Current save state.
 * @returns Aircraft rows, flattened findings, and total flight count.
 */
function buildBoardModel(save: SaveGame): ScheduleBoardModel {
  const rows = save.aircraft.map((aircraft) => buildAircraftRow(save, aircraft));
  const issues: BoardIssue[] = [];
  for (const row of rows) {
    for (const schedule of row.schedules) {
      for (const warning of schedule.warnings) {
        issues.push({
          key: `${schedule.id}-warning-${issues.length}`,
          kind: "warning",
          code: "schedule-warning",
          message: warning,
          registration: row.aircraft.registration,
          detail: `Schedule ${schedule.id}`
        });
      }
    }
    for (const placed of row.flights) {
      for (const issue of placed.issues) {
        issues.push({
          key: `${placed.schedule.id}-${placed.flight.id}-${issue.code}-${issues.length}`,
          ...issue,
          registration: row.aircraft.registration,
          detail: `${placed.routeLabel} · ${placed.flight.departureTimeLocal}`
        });
      }
    }
  }
  return {
    rows,
    issues,
    flightCount: rows.reduce((total, row) => total + row.flights.length, 0)
  };
}

/**
 * Renders the time-of-day header scale with three-hour marks.
 *
 * @returns Scale row.
 */
function ScheduleTimeScale() {
  return (
    <div className="schedule-board__scale" aria-label="Time of day">
      {HOUR_MARKS.map((hour) => (
        <span key={hour} className="schedule-board__hour">
          {`${String(hour).padStart(2, "0")}:00`}
        </span>
      ))}
    </div>
  );
}

interface ScheduleFlightBlocksProps {
  row: ScheduleAircraftRow;
}

/**
 * Renders one aircraft's flight blocks and turn segments on its time track.
 *
 * @param props - Aircraft row to render.
 * @returns Positioned flight and turn blocks, or the unscheduled message.
 */
function ScheduleFlightBlocks({ row }: ScheduleFlightBlocksProps) {
  if (row.flights.length === 0) {
    return <p className="schedule-board__unscheduled">No flights scheduled</p>;
  }
  return (
    <>
      {row.flights.map((placed) => {
        const hasConflict = placed.issues.some((issue) => issue.kind === "conflict");
        const hasBlocked = placed.issues.some((issue) => issue.kind === "blocked");
        const blockClass = [
          "schedule-block",
          placed.flight.status !== "active" ? "schedule-block--inactive" : "",
          hasBlocked ? "schedule-block--blocked" : "",
          hasConflict ? "schedule-block--conflict" : ""
        ]
          .filter(Boolean)
          .join(" ");
        const blockStyle: CSSProperties = {
          left: `${(placed.startMinute / MINUTES_PER_DAY) * 100}%`,
          width: `${((placed.blockEndMinute - placed.startMinute) / MINUTES_PER_DAY) * 100}%`
        };
        const turnStyle: CSSProperties = {
          left: `${(placed.blockEndMinute / MINUTES_PER_DAY) * 100}%`,
          width: `${((placed.turnEndMinute - placed.blockEndMinute) / MINUTES_PER_DAY) * 100}%`
        };
        const flightLabel = `${row.aircraft.registration} ${placed.routeLabel} ${placed.flight.departureTimeLocal}–${placed.flight.arrivalTimeLocal ?? "?"} ${FLIGHT_STATUS_LABELS[placed.flight.status]}${hasConflict ? " conflict" : ""}${hasBlocked ? " blocked" : ""}`;
        return (
          <Fragment key={`${placed.schedule.id}-${placed.flight.id}`}>
            <div
              className={blockClass}
              style={blockStyle}
              role="group"
              aria-label={flightLabel}
              title={flightLabel}
            >
              <span className="schedule-block__route">{placed.routeLabel}</span>
              <span className="schedule-block__time">
                {placed.flight.departureTimeLocal}–{placed.flight.arrivalTimeLocal ?? "?"}
              </span>
            </div>
            {placed.turnEndMinute > placed.blockEndMinute ? (
              <div
                className="schedule-turn"
                style={turnStyle}
                title={`Turn time ${placed.flight.turnTimeMinutes} min`}
                aria-hidden="true"
              />
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
}

/**
 * Schedule Board workspace for first round-trip scheduling. Shows every fleet aircraft as a row
 * against a 24-hour day, positions saved flight and turn blocks, runs game-core flight checks
 * for overlaps and blocked reasons, and expands to a large planning view.
 *
 * @param props - Current save and store API.
 * @returns Schedule Board panel.
 */
export function ScheduleBoardPanel({ save, store }: ScheduleBoardPanelProps) {
  const [expanded, setExpanded] = useState(false);

  if (!isFeatureUnlocked(save, FEATURE_UNLOCK_IDS.scheduleBoard)) {
    return (
      <section className="workspace-panel" aria-label="Schedule board locked">
        <div className="workspace-panel__header">
          <div>
            <p className="eyebrow">Schedule workspace</p>
            <h2>Schedule Board</h2>
          </div>
        </div>
        <LockedFeatureNotice save={save} unlockId={FEATURE_UNLOCK_IDS.scheduleBoard} />
      </section>
    );
  }

  const model = buildBoardModel(save);
  const panelClass = `workspace-panel schedule-board${expanded ? " schedule-board--expanded" : ""}`;

  return (
    <section className={panelClass} aria-label="Schedule board">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Schedule workspace</p>
          <h2>Schedule Board</h2>
        </div>
        <div className="schedule-board__controls">
          <span className="status-label">
            {save.aircraft.length} aircraft · {model.flightCount}{" "}
            {model.flightCount === 1 ? "flight" : "flights"}
          </span>
          {save.aircraft.length > 0 ? (
            <button
              className="secondary-button"
              type="button"
              aria-pressed={expanded}
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded ? "Collapse board" : "Expand board"}
            </button>
          ) : null}
        </div>
      </div>

      {save.aircraft.length === 0 ? (
        <p className="empty-copy">
          No aircraft in the fleet yet. Schedule rows appear here once an airframe is assigned to
          the airline.
        </p>
      ) : (
        <>
          <div className="schedule-board__legend" aria-label="Schedule board legend">
            <span className="schedule-board__legend-item">
              <span
                className="schedule-board__legend-swatch schedule-board__legend-swatch--flight"
                aria-hidden="true"
              />
              Flight block
            </span>
            <span className="schedule-board__legend-item">
              <span
                className="schedule-board__legend-swatch schedule-board__legend-swatch--turn"
                aria-hidden="true"
              />
              Turn time
            </span>
            <span className="schedule-board__legend-item">
              <span
                className="schedule-board__legend-swatch schedule-board__legend-swatch--conflict"
                aria-hidden="true"
              />
              Conflict
            </span>
          </div>

          <div className="schedule-board__timeline">
            <div className="schedule-board__grid" aria-label="Fleet schedule timeline">
              <div className="schedule-board__head">
                <span className="schedule-board__corner">Aircraft</span>
                <ScheduleTimeScale />
              </div>
              {model.rows.map((row) => (
                <div className="schedule-board__row" key={row.aircraft.id}>
                  <div className="schedule-board__aircraft">
                    <strong>{row.aircraft.registration}</strong>
                    <span className="schedule-board__aircraft-type">{row.typeName}</span>
                    <div className="schedule-board__row-meta">
                      <span>Utilization {formatPercent(row.utilizationPercent)}</span>
                      {row.maintenanceBlocked ? (
                        <span className="tag tag--danger">
                          {formatMaintenanceStatus(row.aircraft.maintenanceStatus)}
                        </span>
                      ) : null}
                      {row.schedules.map((schedule) => (
                        <span
                          key={schedule.id}
                          className={`tag${
                            schedule.status === "invalid"
                              ? " tag--danger"
                              : schedule.status === "active"
                                ? " tag--ok"
                                : ""
                          }`}
                        >
                          {schedule.status}
                        </span>
                      ))}
                      {row.hasConflict ? <span className="tag tag--danger">Conflict</span> : null}
                      {row.hasBlocked ? <span className="tag tag--accent">Blocked</span> : null}
                    </div>
                  </div>
                  <div
                    className="schedule-board__track"
                    aria-label={`${row.aircraft.registration} timeline`}
                  >
                    <ScheduleFlightBlocks row={row} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {model.issues.length > 0 ? (
            <section className="schedule-board__issues" aria-label="Schedule checks">
              <div className="schedule-board__section-header">
                <h3>Conflicts and blocked flights</h3>
                <span className="status-label">
                  {model.issues.length} {model.issues.length === 1 ? "finding" : "findings"}
                </span>
              </div>
              <ul className="plain-list schedule-board__issue-list">
                {model.issues.map((issue) => (
                  <li key={issue.key}>
                    <span>
                      <span
                        className={`tag${
                          issue.kind === "conflict"
                            ? " tag--danger"
                            : issue.kind === "blocked"
                              ? " tag--accent"
                              : ""
                        }`}
                      >
                        {issue.kind === "conflict"
                          ? "Conflict"
                          : issue.kind === "blocked"
                            ? "Blocked"
                            : "Warning"}
                      </span>{" "}
                      <strong>{issue.registration}</strong> · {issue.detail} · {issue.message}
                    </span>
                    <span className="schedule-board__issue-code">{issue.code}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="schedule-board__routes" aria-label="Route scheduling">
            <div className="schedule-board__section-header">
              <h3>Route schedules</h3>
              <span className="status-label">
                {save.routes.length} {save.routes.length === 1 ? "route" : "routes"}
              </span>
            </div>
            {save.routes.length === 0 ? (
              <p className="empty-copy">
                No routes are open yet. Open the first route from an airport on the Ops Map, then
                build its daily round trip here.
              </p>
            ) : (
              <div className="schedule-board__route-list">
                {save.routes.map((route) => {
                  const schedules = getRouteSchedules(save, route.id);
                  return (
                    <div className="schedule-board__route" key={route.id}>
                      <div className="schedule-board__route-header">
                        <strong>
                          {airportCode(save, route.originAirportId)} →{" "}
                          {airportCode(save, route.destinationAirportId)}
                        </strong>
                        {schedules.length > 0 ? (
                          <span className="schedule-board__route-meta">
                            <span className="tag tag--ok">Scheduled</span>
                            <span>{schedules.map((schedule) => schedule.id).join(", ")}</span>
                          </span>
                        ) : (
                          <span className="tag">Unscheduled</span>
                        )}
                      </div>
                      {schedules.length === 0 ? (
                        <ScheduleForm routeId={route.id} store={store} />
                      ) : (
                        <p className="drawer-note">
                          A daily round trip is on the board above. Schedule changes stay with
                          game-core validation and the route drawer.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
