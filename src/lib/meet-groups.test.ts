// The sample groups in tests/fixtures/groups.json, ranked on the real network.
//
// How the expected lists were derived: this file builds its own reference.
// It does not use network-graph.ts, graph.ts or meet.ts for that:
// - minutes: Floyd-Warshall over a platform graph built straight from
//   network.json (one node per station and service, rides both ways, 5 min
//   between 2 platforms of one station), then the quickest platform pair for
//   each station pair;
// - ranking: the rule as the spec words it, written out below.
// The fixture's lists are the output of this reference, so the first test
// guards the fixture, and the second checks rankMeetings against it.
//
// Hand check of group "lrt-west-east" from the leg minutes in network.json:
//   Farrer Park: Fernvale 8.8 (SKLRT) + 5 + 18.1 (NEL) = 31.9;
//                Clementi 17.8 (EWL) + 5 + 9.8 (NEL) = 32.6;
//                Bedok 17.2 (EWL) + 5 + 3.2 (DTL) + 5 + 1.8 (NEL) = 32.2.
//                Longest 32.6, gap 0.7.
//   Lorong Chuan: Fernvale 8.8 + 5 + 9.4 + 5 + 2.2 = 30.4; Clementi 5.4 + 5 + 20 = 30.4;
//                 Bedok 7.7 + 5 + 12.5 = 25.2. Longest 30.4 (the best), gap 5.2.
//   32.6 is within 3 min of 30.4, and 0.7 < 5.2, so Farrer Park comes first.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import groupsFile from '../../tests/fixtures/groups.json';
import { rankMeetings, type Rule } from './meet';
import { buildNetworkGraph, travelFrom } from './network-graph';
import type { NetworkFile } from './types';

const net = JSON.parse(readFileSync('public/data/network.json', 'utf8')) as NetworkFile;
const graph = buildNetworkGraph(net);

interface Group {
  name: string;
  starts: string[];
  expected: Record<Rule, string[]>;
}
const groups: Group[] = groupsFile.groups;

// ---- Reference minutes: Floyd-Warshall over platforms ----------------------
const platformIndex = new Map<string, number>();
const platformsOf = new Map<string, number[]>();
function platform(station: string, service: string): number {
  const key = `${station}#${service}`;
  let i = platformIndex.get(key);
  if (i === undefined) {
    i = platformIndex.size;
    platformIndex.set(key, i);
    platformsOf.set(station, [...(platformsOf.get(station) ?? []), i]);
  }
  return i;
}
for (const e of net.edges) {
  platform(e.a, e.service);
  platform(e.b, e.service);
}
const n = platformIndex.size;
const d = new Float64Array(n * n).fill(Infinity);
for (let i = 0; i < n; i++) d[i * n + i] = 0;
for (const e of net.edges) {
  const i = platform(e.a, e.service);
  const j = platform(e.b, e.service);
  d[i * n + j] = Math.min(d[i * n + j], e.minutes);
  d[j * n + i] = Math.min(d[j * n + i], e.minutes);
}
for (const ps of platformsOf.values()) {
  for (const i of ps) for (const j of ps) if (i !== j) d[i * n + j] = Math.min(d[i * n + j], net.transferMinutes);
}
for (let k = 0; k < n; k++) {
  for (let i = 0; i < n; i++) {
    const dik = d[i * n + k];
    if (dik === Infinity) continue;
    for (let j = 0; j < n; j++) {
      const via = dik + d[k * n + j];
      if (via < d[i * n + j]) d[i * n + j] = via;
    }
  }
}
const tenth = (x: number) => Math.round(x * 10) / 10;
function refMinutes(from: string, to: string): number {
  if (from === to) return 0;
  let best = Infinity;
  for (const i of platformsOf.get(from)!) for (const j of platformsOf.get(to)!) best = Math.min(best, d[i * n + j]);
  return tenth(best);
}
const allStations = [...platformsOf.keys()];

// ---- Reference ranking, as the spec words it -------------------------------
interface Row {
  id: string;
  longest: number;
  total: number;
  gap: number;
}
function refTop3(starts: string[], rule: Rule): string[] {
  let left: Row[] = allStations.map((id) => {
    const m = starts.map((s) => refMinutes(s, id));
    const longest = Math.max(...m);
    return { id, longest, total: tenth(m.reduce((a, b) => a + b, 0)), gap: tenth(longest - Math.min(...m)) };
  });
  const top: string[] = [];
  while (top.length < 3) {
    let pool = left;
    let order: (x: Row, y: Row) => number;
    if (rule === 'sum') {
      // Smallest total; ties: shorter longest trip, smaller gap, id.
      order = (x, y) => x.total - y.total || x.longest - y.longest || x.gap - y.gap || x.id.localeCompare(y.id);
    } else {
      // Close calls (longest within 3 min of the best) go to the smallest gap;
      // ties: shorter longest trip, smaller total, id.
      const best = Math.min(...left.map((r) => r.longest));
      pool = left.filter((r) => r.longest <= tenth(best + 3));
      order = (x, y) => x.gap - y.gap || x.longest - y.longest || x.total - y.total || x.id.localeCompare(y.id);
    }
    const pick = [...pool].sort(order)[0];
    top.push(pick.id);
    left = left.filter((r) => r !== pick);
  }
  return top;
}

describe('sample groups on the real network', () => {
  it('has 4 groups of 2, 3, 4 and 6 friends', () => {
    expect(groups.map((g) => g.starts.length)).toEqual([2, 3, 4, 6]);
  });

  it('reference minutes match travelFrom for every start in the groups', () => {
    for (const start of new Set(groups.flatMap((g) => g.starts))) {
      const t = travelFrom(graph, start);
      for (const id of allStations) expect(t.minutes.get(id), `${start} -> ${id}`).toBe(refMinutes(start, id));
    }
  });

  for (const group of groups) {
    for (const rule of ['max', 'sum'] as const) {
      it(`${group.name} (${rule}): the fixture's top 3 match the reference`, () => {
        expect(refTop3(group.starts, rule)).toEqual(group.expected[rule]);
      });

      it(`${group.name} (${rule}): rankMeetings gives the expected top 3`, () => {
        const minutes = group.starts.map((s) => travelFrom(graph, s).minutes);
        const top = rankMeetings(minutes, { rule, limit: 3 });
        expect(top.map((m) => m.station)).toEqual(group.expected[rule]);
      });
    }
  }

  it('switching to total travel and back restores the order', () => {
    const minutes = groups[1].starts.map((s) => travelFrom(graph, s).minutes);
    const before = rankMeetings(minutes).map((m) => m.station);
    rankMeetings(minutes, { rule: 'sum' });
    expect(rankMeetings(minutes).map((m) => m.station)).toEqual(before);
  });
});
