import { describe, expect, it } from 'vitest';
import { inBounds, ONEMAP_NIGHT_URL, SINGAPORE_BOUNDS } from './map-config';

describe('map config', () => {
  it('uses the OneMap Night tile URL', () => {
    expect(ONEMAP_NIGHT_URL).toBe('https://www.onemap.gov.sg/maps/tiles/Night/{z}/{x}/{y}.png');
  });

  it('bounds contain Bishan and leave out Johor Bahru', () => {
    expect(inBounds([1.3508, 103.8484], SINGAPORE_BOUNDS)).toBe(true);
    expect(inBounds([1.4927, 103.7414], SINGAPORE_BOUNDS)).toBe(false);
  });
});
