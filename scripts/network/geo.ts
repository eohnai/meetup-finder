// Small geometry helpers for points in Singapore.
//
// Distances use a flat map in metres around Singapore (an equirectangular
// projection). Over 50 km the error is well under 0.1%, which is plenty
// for track shapes and the distance estimate.

export interface LatLng {
  lat: number;
  lng: number;
}

/** A point in metres on the flat map. */
export interface XY {
  x: number;
  y: number;
}

const R = 6371008.8;
const RAD = Math.PI / 180;
/** Singapore's latitude, where the flat map is true to scale. */
const LAT0 = 1.35;
const M_PER_DEG_LAT = R * RAD;
const M_PER_DEG_LNG = R * RAD * Math.cos(LAT0 * RAD);

export function toXY(p: LatLng): XY {
  return { x: p.lng * M_PER_DEG_LNG, y: p.lat * M_PER_DEG_LAT };
}

export function toLatLng(p: XY): LatLng {
  return { lat: p.y / M_PER_DEG_LAT, lng: p.x / M_PER_DEG_LNG };
}

/** Great-circle distance in metres (haversine). */
export function metres(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function dist(a: XY, b: XY): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The nearest point to p on the segment from a to b, and how far along it is (0 at a, 1 at b). */
export function projectOnSegment(p: XY, a: XY, b: XY): { point: XY; t: number; distance: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const point = { x: a.x + t * dx, y: a.y + t * dy };
  return { point, t, distance: dist(p, point) };
}

/** Length of a line through the points, in metres. */
export function lineLength(points: readonly XY[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += dist(points[i - 1], points[i]);
  return sum;
}

/**
 * Douglas-Peucker simplification: drops points that lie within tolerance
 * metres of the line through the points it keeps. The first and last points
 * are always kept.
 */
export function simplify(points: readonly XY[], tolerance: number): XY[] {
  if (points.length <= 2) return [...points];
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let worst = -1;
    let worstDist = tolerance;
    for (let i = first + 1; i < last; i++) {
      const d = projectOnSegment(points[i], points[first], points[last]).distance;
      if (d > worstDist) {
        worst = i;
        worstDist = d;
      }
    }
    if (worst >= 0) {
      keep[worst] = true;
      stack.push([first, worst], [worst, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Rounds to 6 decimal places, about 0.1 m. */
export function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
