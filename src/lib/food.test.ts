import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFoodSource, foodFor, kindLabel, walkText } from './food';
import type { FoodFile } from './types';

// The real food file, read from disk so the tests need no server.
const FILE = JSON.parse(readFileSync(new URL('../../public/data/food.json', import.meta.url), 'utf8')) as FoodFile;

/** A fake fetch that answers with `file` and counts its calls. */
function fakeFetch(file: unknown = FILE, ok = true) {
  return vi.fn(async (_url: string) => ({ ok, status: ok ? 200 : 404, json: async () => file }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createFoodSource', () => {
  it('returns the places for a station, in the order of the file', async () => {
    const source = createFoodSource('data/food.json', fakeFetch());
    const places = await source.foodFor('boon-keng');
    expect(places.length).toBeGreaterThan(0);
    expect(places.length).toBeLessThanOrEqual(8);
    expect(places).toEqual(FILE.stations['boon-keng']);
    expect(places[0]).toMatchObject({ name: 'Bendemeer Food Center', kind: 'hawker centre', walkMinutes: 3 });
  });

  it('returns [] for a station with no places nearby', async () => {
    const source = createFoodSource('data/food.json', fakeFetch());
    expect(FILE.stations.caldecott).toEqual([]);
    expect(await source.foodFor('caldecott')).toEqual([]);
  });

  it('returns [] for a station that is not in the file', async () => {
    const source = createFoodSource('data/food.json', fakeFetch());
    expect(await source.foodFor('no-such-station')).toEqual([]);
    // A file with a broken entry gives [] too, not an error.
    const broken = createFoodSource('data/food.json', fakeFetch({ source: '', generated: '', stations: { x: null } }));
    expect(await broken.foodFor('x')).toEqual([]);
  });

  it('fetches the file once, even for calls made at the same time', async () => {
    const fetchFile = fakeFetch();
    const source = createFoodSource('data/food.json', fetchFile);
    await Promise.all([source.foodFor('boon-keng'), source.foodFor('farrer-park'), source.foodFor('caldecott')]);
    await source.foodFor('lorong-chuan');
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(fetchFile).toHaveBeenCalledWith('data/food.json');
  });

  it('rejects when the fetch fails, and tries again on the next call', async () => {
    const fetchFile = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockImplementation(fakeFetch());
    const source = createFoodSource('data/food.json', fetchFile);
    await expect(source.foodFor('boon-keng')).rejects.toThrow('HTTP 500');
    expect(await source.foodFor('boon-keng')).toEqual(FILE.stations['boon-keng']);
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });
});

describe('foodFor', () => {
  it('fetches data/food.json once and answers from it', async () => {
    const fetchFile = fakeFetch();
    vi.stubGlobal('fetch', fetchFile);
    const [a, b] = await Promise.all([foodFor('farrer-park'), foodFor('keppel')]);
    expect(a).toEqual(FILE.stations['farrer-park']);
    expect(b).toEqual([]);
    expect(await foodFor('boon-keng')).toEqual(FILE.stations['boon-keng']);
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(fetchFile.mock.calls[0][0]).toMatch(/data\/food\.json$/);
  });
});

describe('labels', () => {
  it('names each kind in sentence case', () => {
    expect(kindLabel('hawker centre')).toBe('Hawker centre');
    expect(kindLabel('food court')).toBe('Food court');
    expect(kindLabel('fast food')).toBe('Fast food');
  });

  it('says "about" for walking minutes', () => {
    expect(walkText(4)).toBe('about 4 min walk');
  });
});
