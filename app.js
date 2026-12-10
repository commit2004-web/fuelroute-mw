const startInput = document.getElementById("startInput");
const endInput = document.getElementById("endInput");
const metricSelect = document.getElementById("metricSelect");
const output = document.getElementById("output");
const closedRoads = new Set();
let routeOptions = [];
let selectedRoute = 0;
let walkthroughSteps = [];
let walkthroughIndex = -1;
let pickNext = "start";
let playTimer = null;

const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

function resolveStation(value) {
  const query = value.trim().toLowerCase();
  if (!query) return null;
  const id = Object.keys(stations).find(
    (stationId) => stationId.toLowerCase() === query,
  );
  if (id) return id;
  const exact = Object.keys(stations).filter(
    (stationId) => stations[stationId].name.toLowerCase() === query,
  );
  if (exact.length === 1) return exact[0];
  const matches = Object.keys(stations).filter((stationId) =>
    stations[stationId].name.toLowerCase().includes(query),
  );
  return matches.length === 1 ? matches[0] : null;
}

function displayMetric(value, metric) {
  return metric === "km" ? `${value.toFixed(1)} km` : `${value.toFixed(1)} min`;
}

function getSelection() {
  const start = resolveStation(startInput.value);
  const end = resolveStation(endInput.value);
  if (!start || !end)
    return {
      error:
        "Enter a valid start and destination station ID or an unambiguous station name.",
    };
  const disconnected = [start, end].filter((id) => !adjacency.get(id)?.length);
  if (disconnected.length) {
    return {
      error: `${disconnected.join(", ")} ${disconnected.length === 1 ? "is" : "are"} not yet connected to the road graph. OSM stations are proximity-only until routing is wired up — pick a curated station (N1–N20).`,
    };
  }
  return { start, end };
}

function renderRoute(route, index) {
  const metric = metricSelect.value;
  const path = route.path
    .map((id) => `<strong>${escapeHTML(id)}</strong>`)
    .join(" &rarr; ");

  let deltaHTML = "";
  if (index > 0) {
    const best = routeOptions[0];
    const dKm = route.km - best.km;
    const dMin = route.min - best.min;
    deltaHTML = `<span class="delta-badge">+${dKm.toFixed(1)} km / +${Math.round(dMin)} min</span>`;
  }

  const rows = route.path
    .map(
      (id, rowIndex) => `
    <tr>
      <td class="stop">${rowIndex + 1}</td>
      <td class="node"><strong>${escapeHTML(id)}</strong></td>
      <td>${escapeHTML(stations[id].name)}</td>
      <td>${escapeHTML(stations[id].road)}</td>
    </tr>`,
    )
    .join("");

  return `
    <div class="result${index ? " alt" : ""}">
      <div class="result-header">
        <div class="result-title">${index ? `Alternative ${index}` : "Best Route"}</div>
        ${deltaHTML}
      </div>
      <div class="result-metrics">
        <span><strong>${displayMetric(route[metric], metric)}</strong> (${metric === "km" ? "Distance" : "Time"})</span>
      </div>
      <div class="path mt-2">${path}</div>
      <details class="mt-2">
        <summary class="text-btn" style="cursor:pointer">View road-by-road details</summary>
        <div class="table-wrap mt-2">
          <table>
            <thead><tr><th>Stop</th><th>Node</th><th>Station</th><th>Road</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </details>
    </div>`;
}

function renderResults() {
  if (!routeOptions.length) return;
  const tabs = routeOptions
    .map(
      (route, index) => `
    <button type="button" class="tab" data-route="${index}" aria-selected="${index === selectedRoute}">
      ${index === 0 ? "Best" : `Alternative ${index}`} · ${displayMetric(route[metricSelect.value], metricSelect.value)}
    </button>`,
    )
    .join("");
  output.innerHTML = `<div class="tabs" role="tablist" aria-label="Available routes">${tabs}</div>${renderRoute(routeOptions[selectedRoute], selectedRoute)}`;
  output.querySelectorAll("[data-route]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedRoute = Number(button.dataset.route);
      renderResults();
      refreshMap();
    });
  });
}

function showError(message) {
  output.innerHTML = `<div class="error"><strong>Route unavailable</strong>${escapeHTML(message)}</div>`;
  routeOptions = [];
  selectedRoute = 0;
  refreshGraph();
}

function runRoute() {
  const selection = getSelection();
  if (selection.error) {
    showError(selection.error);
    return;
  }

  const { start, end } = selection;
  const metric = metricSelect.value;
  routeOptions = kShortestPaths(start, end, metric, closedRoads, 3);
  selectedRoute = 0;
  if (!routeOptions.length) {
    showError(
      `No open road path exists between ${start} and ${end}. Reopen a road or choose another destination.`,
    );
  } else {
    renderResults();
    if (routeOptions.length === 1) {
      output.insertAdjacentHTML(
        "beforeend",
        '<div class="notice"><strong>No alternative route found</strong>Only one loop-free route is available with the current road closures.</div>',
      );
    }
  }

  const trace = dijkstra(
    start,
    end,
    metric,
    closedRoads,
    new Set(),
    new Set(),
    true,
  );
  walkthroughSteps = trace ? trace.steps : [];
  walkthroughIndex = -1;
  stopWalkthrough();
  renderWalkthrough();
  refreshGraph();
}

function refreshGraph() {
  const start = resolveStation(startInput.value);
  const end = resolveStation(endInput.value);
  const selected = routeOptions.length
    ? [
        routeOptions[selectedRoute],
        ...routeOptions.filter((_, index) => index !== selectedRoute),
      ]
    : [];
  const step =
    walkthroughIndex >= 0 ? walkthroughSteps[walkthroughIndex] : null;
  drawMap({
    start,
    end,
    routes: selected,
    closedRoads,
    metric: metricSelect.value,
    walkthrough: step,
  });
  document.getElementById("legendUnit").textContent = metricSelect.value;
  if (map) setTimeout(() => map.invalidateSize(), 0);
}

function renderWalkthrough() {
  const body = document.getElementById("walkBody");
  const text = document.getElementById("walkText");
  const count = document.getElementById("walkCount");
  const previousButton = document.getElementById("walkPrev");
  const nextButton = document.getElementById("walkNext");
  const resetButton = document.getElementById("walkReset");
  const playButton = document.getElementById("walkPlay");
  const selection = getSelection();

  if (!selection.start) {
    text.textContent =
      "Enter a start station and find a route to build the walkthrough.";
    body.replaceChildren();
    count.textContent = "";
    previousButton.disabled = true;
    nextButton.disabled = true;
    resetButton.disabled = true;
    playButton.disabled = true;
    return;
  }
  if (!walkthroughSteps.length) {
    text.textContent = "Find a route to generate the Dijkstra walkthrough.";
    body.replaceChildren();
    count.textContent = "";
    previousButton.disabled = true;
    nextButton.disabled = true;
    resetButton.disabled = true;
    playButton.disabled = true;
    return;
  }

  const step =
    walkthroughIndex >= 0 ? walkthroughSteps[walkthroughIndex] : null;
  count.textContent = `${walkthroughIndex < 0 ? 0 : walkthroughIndex + 1} / ${walkthroughSteps.length}`;
  previousButton.disabled = walkthroughIndex <= 0;
  nextButton.disabled = walkthroughIndex >= walkthroughSteps.length - 1;
  resetButton.disabled = walkthroughIndex < 0;
  playButton.disabled = false;
  playButton.textContent = playTimer ? "❚❚ Pause" : "▶ Play";

  if (!step) {
    text.textContent =
      "Ready. Select Next or Play to start Dijkstra's algorithm.";
    body.innerHTML = Object.keys(stations)
      .map(
        (id) => `
      <tr><td class="node"><strong>${id}</strong></td><td>${escapeHTML(stations[id].name)}</td>
      <td class="num">∞</td><td>—</td><td>Unvisited</td></tr>`,
      )
      .join("");
    return;
  }

  const metric = metricSelect.value;
  const costName = metric === "km" ? "km" : "min";
  text.innerHTML = `<p>Settled <strong>${step.current}</strong> at ${displayMetric(step.distances[step.current], metric)}. ${step.relaxing.length ? `Updated ${step.relaxing.join(", ")} through this station.` : "No unsettled neighbours were improved."}</p>`;
  const settledSet = new Set(step.settled);
  const frontierSet = new Set(step.frontier);
  body.innerHTML = Object.keys(stations)
    .map((id) => {
      const status =
        id === step.current
          ? "Processing"
          : settledSet.has(id)
            ? "Settled"
            : frontierSet.has(id)
              ? "Queued"
              : "Unvisited";
      const distance = Number.isFinite(step.distances[id])
        ? `${step.distances[id].toFixed(1)} ${costName}`
        : "∞";
      return `<tr class="${id === step.current ? "is-current" : ""}">
      <td class="node"><strong>${id}</strong></td><td>${escapeHTML(stations[id].name)}</td>
      <td class="num">${distance}</td><td>${step.previous[id] || "—"}</td><td>${status}</td></tr>`;
    })
    .join("");
}

function stopWalkthrough() {
  if (playTimer) {
    window.clearInterval(playTimer);
    playTimer = null;
  }
  const playButton = document.getElementById("walkPlay");
  if (playButton) playButton.textContent = "▶ Play";
}

function setWalkthroughStep(index) {
  if (!walkthroughSteps.length) return;
  walkthroughIndex = Math.max(-1, Math.min(index, walkthroughSteps.length - 1));
  if (walkthroughIndex >= walkthroughSteps.length - 1) stopWalkthrough();
  renderWalkthrough();
  refreshGraph();
}

function toggleWalkthroughPlay() {
  if (playTimer) {
    stopWalkthrough();
    renderWalkthrough();
    return;
  }
  if (walkthroughIndex >= walkthroughSteps.length - 1) walkthroughIndex = -1;
  setWalkthroughStep(walkthroughIndex + 1);
  if (walkthroughIndex < walkthroughSteps.length - 1) {
    playTimer = window.setInterval(
      () => setWalkthroughStep(walkthroughIndex + 1),
      900,
    );
    renderWalkthrough();
  }
}

function renderRoadClosures() {
  const list = document.getElementById("roadList");
  const searchInput = document
    .getElementById("closureSearch")
    .value.toLowerCase();

  // 1. Render Active Closures Box
  const activeBox = document.getElementById("activeClosuresBox");
  const activeList = document.getElementById("activeClosuresList");
  document.getElementById("closureCount").textContent = closedRoads.size;

  if (closedRoads.size > 0) {
    activeBox.style.display = "block";
    activeList.innerHTML = [...closedRoads]
      .map((key) => {
        const road = roads.find((r) => r.key === key);
        return `<li>${road.from}–${road.to} <button type="button" data-reopen="${key}" title="Reopen road">✕</button></li>`;
      })
      .join("");
    activeList.querySelectorAll("[data-reopen]").forEach((btn) => {
      btn.addEventListener("click", () => toggleRoad(btn.dataset.reopen));
    });
  } else {
    activeBox.style.display = "none";
  }

  // 2. Render Filtered List
  const filteredRoads = roads.filter(
    (road) =>
      road.from.toLowerCase().includes(searchInput) ||
      road.to.toLowerCase().includes(searchInput) ||
      road.km.toString().includes(searchInput),
  );

  list.innerHTML = filteredRoads
    .map((road) => {
      const closed = closedRoads.has(road.key);
      return `<label class="${closed ? "closed-road" : ""}">
      <input type="checkbox" data-road="${road.key}" ${closed ? "checked" : ""} />
      ${road.from}–${road.to} · ${road.km.toFixed(1)} km
    </label>`;
    })
    .join("");

  list.querySelectorAll("[data-road]").forEach((input) => {
    input.addEventListener("change", () => toggleRoad(input.dataset.road));
  });
}

function toggleRoad(key) {
  if (closedRoads.has(key)) closedRoads.delete(key);
  else closedRoads.add(key);
  renderRoadClosures();
  if (resolveStation(startInput.value) && resolveStation(endInput.value))
    runRoute();
  else refreshGraph();
}

function handleStationPick(id) {
  if (pickNext === "start") {
    startInput.value = id;
    pickNext = "end";
  } else {
    endInput.value = id;
    pickNext = "start";
  }
  document.getElementById("pickHint").textContent =
    pickNext === "start"
      ? "next click sets the start"
      : "next click sets the destination";
  refreshGraph();
  if (resolveStation(startInput.value) && resolveStation(endInput.value))
    runRoute();
}

// ── UI Interactions ──
document.getElementById("findButton").addEventListener("click", runRoute);

document.getElementById("swapButton").addEventListener("click", () => {
  [startInput.value, endInput.value] = [endInput.value, startInput.value];
  runRoute();
});

document.getElementById("clearBtn").addEventListener("click", () => {
  startInput.value = "";
  endInput.value = "";
  routeOptions = [];
  selectedRoute = 0;
  output.innerHTML = "";
  walkthroughSteps = [];
  walkthroughIndex = -1;
  renderWalkthrough();
  refreshMap();
});

[startInput, endInput].forEach((input) =>
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.defaultPrevented) runRoute();
  }),
);

// Metric Segmented Control
document.querySelectorAll('input[name="metric"]').forEach((radio) => {
  radio.addEventListener("change", (e) => {
    metricSelect.value = e.target.value;
    if (resolveStation(startInput.value) && resolveStation(endInput.value))
      runRoute();
    else refreshMap();
  });
});

// Closures
document
  .getElementById("closureSearch")
  .addEventListener("input", renderRoadClosures);

document.getElementById("reopenAll").addEventListener("click", () => {
  closedRoads.clear();
  renderRoadClosures();
  if (resolveStation(startInput.value) && resolveStation(endInput.value))
    runRoute();
  else refreshMap();
});

// Walkthrough Controls
document
  .getElementById("walkNext")
  .addEventListener("click", () => setWalkthroughStep(walkthroughIndex + 1));
document
  .getElementById("walkPrev")
  .addEventListener("click", () => setWalkthroughStep(walkthroughIndex - 1));
document.getElementById("walkReset").addEventListener("click", () => {
  stopWalkthrough();
  setWalkthroughStep(-1);
});
document
  .getElementById("walkPlay")
  .addEventListener("click", toggleWalkthroughPlay);

// Map Events
document.addEventListener("roadtoggle", (e) => toggleRoad(e.detail.key));
document.addEventListener("stationpick", (e) => handleStationPick(e.detail.id));

// Comboboxes
function populateComboboxes() {
  const onSelect = () => {
    if (resolveStation(startInput.value) && resolveStation(endInput.value))
      runRoute();
    else refreshMap();
  };
  const opts = { source: searchStations, onSelect };
  initCombobox(startInput, document.getElementById("startListbox"), opts);
  initCombobox(endInput, document.getElementById("endListbox"), opts);
}

// Boot
(async function boot() {
  await loadStations();
  populateComboboxes();
  renderRoadClosures();
  initMap();
  drawMap({ closedRoads });
  renderWalkthrough();
})();
