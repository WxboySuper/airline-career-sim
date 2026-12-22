import {
  pauseSimulation,
  type CatchUpReport,
  type RegionalPartnerDecision
} from "@airline-career-sim/game-core";
import type {
  AircraftInstanceId,
  AirportId,
  InboxMessageId,
  ObjectiveId,
  RouteId,
  SaveGame,
  SaveId,
  SaveMetadata,
  SaveRepository
} from "@airline-career-sim/shared";

import {
  advanceOperationsTick,
  buildFirstSchedule as buildFirstScheduleAction,
  claimObjective as claimObjectiveAction,
  createCareerSave,
  decideRegionalPartnerOffer as decideRegionalPartnerOfferAction,
  markInboxMessageRead as markInboxMessageReadAction,
  openFirstRoute as openFirstRouteAction,
  openRegionalPartnerReview as openRegionalPartnerReviewAction,
  pauseGame,
  resumeGame,
  reviewFinance as reviewFinanceAction,
  reviewMaintenance as reviewMaintenanceAction,
  reviewOperationsReport,
  type GameActionResult,
  type NewCareerInput
} from "./actions";
import { getPendingClaimObjective } from "./selectors";

/** Top-level screen shown by the game application. */
export type GameScreen = "start" | "game";

/** Active workspace over the map shell. */
export type WorkspaceMode =
  "map" | "schedule" | "fleet" | "finance" | "reports" | "inbox" | "partner";

/** Entity shown in the contextual right drawer. */
export type DrawerSelection =
  | { kind: "airport"; airportId: AirportId }
  | { kind: "route"; routeId: RouteId }
  | { kind: "aircraft"; aircraftId: AircraftInstanceId };

/** Observable application state rendered by the shell. */
export interface GameStoreState {
  screen: GameScreen;
  saves: SaveMetadata[];
  save: SaveGame | null;
  revision: number | null;
  loading: boolean;
  mode: WorkspaceMode;
  selection: DrawerSelection | null;
  /** Session catch-up summaries newest first; catch-up reports are not persisted in the save. */
  catchUpReports: CatchUpReport[];
  events: string[];
  error: string | null;
  unsavedChanges: boolean;
}

/** Dependencies accepted by the game state store. */
export interface GameStoreOptions {
  repository: SaveRepository;
  now?: () => string;
  seed?: number;
}

/** Store API consumed by React components and tests. */
export interface GameStore {
  getState(): GameStoreState;
  subscribe(listener: () => void): () => void;
  init(): Promise<void>;
  refreshSaves(): Promise<void>;
  createCareer(input: NewCareerInput): Promise<boolean>;
  continueCareer(saveId: SaveId): Promise<boolean>;
  leaveToTitle(): Promise<void>;
  setMode(mode: WorkspaceMode): Promise<void>;
  select(selection: DrawerSelection | null): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  tick(nowIso?: string): Promise<void>;
  openFirstRoute(destinationAirportId: AirportId): Promise<boolean>;
  buildFirstSchedule(
    routeId: RouteId,
    departureTimeLocal: string,
    turnTimeMinutes: number
  ): Promise<boolean>;
  reviewReport(reportId: string): Promise<boolean>;
  markInboxMessageRead(messageId: InboxMessageId): Promise<boolean>;
  openRegionalPartnerReview(): Promise<boolean>;
  decideRegionalPartnerOffer(decision: RegionalPartnerDecision): Promise<boolean>;
  claimObjective(objectiveId?: ObjectiveId): Promise<boolean>;
  retrySave(): Promise<boolean>;
  clearError(): void;
}

const MAX_EVENT_HISTORY = 12;
const MAX_CATCH_UP_REPORT_HISTORY = 5;
const DEFAULT_SEED = 20260504;

const initialGameState = (): GameStoreState => ({
  screen: "start",
  saves: [],
  save: null,
  revision: null,
  loading: false,
  mode: "map",
  selection: null,
  catchUpReports: [],
  events: [],
  error: null,
  unsavedChanges: false
});

/**
 * Creates the single game state store that drives the shell from game-core saves and the
 * browser save repository.
 *
 * @param options - Save repository, wall clock, and deterministic tick seed.
 * @returns Store with synchronous snapshots, subscriptions, and async actions.
 */
export function createGameStore(options: GameStoreOptions): GameStore {
  const now = options.now ?? (() => new Date().toISOString());
  const seed = options.seed ?? DEFAULT_SEED;
  const listeners = new Set<() => void>();
  let state = initialGameState();
  let knownRevision: number | null = null;
  let writeQueue: Promise<void> = Promise.resolve();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const setState = (partial: Partial<GameStoreState>) => {
    state = { ...state, ...partial };
    emit();
  };

  const appendEvents = (messages: readonly string[]): string[] => {
    if (messages.length === 0) return state.events;
    return [...state.events, ...messages].slice(-MAX_EVENT_HISTORY);
  };

  const persistSave = (save: SaveGame): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      try {
        const stored = await options.repository.replace(save);
        if (!stored.ok) {
          setState({
            error: "Career progress could not be saved to browser storage.",
            unsavedChanges: true
          });
          return false;
        }
        knownRevision = (knownRevision ?? 1) + 1;
        if (state.save?.id === save.id) {
          setState({ revision: knownRevision, unsavedChanges: false, error: null });
        }
        return true;
      } catch (error) {
        setState({
          error:
            error instanceof Error
              ? `Career progress could not be saved: ${error.message}`
              : "Career progress could not be saved to browser storage.",
          unsavedChanges: true
        });
        return false;
      }
    };
    const task = writeQueue.then(run, run);
    writeQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  };

  const refreshSaves = async (): Promise<void> => {
    try {
      const saves = await options.repository.list();
      setState({ saves });
    } catch (error) {
      setState({
        error:
          error instanceof Error
            ? `Saved careers could not be opened: ${error.message}`
            : "Saved careers could not be opened in this browser."
      });
    }
  };

  const commitActionResult = async (result: GameActionResult): Promise<boolean> => {
    if (!result.ok) {
      setState({ error: result.message });
      return false;
    }
    const previous = state.save;
    const completionMessages = result.completedObjectiveIds.map((objectiveId) => {
      const title = result.save.objectives.find((objective) => objective.id === objectiveId)?.title;
      return `Objective complete: ${title ?? objectiveId}. Simulation paused.`;
    });
    const events = appendEvents([result.message, ...completionMessages]);
    if (previous && result.save === previous && !state.unsavedChanges) {
      setState({ error: null, events });
      return true;
    }
    setState({
      save: result.save,
      error: null,
      unsavedChanges: true,
      events
    });
    return persistSave(result.save);
  };

  const runTick = async (nowIso?: string): Promise<void> => {
    if (state.screen !== "game" || !state.save || state.save.simulationConfig.paused) return;
    if (state.unsavedChanges) {
      await persistSave(state.save);
      return;
    }
    const result = advanceOperationsTick(state.save, nowIso ?? now(), seed);
    if (!result.ok) {
      setState({ error: result.message });
      return;
    }
    if (!result.changed) return;
    const catchUpReports = result.catchUpReport
      ? [result.catchUpReport, ...state.catchUpReports].slice(0, MAX_CATCH_UP_REPORT_HISTORY)
      : state.catchUpReports;
    setState({
      save: result.save,
      catchUpReports,
      error: null,
      unsavedChanges: true,
      events: appendEvents(result.messages)
    });
    await persistSave(result.save);
  };

  const store: GameStore = {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    init: refreshSaves,
    refreshSaves,

    async createCareer(input) {
      const created = createCareerSave(input, now());
      if (!created.ok) {
        setState({ error: created.message });
        return false;
      }
      try {
        const stored = await options.repository.create(created.save);
        if (!stored.ok) {
          setState({
            error:
              stored.error === "duplicate-id"
                ? "A saved career with this airline name and home base already exists. Change the name or continue that career."
                : "The new career could not be saved."
          });
          return false;
        }
        knownRevision = 1;
        setState({
          screen: "game",
          save: stored.value,
          revision: 1,
          loading: false,
          mode: "map",
          selection: null,
          catchUpReports: [],
          error: null,
          unsavedChanges: false,
          events: [`Career founded: ${stored.value.airline.name}. The clock starts paused.`]
        });
        return true;
      } catch (error) {
        setState({
          error:
            error instanceof Error
              ? `The new career could not be saved: ${error.message}`
              : "The new career could not be saved to browser storage."
        });
        return false;
      }
    },

    async continueCareer(saveId) {
      setState({
        screen: "game",
        save: null,
        revision: null,
        loading: true,
        mode: "map",
        selection: null,
        catchUpReports: [],
        error: null,
        unsavedChanges: false,
        events: []
      });
      try {
        const loaded = await options.repository.getById(saveId);
        if (!loaded.ok) {
          knownRevision = null;
          setState({
            screen: "start",
            save: null,
            revision: null,
            loading: false,
            error: "That saved career was not found in browser storage."
          });
          await refreshSaves();
          return false;
        }
        const metadata = await options.repository.list();
        const meta = metadata.find((entry) => entry.id === saveId);
        knownRevision = meta?.revision ?? 1;
        setState({
          screen: "game",
          save: loaded.value,
          revision: knownRevision,
          saves: metadata,
          loading: false,
          mode: "map",
          selection: null,
          catchUpReports: [],
          error: null,
          unsavedChanges: false,
          events: [`Loaded ${loaded.value.airline.name}.`]
        });
        if (!loaded.value.simulationConfig.paused) {
          await runTick();
        }
        return true;
      } catch (error) {
        knownRevision = null;
        setState({
          screen: "start",
          save: null,
          revision: null,
          loading: false,
          error:
            error instanceof Error
              ? `The saved career could not be opened: ${error.message}`
              : "The saved career could not be opened."
        });
        return false;
      }
    },

    async leaveToTitle() {
      if (state.save) {
        let current = state.save;
        let needsPersist = state.unsavedChanges;
        if (!current.simulationConfig.paused) {
          current = pauseSimulation(current);
          setState({ save: current, unsavedChanges: true });
          needsPersist = true;
        }
        if (needsPersist) {
          const saved = await persistSave(current);
          if (!saved) return;
        }
      }
      await writeQueue;
      setState({
        screen: "start",
        save: null,
        revision: null,
        loading: false,
        mode: "map",
        selection: null,
        catchUpReports: [],
        error: null,
        unsavedChanges: false
      });
      knownRevision = null;
      await refreshSaves();
    },

    async setMode(mode) {
      setState({ mode, error: state.unsavedChanges ? state.error : null });
      if (mode === "finance" && state.save) {
        await commitActionResult(reviewFinanceAction(state.save));
      }
    },

    async select(selection) {
      setState({ selection, error: state.unsavedChanges ? state.error : null });
      if (selection?.kind === "aircraft" && state.save) {
        await commitActionResult(reviewMaintenanceAction(state.save));
      }
    },

    async pause() {
      const save = state.save;
      if (!save || save.simulationConfig.paused) return;
      const paused = pauseGame(save);
      setState({
        save: paused,
        error: null,
        unsavedChanges: true,
        events: appendEvents(["Simulation paused."])
      });
      await persistSave(paused);
    },

    async resume() {
      const save = state.save;
      if (!save || !save.simulationConfig.paused) return;
      const resumed = resumeGame(save, now());
      if (!resumed.ok) {
        setState({ error: resumed.message });
        return;
      }
      setState({
        save: resumed.save,
        error: null,
        unsavedChanges: true,
        events: appendEvents(["Simulation resumed."])
      });
      await persistSave(resumed.save);
    },

    tick: runTick,

    async openFirstRoute(destinationAirportId) {
      if (!state.save) return false;
      return commitActionResult(openFirstRouteAction(state.save, destinationAirportId));
    },

    async buildFirstSchedule(routeId, departureTimeLocal, turnTimeMinutes) {
      if (!state.save) return false;
      return commitActionResult(
        buildFirstScheduleAction(state.save, routeId, departureTimeLocal, turnTimeMinutes)
      );
    },

    async reviewReport(reportId) {
      if (!state.save) return false;
      return commitActionResult(reviewOperationsReport(state.save, reportId));
    },

    async markInboxMessageRead(messageId) {
      if (!state.save) return false;
      return commitActionResult(markInboxMessageReadAction(state.save, messageId));
    },

    async openRegionalPartnerReview() {
      if (!state.save) return false;
      return commitActionResult(openRegionalPartnerReviewAction(state.save));
    },

    async decideRegionalPartnerOffer(decision) {
      if (!state.save) return false;
      return commitActionResult(decideRegionalPartnerOfferAction(state.save, decision));
    },

    async claimObjective(objectiveId) {
      const save = state.save;
      if (!save) return false;
      const targetId = objectiveId ?? getPendingClaimObjective(save)?.objective.id;
      if (!targetId) {
        setState({ error: "No completed objective reward is waiting to be claimed." });
        return false;
      }
      return commitActionResult(claimObjectiveAction(save, targetId));
    },

    async retrySave() {
      const save = state.save;
      if (!save) return false;
      if (!state.unsavedChanges) return true;
      return persistSave(save);
    },

    clearError() {
      if (state.error !== null) setState({ error: null });
    }
  };

  return store;
}
