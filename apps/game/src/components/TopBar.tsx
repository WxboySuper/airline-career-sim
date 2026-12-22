import { actOneMetadata } from "@airline-career-sim/game-data";

import { TailEmblem } from "../art/TailEmblem";
import { resolveLivery } from "../identity/livery";
import { formatDateTime, formatMoney, formatPercent } from "../game/format";
import type { GameStore, GameStoreState } from "../game/store";

/** Props for the floating top status bar. */
export interface TopBarProps {
  state: GameStoreState;
  store: GameStore;
}

/**
 * Floating top status bar summarizing the airline's real saved state.
 *
 * @param props - Store API and current snapshot.
 * @returns Top status bar.
 */
export function TopBar({ state, store }: TopBarProps) {
  const save = state.save;
  if (!save) return null;
  const actLabel =
    save.storyState.currentAct === actOneMetadata.id
      ? `Act I · ${actOneMetadata.displayName}`
      : save.storyState.currentAct;
  const livery = resolveLivery(save.airline.livery);
  const homeCode =
    save.airports.find((airport) => airport.id === save.airline.homeAirportId)?.icao ??
    save.airline.homeAirportId;

  return (
    <header className="top-bar" aria-label="Airline status">
      <div className="top-bar__brand">
        <span
          className="top-bar__mark"
          style={{ backgroundColor: livery.color, color: livery.ink }}
        >
          <TailEmblem
            emblemId={livery.emblemId}
            size={22}
            title={`${save.airline.name} emblem: ${livery.emblemName}`}
          />
        </span>
        <span className="top-bar__code">{save.airline.code}</span>
        <div>
          <p className="top-bar__name">{save.airline.name}</p>
          <p className="top-bar__sub">
            {save.airline.callsign} · Home {homeCode}
          </p>
        </div>
      </div>

      <dl className="top-bar__metrics">
        <div className="metric">
          <dt>Date / time</dt>
          <dd>{formatDateTime(save.currentGameTime)}</dd>
        </div>
        <div className="metric">
          <dt>Clock</dt>
          <dd>
            <span
              className={`status-pill${save.simulationConfig.paused ? " status-pill--paused" : " status-pill--running"}`}
            >
              {save.simulationConfig.paused ? "Paused" : "Running"}
            </span>
          </dd>
        </div>
        <div className="metric">
          <dt>Pace</dt>
          <dd>{save.simulationPace.displayName}</dd>
        </div>
        <div className="metric metric--cash">
          <dt>Cash</dt>
          <dd>{formatMoney(save.financeState.currentCash)}</dd>
        </div>
        <div className="metric">
          <dt>Reputation</dt>
          <dd>{Math.round(save.airline.reputation)}</dd>
        </div>
        <div className="metric">
          <dt>Reliability</dt>
          <dd>{formatPercent(save.airline.reliability)}</dd>
        </div>
        <div className="metric">
          <dt>Act</dt>
          <dd>{actLabel}</dd>
        </div>
      </dl>

      {state.unsavedChanges ? (
        <span className="status-pill status-pill--unsaved" role="status">
          Unsaved changes
        </span>
      ) : null}

      <button className="ghost-button" type="button" onClick={() => void store.leaveToTitle()}>
        Saves
      </button>
    </header>
  );
}
