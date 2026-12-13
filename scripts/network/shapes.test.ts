import { describe, expect, it } from 'vitest';
import { metres } from './geo';
import type { OsmFile, OsmWay } from './osm';
import { SNAP_METRES, buildTrackIndex, cutShape, isRunningTrack, wayLine } from './shapes';

/** A way through [lat, lng] points, with node ids given or numbered from start. */
function way(id: number, nodes: number[], points: [number, number][], tags: Record<string, string>): OsmWay {
  return { type: 'way', id, nodes, geometry: points.map(([lat, lon]) => ({ lat, lon })), tags };
}

// About 111 m per 0.001 degrees.
const A = { lat: 1.3, lng: 103.8 };
const B = { lat: 1.3, lng: 103.82 };

describe('wayLine and isRunningTrack', () => {
  it('reads the line from ref or name', () => {
    expect(wayLine({ ref: 'CGL' })).toBe('EWL');
    expect(wayLine({ name: 'North South Line (NS)' })).toBe('NSL');
    expect(wayLine({ name: 'Circle Line Extension (CE)' })).toBe('CCL');
    expect(wayLine({ name: 'Thomson–East Coast Line', ref: 'TEL' })).toBe('TEL');
    expect(wayLine({ name: 'Sentosa Express' })).toBe('other');
    expect(wayLine({})).toBeNull();
  });

  it('skips depot yards, sidings and Sentosa Express', () => {
    expect(isRunningTrack(way(1, [1, 2], [[1, 1], [1, 2]], { railway: 'subway', service: 'yard' }))).toBe(false);
    expect(isRunningTrack(way(1, [1, 2], [[1, 1], [1, 2]], { railway: 'monorail', name: 'Sentosa Express' }))).toBe(false);
    expect(isRunningTrack(way(1, [1, 2], [[1, 1], [1, 2]], { railway: 'subway', service: 'crossover' }))).toBe(true);
    expect(isRunningTrack(way(1, [1, 2], [[1, 1], [1, 2]], { railway: 'monorail' }))).toBe(true);
  });
});

describe('cutShape', () => {
  it("follows the edge's own line and starts and ends near its stations", () => {
    // NSL track: 50 m north of the stations, bending 300 m north in the middle.
    // EWL track: straight along the stations, but the wrong line.
    const osm: OsmFile = {
      elements: [
        way(1, [1, 2, 3], [[1.30045, 103.799], [1.3027, 103.81], [1.30045, 103.821]], { railway: 'subway', ref: 'NSL' }),
        way(2, [4, 5], [[1.3, 103.799], [1.3, 103.821]], { railway: 'subway', ref: 'EWL' }),
      ],
    };
    const index = buildTrackIndex(osm, ['NSL', 'EWL']);
    const nsl = cutShape(index, A, B, 'NSL');
    expect(nsl.source).toBe('osm');
    expect(nsl.shape.some(([lat]) => lat > 1.302)).toBe(true);
    expect(metres(A, { lat: nsl.shape[0][0], lng: nsl.shape[0][1] })).toBeLessThanOrEqual(SNAP_METRES);
    expect(metres(B, { lat: nsl.shape.at(-1)![0], lng: nsl.shape.at(-1)![1] })).toBeLessThanOrEqual(SNAP_METRES);

    const ewl = cutShape(index, A, B, 'EWL');
    expect(ewl.source).toBe('osm');
    expect(ewl.shape).toEqual([
      [1.3, 103.8],
      [1.3, 103.82],
    ]);
  });

  it('joins ways that share a node', () => {
    const osm: OsmFile = {
      elements: [
        way(1, [1, 2], [[1.3, 103.799], [1.301, 103.81]], { railway: 'subway', ref: 'DTL' }),
        way(2, [2, 3], [[1.301, 103.81], [1.3, 103.821]], { railway: 'subway', ref: 'DTL' }),
      ],
    };
    const cut = cutShape(buildTrackIndex(osm, ['DTL']), A, B, 'DTL');
    expect(cut.source).toBe('osm');
    expect(cut.shape).toHaveLength(3);
  });

  it('falls back to a straight line when no track is near a station, or the tracks do not join', () => {
    const far: OsmFile = {
      elements: [way(1, [1, 2], [[1.31, 103.799], [1.31, 103.821]], { railway: 'subway', ref: 'NSL' })],
    };
    const cut = cutShape(buildTrackIndex(far, ['NSL']), A, B, 'NSL');
    expect(cut).toEqual({
      shape: [
        [1.3, 103.8],
        [1.3, 103.82],
      ],
      source: 'straight',
      reason: `no track within ${SNAP_METRES} m of the first station`,
    });

    const apart: OsmFile = {
      elements: [
        way(1, [1, 2], [[1.3, 103.799], [1.3, 103.805]], { railway: 'subway', ref: 'NSL' }),
        way(2, [3, 4], [[1.3, 103.815], [1.3, 103.821]], { railway: 'subway', ref: 'NSL' }),
      ],
    };
    expect(cutShape(buildTrackIndex(apart, ['NSL']), A, B, 'NSL').reason).toMatch(/do not join/);
  });

  it('rejects a track route that is far longer than the straight line', () => {
    // A 2.2 km gap crossed by a 6 km detour.
    const osm: OsmFile = {
      elements: [
        way(1, [1, 2, 3, 4], [[1.3, 103.799], [1.327, 103.799], [1.327, 103.821], [1.3, 103.821]], {
          railway: 'subway',
          ref: 'NSL',
        }),
      ],
    };
    expect(cutShape(buildTrackIndex(osm, ['NSL']), A, B, 'NSL').reason).toMatch(/track route is/);
  });
});
