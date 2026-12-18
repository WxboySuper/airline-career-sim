/**
 * Shows the reserved time and operations control region.
 *
 * @returns The bottom simulation strip placeholder.
 */
export function SimulationStrip() {
  return (
    <footer className="simulation-strip" aria-label="Simulation controls placeholder">
      <div className="simulation-control">
        <span className="control-emblem" aria-hidden="true">
          Ⅱ
        </span>
        <span className="control-copy">
          <span className="control-label">Time controls</span>
          <span className="control-value">Awaiting simulator</span>
        </span>
        <span className="control-chevron" aria-hidden="true">
          ⌄
        </span>
      </div>
      <div className="strip-divider" aria-hidden="true" />
      <div className="strip-readout">
        <span className="strip-icon" aria-hidden="true">
          ✈
        </span>
        <span className="strip-copy">
          <span className="strip-label">Next flight</span>
          <span className="strip-value">No schedule loaded</span>
        </span>
      </div>
      <div className="strip-divider" aria-hidden="true" />
      <div className="strip-readout">
        <span className="strip-icon strip-event" aria-hidden="true">
          ◇
        </span>
        <span className="strip-copy">
          <span className="strip-label">Next event</span>
          <span className="strip-value">No events queued</span>
        </span>
      </div>
      <div className="strip-divider progress-divider" aria-hidden="true" />
      <div className="time-track" aria-label="Reserved time progression display">
        <div className="track-heading">
          <span className="strip-label">Time progression</span>
          <span className="track-state">Inactive</span>
        </div>
        <div className="track-rail" aria-hidden="true">
          <span className="track-line" />
          {Array.from({ length: 9 }, (_, index) => (
            <span className="track-node" key={index} />
          ))}
        </div>
        <div className="track-labels" aria-hidden="true">
          <span>Start</span>
          <span>Simulation clock</span>
          <span>Later</span>
        </div>
      </div>
    </footer>
  );
}
