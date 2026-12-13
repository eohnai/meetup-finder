import { describe, expect, it } from 'vitest';
import { START_ESTIMATE, accuracy, estimateMinutes, kindOf, tuneEstimate } from './estimate';

describe('distance estimate', () => {
  it('starts at 36 km/h for MRT and 25 km/h for LRT, with 30 s stopped', () => {
    // 1.2 km at 36 km/h is 2 min, plus 0.5 min stopped.
    expect(estimateMinutes(START_ESTIMATE, 'NSL', 1200)).toBeCloseTo(2.5);
    // 500 m at 25 km/h is 1.2 min, plus 0.5 min stopped.
    expect(estimateMinutes(START_ESTIMATE, 'PGLRT', 500)).toBeCloseTo(1.7);
    expect(kindOf('BPLRT')).toBe('LRT');
    expect(kindOf('TEL')).toBe('MRT');
  });

  it('recovers speed and stop time from samples by least squares, separately for MRT and LRT', () => {
    const mrt = [800, 1500, 2400, 4000].map((m) => ({ line: 'EWL' as const, metres: m, minutes: (m / 1000 / 50) * 60 + 0.8 }));
    const lrt = [400, 600, 900].map((m) => ({ line: 'SKLRT' as const, metres: m, minutes: (m / 1000 / 20) * 60 + 0.4 }));
    const tuned = tuneEstimate([...mrt, ...lrt]);
    expect(tuned.MRT.speed).toBeCloseTo(50);
    expect(tuned.MRT.stopMinutes).toBeCloseTo(0.8);
    expect(tuned.LRT.speed).toBeCloseTo(20);
    expect(tuned.LRT.stopMinutes).toBeCloseTo(0.4);
    expect(accuracy(tuned, [...mrt, ...lrt])).toBe(1);
  });

  it('keeps the starting values for a kind with too few samples', () => {
    const tuned = tuneEstimate([{ line: 'NSL', metres: 1000, minutes: 2 }]);
    expect(tuned).toEqual(START_ESTIMATE);
  });

  it('counts the share of samples within ±1 min', () => {
    const samples = [
      { line: 'NSL' as const, metres: 1200, minutes: 2.5 }, // exact
      { line: 'NSL' as const, metres: 1200, minutes: 3.5 }, // 1 min off
      { line: 'NSL' as const, metres: 1200, minutes: 4 }, // 1.5 min off
    ];
    expect(accuracy(START_ESTIMATE, samples)).toBeCloseTo(2 / 3);
  });
});
