import type { WorkspaceId } from "../workspaces";
import { workspaces } from "../workspaces";

type WorkspaceNavProps = {
  activeWorkspace: WorkspaceId;
  onSelect: (workspaceId: WorkspaceId) => void;
};

/**
 * Renders the floating command rail used to switch between shell workspaces.
 *
 * @param props The active workspace and selection handler.
 * @returns The labeled workspace navigation rail.
 */
export function WorkspaceNav({ activeWorkspace, onSelect }: WorkspaceNavProps) {
  return (
    <nav className="workspace-nav" aria-label="Operations workspaces">
      <div className="nav-heading">
        <span>Command</span>
        <span>Rail</span>
      </div>
      <div className="nav-commands">
        {workspaces.map((workspace, index) => (
          <button
            aria-current={workspace.id === activeWorkspace ? "page" : undefined}
            aria-label={workspace.label}
            className={`nav-command${workspace.id === activeWorkspace ? " is-active" : ""}`}
            key={workspace.id}
            onClick={() => onSelect(workspace.id)}
            type="button"
          >
            <span className="command-index">0{index + 1}</span>
            <span className="command-mark" aria-hidden="true">
              {workspace.mark}
            </span>
            <span className="command-copy">
              <span className="command-name">{workspace.label}</span>
              <span className="command-short">{workspace.shortLabel}</span>
            </span>
            <span className="command-arrow" aria-hidden="true">
              ›
            </span>
          </button>
        ))}
      </div>
      <div className="nav-footer">
        <span className="online-dot" aria-hidden="true" />
        <span>Desk ready</span>
      </div>
    </nav>
  );
}
