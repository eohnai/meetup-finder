// The hand-made 6-station sample of the North-South Line. Its minutes are made
// up. The unit tests for rankStations use it; the page uses the real network.
import sample from '../../tests/fixtures/ns-sample.json';
import { graphFromEdges } from './graph';
import type { Graph } from './types';

export interface SampleStation {
  id: string;
  name: string;
  code: string;
  lat: number;
  lng: number;
}

export const SAMPLE_STATIONS: readonly SampleStation[] = sample.stations;

export const SAMPLE_GRAPH: Graph = graphFromEdges(sample.edges.map((e) => ({ ...e, line: 'NSL' })));
