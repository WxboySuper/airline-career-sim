/** Shared sizing props for inline interface icons. */
export interface IconProps {
  size?: number;
  className?: string;
}

/**
 * Renders a map icon for the Ops Map command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function MapIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" />
      <path d="M9 3v15M15 6v15" />
    </svg>
  );
}

/**
 * Renders a ledger icon for the Finance command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function FinanceIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h4" />
      <path d="M15 16h1" />
    </svg>
  );
}

/**
 * Renders a document icon for the Reports command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function ReportsIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h8l4 4v14H6Z" />
      <path d="M14 3v5h5M9 12h6M9 16h6" />
    </svg>
  );
}

/**
 * Renders a calendar icon for the Schedule command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function ScheduleIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="15" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4M7 14h4M13 14h4M7 17h7" />
    </svg>
  );
}

/**
 * Renders a top-down aircraft icon for the Aircraft command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function AircraftIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2c1.4 0 2.2 1.3 2.2 3v4.2l6.8 3.7v2.2l-6.8-1.8v3.8l2.2 1.7V21L12 19.8 7.6 21v-1.8l2.2-1.7v-3.8L3 15.3v-2.2l6.8-3.7V5c0-1.7.8-3 2.2-3Z" />
    </svg>
  );
}

/**
 * Renders an envelope icon for the Inbox command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function InboxIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

/**
 * Renders a linked-nodes icon for the Partner offer command.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function PartnerIcon({ size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="m8.3 11 7.4-4M8.3 13l7.4 4" />
    </svg>
  );
}

/**
 * Renders a play icon for the simulation resume button.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function PlayIcon({ size = 16, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M7 4.5v15l13-7.5Z" />
    </svg>
  );
}

/**
 * Renders a pause icon for the simulation pause button.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function PauseIcon({ size = 16, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

/**
 * Renders a close icon for dismissing drawers and notices.
 *
 * @param props - Pixel size and optional class name.
 * @returns SVG icon.
 */
export function CloseIcon({ size = 16, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}
