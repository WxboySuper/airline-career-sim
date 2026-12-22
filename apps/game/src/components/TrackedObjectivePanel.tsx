import type { CareerObjective, SaveGame } from "@airline-career-sim/shared";

import { formatMoney, formatObjectiveType } from "../game/format";
import {
  getRequirementProgressRows,
  getTrackedObjectiveView,
  type ObjectiveView,
  type RequirementProgressRow
} from "../game/selectors";
import type { GameStore } from "../game/store";

/** Props for the tracked objective panel. */
export interface TrackedObjectivePanelProps {
  save: SaveGame;
  store: GameStore;
}

const HINTS_BY_REQUIREMENT: Record<string, string> = {
  "choose-route":
    "Pick an unlocked airport on the map and open the first route from your home base.",
  "build-schedule": "Select your route on the map and build a daily round trip.",
  "run-operating-period": "Resume the clock and let a scheduled operating day complete.",
  "review-report": "Open Reports and mark an operations report reviewed.",
  "maintain-reliability": "Resume the clock and operate clean days without cancellations.",
  "use-catch-up": "Resume the clock and run a complete operating day.",
  "complete-contract": "Contract acceptance is not available in this shell yet.",
  "review-finance": "Open the Finance ledger from the command rail.",
  "review-maintenance": "Open the Aircraft drawer from the command rail.",
  "apply-for-certification": "Commuter certification decisions are not available in this shell yet."
};

/**
 * Returns the next practical instruction for an objective from its unmet requirements.
 *
 * @param view - Current objective view.
 * @param rows - Requirement progress rows.
 * @returns Player-facing next-step sentence.
 */
function getActionHint(view: ObjectiveView, rows: readonly RequirementProgressRow[]): string {
  if (view.pendingClaim) {
    return "Objective complete. Claim the reward to unlock the next objective.";
  }
  const firstUnmet = rows.find((row) => !row.met);
  if (!firstUnmet) {
    return "All requirements are met. The objective is ready to complete.";
  }
  return (
    HINTS_BY_REQUIREMENT[firstUnmet.type] ??
    "Keep operating the schedule and watch the operations reports."
  );
}

/**
 * Formats an objective reward summary from the save's declared unlock catalog.
 *
 * @param save - Save supplying unlock names.
 * @param objective - Objective supplying reward data.
 * @returns Reward lines for display.
 */
function getRewardLines(save: SaveGame, objective: CareerObjective): string[] {
  const lines: string[] = [];
  if (objective.rewards.cash !== undefined) {
    lines.push(`${formatMoney(objective.rewards.cash)} cash`);
  }
  if (objective.rewards.reputation !== undefined && objective.rewards.reputation > 0) {
    lines.push(`+${objective.rewards.reputation} reputation`);
  }
  if (objective.rewards.operationalTrust !== undefined && objective.rewards.operationalTrust > 0) {
    lines.push(`+${objective.rewards.operationalTrust} operational trust`);
  }
  for (const unlockId of objective.rewards.unlockIds) {
    const unlock = save.featureUnlocks.find((candidate) => candidate.id === unlockId);
    lines.push(unlock ? unlock.name : unlockId);
  }
  return lines;
}

/**
 * Persistent tracked objective panel showing real requirement progress and reward claim action.
 *
 * @param props - Current save and store API.
 * @returns Objective panel.
 */
export function TrackedObjectivePanel({ save, store }: TrackedObjectivePanelProps) {
  const view = getTrackedObjectiveView(save);
  if (!view) {
    return (
      <aside className="tracked-objective tracked-objective--empty" aria-label="Tracked objective">
        <p className="eyebrow">Tracked objective</p>
        <p className="empty-copy">No active objective is tracked for this career.</p>
      </aside>
    );
  }

  const rows = getRequirementProgressRows(view.objective, view.progress);
  const rewardLines = getRewardLines(save, view.objective);
  const statusLabel = view.pendingClaim
    ? "Complete · reward ready"
    : view.claimed
      ? "Complete · claimed"
      : view.progress.status;

  return (
    <aside className="tracked-objective" aria-label="Tracked objective">
      <div className="tracked-objective__top">
        <p className="eyebrow">Tracked objective</p>
        <span className="type-badge">{formatObjectiveType(view.objective.objectiveType)}</span>
      </div>
      <h2 className="tracked-objective__title">{view.objective.title}</h2>
      <p className="tracked-objective__description">{view.objective.description}</p>

      <ul className="requirement-list">
        {rows.map((row) => {
          const percent = row.target <= 0 ? 100 : Math.min(100, (row.current / row.target) * 100);
          return (
            <li key={row.id} className={`requirement${row.met ? " requirement--met" : ""}`}>
              <div className="requirement__header">
                <span>{row.description}</span>
                <span className="requirement__count">
                  {row.current} / {row.target}
                </span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={row.target}
                aria-valuenow={Math.min(row.current, row.target)}
                aria-label={row.description}
              >
                <span className="progress-track__fill" style={{ width: `${percent}%` }} />
              </div>
            </li>
          );
        })}
      </ul>

      <p className="tracked-objective__hint">{getActionHint(view, rows)}</p>

      <div className="tracked-objective__footer">
        <span className="status-label">{statusLabel}</span>
        {rewardLines.length > 0 ? (
          <span className="reward-line">Reward: {rewardLines.join(" · ")}</span>
        ) : null}
      </div>

      {view.pendingClaim ? (
        <button
          className="primary-button primary-button--compact"
          type="button"
          onClick={() => void store.claimObjective(view.objective.id)}
        >
          Claim Reward &amp; Activate Next
        </button>
      ) : null}
    </aside>
  );
}
