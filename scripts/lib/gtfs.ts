// Reads a GTFS feed from its ZIP file. GTFS is the standard timetable format:
// a ZIP of CSV text files such as stops.txt, trips.txt and stop_times.txt.
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { parseCsv } from './csv.ts';

export const GTFS_ZIP_PATH = 'data/raw/gtfs-train.zip';

export type GtfsRow = Record<string, string>;

/** The text files of a GTFS feed, by file name, e.g. "stops.txt". */
export type GtfsFiles = Map<string, string>;

/** Unzips a GTFS feed into its text files. Folders inside the ZIP are ignored. */
export function unzipGtfs(zip: Uint8Array): GtfsFiles {
  const files: GtfsFiles = new Map();
  for (const [name, bytes] of Object.entries(unzipSync(zip))) {
    if (name.endsWith('/')) continue;
    files.set(name.split('/').pop()!, strFromU8(bytes));
  }
  return files;
}

/** Reads and unzips the saved feed. */
export function readGtfsZip(path: string = GTFS_ZIP_PATH): GtfsFiles {
  return unzipGtfs(readFileSync(path));
}

/** The rows of one file, or [] when the feed has no such file. */
export function table(files: GtfsFiles, name: string): GtfsRow[] {
  const text = files.get(name);
  return text === undefined ? [] : parseCsv(text);
}

/** "20250101" becomes "2025-01-01". */
export function isoDate(gtfsDate: string): string {
  if (!/^\d{8}$/.test(gtfsDate)) throw new Error(`Not a GTFS date: ${gtfsDate}`);
  return `${gtfsDate.slice(0, 4)}-${gtfsDate.slice(4, 6)}-${gtfsDate.slice(6, 8)}`;
}

/**
 * The first and last dates the feed is valid for. feed_info.txt gives them
 * when it has feed_start_date and feed_end_date. Otherwise they are the
 * earliest start and latest end in calendar.txt.
 */
export function validDates(files: GtfsFiles): { start: string; end: string; from: string } {
  const info = table(files, 'feed_info.txt')[0];
  if (info?.feed_start_date && info?.feed_end_date) {
    return { start: isoDate(info.feed_start_date), end: isoDate(info.feed_end_date), from: 'feed_info.txt' };
  }
  const calendar = table(files, 'calendar.txt');
  if (calendar.length === 0) throw new Error('The feed has neither feed dates nor calendar.txt');
  const starts = calendar.map((c) => c.start_date).sort();
  const ends = calendar.map((c) => c.end_date).sort();
  return { start: isoDate(starts[0]), end: isoDate(ends[ends.length - 1]), from: 'calendar.txt' };
}

/** "25:03:10" becomes 90190 seconds. GTFS times may pass 24:00 for trips after midnight. */
export function gtfsSeconds(time: string): number {
  const m = /^(\d+):(\d\d):(\d\d)$/.exec(time.trim());
  if (!m) throw new Error(`Not a GTFS time: ${time}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
