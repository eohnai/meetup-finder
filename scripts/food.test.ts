import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FoodFile, Station } from '../src/lib/types';
import { KIND_ORDER, MAX_PLACES, RADIUS_M, distanceMetres, foodQuery, placesNear } from './food/places';
import { partQuery, type CachedResponse } from './lib/overpass';
import { buildFood, cachePath, formatFoodFile, summarize, type QueryRunner } from './food';

// A real Overpass answer for Aljunied (EW9), saved on 2026-12-13.
const FIXTURE = JSON.parse(readFileSync('tests/fixtures/food-aljunied-overpass.json', 'utf8')) as CachedResponse;
const ALJUNIED: Station = {
  id: 'aljunied',
  name: 'Aljunied',
  codes: ['EW9'],
  lines: ['EWL'],
  lat: 1.316432,
  lng: 103.882906,
  kind: 'MRT',
};
const NOWHERE: Station = { ...ALJUNIED, id: 'nowhere', name: 'Nowhere', lat: 1.2, lng: 103.6 };

describe('placesNear on a saved response (Aljunied)', () => {
  const places = placesNear(FIXTURE.response.elements, ALJUNIED);

  it('keeps at most 8 named places, each with a kind and walking minutes', () => {
    expect(places).toHaveLength(MAX_PLACES);
    for (const p of places) {
      expect(p.name.length).toBeGreaterThan(0);
      expect(KIND_ORDER).toContain(p.kind);
      expect(p.walkMinutes).toBeGreaterThanOrEqual(1);
      // 400 m is at most 7 minutes.
      expect(p.walkMinutes).toBeLessThanOrEqual(7);
      expect(distanceMetres(ALJUNIED, p)).toBeLessThanOrEqual(RADIUS_M);
    }
  });

  it('puts food courts before kopitiams and kopitiams before restaurants', () => {
    expect(places.map((p) => `${p.kind}: ${p.name}`)).toEqual([
      'food court: Ji Xiang Vegetarian',
      'food court: Victoria Food Court',
      'kopitiam: Kim San Leng',
      'kopitiam: KS21',
      'kopitiam: Tong Guang Eating House',
      'kopitiam: Yong He Eating House',
      'restaurant: Tian En Vegetarian',
      'restaurant: Choice',
    ]);
  });

  it('leaves out places with no name or a name that only says the kind', () => {
    const names = places.map((p) => p.name);
    expect(names).not.toContain('Foodcourt');
    expect(names).not.toContain('Food court');
  });

  it('leaves out a hawker centre whose centre is more than 400 m away', () => {
    // Sims Vista Market and Food Centre is a building that touches the
    // 400 m circle, but its centre is outside it.
    const way = FIXTURE.response.elements.find((e) => e.tags?.name === 'Sims Vista Market and Food Centre')!;
    expect(distanceMetres(ALJUNIED, { lat: way.center!.lat, lng: way.center!.lon })).toBeGreaterThan(RADIUS_M);
    expect(places.map((p) => p.name)).not.toContain('Sims Vista Market and Food Centre');
  });
});

/** A stand-in for OverpassClient that answers from memory. */
function fakeRunner(answers: Record<string, CachedResponse>): QueryRunner & { asked: string[][] } {
  const asked: string[][] = [];
  return {
    asked,
    async queryMany(parts) {
      asked.push(parts.map((p) => p.cachePath));
      return parts.map((p) => {
        const answer = answers[p.cachePath];
        if (!answer) throw new Error(`no answer for ${p.cachePath}`);
        expect(partQuery(p.body)).toBe(answer.query);
        return answer;
      });
    },
  };
}

describe('buildFood', () => {
  const answers = {
    [cachePath('aljunied', 'cache')]: { ...FIXTURE, query: foodQuery(ALJUNIED.lat, ALJUNIED.lng) },
    [cachePath('nowhere', 'cache')]: {
      query: foodQuery(NOWHERE.lat, NOWHERE.lng),
      server: 'test',
      fetched: '2026-12-01T00:00:00.000Z',
      response: { elements: [] },
    },
  };

  it('gives every station an entry, empty when nothing is nearby', async () => {
    const runner = fakeRunner(answers);
    const file = await buildFood([NOWHERE, ALJUNIED], runner, { cacheDir: 'cache', batchSize: 1 });
    expect(Object.keys(file.stations)).toEqual(['aljunied', 'nowhere']);
    expect(file.stations.nowhere).toEqual([]);
    expect(file.stations.aljunied).toHaveLength(8);
    // One batch per station, because the batch size is 1.
    expect(runner.asked).toEqual([['cache/nowhere.json'], ['cache/aljunied.json']]);
    // The date of the newest saved answer.
    expect(file.generated).toBe(FIXTURE.fetched.slice(0, 10));
    expect(file.source).toMatch(/© OpenStreetMap contributors/);
  });

  it('writes a file that reads back the same, with one station per line', async () => {
    const file = await buildFood([ALJUNIED, NOWHERE], fakeRunner(answers), { cacheDir: 'cache' });
    const text = formatFoodFile(file);
    expect(JSON.parse(text) as FoodFile).toEqual(file);
    expect(text.split('\n').filter((l) => l.startsWith('"aljunied"'))).toHaveLength(1);
    expect(text).not.toMatch(/\n {2}/);
  });

  it('counts stations, places and kinds for the summary', async () => {
    const file = await buildFood([ALJUNIED, NOWHERE], fakeRunner(answers), { cacheDir: 'cache' });
    const s = summarize(file);
    expect(s).toMatchObject({ withPlaces: 1, empty: 1, total: 8 });
    expect(s.perKind).toMatchObject({ 'food court': 2, kopitiam: 4, restaurant: 2, 'hawker centre': 0 });
  });
});
