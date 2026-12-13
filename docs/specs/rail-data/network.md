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
- For each stop pattern in the feed's weekday trips, the sum of the network's edge minutes along its stations is within ±3.5 min of that pattern's median trip time (first departure to last arrival). The range allows for off-peak trips, which run faster or slower than the single minutes value per edge (changed from ±2 min by the user on 2026-12-13). A stop pattern is one exact list of stations that a trip serves in order.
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
- **Check the network against the timetable's own trip times, not Google Maps.** It needs no lookups by hand, and it catches wrongly matched stations, missing directions and broken stop orders. It can't test the 5-minute change penalty, but that is our own modelling choice. The user chose this. (2026-12-13)
- Track shapes from OpenStreetMap: see [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## My calls
- An edge's minutes are the time from departure at one station to departure at the next, so each edge includes the stop at the next station. Take the median over weekday trips in each direction, then the mean of the two, to get one value per edge. The stop is at a different station in each direction, so the two directions differ. One median over both directions picks one direction's value, and the Circle Line loop then failed the timetable check by up to 2.8 min.
- Commit the feed ZIP (about 3.3 MB) in `data/raw/`, as the stations spec does with its raw file, so the network can be rebuilt without a key.
- Starting values before tuning on the GTFS edges: MRT average speed 36 km/h, LRT 25 km/h, 30 s stopped at each station.
- Transfer times in the feed, if it has any, are ignored. Our 5-minute change applies everywhere.
- LRT loops count as two-way, because trains run both ways around them.
- The timetable check compares stop patterns, not single trips, so one slow late-night trip doesn't fail it. The ±3.5 min allows for the stop at the last station, which edge minutes include, and for off-peak patterns of 1 or 2 trips. Those run up to 3.0 min faster or slower than the network (early morning on NSL and EWL, midday on CCL). Every pattern with 3 or more trips must also be within ±2 min, and a test checks it.
- Since Circle Line stage 6 opened, the feed runs HarbourFront, Keppel, Cantonment, Prince Edward Road, Marina Bay, Bayfront, Promenade as one line, so the CE branch is now part of a loop through Promenade. Promenade has 3 Circle Line neighbours: Esplanade, Nicoll Highway and Bayfront. The feed codes Marina Bay as CC33 and Bayfront as CC34, and Tanah Merah's branch platform as CG. These 3 codes match their stations through a written list of aliases.
- Rides into a trip's last station are left out of an edge's minutes. The feed's departure time there includes the train's turnaround wait (median 3.4 min at Pasir Ris), not a normal stop.
- Weekday trips are the services that `calendar.txt` runs Monday to Friday. Both Downtown Line weekday timetables count (to 1 Dec 2026 and from 2 Dec 2026). Their edge minutes are the same.
- A few feed trips skip stops, for example one weekday NSL trip from Yishun straight to Braddell. They give no edge minutes, and the timetable check rides them along the line.
- The distance estimate is tuned and tested although the feed covers every edge, so it is ready if a future feed lacks one.
- Track shapes: each station snaps to every running track within 150 m, and the shortest way along the tracks between the snaps is the shape. Tracks not tagged with the edge's line count as longer, so a shape keeps to its own line. A way more than 1.6 times the straight distance plus 400 m falls back to a straight line. Shapes are simplified to 5 m.
- Each edge's service comes from the weekday trips: two edges share a service when a trip rides from one straight into the other. The ride into a trip's last station counts here, though not for minutes, because without it the 2-ride CG shuttle (Tanah Merah, Expo, Changi Airport) splits in two. This gives 12 services: NSL, EWL, EWL-CG, NEL, CCL, DTL, TEL, BPLRT, SKLRT-E, SKLRT-W, PGLRT-E and PGLRT-W. A service whose stations mostly have the line's main code prefix gets the line's name. Others add a suffix from their prefix (CG, E for SE and PE, W for SW and PW).
- Circle Line around Promenade and Dhoby Ghaut: weekday trips ride Esplanade > Promenade > Nicoll Highway and Nicoll Highway > Promenade > Bayfront, both ways, but never Esplanade > Promenade > Bayfront. Dhoby Ghaut is the end of its stub. Through-rides join every Circle Line edge into one service, so Bayfront to Esplanade counts as no change, though real riders change at Promenade. Services are sets of edges, so they cannot show which way a train turns at a junction. No other junction has this problem: no trip rides between the EWL and the CG branch at Tanah Merah, or between the two loops at Sengkang or Punggol.

## Tasks
- [x] Build each line's station order from the codes, with a hand-written list for branches and loops, and tests for CG, CE and the 3 LRT loops
- [x] Add `npm run data:gtfs` that downloads the feed with `LTA_ACCOUNT_KEY` into `data/raw/`, prints its valid dates, and records its source and date in `data/raw/README.md`
- [x] Turn the feed's stop times into edge minutes matched to LTA station codes, with a test that lists any stop that doesn't match
- [x] Use the distance estimate, tuned on the GTFS edges, for any edge the feed lacks, and add 5-minute changes, with a test that every station reaches every other one
- [x] Check every weekday stop pattern in the feed against the network's edge minutes (within ±3.5 min of its median trip time), and list any that fail
- [x] Fetch rail track shapes from OpenStreetMap once into `data/raw/`, and cut them into one shape per edge, with a test that each shape starts and ends near its stations
- [x] Add `npm run data:network` that writes `public/data/network.json` and lists edges that fell back to straight lines
