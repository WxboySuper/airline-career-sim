/** Identifies a workspace available from the operations command rail. */
export type WorkspaceId =
  "ops-map" | "schedule" | "inbox" | "career" | "reports" | "fleet" | "contracts" | "finance";

/** Describes the label and command mark shown for a workspace. */
export type WorkspaceDefinition = {
  id: WorkspaceId;
  label: string;
  shortLabel: string;
  mark: string;
};

/** Workspaces currently available in the shell navigation. */
export const workspaces: readonly WorkspaceDefinition[] = [
  { id: "ops-map", label: "Ops Map", shortLabel: "OPS", mark: "⌖" },
  { id: "schedule", label: "Schedule", shortLabel: "SCH", mark: "▦" },
  { id: "inbox", label: "Inbox", shortLabel: "MSG", mark: "✉" },
  { id: "career", label: "Career", shortLabel: "CAR", mark: "◇" },
  { id: "reports", label: "Reports", shortLabel: "RPT", mark: "≋" },
  { id: "fleet", label: "Fleet", shortLabel: "FLT", mark: "✈" },
  { id: "contracts", label: "Contracts", shortLabel: "CTR", mark: "≡" },
  { id: "finance", label: "Finance", shortLabel: "FIN", mark: "$" }
];
