import type {
  AircraftInstance,
  AirportClass,
  SaveGame,
  SimulationPace
} from "@airline-career-sim/shared";

type TransactionCategory = SaveGame["financeState"]["transactionHistory"][number]["category"];
type AircraftMaintenanceStatus = AircraftInstance["maintenanceStatus"];

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
] as const;

const OBJECTIVE_TYPE_LABELS: Record<string, string> = {
  "main-story": "Main Story",
  career: "Career Objective",
  "private-contract": "Private Contract",
  certification: "Certification",
  finance: "Finance",
  maintenance: "Maintenance"
};

const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = {
  "passenger-revenue": "Passenger Revenue",
  "contract-payout": "Contract Payout",
  "aircraft-payment": "Aircraft Payment",
  maintenance: "Maintenance",
  fuel: "Fuel / Operating",
  staff: "Staff",
  facility: "Facility",
  penalty: "Penalty",
  other: "Other"
};

const AIRPORT_CLASS_LABELS: Record<AirportClass, string> = {
  airstrip: "Airstrip",
  community: "Community Airport",
  regional: "Regional Airport",
  commercial: "Commercial Airport",
  major: "Major Airport",
  "global-gateway": "Global Gateway"
};

const MAINTENANCE_STATUS_LABELS: Record<AircraftMaintenanceStatus, string> = {
  available: "Available",
  "inspection-due": "Inspection Due",
  "maintenance-due": "Maintenance Due",
  "in-maintenance": "In Maintenance",
  grounded: "Grounded"
};

const RUNWAY_CLASS_LABELS: Record<string, string> = {
  short: "Short",
  standard: "Standard",
  regional: "Regional",
  mainline: "Mainline",
  heavy: "Heavy"
};

/**
 * Formats a whole-dollar amount with thousands separators and a leading currency symbol.
 *
 * @param amount - Dollar amount to format.
 * @returns Formatted currency string, with a minus sign for negative values.
 */
export function formatMoney(amount: number): string {
  const rounded = Math.round(amount);
  const absolute = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${rounded < 0 ? "-" : ""}$${absolute}`;
}

/**
 * Formats an amount with an explicit plus sign for positive values.
 *
 * @param amount - Dollar amount to format.
 * @returns Signed currency string.
 */
export function formatSignedMoney(amount: number): string {
  const formatted = formatMoney(amount);
  return amount > 0 ? `+${formatted}` : formatted;
}

/**
 * Formats an ISO timestamp as a compact UTC game date and time.
 *
 * @param iso - ISO 8601 timestamp.
 * @returns Readable date/time such as "May 4, 2026 · 08:00 UTC".
 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const month = MONTH_NAMES[date.getUTCMonth()] ?? "";
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  const hours = date.getUTCHours().toString().padStart(2, "0");
  const minutes = date.getUTCMinutes().toString().padStart(2, "0");
  return `${month} ${day}, ${year} · ${hours}:${minutes} UTC`;
}

/**
 * Formats just the UTC calendar date of an ISO timestamp.
 *
 * @param iso - ISO 8601 timestamp.
 * @returns Date string such as "May 4, 2026".
 */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const month = MONTH_NAMES[date.getUTCMonth()] ?? "";
  return `${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

/**
 * Formats an operating date stored as YYYY-MM-DD.
 *
 * @param dateString - UTC calendar date.
 * @returns Readable date, or the input when it is not a valid date.
 */
export function formatOperatingDate(dateString: string): string {
  const parsed = new Date(`${dateString}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return formatDate(parsed.toISOString());
}

/**
 * Formats a 0-100 score as a whole percentage.
 *
 * @param value - Score value.
 * @returns Percentage text.
 */
export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

/**
 * Formats a simulation pace with its real-time cost per game day.
 *
 * @param pace - Save simulation pace.
 * @returns Display label and real minutes per game day.
 */
export function formatPaceDetails(pace: SimulationPace): string {
  return `${pace.displayName} · ${pace.realMinutesPerGameDay} real min / game day`;
}

/**
 * Formats a real-time countdown in hours, minutes, and seconds.
 *
 * @param milliseconds - Remaining duration in milliseconds.
 * @returns Compact "HH:MM:SS" or "MM:SS" countdown.
 */
export function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = minutes.toString().padStart(2, "0");
  const ss = seconds.toString().padStart(2, "0");
  return hours > 0 ? `${hours.toString().padStart(2, "0")}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Returns the player-facing label for an objective type.
 *
 * @param type - Objective type from the catalog, if present.
 * @returns Human-readable type label.
 */
export function formatObjectiveType(type: string | undefined): string {
  if (!type) return "Objective";
  return OBJECTIVE_TYPE_LABELS[type] ?? type;
}

/**
 * Returns the player-facing label for a cash transaction category.
 *
 * @param category - Transaction category.
 * @returns Human-readable category label.
 */
export function formatTransactionCategory(category: TransactionCategory): string {
  return TRANSACTION_CATEGORY_LABELS[category];
}

/**
 * Returns the player-facing label for a curated airport class.
 *
 * @param airportClass - Airport class, if curated.
 * @returns Human-readable class label.
 */
export function formatAirportClass(airportClass: AirportClass | undefined): string {
  return airportClass ? AIRPORT_CLASS_LABELS[airportClass] : "Unclassified";
}

/**
 * Returns the player-facing label for an aircraft maintenance status.
 *
 * @param status - Aircraft maintenance status.
 * @returns Human-readable status label.
 */
export function formatMaintenanceStatus(status: AircraftMaintenanceStatus): string {
  return MAINTENANCE_STATUS_LABELS[status];
}

/**
 * Returns the player-facing label for a runway class.
 *
 * @param runwayClass - Curated runway class string.
 * @returns Human-readable runway class label.
 */
export function formatRunwayClass(runwayClass: string): string {
  return RUNWAY_CLASS_LABELS[runwayClass] ?? runwayClass;
}
