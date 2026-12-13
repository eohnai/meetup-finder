import { describe, expect, it } from 'vitest';
import type { Station } from '../../src/lib/types';
import type { LinePair } from './lines';
import { pairKey } from './lines';
import { edgeServices } from './services';
import type { Trip } from './timetable';

function st(id: string, codes: string[]): Station {
  return { id, name: id, codes, lines: [], lat: 0, lng: 0, kind: 'MRT' };
}
function trip(id: string, line: Trip['line'], stations: string[]): Trip {
  return { id, line, service: 'WD', stops: stations.map((station, i) => ({ station, arrival: i * 120, departure: i * 120 + 30 })) };
}

// The East-West Line near Tanah Merah: main line bedok-tanah-merah-simei,
// and the CG branch tanah-merah-expo-changi-airport.
const stations = [
  st('bedok', ['EW5']),
  st('tanah-merah', ['EW4']),
  st('simei', ['EW3']),
  st('expo', ['CG1', 'DT35']),
  st('changi-airport', ['CG2']),
];
const pairs: LinePair[] = [
  { a: 'bedok', b: 'tanah-merah', line: 'EWL' },
  { a: 'tanah-merah', b: 'simei', line: 'EWL' },
  { a: 'tanah-merah', b: 'expo', line: 'EWL' },
  { a: 'expo', b: 'changi-airport', line: 'EWL' },
];

describe('edgeServices', () => {
  it('splits a branch that no trip rides through into its own service, named from its codes', () => {
    const trips = [
      trip('main', 'EWL', ['bedok', 'tanah-merah', 'simei']),
      // A 2-ride shuttle: its last ride still joins it to the first.
      trip('cg', 'EWL', ['tanah-merah', 'expo', 'changi-airport']),
    ];
    const s = edgeServices(trips, pairs, stations);
    expect(s.get(pairKey('bedok', 'tanah-merah', 'EWL'))).toBe('EWL');
    expect(s.get(pairKey('tanah-merah', 'simei', 'EWL'))).toBe('EWL');
    expect(s.get(pairKey('tanah-merah', 'expo', 'EWL'))).toBe('EWL-CG');
    expect(s.get(pairKey('expo', 'changi-airport', 'EWL'))).toBe('EWL-CG');
  });

  it('makes one service when a trip rides through the junction', () => {
    const trips = [
      trip('main', 'EWL', ['bedok', 'tanah-merah', 'simei']),
      trip('through', 'EWL', ['bedok', 'tanah-merah', 'expo', 'changi-airport']),
    ];
    expect(new Set(edgeServices(trips, pairs, stations).values())).toEqual(new Set(['EWL']));
  });

  it('joins an edge no trip rides to its neighbours on the line', () => {
    const trips = [trip('main', 'EWL', ['bedok', 'tanah-merah', 'simei'])];
    expect(new Set(edgeServices(trips, pairs, stations).values())).toEqual(new Set(['EWL']));
  });

  it('names two LRT loops by their code prefixes', () => {
    const lrt = [st('sengkang', ['NE16', 'STC']), st('compassvale', ['SE1']), st('cheng-lim', ['SW1'])];
    const lrtPairs: LinePair[] = [
      { a: 'sengkang', b: 'compassvale', line: 'SKLRT' },
      { a: 'sengkang', b: 'cheng-lim', line: 'SKLRT' },
    ];
    const s = edgeServices(
      [trip('e', 'SKLRT', ['sengkang', 'compassvale']), trip('w', 'SKLRT', ['sengkang', 'cheng-lim'])],
      lrtPairs,
      lrt,
    );
    expect(s.get(pairKey('sengkang', 'compassvale', 'SKLRT'))).toBe('SKLRT-E');
    expect(s.get(pairKey('sengkang', 'cheng-lim', 'SKLRT'))).toBe('SKLRT-W');
  });
});
