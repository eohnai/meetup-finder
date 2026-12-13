import { describe, expect, it } from 'vitest';
import { latLngToSvy21, svy21ToLatLng } from './svy21';

// Reference values from github.com/cgcai/SVY21. That code rounds the origin
// to 1.366666, 103.833333, which moves its results by up to 8 cm. This module
// uses the full origin from LTA's .prj file, so the checks allow 10 cm
// (1e-6 degrees is about 11 cm). With the rounded origin, the results match
// to the last digit.

describe('svy21ToLatLng', () => {
  it('maps the grid origin to the projection origin', () => {
    const { lat, lng } = svy21ToLatLng(38744.572, 28001.642);
    expect(lat).toBeCloseTo(1.366666666666667, 9);
    expect(lng).toBeCloseTo(103.8333333333333, 9);
  });

  it('matches the reference point in github.com/cgcai/SVY21 (570 Ang Mo Kio Avenue 10)', () => {
    const { lat, lng } = svy21ToLatLng(39105.269, 30629.967);
    expect(Math.abs(lat - 1.3699278977737488)).toBeLessThan(1e-6);
    expect(Math.abs(lng - 103.85695034976467)).toBeLessThan(1e-6);
  });

  it('inverts the README example of github.com/cgcai/SVY21', () => {
    const { lat, lng } = svy21ToLatLng(30811.26429645264, 21362.157043860374);
    expect(Math.abs(lat - 1.2949192688485278)).toBeLessThan(1e-6);
    expect(Math.abs(lng - 103.77367436885834)).toBeLessThan(1e-6);
  });
});

describe('latLngToSvy21', () => {
  it('matches the README example of github.com/cgcai/SVY21', () => {
    const { n, e } = latLngToSvy21(1.2949192688485278, 103.77367436885834);
    expect(Math.abs(n - 30811.26429645264)).toBeLessThan(0.1);
    expect(Math.abs(e - 21362.157043860374)).toBeLessThan(0.1);
  });

  it('round-trips points across Singapore to within 1 mm', () => {
    for (const lat of [1.24, 1.3, 1.36, 1.42, 1.47]) {
      for (const lng of [103.62, 103.75, 103.85, 103.95, 104.05]) {
        const { n, e } = latLngToSvy21(lat, lng);
        const back = svy21ToLatLng(n, e);
        // 1e-8 degrees is about 1 mm.
        expect(Math.abs(back.lat - lat)).toBeLessThan(1e-8);
        expect(Math.abs(back.lng - lng)).toBeLessThan(1e-8);
      }
    }
  });
});
