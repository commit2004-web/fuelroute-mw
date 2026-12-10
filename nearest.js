// nearest.js — geolocation + proximity (uses stations.js gridIndex)
let watchId = null,
  lastFix = 0;

function startTracking() {
  if (!("geolocation" in navigator))
    return setNearestStatus("Geolocation is not supported by this browser.");
  if (!window.isSecureContext)
    return setNearestStatus("Geolocation needs HTTPS (or localhost).");

  setNearestStatus("Requesting location…");
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const now = Date.now();
      if (now - lastFix < 10_000) return;
      lastFix = now;
      renderNearest(
        pos.coords.latitude,
        pos.coords.longitude,
        pos.coords.accuracy,
      );
    },
    (err) => setNearestStatus(`Location error: ${err.message}`),
    { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
  );
  const btn = document.getElementById("nearToggle");
  btn.textContent = "⏹ Stop tracking";
  btn.dataset.on = "1";
}

function stopTracking() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  const btn = document.getElementById("nearToggle");
  btn.textContent = "📍 Start tracking";
  btn.dataset.on = "";
  setNearestStatus("Tracking stopped.");
}

function toggleTracking() {
  document.getElementById("nearToggle").dataset.on
    ? stopTracking()
    : startTracking();
}

function setNearestStatus(msg) {
  document.getElementById("nearestStatus").textContent = msg;
}

function renderNearest(lat, lng, accuracy) {
  setNearestStatus(
    `Location ±${Math.round(accuracy)} m · updated ${new Date().toLocaleTimeString()}`,
  );

  document.getElementById("nearbyEmpty").style.display = "none";
  document.getElementById("nearbyTableWrap").style.display = "block";

  const rows = nearestStations(lat, lng, 5)
    .map(({ id, station, km }) => {
      const eta = (km / 40) * 60; // Assumed 40km/h
      return `<tr>
      <td><strong>${escapeHTML(station.name)}</strong><br><span class="hint">${id}</span></td>
      <td class="num">${km.toFixed(1)} km<br><span class="hint">straight-line</span></td>
      <td class="num">~${Math.round(eta)} min<br><span class="hint">est. 40km/h</span></td>
      <td><button type="button" class="text-btn" data-use-start="${escapeHTML(id)}">Set Start</button></td>
    </tr>`;
    })
    .join("");

  document.getElementById("nearestBody").innerHTML = rows;

  document.querySelectorAll("[data-use-start]").forEach((b) =>
    b.addEventListener("click", () => {
      document.getElementById("startInput").value = b.dataset.useStart;
      if (resolveStation(document.getElementById("endInput").value)) runRoute();
    }),
  );
}

function useMyLocationAsStart() {
  navigator.geolocation.getCurrentPosition(
    pos => {
      const [{ id }] = nearestStations(pos.coords.latitude, pos.coords.longitude, 1);
      document.getElementById("startInput").value = id;
      if (resolveStation(document.getElementById("endInput").value)) runRoute();
    },
    err => {
      // Replaced alert with inline status
      document.getElementById("nearestStatus").textContent = `Location error: ${err.message}`;
    }
  );
}

document.getElementById("nearToggle").addEventListener("click", toggleTracking);
document.getElementById("useLocBtn").addEventListener("click", useMyLocationAsStart);function useMyLocationAsStart() {
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const [{ id }] = nearestStations(
        pos.coords.latitude,
        pos.coords.longitude,
        1,
      );
      document.getElementById("startInput").value = id;
      if (resolveStation(document.getElementById("endInput").value)) runRoute();
    },
    (err) => {
      // Replaced alert with inline status
      document.getElementById("nearestStatus").textContent =
        `Location error: ${err.message}`;
    },
  );
}

document.getElementById("nearToggle").addEventListener("click", toggleTracking);
document
  .getElementById("useLocBtn")
  .addEventListener("click", useMyLocationAsStart);

document.getElementById("nearToggle").addEventListener("click", toggleTracking);
document
  .getElementById("useLocBtn")
  .addEventListener("click", useMyLocationAsStart);
