import type { CSSProperties } from "react";

import { getRegionalPartnerOfferPanel, isFeatureUnlocked } from "@airline-career-sim/game-core";

import { OpsMap } from "../map/OpsMap";
import { mapStateFromSave } from "../map/saveMapState";
import { resolveLivery } from "../identity/livery";
import { isRegionalPartnerOfferRelevant } from "../game/selectors";
import type { GameStore, GameStoreState } from "../game/store";

import { BottomStrip } from "./BottomStrip";
import { ContextDrawer } from "./ContextDrawer";
import {
  AircraftIcon,
  FinanceIcon,
  InboxIcon,
  MapIcon,
  PartnerIcon,
  ReportsIcon,
  ScheduleIcon
} from "./Icons";
import { InboxPanel } from "./InboxPanel";
import { FEATURE_UNLOCK_IDS } from "./LockedFeature";
import { PartnerOfferPanel } from "./PartnerOfferPanel";
import { TopBar } from "./TopBar";
import { TrackedObjectivePanel } from "./TrackedObjectivePanel";
import { ScheduleBoardPanel } from "./ScheduleBoard";
import { FinancePanel, FleetPanel, ReportsPanel } from "./WorkspacePanels";

/** Props for the in-game shell. */
export interface GameScreenProps {
  state: GameStoreState;
  store: GameStore;
  nowIso: string;
}

/**
 * Full-screen in-game shell with the Ops Map, floating HUD, contextual drawer, and workspaces.
 *
 * @param props - Current snapshot, store API, and wall-clock timestamp.
 * @returns In-game shell.
 */
export function GameScreen({ state, store, nowIso }: GameScreenProps) {
  const save = state.save;
  if (!save) {
    return (
      <main className="game-shell" aria-busy={state.loading}>
        <section
          className="shell-state"
          role="status"
          aria-live="polite"
          aria-label={state.loading ? "Loading saved career" : "No career loaded"}
        >
          <p className="eyebrow">Airline operations desk</p>
          <h1>{state.loading ? "Loading saved career…" : "No career loaded"}</h1>
          <p className="empty-copy">
            {state.loading
              ? "Opening saved operations and schedule data from browser storage."
              : "Return to the title screen to found a new career or continue a saved one."}
          </p>
          {state.loading ? null : (
            <button
              className="secondary-button"
              type="button"
              onClick={() => void store.leaveToTitle()}
            >
              Return to title
            </button>
          )}
        </section>
      </main>
    );
  }
  const mapState = mapStateFromSave(save);
  const livery = resolveLivery(save.airline.livery);
  const shellStyle = {
    "--airline": livery.color,
    "--airline-ink": livery.ink
  } as CSSProperties;
  const inboxUnlocked = isFeatureUnlocked(save, FEATURE_UNLOCK_IDS.inbox);
  const unreadCount = inboxUnlocked
    ? save.inboxMessages.filter((message) => !message.read && !message.archived).length
    : 0;
  const partnerOfferRelevant = isRegionalPartnerOfferRelevant(getRegionalPartnerOfferPanel(save));

  return (
    <div className="game-shell" style={shellStyle}>
      <div className="game-shell__map">
        <OpsMap
          key={save.id}
          airports={mapState.airports}
          routes={mapState.routes}
          homeAirportId={mapState.homeAirportId}
          aircraft={mapState.aircraft}
          livery={mapState.livery}
          selectedAirportId={
            state.selection?.kind === "airport" ? state.selection.airportId : undefined
          }
          onSelect={(selection) => void store.select(selection)}
          onSelectAircraft={(aircraftId) => void store.select({ kind: "aircraft", aircraftId })}
        />
      </div>

      <TopBar state={state} store={store} />
      <TrackedObjectivePanel save={save} store={store} />

      <nav className="command-rail" aria-label="Workspace commands">
        <button
          className={`command-button${state.mode === "map" ? " command-button--active" : ""}`}
          type="button"
          aria-pressed={state.mode === "map"}
          onClick={() => void store.setMode("map")}
        >
          <span className="command-button__icon" aria-hidden="true">
            <MapIcon />
          </span>
          Map
        </button>
        <button
          className={`command-button${state.mode === "schedule" ? " command-button--active" : ""}`}
          type="button"
          aria-pressed={state.mode === "schedule"}
          onClick={() => void store.setMode("schedule")}
        >
          <span className="command-button__icon" aria-hidden="true">
            <ScheduleIcon />
          </span>
          Schedule
        </button>
        <button
          className={`command-button${state.mode === "finance" ? " command-button--active" : ""}`}
          type="button"
          aria-pressed={state.mode === "finance"}
          onClick={() => void store.setMode("finance")}
        >
          <span className="command-button__icon" aria-hidden="true">
            <FinanceIcon />
          </span>
          Finance
        </button>
        <button
          className={`command-button${state.mode === "reports" ? " command-button--active" : ""}`}
          type="button"
          aria-pressed={state.mode === "reports"}
          onClick={() => void store.setMode("reports")}
        >
          <span className="command-button__icon" aria-hidden="true">
            <ReportsIcon />
          </span>
          Reports
        </button>
        <button
          className={`command-button${state.mode === "fleet" ? " command-button--active" : ""}`}
          type="button"
          aria-pressed={state.mode === "fleet"}
          onClick={() => void store.setMode("fleet")}
        >
          <span className="command-button__icon" aria-hidden="true">
            <AircraftIcon />
          </span>
          Fleet
        </button>
        <button
          className={`command-button${state.mode === "inbox" ? " command-button--active" : ""}`}
          type="button"
          aria-pressed={state.mode === "inbox"}
          aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread` : "Inbox"}
          onClick={() => void store.setMode("inbox")}
        >
          <span className="command-button__icon" aria-hidden="true">
            <InboxIcon />
          </span>
          Inbox
          {unreadCount > 0 ? (
            <span className="command-button__badge" aria-hidden="true">
              {unreadCount}
            </span>
          ) : null}
        </button>
        {partnerOfferRelevant ? (
          <button
            className={`command-button${state.mode === "partner" ? " command-button--active" : ""}`}
            type="button"
            aria-pressed={state.mode === "partner"}
            aria-label="Partner offer"
            onClick={() => void store.setMode("partner")}
          >
            <span className="command-button__icon" aria-hidden="true">
              <PartnerIcon />
            </span>
            Partner
          </button>
        ) : null}
      </nav>

      {state.mode === "map" && state.selection ? (
        <ContextDrawer save={save} selection={state.selection} store={store} />
      ) : null}
      {state.mode === "schedule" ? <ScheduleBoardPanel save={save} store={store} /> : null}
      {state.mode === "finance" ? <FinancePanel save={save} store={store} /> : null}
      {state.mode === "fleet" ? <FleetPanel save={save} store={store} /> : null}
      {state.mode === "reports" ? <ReportsPanel save={save} store={store} /> : null}
      {state.mode === "inbox" ? <InboxPanel save={save} store={store} /> : null}
      {state.mode === "partner" && partnerOfferRelevant ? (
        <PartnerOfferPanel save={save} store={store} />
      ) : null}

      <BottomStrip save={save} nowIso={nowIso} events={state.events} store={store} />
    </div>
  );
}
