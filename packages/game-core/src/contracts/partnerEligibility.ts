import type {
  AcquisitionType,
  AircraftInstance,
  AircraftInstanceId,
  AircraftType,
  Contract,
  ContractId,
  CuratedAirport,
  Route,
  RouteId,
  SaveGame
} from "@airline-career-sim/shared";
import {
  calculateAircraftEffectiveReliability,
  isAircraftMaintenanceBlocked
} from "../simulation/aircraftReadiness";
import { checkRouteAirportEligibility } from "../routes/eligibility";
import type { RouteAirportEligibilityError } from "../routes/eligibility";
import { checkPartnerContractTerms } from "./partnerTerms";
import type { PartnerTermsError } from "./partnerTerms";

/**
 * Checks that a partner route can serve a partner contract, and that an aircraft can fly it.
 *
 * Pure. Reads the save and the contract and never changes either. It does not accept a contract,
 * open a route, or assign an aircraft: it only reports whether the link would be allowed.
 *
 * Route authority (`canOpenRoute`) is not consulted. That check is for opening new routes and
 * counts scheduled slots, and the partner route already exists on the save. Act 1 grants no
 * `partner` route kind, so partner routes are only eligible through an active partner contract
 * that names them.
 *
 * Airport checks reuse the Act 1 rules in `routes/eligibility.ts`. The partner offer's
 * "airport access" benefit is not set yet, so it does not widen those rules here.
 */

/** Stable code: the contract is not a `partner` contract. */
export const CONTRACT_NOT_PARTNER = "contract-not-partner";

/** Stable code: the contract's partner terms do not match its type. */
export const PARTNER_TERMS_INVALID = "partner-terms-invalid";

/** Stable code: the partner contract has not been accepted (status is not `active`). */
export const PARTNER_CONTRACT_NOT_ACTIVE = "partner-contract-not-active";

/** Stable code: the route id does not resolve to a route on the save. */
export const ROUTE_MISSING = "route-missing";

/** Stable code: the route is not a `partner` route. */
export const ROUTE_NOT_PARTNER_KIND = "route-not-partner-kind";

/** Stable code: the route does not name the partner contract. */
export const ROUTE_NOT_LINKED_TO_CONTRACT = "route-not-linked-to-contract";

/** Stable code: the route is closed or suspended and cannot be flown. */
export const ROUTE_NOT_OPERABLE = "route-not-operable";

/** Stable code: the aircraft id does not resolve to an aircraft on the save. */
export const AIRCRAFT_MISSING = "aircraft-missing";

/** Stable code: the aircraft has no aircraft type on the save. */
export const AIRCRAFT_TYPE_MISSING = "aircraft-type-missing";

/** Stable code: the aircraft is restricted to other contracts, not this one. */
export const AIRCRAFT_RESTRICTED_TO_OTHER_CONTRACT = "aircraft-restricted-to-other-contract";

/** Stable code: the aircraft's acquisition type is not allowed by the partner contract. */
export const AIRCRAFT_OWNERSHIP_NOT_ALLOWED = "aircraft-ownership-not-allowed";

/** Stable code: the aircraft's effective reliability is below the partner minimum. */
export const AIRCRAFT_RELIABILITY_BELOW_MINIMUM = "aircraft-reliability-below-minimum";

/** Stable code: the aircraft is grounded or in maintenance. */
export const AIRCRAFT_MAINTENANCE_BLOCKED = "aircraft-maintenance-blocked";

/** Error: the contract is not a `partner` contract, so no partner route rule applies. */
export type ContractNotPartnerError = {
  code: typeof CONTRACT_NOT_PARTNER;
  contractId: ContractId;
  contractType: Contract["type"];
};

/** Error: the contract's partner terms are missing or sit on the wrong contract type. */
export type PartnerTermsInvalidError = {
  code: typeof PARTNER_TERMS_INVALID;
  error: PartnerTermsError;
};

/** Error: the partner contract has not been accepted, so its routes cannot be flown for it. */
export type PartnerContractNotActiveError = {
  code: typeof PARTNER_CONTRACT_NOT_ACTIVE;
  contractId: ContractId;
  status: Contract["status"];
};

/** Error: the route id does not match a route on the save. */
export type RouteMissingError = { code: typeof ROUTE_MISSING; routeId: RouteId };

/** Error: the route exists but is not a `partner` route. */
export type RouteNotPartnerKindError = {
  code: typeof ROUTE_NOT_PARTNER_KIND;
  routeId: RouteId;
  routeType: Route["routeType"];
};

/** Error: the partner route does not name this contract in `relatedContractIds`. */
export type RouteNotLinkedToContractError = {
  code: typeof ROUTE_NOT_LINKED_TO_CONTRACT;
  routeId: RouteId;
  contractId: ContractId;
};

/** Error: the route is closed or suspended. */
export type RouteNotOperableError = {
  code: typeof ROUTE_NOT_OPERABLE;
  routeId: RouteId;
  status: Route["status"];
};

/** Every reason a partner route cannot serve a partner contract. */
export type PartnerRouteError =
  | ContractNotPartnerError
  | PartnerTermsInvalidError
  | PartnerContractNotActiveError
  | RouteMissingError
  | RouteNotPartnerKindError
  | RouteNotLinkedToContractError
  | RouteNotOperableError
  | RouteAirportEligibilityError;

/** Structured result of a partner route check. */
export type PartnerRouteEligibilityResult =
  | {
      ok: true;
      value: { route: Route; origin: CuratedAirport; destination: CuratedAirport };
    }
  | { ok: false; error: PartnerRouteError };

/** Error: the aircraft id does not match an aircraft on the save. */
export type AircraftMissingError = {
  code: typeof AIRCRAFT_MISSING;
  aircraftInstanceId: AircraftInstanceId;
};

/** Error: the aircraft instance points at an aircraft type the save does not hold. */
export type AircraftTypeMissingError = {
  code: typeof AIRCRAFT_TYPE_MISSING;
  aircraftInstanceId: AircraftInstanceId;
};

/** Error: the aircraft is restricted to contracts other than the one being served. */
export type AircraftRestrictedToOtherContractError = {
  code: typeof AIRCRAFT_RESTRICTED_TO_OTHER_CONTRACT;
  aircraftInstanceId: AircraftInstanceId;
  restrictedToContractIds: ContractId[];
};

/** Error: the aircraft's acquisition type is outside the partner's allowed list. */
export type AircraftOwnershipNotAllowedError = {
  code: typeof AIRCRAFT_OWNERSHIP_NOT_ALLOWED;
  aircraftInstanceId: AircraftInstanceId;
  acquisitionType: AcquisitionType;
  allowedAcquisitionTypes: AcquisitionType[];
};

/** Error: the aircraft's effective reliability is below the partner's minimum. */
export type AircraftReliabilityBelowMinimumError = {
  code: typeof AIRCRAFT_RELIABILITY_BELOW_MINIMUM;
  aircraftInstanceId: AircraftInstanceId;
  reliability: number;
  minimumReliability: number;
};

/** Error: the aircraft is grounded or in maintenance. */
export type AircraftMaintenanceBlockedError = {
  code: typeof AIRCRAFT_MAINTENANCE_BLOCKED;
  aircraftInstanceId: AircraftInstanceId;
  maintenanceStatus: AircraftInstance["maintenanceStatus"];
};

/** Every reason a partner schedule entry can be refused: the route, then the aircraft. */
export type PartnerScheduleError =
  | PartnerRouteError
  | AircraftMissingError
  | AircraftTypeMissingError
  | AircraftRestrictedToOtherContractError
  | AircraftOwnershipNotAllowedError
  | AircraftReliabilityBelowMinimumError
  | AircraftMaintenanceBlockedError;

/**
 * A partner aircraft figure the design has not set, or a rule this check does not enforce yet.
 * These are facts for the UI to show. They never refuse a schedule.
 *
 * - `aircraft-requirements-unset`: the contract sets no aircraft requirements at all.
 * - `minimum-reliability-unset`: requirements exist but name no minimum reliability.
 * - `minimum-category-not-checked`: a minimum category is set, but docs give no size order to
 *   compare aircraft categories against, so it is not checked.
 * - `partner-flying-restriction-not-checked`: `restrictedToPartnerFlying` is set. The route
 *   check already limits the flight to a partner route, so the flag adds nothing yet.
 */
export type PartnerScheduleGap =
  | { code: "aircraft-requirements-unset" }
  | { code: "minimum-reliability-unset" }
  | { code: "minimum-category-not-checked" }
  | { code: "partner-flying-restriction-not-checked" };

/** Route and aircraft a partner schedule entry would use. */
export type PartnerScheduleInput = {
  aircraftInstanceId: AircraftInstanceId;
  routeId: RouteId;
};

/** Structured result of a partner schedule check. */
export type PartnerScheduleEligibilityResult =
  | {
      ok: true;
      value: {
        route: Route;
        origin: CuratedAirport;
        destination: CuratedAirport;
        aircraft: AircraftInstance;
        aircraftType: AircraftType;
        /** Partner figures the design has not set, in a fixed order. Empty when all are set. */
        unsetTerms: PartnerScheduleGap[];
      };
    }
  | { ok: false; error: PartnerScheduleError };

/**
 * Checks that a route is a live partner route that belongs to the given partner contract.
 *
 * Checks in order: the contract is `partner`, its terms match its type, it is `active`, the route
 * exists, the route is `partner` kind, it names the contract, it is not closed or suspended, and
 * both airports pass the Act 1 airport rules. The first failure is returned.
 *
 * @param save - Save state to inspect. It is not changed.
 * @param contract - Partner contract the route would serve. It is not changed.
 * @param routeId - Route to check.
 * @returns The route and both airport records on success, or the first structured refusal.
 */
export const checkPartnerRouteEligibility = (
  save: SaveGame,
  contract: Contract,
  routeId: RouteId
): PartnerRouteEligibilityResult => {
  const contractError = checkPartnerContractState(contract);
  if (contractError) {
    return { ok: false, error: contractError };
  }
  const route = save.routes.find((candidate) => candidate.id === routeId);
  if (!route) {
    return { ok: false, error: { code: ROUTE_MISSING, routeId } };
  }
  const routeError = checkRouteBelongsToContract(route, contract);
  if (routeError) {
    return { ok: false, error: routeError };
  }
  const airports = checkRouteAirportEligibility(
    save,
    route.originAirportId,
    route.destinationAirportId
  );
  if (!airports.ok) {
    return airports;
  }
  return {
    ok: true,
    value: { route, origin: airports.value.origin, destination: airports.value.destination }
  };
};

/**
 * Checks that an aircraft may fly a partner route for a partner contract.
 *
 * Runs `checkPartnerRouteEligibility` first, then the aircraft rules: it exists, has a type, is
 * not restricted to another contract, is not grounded or in maintenance, has an allowed
 * acquisition type, and meets the minimum reliability when one is set. The first failure is
 * returned. Figures the contract leaves unset are listed in `unsetTerms` and never refuse.
 *
 * This check does not repeat the flight block checks (times, overlaps, range, runway). Those stay
 * in `validateScheduledFlight`, which the caller still runs for the flight itself.
 *
 * @param save - Save state to inspect. It is not changed.
 * @param contract - Partner contract the schedule entry serves. It is not changed.
 * @param input - Aircraft and route the schedule entry would use.
 * @returns The route, airports, aircraft, type, and unset figures on success, or a refusal.
 */
export const checkPartnerScheduleEligibility = (
  save: SaveGame,
  contract: Contract,
  input: PartnerScheduleInput
): PartnerScheduleEligibilityResult => {
  const routeResult = checkPartnerRouteEligibility(save, contract, input.routeId);
  if (!routeResult.ok) {
    return routeResult;
  }
  const aircraftResult = checkAircraftForPartnerContract(save, contract, input.aircraftInstanceId);
  if (!aircraftResult.ok) {
    return aircraftResult;
  }
  return {
    ok: true,
    value: {
      ...routeResult.value,
      aircraft: aircraftResult.value.aircraft,
      aircraftType: aircraftResult.value.aircraftType,
      unsetTerms: listUnsetAircraftTerms(contract)
    }
  };
};

/**
 * Lists the partner figures a contract's aircraft rules leave unset.
 *
 * @param contract - Partner contract to inspect. It is not changed.
 * @returns Gaps in a fixed order. Empty when every aircraft figure is set.
 */
export const listUnsetAircraftTerms = (contract: Contract): PartnerScheduleGap[] => {
  const requirements = contract.partnerAircraftRequirements;
  if (!requirements) {
    return [{ code: "aircraft-requirements-unset" }];
  }
  const gaps: PartnerScheduleGap[] = [];
  if (requirements.minimumReliability === undefined) {
    gaps.push({ code: "minimum-reliability-unset" });
  }
  if (requirements.minimumCategory !== undefined) {
    gaps.push({ code: "minimum-category-not-checked" });
  }
  if (requirements.restrictedToPartnerFlying) {
    gaps.push({ code: "partner-flying-restriction-not-checked" });
  }
  return gaps;
};

/**
 * Checks the contract-level rules that come before any route is looked at.
 *
 * @param contract - Contract to check.
 * @returns The first refusal, or undefined when the contract can serve partner routes.
 */
const checkPartnerContractState = (contract: Contract): PartnerRouteError | undefined => {
  if (contract.type !== "partner") {
    return { code: CONTRACT_NOT_PARTNER, contractId: contract.id, contractType: contract.type };
  }
  const terms = checkPartnerContractTerms(contract);
  if (!terms.ok) {
    return { code: PARTNER_TERMS_INVALID, error: terms.error };
  }
  if (contract.status !== "active") {
    return {
      code: PARTNER_CONTRACT_NOT_ACTIVE,
      contractId: contract.id,
      status: contract.status
    };
  }
  return undefined;
};

/**
 * Checks that a route is a live partner route that names the contract.
 *
 * @param route - Route found on the save.
 * @param contract - Partner contract the route should serve.
 * @returns The first refusal, or undefined when the route can serve the contract.
 */
const checkRouteBelongsToContract = (
  route: Route,
  contract: Contract
): PartnerRouteError | undefined => {
  if (route.routeType !== "partner") {
    return { code: ROUTE_NOT_PARTNER_KIND, routeId: route.id, routeType: route.routeType };
  }
  if (!route.relatedContractIds.includes(contract.id)) {
    return { code: ROUTE_NOT_LINKED_TO_CONTRACT, routeId: route.id, contractId: contract.id };
  }
  if (route.status === "closed" || route.status === "suspended") {
    return { code: ROUTE_NOT_OPERABLE, routeId: route.id, status: route.status };
  }
  return undefined;
};

/**
 * Checks an aircraft against a partner contract's restrictions and aircraft requirements.
 *
 * @param save - Save state to inspect.
 * @param contract - Partner contract the aircraft would serve.
 * @param aircraftInstanceId - Aircraft to check.
 * @returns The aircraft and its type on success, or the first refusal.
 */
const checkAircraftForPartnerContract = (
  save: SaveGame,
  contract: Contract,
  aircraftInstanceId: AircraftInstanceId
):
  | { ok: true; value: { aircraft: AircraftInstance; aircraftType: AircraftType } }
  | { ok: false; error: PartnerScheduleError } => {
  const aircraft = save.aircraft.find((item) => item.id === aircraftInstanceId);
  if (!aircraft) {
    return { ok: false, error: { code: AIRCRAFT_MISSING, aircraftInstanceId } };
  }
  const aircraftType = save.aircraftTypes.find((item) => item.id === aircraft.aircraftTypeId);
  if (!aircraftType) {
    return { ok: false, error: { code: AIRCRAFT_TYPE_MISSING, aircraftInstanceId } };
  }
  const restrictionError = checkAircraftRestriction(aircraft, contract);
  if (restrictionError) {
    return { ok: false, error: restrictionError };
  }
  if (isAircraftMaintenanceBlocked(aircraft.maintenanceStatus)) {
    return {
      ok: false,
      error: {
        code: AIRCRAFT_MAINTENANCE_BLOCKED,
        aircraftInstanceId,
        maintenanceStatus: aircraft.maintenanceStatus
      }
    };
  }
  const requirementError = checkAircraftRequirements(aircraft, aircraftType, contract);
  if (requirementError) {
    return { ok: false, error: requirementError };
  }
  return { ok: true, value: { aircraft, aircraftType } };
};

/**
 * Checks that an aircraft restricted to contracts is restricted to this one.
 *
 * An unrestricted aircraft (no contract ids on its ownership or contract restrictions) passes.
 * Both restriction lists are read, since the save keeps the same contract ids on each.
 *
 * @param aircraft - Aircraft to check.
 * @param contract - Partner contract the aircraft would serve.
 * @returns A refusal when the aircraft is restricted to other contracts only, otherwise undefined.
 */
const checkAircraftRestriction = (
  aircraft: AircraftInstance,
  contract: Contract
): AircraftRestrictedToOtherContractError | undefined => {
  const restrictedToContractIds = [
    ...new Set([...aircraft.ownership.restrictedToContractIds, ...aircraft.contractRestrictions])
  ];
  if (restrictedToContractIds.length === 0 || restrictedToContractIds.includes(contract.id)) {
    return undefined;
  }
  return {
    code: AIRCRAFT_RESTRICTED_TO_OTHER_CONTRACT,
    aircraftInstanceId: aircraft.id,
    restrictedToContractIds
  };
};

/**
 * Checks an aircraft's acquisition type and reliability against the partner's aircraft rules.
 *
 * With no aircraft requirements on the contract, nothing is refused (the gap is listed later).
 * Reliability is the type's base rating plus the aircraft's modifier, the same effective figure
 * the simulation uses.
 *
 * @param aircraft - Aircraft to check.
 * @param aircraftType - Type of the aircraft.
 * @param contract - Partner contract whose requirements apply.
 * @returns A refusal, or undefined when the requirements pass or are unset.
 */
const checkAircraftRequirements = (
  aircraft: AircraftInstance,
  aircraftType: AircraftType,
  contract: Contract
): AircraftOwnershipNotAllowedError | AircraftReliabilityBelowMinimumError | undefined => {
  const requirements = contract.partnerAircraftRequirements;
  if (!requirements) {
    return undefined;
  }
  const acquisitionType = aircraft.ownership.acquisitionType;
  if (!requirements.allowedOwnershipTypes.includes(acquisitionType)) {
    return {
      code: AIRCRAFT_OWNERSHIP_NOT_ALLOWED,
      aircraftInstanceId: aircraft.id,
      acquisitionType,
      allowedAcquisitionTypes: requirements.allowedOwnershipTypes
    };
  }
  const minimum = requirements.minimumReliability;
  const reliability = calculateAircraftEffectiveReliability(aircraft, aircraftType);
  if (minimum !== undefined && reliability < minimum) {
    return {
      code: AIRCRAFT_RELIABILITY_BELOW_MINIMUM,
      aircraftInstanceId: aircraft.id,
      reliability,
      minimumReliability: minimum
    };
  }
  return undefined;
};
