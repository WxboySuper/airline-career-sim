import {
  featureUnlockIdSchema,
  type FeatureUnlockId,
  type SaveGame
} from "@airline-career-sim/shared";

/** Feature unlock IDs used to gate the shell's workspace and aircraft panels. */
export const FEATURE_UNLOCK_IDS = {
  inbox: featureUnlockIdSchema.parse("unlock:inbox"),
  finance: featureUnlockIdSchema.parse("unlock:business-finance-view"),
  reports: featureUnlockIdSchema.parse("unlock:operations-report"),
  maintenance: featureUnlockIdSchema.parse("unlock:maintenance-view"),
  scheduleBoard: featureUnlockIdSchema.parse("unlock:simplified-schedule-board")
} as const;

/** Props for the locked-feature notice shown in place of gated panel content. */
export interface LockedFeatureNoticeProps {
  save: SaveGame;
  unlockId: FeatureUnlockId;
}

interface LockedFeatureCopy {
  name: string;
  description: string;
  requirement: string;
}

/**
 * Resolves player-facing copy for a locked feature from the save's unlock and objective catalog.
 *
 * @param save - Current save supplying feature metadata and objective titles.
 * @param unlockId - Feature unlock required by the panel.
 * @returns Feature name, description, and unlock requirement sentence.
 */
function describeLockedFeature(save: SaveGame, unlockId: FeatureUnlockId): LockedFeatureCopy {
  const unlock = save.featureUnlocks.find((candidate) => candidate.id === unlockId);
  const sourceObjective = unlock?.sourceObjectiveId
    ? save.objectives.find((objective) => objective.id === unlock.sourceObjectiveId)
    : undefined;
  return {
    name: unlock?.name ?? unlockId,
    description:
      unlock?.description ?? "This feature is not available for the current career phase.",
    requirement: sourceObjective
      ? `Complete “${sourceObjective.title}” to unlock this feature.`
      : "Continue the career path to unlock this feature."
  };
}

/**
 * Displays why a feature-gated panel is locked and which objective unlocks it.
 *
 * @param props - Current save and the required feature unlock ID.
 * @returns Locked-feature notice.
 */
export function LockedFeatureNotice({ save, unlockId }: LockedFeatureNoticeProps) {
  const copy = describeLockedFeature(save, unlockId);
  return (
    <div className="locked-feature" role="status">
      <span className="tag tag--locked">Locked</span>
      <h3 className="locked-feature__title">{copy.name}</h3>
      <p className="empty-copy">{copy.description}</p>
      <p className="locked-feature__requirement">{copy.requirement}</p>
    </div>
  );
}
