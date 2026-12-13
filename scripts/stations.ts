// Builds public/data/stations.json from LTA's station files in data/raw/.
//
// Two LTA files are joined:
// - The TrainStation shapefile has one polygon per station building, with
//   its station code (STN_NAM) and SVY21 map-grid coordinates. It has no
//   English names.
// - "Train Station Codes and Chinese Names.xls" has one row per station
//   code with its English name.
// Codes that share an English name are one station (an interchange). A
// station's position is the area-weighted centre of all its polygons,
// converted from SVY21 to latitude and longitude.
//
// Run with `npm run data:stations`. See data/raw/README.md for the sources.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as shapefile from 'shapefile';
import type { LineId, Station, StationsFile } from '../src/lib/types.ts';
import { svy21ToLatLng } from './lib/svy21.ts';
import { readXls } from './lib/xls.ts';

export const SHP_PATH = 'data/raw/TrainStation_Sep2026/RapidTransitSystemStation.shp';
export const XLS_PATH = 'data/raw/Train Station Codes and Chinese Names.xls';
export const OUT_PATH = 'public/data/stations.json';
export const SOURCE =
  'LTA DataMall static datasets: TrainStation (Sep 2026) and Train Station Codes and Chinese Names. ' +
  'Contains information from LTA DataMall accessed on 13 Dec 2026, made available under the ' +
  'Singapore Open Data Licence version 1.0.';

/**
 * Every code in the LTA files that the output leaves out, with the reason.
 * This is the only list of left-out codes. Opening status was checked on
 * 2026-12-13.
 */
export const LEFT_OUT: { code: string; reason: string }[] = [
  // Stations that are built but not open.
  { code: 'CC18', reason: 'Bukit Brown: shell station, not open, no opening date (LTA)' },
  {
    code: 'TE10',
    reason:
      'Mount Pleasant: not open, opens when the area is developed, date to be advised ' +
      '(LTA Thomson-East Coast Line page, checked 2026-12-13)',
  },
  {
    code: 'TE21',
    reason:
      'Marina South: not open, opens when the area is developed, date to be advised ' +
      '(LTA Thomson-East Coast Line page, checked 2026-12-13)',
  },
  {
    code: 'TE22A',
    reason:
      "Founders' Memorial: not open, opens with the Founders' Memorial, expected 2028 " +
      '(LTA 2019 news release, landtransportguru.net, checked 2026-12-13)',
  },
  // Depots and facility buildings in the shapefile. They are not passenger
  // stations and have no row in the names file.
  { code: 'BD', reason: 'depot or facility building, not a passenger station' },
  { code: 'BOCC', reason: 'depot or facility building, not a passenger station' },
  { code: 'BPLD', reason: 'depot or facility building, not a passenger station' },
  { code: 'CD', reason: 'depot or facility building, not a passenger station' },
  { code: 'GBD', reason: 'depot or facility building, not a passenger station' },
  { code: 'HSSCT', reason: 'depot or facility building, not a passenger station' },
  { code: 'KCD', reason: 'depot or facility building, not a passenger station' },
  { code: 'MD', reason: 'depot or facility building, not a passenger station' },
  { code: 'SLD', reason: 'depot or facility building, not a passenger station' },
  { code: 'SMD', reason: 'depot or facility building, not a passenger station' },
  { code: 'ST', reason: 'depot or facility building, not a passenger station' },
  { code: 'TD', reason: 'depot or facility building, not a passenger station' },
  { code: 'TSCDTFB', reason: 'depot or facility building, not a passenger station' },
  { code: 'TSFB', reason: 'depot or facility building, not a passenger station' },
  { code: 'UPD', reason: 'depot or facility building, not a passenger station' },
];

/**
 * Open stations that are in the shapefile but missing from the names file,
 * because the names file is older than their opening.
 * Circle Line Stage 6 opened for passenger service on 12 July 2026 (LTA news
 * release "Explore Three New Circle Line Stage 6 Stations on 4 July 2026",
 * June 2026, checked 2026-12-13).
 */
export const EXTRA_NAMES: { code: string; name: string }[] = [
  { code: 'CC30', name: 'Keppel' },
  { code: 'CC31', name: 'Cantonment' },
  { code: 'CC32', name: 'Prince Edward Road' },
];

/** The line for each code prefix. Branch codes belong to their parent line. */
const LINE_BY_PREFIX: Record<string, LineId> = {
  NS: 'NSL',
  EW: 'EWL',
  CG: 'EWL',
  NE: 'NEL',
  CC: 'CCL',
  CE: 'CCL',
  DT: 'DTL',
  TE: 'TEL',
  BP: 'BPLRT',
  SE: 'SKLRT',
  SW: 'SKLRT',
  STC: 'SKLRT',
  PE: 'PGLRT',
  PW: 'PGLRT',
  PTC: 'PGLRT',
};
const LINE_ORDER: LineId[] = ['NSL', 'EWL', 'NEL', 'CCL', 'DTL', 'TEL', 'BPLRT', 'SKLRT', 'PGLRT'];
const LRT_LINES = new Set<LineId>(['BPLRT', 'SKLRT', 'PGLRT']);

/** One polygon (or multipolygon) from the shapefile. */
export interface ShapeRecord {
  /** Station codes on the record. Some records hold two, e.g. "EW13 / NS25". */
  codes: string[];
  /** LTA's line label (LIN_NAM). Not used for lines: some labels are wrong. */
  lineLabel: string;
  /** Area in square metres. */
  area: number;
  /** Area-weighted centre in SVY21 metres. */
  n: number;
  e: number;
}

/** A name, code and position record: one per code per polygon. */
export interface CodeRecord {
  code: string;
  /** English name, or undefined when the names file has no row for the code. */
  name: string | undefined;
  lat: number;
  lng: number;
}

/** Trims and collapses spaces, e.g. "Woodlands " becomes "Woodlands". */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

/** "Dhoby Ghaut" becomes "dhoby-ghaut", "Founders' Memorial" becomes "founders-memorial". */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** The line a station code belongs to, e.g. "CE1" gives "CCL". */
export function lineOf(code: string): LineId {
  const line = LINE_BY_PREFIX[code] ?? LINE_BY_PREFIX[code.replace(/\d+[A-Z]?$/, '')];
  if (!line) throw new Error(`Unknown station code prefix: ${code}`);
  return line;
}

/** Sorts codes by letters, then by number: CC1, CE1, DT9, DT16. */
export function sortCodes(codes: Iterable<string>): string[] {
  return [...codes].sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
}

/** Area and area-weighted centre of one ring of [easting, northing] points. */
function ringMoments(ring: number[][]): { area: number; sumE: number; sumN: number } {
  let a2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const cross = x0 * y1 - x1 * y0;
    a2 += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  // The signed area is a2 / 2, and the centre is (cx, cy) / (3 * a2).
  // Return the moments with a positive area, so rings can be added.
  const sign = Math.sign(a2) || 1;
  return { area: (sign * a2) / 2, sumE: (sign * cx) / 6, sumN: (sign * cy) / 6 };
}

/** Area and centre of a polygon: the outer ring minus its holes. */
function polygonMoments(rings: number[][][]): { area: number; sumE: number; sumN: number } {
  const out = { area: 0, sumE: 0, sumN: 0 };
  rings.forEach((ring, i) => {
    const m = ringMoments(ring);
    const s = i === 0 ? 1 : -1;
    out.area += s * m.area;
    out.sumE += s * m.sumE;
    out.sumN += s * m.sumN;
  });
  return out;
}

/** Reads every record of the TrainStation shapefile. */
export async function readShapes(shpPath: string = SHP_PATH): Promise<ShapeRecord[]> {
  const source = await shapefile.open(shpPath, undefined, { encoding: 'utf-8' });
  const out: ShapeRecord[] = [];
  for (;;) {
    const { done, value } = await source.read();
    if (done) break;
    const props = value.properties ?? {};
    const geom = value.geometry;
    let polygons: number[][][][];
    if (geom.type === 'Polygon') polygons = [geom.coordinates];
    else if (geom.type === 'MultiPolygon') polygons = geom.coordinates;
    else throw new Error(`Unexpected geometry ${geom.type} for ${props.STN_NAM}`);

    let area = 0;
    let sumE = 0;
    let sumN = 0;
    for (const rings of polygons) {
      const m = polygonMoments(rings);
      area += m.area;
      sumE += m.sumE;
      sumN += m.sumN;
    }
    out.push({
      codes: String(props.STN_NAM)
        .split('/')
        .map((c) => c.trim())
        .filter(Boolean),
      lineLabel: String(props.LIN_NAM ?? ''),
      area,
      e: sumE / area,
      n: sumN / area,
    });
  }
  return out;
}

/** Reads the names file: station code to English name. */
export function readNames(xlsPath: string = XLS_PATH): Map<string, string> {
  const [sheet] = readXls(xlsPath);
  const header = sheet.rows[0].map((c) => String(c ?? '').trim());
  const codeCol = header.indexOf('stn_code');
  const nameCol = header.indexOf('mrt_station_english');
  if (codeCol < 0 || nameCol < 0) throw new Error(`Names file has an unexpected header: ${header.join(', ')}`);
  const names = new Map<string, string>();
  for (const row of sheet.rows.slice(1)) {
    const code = String(row[codeCol] ?? '').trim();
    const name = cleanName(String(row[nameCol] ?? ''));
    if (!code || !name) continue;
    if (names.has(code) && names.get(code) !== name) {
      throw new Error(`Code ${code} has two names: ${names.get(code)} and ${name}`);
    }
    names.set(code, name);
  }
  return names;
}

/** Joins the two files: one name, code and position record per code per polygon. */
export function codeRecords(shapes: ShapeRecord[], names: Map<string, string>): CodeRecord[] {
  return shapes.flatMap((s) => {
    const { lat, lng } = svy21ToLatLng(s.n, s.e);
    return s.codes.map((code) => ({ code, name: names.get(code), lat, lng }));
  });
}

/** Codes that are in one file but not the other. */
export function diffCodes(
  shapes: ShapeRecord[],
  names: Map<string, string>,
): { onlyInShapes: string[]; onlyInNames: string[] } {
  const shapeCodes = new Set(shapes.flatMap((s) => s.codes));
  return {
    onlyInShapes: sortCodes([...shapeCodes].filter((c) => !names.has(c))),
    onlyInNames: sortCodes([...names.keys()].filter((c) => !shapeCodes.has(c))),
  };
}

/**
 * Merges codes into one record per open station. Codes with the same English
 * name are one station. Throws when a code is not handled on purpose: a
 * shapefile code with no name that is not in LEFT_OUT, or a station with no
 * polygon.
 */
export function buildStations(shapes: ShapeRecord[], names: Map<string, string>): Station[] {
  const leftOut = new Set(LEFT_OUT.map((l) => l.code));
  const allNames = new Map(names);
  for (const { code, name } of EXTRA_NAMES) {
    const known = allNames.get(code);
    if (known && known !== name) throw new Error(`EXTRA_NAMES gives ${code} as ${name}, but LTA says ${known}`);
    allNames.set(code, name);
  }

  interface Group {
    name: string;
    codes: Set<string>;
    area: number;
    sumE: number;
    sumN: number;
  }
  const groups = new Map<string, Group>();
  const groupFor = (name: string): Group => {
    const key = name.toLowerCase();
    let g = groups.get(key);
    if (!g) {
      g = { name, codes: new Set(), area: 0, sumE: 0, sumN: 0 };
      groups.set(key, g);
    } else if (g.name !== name) {
      throw new Error(`Name variants for one station: "${g.name}" and "${name}"`);
    }
    return g;
  };

  for (const [code, name] of allNames) {
    if (!leftOut.has(code)) groupFor(name).codes.add(code);
  }

  for (const shape of shapes) {
    // A polygon counts once per station, even when it holds two codes.
    const touched = new Set<Group>();
    for (const code of shape.codes) {
      if (leftOut.has(code)) continue;
      const name = allNames.get(code);
      if (!name) {
        throw new Error(`Shapefile code ${code} has no English name. Add it to LEFT_OUT or EXTRA_NAMES.`);
      }
      touched.add(groupFor(name));
    }
    for (const g of touched) {
      g.area += shape.area;
      g.sumE += shape.area * shape.e;
      g.sumN += shape.area * shape.n;
    }
  }

  const stations: Station[] = [];
  for (const g of groups.values()) {
    if (g.area === 0) throw new Error(`${g.name} (${[...g.codes].join(', ')}) has no polygon in the shapefile`);
    const { lat, lng } = svy21ToLatLng(g.sumN / g.area, g.sumE / g.area);
    const codes = sortCodes(g.codes);
    const lineSet = new Set(codes.map(lineOf));
    const lines = LINE_ORDER.filter((l) => lineSet.has(l));
    stations.push({
      id: slug(g.name),
      name: g.name,
      codes,
      lines,
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      // An interchange with any MRT line, such as Sengkang, is an MRT station.
      kind: lines.every((l) => LRT_LINES.has(l)) ? 'LRT' : 'MRT',
    });
  }
  stations.sort((x, y) => x.name.localeCompare(y.name, 'en'));

  const ids = new Set(stations.map((s) => s.id));
  if (ids.size !== stations.length) throw new Error('Two stations have the same id');
  return stations;
}

/** Writes the stations file: one station per line, so diffs stay readable. */
export function formatStationsFile(file: StationsFile): string {
  const head = JSON.stringify({ source: file.source, generated: file.generated });
  const rows = file.stations.map((s) =>
    JSON.stringify({ id: s.id, name: s.name, codes: s.codes, lines: s.lines, lat: s.lat, lng: s.lng, kind: s.kind }),
  );
  return `${head.slice(0, -1)},"stations":[\n${rows.join(',\n')}\n]}\n`;
}

/** Today's date in Singapore, as YYYY-MM-DD. */
function todayInSingapore(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date());
}

async function main(): Promise<void> {
  const shapes = await readShapes();
  const names = readNames();
  const { onlyInShapes, onlyInNames } = diffCodes(shapes, names);
  console.log(`Read ${shapes.length} shapefile records and ${names.size} named codes.`);
  console.log(`Only in the shapefile (left out or named in EXTRA_NAMES): ${onlyInShapes.join(', ')}`);
  console.log(`Only in the names file (placed by another code's polygon): ${onlyInNames.join(', ')}`);

  const stations = buildStations(shapes, names);
  const file: StationsFile = { source: SOURCE, generated: todayInSingapore(), stations };
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, formatStationsFile(file));
  const lrt = stations.filter((s) => s.kind === 'LRT').length;
  console.log(
    `Wrote ${stations.length} stations (${stations.length - lrt} MRT, ${lrt} LRT) to ${OUT_PATH}. ` +
      `Left out ${LEFT_OUT.length} codes.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
