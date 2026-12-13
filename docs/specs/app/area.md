# App

Owns the website: picking each friend's starting station, the meeting-station search that runs in the browser, the map with routes, results, food and share links. It is a static site with no server. Code: `src/` (Vite + TypeScript + Leaflet), end-to-end tests in `tests/e2e/`.

## Specs
- `scaffold`: Vite + TypeScript + Leaflet page with a dark map of Singapore, test tooling, and a first deploy to GitHub Pages.
- `meet-station`: pick 2 stations from a small hand-made sample line and see the meeting station on the map. Needs: scaffold.
- `station-picker`: each friend gets a name and a starting station, picked by typing a station name or code; 2 to 6 friends. Needs: meet-station, rail-data/stations.
- `routes`: the top 3 stations on the real network, each friend's route along the tracks with minutes, the arrival gap, and the longest-trip/total-travel switch. Needs: station-picker, rail-data/network.
- `food`: places to eat near the chosen station, below the map. Needs: routes, rail-data/food.
- `share-link`: a link with names and station codes that opens the same result. Needs: routes.

## Shared context
- Product facts: `PRODUCT.md`
- UI mockup: `mockup/index.html`. Direction contract: `.impeccable/surfaces/mockup-index-html.md`.
- Map tiles: OneMap Night, `https://www.onemap.gov.sg/maps/tiles/Night/{z}/{x}/{y}.png`. No token needed (checked 2026-12-13). Show OneMap's attribution.
- Track shapes: [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## Decisions
- **Vite + TypeScript in the browser, one Cloudflare Worker, Cloudflare KV for rooms.** The OneMap token must stay off the browser, and rooms need storage. Free Python hosts sleep, and Vercel or Netlify would need a separate database. (2026-12-13) (replaced 2026-12-13)
- **Friends pick their starting MRT/LRT station, not an address.** One person can enter everyone quickly, and no address lookup is needed. This dropped OneMap search, the Worker, and rooms. (2026-12-13)
- **Static site on GitHub Pages, with no server.** With no token to hide and no rooms to store, a server has no job. GitHub Pages deploys straight from the repo; Cloudflare Pages was the alternative. (2026-12-13)
- **OneMap Night map tiles.** Official Singapore map, free with no token. CARTO Dark Matter lost because it is a second outside service. (2026-12-13)
- **Minimax is the default fairness rule, minisum is a switch.** The user chose it. (2026-12-13)
- **Close calls go to the station where everyone arrives closest together.** When stations are within 3 min on the longest trip, the smallest gap between first and last arrival wins. Plain minimax treats 23–25 min and 10–25 min as equal. Ranking by gap alone lost because it can make everyone travel longer just to arrive together. (2026-12-13)
- **Each friend starts at the station nearest their address, and walking time is not counted.** The user chose it to keep results simple. The nearest station by distance is not always the quickest start, for example when a station slightly further away is on a better line. (2026-12-13) (replaced 2026-12-13)
- **Walking time is not counted; minutes are train time from each friend's chosen station.** The user chose it to keep results simple. (2026-12-13)
- **Visual direction is "Bay Lights" on a night-blue ground, with no mascot.** The full MRT network glows faintly, and only routes and the meeting station glow. The user picked it, and kept night blue over the reference app's warm black. (2026-12-13)

## Open questions
- Does the dark look need a light version for daytime use on phones?
