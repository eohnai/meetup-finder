import { describe, expect, it } from 'vitest';
import type { OverpassElement } from '../lib/overpass';
import {
  KIND_ORDER,
  classify,
  distanceMetres,
  foodQuery,
  placeName,
  rankPlaces,
  toCandidates,
  walkMinutes,
  type Candidate,
} from './places';

describe('walkMinutes', () => {
  it('is straight-line distance × 1.3 at 5 km/h, rounded up', () => {
    // 320 m × 1.3 = 416 m, at 83.3 m a minute is 4.99 min, so 5.
    expect(walkMinutes(320)).toBe(5);
    // 400 m × 1.3 = 520 m is 6.24 min, so 7.
    expect(walkMinutes(400)).toBe(7);
    // Exactly 2 minutes stays 2.
    expect(walkMinutes((2 * 5000) / 60 / 1.3)).toBe(2);
  });

  it('is at least 1 minute', () => {
    expect(walkMinutes(0)).toBe(1);
    expect(walkMinutes(5)).toBe(1);
  });
});

describe('distanceMetres', () => {
  it('gives about 111 m for 0.001 degrees of latitude', () => {
    expect(distanceMetres({ lat: 1.3, lng: 103.8 }, { lat: 1.301, lng: 103.8 })).toBeCloseTo(111.2, 0);
  });
});

describe('foodQuery', () => {
  it('asks for places to eat within 400 m, with centres for ways', () => {
    const q = foodQuery(1.35, 103.85);
    expect(q).toContain('[out:json]');
    expect(q).toContain('around:400,1.35,103.85');
    expect(q).toMatch(/restaurant\|cafe\|fast_food\|food_court\|marketplace/);
    expect(q).toContain('out tags center;');
  });
});

describe('classify', () => {
  const c = (tags: Record<string, string>) => classify(tags, placeName(tags) ?? '');

  it('finds hawker centres by name, whatever the amenity', () => {
    expect(c({ amenity: 'food_court', name: 'Amoy Street Food Centre' })).toBe('hawker centre');
    expect(c({ amenity: 'food_court', name: 'Punggol Coast Hawker Centre' })).toBe('hawker centre');
    expect(c({ amenity: 'marketplace', name: 'Teban Market & Food Centre' })).toBe('hawker centre');
    expect(c({ building: 'yes', name: 'Hong Lim Market and Food Centre' })).toBe('hawker centre');
    expect(c({ amenity: 'food_court', name: 'Stall', hawker: 'yes' })).toBe('hawker centre');
  });

  it('leaves out wet markets', () => {
    expect(c({ amenity: 'marketplace', name: 'Bishan Street 11 Wet Market' })).toBeUndefined();
  });

  it('finds kopitiams by name, not by cuisine=coffee_shop', () => {
    expect(c({ amenity: 'food_court', name: 'Kimly Coffeeshop' })).toBe('kopitiam');
    expect(c({ amenity: 'food_court', name: '1080 Eating House' })).toBe('kopitiam');
    expect(c({ amenity: 'food_court', name: 'Kopitiam' })).toBe('kopitiam');
    expect(c({ amenity: 'cafe', name: 'Starbucks', cuisine: 'coffee_shop' })).toBe('cafe');
    expect(c({ amenity: 'restaurant', name: 'Kim San Leng', cuisine: 'coffee_shop' })).toBe('kopitiam');
  });

  it('finds food courts mapped as restaurants by name', () => {
    expect(c({ amenity: 'restaurant', name: 'Victoria Food Court' })).toBe('food court');
    expect(c({ amenity: 'restaurant', name: 'Lau Pa Sat Foodcourt' })).toBe('food court');
  });

  it('maps the other amenities to their kinds', () => {
    expect(c({ amenity: 'food_court', name: 'Koufu' })).toBe('food court');
    expect(c({ amenity: 'restaurant', name: 'Din Tai Fung' })).toBe('restaurant');
    expect(c({ amenity: 'cafe', name: 'Toast Box' })).toBe('cafe');
    expect(c({ amenity: 'fast_food', name: "McDonald's" })).toBe('fast food');
  });
});

describe('placeName', () => {
  it('uses name, or name:en when name has no Latin letters', () => {
    expect(placeName({ name: 'Koufu' })).toBe('Koufu');
    expect(placeName({ name: '喜万年', 'name:en': 'Hei Man Nin' })).toBe('Hei Man Nin');
    expect(placeName({ name: '喜万年' })).toBe('喜万年');
    expect(placeName({ amenity: 'cafe' })).toBeUndefined();
    expect(placeName({ name: '  ' })).toBeUndefined();
  });

  it('treats a name that only says the kind as no name', () => {
    expect(placeName({ name: 'Foodcourt' })).toBeUndefined();
    expect(placeName({ name: 'Coffee Shop' })).toBeUndefined();
    expect(placeName({ name: 'Canteen' })).toBeUndefined();
    expect(placeName({ name: 'Canteen 2' })).toBe('Canteen 2');
    expect(placeName({ name: 'Kopitiam' })).toBe('Kopitiam');
  });
});

describe('toCandidates and rankPlaces', () => {
  const station = { lat: 1.35, lng: 103.85 };
  // 0.001 degrees of latitude is about 111 m.
  const node = (id: number, dLat: number, tags: Record<string, string>): OverpassElement => ({
    type: 'node',
    id,
    lat: station.lat + dLat,
    lon: station.lng,
    tags,
  });

  it('skips places with no name, places too far away, and wet markets', () => {
    const got = toCandidates(
      [
        node(1, 0.001, { amenity: 'cafe' }),
        node(2, 0.004, { amenity: 'cafe', name: 'Far Cafe' }), // about 445 m
        node(3, 0.001, { amenity: 'marketplace', name: 'Wet Market' }),
        node(4, 0.001, { amenity: 'cafe', name: 'Near Cafe' }),
        { type: 'way', id: 5, center: { lat: station.lat, lon: station.lng + 0.002 }, tags: { amenity: 'restaurant', name: 'Way Place' } },
      ],
      station,
    );
    expect(got.map((p) => p.name)).toEqual(['Near Cafe', 'Way Place']);
    expect(got[0].walkMinutes).toBe(2); // 111 m × 1.3 = 145 m, 1.7 min
  });

  it('puts hawker centres and food courts first, then by walking minutes and name, and keeps 8', () => {
    const els = [
      node(1, 0.0005, { amenity: 'fast_food', name: 'Burger' }),
      node(2, 0.0005, { amenity: 'restaurant', name: 'Zebra Restaurant' }),
      node(3, 0.0005, { amenity: 'restaurant', name: 'Apple Restaurant' }),
      node(4, 0.003, { amenity: 'food_court', name: 'Koufu' }),
      node(5, 0.0035, { amenity: 'food_court', name: 'Far Food Centre' }),
      node(6, 0.0005, { amenity: 'cafe', name: 'Cafe One' }),
      node(7, 0.0005, { amenity: 'food_court', name: 'Kimly Coffeeshop' }),
      node(8, 0.002, { amenity: 'restaurant', name: 'Middle Restaurant' }),
      node(9, 0.0005, { amenity: 'cafe', name: 'Cafe Two' }),
      node(10, 0.0005, { amenity: 'fast_food', name: 'Chicken' }),
    ];
    const ranked = rankPlaces(toCandidates(els, station));
    expect(ranked.map((p) => p.name)).toEqual([
      'Far Food Centre',
      'Koufu',
      'Kimly Coffeeshop',
      'Apple Restaurant',
      'Zebra Restaurant',
      'Middle Restaurant',
      'Cafe One',
      'Cafe Two',
    ]);
    // Kinds never go back up the order.
    const ranks = ranked.map((p) => KIND_ORDER.indexOf(p.kind));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('drops a second place with the same name within 50 m, but keeps one further away', () => {
    const cands: Candidate[] = [
      { name: 'Starbucks', kind: 'cafe', walkMinutes: 2, lat: 1.35, lng: 103.85, metres: 100 },
      { name: 'starbucks ', kind: 'cafe', walkMinutes: 2, lat: 1.3502, lng: 103.85, metres: 110 },
      { name: 'Starbucks', kind: 'cafe', walkMinutes: 5, lat: 1.3525, lng: 103.85, metres: 290 },
    ];
    expect(rankPlaces(cands)).toHaveLength(2);
  });

  it('treats "X Food Centre" and "X Market and Food Centre" close together as one place', () => {
    const cands: Candidate[] = [
      { name: 'Hong Lim Food Centre', kind: 'hawker centre', walkMinutes: 4, lat: 1.28528, lng: 103.845981, metres: 280 },
      { name: 'Hong Lim Market and Food Centre', kind: 'hawker centre', walkMinutes: 4, lat: 1.285291, lng: 103.845822, metres: 270 },
      { name: 'Hong Lim Cafe', kind: 'cafe', walkMinutes: 4, lat: 1.2853, lng: 103.8459, metres: 275 },
    ];
    expect(rankPlaces(cands).map((p) => p.name)).toEqual(['Hong Lim Food Centre', 'Hong Lim Cafe']);
  });

  it('writes each place with keys in a fixed order', () => {
    const [p] = rankPlaces(toCandidates([node(1, 0.001, { amenity: 'cafe', name: 'A' })], station));
    expect(Object.keys(p)).toEqual(['name', 'kind', 'walkMinutes', 'lat', 'lng']);
  });
});
