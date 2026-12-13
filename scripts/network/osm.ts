// Fetches MRT and LRT track lines from OpenStreetMap once, through the
// Overpass API, and saves the raw answer in data/raw/osm-rail.json, so later
// runs read the file and do not fetch.
//
// The query asks for every metro and light rail track way in and around
// Singapore, with its points (geometry) and its node ids. Shared node ids
// show where two ways join.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const OSM_PATH = 'data/raw/osm-rail.json';

/** Overpass servers to try in turn. */
export const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

/** South, west, north, east: all of Singapore. */
const BBOX = '1.15,103.55,1.48,104.10';

export const OSM_QUERY = `[out:json][timeout:180];
way["railway"~"^(subway|light_rail|monorail)$"](${BBOX});
out body geom;`;

export interface OsmWay {
  type: 'way';
  id: number;
  nodes: number[];
  geometry: { lat: number; lon: number }[];
  tags?: Record<string, string>;
}

export interface OsmFile {
  version?: number;
  generator?: string;
  osm3s?: { timestamp_osm_base?: string; copyright?: string };
  elements: OsmWay[];
}

/** Asks each server in turn until one answers with JSON. */
export async function fetchOsmRail(servers: readonly string[] = OVERPASS_SERVERS): Promise<OsmFile> {
  const errors: string[] = [];
  for (const server of servers) {
    try {
      console.log(`Asking ${server} for rail tracks...`);
      const res = await fetch(server, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'user-agent': 'meetup-finder-build-script',
        },
        body: `data=${encodeURIComponent(OSM_QUERY)}`,
        signal: AbortSignal.timeout(240_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as OsmFile;
      if (!Array.isArray(json.elements) || json.elements.length === 0) throw new Error('no ways in the answer');
      return json;
    } catch (err) {
      errors.push(`${server}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw new Error(`Every Overpass server failed:\n${errors.join('\n')}`);
}

/** Reads the saved OSM file, or fetches it once and saves it when it is missing. */
export async function loadOsmRail(path: string = OSM_PATH): Promise<OsmFile> {
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')) as OsmFile;
  const json = await fetchOsmRail();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(json));
  console.log(`Saved ${path} (${json.elements.length} ways, data from ${json.osm3s?.timestamp_osm_base ?? '?'}).`);
  return json;
}
