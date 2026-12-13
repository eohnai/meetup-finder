// Shortest paths on a weighted graph. No DOM here: the app and the Node data
// scripts both use this file.
import type { Graph } from './types';

export interface ShortestPaths {
  /** Minutes from the source to each node it can reach. */
  dist: Map<string, number>;
  /** For each reached node except the source, the node before it on the shortest path. */
  prev: Map<string, string>;
}

/** A two-way ride between 2 nodes, used to build a graph. */
export interface UndirectedEdge {
  a: string;
  b: string;
  minutes: number;
  line?: string;
}

/** Build a graph where each edge can be travelled both ways. */
export function graphFromEdges(edges: readonly UndirectedEdge[]): Graph {
  const graph: Graph = new Map();
  const add = (from: string, to: string, minutes: number, line?: string) => {
    let list = graph.get(from);
    if (!list) graph.set(from, (list = []));
    list.push(line === undefined ? { to, minutes } : { to, minutes, line });
  };
  for (const e of edges) {
    add(e.a, e.b, e.minutes, e.line);
    add(e.b, e.a, e.minutes, e.line);
  }
  return graph;
}

/**
 * Dijkstra from one source to every node it can reach.
 * Edge minutes must not be negative. Nodes it cannot reach are left out of dist.
 */
export function shortestPaths(graph: Graph, source: string): ShortestPaths {
  const dist = new Map<string, number>([[source, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  const heap = new MinHeap();
  heap.push(source, 0);

  for (let item = heap.pop(); item; item = heap.pop()) {
    const [node, d] = item;
    if (done.has(node)) continue;
    done.add(node);
    for (const edge of graph.get(node) ?? []) {
      if (edge.minutes < 0) throw new Error(`Negative minutes on edge ${node} -> ${edge.to}`);
      const next = d + edge.minutes;
      const known = dist.get(edge.to);
      if (known === undefined || next < known) {
        dist.set(edge.to, next);
        prev.set(edge.to, node);
        heap.push(edge.to, next);
      }
    }
  }
  return { dist, prev };
}

/** The quickest path from one node to another, or null if there is none. */
export function shortestPath(
  graph: Graph,
  from: string,
  to: string,
): { minutes: number; path: string[] } | null {
  const { dist, prev } = shortestPaths(graph, from);
  const minutes = dist.get(to);
  if (minutes === undefined) return null;
  const path = [to];
  for (let node = to; node !== from; ) {
    node = prev.get(node)!;
    path.push(node);
  }
  return { minutes, path: path.reverse() };
}

/** A small binary min-heap of [node, minutes] pairs. */
class MinHeap {
  private items: [string, number][] = [];

  push(node: string, minutes: number): void {
    const items = this.items;
    items.push([node, minutes]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent][1] <= items[i][1]) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }

  pop(): [string, number] | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let min = i;
        if (l < items.length && items[l][1] < items[min][1]) min = l;
        if (r < items.length && items[r][1] < items[min][1]) min = r;
        if (min === i) break;
        [items[min], items[i]] = [items[i], items[min]];
        i = min;
      }
    }
    return top;
  }
}
