# Meet station

Needs: scaffold

## Goal
The thinnest path that works end to end: pick 2 stations on a small hand-made sample line, press Find, and see the meeting station marked on the map. It proves the picker, the search and the map connect before the real data arrives. See the [area file](area.md).

## Done when
- With a 6-station sample of the NS line (Woodlands, Yishun, Ang Mo Kio, Bishan, Toa Payoh, Novena), picking Woodlands and Novena and pressing Find marks the station with the shortest longest trip.
- Unit tests for `shortestPath` and `rankStations` pass.
- `npx playwright test meet-station` passes.

## Out of scope
- The real network, drawing routes, top 3, the tie-break and the total-travel rule.
- The styled station picker (that is `station-picker`).

## Verify
- Seam: `rankStations` in `src/lib/meet.ts`, and the page through Playwright
- Commands: `npm test`, `npm run typecheck`, `npx playwright test meet-station`

## My calls
- `shortestPath` (Dijkstra) lives in `src/lib/graph.ts`, so `rail-data/network` can reuse it.
- The sample line uses made-up minutes, kept in a test fixture, not in `public/data/`.
- Two plain `<select>` boxes for now. `station-picker` replaces them.
- `rankStations` leaves out stations that some start cannot reach, and orders equal longest trips by station id, so results never change between runs. The tie-break spec replaces the id order.
- The map's zoom buttons moved to the top right, so the panel on the left does not cover them.

## Tasks
- [x] Add `shortestPath` in `src/lib/graph.ts`, with tests on the 6-station sample line
- [x] Add `rankStations(graph, starts)` in `src/lib/meet.ts` that orders stations by longest trip, with tests
- [x] Add 2 station selects and a Find button that marks the best station on the map
- [x] Add the Playwright test `meet-station`
