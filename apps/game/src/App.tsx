import "./styles.css";

import { useState } from "react";

import { SimulationStrip } from "./components/SimulationStrip";
import { StatusBar } from "./components/StatusBar";
import { Workspace } from "./components/Workspace";
import { WorkspaceNav } from "./components/WorkspaceNav";
import { workspaces, type WorkspaceId } from "./workspaces";

/**
 * Renders the full-screen airline operations shell and its workspace placeholders.
 *
 * @returns The operations desk shell.
 */
export function App() {
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>("ops-map");
  const selectedWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspace);

  if (!selectedWorkspace) {
    return null;
  }

  return (
    <main className="game-shell">
      <StatusBar />
      <WorkspaceNav activeWorkspace={activeWorkspace} onSelect={setActiveWorkspace} />
      <Workspace workspace={selectedWorkspace} />
      <SimulationStrip />
      <div className="shell-corner" aria-hidden="true">
        <span>ACS</span>
        <span>DESK 01</span>
      </div>
    </main>
  );
}
