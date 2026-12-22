import { useEffect, useState, useSyncExternalStore } from "react";

import "@airline-career-sim/ui-base/base.css";

import { GameScreen } from "./components/GameScreen";
import { StartScreen } from "./components/StartScreen";
import { createBrowserSaveRepository } from "./game/browserRepository";
import { createGameStore, type GameStore } from "./game/store";
import "./styles.css";

/** Props accepted by the game application shell. */
export interface AppProps {
  /** Optional preconfigured store used by tests. */
  store?: GameStore;
}

/**
 * Main game application shell that switches between the start screen and the full-screen
 * operations shell while advancing unpaused saves at their selected pace.
 *
 * @param props - Optional store override for tests.
 * @returns The rendered game application.
 */
export function App({ store: providedStore }: AppProps = {}) {
  const [store] = useState<GameStore>(
    () =>
      providedStore ??
      createGameStore({
        repository: createBrowserSaveRepository()
      })
  );
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  useEffect(() => {
    void store.init();
  }, [store]);

  useEffect(() => {
    if (state.screen !== "game" || !state.save || state.save.simulationConfig.paused) return;
    const timer = window.setInterval(() => {
      const nextNow = new Date().toISOString();
      setNowIso(nextNow);
      void store.tick(nextNow);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [store, state.screen, state.save?.id, state.save?.simulationConfig.paused]);

  useEffect(() => {
    if (state.screen === "game") setNowIso(new Date().toISOString());
  }, [state.screen, state.save?.id]);

  return (
    <>
      {state.screen === "start" ? (
        <StartScreen store={store} state={state} />
      ) : (
        <GameScreen state={state} store={store} nowIso={nowIso} />
      )}
      {state.error ? (
        <div className="error-toast" role="alert">
          <span>{state.error}</span>
          {state.unsavedChanges ? (
            <button className="ghost-button" type="button" onClick={() => void store.retrySave()}>
              Retry save
            </button>
          ) : null}
          <button className="ghost-button" type="button" onClick={() => store.clearError()}>
            Dismiss
          </button>
        </div>
      ) : null}
    </>
  );
}
