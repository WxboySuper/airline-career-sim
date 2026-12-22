import type { CSSProperties } from "react";

import { OpsMap } from "../map/OpsMap";
import { mapStateFromSave } from "../map/saveMapState";
import { resolveLivery } from "../identity/livery";
import type { GameStore, GameStoreState } from "../game/store";

import { BottomStrip } from "./BottomStrip";
import { ContextDrawer } from "./ContextDrawer";
import { AircraftIcon, FinanceIcon, MapIcon, ReportsIcon } from "./Icons";
import { TopBar } from "./TopBar";
import { TrackedObjectivePanel } from "./TrackedObjectivePanel";
import { FinancePanel, ReportsPanel } from "./WorkspacePanels";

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
  const primaryAircraft = save.aircraft[0];
  const shellStyle = {
    "--airline": livery.color,
    "--airline-ink": livery.ink
  } as CSSProperties;

  const openAircraft = async () => {
    if (!primaryAircraft) return;
    await store.setMode("map");
    await store.select({ kind: "aircraft", aircraftId: primaryAircraft.id });
  };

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
          className={`command-button${
            state.mode === "map" && state.selection?.kind === "aircraft"
              ? " command-button--active"
              : ""
          }`}
          type="button"
          disabled={!primaryAircraft}
          onClick={() => void openAircraft()}
        >
          <span className="command-button__icon" aria-hidden="true">
            <AircraftIcon />
          </span>
          Aircraft
        </button>
      </nav>

      {state.mode === "map" && state.selection ? (
        <ContextDrawer save={save} selection={state.selection} store={store} />
      ) : null}
      {state.mode === "finance" ? <FinancePanel save={save} store={store} /> : null}
      {state.mode === "reports" ? <ReportsPanel save={save} store={store} /> : null}

      <BottomStrip save={save} nowIso={nowIso} events={state.events} store={store} />
    </div>
  );
}
