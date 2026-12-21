import type { TailEmblemId } from "@airline-career-sim/shared";

/** Props for the standalone tail emblem mark. */
export interface TailEmblemProps {
  emblemId: TailEmblemId;
  size?: number;
  className?: string;
  /** Accessible title; omit for decorative marks. */
  title?: string;
}

/** Props for a tail emblem drawn inside another SVG. */
export interface TailEmblemGlyphProps {
  emblemId: TailEmblemId;
}

/**
 * Draws an original emblem mark inside an existing SVG coordinate system.
 *
 * @param props - Emblem ID to draw.
 * @returns SVG group using the current text color.
 */
export function TailEmblemGlyph({ emblemId }: TailEmblemGlyphProps) {
  switch (emblemId) {
    case "north-star":
      return (
        <g fill="currentColor">
          <path d="M16 2 18.6 13.4 30 16 18.6 18.6 16 30 13.4 18.6 2 16 13.4 13.4Z" />
          <circle cx="16" cy="16" r="2.2" fill="var(--emblem-cut, #10151A)" />
        </g>
      );
    case "cedar":
      return (
        <g fill="currentColor">
          <path d="M16 2 23 11h-4l5 7h-5l5 7H10l5-7H10l5-7h-4Z" />
          <rect x="14.5" y="24" width="3" height="6" rx="1" />
        </g>
      );
    case "current":
      return (
        <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3.2">
          <path d="M4 11c4-5 8-5 12 0s8 5 12 0" />
          <path d="M4 21c4-5 8-5 12 0s8 5 12 0" />
        </g>
      );
    case "ridge":
      return (
        <g fill="currentColor">
          <path d="M2 27 12 9l5 8 4-5 9 15Z" />
          <path d="M12 9 15.5 14.5 13 17 10 14Z" fill="var(--emblem-cut, #10151A)" />
        </g>
      );
    case "orbit":
      return (
        <g fill="none" stroke="currentColor">
          <circle cx="16" cy="16" r="7" strokeWidth="3" />
          <ellipse cx="16" cy="16" rx="14" ry="5" strokeWidth="2.4" transform="rotate(-28 16 16)" />
          <circle cx="26.5" cy="9.5" r="2.4" fill="currentColor" stroke="none" />
        </g>
      );
    case "beacon":
      return (
        <g fill="currentColor">
          <path d="M13 7h6l1.5 15h-9Z" />
          <rect x="10.5" y="24" width="11" height="3" rx="1" />
          <path d="M16 4 7 2v4Zm0 0 9-2v4Z" opacity="0.7" />
        </g>
      );
    case "kite":
      return (
        <g fill="currentColor">
          <path d="M16 2 28 13 16 30 4 13Z" />
          <path
            d="M16 2v28M4 13h24"
            fill="none"
            stroke="var(--emblem-cut, #10151A)"
            strokeWidth="1.8"
          />
        </g>
      );
    case "flint":
      return (
        <g fill="currentColor">
          <path d="M16 2 27 10l-4 16H9L5 10Z" />
          <path
            d="M16 2 20 12l7-2Zm0 0L12 12 5 10Zm4 10 3 14h-7Zm0 0-7 14H9Zm-11 0 3 14h4Z"
            fill="var(--emblem-cut, #10151A)"
            opacity="0.55"
          />
        </g>
      );
  }
}

/**
 * Renders an original airline tail emblem as a standalone SVG mark.
 *
 * @param props - Emblem ID, pixel size, optional class, and optional accessible title.
 * @returns SVG emblem.
 */
export function TailEmblem({ emblemId, size = 24, className, title }: TailEmblemProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <TailEmblemGlyph emblemId={emblemId} />
    </svg>
  );
}
