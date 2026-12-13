// Builds public/data/food.json: up to 8 places to eat within 400 m of each
// station, from OpenStreetMap.
//
// For each station in public/data/stations.json it runs one Overpass query.
// To make fewer requests to the busy public servers, the queries of up to
// BATCH_SIZE stations go in one request. Each station's answer is saved in
// data/raw/food/<station-id>.json, so a second run reads the saved answers
// and makes no network calls. Delete a saved file to fetch that station
// again.
//
// Run with `npm run data:food`. See data/raw/README.md for the source and
// licence.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FoodFile, FoodKind, FoodPlace, Station, StationsFile } from '../src/lib/types.ts';
import { KIND_ORDER, foodQueryBody, placesNear } from './food/places.ts';
import { OverpassClient, type CachedResponse, type QueryPart } from './lib/overpass.ts';

export const STATIONS_PATH = 'public/data/stations.json';
export const CACHE_DIR = 'data/raw/food';
export const OUT_PATH = 'public/data/food.json';
/** Most stations asked in one request. */
export const BATCH_SIZE = 10;
export const SOURCE =
  'OpenStreetMap, queried with the Overpass API. © OpenStreetMap contributors, ' +
  'available under the Open Database Licence (ODbL) 1.0, https://www.openstreetmap.org/copyright.';

/** The saved-answer file for a station. */
export function cachePath(stationId: string, dir = CACHE_DIR): string {
  return join(dir, `${stationId}.json`);
}

/** Something that answers several queries, such as OverpassClient. */
export interface QueryRunner {
  queryMany(parts: QueryPart[]): Promise<CachedResponse[]>;
}

/**
 * Collects places for every station, one query at a time. Every station
 * gets an entry, empty when nothing is nearby. `generated` is the date of
 * the newest saved answer, so rebuilding from saved answers gives the same
 * file.
 */
export async function buildFood(
  stations: Station[],
  client: QueryRunner,
  options: { cacheDir?: string; batchSize?: number; log?: (message: string) => void } = {},
): Promise<FoodFile> {
  const log = options.log ?? (() => {});
  const batchSize = options.batchSize ?? BATCH_SIZE;
  const byStation: Record<string, FoodPlace[]> = {};
  let newest = '';
  for (let start = 0; start < stations.length; start += batchSize) {
    const batch = stations.slice(start, start + batchSize);
    const answers = await client.queryMany(
      batch.map((s) => ({ body: foodQueryBody(s.lat, s.lng), cachePath: cachePath(s.id, options.cacheDir) })),
    );
    batch.forEach((station, i) => {
      const answer = answers[i];
      if (answer.fetched > newest) newest = answer.fetched;
      byStation[station.id] = placesNear(answer.response.elements, station);
    });
    const done = Math.min(start + batchSize, stations.length);
    log(`${String(done).padStart(3)}/${stations.length} stations done (${batch[0].id} to ${batch[batch.length - 1].id})`);
  }
  // Keys sorted by station id, so the output order is stable.
  const sortedStations: Record<string, FoodPlace[]> = {};
  for (const id of Object.keys(byStation).sort()) sortedStations[id] = byStation[id];
  return { source: SOURCE, generated: newest.slice(0, 10), stations: sortedStations };
}

/** The file text: compact, one station per line, keys in a fixed order. */
export function formatFoodFile(file: FoodFile): string {
  const lines = Object.entries(file.stations).map(([id, places]) => `${JSON.stringify(id)}:${JSON.stringify(places)}`);
  return (
    `{"source":${JSON.stringify(file.source)},"generated":${JSON.stringify(file.generated)},"stations":{\n` +
    lines.join(',\n') +
    '\n}}\n'
  );
}

/** Counts for the end-of-run summary. */
export function summarize(file: FoodFile): {
  withPlaces: number;
  empty: number;
  total: number;
  perKind: Record<FoodKind, number>;
} {
  const perKind = Object.fromEntries(KIND_ORDER.map((k) => [k, 0])) as Record<FoodKind, number>;
  let withPlaces = 0;
  let empty = 0;
  let total = 0;
  for (const places of Object.values(file.stations)) {
    if (places.length > 0) withPlaces++;
    else empty++;
    total += places.length;
    for (const p of places) perKind[p.kind]++;
  }
  return { withPlaces, empty, total, perKind };
}

async function main(): Promise<void> {
  const stationsFile = JSON.parse(readFileSync(STATIONS_PATH, 'utf8')) as StationsFile;
  // A batch of 10 stations takes longer than one, so the time limit is long.
  const client = new OverpassClient({ log: console.log, timeoutMs: 200_000 });
  const file = await buildFood(stationsFile.stations, client, { log: console.log });
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, formatFoodFile(file));
  const s = summarize(file);
  console.log(`\nWrote ${OUT_PATH}`);
  console.log(`Stations with places: ${s.withPlaces}, empty stations: ${s.empty}, total places: ${s.total}`);
  console.log(`Per kind: ${KIND_ORDER.map((k) => `${k} ${s.perKind[k]}`).join(', ')}`);
  console.log(
    `Saved responses used: ${client.cacheHits} stations. Live calls: ${client.liveCalls} requests. ` +
      `Failed requests: ${client.failures}.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
