// NOTE: `adjacency` only contains edges between the curated 20 stations.
// OSM stations loaded by stations.js are proximity-only until Stage 4
// precomputes real road edges (via OSRM). app.js guards against routing to them.
class MinHeap {
  constructor() {
    this.items = [];
  }

  push(item) {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= item.priority) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }

  pop() {
    if (!this.items.length) return null;
    const first = this.items[0];
    const last = this.items.pop();
    if (this.items.length) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        if (left >= this.items.length) break;
        const child =
          right < this.items.length &&
          this.items[right].priority < this.items[left].priority
            ? right
            : left;
        if (this.items[child].priority >= last.priority) break;
        this.items[index] = this.items[child];
        index = child;
      }
      this.items[index] = last;
    }
    return first;
  }

  get size() {
    return this.items.length;
  }
}

function roadKey(a, b) {
  return [a, b].sort().join("|");
}

const roadByKey = new Map(roads.map((road) => [road.key, road]));
const adjacency = new Map(Object.keys(stations).map((id) => [id, []]));
for (const road of roads) {
  adjacency.get(road.from).push({ to: road.to, road });
  adjacency.get(road.to).push({ to: road.from, road });
}

function edgeWeight(road, metric) {
  return road[metric];
}

function dijkstra(
  start,
  end,
  metric,
  closedRoads = new Set(),
  bannedNodes = new Set(),
  bannedRoads = new Set(),
  captureSteps = false,
) {
  if (
    !stations[start] ||
    !stations[end] ||
    bannedNodes.has(start) ||
    bannedNodes.has(end)
  )
    return null;

  const distances = Object.fromEntries(
    Object.keys(stations).map((id) => [id, Infinity]),
  );
  const previous = Object.fromEntries(
    Object.keys(stations).map((id) => [id, null]),
  );
  const settled = new Set();
  const heap = new MinHeap();
  const steps = [];
  distances[start] = 0;
  heap.push({ node: start, priority: 0 });

  while (heap.size) {
    const entry = heap.pop();
    const current = entry.node;
    if (settled.has(current) || entry.priority !== distances[current]) continue;

    const relaxing = [];
    for (const { to, road } of adjacency.get(current)) {
      if (
        settled.has(to) ||
        bannedNodes.has(to) ||
        closedRoads.has(road.key) ||
        bannedRoads.has(road.key)
      )
        continue;
      const candidate = distances[current] + edgeWeight(road, metric);
      if (candidate < distances[to]) {
        distances[to] = candidate;
        previous[to] = current;
        heap.push({ node: to, priority: candidate });
        relaxing.push(to);
      }
    }

    settled.add(current);
    if (captureSteps) {
      steps.push({
        current,
        settled: [...settled],
        frontier: [...new Set(heap.items.map((item) => item.node))].filter(
          (id) => !settled.has(id),
        ),
        relaxing,
        distances: { ...distances },
        previous: { ...previous },
      });
    }
    if (current === end) break;
  }

  if (!Number.isFinite(distances[end]))
    return captureSteps ? { steps, result: null } : null;

  const path = [];
  for (let node = end; node !== null; node = previous[node]) {
    path.unshift(node);
    if (node === start) break;
  }
  if (path[0] !== start) return captureSteps ? { steps, result: null } : null;

  const result = {
    path,
    distance: distances[end],
    km: pathDistance(path),
    min: pathTime(path),
  };
  return captureSteps ? { steps, result } : result;
}

function pathDistance(path) {
  return path.slice(1).reduce((sum, node, index) => {
    return sum + (roadByKey.get(roadKey(path[index], node))?.km ?? 0);
  }, 0);
}

function pathTime(path) {
  return path.slice(1).reduce((sum, node, index) => {
    return sum + (roadByKey.get(roadKey(path[index], node))?.min ?? 0);
  }, 0);
}

function kShortestPaths(start, end, metric, closedRoads, limit = 3) {
  const first = dijkstra(start, end, metric, closedRoads);
  if (!first || limit <= 1) return first ? [first] : [];

  const accepted = [first];
  const candidates = new Map();
  const banned = new Set();

  while (accepted.length < limit) {
    const previousPath = accepted[accepted.length - 1].path;
    for (let i = 0; i < previousPath.length - 1; i++) {
      const rootPath = previousPath.slice(0, i + 1);
      const bannedRoads = new Set();
      for (const route of accepted) {
        if (
          route.path.length > i &&
          rootPath.every((node, index) => route.path[index] === node)
        ) {
          bannedRoads.add(roadKey(route.path[i], route.path[i + 1]));
        }
      }

      const bannedNodes = new Set(rootPath.slice(0, -1));
      const spurPath = dijkstra(
        rootPath[rootPath.length - 1],
        end,
        metric,
        closedRoads,
        bannedNodes,
        bannedRoads,
      );
      if (!spurPath) continue;

      const combined = rootPath.slice(0, -1).concat(spurPath.path);
      const signature = combined.join(">");
      if (
        banned.has(signature) ||
        accepted.some((route) => route.path.join(">") === signature)
      )
        continue;
      const candidate = {
        path: combined,
        distance: metric === "km" ? pathDistance(combined) : pathTime(combined),
        km: pathDistance(combined),
        min: pathTime(combined),
      };
      candidates.set(signature, candidate);
      banned.add(signature);
    }

    if (!candidates.size) break;
    const best = [...candidates.values()].sort(
      (a, b) =>
        a[metric] - b[metric] ||
        a.path.join(">").localeCompare(b.path.join(">")),
    )[0];
    candidates.delete(best.path.join(">"));
    accepted.push(best);
  }
  return accepted;
}
