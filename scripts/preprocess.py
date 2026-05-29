from __future__ import annotations

import json
import math
import re
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import pyarrow.parquet as pq


ROOT = Path(__file__).resolve().parents[1]
DATA_ROOT = ROOT / "player_data"
OUT_DIR = ROOT / "public" / "data"
MAP_CONFIG = {
    "AmbroseValley": {"scale": 900, "origin_x": -370, "origin_z": -473, "image": "minimaps/AmbroseValley_Minimap.png"},
    "GrandRift": {"scale": 581, "origin_x": -290, "origin_z": -290, "image": "minimaps/GrandRift_Minimap.png"},
    "Lockdown": {"scale": 1000, "origin_x": -500, "origin_z": -500, "image": "minimaps/Lockdown_Minimap.jpg"},
}
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
EVENT_GROUPS = {
    "kills": {"Kill", "BotKill"},
    "deaths": {"Killed", "BotKilled"},
    "storm": {"KilledByStorm"},
    "loot": {"Loot"},
    "traffic": {"Position", "BotPosition"},
}


def is_human(user_id: str) -> bool:
    return bool(UUID_RE.match(user_id))


def event_text(value) -> str:
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    return str(value)


def to_ms(value) -> int:
    if hasattr(value, "timestamp"):
        return int(value.timestamp() * 1000)
    return int(value)


def pixels(map_id: str, x: float, z: float) -> tuple[float, float, bool]:
    config = MAP_CONFIG[map_id]
    u = (x - config["origin_x"]) / config["scale"]
    v = (z - config["origin_z"]) / config["scale"]
    px = u * 1024
    py = (1 - v) * 1024
    return px, py, 0 <= px <= 1024 and 0 <= py <= 1024


def short_id(value: str) -> str:
    return value if len(value) <= 8 else value[:8]


def top_bins(points: list[dict], size: int = 64, limit: int = 6) -> list[dict]:
    bins: Counter[tuple[int, int]] = Counter()
    for point in points:
        if not point["inBounds"]:
            continue
        bx = min(size - 1, max(0, int(point["px"] / 1024 * size)))
        by = min(size - 1, max(0, int(point["py"] / 1024 * size)))
        bins[(bx, by)] += 1
    result = []
    for (bx, by), count in bins.most_common(limit):
        result.append({
            "count": count,
            "px": round((bx + 0.5) * 1024 / size, 1),
            "py": round((by + 0.5) * 1024 / size, 1),
        })
    return result


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    minimap_dir = ROOT / "public" / "minimaps"
    minimap_dir.mkdir(parents=True, exist_ok=True)
    for name in ["AmbroseValley_Minimap.png", "GrandRift_Minimap.png", "Lockdown_Minimap.jpg"]:
        shutil.copy2(DATA_ROOT / "minimaps" / name, minimap_dir / name)

    raw_events: list[dict] = []
    match_min_ts: dict[str, int] = {}
    match_max_ts: dict[str, int] = {}
    files_read = 0
    files_failed = []

    for day_dir in sorted(DATA_ROOT.glob("February_*")):
        if not day_dir.is_dir():
            continue
        date_label = f"2026-02-{int(day_dir.name.split('_')[1]):02d}"
        for path in sorted(day_dir.iterdir()):
            if not path.is_file() or path.name.startswith("."):
                continue
            try:
                rows = pq.read_table(path).to_pylist()
            except Exception as exc:
                files_failed.append({"file": str(path.relative_to(ROOT)), "error": str(exc)})
                continue
            files_read += 1
            for row in rows:
                map_id = row["map_id"]
                if map_id not in MAP_CONFIG:
                    continue
                user_id = str(row["user_id"])
                match_id = str(row["match_id"])
                event = event_text(row["event"])
                x = float(row["x"])
                z = float(row["z"])
                px, py, in_bounds = pixels(map_id, x, z)
                ts_ms = to_ms(row["ts"])
                raw_events.append({
                    "date": date_label,
                    "user": user_id,
                    "userShort": short_id(user_id),
                    "match": match_id,
                    "matchShort": match_id.replace(".nakama-0", "")[:8],
                    "map": map_id,
                    "x": round(x, 2),
                    "z": round(z, 2),
                    "px": round(px, 1),
                    "py": round(py, 1),
                    "inBounds": in_bounds,
                    "ts": ts_ms,
                    "event": event,
                    "human": is_human(user_id),
                })
                match_min_ts[match_id] = min(match_min_ts.get(match_id, ts_ms), ts_ms)
                match_max_ts[match_id] = max(match_max_ts.get(match_id, ts_ms), ts_ms)

    for event in raw_events:
        event["t"] = event["ts"] - match_min_ts[event["match"]]
        del event["ts"]

    raw_events.sort(key=lambda e: (e["date"], e["match"], e["t"], e["user"]))

    matches = {}
    by_match: dict[str, list[dict]] = defaultdict(list)
    for event in raw_events:
        by_match[event["match"]].append(event)
    for match_id, rows in by_match.items():
        users = {row["user"] for row in rows}
        humans = {row["user"] for row in rows if row["human"]}
        counts = Counter(row["event"] for row in rows)
        first = rows[0]
        matches[match_id] = {
            "id": match_id,
            "short": first["matchShort"],
            "date": first["date"],
            "map": first["map"],
            "durationMs": max(row["t"] for row in rows),
            "events": len(rows),
            "players": len(users),
            "humans": len(humans),
            "bots": len(users) - len(humans),
            "counts": dict(sorted(counts.items())),
        }

    map_stats = {}
    insights = []
    for map_id in MAP_CONFIG:
        rows = [event for event in raw_events if event["map"] == map_id]
        if not rows:
            continue
        map_stats[map_id] = {
            "events": len(rows),
            "matches": len({row["match"] for row in rows}),
            "players": len({row["user"] for row in rows}),
            "humans": len({row["user"] for row in rows if row["human"]}),
            "bots": len({row["user"] for row in rows if not row["human"]}),
            "outOfBounds": sum(not row["inBounds"] for row in rows),
            "eventsByType": dict(sorted(Counter(row["event"] for row in rows).items())),
            "hotspots": {
                key: top_bins([row for row in rows if row["event"] in group])
                for key, group in EVENT_GROUPS.items()
            },
        }

    traffic_leader = max(map_stats.items(), key=lambda item: item[1]["events"])
    combat_rows = [event for event in raw_events if event["event"] in EVENT_GROUPS["kills"] | EVENT_GROUPS["deaths"]]
    storm_rows = [event for event in raw_events if event["event"] in EVENT_GROUPS["storm"]]
    bot_position_rows = [event for event in raw_events if event["event"] == "BotPosition"]
    human_position_rows = [event for event in raw_events if event["event"] == "Position"]
    insights.extend([
        {
            "title": f"{traffic_leader[0]} carries the largest review load",
            "evidence": f"{traffic_leader[1]['events']:,} events across {traffic_leader[1]['matches']:,} matches, so broad traffic tuning should start there.",
        },
        {
            "title": "Combat review should separate kills from deaths",
            "evidence": f"The dataset has {sum(1 for e in raw_events if e['event'] in EVENT_GROUPS['kills']):,} kill markers and {sum(1 for e in raw_events if e['event'] in EVENT_GROUPS['deaths']):,} death markers; the heatmap modes expose both because their hotspots can diverge.",
        },
        {
            "title": "Bot traffic is dense enough to be visually isolated",
            "evidence": f"Bot movement samples total {len(bot_position_rows):,} versus {len(human_position_rows):,} human samples, so bot paths use dashed cyan strokes while human paths use solid amber.",
        },
    ])
    if storm_rows:
        insights.append({
            "title": "Storm deaths are sparse but high-signal",
            "evidence": f"{len(storm_rows):,} storm-death events are rendered as separate violet warning markers instead of being merged into generic deaths.",
        })

    summary = {
        "generatedFrom": "player_data",
        "filesRead": files_read,
        "filesFailed": files_failed,
        "rows": len(raw_events),
        "dates": sorted({event["date"] for event in raw_events}),
        "maps": MAP_CONFIG,
        "eventTypes": sorted({event["event"] for event in raw_events}),
        "matches": sorted(matches.values(), key=lambda m: (m["date"], m["map"], m["short"])),
        "mapStats": map_stats,
        "insights": insights[:4],
    }

    (OUT_DIR / "events.json").write_text(json.dumps(raw_events, separators=(",", ":")), encoding="utf-8")
    (OUT_DIR / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Wrote {len(raw_events):,} events from {files_read:,} parquet files.")
    if files_failed:
        print(f"Skipped {len(files_failed)} unreadable files.")


if __name__ == "__main__":
    main()
