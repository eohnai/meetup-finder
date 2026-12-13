// Builds public/data/network.json: which stations are next to each other on
// each line, the train service of each pair, the ride minutes between them, the 5-minute change of train,
// and a track shape for each pair.
//
// Reads the saved GTFS feed (data/raw/gtfs-train.zip) and never downloads
// it: run `npm run data:gtfs` for a new feed. Reads the saved OpenStreetMap
// tracks (data/raw/osm-rail.json), and fetches them once if that file is
// missing.
//
// Run with `npm run data:network`. See data/raw/README.md for the sources.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { StationsFile } from '../src/lib/types.ts';
import { GTFS_ZIP_PATH, readGtfsZip } from './lib/gtfs.ts';
import { PATTERN_TOLERANCE, buildNetwork, formatNetworkFile } from './network/build.ts';
import { loadOsmRail } from './network/osm.ts';

export const STATIONS_PATH = 'public/data/stations.json';
export const OUT_PATH = 'public/data/network.json';

/** Today's date in Singapore, as YYYY-MM-DD. */
function todayInSingapore(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date());
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

async function main(): Promise<void> {
  if (!existsSync(GTFS_ZIP_PATH)) throw new Error(`${GTFS_ZIP_PATH} is missing. Run npm run data:gtfs first.`);
  const { stations } = JSON.parse(readFileSync(STATIONS_PATH, 'utf8')) as StationsFile;
  const files = readGtfsZip();
  const osm = await loadOsmRail();
  const { file, report } = buildNetwork(stations, files, osm, todayInSingapore());

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  const text = formatNetworkFile(file);
  writeFileSync(OUT_PATH, text);

  const r = report;
  console.log(`GTFS feed valid ${r.feedDates.start} to ${r.feedDates.end}. ${r.weekdayTrips} weekday trips.`);
  console.log(
    `Stops: ${r.stopMatch.stationByStop.size} matched, ${r.stopMatch.unmatched.length} unmatched, ` +
      `${r.stopMatch.aliased.length} matched through a code alias (${[...new Set(r.stopMatch.aliased.map((a) => a.code))].join(', ')}).`,
  );
  if (r.skips.length > 0) {
    console.log(`Weekday trips that skip stops (ridden along the line in the check):`);
    for (const s of r.skips) console.log(`  ${s.trip}: ${s.line} ${s.from} to ${s.to}, ${s.minutes} min`);
  }
  console.log(
    `Distance estimate tuned on ${file.edges.filter((e) => e.source === 'gtfs').length} GTFS edges: ` +
      `MRT ${r.tuned.MRT.speed.toFixed(1)} km/h + ${(r.tuned.MRT.stopMinutes * 60).toFixed(0)} s, ` +
      `LRT ${r.tuned.LRT.speed.toFixed(1)} km/h + ${(r.tuned.LRT.stopMinutes * 60).toFixed(0)} s. ` +
      `Within ±1 min on ${pct(r.accuracyAfter)} of GTFS edges (${pct(r.accuracyBefore)} before tuning).`,
  );
  const failed = r.patterns.filter((p) => !p.ok);
  console.log(
    `Timetable check: ${r.patterns.length - failed.length} of ${r.patterns.length} weekday stop patterns ` +
      `within ±${PATTERN_TOLERANCE} min of their median trip time.`,
  );
  for (const f of failed) {
    const p = f.pattern;
    console.log(
      `  FAIL ${p.line} ${p.stations[0]} to ${p.stations[p.stations.length - 1]} (${p.stations.length} stops, ` +
        `${p.trips} trip${p.trips === 1 ? '' : 's'}): timetable ${p.medianMinutes} min, network ${f.networkMinutes ?? 'no route'} min`,
    );
  }
  console.log(`Services (${r.services.length}): ${r.services.map((s) => `${s.service} ${s.edges}`).join(', ')}`);
  console.log(`Wrote ${file.edges.length} edges to ${OUT_PATH} (${(text.length / 1024).toFixed(0)} KB).`);
  console.log(
    `Edges using the distance estimate: ${r.estimated.length}${r.estimated.length ? `: ${r.estimated.join('; ')}` : ''}`,
  );
  console.log(
    `Edges with a straight-line shape: ${r.straight.length}` +
      (r.straight.length ? `: ${r.straight.map((s) => `${s.edge} (${s.reason})`).join('; ')}` : ''),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
