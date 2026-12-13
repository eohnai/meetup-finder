import { describe, expect, it } from 'vitest';
import { changesText, formatMinutes, lineLabel, stopsText } from './format';

describe('format', () => {
  it('rounds minutes to whole numbers and shows hours from 60 min', () => {
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatMinutes(17.5)).toBe('18 min');
    expect(formatMinutes(19.4)).toBe('19 min');
    expect(formatMinutes(59.4)).toBe('59 min');
    expect(formatMinutes(65.2)).toBe('1 h 05 min');
    expect(formatMinutes(152.1)).toBe('2 h 32 min');
  });

  it('counts stops and changes in plain words', () => {
    expect([stopsText(1), stopsText(12)]).toEqual(['1 stop', '12 stops']);
    expect([changesText(0), changesText(1), changesText(2)]).toEqual(['no change', '1 change', '2 changes']);
  });

  it('names MRT lines by code and LRT lines in full', () => {
    expect(lineLabel('NSL')).toBe('NSL');
    expect(lineLabel('SKLRT')).toBe('Sengkang LRT');
  });
});
