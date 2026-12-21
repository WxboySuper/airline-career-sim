import { useState, type FormEvent } from "react";

import {
  aircraftTypes,
  difficultyPresets,
  sampleSimulationPaces,
  starterAirports
} from "@airline-career-sim/game-data";
import {
  aircraftTypeIdSchema,
  aircraftTypeSchema,
  simulationPaceSchema,
  type AircraftType,
  type AircraftTypeId,
  type AirportId,
  type Difficulty,
  type SimulationPace
} from "@airline-career-sim/shared";

import { formatDate, formatMoney, formatPaceDetails } from "../game/format";
import type { GameStore, GameStoreState } from "../game/store";

/** Props for the start screen. */
export interface StartScreenProps {
  store: GameStore;
  state: GameStoreState;
}

const STARTER_PACE_OPTIONS: SimulationPace[] = sampleSimulationPaces
  .filter((pace) => pace.catchUpEnabled)
  .map((pace) => simulationPaceSchema.parse(pace));
const STARTER_AIRPORTS = starterAirports.filter(
  (airport) => airport.flags.startingAirportEligible
);
const STARTER_AIRCRAFT_OPTIONS: AircraftType[] = aircraftTypes
  .filter((aircraftType) => aircraftType.starterAircraft)
  .map((aircraftType) => aircraftTypeSchema.parse(aircraftType));

const findDefaultAirportId = (): AirportId => {
  const first = STARTER_AIRPORTS[0];
  if (!first) throw new Error("No starter airports are configured in game-data.");
  return first.id;
};

const findDefaultAircraftId = (): AircraftTypeId => {
  const first = STARTER_AIRCRAFT_OPTIONS[0];
  if (!first) throw new Error("No starter aircraft are configured in game-data.");
  return aircraftTypeIdSchema.parse(first.id);
};

const findDefaultPaceId = (): SimulationPace["id"] => {
  const standard = STARTER_PACE_OPTIONS.find((pace) => pace.id === "standard");
  return standard?.id ?? STARTER_PACE_OPTIONS[0]?.id ?? "standard";
};

const DEFAULT_AIRPORT_ID = findDefaultAirportId();
const DEFAULT_AIRCRAFT_TYPE_ID = findDefaultAircraftId();
const DEFAULT_PACE_ID = findDefaultPaceId();

/**
 * Start screen with new-career setup and the saved-career list from IndexedDB.
 *
 * @param props - Store API and current snapshot.
 * @returns Full-screen start screen.
 */
export function StartScreen({ store, state }: StartScreenProps) {
  const [airlineName, setAirlineName] = useState("Cedar Valley Air");
  const [founderName, setFounderName] = useState("Jordan Vale");
  const [starterAirportId, setStarterAirportId] = useState<AirportId>(DEFAULT_AIRPORT_ID);
  const [starterAircraftTypeId, setStarterAircraftTypeId] =
    useState<AircraftTypeId>(DEFAULT_AIRCRAFT_TYPE_ID);
  const [simulationPaceId, setSimulationPaceId] =
    useState<SimulationPace["id"]>(DEFAULT_PACE_ID);
  const [difficulty, setDifficulty] = useState<Difficulty>("standard");
  const [creating, setCreating] = useState(false);
  const [continuingId, setContinuingId] = useState<string | null>(null);
  const selectedPace = STARTER_PACE_OPTIONS.find((pace) => pace.id === simulationPaceId);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    try {
      await store.createCareer({
        airlineName,
        founderName,
        starterAirportId,
        starterAircraftTypeId,
        simulationPaceId,
        difficulty
      });
    } finally {
      setCreating(false);
    }
  };

  const handleContinue = async (saveId: (typeof state.saves)[number]["id"]) => {
    setContinuingId(saveId);
    try {
      await store.continueCareer(saveId);
    } finally {
      setContinuingId(null);
    }
  };

  return (
    <main className="start-screen">
      <div className="start-screen__glow" aria-hidden="true" />
      <header className="start-screen__header">
        <p className="eyebrow">Independent Air Service · Operations Simulator</p>
        <h1>Airline Career Simulator</h1>
        <p className="start-screen__lede">
          One aircraft. One home base. Build a founder operation that can survive the clock.
        </p>
      </header>
      <div className="start-layout">
        <section className="panel start-panel" aria-labelledby="new-career-heading">
          <div className="panel__heading">
            <span className="panel__index">01</span>
            <div>
              <p className="eyebrow">Founder setup</p>
              <h2 id="new-career-heading">New Career</h2>
            </div>
          </div>
          <form className="career-form" onSubmit={(event) => void handleCreate(event)}>
            <div className="form-grid">
              <label className="field">
                <span className="field__label">Airline name</span>
                <input
                  className="field__input"
                  name="airlineName"
                  value={airlineName}
                  onChange={(event) => setAirlineName(event.target.value)}
                  maxLength={48}
                  required
                />
              </label>
              <label className="field">
                <span className="field__label">Founder name</span>
                <input
                  className="field__input"
                  name="founderName"
                  value={founderName}
                  onChange={(event) => setFounderName(event.target.value)}
                  maxLength={48}
                  required
                />
              </label>
            </div>

            <label className="field">
              <span className="field__label">Home airport</span>
              <select
                className="field__input"
                name="starterAirportId"
                value={starterAirportId}
                onChange={(event) => setStarterAirportId(event.target.value as AirportId)}
              >
                {STARTER_AIRPORTS.map((airport) => (
                  <option key={airport.id} value={airport.id}>
                    {airport.icao} · {airport.name} — {airport.city}, {airport.state}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="option-group">
              <legend className="field__label">Starter aircraft</legend>
              <div className="option-stack">
                {STARTER_AIRCRAFT_OPTIONS.map((aircraftType) => (
                  <AircraftChoice
                    key={aircraftType.id}
                    aircraftType={aircraftType}
                    checked={starterAircraftTypeId === aircraftType.id}
                    onSelect={() =>
                      setStarterAircraftTypeId(aircraftTypeIdSchema.parse(aircraftType.id))
                    }
                  />
                ))}
              </div>
            </fieldset>

            <div className="form-grid">
              <label className="field">
                <span className="field__label">Simulation pace</span>
                <select
                  className="field__input"
                  name="simulationPaceId"
                  value={simulationPaceId}
                  onChange={(event) =>
                    setSimulationPaceId(event.target.value as SimulationPace["id"])
                  }
                >
                  {STARTER_PACE_OPTIONS.map((pace) => (
                    <option key={pace.id} value={pace.id}>
                      {pace.displayName} — {pace.realMinutesPerGameDay} real min / game day
                    </option>
                  ))}
                </select>
                <span className="field__hint">
                  Pace is fixed for this save. You may pause and resume, never change speed.
                </span>
              </label>
              <label className="field">
                <span className="field__label">Difficulty</span>
                <select
                  className="field__input"
                  name="difficulty"
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value as Difficulty)}
                >
                  {difficultyPresets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.displayName} — {formatMoney(preset.startingCash)} starting cash
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button className="primary-button" type="submit" disabled={creating}>
              {creating ? "Founding airline…" : "Found the Airline"}
            </button>
          </form>
        </section>

        <section className="panel saves-panel" aria-labelledby="continue-career-heading">
          <div className="panel__heading">
            <span className="panel__index">02</span>
            <div>
              <p className="eyebrow">Local browser saves</p>
              <h2 id="continue-career-heading">Continue Career</h2>
            </div>
          </div>
          {state.saves.length === 0 ? (
            <p className="empty-copy">
              No saved careers yet. Found a new airline and it will appear here through IndexedDB.
            </p>
          ) : (
            <ul className="saves-list">
              {state.saves.map((save) => (
                <li key={save.id} className="saves-list__item">
                  <div>
                    <p className="saves-list__name">{save.name}</p>
                    <p className="saves-list__meta">
                      Founded {formatDate(save.createdAt)} · Revision {save.revision}
                    </p>
                  </div>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => void handleContinue(save.id)}
                    disabled={continuingId !== null}
                  >
                    {continuingId === save.id ? "Loading…" : "Continue"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="saves-panel__footer">
            {selectedPace ? <p>Selected pace: {formatPaceDetails(selectedPace)}</p> : null}
            <p>Times shown are UTC, matching the shared simulation clock.</p>
          </div>
        </section>
      </div>
    </main>
  );
}

interface AircraftChoiceProps {
  aircraftType: AircraftType;
  checked: boolean;
  onSelect: () => void;
}

/**
 * Selectable starter aircraft summary inside the new-career form.
 *
 * @param props - Aircraft type and selection state.
 * @returns Radio-style aircraft option.
 */
function AircraftChoice({ aircraftType, checked, onSelect }: AircraftChoiceProps) {
  return (
    <label className={`choice-row${checked ? " choice-row--selected" : ""}`}>
      <input
        type="radio"
        name="starterAircraftTypeId"
        value={aircraftType.id}
        checked={checked}
        onChange={onSelect}
      />
      <span className="choice-row__body">
        <span className="choice-row__title">{aircraftType.name}</span>
        <span className="choice-row__specs">
          {aircraftType.capacity} seats · {aircraftType.rangeNm} nm · reliability{" "}
          {aircraftType.reliabilityRating} · {formatMoney(aircraftType.purchasePrice)} value
        </span>
        <span className="choice-row__notes">{aircraftType.notes}</span>
      </span>
    </label>
  );
}
