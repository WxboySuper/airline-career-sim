import { isFeatureUnlocked } from "@airline-career-sim/game-core";
import type { SaveGame } from "@airline-career-sim/shared";

import {
  formatDate,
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

/**
 * Operations reports workspace built from persisted daily reports.
 *
 * @param props - Current save and store API.
 * @returns Reports panel.
 */
export function ReportsPanel({ save, store }: WorkspacePanelProps) {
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
  const aircraftRegistration = (aircraftId: string): string => {
    const aircraft = save.aircraft.find((candidate) => candidate.id === aircraftId);
    return aircraft?.registration ?? aircraftId;
  };

  return (
    <section className="workspace-panel" aria-label="Operations reports">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Operations workspace</p>
          <h2>Daily Operations Reports</h2>
        </div>
        <span className="status-label">{reports.length} stored</span>
      </div>

      {reports.length === 0 ? (
        <p className="empty-copy">
          No operations reports stored yet. Resume the clock with an active schedule; each completed
          operating day writes a report from real transactions and aircraft wear.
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
                  onClick={() => void store.reviewReport(report.id)}
                >
                  Mark report reviewed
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
                          <span>{aircraftRegistration(change.aircraftId)}</span>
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
  );
}
