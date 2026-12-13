// Pick the fairest meeting station, and describe each friend's route there.
// Pure: no DOM, no fetch.
import { shortestPaths } from './graph';
import type { Travel } from './network-graph';
import { type Graph, LINES, type LineId, type NetworkEdge } from './types';

export interface StationRank {
  /** Station id. */
  station: string;
  /** Minutes from each start, in the same order as the starts. */
  minutes: number[];
  /** The longest of those trips. */
  longest: number;
}

/**
 * The fairness rule: 'max' keeps the longest trip short (minimax, the
 * default), 'sum' keeps the total travel short (minisum).
 */
export type Rule = 'max' | 'sum';

/**
 * Stations whose longest trip is within this many minutes of the best one
 * count as a close call. Close calls go to the smallest arrival gap.
 */
export const CLOSE_CALL_MINUTES = 3;

/** A candidate meeting station, scored for both rules. */
export interface Meeting extends StationRank {
  /** All the trips added up, rounded to 0.1. */
  total: number;
  /** Longest trip minus shortest trip, rounded to 0.1: how far apart everyone arrives. */
  gap: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Score one station from each friend's minutes to it. */
export function meetingOf(station: string, minutes: readonly number[]): Meeting {
  const longest = Math.max(...minutes);
  return {
    station,
    minutes: [...minutes],
    longest,
    total: round1(minutes.reduce((a, b) => a + b, 0)),
    gap: round1(longest - Math.min(...minutes)),
  };
}

// Minutes are rounded to 0.1, so sums can be off by a tiny float error.
const EPS = 1e-9;
const cmp = (x: number, y: number): number => (Math.abs(x - y) < EPS ? 0 : x - y);
const byId = (x: Meeting, y: Meeting): number => (x.station < y.station ? -1 : x.station > y.station ? 1 : 0);

/**
 * Put scored stations in order, best first, and keep the first `limit`.
 *
 * 'max' (minimax with the close-call rule), one place at a time:
 * 1. L* is the shortest longest trip among the stations not yet placed.
 * 2. Of the stations whose longest trip is at most L* + 3 min, take the one
 *    with the smallest arrival gap. Ties go to the shorter longest trip, then
 *    the smaller total, then the station id.
 * 3. Place it, and repeat for the next place.
 * So within 3 min the smaller gap comes first, and beyond 3 min the shorter
 * longest trip comes first.
 *
 * 'sum': by total; ties go to the shorter longest trip, then the smaller gap,
 * then the station id.
 */
export function orderMeetings(meetings: readonly Meeting[], rule: Rule = 'max', limit = Infinity): Meeting[] {
  if (rule === 'sum') {
    return [...meetings]
      .sort((x, y) => cmp(x.total, y.total) || cmp(x.longest, y.longest) || cmp(x.gap, y.gap) || byId(x, y))
      .slice(0, limit);
  }
  const left = [...meetings];
  const out: Meeting[] = [];
  while (left.length && out.length < limit) {
    const best = Math.min(...left.map((m) => m.longest));
    let pick = -1;
    for (let i = 0; i < left.length; i++) {
      const m = left[i];
      if (m.longest > best + CLOSE_CALL_MINUTES + EPS) continue;
      if (pick < 0) {
        pick = i;
        continue;
      }
      const p = left[pick];
      if ((cmp(m.gap, p.gap) || cmp(m.longest, p.longest) || cmp(m.total, p.total) || byId(m, p)) < 0) pick = i;
    }
    out.push(left.splice(pick, 1)[0]);
  }
  return out;
}

export interface RankOptions {
  /** Default 'max'. */
  rule?: Rule;
  /** Stations to rank. Default: every station that every friend can reach. */
  candidates?: Iterable<string>;
  /** Keep only the first `limit` stations. Default: all of them. */
  limit?: number;
}

/**
 * Rank meeting stations for 2 to 6 friends. `minutesByFriend[i]` holds friend
 * i's minutes to each station, e.g. `travelFrom(graph, start).minutes`.
 * Stations that some friend cannot reach are left out. Each Meeting's
 * minutes are in the same order as the friends.
 */
export function rankMeetings(
  minutesByFriend: readonly ReadonlyMap<string, number>[],
  options: RankOptions = {},
): Meeting[] {
  if (minutesByFriend.length === 0) return [];
  const pool = new Set(options.candidates ?? minutesByFriend[0].keys());
  const meetings: Meeting[] = [];
  for (const station of pool) {
    const minutes = minutesByFriend.map((m) => m.get(station));
    if (minutes.every((m): m is number => m !== undefined)) meetings.push(meetingOf(station, minutes));
  }
  return orderMeetings(meetings, options.rule ?? 'max', options.limit ?? Infinity);
}

/**
 * Order candidate stations by the longest trip from any start, shortest first
 * (minimax). Stations that some start cannot reach are left out.
 * Equal longest trips keep a fixed order by station id.
 * With no candidates given, every station in the graph is a candidate.
 *
 * With `options`, rank by the given rule instead, with the close-call rule
 * (see orderMeetings), and return Meetings with the total and the gap.
 */
export function rankStations(graph: Graph, starts: readonly string[], candidates?: Iterable<string>): StationRank[];
export function rankStations(
  graph: Graph,
  starts: readonly string[],
  candidates: Iterable<string> | undefined,
  options: { rule: Rule },
): Meeting[];
export function rankStations(
  graph: Graph,
  starts: readonly string[],
  candidates?: Iterable<string>,
  options?: { rule: Rule },
): StationRank[] | Meeting[] {
  if (starts.length === 0) return [];
  const dists = starts.map((s) => shortestPaths(graph, s).dist);
  const pool = new Set(candidates ?? allNodes(graph));
  if (options) return rankMeetings(dists, { rule: options.rule, candidates: pool });

  const ranks: StationRank[] = [];
  for (const station of pool) {
    const minutes: number[] = [];
    for (const dist of dists) {
      const m = dist.get(station);
      if (m === undefined) break;
      minutes.push(m);
    }
    if (minutes.length < starts.length) continue;
    ranks.push({ station, minutes, longest: Math.max(...minutes) });
  }
  return ranks.sort((x, y) => x.longest - y.longest || (x.station < y.station ? -1 : x.station > y.station ? 1 : 0));
}

function allNodes(graph: Graph): Set<string> {
  const nodes = new Set<string>();
  for (const [from, edges] of graph) {
    nodes.add(from);
    for (const e of edges) nodes.add(e.to);
  }
  return nodes;
}

// ---------------------------------------------------------------------------
// Routes

type LatLng = [number, number];

/** Track shapes by station pair and service, in both directions. */
export type ShapeIndex = ReadonlyMap<string, readonly LatLng[]>;

const shapeKey = (from: string, to: string, service: string): string => `${from}>${to}@${service}`;

/** Index the track shapes of network.json, so routeFor can find each ride's shape in its direction. */
export function shapeIndex(edges: readonly Pick<NetworkEdge, 'a' | 'b' | 'service' | 'shape'>[]): ShapeIndex {
  const index = new Map<string, LatLng[]>();
  for (const e of edges) {
    index.set(shapeKey(e.a, e.b, e.service), e.shape);
    index.set(shapeKey(e.b, e.a, e.service), [...e.shape].reverse());
  }
  return index;
}

/** One ride on one service, ready to draw and describe. */
export interface RouteLeg {
  line: LineId;
  service: string;
  /** The line's official colour. */
  color: string;
  /** Station ids from boarding to getting off, in order. */
  stations: string[];
  /** Ride minutes, rounded to 0.1. */
  minutes: number;
  /** stations.length - 1. */
  stops: number;
  /** The track from boarding to getting off, as [lat, lng] points, with no point repeated twice in a row. */
  shape: LatLng[];
}

/** One friend's route to the meeting station. */
export interface FriendRoute {
  from: string;
  to: string;
  /** Rides plus 5 min for each change, rounded to 0.1. 0 when the friend starts at the meeting station. */
  minutes: number;
  /** Stops over all legs. */
  stops: number;
  /** legs.length - 1, or 0 with no legs. */
  changes: number;
  legs: RouteLeg[];
}

/**
 * A friend's route from `travel.from` to `to`, as legs with their line
 * colour and track shape. Null when `to` can't be reached.
 */
export function routeFor(travel: Travel, to: string, shapes: ShapeIndex): FriendRoute | null {
  const route = travel.routeTo(to);
  if (!route) return null;
  const legs: RouteLeg[] = route.legs.map((leg) => {
    const shape: LatLng[] = [];
    for (let i = 1; i < leg.stations.length; i++) {
      // Every ride in network.json has a shape. If one were missing, the leg
      // would skip that piece rather than fail the whole result.
      for (const p of shapes.get(shapeKey(leg.stations[i - 1], leg.stations[i], leg.service)) ?? []) {
        const last = shape[shape.length - 1];
        if (!last || last[0] !== p[0] || last[1] !== p[1]) shape.push([p[0], p[1]]);
      }
    }
    return {
      line: leg.line,
      service: leg.service,
      color: LINES[leg.line].color,
      stations: [...leg.stations],
      minutes: leg.minutes,
      stops: leg.stations.length - 1,
      shape,
    };
  });
  return {
    from: travel.from,
    to,
    minutes: route.minutes,
    stops: legs.reduce((n, l) => n + l.stops, 0),
    changes: Math.max(0, legs.length - 1),
    legs,
  };
}
