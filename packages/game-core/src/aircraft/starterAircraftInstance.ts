import {
  aircraftTypeSchema,
  airportIdSchema,
  saveIdSchema,
  type AircraftInstance,
  type AircraftInstanceId,
  type AircraftType,
  type AirportId,
  type SaveId
} from "@airline-career-sim/shared";

/** Stable reason a starter aircraft instance could not be created. */
export type StarterAircraftInstanceErrorCode =
  | "invalid-aircraft-type"
  | "not-starter-aircraft"
  | "not-act1-allowed"
  | "invalid-save-id"
  | "invalid-airline-code"
  | "invalid-assigned-base"
  | "invalid-registration";

/** Input field that caused a starter aircraft instance failure. */
export type StarterAircraftInstanceErrorField =
  "aircraftType" | "saveId" | "airlineCode" | "assignedBase" | "registration";

/** Actionable failure returned when starter aircraft rules reject a request. */
export interface StarterAircraftInstanceError {
  /** Stable machine-readable failure code. */
  code: StarterAircraftInstanceErrorCode;
  /** Input field that failed validation. */
  field: StarterAircraftInstanceErrorField;
  /** Human-readable explanation of the failed rule. */
  message: string;
}

/** Identity inputs used to derive a starter aircraft instance from a catalog type. */
export interface StarterAircraftInstanceInput {
  /** Deterministic save ID used to derive the aircraft instance ID. */
  saveId: SaveId;
  /** Airline code used for the default registration when no override is given. */
  airlineCode: string;
  /** Starting airport where the starter aircraft is based. */
  assignedBase: AirportId;
  /** Optional explicit tail number that overrides the generated registration. */
  registration?: string;
}

/** Structured result of creating a starter aircraft instance. */
export type StarterAircraftInstanceResult =
  { ok: true; value: AircraftInstance } | { ok: false; error: StarterAircraftInstanceError };

type StarterAircraftIdentity = {
  id: AircraftInstanceId;
  registration: string;
  assignedBase: AirportId;
};

type StarterAircraftTypeResult =
  { ok: true; value: AircraftType } | { ok: false; error: StarterAircraftInstanceError };

const STARTER_DEFAULT_AGE_YEARS = 0;
const STARTER_DEFAULT_FLIGHT_HOURS = 0;
const STARTER_DEFAULT_CYCLES = 0;
const STARTER_DEFAULT_CONDITION = 80;
const STARTER_DEFAULT_CABIN_CONDITION = 70;
const STARTER_DEFAULT_RELIABILITY_MODIFIER = 0;
const STARTER_RESIDUAL_VALUE_RATIO = 0.55;

/**
 * Builds a structured starter aircraft failure.
 *
 * @param code - Stable failure code.
 * @param field - Input field that failed validation.
 * @param message - Actionable failure message.
 * @returns A failed starter aircraft instance result.
 */
const failure = (
  code: StarterAircraftInstanceErrorCode,
  field: StarterAircraftInstanceErrorField,
  message: string
): { ok: false; error: StarterAircraftInstanceError } => ({
  ok: false,
  error: { code, field, message }
});

/**
 * Converts a string into the lowercase, hyphenated slug format used by entity IDs.
 *
 * @param value - String to convert.
 * @returns Slug containing lowercase letters, digits, and single hyphens.
 */
const slugify = (value: string) => {
  const chars = value.toLowerCase().split("");
  const filtered = chars.map((character) => (/[a-z0-9]/.test(character) ? character : "-"));
  return filtered.join("").split("-").filter(Boolean).join("-");
};

/**
 * Validates that an aircraft type can be used as an Act 1 starter aircraft.
 *
 * @param aircraftType - Candidate catalog aircraft type.
 * @returns The parsed aircraft type or an actionable starter rule failure.
 */
const parseStarterAircraftType = (aircraftType: AircraftType): StarterAircraftTypeResult => {
  const parsed = aircraftTypeSchema.safeParse(aircraftType);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((issue) => issue.message).join("; ");
    return {
      ok: false,
      error: {
        code: "invalid-aircraft-type",
        field: "aircraftType",
        message: `Starter aircraft type is invalid: ${detail}`
      }
    };
  }

  if (!parsed.data.starterAircraft) {
    return {
      ok: false,
      error: {
        code: "not-starter-aircraft",
        field: "aircraftType",
        message: `Aircraft type ${parsed.data.id} is not flagged as a starter aircraft.`
      }
    };
  }

  if (!parsed.data.act1Allowed) {
    return {
      ok: false,
      error: {
        code: "not-act1-allowed",
        field: "aircraftType",
        message: `Starter aircraft type ${parsed.data.id} is not allowed in Act 1.`
      }
    };
  }

  return { ok: true, value: parsed.data };
};

/**
 * Validates the identity inputs used to create a starter aircraft instance.
 *
 * @param input - Starter aircraft identity inputs.
 * @returns A failure when an input breaks starter rules, otherwise null.
 */
const validateStarterAircraftInput = (
  input: StarterAircraftInstanceInput
): StarterAircraftInstanceError | null => {
  if (!saveIdSchema.safeParse(input.saveId).success) {
    return failure("invalid-save-id", "saveId", "Starter aircraft requires a valid save ID.").error;
  }

  if (input.airlineCode.trim().length === 0) {
    return failure(
      "invalid-airline-code",
      "airlineCode",
      "Airline code is required to build a starter aircraft registration."
    ).error;
  }

  if (!airportIdSchema.safeParse(input.assignedBase).success) {
    return failure(
      "invalid-assigned-base",
      "assignedBase",
      "Starter aircraft requires a valid assigned base airport ID."
    ).error;
  }

  if (input.registration !== undefined && input.registration.trim().length === 0) {
    return failure(
      "invalid-registration",
      "registration",
      "Starter aircraft registration must be a non-empty string."
    ).error;
  }

  return null;
};

/**
 * Derives the deterministic aircraft instance ID from a save ID.
 *
 * @param saveId - Valid save ID for the new airline save.
 * @returns Deterministic aircraft instance ID.
 */
const buildStarterAircraftInstanceId = (saveId: SaveId): AircraftInstanceId =>
  `aircraft:${slugify(saveId.replace(/^save:/, ""))}` as AircraftInstanceId;

/**
 * Builds a starter aircraft instance with the documented Act 1 starter state.
 *
 * @param aircraftType - Validated starter aircraft type.
 * @param identity - Resolved instance identity.
 * @returns Populated aircraft instance.
 */
export const buildStarterAircraftInstance = (
  aircraftType: AircraftType,
  identity: StarterAircraftIdentity
): AircraftInstance => {
  const starterProfile = aircraftType.starterProfile;
  return {
    id: identity.id,
    aircraftTypeId: aircraftType.id,
    registration: identity.registration,
    ageYears: starterProfile?.ageYears ?? STARTER_DEFAULT_AGE_YEARS,
    flightHours: starterProfile?.flightHours ?? STARTER_DEFAULT_FLIGHT_HOURS,
    cycles: starterProfile?.cycles ?? STARTER_DEFAULT_CYCLES,
    condition: starterProfile?.condition ?? STARTER_DEFAULT_CONDITION,
    cabinCondition: starterProfile?.cabinCondition ?? STARTER_DEFAULT_CABIN_CONDITION,
    reliabilityModifier:
      starterProfile?.reliabilityModifier ?? STARTER_DEFAULT_RELIABILITY_MODIFIER,
    maintenanceStatus: "available",
    ownership: {
      acquisitionType: "starting-aircraft",
      legalOwner: "player-airline",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      restrictedToContractIds: [],
      canBeRetainedAfterSeparation: true,
      mustReturnOnSeparation: false
    },
    monthlyPayment: 0,
    residualValue: Math.round(aircraftType.purchasePrice * STARTER_RESIDUAL_VALUE_RATIO),
    assignedBase: identity.assignedBase,
    contractRestrictions: []
  };
};

/**
 * Creates a starter aircraft instance from a catalog aircraft type.
 *
 * The function is pure and deterministic. It accepts only aircraft types flagged as starter
 * aircraft and allowed in Act 1, derives the aircraft instance ID from the save ID, and derives
 * the default registration from the airline code and aircraft model code unless an explicit
 * registration override is provided. Starter condition, usage, ownership, and residual value come
 * from the aircraft type's starter profile with documented fallback defaults.
 *
 * @param aircraftType - Candidate catalog aircraft type.
 * @param input - Save identity, airline code, base airport, and optional registration override.
 * @returns Structured success with the new instance or an actionable rule failure.
 */
export const createStarterAircraftInstance = (
  aircraftType: AircraftType,
  input: StarterAircraftInstanceInput
): StarterAircraftInstanceResult => {
  const typeResult = parseStarterAircraftType(aircraftType);
  if (!typeResult.ok) {
    return { ok: false, error: typeResult.error };
  }

  const inputError = validateStarterAircraftInput(input);
  if (inputError) {
    return { ok: false, error: inputError };
  }

  const parsedType = typeResult.value;
  const registration = input.registration ?? `${input.airlineCode}-${parsedType.modelCode}`;
  return {
    ok: true,
    value: buildStarterAircraftInstance(parsedType, {
      id: buildStarterAircraftInstanceId(input.saveId),
      registration,
      assignedBase: input.assignedBase
    })
  };
};
