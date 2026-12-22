import { useState } from "react";

import {
  calculateAircraftEffectiveReliability,
  evaluateAircraftReadiness,
  isAircraftMaintenanceBlocked,
  isFeatureUnlocked,
  type AircraftReadinessStatus,
  type CatchUpReport
} from "@airline-career-sim/game-core";
import type { AircraftInstance, AircraftInstanceId, SaveGame } from "@airline-career-sim/shared";

import {
  formatDate,
  formatMaintenanceStatus,
  formatMoney,
  formatOperatingDate,
  formatPercent,
  formatSignedMoney,
  formatTransactionCategory
} from "../game/format";
import {
  getFinanceSummary,
  getReportsNewestFirst,
  getTransactionsNewestFirst
} from "../game/selectors";
import type { GameStore } from "../game/store";
import { FEATURE_UNLOCK_IDS, LockedFeatureNotice } from "./LockedFeature";

/** Props shared by workspace overlay panels. */
export interface WorkspacePanelProps {
  save: SaveGame;
  store: GameStore;
}

/**
 * Finance workspace built exclusively from recorded save transactions and obligations.
 *
 * @param props - Current save and store API.
 * @returns Finance ledger panel.
 */
export function FinancePanel({ save }: WorkspacePanelProps) {
  if (!isFeatureUnlocked(save, FEATURE_UNLOCK_IDS.finance)) {
    return (
      <section className="workspace-panel" aria-label="Finance ledger locked">
        <div className="workspace-panel__header">
          <div>
            <p className="eyebrow">Finance workspace</p>
            <h2>Cash &amp; Operating Ledger</h2>
          </div>
        </div>
        <LockedFeatureNotice save={save} unlockId={FEATURE_UNLOCK_IDS.finance} />
      </section>
    );
  }
  const summary = getFinanceSummary(save);
  const transactions = getTransactionsNewestFirst(save);
  const finance = save.financeState;
  const routeLabel = (routeId: string | undefined): string => {
    if (!routeId) return "—";
    const route = save.routes.find((candidate) => candidate.id === routeId);
    if (!route) return routeId;
    const origin = save.airports.find((airport) => airport.id === route.originAirportId);
    const destination = save.airports.find((airport) => airport.id === route.destinationAirportId);
    return `${origin?.iata || origin?.icao || route.originAirportId} → ${
      destination?.iata || destination?.icao || route.destinationAirportId
    }`;
  };

  return (
    <section className="workspace-panel" aria-label="Finance ledger">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Finance workspace</p>
          <h2>Cash &amp; Operating Ledger</h2>
        </div>
        <div className="workspace-panel__cash">
          <span className="strip-label">Current cash</span>
          <strong>{formatMoney(finance.currentCash)}</strong>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat">
          <span className="strip-label">Recorded income</span>
          <strong className="stat--positive">{formatMoney(summary.income)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Recorded expenses</span>
          <strong className="stat--negative">{formatMoney(summary.expenses)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Net recorded</span>
          <strong>{formatSignedMoney(summary.net)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Transactions</span>
          <strong>{summary.transactionCount}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Maintenance reserve</span>
          <strong>{formatMoney(finance.maintenanceReserve)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Starting loan balance</span>
          <strong>{formatMoney(finance.startingLoanBalance)}</strong>
        </div>
      </div>

      <div className="workspace-columns">
        <div>
          <h3>Transactions</h3>
          {transactions.length === 0 ? (
            <p className="empty-copy">
              No transactions recorded yet. Open a route, schedule a round trip, and resume the
              clock to record real passenger revenue and operating costs.
            </p>
          ) : (
            <div className="table-scroll">
              <table className="ledger-table">
                <caption className="sr-only">Recorded cash transactions</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Category</th>
                    <th scope="col">Memo</th>
                    <th scope="col">Route</th>
                    <th scope="col" className="num">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>{formatDate(transaction.occurredAt)}</td>
                      <td>{formatTransactionCategory(transaction.category)}</td>
                      <td>{transaction.memo}</td>
                      <td>{routeLabel(transaction.relatedRouteId)}</td>
                      <td
                        className={`num${transaction.amount < 0 ? " num--negative" : " num--positive"}`}
                      >
                        {formatSignedMoney(transaction.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="finance-side">
          <section>
            <h3>Category totals</h3>
            {summary.categories.length === 0 ? (
              <p className="empty-copy">No categories recorded yet.</p>
            ) : (
              <ul className="plain-list plain-list--divided">
                {summary.categories.map((category) => (
                  <li key={category.category}>
                    <span>
                      {formatTransactionCategory(
                        category.category as Parameters<typeof formatTransactionCategory>[0]
                      )}
                    </span>
                    <span className={category.total < 0 ? "num--negative" : "num--positive"}>
                      {formatSignedMoney(category.total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3>Recurring obligations</h3>
            {finance.recurringObligations.length === 0 ? (
              <p className="empty-copy">No recurring obligations configured on this save.</p>
            ) : (
              <ul className="plain-list plain-list--divided">
                {finance.recurringObligations.map((obligation) => (
                  <li key={obligation.id}>
                    <span>
                      {obligation.label} · {obligation.cadence}
                    </span>
                    <span>{formatMoney(obligation.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}

const READINESS_STATUS_LABELS: Record<AircraftReadinessStatus, string> = {
  ready: "Ready",
  "ready-with-warning": "Ready with warning",
  blocked: "Blocked"
};

interface FleetAircraftRowProps {
  save: SaveGame;
  aircraft: AircraftInstance;
  maintenanceUnlocked: boolean;
  onInspect: (aircraftId: AircraftInstanceId) => void;
}

/**
 * Renders one aircraft's ledger row from live save and game-core readiness data.
 *
 * @param props - Current save, aircraft record, maintenance visibility, and inspect handler.
 * @returns Ledger table row.
 */
function FleetAircraftRow({
  save,
  aircraft,
  maintenanceUnlocked,
  onInspect
}: FleetAircraftRowProps) {
  const aircraftType = save.aircraftTypes.find(
    (candidate) => candidate.id === aircraft.aircraftTypeId
  );
  const manufacturer = aircraftType
    ? save.aircraftManufacturers.find((candidate) => candidate.id === aircraftType.manufacturerId)
    : undefined;
  const base = save.airports.find((candidate) => candidate.id === aircraft.assignedBase);
  const schedule = save.schedules.find((candidate) => candidate.id === aircraft.assignedScheduleId);
  const readiness =
    maintenanceUnlocked && aircraftType ? evaluateAircraftReadiness(aircraft, aircraftType) : null;
  const effectiveReliability =
    maintenanceUnlocked && aircraftType
      ? calculateAircraftEffectiveReliability(aircraft, aircraftType)
      : null;
  const maintenanceBlocked = isAircraftMaintenanceBlocked(aircraft.maintenanceStatus);
  const readinessTagClass =
    readiness?.status === "blocked"
      ? " tag--danger"
      : readiness?.status === "ready-with-warning"
        ? " tag--accent"
        : " tag--ok";

  return (
    <tr>
      <td>{aircraft.registration}</td>
      <td>{aircraftType?.name ?? aircraft.aircraftTypeId}</td>
      <td>{manufacturer?.name ?? "—"}</td>
      <td>{aircraftType?.category ?? "—"}</td>
      <td className="num">{aircraftType ? `${aircraftType.capacity} seats` : "—"}</td>
      <td className="num">{aircraftType ? `${aircraftType.rangeNm} nm` : "—"}</td>
      {maintenanceUnlocked ? (
        <>
          <td className="num">{`${aircraft.condition} / 100`}</td>
          <td className="num">{`${aircraft.cabinCondition} / 100`}</td>
          <td className="num">
            {effectiveReliability !== null ? formatPercent(effectiveReliability) : "—"}
          </td>
          <td>
            <span className={`tag${maintenanceBlocked ? " tag--danger" : " tag--ok"}`}>
              {formatMaintenanceStatus(aircraft.maintenanceStatus)}
            </span>
          </td>
          <td>
            {readiness ? (
              <span className={`tag${readinessTagClass}`} title={readiness.reason ?? undefined}>
                {READINESS_STATUS_LABELS[readiness.status]}
              </span>
            ) : (
              "—"
            )}
          </td>
        </>
      ) : null}
      <td>{`${aircraft.ownership.acquisitionType} · ${aircraft.ownership.legalOwner}`}</td>
      <td className="num">{formatMoney(aircraft.monthlyPayment)}</td>
      <td>{base ? `${base.iata || base.icao} · ${base.name}` : aircraft.assignedBase}</td>
      <td>
        {schedule
          ? `${schedule.id} · ${schedule.status} · ${schedule.flights.length} flights`
          : "Unassigned"}
      </td>
      <td className="fleet-ledger__action">
        <button className="secondary-button" type="button" onClick={() => onInspect(aircraft.id)}>
          Inspect
        </button>
      </td>
    </tr>
  );
}

/**
 * Fleet workspace ledger of owned and assigned aircraft, hiding condition and maintenance
 * readiness until the maintenance view unlocks.
 *
 * @param props - Current save and store API.
 * @returns Fleet ledger panel.
 */
export function FleetPanel({ save, store }: WorkspacePanelProps) {
  const maintenanceUnlocked = isFeatureUnlocked(save, FEATURE_UNLOCK_IDS.maintenance);
  const inspectAircraft = (aircraftId: AircraftInstanceId): void => {
    void (async () => {
      await store.setMode("map");
      await store.select({ kind: "aircraft", aircraftId });
    })();
  };

  return (
    <section className="workspace-panel" aria-label="Fleet ledger">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Fleet workspace</p>
          <h2>Fleet Ledger</h2>
        </div>
        <span className="status-label">{save.aircraft.length} aircraft</span>
      </div>

      {save.aircraft.length === 0 ? (
        <p className="empty-copy">
          No aircraft in the fleet yet. Aircraft records appear here once an airframe is assigned to
          the airline.
        </p>
      ) : (
        <>
          {maintenanceUnlocked ? null : (
            <LockedFeatureNotice save={save} unlockId={FEATURE_UNLOCK_IDS.maintenance} />
          )}
          <div className="table-scroll fleet-ledger">
            <table className="ledger-table">
              <caption className="sr-only">Fleet aircraft ledger</caption>
              <thead>
                <tr>
                  <th scope="col">Registration</th>
                  <th scope="col">Type</th>
                  <th scope="col">Manufacturer</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="num">
                    Capacity
                  </th>
                  <th scope="col" className="num">
                    Range
                  </th>
                  {maintenanceUnlocked ? (
                    <>
                      <th scope="col" className="num">
                        Condition
                      </th>
                      <th scope="col" className="num">
                        Cabin condition
                      </th>
                      <th scope="col" className="num">
                        Reliability
                      </th>
                      <th scope="col">Maintenance</th>
                      <th scope="col">Readiness</th>
                    </>
                  ) : null}
                  <th scope="col">Ownership</th>
                  <th scope="col" className="num">
                    Monthly payment
                  </th>
                  <th scope="col">Base</th>
                  <th scope="col">Schedule</th>
                  <th scope="col">
                    <span className="sr-only">Aircraft details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {save.aircraft.map((aircraft) => (
                  <FleetAircraftRow
                    key={aircraft.id}
                    save={save}
                    aircraft={aircraft}
                    maintenanceUnlocked={maintenanceUnlocked}
                    onInspect={inspectAircraft}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <p className="drawer-note fleet-ledger__note">
            Fleet buying, selling, and maintenance actions are not available in this shell. Inspect
            opens the aircraft details drawer.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * Formats a catch-up run's operating period for display, including runs with no closed dates.
 *
 * @param period - First and last operating dates of the catch-up run.
 * @returns Readable date or date range, or an empty-period label.
 */
function formatCatchUpPeriod(period: CatchUpReport["period"]): string {
  if (!period.startDate) return "No operating day simulated";
  if (!period.endDate || period.startDate === period.endDate) {
    return formatOperatingDate(period.startDate);
  }
  return `${formatOperatingDate(period.startDate)} – ${formatOperatingDate(period.endDate)}`;
}

/**
 * Resolves a persisted aircraft ID to its registration for report condition changes.
 *
 * @param save - Current save supplying the aircraft records.
 * @param aircraftId - Aircraft instance identifier referenced by a report.
 * @returns Registration when found, otherwise the original identifier.
 */
function aircraftRegistration(save: SaveGame, aircraftId: string): string {
  const aircraft = save.aircraft.find((candidate) => candidate.id === aircraftId);
  return aircraft?.registration ?? aircraftId;
}

interface CatchUpReportEntryProps {
  save: SaveGame;
  report: CatchUpReport;
}

/**
 * Displays one aggregated catch-up report: run period, flight outcomes, cash totals, aircraft
 * wear, notable events, and the early-stop explanation when the run was cut short.
 *
 * @param props - Current save for aircraft labels and the catch-up report to display.
 * @returns Catch-up report entry.
 */
function CatchUpReportEntry({ save, report }: CatchUpReportEntryProps) {
  const onTimeLabel =
    report.flights.onTimeRate === null ? "—" : formatPercent(report.flights.onTimeRate * 100);
  return (
    <article
      className="report-entry"
      aria-label={`Catch-up report ${formatCatchUpPeriod(report.period)}`}
    >
      <header className="report-entry__header">
        <div>
          <p className="eyebrow">Catch-up report</p>
          <h3>{formatCatchUpPeriod(report.period)}</h3>
          <p className="report-entry__id">
            {report.daysSimulated} simulated {report.daysSimulated === 1 ? "day" : "days"}
          </p>
        </div>
        <span className={`tag ${report.stop ? "tag--danger" : "tag--ok"}`}>
          {report.stop ? "Stopped early" : "Completed"}
        </span>
      </header>

      {report.stop ? (
        <div className="report-stop" role="status">
          <strong>Why catch-up stopped</strong>
          <p>{report.stop.message}</p>
          <p className="report-entry__created">
            Stopped on {formatOperatingDate(report.stop.stoppedOnDate)} · reason:{" "}
            {report.stop.reason}
          </p>
        </div>
      ) : (
        <p className="report-entry__created">
          Catch-up completed all converted operating days without an early stop.
        </p>
      )}

      <div className="stat-strip stat-strip--compact">
        <div className="stat">
          <span className="strip-label">Days simulated</span>
          <strong>{report.daysSimulated}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Flights operated</span>
          <strong>{report.flights.operated}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Revenue</span>
          <strong className="stat--positive">{formatMoney(report.totals.revenue)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Costs</span>
          <strong className="stat--negative">{formatMoney(report.totals.costs)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">Net profit / loss</span>
          <strong>{formatSignedMoney(report.totals.net)}</strong>
        </div>
        <div className="stat">
          <span className="strip-label">On-time rate</span>
          <strong>{onTimeLabel}</strong>
        </div>
      </div>

      <div className="report-entry__details">
        <div>
          <h4>Flight outcomes</h4>
          <ul className="plain-list">
            <li>
              <span>Scheduled</span>
              <span>{report.flights.scheduled}</span>
            </li>
            <li>
              <span>Operated</span>
              <span>{report.flights.operated}</span>
            </li>
            <li>
              <span>Delayed</span>
              <span>{report.flights.delayed}</span>
            </li>
            <li>
              <span>Cancelled</span>
              <span>{report.flights.cancelled}</span>
            </li>
          </ul>
        </div>
        <div>
          <h4>Cost breakdown</h4>
          <ul className="plain-list">
            <li>
              <span>Operating costs</span>
              <span>{formatMoney(report.totals.operatingCost)}</span>
            </li>
            <li>
              <span>Maintenance costs</span>
              <span>{formatMoney(report.totals.maintenanceCost)}</span>
            </li>
            <li>
              <span>Total costs</span>
              <span>{formatMoney(report.totals.costs)}</span>
            </li>
          </ul>
        </div>
        <div>
          <h4>Aircraft condition changes</h4>
          {report.aircraftConditionChanges.length === 0 ? (
            <p className="empty-copy">No condition changes recorded.</p>
          ) : (
            <ul className="plain-list">
              {report.aircraftConditionChanges.map((change) => (
                <li key={change.aircraftInstanceId}>
                  <span>{aircraftRegistration(save, change.aircraftInstanceId)}</span>
                  <span>
                    {change.conditionBefore} → {change.conditionAfter}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h4>Notable events</h4>
          {report.notableEvents.length === 0 ? (
            <p className="empty-copy">No notable events recorded.</p>
          ) : (
            <ul className="plain-list">
              {report.notableEvents.map((event, index) => (
                <li key={`catch-up-event-${index}`}>{event}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Operations reports workspace built from persisted daily reports and the latest session
 * catch-up report summaries, with explicit locked, empty, pending, and error states.
 *
 * @param props - Current save and store API.
 * @returns Reports panel.
 */
export function ReportsPanel({ save, store }: WorkspacePanelProps) {
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewingReportId, setReviewingReportId] = useState<string | null>(null);

  const handleReviewReport = async (reportId: string): Promise<void> => {
    setReviewError(null);
    setReviewingReportId(reportId);
    try {
      const reviewed = await store.reviewReport(reportId);
      if (!reviewed) {
        setReviewError(
          store.getState().error ??
            "The operations report could not be marked reviewed. Check the save status and try again."
        );
      }
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? `The operations report could not be marked reviewed: ${error.message}`
          : "The operations report could not be marked reviewed. Try again."
      );
    } finally {
      setReviewingReportId((current) => (current === reportId ? null : current));
    }
  };

  const dismissReviewError = (): void => {
    setReviewError(null);
    store.clearError();
  };

  if (!isFeatureUnlocked(save, FEATURE_UNLOCK_IDS.reports)) {
    return (
      <section className="workspace-panel" aria-label="Operations reports locked">
        <div className="workspace-panel__header">
          <div>
            <p className="eyebrow">Operations workspace</p>
            <h2>Daily Operations Reports</h2>
          </div>
        </div>
        <LockedFeatureNotice save={save} unlockId={FEATURE_UNLOCK_IDS.reports} />
      </section>
    );
  }
  const reports = getReportsNewestFirst(save);
  const catchUpReports = store.getState().catchUpReports;

  return (
    <section className="workspace-panel" aria-label="Operations reports">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Operations workspace</p>
          <h2>Operations Reports</h2>
        </div>
        <span className="status-label">{reports.length} stored</span>
      </div>

      {reviewError ? (
        <div className="report-error" role="alert">
          <div>
            <strong>Report review failed</strong>
            <p>{reviewError}</p>
          </div>
          <button className="ghost-button" type="button" onClick={dismissReviewError}>
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="report-section" aria-label="Catch-up reports">
        <div className="report-section__header">
          <h3>Catch-up reports</h3>
          <span className="status-label">{catchUpReports.length} recorded</span>
        </div>
        {catchUpReports.length === 0 ? (
          <p className="empty-copy">
            No catch-up reports yet. When catch-up runs operations while the clock advances, a
            summary of the run appears here.
          </p>
        ) : (
          <div className="report-list">
            {catchUpReports.map((report, index) => (
              <CatchUpReportEntry
                key={`catch-up-${index}-${report.period.startDate ?? "none"}-${report.period.endDate ?? "none"}`}
                save={save}
                report={report}
              />
            ))}
          </div>
        )}
      </section>

      <section className="report-section" aria-label="Daily operations reports">
        <div className="report-section__header">
          <h3>Daily Operations Reports</h3>
          <span className="status-label">{reports.length} stored</span>
        </div>
        {reports.length === 0 ? (
          <p className="empty-copy">
            No operations reports stored yet. Resume the clock with an active schedule; each
            completed operating day writes a report from real transactions and aircraft wear.
          </p>
        ) : (
          <div className="report-list">
            {reports.map((report) => (
              <article key={report.id} className="report-entry" aria-label={`Report ${report.id}`}>
                <header className="report-entry__header">
                  <div>
                    <p className="eyebrow">{report.reportType}</p>
                    <h3>{formatOperatingDate(report.simulatedTimeRange.startsAt.slice(0, 10))}</h3>
                    <p className="report-entry__id">{report.id}</p>
                  </div>
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={reviewingReportId === report.id}
                    onClick={() => void handleReviewReport(report.id)}
                  >
                    {reviewingReportId === report.id ? "Saving review…" : "Mark report reviewed"}
                  </button>
                </header>

                <div className="stat-strip stat-strip--compact">
                  <div className="stat">
                    <span className="strip-label">Flights operated</span>
                    <strong>{report.flightsOperated}</strong>
                  </div>
                  <div className="stat">
                    <span className="strip-label">Passengers</span>
                    <strong>{report.passengersCarried}</strong>
                  </div>
                  <div className="stat">
                    <span className="strip-label">Revenue</span>
                    <strong className="stat--positive">{formatMoney(report.revenue)}</strong>
                  </div>
                  <div className="stat">
                    <span className="strip-label">Costs</span>
                    <strong className="stat--negative">{formatMoney(report.costs)}</strong>
                  </div>
                  <div className="stat">
                    <span className="strip-label">Profit / loss</span>
                    <strong>{formatSignedMoney(report.profitLoss)}</strong>
                  </div>
                  <div className="stat">
                    <span className="strip-label">Reliability</span>
                    <strong>{formatPercent(report.reliability)}</strong>
                  </div>
                </div>

                <div className="report-entry__details">
                  <div>
                    <h4>Aircraft condition changes</h4>
                    {report.aircraftConditionChanges.length === 0 ? (
                      <p className="empty-copy">No condition changes recorded.</p>
                    ) : (
                      <ul className="plain-list">
                        {report.aircraftConditionChanges.map((change) => (
                          <li key={change.aircraftId}>
                            <span>{aircraftRegistration(save, change.aircraftId)}</span>
                            <span>
                              {change.conditionBefore} → {change.conditionAfter}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h4>Notable events</h4>
                    {report.warnings.length === 0 ? (
                      <p className="empty-copy">No warnings recorded.</p>
                    ) : (
                      <ul className="plain-list">
                        {report.warnings.map((warning, index) => (
                          <li key={`${report.id}-warning-${index}`}>{warning}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <p className="report-entry__created">
                  Generated {formatDate(report.createdAt)} ·{" "}
                  {formatDate(report.simulatedTimeRange.startsAt)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
