import { describe, expect, it } from 'vitest';
import { readXls } from './xls';

describe('readXls', () => {
  it('reads the LTA station codes file, including Chinese text', () => {
    const [sheet] = readXls('data/raw/Train Station Codes and Chinese Names.xls');
    expect(sheet.rows[0]).toEqual([
      'stn_code',
      'mrt_station_english',
      'mrt_station_chinese',
      'mrt_line_english',
      'mrt_line_chinese',
    ]);
    const bishan = sheet.rows.find((r) => r[0] === 'NS17');
    expect(bishan?.[1]).toBe('Bishan');
    expect(bishan?.[2]).toBe('碧山');
  });
});
