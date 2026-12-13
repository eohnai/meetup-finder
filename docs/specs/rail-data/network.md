# Network

Needs: stations, app/meet-station

## Goal
A script builds `public/data/network.json`: which stations are next to each other on each line, the ride minutes between them, the 5-minute changes at interchanges, and a track shape for each station pair. The app's routes spec ranks stations and draws routes from this file. See the [area file](area.md).

## Done when
- `npm run data:network` writes `public/data/network.json`.
- Every station can reach every other station.
- Tests cover the CG branch (Tanah Merah, Expo, Changi Airport), the CE branch (Promenade, Bayfront, Marina Bay), and the Bukit Panjang, Sengkang and Punggol LRT loops.
- 5 reference trips come out within ±4 min of Google Maps' train time: Tampines→Bishan, Boon Lay→Bishan, Woodlands→Toa Payoh, Punggol→Serangoon, Jurong East→Outram Park.
- Every edge has a track shape that starts and ends within 150 m of its two stations. An edge with no shape in the OpenStreetMap data falls back to a straight line, and the script lists those edges.

## Out of scope
- Timetables, waiting for a train, and service closures.
- Future lines.

## Constraints
- Reuse the shortest-path function in `src/lib/graph.ts` from `app/meet-station`, so the app and the scripts compute minutes the same way.

## Verify
- Seam: `npm run data:network`, and `shortestPath` in `src/lib/graph.ts` run on the built file
- Commands: `npm test`, `npm run typecheck`, `npm run data:network`

## Decisions
- Ride time from distance, 5-minute changes: see [area decisions](area.md#decisions)
- Track shapes from OpenStreetMap: see [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## My calls
- Starting values to tune: MRT average speed 36 km/h, LRT 25 km/h, 30 s stopped at each station.
- LRT loops count as two-way, because trains run both ways around them.
- The 5 reference trips and their Google Maps times live in `tests/fixtures/reference-trips.json`.

## Tasks
- [ ] Build each line's station order from the codes, with a hand-written list for branches and loops, and tests for CG, CE and the 3 LRT loops
- [ ] Add ride minutes for each edge from distance, and 5-minute changes at interchanges, with a test that every station reaches every other one
- [ ] Record Google Maps train times for the 5 reference trips, and tune speed and stop time until all are within ±4 min
- [ ] Fetch rail track shapes from OpenStreetMap once into `data/raw/`, and cut them into one shape per edge, with a test that each shape starts and ends near its stations
- [ ] Add `npm run data:network` that writes `public/data/network.json` and lists edges that fell back to straight lines
