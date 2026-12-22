import type { AirlineLivery } from "@airline-career-sim/shared";

import { resolveLivery } from "../identity/livery";

type TopEngineLayout = "nose-prop" | "wing-2" | "wing-4" | "rear-2" | "none";

/** Shape parameters for the top-down aircraft drawing. */
export interface AircraftTopSpec {
  noseY: number;
  tailY: number;
  bodyWidth: number;
  tailWidth: number;
  canopyY: number;
  canopyLength: number;
  wingY: number;
  wingSpan: number;
  wingChord: number;
  wingTipChord: number;
  wingSweep: number;
  winglets: boolean;
  strut: boolean;
  tailplaneY: number;
  tailSpan: number;
  tailChord: number;
  tailSweep: number;
  engines: TopEngineLayout;
}

/** Complete original art specification for one aircraft type. */
export interface AircraftArtSpec {
  aircraftTypeId: string;
  label: string;
  top: AircraftTopSpec;
}

const defineSpec = (
  aircraftTypeId: string,
  label: string,
  top: AircraftTopSpec
): AircraftArtSpec => ({ aircraftTypeId, label, top });

/**
 * Original top-down specs keyed by game-data aircraft type ID.
 * Every type in game-data has its own airframe proportions and feature set.
 */
export const AIRCRAFT_ART_SPECS: Readonly<Record<string, AircraftArtSpec>> = {
  "aircraft-type:aster-a8-courier": defineSpec(
    "aircraft-type:aster-a8-courier",
    "Aster A-8 Courier",
    {
      noseY: 12,
      tailY: 106,
      bodyWidth: 10,
      tailWidth: 4.5,
      canopyY: 28,
      canopyLength: 14,
      wingY: 44,
      wingSpan: 96,
      wingChord: 15,
      wingTipChord: 13,
      wingSweep: 0,
      winglets: false,
      strut: true,
      tailplaneY: 100,
      tailSpan: 38,
      tailChord: 8,
      tailSweep: 1,
      engines: "nose-prop"
    }
  ),
  "aircraft-type:kestrel-k10-trail": defineSpec(
    "aircraft-type:kestrel-k10-trail",
    "Kestrel K-10 Trail",
    {
      noseY: 10,
      tailY: 108,
      bodyWidth: 11,
      tailWidth: 4,
      canopyY: 27,
      canopyLength: 13,
      wingY: 41,
      wingSpan: 104,
      wingChord: 16,
      wingTipChord: 15,
      wingSweep: -1,
      winglets: false,
      strut: true,
      tailplaneY: 101,
      tailSpan: 32,
      tailChord: 9,
      tailSweep: 0,
      engines: "nose-prop"
    }
  ),
  "aircraft-type:aster-a19-commuter": defineSpec(
    "aircraft-type:aster-a19-commuter",
    "Aster A-19 Commuter",
    {
      noseY: 13,
      tailY: 105,
      bodyWidth: 10,
      tailWidth: 4.5,
      canopyY: 29,
      canopyLength: 13,
      wingY: 56,
      wingSpan: 92,
      wingChord: 13,
      wingTipChord: 8,
      wingSweep: 2,
      winglets: false,
      strut: false,
      tailplaneY: 99,
      tailSpan: 36,
      tailChord: 8,
      tailSweep: 2,
      engines: "wing-2"
    }
  ),
  "aircraft-type:kestrel-k19-harbor": defineSpec(
    "aircraft-type:kestrel-k19-harbor",
    "Kestrel K-19 Harbor",
    {
      noseY: 11,
      tailY: 107,
      bodyWidth: 11.5,
      tailWidth: 5,
      canopyY: 29,
      canopyLength: 13,
      wingY: 48,
      wingSpan: 98,
      wingChord: 15,
      wingTipChord: 12,
      wingSweep: 0,
      winglets: false,
      strut: false,
      tailplaneY: 100,
      tailSpan: 40,
      tailChord: 9,
      tailSweep: 1,
      engines: "wing-2"
    }
  ),
  "aircraft-type:kestrel-k32-range": defineSpec(
    "aircraft-type:kestrel-k32-range",
    "Kestrel K-32 Range",
    {
      noseY: 11,
      tailY: 108,
      bodyWidth: 11,
      tailWidth: 4.5,
      canopyY: 30,
      canopyLength: 13,
      wingY: 50,
      wingSpan: 106,
      wingChord: 15,
      wingTipChord: 9,
      wingSweep: 2,
      winglets: true,
      strut: false,
      tailplaneY: 101,
      tailSpan: 44,
      tailChord: 9,
      tailSweep: 2,
      engines: "wing-2"
    }
  ),
  "aircraft-type:vela-v34-nova": defineSpec("aircraft-type:vela-v34-nova", "Vela V-34 Nova", {
    noseY: 9,
    tailY: 106,
    bodyWidth: 9.5,
    tailWidth: 4,
    canopyY: 27,
    canopyLength: 15,
    wingY: 56,
    wingSpan: 100,
    wingChord: 12,
    wingTipChord: 7,
    wingSweep: 6,
    winglets: true,
    strut: false,
    tailplaneY: 102,
    tailSpan: 34,
    tailChord: 7,
    tailSweep: 3,
    engines: "wing-2"
  }),
  "aircraft-type:kestrel-k52-mesa": defineSpec(
    "aircraft-type:kestrel-k52-mesa",
    "Kestrel K-52 Mesa",
    {
      noseY: 12,
      tailY: 109,
      bodyWidth: 12.5,
      tailWidth: 5,
      canopyY: 31,
      canopyLength: 13,
      wingY: 50,
      wingSpan: 108,
      wingChord: 17,
      wingTipChord: 12,
      wingSweep: 1,
      winglets: false,
      strut: false,
      tailplaneY: 101,
      tailSpan: 42,
      tailChord: 10,
      tailSweep: 2,
      engines: "wing-4"
    }
  ),
  "aircraft-type:hawthorne-h56-connector": defineSpec(
    "aircraft-type:hawthorne-h56-connector",
    "Hawthorne H-56 Connector",
    {
      noseY: 8,
      tailY: 108,
      bodyWidth: 10.5,
      tailWidth: 4.5,
      canopyY: 27,
      canopyLength: 15,
      wingY: 55,
      wingSpan: 104,
      wingChord: 13,
      wingTipChord: 7,
      wingSweep: 4,
      winglets: true,
      strut: false,
      tailplaneY: 102,
      tailSpan: 40,
      tailChord: 8,
      tailSweep: 3,
      engines: "wing-2"
    }
  ),
  "aircraft-type:aster-aj44-swift": defineSpec(
    "aircraft-type:aster-aj44-swift",
    "Aster AJ-44 Swift",
    {
      noseY: 9,
      tailY: 105,
      bodyWidth: 8.5,
      tailWidth: 3.8,
      canopyY: 27,
      canopyLength: 14,
      wingY: 54,
      wingSpan: 92,
      wingChord: 12,
      wingTipChord: 6,
      wingSweep: 10,
      winglets: false,
      strut: false,
      tailplaneY: 101,
      tailSpan: 34,
      tailChord: 7,
      tailSweep: 4,
      engines: "rear-2"
    }
  ),
  "aircraft-type:hawthorne-hj48-link": defineSpec(
    "aircraft-type:hawthorne-hj48-link",
    "Hawthorne HJ-48 Link",
    {
      noseY: 8,
      tailY: 106,
      bodyWidth: 9,
      tailWidth: 4,
      canopyY: 26,
      canopyLength: 15,
      wingY: 54,
      wingSpan: 98,
      wingChord: 13,
      wingTipChord: 7,
      wingSweep: 8,
      winglets: true,
      strut: false,
      tailplaneY: 101,
      tailSpan: 38,
      tailChord: 8,
      tailSweep: 3,
      engines: "wing-2"
    }
  ),
  "aircraft-type:hawthorne-hj72-bridge": defineSpec(
    "aircraft-type:hawthorne-hj72-bridge",
    "Hawthorne HJ-72 Bridge",
    {
      noseY: 7,
      tailY: 110,
      bodyWidth: 10.5,
      tailWidth: 4.5,
      canopyY: 27,
      canopyLength: 16,
      wingY: 56,
      wingSpan: 108,
      wingChord: 15,
      wingTipChord: 8,
      wingSweep: 10,
      winglets: true,
      strut: false,
      tailplaneY: 103,
      tailSpan: 42,
      tailChord: 9,
      tailSweep: 4,
      engines: "wing-2"
    }
  ),
  "aircraft-type:vela-vj86-arc": defineSpec("aircraft-type:vela-vj86-arc", "Vela VJ-86 Arc", {
    noseY: 6,
    tailY: 110,
    bodyWidth: 11,
    tailWidth: 4.5,
    canopyY: 27,
    canopyLength: 17,
    wingY: 58,
    wingSpan: 112,
    wingChord: 14,
    wingTipChord: 6,
    wingSweep: 14,
    winglets: true,
    strut: false,
    tailplaneY: 103,
    tailSpan: 38,
    tailChord: 8,
    tailSweep: 5,
    engines: "wing-2"
  })
};

const FALLBACK_SPEC: AircraftArtSpec = defineSpec(
  "aircraft-type:unknown",
  "Unknown aircraft",
  AIRCRAFT_ART_SPECS["aircraft-type:aster-a8-courier"]?.top ?? {
    noseY: 12,
    tailY: 106,
    bodyWidth: 10,
    tailWidth: 4.5,
    canopyY: 28,
    canopyLength: 14,
    wingY: 44,
    wingSpan: 96,
    wingChord: 15,
    wingTipChord: 13,
    wingSweep: 0,
    winglets: false,
    strut: true,
    tailplaneY: 100,
    tailSpan: 38,
    tailChord: 8,
    tailSweep: 1,
    engines: "nose-prop"
  }
);

/** Fallback drawing spec used only for unknown aircraft type IDs. */
export const FALLBACK_AIRCRAFT_ART_SPEC: AircraftArtSpec = FALLBACK_SPEC;

/**
 * Returns the drawing spec for an aircraft type ID, falling back to the light utility airframe.
 *
 * @param aircraftTypeId - Aircraft type identifier from game-data or a save.
 * @returns Original art spec for the type.
 */
export function getAircraftArtSpec(aircraftTypeId: string): AircraftArtSpec {
  return AIRCRAFT_ART_SPECS[aircraftTypeId] ?? FALLBACK_SPEC;
}

/** Props for the tinted aircraft SVG art. */
export interface AircraftArtProps {
  aircraftTypeId: string;
  livery?: AirlineLivery;
  className?: string;
  title?: string;
}

const BODY_FILL = "#C9D2DA";
const BODY_SHADE = "#8D9AA5";
const DARK_DETAIL = "#27333C";
const CANOPY_FILL = "#16232E";
const WING_FILL = "#B6C1CA";

const mirroredX = (center: number, offset: number, sign: 1 | -1): number => center + offset * sign;

interface TopWingProps {
  spec: AircraftTopSpec;
  liveryColor: string;
}

function TopWing({ spec, liveryColor }: TopWingProps) {
  const center = 60;
  const halfSpan = spec.wingSpan / 2;
  const rootLead = spec.wingY - spec.wingChord / 2;
  const rootTrail = spec.wingY + spec.wingChord / 2;
  const tipLead = spec.wingY - spec.wingTipChord / 2 - spec.wingSweep;
  const tipTrail = spec.wingY + spec.wingTipChord / 2 - spec.wingSweep;

  return (
    <g>
      {([-1, 1] as const).map((sign) => {
        const tipX = mirroredX(center, halfSpan, sign);
        const wingletX = mirroredX(center, halfSpan + (spec.winglets ? 2.2 : 0), sign);
        return (
          <g key={sign}>
            <polygon
              points={`${center},${rootLead} ${tipX},${tipLead} ${tipX},${tipTrail} ${center},${rootTrail}`}
              fill={WING_FILL}
              stroke={DARK_DETAIL}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {spec.winglets ? (
              <line
                x1={tipX}
                y1={tipLead}
                x2={wingletX}
                y2={tipLead - 3.5}
                stroke={liveryColor}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            ) : null}
            <line
              x1={center + halfSpan * 0.45 * sign}
              y1={rootLead + 2}
              x2={center + halfSpan * 0.9 * sign}
              y2={tipLead + 2.5}
              stroke={liveryColor}
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.9"
            />
            {spec.strut ? (
              <line
                x1={center + spec.bodyWidth * 0.45 * sign}
                y1={spec.wingY + 9}
                x2={center + halfSpan * 0.62 * sign}
                y2={spec.wingY + 1}
                stroke={BODY_SHADE}
                strokeWidth="1.5"
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

function TopNacelle({
  x,
  y,
  liveryColor,
  length = 13
}: {
  x: number;
  y: number;
  liveryColor: string;
  length?: number;
}) {
  return (
    <g>
      <rect
        x={x - 3.1}
        y={y - length / 2}
        width="6.2"
        height={length}
        rx="3"
        fill={liveryColor}
        stroke={DARK_DETAIL}
        strokeWidth="1"
      />
      <line
        x1={x - 5.5}
        y1={y - length / 2 + 1}
        x2={x + 5.5}
        y2={y - length / 2 + 1}
        stroke={DARK_DETAIL}
        strokeWidth="1.3"
      />
    </g>
  );
}

function TopEngines({ spec, liveryColor }: { spec: AircraftTopSpec; liveryColor: string }) {
  const center = 60;
  if (spec.engines === "nose-prop") {
    return (
      <g>
        <line
          x1={center - 17}
          y1={spec.noseY + 1}
          x2={center + 17}
          y2={spec.noseY + 1}
          stroke={DARK_DETAIL}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle
          cx={center}
          cy={spec.noseY + 1}
          r="2.4"
          fill={liveryColor}
          stroke={DARK_DETAIL}
          strokeWidth="0.8"
        />
      </g>
    );
  }
  if (spec.engines === "wing-2" || spec.engines === "wing-4") {
    const offsets =
      spec.engines === "wing-4"
        ? [-spec.wingSpan * 0.34, -spec.wingSpan * 0.16, spec.wingSpan * 0.16, spec.wingSpan * 0.34]
        : [-spec.wingSpan * 0.25, spec.wingSpan * 0.25];
    return (
      <g>
        {offsets.map((offset) => (
          <TopNacelle
            key={offset}
            x={center + offset}
            y={spec.wingY - 1}
            liveryColor={liveryColor}
            length={spec.wingChord * 0.95}
          />
        ))}
      </g>
    );
  }
  if (spec.engines === "rear-2") {
    return (
      <g>
        {([-1, 1] as const).map((sign) => (
          <TopNacelle
            key={sign}
            x={center + sign * (spec.bodyWidth / 2 + 4.2)}
            y={spec.tailY - 25}
            liveryColor={liveryColor}
            length={20}
          />
        ))}
      </g>
    );
  }
  return null;
}

function TopDownDrawing({ spec, liveryColor }: { spec: AircraftTopSpec; liveryColor: string }) {
  const center = 60;
  const halfBody = spec.bodyWidth / 2;
  const tailHalf = spec.tailWidth / 2;
  const bodyPath = [
    `M ${center} ${spec.noseY}`,
    `C ${center + halfBody * 0.62} ${spec.noseY + 4}, ${center + halfBody} ${spec.noseY + 9}, ${center + halfBody} ${spec.noseY + 17}`,
    `L ${center + halfBody * 0.9} ${spec.tailY - 15}`,
    `L ${center + tailHalf} ${spec.tailY}`,
    `L ${center - tailHalf} ${spec.tailY}`,
    `L ${center - halfBody * 0.9} ${spec.tailY - 15}`,
    `L ${center - halfBody} ${spec.noseY + 17}`,
    `C ${center - halfBody} ${spec.noseY + 9}, ${center - halfBody * 0.62} ${spec.noseY + 4}, ${center} ${spec.noseY}`,
    "Z"
  ].join(" ");
  const tailRootLead = spec.tailplaneY - spec.tailChord / 2;
  const tailRootTrail = spec.tailplaneY + spec.tailChord / 2;

  return (
    <g>
      {([-1, 1] as const).map((sign) => (
        <polygon
          key={sign}
          points={`${center},${tailRootLead} ${center + sign * (spec.tailSpan / 2)},${tailRootLead - spec.tailSweep} ${center + sign * (spec.tailSpan / 2)},${tailRootTrail - spec.tailSweep} ${center},${tailRootTrail}`}
          fill={WING_FILL}
          stroke={DARK_DETAIL}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      ))}
      <TopWing spec={spec} liveryColor={liveryColor} />
      <TopEngines spec={spec} liveryColor={liveryColor} />
      <path
        d={bodyPath}
        fill={BODY_FILL}
        stroke={DARK_DETAIL}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d={`M ${center + halfBody * 0.72} ${spec.noseY + 17} L ${center + halfBody * 0.6} ${spec.tailY - 16} L ${center} ${spec.tailY - 8} L ${center - halfBody * 0.6} ${spec.tailY - 16} L ${center - halfBody * 0.72} ${spec.noseY + 17} Z`}
        fill={liveryColor}
        opacity="0.92"
      />
      <path
        d={`M ${center} ${spec.canopyY} C ${center + 4.2} ${spec.canopyY + 3}, ${center + 3.6} ${spec.canopyY + spec.canopyLength - 3}, ${center} ${spec.canopyY + spec.canopyLength} C ${center - 3.6} ${spec.canopyY + spec.canopyLength - 3}, ${center - 4.2} ${spec.canopyY + 3}, ${center} ${spec.canopyY} Z`}
        fill={CANOPY_FILL}
      />
      {([-1, 1] as const).map((sign) => (
        <line
          key={sign}
          x1={center + sign * (tailHalf + 2)}
          y1={spec.tailplaneY - 2}
          x2={center + sign * (tailHalf + 2)}
          y2={spec.tailplaneY - 9}
          stroke={liveryColor}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ))}
    </g>
  );
}
/**
 * Renders an original top-down aircraft drawing tinted with the airline livery.
 *
 * @param props - Aircraft type, livery, optional class, and optional title.
 * @returns SVG aircraft art.
 */
export function AircraftArt({ aircraftTypeId, livery, className, title }: AircraftArtProps) {
  const resolved = resolveLivery(livery);
  const spec = getAircraftArtSpec(aircraftTypeId);
  return (
    <svg
      className={className}
      viewBox="0 0 120 120"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <TopDownDrawing spec={spec.top} liveryColor={resolved.color} />
    </svg>
  );
}
