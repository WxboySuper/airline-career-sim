import { useId } from "react";

import type { AirlineLivery } from "@airline-career-sim/shared";

import { resolveLivery } from "../identity/livery";
import { TailEmblemGlyph } from "./TailEmblem";

type TopEngineLayout = "nose-prop" | "wing-2" | "wing-4" | "rear-2" | "none";
type SideEngineLayout = "nose-prop" | "wing-turboprop" | "rear-jet" | "underwing-jet" | "none";
type WingMount = "high" | "low";
type TailMount = "conventional" | "t" | "cruciform";
type GearLayout = "tricycle" | "taildragger" | "retracted";
type NoseStyle = "round" | "sloped" | "blunt";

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

/** Shape parameters for the side-profile aircraft drawing. */
export interface AircraftSideSpec {
  noseX: number;
  tailX: number;
  bodyY: number;
  bodyHeight: number;
  noseStyle: NoseStyle;
  noseDrop: number;
  tailRise: number;
  tailMount: TailMount;
  tailFinHeight: number;
  tailFinSweep: number;
  wingMount: WingMount;
  wingX: number;
  wingChord: number;
  wingTipWinglet: boolean;
  engine: SideEngineLayout;
  gear: GearLayout;
  windowCount: number;
  nacelleLength: number;
}

/** Complete original art specification for one aircraft type. */
export interface AircraftArtSpec {
  aircraftTypeId: string;
  label: string;
  top: AircraftTopSpec;
  side: AircraftSideSpec;
}

const defineSpec = (
  aircraftTypeId: string,
  label: string,
  top: AircraftTopSpec,
  side: AircraftSideSpec
): AircraftArtSpec => ({ aircraftTypeId, label, top, side });

/**
 * Original top-down and side-profile specs keyed by game-data aircraft type ID.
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
    },
    {
      noseX: 226,
      tailX: 26,
      bodyY: 48,
      bodyHeight: 28,
      noseStyle: "blunt",
      noseDrop: 4,
      tailRise: 2,
      tailMount: "conventional",
      tailFinHeight: 26,
      tailFinSweep: 7,
      wingMount: "high",
      wingX: 124,
      wingChord: 52,
      wingTipWinglet: false,
      engine: "nose-prop",
      gear: "tricycle",
      windowCount: 5,
      nacelleLength: 0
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
    },
    {
      noseX: 222,
      tailX: 22,
      bodyY: 50,
      bodyHeight: 31,
      noseStyle: "round",
      noseDrop: 7,
      tailRise: 5,
      tailMount: "conventional",
      tailFinHeight: 29,
      tailFinSweep: 9,
      wingMount: "high",
      wingX: 120,
      wingChord: 58,
      wingTipWinglet: false,
      engine: "nose-prop",
      gear: "taildragger",
      windowCount: 6,
      nacelleLength: 0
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
    },
    {
      noseX: 228,
      tailX: 25,
      bodyY: 48,
      bodyHeight: 27,
      noseStyle: "sloped",
      noseDrop: 3,
      tailRise: 3,
      tailMount: "conventional",
      tailFinHeight: 28,
      tailFinSweep: 9,
      wingMount: "low",
      wingX: 126,
      wingChord: 48,
      wingTipWinglet: false,
      engine: "wing-turboprop",
      gear: "retracted",
      windowCount: 9,
      nacelleLength: 34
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
    },
    {
      noseX: 225,
      tailX: 23,
      bodyY: 49,
      bodyHeight: 31,
      noseStyle: "blunt",
      noseDrop: 5,
      tailRise: 3,
      tailMount: "conventional",
      tailFinHeight: 30,
      tailFinSweep: 8,
      wingMount: "high",
      wingX: 124,
      wingChord: 56,
      wingTipWinglet: false,
      engine: "wing-turboprop",
      gear: "tricycle",
      windowCount: 8,
      nacelleLength: 38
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
    },
    {
      noseX: 230,
      tailX: 22,
      bodyY: 47,
      bodyHeight: 27,
      noseStyle: "sloped",
      noseDrop: 2,
      tailRise: 3,
      tailMount: "t",
      tailFinHeight: 34,
      tailFinSweep: 11,
      wingMount: "high",
      wingX: 125,
      wingChord: 50,
      wingTipWinglet: true,
      engine: "wing-turboprop",
      gear: "retracted",
      windowCount: 10,
      nacelleLength: 40
    }
  ),
  "aircraft-type:vela-v34-nova": defineSpec(
    "aircraft-type:vela-v34-nova",
    "Vela V-34 Nova",
    {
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
    },
    {
      noseX: 232,
      tailX: 20,
      bodyY: 47,
      bodyHeight: 25,
      noseStyle: "round",
      noseDrop: 1,
      tailRise: 2,
      tailMount: "t",
      tailFinHeight: 33,
      tailFinSweep: 13,
      wingMount: "low",
      wingX: 128,
      wingChord: 46,
      wingTipWinglet: true,
      engine: "wing-turboprop",
      gear: "retracted",
      windowCount: 11,
      nacelleLength: 38
    }
  ),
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
    },
    {
      noseX: 228,
      tailX: 22,
      bodyY: 48,
      bodyHeight: 32,
      noseStyle: "blunt",
      noseDrop: 4,
      tailRise: 4,
      tailMount: "conventional",
      tailFinHeight: 31,
      tailFinSweep: 9,
      wingMount: "high",
      wingX: 124,
      wingChord: 58,
      wingTipWinglet: false,
      engine: "wing-turboprop",
      gear: "tricycle",
      windowCount: 12,
      nacelleLength: 40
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
    },
    {
      noseX: 234,
      tailX: 18,
      bodyY: 47,
      bodyHeight: 27,
      noseStyle: "sloped",
      noseDrop: 1,
      tailRise: 3,
      tailMount: "t",
      tailFinHeight: 35,
      tailFinSweep: 14,
      wingMount: "low",
      wingX: 127,
      wingChord: 48,
      wingTipWinglet: true,
      engine: "wing-turboprop",
      gear: "retracted",
      windowCount: 13,
      nacelleLength: 42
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
    },
    {
      noseX: 234,
      tailX: 22,
      bodyY: 46,
      bodyHeight: 24,
      noseStyle: "round",
      noseDrop: 0,
      tailRise: 2,
      tailMount: "t",
      tailFinHeight: 32,
      tailFinSweep: 13,
      wingMount: "low",
      wingX: 128,
      wingChord: 44,
      wingTipWinglet: false,
      engine: "rear-jet",
      gear: "retracted",
      windowCount: 10,
      nacelleLength: 34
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
    },
    {
      noseX: 235,
      tailX: 19,
      bodyY: 46,
      bodyHeight: 25,
      noseStyle: "sloped",
      noseDrop: 0,
      tailRise: 2,
      tailMount: "conventional",
      tailFinHeight: 30,
      tailFinSweep: 12,
      wingMount: "low",
      wingX: 129,
      wingChord: 46,
      wingTipWinglet: true,
      engine: "underwing-jet",
      gear: "retracted",
      windowCount: 12,
      nacelleLength: 36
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
    },
    {
      noseX: 236,
      tailX: 15,
      bodyY: 46,
      bodyHeight: 27,
      noseStyle: "sloped",
      noseDrop: 0,
      tailRise: 3,
      tailMount: "t",
      tailFinHeight: 36,
      tailFinSweep: 15,
      wingMount: "low",
      wingX: 129,
      wingChord: 50,
      wingTipWinglet: true,
      engine: "underwing-jet",
      gear: "retracted",
      windowCount: 15,
      nacelleLength: 40
    }
  ),
  "aircraft-type:vela-vj86-arc": defineSpec(
    "aircraft-type:vela-vj86-arc",
    "Vela VJ-86 Arc",
    {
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
    },
    {
      noseX: 238,
      tailX: 12,
      bodyY: 46,
      bodyHeight: 26,
      noseStyle: "round",
      noseDrop: 0,
      tailRise: 4,
      tailMount: "t",
      tailFinHeight: 38,
      tailFinSweep: 17,
      wingMount: "low",
      wingX: 130,
      wingChord: 52,
      wingTipWinglet: true,
      engine: "underwing-jet",
      gear: "retracted",
      windowCount: 17,
      nacelleLength: 42
    }
  )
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
  },
  {
    noseX: 226,
    tailX: 26,
    bodyY: 48,
    bodyHeight: 28,
    noseStyle: "blunt",
    noseDrop: 4,
    tailRise: 2,
    tailMount: "conventional",
    tailFinHeight: 26,
    tailFinSweep: 7,
    wingMount: "high",
    wingX: 124,
    wingChord: 52,
    wingTipWinglet: false,
    engine: "nose-prop",
    gear: "tricycle",
    windowCount: 5,
    nacelleLength: 0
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
  variant: "top" | "side";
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

interface SideFuselageInput {
  spec: AircraftSideSpec;
}

function buildSideFuselagePath({ spec }: SideFuselageInput): string {
  const top = spec.bodyY - spec.bodyHeight / 2;
  const bottom = spec.bodyY + spec.bodyHeight / 2;
  const noseY = spec.bodyY + spec.noseDrop;
  const tailY = spec.bodyY - spec.tailRise;
  if (spec.noseStyle === "blunt") {
    return `M ${spec.tailX} ${tailY} L ${spec.noseX - 26} ${top} Q ${spec.noseX - 8} ${top}, ${spec.noseX} ${noseY} Q ${spec.noseX - 8} ${bottom}, ${spec.noseX - 28} ${bottom} L ${spec.tailX} ${tailY + 4} Z`;
  }
  if (spec.noseStyle === "round") {
    return `M ${spec.tailX} ${tailY} L ${spec.noseX - 38} ${top} C ${spec.noseX - 14} ${top}, ${spec.noseX} ${top + 4}, ${spec.noseX} ${noseY} C ${spec.noseX} ${bottom - 4}, ${spec.noseX - 18} ${bottom}, ${spec.noseX - 42} ${bottom} L ${spec.tailX} ${tailY + 4} Z`;
  }
  return `M ${spec.tailX} ${tailY} L ${spec.noseX - 50} ${top} C ${spec.noseX - 28} ${top}, ${spec.noseX - 14} ${top + 2}, ${spec.noseX - 6} ${noseY} C ${spec.noseX - 12} ${bottom - 2}, ${spec.noseX - 30} ${bottom}, ${spec.noseX - 54} ${bottom} L ${spec.tailX} ${tailY + 4} Z`;
}

function SideTail({
  spec,
  livery,
  emblemId
}: {
  spec: AircraftSideSpec;
  livery: ReturnType<typeof resolveLivery>;
  emblemId: AirlineLivery["emblemId"];
}) {
  const top = spec.bodyY - spec.bodyHeight / 2;
  const finTop = top - spec.tailFinHeight;
  const finBase = spec.tailX + 10;
  const finFront = finBase + 32;
  // The fuselage top rises from the tail to the cabin, so each fin root follows that line.
  const tailY = spec.bodyY - spec.tailRise;
  const noseInset = spec.noseStyle === "blunt" ? 26 : spec.noseStyle === "round" ? 38 : 50;
  const rootY = (x: number) =>
    tailY + ((top - tailY) * (x - spec.tailX)) / (spec.noseX - noseInset - spec.tailX) + 1.5;
  const finPath = `M ${finBase} ${rootY(finBase)} L ${finBase + spec.tailFinSweep} ${finTop} L ${finFront + spec.tailFinSweep} ${finTop} L ${finFront} ${rootY(finFront)} Z`;
  const tailplaneY = spec.tailMount === "t" ? finTop + 3 : spec.bodyY - spec.tailRise - 1;
  const emblemSize = Math.min(20, Math.max(14, spec.tailFinHeight * 0.52));
  const emblemX = finBase + spec.tailFinSweep + (finFront - finBase - emblemSize) / 2 + 2;
  const emblemY = finTop + (spec.tailFinHeight - emblemSize) / 2 + 1;
  return (
    <g>
      <path
        d={finPath}
        fill={livery.color}
        stroke={DARK_DETAIL}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points={`${finBase + 2},${tailplaneY} ${finFront + 8},${tailplaneY} ${finFront + 14},${tailplaneY + 3} ${finBase + 8},${tailplaneY + 4}`}
        fill={spec.tailMount === "t" ? livery.color : WING_FILL}
        stroke={DARK_DETAIL}
        strokeWidth="1"
      />
      <svg
        x={emblemX}
        y={emblemY}
        width={emblemSize}
        height={emblemSize}
        viewBox="0 0 32 32"
        style={{ color: livery.ink }}
      >
        <TailEmblemGlyph emblemId={emblemId} />
      </svg>
    </g>
  );
}

function SideGear({ spec }: { spec: AircraftSideSpec }) {
  const bottom = spec.bodyY + spec.bodyHeight / 2;
  if (spec.gear === "retracted") return null;
  if (spec.gear === "taildragger") {
    const mainX = spec.wingX - 6;
    const tailWheelX = spec.tailX + 8;
    return (
      <g stroke={DARK_DETAIL} strokeWidth="2" strokeLinecap="round">
        <line x1={mainX} y1={bottom - 2} x2={mainX - 2} y2="83" />
        <circle cx={mainX - 3} cy="85" r="5" fill={DARK_DETAIL} stroke="none" />
        <line x1={tailWheelX} y1={bottom - 1} x2={tailWheelX} y2="83" />
        <circle cx={tailWheelX} cy="85" r="3" fill={DARK_DETAIL} stroke="none" />
      </g>
    );
  }
  const noseGearX = spec.noseX - 32;
  const mainGearX = spec.wingX - 10;
  return (
    <g stroke={DARK_DETAIL} strokeWidth="2.2" strokeLinecap="round">
      <line x1={noseGearX} y1={bottom - 2} x2={noseGearX} y2="83" />
      <circle cx={noseGearX} cy="85" r="4.2" fill={DARK_DETAIL} stroke="none" />
      <line x1={mainGearX} y1={bottom - 2} x2={mainGearX - 2} y2="83" />
      <circle cx={mainGearX - 3} cy="85" r="5.4" fill={DARK_DETAIL} stroke="none" />
    </g>
  );
}

function SideWing({ spec, liveryColor }: { spec: AircraftSideSpec; liveryColor: string }) {
  const top = spec.bodyY - spec.bodyHeight / 2;
  const bottom = spec.bodyY + spec.bodyHeight / 2;
  const wingX = spec.wingX;
  const chord = spec.wingChord;
  if (spec.wingMount === "high") {
    return (
      <g>
        <path
          d={`M ${wingX - chord / 2} ${top + 2} L ${wingX + chord / 2 - 10} ${top + 2} L ${wingX + chord / 2 - 20} ${top - 4} L ${wingX - chord / 2 + 10} ${top - 4} Z`}
          fill={WING_FILL}
          stroke={DARK_DETAIL}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <line
          x1={wingX - chord / 2 + 10}
          y1={top - 3}
          x2={wingX - chord / 2 + 10}
          y2={top - 10}
          stroke={liveryColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>
    );
  }
  return (
    <g>
      <path
        d={`M ${wingX - chord / 2} ${bottom - 1} L ${wingX + chord / 2} ${bottom - 1} L ${wingX + chord / 2 - 14} ${bottom + 6} L ${wingX - chord / 2 + 8} ${bottom + 6} Z`}
        fill={WING_FILL}
        stroke={DARK_DETAIL}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {spec.wingTipWinglet ? (
        <line
          x1={wingX - chord / 2 + 9}
          y1={bottom + 5}
          x2={wingX - chord / 2 + 6}
          y2={bottom - 4}
          stroke={liveryColor}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      ) : null}
    </g>
  );
}

function SideEngines({ spec, liveryColor }: { spec: AircraftSideSpec; liveryColor: string }) {
  const top = spec.bodyY - spec.bodyHeight / 2;
  const bottom = spec.bodyY + spec.bodyHeight / 2;
  if (spec.engine === "nose-prop") {
    return (
      <g>
        <line
          x1={spec.noseX + 2}
          y1={spec.bodyY - 21}
          x2={spec.noseX + 2}
          y2={spec.bodyY + 21}
          stroke={DARK_DETAIL}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle
          cx={spec.noseX + 2}
          cy={spec.bodyY}
          r="3.2"
          fill={liveryColor}
          stroke={DARK_DETAIL}
          strokeWidth="1"
        />
      </g>
    );
  }
  if (spec.engine === "wing-turboprop") {
    const nacelleX = spec.wingX - spec.nacelleLength / 2;
    const nacelleY = spec.wingMount === "high" ? top - 1 : bottom - 2;
    return (
      <g>
        <rect
          x={nacelleX}
          y={nacelleY}
          width={spec.nacelleLength}
          height="12"
          rx="5"
          fill={liveryColor}
          stroke={DARK_DETAIL}
          strokeWidth="1.2"
        />
        <line
          x1={nacelleX + spec.nacelleLength + 2}
          y1={nacelleY - 6}
          x2={nacelleX + spec.nacelleLength + 2}
          y2={nacelleY + 18}
          stroke={DARK_DETAIL}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (spec.engine === "rear-jet") {
    return (
      <g>
        <rect
          x={spec.tailX + 42}
          y={spec.bodyY - 9}
          width={spec.nacelleLength}
          height="14"
          rx="7"
          fill={BODY_FILL}
          stroke={DARK_DETAIL}
          strokeWidth="1.2"
        />
        <rect
          x={spec.tailX + 42 + spec.nacelleLength - 12}
          y={spec.bodyY - 7.5}
          width="7"
          height="11"
          rx="2"
          fill={liveryColor}
        />
      </g>
    );
  }
  if (spec.engine === "underwing-jet") {
    const nacelleX = spec.wingX - 12;
    return (
      <g>
        <rect
          x={nacelleX}
          y={bottom + 7}
          width={spec.nacelleLength}
          height="13"
          rx="6.5"
          fill={BODY_FILL}
          stroke={DARK_DETAIL}
          strokeWidth="1.2"
        />
        <rect
          x={nacelleX + 3}
          y={bottom + 8.5}
          width={spec.nacelleLength * 0.4}
          height="4"
          rx="2"
          fill={liveryColor}
        />
        <line
          x1={nacelleX + 4}
          y1={bottom + 7}
          x2={nacelleX + 12}
          y2={bottom + 1}
          stroke={DARK_DETAIL}
          strokeWidth="1.4"
        />
      </g>
    );
  }
  return null;
}

function SideProfileDrawing({
  spec,
  livery,
  emblemId
}: {
  spec: AircraftSideSpec;
  livery: ReturnType<typeof resolveLivery>;
  emblemId: AirlineLivery["emblemId"];
}) {
  const clipId = useId().replace(/:/g, "");
  const top = spec.bodyY - spec.bodyHeight / 2;
  const bottom = spec.bodyY + spec.bodyHeight / 2;
  const fuselagePath = buildSideFuselagePath({ spec });
  const windowCount = Math.max(1, spec.windowCount);
  const windowStart = spec.noseX - 58;
  const windowEnd = spec.tailX + 54;
  const windowGap = windowCount > 1 ? (windowStart - windowEnd) / (windowCount - 1) : 0;
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <path d={fuselagePath} />
        </clipPath>
      </defs>
      <line x1="8" y1="86" x2="232" y2="86" stroke="#3B464F" strokeWidth="1" opacity="0.6" />
      <SideGear spec={spec} />
      <SideTail spec={spec} livery={livery} emblemId={emblemId} />
      <SideWing spec={spec} liveryColor={livery.color} />
      <path
        d={fuselagePath}
        fill={BODY_FILL}
        stroke={DARK_DETAIL}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <g clipPath={`url(#${clipId})`}>
        <rect
          x={spec.tailX - 4}
          y={bottom - 10}
          width={spec.noseX - spec.tailX + 8}
          height="6"
          fill={livery.color}
        />
        <rect
          x={spec.tailX - 4}
          y={bottom - 16}
          width={spec.noseX - spec.tailX + 8}
          height="1.8"
          fill={DARK_DETAIL}
          opacity="0.35"
        />
        {Array.from({ length: windowCount }, (_, index) => {
          const x = windowStart - index * windowGap;
          return (
            <rect
              key={index}
              x={x}
              y={spec.bodyY - 4}
              width="4.2"
              height="5.4"
              rx="1.2"
              fill={CANOPY_FILL}
            />
          );
        })}
        <path
          d={`M ${spec.noseX - 26} ${top + 1} L ${spec.noseX - 8} ${spec.bodyY - spec.noseDrop - 1} L ${spec.noseX - 20} ${top + 9} Z`}
          fill={CANOPY_FILL}
          opacity="0.92"
        />
      </g>
      <SideEngines spec={spec} liveryColor={livery.color} />
    </g>
  );
}

/**
 * Renders an original top-down or side-profile aircraft drawing tinted with the airline livery.
 *
 * @param props - Aircraft type, view variant, livery, optional class, and optional title.
 * @returns SVG aircraft art.
 */
export function AircraftArt({
  aircraftTypeId,
  variant,
  livery,
  className,
  title
}: AircraftArtProps) {
  const resolved = resolveLivery(livery);
  const spec = getAircraftArtSpec(aircraftTypeId);
  const isTop = variant === "top";
  return (
    <svg
      className={className}
      viewBox={isTop ? "0 0 120 120" : "0 0 240 96"}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      {isTop ? (
        <TopDownDrawing spec={spec.top} liveryColor={resolved.color} />
      ) : (
        <SideProfileDrawing spec={spec.side} livery={resolved} emblemId={resolved.emblemId} />
      )}
    </svg>
  );
}
