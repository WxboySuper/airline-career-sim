import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("game shell", () => {
  it("renders all eight workspace navigation slots", () => {
    render(<App />);

    const navigation = screen.getByRole("navigation", { name: "Operations workspaces" });
    const labels = [
      "Ops Map",
      "Schedule",
      "Inbox",
      "Career",
      "Reports",
      "Fleet",
      "Contracts",
      "Finance"
    ];

    expect(within(navigation).getAllByRole("button")).toHaveLength(labels.length);
    for (const label of labels) {
      expect(within(navigation).getByRole("button", { name: label })).toBeTruthy();
    }
  });

  it("shows a labeled empty state for the active workspace", () => {
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Ops Map" })).toBeTruthy();
    expect(screen.getByText("Workspace content is not connected yet.")).toBeTruthy();
    expect(screen.getByText("Awaiting simulator systems")).toBeTruthy();
  });

  it.each(["Schedule", "Inbox", "Career", "Reports", "Fleet", "Contracts", "Finance"])(
    "shows the labeled empty state after selecting %s",
    (label) => {
      render(<App />);

      fireEvent.click(screen.getByRole("button", { name: label }));

      expect(screen.getByRole("heading", { level: 1, name: label })).toBeTruthy();
      expect(screen.getByText("Workspace content is not connected yet.")).toBeTruthy();
      expect(screen.getByText("Awaiting simulator systems")).toBeTruthy();
      expect(screen.getByRole("button", { name: label }).getAttribute("aria-current")).toBe("page");
    }
  );

  it("marks the simulation strip as a placeholder", () => {
    render(<App />);

    expect(
      screen.getByRole("contentinfo", { name: "Simulation controls placeholder" })
    ).toBeTruthy();
    expect(screen.getByText("Awaiting simulator")).toBeTruthy();
    expect(screen.getByText("No schedule loaded")).toBeTruthy();
    expect(screen.getByText("No events queued")).toBeTruthy();
  });
});
