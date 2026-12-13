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

## Tasks
- [ ] Add `foodFor(stationId)` that loads `food.json` once and returns places, with a test for a station with no data
- [ ] Add the food list below the map with its empty state, updating when the station changes
- [ ] Add the Playwright test `food`
