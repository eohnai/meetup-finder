# Food

Needs: routes, rail-data/food

## Goal
Below the map, list up to 8 places to eat near the chosen meeting station, so the group can decide where to go once they arrive. See the [area file](area.md).

## Done when
- Switching between the top 3 stations updates the list.
- Each place shows its name, kind and "about N min walk".
- A station with no places says "No places to eat found nearby."
- `npx playwright test food` passes.

## Out of scope
- Ratings, reviews, opening hours and booking.
- Pins for places on the map.

## Verify
- Seam: `foodFor` in `src/lib/food.ts`, and the page through Playwright
- Commands: `npm test`, `npm run typecheck`, `npx playwright test food`

## My calls
- `food.json` loads once, after the map, so it doesn't slow the first result.
- Desktop shows the places in one row of columns; phones show a list, as in the mockup.
- `food.json` starts loading when the browser is idle after the page loads, or at the first result if that comes sooner. Both share one fetch.
- On desktop the food panel is a strip of fixed height (about 140 px) along the bottom, from the friends panel to the right edge. The results panel gets shorter and the zoom buttons move above the strip, so nothing covers the routes or the panels. The map's fit keeps the routes above the strip.
- When the places don't fit in one row on desktop, the row scrolls sideways and its right edge fades. Long names stop after 2 lines, and the full name shows on hover.
- The heading is "Places to eat near <Station>". Each place shows its name, its kind in sentence case ("Hawker centre"), and "about N min walk".

## Tasks
- [x] Add `foodFor(stationId)` that loads `food.json` once and returns places, with a test for a station with no data
- [x] Add the food list below the map with its empty state, updating when the station changes
- [x] Add the Playwright test `food`
