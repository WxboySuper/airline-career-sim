import { useState, type FormEvent } from "react";

import {
  calculateAircraftEffectiveReliability,
  evaluateAircraftReadiness,
  isAircraftMaintenanceBlocked
} from "@airline-career-sim/game-core";
import type { AircraftInstance, AircraftType, Route, SaveGame } from "@airline-career-sim/shared";

import { AircraftArt } from "../art/AircraftArt";
import { TailEmblem } from "../art/TailEmblem";
import {
  formatAirportClass,
  formatDate,
  formatMaintenanceStatus,
  formatMoney,
  formatPercent,
  formatRunwayClass
} from "../game/format";
import type { DrawerSelection, GameStore } from "../game/store";
import { CloseIcon } from "./Icons";
import { resolveLivery } from "../identity/livery";

/** Props for the contextual right drawer. */
export interface ContextDrawerProps {
  save: SaveGame;
  selection: DrawerSelection;
  store: GameStore;
}

/**
 * Contextual right-side drawer that renders airport, route, or aircraft details from live save
 * state and exposes only real player actions that are in scope.
 *
 * @param props - Current save, selected entity, and store API.
 * @returns Drawer panel.
 */
export function ContextDrawer({ save, selection, store }: ContextDrawerProps) {
  const heading =
    selection.kind === "airport" ? "Airport" : selection.kind === "route" ? "Route" : "Aircraft";

  return (
    <aside className="context-drawer" aria-label={`${heading} details`}>
      <div className="context-drawer__header">
        <p className="eyebrow">{heading} details</p>
        <button
          className="icon-button"
          type="button"
          aria-label="Close details"
          onClick={() => void store.select(null)}
        >
          <CloseIcon />
        </button>
      </div>
      {selection.kind === "airport" ? (
        <AirportDetails
          key={selection.airportId}
          save={save}
          airportId={selection.airportId}
          store={store}
        />
      ) : null}
      {selection.kind === "route" ? (
        <RouteDetails
          key={selection.routeId}
          save={save}
          routeId={selection.routeId}
          store={store}
        />
      ) : null}
      {selection.kind === "aircraft" ? (
        <AircraftDetails key={selection.aircraftId} save={save} aircraftId={selection.aircraftId} />
      ) : null}
    </aside>
  );
}

interface DataRow {
  label: string;
  value: string;
}

/**
 * Renders a definition list of read-only operational data.
 *
 * @param props - Rows to display.
 * @returns Key/value grid.
 */
function DataGrid({ rows }: { rows: readonly DataRow[] }) {
  return (
    <dl className="data-grid">
      {rows.map((row) => (
        <div key={row.label} className="data-grid__row">
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface AirportDetailsProps {
  save: SaveGame;
  airportId: string;
  store: GameStore;
}

/**
 * Renders airport facts, serving routes, and the minimal first-route action.
 *
 * @param props - Save, airport ID, and store API.
 * @returns Airport drawer contents.
 */
function AirportDetails({ save, airportId, store }: AirportDetailsProps) {
  const [busy, setBusy] = useState(false);
  const airport = save.airports.find((candidate) => candidate.id === airportId);
  if (!airport) {
    return <p className="empty-copy">This airport is not part of the current save.</p>;
  }
  const unlocked = save.unlockedAirportIds.includes(airport.id);
  const isHome = airport.id === save.airline.homeAirportId;
  const homeAirport = save.airports.find(
    (candidate) => candidate.id === save.airline.homeAirportId
  );
  const servingRoutes = save.routes.filter(
    (route) => route.originAirportId === airport.id || route.destinationAirportId === airport.id
  );
  const homeRoute = save.routes.find(
    (route) =>
      (route.originAirportId === save.airline.homeAirportId &&
        route.destinationAirportId === airport.id) ||
      (route.destinationAirportId === save.airline.homeAirportId &&
        route.originAirportId === airport.id)
  );
  const canOpenFirstRoute =
    unlocked && !isHome && save.routes.length === 0 && homeRoute === undefined;

  const code = airport.iata || airport.icao;
  const action = async () => {
    setBusy(true);
    try {
      await store.openFirstRoute(airport.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="drawer-body">
      <div className="drawer-title-row">
        <span className="drawer-code">{code}</span>
        <div>
          <h2>{airport.name}</h2>
          <p className="drawer-subtitle">
            {airport.city}, {airport.state ? `${airport.state}, ` : ""}
            {airport.country}
          </p>
        </div>
      </div>
      <div className="badge-row">
        {isHome ? <span className="tag tag--accent">Home base</span> : null}
        <span className={`tag${unlocked ? " tag--ok" : " tag--locked"}`}>
          {unlocked ? "Unlocked" : "Locked"}
        </span>
        <span className="tag">{formatAirportClass(airport.airportClass)}</span>
      </div>

      {canOpenFirstRoute ? (
        <div className="drawer-action">
          <p className="drawer-action__copy">
            First route: {homeAirport?.iata || homeAirport?.icao || save.airline.homeAirportId} →{" "}
            {code}. Validated by game-core against aircraft range, runway class, and route
            authority.
          </p>
          <button
            className="primary-button primary-button--compact"
            type="button"
            disabled={busy}
            onClick={() => void action()}
          >
            {busy ? "Opening route…" : `Open first route to ${code}`}
          </button>
        </div>
      ) : null}

      <DataGrid
        rows={[
          { label: "ICAO", value: airport.icao },
          { label: "IATA", value: airport.iata || "—" },
          { label: "Airport class", value: formatAirportClass(airport.airportClass) },
          { label: "Runway class", value: formatRunwayClass(airport.runwayClass) },
          { label: "Local demand", value: `${airport.localDemandRating} / 100` },
          { label: "Business demand", value: `${airport.businessDemandRating} / 100` },
          { label: "Leisure demand", value: `${airport.leisureDemandRating} / 100` },
          { label: "Hub potential", value: `${airport.hubPotential} / 100` },
          { label: "Gate capacity", value: String(airport.gateCapacity) },
          { label: "Slot pressure", value: `${airport.slotPressure} / 100` },
          { label: "Fee level", value: `${airport.feeLevel} / 100` },
          { label: "Commercial viability", value: `${airport.commercialViability} / 100` },
          { label: "Partner presence", value: `${airport.partnerPresence} / 100` },
          { label: "Competitor presence", value: `${airport.competitorPresence} / 100` },
          { label: "Region", value: `${airport.region} · ${airport.marketGroup}` }
        ]}
      />

      {airport.notes ? <p className="drawer-note">{airport.notes}</p> : null}

      <section className="drawer-section" aria-label="Routes serving this airport">
        <h3>Serving routes</h3>
        {servingRoutes.length === 0 ? (
          <p className="empty-copy">No airline route serves this airport yet.</p>
        ) : (
          <div className="link-list">
            {servingRoutes.map((route) => (
              <button
                key={route.id}
                className="link-row"
                type="button"
                onClick={() => void store.select({ kind: "route", routeId: route.id })}
              >
                <span>{describeRouteEndpoints(save, route)}</span>
                <span className="link-row__meta">{route.status}</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * Describes a route's endpoints with airport codes when available.
 *
 * @param save - Save supplying airport records.
 * @param route - Route to describe.
 * @returns Compact endpoint text.
 */
function describeRouteEndpoints(save: SaveGame, route: Route): string {
  const origin = save.airports.find((airport) => airport.id === route.originAirportId);
  const destination = save.airports.find((airport) => airport.id === route.destinationAirportId);
  const originCode = origin ? origin.iata || origin.icao : route.originAirportId;
  const destinationCode = destination
    ? destination.iata || destination.icao
    : route.destinationAirportId;
  return `${originCode} → ${destinationCode}`;
}

interface RouteDetailsProps {
  save: SaveGame;
  routeId: string;
  store: GameStore;
}

/**
 * Renders route economics, schedule status, and the minimal first-schedule action.
 *
 * @param props - Save, route ID, and store API.
 * @returns Route drawer contents.
 */
function RouteDetails({ save, routeId, store }: RouteDetailsProps) {
  const [departureTime, setDepartureTime] = useState("08:00");
  const [turnTime, setTurnTime] = useState("35");
  const [busy, setBusy] = useState(false);
  const route = save.routes.find((candidate) => candidate.id === routeId);
  if (!route) {
    return <p className="empty-copy">This route is not part of the current save.</p>;
  }
  const origin = save.airports.find((airport) => airport.id === route.originAirportId);
  const destination = save.airports.find((airport) => airport.id === route.destinationAirportId);
  const originCode = origin ? origin.iata || origin.icao : route.originAirportId;
  const destinationCode = destination
    ? destination.iata || destination.icao
    : route.destinationAirportId;
  const schedules = save.schedules.filter((schedule) =>
    schedule.flights.some((flight) => flight.routeId === route.id)
  );

  const handleSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      await store.buildFirstSchedule(route.id, departureTime, Number(turnTime));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="drawer-body">
      <div className="drawer-title-row">
        <span className="drawer-code">
          {originCode}
          <span aria-hidden="true"> → </span>
          {destinationCode}
        </span>
        <div>
          <h2>{describeRouteEndpoints(save, route)}</h2>
          <p className="drawer-subtitle">
            {origin?.name ?? route.originAirportId} to{" "}
            {destination?.name ?? route.destinationAirportId}
          </p>
        </div>
      </div>
      <div className="badge-row">
        <span className="tag tag--accent">{route.routeType}</span>
        <span className="tag">{route.status}</span>
      </div>

      <DataGrid
        rows={[
          { label: "Distance", value: `${route.distanceNm} nm` },
          { label: "Current fare", value: formatMoney(route.fare) },
          {
            label: "Local passenger interest",
            value: `${route.marketPlaceholder.localPassengerInterest} / 100`
          },
          {
            label: "Business travel share",
            value: `${route.marketPlaceholder.businessTravelShare ?? 0} / 100`
          },
          {
            label: "Leisure travel share",
            value: `${route.marketPlaceholder.leisureTravelShare ?? 0} / 100`
          },
          {
            label: "Demand confidence",
            value: `${route.marketPlaceholder.demandConfidence} / 100`
          },
          { label: "Market source", value: route.marketPlaceholder.marketSource },
          { label: "Weekly round trips", value: String(route.frequencySummary.weeklyRoundTrips) },
          {
            label: "Target daily frequency",
            value: String(route.frequencySummary.targetDailyFrequency)
          },
          { label: "Created", value: formatDate(route.createdAt) }
        ]}
      />
      {route.marketPlaceholder.notes ? (
        <p className="drawer-note">{route.marketPlaceholder.notes}</p>
      ) : null}

      <section className="drawer-section" aria-label="Route schedule">
        <h3>Schedule</h3>
        {schedules.length > 0 ? (
          <div className="schedule-summary-list">
            {schedules.map((schedule) => (
              <div key={schedule.id} className="schedule-summary">
                <div className="badge-row">
                  <span className="tag tag--ok">{schedule.status}</span>
                  <span className="schedule-summary__id">{schedule.id}</span>
                </div>
                <ul className="plain-list">
                  {schedule.flights.map((flight) => (
                    <li key={flight.id}>
                      {flight.departureTimeLocal}
                      {flight.arrivalTimeLocal ? `–${flight.arrivalTimeLocal}` : ""} ·{" "}
                      {flight.originAirportId.replace("airport:", "").toUpperCase()} →{" "}
                      {flight.destinationAirportId.replace("airport:", "").toUpperCase()} ·{" "}
                      {flight.status}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <form className="schedule-form" onSubmit={(event) => void handleSchedule(event)}>
            <p className="drawer-action__copy">
              Build the simplified Act 1 daily round trip with your first aircraft. Game-core
              validates turn time, route endpoints, and aircraft suitability.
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
            <button
              className="primary-button primary-button--compact"
              type="submit"
              disabled={busy}
            >
              {busy ? "Building schedule…" : "Build daily round trip"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

interface AircraftDetailsProps {
  save: SaveGame;
  aircraftId: string;
}

/**
 * Renders one aircraft's real ledger and readiness state.
 *
 * @param props - Save and aircraft instance ID.
 * @returns Aircraft drawer contents.
 */
function AircraftDetails({ save, aircraftId }: AircraftDetailsProps) {
  const aircraft = save.aircraft.find((candidate) => candidate.id === aircraftId);
  if (!aircraft) {
    return <p className="empty-copy">This aircraft is not part of the current fleet.</p>;
  }
  const aircraftType = save.aircraftTypes.find(
    (candidate) => candidate.id === aircraft.aircraftTypeId
  );
  const manufacturer = aircraftType
    ? save.aircraftManufacturers.find((candidate) => candidate.id === aircraftType.manufacturerId)
    : undefined;
  const schedule = save.schedules.find((candidate) => candidate.id === aircraft.assignedScheduleId);
  const base = save.airports.find((candidate) => candidate.id === aircraft.assignedBase);
  const livery = resolveLivery(save.airline.livery);

  return (
    <div className="drawer-body">
      <div className="aircraft-portrait">
        <span
          className="aircraft-portrait__mark"
          style={{ backgroundColor: livery.color, color: livery.ink }}
        >
          <TailEmblem emblemId={livery.emblemId} size={20} />
        </span>
        <AircraftArt
          aircraftTypeId={aircraft.aircraftTypeId}
          variant="side"
          livery={save.airline.livery}
          className="aircraft-portrait__art"
          title={`${save.airline.name} ${aircraftType?.name ?? "aircraft"} side profile`}
        />
      </div>
      <div className="drawer-title-row">
        <span className="drawer-code">{aircraft.registration}</span>
        <div>
          <h2>{aircraftType?.name ?? aircraft.aircraftTypeId}</h2>
          <p className="drawer-subtitle">
            {manufacturer?.name ?? "Unknown manufacturer"} · {aircraftType?.modelCode ?? "—"}
          </p>
        </div>
      </div>
      <div className="badge-row">
        <span
          className={`tag${isAircraftMaintenanceBlocked(aircraft.maintenanceStatus) ? " tag--danger" : " tag--ok"}`}
        >
          {formatMaintenanceStatus(aircraft.maintenanceStatus)}
        </span>
        <span className="tag">{aircraft.ownership.acquisitionType}</span>
      </div>

      <ConditionBar aircraft={aircraft} />

      {aircraftType ? (
        <ReadinessPanel aircraft={aircraft} aircraftType={aircraftType} />
      ) : (
        <p className="empty-copy">
          Aircraft type record is missing; readiness cannot be evaluated.
        </p>
      )}

      <DataGrid
        rows={[
          { label: "Registration", value: aircraft.registration },
          { label: "Aircraft type", value: aircraftType?.name ?? aircraft.aircraftTypeId },
          { label: "Manufacturer", value: manufacturer?.name ?? "—" },
          { label: "Category", value: aircraftType?.category ?? "—" },
          { label: "Capacity", value: aircraftType ? `${aircraftType.capacity} seats` : "—" },
          { label: "Range", value: aircraftType ? `${aircraftType.rangeNm} nm` : "—" },
          {
            label: "Cruise speed",
            value: aircraftType ? `${aircraftType.cruiseSpeedKtas} ktas` : "—"
          },
          { label: "Condition", value: `${aircraft.condition} / 100` },
          { label: "Cabin condition", value: `${aircraft.cabinCondition} / 100` },
          { label: "Age", value: `${aircraft.ageYears} years` },
          { label: "Flight hours", value: aircraft.flightHours.toFixed(1) },
          { label: "Cycles", value: String(aircraft.cycles) },
          { label: "Monthly payment", value: formatMoney(aircraft.monthlyPayment) },
          { label: "Residual value", value: formatMoney(aircraft.residualValue) },
          {
            label: "Ownership",
            value: `${aircraft.ownership.acquisitionType} · ${aircraft.ownership.legalOwner}`
          },
          {
            label: "Assigned base",
            value: base ? `${base.iata || base.icao} · ${base.name}` : aircraft.assignedBase
          },
          {
            label: "Assigned schedule",
            value: schedule
              ? `${schedule.id} · ${schedule.status} · ${schedule.flights.length} flights`
              : "Unassigned"
          }
        ]}
      />
      <p className="drawer-note">
        Maintenance actions and fleet market trading are not available in this shell. Opening this
        drawer records aircraft condition review against active objectives.
      </p>
    </div>
  );
}

/**
 * Displays aircraft condition and cabin condition as real 0-100 progress bars.
 *
 * @param props - Aircraft instance.
 * @returns Condition bars.
 */
function ConditionBar({ aircraft }: { aircraft: AircraftInstance }) {
  return (
    <div className="condition-block">
      <div className="requirement">
        <div className="requirement__header">
          <span>Airframe condition</span>
          <span className="requirement__count">{aircraft.condition} / 100</span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Airframe condition"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={aircraft.condition}
        >
          <span className="progress-track__fill" style={{ width: `${aircraft.condition}%` }} />
        </div>
      </div>
      <div className="requirement">
        <div className="requirement__header">
          <span>Cabin condition</span>
          <span className="requirement__count">{aircraft.cabinCondition} / 100</span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Cabin condition"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={aircraft.cabinCondition}
        >
          <span className="progress-track__fill" style={{ width: `${aircraft.cabinCondition}%` }} />
        </div>
      </div>
    </div>
  );
}

/**
 * Displays operational readiness and effective reliability computed by game-core.
 *
 * @param props - Aircraft and aircraft type records.
 * @returns Readiness summary.
 */
function ReadinessPanel({
  aircraft,
  aircraftType
}: {
  aircraft: AircraftInstance;
  aircraftType: AircraftType;
}) {
  const readiness = evaluateAircraftReadiness(aircraft, aircraftType);
  const effectiveReliability = calculateAircraftEffectiveReliability(aircraft, aircraftType);
  return (
    <div className="readiness-block">
      <DataGrid
        rows={[
          { label: "Effective reliability", value: formatPercent(effectiveReliability) },
          { label: "Readiness", value: readiness.status },
          {
            label: "Mechanical cancellation risk",
            value: `${(readiness.cancellationRisk * 100).toFixed(1)}% per flight`
          }
        ]}
      />
      {readiness.reason ? <p className="drawer-warning">{readiness.reason}</p> : null}
    </div>
  );
}
