import "@airline-career-sim/ui-base/base.css";
import "./styles.css";

import { OpsMap } from "./map/OpsMap";
import { starterMapState } from "./map/starterState";
import type { MapSelection } from "./map/types";

/** Props accepted by the game application shell. */
export interface AppProps {
  /** Called when the player clicks an airport or route on the Ops Map. */
  onSelect?: (selection: MapSelection) => void;
}

/**
 * The main component for the game application.
 *
 * @param props - Optional map selection callback for future HUD and drawer wiring.
 * @returns The rendered game application with the full-screen Ops Map.
 */
export function App({ onSelect }: AppProps = {}) {
  return (
    <main className="game-shell">
      <OpsMap
        airports={starterMapState.airports}
        routes={starterMapState.routes}
        homeAirportId={starterMapState.homeAirportId}
        onSelect={onSelect}
      />
    </main>
  );
}
