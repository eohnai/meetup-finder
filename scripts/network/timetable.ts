// Reads ride minutes from the GTFS train timetable.
//
// Each GTFS stop (a platform) is matched to a station by its stop code, e.g.
// stop NS1_A has code NS1, which is Jurong East. A trip is one train run: a
// list of stops with arrival and departure times. An edge's minutes come
// from the rides between its two stations in weekday trips, timed from
// departure at one station to departure at the next, so an edge includes
// the stop at the next station. See feedEdges for how rides become minutes.
import type { LineId, Station } from '../../src/lib/types.ts';
import { type GtfsFiles, type GtfsRow, gtfsSeconds, table } from '../lib/gtfs.ts';
import { pairKey, stationByCode } from './lines.ts';

/**
 * Stop codes in the feed that are not codes in LTA's station file, and the
 * LTA code of the same station.
 */
export const CODE_ALIASES: Record<string, { code: string; reason: string }> = {
  CG: { code: 'EW4', reason: "Tanah Merah's platform for the CG branch to Changi Airport" },
  CC33: { code: 'CE2', reason: 'Marina Bay: the feed uses its Circle Line stage 6 code CC33 for CE2' },
  CC34: { code: 'CE1', reason: 'Bayfront: the feed uses its Circle Line stage 6 code CC34 for CE1' },
};

/** The line of each GTFS route, by the part of route_id before the first "_". */
const LINE_BY_ROUTE: Record<string, LineId> = {
  NSL: 'NSL',
  EWL: 'EWL',
  NEL: 'NEL',
  CCL: 'CCL',
  DTL: 'DTL',
  TEL: 'TEL',
  BP: 'BPLRT',
  SK: 'SKLRT',
  PG: 'PGLRT',
};

export interface StopMatch {
  /** Station id for each GTFS stop id that matched. */
  stationByStop: Map<string, string>;
  /** Stops (platforms and stations) that match no station. Should be empty. */
  unmatched: { stopId: string; code: string; name: string }[];
  /** Stops matched through CODE_ALIASES. */
  aliased: { stopId: string; code: string; station: string }[];
  /** Matched stops whose name is not the station's name, a sign of a wrong match. */
  nameMismatches: { stopId: string; name: string; station: string }[];
}

/** Lower case letters and digits only, so "HarbourFront" and "Harbourfront" compare equal. */
function plainName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Matches every platform and station stop to a station by its stop code.
 * Entrances (location_type 2) are skipped: trips never use them.
 */
export function matchStops(stops: readonly GtfsRow[], stations: readonly Station[]): StopMatch {
  const byCode = stationByCode(stations);
  const byId = new Map(stations.map((s) => [s.id, s]));
  const out: StopMatch = { stationByStop: new Map(), unmatched: [], aliased: [], nameMismatches: [] };
  for (const stop of stops) {
    if (stop.location_type === '2') continue;
    const code = stop.stop_code || stop.stop_id.replace(/_.*$/, '');
    const alias = CODE_ALIASES[code];
    const station = byCode.get(code) ?? (alias ? byCode.get(alias.code) : undefined);
    if (!station) {
      out.unmatched.push({ stopId: stop.stop_id, code, name: stop.stop_name });
      continue;
    }
    out.stationByStop.set(stop.stop_id, station);
    if (!byCode.has(code)) out.aliased.push({ stopId: stop.stop_id, code, station });
    if (plainName(stop.stop_name) !== plainName(byId.get(station)!.name)) {
      out.nameMismatches.push({ stopId: stop.stop_id, name: stop.stop_name, station });
    }
  }
  return out;
}

/** Service ids that run on at least one day from Monday to Friday. */
export function weekdayServices(files: GtfsFiles): Set<string> {
  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
  return new Set(
    table(files, 'calendar.txt')
      .filter((c) => days.some((d) => c[d] === '1'))
      .map((c) => c.service_id),
  );
}

export interface TripStop {
  station: string;
  /** Seconds after midnight of the service day. */
  arrival: number;
  departure: number;
}

export interface Trip {
  id: string;
  line: LineId;
  service: string;
  stops: TripStop[];
}

/** The line of a GTFS route id, e.g. "NSL_NS1_NS28" gives "NSL" and "BP" gives "BPLRT". */
export function lineOfRoute(routeId: string): LineId {
  const line = LINE_BY_ROUTE[routeId.split('_')[0]];
  if (!line) throw new Error(`Unknown GTFS route ${routeId}`);
  return line;
}

/**
 * Every trip in the feed with its stops in order. Throws if a trip uses a
 * stop that matched no station. Two stops in a row at the same station
 * (two platforms) become one stop.
 */
export function readTrips(files: GtfsFiles, stationByStop: Map<string, string>): Trip[] {
  const trips = new Map<string, Trip>();
  for (const t of table(files, 'trips.txt')) {
    trips.set(t.trip_id, { id: t.trip_id, line: lineOfRoute(t.route_id), service: t.service_id, stops: [] });
  }
  const rows = new Map<string, { seq: number; stop: TripStop }[]>();
  for (const st of table(files, 'stop_times.txt')) {
    const station = stationByStop.get(st.stop_id);
    if (!station) throw new Error(`Trip ${st.trip_id} uses stop ${st.stop_id}, which matches no station`);
    let list = rows.get(st.trip_id);
    if (!list) rows.set(st.trip_id, (list = []));
    list.push({
      seq: Number(st.stop_sequence),
      stop: { station, arrival: gtfsSeconds(st.arrival_time), departure: gtfsSeconds(st.departure_time) },
    });
  }
  for (const [tripId, list] of rows) {
    const trip = trips.get(tripId);
    if (!trip) throw new Error(`stop_times.txt has trip ${tripId}, which trips.txt lacks`);
    list.sort((x, y) => x.seq - y.seq);
    for (const { stop } of list) {
      const last = trip.stops[trip.stops.length - 1];
      if (last && last.station === stop.station) last.departure = stop.departure;
      else trip.stops.push({ ...stop });
    }
  }
  return [...trips.values()].filter((t) => t.stops.length >= 2);
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('Median of no values');
  const s = [...values].sort((x, y) => x - y);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function round1(minutes: number): number {
  return Math.round(minutes * 10) / 10;
}

export interface FeedEdge {
  a: string;
  b: string;
  line: LineId;
  /** Edge minutes, rounded to 0.1: the mean of the median ride in each direction. */
  minutes: number;
  /** Median ride from a to b and from b to a, or null when no ride goes that way. */
  forward: number | null;
  backward: number | null;
  /** Number of rides used. */
  samples: number;
  /** True when every ride ended its trip, so the turnaround wait could not be left out. */
  terminalOnly: boolean;
}

/** Two stops in a row in a trip that are not neighbours in the line order. */
export interface SkipRide {
  trip: string;
  line: LineId;
  from: string;
  to: string;
  minutes: number;
}

/**
 * Edge minutes from trips, keyed by pairKey. Pass weekday trips only.
 *
 * A ride is the time from departure at one station to departure at the
 * next. The edge's minutes are the median ride in each direction, then the
 * mean of the two. Each ride includes the stop at the next station, which
 * is a different station in each direction, so the two directions differ.
 *
 * A ride into a trip's last station is left out: the feed's departure time
 * there includes the train's turnaround wait, not a normal stop. Only when
 * an edge has no other rides are those rides used (terminalOnly).
 *
 * A ride between two stations that are not neighbours on the line (isPair
 * is false) is a trip that skips stops. It gives no edge minutes and is
 * returned in skips.
 */
export function feedEdges(
  trips: readonly Trip[],
  isPair: (key: string) => boolean = () => true,
): { edges: Map<string, FeedEdge>; skips: SkipRide[] } {
  interface Samples {
    a: string;
    b: string;
    line: LineId;
    /** Rides a to b and b to a that do not end the trip. */
    forward: number[];
    backward: number[];
    /** Rides that end the trip, either way. */
    terminal: number[];
  }
  const samples = new Map<string, Samples>();
  const skips: SkipRide[] = [];
  for (const trip of trips) {
    for (let i = 0; i + 1 < trip.stops.length; i++) {
      const from = trip.stops[i];
      const to = trip.stops[i + 1];
      const minutes = (to.departure - from.departure) / 60;
      const key = pairKey(from.station, to.station, trip.line);
      if (!isPair(key)) {
        skips.push({ trip: trip.id, line: trip.line, from: from.station, to: to.station, minutes: round1(minutes) });
        continue;
      }
      let s = samples.get(key);
      if (!s) {
        s = { a: from.station, b: to.station, line: trip.line, forward: [], backward: [], terminal: [] };
        samples.set(key, s);
      }
      if (i + 2 === trip.stops.length) s.terminal.push(minutes);
      else if (from.station === s.a) s.forward.push(minutes);
      else s.backward.push(minutes);
    }
  }
  const edges = new Map<string, FeedEdge>();
  for (const [key, s] of samples) {
    const forward = s.forward.length ? median(s.forward) : null;
    const backward = s.backward.length ? median(s.backward) : null;
    const both = [forward, backward].filter((m): m is number => m !== null);
    const terminalOnly = both.length === 0;
    const minutes = terminalOnly ? median(s.terminal) : both.reduce((x, y) => x + y, 0) / both.length;
    edges.set(key, {
      a: s.a,
      b: s.b,
      line: s.line,
      minutes: round1(minutes),
      forward,
      backward,
      samples: terminalOnly ? s.terminal.length : s.forward.length + s.backward.length,
      terminalOnly,
    });
  }
  return { edges, skips };
}

export interface StopPattern {
  line: LineId;
  /** Station ids in the order the trips serve them. */
  stations: string[];
  trips: number;
  /** Median minutes from first departure to last arrival. */
  medianMinutes: number;
}

/** Groups trips by their exact list of stations. */
export function stopPatterns(trips: readonly Trip[]): StopPattern[] {
  const groups = new Map<string, { line: LineId; stations: string[]; times: number[] }>();
  for (const trip of trips) {
    const stations = trip.stops.map((s) => s.station);
    const key = `${trip.line}:${stations.join(',')}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { line: trip.line, stations, times: [] }));
    const first = trip.stops[0];
    const last = trip.stops[trip.stops.length - 1];
    g.times.push((last.arrival - first.departure) / 60);
  }
  return [...groups.values()].map((g) => ({
    line: g.line,
    stations: g.stations,
    trips: g.times.length,
    medianMinutes: round1(median(g.times)),
  }));
}

export interface PatternCheck {
  pattern: StopPattern;
  /** Sum of the network's edge minutes along the pattern, or null if the network cannot ride it. */
  networkMinutes: number | null;
  ok: boolean;
}

/**
 * Minutes along one line from a station to the next stop of a trip, or null
 * if the line does not join them. For neighbours this is the edge's minutes.
 * For a trip that skips stops it is the sum of the edges in between.
 */
export type RideMinutes = (from: string, to: string, line: LineId) => number | null;

/**
 * Compares each stop pattern's median trip time with the sum of the
 * network's edge minutes along it. Passes within ±tolerance minutes.
 */
export function checkPatterns(
  patterns: readonly StopPattern[],
  rideMinutes: RideMinutes,
  tolerance: number,
): PatternCheck[] {
  return patterns.map((pattern) => {
    let sum = 0;
    for (let i = 0; i + 1 < pattern.stations.length; i++) {
      const m = rideMinutes(pattern.stations[i], pattern.stations[i + 1], pattern.line);
      if (m === null) return { pattern, networkMinutes: null, ok: false };
      sum += m;
    }
    const networkMinutes = round1(sum);
    // A small allowance for rounding, so 2.0000000001 still passes.
    return { pattern, networkMinutes, ok: Math.abs(networkMinutes - pattern.medianMinutes) <= tolerance + 1e-9 };
  });
}
