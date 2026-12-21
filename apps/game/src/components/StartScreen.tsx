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

/**
 * Start screen with new-career setup, livery selection, and the saved-career list.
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
      <header className="start-screen__header">
        <span
          className="start-screen__mark"
          style={{ backgroundColor: resolvedLivery.color, color: resolvedLivery.ink }}
        >
          <TailEmblem emblemId={resolvedLivery.emblemId} size={26} />
        </span>
        <div>
          <h1>Airline Career Simulator</h1>
          <p className="start-screen__lede">
            Found a small air service, choose its colors, and grow it route by route.
          </p>
        </div>
      </header>
      <div className="start-layout">
        <section className="start-panel" aria-labelledby="new-career-heading">
          <h2 id="new-career-heading">New Career</h2>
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
                    {airport.icao}, {airport.name} ({airport.city}, {airport.state})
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
                    livery={livery}
                    checked={starterAircraftTypeId === aircraftType.id}
                    onSelect={() =>
                      setStarterAircraftTypeId(aircraftTypeIdSchema.parse(aircraftType.id))
                    }
                  />
                ))}
              </div>
            </fieldset>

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

            <button className="primary-button" type="submit" disabled={creating}>
              {creating ? "Founding airline…" : "Found the Airline"}
            </button>
          </form>
        </section>

        <aside className="start-side">
          <section className="start-preview" aria-label="Airline identity preview">
            <div
              className="start-preview__brand"
              style={{ backgroundColor: resolvedLivery.color, color: resolvedLivery.ink }}
            >
              <TailEmblem emblemId={resolvedLivery.emblemId} size={28} />
              <div className="start-preview__brand-copy">
                <span className="start-preview__code">
                  {deriveAirlineCode(airlineName || "Your airline")}
                </span>
                <span className="start-preview__name">{airlineName.trim() || "Your airline"}</span>
              </div>
            </div>
            <div className="start-preview__art">
              {previewAircraft ? (
                <AircraftArt
                  aircraftTypeId={previewAircraft.id}
                  variant="side"
                  livery={livery}
                  className="start-preview__aircraft"
                  title={`${previewAircraft.name} side profile`}
                />
              ) : null}
            </div>
            <p className="start-preview__caption">
              {previewAircraft?.name ?? "Starter aircraft"} · {resolvedLivery.colorName} livery ·{" "}
              {resolvedLivery.emblemName} tail mark
            </p>
          </section>

          <section className="saves-panel" aria-labelledby="continue-career-heading">
            <h2 id="continue-career-heading">Continue Career</h2>
            {state.saves.length === 0 ? (
              <p className="empty-copy">No saved careers.</p>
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
          </section>
        </aside>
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
