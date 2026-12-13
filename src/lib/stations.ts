// Station search for the picker, and the loader for public/data/stations.json.
// searchStations is pure: pass the list in, so tests need no fetch.
import type { LineId, Station, StationsFile } from './types';

/** The most suggestions searchStations returns by default. */
export const MAX_SUGGESTIONS = 8;

/** Lower case, with spaces and punctuation removed: "One-North" -> "onenorth", "NS 17" -> "ns17". */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// How well a station matches. Lower is better.
const EXACT = 0; // the whole code or the whole name
const NAME_START = 1; // the start of the name
const CODE_START = 2; // the start of a code
const WORD_START = 3; // the start of a later word in the name

/**
 * Stations whose name or code matches the query, best first.
 * Case, spaces and punctuation are ignored. The query must match the start of
 * the name, of a later word in the name, or of a code: "payoh" finds Toa Payoh,
 * and "NS17" and "ns 17" find Bishan. An exact code or name comes first, then
 * name starts, then code starts, then later words.
 */
export function searchStations(
  query: string,
  stations: readonly Station[],
  limit = MAX_SUGGESTIONS,
): Station[] {
  const q = normalize(query);
  if (!q) return [];
  const hits: { station: Station; rank: number; key: string }[] = [];
  for (const station of stations) {
    const hit = bestMatch(q, station);
    if (hit) hits.push({ station, ...hit });
  }
  hits.sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key, 'en', { numeric: true }));
  return hits.slice(0, limit).map((h) => h.station);
}

function bestMatch(q: string, station: Station): { rank: number; key: string } | null {
  const name = normalize(station.name);
  let best: { rank: number; key: string } | null = null;
  const consider = (rank: number, key: string) => {
    if (!best || rank < best.rank) best = { rank, key };
  };
  for (const code of station.codes) {
    const c = normalize(code);
    if (c === q) consider(EXACT, code);
    else if (c.startsWith(q)) consider(CODE_START, code);
  }
  if (name === q) consider(EXACT, station.name);
  else if (name.startsWith(q)) consider(NAME_START, station.name);
  else {
    // Later words: "Toa Payoh" -> "payoh". The rest of the name may follow, so
    // "mo kio" finds Ang Mo Kio.
    const words = station.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (let i = 1; i < words.length; i++) {
      if (words.slice(i).join('').startsWith(q)) {
        consider(WORD_START, station.name);
        break;
      }
    }
  }
  return best;
}

/** The line a station code belongs to: "NS17" -> NSL, "CE1" -> CCL, "STC" -> SKLRT. */
export function lineOfCode(code: string): LineId | null {
  const prefix = code.toUpperCase().replace(/\d+$/, '');
  return CODE_LINES[prefix] ?? null;
}

const CODE_LINES: Record<string, LineId> = {
  NS: 'NSL',
  EW: 'EWL',
  CG: 'EWL',
  NE: 'NEL',
  CC: 'CCL',
  CE: 'CCL',
  DT: 'DTL',
  TE: 'TEL',
  BP: 'BPLRT',
  SE: 'SKLRT',
  SW: 'SKLRT',
  STC: 'SKLRT',
  PE: 'PGLRT',
  PW: 'PGLRT',
  PTC: 'PGLRT',
};

let loading: Promise<Station[]> | null = null;

/** Fetch public/data/stations.json once. Later calls share the same result. */
export function loadStations(): Promise<Station[]> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/stations.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`Could not load the station list (HTTP ${res.status})`);
      return res.json() as Promise<StationsFile>;
    })
    .then((file) => file.stations)
    .catch((err: unknown) => {
      loading = null; // let a later call try again
      throw err;
    });
  return loading;
}
