# Rail data

Owns the scripts that turn LTA and OpenStreetMap data into the static files the site loads: open MRT/LRT stations, the station network with ride times and track shapes, and places to eat near each station. Code: `scripts/`, raw inputs in `data/raw/`, output in `public/data/`.

## Specs
- `stations`: the LTA station file becomes `stations.json`, with only open MRT/LRT stations. Needs: app/scaffold.
- `network`: line order, branches, LRT loops, line changes, ride times in minutes, and a track shape for each station pair. Needs: stations.
- `food`: places to eat within 400 m of each station, from OpenStreetMap. Needs: stations.

## Shared context
- Product facts: `PRODUCT.md`
- Station locations: LTA DataMall static datasets (`TrainStation` file).
- Line order check: community repo `cheeaun/sgraildata`.
- Track shapes: [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## Decisions
- **Ride time comes from distance, not station counts.** Each hop is straight-line distance ÷ average train speed, plus about 30 s stopped at each station. A change of line adds 5 min. Plain stop counts ignore that hops vary from 1 to 5 minutes. (2026-12-13)
- **Food data is collected once, at build time.** Live OpenStreetMap queries failed for hours during the prototype, and Google Places costs money. (2026-12-13)
- **Stations come from LTA's file, not OpenStreetMap.** LTA's names and codes are official; OpenStreetMap is community-edited. The user accepted this recommendation. (2026-12-13)
- **The data scripts are TypeScript, run with `tsx`.** One language for the whole project; Python would read shapefiles more easily but adds a second toolchain. The user accepted this recommendation. (2026-12-13)

## Open questions
- Which branches and loops need a hand-written list (CG, CE, BP, SK, PG LRT), and do any stations in the LTA file not open yet?
- Does downloading LTA's static files need a free DataMall account?
