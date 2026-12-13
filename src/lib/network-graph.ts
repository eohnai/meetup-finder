// Travel minutes and routes on the station network. No DOM here: the app and
// the Node data scripts both use this file.
//
// The graph is service-aware, so each change of train costs transferMinutes.
// A service is a set of edges that trains ride straight through, e.g. "EWL"
// or the CG branch "EWL-CG" (see NetworkEdge.service). A change of service
// costs transferMinutes even on the same line, e.g. Simei to Expo changes
// at Tanah Merah.
//
// Every station has one node per service that stops there (a "platform"
// node, e.g. "bishan@NSL" or "tanah-merah@EWL-CG") and one start node with
// the station's own id ("bishan"):
// - a ride joins two platforms of neighbouring stations on one service, both ways;
// - a change joins two platforms of the same station and costs transferMinutes;
// - the start node leads to each of its station's platforms for 0 minutes,
//   so a friend pays nothing to board their first line.
// Nothing leads back into a start node, so a change can't go through one for
// free. A friend arrives at a station when they reach any of its platforms,
// so getting off costs nothing either.
import { graphFromEdges, shortestPaths } from './graph';
import type { Graph, LineId, NetworkEdge, NetworkFile } from './types';

/** The parts of network.json that routing needs. */
export type RoutingNetwork = Pick<NetworkFile, 'transferMinutes'> & {
  edges: readonly Pick<NetworkEdge, 'a' | 'b' | 'line' | 'service' | 'minutes'>[];
};

/** One ride on one service, without changing trains. */
export interface Leg {
  line: LineId;
  /** The service ridden, e.g. "EWL-CG". */
  service: string;
  /** Station ids from boarding to getting off, in order. stations.length - 1 is the number of stops. */
  stations: string[];
  /** Ride minutes for this leg, rounded to 0.1. */
  minutes: number;
}

/** The quickest way from one station to another. */
export interface Route {
  /** Total minutes: the legs plus transferMinutes for each change, rounded to 0.1. */
  minutes: number;
  /** One leg per service ridden. Empty when the trip starts and ends at the same station. legs.length - 1 is the number of changes. */
  legs: Leg[];
}

/** Minutes from one station to every station, and the route to each. */
export interface Travel {
  from: string;
  /** Minutes to each station it can reach, rounded to 0.1. Includes `from` itself at 0. */
  minutes: Map<string, number>;
  /** The route to a station, or null if it can't be reached. */
  routeTo(to: string): Route | null;
}

/** Node id for a station's platform on a service, e.g. "bishan@NSL" or "expo@EWL-CG". */
export function platformNode(station: string, service: string): string {
  return `${station}@${service}`;
}

/** Splits a platform node id into its station and service. */
function parsePlatform(node: string): { station: string; service: string } {
  const at = node.lastIndexOf('@');
  return { station: node.slice(0, at), service: node.slice(at + 1) };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Builds the service-aware graph from network.json. Ride edges carry their line as the label. */
export function buildNetworkGraph(net: RoutingNetwork): Graph {
  const graph = graphFromEdges(
    net.edges.map((e) => ({
      a: platformNode(e.a, e.service),
      b: platformNode(e.b, e.service),
      minutes: e.minutes,
      line: e.line,
    })),
  );

  // Services at each station.
  const servicesAt = new Map<string, Set<string>>();
  for (const e of net.edges) {
    for (const s of [e.a, e.b]) {
      let set = servicesAt.get(s);
      if (!set) servicesAt.set(s, (set = new Set()));
      set.add(e.service);
    }
  }

  for (const [station, services] of servicesAt) {
    if (graph.has(station)) throw new Error(`Station id ${station} clashes with a platform node`);
    const platforms = [...services].map((sv) => platformNode(station, sv));
    graph.set(
      station,
      platforms.map((to) => ({ to, minutes: 0, line: 'board' })),
    );
    for (const from of platforms) {
      for (const to of platforms) {
        if (from !== to) graph.get(from)!.push({ to, minutes: net.transferMinutes, line: 'transfer' });
      }
    }
  }
  return graph;
}

/** Station ids in the graph: the start nodes. */
export function graphStations(graph: Graph): string[] {
  return [...graph.keys()].filter((id) => !id.includes('@'));
}

/**
 * Minutes from one station to every other station, using shortestPaths from
 * graph.ts. Throws if the station is not in the graph.
 */
export function travelFrom(graph: Graph, from: string): Travel {
  if (!graph.has(from) || from.includes('@')) throw new Error(`Unknown station: ${from}`);
  const { dist, prev } = shortestPaths(graph, from);

  // For each station, the platform reached first.
  const best = new Map<string, { node: string; minutes: number }>();
  for (const [node, minutes] of dist) {
    if (!node.includes('@')) continue;
    const { station } = parsePlatform(node);
    const known = best.get(station);
    if (!known || minutes < known.minutes) best.set(station, { node, minutes });
  }
  best.delete(from);

  const minutes = new Map<string, number>([[from, 0]]);
  for (const [station, b] of best) minutes.set(station, round1(b.minutes));

  /** The quickest ride edge from node a to node b. */
  const ride = (a: string, b: string): { minutes: number; line: LineId } => {
    let quickest: { minutes: number; line: LineId } | undefined;
    for (const e of graph.get(a) ?? []) {
      if (e.to === b && (!quickest || e.minutes < quickest.minutes)) {
        quickest = { minutes: e.minutes, line: e.line as LineId };
      }
    }
    return quickest!;
  };

  return {
    from,
    minutes,
    routeTo(to: string): Route | null {
      if (to === from) return { minutes: 0, legs: [] };
      const end = best.get(to);
      if (!end) return null;
      // Walk back from the arrival platform to the start node.
      const nodes: string[] = [];
      for (let node = end.node; node !== from; node = prev.get(node)!) nodes.push(node);
      nodes.reverse();

      // Group the platforms into legs, one per service. A leg always has at
      // least one ride: boarding and then changing at once would cost a
      // change for nothing. So the line comes from the leg's first ride.
      const legs: Leg[] = [];
      for (let i = 0; i < nodes.length; i++) {
        const { station, service } = parsePlatform(nodes[i]);
        const leg = legs[legs.length - 1];
        if (leg && leg.service === service) {
          leg.stations.push(station);
          leg.minutes += ride(nodes[i - 1], nodes[i]).minutes;
        } else {
          // Boarding the first service, or a change of service at this station.
          legs.push({ line: ride(nodes[i], nodes[i + 1]).line, service, stations: [station], minutes: 0 });
        }
      }
      for (const leg of legs) leg.minutes = round1(leg.minutes);
      return { minutes: round1(end.minutes), legs };
    },
  };
}
