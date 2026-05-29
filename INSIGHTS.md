# Insights

These findings were computed from `public/data/summary.json` after parsing all 1,243 parquet files and 89,104 events.

## 1. Ambrose Valley Should Be Reviewed First

What caught my eye: Ambrose Valley dominates the dataset.

Evidence: AmbroseValley has 61,013 events across 566 matches. Lockdown has 21,238 events across 171 matches. GrandRift has 6,853 events across 59 matches.

Actionable item: Start broad navigation and encounter tuning on Ambrose Valley before spending equal review time on the other maps. Use the traffic heatmap to identify overused routes and ignored regions.

Metrics affected:

- Route diversity
- Average travel distance
- Time to first encounter
- Objective/extraction path coverage

Why level designers should care: This map has the strongest production signal, so changes here are most likely to affect the largest number of real sessions.

## 2. Kill Zones And Death Zones Need Separate Review

What caught my eye: Kills and deaths are not the same design signal.

Evidence: The data contains 2,418 kill markers and 703 death markers. The tool keeps kill zones and death zones as separate heatmap modes instead of merging them.

Actionable item: Review kill hotspots as possible power positions, sightline problems, or bot/player ambush zones. Review death hotspots as possible unfair exposure, poor cover, forced storm routes, or confusing traversal.

Metrics affected:

- Death concentration by region
- Kill/death ratio by POI
- Average survival time
- Fight fairness and third-party frequency

Why level designers should care: A location with many kills may be a strong tactical position, while a location with many deaths may be a frustrating trap. They require different design responses.

## 3. Bot Traffic Can Distort Human Movement Reads

What caught my eye: Bot movement volume is large enough to visually change the map read.

Evidence: Bot movement samples total 21,712, while human movement samples total 51,347. The UI renders bots as dashed cyan paths and includes human/bot toggles.

Actionable item: When tuning player navigation, first inspect humans only. Then enable bots to see whether AI routes are creating pressure in the same spaces or artificially inflating traffic.

Metrics affected:

- Human route diversity
- Bot encounter frequency
- PvE pressure by region
- Human-vs-bot death locations

Why level designers should care: If bot paths are blended into human paths, designers may buff or nerf areas based on AI behavior rather than player intent.

## 4. Storm Deaths Are Sparse But High Signal

What caught my eye: Storm deaths are rare, but each one is important.

Evidence: There are 39 `KilledByStorm` events. They are rendered as a separate marker and heatmap layer.

Actionable item: Inspect storm-death clusters against extraction paths and late-match traversal routes. If repeated storm deaths happen near the same chokepoint, consider adding clearer escape routes, cover, signposting, or timing adjustments.

Metrics affected:

- Storm death rate
- Extraction success rate
- Late-match traversal time
- Abandonment/frustration risk near storm pressure

Why level designers should care: Storm deaths may reveal areas where the map layout and match pressure combine to create avoidable frustration.
