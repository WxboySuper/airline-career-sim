import type { InboxMessageId, SaveGame } from "@airline-career-sim/shared";

/**
 * Marks one inbox message read and removes it from the save's unread message list.
 * The function is pure and idempotent: the input save is never mutated, and a missing
 * or already-read message returns the original save.
 *
 * @param save - Save state to update.
 * @param messageId - Inbox message selected by the player.
 * @returns A save with the message read and inbox state synchronized, or the original save.
 */
export const markInboxMessageRead = (save: SaveGame, messageId: InboxMessageId): SaveGame => {
  const message = save.inboxMessages.find((candidate) => candidate.id === messageId);
  if (!message || message.read) return save;
  return {
    ...save,
    inboxMessages: save.inboxMessages.map((candidate) =>
      candidate.id === messageId ? { ...candidate, read: true } : candidate
    ),
    inboxState: {
      ...save.inboxState,
      unreadMessageIds: save.inboxState.unreadMessageIds.filter((id) => id !== messageId)
    }
  };
};
