import type { CareerObjective, FeatureUnlockId, SaveGame } from "@airline-career-sim/shared";

/** Result of applying objective feature unlock rewards. */
export type UnlockApplicationResult =
  { ok: true; value: SaveGame } | { ok: false; error: "unknown-unlock" };

/** Applies an objective's declared feature unlock rewards to a save. */
export const applyObjectiveUnlocks = (
  save: SaveGame,
  objective: CareerObjective
): UnlockApplicationResult => {
  const rewarded = new Set(objective.rewards.unlockIds);
  if ([...rewarded].some((id) => !save.featureUnlocks.some((unlock) => unlock.id === id))) {
    return { ok: false, error: "unknown-unlock" };
  }
  const featureUnlocks = [...new Set([...save.airline.featureUnlocks, ...rewarded])];
  return {
    ok: true,
    value: {
      ...save,
      airline: { ...save.airline, featureUnlocks },
      featureUnlocks: save.featureUnlocks.map((unlock) =>
        rewarded.has(unlock.id) && !unlock.unlockedAt
          ? { ...unlock, unlockedAt: save.currentGameTime }
          : unlock
      )
    }
  };
};

/** Checks whether a feature unlock is present in the airline state. */
export const isFeatureUnlocked = (save: SaveGame, unlockId: FeatureUnlockId): boolean =>
  save.airline.featureUnlocks.includes(unlockId);

/** Checks whether content requiring all listed unlocks is visible. */
export const isContentVisible = (
  save: SaveGame,
  requiredUnlockIds: readonly FeatureUnlockId[]
): boolean => requiredUnlockIds.every((unlockId) => isFeatureUnlocked(save, unlockId));
