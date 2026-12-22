import type { OperationsReport, ReportId, SaveGame } from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "./dailyReport";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Converts one simulated daily operations report into a save-persisted operations report.
 * Every figure comes from the daily report and the save clock; reliability is the whole
 * percentage of scheduled flights that operated, and 100 when no flights were scheduled.
 *
 * @param save - Save state after the day, supplying the save identity and game clock.
 * @param dailyReport - Daily report produced by the shared operating-day engine.
 * @returns The persisted operations report record.
 */
export const buildOperationsReportRecord = (
  save: SaveGame,
  dailyReport: DailyOperationsReport
): OperationsReport => {
  const scheduledFlights = dailyReport.flights.length;
  const flightsOperated = dailyReport.flights.filter(
    (flight) => flight.status !== "cancelled"
  ).length;
  const reliability =
    scheduledFlights === 0 ? 100 : Math.floor((flightsOperated / scheduledFlights) * 100);
  const startsAt = `${dailyReport.date}T00:00:00.000Z`;
  const endsAt = new Date(Date.parse(startsAt) + MS_PER_DAY).toISOString();
  const reportSlug = save.id.replace(/^save:/, "");
  return {
    id: `report:${reportSlug}-${dailyReport.date}` as ReportId,
    reportType: "daily-summary",
    createdAt: save.currentGameTime,
    simulatedTimeRange: { startsAt, endsAt },
    flightsOperated,
    passengersCarried: dailyReport.passengersCarried,
    revenue: dailyReport.totals.revenue,
    costs: dailyReport.totals.operatingCost + dailyReport.totals.maintenanceCost,
    profitLoss: dailyReport.totals.net,
    reliability,
    aircraftConditionChanges: dailyReport.aircraftConditionChanges.map((change) => ({
      aircraftId: change.aircraftInstanceId,
      conditionBefore: change.conditionBefore,
      conditionAfter: change.conditionAfter
    })),
    contractProgress: [],
    objectiveProgress: [],
    warnings: dailyReport.notableEvents
  };
};

/**
 * Records a daily operations report in the save, skipping dates already stored so replaying the
 * same operating day cannot duplicate report history.
 *
 * @param save - Save state to append the report to. It is not mutated.
 * @param dailyReport - Daily report produced by the shared operating-day engine.
 * @returns A new save whose reports include the day, or the original save when already recorded.
 */
export const recordDailyOperationsReport = (
  save: SaveGame,
  dailyReport: DailyOperationsReport
): SaveGame => {
  const record = buildOperationsReportRecord(save, dailyReport);
  if (save.reports.some((report) => report.id === record.id)) return save;
  return { ...save, reports: [...save.reports, record] };
};
