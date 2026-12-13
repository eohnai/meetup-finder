# Share link

Needs: routes

## Goal
A Copy link button puts a URL on the clipboard that holds every friend's name and station code, the fairness rule and the chosen station. Opening it shows the same result, so one person can send the answer to the group chat. See the [area file](area.md).

## Done when
- Copy link copies a URL like `/#f=Ian:EW2,Mei:EW27&r=max&s=NS17` and shows "Link copied".
- Opening that URL in a new browser shows the same friends, the same top 3 and the same chosen station.
- A link with an unknown station code opens anyway and marks that friend "Station not found".
- Names with spaces, commas, colons and emoji survive the round trip.
- `npx playwright test share-link` passes.

## Out of scope
- Short links and anything stored on a server.
- Friends editing their own entry from the link (one person enters everyone).

## Verify
- Seam: `encodeState` and `decodeState` in `src/lib/share.ts`, and the page through Playwright
- Commands: `npm test`, `npm run typecheck`, `npx playwright test share-link`

## My calls
- State lives in the URL hash, so the static host never receives it.
- The address bar updates as friends change, so copying the URL by hand also works.

## Tasks
- [ ] Add `encodeState` and `decodeState` for friends, rule and chosen station, with round-trip tests including odd names and unknown codes
- [ ] Add the Copy link button, and load the state from the URL when the page opens
- [ ] Add the Playwright test `share-link`
