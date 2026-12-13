// Turns OpenStreetMap map elements near a station into places to eat:
// a name, a kind, walking minutes and a position.
//
// How Singapore's OpenStreetMap data tags places to eat (checked on
// 2026-12-13 with an Overpass query over all of Singapore):
// - Hawker centres, food courts and kopitiams (coffee shops with food
//   stalls) are almost all `amenity=food_court`. Only the name tells them
//   apart: "... Food Centre", "... Hawker Centre", "Koufu", "Kimly
//   Coffeeshop", "... Eating House". No element used a `hawker=*` tag.
// - Some hawker centres are `amenity=marketplace` ("... Market & Food
//   Centre") or only a building with that name. Plain wet markets are also
//   `amenity=marketplace`, but they are not places to eat.
// - `cuisine=coffee_shop` on a cafe is not a sign of a kopitiam: Starbucks,
//   Toast Box and other cafe chains use it. On a restaurant or food court
//   it is ("Kim San Leng", "KS21").
import type { FoodKind, FoodPlace } from '../../src/lib/types.ts';
import { partQuery, type OverpassElement } from '../lib/overpass.ts';

/** Search radius around each station, in metres. */
export const RADIUS_M = 400;
/** Most places kept per station. */
export const MAX_PLACES = 8;
/** Two places with the same name closer than this are one place. */
export const DUPLICATE_M = 50;
/** Walking speed: 5 km/h, in metres per minute. */
export const WALK_M_PER_MIN = 5000 / 60;
/** Streets are not straight: the walk is taken as 1.3 × the straight line. */
export const DETOUR = 1.3;

/** Kinds in ranking order: hawker centres and food courts first. */
export const KIND_ORDER: FoodKind[] = ['hawker centre', 'food court', 'kopitiam', 'restaurant', 'cafe', 'fast food'];

/**
 * The Overpass statements for places to eat within RADIUS_M of a point,
 * without the settings line. `out tags center` gives a centre for ways.
 */
export function foodQueryBody(lat: number, lng: number, radius = RADIUS_M): string {
  const around = `around:${radius},${lat},${lng}`;
  return [
    '(',
    `  nwr["amenity"~"^(restaurant|cafe|fast_food|food_court|marketplace)$"](${around});`,
    `  nwr["building"]["name"~"hawker cent|food cent",i](${around});`,
    ');',
    'out tags center;',
  ].join('\n');
}

/** The full query for one point, as saved in its cache file. */
export function foodQuery(lat: number, lng: number, radius = RADIUS_M): string {
  return partQuery(foodQueryBody(lat, lng, radius));
}

/** Distance in metres between two points (haversine). */
export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Walking minutes for a straight-line distance: × 1.3 at 5 km/h, rounded up, at least 1. */
export function walkMinutes(metres: number): number {
  // The small number stops a rounding error, such as 2.0000000001, from
  // adding a whole minute.
  return Math.max(1, Math.ceil((metres * DETOUR) / WALK_M_PER_MIN - 1e-9));
}

// Name patterns, tested in this order.
const HAWKER_NAME = /hawker cent(re|er)|food cent(re|er)|market (and|&) food|food market/i;
const KOPITIAM_NAME = /kopitiam|kopi tiam|coffee ?shop|kedai kopi|eating house|咖啡店|kafei dian/i;
// Some food courts are mapped as restaurants, with names like "Food court".
const FOOD_COURT_NAME = /food ?court|food hall/i;

/**
 * The kind of place, or undefined when the element is not a place to eat
 * (for example a wet market).
 */
export function classify(tags: Record<string, string>, name: string): FoodKind | undefined {
  const amenity = tags.amenity;
  const eatery = ['food_court', 'restaurant', 'cafe', 'fast_food'].includes(amenity ?? '');
  const hawkerTag = tags.hawker === 'yes' || tags.hawker_centre === 'yes';
  if (hawkerTag || HAWKER_NAME.test(name)) {
    // A marketplace or building only counts when its name says it has food.
    if (eatery || amenity === 'marketplace' || tags.building) return 'hawker centre';
  }
  if (amenity === 'marketplace' || !eatery) return undefined;
  if (KOPITIAM_NAME.test(name)) return 'kopitiam';
  // A restaurant or food court with coffee_shop cuisine is a kopitiam, for
  // example "Kim San Leng". A cafe with it is not (Starbucks).
  const coffeeShop = (tags.cuisine ?? '').split(';').some((c) => c.trim() === 'coffee_shop');
  if (coffeeShop && (amenity === 'restaurant' || amenity === 'food_court')) return 'kopitiam';
  if (FOOD_COURT_NAME.test(name)) return 'food court';
  switch (amenity) {
    case 'food_court':
      return 'food court';
    case 'restaurant':
      return 'restaurant';
    case 'cafe':
      return 'cafe';
    case 'fast_food':
      return 'fast food';
  }
  return undefined;
}

// Names that only say what kind of place it is. They do not help anyone
// find the place, so they count as no name. "Kopitiam" is not here: it is
// also a chain's name.
const GENERIC_NAME =
  /^(food ?court|coffee ?shop|coffeeshop|canteen|restaurant|cafe|café|hawker( centre)?|food centre|eating house|kedai kopi|food stall|stall)$/i;

/**
 * The name to show. Uses `name`, or `name:en` when `name` has no Latin
 * letters (for example a name in Chinese only). Undefined when there is no
 * name, or the name only says the kind, such as "Food court".
 */
export function placeName(tags: Record<string, string>): string | undefined {
  const name = tags.name?.trim();
  const en = tags['name:en']?.trim();
  const chosen = name && /[a-z]/i.test(name) ? name : en || name;
  if (!chosen || GENERIC_NAME.test(chosen)) return undefined;
  return chosen;
}

/** A place to eat with its exact distance, before ranking. */
export interface Candidate extends FoodPlace {
  metres: number;
}

/** The position of an element: a node's own, or a way's or relation's centre. */
function position(el: OverpassElement): { lat: number; lng: number } | undefined {
  if (el.lat !== undefined && el.lon !== undefined) return { lat: el.lat, lng: el.lon };
  if (el.center) return { lat: el.center.lat, lng: el.center.lon };
  return undefined;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Turns map elements into places to eat near a station. Leaves out
 * elements with no name, elements that are not places to eat, and elements
 * whose position is more than `radius` metres from the station.
 */
export function toCandidates(
  elements: OverpassElement[],
  station: { lat: number; lng: number },
  radius = RADIUS_M,
): Candidate[] {
  const out: Candidate[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = placeName(tags);
    if (!name) continue;
    const kind = classify(tags, name);
    if (!kind) continue;
    const pos = position(el);
    if (!pos) continue;
    // The query finds ways that touch the circle. Their centre can be
    // outside it, so the distance is checked again from the centre.
    const metres = distanceMetres(station, pos);
    if (metres > radius) continue;
    out.push({ name, kind, walkMinutes: walkMinutes(metres), lat: round6(pos.lat), lng: round6(pos.lng), metres });
  }
  return out;
}

/** Sort order: kind (hawker centres first), then walking minutes, then name. */
export function comparePlaces(a: FoodPlace, b: FoodPlace): number {
  return (
    KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
    a.walkMinutes - b.walkMinutes ||
    a.name.localeCompare(b.name, 'en') ||
    a.lat - b.lat ||
    a.lng - b.lng
  );
}

/**
 * Ranks places, drops duplicates and keeps at most `max`. A duplicate has
 * the same name as a better-ranked place within DUPLICATE_M metres,
 * ignoring case, spaces and words like "Market and Food Centre". For
 * example, a hawker centre mapped as both a building and a point.
 */
export function rankPlaces(candidates: Candidate[], max = MAX_PLACES): FoodPlace[] {
  const sorted = [...candidates].sort(comparePlaces);
  const kept: Candidate[] = [];
  // Words like "Market and Food Centre" are left out of the comparison, so
  // "Hong Lim Food Centre" and "Hong Lim Market and Food Centre" match.
  const key = (name: string) => {
    const words = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const core = words.replace(/\b(market|and|food|hawker|centre|center|court)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return core || words;
  };
  for (const c of sorted) {
    const dup = kept.some((k) => key(k.name) === key(c.name) && distanceMetres(k, c) <= DUPLICATE_M);
    if (dup) continue;
    kept.push(c);
    if (kept.length === max) break;
  }
  // Fixed key order, so the output file is stable.
  return kept.map(({ name, kind, walkMinutes, lat, lng }) => ({ name, kind, walkMinutes, lat, lng }));
}

/** All steps for one station: map elements in, ranked places out. */
export function placesNear(elements: OverpassElement[], station: { lat: number; lng: number }): FoodPlace[] {
  return rankPlaces(toCandidates(elements, station));
}
