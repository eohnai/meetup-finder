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
- Ride minutes: LTA DataMall's GTFS Schedule (Train) feed, `https://datamall2.mytransport.sg/ltaodataservice/GTFSScheduleTrain`. GTFS is the standard timetable format: it gives each train's arrival and departure time at each station. The feed needs a free DataMall account key. `cheeaun/railrouter-sg`'s `scripts/download-gtfs.mjs` shows how to download and read it.
- Track shapes: [D1](../../DECISIONS.md#d1-draw-routes-along-real-track-shapes-from-openstreetmap)

## Decisions
- **Ride time comes from distance, not station counts.** Each hop is straight-line distance ÷ average train speed, plus about 30 s stopped at each station. A change of line adds 5 min. Plain stop counts ignore that hops vary from 1 to 5 minutes. (2026-12-13) (replaced 2026-12-13)
- **Ride minutes come from mrt-graph where it has them, and from the distance estimate elsewhere.** LTA publishes no station-to-station times. mrt-graph's minutes came from LTA's MyTransport app, but date from 2018, so the Thomson-East Coast Line and newer stations use the distance estimate, tuned on mrt-graph's edges. Copying the official line maps by hand lost on effort. A change of line still adds 5 min. The user chose this. (2026-12-13) (replaced 2026-12-13)
- **Ride minutes come from LTA's GTFS train timetable, and the distance estimate is used only for edges the feed lacks.** The feed is official and current, covers the Thomson-East Coast Line and all LRT loops, and uses the Singapore Open Data Licence. mrt-graph lost because it dates from 2018 and has no licence. The cost is a free DataMall account key at build time. The key never reaches the browser. A change of line still adds 5 min. The user chose this. (2026-12-13)
- **Food data is collected once, at build time.** Live OpenStreetMap queries failed for hours during the prototype, and Google Places costs money. (2026-12-13)
- **Stations come from LTA's file, not OpenStreetMap.** LTA's names and codes are official; OpenStreetMap is community-edited. The user accepted this recommendation. (2026-12-13)
- **The data scripts are TypeScript, run with `tsx`.** One language for the whole project; Python would read shapefiles more easily but adds a second toolchain. The user accepted this recommendation. (2026-12-13)

## Open questions
- Which branches and loops need a hand-written list (CG, CE, BP, SK, PG LRT), and do any stations in the LTA file not open yet?
- The GTFS feed needs a DataMall account key. Does downloading the static files, such as `TrainStation`, need one too?
- The copy of the feed seen in railrouter-sg is valid from 2025-01-01 to 2026-12-31. Has LTA published a newer one?
