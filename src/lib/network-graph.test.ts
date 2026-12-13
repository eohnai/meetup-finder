import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shortestPaths } from './graph';
import { type RoutingNetwork, buildNetworkGraph, graphStations, platformNode, travelFrom } from './network-graph';
import type { NetworkFile, StationsFile } from './types';

// A small network: a red line a-b-c-d, and a blue line x-c-y that crosses it at c.
//   a --2-- b --3-- c --4-- d        (NSL)
//                   |
//          x --1-- c --2-- y         (EWL)
const SMALL: RoutingNetwork = {
  transferMinutes: 5,
  edges: [
    { a: 'a', b: 'b', line: 'NSL', service: 'NSL', minutes: 2 },
    { a: 'b', b: 'c', line: 'NSL', service: 'NSL', minutes: 3 },
    { a: 'c', b: 'd', line: 'NSL', service: 'NSL', minutes: 4 },
    { a: 'x', b: 'c', line: 'EWL', service: 'EWL', minutes: 1 },
    { a: 'c', b: 'y', line: 'EWL', service: 'EWL', minutes: 2 },
  ],
};

describe('buildNetworkGraph and travelFrom', () => {
  const graph = buildNetworkGraph(SMALL);

  it('has a start node per station and a platform node per station and line', () => {
    expect(graphStations(graph).sort()).toEqual(['a', 'b', 'c', 'd', 'x', 'y']);
    expect(graph.get('c')!.map((e) => e.to).sort()).toEqual([platformNode('c', 'EWL'), platformNode('c', 'NSL')]);
  });

  it('is 0 minutes from a station to itself, with no legs', () => {
    const t = travelFrom(graph, 'b');
    expect(t.minutes.get('b')).toBe(0);
    expect(t.routeTo('b')).toEqual({ minutes: 0, legs: [] });
  });

  it('rides one line with no change', () => {
    expect(travelFrom(graph, 'a').routeTo('d')).toEqual({
      minutes: 9,
      legs: [{ line: 'NSL', service: 'NSL', stations: ['a', 'b', 'c', 'd'], minutes: 9 }],
    });
  });

  it('adds 5 minutes for a change of line', () => {
    const t = travelFrom(graph, 'a');
    expect(t.minutes.get('y')).toBe(2 + 3 + 5 + 2);
    expect(t.routeTo('y')).toEqual({
      minutes: 12,
      legs: [
        { line: 'NSL', service: 'NSL', stations: ['a', 'b', 'c'], minutes: 5 },
        { line: 'EWL', service: 'EWL', stations: ['c', 'y'], minutes: 2 },
      ],
    });
  });

  it('charges no change for starting or ending at an interchange', () => {
    const fromC = travelFrom(graph, 'c');
    expect(fromC.minutes.get('a')).toBe(5);
    expect(fromC.minutes.get('y')).toBe(2);
    expect(travelFrom(graph, 'x').minutes.get('c')).toBe(1);
    expect(travelFrom(graph, 'a').minutes.get('c')).toBe(5);
  });

  it('gives the same minutes both ways', () => {
    for (const s of ['a', 'b', 'c', 'd', 'x', 'y']) {
      for (const t of ['a', 'b', 'c', 'd', 'x', 'y']) {
        expect(travelFrom(graph, s).minutes.get(t)).toBe(travelFrom(graph, t).minutes.get(s));
      }
    }
  });

  it('prefers a longer ride over a change when that is quicker', () => {
    // Two lines between p and q: NSL direct (10 min), or EWL then DTL with a change (3 + 3 + 5 = 11).
    const g = buildNetworkGraph({
      transferMinutes: 5,
      edges: [
        { a: 'p', b: 'q', line: 'NSL', service: 'NSL', minutes: 10 },
        { a: 'p', b: 'm', line: 'EWL', service: 'EWL', minutes: 3 },
        { a: 'm', b: 'q', line: 'DTL', service: 'DTL', minutes: 3 },
      ],
    });
    expect(travelFrom(g, 'p').routeTo('q')!.legs.map((l) => l.line)).toEqual(['NSL']);
  });

  it('returns null for a station it cannot reach, and throws for an unknown start', () => {
    const g = buildNetworkGraph({
      transferMinutes: 5,
      edges: [
        { a: 'a', b: 'b', line: 'NSL', service: 'NSL', minutes: 1 },
        { a: 'x', b: 'y', line: 'EWL', service: 'EWL', minutes: 1 },
      ],
    });
    expect(travelFrom(g, 'a').routeTo('y')).toBeNull();
    expect(travelFrom(g, 'a').minutes.has('y')).toBe(false);
    expect(() => travelFrom(g, 'nowhere')).toThrow(/Unknown station/);
    expect(() => travelFrom(g, platformNode('a', 'NSL'))).toThrow(/Unknown station/);
  });

  it('charges a change between two services of one line, and keeps the line on each leg', () => {
    // A branch: main service m1-j-m2, branch service j-b1. No train runs from m1 through j to b1.
    const g = buildNetworkGraph({
      transferMinutes: 5,
      edges: [
        { a: 'm1', b: 'j', line: 'EWL', service: 'EWL', minutes: 2 },
        { a: 'j', b: 'm2', line: 'EWL', service: 'EWL', minutes: 2 },
        { a: 'j', b: 'b1', line: 'EWL', service: 'EWL-CG', minutes: 3 },
      ],
    });
    expect(travelFrom(g, 'm1').routeTo('b1')).toEqual({
      minutes: 10,
      legs: [
        { line: 'EWL', service: 'EWL', stations: ['m1', 'j'], minutes: 2 },
        { line: 'EWL', service: 'EWL-CG', stations: ['j', 'b1'], minutes: 3 },
      ],
    });
    expect(travelFrom(g, 'm1').routeTo('m2')!.legs).toHaveLength(1);
    // Starting or ending at the junction needs no change.
    expect(travelFrom(g, 'j').minutes.get('b1')).toBe(3);
    expect(travelFrom(g, 'b1').minutes.get('j')).toBe(3);
  });

  it('uses shortestPaths from graph.ts, so the minutes are the same', () => {
    const { dist } = shortestPaths(graph, 'a');
    expect(dist.get(platformNode('y', 'EWL'))).toBe(travelFrom(graph, 'a').minutes.get('y'));
  });
});

describe('the built network.json', () => {
  const net = JSON.parse(readFileSync('public/data/network.json', 'utf8')) as NetworkFile;
  const { stations } = JSON.parse(readFileSync('public/data/stations.json', 'utf8')) as StationsFile;
  const graph = buildNetworkGraph(net);
  const ids = stations.map((s) => s.id);

  it('lets every station reach every other one', () => {
    const unreachable: string[] = [];
    for (const from of ids) {
      const { minutes } = travelFrom(graph, from);
      for (const to of ids) if (!minutes.has(to)) unreachable.push(`${from} -> ${to}`);
    }
    expect(unreachable).toEqual([]);
  });

  it('gives legs whose minutes and changes add up to the total', () => {
    const t = travelFrom(graph, 'jurong-east');
    for (const to of ids) {
      const route = t.routeTo(to)!;
      const sum = route.legs.reduce((s, l) => s + l.minutes, 0) + Math.max(0, route.legs.length - 1) * 5;
      expect(Math.abs(sum - route.minutes)).toBeLessThan(0.15);
      expect(route.minutes).toBe(t.minutes.get(to));
    }
  });

  it('routes Bishan to Dhoby Ghaut on the North-South Line with no change', () => {
    const route = travelFrom(graph, 'bishan').routeTo('dhoby-ghaut')!;
    expect(route.legs.map((l) => l.line)).toEqual(['NSL']);
    expect(route.legs[0].stations).toEqual([
      'bishan',
      'braddell',
      'toa-payoh',
      'novena',
      'newton',
      'orchard',
      'somerset',
      'dhoby-ghaut',
    ]);
  });

  it('routes Changi Airport to Woodlands with at least one change and a plausible time', () => {
    const route = travelFrom(graph, 'changi-airport').routeTo('woodlands')!;
    expect(route.legs.length).toBeGreaterThan(1);
    expect(route.minutes).toBeGreaterThan(50);
    expect(route.minutes).toBeLessThan(90);
  });

  it('changes at Tanah Merah from the East-West Line to the CG branch: Simei to Expo', () => {
    const route = travelFrom(graph, 'simei').routeTo('expo')!;
    expect(route.legs.map((l) => [l.line, l.service, l.stations])).toEqual([
      ['EWL', 'EWL', ['simei', 'tanah-merah']],
      ['EWL', 'EWL-CG', ['tanah-merah', 'expo']],
    ]);
    // Expo to Simei is the same trip the other way.
    const back = travelFrom(graph, 'expo').routeTo('simei')!;
    expect(back.legs.map((l) => l.service)).toEqual(['EWL-CG', 'EWL']);
    expect(back.minutes).toBe(route.minutes);
  });

  it('changes at Sengkang between the Sengkang LRT east and west loops', () => {
    const route = travelFrom(graph, 'compassvale').routeTo('cheng-lim')!;
    expect(route.legs.map((l) => l.service)).toEqual(['SKLRT-E', 'SKLRT-W']);
    expect(route.legs[0].stations.at(-1)).toBe('sengkang');
    expect(route.legs.every((l) => l.line === 'SKLRT')).toBe(true);
  });

  it('changes at Punggol between the Punggol LRT east and west loops', () => {
    const route = travelFrom(graph, 'cove').routeTo('sam-kee')!;
    expect(route.legs.map((l) => l.service)).toEqual(['PGLRT-E', 'PGLRT-W']);
    expect(route.legs[0].stations.at(-1)).toBe('punggol');
  });

  it('needs no change on one through-running service', () => {
    // Bukit Panjang LRT trains run from Choa Chu Kang round the loop.
    for (const to of ['petir', 'senja', 'fajar']) {
      const route = travelFrom(graph, 'choa-chu-kang').routeTo(to)!;
      expect(route.legs.map((l) => l.service), to).toEqual(['BPLRT']);
    }
    const ewl = travelFrom(graph, 'jurong-east').routeTo('pasir-ris')!;
    expect(ewl.legs.map((l) => l.service)).toEqual(['EWL']);
    expect(ewl.legs[0].stations).toHaveLength(24); // EW24 to EW1
  });

  it('routes Sengkang LRT and Punggol LRT stations through their hubs', () => {
    const route = travelFrom(graph, 'cheng-lim').routeTo('cove')!;
    expect(route.legs.map((l) => l.line)).toEqual(['SKLRT', 'NEL', 'PGLRT']);
    expect(route.legs[1].stations).toEqual(['sengkang', 'punggol']);
  });
});
