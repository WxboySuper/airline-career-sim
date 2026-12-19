import { saveGameSchema, type SaveGame } from "./index.js";
import { z } from "zod";

/** Current on-disk save format understood by this package. */
export const CURRENT_FORMAT_VERSION = 1;

/** Zod schema for the versioned wrapper stored by local save adapters. */
export const saveEnvelopeSchema = z.object({
  formatVersion: z.number().int().nonnegative(),
  savedAt: z.string().datetime({ offset: true }),
  revision: z.number().int().nonnegative().optional(),
  game: z.unknown()
});

/** A validated save envelope before its game payload is checked. */
export type SaveEnvelope = z.infer<typeof saveEnvelopeSchema>;

/** Envelope returned after migration and game validation. */
export type OpenedSaveEnvelope = Omit<SaveEnvelope, "game" | "formatVersion"> & {
  formatVersion: typeof CURRENT_FORMAT_VERSION;
  game: SaveGame;
};

/** Reasons opening a saved envelope can fail. */
export type SaveEnvelopeErrorCode =
  | "corrupt-data"
  | "invalid-shape"
  | "unsupported-future-version"
  | "invalid-game"
  | "missing-migration";

/** Typed failure raised while decoding or migrating a save envelope. */
export class SaveEnvelopeError extends Error {
  /** Creates a typed save-envelope error. */
  constructor(
    readonly code: SaveEnvelopeErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "SaveEnvelopeError";
  }
}

type Migration = {
  fromVersion: number;
  toVersion: number;
  migrate: (envelope: SaveEnvelope) => SaveEnvelope;
};

/** Ordered, deterministic migrations for prior save envelope formats. */
export const SAVE_MIGRATIONS: readonly Migration[] = [
  { fromVersion: 0, toVersion: 1, migrate: (envelope) => ({ ...envelope, formatVersion: 1 }) }
];

/** Creates and validates a current-version envelope for a game save. */
export function createSaveEnvelope(
  game: SaveGame,
  options: { savedAt: string; revision: number }
): OpenedSaveEnvelope {
  return openSaveEnvelope({ formatVersion: CURRENT_FORMAT_VERSION, ...options, game });
}

/** Parses, migrates, and validates a save envelope and its game payload. */
export function openSaveEnvelope(input: string | Uint8Array | unknown): OpenedSaveEnvelope {
  let parsed: unknown;
  try {
    const json = input instanceof Uint8Array ? new TextDecoder().decode(input) : input;
    parsed = typeof json === "string" ? JSON.parse(json) : json;
  } catch (cause) {
    throw new SaveEnvelopeError("corrupt-data", "Save data is not valid JSON.", { cause });
  }

  const shape = saveEnvelopeSchema.safeParse(parsed);
  if (!shape.success) {
    throw new SaveEnvelopeError("invalid-shape", "Save envelope has an invalid shape.", {
      cause: shape.error
    });
  }
  if (shape.data.formatVersion > CURRENT_FORMAT_VERSION) {
    throw new SaveEnvelopeError(
      "unsupported-future-version",
      `Save format ${shape.data.formatVersion} is newer than supported format ${CURRENT_FORMAT_VERSION}.`
    );
  }

  let envelope = shape.data;
  while (envelope.formatVersion < CURRENT_FORMAT_VERSION) {
    const migration = SAVE_MIGRATIONS.find((step) => step.fromVersion === envelope.formatVersion);
    if (!migration) {
      throw new SaveEnvelopeError(
        "missing-migration",
        `No migration exists for save format ${envelope.formatVersion}.`
      );
    }
    if (migration.toVersion <= migration.fromVersion) {
      throw new SaveEnvelopeError(
        "missing-migration",
        "Save migration registry must move forward."
      );
    }
    const migrated = migration.migrate(envelope);
    if (migrated.formatVersion !== migration.toVersion) {
      throw new SaveEnvelopeError(
        "missing-migration",
        "Save migration returned an unexpected format version."
      );
    }
    envelope = migrated;
  }

  const game = saveGameSchema.safeParse(envelope.game);
  if (!game.success) {
    throw new SaveEnvelopeError("invalid-game", "Save envelope game data is invalid.", {
      cause: game.error
    });
  }
  return { ...envelope, formatVersion: CURRENT_FORMAT_VERSION, game: game.data };
}
