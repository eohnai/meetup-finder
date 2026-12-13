// Builds the network: line order, GTFS minutes, the distance estimate for
// edges the feed lacks, the timetable check, and track shapes.
import { graphFromEdges, shortestPath } from '../../src/lib/graph.ts';
import { buildNetworkGraph, graphStations, travelFrom } from '../../src/lib/network-graph.ts';
import type { Graph, LineId, NetworkEdge, NetworkFile, Station } from '../../src/lib/types.ts';
import { type GtfsFiles, table, validDates } from '../lib/gtfs.ts';
import { type Estimate, type Sample, START_ESTIMATE, accuracy, estimateMinutes, tuneEstimate } from './estimate.ts';
import { metres } from './geo.ts';
import { type LinePair, lineRuns, linePairs, pairKey } from './lines.ts';
import type { OsmFile } from './osm.ts';
import { edgeServices } from './services.ts';
import { buildTrackIndex, cutShape } from './shapes.ts';
import {
  type PatternCheck,
  type SkipRide,
  type StopMatch,
  checkPatterns,
  feedEdges,
  matchStops,
  readTrips,
  round1,
  stopPatterns,
  weekdayServices,
} from './timetable.ts';

export const TRANSFER_MINUTES = 5;
/** The timetable check passes a stop pattern within this many minutes of its median trip time. */
export const PATTERN_TOLERANCE = 3.5;
/** A stricter limit that every pattern with at least STRICT_MIN_TRIPS trips must also meet. */
export const STRICT_TOLERANCE = 2;
export const STRICT_MIN_TRIPS = 3;

/** Everything the build found, for printing and for tests. */
export interface NetworkReport {
  feedDates: { start: string; end: string };
  stopMatch: StopMatch;
  weekdayTrips: number;
  skips: SkipRide[];
  /** Edges that use the distance estimate, as "line: a – b". */
  estimated: string[];
  tuned: Estimate;
  /** Share of GTFS edges the estimate gets within ±1 min, before and after tuning. */
  accuracyBefore: number;
  accuracyAfter: number;
  patterns: PatternCheck[];
  /** Each service and how many edges it has, in the order of the edges. */
  services: { service: string; line: LineId; edges: number }[];
  /** Edges with a straight-line shape, with the reason. */
  straight: { edge: string; reason: string }[];
}

function label(e: Pick<NetworkEdge, 'a' | 'b' | 'line'>): string {
  return `${e.line}: ${e.a} – ${e.b}`;
}

/** Per-line graphs of edge minutes, to ride along a line between any two of its stations. */
function lineGraphs(edges: readonly NetworkEdge[]): Map<LineId, Graph> {
  const byLine = new Map<LineId, NetworkEdge[]>();
  for (const e of edges) {
    let list = byLine.get(e.line);
    if (!list) byLine.set(e.line, (list = []));
    list.push(e);
  }
  return new Map([...byLine].map(([line, list]) => [line, graphFromEdges(list)]));
}

/** Edge minutes and sources, before shapes. */
export function edgeMinutes(
  stations: readonly Station[],
  files: GtfsFiles,
): { edges: Omit<NetworkEdge, 'shape' | 'shapeSource'>[]; report: Omit<NetworkReport, 'straight'> } {
  const byId = new Map(stations.map((s) => [s.id, s]));
  const pairs: LinePair[] = linePairs(lineRuns(stations));
  const pairKeys = new Set(pairs.map((p) => pairKey(p.a, p.b, p.line)));

  const stopMatch = matchStops(table(files, 'stops.txt'), stations);
  if (stopMatch.unmatched.length > 0) {
    const list = stopMatch.unmatched.map((u) => `${u.stopId} (${u.code} ${u.name})`).join(', ');
    throw new Error(`GTFS stops that match no station: ${list}`);
  }
  const weekday = weekdayServices(files);
  const trips = readTrips(files, stopMatch.stationByStop).filter((t) => weekday.has(t.service));
  const { edges: feed, skips } = feedEdges(trips, (key) => pairKeys.has(key));
  const serviceOf = edgeServices(trips, pairs, stations);

  const length = (p: Pick<LinePair, 'a' | 'b'>) => metres(byId.get(p.a)!, byId.get(p.b)!);
  const samples: Sample[] = [...feed.values()].map((e) => ({ line: e.line, metres: length(e), minutes: e.minutes }));
  const tuned = tuneEstimate(samples);

  const estimated: string[] = [];
  const edges = pairs.map((p) => {
    const key = pairKey(p.a, p.b, p.line);
    const service = serviceOf.get(key)!;
    const f = feed.get(key);
    if (f) return { ...p, service, minutes: f.minutes, source: 'gtfs' as const };
    estimated.push(label(p));
    return { ...p, service, minutes: round1(estimateMinutes(tuned, p.line, length(p))), source: 'estimate' as const };
  });
  const services: NetworkReport['services'] = [];
  for (const e of edges) {
    const known = services.find((s) => s.service === e.service);
    if (known) known.edges++;
    else services.push({ service: e.service, line: e.line, edges: 1 });
  }

  // The timetable check. A trip that skips stops rides along the line
  // through the stations it skips.
  const graphs = lineGraphs(edges as NetworkEdge[]);
  const patterns = checkPatterns(
    stopPatterns(trips),
    (from, to, line) => {
      const g = graphs.get(line);
      return g ? (shortestPath(g, from, to)?.minutes ?? null) : null;
    },
    PATTERN_TOLERANCE,
  );

  const dates = validDates(files);
  return {
    edges,
    report: {
      feedDates: { start: dates.start, end: dates.end },
      stopMatch,
      weekdayTrips: trips.length,
      skips,
      estimated,
      tuned,
      accuracyBefore: accuracy(START_ESTIMATE, samples),
      accuracyAfter: accuracy(tuned, samples),
      patterns,
      services,
    },
  };
}

/** Station ids that some station cannot reach, or [] when every station reaches every other one. */
export function unreachable(net: NetworkFile, stations: readonly Station[]): string[] {
  const graph = buildNetworkGraph(net);
  const ids = stations.map((s) => s.id);
  const inGraph = new Set(graphStations(graph));
  const missing = ids.filter((id) => !inGraph.has(id));
  if (missing.length > 0) return missing;
  const { minutes } = travelFrom(graph, ids[0]);
  // The graph is two-way, so if one station reaches all, all reach each other.
  return ids.filter((id) => !minutes.has(id));
}

export function buildNetwork(
  stations: readonly Station[],
  files: GtfsFiles,
  osm: OsmFile,
  generated: string,
): { file: NetworkFile; report: NetworkReport } {
  const byId = new Map(stations.map((s) => [s.id, s]));
  const { edges, report } = edgeMinutes(stations, files);
  const lines = [...new Set(edges.map((e) => e.line))];
  const index = buildTrackIndex(osm, lines);
  const straight: NetworkReport['straight'] = [];
  const full: NetworkEdge[] = edges.map((e) => {
    const cut = cutShape(index, byId.get(e.a)!, byId.get(e.b)!, e.line);
    if (cut.source === 'straight') straight.push({ edge: label(e), reason: cut.reason ?? '' });
    return { ...e, shape: cut.shape, shapeSource: cut.source };
  });
  const file: NetworkFile = { generated, transferMinutes: TRANSFER_MINUTES, edges: full };
  const cut = unreachable(file, stations);
  if (cut.length > 0) throw new Error(`Stations that cannot be reached: ${cut.join(', ')}`);
  return { file, report: { ...report, straight } };
}

/** Writes network.json with one edge per line, so diffs stay readable. */
export function formatNetworkFile(file: NetworkFile): string {
  const head = JSON.stringify({ generated: file.generated, transferMinutes: file.transferMinutes });
  const rows = file.edges.map((e) =>
    JSON.stringify({
      a: e.a,
      b: e.b,
      line: e.line,
      service: e.service,
      minutes: e.minutes,
      source: e.source,
      shapeSource: e.shapeSource,
      shape: e.shape,
    }),
  );
  return `${head.slice(0, -1)},"edges":[\n${rows.join(',\n')}\n]}\n`;
}
