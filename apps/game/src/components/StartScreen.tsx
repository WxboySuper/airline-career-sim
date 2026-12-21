import { useState, type CSSProperties, type FormEvent } from "react";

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
  type LiveryColorId,
  type SimulationPace,
  type TailEmblemId
} from "@airline-career-sim/shared";

import { AircraftArt } from "../art/AircraftArt";
import { TailEmblem } from "../art/TailEmblem";
import { deriveAirlineCode } from "../game/actions";
import { formatDate, formatMoney } from "../game/format";
import type { GameStore, GameStoreState } from "../game/store";
import { LIVERY_COLOR_PRESETS, TAIL_EMBLEM_PRESETS, resolveLivery } from "../identity/livery";

/** Props for the start screen. */
export interface StartScreenProps {
  store: GameStore;
  state: GameStoreState;
}

const STARTER_PACE_OPTIONS: SimulationPace[] = sampleSimulationPaces
  .filter((pace) => pace.catchUpEnabled)
  .map((pace) => simulationPaceSchema.parse(pace));
const STARTER_AIRPORTS = starterAirports.filter((airport) => airport.flags.startingAirportEligible);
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

const STEPS = ["Airline", "Base", "Aircraft", "Paint", "Rules"] as const;
const LAST_STEP = STEPS.length - 1;

/**
 * Start screen laid out as an airport departures board: saves are flights, and founding a new
 * airline asks one thing per screen.
 *
 * @param props - Store API and current snapshot.
 * @returns Full-screen start screen.
 */
export function StartScreen({ store, state }: StartScreenProps) {
  const [airlineName, setAirlineName] = useState("");
  const [founderName, setFounderName] = useState("");
  const [starterAirportId, setStarterAirportId] = useState<AirportId>(DEFAULT_AIRPORT_ID);
  const [starterAircraftTypeId, setStarterAircraftTypeId] =
    useState<AircraftTypeId>(DEFAULT_AIRCRAFT_TYPE_ID);
  const [simulationPaceId, setSimulationPaceId] = useState<SimulationPace["id"]>(DEFAULT_PACE_ID);
  const [difficulty, setDifficulty] = useState<Difficulty>("standard");
  const [liveryColorId, setLiveryColorId] = useState<LiveryColorId>("cobalt");
  const [tailEmblemId, setTailEmblemId] = useState<TailEmblemId>("north-star");
  const [creating, setCreating] = useState(false);
  const [continuingId, setContinuingId] = useState<string | null>(null);
  const [founding, setFounding] = useState(false);
  const [step, setStep] = useState(0);
  const named = airlineName.trim() !== "" && founderName.trim() !== "";

  const livery = { colorId: liveryColorId, emblemId: tailEmblemId };
  const resolvedLivery = resolveLivery(livery);
  const previewAircraft =
    STARTER_AIRCRAFT_OPTIONS.find((option) => option.id === starterAircraftTypeId) ??
    STARTER_AIRCRAFT_OPTIONS[0];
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

  return (
    <main className="start-screen" style={screenStyle}>
      <div className="board">
        <header className="board__head">
          <h1>{founding ? "Found an airline" : "Departures"}</h1>
          <span className="board__brand">Airline Career Simulator</span>
        </header>

        <section hidden={founding} aria-labelledby="continue-career-heading">
          <h2 id="continue-career-heading" className="sr-only">
            Continue Career
          </h2>
          <div className="board__row board__row--head" aria-hidden="true">
            <span>Flight</span>
            <span>Airline</span>
            <span>Founded</span>
            <span>Status</span>
          </div>
          {state.saves.map((save) => (
            <button
              key={save.id}
              type="button"
              className="board__row"
              onClick={() => void handleContinue(save.id)}
              disabled={continuingId !== null}
            >
              <span>
                {deriveAirlineCode(save.name)} {String(save.revision).padStart(3, "0")}
              </span>
              <span>{save.name}</span>
              <span>{formatDate(save.createdAt)}</span>
              <span>{continuingId === save.id ? "Boarding" : "Continue"}</span>
            </button>
          ))}
          <button
            type="button"
            className="board__row board__row--new"
            onClick={() => setFounding(true)}
          >
            <span>NEW</span>
            <span>New Career</span>
            <span />
            <span>Open</span>
          </button>
        </section>

        <form
          className="career-form"
          hidden={!founding}
          onSubmit={(event) => void handleCreate(event)}
        >
          <ol className="board__steps">
            {STEPS.map((label, index) => (
              <li key={label} aria-current={index === step ? "step" : undefined}>
                {label}
              </li>
            ))}
          </ol>

          <div hidden={step !== 0}>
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
          </div>

          <fieldset className="option-group" hidden={step !== 1}>
            <legend className="sr-only">Home airport</legend>
            {STARTER_AIRPORTS.map((airport) => (
              <label
                key={airport.id}
                className={`board__row${starterAirportId === airport.id ? " board__row--picked" : ""}`}
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="starterAirportId"
                  value={airport.id}
                  checked={starterAirportId === airport.id}
                  onChange={() => setStarterAirportId(airport.id)}
                />
                <span>{airport.icao}</span>
                <span>{airport.name}</span>
                <span>
                  {airport.city}, {airport.state}
                </span>
                <span>{starterAirportId === airport.id ? "Base" : ""}</span>
              </label>
            ))}
          </fieldset>

          <div hidden={step !== 2}>
            <fieldset className="option-group">
              <legend className="field__label">Starter aircraft</legend>
              <div className="option-stack">
                {STARTER_AIRCRAFT_OPTIONS.map((aircraftType) => (
                  <AircraftChoice
                    key={aircraftType.id}
                    aircraftType={aircraftType}
                    livery={livery}
                    checked={starterAircraftTypeId === aircraftType.id}
                    onSelect={() =>
                      setStarterAircraftTypeId(aircraftTypeIdSchema.parse(aircraftType.id))
                    }
                  />
                ))}
              </div>
            </fieldset>
          </div>

          <div hidden={step !== 3}>
            {previewAircraft ? (
              <AircraftArt
                aircraftTypeId={previewAircraft.id}
                variant="side"
                livery={livery}
                className="start-preview__aircraft"
                title={`${previewAircraft.name} in ${resolvedLivery.colorName} with the ${resolvedLivery.emblemName} tail mark`}
              />
            ) : null}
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

          <div hidden={step !== 4}>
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

          <footer className="board__foot">
            <button
              type="button"
              className="secondary-button"
              onClick={() => (step === 0 ? setFounding(false) : setStep(step - 1))}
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
  livery: { colorId: LiveryColorId; emblemId: TailEmblemId };
  checked: boolean;
  onSelect: () => void;
}

/**
 * Selectable starter aircraft summary inside the new-career form.
 *
 * @param props - Aircraft type, current livery, and selection state.
 * @returns Radio-style aircraft option with tinted side profile art.
 */
function AircraftChoice({ aircraftType, livery, checked, onSelect }: AircraftChoiceProps) {
  return (
    <label className={`choice-row${checked ? " choice-row--selected" : ""}`}>
      <input
        type="radio"
        name="starterAircraftTypeId"
        value={aircraftType.id}
        checked={checked}
        onChange={onSelect}
      />
      <span className="choice-row__art" aria-hidden="true">
        <AircraftArt
          aircraftTypeId={aircraftType.id}
          variant="side"
          livery={livery}
          className="choice-row__aircraft"
        />
      </span>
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
