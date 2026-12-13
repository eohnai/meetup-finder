# Food

Needs: stations

## Goal
A script collects up to 8 places to eat within 400 m of each station from OpenStreetMap and writes `public/data/food.json`. The app's food spec shows them below the map. See the [area file](area.md).

## Done when
- `npm run data:food` writes `public/data/food.json` with an entry for every station, empty when nothing is nearby.
- Each place has a name, a kind (hawker centre, food court, kopitiam, restaurant, cafe or fast food) and walking minutes.
- Hawker centres and food courts come before restaurants.
- When an OpenStreetMap server fails or times out, the script tries the next one, and a second run reuses saved responses.
- A hand check of 5 stations against a map finds real places within 400 m.

## Out of scope
- Ratings, opening hours, photos, and halal or vegetarian tags.
- Live queries from the website.

## Verify
- Seam: `npm run data:food` and the functions it calls in `scripts/food.ts`
- Commands: `npm test`, `npm run typecheck`, `npm run data:food`

## Decisions
- Food is collected once, at build time: see [area decisions](area.md#decisions)

## My calls
- Walking minutes are straight-line distance × 1.3 at 5 km/h, shown as "about 4 min walk".
- Saved responses go in `data/raw/food/`, one file per station, and are committed.

## Tasks
- [ ] Add an OpenStreetMap (Overpass) client that tries each server in turn and saves responses, tested with a fake server that fails
- [ ] Query places to eat around each station and turn them into name, kind and walking minutes, tested on a saved response
- [ ] Rank hawker centres and food courts first, keep 8 per station, and add `npm run data:food`
