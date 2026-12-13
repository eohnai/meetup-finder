# Network

Needs: stations, app/meet-station

## Goal
A script builds `public/data/network.json`: which stations are next to each other on each line, the ride minutes between them, the 5-minute changes at interchanges, and a track shape for each station pair. The app's routes spec ranks stations and draws routes from this file. See the [area file](area.md).

## Done when
- `npm run data:gtfs` downloads the GTFS train feed into `data/raw/gtfs-train.zip` and prints the dates the feed is valid for.
- `npm run data:network` reads the saved feed, without downloading it, and writes `public/data/network.json`.
- Every station can reach every other station.
- Tests cover the CG branch (Tanah Merah, Expo, Changi Airport), the CE branch (Promenade, Bayfront, Marina Bay), and the Bukit Panjang, Sengkang and Punggol LRT loops.
- Every edge that the GTFS feed covers uses the feed's minutes. Any other edge uses the distance estimate, and the script lists those edges.
- If any edge uses the distance estimate, the estimate is first tuned on the GTFS edges. It must be within ±1 min of them on at least 80%.
- 5 reference trips come out within ±4 min of Google Maps' train time: Tampines→Bishan, Boon Lay→Bishan, Woodlands→Toa Payoh, Punggol→Serangoon, Woodlands North→Outram Park (Thomson-East Coast Line).
- Every edge has a track shape that starts and ends within 150 m of its two stations. An edge with no shape in the OpenStreetMap data falls back to a straight line, and the script lists those edges.

## Out of scope
- Waiting for a train, time between trains, differences by time of day, and service closures. The timetable gives ride minutes only.
- Future lines.

## Constraints
- Credit LTA DataMall under the Singapore Open Data Licence in `data/raw/README.md` and on the site's about line.
- The DataMall key lives in `.env` as `LTA_ACCOUNT_KEY`, which git ignores. Only `npm run data:gtfs` uses it.
- Reuse the shortest-path function in `src/lib/graph.ts` from `app/meet-station`, so the app and the scripts compute minutes the same way.

## Verify
- Seam: `npm run data:network`, and `shortestPath` in `src/lib/graph.ts` run on the built file
- Commands: `npm test`, `npm run typecheck`, `npm run data:network`

## Decisions
- Ride minutes from the GTFS feed, distance estimate only for edges it lacks, 5-minute changes: see [area decisions](area.md#decisions)
- Track shapes from OpenStreetMap: see [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## My calls
- An edge's minutes are the time from departure at one station to departure at the next, so each edge includes the stop at the next station. Take the median over weekday trips, in both directions, to get one value per edge.
- Commit the feed ZIP (about 3.3 MB) in `data/raw/`, as the stations spec does with its raw file, so the network can be rebuilt without a key.
- Starting values before tuning on the GTFS edges: MRT average speed 36 km/h, LRT 25 km/h, 30 s stopped at each station.
- Transfer times in the feed, if it has any, are ignored. Our 5-minute change applies everywhere.
- LRT loops count as two-way, because trains run both ways around them.
- The 5 reference trips and their Google Maps times live in `tests/fixtures/reference-trips.json`.

## Tasks
- [ ] Build each line's station order from the codes, with a hand-written list for branches and loops, and tests for CG, CE and the 3 LRT loops
- [ ] Add `npm run data:gtfs` that downloads the feed with `LTA_ACCOUNT_KEY` into `data/raw/`, prints its valid dates, and records its source and date in `data/raw/README.md`
- [ ] Turn the feed's stop times into edge minutes matched to LTA station codes, with a test that lists any stop that doesn't match
- [ ] Use the distance estimate, tuned on the GTFS edges, for any edge the feed lacks, and add 5-minute changes, with a test that every station reaches every other one
- [ ] Record Google Maps train times for the 5 reference trips and check all are within ±4 min
- [ ] Fetch rail track shapes from OpenStreetMap once into `data/raw/`, and cut them into one shape per edge, with a test that each shape starts and ends near its stations
- [ ] Add `npm run data:network` that writes `public/data/network.json` and lists edges that fell back to straight lines
