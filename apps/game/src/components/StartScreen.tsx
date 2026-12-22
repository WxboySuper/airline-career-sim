import { useMemo, useState, type CSSProperties, type FormEvent } from "react";

import {
  aircraftTypes,
  difficultyPresets,
  pickAirlineName,
  sampleSimulationPaces,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import {
  aircraftTypeIdSchema,
  aircraftTypeSchema,
  simulationPaceSchema,
  type AircraftType,
  type AircraftTypeId,
  type AirportId,
  type Difficulty,
  type LiveryColorId,
  type SimulationPace,
  type TailEmblemId
} from "@airline-career-sim/shared";

import { TailEmblem } from "../art/TailEmblem";
import { formatDate, formatMoney } from "../game/format";
import type { GameStore, GameStoreState } from "../game/store";
import { LIVERY_COLOR_PRESETS, TAIL_EMBLEM_PRESETS, resolveLivery } from "../identity/livery";
import { OpsMap } from "../map/OpsMap";
import type { MapAirport, MapRoute } from "../map/types";
import { desktopQuit } from "../platform/desktop";
import { UpdateNotice } from "./UpdateNotice";
import { searchStarterAirports } from "./starterAirportSearch";

/** Props for the start screen. */
export interface StartScreenProps {
  store: GameStore;
  state: GameStoreState;
}

const STARTER_PACE_OPTIONS: SimulationPace[] = sampleSimulationPaces
  .filter((pace) => pace.catchUpEnabled)
  .map((pace) => simulationPaceSchema.parse(pace));
const STARTER_AIRPORTS = startingAirportChoices;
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

const STEPS = [
  "Name your airline",
  "Where do you start?",
  "Pick your first aircraft",
  "Paint it",
  "Set the rules"
] as const;
const LAST_STEP = STEPS.length - 1;
const BASE_STEP = 1;

const BACKDROP_AIRPORTS: MapAirport[] = STARTER_AIRPORTS.map((airport) => ({
  ...airport,
  unlocked: true
}));
/**
 * The title map draws no route lines. With every starting airport in view, one line per airport would
 * cover the map and slow it down.
 */
const BACKDROP_ROUTES: MapRoute[] = [];

/**
 * Title screen over the live map: a short menu, a load list, and founding one question per screen.
 *
 * @param props - Store API and current snapshot.
 * @returns Full-screen start screen.
 */
export function StartScreen({ store, state }: StartScreenProps) {
  const [airlineName, setAirlineName] = useState("");
  const [founderName, setFounderName] = useState("");
  const [callsign, setCallsign] = useState("");
  const [starterAirportId, setStarterAirportId] = useState<AirportId>(DEFAULT_AIRPORT_ID);
  const [airportQuery, setAirportQuery] = useState("");
  const airportResults = useMemo(
    () => searchStarterAirports(STARTER_AIRPORTS, airportQuery, { selectedId: starterAirportId }),
    [airportQuery, starterAirportId]
  );
  const [starterAircraftTypeId, setStarterAircraftTypeId] =
    useState<AircraftTypeId>(DEFAULT_AIRCRAFT_TYPE_ID);
  const [simulationPaceId, setSimulationPaceId] = useState<SimulationPace["id"]>(DEFAULT_PACE_ID);
  const [difficulty, setDifficulty] = useState<Difficulty>("standard");
  const [liveryColorId, setLiveryColorId] = useState<LiveryColorId>("cobalt");
  const [tailEmblemId, setTailEmblemId] = useState<TailEmblemId>("north-star");
  const [creating, setCreating] = useState(false);
  const [continuingId, setContinuingId] = useState<string | null>(null);
  const [view, setView] = useState<"title" | "load" | "found">("title");
  const [step, setStep] = useState(0);
  const [updating, setUpdating] = useState(false);
  const named = airlineName.trim() !== "" && founderName.trim() !== "";

  const livery = { colorId: liveryColorId, emblemId: tailEmblemId };
  const resolvedLivery = resolveLivery(livery);
  const savesByRecent = [...state.saves].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const latestSave = savesByRecent[0];
  const quit = desktopQuit();
  const screenStyle = {
    "--airline": resolvedLivery.color,
    "--airline-ink": resolvedLivery.ink
  } as CSSProperties;

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step < LAST_STEP) {
      if (named) setStep(step + 1);
      return;
    }
    setCreating(true);
    try {
      await store.createCareer({
        airlineName,
        founderName,
        callsign,
        starterAirportId,
        starterAircraftTypeId,
        simulationPaceId,
        difficulty,
        livery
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

  const scrim =
    view !== "found" ? "" : step === BASE_STEP ? " title-scrim--base" : " title-scrim--step";

  return (
    <main className="start-screen" style={screenStyle}>
      <div className="title-map" aria-hidden="true" inert>
        <OpsMap
          airports={BACKDROP_AIRPORTS}
          routes={BACKDROP_ROUTES}
          homeAirportId={starterAirportId}
          selectedAirportId={starterAirportId}
          livery={livery}
        />
      </div>
      <div className={`title-scrim${scrim}`} />
      <div className="title-screen">
        {view === "title" ? <h1>Airline Career Simulator</h1> : null}

        <nav className="title-menu" aria-label="Main menu" hidden={view !== "title"}>
          {latestSave ? (
            <button
              type="button"
              onClick={() => void handleContinue(latestSave.id)}
              disabled={updating || continuingId !== null}
            >
              Continue
            </button>
          ) : null}
          <button type="button" onClick={() => setView("found")} disabled={updating}>
            New Career
          </button>
          {latestSave ? (
            <button type="button" onClick={() => setView("load")} disabled={updating}>
              Load game
            </button>
          ) : null}
          {quit ? (
            <button type="button" onClick={quit} disabled={updating}>
              Quit
            </button>
          ) : null}
        </nav>
        {latestSave && view === "title" ? (
          <p className="title-save">
            {latestSave.name} · last played {formatDate(latestSave.updatedAt)}
          </p>
        ) : null}

        <UpdateNotice
          hidden={view !== "title"}
          disabled={continuingId !== null}
          onInstalling={setUpdating}
        />

        <section hidden={view !== "load"} aria-labelledby="continue-career-heading">
          <h2 id="continue-career-heading">Continue Career</h2>
          <div className="load-list">
            {savesByRecent.map((save) => (
              <button
                key={save.id}
                type="button"
                onClick={() => void handleContinue(save.id)}
                disabled={continuingId !== null}
              >
                <span>{save.name}</span>
                <small>last played {formatDate(save.updatedAt)}</small>
              </button>
            ))}
          </div>
          <button type="button" className="secondary-button" onClick={() => setView("title")}>
            Back
          </button>
        </section>

        <form
          className="career-form"
          hidden={view !== "found"}
          onSubmit={(event) => void handleCreate(event)}
        >
          <p className="step-count">
            {step + 1} of {STEPS.length}
          </p>
          <h2>{STEPS[step]}</h2>

          <div className="step" hidden={step !== 0}>
            <button
              type="button"
              className="secondary-button generate-button"
              onClick={() => {
                const suggestion = pickAirlineName(callsign);
                setAirlineName(suggestion.airlineName);
                setCallsign(suggestion.callsign.toUpperCase());
              }}
            >
              Auto-generate name and call sign
            </button>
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
              <div className="field callsign-field">
                <label className="field__label" htmlFor="callsign">
                  Call sign
                </label>
                <input
                  id="callsign"
                  className="field__input"
                  name="callsign"
                  value={callsign}
                  onChange={(event) => setCallsign(event.target.value)}
                  maxLength={24}
                />
                <span className="field__hint">
                  What controllers call your flights. Blank uses your airline name.
                </span>
              </div>
            </div>
          </div>

          <fieldset className="option-group step" hidden={step !== 1}>
            <legend className="sr-only">Home airport</legend>
            <label className="field">
              <span className="field__label">Search airports</span>
              <input
                className="field__input"
                type="search"
                name="airportSearch"
                value={airportQuery}
                placeholder="Code, city, airport name or state"
                autoComplete="off"
                aria-controls="starter-airport-list"
                aria-describedby="starter-airport-count"
                onChange={(event) => setAirportQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
              />
            </label>
            <p className="field__hint" id="starter-airport-count" aria-live="polite">
              {airportResults.total === 0
                ? "No starting airports match."
                : `Showing ${airportResults.shown.length} of ${airportResults.total} starting airports.`}
            </p>
            <div className="option-stack option-stack--scroll" id="starter-airport-list">
              {airportResults.shown.map((airport) => (
                <label
                  key={airport.id}
                  className={`choice-row${starterAirportId === airport.id ? " choice-row--selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="starterAirportId"
                    value={airport.id}
                    checked={starterAirportId === airport.id}
                    onChange={() => setStarterAirportId(airport.id)}
                  />
                  <span className="choice-row__body">
                    <span className="choice-row__title">
                      {airport.icao} · {airport.city}, {airport.state}
                    </span>
                    <span className="choice-row__specs">{airport.name}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="step" hidden={step !== 2}>
            <fieldset className="option-group">
              <legend className="sr-only">Starter aircraft</legend>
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
          </div>

          <div className="step" hidden={step !== 3}>
            <div className="tail-badge">
              <span
                className="tail-badge__mark"
                role="img"
                aria-label={`${resolvedLivery.colorName} livery with the ${resolvedLivery.emblemName} tail mark`}
              >
                <TailEmblem emblemId={tailEmblemId} size={72} />
              </span>
              <span>{airlineName}</span>
            </div>
            <div className="identity-grid">
              <fieldset className="option-group">
                <legend className="field__label">Livery color</legend>
                <div className="swatch-grid">
                  {LIVERY_COLOR_PRESETS.map((preset) => (
                    <label
                      key={preset.id}
                      className={`swatch-option${liveryColorId === preset.id ? " swatch-option--selected" : ""}`}
                      title={preset.description}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="liveryColorId"
                        value={preset.id}
                        checked={liveryColorId === preset.id}
                        onChange={() => setLiveryColorId(preset.id)}
                      />
                      <span
                        className="swatch-option__chip"
                        style={{ backgroundColor: preset.color }}
                        aria-hidden="true"
                      />
                      <span className="swatch-option__name">{preset.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="option-group">
                <legend className="field__label">Tail emblem</legend>
                <div className="emblem-grid">
                  {TAIL_EMBLEM_PRESETS.map((preset) => (
                    <label
                      key={preset.id}
                      className={`emblem-option${tailEmblemId === preset.id ? " emblem-option--selected" : ""}`}
                      title={preset.description}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="tailEmblemId"
                        value={preset.id}
                        checked={tailEmblemId === preset.id}
                        onChange={() => setTailEmblemId(preset.id)}
                      />
                      <TailEmblem emblemId={preset.id} size={20} />
                      <span className="emblem-option__name">{preset.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>

          <div className="step" hidden={step !== 4}>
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
                      {pace.displayName}: {pace.realMinutesPerGameDay} minutes per day
                    </option>
                  ))}
                </select>
                <span className="field__hint">Can't be changed later.</span>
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
                      {preset.displayName}: {formatMoney(preset.startingCash)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <footer className="step-foot">
            <button
              type="button"
              className="secondary-button"
              onClick={() => (step === 0 ? setView("title") : setStep(step - 1))}
            >
              Back
            </button>
            <button className="primary-button" type="submit" disabled={creating || !named}>
              {step < LAST_STEP ? "Next" : creating ? "Founding airline…" : "Found the Airline"}
            </button>
          </footer>
        </form>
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
