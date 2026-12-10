#!/usr/bin/env node
// scripts/refresh-osm.mjs — re-fetch Malawi fuel stations, diff against existing
// Usage: node scripts/refresh-osm.mjs
// Respect the Overpass usage policy: don't run this more than a few times a day.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const OVERPASS = "https://overpass-api.de/api/interpreter";
const TARGET = "data/osm-stations.json";
const MOVE_THRESHOLD_KM = 0.2;

const query = `
  [out:json][timeout:180];
  area["ISO3166-1"="MW"]->.a;
  node["amenity"="fuel"](area.a);
  out body center;
`;

console.log("Querying Overpass…");
const res = await fetch(OVERPASS, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: "data=" + encodeURIComponent(query),
});
if (!res.ok) {
  console.error("Overpass error:", res.status, await res.text());
  process.exit(1);
}
const { elements } = await res.json();
console.log(`Received ${elements.length} nodes.`);

const fresh = [];
for (const el of elements) {
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (lat == null || lng == null) continue;
  const name = el.tags?.name || el.tags?.brand || "Unnamed fuel station";
  fresh.push({
    id: `OSM${el.id}`,
    name,
    brand: el.tags?.brand || "",
    road: el.tags?.["addr:street"] || "",
    lat,
    lng,
  });
}

// Dedupe within 60 m — OSM sometimes has nearby duplicates
const kept = [];
for (const s of fresh) {
  if (kept.some((k) => haversine(k, s) < 0.06)) continue;
  kept.push(s);
}
console.log(`After dedupe: ${kept.length} unique stations.`);

// Load previous
let prev = [];
if (existsSync(TARGET)) {
  prev = JSON.parse(await readFile(TARGET, "utf8"));
}

const prevIds = new Set(prev.map((s) => s.id));
const freshIds = new Set(kept.map((s) => s.id));
const added = kept.filter((s) => !prevIds.has(s.id));
const removed = prev.filter((s) => !freshIds.has(s.id));
const moved = [];
for (const s of kept) {
  const before = prev.find((p) => p.id === s.id);
  if (!before) continue;
  const km = haversine(before, s);
  if (km > MOVE_THRESHOLD_KM) moved.push({ id: s.id, name: s.name, km });
}

// Write
await mkdir(path.dirname(TARGET), { recursive: true });
await writeFile(TARGET, JSON.stringify(kept, null, 2) + "\n");
console.log(`\nWrote ${kept.length} stations to ${TARGET}`);

// Report
console.log("\n=== Diff ===");
console.log(`+ ${added.length} added`);
console.log(`- ${removed.length} removed`);
console.log(`~ ${moved.length} moved > ${MOVE_THRESHOLD_KM} km`);
if (added.length)
  console.log(
    "\nAdded (first 10):",
    added.slice(0, 10).map((s) => s.name),
  );
if (removed.length)
  console.log(
    "\nRemoved (first 10):",
    removed.slice(0, 10).map((s) => s.name),
  );
if (moved.length) console.log("\nMoved:", moved.slice(0, 10));

function haversine(a, b) {
  const r = (x) => (x * Math.PI) / 180,
    R = 6371;
  const dLat = r(b.lat - a.lat),
    dLng = r(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
