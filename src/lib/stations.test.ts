import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lineOfCode, MAX_SUGGESTIONS, normalize, searchStations } from './stations';
import type { Station, StationsFile } from './types';

// The real station list, read from disk so the tests need no fetch.
const file = JSON.parse(
  readFileSync(new URL('../../public/data/stations.json', import.meta.url), 'utf8'),
) as StationsFile;
const STATIONS = file.stations;

const names = (query: string, stations: readonly Station[] = STATIONS) =>
  searchStations(query, stations).map((s) => s.name);

describe('normalize', () => {
  it('drops case, spaces and punctuation', () => {
    expect(normalize('One-North')).toBe('onenorth');
    expect(normalize(' NS 17 ')).toBe('ns17');
  });
});

describe('searchStations', () => {
  it('finds Bishan by the start of its name', () => {
    expect(names('bish')[0]).toBe('Bishan');
    expect(names('BISH')[0]).toBe('Bishan');
  });

  it('finds Bishan by either of its codes, with or without a space', () => {
    expect(names('NS17')[0]).toBe('Bishan');
    expect(names('ns 17')[0]).toBe('Bishan');
    expect(names('cc15')[0]).toBe('Bishan');
  });

  it('matches the start of a later word', () => {
    expect(names('payoh')).toContain('Toa Payoh');
    expect(names('mo kio')).toEqual(['Ang Mo Kio']);
  });

  it('does not match the middle of a word', () => {
    expect(names('ayoh')).toEqual([]);
    expect(names('shan')).toEqual([]);
  });

  it('ignores punctuation in names', () => {
    expect(names('one north')).toEqual(['one-north']);
    expect(names('onenorth')).toEqual(['one-north']);
  });

  it('returns nothing for an empty query or no match', () => {
    expect(names('')).toEqual([]);
    expect(names('  -- ')).toEqual([]);
    expect(names('zzz')).toEqual([]);
  });

  it('puts an exact code before code starts', () => {
    // NS1 is Jurong East. NS10 to NS19 also start with "ns1".
    const found = searchStations('ns1', STATIONS);
    expect(found[0].codes).toContain('NS1');
    expect(found[1].codes).toContain('NS10');
  });

  it('puts name starts before later-word matches', () => {
    const toy: Station[] = [
      station('little-india', 'Little India', ['NE7']),
      station('india-x', 'India Gate', ['XX1']),
    ];
    expect(names('india', toy)).toEqual(['India Gate', 'Little India']);
  });

  it('caps the number of suggestions', () => {
    expect(searchStations('s', STATIONS)).toHaveLength(MAX_SUGGESTIONS);
    expect(searchStations('s', STATIONS, 3)).toHaveLength(3);
  });

  it('lists each station once', () => {
    // Bishan matches on both codes and its name.
    const found = searchStations('b', STATIONS, 500).map((s) => s.id);
    expect(new Set(found).size).toBe(found.length);
  });
});

describe('lineOfCode', () => {
  it('maps codes, branch codes and LRT codes to their line', () => {
    expect(lineOfCode('NS17')).toBe('NSL');
    expect(lineOfCode('CG1')).toBe('EWL');
    expect(lineOfCode('CE2')).toBe('CCL');
    expect(lineOfCode('STC')).toBe('SKLRT');
    expect(lineOfCode('PW5')).toBe('PGLRT');
    expect(lineOfCode('XX1')).toBeNull();
  });

  it('knows every code in the station list', () => {
    for (const s of STATIONS) for (const c of s.codes) expect(lineOfCode(c), c).not.toBeNull();
  });
});

function station(id: string, name: string, codes: string[]): Station {
  return { id, name, codes, lines: [], lat: 1.3, lng: 103.8, kind: 'MRT' };
}
