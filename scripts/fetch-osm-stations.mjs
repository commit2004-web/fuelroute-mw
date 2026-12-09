// Node 18+ (global fetch). Respect Overpass usage policy — run sparingly.
const OVERPASS = "https://overpass-api.de/api/interpreter";
const query = `
  [out:json][timeout:180];
  area["ISO3166-1"="MW"]->.a;
  node["amenity"="fuel"](area.a);
  out body center;
`;

const res = await fetch(OVERPASS, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: "data=" + encodeURIComponent(query)
});
if (!res.ok) {
  console.error(await res.text());
  process.exit(1);
}
const { elements } = await res.json();

const kept = [];
for (const element of elements) {
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (lat == null || lng == null) continue;
  const name = element.tags?.name || element.tags?.brand || "Unnamed fuel station";
  if (kept.some(station => haversine(station.lat, station.lng, lat, lng) < 0.06)) continue;
  kept.push({
    id: `OSM${element.id}`,
    name,
    brand: element.tags?.brand || "",
    lat,
    lng,
    road: element.tags?.["addr:street"] || ""
  });
}
console.error(`Fetched ${elements.length}, kept ${kept.length} unique stations.`);
console.log(JSON.stringify(kept, null, 2));

function haversine(a, b, c, d) {
  const radians = value => value * Math.PI / 180;
  const earthRadius = 6371;
  const dLat = radians(c - a);
  const dLng = radians(d - b);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a)) * Math.cos(radians(c)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}
