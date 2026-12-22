import { describe, expect, it } from "vitest";

import { aircraftTypes } from "@airline-career-sim/game-data";
import type { AirportId, InboxMessageId } from "@airline-career-sim/shared";

import { createNewAirlineSave } from "../index";
import { markInboxMessageRead } from "./markInboxMessageRead";

const createSave = () => {
  const starterAircraftType = aircraftTypes.find((aircraftType) => aircraftType.starterAircraft);
  if (!starterAircraftType) throw new Error("Expected starter aircraft type.");
  return createNewAirlineSave({
    userId: "user:inbox-read-test",
    airlineName: "Cedar Valley Air",
    airlineCode: "CVA",
    founderName: "Jordan Vale",
    starterAirportId: "airport:kccy" as AirportId,
    starterAircraftTypeId: starterAircraftType.id,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: "2026-05-04T08:00:00.000Z",
    currentGameTime: "2026-05-04T08:00:00.000Z"
  });
};

describe("markInboxMessageRead", () => {
  it("marks only the selected message read and syncs unread state without mutation", () => {
    const save = createSave();
    const target = save.inboxMessages[0];
    const other = save.inboxMessages[1];
    if (!target || !other) throw new Error("Expected starter inbox messages.");

    const updated = markInboxMessageRead(save, target.id);

    expect(updated).not.toBe(save);
    expect(updated.inboxMessages[0]?.read).toBe(true);
    expect(updated.inboxMessages[1]?.read).toBe(false);
    expect(updated.inboxMessages[1]?.id).toBe(other.id);
    expect(updated.inboxState.unreadMessageIds).toEqual([other.id]);
    expect(updated.inboxState.messageIds).toEqual(save.inboxState.messageIds);
    expect(updated.inboxState.lastInboxSyncAt).toBe(save.inboxState.lastInboxSyncAt);
    expect(save.inboxMessages[0]?.read).toBe(false);
    expect(save.inboxState.unreadMessageIds).toEqual([target.id, other.id]);
  });

  it("returns the same save when the message is already read or missing", () => {
    const save = createSave();
    const target = save.inboxMessages[0];
    if (!target) throw new Error("Expected starter inbox message.");

    const read = markInboxMessageRead(save, target.id);
    expect(markInboxMessageRead(read, target.id)).toBe(read);
    expect(markInboxMessageRead(save, "message:missing" as InboxMessageId)).toBe(save);
  });
});
