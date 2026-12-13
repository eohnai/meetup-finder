# Status

## Now
All 9 specs are built on branch `feat/app`, with nothing committed yet. 38 of 39 tasks are ticked. The one left is app/scaffold's deploy task, which waits for the first push. The goal run's evidence is in `docs/goals/whole-app-checklist.md` and `docs/goals/whole-app-log.md`. The GTFS train feed in `data/raw/gtfs-train.zip` expires on 2026-12-31, 18 days from now.

## Next
1. Review the changes and commit them per spec. The goal log's final result lists what changed along the way.
2. Push `feat/app`, merge to `main`, and check that the Pages workflow passes and the live URL shows the map. Then tick app/scaffold's deploy task.
3. After 2026-12-26, download LTA's station files again and run `npm run data:stations && npm run data:network`. TEL stage 5 and the DTL3 extension open that day.
4. When LTA publishes the 2027 GTFS feed, run `npm run data:gtfs && npm run data:network`. Then update the feed-date test in the network tests.
5. Update `mockup/index.html`: it still shows the old address box and room screen.

## Blockers
- Stale: `docs/specs/rail-data/area.md` open questions. The GTFS feed needs the key, but the static station files are downloaded by hand in a browser. The current feed is valid 2025-01-01 to 2026-12-31.
- Not recorded as decisions yet: the ±3.5 min timetable check (the user chose it on 2026-12-13), the `service` field for changes at junctions, and the draw-in route animation (now in routes' My calls).
