import { describe, expect, it } from "vitest";

import {
  aircraftCatalogDiagnostics,
  aircraftManufacturers,
  aircraftTypes,
  validateAircraftCatalog,
  type AircraftManufacturerCatalogEntry,
  type AircraftTypeCatalogEntry
} from "./index";

const manufacturerEntries: AircraftManufacturerCatalogEntry[] = aircraftManufacturers.map(
  ({ id, name }) => ({ id, name })
);

const aircraftEntries: AircraftTypeCatalogEntry[] = aircraftTypes.map(
  ({ id, manufacturerId, name, family }) => ({ id, manufacturerId, name, family })
);

describe("aircraft catalog consistency", () => {
  it("reports no consistency problems for the shipped manufacturer and aircraft catalogs", () => {
    expect(aircraftCatalogDiagnostics).toEqual({ valid: true, diagnostics: [] });
    expect(validateAircraftCatalog(manufacturerEntries, aircraftEntries).valid).toBe(true);
  });

  it("rejects an aircraft type whose manufacturerId is not in the manufacturer catalog", () => {
    const orphanedType: AircraftTypeCatalogEntry = {
      ...aircraftEntries[0],
      id: "aircraft-type:orphan-x1",
      manufacturerId: "manufacturer:missing"
    };

    const result = validateAircraftCatalog(manufacturerEntries, [...aircraftEntries, orphanedType]);

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "unknown-manufacturer",
        entryId: "aircraft-type:orphan-x1",
        message: expect.stringContaining("manufacturer:missing")
      })
    ]);
  });

  it("rejects an aircraft type whose display name does not use its manufacturer brand", () => {
    const kestrelType = aircraftEntries.find(
      (entry) => entry.manufacturerId === "manufacturer:kestrel"
    );
    expect(kestrelType).toBeDefined();
    if (!kestrelType) return;

    const mislabeledType: AircraftTypeCatalogEntry = {
      ...kestrelType,
      name: kestrelType.name.replace("Kestrel ", "Aster ")
    };

    const result = validateAircraftCatalog(
      manufacturerEntries,
      aircraftEntries.map((entry) => (entry.id === mislabeledType.id ? mislabeledType : entry))
    );

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "aircraft-name-prefix",
        entryId: mislabeledType.id
      })
    ]);
  });

  it("requires the manufacturer brand to match a whole word at the start of the name", () => {
    const asterType = aircraftEntries.find(
      (entry) => entry.manufacturerId === "manufacturer:aster"
    );
    expect(asterType).toBeDefined();
    if (!asterType) return;

    const lookalikeType: AircraftTypeCatalogEntry = {
      ...asterType,
      name: "Asterix A-8 Courier"
    };

    const result = validateAircraftCatalog(
      manufacturerEntries,
      aircraftEntries.map((entry) => (entry.id === lookalikeType.id ? lookalikeType : entry))
    );

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "aircraft-name-prefix",
        entryId: lookalikeType.id
      })
    ]);
  });

  it("rejects an aircraft family that does not use its manufacturer brand", () => {
    const velaType = aircraftEntries.find((entry) => entry.manufacturerId === "manufacturer:vela");
    expect(velaType).toBeDefined();
    if (!velaType) return;

    const mislabeledFamily: AircraftTypeCatalogEntry = {
      ...velaType,
      family: "Nova"
    };

    const result = validateAircraftCatalog(
      manufacturerEntries,
      aircraftEntries.map((entry) => (entry.id === mislabeledFamily.id ? mislabeledFamily : entry))
    );

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "aircraft-family-prefix",
        entryId: mislabeledFamily.id
      })
    ]);
  });

  it("rejects an aircraft type ID that does not carry its manufacturer slug", () => {
    const hawthorneType = aircraftEntries.find(
      (entry) => entry.manufacturerId === "manufacturer:hawthorne"
    );
    expect(hawthorneType).toBeDefined();
    if (!hawthorneType) return;

    const misidentifiedType: AircraftTypeCatalogEntry = {
      ...hawthorneType,
      id: "aircraft-type:aster-wrong-slug"
    };

    const result = validateAircraftCatalog(
      manufacturerEntries,
      aircraftEntries.map((entry) => (entry.id === hawthorneType.id ? misidentifiedType : entry))
    );

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "aircraft-id-prefix",
        entryId: "aircraft-type:aster-wrong-slug",
        message: expect.stringContaining("aircraft-type:hawthorne-")
      })
    ]);
  });

  it("reports duplicate manufacturer IDs and duplicate aircraft type IDs", () => {
    const duplicateManufacturer = { ...manufacturerEntries[0] };
    const duplicateAircraftType = { ...aircraftEntries[0] };

    const result = validateAircraftCatalog(
      [...manufacturerEntries, duplicateManufacturer],
      [...aircraftEntries, duplicateAircraftType]
    );

    expect(result.valid).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      "duplicate-manufacturer-id",
      "duplicate-aircraft-type-id"
    ]);
  });

  it("reports a manufacturer that has no aircraft types in the catalog", () => {
    const extraManufacturer: AircraftManufacturerCatalogEntry = {
      id: "manufacturer:solstice",
      name: "Solstice Airframes"
    };

    const result = validateAircraftCatalog(
      [...manufacturerEntries, extraManufacturer],
      aircraftEntries
    );

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "unused-manufacturer",
        entryId: "manufacturer:solstice"
      })
    ]);
  });

  it("flags every aircraft of a removed manufacturer and still counts the remaining manufacturers", () => {
    const asterTypeIds = aircraftEntries
      .filter((entry) => entry.manufacturerId === "manufacturer:aster")
      .map((entry) => entry.id);
    const manufacturersWithoutAster = manufacturerEntries.filter(
      (entry) => entry.id !== "manufacturer:aster"
    );

    const result = validateAircraftCatalog(manufacturersWithoutAster, aircraftEntries);

    expect(result.valid).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(
      asterTypeIds.map(() => "unknown-manufacturer")
    );
    expect(result.diagnostics.map((diagnostic) => diagnostic.entryId)).toEqual(asterTypeIds);
  });
});
