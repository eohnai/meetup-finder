import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvRows } from './csv';

describe('parseCsvRows', () => {
  it('splits plain fields and lines', () => {
    expect(parseCsvRows('a,b,c\n1,2,3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('keeps commas, line breaks and doubled quotes inside quoted fields', () => {
    expect(parseCsvRows('name,note\r\n"Tan, Ah Kow","said ""hi""\nthen left"\r\n')).toEqual([
      ['name', 'note'],
      ['Tan, Ah Kow', 'said "hi"\nthen left'],
    ]);
  });

  it('keeps empty fields, skips empty lines and ignores a byte order mark', () => {
    expect(parseCsvRows('﻿a,b\n\n,2\n1,\n')).toEqual([
      ['a', 'b'],
      ['', '2'],
      ['1', ''],
    ]);
  });

  it('reads a last line with no line end', () => {
    expect(parseCsvRows('a\n1')).toEqual([['a'], ['1']]);
  });

  it('throws when a quoted field is not closed', () => {
    expect(() => parseCsvRows('a\n"oops')).toThrow(/quoted/);
  });
});

describe('parseCsv', () => {
  it('keys each row by the header and fills missing fields with ""', () => {
    expect(parseCsv('stop_id, stop_name ,x\nNS1,"Jurong East"\n')).toEqual([
      { stop_id: 'NS1', stop_name: 'Jurong East', x: '' },
    ]);
  });
});
