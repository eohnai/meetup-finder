import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shortestPath } from '../../src/lib/graph';
import { buildNetworkGraph, platformNode } from '../../src/lib/network-graph';
import type { NetworkFile, StationsFile } from '../../src/lib/types';
import { readGtfsZip } from '../lib/gtfs';
import {
  PATTERN_TOLERANCE,
  STRICT_MIN_TRIPS,
  STRICT_TOLERANCE,
  buildNetwork,
  formatNetworkFile,
  unreachable,
} from './build';
import { metres } from './geo';
import { OSM_PATH, type OsmFile } from './osm';
import { SNAP_METRES } from './shapes';

const NETWORK_PATH = 'public/data/network.json';
const { stations } = JSON.parse(readFileSync('public/data/stations.json', 'utf8')) as StationsFile;
const byId = new Map(stations.map((s) => [s.id, s]));
const saved = JSON.parse(readFileSync(NETWORK_PATH, 'utf8')) as NetworkFile;
const osm = JSON.parse(readFileSync(OSM_PATH, 'utf8')) as OsmFile;
const { file, report } = buildNetwork(stations, readGtfsZip(), osm, saved.generated);

describe('buildNetwork on the saved GTFS feed and OSM tracks', () => {
  it('matches the committed network.json, so the file is up to date', () => {
    expect(formatNetworkFile(file)).toBe(readFileSync(NETWORK_PATH, 'utf8'));
  });

  it('has 213 two-way edges with 5-minute changes', () => {
    expect(file.transferMinutes).toBe(5);
    expect(file.edges).toHaveLength(213);
    for (const e of file.edges) {
      expect(byId.has(e.a) && byId.has(e.b), `${e.a}-${e.b}`).toBe(true);
      expect(Math.round(e.minutes * 10) / 10).toBe(e.minutes);
    }
  });

  it("uses the feed's minutes for every edge it covers, and lists the edges that use the estimate", () => {
    // The feed covers every edge, so no edge uses the distance estimate.
    expect(report.estimated).toEqual([]);
    expect(file.edges.filter((e) => e.source === 'estimate')).toEqual([]);
  });

  it('tunes the distance estimate to within ±1 min on at least 80% of GTFS edges', () => {
    expect(report.accuracyAfter).toBeGreaterThanOrEqual(0.8);
    expect(report.accuracyAfter).toBeGreaterThanOrEqual(report.accuracyBefore);
  });

  it('checks every weekday stop pattern within ±3.5 min of its median trip time, and lists none that fail', () => {
    expect(PATTERN_TOLERANCE).toBe(3.5);
    expect(report.patterns).toHaveLength(112);
    expect(report.patterns.filter((p) => !p.ok).map((p) => p.pattern.stations.join(','))).toEqual([]);
  });

  it('passes the stricter ±2 min for every weekday stop pattern with 3 or more trips', () => {
    const big = report.patterns.filter((p) => p.pattern.trips >= STRICT_MIN_TRIPS);
    expect(big.length).toBe(73);
    const off = big.filter((p) => Math.abs(p.networkMinutes! - p.pattern.medianMinutes) > STRICT_TOLERANCE + 1e-9);
    expect(off.map((p) => p.pattern.stations.join(','))).toEqual([]);
  });

  it('passes the 4 off-peak patterns of 1 or 2 trips within ±3.5 min, though they are outside ±2 min', () => {
    // These trips run early in the morning or around midday, when the
    // timetable is faster or slower than at other hours.
    const named = report.patterns
      .filter((p) => Math.abs(p.networkMinutes! - p.pattern.medianMinutes) > STRICT_TOLERANCE + 1e-9)
      .map((p) => {
        const s = p.pattern.stations;
        return `${p.pattern.line} ${s[0]} to ${s[s.length - 1]}, ${p.pattern.trips} trips: ${p.pattern.medianMinutes} vs ${p.networkMinutes}, ${p.ok ? 'pass' : 'fail'}`;
      });
    expect(named).toEqual([
      'NSL yishun to raffles-place, 1 trips: 31.9 vs 34.9, pass',
      'EWL clementi to pasir-ris, 2 trips: 54.3 vs 56.8, pass',
      'CCL promenade to harbourfront, 1 trips: 61.5 vs 59.4, pass',
      'CCL promenade to prince-edward-road, 1 trips: 68.8 vs 66.3, pass',
    ]);
  });

  it('groups edges into 12 services from the weekday trips', () => {
    expect(report.services.map((s) => `${s.service} ${s.edges}`)).toEqual([
      'NSL 26',
      'EWL 32',
      'NEL 16',
      'CCL 33',
      'DTL 34',
      'TEL 26',
      'EWL-CG 2',
      'BPLRT 13',
      'SKLRT-E 6',
      'SKLRT-W 9',
      'PGLRT-E 8',
      'PGLRT-W 8',
    ]);
    for (const e of file.edges) expect(e.service.startsWith(e.line), `${e.a}-${e.b}`).toBe(true);
    const cg = file.edges.filter((e) => e.service === 'EWL-CG').map((e) => [e.a, e.b].sort().join('-'));
    expect(cg.sort()).toEqual(['changi-airport-expo', 'expo-tanah-merah']);
  });

  it('gives every edge a shape that starts and ends within 150 m of its stations', () => {
    const far: string[] = [];
    for (const e of file.edges) {
      const first = { lat: e.shape[0][0], lng: e.shape[0][1] };
      const last = { lat: e.shape[e.shape.length - 1][0], lng: e.shape[e.shape.length - 1][1] };
      if (metres(byId.get(e.a)!, first) > SNAP_METRES || metres(byId.get(e.b)!, last) > SNAP_METRES) {
        far.push(`${e.line} ${e.a}-${e.b}`);
      }
      expect(e.shape.length).toBeGreaterThanOrEqual(2);
    }
    expect(far).toEqual([]);
  });

  it('lists the edges that fell back to straight lines', () => {
    expect(report.straight).toEqual(
      file.edges.filter((e) => e.shapeSource === 'straight').map((e) => expect.objectContaining({ edge: `${e.line}: ${e.a} – ${e.b}` })),
    );
    expect(report.straight).toEqual([]);
  });

  it('keeps network.json under 1.5 MB', () => {
    expect(statSync(NETWORK_PATH).size).toBeLessThan(1.5 * 1024 * 1024);
  });
});

describe('the committed network.json', () => {
  it('lets every station reach every other one', () => {
    expect(unreachable(saved, stations)).toEqual([]);
  });

  it('works with shortestPath from graph.ts: Bishan to Dhoby Ghaut on the North-South Line', () => {
    const graph = buildNetworkGraph(saved);
    const route = shortestPath(graph, 'bishan', platformNode('dhoby-ghaut', 'NSL'));
    expect(route).not.toBeNull();
    expect(route!.path.at(-1)).toBe('dhoby-ghaut@NSL');
    // 7 stops on the NSL: about 13 to 16 minutes in the timetable.
    expect(route!.minutes).toBeGreaterThan(12);
    expect(route!.minutes).toBeLessThan(17);
  });
});
