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
  const rows = nearestStations(lat, lng, 5)
    .map(({ id, station, km }) => {
      const eta = (km / 40) * 60;
      return `<tr>
      <td class="node"><strong>${escapeHTML(id)}</strong></td>
      <td>${escapeHTML(station.name)}</td>
      <td class="num">${km.toFixed(2)} km</td>
      <td class="num">~${Math.round(eta)} min</td>
      <td><button type="button" class="linkish" data-use-start="${escapeHTML(id)}">Start</button>
          <button type="button" class="linkish" data-use-end="${escapeHTML(id)}">Dest</button></td>
    </tr>`;
    })
    .join("");
  document.getElementById("nearestBody").innerHTML = rows;
  document.querySelectorAll("[data-use-start]").forEach((b) =>
    b.addEventListener("click", () => {
      document.getElementById("startInput").value = b.dataset.useStart;
      runRoute();
    }),
  );
  document.querySelectorAll("[data-use-end]").forEach((b) =>
    b.addEventListener("click", () => {
      document.getElementById("endInput").value = b.dataset.useEnd;
      runRoute();
    }),
  );
}

function useMyLocationAsStart() {
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const [{ id }] = nearestStations(
        pos.coords.latitude,
        pos.coords.longitude,
        1,
      );
      document.getElementById("startInput").value = id;
      runRoute();
    },
    (err) => alert(`Could not get location: ${err.message}`),
  );
}

document.getElementById("nearToggle").addEventListener("click", toggleTracking);
document
  .getElementById("useLocBtn")
  .addEventListener("click", useMyLocationAsStart);
