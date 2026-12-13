// Downloads LTA DataMall's GTFS Schedule (Train) feed into
// data/raw/gtfs-train.zip and prints the dates it is valid for.
//
// The DataMall account key comes from LTA_ACCOUNT_KEY in .env (git ignores
// .env). Only this script reads the key, and it never prints or saves it.
// DataMall answers with JSON that holds a short-lived download link, and the
// ZIP comes from that link.
//
// Run with `npm run data:gtfs`. See data/raw/README.md for the source and licence.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GTFS_ZIP_PATH, table, unzipGtfs, validDates } from './lib/gtfs.ts';

export const API_URL = 'https://datamall2.mytransport.sg/ltaodataservice/GTFSScheduleTrain';

/** Picks the download link out of DataMall's JSON answer. */
export function downloadLink(payload: unknown): string {
  const value = (payload as { value?: unknown })?.value;
  const entry = Array.isArray(value) ? value[0] : value;
  const link = (entry as { link?: unknown; Link?: unknown } | undefined)?.link ?? (entry as { Link?: unknown })?.Link;
  if (typeof link !== 'string' || !/^https?:\/\//.test(link)) {
    throw new Error('DataMall answered, but its JSON has no download link in value[0].link');
  }
  return link;
}

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const key = process.env.LTA_ACCOUNT_KEY?.trim();
  if (!key) throw new Error('LTA_ACCOUNT_KEY is not set. Put it in .env.');

  console.log('Asking DataMall for the GTFS Schedule (Train) feed...');
  const res = await fetch(API_URL, { headers: { AccountKey: key, accept: 'application/json' } });
  if (!res.ok) throw new Error(`DataMall refused the request: HTTP ${res.status} ${res.statusText}`);
  const type = res.headers.get('content-type') ?? '';

  let zip: Uint8Array;
  if (type.includes('json')) {
    // The usual answer: JSON with a download link. The link is not printed.
    const link = downloadLink(await res.json());
    const file = await fetch(link);
    if (!file.ok) throw new Error(`Feed download failed: HTTP ${file.status} ${file.statusText}`);
    zip = new Uint8Array(await file.arrayBuffer());
  } else {
    // Some APIs send the ZIP itself.
    zip = new Uint8Array(await res.arrayBuffer());
  }
  if (zip[0] !== 0x50 || zip[1] !== 0x4b) throw new Error(`The download is not a ZIP file (content type ${type})`);

  // Check that it reads as a GTFS feed before saving it.
  const files = unzipGtfs(zip);
  for (const name of ['stops.txt', 'trips.txt', 'stop_times.txt']) {
    if (!files.has(name)) throw new Error(`The ZIP has no ${name}. Files: ${[...files.keys()].join(', ')}`);
  }
  mkdirSync(dirname(GTFS_ZIP_PATH), { recursive: true });
  writeFileSync(GTFS_ZIP_PATH, zip);

  const dates = validDates(files);
  const info = table(files, 'feed_info.txt')[0];
  console.log(`Saved ${GTFS_ZIP_PATH} (${(zip.length / 1024 / 1024).toFixed(1)} MB).`);
  console.log(`Files: ${[...files.keys()].join(', ')}`);
  if (info?.feed_version) console.log(`Feed version: ${info.feed_version}`);
  console.log(`Valid from ${dates.start} to ${dates.end} (from ${dates.from}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
