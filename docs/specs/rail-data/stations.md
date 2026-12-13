# Stations

Needs: app/scaffold

## Goal
A script turns LTA's station file into `public/data/stations.json`: one entry per open MRT/LRT station, with its name, all its codes, its lines, its position, and whether it is MRT or LRT. The station picker and the network both read this file. See the [area file](area.md) for sources.

## Done when
- `npm run data:stations` reads the LTA file in `data/raw/` and writes `public/data/stations.json`.
- Each interchange appears once with all its codes: Dhoby Ghaut has NS24, NE6 and CC1.
- Stations that are not open yet are left out, and the list of left-out stations is in one place in the script.
- Positions are latitude and longitude: Bishan's entry is within 100 m of its real location.
- `npm test scripts/stations` passes.

## Out of scope
- Station exits, Chinese names, and future lines.
- Links between stations (that is `network`).

## Constraints
- LTA's geospatial files use SVY21, Singapore's map grid, if this file does. Convert to latitude and longitude in the script.
- Station data is under the Singapore Open Data Licence. Keep the attribution in `data/raw/README.md`.

## Verify
- Seam: `npm run data:stations` and the functions it calls in `scripts/stations.ts`
- Commands: `npm test`, `npm run typecheck`, `npm run data:stations`

## Decisions
- Stations come from LTA, and the scripts are TypeScript: see [area decisions](area.md#decisions)

## My calls
- Commit the raw LTA file in `data/raw/`, so the output can be rebuilt without downloading it again.
- Read the shapefile with the `shapefile` npm package.
- MRT or LRT comes from the code prefix: BP, SE, SW, PE and PW are LRT, and STC and PTC are the LRT hub codes.

## Tasks
- [ ] Download LTA's `TrainStation` file into `data/raw/` with its source and date in `data/raw/README.md`, and add a reader that returns name, code and position records, tested on 2 known stations
- [ ] Convert SVY21 positions to latitude and longitude, tested against 2 stations' known coordinates
- [ ] Merge codes into one record per station and tag MRT or LRT, with tests for Dhoby Ghaut and Sengkang
- [ ] Leave out stations that are not open yet, and add `npm run data:stations` that writes `public/data/stations.json`
