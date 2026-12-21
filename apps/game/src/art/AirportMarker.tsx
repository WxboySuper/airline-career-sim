import type { CSSProperties } from "react";

import type { AirlineLivery, AirportClass } from "@airline-career-sim/shared";

import { resolveLivery } from "../identity/livery";
import { describeAirportMarker, type AirportMarkerShape } from "../map/airportMarkers";

/** Props for an original SVG airport map marker. */
export interface AirportMarkerProps {
  airportClass?: AirportClass;
  unlocked: boolean;
  isHome: boolean;
  livery?: AirlineLivery;
  selected?: boolean;
  /** Optional pixel size override. */
  size?: number;
  className?: string;
}

const UNLOCKED_FILL = "#DDE6EC";
const UNLOCKED_STROKE = "#0D1216";
const LOCKED_FILL = "#1B232A";
const LOCKED_STROKE = "#7D8D99";

function MarkerShape({ shape }: { shape: AirportMarkerShape }) {
  switch (shape) {
    case "diamond":
      return <path d="M16 4 28 16 16 28 4 16Z" />;
    case "circle":
      return <circle cx="16" cy="16" r="10.5" />;
    case "hexagon":
      return <path d="M16 3.5 27 9.8v12.4L16 28.5 5 22.2V9.8Z" />;
    case "square":
      return <rect x="5.5" y="5.5" width="21" height="21" rx="4" />;
    case "ring":
      return (
        <>
          <circle cx="16" cy="16" r="11.5" fill="none" strokeWidth="3.6" />
          <circle cx="16" cy="16" r="4.2" stroke="none" />
        </>
      );
    case "gateway":
      return (
        <>
          <path d="M16 2.5 19.5 12.5 29.5 16 19.5 19.5 16 29.5 12.5 19.5 2.5 16 12.5 12.5Z" />
          <circle cx="16" cy="16" r="3.2" fill="var(--marker-cut, #0D1216)" stroke="none" />
        </>
      );
    case "marker":
      return <path d="M16 5.5 26.5 16 16 26.5 5.5 16Z" />;
  }
}

/**
 * Renders an original SVG marker for an airport, varying by class and lock/home state.
 *
 * @param props - Airport class, unlock state, home state, livery, selection, and size.
 * @returns SVG marker.
 */
export function AirportMarker({
  airportClass,
  unlocked,
  isHome,
  livery,
  selected = false,
  size,
  className
}: AirportMarkerProps) {
  const resolved = resolveLivery(livery);
  const descriptor = describeAirportMarker({ airportClass, unlocked, isHome });
  const pixelSize = size ?? descriptor.size;
  const isLocked = descriptor.tone === "locked";
  const fill = descriptor.tone === "home" ? resolved.color : isLocked ? LOCKED_FILL : UNLOCKED_FILL;
  const stroke =
    descriptor.tone === "home" ? resolved.ink : isLocked ? LOCKED_STROKE : UNLOCKED_STROKE;
  const strokeWidth = descriptor.tone === "home" ? 2.2 : isLocked ? 1.6 : 1.8;
  return (
    <svg
      className={className}
      width={pixelSize}
      height={pixelSize}
      viewBox="0 0 32 32"
      aria-hidden="true"
      style={{ "--marker-cut": fill } as CSSProperties}
    >
      {selected ? (
        <circle cx="16" cy="16" r="14.6" fill="none" stroke="#F3F7FA" strokeWidth="1.4" />
      ) : null}
      {descriptor.ringed ? (
        <circle
          cx="16"
          cy="16"
          r="13.2"
          fill="none"
          stroke={resolved.color}
          strokeWidth="1.8"
          opacity="0.9"
        />
      ) : null}
      <g
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeDasharray={descriptor.dashed ? "3 2.6" : undefined}
      >
        <MarkerShape shape={descriptor.shape} />
      </g>
      {isLocked ? (
        <rect x="13.6" y="13.6" width="4.8" height="4.8" rx="1" fill={LOCKED_STROKE} />
      ) : null}
    </svg>
  );
}
