# Scaffold

## Goal
Set up the project so every later spec has somewhere to land: a Vite + TypeScript page with a Leaflet map of Singapore on OneMap's Night tiles over the night-blue ground, unit and browser tests, and a deploy to GitHub Pages. See the [area file](area.md).

## Done when
- `npm run dev` shows a dark map of Singapore, fitted to the island, with OneMap's attribution.
- `npm test`, `npm run typecheck` and `npm run build` pass.
- `npx playwright test smoke` passes: the page loads and at least one map tile appears.
- A push to `main` runs the checks and deploys to GitHub Pages, and the live URL shows the map.

## Out of scope
- Any meetup logic or station data.
- The final visual design, beyond the map and the night-blue ground.

## Constraints
- Static files only. No server code.
- OneMap tile URL and attribution: see the [area file](area.md#shared-context).

## Verify
- Seam: the page in a browser, driven by Playwright
- Commands: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test smoke`

## Decisions
- Static site on GitHub Pages, OneMap Night tiles: see [area decisions](area.md#decisions)

## My calls
- Vitest for unit tests and Playwright for browser tests.
- Folders: `src/` for the app, `src/lib/` for logic without the DOM, `scripts/` for data scripts, `public/data/` for built JSON, `tests/e2e/` for Playwright.
- `tsx` runs the TypeScript data scripts.
- Node's current LTS version, pinned in `.nvmrc`.

## Tasks
- [ ] Create the Vite + TypeScript project with Vitest, `npm run typecheck`, and one passing sample test
- [ ] Add the Leaflet map with OneMap Night tiles, attribution and Singapore bounds on the night-blue ground
- [ ] Add Playwright with a `smoke` test that loads the page and waits for a map tile
- [ ] Add a GitHub Actions workflow that runs the checks and deploys `dist/` to GitHub Pages (blocked: needs a GitHub repo with Pages turned on)
