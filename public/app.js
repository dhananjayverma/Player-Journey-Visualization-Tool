const state = {
  events: [],
  summary: null,
  filtered: [],
  playing: false,
  currentTime: 0,
  duration: 0,
  lastFrame: 0,
  inspected: null,
  filterKey: "",
  selectedMatch: null,
  activeMap: "",
};

const $ = (id) => document.getElementById(id);
const controls = {
  map: $("mapFilter"),
  date: $("dateFilter"),
  match: $("matchFilter"),
  heat: $("heatFilter"),
  timeline: $("timeline"),
  speed: $("speedFilter"),
  paths: $("pathsToggle"),
  markers: $("markersToggle"),
  humans: $("humansToggle"),
  bots: $("botsToggle"),
  play: $("playButton"),
  reset: $("resetButton"),
};
const drawCanvas = $("drawCanvas");
const heatCanvas = $("heatCanvas");
const draw = drawCanvas.getContext("2d");
const heat = heatCanvas.getContext("2d");

const heatGroups = {
  traffic: new Set(["Position", "BotPosition"]),
  kills: new Set(["Kill", "BotKill"]),
  deaths: new Set(["Killed", "BotKilled"]),
  loot: new Set(["Loot"]),
  storm: new Set(["KilledByStorm"]),
};
const markerColors = {
  Kill: "#ff5a4f",
  BotKill: "#ff8a54",
  Killed: "#b28cff",
  BotKilled: "#8fa0ff",
  Loot: "#6fd36f",
  KilledByStorm: "#d76df3",
};
const scriptBase = new URL(".", document.currentScript.src);
const assetUrl = (path) => new URL(path, scriptBase).toString();

Promise.all([
  fetch(assetUrl("data/events.json")).then((response) => response.json()),
  fetch(assetUrl("data/summary.json")).then((response) => response.json()),
]).then(([events, summary]) => {
  state.events = events;
  state.summary = summary;
  buildFilters();
  bind();
  applyFilters();
  $("status").textContent = "Ready for level-design review.";
}).catch((error) => {
  $("status").textContent = `Could not load data: ${error.message}`;
});

function buildFilters() {
  fill(controls.map, Object.keys(state.summary.maps));
  fill(controls.date, ["All dates", ...state.summary.dates]);
  controls.map.value = "AmbroseValley";
  renderStats();
  renderInsights();
}

function fill(select, values) {
  select.innerHTML = values.map((value) => `<option value="${value}">${value}</option>`).join("");
}

function bind() {
  [controls.map, controls.date, controls.match, controls.heat, controls.paths, controls.markers, controls.humans, controls.bots]
    .forEach((control) => control.addEventListener("change", applyFilters));
  controls.timeline.addEventListener("input", () => {
    state.currentTime = Number(controls.timeline.value);
    state.playing = false;
    controls.play.textContent = state.currentTime >= state.duration ? "Replay" : "Play";
    render();
  });
  controls.play.addEventListener("click", () => {
    if (!state.playing && state.currentTime >= state.duration) {
      state.currentTime = 0;
      state.inspected = null;
      render();
    }
    state.playing = !state.playing;
    controls.play.textContent = state.playing ? "Pause" : "Play";
    state.lastFrame = performance.now();
    requestAnimationFrame(tick);
  });
  controls.reset.addEventListener("click", () => {
    state.currentTime = 0;
    state.playing = false;
    controls.play.textContent = "Play";
    state.inspected = null;
    render();
  });
  drawCanvas.addEventListener("click", inspectNearestEvent);
  $("minimap").addEventListener("error", () => {
    $("mapEmpty").textContent = "Minimap image failed to load. Run npm run preprocess, then restart npm start.";
    $("mapEmpty").classList.add("show");
  });
  $("minimap").addEventListener("load", () => {
    $("mapEmpty").classList.remove("show");
  });
}

function applyFilters() {
  const map = controls.map.value;
  const date = controls.date.value;
  const matches = state.summary.matches.filter((match) =>
    match.map === map &&
    (date === "All dates" || match.date === date)
  );
  const matchOptions = ["All matches", ...matches.map((match) => `${match.short} (${match.map}, ${match.date})`)];
  const currentMatch = controls.match.value;
  fill(controls.match, matchOptions);
  if (matchOptions.includes(currentMatch)) controls.match.value = currentMatch;

  const selectedMatch = controls.match.value === "All matches"
    ? null
    : matches[controls.match.selectedIndex - 1]?.id;
  state.selectedMatch = selectedMatch;
  state.activeMap = map;
  const nextFilterKey = [
    map,
    date,
    selectedMatch || "all",
    controls.humans.checked ? "humans" : "no-humans",
    controls.bots.checked ? "bots" : "no-bots",
  ].join("|");
  const filtersChanged = nextFilterKey !== state.filterKey;
  state.filtered = state.events.filter((event) =>
    event.map === map &&
    (date === "All dates" || event.date === date) &&
    (!selectedMatch || event.match === selectedMatch) &&
    ((event.human && controls.humans.checked) || (!event.human && controls.bots.checked))
  );
  if (filtersChanged) state.inspected = null;
  state.filterKey = nextFilterKey;
  $("minimap").src = assetUrl(state.summary.maps[map].image);
  state.duration = Math.max(1, ...state.filtered.map((event) => event.t));
  if (filtersChanged) {
    state.currentTime = selectedMatch ? 0 : state.duration;
    state.playing = false;
    controls.play.textContent = "Play";
  } else {
    state.currentTime = Math.min(Number.isFinite(state.currentTime) ? state.currentTime : state.duration, state.duration);
  }
  controls.timeline.max = state.duration;
  controls.timeline.step = timelineStep(state.duration);
  controls.play.textContent = state.currentTime >= state.duration ? "Replay" : "Play";
  renderSelection(matches, selectedMatch);
  renderInspector();
  renderHotspots(map);
  render();
}

function tick(now) {
  if (!state.playing) return;
  const delta = now - state.lastFrame;
  state.lastFrame = now;
  state.currentTime += delta * playbackRate();
  if (state.currentTime >= state.duration) {
    state.currentTime = state.duration;
    state.playing = false;
    controls.play.textContent = "Replay";
  }
  render();
  if (state.playing) requestAnimationFrame(tick);
}

function render() {
  controls.timeline.value = String(Math.min(state.currentTime, state.duration));
  $("timeLabel").textContent = fmtTime(state.currentTime);
  $("durationLabel").textContent = fmtTime(state.duration);
  draw.clearRect(0, 0, 1024, 1024);
  heat.clearRect(0, 0, 1024, 1024);
  const visible = state.filtered.filter((event) => event.t <= state.currentTime && event.inBounds);
  renderMapHud(visible);
  if (!state.filtered.length) {
    $("mapEmpty").textContent = "No events match the current filters.";
    $("mapEmpty").classList.add("show");
    return;
  }
  if ($("minimap").complete && $("minimap").naturalWidth) $("mapEmpty").classList.remove("show");
  if (controls.heat.value !== "off") drawHeat(visible, controls.heat.value);
  if (controls.paths.checked) drawPaths(visible);
  if (controls.markers.checked) drawMarkers(visible);
  if (state.selectedMatch) drawActorHeads(visible);
  drawInspected();
}

function drawPaths(events) {
  const grouped = new Map();
  for (const event of events) {
    if (event.event !== "Position" && event.event !== "BotPosition") continue;
    const key = `${event.match}:${event.user}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(event);
  }
  const aggregate = !state.selectedMatch;
  draw.lineWidth = aggregate ? 1.05 : 1.9;
  draw.globalAlpha = aggregate ? 0.28 : 0.82;
  for (const points of grouped.values()) {
    if (points.length < 2) continue;
    draw.beginPath();
    draw.strokeStyle = points[0].human ? "#f1b84b" : "#48c6d8";
    draw.setLineDash(points[0].human ? [] : aggregate ? [5, 7] : [7, 5]);
    const stride = aggregate ? Math.max(1, Math.floor(points.length / 28)) : 1;
    points.forEach((point, index) => {
      if (index % stride && index !== points.length - 1) return;
      index ? draw.lineTo(point.px, point.py) : draw.moveTo(point.px, point.py);
    });
    draw.stroke();
  }
  draw.setLineDash([]);
  draw.globalAlpha = 1;
}

function drawMarkers(events) {
  const markers = events.filter((event) => markerColors[event.event]);
  const aggregate = !state.selectedMatch;
  draw.globalAlpha = aggregate ? 0.72 : 0.95;
  for (const event of markers) {
    const radius = aggregate ? (event.event === "Loot" ? 2.4 : 3.2) : (event.event === "Loot" ? 4 : 6);
    draw.beginPath();
    draw.fillStyle = markerColors[event.event];
    draw.strokeStyle = aggregate ? "rgba(255,255,255,.7)" : event.human ? "#fff7d6" : "#092125";
    draw.lineWidth = aggregate ? 0.8 : 1.5;
    draw.arc(event.px, event.py, radius, 0, Math.PI * 2);
    draw.fill();
    draw.stroke();
  }
  draw.globalAlpha = 1;
}

function drawActorHeads(events) {
  const latest = new Map();
  for (const event of events) {
    if (event.event !== "Position" && event.event !== "BotPosition") continue;
    latest.set(`${event.match}:${event.user}`, event);
  }
  for (const event of latest.values()) {
    draw.beginPath();
    draw.fillStyle = event.human ? "#fff4c7" : "#b7f7ff";
    draw.strokeStyle = event.human ? "#f1b84b" : "#48c6d8";
    draw.lineWidth = 2;
    draw.arc(event.px, event.py, event.human ? 4.5 : 3.8, 0, Math.PI * 2);
    draw.fill();
    draw.stroke();
  }
}

function drawInspected() {
  if (!state.inspected || !state.inspected.inBounds || state.inspected.t > state.currentTime) return;
  draw.save();
  draw.strokeStyle = "#ffffff";
  draw.lineWidth = 2;
  draw.setLineDash([4, 4]);
  draw.beginPath();
  draw.arc(state.inspected.px, state.inspected.py, 12, 0, Math.PI * 2);
  draw.stroke();
  draw.restore();
}

function drawHeat(events, mode) {
  const group = heatGroups[mode];
  const points = events.filter((event) => group.has(event.event));
  heat.globalCompositeOperation = "lighter";
  for (const point of points) {
    const gradient = heat.createRadialGradient(point.px, point.py, 0, point.px, point.py, mode === "traffic" ? 30 : 46);
    gradient.addColorStop(0, mode === "deaths" ? "rgba(178,140,255,.34)" : mode === "kills" ? "rgba(255,90,79,.38)" : "rgba(255,197,76,.28)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    heat.fillStyle = gradient;
    heat.fillRect(point.px - 48, point.py - 48, 96, 96);
  }
  heat.globalCompositeOperation = "source-over";
}

function renderMapHud(visible) {
  const actors = new Set(visible.map((event) => event.user));
  const markers = visible.filter((event) => markerColors[event.event]).length;
  const mode = state.selectedMatch ? "match" : "aggregate";
  $("mapHud").innerHTML = `
    <span>${state.activeMap || controls.map.value}</span>
    <span>${mode}</span>
    <span>${visible.length.toLocaleString()} events</span>
    <span>${actors.size.toLocaleString()} actors</span>
    <span>${markers.toLocaleString()} markers</span>
  `;
}

function renderStats() {
  $("stats").innerHTML = [
    ["Rows", state.summary.rows],
    ["Files", state.summary.filesRead],
    ["Matches", state.summary.matches.length],
    ["Maps", Object.keys(state.summary.maps).length],
  ].map(([label, value]) => `<div class="stat"><strong>${Number(value).toLocaleString()}</strong><span>${label}</span></div>`).join("");
}

function renderSelection(matches, selectedMatch) {
  const rows = state.filtered;
  const users = new Set(rows.map((event) => event.user));
  const humans = new Set(rows.filter((event) => event.human).map((event) => event.user));
  const selected = selectedMatch ? matches.find((match) => match.id === selectedMatch) : null;
  $("selection").innerHTML = `
    <div class="metricgrid">
      <div class="metric"><strong>${rows.length.toLocaleString()}</strong><span>visible events</span></div>
      <div class="metric"><strong>${users.size.toLocaleString()}</strong><span>actors</span></div>
      <div class="metric"><strong>${humans.size.toLocaleString()}</strong><span>humans</span></div>
      <div class="metric"><strong>${(users.size - humans.size).toLocaleString()}</strong><span>bots</span></div>
    </div>
    <p class="note">${selected ? `${selected.short} has ${selected.players} actors over ${fmtTime(selected.durationMs)}.` : "Showing aggregated matches for the selected map/date."}</p>
  `;
}

function inspectNearestEvent(event) {
  const rect = drawCanvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width * 1024;
  const py = (event.clientY - rect.top) / rect.height * 1024;
  const candidates = state.filtered.filter((row) =>
    row.inBounds &&
    row.t <= state.currentTime &&
    markerColors[row.event]
  );
  let nearest = null;
  let nearestDistance = Infinity;
  for (const row of candidates) {
    const distance = Math.hypot(row.px - px, row.py - py);
    if (distance < nearestDistance) {
      nearest = row;
      nearestDistance = distance;
    }
  }
  state.inspected = nearestDistance <= 28 ? nearest : null;
  renderInspector();
  render();
}

function renderInspector() {
  const event = state.inspected;
  $("eventInspector").innerHTML = event ? `
    <div class="eventbox">
      <strong style="color:${markerColors[event.event] || "#edf3ee"}">${event.event}</strong>
      <div class="eventrow"><span>Actor</span><span>${event.human ? "Human" : "Bot"} ${event.userShort}</span></div>
      <div class="eventrow"><span>Match</span><span>${event.matchShort}</span></div>
      <div class="eventrow"><span>Time</span><span>${fmtTime(event.t)}</span></div>
      <div class="eventrow"><span>World</span><span>${event.x}, ${event.z}</span></div>
      <div class="eventrow"><span>Pixel</span><span>${Math.round(event.px)}, ${Math.round(event.py)}</span></div>
    </div>
  ` : "";
}

function renderInsights() {
  $("insights").innerHTML = state.summary.insights.map((insight) => `
    <div class="insight"><strong>${insight.title}</strong><p>${insight.evidence}</p></div>
  `).join("");
}

function renderHotspots(map) {
  const stats = state.summary.mapStats[map];
  const mode = controls.heat.value === "off" ? "traffic" : controls.heat.value;
  const rows = stats?.hotspots?.[mode] || [];
  $("hotspots").innerHTML = rows.length
    ? rows.map((row, index) => `<div class="hotspot"><span>#${index + 1} x${Math.round(row.px)} y${Math.round(row.py)}</span><strong>${row.count.toLocaleString()}</strong></div>`).join("")
    : `<p class="note">No hotspots for this layer.</p>`;
}

function fmtTime(ms) {
  if (ms < 10000) return `${(ms / 1000).toFixed(1)}s`;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const min = String(Math.floor(seconds / 60)).padStart(2, "0");
  const sec = String(seconds % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

function timelineStep(duration) {
  if (duration <= 1000) return 10;
  if (duration <= 10000) return 50;
  if (duration <= 60000) return 250;
  return 1000;
}

function playbackRate() {
  const selectedSpeed = Number(controls.speed.value);
  if (state.duration < 1200) return Math.min(selectedSpeed, 0.25);
  if (state.duration < 4000) return Math.min(selectedSpeed, 0.5);
  if (state.duration < 10000) return Math.min(selectedSpeed, 1);
  return selectedSpeed;
}
