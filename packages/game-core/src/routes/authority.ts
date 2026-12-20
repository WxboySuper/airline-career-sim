import { featureUnlockIdSchema } from "@airline-career-sim/shared";
import type { FeatureUnlockId, Route, SaveGame } from "@airline-career-sim/shared";
import { isFeatureUnlocked } from "../progression/unlocks";

/** Route kind as stored on a route record. */
export type RouteAuthorityRouteType = Route["routeType"];

/** Stable error code returned when the scheduled route slots are full. */
export const ROUTE_LIMIT_REACHED = "route-limit-reached";

/** Stable error code returned when current authority does not grant the route kind. */
export const AUTHORITY_INSUFFICIENT = "authority-insufficient";

/** Error returned when every scheduled route slot is already in use. */
export type RouteLimitReachedError = {
  code: typeof ROUTE_LIMIT_REACHED;
  routeType: RouteAuthorityRouteType;
  scheduledRouteCount: number;
  scheduledRouteLimit: number;
};

/** Error returned when the airline's current authority does not grant the route kind. */
export type AuthorityInsufficientError = {
  code: typeof AUTHORITY_INSUFFICIENT;
  routeType: RouteAuthorityRouteType;
};

/** Every reason `canOpenRoute` can refuse a candidate route. */
export type RouteAuthorityError = RouteLimitReachedError | AuthorityInsufficientError;

/** What the airline's current Act 1 authority allows. */
export type RouteAuthorityStatus = {
  /** Scheduled routes already on the save, counted against the limit. */
  scheduledRouteCount: number;
  /** Maximum scheduled routes the airline may hold right now. */
  scheduledRouteLimit: number;
  /** Route kinds the airline may open right now, in Act 1 rule order. */
  grantedRouteTypes: readonly RouteAuthorityRouteType[];
};

/** Route the player wants to open. Airport access and class eligibility are checked elsewhere. */
export type RouteOpenCandidate = {
  routeType: RouteAuthorityRouteType;
};

/** Structured result of a route authority check. */
export type RouteAuthorityResult =
  { ok: true; value: RouteAuthorityStatus } | { ok: false; error: RouteAuthorityError };

/** Act 1 scheduled route slots before the second route permission. */
export const BASE_SCHEDULED_ROUTE_LIMIT = 1;

/** Act 1 scheduled route slots once the second route permission is granted. */
export const EXPANDED_SCHEDULED_ROUTE_LIMIT = 2;

const SECOND_ROUTE_PERMISSION_UNLOCK = featureUnlockIdSchema.parse(
  "unlock:second-route-permission"
);

const PRIVATE_CONTRACTS_UNLOCK = featureUnlockIdSchema.parse("unlock:private-contracts");

/**
 * One row of the Act 1 route kind table.
 *
 * A kind missing from the table is never granted in Act 1.
 */
type RouteKindRule = {
  routeType: RouteAuthorityRouteType;
  /** Unlock the airline must hold for this kind, or null when granted from the start. */
  requiredUnlockId: FeatureUnlockId | null;
  /** Whether a route of this kind uses a scheduled route slot. */
  countsTowardScheduledLimit: boolean;
};

/**
 * Act 1 route kinds and their gates. Scheduled routes are the only kind limited by slots.
 * Partner, charter, and training routes have no row, so Act 1 never grants them.
 */
const ACT_ONE_ROUTE_KIND_RULES: readonly RouteKindRule[] = [
  { routeType: "scheduled", requiredUnlockId: null, countsTowardScheduledLimit: true },
  {
    routeType: "private_contract",
    requiredUnlockId: PRIVATE_CONTRACTS_UNLOCK,
    countsTowardScheduledLimit: false
  }
];

/**
 * Finds the Act 1 rule for a route kind.
 *
 * @param routeType - Route kind to look up.
 * @returns The matching rule, or undefined when Act 1 never grants the kind.
 */
const findRouteKindRule = (routeType: RouteAuthorityRouteType) =>
  ACT_ONE_ROUTE_KIND_RULES.find((rule) => rule.routeType === routeType);

/**
 * Checks whether the airline holds the unlock a route kind requires.
 *
 * @param save - Save state to inspect.
 * @param rule - Act 1 rule for the route kind.
 * @returns True when the kind has no unlock requirement or the unlock is held.
 */
const isRuleUnlockSatisfied = (save: SaveGame, rule: RouteKindRule): boolean =>
  rule.requiredUnlockId === null || isFeatureUnlocked(save, rule.requiredUnlockId);

/**
 * Counts scheduled-limit routes on the save.
 *
 * @param save - Save state to inspect.
 * @returns Number of routes whose kind uses a scheduled slot.
 */
const countScheduledLimitRoutes = (save: SaveGame): number =>
  save.routes.filter(
    (route) => findRouteKindRule(route.routeType)?.countsTowardScheduledLimit === true
  ).length;

/**
 * Resolves the scheduled route slot count from the airline's unlocks.
 *
 * @param save - Save state to inspect.
 * @returns One slot before the second route permission, two after it.
 */
const resolveScheduledRouteLimit = (save: SaveGame): number =>
  isFeatureUnlocked(save, SECOND_ROUTE_PERMISSION_UNLOCK)
    ? EXPANDED_SCHEDULED_ROUTE_LIMIT
    : BASE_SCHEDULED_ROUTE_LIMIT;

/**
 * Lists the Act 1 route kinds the airline may open right now.
 *
 * @param save - Save state to inspect.
 * @returns Granted route kinds in Act 1 rule order.
 */
const listGrantedRouteTypes = (save: SaveGame): RouteAuthorityRouteType[] =>
  ACT_ONE_ROUTE_KIND_RULES.filter((rule) => isRuleUnlockSatisfied(save, rule)).map(
    (rule) => rule.routeType
  );

/**
 * Reports what the airline's current Act 1 route authority allows.
 *
 * Pure: reads the save and returns a snapshot. It never opens, changes, or schedules a route.
 *
 * @param save - Save state to inspect.
 * @returns Scheduled route count, slot limit, and granted route kinds.
 */
export const evaluateRouteAuthority = (save: SaveGame): RouteAuthorityStatus => ({
  scheduledRouteCount: countScheduledLimitRoutes(save),
  scheduledRouteLimit: resolveScheduledRouteLimit(save),
  grantedRouteTypes: listGrantedRouteTypes(save)
});

/**
 * Checks whether the airline's current Act 1 authority allows opening a candidate route.
 *
 * Refuses a kind the authority does not grant with `authority-insufficient`. Refuses a
 * scheduled route when every slot is in use with `route-limit-reached`. Does not check
 * airport access or aircraft class, and does not mutate the save.
 *
 * @param save - Save state to inspect.
 * @param candidate - Route kind the player wants to open.
 * @returns The authority status on success, or a structured error with a stable code.
 */
export const canOpenRoute = (
  save: SaveGame,
  candidate: RouteOpenCandidate
): RouteAuthorityResult => {
  const status = evaluateRouteAuthority(save);
  const rule = findRouteKindRule(candidate.routeType);
  if (!rule || !isRuleUnlockSatisfied(save, rule)) {
    return {
      ok: false,
      error: { code: AUTHORITY_INSUFFICIENT, routeType: candidate.routeType }
    };
  }
  if (rule.countsTowardScheduledLimit && status.scheduledRouteCount >= status.scheduledRouteLimit) {
    return {
      ok: false,
      error: {
        code: ROUTE_LIMIT_REACHED,
        routeType: candidate.routeType,
        scheduledRouteCount: status.scheduledRouteCount,
        scheduledRouteLimit: status.scheduledRouteLimit
      }
    };
  }
  return { ok: true, value: status };
};
