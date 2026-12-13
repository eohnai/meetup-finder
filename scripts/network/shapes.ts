// Cuts OpenStreetMap track lines into one shape per edge.
//
// The track ways become one graph of track points, joined where ways share
// an OSM node. For an edge from station a to station b on a line, each
// station is snapped to every track segment within SNAP_METRES, and the
// shortest way along the tracks between the two snaps is the shape. Tracks
// tagged with the edge's line are preferred: travel on other tracks counts
// as longer, so a shape keeps to its own line where it can.
//
// An edge gets a straight line from a to b instead when no track lies within
// SNAP_METRES of a station, or when the only way along the tracks is much
// longer than the straight distance (a sign that it left the line).
import { graphFromEdges, shortestPaths } from '../../src/lib/graph.ts';
import type { Graph, LineId } from '../../src/lib/types.ts';
import { type LatLng, type XY, dist, lineLength, projectOnSegment, round6, simplify, toLatLng, toXY } from './geo.ts';
import type { OsmFile, OsmWay } from './osm.ts';

/** A shape must start and end within this many metres of its stations. */
export const SNAP_METRES = 150;
/** Douglas-Peucker tolerance for the saved shapes. */
export const SIMPLIFY_METRES = 5;
/** A track shape longer than this many times the straight distance, plus MAX_DETOUR_EXTRA, is rejected. */
export const MAX_DETOUR_RATIO = 1.6;
export const MAX_DETOUR_EXTRA = 400;

/** How much longer travel counts on a track not tagged with the edge's line. */
const UNKNOWN_LINE_COST = 1.25;
const OTHER_LINE_COST = 4;
/** How much a metre between a station and its snap point counts, so the nearer track wins. */
const SNAP_COST = 2;

/** Track ways that are not running lines: depot yards, sidings, spurs, closed tracks. */
const SKIP_SERVICES = new Set(['yard', 'siding', 'spur', 'disused']);

/** The line an OSM way belongs to, from its ref and name tags. null when unknown, 'other' for non-MRT lines. */
export function wayLine(tags: Record<string, string> = {}): LineId | 'other' | null {
  const byRef: Record<string, LineId> = {
    NSL: 'NSL',
    EWL: 'EWL',
    CGL: 'EWL',
    NEL: 'NEL',
    CCL: 'CCL',
    DTL: 'DTL',
    TEL: 'TEL',
    BPL: 'BPLRT',
    SKL: 'SKLRT',
    PGL: 'PGLRT',
  };
  if (tags.ref && byRef[tags.ref]) return byRef[tags.ref];
  const name = `${tags.name ?? ''} ${tags.ref ?? ''}`;
  const byName: [RegExp, LineId | 'other'][] = [
    [/North South/i, 'NSL'],
    [/East.West/i, 'EWL'],
    [/North East/i, 'NEL'],
    [/Circle Line|\bCCL\b/i, 'CCL'],
    [/Downtown/i, 'DTL'],
    [/Thomson/i, 'TEL'],
    [/Bukit Panjang/i, 'BPLRT'],
    [/Sengkang/i, 'SKLRT'],
    [/Punggol/i, 'PGLRT'],
    [/Sentosa/i, 'other'],
  ];
  for (const [re, line] of byName) if (re.test(name)) return line;
  return null;
}

/** True for ways that are part of a running line, not a depot or another railway. */
export function isRunningTrack(way: OsmWay): boolean {
  const tags = way.tags ?? {};
  if (!['subway', 'light_rail', 'monorail'].includes(tags.railway ?? '')) return false;
  if (SKIP_SERVICES.has(tags.service ?? '')) return false;
  return wayLine(tags) !== 'other';
}

interface Segment {
  from: string;
  to: string;
  a: XY;
  b: XY;
  line: LineId | null;
}

/** The running tracks as segments between OSM nodes, ready to cut shapes from. */
export interface TrackIndex {
  points: Map<string, XY>;
  segments: Segment[];
  /** One graph per line: segment lengths in metres, weighted to prefer that line's tracks. */
  graphs: Map<LineId, Graph>;
}

export function buildTrackIndex(osm: OsmFile, lines: readonly LineId[]): TrackIndex {
  const points = new Map<string, XY>();
  const segments: Segment[] = [];
  for (const way of osm.elements) {
    if (way.type !== 'way' || !isRunningTrack(way)) continue;
    const line = wayLine(way.tags) as LineId | null;
    if (way.nodes.length !== way.geometry.length) throw new Error(`OSM way ${way.id} has nodes without points`);
    for (let i = 0; i < way.nodes.length; i++) {
      points.set(String(way.nodes[i]), toXY({ lat: way.geometry[i].lat, lng: way.geometry[i].lon }));
    }
    for (let i = 0; i + 1 < way.nodes.length; i++) {
      const from = String(way.nodes[i]);
      const to = String(way.nodes[i + 1]);
      segments.push({ from, to, a: points.get(from)!, b: points.get(to)!, line });
    }
  }
  const graphs = new Map<LineId, Graph>();
  for (const line of lines) {
    graphs.set(
      line,
      graphFromEdges(
        segments.map((s) => ({
          a: s.from,
          b: s.to,
          minutes: dist(s.a, s.b) * (s.line === line ? 1 : s.line === null ? UNKNOWN_LINE_COST : OTHER_LINE_COST),
        })),
      ),
    );
  }
  return { points, segments, graphs };
}

export interface CutShape {
  shape: [number, number][];
  source: 'osm' | 'straight';
  /** Why the edge fell back to a straight line. */
  reason?: string;
}

/** A straight line from a to b. */
export function straightShape(a: LatLng, b: LatLng): [number, number][] {
  return [
    [round6(a.lat), round6(a.lng)],
    [round6(b.lat), round6(b.lng)],
  ];
}

/** Every segment within SNAP_METRES of a point, with where the point lands on it. */
function snaps(index: TrackIndex, p: XY) {
  const out: { seg: number; point: XY; t: number; distance: number }[] = [];
  index.segments.forEach((s, seg) => {
    // Quick box test before the exact distance.
    if (
      p.x < Math.min(s.a.x, s.b.x) - SNAP_METRES ||
      p.x > Math.max(s.a.x, s.b.x) + SNAP_METRES ||
      p.y < Math.min(s.a.y, s.b.y) - SNAP_METRES ||
      p.y > Math.max(s.a.y, s.b.y) + SNAP_METRES
    ) {
      return;
    }
    const proj = projectOnSegment(p, s.a, s.b);
    if (proj.distance <= SNAP_METRES) out.push({ seg, ...proj });
  });
  return out;
}

/**
 * The track shape from station a to station b on a line, as [lat, lng]
 * points, simplified. Falls back to a straight line with a reason.
 */
export function cutShape(index: TrackIndex, a: LatLng, b: LatLng, line: LineId): CutShape {
  const pa = toXY(a);
  const pb = toXY(b);
  const fromSnaps = snaps(index, pa);
  const toSnaps = snaps(index, pb);
  const fallback = (reason: string): CutShape => ({ shape: straightShape(a, b), source: 'straight', reason });
  if (fromSnaps.length === 0) return fallback(`no track within ${SNAP_METRES} m of the first station`);
  if (toSnaps.length === 0) return fallback(`no track within ${SNAP_METRES} m of the second station`);

  // Add a start node joined to every snap point near a, and an end node
  // joined from every snap point near b. Each snap point joins the two ends
  // of its segment. The base graph is not changed: lists are copied.
  const base = index.graphs.get(line)!;
  const graph: Graph = new Map(base);
  const coords = new Map<string, XY>(index.points);
  const add = (from: string, to: string, minutes: number) => {
    graph.set(from, [...(graph.get(from) ?? []), { to, minutes }]);
  };
  const weight = (seg: Segment) =>
    seg.line === line ? 1 : seg.line === null ? UNKNOWN_LINE_COST : OTHER_LINE_COST;
  fromSnaps.forEach((s, i) => {
    const id = `start:${i}`;
    const seg = index.segments[s.seg];
    coords.set(id, s.point);
    add('start', id, s.distance * SNAP_COST);
    add(id, seg.from, dist(s.point, seg.a) * weight(seg));
    add(id, seg.to, dist(s.point, seg.b) * weight(seg));
  });
  toSnaps.forEach((s, j) => {
    const id = `end:${j}`;
    const seg = index.segments[s.seg];
    coords.set(id, s.point);
    add(seg.from, id, dist(s.point, seg.a) * weight(seg));
    add(seg.to, id, dist(s.point, seg.b) * weight(seg));
    add(id, 'end', s.distance * SNAP_COST);
    // Both stations snap to one segment: ride along it directly.
    fromSnaps.forEach((f, i) => {
      if (f.seg === s.seg) add(`start:${i}`, id, dist(f.point, s.point) * weight(seg));
    });
  });

  const { dist: d, prev } = shortestPaths(graph, 'start');
  if (!d.has('end')) return fallback('the tracks near the two stations do not join');
  const path: XY[] = [];
  for (let node = prev.get('end')!; node !== 'start'; node = prev.get(node)!) path.push(coords.get(node)!);
  path.reverse();

  const straight = dist(pa, pb);
  const length = lineLength(path);
  if (length > straight * MAX_DETOUR_RATIO + MAX_DETOUR_EXTRA) {
    return fallback(`track route is ${Math.round(length)} m, against ${Math.round(straight)} m straight`);
  }
  const shape = simplify(path, SIMPLIFY_METRES).map((p) => {
    const ll = toLatLng(p);
    return [round6(ll.lat), round6(ll.lng)] as [number, number];
  });
  return { shape, source: 'osm' };
}
