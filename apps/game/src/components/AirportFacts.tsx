import type { CuratedAirport } from "@airline-career-sim/shared";

import { formatRunwayClass } from "../game/format";

/** The three words an airport score reads as, from low to high. */
type ScaleWords = [string, string, string];

const PLAIN_SCALE: ScaleWords = ["Low", "Medium", "High"];
const SLOT_SCALE: ScaleWords = ["Open", "Busy", "Crowded"];

/**
 * Turns a 0 to 100 score into one of three words.
 *
 * @param score - Airport rating.
 * @param words - Words for the low, middle and high thirds.
 * @returns The matching word.
 */
export function describeScore(score: number, words: ScaleWords = PLAIN_SCALE): string {
  const [low, middle, high] = words;
  if (score < 34) return low;
  return score < 67 ? middle : high;
}

/**
 * The airport numbers a player decides with: demand, cost of operating there, and the market.
 *
 * @param props - Airport record from the save.
 * @returns Grouped meters and headline facts.
 */
export function AirportFacts({ airport }: { airport: CuratedAirport }) {
  return (
    <>
      <section className="drawer-section" aria-label="Passenger demand">
        <h3>Passenger demand</h3>
        <Meter label="Local" score={airport.localDemandRating} />
        <Meter label="Business" score={airport.businessDemandRating} />
        <Meter label="Leisure" score={airport.leisureDemandRating} />
      </section>

      <section className="drawer-section" aria-label="Operating here">
        <h3>Operating here</h3>
        <dl className="airport-tiles">
          <Tile label="Runway" value={formatRunwayClass(airport.runwayClass)} />
          <Tile label="Gates" value={String(airport.gateCapacity)} />
          <Tile label="Fees" value={describeScore(airport.feeLevel)} />
          <Tile label="Slots" value={describeScore(airport.slotPressure, SLOT_SCALE)} />
        </dl>
      </section>

      <section className="drawer-section" aria-label="Market">
        <h3>Market</h3>
        <Meter label="Profit potential" score={airport.commercialViability} />
        <Meter label="Hub potential" score={airport.hubPotential} />
        <Meter label="Partner airlines" score={airport.partnerPresence} />
        <Meter label="Competition" score={airport.competitorPresence} />
      </section>
    </>
  );
}

function Meter({ label, score }: { label: string; score: number }) {
  return (
    <div className="airport-meter">
      <span>{label}</span>
      <span
        className="airport-meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
      >
        <span className="airport-meter__fill" style={{ width: `${score}%` }} />
      </span>
      <span className="airport-meter__word">{describeScore(score)}</span>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
