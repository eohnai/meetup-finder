import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeState, encodeState, isUnknown, MAX_NAME_LENGTH, shareCode, type ShareState } from './share';
import type { Station, StationsFile } from './types';

const stations: Station[] = (
  JSON.parse(readFileSync(new URL('../../public/data/stations.json', import.meta.url), 'utf8')) as StationsFile
).stations;
const byId = (id: string) => stations.find((s) => s.id === id)!;

/** Encode, decode, and give back names, station ids, rule and chosen id. */
function roundTrip(state: ShareState) {
  const out = decodeState(encodeState(state), stations)!;
  return {
    friends: out.friends.map((f) => [f.name, f.station?.id ?? null]),
    rule: out.rule,
    chosen: out.chosen?.id ?? null,
  };
}

describe('encodeState', () => {
  it('writes the format from the spec, with plain names as they are', () => {
    expect(
      encodeState({
        friends: [
          { name: 'Ian', code: 'EW2' },
          { name: 'Mei', code: 'EW27' },
        ],
        rule: 'max',
        chosen: 'NS17',
      }),
    ).toBe('#f=Ian:EW2,Mei:EW27&r=max&s=NS17');
  });

  it('leaves out the chosen station when there is none', () => {
    expect(encodeState({ friends: [{ name: 'Ian', code: 'EW2' }, { name: '', code: '' }], rule: 'sum', chosen: null })).toBe(
      '#f=Ian:EW2,:&r=sum',
    );
  });

  it('percent-encodes separators in names, so they stay one name', () => {
    const hash = encodeState({ friends: [{ name: 'A, B: C & D = 100% #1', code: 'EW2' }], rule: 'max', chosen: null });
    expect(hash).toBe('#f=A%2C%20B%3A%20C%20%26%20D%20%3D%20100%25%20%231:EW2&r=max');
  });

  it('does not throw on half an emoji', () => {
    const half = '😀'.slice(0, 1);
    expect(() => encodeState({ friends: [{ name: `Ian${half}`, code: 'EW2' }], rule: 'max', chosen: null })).not.toThrow();
    expect(decodeState(encodeState({ friends: [{ name: `Ian${half}`, code: 'EW2' }], rule: 'max', chosen: null }), stations)!.friends[0].name).toBe(
      'Ian�',
    );
  });

  it("writes a station's first code", () => {
    expect(shareCode(byId('bishan'))).toBe('CC15');
    expect(shareCode(byId('woodlands'))).toBe('NS9');
  });
});

describe('decodeState', () => {
  it('reads the example from the spec', () => {
    const out = decodeState('#f=Ian:EW2,Mei:EW27&r=max&s=NS17', stations)!;
    expect(out.friends.map((f) => [f.name, f.code, f.station?.id])).toEqual([
      ['Ian', 'EW2', 'tampines'],
      ['Mei', 'EW27', 'boon-lay'],
    ]);
    expect(out.rule).toBe('max');
    expect(out.chosen?.id).toBe('bishan');
  });

  it('works without the leading "#"', () => {
    expect(decodeState('f=Ian:NS9&r=sum', stations)!.friends[0].station?.id).toBe('woodlands');
  });

  it('accepts any of the station codes, in any case', () => {
    const out = decodeState('#f=A:ns17,B:cc15,C:Te2&s=te9', stations)!;
    expect(out.friends.map((f) => f.station?.id)).toEqual(['bishan', 'bishan', 'woodlands']);
    expect(out.friends.map((f) => f.code)).toEqual(['NS17', 'CC15', 'TE2']);
    expect(out.chosen?.id).toBe('caldecott');
  });

  it('keeps a friend with an unknown code, marked unknown, with the raw code', () => {
    const out = decodeState('#f=Ian:EW2,Mei:ZZ99,Bo:&r=max', stations)!;
    expect(out.friends.map((f) => [f.name, f.code, f.station?.id ?? null, isUnknown(f)])).toEqual([
      ['Ian', 'EW2', 'tampines', false],
      ['Mei', 'ZZ99', null, true],
      ['Bo', '', null, false],
    ]);
  });

  it('drops an unknown chosen station', () => {
    expect(decodeState('#f=Ian:EW2&s=ZZ99', stations)!.chosen).toBeNull();
  });

  it('defaults to the longest-trip rule when the rule is missing or unknown', () => {
    expect(decodeState('#f=Ian:EW2', stations)!.rule).toBe('max');
    expect(decodeState('#f=Ian:EW2&r=fastest', stations)!.rule).toBe('max');
    expect(decodeState('#f=Ian:EW2&r=SUM', stations)!.rule).toBe('sum');
  });

  it('returns null for a hash with no share state', () => {
    expect(decodeState('', stations)).toBeNull();
    expect(decodeState('#', stations)).toBeNull();
    expect(decodeState('#map', stations)).toBeNull();
    expect(decodeState('#x=1&y', stations)).toBeNull();
  });

  it('skips malformed parts without throwing', () => {
    const bad = [
      '#f=%E0%A4%A:EW2',
      '#f=Ian,Mei:EW2,,:::,%',
      '#f&r&s',
      '#f=&r=&s=',
      '#&&&==&f==:=',
      '#f=Ian:EW2:NS17',
      '#%%%',
      '#f=' + 'x:'.repeat(1000),
    ];
    for (const hash of bad) expect(() => decodeState(hash, stations), hash).not.toThrow();
    // A name with a broken escape is kept as written.
    expect(decodeState('#f=%E0%A4%A:EW2', stations)!.friends[0].name).toBe('%E0%A4%A');
    // A part with no ":" is not a friend; empty parts are skipped.
    expect(decodeState('#f=Ian,Mei:NS9,,', stations)!.friends.map((f) => f.name)).toEqual(['Mei']);
    // Only the last ":" splits name from code.
    expect(decodeState('#f=Ian:EW2:NS17', stations)!.friends.map((f) => [f.name, f.station?.id])).toEqual([['Ian:EW2', 'bishan']]);
    expect(decodeState('#f=&r=&s=', stations)).toEqual({ friends: [], rule: 'max', chosen: null });
  });

  it('keeps at most 6 friends', () => {
    const hash = '#f=' + Array.from({ length: 9 }, (_, i) => `F${i}:EW2`).join(',');
    expect(decodeState(hash, stations)!.friends.map((f) => f.name)).toEqual(['F0', 'F1', 'F2', 'F3', 'F4', 'F5']);
  });

  it('cuts long names without splitting an emoji', () => {
    const long = '😀'.repeat(30);
    const name = decodeState(encodeState({ friends: [{ name: long, code: 'EW2' }], rule: 'max', chosen: null }), stations)!
      .friends[0].name;
    expect(Array.from(name)).toHaveLength(MAX_NAME_LENGTH);
    expect(name).toBe('😀'.repeat(MAX_NAME_LENGTH));
  });

  it('reads names whose percent-encoding was lost on the way', () => {
    expect(decodeState('#f=Ian Hoe:EW2,Mei 😀:NS9', stations)!.friends.map((f) => [f.name, f.station?.id])).toEqual([
      ['Ian Hoe', 'tampines'],
      ['Mei 😀', 'woodlands'],
    ]);
  });
});

describe('round trip', () => {
  it('keeps names, stations, the rule and the chosen station', () => {
    expect(
      roundTrip({
        friends: [
          { name: 'Ian', code: shareCode(byId('fernvale')) },
          { name: 'Mei', code: shareCode(byId('clementi')) },
          { name: 'Bo', code: shareCode(byId('bedok')) },
        ],
        rule: 'sum',
        chosen: shareCode(byId('lorong-chuan')),
      }),
    ).toEqual({
      friends: [
        ['Ian', 'fernvale'],
        ['Mei', 'clementi'],
        ['Bo', 'bedok'],
      ],
      rule: 'sum',
      chosen: 'lorong-chuan',
    });
  });

  it('keeps odd names: spaces, commas, colons, ampersands, equals, percent, "#" and emoji', () => {
    const names = [
      'Ian Hoe',
      'Lee, Mei',
      'Bo: the 2nd',
      'Tom & Jerry',
      'a=b',
      '100% Ah Beng',
      '#1 fan',
      'Mei 🍜😀',
      '👨‍👩‍👧 family',
      "O'Brien (?) +/!",
    ];
    for (let i = 0; i < names.length; i += 2) {
      const pair = names.slice(i, i + 2);
      const out = roundTrip({ friends: pair.map((name) => ({ name, code: 'NS17' })), rule: 'max', chosen: null });
      expect(out.friends).toEqual(pair.map((name) => [name, 'bishan']));
    }
  });

  it('keeps empty names, friends with no station, and unknown codes', () => {
    const state: ShareState = {
      friends: [
        { name: '', code: 'NS9' },
        { name: 'Mei', code: '' },
        { name: 'Bo', code: 'XX1' },
      ],
      rule: 'max',
      chosen: null,
    };
    const out = decodeState(encodeState(state), stations)!;
    expect(out.friends.map((f) => [f.name, f.code, f.station?.id ?? null, isUnknown(f)])).toEqual([
      ['', 'NS9', 'woodlands', false],
      ['Mei', '', null, false],
      ['Bo', 'XX1', null, true],
    ]);
  });

  it('every station reads back from the code it is written with', () => {
    for (const s of stations) {
      const out = decodeState(encodeState({ friends: [{ name: 'A', code: shareCode(s) }], rule: 'max', chosen: shareCode(s) }), stations)!;
      expect(out.friends[0].station?.id).toBe(s.id);
      expect(out.chosen?.id).toBe(s.id);
    }
  });
});
