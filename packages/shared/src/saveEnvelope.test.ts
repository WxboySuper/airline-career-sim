import { describe, expect, it } from "vitest";
import { createNewAirlineSave } from "../../game-core/dist/index.js";
import {
  CURRENT_FORMAT_VERSION,
  SaveEnvelopeError,
  createSaveEnvelope,
  openSaveEnvelope
} from "./index.js";

const game = createNewAirlineSave({
  userId: "user:save-test" as never,
  airlineName: "Test Air",
  founderName: "Test Founder",
  airlineCode: "TA",
  starterAirportId: "airport:kccy" as never,
  createdAt: "2026-05-11T08:00:00.000Z",
  currentGameTime: "2026-05-11T08:00:00.000Z"
});

const envelope = (formatVersion: number) => ({
  formatVersion,
  savedAt: "2026-05-11T08:00:00.000Z",
  revision: 2,
  game
});

describe("save envelope", () => {
  it("migrates an older envelope and validates its game", () => {
    expect(openSaveEnvelope(envelope(0))).toMatchObject({
      formatVersion: CURRENT_FORMAT_VERSION,
      revision: 2,
      game
    });
  });

  it("refuses future formats without downgrading them", () => {
    expect(() => openSaveEnvelope(envelope(CURRENT_FORMAT_VERSION + 1))).toThrow(
      expect.objectContaining<Partial<SaveEnvelopeError>>({ code: "unsupported-future-version" })
    );
  });

  it("reports corrupt JSON separately from a malformed envelope", () => {
    expect(() => openSaveEnvelope("{")).toThrow(
      expect.objectContaining<Partial<SaveEnvelopeError>>({ code: "corrupt-data" })
    );
    expect(() => openSaveEnvelope({ formatVersion: 1 })).toThrow(
      expect.objectContaining<Partial<SaveEnvelopeError>>({ code: "invalid-shape" })
    );
  });

  it("accepts UTF-8 JSON bytes", () => {
    const bytes = new TextEncoder().encode(JSON.stringify(envelope(CURRENT_FORMAT_VERSION)));
    expect(openSaveEnvelope(bytes).game).toEqual(game);
  });

  it("reports a malformed game separately from a malformed envelope", () => {
    expect(() => openSaveEnvelope({ ...envelope(CURRENT_FORMAT_VERSION), game: {} })).toThrow(
      expect.objectContaining<Partial<SaveEnvelopeError>>({ code: "invalid-game" })
    );
  });

  it("opens a current envelope idempotently", () => {
    const current = envelope(CURRENT_FORMAT_VERSION);
    expect(openSaveEnvelope(openSaveEnvelope(current))).toEqual(openSaveEnvelope(current));
  });

  it("creates a validated envelope at the current format version", () => {
    expect(createSaveEnvelope(game, { savedAt: "2026-05-11T08:00:00.000Z", revision: 4 })).toEqual({
      formatVersion: CURRENT_FORMAT_VERSION,
      savedAt: "2026-05-11T08:00:00.000Z",
      revision: 4,
      game
    });
  });

  it("rejects invalid envelope metadata", () => {
    expect(() => createSaveEnvelope(game, { savedAt: "bad-time", revision: -1 })).toThrow(
      expect.objectContaining<Partial<SaveEnvelopeError>>({ code: "invalid-shape" })
    );
  });

  it("accepts savedAt with numeric timezone offsets and rejects offset-free timestamps", () => {
    const withOffset = createSaveEnvelope(game, {
      savedAt: "2026-05-11T08:00:00-05:00",
      revision: 5
    });
    expect(withOffset.savedAt).toBe("2026-05-11T08:00:00-05:00");

    expect(() => createSaveEnvelope(game, { savedAt: "2026-05-11T08:00:00", revision: 5 })).toThrow(
      expect.objectContaining<Partial<SaveEnvelopeError>>({ code: "invalid-shape" })
    );
  });
});
