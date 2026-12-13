# Station picker

Needs: meet-station, rail-data/stations

## Goal
Each friend is a name plus a starting station. You pick the station by typing its name or code and choosing from suggestions, and you can have 2 to 6 friends. This replaces the plain selects from `meet-station`. See the [area file](area.md).

## Done when
- Typing "bish" or "NS17" suggests Bishan, and the arrow keys and Enter pick it.
- Typing "zzz" shows "No station matches "zzz"".
- You can't add a 7th friend. With fewer than 2 friends, Find is disabled and says why.
- Each friend gets a colour that stays the same while they are in the list.
- `npx playwright test station-picker` passes, including a run that uses only the keyboard.

## Out of scope
- Postal codes, addresses and "use my location".
- Saving friends between visits (the share link covers sharing).

## Verify
- Seam: `searchStations` in `src/lib/stations.ts`, and the page through Playwright
- Commands: `npm test`, `npm run typecheck`, `npx playwright test station-picker`

## Decisions
- Friends pick their starting station, not an address: see [area decisions](area.md#decisions)

## My calls
- Matching ignores case, spaces and punctuation, and matches the start of any word or code ("payoh" finds Toa Payoh).
- An empty name becomes "Friend 1", "Friend 2", and so on.
- Suggestions show the station's line code pills, as in the mockup.
- An exact code or name comes first, then name starts, then code starts, then later words. At most 8 suggestions.
- Enter with the list open picks the highlighted station, or the first one if none is highlighted. Leaving the box with a full station name or code typed picks that station.
- Each friend gets a slot from 1 to 6 when added (the lowest free one). The slot fixes their colour and their default name, so removing another friend changes neither.
- Friend colours are 6 light pastels (pink, sky, mint, lilac, lemon, coral), apart from the darker line colours.
- Find counts only friends who have picked a station. Friends can be removed below 2, and Find then says why it is disabled.
- Until `routes`, Find ranks on the 6-station sample line and shows a message when a friend's station is not on it.

## Tasks
- [x] Add `searchStations(query)` that matches names and codes, with tests
- [x] Add the friend row: a name field and a station search box with suggestions and keyboard support
- [x] Add and remove friends (2 to 6) with fixed colours and the Find button rules
- [x] Add the Playwright test `station-picker`, including a keyboard-only run
