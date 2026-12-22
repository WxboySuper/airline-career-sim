import { describe, expect, it } from "vitest";

import { buildGreatCircleCoordinates } from "./greatCircle";

const ORD = { longitude: -87.90480042, latitude: 41.97859955 };
const MKE = { longitude: -87.8965988159, latitude: 42.9472007751 };

describe("buildGreatCircleCoordinates", () => {
  it("starts and ends exactly at the airport coordinates", () => {
    const coordinates = buildGreatCircleCoordinates(ORD, MKE, 16);

    expect(coordinates).toHaveLength(17);
    expect(coordinates[0]).toEqual([ORD.longitude, ORD.latitude]);
    expect(coordinates[coordinates.length - 1]).toEqual([MKE.longitude, MKE.latitude]);
    expect(coordinates.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat))).toBe(
      true
    );
  });

  it("bulges poleward instead of drawing a straight latitude line", () => {
    const losAngeles = { longitude: -118.4085, latitude: 33.9416 };
    const london = { longitude: -0.4543, latitude: 51.47 };
    const coordinates = buildGreatCircleCoordinates(losAngeles, london, 20);
    const midpoint = coordinates[10];
    expect(midpoint).toBeDefined();
    if (!midpoint) return;

    const linearMidpointLatitude = (losAngeles.latitude + london.latitude) / 2;
    expect(midpoint[1]).toBeGreaterThan(linearMidpointLatitude + 10);
    expect(midpoint[0]).toBeGreaterThan(losAngeles.longitude);
    expect(midpoint[0]).toBeLessThan(london.longitude);
  });

  it("handles coincident points without producing NaN coordinates", () => {
    const coordinates = buildGreatCircleCoordinates(ORD, ORD, 4);

    expect(coordinates).toHaveLength(5);
    for (const [lon, lat] of coordinates) {
      expect(Number.isFinite(lon)).toBe(true);
      expect(Number.isFinite(lat)).toBe(true);
    }
    expect(coordinates[0]).toEqual([ORD.longitude, ORD.latitude]);
    expect(coordinates[4]).toEqual([ORD.longitude, ORD.latitude]);
  });

  it("handles antipodal points on both helper-axis branches", () => {
    const equatorAntipode = buildGreatCircleCoordinates(
      { longitude: 0, latitude: 0 },
      { longitude: 180, latitude: 0 },
      8
    );
    expect(equatorAntipode).toHaveLength(9);
    expect(
      equatorAntipode.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat))
    ).toBe(true);

    const poleAntipode = buildGreatCircleCoordinates(
      { longitude: 0, latitude: 90 },
      { longitude: 180, latitude: -90 },
      6
    );
    expect(poleAntipode).toHaveLength(7);
    expect(poleAntipode.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat))).toBe(
      true
    );
  });

  it("returns two endpoints when fewer than two segments are requested", () => {
    expect(buildGreatCircleCoordinates(ORD, MKE, 0)).toEqual([
      [ORD.longitude, ORD.latitude],
      [MKE.longitude, MKE.latitude]
    ]);
    expect(buildGreatCircleCoordinates(ORD, MKE, 1)).toHaveLength(2);
  });

  it("rejects non-finite coordinates", () => {
    expect(() => buildGreatCircleCoordinates({ longitude: Number.NaN, latitude: 0 }, MKE)).toThrow(
      RangeError
    );
    expect(() =>
      buildGreatCircleCoordinates(ORD, { longitude: 0, latitude: Number.POSITIVE_INFINITY })
    ).toThrow(RangeError);
  });
});
