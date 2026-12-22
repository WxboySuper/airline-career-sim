import type { AirportId } from "@airline-career-sim/shared";

/** The fields a starting airport is searched and listed by. */
export interface StarterAirportOption {
  id: AirportId;
  icao: string;
  iata?: string;
  name: string;
  city: string;
  state?: string;
}

/** Result of a search: the rows to draw and how many airports matched in total. */
export interface StarterAirportSearchResult<T extends StarterAirportOption> {
  /** Rows to draw, at most `limit`. */
  shown: T[];
  /** Every airport that matches, not just the rows shown. */
  total: number;
  /** The page size the rows were cut to. */
  limit: number;
}

/** Most starting airports drawn at once. The rest are reached by searching. */
export const STARTER_AIRPORT_PAGE_SIZE = 40;

/** Lower is a closer match. A term that matches no field is not a match at all. */
const RANK_CODE_EXACT = 0;
const RANK_CODE_PREFIX = 1;
const RANK_CITY_PREFIX = 2;
const RANK_OTHER_TEXT = 3;

/** Lowercases text and collapses runs of whitespace, so queries match regardless of case or spacing. */
const normalize = (text: string): string => text.toLowerCase().trim().replace(/\s+/g, " ");

/**
 * Ranks one search term against one airport.
 *
 * @param term - A normalized word from the query.
 * @param airport - Airport to test.
 * @returns The rank for the closest field that matches, or undefined when no field matches.
 */
function rankTerm(term: string, airport: StarterAirportOption): number | undefined {
  const codes = [airport.icao, airport.iata ?? ""].map(normalize);
  if (codes.includes(term)) return RANK_CODE_EXACT;
  if (codes.some((code) => code.startsWith(term))) return RANK_CODE_PREFIX;
  if (normalize(airport.city).startsWith(term)) return RANK_CITY_PREFIX;
  const otherText = [airport.name, airport.city, airport.state ?? ""].map(normalize);
  return otherText.some((text) => text.includes(term)) ? RANK_OTHER_TEXT : undefined;
}

/**
 * Scores an airport against every word of the query.
 *
 * @param terms - Normalized query words.
 * @param airport - Airport to score.
 * @returns The sum of the word ranks, or undefined when any word does not match.
 */
function scoreAirport(terms: string[], airport: StarterAirportOption): number | undefined {
  let score = 0;
  for (const term of terms) {
    const rank = rankTerm(term, airport);
    if (rank === undefined) return undefined;
    score += rank;
  }
  return score;
}

/**
 * Searches starting airports by code, city, airport name or state, and cuts the result to one page.
 *
 * Every word of the query must match some field, so "waterloo iowa" finds one airport. Closer matches
 * come first (code, then city, then other text). Ties keep the original list order. When the selected
 * airport matches but falls past the page, it is kept on the first row so the choice stays visible.
 *
 * @param airports - Airports to search, in the order they should appear when ranks tie.
 * @param query - What the player typed. Blank returns the first page in list order.
 * @param options - `limit` for the page size and `selectedId` for the airport to keep visible.
 * @returns The rows to draw, the total match count, and the page size.
 */
export function searchStarterAirports<T extends StarterAirportOption>(
  airports: readonly T[],
  query: string,
  options: { limit?: number; selectedId?: AirportId } = {}
): StarterAirportSearchResult<T> {
  const limit = options.limit ?? STARTER_AIRPORT_PAGE_SIZE;
  const terms = normalize(query).split(" ").filter(Boolean);
  const matches = airports.flatMap((airport) => {
    const score = terms.length === 0 ? 0 : scoreAirport(terms, airport);
    return score === undefined ? [] : [{ airport, score }];
  });
  matches.sort((a, b) => a.score - b.score);
  let shown = matches.slice(0, limit).map((match) => match.airport);
  const selected = matches.find((match) => match.airport.id === options.selectedId);
  if (selected && !shown.some((airport) => airport.id === selected.airport.id)) {
    shown = [selected.airport, ...shown.slice(0, Math.max(0, limit - 1))];
  }
  return { shown, total: matches.length, limit };
}
