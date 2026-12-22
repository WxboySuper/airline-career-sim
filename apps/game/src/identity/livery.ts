import {
  DEFAULT_AIRLINE_LIVERY,
  type AirlineLivery,
  type LiveryColorId,
  type TailEmblemId
} from "@airline-career-sim/shared";

/** A selectable primary livery color preset. */
export interface LiveryColorPreset {
  id: LiveryColorId;
  name: string;
  color: string;
  /** Text and emblem ink that stays readable on the color. */
  ink: string;
  /** Short description shown in the start screen picker. */
  description: string;
}

/** A selectable original tail emblem preset. */
export interface TailEmblemPreset {
  id: TailEmblemId;
  name: string;
  description: string;
}

/** Livery preset resolved to the values needed by UI and SVG art. */
export interface ResolvedLivery {
  colorId: LiveryColorId;
  emblemId: TailEmblemId;
  colorName: string;
  emblemName: string;
  color: string;
  ink: string;
}

/** All primary livery colors available to a new airline. */
export const LIVERY_COLOR_PRESETS: readonly LiveryColorPreset[] = [
  {
    id: "cobalt",
    name: "Cobalt",
    color: "#3D6BFF",
    ink: "#F7FAFF",
    description: "Deep signal blue"
  },
  {
    id: "azure",
    name: "Azure",
    color: "#1E9BD7",
    ink: "#F5FBFF",
    description: "Clear sky blue"
  },
  {
    id: "teal",
    name: "Teal",
    color: "#0F9F9A",
    ink: "#F3FFFD",
    description: "Cold sea green"
  },
  {
    id: "jade",
    name: "Jade",
    color: "#1FAE73",
    ink: "#F4FFF9",
    description: "Bright mineral green"
  },
  {
    id: "pine",
    name: "Pine",
    color: "#2F8F55",
    ink: "#F5FFF8",
    description: "Dark forest green"
  },
  {
    id: "violet",
    name: "Violet",
    color: "#7A5AF8",
    ink: "#FAF8FF",
    description: "Electric indigo"
  },
  {
    id: "plum",
    name: "Plum",
    color: "#B24BC4",
    ink: "#FDF7FF",
    description: "Cool orchid purple"
  },
  {
    id: "magenta",
    name: "Magenta",
    color: "#C04BD6",
    ink: "#FFF7FB",
    description: "Cool orchid magenta"
  }
];

/** All original tail emblems available to a new airline. */
export const TAIL_EMBLEM_PRESETS: readonly TailEmblemPreset[] = [
  { id: "north-star", name: "North star", description: "Four-point compass mark" },
  { id: "cedar", name: "Cedar", description: "Stacked conifer mark" },
  { id: "current", name: "Current", description: "Twin river wave mark" },
  { id: "ridge", name: "Ridge", description: "Twin mountain peak mark" },
  { id: "orbit", name: "Orbit", description: "Ringed planet mark" },
  { id: "beacon", name: "Beacon", description: "Lantern beam mark" },
  { id: "kite", name: "Kite", description: "Angular kite mark" },
  { id: "flint", name: "Flint", description: "Cut diamond mark" }
];

const COLOR_BY_ID = new Map<LiveryColorId, LiveryColorPreset>(
  LIVERY_COLOR_PRESETS.map((preset) => [preset.id, preset])
);
const EMBLEM_BY_ID = new Map<TailEmblemId, TailEmblemPreset>(
  TAIL_EMBLEM_PRESETS.map((preset) => [preset.id, preset])
);

/**
 * Returns the color preset for a livery color ID, falling back to cobalt.
 *
 * @param colorId - Saved livery color ID.
 * @returns Matching preset.
 */
export function getLiveryColorPreset(colorId: LiveryColorId): LiveryColorPreset {
  return (
    COLOR_BY_ID.get(colorId) ??
    LIVERY_COLOR_PRESETS[0] ?? {
      id: "cobalt",
      name: "Cobalt",
      color: "#3D6BFF",
      ink: "#F7FAFF",
      description: "Deep signal blue"
    }
  );
}

/**
 * Returns the tail emblem preset for an emblem ID, falling back to the north star.
 *
 * @param emblemId - Saved tail emblem ID.
 * @returns Matching preset.
 */
export function getTailEmblemPreset(emblemId: TailEmblemId): TailEmblemPreset {
  return (
    EMBLEM_BY_ID.get(emblemId) ??
    TAIL_EMBLEM_PRESETS[0] ?? {
      id: "north-star",
      name: "North star",
      description: "Four-point compass mark"
    }
  );
}

/**
 * Resolves an optional saved livery into concrete colors and names.
 *
 * Old saves have no livery field, so they receive the default livery without changing the save.
 *
 * @param livery - Saved airline livery, when present.
 * @returns Resolved livery values for rendering.
 */
export function resolveLivery(livery: AirlineLivery | undefined): ResolvedLivery {
  const chosen = livery ?? DEFAULT_AIRLINE_LIVERY;
  const colorPreset = getLiveryColorPreset(chosen.colorId);
  const emblemPreset = getTailEmblemPreset(chosen.emblemId);
  return {
    colorId: colorPreset.id,
    emblemId: emblemPreset.id,
    colorName: colorPreset.name,
    emblemName: emblemPreset.name,
    color: colorPreset.color,
    ink: colorPreset.ink
  };
}
