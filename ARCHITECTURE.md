# Architecture

## What I Built

A static browser tool for exploring LILA BLACK player telemetry. The frontend is plain HTML/CSS/JS with canvas rendering. A Python preprocessing step reads the parquet files once and emits static JSON for the browser.

I picked this stack because the dataset is modest after preprocessing, and a static app is the fastest path to a reliable shareable tool for level designers. No database or backend is required for review.

## Data Flow

| Step | What Happens | Output |
|---|---|---|
| Raw data | Read `player_data/February_*/*` extensionless parquet files | Per-player journey rows |
| Normalize | Decode byte events, detect bots, normalize timestamps, compute minimap pixels | Event objects |
| Summarize | Count maps, matches, actors, event types, hotspots, and insights | Summary metadata |
| Serve | Browser loads static JSON and minimaps | Interactive canvas visualization |

Generated files:

- `public/data/events.json`
- `public/data/summary.json`
- `public/minimaps/*`

## Coordinate Mapping

The tool uses only world `x` and `z`; the `y` column is elevation and is ignored for 2D minimap plotting.

For each row, the preprocessing script applies the map-specific config from `player_data/README.md`:

```text
u = (x - origin_x) / scale
v = (z - origin_z) / scale
pixel_x = u * 1024
pixel_y = (1 - v) * 1024
```

The `1 - v` flip is important because game-world Z increases upward in map space, while image Y increases downward from the top-left. The generated data stores `px`, `py`, and `inBounds`. In this dataset, all converted rows are in bounds.

## Frontend Rendering

The map view uses stacked layers:

- Minimap image for the selected map.
- Heat canvas for traffic, kill, death, loot, or storm density.
- Draw canvas for paths, event markers, actor heads, and clicked-event highlight.

Aggregate views intentionally render paths and markers lighter than single-match views, because showing all events at full opacity becomes unreadable.

## Assumptions

| Assumption | Handling |
|---|---|
| Numeric `user_id` means bot | Used for bot detection, matching the data README |
| UUID `user_id` means human | Used for human detection |
| `ts` is match-relative, not wall-clock | Normalize each match to start at `t = 0` |
| `match_id` includes `.nakama-0` | Keep full ID internally, show short ID in UI |
| Browser should not parse parquet directly | Preprocess to JSON for reliability and static hosting |

## Trade-offs

| Option | Decision | Why |
|---|---|---|
| Browser parquet parsing | Rejected | Adds fragile/heavy dependencies for a review tool |
| Static JSON | Chosen | Simple, debuggable, easy to deploy |
| Backend API | Rejected | Unnecessary for 89,104 rows |
| Single large `events.json` | Chosen | Fast enough and simpler for assignment scope |
| Map/date chunks | Future improvement | Better if the dataset grows much larger |
