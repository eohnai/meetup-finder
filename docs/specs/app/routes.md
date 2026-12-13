# Routes

Needs: station-picker, rail-data/network

## Goal
On the real network, show the top 3 meeting stations for 2 to 6 friends, each friend's route drawn along the tracks in its line colours, and everyone's minutes. This is the core of the product: you see where to meet, how each person gets there, and how fair it is. See the [area file](area.md).

## Done when
- For the 4 sample groups in `tests/fixtures/groups.json`, the top 3 stations match the expected lists.
- The tie-break works: of 2 stations within 3 min on the longest trip, the one with the smaller arrival gap comes first; beyond 3 min, the shorter longest trip comes first.
- Switching to "Total travel" ranks by total minutes, and switching back restores the order.
- Picking station 2 or 3 redraws every route, and each part of a route has its line's colour.
- The results panel shows each friend's minutes, stops and changes, the longest trip, the total, and "Everyone arrives within about N min", with every estimate labelled "about".
- With reduced motion turned on, routes appear without animation.
- `npx playwright test routes` passes.

## Out of scope
- Walking time and live timetables.
- Food and share links (their own specs).

## Constraints
- Keep the "Bay Lights" look from the mockup: glow only on routes, starting stations and the meeting station. See the direction contract named in the [area file](area.md#shared-context).

## Verify
- Seam: `rankStations` and `routeFor` in `src/lib/meet.ts`, and the page through Playwright
- Commands: `npm test`, `npm run typecheck`, `npx playwright test routes`

## Decisions
- Minimax default, 3-minute closest-arrival tie-break, minisum switch, no walking time: see [area decisions](area.md#decisions)
- Track shapes: see [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)
- **Open:** should routes draw in together, or run as a "race" with a timer and friends listed in arrival order, like the reference app?

## My calls
- Stations with fewer than 2 friends' routes are still ranked; nothing is filtered out.
- A friend already at the meeting station shows "0 min · you're here".
- Animation: routes draw in together, from every starting station to the meeting station at once, leg after leg, and then the station blooms (about 1 s). Not a race: it matches the direction contract's signature interaction, and the panel stays in order of trip length, not arrival. Under reduced motion, routes appear at once.
- The tie-break picks one place at a time. Take the best longest trip L* among the stations left. Of the stations with a longest trip within L* + 3 min, take the smallest arrival gap (then the shorter longest trip, the smaller total, the station id). Total travel: smallest total, then longest trip, gap, id.
- Shown minutes are whole numbers. The panel's longest, total and arrival gap come from the rounded minutes in the rows, so the numbers on screen add up. The ranking uses the 0.1-min values.
- Chips show the figure the rule keeps short: the longest trip, or the total.
- Friend rows run from the longest trip down. The longest trip is marked "longest" unless everyone arrives together.
- The other 2 stations of the top 3 show on the map as plain rings with their place, without glow.
- On screens up to 860 px wide the page is one scrolling column: switcher, map, results, friends.
- The map can pan further past the island's edge than before, so a route near the coast can sit in the open part of the map between the two panels.

## Tasks
- [x] Extend `rankStations` to 2–6 friends with the 3-minute closest-arrival tie-break and the total-travel rule, with tests from `tests/fixtures/groups.json`
- [x] Add `routeFor` that returns each friend's path as line segments with their track shapes, minutes, stops and changes
- [x] Draw each friend's route in its line colours with glow, plus starting-station markers and the meeting-station label
- [x] Add the top 3 station switcher and the "Longest trip / Total travel" switch
- [x] Add the results panel with minutes, stops, changes, longest, total and the arrival gap
- [x] Settle the route animation (draw-in or race), build it, and fall back to no animation under reduced motion
- [x] Add the Playwright test `routes` covering both switches
