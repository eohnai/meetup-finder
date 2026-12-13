# Network

Needs: stations, app/meet-station

## Goal
A script builds `public/data/network.json`: which stations are next to each other on each line, the ride minutes between them, the 5-minute changes at interchanges, and a track shape for each station pair. The app's routes spec ranks stations and draws routes from this file. See the [area file](area.md).

## Done when
- `npm run data:network` writes `public/data/network.json`.
- Every station can reach every other station.
- Tests cover the CG branch (Tanah Merah, Expo, Changi Airport), the CE branch (Promenade, Bayfront, Marina Bay), and the Bukit Panjang, Sengkang and Punggol LRT loops.
- Every edge that mrt-graph covers uses its minutes. Every other edge (the Thomson-East Coast Line and stations opened after 2018) uses the distance estimate, and the script lists which edges came from which source.
- The distance estimate, tuned on mrt-graph's edges, is within ±1 min of mrt-graph on at least 80% of them.
- 5 reference trips come out within ±4 min of Google Maps' train time: Tampines→Bishan, Boon Lay→Bishan, Woodlands→Toa Payoh, Punggol→Serangoon, Woodlands North→Outram Park (Thomson-East Coast Line).
- Every edge has a track shape that starts and ends within 150 m of its two stations. An edge with no shape in the OpenStreetMap data falls back to a straight line, and the script lists those edges.

## Out of scope
- Timetables, waiting for a train, and service closures.
- Future lines.

## Constraints
- mrt-graph has no licence file. Credit it in `data/raw/README.md` and on the site's about line.
- Reuse the shortest-path function in `src/lib/graph.ts` from `app/meet-station`, so the app and the scripts compute minutes the same way.

## Verify
- Seam: `npm run data:network`, and `shortestPath` in `src/lib/graph.ts` run on the built file
- Commands: `npm test`, `npm run typecheck`, `npm run data:network`

## Decisions
- Ride minutes from mrt-graph, distance estimate for the rest, 5-minute changes: see [area decisions](area.md#decisions)
- Track shapes from OpenStreetMap: see [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## My calls
- Starting values before tuning on mrt-graph: MRT average speed 36 km/h, LRT 25 km/h, 30 s stopped at each station.
- mrt-graph's own transfer times are ignored; our 5-minute change applies everywhere.
- LRT loops count as two-way, because trains run both ways around them.
- The 5 reference trips and their Google Maps times live in `tests/fixtures/reference-trips.json`.

## Tasks
- [ ] Build each line's station order from the codes, with a hand-written list for branches and loops, and tests for CG, CE and the 3 LRT loops
- [ ] Import mrt-graph's edge minutes into `data/raw/mrt-graph-edges.json`, matched to LTA station codes, with a test that lists any names that don't match
- [ ] Tune the distance estimate on mrt-graph's edges, use it for edges mrt-graph lacks, and add 5-minute changes, with a test that every station reaches every other one
- [ ] Record Google Maps train times for the 5 reference trips and check all are within ±4 min
- [ ] Fetch rail track shapes from OpenStreetMap once into `data/raw/`, and cut them into one shape per edge, with a test that each shape starts and ends near its stations
- [ ] Add `npm run data:network` that writes `public/data/network.json` and lists edges that fell back to straight lines
