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
- The script asks for 10 stations in one request and splits the answer into one file per station. One request per station took hours, because the public servers were often at capacity on 2026-12-13.
- The kind comes from the name, because Singapore's OpenStreetMap data tags hawker centres, food courts and kopitiams all as `amenity=food_court`. "... Food Centre" or "... Hawker Centre" is a hawker centre. "... Coffeeshop", "... Eating House" or "Kopitiam" is a kopitiam, and so is a restaurant with `cuisine=coffee_shop`. A cafe with `cuisine=coffee_shop` stays a cafe, because Starbucks uses that tag too.
- A name that only says the kind, such as "Food court" or "Coffee Shop", counts as no name, so the place is left out. It does not help anyone find the place.
- Distance is measured to a place's centre. A building that touches the 400 m circle but has its centre outside it is left out, so every place is within 400 m.
- `generated` in `food.json` is the date of the newest saved response, so a rebuild from saved responses gives the same file.
- A batch answer where every station is empty, or that does not split into one part per station, counts as a failed request, and the next server is tried. A single station can still be empty, because some really have nothing nearby. The 8 empty stations were checked on a second server.
- Places with the same name, ignoring words like "Market and Food Centre", within 50 m are one place. "Hong Lim Food Centre" and "Hong Lim Market and Food Centre" were both in the data.

## Tasks
- [x] Add an OpenStreetMap (Overpass) client that tries each server in turn and saves responses, tested with a fake server that fails
- [x] Query places to eat around each station and turn them into name, kind and walking minutes, tested on a saved response
- [x] Rank hawker centres and food courts first, keep 8 per station, and add `npm run data:food`
