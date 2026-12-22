import type { CareerObjective, FeatureUnlockId, SaveGame } from "@airline-career-sim/shared";

/** Successful feature unlock application result. */
export interface UnlockApplicationSuccess {
  /** Indicates that every reward unlock was applied. */
  ok: true;
  /** Save with the reward unlocks granted and stamped. */
  value: SaveGame;
}

/** Failed feature unlock application result that names the unknown reward IDs. */
export interface UnlockApplicationFailure {
  /** Indicates that no unlock was applied. */
  ok: false;
  /** Stable machine-readable failure code. */
  error: "unknown-unlock";
  /** Reward unlock IDs that are missing from the save's unlock catalog, in reward order. */
  unknownUnlockIds: FeatureUnlockId[];
}

/** Result of applying objective feature unlock rewards to a save. */
export type UnlockApplicationResult = UnlockApplicationSuccess | UnlockApplicationFailure;

/**
 * Applies an objective's declared feature unlock rewards to a save.
 *
 * Granting is idempotent: an unlock already held keeps its original `unlockedAt` stamp, and
 * re-applying the same objective returns an identical save. The input save is never mutated.
 * When any reward ID is absent from the save's unlock catalog, nothing is applied and the
 * failure lists every unknown ID so the caller can report it.
 *
 * @param save - Save to grant the unlocks on.
 * @param objective - Objective whose `rewards.unlockIds` are granted.
 * @returns A success with the updated save, or a failure naming the unknown unlock IDs.
 */
export const applyObjectiveUnlocks = (
  save: SaveGame,
  objective: CareerObjective
): UnlockApplicationResult => {
  const rewarded = [...new Set(objective.rewards.unlockIds)];
  const unknownUnlockIds = rewarded.filter(
    (id) => !save.featureUnlocks.some((unlock) => unlock.id === id)
  );
  if (unknownUnlockIds.length > 0) {
    return { ok: false, error: "unknown-unlock", unknownUnlockIds };
  }
  const rewardedSet = new Set(rewarded);
  const featureUnlocks = [...new Set([...save.airline.featureUnlocks, ...rewarded])];
  return {
    ok: true,
    value: {
      ...save,
      airline: { ...save.airline, featureUnlocks },
      featureUnlocks: save.featureUnlocks.map((unlock) =>
        rewardedSet.has(unlock.id) && !unlock.unlockedAt
          ? { ...unlock, unlockedAt: save.currentGameTime }
          : unlock
      )
    }
  };
};

/**
 * Checks whether a feature unlock is present in the airline state.
 *
 * @param save - Save to inspect.
 * @param unlockId - Feature unlock to look for.
 * @returns True when the airline holds the unlock.
 */
export const isFeatureUnlocked = (save: SaveGame, unlockId: FeatureUnlockId): boolean =>
  save.airline.featureUnlocks.includes(unlockId);

/**
 * Lists the required feature unlocks the airline does not hold, so a UI can say what is
 * missing. Duplicates are removed and the requested order is kept.
 *
 * @param save - Save to inspect.
 * @param requiredUnlockIds - Unlocks that gate a piece of content.
 * @returns Required unlock IDs the airline lacks; empty when every requirement is held.
 */
export const getMissingFeatureUnlocks = (
  save: SaveGame,
  requiredUnlockIds: readonly FeatureUnlockId[]
): FeatureUnlockId[] => [
  ...new Set(requiredUnlockIds.filter((unlockId) => !isFeatureUnlocked(save, unlockId)))
];

/**
 * Checks whether content requiring all listed unlocks is visible. Content with no requirements
 * is always visible; any missing unlock hides it.
 *
 * @param save - Save to inspect.
 * @param requiredUnlockIds - Unlocks that gate the content.
 * @returns True when no required unlock is missing.
 */
export const isContentVisible = (
  save: SaveGame,
  requiredUnlockIds: readonly FeatureUnlockId[]
): boolean => getMissingFeatureUnlocks(save, requiredUnlockIds).length === 0;
