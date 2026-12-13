import { describe, expect, it } from 'vitest';
import { downloadLink } from './gtfs';

describe('downloadLink', () => {
  it("reads the link from DataMall's JSON answer", () => {
    expect(downloadLink({ 'odata.metadata': 'x', value: [{ link: 'https://example.com/feed.zip' }] })).toBe(
      'https://example.com/feed.zip',
    );
    expect(downloadLink({ value: { Link: 'https://example.com/a.zip' } })).toBe('https://example.com/a.zip');
  });

  it('throws when the answer has no link', () => {
    expect(() => downloadLink({ value: [] })).toThrow(/no download link/);
    expect(() => downloadLink({ value: [{ link: 'not a url' }] })).toThrow(/no download link/);
    expect(() => downloadLink(null)).toThrow(/no download link/);
  });
});
