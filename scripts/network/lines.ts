// The order of stations along each line, as runs of station codes.
//
// A run is a list of codes in riding order. Each pair of neighbours in a run
// is one edge of the network. Simple lines get one run, built from the code
// numbers of the open stations (NS1, NS2, NS3, NS4, NS5, NS7, ...), so codes
// that do not exist or are not open (NS6, CC18, TE10, TE21) are skipped.
// Branches and loops are hand-written below. The timetable check in
// timetable.ts compares every pair of stops in the GTFS feed with these runs.
import type { LineId, Station } from '../../src/lib/types.ts';
import { lineOf, sortCodes } from '../stations.ts';

/** Prefixes whose stations lie in code order along one track. */
const SIMPLE_PREFIXES: { prefix: string; line: LineId }[] = [
  { prefix: 'NS', line: 'NSL' },
  { prefix: 'EW', line: 'EWL' },
  { prefix: 'NE', line: 'NEL' },
  { prefix: 'CC', line: 'CCL' },
  { prefix: 'DT', line: 'DTL' },
  { prefix: 'TE', line: 'TEL' },
];

/**
 * Branches and loops, written by hand. Checked against the stop order of
 * the GTFS feed valid 2025-01-01 to 2026-12-31.
 */
export const HAND_RUNS: { line: LineId; codes: string[]; note: string }[] = [
  {
    line: 'EWL',
    codes: ['EW4', 'CG1', 'CG2'],
    note: 'CG branch: Tanah Merah, Expo, Changi Airport',
  },
  {
    line: 'CCL',
    codes: ['CC4', 'CE1', 'CE2', 'CC32'],
    note:
      'CE branch: Promenade, Bayfront, Marina Bay, and on to Prince Edward Road. ' +
      'Since Circle Line stage 6 opened, trains run HarbourFront, Keppel, Cantonment, ' +
      'Prince Edward Road, Marina Bay, Bayfront, Promenade, so the line is a loop through Promenade. ' +
      'The feed codes Marina Bay as CC33 and Bayfront as CC34.',
  },
  {
    line: 'BPLRT',
    codes: ['BP1', 'BP2', 'BP3', 'BP4', 'BP5', 'BP6', 'BP7', 'BP8', 'BP9', 'BP10', 'BP11', 'BP12', 'BP13', 'BP6'],
    note: 'Bukit Panjang LRT: trunk from Choa Chu Kang to Bukit Panjang, then a loop BP6 to BP13 and back to BP6',
  },
  {
    line: 'SKLRT',
    codes: ['STC', 'SE1', 'SE2', 'SE3', 'SE4', 'SE5', 'STC'],
    note: 'Sengkang LRT east loop',
  },
  {
    line: 'SKLRT',
    codes: ['STC', 'SW1', 'SW2', 'SW3', 'SW4', 'SW5', 'SW6', 'SW7', 'SW8', 'STC'],
    note: 'Sengkang LRT west loop',
  },
  {
    line: 'PGLRT',
    codes: ['PTC', 'PE1', 'PE2', 'PE3', 'PE4', 'PE5', 'PE6', 'PE7', 'PTC'],
    note: 'Punggol LRT east loop',
  },
  {
    line: 'PGLRT',
    codes: ['PTC', 'PW1', 'PW2', 'PW3', 'PW4', 'PW5', 'PW6', 'PW7', 'PTC'],
    note: 'Punggol LRT west loop',
  },
];

/** Prefixes covered only by HAND_RUNS. Every station code must fall under a simple prefix or a hand run. */
const HAND_PREFIXES = new Set(['CG', 'CE', 'BP', 'SE', 'SW', 'STC', 'PE', 'PW', 'PTC']);

export interface Run {
  line: LineId;
  /** Station ids in riding order. */
  stations: string[];
}

/** One edge before minutes and shapes: two neighbouring station ids on a line. */
export interface LinePair {
  a: string;
  b: string;
  line: LineId;
}

function prefixOf(code: string): string {
  return code.replace(/\d+[A-Z]?$/, '');
}

/** Station id for every station code, e.g. "NS24" gives "dhoby-ghaut". */
export function stationByCode(stations: readonly Station[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of stations) for (const code of s.codes) map.set(code, s.id);
  return map;
}

/** Every line's runs of station ids: simple lines from code order, the rest from HAND_RUNS. */
export function lineRuns(stations: readonly Station[]): Run[] {
  const byCode = stationByCode(stations);
  const runs: Run[] = [];
  for (const { prefix, line } of SIMPLE_PREFIXES) {
    const codes = sortCodes([...byCode.keys()].filter((c) => prefixOf(c) === prefix));
    runs.push({ line, stations: codes.map((c) => byCode.get(c)!) });
  }
  for (const hand of HAND_RUNS) {
    const ids = hand.codes.map((code) => {
      const id = byCode.get(code);
      if (!id) throw new Error(`Hand-written run "${hand.note}" uses ${code}, which is not an open station`);
      if (lineOf(code) !== hand.line) throw new Error(`${code} is not on ${hand.line}`);
      return id;
    });
    runs.push({ line: hand.line, stations: ids });
  }

  // Every code must be in a run, so no station is left without edges.
  const known = new Set([...SIMPLE_PREFIXES.map((p) => p.prefix), ...HAND_PREFIXES]);
  const inHandRuns = new Set(HAND_RUNS.flatMap((h) => h.codes));
  for (const code of byCode.keys()) {
    const prefix = prefixOf(code);
    if (!known.has(prefix)) throw new Error(`No line order for code ${code}`);
    if (HAND_PREFIXES.has(prefix) && !inHandRuns.has(code)) throw new Error(`${code} is missing from HAND_RUNS`);
  }
  return runs;
}

/** Key for a pair on a line, the same whichever way round: "EWL:expo|tanah-merah". */
export function pairKey(a: string, b: string, line: string): string {
  return a < b ? `${line}:${a}|${b}` : `${line}:${b}|${a}`;
}

/** The neighbouring pairs of all runs, each pair once. */
export function linePairs(runs: readonly Run[]): LinePair[] {
  const seen = new Set<string>();
  const pairs: LinePair[] = [];
  for (const run of runs) {
    for (let i = 0; i + 1 < run.stations.length; i++) {
      const a = run.stations[i];
      const b = run.stations[i + 1];
      if (a === b) throw new Error(`Run on ${run.line} repeats ${a}`);
      const key = pairKey(a, b, run.line);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ a, b, line: run.line });
    }
  }
  return pairs;
}
