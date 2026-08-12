const R_MIN = 132;
const R_MAX = 640;
const LANE_SPREAD = 0.22;
const MIN_GAP = 36;

function parseDate(iso) {
  return Date.parse(`${iso}T00:00:00Z`);
}

const T0 = parseDate(TIME_RANGE.start);
const T1 = parseDate(TIME_RANGE.end);

function dateToRadius(iso) {
  const t = parseDate(iso);
  const u = Math.min(1, Math.max(0, (t - T0) / (T1 - T0)));
  const eased = Math.pow(u, 1.16);
  return R_MIN + eased * (R_MAX - R_MIN);
}

function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function buildLayout() {
  const grouped = new Map();
  for (const star of STARS) {
    if (!grouped.has(star.branch)) grouped.set(star.branch, []);
    grouped.get(star.branch).push(star);
  }

  const nodes = [];
  for (const [branchId, members] of grouped) {
    members.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    const branch = BRANCHES[branchId];
    let prevR = 0;
    members.forEach((star, i) => {
      if (star.branch === "origin") {
        nodes.push({
          ...star,
          x: 0,
          y: 0,
          r: 0,
          angle: 0,
          short: "DeepSeek",
          labelSide: 1,
          color: branch.color,
        });
        return;
      }
      const lane = star.lane ?? 0;
      const n = Math.max(1, members.length - 1);
      const spiral = ((i / n) - 0.12) * 0.42 * (hash01(branchId) > 0.5 ? 1 : -1);
      const jitter = (hash01(star.id) - 0.5) * 0.03;
      const angle = branch.angle + lane * LANE_SPREAD + spiral + jitter;
      let r = dateToRadius(star.date) + (hash01(`${star.id}:r`) - 0.5) * 8;
      r = Math.max(r, prevR + MIN_GAP);
      prevR = r;
      const short = star.short || star.name.replace(/^DeepSeek-/, "");
      nodes.push({
        ...star,
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        r,
        angle,
        color: branch.color,
        short,
        labelSide: lane !== 0 ? Math.sign(lane) : i % 2 === 0 ? 1 : -1,
      });
    });
  }

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const edges = LINKS.map(([a, b], i) => {
    const source = byId[a];
    const target = byId[b];
    const sameBranch = source.branch === target.branch;
    return {
      id: `e-${i}`,
      a,
      b,
      source,
      target,
      sameBranch,
      color: sameBranch ? source.color : "#ffffff",
    };
  });

  const rings = YEAR_MARKS.map((iso) => ({
    iso,
    year: iso.slice(0, 4),
    r: dateToRadius(iso),
  }));

  return { nodes, edges, byId, rings, bounds: boundsOf(nodes) };
}

function nodeRadius(star) {
  if (star.branch === "origin") return 13;
  if (star.weight >= 5) return 8.4;
  if (star.weight >= 4) return 6.6;
  if (star.weight >= 3) return 5.2;
  return 4;
}

function scaledRadius(star, scale) {
  const boost = Math.min(2.5, Math.max(1, 1 / Math.max(0.2, scale)));
  return nodeRadius(star) * boost;
}

function neighborsOf(id, edges) {
  const set = new Set();
  for (const e of edges) {
    if (e.a === id) set.add(e.b);
    if (e.b === id) set.add(e.a);
  }
  return set;
}

function curvePath(x1, y1, x2, y2, bend = 0.09) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ox = (-dy / len) * len * bend;
  const oy = (dx / len) * len * bend;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} Q ${(mx + ox).toFixed(2)} ${(my + oy).toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function boundsOf(nodes, pad = 120) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
  }
  return {
    minX: minX - pad,
    minY: minY - pad,
    maxX: maxX + pad,
    maxY: maxY + pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };
}
