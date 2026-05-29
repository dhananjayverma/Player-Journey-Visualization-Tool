# LILA BLACK Player Behavior Explorer

A browser-based visualization tool for LILA BLACK level designers to inspect real production player journeys across Ambrose Valley, Grand Rift, and Lockdown.

The tool converts the provided extensionless parquet telemetry files into a static dataset, then renders journeys, events, playback, filters, and heatmaps directly in the browser.

## Live Demo

Deploy the `public/` folder with the included Netlify or Vercel config, then place the hosted URL here before submission:

```text
Hosted URL: <a href="https://verdant-valkyrie-148728.netlify.app/">live link here </a>
```

## Tech Stack

- Frontend: plain HTML, CSS, and JavaScript
- Rendering: stacked minimap image plus two HTML canvas layers
- Data pipeline: Python with `pyarrow`
- Hosting: static site, deployable to Netlify, Vercel, GitHub Pages, or any static file host

I chose a static architecture because the dataset is small enough for client-side filtering after preprocessing, and it makes the final tool easy for a level designer to open without a backend service.

## Setup

```bash
npm install
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
npm run preprocess:venv
npm run check
npm start
```

Open:

```text
http://127.0.0.1:5173
```

## Environment Variables

No environment variables are required.

Optional:

- `PORT`: local server port. Defaults to `5173`.
- `HOST`: local server host. Defaults to `127.0.0.1`.

Example:

```bash
PORT=5174 npm start
```

## Features

- Parses all 1,243 extensionless parquet journey files into static browser-ready JSON.
- Decodes byte event values, normalizes match-relative timestamps, and detects bots from numeric `user_id` values.
- Maps world `x/z` coordinates onto the correct 1024x1024 minimap using each map's scale, origin, and flipped image Y axis.
- Renders Ambrose Valley, Grand Rift, and Lockdown journeys with solid amber human paths and dashed cyan bot paths.
- Marks `Kill`, `BotKill`, `Killed`, `BotKilled`, `Loot`, and `KilledByStorm` events with distinct marker colors.
- Filters by map, production date, match, and human/bot visibility.
- Plays selected matches or aggregate map/date slices through time with scrubber, reset, replay, and playback-speed controls.
- Shows heatmap overlays for high traffic, kill zones, death zones, loot pickups, and storm deaths.
- Lets designers click event markers to inspect actor type, match, timestamp, world coordinates, and minimap pixels.
- Generates summary stats, hotspot bins, and insight evidence for level-design review.

## Generated Files

Run `npm run preprocess:venv` locally to create:

- `public/data/events.json`: normalized event rows with minimap pixel coordinates.
- `public/data/summary.json`: match metadata, map stats, event counts, hotspots, and insights.
- `public/minimaps/*`: deployable copies of the source minimap images.

## Deployment

This is a static site. The generated `public/data` and `public/minimaps` files are included in the repo, so hosted builds only need to validate them and publish `public/`.

Netlify:

- `netlify.toml` is included.
- Build command: `npm run check`
- Publish directory: `public`

Vercel:

- `vercel.json` is included.
- Build command: `npm run check`
- Output directory: `public`

No server runtime or Python virtualenv is needed on the hosting provider.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): system design, coordinate mapping, assumptions, and trade-offs.
- [INSIGHTS.md](INSIGHTS.md): level-design findings with evidence, action items, and metrics.
- [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md): feature walkthrough for reviewers.

## Final Checklist

- Player paths render on the correct minimap.
- Humans and bots are visually distinct.
- Kill, death, loot, and storm events are marked.
- Filtering by map, date, and match works.
- Timeline playback shows match progression.
- Heatmaps show kill zones, death zones, loot pickups, storm deaths, and traffic.
- Architecture doc explains coordinate mapping.
- Insights doc includes evidence and level-design actions.
