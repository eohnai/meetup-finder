import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  OverpassClient,
  OverpassError,
  USER_AGENT,
  batchQuery,
  parseOverpassBody,
  partQuery,
  readCache,
  splitBatch,
  type OverpassElement,
} from './overpass';

// A fake Overpass server on localhost. Each path behaves in one way, so one
// server can stand in for several Overpass servers.
const GOOD = { version: 0.6, elements: [{ type: 'node', id: 1, lat: 1.3, lon: 103.8, tags: { name: 'A' } }] };
const requests: { path: string; userAgent?: string; body: string }[] = [];
let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      requests.push({ path: req.url ?? '', userAgent: req.headers['user-agent'], body });
      switch (req.url) {
        case '/fail':
          res.writeHead(504, { 'Content-Type': 'text/plain' }).end('Gateway Timeout: server at capacity');
          return;
        case '/html':
          // Some real servers answer 200 with an HTML error page.
          res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html><p>Error: runtime error</p></html>');
          return;
        case '/remark':
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify({ elements: [], remark: 'runtime error: Query timed out in "query"' }));
          return;
        case '/hang':
          // Never answers. The client's time limit must end the request.
          return;
        case '/batch': {
          // Answers a batchQuery: one node per part, then the part's marker.
          const query = new URLSearchParams(body).get('data') ?? '';
          const count = (query.match(/make part/g) ?? []).length;
          const elements = Array.from({ length: count }, (_, i) => [
            { type: 'node', id: 100 + i, lat: 1.3, lon: 103.8, tags: { name: `P${i}` } },
            { type: 'part', id: i + 1, tags: { index: String(i) } },
          ]).flat();
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ elements }));
          return;
        }
        case '/empty-batch': {
          // Only markers: a server with no data for the area.
          const query = new URLSearchParams(body).get('data') ?? '';
          const count = (query.match(/make part/g) ?? []).length;
          const elements = Array.from({ length: count }, (_, i) => ({ type: 'part', id: i + 1, tags: { index: String(i) } }));
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ elements }));
          return;
        }
        case '/no-markers':
          // An answer that cannot be split into parts.
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(GOOD));
          return;
        case '/ok':
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(GOOD));
          return;
      }
      res.writeHead(404).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

let dir: string;
beforeEach(() => {
  requests.length = 0;
  dir = mkdtempSync(join(tmpdir(), 'overpass-test-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const noSleep = async () => {};
const QUERY = '[out:json];node(1);out;';

describe('OverpassClient', () => {
  it('moves past a failing, a hanging and an HTML-error server to one that works', async () => {
    const client = new OverpassClient({
      servers: [`${base}/fail`, `${base}/hang`, `${base}/html`, `${base}/remark`, `${base}/ok`],
      timeoutMs: 300,
      sleep: noSleep,
      now: () => new Date('2026-12-13T12:00:00Z'),
    });
    const answer = await client.query(QUERY, join(dir, 'a.json'));
    expect(answer.server).toBe(`${base}/ok`);
    expect(answer.response.elements).toEqual(GOOD.elements);
    expect(requests.map((r) => r.path)).toEqual(['/fail', '/hang', '/html', '/remark', '/ok']);
    expect(client.failures).toBe(4);
    expect(client.liveCalls).toBe(1);
  });

  it('sends the query as form data with a generic User-Agent', async () => {
    const client = new OverpassClient({ servers: [`${base}/ok`], sleep: noSleep });
    await client.query(QUERY, join(dir, 'a.json'));
    expect(requests[0].userAgent).toBe(USER_AGENT);
    expect(new URLSearchParams(requests[0].body).get('data')).toBe(QUERY);
  });

  it('saves the answer, and a second run reads it without any request', async () => {
    const path = join(dir, 'nested', 'station.json');
    const first = new OverpassClient({ servers: [`${base}/ok`], sleep: noSleep });
    await first.query(QUERY, path);
    expect(requests).toHaveLength(1);
    expect(readCache(path, QUERY)?.response.elements).toEqual(GOOD.elements);

    // A client with no working server proves no network call is made.
    const second = new OverpassClient({ servers: [`${base}/fail`], sleep: noSleep, rounds: 1 });
    const answer = await second.query(QUERY, path);
    expect(answer.response.elements).toEqual(GOOD.elements);
    expect(requests).toHaveLength(1);
    expect(second.cacheHits).toBe(1);
    expect(second.liveCalls).toBe(0);
  });

  it('fetches again when the saved answer was made by a different query', async () => {
    const path = join(dir, 'a.json');
    writeFileSync(path, JSON.stringify({ query: 'old', server: 'x', fetched: '2020-01-01', response: { elements: [] } }));
    const client = new OverpassClient({ servers: [`${base}/ok`], sleep: noSleep });
    const answer = await client.query(QUERY, path);
    expect(answer.response.elements).toHaveLength(1);
    expect(JSON.parse(readFileSync(path, 'utf8')).query).toBe(QUERY);
  });

  it('tries the whole list again after a wait, then throws when every server fails', async () => {
    const waits: number[] = [];
    const client = new OverpassClient({
      servers: [`${base}/fail`, `${base}/html`],
      rounds: 2,
      pauseMs: 1000,
      roundWaitMs: 5000,
      sleep: async (ms) => void waits.push(ms),
    });
    await expect(client.query(QUERY, join(dir, 'a.json'))).rejects.toBeInstanceOf(OverpassError);
    expect(requests.map((r) => r.path)).toEqual(['/fail', '/html', '/fail', '/html']);
    // A 1 s pause before each call after the first, and a 5 s wait between rounds.
    expect(waits).toEqual([1000, 5000, 1000, 1000]);
  });

  it('pauses between live calls but not before the first', async () => {
    const waits: number[] = [];
    const client = new OverpassClient({ servers: [`${base}/ok`], sleep: async (ms) => void waits.push(ms) });
    await client.query(QUERY, join(dir, 'a.json'));
    await client.query(QUERY, join(dir, 'b.json'));
    expect(waits).toEqual([1000]);
  });
});

describe('queryMany', () => {
  it('sends the parts with no saved answer in one request and saves each part on its own', async () => {
    const parts = ['A', 'B', 'C'].map((name) => ({ body: `node["name"="${name}"];out;`, cachePath: join(dir, `${name}.json`) }));
    // Part B already has a saved answer.
    writeFileSync(
      parts[1].cachePath,
      JSON.stringify({ query: partQuery(parts[1].body), server: 'x', fetched: '2026-01-01', response: { elements: [] } }),
    );
    const client = new OverpassClient({ servers: [`${base}/fail`, `${base}/batch`], sleep: noSleep });
    const answers = await client.queryMany(parts);

    // The failing server was tried first, then one request to the next.
    expect(requests.map((r) => r.path)).toEqual(['/fail', '/batch']);
    expect(client.liveCalls).toBe(1);
    expect(client.cacheHits).toBe(1);
    expect(answers.map((a) => a.response.elements.map((e) => e.tags?.name))).toEqual([['P0'], [], ['P1']]);
    // Each part's file holds the query it would have on its own.
    expect(readCache(parts[0].cachePath, partQuery(parts[0].body))?.response.elements[0].tags?.name).toBe('P0');
    expect(readCache(parts[2].cachePath, partQuery(parts[2].body))?.batchSize).toBe(2);

    // A second run makes no request.
    requests.length = 0;
    const again = new OverpassClient({ servers: [`${base}/fail`], sleep: noSleep, rounds: 1 });
    await again.queryMany(parts);
    expect(requests).toHaveLength(0);
    expect(again.cacheHits).toBe(3);
  });
});

describe('queryMany with bad batch answers', () => {
  it('moves on from a server whose answer cannot be split or has every part empty', async () => {
    const parts = ['A', 'B'].map((name) => ({ body: `node["name"="${name}"];out;`, cachePath: join(dir, `${name}.json`) }));
    const client = new OverpassClient({
      servers: [`${base}/no-markers`, `${base}/empty-batch`, `${base}/batch`],
      sleep: noSleep,
    });
    const answers = await client.queryMany(parts);
    expect(requests.map((r) => r.path)).toEqual(['/no-markers', '/empty-batch', '/batch']);
    expect(client.failures).toBe(2);
    expect(answers.map((a) => a.server)).toEqual([`${base}/batch`, `${base}/batch`]);
    expect(answers.map((a) => a.response.elements.length)).toEqual([1, 1]);
  });

  it('keeps a single part that is empty, because a place can have nothing nearby', async () => {
    const parts = [{ body: 'node["name"="A"];out;', cachePath: join(dir, 'A.json') }];
    const client = new OverpassClient({ servers: [`${base}/empty-batch`], sleep: noSleep });
    const [answer] = await client.queryMany(parts);
    expect(answer.response.elements).toEqual([]);
    expect(client.failures).toBe(0);
  });
});

describe('batchQuery and splitBatch', () => {
  it('puts a marker after each part', () => {
    const q = batchQuery(['node(1);out;', 'node(2);out;']);
    expect(q.split('\n')).toEqual([
      '[out:json][timeout:180];',
      'node(1);out;',
      'make part index="0";',
      'out;',
      'node(2);out;',
      'make part index="1";',
      'out;',
    ]);
  });

  it('splits an answer at its markers, and fails when a part is missing', () => {
    const node = (id: number): OverpassElement => ({ type: 'node', id, lat: 1, lon: 1 });
    const marker = (i: number) => ({ type: 'part', id: i + 1, tags: { index: String(i) } }) as unknown as OverpassElement;
    expect(splitBatch([node(1), node(2), marker(0), marker(1), node(3), marker(2)], 3)).toEqual([
      [node(1), node(2)],
      [],
      [node(3)],
    ]);
    expect(() => splitBatch([node(1), marker(0)], 2)).toThrow(/expected 2/);
    expect(() => splitBatch([node(1), marker(1)], 2)).toThrow(/marker/);
  });
});

describe('parseOverpassBody', () => {
  it('accepts an Overpass JSON answer', () => {
    expect(parseOverpassBody(JSON.stringify(GOOD))).toEqual(GOOD);
  });

  it('rejects HTML, JSON with no elements, and answers with an error remark', () => {
    expect(parseOverpassBody('<html>busy</html>')).toMatch(/not JSON/);
    expect(parseOverpassBody('{"a":1}')).toMatch(/elements/);
    expect(parseOverpassBody('{"elements":[],"remark":"runtime error: Query timed out"}')).toMatch(/remark/);
  });
});
