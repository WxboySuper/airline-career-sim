/**
 * Consistency checks for the aircraft manufacturer and aircraft type catalogs.
 *
 * The Zod schemas validate each entry on its own. These checks cover the
 * relationships between entries: every aircraft must resolve to a known
 * manufacturer, and its identity (ID, display name, family) must match the
 * manufacturer brand.
 */

/** Manufacturer fields the catalog validator reads. */
export interface AircraftManufacturerCatalogEntry {
  id: string;
  name: string;
}

/** Aircraft type fields the catalog validator reads. */
export interface AircraftTypeCatalogEntry {
  id: string;
  manufacturerId: string;
  name: string;
  family: string;
}

/** Failure categories reported when validating the aircraft catalog. */
export type AircraftCatalogDiagnosticCode =
  | "duplicate-manufacturer-id"
  | "duplicate-aircraft-type-id"
  | "unknown-manufacturer"
  | "aircraft-name-prefix"
  | "aircraft-family-prefix"
  | "aircraft-id-prefix"
  | "unused-manufacturer";

/** One catalog consistency failure, naming the catalog entry it is about. */
export interface AircraftCatalogDiagnostic {
  code: AircraftCatalogDiagnosticCode;
  entryId: string;
  message: string;
}

/** Outcome of validating manufacturer references and naming across the aircraft catalog. */
export interface AircraftCatalogValidationResult {
  valid: boolean;
  diagnostics: AircraftCatalogDiagnostic[];
}

/**
 * Extracts the brand token used at the start of a manufacturer's aircraft names.
 *
 * @param manufacturerName - Full manufacturer name, e.g. "Aster Aviation".
 * @returns The first word of the name, e.g. "Aster".
 */
function manufacturerBrand(manufacturerName: string): string {
  const [brand = ""] = manufacturerName.trim().split(/\s+/);
  return brand;
}

/**
 * Extracts the slug portion of a manufacturer ID.
 *
 * @param manufacturerId - Branded manufacturer ID, e.g. "manufacturer:aster".
 * @returns The slug after the prefix, e.g. "aster".
 */
function manufacturerSlug(manufacturerId: string): string {
  const separatorIndex = manufacturerId.indexOf(":");
  return separatorIndex === -1 ? manufacturerId : manufacturerId.slice(separatorIndex + 1);
}

/**
 * Indexes manufacturers by ID and reports duplicate IDs.
 *
 * @param manufacturers - Manufacturer catalog entries.
 * @returns The first entry for each ID, plus duplicate diagnostics.
 */
function indexManufacturers(manufacturers: readonly AircraftManufacturerCatalogEntry[]): {
  byId: Map<string, AircraftManufacturerCatalogEntry>;
  diagnostics: AircraftCatalogDiagnostic[];
} {
  const byId = new Map<string, AircraftManufacturerCatalogEntry>();
  const diagnostics: AircraftCatalogDiagnostic[] = [];

  for (const manufacturer of manufacturers) {
    if (byId.has(manufacturer.id)) {
      diagnostics.push({
        code: "duplicate-manufacturer-id",
        entryId: manufacturer.id,
        message: `Manufacturer ID ${manufacturer.id} appears more than once in the manufacturer catalog.`
      });
      continue;
    }
    byId.set(manufacturer.id, manufacturer);
  }

  return { byId, diagnostics };
}

/**
 * Checks that one aircraft type's ID, name, and family match its manufacturer.
 *
 * @param aircraftType - Aircraft type entry to check.
 * @param manufacturer - The resolved manufacturer for the aircraft type.
 * @returns Diagnostics for each identity mismatch; empty when consistent.
 */
function validateAircraftTypeIdentity(
  aircraftType: AircraftTypeCatalogEntry,
  manufacturer: AircraftManufacturerCatalogEntry
): AircraftCatalogDiagnostic[] {
  const diagnostics: AircraftCatalogDiagnostic[] = [];
  const brand = manufacturerBrand(manufacturer.name);

  if (!aircraftType.name.startsWith(`${brand} `)) {
    diagnostics.push({
      code: "aircraft-name-prefix",
      entryId: aircraftType.id,
      message: `Aircraft type ${aircraftType.id} name "${aircraftType.name}" must start with "${brand} " to match manufacturer ${manufacturer.name}.`
    });
  }

  if (!aircraftType.family.startsWith(`${brand} `)) {
    diagnostics.push({
      code: "aircraft-family-prefix",
      entryId: aircraftType.id,
      message: `Aircraft type ${aircraftType.id} family "${aircraftType.family}" must start with "${brand} " to match manufacturer ${manufacturer.name}.`
    });
  }

  const expectedIdPrefix = `aircraft-type:${manufacturerSlug(manufacturer.id)}-`;
  if (!aircraftType.id.startsWith(expectedIdPrefix)) {
    diagnostics.push({
      code: "aircraft-id-prefix",
      entryId: aircraftType.id,
      message: `Aircraft type ${aircraftType.id} ID must start with "${expectedIdPrefix}" to match manufacturer ${manufacturer.id}.`
    });
  }

  return diagnostics;
}

/**
 * Validates that aircraft types resolve to catalog manufacturers and keep
 * manufacturer-consistent identities, and that every manufacturer has aircraft.
 *
 * @param manufacturers - Manufacturer catalog entries.
 * @param aircraftTypes - Aircraft type catalog entries.
 * @returns Whether the catalog is consistent, with one diagnostic per failure.
 */
export function validateAircraftCatalog(
  manufacturers: readonly AircraftManufacturerCatalogEntry[],
  aircraftTypes: readonly AircraftTypeCatalogEntry[]
): AircraftCatalogValidationResult {
  const manufacturerIndex = indexManufacturers(manufacturers);
  const diagnostics: AircraftCatalogDiagnostic[] = [...manufacturerIndex.diagnostics];
  const seenTypeIds = new Set<string>();
  const referencedManufacturerIds = new Set<string>();

  for (const aircraftType of aircraftTypes) {
    if (seenTypeIds.has(aircraftType.id)) {
      diagnostics.push({
        code: "duplicate-aircraft-type-id",
        entryId: aircraftType.id,
        message: `Aircraft type ID ${aircraftType.id} appears more than once in the aircraft catalog.`
      });
      continue;
    }
    seenTypeIds.add(aircraftType.id);

    const manufacturer = manufacturerIndex.byId.get(aircraftType.manufacturerId);
    if (!manufacturer) {
      diagnostics.push({
        code: "unknown-manufacturer",
        entryId: aircraftType.id,
        message: `Aircraft type ${aircraftType.id} references unknown manufacturer ${aircraftType.manufacturerId}.`
      });
      continue;
    }

    referencedManufacturerIds.add(manufacturer.id);
    diagnostics.push(...validateAircraftTypeIdentity(aircraftType, manufacturer));
  }

  for (const manufacturer of manufacturerIndex.byId.values()) {
    if (!referencedManufacturerIds.has(manufacturer.id)) {
      diagnostics.push({
        code: "unused-manufacturer",
        entryId: manufacturer.id,
        message: `Manufacturer ${manufacturer.id} has no aircraft types in the catalog.`
      });
    }
  }

  return { valid: diagnostics.length === 0, diagnostics };
}
