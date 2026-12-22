import type { LonLat } from "./types";

type Vector3 = readonly [number, number, number];

const DEGREES_TO_RADIANS = Math.PI / 180;
const RADIANS_TO_DEGREES = 180 / Math.PI;
const DEFAULT_SEGMENT_COUNT = 64;
const EPSILON = 1e-9;

const toRadians = (degrees: number): number => degrees * DEGREES_TO_RADIANS;
const toDegrees = (radians: number): number => radians * RADIANS_TO_DEGREES;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const toUnitVector = (point: LonLat): Vector3 => {
  const longitude = toRadians(point.longitude);
  const latitude = toRadians(point.latitude);
  const cosLatitude = Math.cos(latitude);
  return [cosLatitude * Math.cos(longitude), cosLatitude * Math.sin(longitude), Math.sin(latitude)];
};

const toLonLat = ([x, y, z]: Vector3): LonLat => ({
  longitude: toDegrees(Math.atan2(y, x)),
  latitude: toDegrees(Math.asin(clamp(z, -1, 1)))
});

const dot = (a: Vector3, b: Vector3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const normalize = (vector: Vector3): Vector3 => {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (length <= EPSILON) {
    return [1, 0, 0];
  }
  return [vector[0] / length, vector[1] / length, vector[2] / length];
};

const cross = (a: Vector3, b: Vector3): Vector3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

const slerp = (start: Vector3, end: Vector3, fraction: number): Vector3 => {
  const omega = Math.acos(clamp(dot(start, end), -1, 1));
  const sinOmega = Math.sin(omega);

  if (sinOmega > EPSILON) {
    const startWeight = Math.sin((1 - fraction) * omega) / sinOmega;
    const endWeight = Math.sin(fraction * omega) / sinOmega;
    return normalize([
      start[0] * startWeight + end[0] * endWeight,
      start[1] * startWeight + end[1] * endWeight,
      start[2] * startWeight + end[2] * endWeight
    ]);
  }

  if (omega < EPSILON) {
    return normalize([
      start[0] + (end[0] - start[0]) * fraction,
      start[1] + (end[1] - start[1]) * fraction,
      start[2] + (end[2] - start[2]) * fraction
    ]);
  }

  const helper: Vector3 = Math.abs(start[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const perpendicular = normalize(cross(start, helper));
  const angle = omega * fraction;
  const cosAngle = Math.cos(angle);
  const sinAngle = Math.sin(angle);
  return normalize([
    start[0] * cosAngle + perpendicular[0] * sinAngle,
    start[1] * cosAngle + perpendicular[1] * sinAngle,
    start[2] * cosAngle + perpendicular[2] * sinAngle
  ]);
};

/**
 * Builds great-circle LineString coordinates between two geographic points.
 *
 * @param origin - Start point of the route.
 * @param destination - End point of the route.
 * @param segmentCount - Number of segments to sample along the arc.
 * @returns Longitude/latitude pairs from origin to destination, inclusive.
 * @throws RangeError When either point has non-finite coordinates.
 */
export function buildGreatCircleCoordinates(
  origin: LonLat,
  destination: LonLat,
  segmentCount = DEFAULT_SEGMENT_COUNT
): [number, number][] {
  const values = [origin.longitude, origin.latitude, destination.longitude, destination.latitude];
  if (!values.every((value) => Number.isFinite(value))) {
    throw new RangeError("Great-circle coordinates must be finite numbers.");
  }

  const segments = Math.max(1, Math.floor(segmentCount));
  if (segments <= 1) {
    return [
      [origin.longitude, origin.latitude],
      [destination.longitude, destination.latitude]
    ];
  }

  const start = toUnitVector(origin);
  const end = toUnitVector(destination);
  const coordinates: [number, number][] = [];

  for (let index = 0; index <= segments; index += 1) {
    const fraction = index / segments;
    if (index === 0) {
      coordinates.push([origin.longitude, origin.latitude]);
      continue;
    }
    if (index === segments) {
      coordinates.push([destination.longitude, destination.latitude]);
      continue;
    }
    const point = toLonLat(slerp(start, end, fraction));
    coordinates.push([point.longitude, point.latitude]);
  }

  return coordinates;
}
