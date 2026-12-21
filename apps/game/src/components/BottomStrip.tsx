import {
  formatCountdown,
  formatPaceDetails
} from "../game/format";
import {
  formatOperatingDays,
  getNextScheduledFlight,
  getPendingClaimObjective,
  getUpcomingDayProgress
} from "../game/selectors";
import type { GameStore } from "../game/store";
import type { SaveGame } from "@airline-career-sim/shared";

/** Props for the floating bottom simulation strip. */
export interface BottomStripProps {
  save: SaveGame;
  nowIso: string;
  events: readonly string[];
  store: GameStore;
}

/**
 * Bottom simulation strip with pause/resume, save pace, next flight, clock countdown, and events.
 *
 * @param props - Current save, wall-clock time, event log, and store API.
 * @returns Floating bottom strip.
 */
export function BottomStrip({ save, nowIso, events, store }: BottomStripProps) {
  const paused = save.simulationConfig.paused;
  const pendingClaim = getPendingClaimObjective(save) !== null;
  const nextFlight = getNextScheduledFlight(save);
  const dayProgress = getUpcomingDayProgress(save, nowIso);
  const remainingMs = dayProgress?.remainingMs ?? null;
  const latestEvents = events.slice(-2);

  return (
    <footer className="bottom-strip" aria-label="Simulation controls and status">
      <div className="bottom-strip__clock">
        <button
          className={`time-button${paused ? " time-button--resume" : " time-button--pause"}`}
          type="button"
          onClick={() => void (paused ? store.resume() : store.pause())}
          disabled={paused && pendingClaim}
          title={
            paused && pendingClaim
              ? "Claim the completed objective reward before resuming the clock."
              : undefined
          }
        >
          <span aria-hidden="true">{paused ? "▶" : "⏸"}</span>
          {paused ? "Resume" : "Pause"}
        </button>

        <div className="bottom-strip__clock-copy">
          <p className="strip-label">Simulation clock</p>
          <p className="strip-value">
            {paused
              ? pendingClaim
                ? "Paused for objective reward claim"
                : "Paused"
              : remainingMs !== null
                ? `Next operating day in ${formatCountdown(remainingMs)}`
                : "Advancing at saved pace"}
          </p>
          {!paused && dayProgress ? (
            <div
              className="progress-track progress-track--thin"
              role="progressbar"
              aria-label="Progress to next operating day"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(dayProgress.fraction * 100)}
            >
              <span
                className="progress-track__fill"
                style={{ width: `${Math.round(dayProgress.fraction * 100)}%` }}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="bottom-strip__pace">
        <p className="strip-label">Save pace</p>
        <p className="strip-value">{formatPaceDetails(save.simulationPace)}</p>
      </div>

      <div className="bottom-strip__next">
        <p className="strip-label">Next flight</p>
        {nextFlight ? (
          <p className="strip-value">
            {nextFlight.departureTimeLocal} {nextFlight.originCode} →{" "}
            {nextFlight.destinationCode}
            <span className="strip-sub">
              {" "}
              · {formatOperatingDays(nextFlight.daysOfOperation)}
            </span>
          </p>
        ) : (
          <p className="strip-value strip-value--muted">No active scheduled flight</p>
        )}
      </div>

      <div className="bottom-strip__events">
        <p className="strip-label">Events</p>
        {latestEvents.length === 0 ? (
          <p className="strip-value strip-value--muted">No operational events yet.</p>
        ) : (
          <p className="strip-value strip-value--events" aria-live="polite">
            {latestEvents.join(" · ")}
          </p>
        )}
      </div>
    </footer>
  );
}
