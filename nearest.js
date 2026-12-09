const EARTH_R = 6371;
let watchId = null;
let lastFix = 0;

function haversine(lat1, lng1, lat2, lng2) {
  const toRad = degrees => degrees * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(a));
}

function nearestStations(lat, lng, limit = 5) {
  return Object.entries(stations)
    .map(([id, station]) => ({ id, station, km: haversine(lat, lng, station.lat, station.lng) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

function setNearestStatus(message) {
  document.getElementById("nearestStatus").textContent = message;
}

function renderNearest(lat, lng, accuracy) {
  setNearestStatus(`Location ±${Math.round(accuracy)} m · updated ${new Date().toLocaleTimeString()}`);
  const rows = nearestStations(lat, lng, 5).map(({ id, station, km }) => {
    const eta = km / 40 * 60;
    return `<tr>
      <td class="node"><strong>${escapeHTML(id)}</strong></td>
      <td>${escapeHTML(station.name)}</td>
      <td class="num">${km.toFixed(2)} km</td>
      <td class="num">~${Math.round(eta)} min</td>
      <td>
        <button type="button" class="linkish" data-use-start="${id}">Start</button>
        <button type="button" class="linkish" data-use-end="${id}">Dest</button>
      </td>
    </tr>`;
  }).join("");
  document.getElementById("nearestBody").innerHTML = rows;
  document.querySelectorAll("[data-use-start]").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById("startInput").value = button.dataset.useStart;
      runRoute();
    });
  });
  document.querySelectorAll("[data-use-end]").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById("endInput").value = button.dataset.useEnd;
      runRoute();
    });
  });
}

function startTracking() {
  if (!("geolocation" in navigator)) {
    setNearestStatus("Geolocation is not supported by this browser.");
    return;
  }
  if (!window.isSecureContext) {
    setNearestStatus("Geolocation needs HTTPS (or localhost).");
    return;
  }

  setNearestStatus("Requesting location...");
  watchId = navigator.geolocation.watchPosition(
    position => {
      const now = Date.now();
      if (now - lastFix < 10_000) return;
      lastFix = now;
      renderNearest(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
    },
    error => setNearestStatus(`Location error: ${error.message}`),
    { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 }
  );
  document.getElementById("nearToggle").textContent = "⏹ Stop tracking";
  document.getElementById("nearToggle").dataset.on = "1";
}

function stopTracking() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  document.getElementById("nearToggle").textContent = "📍 Start tracking";
  document.getElementById("nearToggle").dataset.on = "";
  setNearestStatus("Tracking stopped.");
}

function toggleTracking() {
  document.getElementById("nearToggle").dataset.on ? stopTracking() : startTracking();
}

function useMyLocationAsStart() {
  if (!("geolocation" in navigator)) {
    alert("Geolocation is not supported by this browser.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    position => {
      const [{ id }] = nearestStations(position.coords.latitude, position.coords.longitude, 1);
      document.getElementById("startInput").value = id;
      runRoute();
    },
    error => alert(`Could not get location: ${error.message}`),
    { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 }
  );
}

document.getElementById("nearToggle").addEventListener("click", toggleTracking);
document.getElementById("useLocBtn").addEventListener("click", useMyLocationAsStart);
