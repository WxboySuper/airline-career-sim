import { useEffect, useState } from "react";

import { isFeatureUnlocked } from "@airline-career-sim/game-core";
import type { InboxMessage, InboxMessageId, SaveGame } from "@airline-career-sim/shared";

import { formatDateTime } from "../game/format";
import type { GameStore, WorkspaceMode } from "../game/store";
import { FEATURE_UNLOCK_IDS, LockedFeatureNotice } from "./LockedFeature";

/** Props for the Inbox workspace panel. */
export interface InboxPanelProps {
  save: SaveGame;
  store: GameStore;
}

type InboxAction =
  | { kind: "navigate"; label: string; mode: WorkspaceMode }
  | { kind: "select"; label: string; messageId: InboxMessageId }
  | { kind: "unavailable"; label: string; reason: string };

const SENDER_ROLE_LABELS: Record<InboxMessage["senderRole"], string> = {
  "co-founder": "Co-Founder",
  advisor: "Advisor",
  dispatch: "Dispatch",
  "airport-office": "Airport Office",
  "partner-airline": "Partner Airline",
  system: "System"
};

const CATEGORY_LABELS: Record<InboxMessage["category"], string> = {
  story: "Story",
  contract: "Contracts",
  operations: "Operations",
  finance: "Finance",
  airport: "Airport",
  partner: "Partner",
  system: "System"
};

/**
 * Orders saved inbox messages newest first without mutating the save.
 *
 * @param messages - Saved inbox messages.
 * @returns New array ordered newest first, with ID as a deterministic tie-breaker.
 */
function sortMessagesNewestFirst(messages: readonly InboxMessage[]): InboxMessage[] {
  return [...messages].sort((left, right) => {
    const timeDifference = Date.parse(right.createdAt) - Date.parse(left.createdAt);
    if (Number.isFinite(timeDifference) && timeDifference !== 0) return timeDifference;
    return left.id.localeCompare(right.id);
  });
}

/**
 * Maps a saved message action target onto existing shell workspaces or explicit unavailable
 * states without inventing new game mechanics.
 *
 * @param save - Current save for resolving in-inbox message links.
 * @param message - Message whose action target should be resolved.
 * @returns Action descriptor, or null when the message has no actionable target.
 */
function resolveInboxAction(save: SaveGame, message: InboxMessage): InboxAction | null {
  const target = message.actionTarget;
  if (!target) return null;
  switch (target.type) {
    case "open-route-planning":
      return { kind: "navigate", label: "Open Route Planning", mode: "map" };
    case "open-schedule-board":
      return { kind: "navigate", label: "Open Schedule Board", mode: "schedule" };
    case "view-report":
      return { kind: "navigate", label: "Open Operations Report", mode: "reports" };
    case "view-finance":
      return { kind: "navigate", label: "Open Finance Ledger", mode: "finance" };
    case "view-maintenance":
      return { kind: "navigate", label: "Open Fleet Ledger", mode: "fleet" };
    case "view-objective":
      return { kind: "navigate", label: "View Tracked Objective", mode: "map" };
    case "view-contract":
      return {
        kind: "unavailable",
        label: "View Contract",
        reason: "The Contracts workspace is not available in this shell yet."
      };
    case "view-certification":
      return {
        kind: "unavailable",
        label: "View Certification",
        reason: "Commuter certification decisions are not available in this shell yet."
      };
    case "view-inbox": {
      if (!target.targetId) return null;
      const linkedMessage = save.inboxMessages.find(
        (candidate) => candidate.id === target.targetId
      );
      if (!linkedMessage) {
        return {
          kind: "unavailable",
          label: "Open Message",
          reason: "The linked message is not in this career's inbox."
        };
      }
      return { kind: "select", label: "Open Message", messageId: linkedMessage.id };
    }
    default:
      return null;
  }
}

/**
 * Formats a related route reference as an airport-code pair when the route still exists.
 *
 * @param save - Current save supplying routes and airports.
 * @param routeId - Related route identifier from the message.
 * @returns Route summary for display.
 */
function describeRoute(save: SaveGame, routeId: string): string {
  const route = save.routes.find((candidate) => candidate.id === routeId);
  if (!route) return routeId;
  const origin = save.airports.find((airport) => airport.id === route.originAirportId);
  const destination = save.airports.find((airport) => airport.id === route.destinationAirportId);
  const originCode = origin?.iata || origin?.icao || route.originAirportId;
  const destinationCode = destination?.iata || destination?.icao || route.destinationAirportId;
  return `${originCode} → ${destinationCode}`;
}

/**
 * Formats a related aircraft reference as registration and type when available.
 *
 * @param save - Current save supplying aircraft and aircraft types.
 * @param aircraftId - Related aircraft instance identifier.
 * @returns Aircraft summary for display.
 */
function describeAircraft(save: SaveGame, aircraftId: string): string {
  const aircraft = save.aircraft.find((candidate) => candidate.id === aircraftId);
  if (!aircraft) return aircraftId;
  const type = save.aircraftTypes.find((candidate) => candidate.id === aircraft.aircraftTypeId);
  return type ? `${aircraft.registration} · ${type.name}` : aircraft.registration;
}

interface InboxDetailsProps {
  save: SaveGame;
  message: InboxMessage;
}

/**
 * Builds related objective, contract, route, aircraft, and reward-unlock rows from saved data.
 *
 * @param props - Current save and selected message.
 * @returns Related-detail list, or null when the message has no references.
 */
function InboxRelatedDetails({ save, message }: InboxDetailsProps) {
  const rows: Array<{ label: string; value: string }> = [];

  if (message.relatedObjectiveId) {
    const objective = save.objectives.find(
      (candidate) => candidate.id === message.relatedObjectiveId
    );
    const progress = save.objectiveProgress.find(
      (candidate) => candidate.objectiveId === message.relatedObjectiveId
    );
    if (objective) {
      rows.push({
        label: "Related objective",
        value: progress ? `${objective.title} · ${progress.status}` : objective.title
      });
    }
  }
  if (message.relatedContractId) {
    const contract = save.contracts.find((candidate) => candidate.id === message.relatedContractId);
    rows.push({
      label: "Related contract",
      value: contract ? `${contract.title} · ${contract.status}` : message.relatedContractId
    });
  }
  if (message.relatedRouteId) {
    rows.push({
      label: "Related route",
      value: describeRoute(save, message.relatedRouteId)
    });
  }
  if (message.relatedAircraftId) {
    rows.push({
      label: "Related aircraft",
      value: describeAircraft(save, message.relatedAircraftId)
    });
  }
  if (message.rewardUnlockId) {
    const unlock = save.featureUnlocks.find((candidate) => candidate.id === message.rewardUnlockId);
    rows.push({
      label: "Reward unlock",
      value: unlock?.name ?? message.rewardUnlockId
    });
  }

  if (rows.length === 0) return null;

  return (
    <dl className="inbox-related" aria-label="Message references">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface InboxReadingPaneProps {
  save: SaveGame;
  message: InboxMessage;
  store: GameStore;
  onSelectMessage: (messageId: InboxMessageId) => void;
}

/**
 * Renders the selected message as a full reading pane with references and one explicit action.
 *
 * @param props - Current save, selected message, store API, and in-inbox message selector.
 * @returns Message reading pane.
 */
function InboxReadingPane({ save, message, store, onSelectMessage }: InboxReadingPaneProps) {
  const action = resolveInboxAction(save, message);
  const paragraphs = message.body
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

  const runAction = (): void => {
    if (!action) return;
    if (action.kind === "navigate") {
      void store.setMode(action.mode);
    } else if (action.kind === "select") {
      onSelectMessage(action.messageId);
    }
  };

  return (
    <article className="inbox-reading-pane" aria-label={`Message: ${message.subject}`}>
      <header className="inbox-reading-pane__header">
        <div className="inbox-reading-pane__sender">
          <strong>{message.sender}</strong>
          <span>{SENDER_ROLE_LABELS[message.senderRole]}</span>
        </div>
        <div className="inbox-reading-pane__meta">
          <span className="tag">{CATEGORY_LABELS[message.category]}</span>
          <span className={`tag ${message.read ? "tag--ok" : "tag--accent"}`}>
            {message.read ? "Read" : "Unread"}
          </span>
          {message.archived ? <span className="tag tag--locked">Archived</span> : null}
        </div>
      </header>

      <h3 className="inbox-reading-pane__subject">{message.subject}</h3>
      <p className="inbox-reading-pane__date">{formatDateTime(message.createdAt)}</p>

      <div className="inbox-message-body">
        {paragraphs.map((paragraph, index) => (
          <p key={`${message.id}-paragraph-${index}`}>{paragraph}</p>
        ))}
      </div>

      <InboxRelatedDetails save={save} message={message} />

      {action ? (
        <div className="inbox-reading-pane__action">
          {action.kind === "unavailable" ? (
            <>
              <button
                className="primary-button primary-button--compact"
                type="button"
                disabled
                title={action.reason}
              >
                {action.label}
              </button>
              <p className="drawer-note">{action.reason}</p>
            </>
          ) : (
            <button
              className="primary-button primary-button--compact"
              type="button"
              onClick={runAction}
            >
              {action.label}
            </button>
          )}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Inbox workspace showing saved messages as a list beside a reading pane. Co-founder guidance,
 * operational messages, references, and explicit actions use save data and existing store
 * navigation only; messages are never accepted or resolved automatically.
 *
 * @param props - Current save and store API.
 * @returns Inbox panel.
 */
export function InboxPanel({ save, store }: InboxPanelProps) {
  const [selectedMessageId, setSelectedMessageId] = useState<InboxMessageId | null>(null);
  const inboxUnlocked = isFeatureUnlocked(save, FEATURE_UNLOCK_IDS.inbox);
  const messages = sortMessagesNewestFirst(save.inboxMessages);
  const selectedMessage =
    messages.find((message) => message.id === selectedMessageId) ?? messages[0] ?? null;
  const unreadSelectedMessageId =
    inboxUnlocked && selectedMessage && !selectedMessage.read ? selectedMessage.id : null;

  useEffect(() => {
    if (!unreadSelectedMessageId) return;
    void store.markInboxMessageRead(unreadSelectedMessageId);
  }, [store, unreadSelectedMessageId]);

  if (!inboxUnlocked) {
    return (
      <section className="workspace-panel" aria-label="Inbox locked">
        <div className="workspace-panel__header">
          <div>
            <p className="eyebrow">Inbox workspace</p>
            <h2>Inbox</h2>
          </div>
        </div>
        <LockedFeatureNotice save={save} unlockId={FEATURE_UNLOCK_IDS.inbox} />
      </section>
    );
  }

  const unreadCount = messages.filter((message) => !message.read && !message.archived).length;

  return (
    <section className="workspace-panel" aria-label="Inbox">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Inbox workspace</p>
          <h2>Inbox</h2>
        </div>
        <span className="status-label">
          {messages.length} {messages.length === 1 ? "message" : "messages"} · {unreadCount} unread
        </span>
      </div>

      {messages.length === 0 ? (
        <p className="empty-copy">
          No messages in the inbox yet. Co-founder guidance and operational notices appear here as
          the career progresses.
        </p>
      ) : (
        <div className="inbox-layout">
          <ul className="inbox-list" aria-label="Inbox messages">
            {messages.map((message) => {
              const isSelected = selectedMessage?.id === message.id;
              const unread = !message.read;
              const itemClass = [
                "inbox-list__item",
                isSelected ? "inbox-list__item--selected" : "",
                unread ? "inbox-list__item--unread" : ""
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <li key={message.id}>
                  <button
                    className={itemClass}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => setSelectedMessageId(message.id)}
                  >
                    <span className="inbox-list__top">
                      {unread ? (
                        <span className="inbox-list__unread-dot" aria-hidden="true" />
                      ) : null}
                      <span className="inbox-list__sender">{message.sender}</span>
                      <span className="inbox-list__date">{formatDateTime(message.createdAt)}</span>
                    </span>
                    <span className="inbox-list__subject">{message.subject}</span>
                    <span className="inbox-list__meta">
                      <span className="tag">{CATEGORY_LABELS[message.category]}</span>
                      {message.archived ? <span className="tag tag--locked">Archived</span> : null}
                      {message.actionTarget ? <span className="tag tag--ok">Action</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {selectedMessage ? (
            <InboxReadingPane
              save={save}
              message={selectedMessage}
              store={store}
              onSelectMessage={setSelectedMessageId}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
