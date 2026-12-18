import { productName } from "@airline-career-sim/shared";

/**
 * Shows shell identity and the unconnected save status.
 *
 * @returns The floating operations status bar.
 */
export function StatusBar() {
  return (
    <header className="status-bar" aria-label="Airline status">
      <div className="airline-identity">
        <span className="identity-mark" aria-hidden="true">
          ✦
        </span>
        <span className="identity-copy">
          <span className="identity-kicker">Founder operations</span>
          <span className="identity-name">{productName}</span>
        </span>
      </div>
      <div className="status-readout">
        <span className="readout-label">Save state</span>
        <span className="readout-value">No save loaded</span>
      </div>
      <div className="status-readout status-state">
        <span className="state-indicator" aria-hidden="true" />
        <span className="readout-value">Shell preview</span>
      </div>
      <div className="status-seal" aria-label="Development shell">
        <span>DEV</span>
        <span>01</span>
      </div>
    </header>
  );
}
