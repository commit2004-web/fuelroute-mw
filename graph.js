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
        const child = right < this.items.length && this.items[right].priority < this.items[left].priority ? right : left;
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

function edgeWeight(road, metric) {
  return road[metric];
}

function dijkstra(start, end, metric, closedRoads = new Set(), bannedNodes = new Set(), bannedRoads = new Set(), captureSteps = false) {
  if (!stations[start] || !stations[end] || bannedNodes.has(start) || bannedNodes.has(end)) return null;

  const distances = Object.fromEntries(Object.keys(stations).map(id => [id, Infinity]));
  const previous = Object.fromEntries(Object.keys(stations).map(id => [id, null]));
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
    for (const road of roads) {
      let neighbor = null;
      if (road.from === current) neighbor = road.to;
      else if (road.to === current) neighbor = road.from;
      if (!neighbor || settled.has(neighbor) || bannedNodes.has(neighbor) ||
          closedRoads.has(road.key) || bannedRoads.has(road.key)) continue;

      const candidate = distances[current] + edgeWeight(road, metric);
      if (candidate < distances[neighbor]) {
        distances[neighbor] = candidate;
        previous[neighbor] = current;
        heap.push({ node: neighbor, priority: candidate });
        relaxing.push(neighbor);
      }
    }

    settled.add(current);
    if (captureSteps) {
      steps.push({
        current,
        settled: [...settled],
        frontier: [...new Set(heap.items.map(item => item.node))].filter(id => !settled.has(id)),
        relaxing,
        distances: { ...distances },
        previous: { ...previous }
      });
    }
    if (current === end) break;
  }

  if (!Number.isFinite(distances[end])) return captureSteps ? { steps, result: null } : null;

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
    min: pathTime(path)
  };
  return captureSteps ? { steps, result } : result;
}

function pathDistance(path) {
  return path.slice(1).reduce((sum, node, index) => {
    const road = roads.find(item => item.key === roadKey(path[index], node));
    return sum + (road ? road.km : 0);
  }, 0);
}

function pathTime(path) {
  return path.slice(1).reduce((sum, node, index) => {
    const road = roads.find(item => item.key === roadKey(path[index], node));
    return sum + (road ? road.min : 0);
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
        if (route.path.length > i && rootPath.every((node, index) => route.path[index] === node)) {
          bannedRoads.add(roadKey(route.path[i], route.path[i + 1]));
        }
      }

      const bannedNodes = new Set(rootPath.slice(0, -1));
      const spurPath = dijkstra(rootPath[rootPath.length - 1], end, metric, closedRoads, bannedNodes, bannedRoads);
      if (!spurPath) continue;

      const combined = rootPath.slice(0, -1).concat(spurPath.path);
      const signature = combined.join(">");
      if (banned.has(signature) || accepted.some(route => route.path.join(">") === signature)) continue;
      const candidate = {
        path: combined,
        distance: metric === "km" ? pathDistance(combined) : pathTime(combined),
        km: pathDistance(combined),
        min: pathTime(combined)
      };
      candidates.set(signature, candidate);
      banned.add(signature);
    }

    if (!candidates.size) break;
    const best = [...candidates.values()].sort((a, b) => a[metric] - b[metric] || a.path.join(">").localeCompare(b.path.join(">")))[0];
    candidates.delete(best.path.join(">"));
    accepted.push(best);
  }
  return accepted;
}

function drawGraph(state = {}) {
  const svg = document.getElementById("graph");
  const metric = state.metric || "km";
  const routePaths = state.routes || [];
  const closedRoads = state.closedRoads || new Set();
  const walkthrough = state.walkthrough || null;
  const routeEdges = new Set();
  const altEdges = new Set();
  routePaths.forEach((route, index) => {
    route.path.slice(1).forEach((node, i) => {
      const key = roadKey(route.path[i], node);
      (index === 0 ? routeEdges : altEdges).add(key);
    });
  });

  svg.replaceChildren();
  svg.setAttribute("viewBox", "0 0 800 470");
  const edgeLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  const nodeLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");

  roads.forEach(road => {
    const a = stations[road.from];
    const b = stations[road.to];
    const group = document.createElementNS(svg.namespaceURI, "g");
    const classes = ["edge"];
    if (closedRoads.has(road.key)) classes.push("blocked");
    else if (routeEdges.has(road.key)) classes.push("on-route");
    else if (altEdges.has(road.key)) classes.push("alt-route");
    if (walkthrough && walkthrough.relaxingRoad === road.key) classes.push("relaxing");
    group.setAttribute("class", classes.join(" "));
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", `${road.from} to ${road.to}, ${road.km} km, ${closedRoads.has(road.key) ? "closed" : "open"}. Click to toggle closure.`);
    group.dataset.roadKey = road.key;

    const hit = document.createElementNS(svg.namespaceURI, "line");
    hit.setAttribute("class", "hit");
    hit.setAttribute("x1", a.x);
    hit.setAttribute("y1", a.y);
    hit.setAttribute("x2", b.x);
    hit.setAttribute("y2", b.y);
    const line = document.createElementNS(svg.namespaceURI, "line");
    line.setAttribute("class", "line");
    line.setAttribute("x1", a.x);
    line.setAttribute("y1", a.y);
    line.setAttribute("x2", b.x);
    line.setAttribute("y2", b.y);
    const label = document.createElementNS(svg.namespaceURI, "text");
    label.setAttribute("class", "wlabel");
    label.setAttribute("x", (a.x + b.x) / 2);
    label.setAttribute("y", (a.y + b.y) / 2 - 5);
    label.textContent = metric === "km" ? road.km.toFixed(1) : road.min.toFixed(1);
    group.append(hit, line, label);
    group.addEventListener("click", () => svg.dispatchEvent(new CustomEvent("roadtoggle", { detail: { key: road.key } })));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        group.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }
    });
    edgeLayer.appendChild(group);
  });

  Object.entries(stations).forEach(([id, station]) => {
    const group = document.createElementNS(svg.namespaceURI, "g");
    const classes = ["node"];
    if (routePaths.some(route => route.path.includes(id))) classes.push("on-route");
    if (walkthrough && walkthrough.frontier.includes(id)) classes.push("frontier");
    if (walkthrough && walkthrough.settled.includes(id)) classes.push("visited");
    if (walkthrough && walkthrough.current === id) classes.push("current");
    if (state.start === id) classes.push("start");
    if (state.end === id) classes.push("end");
    group.setAttribute("class", classes.join(" "));
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", `${id}: ${station.name}. Click to select as start or destination.`);
    group.dataset.station = id;
    const circle = document.createElementNS(svg.namespaceURI, "circle");
    circle.setAttribute("cx", station.x);
    circle.setAttribute("cy", station.y);
    circle.setAttribute("r", "16");
    const text = document.createElementNS(svg.namespaceURI, "text");
    text.setAttribute("x", station.x);
    text.setAttribute("y", station.y);
    text.textContent = id;
    group.append(circle, text);
    group.addEventListener("click", () => svg.dispatchEvent(new CustomEvent("stationpick", { detail: { id } })));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        group.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }
    });
    nodeLayer.appendChild(group);
  });

  svg.append(edgeLayer, nodeLayer);
}
