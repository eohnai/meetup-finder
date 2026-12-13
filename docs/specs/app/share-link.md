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
- The address bar uses `history.replaceState`, so typing a name adds no history entries. A blank page (no names, no stations, Longest trip) has no hash.
- A station is written as its first code (codes are sorted, so Bishan is `CC15`). The picker does not record which code was typed, so the first code is the one stable choice. Reading accepts any of the station's codes, in any case.
- Names are percent-encoded, so `,` `:` `&` `=` `%` `#` and spaces cannot be read as separators. Plain names such as `Ian` stay readable. Names are cut to 24 characters, as in the name field.
- Copy link is enabled only once there is a result, because the link is meant to share an answer. Before that, the address bar already holds the friends.
- A friend with an unknown code keeps their name and the code, with "Station not found" on their row. Find uses only friends with a known station. Once anything changes, that friend is written without a code.
- Opening a link fills the friends and the rule, runs Find, then shows the chosen station if it is in the top 3, else #1.
- If the clipboard is refused, the link shows in a selected text field with "Copy the link below."

## Tasks
- [x] Add `encodeState` and `decodeState` for friends, rule and chosen station, with round-trip tests including odd names and unknown codes
- [x] Add the Copy link button, and load the state from the URL when the page opens
- [x] Add the Playwright test `share-link`
