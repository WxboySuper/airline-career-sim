import type {
  AcquisitionOption,
  AircraftCategory,
  AircraftInstance,
  AircraftInstanceId,
  AircraftSchedule,
  AircraftType,
  AircraftTypeId,
  AirlineIdentity,
  AirlineLivery,
  AirlineStatus,
  AirlineId,
  CareerObjective,
  CuratedAirport,
  Difficulty,
  DifficultyPreset,
  FinanceState,
  FlightId,
  FounderProfile,
  InboxMessage,
  AirportId,
  ObjectiveId,
  ObjectiveProgress,
  ObjectiveState,
  ObjectiveProgressId,
  Route,
  RouteId,
  ReportId,
  SaveId,
  ScheduleId,
  ScheduledFlight,
  StoryState,
  RunwayClass,
  SimulationConfig,
  SimulationPace,
  SaveGame
} from "@airline-career-sim/shared";

import { z } from "zod";
import {
  AUTHORITY_INSUFFICIENT,
  BASE_SCHEDULED_ROUTE_LIMIT,
  EXPANDED_SCHEDULED_ROUTE_LIMIT,
  ROUTE_LIMIT_REACHED
} from "./routes/authority";
import {
  ACT_ONE_OPEN_AIRPORT_CLASSES,
  AIRPORT_CLASS_NOT_ALLOWED,
  AIRPORT_LOCKED,
  AIRPORT_MISSING,
  checkRouteEligibility
} from "./routes/eligibility";
import type { RouteAirportRole, RouteEligibilityError } from "./routes/eligibility";
import {
  saveGameSchema,
  acquisitionOptionSchema,
  aircraftManufacturerSchema,
  aircraftTypeSchema,
  difficultyPresetSchema,
  featureUnlockSchema,
  inboxMessageSchema,
  careerObjectiveSchema,
  simulationPaceSchema
} from "@airline-career-sim/shared";

import {
  aircraftManufacturers as starterAircraftManufacturers,
  aircraftTypes as starterAircraftTypes,
  actOneFeatureUnlocks,
  actOneObjectives,
  actTwoFeatureUnlocks,
  actTwoObjectives,
  actThreeObjectives,
  ACT_ONE_DEFAULT_TRACKED_OBJECTIVE_ID,
  getActOneInitialInboxMessages,
  getActOneStartingFeatureUnlocks,
  difficultyPresets as starterDifficultyPresets,
  reviewedAirports as starterAirportCatalog,
  reviewedSaveAirports as starterSaveAirports,
  sampleSimulationPaces as starterSimulationPaces
} from "@airline-career-sim/game-data";
import {
  DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES,
  DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES,
  calculateBlockTimeMinutes
} from "./scheduling/timing";
import {
  buildStarterAircraftInstance,
  createStarterAircraftInstance
} from "./aircraft/starterAircraftInstance";
import { isAircraftMaintenanceBlocked } from "./simulation/aircraftReadiness";

export {
  applyObjectiveUnlocks,
  getMissingFeatureUnlocks,
  isContentVisible,
  isFeatureUnlocked
} from "./progression/unlocks.js";
export type {
  UnlockApplicationFailure,
  UnlockApplicationResult,
  UnlockApplicationSuccess
} from "./progression/unlocks.js";
export {
  COMMUTER_CERTIFICATION_APPLIED_FLAG,
  COMMUTER_CERTIFICATION_DECISION_ID,
  COMMUTER_CERTIFICATION_DECISION_OBJECTIVE_ID,
  COMMUTER_CERTIFICATION_PATH_UNLOCK_ID,
  COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID,
  COMMUTER_CERTIFICATION_RELIABILITY_TARGET,
  COMMUTER_CERTIFICATION_WAITING_FLAG,
  evaluateCommuterCertificationReadiness,
  recordCommuterCertificationDecision
} from "./progression/commuterCertification";
export type {
  CommuterCertificationCheck,
  CommuterCertificationCheckId,
  CommuterCertificationDecisionChoice,
  CommuterCertificationDecisionError,
  CommuterCertificationDecisionFailure,
  CommuterCertificationDecisionResult,
  CommuterCertificationDecisionSuccess,
  CommuterCertificationReadiness,
  CommuterCertificationUnmetCheck
} from "./progression/commuterCertification";
export {
  REGIONAL_PARTNER_RECURRING_CONTRACTS_UNLOCK_ID,
  REGIONAL_PARTNER_RELIABILITY_TARGET,
  REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID,
  evaluateRegionalPartnerReadiness,
  makeRegionalPartnerTriggerAvailable
} from "./progression/regionalPartnerTrigger";
export type {
  RegionalPartnerReadiness,
  RegionalPartnerReadinessCheck,
  RegionalPartnerReadinessCheckId,
  RegionalPartnerTriggerError,
  RegionalPartnerTriggerFailure,
  RegionalPartnerTriggerResult,
  RegionalPartnerTriggerSuccess
} from "./progression/regionalPartnerTrigger";
export {
  REGIONAL_PARTNER_ACCEPTANCE_UNAVAILABLE_REASON,
  getRegionalPartnerOfferPanel
} from "./progression/regionalPartnerOffer";
export type {
  RegionalPartnerAcceptanceState,
  RegionalPartnerOfferError,
  RegionalPartnerOfferPanel,
  RegionalPartnerOfferPanelFailure,
  RegionalPartnerOfferPanelResult,
  RegionalPartnerOfferPanelSuccess,
  RegionalPartnerOfferStatus
} from "./progression/regionalPartnerOffer";
export {
  FIRST_REGIONAL_PARTNER_CONTRACT_ID,
  REGIONAL_PARTNER_ACCEPT_DECISION_ID,
  REGIONAL_PARTNER_DECLINE_DECISION_ID,
  acceptRegionalPartnerOffer,
  buildFirstRegionalPartnerContract,
  declineRegionalPartnerOffer
} from "./progression/regionalPartnerDecision";
export type {
  RegionalPartnerDecision,
  RegionalPartnerDecisionError,
  RegionalPartnerDecisionResult
} from "./progression/regionalPartnerDecision";
export {
  DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES,
  DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES,
  calculateBlockTimeMinutes,
  calculateMinimumTurnTimeMinutes
} from "./scheduling/timing";
export type {
  BlockTimeError,
  BlockTimeErrorCode,
  BlockTimeInput,
  BlockTimeResult,
  MinimumTurnTimeError,
  MinimumTurnTimeResult,
  TurnTimeAircraft
} from "./scheduling/timing";

const starterAircraftManufacturersCatalog = z
  .array(aircraftManufacturerSchema)
  .parse(starterAircraftManufacturers);
const starterAircraftTypesCatalog = z.array(aircraftTypeSchema).parse(starterAircraftTypes);
const starterAirportCatalogEntries = starterAirportCatalog;
const starterDifficultyPresetCatalog = z
  .array(difficultyPresetSchema)
  .min(1)
  .parse(starterDifficultyPresets);
const starterFeatureUnlockCatalog = z
  .array(featureUnlockSchema)
  .min(1)
  .parse([...actOneFeatureUnlocks, ...actTwoFeatureUnlocks]);
const initialInboxMessages = z
  .array(inboxMessageSchema)
  .min(1)
  .parse(getActOneInitialInboxMessages());
const starterObjectiveCatalog = z
  .array(careerObjectiveSchema)
  .min(1)
  .parse([...actOneObjectives, ...actTwoObjectives, ...actThreeObjectives]);
const starterSimulationPaceCatalog = z
  .array(simulationPaceSchema)
  .min(1)
  .parse(starterSimulationPaces);

export type SimulationModuleStatus = "foundation-ready";

export const simulationModuleStatus: SimulationModuleStatus = "foundation-ready";

const RUNWAY_CLASS_RANK: Record<RunwayClass, number> = {
  short: 1,
  standard: 2,
  regional: 3,
  mainline: 4,
  heavy: 5
};

type AircraftInstanceInput = {
  id: AircraftInstanceId;
  registration: string;
  assignedBase: AirportId;
};

type UsedAircraftInput = AircraftInstanceInput & {
  ageYears: number;
  flightHours: number;
  cycles: number;
  condition: number;
  cabinCondition: number;
};

export type AircraftComparison = {
  aircraftTypeId: AircraftTypeId;
  capacity: number;
  rangeNm: number;
  cruiseSpeedKtas: number;
  operatingCostRating: number;
  maintenanceCostRating: number;
  reliabilityRating: number;
  comfortRating: number;
  cargoStorageRating: number;
  purchasePrice: number;
  monthlyLeasePrice: number;
};

/**
 * Finds an aircraft type in the catalog by its ID.
 *
 * @param aircraftTypes - The full aircraft type catalog.
 * @param aircraftTypeId - The ID of the aircraft type to find.
 * @returns The aircraft type if found, otherwise undefined.
 */
export const findAircraftById = (
  aircraftTypes: readonly AircraftType[],
  aircraftTypeId: AircraftTypeId
) => aircraftTypes.find((aircraftType) => aircraftType.id === aircraftTypeId);

/**
 * Lists all aircraft types belonging to a specific category.
 *
 * @param aircraftTypes - The full aircraft type catalog.
 * @param category - The category to filter by.
 * @returns An array of matching aircraft types.
 */
export const listAircraftByCategory = (
  aircraftTypes: readonly AircraftType[],
  category: AircraftCategory
) => aircraftTypes.filter((aircraftType) => aircraftType.category === category);

/**
 * Lists all aircraft types marked as valid starter aircraft.
 *
 * @param aircraftTypes - The full aircraft type catalog.
 * @returns An array of valid starter aircraft types.
 */
export const listStarterAircraft = (aircraftTypes: readonly AircraftType[]) =>
  aircraftTypes.filter((aircraftType) => aircraftType.starterAircraft);

/**
 * Lists all aircraft types produced by a specific manufacturer.
 *
 * @param aircraftTypes - The full aircraft type catalog.
 * @param manufacturerId - The manufacturer ID to filter by.
 * @returns An array of matching aircraft types.
 */
export const listAircraftByManufacturer = (
  aircraftTypes: readonly AircraftType[],
  manufacturerId: AircraftType["manufacturerId"]
) => aircraftTypes.filter((aircraftType) => aircraftType.manufacturerId === manufacturerId);

/**
 * Compares aircraft types within a category for side-by-side evaluation.
 *
 * @param aircraftTypes - The full aircraft type catalog.
 * @param category - The category to compare.
 * @returns A summary list of aircraft stats for comparison.
 */
export const compareAircraftInSameCategory = (
  aircraftTypes: readonly AircraftType[],
  category: AircraftCategory
): AircraftComparison[] =>
  listAircraftByCategory(aircraftTypes, category).map((aircraftType) => ({
    aircraftTypeId: aircraftType.id,
    capacity: aircraftType.capacity,
    rangeNm: aircraftType.rangeNm,
    cruiseSpeedKtas: aircraftType.cruiseSpeedKtas,
    operatingCostRating: aircraftType.operatingCostRating,
    maintenanceCostRating: aircraftType.maintenanceCostRating,
    reliabilityRating: aircraftType.reliabilityRating,
    comfortRating: aircraftType.comfortRating,
    cargoStorageRating: aircraftType.cargoStorageRating,
    purchasePrice: aircraftType.purchasePrice,
    monthlyLeasePrice: aircraftType.monthlyLeasePrice
  }));

/**
 * Checks if an aircraft type is legally or operationally allowed in Act 1.
 *
 * @param aircraftType - The aircraft type to check.
 * @returns True if allowed.
 */
export const isAircraftAllowedForAct1 = (aircraftType: AircraftType) =>
  aircraftType.act1Allowed === true;

/**
 * Checks if an aircraft can operate from a specific runway class.
 *
 * @param aircraftType - The aircraft type to check.
 * @param runwayClass - The runway class to compare against.
 * @returns True if the runway is sufficient for the aircraft.
 */
export const isRunwayCompatible = (aircraftType: AircraftType, runwayClass: RunwayClass) =>
  RUNWAY_CLASS_RANK[runwayClass] >= RUNWAY_CLASS_RANK[aircraftType.airportRunwayRequirement];

export type GameplayValidationError = {
  code: string;
  message: string;
  field?: string;
  entityId?: string;
};

export type GameplayResult<TValue> =
  { ok: true; value: TValue } | { ok: false; errors: GameplayValidationError[] };

/**
 * Wraps a value in a successful GameplayResult.
 *
 * @param value - Value to wrap.
 * @returns Successful result.
 */
const ok = <TValue>(value: TValue): GameplayResult<TValue> => ({ ok: true, value });

/**
 * Creates a failed GameplayResult from one or more validation errors.
 *
 * @param errors - Validation errors.
 * @returns Failed result.
 */
const fail = <TValue = never>(...errors: GameplayValidationError[]): GameplayResult<TValue> => ({
  ok: false,
  errors
});

const DEFAULT_ROUTE_FARE = 95;
const DAILY_OPERATION_DAYS: ScheduledFlight["daysOfOperation"] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun"
];

/**
 * Calculates the great-circle distance between two curated airports in nautical miles.
 *
 * @param origin - The origin airport record.
 * @param destination - The destination airport record.
 * @returns Structured success with a rounded nautical-mile distance or validation errors.
 */
export const calculateAirportDistanceNm = (
  origin: Pick<CuratedAirport, "id" | "latitude" | "longitude">,
  destination: Pick<CuratedAirport, "id" | "latitude" | "longitude">
): GameplayResult<number> => {
  const coordinates = [
    origin.latitude,
    origin.longitude,
    destination.latitude,
    destination.longitude
  ];
  if (coordinates.some((value) => !Number.isFinite(value))) {
    return fail({
      code: "invalid-airport-coordinates",
      message: "Airport coordinates must be finite numbers."
    });
  }

  /**
   * Converts degrees to radians.
   *
   * @param degrees - Angle in degrees.
   * @returns Angle in radians.
   */
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(destination.latitude - origin.latitude);
  const longitudeDelta = toRadians(destination.longitude - origin.longitude);
  const originLatitude = toRadians(origin.latitude);
  const destinationLatitude = toRadians(destination.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(originLatitude) * Math.cos(destinationLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  const earthRadiusNm = 3440.065;
  const distanceNm = 2 * earthRadiusNm * Math.asin(Math.min(1, Math.sqrt(haversine)));

  return ok(Math.round(distanceNm));
};

/**
 * Estimates deterministic block time from route distance and aircraft cruise speed.
 *
 * @param distanceNm - Route distance in nautical miles.
 * @param cruiseSpeedKtas - Aircraft cruise speed in knots true airspeed.
 * @param taxiBufferMinutes - Fixed departure/arrival operating buffer.
 * @returns Estimated block time in whole minutes.
 */
export const estimateBlockTimeMinutes = (
  distanceNm: number,
  cruiseSpeedKtas: number,
  taxiBufferMinutes = DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES
) => {
  const result = calculateBlockTimeMinutes({ distanceNm, cruiseSpeedKtas, taxiBufferMinutes });
  if (result.ok) {
    return result.value;
  }
  return (
    Math.ceil((distanceNm / cruiseSpeedKtas) * 60) + Math.max(0, Math.trunc(taxiBufferMinutes))
  );
};

/**
 * Finds an airport in the save state by its ID.
 *
 * @param save - Save state to search.
 * @param airportId - ID of the airport.
 * @returns The airport record if found, otherwise undefined.
 */
const findAirport = (save: SaveGame, airportId: AirportId) =>
  save.airports.find((airport) => airport.id === airportId);

/**
 * Finds an aircraft instance in the save state by its ID.
 *
 * @param save - Save state to search.
 * @param aircraftId - ID of the aircraft instance.
 * @returns The aircraft instance if found, otherwise undefined.
 */
const findAircraftInstance = (save: SaveGame, aircraftId: AircraftInstanceId) =>
  save.aircraft.find((aircraft) => aircraft.id === aircraftId);

/**
 * Resolves the aircraft type for a given aircraft instance.
 *
 * @param save - Save state containing aircraft and types.
 * @param aircraftId - ID of the aircraft instance.
 * @returns The aircraft type if resolved, otherwise undefined.
 */
const findAircraftTypeForInstance = (save: SaveGame, aircraftId: AircraftInstanceId) => {
  const instance = findAircraftInstance(save, aircraftId);
  if (!instance) {
    return undefined;
  }
  return findAircraftById(save.aircraftTypes, instance.aircraftTypeId);
};

/**
 * Generates a deterministic route ID from origin and destination airports.
 *
 * @param originAirportId - Origin airport ID.
 * @param destinationAirportId - Destination airport ID.
 * @returns Branded RouteId.
 */
const routeIdFor = (originAirportId: AirportId, destinationAirportId: AirportId) =>
  `route:${originAirportId.replace(/^airport:/, "")}-${destinationAirportId.replace(
    /^airport:/,
    ""
  )}` as RouteId;

/**
 * Generates a deterministic schedule ID for an aircraft and route pairing.
 *
 * @param aircraftId - Aircraft instance ID.
 * @param routeId - Route ID.
 * @returns Branded ScheduleId.
 */
const scheduleIdFor = (aircraftId: AircraftInstanceId, routeId: RouteId) =>
  `schedule:${aircraftId.replace(/^aircraft:/, "")}-${routeId.replace(
    /^route:/,
    ""
  )}` as ScheduleId;

/**
 * Parses an HH:MM time string into total minutes since midnight.
 *
 * @param time - 24-hour time string.
 * @returns Minutes since midnight, or undefined if invalid.
 */
const toMinutes = (time: string) => {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) {
    return undefined;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    return undefined;
  }
  return hours * 60 + minutes;
};

/**
 * Formats total minutes since midnight into an HH:MM string.
 *
 * @param minutes - Minutes since midnight.
 * @returns 24-hour time string.
 */
const fromMinutes = (minutes: number) => {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60)
    .toString()
    .padStart(2, "0");
  const minutePart = (normalized % 60).toString().padStart(2, "0");
  return `${hours}:${minutePart}`;
};

/**
 * Determines the current route limit based on airline unlocks.
 *
 * @param save - Save state to check.
 * @returns The integer route limit.
 */
const getExpandedRouteLimit = (save: SaveGame) =>
  save.airline.featureUnlocks.some((unlockId) => unlockId === "unlock:second-route-permission")
    ? EXPANDED_SCHEDULED_ROUTE_LIMIT
    : BASE_SCHEDULED_ROUTE_LIMIT;

/**
 * Reports whether the current Act 1 save can accept another scheduled route.
 *
 * @param save - Save state to inspect.
 * @returns Structured result with route-limit metadata.
 */
export const canAddRouteForCurrentAct = (save: SaveGame) => {
  const scheduledRouteCount = save.routes.filter((route) => route.routeType === "scheduled").length;
  const routeLimit = getExpandedRouteLimit(save);
  return {
    allowed: scheduledRouteCount < routeLimit,
    scheduledRouteCount,
    routeLimit
  };
};

export type RoutePlanInput = {
  originAirportId: AirportId;
  destinationAirportId: AirportId;
  aircraftInstanceId: AircraftInstanceId;
  routeType?: Route["routeType"];
  fare?: number;
  createdAt?: string;
  excludedAirportIds?: readonly AirportId[];
  playableAirportIds?: readonly AirportId[];
};

/**
 * Checks whether an aircraft type can operate a specific route and airport pair.
 *
 * @param aircraftType - Aircraft type to evaluate.
 * @param distanceNm - Route length.
 * @param origin - Origin airport.
 * @param destination - Destination airport.
 * @returns Structured suitability result.
 */
export const checkAircraftRouteSuitability = (
  aircraftType: AircraftType,
  distanceNm: number,
  origin: CuratedAirport,
  destination: CuratedAirport
): GameplayResult<{ rangeCompatible: true; runwayCompatible: true }> => {
  const errors: GameplayValidationError[] = [];
  if (distanceNm > aircraftType.rangeNm) {
    errors.push({
      code: "aircraft-range-too-short",
      message: "Aircraft range is shorter than the planned route distance.",
      entityId: aircraftType.id
    });
  }
  if (!isRunwayCompatible(aircraftType, origin.runwayClass)) {
    errors.push({
      code: "origin-runway-incompatible",
      message: "Origin airport runway class is not compatible with the selected aircraft.",
      entityId: origin.id
    });
  }
  if (!isRunwayCompatible(aircraftType, destination.runwayClass)) {
    errors.push({
      code: "destination-runway-incompatible",
      message: "Destination airport runway class is not compatible with the selected aircraft.",
      entityId: destination.id
    });
  }
  return errors.length > 0
    ? fail(...errors)
    : ok({ rangeCompatible: true, runwayCompatible: true });
};

/**
 * Validates basic airport existence and identity for a new route.
 *
 * @param input - Route plan request.
 * @param origin - Resolved origin airport.
 * @param destination - Resolved destination airport.
 * @param errors - Error collection to append to.
 */
const validateRouteAirports = (
  input: RoutePlanInput,
  origin: CuratedAirport | undefined,
  destination: CuratedAirport | undefined,
  errors: GameplayValidationError[]
) => {
  if (!origin) {
    errors.push({
      code: "origin-airport-missing",
      message: "Origin airport must exist in the save airport set.",
      field: "originAirportId",
      entityId: input.originAirportId
    });
  }
  if (!destination) {
    errors.push({
      code: "destination-airport-missing",
      message: "Destination airport must exist in the save airport set.",
      field: "destinationAirportId",
      entityId: input.destinationAirportId
    });
  }
  if (input.originAirportId === input.destinationAirportId) {
    errors.push({
      code: "route-airports-identical",
      message: "Origin and destination airports must differ."
    });
  }
  if (input.excludedAirportIds?.includes(input.originAirportId)) {
    errors.push({
      code: "origin-airport-excluded",
      message: "Origin airport is excluded from route planning.",
      entityId: input.originAirportId
    });
  }
  if (input.excludedAirportIds?.includes(input.destinationAirportId)) {
    errors.push({
      code: "destination-airport-excluded",
      message: "Destination airport is excluded from route planning.",
      entityId: input.destinationAirportId
    });
  }
};

/**
 * Validates gameplay constraints like availability and app-readiness.
 *
 * @param save - Current save state.
 * @param input - Route plan request.
 * @param errors - Error collection to append to.
 */
const validateRouteConstraints = (
  save: SaveGame,
  input: RoutePlanInput,
  errors: GameplayValidationError[]
) => {
  if (input.playableAirportIds && !input.playableAirportIds.includes(input.originAirportId)) {
    errors.push({
      code: "origin-airport-not-app-ready",
      message: "Origin airport is not app-ready for current route planning.",
      entityId: input.originAirportId
    });
  }
  if (input.playableAirportIds && !input.playableAirportIds.includes(input.destinationAirportId)) {
    errors.push({
      code: "destination-airport-not-app-ready",
      message: "Destination airport is not app-ready for current route planning.",
      entityId: input.destinationAirportId
    });
  }
  const existingScheduled = save.routes.filter((route) => route.routeType === "scheduled").length;
  const isPlanningScheduled = (input.routeType ?? "scheduled") === "scheduled";

  if (
    isPlanningScheduled &&
    existingScheduled === 0 &&
    input.originAirportId !== save.airline.homeAirportId
  ) {
    errors.push({
      code: "first-route-must-use-home-airport",
      message: "The first scheduled route must originate from the airline home airport."
    });
  }
};

/**
 * Enforces Act 1 specific business rules for route creation.
 *
 * @param save - Current save state.
 * @param input - Route plan request.
 * @param routeType - Normalized route type.
 * @param errors - Error collection to append to.
 */
const validateActOneRouteRules = (
  save: SaveGame,
  input: RoutePlanInput,
  routeType: Route["routeType"],
  errors: GameplayValidationError[]
) => {
  if (
    routeType === "scheduled" &&
    save.airline.currentPhase === "founder-operator" &&
    input.originAirportId !== save.airline.homeAirportId
  ) {
    errors.push({
      code: "act1-hub-style-origin-blocked",
      message: "Act 1 scheduled routes must originate from the home airport."
    });
  }
  if (routeType !== "scheduled" && routeType !== "private_contract") {
    errors.push({
      code: "route-type-not-supported-yet",
      message: "Only scheduled and private contract route placeholders are supported here."
    });
  }
};

/**
 * Maps one route eligibility refusal onto a route plan validation error.
 *
 * Returns undefined for a missing airport: `validateRouteAirports` already reports it, so
 * reporting it again would duplicate the error.
 *
 * @param error - Refusal from `checkRouteEligibility`.
 * @returns The route plan validation error, or undefined when it is already reported elsewhere.
 */
const toRoutePlanError = (error: RouteEligibilityError): GameplayValidationError | undefined => {
  switch (error.code) {
    case ROUTE_LIMIT_REACHED:
      return {
        code: "act1-route-limit-reached",
        message: "Act 1 scheduled route limit has been reached."
      };
    case AUTHORITY_INSUFFICIENT:
      return {
        code: "route-authority-insufficient",
        message: `The airline's current authority does not allow a ${error.routeType} route.`
      };
    case AIRPORT_LOCKED:
      return {
        code: `${error.role}-airport-locked`,
        message: `${AIRPORT_ROLE_LABELS[error.role]} airport is not currently available to the airline.`,
        entityId: error.airportId
      };
    case AIRPORT_CLASS_NOT_ALLOWED:
      return {
        code: `${error.role}-airport-class-not-allowed`,
        message: `${AIRPORT_ROLE_LABELS[error.role]} airport class ${error.airportClass} is not open to the airline in Act 1.`,
        entityId: error.airportId
      };
    case AIRPORT_MISSING:
      return undefined;
  }
};

/** Display label for each route airport role, used in validation messages. */
const AIRPORT_ROLE_LABELS: Record<RouteAirportRole, string> = {
  origin: "Origin",
  destination: "Destination"
};

/**
 * Gates a candidate route on route authority and airport eligibility.
 *
 * Delegates to `checkRouteEligibility`, which reports the first refusal: authority first, then
 * the origin, then the destination. Each refusal becomes one validation error on the plan.
 *
 * @param save - Current save state.
 * @param input - Route plan request.
 * @param routeType - Normalized route type.
 * @param errors - Error collection to append to.
 */
const validateRouteEligibility = (
  save: SaveGame,
  input: RoutePlanInput,
  routeType: Route["routeType"],
  errors: GameplayValidationError[]
) => {
  const eligibility = checkRouteEligibility(save, {
    routeType,
    originAirportId: input.originAirportId,
    destinationAirportId: input.destinationAirportId
  });
  if (eligibility.ok) {
    return;
  }
  const error = toRoutePlanError(eligibility.error);
  if (error) {
    errors.push(error);
  }
};

/**
 * Creates a validated route plan for the early Act 1 loop.
 *
 * Route authority and airport eligibility are gated by `checkRouteEligibility`, so a plan is
 * refused when the route kind is not granted, the scheduled slots are full, or an airport is
 * locked or outside the Act 1 classes. Other checks cover airport identity, aircraft fit,
 * distance, runway, and duplicate routes.
 *
 * @param save - Save state supplying airports, unlocks, airline, and aircraft.
 * @param input - Route plan request.
 * @returns Structured success with a route record or actionable validation errors.
 */
export const createRoutePlan = (save: SaveGame, input: RoutePlanInput): GameplayResult<Route> => {
  const errors: GameplayValidationError[] = [];
  const origin = findAirport(save, input.originAirportId);
  const destination = findAirport(save, input.destinationAirportId);
  const routeType = input.routeType ?? "scheduled";

  validateRouteAirports(input, origin, destination, errors);
  validateRouteConstraints(save, input, errors);
  validateActOneRouteRules(save, input, routeType, errors);
  validateRouteEligibility(save, input, routeType, errors);

  const aircraftType = findAircraftTypeForInstance(save, input.aircraftInstanceId);
  if (!aircraftType) {
    errors.push({
      code: "aircraft-missing",
      message: "Selected aircraft must exist and reference a known aircraft type.",
      entityId: input.aircraftInstanceId
    });
  } else if (
    save.airline.currentPhase === "founder-operator" &&
    !isAircraftAllowedForAct1(aircraftType)
  ) {
    errors.push({
      code: "act1-aircraft-not-allowed",
      message: "Selected aircraft type is not allowed for Act 1 operations.",
      entityId: aircraftType.id
    });
  }

  if (errors.length > 0 || !origin || !destination || !aircraftType) {
    return fail(...errors);
  }

  const distanceResult = calculateAirportDistanceNm(origin, destination);
  if (!distanceResult.ok) {
    return distanceResult;
  }
  const distance = distanceResult.value;

  const suitability = checkAircraftRouteSuitability(aircraftType, distance, origin, destination);
  if (!suitability.ok) {
    return suitability;
  }

  const routeId = routeIdFor(origin.id, destination.id);
  if (save.routes.some((route) => route.id === routeId)) {
    return fail({
      code: "route-already-exists",
      message: "A route with this origin and destination already exists.",
      entityId: routeId
    });
  }

  return ok({
    id: routeId,
    airlineId: save.airline.id as AirlineId,
    originAirportId: origin.id,
    destinationAirportId: destination.id,
    distanceNm: distance,
    status: "planned",
    routeType,
    fare: input.fare ?? DEFAULT_ROUTE_FARE,
    demandSummary: {
      localDemand: 0,
      businessDemand: 0,
      leisureDemand: 0,
      connectingDemand: 0
    },
    marketPlaceholder: {
      localPassengerInterest: Math.round(
        (origin.localDemandRating + destination.localDemandRating) / 2
      ),
      businessTravelShare: Math.round(
        (origin.businessDemandRating + destination.businessDemandRating) / 2
      ),
      leisureTravelShare: Math.round(
        (origin.leisureDemandRating + destination.leisureDemandRating) / 2
      ),
      demandConfidence: 35,
      notes: "Placeholder market profile only. Full demand simulation is out of scope.",
      marketSource: "curated-airport-placeholder"
    },
    frequencySummary: {
      weeklyRoundTrips: 0,
      targetDailyFrequency: 0
    },
    assignedScheduleIds: [],
    performanceHistory: [],
    relatedContractIds: [],
    unlockRequirements: routeType === "scheduled" ? ["founder route authority"] : [],
    createdAt: input.createdAt ?? save.currentGameTime
  });
};

export {
  makeObjectiveAvailable,
  activateObjective,
  trackObjective,
  completeObjective
} from "./progression/objectives";
export type {
  ObjectiveTransitionSuccess,
  ObjectiveTransitionFailure,
  ObjectiveTransitionError,
  ObjectiveTransitionResult
} from "./progression/objectives";
export {
  updateObjectiveProgressFromManualOperations,
  updateObjectiveProgressFromFlightOutcomes,
  updateObjectiveProgressFromDailyReport
} from "./progression/objectiveProgress";
export { markDailyOperationsReportReviewed } from "./progression/objectiveProgress";
export type { ManualOperationsObjectiveProgressInput } from "./progression/objectiveProgress";
export {
  claimObjectiveReward,
  isObjectiveRewardClaimed,
  recordObjectiveRequirementProgress
} from "./progression/objectiveEvents";
export type { ObjectiveRequirementType } from "./progression/objectiveEvents";
export { activateSchedule } from "./scheduling/activation";
export { markInboxMessageRead } from "./inbox/markInboxMessageRead";
export type {
  ScheduleActivationError,
  ScheduleActivationErrorCode,
  ScheduleActivationResult
} from "./scheduling/activation";
export { simulateScheduledFlightOutcomesForDay } from "./simulation/flightOutcomes";
export { applyFlightFinancialOutcomes, calculateFlightPassengers } from "./simulation/revenue";
export { applyAircraftUsageOutcomes } from "./simulation/wear";
export { buildDailyOperationsReport } from "./simulation/dailyReport";
export {
  buildOperationsReportRecord,
  recordDailyOperationsReport
} from "./simulation/operationsReportRecord";
export { getCatchUpBlockReason, getCatchUpEligibility } from "./catchup/eligibility";
export type { CatchUpClockInput, CatchUpEligibility } from "./catchup/eligibility";
export { calculateCatchUpDuration } from "./catchup/duration";
export type { CatchUpDuration } from "./catchup/duration";
export { runOperatingDay } from "./simulation/operatingDay";
export type { OperatingDayResult } from "./simulation/operatingDay";
export { runOperationsCatchUp } from "./catchup/run";
export { compactSaveForStorage, createCompactSaveRepository, rehydrateSave } from "./saveStorage";
export type { OperationsCatchUpValue, RunOperationsCatchUpInput } from "./catchup/run";
export {
  CATCH_UP_CRITICAL_CONDITION,
  CATCH_UP_EMERGENCY_CASH_THRESHOLD,
  evaluateCatchUpStop
} from "./catchup/stop";
export type { CatchUpStopReason } from "./catchup/stop";
export { buildCatchUpReport, MAX_CATCH_UP_NOTABLE_EVENTS } from "./catchup/report";
export type {
  CatchUpFlightCounts,
  CatchUpPeriod,
  CatchUpReport,
  CatchUpReportInput,
  CatchUpStopExplanation,
  CatchUpTotals
} from "./catchup/report";
export { pauseSimulation, resumeSimulation } from "./catchup/resume";
export type {
  CatchUpBlockReason,
  CatchUpError,
  CatchUpErrorCode,
  CatchUpIneligibleReason,
  CatchUpResult
} from "./catchup/types";
export type {
  DailyAircraftConditionChange,
  DailyFlightReportLine,
  DailyOperationsReport
} from "./simulation/dailyReport";
export type {
  FlightOutcomeSimulationInput,
  FlightOutcomeSimulationResult,
  ManualTimeAdvanceDayResult,
  ManualTimeAdvanceInput,
  ManualTimeAdvanceResult,
  RandomSource,
  ScheduledFlightOutcome
} from "./simulation/types";
export { acceptContract } from "./contracts/acceptance";
export type { ContractAcceptanceError, ContractAcceptanceResult } from "./contracts/acceptance";
export { findContract, isContractActive, listActiveContracts } from "./contracts/state";
export { completeContract } from "./contracts/completion";
export { failContract, failContractAtDeadline } from "./contracts/failure";
export { evaluateContractDeadlines } from "./contracts/deadlines";
export { checkPartnerContractTerms, listPartnerTermGaps } from "./contracts/partnerTerms";
export type {
  PartnerTermGap,
  PartnerTermsCheck,
  PartnerTermsError
} from "./contracts/partnerTerms";
export {
  checkPartnerRouteEligibility,
  checkPartnerScheduleEligibility,
  listUnsetAircraftTerms
} from "./contracts/partnerEligibility";
export type {
  AircraftMissingError,
  AircraftOwnershipNotAllowedError,
  PartnerRouteEligibilityResult,
  PartnerRouteError,
  PartnerScheduleEligibilityResult,
  PartnerScheduleError,
  PartnerScheduleGap,
  PartnerScheduleInput
} from "./contracts/partnerEligibility";
export type { ContractDeadlineLapse } from "./contracts/deadlines";
export type { ContractSettlementError, ContractSettlementResult } from "./contracts/settlement";
export { updateContractProgressFromOperations } from "./contracts/progress";
export type { ContractProgressError, ContractProgressResult } from "./contracts/progress";
export type {
  ContractOperatingDay,
  ContractOperationsInput
} from "./contracts/requirementProgress";
export { canOpenRoute, evaluateRouteAuthority } from "./routes/authority";
export type {
  AuthorityInsufficientError,
  RouteAuthorityError,
  RouteAuthorityResult,
  RouteAuthorityRouteType,
  RouteAuthorityStatus,
  RouteLimitReachedError,
  RouteOpenCandidate
} from "./routes/authority";
export {
  AIRPORT_CLASS_NOT_ALLOWED,
  AIRPORT_LOCKED,
  AIRPORT_MISSING,
  checkAirportEligibility,
  checkRouteAirportEligibility,
  checkRouteEligibility
} from "./routes/eligibility";
export type {
  AirportClassNotAllowedError,
  AirportEligibilityResult,
  AirportLockedError,
  AirportMissingError,
  RouteAirportEligibilityError,
  RouteAirportRole,
  RouteAirportsResult,
  RouteEligibilityCandidate,
  RouteEligibilityError,
  RouteEligibilityResult
} from "./routes/eligibility";

/**
 * Adds a prevalidated route to a save without mutating the original object.
 *
 * @param save - Existing save state.
 * @param route - Route record to append.
 * @returns Structured success with a new save object or a duplicate route error.
 */
export const addRouteToSave = (save: SaveGame, route: Route): GameplayResult<SaveGame> => {
  if (save.routes.some((existing) => existing.id === route.id)) {
    return fail({
      code: "route-id-duplicate",
      message: "Route ID already exists in the save.",
      entityId: route.id
    });
  }

  return ok({
    ...save,
    airline: {
      ...save.airline,
      routeIds: [...save.airline.routeIds, route.id]
    },
    routes: [...save.routes, route]
  });
};

/**
 * Retrieves all routes belonging to a specific airline.
 *
 * @param save - Current save state.
 * @param airlineId - ID of the airline (defaults to current airline).
 * @returns Array of routes.
 */
export const getAirlineRoutes = (save: SaveGame, airlineId: AirlineId = save.airline.id) =>
  save.routes.filter((route) => route.airlineId === airlineId);

/**
 * Retrieves all active routes belonging to a specific airline.
 *
 * @param save - Current save state.
 * @param airlineId - ID of the airline (defaults to current airline).
 * @returns Array of active routes.
 */
export const getActiveRoutes = (save: SaveGame, airlineId: AirlineId = save.airline.id) =>
  getAirlineRoutes(save, airlineId).filter((route) => route.status === "active");

export type ScheduleFlightInput = {
  aircraftInstanceId: AircraftInstanceId;
  routeId: RouteId;
  departureTimeLocal: string;
  turnTimeMinutes: number;
  originAirportId?: AirportId;
  destinationAirportId?: AirportId;
  daysOfOperation?: ScheduledFlight["daysOfOperation"];
};

/**
 * Calculates the total time window (departure to end of turn) for a flight.
 *
 * @param flight - Scheduled flight details.
 * @returns Object with start and end minutes since midnight, or undefined if invalid.
 */
const getFlightWindow = (flight: ScheduledFlight) => {
  const start = toMinutes(flight.departureTimeLocal);
  if (start === undefined) {
    return undefined;
  }
  return {
    start,
    end: start + flight.blockTimeMinutes + flight.turnTimeMinutes
  };
};

/**
 * Validates a one-way scheduled flight against Act 1 route and aircraft rules.
 *
 * @param save - Save state to inspect.
 * @param input - Requested flight details.
 * @param existingFlightsInBatch - Optional set of flights being validated in the same turn (e.g. outbound + inbound) to check for batch overlaps.
 * @returns Structured success with a scheduled flight or validation errors.
 */
export const validateScheduledFlight = (
  save: SaveGame,
  input: ScheduleFlightInput,
  existingFlightsInBatch: ScheduledFlight[] = []
): GameplayResult<ScheduledFlight> => {
  const errors: GameplayValidationError[] = [];
  const aircraftInstance = findAircraftInstance(save, input.aircraftInstanceId);
  const aircraftType = findAircraftTypeForInstance(save, input.aircraftInstanceId);
  const route = save.routes.find((candidate) => candidate.id === input.routeId);
  const departureMinutes = toMinutes(input.departureTimeLocal);

  if (!aircraftInstance || !aircraftType) {
    errors.push({
      code: "schedule-aircraft-missing",
      message: "Schedule aircraft must exist.",
      entityId: input.aircraftInstanceId
    });
  }
  if (aircraftInstance && isAircraftMaintenanceBlocked(aircraftInstance.maintenanceStatus)) {
    errors.push({
      code: "schedule-aircraft-unavailable",
      message: "Schedule aircraft is grounded or in maintenance.",
      entityId: aircraftInstance.id
    });
  }
  if (!route) {
    errors.push({
      code: "schedule-route-missing",
      message: "Schedule route must exist.",
      entityId: input.routeId
    });
  }
  if (departureMinutes === undefined) {
    errors.push({
      code: "schedule-departure-invalid",
      message: "Departure time must use a valid 24-hour HH:MM value."
    });
  }
  if (!Number.isFinite(input.turnTimeMinutes)) {
    errors.push({
      code: "schedule-turn-time-invalid",
      message: "Turn time must be a finite number of minutes."
    });
  }
  if (input.turnTimeMinutes < 0) {
    errors.push({
      code: "schedule-turn-time-negative",
      message: "Turn time cannot be negative."
    });
  }
  if (
    errors.length > 0 ||
    !aircraftInstance ||
    !aircraftType ||
    !route ||
    departureMinutes === undefined
  ) {
    return fail(...errors);
  }

  if (
    input.turnTimeMinutes <
    Math.max(DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES, aircraftType.turnTimeMinutes)
  ) {
    return fail({
      code: "schedule-turn-time-too-short",
      message: "Turn time does not meet the minimum required for this aircraft."
    });
  }

  const originId = input.originAirportId ?? route.originAirportId;
  const destinationId = input.destinationAirportId ?? route.destinationAirportId;
  const origin = findAirport(save, originId);
  const destination = findAirport(save, destinationId);

  if (!origin || !destination) {
    return fail({
      code: "schedule-route-airport-missing",
      message: "Route airports must exist before scheduling."
    });
  }

  const matchesRouteForward =
    originId === route.originAirportId && destinationId === route.destinationAirportId;
  const matchesRouteReverse =
    originId === route.destinationAirportId && destinationId === route.originAirportId;
  if (!matchesRouteForward && !matchesRouteReverse) {
    return fail({
      code: "schedule-route-airports-mismatch",
      message: "Flight airports must match the referenced route's endpoints."
    });
  }

  const suitability = checkAircraftRouteSuitability(
    aircraftType,
    route.distanceNm,
    origin,
    destination
  );
  if (!suitability.ok) {
    return suitability;
  }

  const blockTimeMinutes = estimateBlockTimeMinutes(route.distanceNm, aircraftType.cruiseSpeedKtas);
  const operatingWindowEnd = departureMinutes + blockTimeMinutes + input.turnTimeMinutes;
  if (operatingWindowEnd > 1440) {
    return fail({
      code: "schedule-outside-operating-day",
      message: "The flight and its turn time must fit inside one 24-hour operating day."
    });
  }

  const candidate: ScheduledFlight = {
    id: `flight:${input.aircraftInstanceId.replace(/^aircraft:/, "")}-${input.routeId.replace(
      /^route:/,
      ""
    )}-${input.departureTimeLocal.replace(":", "")}-${originId.replace(/^airport:/, "")}` as FlightId,
    routeId: route.id,
    aircraftInstanceId: aircraftInstance.id,
    originAirportId: originId,
    destinationAirportId: destinationId,
    departureTimeLocal: input.departureTimeLocal,
    arrivalTimeLocal: fromMinutes(departureMinutes + blockTimeMinutes),
    blockTimeMinutes,
    turnTimeMinutes: input.turnTimeMinutes,
    daysOfOperation: input.daysOfOperation ?? DAILY_OPERATION_DAYS,
    status: "draft",
    warnings: []
  };

  const candidateWindow = getFlightWindow(candidate);
  const existingSchedules = save.schedules.filter(
    (schedule) => schedule.aircraftInstanceId === aircraftInstance.id
  );
  const allExistingFlights = [
    ...existingSchedules.flatMap((s) => s.flights),
    ...existingFlightsInBatch
  ];

  const overlapping = allExistingFlights.some((flight) => {
    const sharesOperatingDay = candidate.daysOfOperation.some((day) =>
      flight.daysOfOperation.includes(day)
    );
    const flightWindow = getFlightWindow(flight);
    if (!sharesOperatingDay || !candidateWindow || !flightWindow) {
      return false;
    }
    return candidateWindow.start < flightWindow.end && candidateWindow.end > flightWindow.start;
  });

  if (overlapping) {
    return fail({
      code: "schedule-overlap-detected",
      message: "Aircraft schedule overlaps an existing flight block."
    });
  }

  return ok(candidate);
};

export type RoundTripScheduleInput = {
  aircraftInstanceId: AircraftInstanceId;
  routeId: RouteId;
  firstDepartureTimeLocal: string;
  turnTimeMinutes: number;
};

/**
 * Creates a deterministic daily round-trip schedule for the Act 1 starter loop.
 *
 * @param save - Save state to inspect.
 * @param input - Round trip request.
 * @returns Structured success with a schedule containing outbound and inbound flights.
 */
export const createRoundTripSchedule = (
  save: SaveGame,
  input: RoundTripScheduleInput
): GameplayResult<AircraftSchedule> => {
  const route = save.routes.find((candidate) => candidate.id === input.routeId);
  if (!route) {
    return fail({
      code: "round-trip-route-invalid",
      message: "Round trip route not found.",
      entityId: input.routeId
    });
  }

  const outbound = validateScheduledFlight(save, {
    aircraftInstanceId: input.aircraftInstanceId,
    routeId: input.routeId,
    originAirportId: route.originAirportId,
    destinationAirportId: route.destinationAirportId,
    departureTimeLocal: input.firstDepartureTimeLocal,
    turnTimeMinutes: input.turnTimeMinutes
  });
  if (!outbound.ok) {
    return outbound;
  }

  const outboundDeparture = toMinutes(input.firstDepartureTimeLocal);
  if (outboundDeparture === undefined) {
    return fail({
      code: "round-trip-departure-invalid",
      message: "Round trip departure time is invalid."
    });
  }

  const inboundDepartureMinutes =
    outboundDeparture + outbound.value.blockTimeMinutes + input.turnTimeMinutes;
  const inbound = validateScheduledFlight(
    save,
    {
      aircraftInstanceId: input.aircraftInstanceId,
      routeId: input.routeId,
      originAirportId: route.destinationAirportId,
      destinationAirportId: route.originAirportId,
      departureTimeLocal: fromMinutes(inboundDepartureMinutes),
      turnTimeMinutes: input.turnTimeMinutes
    },
    [outbound.value]
  );

  if (!inbound.ok) {
    return inbound;
  }

  const scheduleId = scheduleIdFor(input.aircraftInstanceId, input.routeId);
  if (save.schedules.some((schedule) => schedule.id === scheduleId)) {
    return fail({
      code: "schedule-id-duplicate",
      message: "A schedule for this aircraft and route already exists.",
      entityId: scheduleId
    });
  }

  return ok({
    id: scheduleId,
    airlineId: save.airline.id as AirlineId,
    aircraftInstanceId: input.aircraftInstanceId,
    baseAirportId: save.airline.homeAirportId,
    flights: [outbound.value, inbound.value],
    status: "draft",
    warnings: []
  });
};

/**
 * Adds a schedule to save state and wires it back to the aircraft and route.
 *
 * @param save - Existing save state.
 * @param schedule - Schedule to append.
 * @returns Structured success with updated immutable state or duplicate errors.
 */
export const addScheduleToSave = (
  save: SaveGame,
  schedule: AircraftSchedule
): GameplayResult<SaveGame> => {
  if (save.schedules.some((existing) => existing.id === schedule.id)) {
    return fail({
      code: "schedule-id-duplicate",
      message: "Schedule ID already exists in the save.",
      entityId: schedule.id
    });
  }

  const routeIdsInSchedule = new Set(schedule.flights.map((f) => f.routeId));
  if (routeIdsInSchedule.size === 0) {
    return fail({
      code: "schedule-route-missing",
      message: "Schedule must contain at least one route-backed flight."
    });
  }

  return ok({
    ...save,
    routes: save.routes.map((route) =>
      routeIdsInSchedule.has(route.id)
        ? {
            ...route,
            assignedScheduleIds: [...new Set([...route.assignedScheduleIds, schedule.id])]
          }
        : route
    ),
    aircraft: save.aircraft.map((aircraft) =>
      aircraft.id === schedule.aircraftInstanceId
        ? { ...aircraft, assignedScheduleId: schedule.id }
        : aircraft
    ),
    schedules: [...save.schedules, schedule]
  });
};

export type ActOneRequirementCheck = {
  objectiveId: ObjectiveId;
  met: boolean;
  missingRequirements: string[];
  relatedRouteIds: RouteId[];
  relatedScheduleIds: ScheduleId[];
};

/**
 * Finds the objective ID associated with a specific requirement type.
 *
 * @param save - Save state to search.
 * @param requirementType - Type of requirement to find.
 * @returns Objective ID if found, otherwise undefined.
 */
/**
 * Finds the objective ID associated with a specific requirement type.
 *
 * @param save - Save state to search.
 * @param requirementType - Type of requirement to find.
 * @returns Objective ID if found, otherwise undefined.
 */
const objectiveIdByRequirementType = (
  save: SaveGame,
  requirementType: CareerObjective["requirements"][number]["type"]
) =>
  save.objectives.find((objective) =>
    objective.requirements.some((requirement) => requirement.type === requirementType)
  )?.id;

/**
 * Checks whether the "Choose the First Route" requirement is currently satisfied.
 *
 * @param save - Save state to inspect.
 * @returns Structured requirement status.
 */
export const checkChooseFirstRouteRequirement = (save: SaveGame): ActOneRequirementCheck => {
  const routeIds = getAirlineRoutes(save).map((route) => route.id);
  return {
    objectiveId:
      objectiveIdByRequirementType(save, "choose-route") ??
      ("objective:choose-first-route" as ObjectiveId),
    met: routeIds.length > 0,
    missingRequirements: routeIds.length > 0 ? [] : ["Create one valid founder route."],
    relatedRouteIds: routeIds,
    relatedScheduleIds: []
  };
};

/**
 * Checks whether the "Build the First Schedule" requirement is currently satisfied.
 *
 * @param save - Save state to inspect.
 * @returns Structured requirement status.
 */
export const checkBuildFirstScheduleRequirement = (save: SaveGame): ActOneRequirementCheck => {
  const schedules = save.schedules.filter((schedule) => schedule.flights.length >= 2);
  return {
    objectiveId:
      objectiveIdByRequirementType(save, "build-schedule") ??
      ("objective:build-first-schedule" as ObjectiveId),
    met: schedules.length > 0,
    missingRequirements:
      schedules.length > 0 ? [] : ["Create one valid round-trip aircraft schedule."],
    relatedRouteIds: schedules.flatMap((schedule) =>
      schedule.flights.map((flight) => flight.routeId)
    ),
    relatedScheduleIds: schedules.map((schedule) => schedule.id)
  };
};

/**
 * Options for overriding the default physical state of a newly created aircraft instance.
 */
export type AircraftInstanceOverrides = Partial<
  Pick<
    AircraftInstance,
    | "ageYears"
    | "flightHours"
    | "cycles"
    | "condition"
    | "cabinCondition"
    | "reliabilityModifier"
    | "residualValue"
  >
>;

/**
 * Core builder for creating a new AircraftInstance from template and option data.
 *
 * @param aircraftType - The base aircraft type template.
 * @param option - The acquisition structure chosen.
 * @param input - The unique instance identity (ID, registration, base).
 * @param overrides - Optional physical state overrides (age, condition, etc.).
 * @returns A fully populated aircraft instance.
 */
const buildAircraftInstance = (
  aircraftType: AircraftType,
  option: AcquisitionOption,
  input: AircraftInstanceInput,
  overrides: AircraftInstanceOverrides = {}
): AircraftInstance => ({
  id: input.id,
  aircraftTypeId: aircraftType.id,
  registration: input.registration,
  ageYears: overrides.ageYears ?? 0,
  flightHours: overrides.flightHours ?? 0,
  cycles: overrides.cycles ?? 0,
  condition: overrides.condition ?? option.condition ?? 100,
  cabinCondition: overrides.cabinCondition ?? option.cabinCondition ?? 100,
  reliabilityModifier:
    overrides.reliabilityModifier !== undefined
      ? overrides.reliabilityModifier
      : (option.reliabilityModifier ?? 0),
  maintenanceStatus: "available",
  ownership: {
    acquisitionType: option.acquisitionType,
    legalOwner: option.legalOwner,
    paymentResponsibleParty: option.paymentResponsibleParty,
    operationalControl: option.operationalControl,
    partnerId: option.partnerId,
    partnerContractId: option.partnerContractId,
    restrictedToContractIds: option.restrictedToContractIds,
    canBeRetainedAfterSeparation: option.canBeRetainedAfterSeparation,
    buyoutPrice: option.buyoutPrice,
    mustReturnOnSeparation: option.mustReturnOnSeparation
  },
  monthlyPayment: option.monthlyPayment,
  residualValue: overrides.residualValue ?? Math.round(aircraftType.purchasePrice * 0.72),
  assignedBase: input.assignedBase,
  contractRestrictions: option.restrictedToContractIds
});

/**
 * Creates an aircraft instance directly from a generated market acquisition option.
 *
 * @param aircraftType - The base aircraft type.
 * @param option - The specific market option.
 * @param input - The unique instance identity.
 * @returns A new aircraft instance.
 */
export const createAircraftInstanceFromAcquisition = (
  aircraftType: AircraftType,
  option: AcquisitionOption,
  input: AircraftInstanceInput
) => buildAircraftInstance(aircraftType, acquisitionOptionSchema.parse(option), input);

/**
 * Creates a starting aircraft instance with Act 1 specific wear and tear.
 *
 * @param aircraftType - The base aircraft type.
 * @param input - The unique instance identity.
 * @returns A new starter aircraft instance.
 */
export const createStartingAircraftInstance = (
  aircraftType: AircraftType,
  input: AircraftInstanceInput
) => buildStarterAircraftInstance(aircraftType, input);

/**
 * Creates a used aircraft instance with physical state derived from its history.
 *
 * @param aircraftType - The base aircraft type.
 * @param input - The used aircraft physical and identity data.
 * @returns A new used aircraft instance.
 */
export const createUsedAircraftInstance = (
  aircraftType: AircraftType,
  input: UsedAircraftInput
) => {
  const agePenalty = Math.floor(input.ageYears / 4);
  const conditionPenalty = Math.max(0, Math.floor((100 - input.condition) / 8));
  const reliabilityModifier = -Math.min(35, agePenalty + conditionPenalty);

  return buildAircraftInstance(
    aircraftType,
    {
      acquisitionType: "used-purchase",
      upfrontCost: Math.round(aircraftType.purchasePrice * (input.condition / 100) * 0.82),
      monthlyPayment: 0,
      deliveryTimeDays: 0,
      condition: input.condition,
      cabinCondition: input.cabinCondition,
      reliabilityModifier,
      legalOwner: "player-airline",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      restrictedToContractIds: [],
      canBeRetainedAfterSeparation: true,
      mustReturnOnSeparation: false
    },
    input,
    {
      ageYears: input.ageYears,
      flightHours: input.flightHours,
      cycles: input.cycles,
      residualValue: Math.round(aircraftType.purchasePrice * (input.condition / 100) * 0.55)
    }
  );
};

/**
 * Creates a leased aircraft instance (operating, wet, or finance).
 *
 * @param aircraftType - The base aircraft type.
 * @param input - The unique instance identity.
 * @param acquisitionType - The specific lease structure (defaults to operating-lease).
 * @returns A new leased aircraft instance.
 */
export const createLeasedAircraftInstance = (
  aircraftType: AircraftType,
  input: AircraftInstanceInput,
  acquisitionType: "operating-lease" | "wet-lease" | "finance-lease" = "operating-lease"
) =>
  buildAircraftInstance(
    aircraftType,
    {
      acquisitionType,
      upfrontCost: Math.round(aircraftType.monthlyLeasePrice * 2),
      monthlyPayment:
        acquisitionType === "wet-lease"
          ? Math.round(aircraftType.monthlyLeasePrice * 1.85)
          : aircraftType.monthlyLeasePrice,
      deliveryTimeDays: Math.max(14, Math.ceil(aircraftType.deliveryTimeDays * 0.2)),
      condition: 92,
      cabinCondition: 88,
      reliabilityModifier: 1,
      legalOwner: acquisitionType === "finance-lease" ? "player-airline" : "lessor",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      restrictedToContractIds: [],
      canBeRetainedAfterSeparation: acquisitionType === "finance-lease",
      mustReturnOnSeparation: acquisitionType !== "finance-lease"
    },
    input,
    {
      ageYears: 3,
      flightHours: 900,
      cycles: 540,
      residualValue: Math.round(aircraftType.purchasePrice * 0.68)
    }
  );

export type RelationshipIssue = {
  path: string;
  message: string;
};

/**
 * Helper to check if a value exists in a set.
 *
 * @param values - The set of values to check against.
 * @param value - The value to look for.
 * @returns True if the value exists in the set.
 */
const has = <T extends string>(values: ReadonlySet<T>, value: T) => values.has(value);

type ValidationContext = {
  airports: ReadonlySet<string>;
  manufacturers: ReadonlySet<string>;
  aircraftTypes: ReadonlySet<string>;
  aircraft: ReadonlySet<string>;
  routes: ReadonlySet<string>;
  schedules: ReadonlySet<string>;
  contracts: ReadonlySet<string>;
  objectives: ReadonlySet<string>;
  objectiveProgress: ReadonlySet<string>;
  unlocks: ReadonlySet<string>;
  messages: ReadonlySet<string>;
  knownAirports: ReadonlySet<string>;
  unlockedAirports: ReadonlySet<string>;
};

/**
 * Validates the relationships for the airline and its basic references.
 *
 * @param save - The save game to validate.
 * @param ctx - The validation context containing lookup sets.
 * @param issues - The list of issues to append to.
 */
const validateAirline = (save: SaveGame, ctx: ValidationContext, issues: RelationshipIssue[]) => {
  if (!has(ctx.airports, save.airline.homeAirportId)) {
    issues.push({
      path: "airline.homeAirportId",
      message: "Airline home airport must exist in save airports."
    });
  }

  if (save.trackedObjectiveId && !has(ctx.objectives, save.trackedObjectiveId)) {
    issues.push({
      path: "trackedObjectiveId",
      message: "Tracked objective must exist in save objectives."
    });
  }

  if (
    save.airline.activeTrackedObjectiveId &&
    !has(ctx.objectives, save.airline.activeTrackedObjectiveId)
  ) {
    issues.push({
      path: "airline.activeTrackedObjectiveId",
      message: "Airline active tracked objective must exist in save objectives."
    });
  }

  const airlineLists: Array<{
    ids: string[];
    path: string;
    set: ReadonlySet<string>;
    label: string;
  }> = [
    {
      ids: save.airline.aircraftIds,
      path: "airline.aircraftIds",
      set: ctx.aircraft,
      label: "aircraft"
    },
    {
      ids: save.airline.routeIds,
      path: "airline.routeIds",
      set: ctx.routes,
      label: "route"
    },
    {
      ids: save.airline.contractIds,
      path: "airline.contractIds",
      set: ctx.contracts,
      label: "contract"
    },
    {
      ids: save.airline.objectiveProgressIds,
      path: "airline.objectiveProgressIds",
      set: ctx.objectiveProgress,
      label: "objective progress"
    },
    {
      ids: save.airline.featureUnlocks,
      path: "airline.featureUnlocks",
      set: ctx.unlocks,
      label: "unlock"
    }
  ];

  for (const list of airlineLists) {
    for (const id of list.ids) {
      if (!has(list.set, id)) {
        issues.push({
          path: list.path,
          message: `Airline ${list.label} reference is missing: ${id}`
        });
      }
    }
  }
};

/**
 * Validates the relationships for aircraft types and aircraft instances.
 *
 * @param save - The save game to validate.
 * @param ctx - The validation context containing lookup sets.
 * @param issues - The list of issues to append to.
 */
const validateAircraftEntities = (
  save: SaveGame,
  ctx: ValidationContext,
  issues: RelationshipIssue[]
) => {
  for (const type of save.aircraftTypes) {
    if (!has(ctx.manufacturers, type.manufacturerId)) {
      issues.push({
        path: `aircraftTypes.${type.id}.manufacturerId`,
        message: "Aircraft type manufacturer must exist."
      });
    }
  }

  for (const item of save.aircraft) {
    if (!has(ctx.aircraftTypes, item.aircraftTypeId)) {
      issues.push({
        path: `aircraft.${item.id}.aircraftTypeId`,
        message: "Aircraft instance type must exist."
      });
    }
    if (!has(ctx.airports, item.assignedBase)) {
      issues.push({
        path: `aircraft.${item.id}.assignedBase`,
        message: "Aircraft assigned base must exist."
      });
    }
    if (item.assignedScheduleId && !has(ctx.schedules, item.assignedScheduleId)) {
      issues.push({
        path: `aircraft.${item.id}.assignedScheduleId`,
        message: "Aircraft assigned schedule must exist."
      });
    }

    // Validate ownership references
    if (item.ownership.partnerContractId && !has(ctx.contracts, item.ownership.partnerContractId)) {
      issues.push({
        path: `aircraft.${item.id}.ownership.partnerContractId`,
        message: "Aircraft ownership partner contract must exist."
      });
    }

    for (const id of item.ownership.restrictedToContractIds) {
      if (!has(ctx.contracts, id)) {
        issues.push({
          path: `aircraft.${item.id}.ownership.restrictedToContractIds`,
          message: `Aircraft ownership contract restriction is missing: ${id}`
        });
      }
    }

    for (const id of item.contractRestrictions) {
      if (!has(ctx.contracts, id)) {
        issues.push({
          path: `aircraft.${item.id}.contractRestrictions`,
          message: `Aircraft contract restriction is missing: ${id}`
        });
      }
    }
  }
};

/**
 * Validates the relationships for routes, schedules, and individual flights.
 *
 * @param save - The save game to validate.
 * @param ctx - The validation context containing lookup sets.
 * @param issues - The list of issues to append to.
 */
const validateRoutesAndSchedules = (
  save: SaveGame,
  ctx: ValidationContext,
  issues: RelationshipIssue[]
) => {
  for (const route of save.routes) {
    if (!has(ctx.airports, route.originAirportId)) {
      issues.push({
        path: `routes.${route.id}.originAirportId`,
        message: "Route origin airport must exist."
      });
    }
    if (!has(ctx.airports, route.destinationAirportId)) {
      issues.push({
        path: `routes.${route.id}.destinationAirportId`,
        message: "Route destination airport must exist."
      });
    }
    for (const id of route.assignedScheduleIds) {
      if (!has(ctx.schedules, id)) {
        issues.push({
          path: `routes.${route.id}.assignedScheduleIds`,
          message: `Route schedule reference is missing: ${id}`
        });
      }
    }
    for (const id of route.relatedContractIds) {
      if (!has(ctx.contracts, id)) {
        issues.push({
          path: `routes.${route.id}.relatedContractIds`,
          message: `Route related contract reference is missing: ${id}`
        });
      }
    }
  }

  for (const schedule of save.schedules) {
    if (!has(ctx.aircraft, schedule.aircraftInstanceId)) {
      issues.push({
        path: `schedules.${schedule.id}.aircraftInstanceId`,
        message: "Schedule aircraft must exist."
      });
    }
    if (!has(ctx.airports, schedule.baseAirportId)) {
      issues.push({
        path: `schedules.${schedule.id}.baseAirportId`,
        message: "Schedule base airport must exist."
      });
    }
    for (const flight of schedule.flights) {
      if (!has(ctx.routes, flight.routeId)) {
        issues.push({
          path: `schedules.${schedule.id}.flights.${flight.id}.routeId`,
          message: "Scheduled flight route must exist."
        });
      }
      if (!has(ctx.aircraft, flight.aircraftInstanceId)) {
        issues.push({
          path: `schedules.${schedule.id}.flights.${flight.id}.aircraftInstanceId`,
          message: "Scheduled flight aircraft must exist."
        });
      }
    }
  }
};

/**
 * Validates the relationships for contracts and objective progress.
 *
 * @param save - The save game to validate.
 * @param ctx - The validation context containing lookup sets.
 * @param issues - The list of issues to append to.
 */
const validateContractsAndProgress = (
  save: SaveGame,
  ctx: ValidationContext,
  issues: RelationshipIssue[]
) => {
  for (const contract of save.contracts) {
    if (contract.relatedRouteId && !has(ctx.routes, contract.relatedRouteId)) {
      issues.push({
        path: `contracts.${contract.id}.relatedRouteId`,
        message: "Contract route must exist."
      });
    }
    if (contract.trackableObjectiveId && !has(ctx.objectives, contract.trackableObjectiveId)) {
      issues.push({
        path: `contracts.${contract.id}.trackableObjectiveId`,
        message: "Contract trackable objective must exist."
      });
    }
    for (const id of contract.relatedAirportIds) {
      if (!has(ctx.airports, id)) {
        issues.push({
          path: `contracts.${contract.id}.relatedAirportIds`,
          message: `Contract related airport reference is missing: ${id}`
        });
      }
    }
    for (const req of contract.requirements) {
      if (req.routeId && !has(ctx.routes, req.routeId)) {
        issues.push({
          path: `contracts.${contract.id}.requirements`,
          message: `Contract requirement route reference is missing: ${req.routeId}`
        });
      }
      for (const airportId of req.airportIds) {
        if (!has(ctx.airports, airportId)) {
          issues.push({
            path: `contracts.${contract.id}.requirements`,
            message: `Contract requirement airport reference is missing: ${airportId}`
          });
        }
      }
    }
  }

  for (const progress of save.objectiveProgress) {
    if (!has(ctx.objectives, progress.objectiveId)) {
      issues.push({
        path: `objectiveProgress.${progress.id}.objectiveId`,
        message: "Objective progress target must exist."
      });
    }
  }
};

/**
 * Validates the relationships for top-level save game collections.
 *
 * @param save - The save game to validate.
 * @param ctx - The validation context containing lookup sets.
 * @param issues - The list of issues to append to.
 */
const validateSaveCollections = (
  save: SaveGame,
  ctx: ValidationContext,
  issues: RelationshipIssue[]
) => {
  for (const id of save.knownAirportIds) {
    if (!has(ctx.airports, id)) {
      issues.push({
        path: "knownAirportIds",
        message: `Known airport reference is missing: ${id}`
      });
    }
  }

  for (const id of save.unlockedAirportIds) {
    if (!has(ctx.airports, id)) {
      issues.push({
        path: "unlockedAirportIds",
        message: `Unlocked airport reference is missing: ${id}`
      });
    }
  }

  for (const message of save.inboxMessages) {
    if (message.relatedObjectiveId && !has(ctx.objectives, message.relatedObjectiveId)) {
      issues.push({
        path: `inboxMessages.${message.id}.relatedObjectiveId`,
        message: "Inbox message objective must exist."
      });
    }
    if (message.relatedContractId && !has(ctx.contracts, message.relatedContractId)) {
      issues.push({
        path: `inboxMessages.${message.id}.relatedContractId`,
        message: "Inbox message contract must exist."
      });
    }
    if (message.relatedRouteId && !has(ctx.routes, message.relatedRouteId)) {
      issues.push({
        path: `inboxMessages.${message.id}.relatedRouteId`,
        message: "Inbox message route must exist."
      });
    }
    if (message.relatedAircraftId && !has(ctx.aircraft, message.relatedAircraftId)) {
      issues.push({
        path: `inboxMessages.${message.id}.relatedAircraftId`,
        message: "Inbox message aircraft must exist."
      });
    }
    if (message.rewardUnlockId && !has(ctx.unlocks, message.rewardUnlockId)) {
      issues.push({
        path: `inboxMessages.${message.id}.rewardUnlockId`,
        message: "Inbox message reward unlock must exist."
      });
    }
  }

  for (const report of save.reports) {
    for (const change of report.aircraftConditionChanges) {
      if (!has(ctx.aircraft, change.aircraftId)) {
        issues.push({
          path: `reports.${report.id}.aircraftConditionChanges`,
          message: `Report aircraft reference is missing: ${change.aircraftId}`
        });
      }
    }
  }
};

/**
 * Validates the save-state wrappers that mirror top-level save collections.
 *
 * @param save - The save game being validated.
 * @param ctx - The lookup context for cross-reference checks.
 * @param issues - The list of issues to append to.
 */
const validateDerivedSaveState = (
  save: SaveGame,
  ctx: ValidationContext,
  issues: RelationshipIssue[]
) => {
  for (const id of save.inboxState.messageIds) {
    if (!has(ctx.messages, id)) {
      issues.push({
        path: "inboxState.messageIds",
        message: `Inbox state message reference is missing: ${id}`
      });
    }
  }

  for (const id of save.inboxState.unreadMessageIds) {
    if (!has(ctx.messages, id)) {
      issues.push({
        path: "inboxState.unreadMessageIds",
        message: `Inbox state unread message reference is missing: ${id}`
      });
    }
  }

  if (
    save.objectiveState.trackedObjectiveId &&
    !has(ctx.objectives, save.objectiveState.trackedObjectiveId)
  ) {
    issues.push({
      path: "objectiveState.trackedObjectiveId",
      message: "Objective state tracked objective must exist in save objectives."
    });
  }

  for (const id of save.objectiveState.activeObjectiveIds) {
    if (!has(ctx.objectives, id)) {
      issues.push({
        path: "objectiveState.activeObjectiveIds",
        message: `Objective state active objective reference is missing: ${id}`
      });
    }
  }

  for (const id of save.objectiveState.completedObjectiveIds) {
    if (!has(ctx.objectives, id)) {
      issues.push({
        path: "objectiveState.completedObjectiveIds",
        message: `Objective state completed objective reference is missing: ${id}`
      });
    }
  }

  for (const id of save.objectiveState.objectiveProgressIds) {
    if (!has(ctx.objectiveProgress, id)) {
      issues.push({
        path: "objectiveState.objectiveProgressIds",
        message: `Objective state progress reference is missing: ${id}`
      });
    }
  }

  for (const transaction of save.financeState.transactionHistory) {
    if (transaction.relatedAircraftId && !has(ctx.aircraft, transaction.relatedAircraftId)) {
      issues.push({
        path: `financeState.transactionHistory.${transaction.id}.relatedAircraftId`,
        message: "Finance state transaction aircraft must exist."
      });
    }

    if (transaction.relatedContractId && !has(ctx.contracts, transaction.relatedContractId)) {
      issues.push({
        path: `financeState.transactionHistory.${transaction.id}.relatedContractId`,
        message: "Finance state transaction contract must exist."
      });
    }

    if (transaction.relatedRouteId && !has(ctx.routes, transaction.relatedRouteId)) {
      issues.push({
        path: `financeState.transactionHistory.${transaction.id}.relatedRouteId`,
        message: "Finance state transaction route must exist."
      });
    }
  }
};

/**
 * Validates the referential integrity of a save game object.
 * Checks that all ID references (e.g., aircraftTypeId on an Aircraft) point to
 * an existing entity within the same save game.
 *
 * @param save - The save game object to validate.
 * @returns An array of relationship issues found, or an empty array if all references are valid.
 */
export const validateSaveGameRelationships = (save: SaveGame): RelationshipIssue[] => {
  const issues: RelationshipIssue[] = [];
  const ctx: ValidationContext = {
    airports: new Set(save.airports.map((airport) => airport.id)),
    manufacturers: new Set(save.aircraftManufacturers.map((manufacturer) => manufacturer.id)),
    aircraftTypes: new Set(save.aircraftTypes.map((type) => type.id)),
    aircraft: new Set(save.aircraft.map((item) => item.id)),
    routes: new Set(save.routes.map((route) => route.id)),
    schedules: new Set(save.schedules.map((schedule) => schedule.id)),
    contracts: new Set(save.contracts.map((contract) => contract.id)),
    objectives: new Set(save.objectives.map((objective) => objective.id)),
    objectiveProgress: new Set(save.objectiveProgress.map((progress) => progress.id)),
    unlocks: new Set(save.featureUnlocks.map((unlock) => unlock.id)),
    messages: new Set(save.inboxMessages.map((message) => message.id)),
    knownAirports: new Set(save.knownAirportIds),
    unlockedAirports: new Set(save.unlockedAirportIds)
  };

  validateAirline(save, ctx, issues);
  validateAircraftEntities(save, ctx, issues);
  validateRoutesAndSchedules(save, ctx, issues);
  validateContractsAndProgress(save, ctx, issues);
  validateSaveCollections(save, ctx, issues);
  validateDerivedSaveState(save, ctx, issues);

  return issues;
};

type StarterAirport = (typeof starterAirportCatalogEntries)[number];

/**
 * Maps the detailed curated runway class of a starter airport to the broader aircraft capability class.
 *
 * @param runwayClass - The specific curated runway class (e.g., 'small', 'medium').
 * @returns The general capability class for aircraft assignment (e.g., 'short', 'regional').
 */
const mapStarterRunwayClass = (runwayClass: StarterAirport["curated"]["runwayClass"]) => {
  switch (runwayClass) {
    case "tiny":
    case "small":
      return "short";
    case "medium":
      return "regional";
    case "large":
      return "mainline";
    case "heavy":
      return "heavy";
    default:
      return "regional";
  }
};

/**
 * Issue returned when validating whether an airport can be used as the starter base.
 */
export type StarterAirportEligibilityIssue = RelationshipIssue;

/**
 * Issue returned when validating whether an aircraft type can be used as the starter aircraft.
 */
export type StarterAircraftEligibilityIssue = RelationshipIssue;

/**
 * Options for building a new airline save.
 */
export type CreateNewAirlineSaveOptions = {
  userId: SaveGame["userId"];
  airlineName: string;
  founderName: string;
  starterAirportId?: AirportId;
  starterAircraftTypeId?: AircraftTypeId;
  simulationPaceId?: SimulationPace["id"];
  difficulty?: Difficulty;
  createdAt?: string;
  currentGameTime?: string;
  paused?: boolean;
  airlineShortName?: string;
  airlineCallsign?: string;
  airlineCode: string;
  primaryMarketArea?: string;
  brandingSeed?: string;
  /** Optional player-chosen livery persisted on the airline record. */
  livery?: AirlineLivery;
  founderBackgroundArchetype?: string;
  founderReputationModifier?: number;
  founderFinanceModifier?: number;
  aircraftRegistration?: string;
  saveId?: SaveId;
};

const DEFAULT_BOOTSTRAP_DIFFICULTY: Difficulty = "standard";
const DEFAULT_BOOTSTRAP_PACE: SimulationPace["id"] = "standard";

/**
 * Returns the starter-airport validation issues for a candidate airport.
 *
 * @param airport - Candidate airport from the starter airport catalog.
 * @returns An array of validation issues. Empty means the airport is eligible.
 */
export const validateStarterAirportEligibility = (
  airport: StarterAirport
): StarterAirportEligibilityIssue[] => {
  const issues: StarterAirportEligibilityIssue[] = [];

  if (!airport.flags.startingAirportEligible) {
    issues.push({
      path: airport.id,
      message: "Starter airport must be marked starter-airport-eligible."
    });
  }

  if (!airport.flags.supportsFounderAircraft) {
    issues.push({
      path: airport.id,
      message: "Starter airport must support founder aircraft."
    });
  }

  if (airport.flags.isExcluded) {
    issues.push({
      path: airport.id,
      message: "Starter airport cannot be excluded."
    });
  }

  if (airport.flags.isDeferred) {
    issues.push({
      path: airport.id,
      message: "Starter airport cannot be deferred."
    });
  }

  if (!airport.flags.isPlayable) {
    issues.push({
      path: airport.id,
      message: "Starter airport must be playable."
    });
  }

  return issues;
};

/**
 * Returns the starter-aircraft validation issues for a candidate aircraft type.
 *
 * @param aircraftType - Candidate starter aircraft type.
 * @param starterAirport - Selected starter airport for runway compatibility checks.
 * @returns An array of validation issues. Empty means the aircraft is eligible.
 */
export const validateStarterAircraftEligibility = (
  aircraftType: AircraftType,
  starterAirport: StarterAirport
): StarterAircraftEligibilityIssue[] => {
  const issues: StarterAircraftEligibilityIssue[] = [];

  if (!aircraftType.starterAircraft) {
    issues.push({
      path: aircraftType.id,
      message: "Starter aircraft must be flagged as starter aircraft."
    });
  }

  if (!aircraftType.act1Allowed) {
    issues.push({
      path: aircraftType.id,
      message: "Starter aircraft must be allowed in Act 1."
    });
  }

  if (
    !isRunwayCompatible(aircraftType, mapStarterRunwayClass(starterAirport.curated.runwayClass))
  ) {
    issues.push({
      path: aircraftType.id,
      message: "Starter aircraft must be compatible with the selected starter airport."
    });
  }

  return issues;
};

/**
 * Converts a string into a URL-friendly slug.
 *
 * @param value - The string to slugify.
 * @returns A safe slug string.
 */
const slugify = (value: string) => {
  const chars = value.toLowerCase().split("");
  const filtered = chars.map((c) => (/[a-z0-9]/.test(c) ? c : "-"));
  return filtered.join("").split("-").filter(Boolean).join("-");
};

/**
 * Resolves a difficulty level to its specific preset configuration.
 *
 * @param difficulty - The desired difficulty level.
 * @returns The matching difficulty preset or the default fallback.
 */
const chooseDifficultyPreset = (difficulty: Difficulty) => {
  const preset =
    starterDifficultyPresetCatalog.find((p) => p.id === difficulty) ??
    starterDifficultyPresetCatalog.find((p) => p.id === DEFAULT_BOOTSTRAP_DIFFICULTY);
  return preset ?? starterDifficultyPresetCatalog[0];
};

/**
 * Resolves a simulation pace ID to its specific pace configuration.
 *
 * @param paceId - The desired simulation pace ID.
 * @returns The matching simulation pace or the default fallback.
 */
const chooseSimulationPace = (paceId: SimulationPace["id"]) => {
  const pace =
    starterSimulationPaceCatalog.find((p) => p.id === paceId) ??
    starterSimulationPaceCatalog.find((p) => p.id === DEFAULT_BOOTSTRAP_PACE);
  return pace ?? starterSimulationPaceCatalog[0];
};

/**
 * Resolves the starter airport, validating its eligibility.
 *
 * @param starterAirportId - The optional specific airport ID requested.
 * @returns A validated starter airport record.
 * @throws Error if the requested airport is invalid or unplayable.
 */
const chooseStarterAirport = (starterAirportId?: AirportId) => {
  const airport =
    starterAirportId === undefined
      ? starterAirportCatalogEntries.find((candidate) => candidate.flags.startingAirportEligible)
      : starterAirportCatalogEntries.find((candidate) => candidate.id === starterAirportId);

  if (!airport) {
    throw new Error(
      starterAirportId
        ? `Starter airport not found: ${starterAirportId}`
        : "No starter airports are available."
    );
  }

  const issues = validateStarterAirportEligibility(airport);
  // Defensive guard for corrupted static starter catalogs, which game-data tests validate.
  /* v8 ignore next -- @preserve */
  if (issues.length > 0) {
    throw new Error(issues.map((issue) => issue.message).join("; "));
  }

  return airport;
};

/**
 * Resolves the starter aircraft type, validating its eligibility against the base.
 *
 * @param starterAirport - The chosen starter airport.
 * @param aircraftTypeId - The optional specific aircraft type ID requested.
 * @returns A validated starter aircraft type.
 * @throws Error if the requested aircraft is invalid or incompatible with the airport.
 */
const chooseStarterAircraftType = (
  starterAirport: StarterAirport,
  aircraftTypeId?: AircraftTypeId
) => {
  const aircraftType =
    aircraftTypeId === undefined
      ? listStarterAircraft(starterAircraftTypesCatalog)[0]
      : findAircraftById(starterAircraftTypesCatalog, aircraftTypeId);

  if (!aircraftType) {
    throw new Error(
      aircraftTypeId
        ? `Starter aircraft not found: ${aircraftTypeId}`
        : "No starter aircraft are available."
    );
  }

  const issues = validateStarterAircraftEligibility(aircraftType, starterAirport);
  if (issues.length > 0) {
    throw new Error(issues.map((issue) => issue.message).join("; "));
  }

  return aircraftType;
};

/**
 * Derives a default short name from a full airline name by stripping common suffixes.
 *
 * @param airlineName - The full name of the airline.
 * @returns A shortened, readable brand name.
 */
const deriveAirlineShortName = (airlineName: string) => {
  const suffixes = ["air", "aviation", "airline", "airlines", "aeronautics"];
  const words = airlineName.split(/\s/);
  const filteredWords = words.filter((word) => !suffixes.includes(word.toLowerCase()));
  const cleanedName = filteredWords.join(" ").trim();
  return cleanedName || airlineName.trim();
};

/**
 * Builds a default callsign from the short name.
 *
 * @param shortName - The derived short name of the airline.
 * @returns A capitalized callsign string.
 */
const buildAirlineCallsign = (shortName: string) => shortName.toUpperCase();

/**
 * Builds a deterministic seed string for procedural brand/livery generation.
 *
 * @param airlineName - The airline's full name.
 * @param founderName - The founder's name.
 * @param airportId - The starting airport ID.
 * @returns A deterministic seed string.
 */
const buildBrandingSeed = (airlineName: string, founderName: string, airportId: AirportId) =>
  `${slugify(airlineName)}:${slugify(founderName)}:${airportId}`;

/**
 * Shifts an ISO date string forward by a given number of minutes.
 *
 * @param timestamp - The base ISO 8601 string.
 * @param minutes - The number of minutes to add.
 * @returns A new shifted ISO 8601 string.
 */
const shiftIsoDateTime = (timestamp: string, minutes: number) =>
  new Date(new Date(timestamp).getTime() + minutes * 60_000).toISOString();

/**
 * Builds a predictable ID for a generated inbox message.
 *
 * @param saveIdOrSlug - The save ID string.
 * @param templateId - The source template ID for the message.
 * @param index - The message sequence index.
 * @returns A unique inbox message ID.
 */
const buildInboxMessageId = (saveIdOrSlug: string, templateId: string, index: number) => {
  const saveSlug = saveIdOrSlug.replace(/^save:/, "");
  const templateName = templateId.split(":")[1] ?? `message-${index + 1}`;
  return `message:${saveSlug}-${slugify(templateName)}`;
};

/**
 * Builds a predictable ID for objective progress tracking.
 *
 * @param objectiveId - The target objective ID.
 * @returns A unique objective progress ID.
 */
const buildObjectiveProgressId = (objectiveId: ObjectiveId) =>
  objectiveId.replace(/^objective:/, "objective-progress:") as ObjectiveProgressId;

/**
 * Returns the configured default Act 1 objective from the content catalog.
 *
 * @param objectives - The available Act 1 objective definitions.
 * @returns The configured default tracked objective.
 * @throws Error if the content catalog is missing its default objective.
 */
const chooseDefaultActOneObjective = (objectives: readonly CareerObjective[]) => {
  const objective = objectives.find(
    (candidate) => candidate.id === ACT_ONE_DEFAULT_TRACKED_OBJECTIVE_ID
  );

  if (!objective) {
    throw new Error(`Default Act 1 objective is missing: ${ACT_ONE_DEFAULT_TRACKED_OBJECTIVE_ID}`);
  }

  return objective;
};

/**
 * Builds the initial progress entry for a tracked objective.
 *
 * @param objective - The target objective.
 * @param index - The order index of the objective in the starter sequence.
 * @param createdAt - The save creation timestamp.
 * @returns An objective progress record.
 */
const buildObjectiveProgressEntry = (
  objective: CareerObjective,
  index: number,
  createdAt: string
): ObjectiveProgress => ({
  id: buildObjectiveProgressId(objective.id),
  objectiveId: objective.id,
  status: index === 0 ? "active" : "locked",
  requirementProgress: objective.requirements.reduce<Record<string, number>>(
    (progress, requirement) => {
      progress[requirement.id] = 0;
      return progress;
    },
    {}
  ),
  startedAt: index === 0 ? createdAt : undefined,
  completedAt: undefined
});

/**
 * Builds the starting inbox messages from the catalog templates.
 *
 * @param saveSlug - The slugified save ID.
 * @param createdAt - The save creation timestamp.
 * @returns An array of generated inbox messages.
 */
const buildInboxMessages = (saveSlug: string, createdAt: string): InboxMessage[] =>
  initialInboxMessages.map((template, index) => ({
    ...template,
    id: buildInboxMessageId(saveSlug, template.id, index),
    createdAt: shiftIsoDateTime(createdAt, index * 3 + 1),
    read: false,
    archived: false
  })) as unknown as InboxMessage[];

/**
 * Lists the feature unlock IDs available at the start of Act 1.
 *
 * @returns Starting feature unlock IDs for a new save.
 */
const buildStartingFeatureUnlockIds = () =>
  getActOneStartingFeatureUnlocks().map((unlock) => unlock.id);

/**
 * Builds a deterministic ID for a new save game.
 *
 * @param airlineName - The user-provided airline name.
 * @param airportId - The chosen starting airport ID.
 * @returns A unique save ID.
 */
const buildSaveId = (airlineName: string, airportId: AirportId) =>
  `save:${slugify(airlineName)}-${airportId.replace(/^airport:/, "")}` as SaveId;

/**
 * Builds the airport access for a new career.
 *
 * Every reviewed airport is known and embedded in the save, so the map and routes can reach it.
 * Only airports whose class is open in Act 1 are unlocked. Starting airports are always community
 * or regional, so the starting airport is unlocked too. Metro, major and global airports stay
 * known but locked until progression opens them.
 *
 * @returns Known and unlocked airport IDs for the new save.
 */
const buildStarterAirportAccess = () => {
  const knownAirportIds = starterSaveAirports.map((airport) => airport.id);
  const unlockedAirportIds = starterSaveAirports
    .filter((airport) => ACT_ONE_OPEN_AIRPORT_CLASSES.includes(airport.airportClass))
    .map((airport) => airport.id);
  return { knownAirportIds, unlockedAirportIds };
};

/**
 * Bootstraps the initial finance state for a new save.
 *
 * @param startingCash - The initial cash provided by the difficulty preset.
 * @param preset - The selected difficulty preset.
 * @returns The initialized finance state.
 */
const buildFinanceState = (startingCash: number, preset: DifficultyPreset): FinanceState => ({
  currentCash: startingCash,
  startingLoanBalance: 0,
  recurringObligations: [
    {
      id: "obligation:maintenance-reserve",
      label: "Maintenance reserve",
      amount: Math.max(0, Math.round(startingCash * 0.12 + preset.maintenanceForgiveness * 1_000)),
      cadence: "monthly"
    },
    {
      id: "obligation:overhead",
      label: "Operations overhead",
      amount: Math.max(0, Math.round(startingCash * 0.04 * preset.fuelCostMultiplier)),
      cadence: "monthly"
    }
  ],
  maintenanceReserve: Math.max(
    0,
    Math.round(startingCash * 0.12 + preset.maintenanceForgiveness * 1_000)
  ),
  transactionHistory: []
});

/**
 * Bootstraps the top-level simulation configuration.
 *
 * @param createdAt - The save creation timestamp.
 * @param currentGameTime - The target starting game time.
 * @param difficulty - The chosen difficulty level.
 * @param simulationPaceId - The chosen simulation pace.
 * @param paused - Whether the simulation should start paused.
 * @returns The initialized simulation configuration.
 */
/**
 * Bootstraps the top-level simulation configuration.
 *
 * @param createdAt - The save creation timestamp.
 * @param currentGameTime - The target starting game time.
 * @param difficulty - The chosen difficulty level.
 * @param simulationPaceId - The chosen simulation pace.
 * @param paused - Whether the simulation should start paused.
 * @returns The initialized simulation configuration.
 */
const buildSimulationConfig = (
  createdAt: string,
  currentGameTime: string,
  difficulty: Difficulty,
  simulationPaceId: SimulationPace["id"],
  paused: boolean
): SimulationConfig => ({
  simulationPaceId,
  difficulty,
  createdAt,
  lastPlayedAt: createdAt,
  currentGameTime,
  paused
});

/**
 * Bootstraps the lightweight profile for the founder.
 *
 * @param founderName - The requested name for the founder.
 * @param options - Additional options overriding the default founder modifiers.
 * @returns The initialized founder profile.
 */
const buildFounderProfile = (
  founderName: string,
  options: Pick<
    CreateNewAirlineSaveOptions,
    "founderBackgroundArchetype" | "founderFinanceModifier" | "founderReputationModifier"
  >
): FounderProfile => ({
  id: `founder:${slugify(founderName)}` as FounderProfile["id"],
  name: founderName,
  backgroundArchetype: options.founderBackgroundArchetype,
  reputationModifier: options.founderReputationModifier ?? 0,
  financeModifier: options.founderFinanceModifier ?? 0
});

/**
 * Bootstraps the initial story and relationship state.
 *
 * @param objective - The first active objective tracking the initial story chapter.
 * @returns The initialized story state.
 */
const buildStoryState = (objective: CareerObjective): StoryState => ({
  currentAct: "act1",
  currentChapter: "founder-operator",
  flags: [
    "act1-started",
    objective.id.startsWith("objective:") ? objective.id : `objective:${objective.id}`
  ],
  majorDecisions: [],
  partnerRelationships: []
});

/**
 * Bootstraps the initial active objective state.
 *
 * @param objective - The first active objective to track.
 * @returns The initialized objective tracking state.
 */
const buildObjectiveState = (objective: CareerObjective): ObjectiveState => ({
  trackedObjectiveId: objective.id,
  activeObjectiveIds: [objective.id],
  completedObjectiveIds: [],
  objectiveProgressIds: [buildObjectiveProgressId(objective.id)],
  actId: "act1",
  chapterId: "founder-operator",
  storyFlags: [
    "act1-started",
    objective.id.startsWith("objective:") ? objective.id : `objective:${objective.id}`
  ]
});

/**
 * Bootstraps the airline's identity and branding fields.
 *
 * @param airlineName - The user-provided full airline name.
 * @param founderName - The user-provided founder name.
 * @param starterAirport - The chosen starting airport.
 * @param options - Explicit overrides for short name, callsign, and code.
 * @returns The initialized airline identity payload.
 */
const buildAirlineIdentity = (
  airlineName: string,
  founderName: string,
  starterAirport: StarterAirport,
  options: Pick<
    CreateNewAirlineSaveOptions,
    "airlineShortName" | "airlineCallsign" | "airlineCode" | "brandingSeed"
  >
): Pick<AirlineIdentity, "shortName" | "callsign" | "code" | "brandingSeed"> => {
  const shortName = options.airlineShortName ?? deriveAirlineShortName(airlineName);
  const code = options.airlineCode;
  return {
    shortName,
    callsign: options.airlineCallsign ?? buildAirlineCallsign(shortName),
    code,
    brandingSeed:
      options.brandingSeed ??
      buildBrandingSeed(airlineName, founderName, starterAirport.id as AirportId)
  };
};

/**
 * Creates a new airline save with deterministic starter data and validation.
 *
 * @param options - New save creation options.
 * @returns A fully validated save game object.
 */
export const createNewAirlineSave = (options: CreateNewAirlineSaveOptions): SaveGame => {
  const createdAt = options.createdAt ?? new Date().toISOString();
  const currentGameTime = options.currentGameTime ?? createdAt;
  if (Date.parse(currentGameTime) < Date.parse(createdAt)) {
    throw new Error("Current game time cannot predate airline founding.");
  }
  const difficulty = options.difficulty ?? DEFAULT_BOOTSTRAP_DIFFICULTY;
  const simulationPaceId = options.simulationPaceId ?? DEFAULT_BOOTSTRAP_PACE;
  const founderReputationModifier = options.founderReputationModifier ?? 0;
  const difficultyPreset = chooseDifficultyPreset(difficulty);
  const simulationPace = chooseSimulationPace(simulationPaceId);
  const starterAirport = chooseStarterAirport(options.starterAirportId);
  const starterAircraftType = chooseStarterAircraftType(
    starterAirport,
    options.starterAircraftTypeId
  );
  const starterAirlineIdentity = buildAirlineIdentity(
    options.airlineName,
    options.founderName,
    starterAirport,
    options
  );
  const saveId = options.saveId ?? buildSaveId(options.airlineName, starterAirport.id);
  const starterAircraftResult = createStarterAircraftInstance(starterAircraftType, {
    saveId,
    airlineCode: starterAirlineIdentity.code,
    registration: options.aircraftRegistration,
    assignedBase: starterAirport.id
  });
  if (!starterAircraftResult.ok) {
    throw new Error(starterAircraftResult.error.message);
  }
  const starterAircraft = starterAircraftResult.value;
  const adjustedStarterAircraft: AircraftInstance = {
    ...starterAircraft,
    reliabilityModifier:
      starterAircraft.reliabilityModifier + Math.trunc(difficultyPreset.maintenanceForgiveness / 5)
  };
  const objectives = starterObjectiveCatalog;
  const activeObjective = chooseDefaultActOneObjective(objectives);
  const startingFeatureUnlockIds = buildStartingFeatureUnlockIds();

  const objectiveProgress = objectives.map((objective, index) =>
    buildObjectiveProgressEntry(objective, index, createdAt)
  );
  const objectiveState = buildObjectiveState(activeObjective);
  const inboxMessages = buildInboxMessages(saveId, createdAt);
  const financeState = buildFinanceState(difficultyPreset.startingCash, difficultyPreset);
  const airportAccess = buildStarterAirportAccess();

  const saveCandidate = {
    id: saveId,
    userId: options.userId,
    founderProfile: buildFounderProfile(options.founderName, options),
    airline: {
      id: `airline:${slugify(options.airlineName)}` as SaveGame["airline"]["id"],
      name: options.airlineName,
      shortName: starterAirlineIdentity.shortName,
      callsign: starterAirlineIdentity.callsign,
      code: starterAirlineIdentity.code,
      founderName: options.founderName,
      foundedAt: createdAt,
      homeAirportId: starterAirport.id,
      primaryMarketArea:
        options.primaryMarketArea ?? starterAirport.curated.marketArea ?? starterAirport.city,
      brandingSeed: starterAirlineIdentity.brandingSeed,
      ...(options.livery ? { livery: options.livery } : {}),
      status: "active" as AirlineStatus,
      currentPhase: "founder-operator",
      cash: financeState.currentCash,
      reputation: Math.max(
        0,
        5 + founderReputationModifier + difficultyPreset.reputationForgiveness
      ),
      credibility: Math.max(
        0,
        4 +
          Math.trunc(founderReputationModifier / 2) +
          Math.trunc(difficultyPreset.reputationForgiveness / 2)
      ),
      reliability: 100,
      operationalTrust: Math.max(
        0,
        3 +
          Math.trunc(founderReputationModifier / 2) +
          Math.trunc(difficultyPreset.reputationForgiveness / 3)
      ),
      difficulty: difficultyPreset.id as Difficulty,
      simulationPaceId: simulationPace.id,
      createdAt,
      lastSimulatedAt: currentGameTime,
      featureUnlocks: startingFeatureUnlockIds,
      activeTrackedObjectiveId: activeObjective.id,
      aircraftIds: [adjustedStarterAircraft.id],
      routeIds: [],
      contractIds: [],
      objectiveProgressIds: objectiveProgress.map((progress) => progress.id)
    },
    simulationConfig: buildSimulationConfig(
      createdAt,
      currentGameTime,
      difficultyPreset.id as Difficulty,
      simulationPace.id,
      options.paused ?? true
    ),
    currentGameTime,
    lastSimulatedAt: currentGameTime,
    simulationPace,
    financeState,
    knownAirportIds: airportAccess.knownAirportIds,
    unlockedAirportIds: airportAccess.unlockedAirportIds,
    airports: starterSaveAirports,
    aircraftManufacturers: starterAircraftManufacturersCatalog,
    aircraftTypes: starterAircraftTypesCatalog,
    aircraft: [adjustedStarterAircraft],
    routes: [],
    schedules: [],
    contracts: [],
    objectives: starterObjectiveCatalog,
    objectiveProgress,
    milestones: [],
    inboxMessages,
    inboxState: {
      messageIds: inboxMessages.map((message) => message.id),
      unreadMessageIds: inboxMessages
        .filter((message) => !message.read)
        .map((message) => message.id),
      lastInboxSyncAt: createdAt
    },
    reports: [],
    featureUnlocks: starterFeatureUnlockCatalog,
    trackedObjectiveId: activeObjective.id,
    objectiveState,
    storyState: buildStoryState(activeObjective),
    settings: {
      difficulty: difficultyPreset.id as Difficulty,
      simulationPaceId: simulationPace.id,
      autosaveEnabled: true
    }
  } as unknown as SaveGame;

  const parsedSave = saveGameSchema.parse(saveCandidate);
  const relationshipIssues = validateSaveGameRelationships(parsedSave);

  // Defensive guard for inconsistent starter bootstrap data.
  /* v8 ignore next -- @preserve */
  if (relationshipIssues.length > 0) {
    throw new Error(
      `Starter save failed validation: ${relationshipIssues
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join("; ")}`
    );
  }

  return parsedSave;
};

export type ActOneOpeningCoreLoopOptions = CreateNewAirlineSaveOptions & {
  destinationAirportId?: AirportId;
  firstDepartureTimeLocal?: string;
  turnTimeMinutes?: number;
};

export type ActOneOpeningCoreLoopSummary = {
  airlineName: string;
  homeAirportId: AirportId;
  destinationAirportId: AirportId;
  aircraftInstanceId: AircraftInstanceId;
  aircraftTypeId: AircraftTypeId;
  routeId: RouteId;
  scheduleId: ScheduleId;
  chooseFirstRouteMet: boolean;
  buildFirstScheduleMet: boolean;
};

export type ActOneOpeningCoreLoopReport = {
  finalSave: SaveGame;
  createdAirline: AirlineIdentity;
  starterAircraft: AircraftInstance;
  selectedAirports: {
    home: CuratedAirport;
    destination: CuratedAirport;
  };
  createdRoute: Route;
  createdSchedule: AircraftSchedule;
  objectiveCheckResults: {
    chooseFirstRoute: ActOneRequirementCheck;
    buildFirstSchedule: ActOneRequirementCheck;
  };
  warnings: string[];
  summary: ActOneOpeningCoreLoopSummary;
};

/**
 * Describes the outcome of checking whether the airline is ready to run its first operating period.
 */
export type OperationsReadinessCheck = {
  ready: boolean;
  errors: string[];
  warnings: string[];
  routeIdsChecked: RouteId[];
  scheduleIdsChecked: ScheduleId[];
  aircraftIdsChecked: AircraftInstanceId[];
  recommendedNextAction: string;
};

/**
 * Describes the placeholder operations report used for developer-facing readiness inspection.
 */
export type OperationsReadinessReport = {
  id: ReportId;
  reportType: "readiness-report";
  airlineId: AirlineId;
  generatedAt: string;
  currentGameTime: string;
  routesChecked: RouteId[];
  schedulesChecked: ScheduleId[];
  aircraftChecked: AircraftInstanceId[];
  errors: string[];
  warnings: string[];
  recommendedNextAction: string;
  ready: boolean;
};

const DEFAULT_OPENING_DESTINATION_AIRPORT_ID = "airport:kmcw" as AirportId;
const DEFAULT_OPENING_DEPARTURE_TIME = "08:00";
const DEFAULT_OPENING_TURN_TIME_MINUTES = 35;

/**
 * Checks whether the airline is ready to run its first operating period.
 *
 * @param save - Save state to inspect.
 * @returns Structured readiness status for the current airline.
 */
export const checkOperationsReadiness = (save: SaveGame): OperationsReadinessCheck => {
  const routeIdsChecked = getAirlineRoutes(save).map((route) => route.id);
  const scheduleIdsChecked = save.schedules.map((schedule) => schedule.id);
  const aircraftIdsChecked = save.aircraft.map((aircraft) => aircraft.id);
  const warnings: string[] = [];
  const errors: string[] = [];

  const routeReadiness = checkChooseFirstRouteRequirement(save);
  const scheduleReadiness = checkBuildFirstScheduleRequirement(save);

  if (!routeReadiness.met) {
    errors.push(...routeReadiness.missingRequirements);
  }
  if (!scheduleReadiness.met) {
    errors.push(...scheduleReadiness.missingRequirements);
  }

  const schedule = save.schedules[0];
  if (routeIdsChecked.length === 0) {
    warnings.push("No route exists yet for the opening operating period.");
  }
  if (!schedule) {
    warnings.push("No schedule exists yet for the opening operating period.");
  }

  for (const currentSchedule of save.schedules) {
    const aircraft = save.aircraft.find((item) => item.id === currentSchedule.aircraftInstanceId);
    if (!aircraft) {
      errors.push(`Scheduled aircraft must exist for schedule ${currentSchedule.id}.`);
      continue;
    }

    if (isAircraftMaintenanceBlocked(aircraft.maintenanceStatus)) {
      errors.push(`Aircraft ${aircraft.id} is grounded or in maintenance.`);
      continue;
    }

    if (aircraft.assignedScheduleId !== currentSchedule.id) {
      warnings.push(
        `Scheduled aircraft ${aircraft.id} is not linked back to schedule ${currentSchedule.id}.`
      );
    }

    if (currentSchedule.flights.length < 2) {
      errors.push(`Schedule ${currentSchedule.id} should include a round trip.`);
      continue;
    }

    for (const flight of currentSchedule.flights) {
      const flightRoute = save.routes.find((candidate) => candidate.id === flight.routeId);
      if (!flightRoute) {
        errors.push(`Flight ${flight.id} must reference an existing route.`);
        continue;
      }

      const aircraftType = findAircraftTypeForInstance(save, aircraft.id);
      if (!aircraftType) {
        errors.push(`Aircraft type must exist for schedule ${currentSchedule.id}.`);
        continue;
      }

      const origin = save.airports.find((airport) => airport.id === flight.originAirportId);
      const destination = save.airports.find(
        (airport) => airport.id === flight.destinationAirportId
      );
      if (!origin || !destination) {
        errors.push(`Flight ${flight.id} must reference existing airports.`);
        continue;
      }

      const suitability = checkAircraftRouteSuitability(
        aircraftType,
        flightRoute.distanceNm,
        origin,
        destination
      );
      if (!suitability.ok) {
        errors.push(...suitability.errors.map((error) => `Flight ${flight.id}: ${error.message}`));
      }
    }
  }

  return {
    ready: errors.length === 0,
    errors,
    warnings,
    routeIdsChecked,
    scheduleIdsChecked,
    aircraftIdsChecked,
    recommendedNextAction:
      errors.length > 0
        ? "Complete the missing first route and schedule."
        : "Run the first operating period."
  };
};

/**
 * Creates a placeholder developer-facing operations readiness report.
 *
 * @param save - Save state to inspect.
 * @param generatedAt - Timestamp when the report was created.
 * @returns A report object suitable for developer inspection.
 */
export const createOperationsReadinessReport = (
  save: SaveGame,
  generatedAt: string = save.currentGameTime
): OperationsReadinessReport => {
  const readiness = checkOperationsReadiness(save);
  return {
    id: `report:${save.id.replace(/^save:/, "")}-readiness-${generatedAt
      .replace(/[:.]/g, "-")
      .replace(/T/, "-")
      .replace(/Z$/, "")}` as ReportId,
    reportType: "readiness-report",
    airlineId: save.airline.id as AirlineId,
    generatedAt,
    currentGameTime: save.currentGameTime,
    routesChecked: readiness.routeIdsChecked,
    schedulesChecked: readiness.scheduleIdsChecked,
    aircraftChecked: readiness.aircraftIdsChecked,
    errors: readiness.errors,
    warnings: readiness.warnings,
    recommendedNextAction: readiness.recommendedNextAction,
    ready: readiness.ready
  };
};

/**
 * Runs the deterministic developer-facing Act 1 opening loop from save creation through
 * first route, first round trip, and early objective checks.
 *
 * @param options - New-save bootstrap options plus optional route and schedule choices.
 * @returns Structured success with the completed opening-loop report or validation errors.
 */
export const runActOneOpeningCoreLoop = (
  options: ActOneOpeningCoreLoopOptions
): GameplayResult<ActOneOpeningCoreLoopReport> => {
  let save: SaveGame;
  try {
    save = createNewAirlineSave(options);
  } catch (error) {
    return fail({
      code: "opening-save-bootstrap-failed",
      message: error instanceof Error ? error.message : "Opening save bootstrap failed."
    });
  }

  const starterAircraft = save.aircraft[0];
  if (!starterAircraft) {
    return fail({
      code: "opening-starter-aircraft-missing",
      message: "Opening loop requires one starter aircraft in the new save."
    });
  }

  const destinationAirportId =
    options.destinationAirportId ?? DEFAULT_OPENING_DESTINATION_AIRPORT_ID;
  const routePlan = createRoutePlan(save, {
    originAirportId: save.airline.homeAirportId,
    destinationAirportId,
    aircraftInstanceId: starterAircraft.id
  });
  if (!routePlan.ok) {
    return routePlan;
  }

  const saveWithRoute = addRouteToSave(save, routePlan.value);
  if (!saveWithRoute.ok) {
    return saveWithRoute;
  }

  const roundTrip = createRoundTripSchedule(saveWithRoute.value, {
    aircraftInstanceId: starterAircraft.id,
    routeId: routePlan.value.id,
    firstDepartureTimeLocal: options.firstDepartureTimeLocal ?? DEFAULT_OPENING_DEPARTURE_TIME,
    turnTimeMinutes: options.turnTimeMinutes ?? DEFAULT_OPENING_TURN_TIME_MINUTES
  });
  if (!roundTrip.ok) {
    return roundTrip;
  }

  const finalSaveResult = addScheduleToSave(saveWithRoute.value, roundTrip.value);
  if (!finalSaveResult.ok) {
    return finalSaveResult;
  }

  const parsedFinalSave = saveGameSchema.parse(finalSaveResult.value);
  const relationshipIssues = validateSaveGameRelationships(parsedFinalSave);
  // Defensive guard for an opening loop that produces inconsistent save relationships.
  /* v8 ignore next -- @preserve */
  if (relationshipIssues.length > 0) {
    return fail({
      code: "opening-save-relationship-validation-failed",
      message: relationshipIssues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")
    });
  }

  const homeAirport = parsedFinalSave.airports.find(
    (airport) => airport.id === parsedFinalSave.airline.homeAirportId
  );
  const destinationAirport = parsedFinalSave.airports.find(
    (airport) => airport.id === destinationAirportId
  );
  if (!homeAirport || !destinationAirport) {
    return fail({
      code: "opening-airport-selection-missing",
      message: "Opening loop could not resolve the selected starter airports."
    });
  }

  const chooseFirstRoute = checkChooseFirstRouteRequirement(parsedFinalSave);
  const buildFirstSchedule = checkBuildFirstScheduleRequirement(parsedFinalSave);
  const starterAircraftType = findAircraftById(
    parsedFinalSave.aircraftTypes,
    starterAircraft.aircraftTypeId
  );
  if (!starterAircraftType) {
    return fail({
      code: "opening-starter-aircraft-type-missing",
      message: "Opening loop could not resolve the starter aircraft type.",
      entityId: starterAircraft.aircraftTypeId
    });
  }

  return ok({
    finalSave: parsedFinalSave,
    createdAirline: parsedFinalSave.airline,
    starterAircraft,
    selectedAirports: {
      home: homeAirport,
      destination: destinationAirport
    },
    createdRoute: routePlan.value,
    createdSchedule: roundTrip.value,
    objectiveCheckResults: {
      chooseFirstRoute,
      buildFirstSchedule
    },
    warnings: [],
    summary: {
      airlineName: parsedFinalSave.airline.name,
      homeAirportId: parsedFinalSave.airline.homeAirportId,
      destinationAirportId,
      aircraftInstanceId: starterAircraft.id,
      aircraftTypeId: starterAircraftType.id,
      routeId: routePlan.value.id,
      scheduleId: roundTrip.value.id,
      chooseFirstRouteMet: chooseFirstRoute.met,
      buildFirstScheduleMet: buildFirstSchedule.met
    }
  });
};

export {
  AIRCRAFT_LOW_CONDITION_THRESHOLD,
  calculateAircraftCancellationRisk,
  calculateAircraftEffectiveReliability,
  evaluateAircraftReadiness,
  isAircraftMaintenanceBlocked
} from "./simulation/aircraftReadiness";
export type {
  AircraftReadinessReasonCode,
  AircraftReadinessResult,
  AircraftReadinessStatus
} from "./simulation/aircraftReadiness";
export { createStarterAircraftInstance } from "./aircraft/starterAircraftInstance";
export type {
  StarterAircraftInstanceError,
  StarterAircraftInstanceErrorCode,
  StarterAircraftInstanceErrorField,
  StarterAircraftInstanceInput,
  StarterAircraftInstanceResult
} from "./aircraft/starterAircraftInstance";
