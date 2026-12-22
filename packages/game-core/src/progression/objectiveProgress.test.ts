import { describe, expect, it } from "vitest";

import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import {
  saveGameSchema,
  type AircraftInstanceId,
  type FlightId,
  type ObjectiveId,
  type ObjectiveProgress,
  type SaveGame
} from "@airline-career-sim/shared";

import {
  createNewAirlineSave,
  updateObjectiveProgressFromDailyReport,
  markDailyOperationsReportReviewed,
  updateObjectiveProgressFromFlightOutcomes,
  updateObjectiveProgressFromManualOperations,
  validateSaveGameRelationships,
  type DailyOperationsReport,
  type ScheduledFlightOutcome
} from "../index";

const OBJECTIVE_RUN_PERIOD = "objective:run-first-operating-period" as ObjectiveId;
const OBJECTIVE_REPEATABLE = "objective:make-it-repeatable" as ObjectiveId;
const OBJECTIVE_RELIABILITY = "objective:prove-scheduled-reliability" as ObjectiveId;
const OBJECTIVE_REVIEW_REPORT = "objective:review-first-report" as ObjectiveId;
const OBJECTIVE_CHOOSE_ROUTE = "objective:choose-first-route" as ObjectiveId;

const baseOptions = {
  userId: "user:objective-progress-test" as const,
  airlineName: "Cedar Valley Air",
  airlineCode: "CVA",
  founderName: "Objective Tester",
  starterAirportId: startingAirportChoices[0]?.id,
  starterAircraftTypeId: aircraftTypes.find((aircraftType) => aircraftType.starterAircraft)?.id,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const,
  createdAt: "2026-05-04T08:00:00.000-05:00",
  currentGameTime: "2026-05-04T08:00:00.000-05:00"
};

/**
 * Creates a fresh Act 1 save for objective progress tests.
 *
 * @returns Validated bootstrap save.
 */
const createSave = (): SaveGame => createNewAirlineSave(baseOptions);

/**
 * Finds one objective's progress record.
 *
 * @param save - Save state to inspect.
 * @param objectiveId - Objective ID to find.
 * @returns Matching progress record.
 */
const getProgress = (save: SaveGame, objectiveId: ObjectiveId): ObjectiveProgress => {
  const progress = save.objectiveProgress.find((item) => item.objectiveId === objectiveId);
  if (!progress) {
    throw new Error(`Missing progress fixture for ${objectiveId}`);
  }
  return progress;
};

/**
 * Marks objectives as active for a test fixture while keeping progress records intact.
 *
 * @param save - Save state to modify.
 * @param objectiveIds - Objective IDs to mark active.
 * @returns New save with the requested active objectives.
 */
const withActiveObjectives = (save: SaveGame, objectiveIds: ObjectiveId[]): SaveGame => ({
  ...save,
  objectiveState: { ...save.objectiveState, activeObjectiveIds: objectiveIds },
  objectiveProgress: save.objectiveProgress.map((progress) =>
    objectiveIds.includes(progress.objectiveId) ? { ...progress, status: "active" } : progress
  )
});

/**
 * Replaces requirement progress for one objective in a test fixture.
 *
 * @param save - Save state to modify.
 * @param objectiveId - Objective whose requirement progress changes.
 * @param requirementProgress - Replacement requirement progress values.
 * @returns New save with updated requirement progress.
 */
const withRequirementProgress = (
  save: SaveGame,
  objectiveId: ObjectiveId,
  requirementProgress: Record<string, number>
): SaveGame => ({
  ...save,
  objectiveProgress: save.objectiveProgress.map((progress) =>
    progress.objectiveId === objectiveId ? { ...progress, requirementProgress } : progress
  )
});

/**
 * Sets the save's finance cash balance for cash reserve tests.
 *
 * @param save - Save state to modify.
 * @param currentCash - Cash balance to set.
 * @returns New save with the cash balance updated.
 */
const withCash = (save: SaveGame, currentCash: number): SaveGame => ({
  ...save,
  financeState: { ...save.financeState, currentCash }
});

/**
 * Builds a flight outcome fixture for one operating date.
 *
 * @param options - Outcome operated flag and optional operating date.
 * @returns Scheduled flight outcome fixture.
 */
const makeOutcome = (options: {
  operated: boolean;
  operatingDate?: string;
}): ScheduledFlightOutcome => ({
  flightId: "flight:test" as FlightId,
  aircraftInstanceId: "aircraft:test" as AircraftInstanceId,
  operatingDate: options.operatingDate ?? "2026-05-11",
  operated: options.operated,
  delayMinutes: 0,
  ...(options.operated ? {} : { cancellationReason: "mechanical-failure" as const }),
  blockTimeActuallyFlownMinutes: options.operated ? 45 : 0,
  readinessErrors: []
});

/**
 * Builds a daily operations report fixture with the requested flight statuses.
 *
 * @param options - Report date and flight statuses.
 * @returns Daily operations report fixture.
 */
const makeReport = (options: {
  date?: string;
  statuses: Array<"completed" | "delayed" | "cancelled">;
  revenue?: number;
}): DailyOperationsReport => {
  const revenue = options.revenue ?? 0;
  const activeFlights = options.statuses.filter((status) => status !== "cancelled").length;
  return {
    date: options.date ?? "2026-05-11",
    flights: options.statuses.map((status, index) => ({
      flightId: `flight:test-${index}` as FlightId,
      aircraftInstanceId: "aircraft:test" as AircraftInstanceId,
      status,
      delayMinutes: status === "delayed" ? 20 : 0,
      ...(status === "cancelled" ? { cancellationReason: "mechanical-failure" as const } : {}),
      revenue: status === "cancelled" ? 0 : revenue,
      operatingCost: status === "cancelled" ? 0 : 100,
      maintenanceCost: status === "cancelled" ? 0 : 25
    })),
    totals: {
      revenue: activeFlights * revenue,
      operatingCost: activeFlights * 100,
      maintenanceCost: activeFlights * 25,
      net: activeFlights * (revenue - 125)
    },
    aircraftConditionChanges: [],
    notableEvents: []
  };
};

describe("objective progress from manual operations", () => {
  it("advances an active operating-period objective once when flights operate", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_RUN_PERIOD]);

    const result = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: true })
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const updated = result.value;
    expect(getProgress(updated, OBJECTIVE_RUN_PERIOD)).toMatchObject({
      status: "active",
      requirementProgress: { "complete-first-operating-period": 1 }
    });
    expect(updated.objectiveState.activeObjectiveIds).toEqual([OBJECTIVE_RUN_PERIOD]);
    expect(updated.objectiveState.completedObjectiveIds).toEqual([]);
    expect(updated.airline.featureUnlocks).toEqual(save.airline.featureUnlocks);
    expect(updated.financeState).toEqual(save.financeState);
    expect(validateSaveGameRelationships(saveGameSchema.parse(updated))).toEqual([]);
  });

  it("caps progress at the requirement target and does not complete the objective", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_RUN_PERIOD]);

    const first = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: true })
    ]);
    if (!first.ok) {
      throw new Error(first.error);
    }
    const second = updateObjectiveProgressFromFlightOutcomes(first.value, [
      makeOutcome({ operated: true, operatingDate: "2026-05-12" })
    ]);

    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(getProgress(second.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      "complete-first-operating-period": 1
    });
    expect(getProgress(second.value, OBJECTIVE_RUN_PERIOD).status).toBe("active");
    expect(second.value.objectiveState.completedObjectiveIds).toEqual([]);
  });

  it("does not advance operating-period progress for empty or fully cancelled days", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_RUN_PERIOD]);

    const emptyDay = updateObjectiveProgressFromFlightOutcomes(save, []);
    const cancelledDay = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: false })
    ]);

    expect(emptyDay.ok).toBe(true);
    expect(cancelledDay.ok).toBe(true);
    if (!emptyDay.ok || !cancelledDay.ok) {
      return;
    }
    expect(getProgress(emptyDay.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      "complete-first-operating-period": 0
    });
    expect(getProgress(cancelledDay.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      "complete-first-operating-period": 0
    });
  });

  it("counts one clean operating day per date and ignores days with cancellations", () => {
    let save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);

    const firstDay = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: true, operatingDate: "2026-05-11" }),
      makeOutcome({ operated: true, operatingDate: "2026-05-11" })
    ]);
    if (!firstDay.ok) {
      throw new Error(firstDay.error);
    }
    save = firstDay.value;
    expect(getProgress(save, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });

    const mixedDays = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: true, operatingDate: "2026-05-12" }),
      makeOutcome({ operated: false, operatingDate: "2026-05-13" })
    ]);
    if (!mixedDays.ok) {
      throw new Error(mixedDays.error);
    }
    save = mixedDays.value;
    expect(getProgress(save, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 2
    });

    const thirdDay = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: true, operatingDate: "2026-05-14" })
    ]);
    if (!thirdDay.ok) {
      throw new Error(thirdDay.error);
    }
    expect(getProgress(thirdDay.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 3
    });
    expect(getProgress(thirdDay.value, OBJECTIVE_REPEATABLE).status).toBe("active");
  });

  it("counts a fully operated day for both reliability objectives and a 75 percent day for neither", () => {
    const activeSave = withActiveObjectives(createSave(), [
      OBJECTIVE_REPEATABLE,
      OBJECTIVE_RELIABILITY
    ]);
    const fullDay = updateObjectiveProgressFromDailyReport(
      activeSave,
      makeReport({
        date: "2026-05-11",
        statuses: ["completed", "completed", "completed", "completed"]
      })
    );
    if (!fullDay.ok) {
      throw new Error(fullDay.error);
    }
    expect(getProgress(fullDay.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });
    expect(
      getProgress(fullDay.value, OBJECTIVE_RELIABILITY).requirementProgress[
        "operate-reliable-scheduled-service"
      ]
    ).toBe(1);

    const partialDay = updateObjectiveProgressFromDailyReport(
      fullDay.value,
      makeReport({
        date: "2026-05-12",
        statuses: ["completed", "completed", "completed", "cancelled"]
      })
    );
    if (!partialDay.ok) {
      throw new Error(partialDay.error);
    }
    expect(getProgress(partialDay.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });
    expect(
      getProgress(partialDay.value, OBJECTIVE_RELIABILITY).requirementProgress[
        "operate-reliable-scheduled-service"
      ]
    ).toBe(1);
  });

  it("counts an 85 percent day for the scheduled reliability objective but not the clean-day objective", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE, OBJECTIVE_RELIABILITY]);
    const statuses: Array<"completed" | "delayed" | "cancelled"> = [
      ...Array.from({ length: 16 }, () => "completed" as const),
      "delayed",
      ...Array.from({ length: 3 }, () => "cancelled" as const)
    ];

    const result = updateObjectiveProgressFromDailyReport(save, makeReport({ statuses }));

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 0
    });
    expect(
      getProgress(result.value, OBJECTIVE_RELIABILITY).requirementProgress[
        "operate-reliable-scheduled-service"
      ]
    ).toBe(1);
  });

  it("counts a day at the 85 percent reliability target for scheduled reliability", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_RELIABILITY]);
    const statuses: Array<"completed" | "delayed" | "cancelled"> = [
      ...Array.from({ length: 16 }, () => "completed" as const),
      "delayed",
      ...Array.from({ length: 3 }, () => "cancelled" as const)
    ];

    const result = updateObjectiveProgressFromDailyReport(save, makeReport({ statuses }));

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(
      getProgress(result.value, OBJECTIVE_RELIABILITY).requirementProgress[
        "operate-reliable-scheduled-service"
      ]
    ).toBe(1);
  });

  it("counts 85 percent days from flight outcomes including delayed flights", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_RELIABILITY]);
    const delayedOutcome = {
      ...makeOutcome({ operated: true, operatingDate: "2026-05-11" }),
      delayMinutes: 25
    };
    const outcomes: ScheduledFlightOutcome[] = [
      delayedOutcome,
      ...Array.from({ length: 16 }, () =>
        makeOutcome({ operated: true, operatingDate: "2026-05-11" })
      ),
      ...Array.from({ length: 3 }, () =>
        makeOutcome({ operated: false, operatingDate: "2026-05-11" })
      )
    ];

    const result = updateObjectiveProgressFromFlightOutcomes(save, outcomes);

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(
      getProgress(result.value, OBJECTIVE_RELIABILITY).requirementProgress[
        "operate-reliable-scheduled-service"
      ]
    ).toBe(1);
  });

  it("defaults a missing reliability threshold to 100 percent", () => {
    const baseSave = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);
    const saveWithoutThreshold: SaveGame = {
      ...baseSave,
      objectives: baseSave.objectives.map((objective) =>
        objective.id === OBJECTIVE_REPEATABLE
          ? {
              ...objective,
              requirements: objective.requirements.map((requirement) => ({
                id: requirement.id,
                type: requirement.type,
                description: requirement.description,
                targetValue: requirement.targetValue
              }))
            }
          : objective
      )
    };
    const statuses: Array<"completed" | "cancelled"> = [
      ...Array.from({ length: 19 }, () => "completed" as const),
      "cancelled"
    ];

    const aboveEightyFive = updateObjectiveProgressFromDailyReport(
      saveWithoutThreshold,
      makeReport({ date: "2026-05-11", statuses })
    );
    if (!aboveEightyFive.ok) {
      throw new Error(aboveEightyFive.error);
    }
    expect(getProgress(aboveEightyFive.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 0
    });

    const cleanDay = updateObjectiveProgressFromDailyReport(
      aboveEightyFive.value,
      makeReport({ date: "2026-05-12", statuses: ["completed"] })
    );
    if (!cleanDay.ok) {
      throw new Error(cleanDay.error);
    }
    expect(getProgress(cleanDay.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });
  });

  it("does not count days below the reliability target", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);
    const statuses: Array<"completed" | "cancelled"> = [
      ...Array.from({ length: 16 }, () => "completed" as const),
      ...Array.from({ length: 3 }, () => "cancelled" as const)
    ];

    const result = updateObjectiveProgressFromDailyReport(save, makeReport({ statuses }));

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 0
    });
  });

  it("caps clean operating days at the requirement target", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);
    const outcomes = ["2026-05-11", "2026-05-12", "2026-05-13", "2026-05-14"].map((operatingDate) =>
      makeOutcome({ operated: true, operatingDate })
    );

    const result = updateObjectiveProgressFromFlightOutcomes(save, outcomes);

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 3
    });
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE).status).toBe("active");
  });

  it("ignores a report with no scheduled flights for clean operating day progress", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);

    const result = updateObjectiveProgressFromDailyReport(save, makeReport({ statuses: [] }));

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 0
    });
  });

  it("advances daily report progress for fully operated days only", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_RUN_PERIOD, OBJECTIVE_REPEATABLE]);

    const qualifyingReport = updateObjectiveProgressFromDailyReport(
      save,
      makeReport({ statuses: ["completed", "delayed"], revenue: 400 })
    );
    if (!qualifyingReport.ok) {
      throw new Error(qualifyingReport.error);
    }
    expect(getProgress(qualifyingReport.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      "complete-first-operating-period": 1
    });
    expect(getProgress(qualifyingReport.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });

    const cancelledReport = updateObjectiveProgressFromDailyReport(
      save,
      makeReport({ statuses: ["cancelled"] })
    );
    if (!cancelledReport.ok) {
      throw new Error(cancelledReport.error);
    }
    expect(getProgress(cancelledReport.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      "complete-first-operating-period": 0
    });
    expect(getProgress(cancelledReport.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 0
    });

    const mixedReport = updateObjectiveProgressFromDailyReport(
      save,
      makeReport({ statuses: ["completed", "cancelled"] })
    );
    if (!mixedReport.ok) {
      throw new Error(mixedReport.error);
    }
    expect(getProgress(mixedReport.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      "complete-first-operating-period": 1
    });
    expect(getProgress(mixedReport.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 0
    });
  });

  it("counts a day once when flight outcomes and a same-date report are both supplied", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);

    const sameDate = updateObjectiveProgressFromManualOperations(save, {
      flightOutcomes: [makeOutcome({ operated: true, operatingDate: "2026-05-11" })],
      dailyReport: makeReport({ date: "2026-05-11", statuses: ["cancelled"] })
    });
    if (!sameDate.ok) {
      throw new Error(sameDate.error);
    }
    expect(getProgress(sameDate.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });

    const differentDates = updateObjectiveProgressFromManualOperations(save, {
      flightOutcomes: [makeOutcome({ operated: true, operatingDate: "2026-05-11" })],
      dailyReport: makeReport({ date: "2026-05-12", statuses: ["completed"] })
    });
    if (!differentDates.ok) {
      throw new Error(differentDates.error);
    }
    expect(getProgress(differentDates.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 2
    });
  });

  it("updates cash reserve progress from the current cash balance after operations", () => {
    const positiveSave = withCash(
      withActiveObjectives(createSave(), [OBJECTIVE_RELIABILITY]),
      1500
    );
    const zeroSave = withCash(withActiveObjectives(createSave(), [OBJECTIVE_RELIABILITY]), 0);
    const negativeSave = withCash(
      withActiveObjectives(createSave(), [OBJECTIVE_RELIABILITY]),
      -250
    );

    const positive = updateObjectiveProgressFromDailyReport(
      positiveSave,
      makeReport({ statuses: ["completed"], revenue: 600 })
    );
    const zero = updateObjectiveProgressFromFlightOutcomes(zeroSave, [
      makeOutcome({ operated: true })
    ]);
    const negative = updateObjectiveProgressFromFlightOutcomes(negativeSave, [
      makeOutcome({ operated: true })
    ]);

    if (!positive.ok || !zero.ok || !negative.ok) {
      throw new Error("Cash reserve progress update failed unexpectedly.");
    }
    expect(getProgress(positive.value, OBJECTIVE_RELIABILITY).requirementProgress).toEqual({
      "operate-reliable-scheduled-service": 1,
      "retain-positive-cash": 1
    });
    expect(getProgress(zero.value, OBJECTIVE_RELIABILITY).requirementProgress).toEqual({
      "operate-reliable-scheduled-service": 1,
      "retain-positive-cash": 0
    });
    expect(getProgress(negative.value, OBJECTIVE_RELIABILITY).requirementProgress).toEqual({
      "operate-reliable-scheduled-service": 1,
      "retain-positive-cash": 0
    });
  });

  it("requires cash to meet or exceed the requirement target", () => {
    const baseSave = withActiveObjectives(createSave(), [OBJECTIVE_RELIABILITY]);
    const highTargetSave: SaveGame = {
      ...baseSave,
      objectives: baseSave.objectives.map((objective) =>
        objective.id === OBJECTIVE_RELIABILITY
          ? {
              ...objective,
              requirements: objective.requirements.map((requirement) =>
                requirement.id === "retain-positive-cash"
                  ? { ...requirement, targetValue: 50000 }
                  : requirement
              )
            }
          : objective
      )
    };

    const belowTarget = updateObjectiveProgressFromFlightOutcomes(withCash(highTargetSave, 1), [
      makeOutcome({ operated: true })
    ]);
    const atTarget = updateObjectiveProgressFromFlightOutcomes(withCash(highTargetSave, 50000), [
      makeOutcome({ operated: true })
    ]);

    if (!belowTarget.ok || !atTarget.ok) {
      throw new Error("Cash reserve target update failed unexpectedly.");
    }
    expect(getProgress(belowTarget.value, OBJECTIVE_RELIABILITY).requirementProgress).toEqual({
      "operate-reliable-scheduled-service": 1,
      "retain-positive-cash": 0
    });
    expect(getProgress(atTarget.value, OBJECTIVE_RELIABILITY).requirementProgress).toEqual({
      "operate-reliable-scheduled-service": 1,
      "retain-positive-cash": 50000
    });
  });

  it("defaults missing requirement targets to one and initializes missing progress keys", () => {
    const baseSave = withActiveObjectives(createSave(), [OBJECTIVE_RUN_PERIOD]);
    const objectiveWithMissingKeys = withRequirementProgress(baseSave, OBJECTIVE_RUN_PERIOD, {
      extraKey: 7
    });
    const saveWithoutTarget: SaveGame = {
      ...objectiveWithMissingKeys,
      objectives: objectiveWithMissingKeys.objectives.map((objective) =>
        objective.id === OBJECTIVE_RUN_PERIOD
          ? {
              ...objective,
              requirements: objective.requirements.map((requirement) => ({
                ...requirement,
                targetValue: undefined
              }))
            }
          : objective
      )
    };

    const emptyUpdate = updateObjectiveProgressFromFlightOutcomes(saveWithoutTarget, []);
    const operatedUpdate = updateObjectiveProgressFromFlightOutcomes(saveWithoutTarget, [
      makeOutcome({ operated: true })
    ]);

    if (!emptyUpdate.ok || !operatedUpdate.ok) {
      throw new Error("Default target progress update failed unexpectedly.");
    }
    expect(getProgress(emptyUpdate.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      extraKey: 7,
      "complete-first-operating-period": 0
    });
    expect(getProgress(operatedUpdate.value, OBJECTIVE_RUN_PERIOD).requirementProgress).toEqual({
      extraKey: 7,
      "complete-first-operating-period": 1
    });
  });

  it("leaves non-active objectives and unsupported requirement types unchanged", () => {
    const baseSave = createSave();
    const withAvailableRepeatable: SaveGame = {
      ...baseSave,
      objectiveState: { ...baseSave.objectiveState, activeObjectiveIds: [OBJECTIVE_REVIEW_REPORT] },
      objectiveProgress: baseSave.objectiveProgress.map((progress) => {
        if (progress.objectiveId === OBJECTIVE_REVIEW_REPORT) {
          return { ...progress, status: "active" };
        }
        if (progress.objectiveId === OBJECTIVE_REPEATABLE) {
          return {
            ...progress,
            status: "available",
            requirementProgress: { "operate-clean-repeatable-days": 1 }
          };
        }
        if (progress.objectiveId === OBJECTIVE_CHOOSE_ROUTE) {
          return { ...progress, status: "locked" };
        }
        return progress;
      })
    };

    const result = updateObjectiveProgressFromFlightOutcomes(withAvailableRepeatable, [
      makeOutcome({ operated: true })
    ]);

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(getProgress(result.value, OBJECTIVE_REVIEW_REPORT)).toMatchObject({
      status: "active",
      requirementProgress: { "review-first-operations-report": 0 }
    });
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE)).toMatchObject({
      status: "available",
      requirementProgress: { "operate-clean-repeatable-days": 1 }
    });
    expect(getProgress(result.value, OBJECTIVE_CHOOSE_ROUTE)).toMatchObject({
      status: "locked",
      requirementProgress: { "select-eligible-founder-route": 0 }
    });
  });

  it("updates each active objective once even when activeObjectiveIds repeats an ID", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE, OBJECTIVE_REPEATABLE]);

    const result = updateObjectiveProgressFromFlightOutcomes(save, [
      makeOutcome({ operated: true, operatingDate: "2026-05-11" })
    ]);

    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(getProgress(result.value, OBJECTIVE_REPEATABLE).requirementProgress).toEqual({
      "operate-clean-repeatable-days": 1
    });
  });

  it("returns explicit failures for inconsistent active objective state without mutating the save", () => {
    const activeSave = withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]);

    const missingObjective: SaveGame = {
      ...activeSave,
      objectives: activeSave.objectives.filter((objective) => objective.id !== OBJECTIVE_REPEATABLE)
    };
    expect(
      updateObjectiveProgressFromFlightOutcomes(missingObjective, [makeOutcome({ operated: true })])
    ).toEqual({ ok: false, error: "objective-not-found" });

    const missingProgress: SaveGame = {
      ...activeSave,
      objectiveProgress: activeSave.objectiveProgress.filter(
        (progress) => progress.objectiveId !== OBJECTIVE_REPEATABLE
      )
    };
    expect(
      updateObjectiveProgressFromFlightOutcomes(missingProgress, [makeOutcome({ operated: true })])
    ).toEqual({ ok: false, error: "objective-progress-missing" });

    const inactiveProgress: SaveGame = {
      ...withActiveObjectives(createSave(), [OBJECTIVE_REPEATABLE]),
      objectiveProgress: createSave().objectiveProgress.map((progress) =>
        progress.objectiveId === OBJECTIVE_REPEATABLE ? { ...progress, status: "locked" } : progress
      )
    };
    expect(
      updateObjectiveProgressFromFlightOutcomes(inactiveProgress, [makeOutcome({ operated: true })])
    ).toEqual({ ok: false, error: "objective-not-active" });

    const snapshot = structuredClone(activeSave);
    const partialFailure = updateObjectiveProgressFromFlightOutcomes(
      {
        ...activeSave,
        objectiveState: {
          ...activeSave.objectiveState,
          activeObjectiveIds: [OBJECTIVE_REPEATABLE, "objective:missing" as ObjectiveId]
        }
      },
      [makeOutcome({ operated: true })]
    );
    expect(partialFailure).toEqual({ ok: false, error: "objective-not-found" });
    expect(activeSave).toEqual(snapshot);
  });

  it("does not mutate the input save and returns it unchanged when no objective is active", () => {
    const save = createSave();
    const snapshot = structuredClone(save);
    const withoutActiveObjectives: SaveGame = {
      ...save,
      objectiveState: { ...save.objectiveState, activeObjectiveIds: [] },
      objectiveProgress: save.objectiveProgress.map((progress) => ({
        ...progress,
        status: progress.status === "active" ? "available" : progress.status
      }))
    };
    const withoutActiveSnapshot = structuredClone(withoutActiveObjectives);

    const noActiveResult = updateObjectiveProgressFromFlightOutcomes(withoutActiveObjectives, [
      makeOutcome({ operated: true })
    ]);
    const activeSave = withActiveObjectives(createSave(), [OBJECTIVE_RUN_PERIOD]);
    const activeResult = updateObjectiveProgressFromDailyReport(
      activeSave,
      makeReport({ statuses: ["completed"] })
    );

    expect(noActiveResult).toEqual({ ok: true, value: withoutActiveObjectives });
    expect(withoutActiveObjectives).toEqual(withoutActiveSnapshot);
    expect(activeResult.ok).toBe(true);
    expect(save).toEqual(snapshot);
  });

  it("marks the first report reviewed for active review objectives and caps progress", () => {
    const save = withActiveObjectives(createSave(), [OBJECTIVE_REVIEW_REPORT]);
    const report = makeReport({ statuses: ["completed"] });
    const result = markDailyOperationsReportReviewed(save, report);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      getProgress(result.value, OBJECTIVE_REVIEW_REPORT).requirementProgress[
        "review-first-operations-report"
      ]
    ).toBe(1);
    expect(save.objectiveProgress).not.toEqual(result.value.objectiveProgress);
    const repeated = markDailyOperationsReportReviewed(result.value, report);
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(
      getProgress(repeated.value, OBJECTIVE_REVIEW_REPORT).requirementProgress[
        "review-first-operations-report"
      ]
    ).toBe(1);
  });

  it("does not advance review requirements for inactive objectives", () => {
    const save = createSave();
    const result = markDailyOperationsReportReviewed(save, makeReport({ statuses: ["completed"] }));
    expect(result).toEqual({ ok: true, value: save });
  });

  it("rejects a report with no flights and no date", () => {
    const emptyReport = makeReport({ date: "", statuses: [] });
    expect(markDailyOperationsReportReviewed(createSave(), emptyReport)).toEqual({
      ok: false,
      error: "report-empty"
    });
  });
});
