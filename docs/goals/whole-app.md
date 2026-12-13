GOAL: Build the meetup-finder app from docs/specs/: all 9 specs (6 app, 3 rail-data), with every task ticked except the deploy push.

DONE WHEN all of these hold, shown by command output printed in this conversation:
1. `bash ~/.claude/skills/progress/scripts/progress.sh` → Total Left = 1, and that task is app/scaffold's GitHub Actions task, marked "(blocked: needs the user to push)".
2. `npm test` → exit 0, 0 failed.
3. `npm run typecheck` → exit 0.
4. `npm run build` → exit 0.
5. `npx playwright test` → exit 0, 0 failed.
6. `npm run data:gtfs && npm run data:stations && npm run data:network && npm run data:food` → exit 0. data:network prints how many edges used the distance estimate and how many fell back to straight lines.
7. A checklist of every "Done when" line in the 9 specs, each marked pass with its evidence (a test name or command output), 0 fail. The only exception is the live-deploy line, which waits for the user's push.

TURN 1: check the Setup in docs/goals/whole-app.md: the LTA station files are in data/raw/, .env has LTA_ACCOUNT_KEY, .gitignore lists .env, and `git remote -v` shows origin. If any is missing, stop and report which.

HOW: Follow the spec order. The lead builds app/scaffold. Then spawn general-purpose subagents, one per spec, in parallel waves: [app/meet-station, rail-data/stations] → [app/station-picker, rail-data/network, rail-data/food] → [app/routes] → [app/food, app/share-link]. Give each subagent its spec path, its area file, PRODUCT.md and these constraints. Before each wave, the lead adds that wave's npm dependencies and scripts. Only the lead edits package.json, the lock file and shared config. A subagent ticks a task only after its spec's Verify commands pass, and it reports the files it changed and its test counts. After each wave, the lead runs all checks again.

EVERY TURN: run checks 1–5 (and 6 once its scripts exist), print their output, state which criteria pass and which fail, and append one row to docs/goals/whole-app-log.md (turn number, time, criteria passing, what changed). If the log already has rows, continue its numbering.

CONSTRAINTS:
- Only change: src/, scripts/, tests/, public/, data/raw/, index.html, package.json, the lock file, config files at the root, .gitignore, .nvmrc, .github/workflows/, docs/goals/. In docs/specs/, change only checkboxes, "(blocked: …)" notes and "My calls" lines.
- Do not change any spec's Goal, Done when or Decisions, PRODUCT.md, or docs/DECISIONS.md. If a decision must change, stop and report.
- Do not delete, weaken or .skip a test that has passed once.
- Add npm dependencies only when a spec needs them, and list each one in the final report.
- Never print or commit LTA_ACCOUNT_KEY. No commits, no pushes, and do not create GitHub resources.

STOP AND REPORT (do not keep trying) IF:
- 60 turns have passed
- the same criterion fails 3 turns in a row with no new approach
- a setup item is missing, a data source refuses access or has changed format, or a spec is unclear in a way that needs the user's decision

ON FINISH OR STOP: set the log's Status to done, stopped or blocked, and fill in its Final result. Run the checkpoint skill to update docs/STATUS.md. Then summarize what passed, what didn't, and why. Give git add and git commit -m "<type>: <summary>" commands, one pair per spec, for the user to review and run.

---

## Setup (the user does this before starting the run)

1. **Make a branch.** Run `git switch -c feat/app`.
2. **Ignore secrets.** Create `.gitignore` with these lines: `.env`, `node_modules/`, `dist/`, `test-results/`, `playwright-report/`.
3. **LTA station files.** Open LTA DataMall's static data page (https://datamall.lta.gov.sg/content/datamall/en/static-data.html). Download these two files into `data/raw/`, and keep the names they download with:
   - the **Train Station** geospatial file (a ZIP of shapefiles), for station positions;
   - the **Train Station Codes and Chinese Names** file, for station codes.

   Scripts can't download these (HTTP 403), so use a browser.
4. **DataMall account key.** Request a free key at https://datamall.lta.gov.sg/content/datamall/en/request-for-api.html. LTA sends it by email. Put it in `.env` as `LTA_ACCOUNT_KEY=<your key>`.
5. **GitHub repo.** Run `gh repo create meetup-finder --public --source . --remote origin`. It must be public, because Pages on a private repo needs a paid plan. In the repo's Settings → Pages, set Source to **GitHub Actions**. Don't push until the run ends.

## Supporting detail

- Records: docs/STATUS.md, docs/DECISIONS.md, docs/specs/*/area.md, PRODUCT.md.
- Why the waves look like this: each wave's specs touch different folders, so they can share one working tree. The `Needs:` lines in the specs set the order.
- The live-deploy line in app/scaffold's "Done when" needs a push, and only the user pushes. The run writes the workflow file. The user checks the live URL after pushing.
