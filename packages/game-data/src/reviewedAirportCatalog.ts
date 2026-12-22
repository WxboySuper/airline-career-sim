import type { AirportClass, CuratedAirport, RunwayClass } from "@airline-career-sim/shared";

import {
  type AirportRemoteness,
  type AppAirportRecord,
  type CuratedAirportScale,
  type CuratedRunwayClass,
  type TerrainContext,
  buildAirportPipelineFromValidated
} from "./airportPipeline";
import {
  generatedReviewedCuratedAirports,
  generatedReviewedRawAirports
} from "./generated/reviewedAirports";

/**
 * Gameplay fields the reviewed export does not carry, derived from the reviewed facts.
 *
 * The rules below are the whole derivation. Nothing is set per airport by hand. Scores run 0 to 100.
 * See docs/AirportsAndRoutes.md ("Derived gameplay fields") for the design rationale.
 */
export interface DerivedAirportFields {
  airportClass: AirportClass;
  runwayClass: RunwayClass;
  region: string;
  marketGroup: string;
  localDemandRating: number;
  businessDemandRating: number;
  leisureDemandRating: number;
  hubPotential: number;
  gateCapacity: number;
  slotPressure: number;
  feeLevel: number;
  commercialViability: number;
  partnerPresence: number;
  competitorPresence: number;
}

/** Airport class for each reviewed scale. A metro airport is the game's commercial class. */
const AIRPORT_CLASS_BY_SCALE: Record<CuratedAirportScale, AirportClass> = {
  airstrip: "airstrip",
  community: "community",
  regional: "regional",
  metro: "commercial",
  major: "major",
  global_gateway: "global-gateway"
};

/** Starting demand for each scale, before remoteness and service adjust it. */
const SCALE_BASE_SCORE: Record<CuratedAirportScale, number> = {
  airstrip: 10,
  community: 25,
  regional: 45,
  metro: 65,
  major: 80,
  global_gateway: 92
};

/** Passenger gates for each scale. Gates come from the scale alone. */
const GATES_BY_SCALE: Record<CuratedAirportScale, number> = {
  airstrip: 0,
  community: 1,
  regional: 3,
  metro: 8,
  major: 15,
  global_gateway: 30
};

/** Local demand change for each remoteness. Urban airports draw more people. */
const REMOTENESS_DEMAND_ADJUSTMENT: Record<AirportRemoteness, number> = {
  urban: 10,
  suburban: 5,
  small_city: 0,
  rural: -5,
  remote: -10,
  isolated: -15
};

/** Leisure demand bonus for terrain that draws travelers. Other terrain adds nothing. */
const LEISURE_TERRAIN_BONUS: Partial<Record<TerrainContext, number>> = {
  coastal: 10,
  island: 10,
  mountain: 5,
  desert: 5,
  urban: -5
};

/** Runway capability class for each curated runway class, as the save uses them. */
const RUNWAY_CAPABILITY_BY_CURATED_CLASS: Record<CuratedRunwayClass, RunwayClass> = {
  tiny: "short",
  small: "short",
  medium: "regional",
  large: "mainline",
  heavy: "heavy",
  unknown: "standard"
};

/** Fields a reviewed airport must carry before gameplay fields can be derived. */
const REQUIRED_REVIEWED_FIELDS = [
  "airportScale",
  "remoteness",
  "terrainContext",
  "runwayClass",
  "marketArea",
  "hasCommercialService",
  "hasInternationalService"
] as const;

/** Curated fields of a reviewed airport, with every required field present. */
type ReviewedCurated = AppAirportRecord["curated"] &
  Required<Pick<AppAirportRecord["curated"], (typeof REQUIRED_REVIEWED_FIELDS)[number]>>;

/**
 * Checks that a reviewed airport carries every field the derivation needs.
 *
 * @param curated - Curated fields from the pipeline.
 * @throws Error naming the missing fields. The pipeline should already have rejected such a record.
 */
function assertReviewedCurated(
  curated: AppAirportRecord["curated"]
): asserts curated is ReviewedCurated {
  const missing = REQUIRED_REVIEWED_FIELDS.filter((field) => curated[field] === undefined);
  if (missing.length > 0) {
    throw new Error(`Reviewed airport is missing ${missing.join(", ")}.`);
  }
}

/** US Census region for each state name in data/airports.json. */
const CENSUS_REGION_BY_STATE: Record<string, string> = {
  Connecticut: "Northeast",
  Maine: "Northeast",
  Massachusetts: "Northeast",
  "New Hampshire": "Northeast",
  "Rhode Island": "Northeast",
  Vermont: "Northeast",
  "New Jersey": "Northeast",
  "New York": "Northeast",
  Pennsylvania: "Northeast",
  Illinois: "Midwest",
  Indiana: "Midwest",
  Michigan: "Midwest",
  Ohio: "Midwest",
  Wisconsin: "Midwest",
  Iowa: "Midwest",
  Kansas: "Midwest",
  Minnesota: "Midwest",
  Missouri: "Midwest",
  Nebraska: "Midwest",
  "North Dakota": "Midwest",
  "South Dakota": "Midwest",
  Delaware: "South",
  Florida: "South",
  Georgia: "South",
  Maryland: "South",
  "North Carolina": "South",
  "South Carolina": "South",
  Virginia: "South",
  "West Virginia": "South",
  "District of Columbia": "South",
  Alabama: "South",
  Kentucky: "South",
  Mississippi: "South",
  Tennessee: "South",
  Arkansas: "South",
  Louisiana: "South",
  Oklahoma: "South",
  Texas: "South",
  Arizona: "West",
  Colorado: "West",
  Idaho: "West",
  Montana: "West",
  Nevada: "West",
  "New Mexico": "West",
  Utah: "West",
  Wyoming: "West",
  Alaska: "West",
  California: "West",
  Hawaii: "West",
  Oregon: "West",
  Washington: "West"
};

/**
 * Looks up the US Census region for a state name.
 *
 * @param state - Full state name as it appears in data/airports.json.
 * @returns The region name, or `Unassigned` when the state is not a US state.
 */
export function regionForState(state: string | undefined): string {
  return CENSUS_REGION_BY_STATE[state ?? ""] ?? "Unassigned";
}

/** Keeps a score inside the game's 0 to 100 range, rounded to a whole number. */
const clampScore = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

/**
 * Derives the gameplay fields a reviewed airport does not carry.
 *
 * Rules, in short:
 * - Scale sets a base score. Remoteness shifts local demand. Business demand tracks local demand, lower
 *   without airline service. Leisure demand adds a terrain bonus.
 * - Airline service sets hub, slot, partner and competitor pressure. Without it those are 0.
 * - Gates come from scale alone. Fees and commercial viability come from scale, service and demand.
 * - Runway class maps to the save's runway capability class. Market group is the reviewed market area.
 *
 * @param curated - Gameplay curated fields of a reviewed airport, from the app pipeline.
 * @param state - The airport's state name, used for the census region.
 * @returns The derived fields.
 * @throws Error when a required field is missing, which the pipeline should prevent.
 */
export function deriveGameplayFields(
  curated: AppAirportRecord["curated"],
  state: string | undefined
): DerivedAirportFields {
  assertReviewedCurated(curated);
  const base = SCALE_BASE_SCORE[curated.airportScale];
  const service = curated.hasCommercialService;
  const localDemandRating = clampScore(base + REMOTENESS_DEMAND_ADJUSTMENT[curated.remoteness]);
  const businessDemandRating = clampScore(localDemandRating + (service ? 5 : -15));
  const leisureDemandRating = clampScore(
    localDemandRating + (LEISURE_TERRAIN_BONUS[curated.terrainContext] ?? 0)
  );
  const serviceScore = (value: number) => (service ? clampScore(value) : 0);
  return {
    airportClass: AIRPORT_CLASS_BY_SCALE[curated.airportScale],
    runwayClass: RUNWAY_CAPABILITY_BY_CURATED_CLASS[curated.runwayClass],
    region: regionForState(state),
    marketGroup: curated.marketArea,
    localDemandRating,
    businessDemandRating,
    leisureDemandRating,
    hubPotential: serviceScore(base / 2 + (curated.hasInternationalService ? 20 : 0)),
    gateCapacity: GATES_BY_SCALE[curated.airportScale],
    slotPressure: serviceScore(base * 0.6),
    feeLevel: clampScore(base * 0.4 + (service ? 10 : 0)),
    commercialViability: clampScore(localDemandRating * 0.6 + (service ? 20 : 0)),
    partnerPresence: serviceScore(base * 0.5),
    competitorPresence: serviceScore(
      base * 0.4 + Math.max(0, REMOTENESS_DEMAND_ADJUSTMENT[curated.remoteness])
    )
  };
}

/**
 * Builds the save record for one reviewed airport: identity, gameplay fields and derived fields.
 *
 * @param airport - App-ready airport from the reviewed pipeline.
 * @returns A record that passes `curatedAirportSchema`, so saves can embed it.
 */
export function toSaveAirportRecord(airport: AppAirportRecord): CuratedAirport {
  const derived = deriveGameplayFields(airport.curated, airport.state);
  return {
    id: airport.id,
    icao: airport.icao,
    iata: airport.iata,
    name: airport.name,
    city: airport.city,
    state: airport.state,
    country: airport.country,
    elevationFeet: airport.elevationFeet,
    latitude: airport.latitude,
    longitude: airport.longitude,
    timezone: airport.timezone,
    airportClass: derived.airportClass,
    startingAirportEligible: airport.flags.startingAirportEligible,
    localDemandRating: derived.localDemandRating,
    businessDemandRating: derived.businessDemandRating,
    leisureDemandRating: derived.leisureDemandRating,
    hubPotential: derived.hubPotential,
    gateCapacity: derived.gateCapacity,
    slotPressure: derived.slotPressure,
    feeLevel: derived.feeLevel,
    commercialViability: derived.commercialViability,
    runwayClass: derived.runwayClass,
    partnerPresence: derived.partnerPresence,
    competitorPresence: derived.competitorPresence,
    region: derived.region,
    marketGroup: derived.marketGroup,
    notes: airport.curated.notes,
    manualOverrides: []
  };
}

/** Pipeline output for the generated reviewed export, with diagnostics for the whole catalog. */
export const reviewedAirportPipeline = buildAirportPipelineFromValidated(
  generatedReviewedRawAirports,
  generatedReviewedCuratedAirports
);

/**
 * True when an airport is military and has no airline service. Such airports stay in the
 * curated export but are not destinations or starting choices in the game.
 */
export function isMilitaryOnly(airport: AppAirportRecord): boolean {
  return airport.curated.isMilitary === true && airport.curated.hasCommercialService !== true;
}

/** Every reviewed airport the game uses, app-ready, from the generated reviewed export. */
export const reviewedAirports: AppAirportRecord[] = reviewedAirportPipeline.airports.filter(
  (airport) => !isMilitaryOnly(airport)
);

/** Save records for every reviewed airport. Destinations come from here, starters from the filtered list. */
export const reviewedSaveAirports: CuratedAirport[] = reviewedAirports.map(toSaveAirportRecord);

/** Airports a new career may start from: reviewed records marked starting-eligible, in ICAO order. */
export const startingAirportChoices: AppAirportRecord[] = reviewedAirports.filter(
  (airport) => airport.flags.startingAirportEligible
);
