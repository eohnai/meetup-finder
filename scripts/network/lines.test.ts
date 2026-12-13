import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { StationsFile } from '../../src/lib/types';
import { readGtfsZip, table } from '../lib/gtfs';
import { lineRuns, linePairs, pairKey } from './lines';
import { matchStops, readTrips } from './timetable';

const { stations } = JSON.parse(readFileSync('public/data/stations.json', 'utf8')) as StationsFile;
const pairs = linePairs(lineRuns(stations));
const keys = new Set(pairs.map((p) => pairKey(p.a, p.b, p.line)));
const has = (line: string, a: string, b: string) => keys.has(pairKey(a, b, line));
/** Neighbours of a station on a line, sorted. */
const neighbours = (line: string, id: string) =>
  pairs
    .filter((p) => p.line === line && (p.a === id || p.b === id))
    .map((p) => (p.a === id ? p.b : p.a))
    .sort();

describe('line order', () => {
  it('runs simple lines in code order and skips codes that are not open', () => {
    expect(has('NSL', 'jurong-east', 'bukit-batok')).toBe(true);
    // NS6 does not exist, so NS5 Yew Tee is next to NS7 Kranji.
    expect(has('NSL', 'yew-tee', 'kranji')).toBe(true);
    // CC18 Bukit Brown is not open: Botanic Gardens (CC19) is next to Caldecott (CC17).
    expect(has('CCL', 'caldecott', 'botanic-gardens')).toBe(true);
    // TE10 Mount Pleasant is not open: Caldecott (TE9) is next to Stevens (TE11).
    expect(has('TEL', 'caldecott', 'stevens')).toBe(true);
    // TE21 Marina South is not open: Marina Bay (TE20) is next to Gardens by the Bay (TE22).
    expect(has('TEL', 'marina-bay', 'gardens-by-the-bay')).toBe(true);
    // NE2 does not exist.
    expect(has('NEL', 'harbourfront', 'outram-park')).toBe(true);
    // DT4 Hume is open, between Hillview and Beauty World.
    expect(neighbours('DTL', 'hume')).toEqual(['beauty-world', 'hillview']);
  });

  it('has the CG branch: Tanah Merah, Expo, Changi Airport', () => {
    expect(neighbours('EWL', 'tanah-merah')).toEqual(['bedok', 'expo', 'simei']);
    expect(neighbours('EWL', 'expo')).toEqual(['changi-airport', 'tanah-merah']);
    expect(neighbours('EWL', 'changi-airport')).toEqual(['expo']);
  });

  it('has the CE branch: Promenade, Bayfront, Marina Bay, joined to Prince Edward Road by Circle Line stage 6', () => {
    expect(neighbours('CCL', 'promenade')).toEqual(['bayfront', 'esplanade', 'nicoll-highway']);
    expect(neighbours('CCL', 'bayfront')).toEqual(['marina-bay', 'promenade']);
    expect(neighbours('CCL', 'marina-bay')).toEqual(['bayfront', 'prince-edward-road']);
    expect(neighbours('CCL', 'harbourfront')).toEqual(['keppel', 'telok-blangah']);
    expect(neighbours('CCL', 'prince-edward-road')).toEqual(['cantonment', 'marina-bay']);
    expect(neighbours('CCL', 'dhoby-ghaut')).toEqual(['bras-basah']);
  });

  it('has the Bukit Panjang LRT trunk and loop', () => {
    expect(neighbours('BPLRT', 'choa-chu-kang')).toEqual(['south-view']);
    // BP6 Bukit Panjang: trunk to BP5 Phoenix, loop to BP7 Petir and BP13 Senja.
    expect(neighbours('BPLRT', 'bukit-panjang')).toEqual(['petir', 'phoenix', 'senja']);
    expect(neighbours('BPLRT', 'senja')).toEqual(['bukit-panjang', 'jelapang']);
    expect(pairs.filter((p) => p.line === 'BPLRT')).toHaveLength(13);
  });

  it('has the Sengkang LRT east and west loops through Sengkang', () => {
    expect(neighbours('SKLRT', 'sengkang')).toEqual(['cheng-lim', 'compassvale', 'ranggung', 'renjong']);
    expect(neighbours('SKLRT', 'ranggung')).toEqual(['kangkar', 'sengkang']);
    expect(neighbours('SKLRT', 'renjong')).toEqual(['sengkang', 'tongkang']);
    expect(pairs.filter((p) => p.line === 'SKLRT')).toHaveLength(6 + 9);
  });

  it('has the Punggol LRT east and west loops through Punggol', () => {
    expect(neighbours('PGLRT', 'punggol')).toEqual(['cove', 'damai', 'sam-kee', 'soo-teck']);
    expect(neighbours('PGLRT', 'damai')).toEqual(['oasis', 'punggol']);
    expect(neighbours('PGLRT', 'soo-teck')).toEqual(['punggol', 'sumang']);
    expect(pairs.filter((p) => p.line === 'PGLRT')).toHaveLength(8 + 8);
  });

  it('gives every station at least one edge', () => {
    const inPairs = new Set(pairs.flatMap((p) => [p.a, p.b]));
    expect(stations.filter((s) => !inPairs.has(s.id)).map((s) => s.id)).toEqual([]);
  });

  it("agrees with the timetable's stop order: every pair of stops in a row is a line pair, apart from trips that skip stops", () => {
    const files = readGtfsZip();
    const { stationByStop } = matchStops(table(files, 'stops.txt'), stations);
    const notPairs = new Set<string>();
    for (const trip of readTrips(files, stationByStop)) {
      for (let i = 0; i + 1 < trip.stops.length; i++) {
        const key = pairKey(trip.stops[i].station, trip.stops[i + 1].station, trip.line);
        if (!keys.has(key)) notPairs.add(key);
      }
    }
    // These are the only pairs that are not neighbours. Each comes from a
    // few trips that skip stops between two stations on the same line.
    expect([...notPairs].sort()).toEqual([
      'NSL:ang-mo-kio|novena',
      'NSL:braddell|yishun',
      'NSL:jurong-east|yew-tee',
      'TEL:marina-bay|tanjong-rhu',
    ]);
  });
});
