import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { graphFromEdges } from './graph';
import { meetingOf, orderMeetings, rankMeetings, rankStations, routeFor, shapeIndex, type Rule } from './meet';
import { buildNetworkGraph, travelFrom } from './network-graph';
import { SAMPLE_GRAPH } from './sample';
import { LINES, type NetworkEdge, type NetworkFile, type StationsFile } from './types';

describe('rankStations', () => {
  it('picks Ang Mo Kio for Woodlands and Novena on the NS sample', () => {
    const ranks = rankStations(SAMPLE_GRAPH, ['woodlands', 'novena']);
    expect(ranks[0]).toEqual({ station: 'ang-mo-kio', minutes: [15, 10], longest: 15 });
  });

  it('orders every station by its longest trip, shortest first', () => {
    const ranks = rankStations(SAMPLE_GRAPH, ['woodlands', 'novena']);
    expect(ranks.map((r) => [r.station, r.longest])).toEqual([
      ['ang-mo-kio', 15],
      ['bishan', 18],
      ['yishun', 18],
      ['toa-payoh', 22],
      ['novena', 25],
      ['woodlands', 25],
    ]);
  });

  it('keeps minutes in the same order as the starts', () => {
    const [best] = rankStations(SAMPLE_GRAPH, ['novena', 'woodlands']);
    expect(best).toEqual({ station: 'ang-mo-kio', minutes: [10, 15], longest: 15 });
  });

  it('ranks only the candidates when they are given', () => {
    const ranks = rankStations(SAMPLE_GRAPH, ['woodlands', 'novena'], ['novena', 'toa-payoh']);
    expect(ranks.map((r) => r.station)).toEqual(['toa-payoh', 'novena']);
  });

  it('meets at the shared station when both friends start at the same place', () => {
    expect(rankStations(SAMPLE_GRAPH, ['bishan', 'bishan'])[0]).toEqual({
      station: 'bishan',
      minutes: [0, 0],
      longest: 0,
    });
  });

  it('leaves out stations that a start cannot reach', () => {
    const g = graphFromEdges([
      { a: 'a', b: 'b', minutes: 2 },
      { a: 'b', b: 'c', minutes: 2 },
      { a: 'x', b: 'y', minutes: 1 },
    ]);
    expect(rankStations(g, ['a', 'c']).map((r) => r.station)).toEqual(['b', 'a', 'c']);
  });

  it('returns nothing when there are no starts', () => {
    expect(rankStations(SAMPLE_GRAPH, [])).toEqual([]);
  });
});

describe('orderMeetings and rankMeetings: the close-call rule', () => {
  // Hand-made minutes for 2 or 3 friends. No network needed.
  const order = (rows: [string, number[]][], rule: Rule = 'max') =>
    orderMeetings(rows.map(([id, m]) => meetingOf(id, m)), rule).map((m) => m.station);

  it('scores longest, total and arrival gap', () => {
    expect(meetingOf('x', [23, 25, 24])).toEqual({ station: 'x', minutes: [23, 25, 24], longest: 25, total: 72, gap: 2 });
  });

  it('within 3 min on the longest trip, the smaller arrival gap comes first', () => {
    // a: 10 and 22, longest 22, gap 12. b: 24 and 23, longest 24, gap 1.
    expect(order([['a', [10, 22]], ['b', [24, 23]]])).toEqual(['b', 'a']);
  });

  it('exactly 3 min apart still counts as a close call', () => {
    expect(order([['a', [10, 20]], ['b', [23, 22]]])).toEqual(['b', 'a']);
  });

  it('beyond 3 min, the shorter longest trip comes first, even with a bigger gap', () => {
    expect(order([['a', [10, 20]], ['b', [23.1, 23.1]]])).toEqual(['a', 'b']);
  });

  it('plain minimax would call 23-25 and 10-25 equal; the gap breaks the tie', () => {
    expect(order([['wide', [10, 25]], ['close', [23, 25]]])).toEqual(['close', 'wide']);
  });

  it('places one station at a time: the next place is judged against the stations left', () => {
    // a has the best longest (20) but a big gap. b (22, gap 0) wins #1.
    // Then a (20) is the best left, and c (24) is beyond 3 min of it.
    expect(order([['a', [5, 20]], ['b', [22, 22]], ['c', [24, 24]]])).toEqual(['b', 'a', 'c']);
  });

  it('equal gaps go to the shorter longest trip, then the smaller total, then the id', () => {
    expect(order([['a', [20, 22]], ['b', [19, 21]]])).toEqual(['b', 'a']);
    expect(order([['a', [20, 22, 22]], ['b', [20, 21, 22]]])).toEqual(['b', 'a']);
    expect(order([['b', [20, 22]], ['a', [20, 22]]])).toEqual(['a', 'b']);
  });

  it('total travel ranks by the total, then the longest trip, then the gap', () => {
    const rows: [string, number[]][] = [['a', [5, 30]], ['b', [16, 16]], ['c', [17, 18]], ['d', [10, 25]]];
    // Totals: a 35, b 32, c 35, d 35. Longest: a 30, c 18, d 25.
    expect(order(rows, 'sum')).toEqual(['b', 'c', 'd', 'a']);
    expect(order(rows, 'max')).toEqual(['b', 'c', 'd', 'a']);
  });

  it('switching to total travel and back restores the order', () => {
    const minutes = [
      new Map([['p', 10], ['q', 2], ['r', 12]]),
      new Map([['p', 11], ['q', 20], ['r', 12]]),
    ];
    const max = rankMeetings(minutes).map((m) => m.station);
    expect(max).toEqual(['r', 'p', 'q']);
    expect(rankMeetings(minutes, { rule: 'sum' }).map((m) => m.station)).toEqual(['p', 'q', 'r']);
    expect(rankMeetings(minutes).map((m) => m.station)).toEqual(max);
  });

  it('copes with float sums of 0.1-min values', () => {
    // 0.1 + 0.2 is not exactly 0.3 in floats; the totals must still tie.
    expect(order([['b', [0.1, 0.2]], ['a', [0.3, 0]]], 'sum')).toEqual(['b', 'a']);
  });

  it('keeps the first `limit` and leaves out stations a friend cannot reach', () => {
    const minutes = [
      new Map([['p', 1], ['q', 2], ['r', 3], ['s', 4]]),
      new Map([['p', 1], ['q', 2], ['r', 3]]),
    ];
    expect(rankMeetings(minutes, { limit: 2 }).map((m) => m.station)).toEqual(['p', 'q']);
    expect(rankMeetings(minutes).map((m) => m.station)).toEqual(['p', 'q', 'r']);
    expect(rankMeetings([])).toEqual([]);
  });

  it('rankStations takes the rule as an option on a plain graph', () => {
    const ranks = rankStations(SAMPLE_GRAPH, ['woodlands', 'novena'], undefined, { rule: 'max' });
    expect(ranks[0]).toEqual({ station: 'ang-mo-kio', minutes: [15, 10], longest: 15, total: 25, gap: 5 });
    const sum = rankStations(SAMPLE_GRAPH, ['woodlands', 'novena'], undefined, { rule: 'sum' });
    expect(sum.every((r) => r.total === 25)).toBe(true);
  });
});

describe('routeFor', () => {
  // The small two-line network from network-graph.test.ts, with shapes.
  //   a --2-- b --3-- c --4-- d   (NSL)
  //           x --1-- c --2-- y   (EWL)
  const edges = [
    { a: 'a', b: 'b', line: 'NSL', service: 'NSL', minutes: 2, shape: [[0, 0], [0, 1], [0, 2]] },
    { a: 'c', b: 'b', line: 'NSL', service: 'NSL', minutes: 3, shape: [[0, 4], [0, 3], [0, 2]] },
    { a: 'c', b: 'd', line: 'NSL', service: 'NSL', minutes: 4, shape: [[0, 4], [0, 5]] },
    { a: 'x', b: 'c', line: 'EWL', service: 'EWL', minutes: 1, shape: [[1, 4], [0, 4]] },
    { a: 'c', b: 'y', line: 'EWL', service: 'EWL', minutes: 2, shape: [[0, 4], [-1, 4]] },
  ] satisfies (Pick<NetworkEdge, 'a' | 'b' | 'line' | 'service' | 'minutes'> & { shape: [number, number][] })[];
  const graph = buildNetworkGraph({ transferMinutes: 5, edges });
  const shapes = shapeIndex(edges);

  it('gives each leg its line colour, stops and the track in travel direction', () => {
    expect(routeFor(travelFrom(graph, 'a'), 'y', shapes)).toEqual({
      from: 'a',
      to: 'y',
      minutes: 12,
      stops: 3,
      changes: 1,
      legs: [
        {
          line: 'NSL', service: 'NSL', color: LINES.NSL.color, stations: ['a', 'b', 'c'], minutes: 5, stops: 2,
          // a->b as stored, then b->c reversed from the c->b edge, with the shared point [0, 2] once.
          shape: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
        },
        { line: 'EWL', service: 'EWL', color: LINES.EWL.color, stations: ['c', 'y'], minutes: 2, stops: 1, shape: [[0, 4], [-1, 4]] },
      ],
    });
  });

  it('reverses every piece when riding the other way', () => {
    const r = routeFor(travelFrom(graph, 'd'), 'a', shapes)!;
    expect(r.changes).toBe(0);
    expect(r.legs[0].shape).toEqual([[0, 5], [0, 4], [0, 3], [0, 2], [0, 1], [0, 0]]);
  });

  it('is 0 min with no legs for a friend already at the station', () => {
    expect(routeFor(travelFrom(graph, 'c'), 'c', shapes)).toEqual({ from: 'c', to: 'c', minutes: 0, stops: 0, changes: 0, legs: [] });
  });

  it('is null when the station cannot be reached', () => {
    expect(routeFor(travelFrom(graph, 'a'), 'nowhere', shapes)).toBeNull();
  });

  it('on the real network, each leg starts at its boarding station and ends where the friend gets off', () => {
    const net = JSON.parse(readFileSync('public/data/network.json', 'utf8')) as NetworkFile;
    const { stations } = JSON.parse(readFileSync('public/data/stations.json', 'utf8')) as StationsFile;
    const at = new Map(stations.map((s) => [s.id, s]));
    const g = buildNetworkGraph(net);
    const idx = shapeIndex(net.edges);
    // Within about 600 m (0.006 degrees) of the station.
    const near = (p: [number, number], id: string) =>
      Math.hypot(p[0] - at.get(id)!.lat, p[1] - at.get(id)!.lng) < 0.006;
    // Bedok to Farrer Park: EWL to Bugis, DTL to Little India, NEL to Farrer Park.
    const r = routeFor(travelFrom(g, 'bedok'), 'farrer-park', idx)!;
    expect(r.legs.map((l) => [l.line, l.stations[0], l.stations[l.stations.length - 1]])).toEqual([
      ['EWL', 'bedok', 'bugis'],
      ['DTL', 'bugis', 'little-india'],
      ['NEL', 'little-india', 'farrer-park'],
    ]);
    expect([r.minutes, r.stops, r.changes]).toEqual([32.2, 10, 2]);
    for (const from of ['woodlands', 'fernvale', 'boon-lay', 'punggol', 'harbourfront']) {
      const t = travelFrom(g, from);
      for (const to of ['farrer-park', 'caldecott', 'outram-park', 'tanah-merah', 'bukit-panjang']) {
        for (const leg of routeFor(t, to, idx)!.legs) {
          expect(leg.shape.length, `${from} -> ${to} ${leg.service}`).toBeGreaterThan(1);
          expect(near(leg.shape[0], leg.stations[0]), `${from} -> ${to} ${leg.service} start`).toBe(true);
          expect(near(leg.shape[leg.shape.length - 1], leg.stations[leg.stations.length - 1]), `${from} -> ${to} end`).toBe(true);
        }
      }
    }
  });
});
