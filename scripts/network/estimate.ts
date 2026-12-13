// The distance estimate for edges the GTFS feed lacks.
//
// minutes = straight-line distance ÷ average speed + time stopped at a station.
// MRT and LRT have their own speed and stop time. Starting values come from
// the spec: MRT 36 km/h, LRT 25 km/h, 30 s stopped. tuneEstimate fits both
// numbers to the GTFS edges by least squares before any edge uses them.
import type { LineId } from '../../src/lib/types.ts';

export type Kind = 'MRT' | 'LRT';

export interface EstimateParams {
  /** Average speed in km/h. */
  speed: number;
  /** Minutes stopped at a station. */
  stopMinutes: number;
}

export type Estimate = Record<Kind, EstimateParams>;

export const START_ESTIMATE: Estimate = {
  MRT: { speed: 36, stopMinutes: 0.5 },
  LRT: { speed: 25, stopMinutes: 0.5 },
};

const LRT_LINES = new Set<LineId>(['BPLRT', 'SKLRT', 'PGLRT']);

export function kindOf(line: LineId): Kind {
  return LRT_LINES.has(line) ? 'LRT' : 'MRT';
}

export function estimateMinutes(est: Estimate, line: LineId, metres: number): number {
  const p = est[kindOf(line)];
  return (metres / 1000 / p.speed) * 60 + p.stopMinutes;
}

/** An edge with known minutes and straight-line length, for tuning. */
export interface Sample {
  line: LineId;
  metres: number;
  minutes: number;
}

/**
 * Fits speed and stop time for each kind by least squares on the samples:
 * minutes = metres × slope + stop time. A kind with fewer than 2 samples, or
 * a fit that gives a speed or stop time that makes no sense, keeps its
 * starting values.
 */
export function tuneEstimate(samples: readonly Sample[], start: Estimate = START_ESTIMATE): Estimate {
  const out: Estimate = { MRT: { ...start.MRT }, LRT: { ...start.LRT } };
  for (const kind of ['MRT', 'LRT'] as Kind[]) {
    const s = samples.filter((x) => kindOf(x.line) === kind);
    if (s.length < 2) continue;
    const n = s.length;
    const mx = s.reduce((t, x) => t + x.metres, 0) / n;
    const my = s.reduce((t, x) => t + x.minutes, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (const x of s) {
      sxy += (x.metres - mx) * (x.minutes - my);
      sxx += (x.metres - mx) ** 2;
    }
    if (sxx === 0) continue;
    const slope = sxy / sxx; // minutes per metre
    const stopMinutes = my - slope * mx;
    const speed = 60 / (slope * 1000);
    if (slope > 0 && stopMinutes >= 0 && speed < 150) out[kind] = { speed, stopMinutes };
  }
  return out;
}

/** Share of samples the estimate gets within ±tolerance minutes. */
export function accuracy(est: Estimate, samples: readonly Sample[], tolerance = 1): number {
  if (samples.length === 0) return 1;
  const ok = samples.filter((s) => Math.abs(estimateMinutes(est, s.line, s.metres) - s.minutes) <= tolerance + 1e-9);
  return ok.length / samples.length;
}
