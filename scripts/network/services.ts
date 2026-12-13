// Groups edges into train services from the timetable.
//
// Two edges share a service when some weekday trip rides from one straight
// into the other at a station. For example, East-West Line trips ride
// Bedok > Tanah Merah > Simei, but no trip rides from Simei through Tanah
// Merah to Expo, so the CG branch is its own service and a ride from Simei
// to Expo changes at Tanah Merah.
//
// Each service is named after its line. A service whose stations mostly have
// the line's main code prefix (NS, EW, CC, BP, ...) gets the line's name
// alone, e.g. "EWL". Other services add a suffix from their own code prefix,
// e.g. "EWL-CG" for the CG branch and "SKLRT-E" for the Sengkang LRT east loop.
import type { LineId, Station } from '../../src/lib/types.ts';
import { lineOf } from '../stations.ts';
import { type LinePair, pairKey } from './lines.ts';
import type { Trip } from './timetable.ts';

/** The code prefix of each line's main service. LRT lines with two loops have none. */
const MAIN_PREFIX: Partial<Record<LineId, string>> = {
  NSL: 'NS',
  EWL: 'EW',
  NEL: 'NE',
  CCL: 'CC',
  DTL: 'DT',
  TEL: 'TE',
  BPLRT: 'BP',
};

/** Short suffixes for code prefixes of other services. */
const SUFFIX: Record<string, string> = { SE: 'E', SW: 'W', PE: 'E', PW: 'W' };

/** A small union-find (disjoint sets) over string keys. */
class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    let root = x;
    while (this.parent.has(root) && this.parent.get(root) !== root) root = this.parent.get(root)!;
    this.parent.set(x, root);
    return root;
  }
  union(x: string, y: string): void {
    const rx = this.find(x);
    const ry = this.find(y);
    if (rx !== ry) this.parent.set(ry, rx);
  }
}

/**
 * The service of every edge, keyed by pairKey. Pass weekday trips.
 *
 * The ride into a trip's last station counts here, unlike in feedEdges: its
 * minutes include the turnaround wait, but the train still rides through.
 * Without it, the 2-ride CG shuttle (Tanah Merah, Expo, Changi Airport)
 * would split in two. Rides that skip stops join nothing. An edge no trip rides (one that uses the
 * distance estimate) joins every edge of its line at both its stations.
 */
export function edgeServices(
  trips: readonly Trip[],
  pairs: readonly LinePair[],
  stations: readonly Station[],
): Map<string, string> {
  const keys = new Set(pairs.map((p) => pairKey(p.a, p.b, p.line)));
  const uf = new UnionFind();
  const ridden = new Set<string>();
  for (const trip of trips) {
    for (let i = 0; i + 1 < trip.stops.length; i++) {
      const k1 = pairKey(trip.stops[i].station, trip.stops[i + 1].station, trip.line);
      if (!keys.has(k1)) continue;
      ridden.add(k1);
      uf.find(k1);
      if (i + 2 < trip.stops.length) {
        const k2 = pairKey(trip.stops[i + 1].station, trip.stops[i + 2].station, trip.line);
        if (keys.has(k2)) uf.union(k1, k2);
      }
    }
  }
  for (const p of pairs) {
    const key = pairKey(p.a, p.b, p.line);
    if (ridden.has(key)) continue;
    for (const q of pairs) {
      if (q !== p && q.line === p.line && [q.a, q.b].some((s) => s === p.a || s === p.b)) {
        uf.union(key, pairKey(q.a, q.b, q.line));
      }
    }
  }

  // Name each group from its stations' code prefixes on its line.
  const codesOf = new Map(stations.map((s) => [s.id, s.codes]));
  const groups = new Map<string, LinePair[]>();
  for (const p of pairs) {
    const root = uf.find(pairKey(p.a, p.b, p.line));
    let list = groups.get(root);
    if (!list) groups.set(root, (list = []));
    list.push(p);
  }
  const out = new Map<string, string>();
  const used = new Map<string, string>();
  for (const [root, list] of groups) {
    const line = list[0].line;
    const counts = new Map<string, number>();
    for (const id of new Set(list.flatMap((p) => [p.a, p.b]))) {
      for (const code of codesOf.get(id) ?? []) {
        // Hub codes without a number (STC, PTC) belong to both loops, so they don't name one.
        if (lineOf(code) !== line || !/\d/.test(code)) continue;
        const prefix = code.replace(/\d+[A-Z]?$/, '');
        counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
      }
    }
    const prefix = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0][0];
    const name = prefix === MAIN_PREFIX[line] ? line : `${line}-${SUFFIX[prefix] ?? prefix}`;
    if (used.has(name)) throw new Error(`Two services would both be called ${name}. Add a name rule.`);
    used.set(name, root);
    for (const p of list) out.set(pairKey(p.a, p.b, p.line), name);
  }
  return out;
}
