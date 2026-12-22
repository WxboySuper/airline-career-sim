import type { MapAirport, MapRoute, MapSelection } from "./types";

/**
 * Resolves MapLibre feature properties into a typed map selection.
 *
 * @param properties - Feature properties from a clicked map layer.
 * @param airports - Current airports rendered on the map.
 * @param routes - Current routes rendered on the map.
 * @returns The matching selection, or null when the feature is unknown or stale.
 */
export function resolveMapSelection(
  properties: Readonly<Record<string, unknown>> | null | undefined,
  airports: readonly MapAirport[],
  routes: readonly MapRoute[]
): MapSelection | null {
  if (!properties) {
    return null;
  }
  const entityKind = properties.entityKind;
  const entityId = properties.id;
  if (typeof entityId !== "string") {
    return null;
  }
  if (entityKind === "airport") {
    const airport = airports.find((candidate) => candidate.id === entityId);
    return airport ? { kind: "airport", airportId: airport.id } : null;
  }
  if (entityKind === "route") {
    const route = routes.find((candidate) => candidate.id === entityId);
    return route ? { kind: "route", routeId: route.id } : null;
  }
  return null;
}
