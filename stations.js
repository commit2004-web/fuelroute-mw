// stations.js — spatial index + merged station loader + search
// Load order: data.js → graph.js → stations.js → map.js → combobox.js → nearest.js → app.js

const EARTH_R = 6371; // km

function haversine(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1),
    dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(a));
}

class GridIndex {
  constructor(cellSize = 0.05) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.count = 0;
  }
  _key(lat, lng) {
    return `${Math.floor(lat / this.cellSize)},${Math.floor(lng / this.cellSize)}`;
  }
  add(id, lat, lng) {
    const key = this._key(lat, lng);
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push({ id, lat, lng });
    this.count++;
  }
  _ring(lat, lng, r) {
    const latIdx = Math.floor(lat / this.cellSize);
    const lngIdx = Math.floor(lng / this.cellSize);
    const out = [];
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++) {
        const list = this.cells.get(`${latIdx + di},${lngIdx + dj}`);
        if (list) for (const c of list) out.push(c);
      }
    return out;
  }
  hasWithin(lat, lng, km) {
    const r = Math.ceil(km / (this.cellSize * 111)) + 1;
    return this._ring(lat, lng, r).some(
      (c) => haversine(lat, lng, c.lat, c.lng) <= km,
    );
  }
  nearest(lat, lng, k = 5) {
    const cellKm = this.cellSize * 111;
    let r = 1;
    let scored = [];
    while (r < 128) {
      scored = this._ring(lat, lng, r)
        .map((c) => ({ id: c.id, km: haversine(lat, lng, c.lat, c.lng) }))
        .sort((a, b) => a.km - b.km);
      if (scored.length >= k && scored[k - 1].km <= (r - 1) * cellKm) break;
      r *= 2;
    }
    return scored.slice(0, k);
  }
}

let gridIndex = null;

function rebuildStationIndex() {
  gridIndex = new GridIndex(0.05);
  for (const [id, s] of Object.entries(stations)) {
    gridIndex.add(id, s.lat, s.lng);
  }
  console.info(
    `Station index: ${gridIndex.count} stations across ${gridIndex.cells.size} cells`,
  );
}

async function loadStations() {
  try {
    const res = await fetch("data/osm-stations.json", { cache: "no-cache" });
    if (!res.ok) {
      console.info("No data/osm-stations.json — using curated stations only.");
      rebuildStationIndex();
      return { added: 0, skipped: 0 };
    }
    const osm = await res.json();
    if (!Array.isArray(osm)) {
      console.warn("data/osm-stations.json is not an array — skipping.");
      rebuildStationIndex();
      return { added: 0, skipped: 0 };
    }
    if (!gridIndex) rebuildStationIndex();

    let added = 0,
      skipped = 0,
      bad = 0;
    for (const s of osm) {
      if (!s.id || !s.name || s.lat == null || s.lng == null) {
        bad++;
        continue;
      }
      if (s.id in stations) {
        skipped++;
        continue;
      }
      if (gridIndex.hasWithin(s.lat, s.lng, 0.1)) {
        skipped++;
        continue;
      }
      stations[s.id] = {
        name: s.name,
        brand: s.brand || "",
        road: s.road || "",
        lat: s.lat,
        lng: s.lng,
      };
      gridIndex.add(s.id, s.lat, s.lng);
      added++;
    }
    console.info(
      `OSM merge: +${added} added, ${skipped} skipped (near curated or duplicate), ${bad} invalid.`,
    );
    return { added, skipped, bad };
  } catch (e) {
    console.warn("Failed to load OSM stations:", e.message);
    rebuildStationIndex();
    return { added: 0, skipped: 0 };
  }
}

function nearestStations(lat, lng, limit = 5) {
  if (!gridIndex) rebuildStationIndex();
  return gridIndex.nearest(lat, lng, limit).map(({ id, km }) => ({
    id,
    station: stations[id],
    km,
  }));
}

function searchStations(query, limit = 8) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results = [];
  for (const [id, s] of Object.entries(stations)) {
    const name = (s.name || "").toLowerCase();
    const brand = (s.brand || "").toLowerCase();
    const road = (s.road || "").toLowerCase();
    if (
      !(
        id.toLowerCase().includes(q) ||
        name.includes(q) ||
        brand.includes(q) ||
        road.includes(q)
      )
    )
      continue;

    let score = 50;
    if (id.toLowerCase() === q) score = 1000;
    else if (id.toLowerCase().startsWith(q)) score = 800;
    else if (name.startsWith(q)) score = 600;
    else if (name.includes(q)) score = 400;
    else if (brand.includes(q)) score = 200;
    results.push({ id, station: s, score });
  }
  results.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return results.slice(0, limit);
}
