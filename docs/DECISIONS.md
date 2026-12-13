# Decisions

## D1: Draw routes along real track shapes from OpenStreetMap

- Status: accepted
- Date: 2026-12-13

**Context.** Routes sit on a real dark map of Singapore. The user showed a reference app whose glowing routes follow the real tracks, and liked that look.

**Options.**
- **Real track shapes from OpenStreetMap**: routes curve with the real lines and match the map under them; adds a step to cut the tracks into one shape per station pair.
- **Straight lines between station positions**: no extra data; looks like a diagram laid on a real map.

**Decision.** Use real track shapes from OpenStreetMap, fetched once at build time.

**Reasoning.** The user wants the real-map look of the reference app. The user accepted this recommendation.

**Consequences.** `rail-data/network` stores a shape for every edge, and `app/routes` draws those shapes. If OpenStreetMap's track data has gaps, that edge falls back to a straight line.
