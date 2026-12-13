# Status

## Now
All 9 specs are written: 6 in `app`, 3 in `rail-data`, with 37 tasks. The scope changed on 2026-12-13: friends pick their starting MRT station instead of an address, so OneMap search, the server and rooms are gone. The site is now static, hosted on GitHub Pages. The mockup at `mockup/index.html` still shows the old address box and room screen.

## Next
1. Review the task lists in `docs/specs/` and approve them or say what to change.
2. Start `app/scaffold` with `/next-task`, ideally in a fresh session.
3. Create the GitHub repo and turn on Pages. This unblocks the scaffold deploy task.
4. Get a free LTA DataMall account key and put it in `.env` as `LTA_ACCOUNT_KEY`. `rail-data/network` needs it to download the train timetable.
5. Update the mockup: a station picker instead of the address box, and no room screen.

## Blockers
- None
