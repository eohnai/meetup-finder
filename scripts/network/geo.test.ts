import { describe, expect, it } from 'vitest';
import { lineLength, metres, projectOnSegment, round6, simplify, toLatLng, toXY } from './geo';

describe('geo helpers', () => {
  it('measures about 1.11 km for 0.01 degrees of latitude', () => {
    expect(metres({ lat: 1.3, lng: 103.8 }, { lat: 1.31, lng: 103.8 })).toBeCloseTo(1111.95, 0);
  });

  it('agrees with haversine on the flat map within 0.1% across Singapore', () => {
    const a = { lat: 1.25, lng: 103.62 };
    const b = { lat: 1.45, lng: 104.0 };
    const flat = lineLength([toXY(a), toXY(b)]);
    expect(Math.abs(flat - metres(a, b)) / metres(a, b)).toBeLessThan(0.001);
  });

  it('turns flat-map points back into the same latitude and longitude', () => {
    const p = toLatLng(toXY({ lat: 1.3521, lng: 103.8198 }));
    expect(round6(p.lat)).toBe(1.3521);
    expect(round6(p.lng)).toBe(103.8198);
  });

  it('projects a point onto a segment and clamps to its ends', () => {
    expect(projectOnSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toEqual({
      point: { x: 5, y: 0 },
      t: 0.5,
      distance: 3,
    });
    expect(projectOnSegment({ x: -4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 }).distance).toBe(5);
  });

  it('simplifies a nearly straight line to its ends and keeps a real bend', () => {
    const wobbly = [
      { x: 0, y: 0 },
      { x: 10, y: 1 },
      { x: 20, y: -1 },
      { x: 30, y: 0 },
    ];
    expect(simplify(wobbly, 5)).toEqual([wobbly[0], wobbly[3]]);
    const bend = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
    ];
    expect(simplify(bend, 5)).toEqual(bend);
  });
});
