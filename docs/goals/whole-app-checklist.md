# Done-when checklist: whole app

Every "Done when" line in the 9 specs, with its evidence. Checked 2026-12-13 after the last wave. All commands ran on branch `feat/app`, with nothing committed.

Final check run (turn 14):
- `npm test`: 26 files, 255 tests passed, exit 0.
- `npm run typecheck`: exit 0.
- `npm run build`: exit 0.
- `npx playwright test`: 27 passed, exit 0.
- `npm run data:gtfs && npm run data:stations && npm run data:network && npm run data:food`: exit 0.

Result: 46 lines. 45 pass, 0 fail, 1 waits for the user's push.

## app/scaffold

| Done when | Result | Evidence |
|---|---|---|
| `npm run dev` shows a dark map of Singapore, fitted to the island, with OneMap's attribution. | pass | e2e `smoke: page loads and a OneMap tile appears` (checks a OneMap Night tile and "OneMap" in the attribution). The map fits `SINGAPORE_BOUNDS` (`src/map.ts`). A screenshot at 1280×800 showed the island filling the screen (turn 1). |
| `npm test`, `npm run typecheck` and `npm run build` pass. | pass | Final check run above. |
| `npx playwright test smoke` passes: the page loads and at least one map tile appears. | pass | e2e `smoke: page loads and a OneMap tile appears`. |
| A push to `main` runs the checks and deploys to GitHub Pages, and the live URL shows the map. | waits for the user | `.github/workflows/deploy.yml` is written. It needs the user's push. Task marked "(blocked: needs the user to push)". |

## app/meet-station

| Done when | Result | Evidence |
|---|---|---|
| With a 6-station sample of the NS line, picking Woodlands and Novena and pressing Find marks the station with the shortest longest trip. | pass | Unit `picks Ang Mo Kio for Woodlands and Novena on the NS sample` (`src/lib/meet.test.ts`, on `tests/fixtures/ns-sample.json`). The page now uses the real network. e2e `meet-station: Woodlands and Novena meet at the station with the shortest longest trip` checks the real answer, Caldecott, in the panel and on the map. |
| Unit tests for `shortestPath` and `rankStations` pass. | pass | `src/lib/graph.test.ts` (8 tests), `src/lib/meet.test.ts`. |
| `npx playwright test meet-station` passes. | pass | 2 tests in `tests/e2e/meet-station.spec.ts`. |

## app/station-picker

| Done when | Result | Evidence |
|---|---|---|
| Typing "bish" or "NS17" suggests Bishan, and the arrow keys and Enter pick it. | pass | e2e `station-picker: "bish" and "NS17" suggest Bishan, and arrow keys and Enter pick it`. |
| Typing "zzz" shows "No station matches "zzz"". | pass | e2e `station-picker: "zzz" says no station matches` (exact text). |
| You can't add a 7th friend. With fewer than 2 friends, Find is disabled and says why. | pass | e2e `station-picker: a 7th friend cannot be added` and `station-picker: Find is disabled with fewer than 2 friends and says why`. |
| Each friend gets a colour that stays the same while they are in the list. | pass | e2e `station-picker: each friend keeps their colour when another is removed`. |
| `npx playwright test station-picker` passes, including a run that uses only the keyboard. | pass | 8 tests in `tests/e2e/station-picker.spec.ts`, including `station-picker: keyboard only …`. |

## app/routes

| Done when | Result | Evidence |
|---|---|---|
| For the 4 sample groups in `tests/fixtures/groups.json`, the top 3 stations match the expected lists. | pass | `src/lib/meet-groups.test.ts`: the expected lists equal an independent Floyd–Warshall reference built from `network.json`, and `rankMeetings` equals them, for both rules. |
| The tie-break works: within 3 min the smaller arrival gap comes first, beyond 3 min the shorter longest trip comes first. | pass | Unit `within 3 min on the longest trip, the smaller arrival gap comes first`, `exactly 3 min apart still counts as a close call`, `beyond 3 min, the shorter longest trip comes first, even with a bigger gap`. |
| Switching to "Total travel" ranks by total minutes, and switching back restores the order. | pass | e2e `routes: "Total travel" ranks by total minutes, and switching back restores the order`, and unit `switching to total travel and back restores the order`. |
| Picking station 2 or 3 redraws every route, and each part of a route has its line's colour. | pass | e2e `routes: picking station 2 or 3 redraws every route and updates the panel` and `routes: top 3 on the real network, with each route in its line colours and the trip details`. |
| The results panel shows each friend's minutes, stops and changes, the longest trip, the total, and "Everyone arrives within about N min", with every estimate labelled "about". | pass | e2e `routes: top 3 on the real network, with each route in its line colours and the trip details` and `routes: 6 friends, and a friend already at the meeting station is "here"`. |
| With reduced motion turned on, routes appear without animation. | pass | e2e `routes: routes draw in, and with reduced motion they appear without animation`. |
| `npx playwright test routes` passes. | pass | 5 tests in `tests/e2e/routes.spec.ts`. |

## app/food

| Done when | Result | Evidence |
|---|---|---|
| Switching between the top 3 stations updates the list. | pass | e2e `food: switching between the top 3 updates the list`. |
| Each place shows its name, kind and "about N min walk". | pass | e2e `food: hidden until the first result, then the places near the top station` (compares the list with `food.json`). Unit `says "about" for walking minutes`. |
| A station with no places says "No places to eat found nearby." | pass | e2e `food: a station with no places says so` (Caldecott). |
| `npx playwright test food` passes. | pass | 6 tests in `tests/e2e/food.spec.ts`. |

## app/share-link

| Done when | Result | Evidence |
|---|---|---|
| Copy link copies a URL like `/#f=Ian:EW2,Mei:EW27&r=max&s=NS17` and shows "Link copied". | pass | e2e `share-link: Copy link copies the friends, rule and chosen station, and the link opens the same result`. Unit `writes the format from the spec, with plain names as they are` and `reads the example from the spec`. |
| Opening that URL in a new browser shows the same friends, the same top 3 and the same chosen station. | pass | Same e2e test: it opens the link in a new browser context and compares them. |
| A link with an unknown station code opens anyway and marks that friend "Station not found". | pass | e2e `share-link: a link with an unknown station code opens and marks that friend "Station not found"`. |
| Names with spaces, commas, colons and emoji survive the round trip. | pass | Unit `keeps odd names: spaces, commas, colons, ampersands, equals, percent, "#" and emoji`. The first e2e test uses names "Ian Hoe", "Lee, Mei" and "Bo: 🍜 & co". |
| `npx playwright test share-link` passes. | pass | 5 tests in `tests/e2e/share-link.spec.ts`. |

## rail-data/stations

| Done when | Result | Evidence |
|---|---|---|
| `npm run data:stations` reads the LTA file in `data/raw/` and writes `public/data/stations.json`. | pass | Output: "Wrote 184 stations (146 MRT, 38 LRT) to public/data/stations.json. Left out 19 codes." Unit `is up to date with the raw LTA files`. |
| Each interchange appears once with all its codes: Dhoby Ghaut has NS24, NE6 and CC1. | pass | Unit `lists Dhoby Ghaut once, with all its codes and lines`. |
| Stations that are not open yet are left out, and the list is in one place in the script. | pass | Unit `leaves out stations that are not open yet` and `keeps one entry per left-out code, each with a reason` (`LEFT_OUT` in `scripts/stations.ts`). |
| Positions are latitude and longitude: Bishan's entry is within 100 m of its real location. | pass | Unit `puts Bishan within 100 m of its real location` (about 62 m). |
| `npm test scripts/stations` passes. | pass | Included in the 255 passing tests. |

## rail-data/network

| Done when | Result | Evidence |
|---|---|---|
| `npm run data:gtfs` downloads the feed into `data/raw/gtfs-train.zip` and prints the dates the feed is valid for. | pass | Output: "Saved data/raw/gtfs-train.zip (3.5 MB)." and "Valid from 2025-01-01 to 2026-12-31 (from feed_info.txt)." |
| `npm run data:network` reads the saved feed, without downloading it, and writes `public/data/network.json`. | pass | Output: "Wrote 213 edges to public/data/network.json". `scripts/network*` fetch only the OpenStreetMap track file, and only when it is missing. |
| Every station can reach every other station. | pass | Unit `lets every station reach every other one`, run on the built file. |
| Tests cover the CG branch, the CE branch, and the Bukit Panjang, Sengkang and Punggol LRT loops. | pass | Unit `has the CG branch: Tanah Merah, Expo, Changi Airport`, `has the CE branch: …`, `has the Bukit Panjang LRT trunk and loop`, `has the Sengkang LRT east and west loops through Sengkang`, `has the Punggol LRT east and west loops through Punggol`. |
| Every edge that the GTFS feed covers uses the feed's minutes. Any other edge uses the distance estimate, and the script lists those edges. | pass | Output: "Edges using the distance estimate: 0". Unit `has 213 two-way edges with 5-minute changes`. |
| If any edge uses the distance estimate, the estimate is first tuned on the GTFS edges, within ±1 min on at least 80%. | pass | No edge uses it, but it is tuned anyway. Output: "Within ±1 min on 98.1% of GTFS edges". Unit `tunes the distance estimate to within ±1 min on at least 80% of GTFS edges`. |
| Each weekday stop pattern's edge-minute sum is within ±3.5 min of its median trip time. (The user changed this from ±2 min and approved ±3.5 min explicitly in turn 15. Under ±2 min, 4 of 112 off-peak patterns failed.) | pass | Output: "Timetable check: 112 of 112 weekday stop patterns within ±3.5 min". Unit `checks every weekday stop pattern within ±3.5 min of its median trip time, and lists none that fail`. |
| Every edge has a track shape that starts and ends within 150 m of its two stations, with straight-line fallbacks listed. | pass | Output: "Edges with a straight-line shape: 0". Unit `gives every edge a shape that starts and ends within 150 m of its stations` and `lists the edges that fell back to straight lines`. |

## rail-data/food

| Done when | Result | Evidence |
|---|---|---|
| `npm run data:food` writes `public/data/food.json` with an entry for every station, empty when nothing is nearby. | pass | Output: "Stations with places: 176, empty stations: 8, total places: 1124". Unit `gives every station an entry, empty when nothing is nearby`. |
| Each place has a name, a kind and walking minutes. | pass | Unit `keeps at most 8 named places, each with a kind and walking minutes`. |
| Hawker centres and food courts come before restaurants. | pass | Unit `puts hawker centres and food courts first, then by walking minutes and name, and keeps 8` and `puts food courts before kopitiams and kopitiams before restaurants`. |
| When an OpenStreetMap server fails or times out, the script tries the next one, and a second run reuses saved responses. | pass | Unit `moves past a failing, a hanging and an HTML-error server to one that works` and `saves the answer, and a second run reads it without any request`. Output: "Saved responses used: 184 stations. Live calls: 0 requests." |
| A hand check of 5 stations against a map finds real places within 400 m. | pass | `docs/goals/food-hand-check.md`: Chinatown, Toa Payoh, Fernvale, Changi Airport and Bayshore, 5 of 5. |
