import { describe, expect, it } from 'vitest';
import { graphFromEdges, shortestPath, shortestPaths } from './graph';
import { SAMPLE_GRAPH } from './sample';

describe('shortestPath on the 6-station NS sample', () => {
  it('goes from Woodlands to Novena through every station in order', () => {
    expect(shortestPath(SAMPLE_GRAPH, 'woodlands', 'novena')).toEqual({
      minutes: 25,
      path: ['woodlands', 'yishun', 'ang-mo-kio', 'bishan', 'toa-payoh', 'novena'],
    });
  });

  it('gives the same minutes in both directions', () => {
    expect(shortestPath(SAMPLE_GRAPH, 'novena', 'yishun')).toEqual({
      minutes: 18,
      path: ['novena', 'toa-payoh', 'bishan', 'ang-mo-kio', 'yishun'],
    });
  });

  it('is 0 minutes from a station to itself', () => {
    expect(shortestPath(SAMPLE_GRAPH, 'bishan', 'bishan')).toEqual({ minutes: 0, path: ['bishan'] });
  });

  it('returns null for a station that is not in the graph', () => {
    expect(shortestPath(SAMPLE_GRAPH, 'woodlands', 'changi-airport')).toBeNull();
  });
});

describe('shortestPaths', () => {
  it('finds minutes to every station from Woodlands', () => {
    const { dist } = shortestPaths(SAMPLE_GRAPH, 'woodlands');
    expect(Object.fromEntries(dist)).toEqual({
      woodlands: 0,
      yishun: 7,
      'ang-mo-kio': 15,
      bishan: 18,
      'toa-payoh': 22,
      novena: 25,
    });
  });

  it('takes a quicker detour over a slower direct edge', () => {
    const g = graphFromEdges([
      { a: 'a', b: 'c', minutes: 10 },
      { a: 'a', b: 'b', minutes: 3 },
      { a: 'b', b: 'c', minutes: 4 },
    ]);
    expect(shortestPath(g, 'a', 'c')).toEqual({ minutes: 7, path: ['a', 'b', 'c'] });
  });

  it('leaves out nodes it cannot reach', () => {
    const g = graphFromEdges([
      { a: 'a', b: 'b', minutes: 1 },
      { a: 'x', b: 'y', minutes: 1 },
    ]);
    expect([...shortestPaths(g, 'a').dist.keys()].sort()).toEqual(['a', 'b']);
    expect(shortestPath(g, 'a', 'y')).toBeNull();
  });

  it('follows one-way edges only in their direction', () => {
    const g = new Map([['a', [{ to: 'b', minutes: 2 }]]]);
    expect(shortestPath(g, 'a', 'b')).toEqual({ minutes: 2, path: ['a', 'b'] });
    expect(shortestPath(g, 'b', 'a')).toBeNull();
  });
});
