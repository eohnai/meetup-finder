import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Station, StationsFile } from '../../src/lib/types';
import { readGtfsZip, table, unzipGtfs } from '../lib/gtfs';
import { lineRuns, linePairs, pairKey } from './lines';
import {
  CODE_ALIASES,
  type Trip,
  checkPatterns,
  feedEdges,
  lineOfRoute,
  matchStops,
  median,
  readTrips,
  stopPatterns,
  weekdayServices,
} from './timetable';

const { stations } = JSON.parse(readFileSync('public/data/stations.json', 'utf8')) as StationsFile;

/** A trip from [station, arrival minute, departure minute] stops. */
function trip(id: string, stops: [string, number, number][], line: Trip['line'] = 'NSL'): Trip {
  return {
    id,
    line,
    service: 'WD',
    stops: stops.map(([station, arr, dep]) => ({ station, arrival: arr * 60, departure: dep * 60 })),
  };
}

describe('feedEdges', () => {
  it('times a ride from departure to departure and leaves out rides into the last stop', () => {
    // b to c ends the trip: its departure at c includes a 5-minute turnaround.
    const t = trip('t1', [
      ['a', 0, 0.5],
      ['b', 2.5, 3],
      ['c', 5, 10],
    ]);
    const { edges } = feedEdges([t]);
    expect(edges.get(pairKey('a', 'b', 'NSL'))).toMatchObject({ minutes: 2.5, forward: 2.5, backward: null });
    // b to c has only a last-stop ride, so that ride is used and flagged.
    expect(edges.get(pairKey('b', 'c', 'NSL'))).toMatchObject({ minutes: 7, terminalOnly: true });
  });

  it('takes the median in each direction, then the mean of the two', () => {
    const trips = [
      trip('up1', [['a', 0, 0], ['b', 2, 3], ['x', 5, 5]]),
      trip('up2', [['a', 0, 0], ['b', 2, 3.2], ['x', 5, 5]]),
      trip('up3', [['a', 0, 0], ['b', 2, 9], ['x', 5, 5]]),
      trip('down', [['y', 0, 0], ['b', 1, 1], ['a', 3, 3.5], ['z', 5, 5]]),
    ];
    // a to b: rides 3, 3.2, 9 (median 3.2). b to a: ride 2.5. Mean 2.85, rounded 2.9.
    expect(feedEdges(trips).edges.get(pairKey('a', 'b', 'NSL'))).toMatchObject({
      minutes: 2.9,
      forward: 3.2,
      backward: 2.5,
      samples: 4,
      terminalOnly: false,
    });
  });

  it('lists rides between stations that are not neighbours as skips', () => {
    const t = trip('skip', [['a', 0, 0], ['c', 5, 6], ['d', 8, 9]]);
    const { edges, skips } = feedEdges([t], (key) => key !== pairKey('a', 'c', 'NSL'));
    expect(skips).toEqual([{ trip: 'skip', line: 'NSL', from: 'a', to: 'c', minutes: 6 }]);
    expect(edges.has(pairKey('a', 'c', 'NSL'))).toBe(false);
  });
});

describe('stopPatterns and checkPatterns', () => {
  const trips = [
    trip('p1', [['a', 0, 0], ['b', 2, 2.5], ['c', 5, 5.5]]),
    trip('p2', [['a', 0, 0], ['b', 2, 2.5], ['c', 6, 6.5]]),
    trip('p3', [['a', 0, 0], ['b', 2, 2.5], ['c', 9, 9.5]]),
    trip('q1', [['c', 0, 0], ['b', 3, 3.5]]),
  ];

  it('groups trips by their exact list of stations and takes the median trip time', () => {
    const patterns = stopPatterns(trips);
    expect(patterns).toEqual([
      { line: 'NSL', stations: ['a', 'b', 'c'], trips: 3, medianMinutes: 6 },
      { line: 'NSL', stations: ['c', 'b'], trips: 1, medianMinutes: 3 },
    ]);
  });

  it('passes a pattern within ±2 min and fails one outside it or with no route', () => {
    const patterns = stopPatterns(trips);
    const ride = (m: Record<string, number>) => (from: string, to: string) => m[[from, to].sort().join('')] ?? null;
    expect(checkPatterns(patterns, ride({ ab: 2.5, bc: 5.5 }), 2).map((c) => c.ok)).toEqual([true, false]);
    expect(checkPatterns(patterns, ride({ ab: 2.5, bc: 3 }), 2).map((c) => [c.ok, c.networkMinutes])).toEqual([
      [true, 5.5],
      [true, 3],
    ]);
    expect(checkPatterns(patterns, ride({ ab: 2 }), 2)[0]).toMatchObject({ ok: false, networkMinutes: null });
  });
});

describe('helpers', () => {
  it('finds the median of odd and even lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  it('maps GTFS routes to lines', () => {
    expect(lineOfRoute('EWL_EW1_EW33')).toBe('EWL');
    expect(lineOfRoute('BP')).toBe('BPLRT');
    expect(lineOfRoute('SK')).toBe('SKLRT');
    expect(lineOfRoute('PG')).toBe('PGLRT');
    expect(() => lineOfRoute('XYZ_1')).toThrow(/Unknown/);
  });

  it('matches stops by code, through an alias, or not at all', () => {
    const few: Station[] = [
      { id: 'tanah-merah', name: 'Tanah Merah', codes: ['EW4'], lines: ['EWL'], lat: 0, lng: 0, kind: 'MRT' },
    ];
    const m = matchStops(
      [
        { stop_id: 'EW4_A', stop_code: 'EW4', stop_name: 'Tanah Merah', location_type: '0' },
        { stop_id: 'CG_A', stop_code: 'CG', stop_name: 'Tanah Merah', location_type: '0' },
        { stop_id: 'EW4_EA', stop_code: 'EW4', stop_name: 'A', location_type: '2' },
        { stop_id: 'XX9_A', stop_code: 'XX9', stop_name: 'Nowhere', location_type: '0' },
      ],
      few,
    );
    expect(Object.fromEntries(m.stationByStop)).toEqual({ EW4_A: 'tanah-merah', CG_A: 'tanah-merah' });
    expect(m.aliased).toEqual([{ stopId: 'CG_A', code: 'CG', station: 'tanah-merah' }]);
    expect(m.unmatched).toEqual([{ stopId: 'XX9_A', code: 'XX9', name: 'Nowhere' }]);
    expect(m.nameMismatches).toEqual([]);
  });

  it('reads weekday services from calendar.txt', () => {
    const files = new Map([
      [
        'calendar.txt',
        'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
          'WD,1,1,1,1,1,0,0,20260101,20261231\nWE,0,0,0,0,0,1,0,20260101,20261231\n',
      ],
    ]);
    expect([...weekdayServices(files)]).toEqual(['WD']);
  });

  it('reads a GTFS feed from a ZIP', async () => {
    const { zipSync, strToU8 } = await import('fflate');
    const zip = zipSync({ 'feed/stops.txt': strToU8('stop_id\nA\n') });
    expect([...unzipGtfs(zip)]).toEqual([['stops.txt', 'stop_id\nA\n']]);
  });
});

describe('the saved GTFS feed', () => {
  const files = readGtfsZip();
  const match = matchStops(table(files, 'stops.txt'), stations);
  const weekday = weekdayServices(files);
  const trips = readTrips(files, match.stationByStop).filter((t) => weekday.has(t.service));
  const pairs = linePairs(lineRuns(stations));
  const keys = new Set(pairs.map((p) => pairKey(p.a, p.b, p.line)));
  const { edges, skips } = feedEdges(trips, (k) => keys.has(k));

  it('matches every platform and station stop to a station, and lists any that does not match', () => {
    // Listed in full, so a stop that matches nothing shows up in the failure message.
    expect(match.unmatched).toEqual([]);
    expect(match.stationByStop.size).toBe(620);
  });

  it('matches only CG, CC33 and CC34 through code aliases, and to the right stations', () => {
    const aliased = [...new Set(match.aliased.map((a) => `${a.code}=${a.station}`))].sort();
    expect(aliased).toEqual(['CC33=marina-bay', 'CC34=bayfront', 'CG=tanah-merah']);
    expect(Object.keys(CODE_ALIASES).sort()).toEqual(['CC33', 'CC34', 'CG']);
  });

  it('gives every matched stop the name of its station', () => {
    expect(match.nameMismatches).toEqual([]);
  });

  it('uses the weekday services, including both Downtown Line timetables', () => {
    expect([...weekday].sort()).toEqual(['SERVICE_WD', 'SERVICE_WD_CCL', 'SERVICE_WD_DTL', 'SERVICE_WD_DTL_NEW']);
    expect(new Set(trips.map((t) => t.line)).size).toBe(9);
  });

  it('covers every line pair with weekday rides that do not end their trip', () => {
    const missing = pairs.filter((p) => !edges.has(pairKey(p.a, p.b, p.line))).map((p) => `${p.line} ${p.a}-${p.b}`);
    expect(missing).toEqual([]);
    const terminalOnly = [...edges.values()].filter((e) => e.terminalOnly);
    expect(terminalOnly.map((e) => `${e.line} ${e.a}-${e.b}`)).toEqual([]);
  });

  it('lists the one weekday trip that skips stops', () => {
    expect(skips.map((s) => `${s.trip} ${s.from}-${s.to}`)).toEqual(['NSL_SB_WD_203_3103 yishun-braddell']);
  });

  it('gives plausible minutes: 0.8 to 7 min per edge', () => {
    const out = [...edges.values()].filter((e) => e.minutes < 0.8 || e.minutes > 7);
    expect(out.map((e) => `${e.line} ${e.a}-${e.b} ${e.minutes}`)).toEqual([]);
  });
});
