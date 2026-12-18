import type { WorkspaceDefinition } from "../workspaces";

type WorkspaceProps = {
  workspace: WorkspaceDefinition;
};

/**
 * Renders the selected workspace frame with a clear empty state.
 *
 * @param props The selected workspace definition.
 * @returns The main operational workspace.
 */
export function Workspace({ workspace }: WorkspaceProps) {
  return (
    <section className="workspace" aria-labelledby="workspace-title">
      <div className="workspace-coordinate" aria-hidden="true">
        <span>OPS DESK</span>
        <span>/// {workspace.shortLabel}</span>
      </div>
      <div className="workspace-frame">
        <div className="frame-corner frame-corner-top-left" aria-hidden="true" />
        <div className="frame-corner frame-corner-top-right" aria-hidden="true" />
        <div className="frame-corner frame-corner-bottom-left" aria-hidden="true" />
        <div className="frame-corner frame-corner-bottom-right" aria-hidden="true" />
        <div className="workspace-grid" aria-hidden="true" />
        <div className="workspace-crosshair" aria-hidden="true">
          <span />
          <span />
        </div>
        <div className="empty-state">
          <div className="empty-state-mark" aria-hidden="true">
            <span>{workspace.mark}</span>
            <i />
          </div>
          <p className="empty-eyebrow">Workspace {workspace.shortLabel}</p>
          <h1 id="workspace-title">{workspace.label}</h1>
          <p className="empty-message">Workspace content is not connected yet.</p>
          <div className="empty-status">
            <span className="status-tick" aria-hidden="true" />
            <span>Awaiting simulator systems</span>
          </div>
        </div>
        <div className="workspace-footer" aria-hidden="true">
          <span>FULL SCREEN WORKSPACE</span>
          <span>CONTENT AREA / RESERVED</span>
        </div>
      </div>
    </section>
  );
}
