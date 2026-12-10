let map;
let stationLayer;
let roadLayer;
let routeLayer;

function initMap() {
  map = L.map("map", { zoomControl: true }).setView([-15.79, 35.04], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  roadLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  stationLayer = L.layerGroup().addTo(map);
}

function drawMap(state = {}) {
  roadLayer.clearLayers();
  routeLayer.clearLayers();
  stationLayer.clearLayers();
  if (!map) return;

  const closedRoads = state.closedRoads || new Set();
  const routes = state.routes || [];
  const walk = state.walkthrough || null;
  const metric = state.metric || "km";

  roads.forEach((road) => {
    const a = stations[road.from];
    const b = stations[road.to];
    const closed = closedRoads.has(road.key);
    const line = L.polyline(
      [
        [a.lat, a.lng],
        [b.lat, b.lng],
      ],
      {
        color: closed ? "#e74c3c" : "#9aa7b2",
        weight: closed ? 3 : 2,
        dashArray: closed ? "6 5" : null,
        opacity: 0.9,
      },
    ).addTo(roadLayer);

    line.bindTooltip(
      `${road.from}-${road.to} · ${metric === "km" ? road.km.toFixed(1) + " km" : road.min.toFixed(1) + " min"}`,
      { sticky: true },
    );
    line.on("click", () =>
      document.dispatchEvent(
        new CustomEvent("roadtoggle", { detail: { key: road.key } }),
      ),
    );
  });

  routes.forEach((route, index) => {
    L.polyline(
      route.path.map((id) => [stations[id].lat, stations[id].lng]),
      {
        color: index === 0 ? "#28b463" : "#e67e22",
        weight: index === 0 ? 6 : 4,
        opacity: 0.9,
      },
    ).addTo(routeLayer);
  });

  const onRoute = new Set(routes.flatMap((route) => route.path));
  const settled = new Set(walk?.settled || []);
  const frontier = new Set(walk?.frontier || []);

  Object.entries(stations).forEach(([id, station]) => {
    let stroke = "#1b4f72";
    let fill = "#ffffff";
    let radius = 8;
    if (id === state.start) {
      stroke = "#1b4f72";
      fill = "#1b4f72";
    } else if (id === state.end) {
      stroke = "#28b463";
      fill = "#28b463";
    } else if (walk?.current === id) {
      stroke = "#b7950b";
      fill = "#f9e79f";
      radius = 11;
    } else if (settled.has(id)) {
      stroke = "#2e86c1";
      fill = "#d6eaf8";
    } else if (frontier.has(id)) {
      stroke = "#e67e22";
      fill = "#fdebd0";
    } else if (onRoute.has(id)) {
      stroke = "#28b463";
      fill = "#d5f5e3";
    }

    const marker = L.circleMarker([station.lat, station.lng], {
      radius,
      color: stroke,
      fillColor: fill,
      fillOpacity: 0.95,
      weight: 2.5,
    }).addTo(stationLayer);
    marker.bindTooltip(`${id} - ${station.name}`, { direction: "top" });
    marker.on("click", () =>
      document.dispatchEvent(
        new CustomEvent("stationpick", { detail: { id } }),
      ),
    );
  });
}

function fitRouteToView() {
  if (!map) return;
  const bounds = L.latLngBounds([]);

  // Add current route to bounds
  if (routeOptions.length > 0) {
    routeOptions[selectedRoute].path.forEach((id) => {
      bounds.extend([stations[id].lat, stations[id].lng]);
    });
  } else {
    // If no route, fit all stations
    Object.values(stations).forEach((s) => bounds.extend([s.lat, s.lng]));
  }

  if (bounds.isValid()) {
    map.fitBounds(bounds, { padding: [50, 50] });
  }
}

// Auto-fit when a new route is drawn
const originalDrawMap = drawMap;
drawMap = function (state) {
  originalDrawMap(state);
  if (state.routes && state.routes.length > 0) {
    setTimeout(fitRouteToView, 100); // Small delay to ensure polylines are rendered
  }
};

document
  .getElementById("fitRouteBtn")
  .addEventListener("click", fitRouteToView);