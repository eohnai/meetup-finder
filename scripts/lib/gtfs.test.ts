import { describe, expect, it } from 'vitest';
import { gtfsSeconds, isoDate, readGtfsZip, table, validDates } from './gtfs';

describe('GTFS helpers', () => {
  it('reads GTFS dates and times, including times after midnight', () => {
    expect(isoDate('20261231')).toBe('2026-12-31');
    expect(() => isoDate('2026-12-31')).toThrow();
    expect(gtfsSeconds('5:40:40')).toBe(5 * 3600 + 40 * 60 + 40);
    expect(gtfsSeconds('25:03:10')).toBe(90190);
  });

  it('takes valid dates from feed_info.txt, or else from calendar.txt', () => {
    const cal =
      'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
      'A,1,1,1,1,1,0,0,20260101,20261201\nB,0,0,0,0,0,1,1,20251215,20261231\n';
    expect(validDates(new Map([['calendar.txt', cal]]))).toEqual({
      start: '2025-12-15',
      end: '2026-12-31',
      from: 'calendar.txt',
    });
  });
});

describe('the saved feed data/raw/gtfs-train.zip', () => {
  const files = readGtfsZip();

  it('has the GTFS files the network needs', () => {
    for (const name of ['stops.txt', 'trips.txt', 'stop_times.txt', 'routes.txt', 'calendar.txt']) {
      expect(files.has(name), name).toBe(true);
    }
    expect(table(files, 'stop_times.txt').length).toBeGreaterThan(400000);
  });

  it('is valid from 2025-01-01 to 2026-12-31', () => {
    expect(validDates(files)).toEqual({ start: '2025-01-01', end: '2026-12-31', from: 'feed_info.txt' });
  });
});
