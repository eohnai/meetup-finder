// The share link: friends, the fairness rule and the chosen station in the
// URL hash, e.g. "#f=Ian:EW2,Mei:EW27&r=max&s=NS17". The hash never reaches
// the server, so the static host never sees the names. Pure: no DOM.
import { MAX_FRIENDS } from './friends';
import type { Rule } from './meet';
import type { Station } from './types';

/** Names longer than this are cut, as the name field allows no more. */
export const MAX_NAME_LENGTH = 24;

/** One friend in a link: the name and a station code, '' when no station is picked. */
export interface SharedFriend {
  name: string;
  code: string;
}

/** What a link holds. Stations are written as codes. */
export interface ShareState {
  friends: SharedFriend[];
  rule: Rule;
  /** Code of the station on show, or null when there is no result. */
  chosen: string | null;
}

/** One friend read from a link. */
export interface DecodedFriend {
  name: string;
  /** The code as written in the link, '' when the friend had no station. */
  code: string;
  /** The station with that code, or null when the code is empty or unknown. */
  station: Station | null;
}

export interface DecodedState {
  friends: DecodedFriend[];
  rule: Rule;
  /** The station on show, or null when the link has none or its code is unknown. */
  chosen: Station | null;
}

/**
 * The code written for a station: its first code, e.g. "CC15" for Bishan
 * (codes are sorted). Any of the station's codes reads back the same.
 */
export function shareCode(station: Station): string {
  return station.codes[0] ?? station.id;
}

/** True when a decoded friend has a code that matches no station. */
export function isUnknown(friend: DecodedFriend): boolean {
  return friend.station === null && friend.code !== '';
}

/**
 * The hash for a state, starting with "#". Names are percent-encoded, so
 * ",", ":", "&", "=", "%", "#" and spaces in a name cannot be read as
 * separators. Plain names such as "Ian" stay as they are.
 */
export function encodeState(state: ShareState): string {
  const friends = state.friends
    .slice(0, MAX_FRIENDS)
    .map((f) => `${encodeURIComponent(wellFormed(f.name))}:${encodeURIComponent(f.code)}`)
    .join(',');
  let hash = `#f=${friends}&r=${state.rule}`;
  if (state.chosen) hash += `&s=${encodeURIComponent(state.chosen)}`;
  return hash;
}

/**
 * Read a hash written by encodeState. Codes match any of a station's codes,
 * in any case. A friend whose code matches no station is kept, with
 * station null, so the page can say so. Malformed parts are skipped, and
 * never throw. Returns null when the hash holds no share state.
 */
export function decodeState(hash: string, stations: readonly Station[]): DecodedState | null {
  const byCode = new Map<string, Station>();
  for (const s of stations) for (const c of s.codes) byCode.set(c.toUpperCase(), s);
  const find = (code: string) => byCode.get(code.toUpperCase()) ?? null;

  let found = false;
  let friends: DecodedFriend[] = [];
  let rule: Rule = 'max';
  let chosen: Station | null = null;

  for (const part of hash.replace(/^#/, '').split('&')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1);
    if (key === 'f') {
      found = true;
      friends = readFriends(value, find);
    } else if (key === 'r') {
      found = true;
      const r = decode(value).trim().toLowerCase();
      if (r === 'max' || r === 'sum') rule = r;
    } else if (key === 's') {
      found = true;
      chosen = find(decode(value).trim());
    }
  }
  return found ? { friends, rule, chosen } : null;
}

function readFriends(value: string, find: (code: string) => Station | null): DecodedFriend[] {
  const friends: DecodedFriend[] = [];
  for (const part of value.split(',')) {
    // Codes never hold ":", so the last one splits name from code. That
    // also reads a link whose names lost their percent-encoding.
    const colon = part.lastIndexOf(':');
    if (colon < 0) continue;
    const name = cut(decode(part.slice(0, colon)).trim());
    const code = decode(part.slice(colon + 1)).trim();
    const station = code ? find(code) : null;
    friends.push({ name, code: station ? code.toUpperCase() : code, station });
    if (friends.length === MAX_FRIENDS) break;
  }
  return friends;
}

/** Percent-decode, or keep the text as it is when it is not valid. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Cut a name to MAX_NAME_LENGTH characters, without splitting an emoji's two halves. */
function cut(name: string): string {
  const chars = Array.from(name);
  return chars.length > MAX_NAME_LENGTH ? chars.slice(0, MAX_NAME_LENGTH).join('') : name;
}

/** Replace half an emoji (a lone surrogate) with U+FFFD, which encodeURIComponent would throw on. */
function wellFormed(text: string): string {
  return text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�');
}
