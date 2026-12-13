import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Station, StationsFile } from '../src/lib/types';
import {
  EXTRA_NAMES,
  LEFT_OUT,
  OUT_PATH,
  buildStations,
  cleanName,
  codeRecords,
  diffCodes,
  formatStationsFile,
  lineOf,
  readNames,
  readShapes,
  slug,
  sortCodes,
  type ShapeRecord,
} from './stations';

/** Distance in metres between two points (haversine). */
function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

// Known station locations.
const BISHAN = { lat: 1.35086, lng: 103.84825 }; // from the spec's check
const JURONG_EAST = { lat: 1.33333, lng: 103.74222 }; // Wikipedia, checked 2026-12-13
const DHOBY_GHAUT = { lat: 1.29944, lng: 103.845 }; // Wikipedia, checked 2026-12-13

let shapes: ShapeRecord[];
let names: Map<string, string>;
let stations: Station[];
const byId = (id: string) => stations.find((s) => s.id === id)!;

beforeAll(async () => {
  shapes = await readShapes();
  names = readNames();
  stations = buildStations(shapes, names);
});

describe('readShapes and readNames', () => {
  it('reads every shapefile record and splits records that hold two codes', () => {
    expect(shapes).toHaveLength(234);
    expect(shapes.some((s) => s.codes.join() === 'EW13,NS25')).toBe(true);
    expect(shapes.some((s) => s.codes.join() === 'DT16,CE1')).toBe(true);
    for (const s of shapes) expect(s.area).toBeGreaterThan(0);
  });

  it('reads English names and trims stray spaces', () => {
    expect(names.get('NS17')).toBe('Bishan');
    expect(names.get('TE2')).toBe('Woodlands');
    expect(cleanName(' Woodlands  North ')).toBe('Woodlands North');
  });

  it('returns name, code and position records for 2 known stations', () => {
    const records = codeRecords(shapes, names);
    const bishan = records.filter((r) => r.code === 'NS17');
    expect(bishan.length).toBeGreaterThan(0);
    for (const r of bishan) {
      expect(r.name).toBe('Bishan');
      expect(metres(r, BISHAN)).toBeLessThan(200);
    }
    const jurongEast = records.filter((r) => r.code === 'EW24');
    expect(jurongEast.length).toBeGreaterThan(0);
    for (const r of jurongEast) {
      expect(r.name).toBe('Jurong East');
      expect(metres(r, JURONG_EAST)).toBeLessThan(200);
    }
  });
});

describe('positions', () => {
  it('puts Bishan within 100 m of its real location', () => {
    expect(metres(byId('bishan'), BISHAN)).toBeLessThan(100);
  });

  it('puts Jurong East and Dhoby Ghaut within 100 m of their real locations', () => {
    expect(metres(byId('jurong-east'), JURONG_EAST)).toBeLessThan(100);
    expect(metres(byId('dhoby-ghaut'), DHOBY_GHAUT)).toBeLessThan(100);
  });

  it('keeps every station inside Singapore', () => {
    for (const s of stations) {
      expect(s.lat).toBeGreaterThan(1.2);
      expect(s.lat).toBeLessThan(1.48);
      expect(s.lng).toBeGreaterThan(103.6);
      expect(s.lng).toBeLessThan(104.05);
    }
  });
});

describe('merging codes', () => {
  it('lists Dhoby Ghaut once, with all its codes and lines', () => {
    expect(stations.filter((s) => s.name === 'Dhoby Ghaut')).toHaveLength(1);
    expect(byId('dhoby-ghaut')).toMatchObject({
      name: 'Dhoby Ghaut',
      codes: ['CC1', 'NE6', 'NS24'],
      lines: ['NSL', 'NEL', 'CCL'],
      kind: 'MRT',
    });
  });

  it('lists Sengkang once, as an MRT station with its LRT hub code', () => {
    expect(stations.filter((s) => s.name === 'Sengkang')).toHaveLength(1);
    expect(byId('sengkang')).toMatchObject({ codes: ['NE16', 'STC'], lines: ['NEL', 'SKLRT'], kind: 'MRT' });
  });

  it('merges names with stray spaces: Woodlands has NS9 and TE2', () => {
    expect(byId('woodlands').codes).toEqual(['NS9', 'TE2']);
  });

  it('merges codes that have no polygon of their own, such as HarbourFront NE1', () => {
    expect(byId('harbourfront').codes).toEqual(['CC29', 'NE1']);
    expect(byId('marina-bay').codes).toEqual(['CE2', 'NS27', 'TE20']);
  });

  it('tags LRT-only stations as LRT', () => {
    expect(byId('compassvale')).toMatchObject({ codes: ['SE1'], lines: ['SKLRT'], kind: 'LRT' });
    expect(byId('senja')).toMatchObject({ codes: ['BP13'], lines: ['BPLRT'], kind: 'LRT' });
    expect(byId('choa-chu-kang').kind).toBe('MRT');
  });

  it('gives each station a unique id and name, sorted by name', () => {
    expect(new Set(stations.map((s) => s.id)).size).toBe(stations.length);
    expect(new Set(stations.map((s) => s.name)).size).toBe(stations.length);
    const sorted = [...stations].sort((a, b) => a.name.localeCompare(b.name, 'en'));
    expect(stations.map((s) => s.id)).toEqual(sorted.map((s) => s.id));
  });

  it('throws on name variants that differ only in case', () => {
    const shape: ShapeRecord = { codes: ['NS1', 'EW1'], lineLabel: 'X', area: 1, n: 38744, e: 28001 };
    const variants = new Map([
      ['NS1', 'Foo Bar'],
      ['EW1', 'foo bar'],
    ]);
    expect(() => buildStations([shape], variants)).toThrow(/Name variants/);
  });
});

describe('left-out stations', () => {
  it('leaves out stations that are not open yet', () => {
    const codes = new Set(stations.flatMap((s) => s.codes));
    for (const code of ['CC18', 'TE10', 'TE21', 'TE22A']) expect(codes.has(code)).toBe(false);
    for (const { code } of LEFT_OUT) expect(codes.has(code)).toBe(false);
    expect(stations.find((s) => s.name === "Founders' Memorial")).toBeUndefined();
  });

  it('includes Circle Line Stage 6, which opened on 12 July 2026', () => {
    expect(byId('keppel').codes).toEqual(['CC30']);
    expect(byId('cantonment').codes).toEqual(['CC31']);
    expect(byId('prince-edward-road').codes).toEqual(['CC32']);
  });

  it('handles every code that is in one file but not the other', () => {
    const { onlyInShapes, onlyInNames } = diffCodes(shapes, names);
    const handled = new Set([...LEFT_OUT.map((l) => l.code), ...EXTRA_NAMES.map((x) => x.code)]);
    for (const code of onlyInShapes) expect(handled.has(code), code).toBe(true);
    // These codes share a polygon labelled with another code of the same station.
    expect(onlyInNames).toEqual(['NE1', 'TE9', 'TE11', 'TE14', 'TE17', 'TE20']);
    const codes = new Set(stations.flatMap((s) => s.codes));
    for (const code of onlyInNames) expect(codes.has(code), code).toBe(true);
  });

  it('throws on a shapefile code that is neither named nor left out', () => {
    const shape: ShapeRecord = { codes: ['ZZ9'], lineLabel: 'X', area: 1, n: 38744, e: 28001 };
    expect(() => buildStations([shape], new Map())).toThrow(/ZZ9/);
  });

  it('keeps one entry per left-out code, each with a reason', () => {
    expect(new Set(LEFT_OUT.map((l) => l.code)).size).toBe(LEFT_OUT.length);
    for (const l of LEFT_OUT) expect(l.reason.length).toBeGreaterThan(10);
  });
});

describe('helpers', () => {
  it('makes slugs from names', () => {
    expect(slug('Dhoby Ghaut')).toBe('dhoby-ghaut');
    expect(slug('one-north')).toBe('one-north');
    expect(slug("Founders' Memorial")).toBe('founders-memorial');
  });

  it('maps code prefixes to lines', () => {
    expect(lineOf('CG2')).toBe('EWL');
    expect(lineOf('CE1')).toBe('CCL');
    expect(lineOf('STC')).toBe('SKLRT');
    expect(lineOf('PTC')).toBe('PGLRT');
    expect(lineOf('TE22A')).toBe('TEL');
    expect(() => lineOf('JS1')).toThrow();
  });

  it('sorts codes by letters, then by number', () => {
    expect(sortCodes(['DT16', 'CE1'])).toEqual(['CE1', 'DT16']);
    expect(sortCodes(['CC10', 'CC9'])).toEqual(['CC9', 'CC10']);
  });
});

describe('stations.json', () => {
  it('formats a file that parses back to the same data', () => {
    const file: StationsFile = { source: 'test', generated: '2026-12-13', stations };
    expect(JSON.parse(formatStationsFile(file))).toEqual(file);
  });

  it('is up to date with the raw LTA files', () => {
    const file = JSON.parse(readFileSync(OUT_PATH, 'utf8')) as StationsFile;
    expect(file.source).toMatch(/LTA DataMall/);
    expect(file.generated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(file.stations).toEqual(stations);
  });
});
