import { describe, expect, it } from 'vitest';
import {
  addBlocker,
  addFriend,
  displayName,
  FRIEND_COLORS,
  findBlocker,
  friendColor,
  MAX_FRIENDS,
  removeFriend,
  type Friend,
} from './friends';
import { LINES } from './types';

const start = (n: number): Friend[] => {
  let list: Friend[] = [];
  for (let i = 0; i < n; i++) list = addFriend(list);
  return list;
};

describe('friends', () => {
  it('has 6 different colours, none the same as a line colour', () => {
    expect(new Set(FRIEND_COLORS).size).toBe(MAX_FRIENDS);
    const lineColors = new Set(Object.values(LINES).map((l) => l.color.toUpperCase()));
    for (const c of FRIEND_COLORS) expect(lineColors.has(c.toUpperCase())).toBe(false);
  });

  it('adds friends in slots 1, 2, 3 and stops at 6', () => {
    const six = start(6);
    expect(six.map((f) => f.slot)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(addFriend(six)).toHaveLength(6);
    expect(addBlocker(six)).toBe('Up to 6 friends for now.');
    expect(addBlocker(start(5))).toBeNull();
  });

  it('keeps colours when another friend is removed, and reuses the free slot', () => {
    const three = start(3);
    const before = three.map(friendColor);
    const two = removeFriend(three, 2);
    expect(two.map(friendColor)).toEqual([before[0], before[2]]);
    const again = addFriend(two);
    expect(again.map((f) => f.slot)).toEqual([1, 3, 2]);
    expect(friendColor(again[2])).toBe(before[1]);
  });

  it('names an unnamed friend by their own slot', () => {
    expect(displayName({ slot: 3, name: '' })).toBe('Friend 3');
    expect(displayName({ slot: 3, name: '  ' })).toBe('Friend 3');
    expect(displayName({ slot: 3, name: ' Mei ' })).toBe('Mei');
  });

  it('blocks Find until 2 friends have a station, and says why', () => {
    const two = start(2);
    expect(findBlocker([])).toBe('Add at least 2 friends to find a station.');
    expect(findBlocker([{ ...two[0], stationId: 'bishan' }])).toBe('Add at least 2 friends to find a station.');
    expect(findBlocker(two)).toBe('Pick a starting station for at least 2 friends.');
    expect(findBlocker([{ ...two[0], stationId: 'bishan' }, two[1]])).toBe('Pick a starting station for 1 more friend.');
    expect(findBlocker(two.map((f) => ({ ...f, stationId: 'bishan' })))).toBeNull();
  });
});
