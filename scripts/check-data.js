const fs = require("fs");

const events = JSON.parse(fs.readFileSync("public/data/events.json", "utf8"));
const summary = JSON.parse(fs.readFileSync("public/data/summary.json", "utf8"));

const requiredEvents = ["Kill", "Killed", "BotKill", "BotKilled", "Loot", "KilledByStorm"];
const missing = requiredEvents.filter((event) => !summary.eventTypes.includes(event));
const badPixels = events.filter((event) => !Number.isFinite(event.px) || !Number.isFinite(event.py));
const badTimes = events.filter((event) => !Number.isFinite(event.t) || event.t < 0);

if (missing.length || badPixels.length || badTimes.length) {
  console.error({ missing, badPixels: badPixels.length, badTimes: badTimes.length });
  process.exit(1);
}

console.log(`OK: ${events.length.toLocaleString()} events, ${summary.matches.length.toLocaleString()} matches, ${summary.dates.length} dates.`);
