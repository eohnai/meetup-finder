// A small client for the OpenStreetMap Overpass API, used by the food script.
//
// - It tries each server in turn. A failed request, a timeout, a status that
//   is not 200, or a body that is not an Overpass JSON answer moves it on to
//   the next server. Some servers answer 200 with an HTML error page, so the
//   status alone is not enough.
// - When every server fails, it waits and tries the whole list again, up to
//   `rounds` times.
// - Each good answer is saved to a cache file. When the cache file exists and
//   was made by the same query, it is returned without any network call.
// - Live calls run one at a time, with a pause between them, to be polite to
//   the public servers.
// - `queryMany` sends several small queries in one request and saves each
//   part's answer to its own cache file. Fewer requests matter when the
//   public servers are busy.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const DEFAULT_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  // VK Maps' public mirror. Its data was current when checked on 2026-12-13.
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

/** A generic name, with no personal details, sent as the User-Agent. */
export const USER_AGENT = 'meetup-finder-build-script';

/** One map element in an Overpass JSON answer. */
export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  /** Nodes have lat and lon. */
  lat?: number;
  lon?: number;
  /** Ways and relations have a centre when the query asks for `out center`. */
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/** An Overpass JSON answer. */
export interface OverpassResponse {
  osm3s?: { timestamp_osm_base?: string; copyright?: string };
  /** Set when the server hit a problem, such as a timeout part way. */
  remark?: string;
  elements: OverpassElement[];
}

/** What a cache file holds. */
export interface CachedResponse {
  /** The query text. A different query makes the file out of date. */
  query: string;
  /** The server that answered. */
  server: string;
  /** When the answer was fetched, as an ISO date and time. */
  fetched: string;
  /** Set when the answer came from one request for several parts: how many. */
  batchSize?: number;
  response: OverpassResponse;
}

/** One part of a `queryMany` request. */
export interface QueryPart {
  /** Overpass statements, ending with an `out` statement, without the settings line. */
  body: string;
  cachePath: string;
}

/** The settings line for one part asked on its own. */
export const PART_SETTINGS = '[out:json][timeout:60];';
/** The settings line for a request with several parts. */
export const BATCH_SETTINGS = '[out:json][timeout:180];';

/** The query for one part asked on its own. Saved in the part's cache file. */
export function partQuery(body: string): string {
  return `${PART_SETTINGS}\n${body}`;
}

/**
 * One query for several parts. After each part's own output, a `make`
 * statement adds a marker element, so the answer can be split again.
 */
export function batchQuery(bodies: string[]): string {
  return [BATCH_SETTINGS, ...bodies.map((body, i) => `${body}\nmake part index="${i}";\nout;`)].join('\n');
}

/** Splits a `batchQuery` answer at its markers, giving the elements of each part. */
export function splitBatch(elements: OverpassElement[], count: number): OverpassElement[][] {
  const parts: OverpassElement[][] = [];
  let current: OverpassElement[] = [];
  for (const el of elements) {
    if ((el.type as string) !== 'part') {
      current.push(el);
      continue;
    }
    if (el.tags?.index !== String(parts.length)) {
      throw new Error(`marker ${el.tags?.index} found where part ${parts.length} was expected`);
    }
    parts.push(current);
    current = [];
  }
  if (parts.length !== count || current.length > 0) {
    throw new Error(`answer has ${parts.length} complete parts, expected ${count}`);
  }
  return parts;
}

/**
 * The reason a batch answer is not usable, or undefined when it is. An
 * answer is not usable when its markers do not split it into `count` parts,
 * or when every part of a batch of 2 or more is empty: that is far more
 * likely a server with missing data than 2 or more places with nothing
 * nearby. A single empty part is kept, because some places really have
 * nothing nearby.
 */
export function checkBatch(response: OverpassResponse, count: number): string | undefined {
  let parts: OverpassElement[][];
  try {
    parts = splitBatch(response.elements, count);
  } catch (err) {
    return (err as Error).message;
  }
  if (count >= 2 && parts.every((p) => p.length === 0)) return `all ${count} parts are empty`;
  return undefined;
}

/** Saves an answer to a cache file, without extra spaces to keep the file small. */
export function writeCache(path: string, cached: CachedResponse): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cached) + '\n');
}

export interface OverpassOptions {
  servers?: string[];
  /** Time limit for one request, in milliseconds. */
  timeoutMs?: number;
  /** Pause before each live call after the first, in milliseconds. */
  pauseMs?: number;
  /** How many times to try the whole server list before giving up. */
  rounds?: number;
  /** Wait between rounds, in milliseconds. It doubles each round. */
  roundWaitMs?: number;
  /** For tests: a stand-in for the global fetch. */
  fetch?: typeof fetch;
  /** For tests: a stand-in for waiting. */
  sleep?: (ms: number) => Promise<void>;
  /** For tests: a fixed clock. */
  now?: () => Date;
  /** Progress messages. Silent when not given. */
  log?: (message: string) => void;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Thrown when every server failed in every round. */
export class OverpassError extends Error {
  constructor(
    message: string,
    readonly failures: string[],
  ) {
    super(message);
    this.name = 'OverpassError';
  }
}

/**
 * Checks that a body is an Overpass JSON answer with complete data.
 * Returns the parsed answer, or a reason it is not usable.
 */
export function parseOverpassBody(body: string): OverpassResponse | string {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return `not JSON: ${body.slice(0, 80).replace(/\s+/g, ' ')}`;
  }
  if (typeof data !== 'object' || data === null || !Array.isArray((data as OverpassResponse).elements)) {
    return 'JSON without an elements list';
  }
  const remark = (data as OverpassResponse).remark;
  // A remark such as "runtime error: Query timed out" means the data may be
  // cut short, so it is not saved.
  if (remark && /error|timed out|out of memory/i.test(remark)) {
    return `server remark: ${remark}`;
  }
  return data as OverpassResponse;
}

/** Reads a cache file. Returns undefined when it is missing or made by a different query. */
export function readCache(path: string, query: string): CachedResponse | undefined {
  if (!existsSync(path)) return undefined;
  const cached = JSON.parse(readFileSync(path, 'utf8')) as CachedResponse;
  if (cached.query !== query) return undefined;
  return cached;
}

export class OverpassClient {
  /** Answers read from cache files. */
  cacheHits = 0;
  /** Answers fetched from a server. */
  liveCalls = 0;
  /** Failed requests, one per server tried. */
  failures = 0;

  private readonly servers: string[];
  private readonly timeoutMs: number;
  private readonly pauseMs: number;
  private readonly rounds: number;
  private readonly roundWaitMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => Date;
  private readonly log: (message: string) => void;
  private calledBefore = false;

  constructor(options: OverpassOptions = {}) {
    this.servers = options.servers ?? DEFAULT_SERVERS;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.pauseMs = options.pauseMs ?? 1_000;
    this.rounds = options.rounds ?? 5;
    this.roundWaitMs = options.roundWaitMs ?? 30_000;
    this.fetchFn = options.fetch ?? fetch;
    this.sleep = options.sleep ?? realSleep;
    this.now = options.now ?? (() => new Date());
    this.log = options.log ?? (() => {});
    if (this.servers.length === 0) throw new Error('no Overpass servers given');
  }

  /**
   * Runs a query. Returns the saved answer from `cachePath` when there is
   * one for the same query. Otherwise asks the servers and saves the answer.
   */
  async query(query: string, cachePath: string): Promise<CachedResponse> {
    const cached = readCache(cachePath, query);
    if (cached) {
      this.cacheHits++;
      return cached;
    }
    const answer = await this.fetchFromServers(query);
    writeCache(cachePath, answer);
    return answer;
  }

  /**
   * Answers several parts. Parts with a saved answer for the same query are
   * read from their cache files. The rest are sent in one request, and each
   * part's answer is saved to its own cache file, with the query it would
   * have on its own (`partQuery`).
   */
  async queryMany(parts: QueryPart[]): Promise<CachedResponse[]> {
    const results: (CachedResponse | undefined)[] = parts.map((p) => readCache(p.cachePath, partQuery(p.body)));
    this.cacheHits += results.filter(Boolean).length;
    const missing = parts.map((_, i) => i).filter((i) => !results[i]);
    if (missing.length > 0) {
      const answer = await this.fetchFromServers(batchQuery(missing.map((i) => parts[i].body)), (response) =>
        checkBatch(response, missing.length),
      );
      const split = splitBatch(answer.response.elements, missing.length);
      missing.forEach((partIndex, j) => {
        const part = parts[partIndex];
        const cached: CachedResponse = {
          query: partQuery(part.body),
          server: answer.server,
          fetched: answer.fetched,
          batchSize: missing.length,
          response: { ...answer.response, elements: split[j] },
        };
        writeCache(part.cachePath, cached);
        results[partIndex] = cached;
      });
    }
    return results as CachedResponse[];
  }

  /**
   * Asks each server in turn until one gives a usable answer. `check` can
   * reject an answer by giving a reason. A rejected answer counts as a
   * failure, and the next server is tried.
   */
  async fetchFromServers(
    query: string,
    check: (response: OverpassResponse) => string | undefined = () => undefined,
  ): Promise<CachedResponse> {
    const failures: string[] = [];
    for (let round = 0; round < this.rounds; round++) {
      if (round > 0) {
        const wait = this.roundWaitMs * 2 ** (round - 1);
        this.log(`  every server failed, waiting ${Math.round(wait / 1000)} s before round ${round + 1}`);
        await this.sleep(wait);
      }
      for (const server of this.servers) {
        if (this.calledBefore) await this.sleep(this.pauseMs);
        this.calledBefore = true;
        const tried = await this.tryServer(server, query);
        const result = typeof tried === 'string' ? tried : (check(tried) ?? tried);
        if (typeof result === 'string') {
          this.failures++;
          failures.push(`${server}: ${result}`);
          this.log(`  ${server} failed: ${result}`);
          continue;
        }
        this.liveCalls++;
        return { query, server, fetched: this.now().toISOString(), response: result };
      }
    }
    throw new OverpassError(`every Overpass server failed:\n  ${failures.join('\n  ')}`, failures);
  }

  /** One request to one server. Returns the answer, or the reason it failed. */
  private async tryServer(server: string, query: string): Promise<OverpassResponse | string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(server, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: controller.signal,
      });
      // The body is read inside the time limit too, so a server that stops
      // part way also counts as a timeout.
      const body = await res.text();
      if (res.status !== 200) return `HTTP ${res.status}`;
      return parseOverpassBody(body);
    } catch (err) {
      if (controller.signal.aborted) return `timed out after ${this.timeoutMs} ms`;
      return `request failed: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      clearTimeout(timer);
    }
  }
}
