export const NAV_CELL_SIZE = 1.5; // 公尺

// 導航：把校園切成格子，建築佔據的格子不可通行，用 A* 找路。純函式，可在 Node 測試。
import { bbox, pointInPolygon } from './geometry.js';

/**
 * 建立可通行格子
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}} bounds 世界範圍（公尺）
 * @param {number} cellSize 格子邊長（公尺）
 * @param {Array<[number,number][]>} obstacles 障礙多邊形
 * @param {{line:[number,number][], r?:number}[]} [lines] 擋路的折線（圍牆、欄杆）：經過的格子都不可通行
 */
export function createGrid(bounds, cellSize, obstacles, lines = []) {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / cellSize);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / cellSize);
  const blocked = new Uint8Array(cols * rows);
  const grid = { bounds, cellSize, cols, rows, blocked };

  for (const poly of obstacles) {
    const box = bbox(poly);
    const c0 = Math.max(0, Math.floor((box.minX - bounds.minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.floor((box.maxX - bounds.minX) / cellSize));
    const r0 = Math.max(0, Math.floor((box.minZ - bounds.minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.floor((box.maxZ - bounds.minZ) / cellSize));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (pointInPolygon(cellCenter(grid, c, r), poly)) blocked[r * cols + c] = 1;
      }
    }
  }
  for (const { line } of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const [x1, z1] = line[i];
      const [x2, z2] = line[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (cellSize / 4)));
      for (let k = 0; k <= n; k++) {
        const cell = worldToCell(grid, [x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n]);
        if (cell) blocked[cell[1] * cols + cell[0]] = 1;
      }
    }
  }
  return grid;
}

export function cellCenter(grid, c, r) {
  return [grid.bounds.minX + (c + 0.5) * grid.cellSize, grid.bounds.minZ + (r + 0.5) * grid.cellSize];
}

/** 世界座標 → 格子；超出範圍回傳 null */
export function worldToCell(grid, [x, z]) {
  const c = Math.floor((x - grid.bounds.minX) / grid.cellSize);
  const r = Math.floor((z - grid.bounds.minZ) / grid.cellSize);
  if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return null;
  return [c, r];
}

export function isWalkableCell(grid, c, r) {
  return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.blocked[r * grid.cols + c] === 0;
}

/** 世界座標是否可站立（範圍外視為不可） */
export function isWalkable(grid, p) {
  const cell = worldToCell(grid, p);
  return cell !== null && isWalkableCell(grid, cell[0], cell[1]);
}

/** 由內向外找最近的可通行格子（BFS），找不到回傳 null */
export function nearestWalkableCell(grid, [c, r], maxRadius = 60) {
  if (isWalkableCell(grid, c, r)) return [c, r];
  for (let rad = 1; rad <= maxRadius; rad++) {
    let best = null;
    let bestD = Infinity;
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        if (!isWalkableCell(grid, c + dc, r + dr)) continue;
        const d = dc * dc + dr * dr;
        if (d < bestD) {
          bestD = d;
          best = [c + dc, r + dr];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(node, f) {
    const a = this.items;
    a.push({ node, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top.node;
  }
}

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/**
 * A* 找路（8 方向，斜走不能切過建築角落）
 * 起點或終點在建築內時，會先移到最近的可通行格子。
 * @returns {[number,number][] | null} 世界座標路徑（已簡化），找不到回傳 null
 */
export function findPath(grid, startWorld, goalWorld) {
  const s0 = worldToCell(grid, startWorld);
  const g0 = worldToCell(grid, goalWorld);
  if (!s0 || !g0) return null;
  const s = nearestWalkableCell(grid, s0);
  const g = nearestWalkableCell(grid, g0);
  if (!s || !g) return null;

  const { cols } = grid;
  const idx = (c, r) => r * cols + c;
  const startI = idx(s[0], s[1]);
  const goalI = idx(g[0], g[1]);
  const gScore = new Float64Array(grid.cols * grid.rows).fill(Infinity);
  const came = new Int32Array(grid.cols * grid.rows).fill(-1);
  const closed = new Uint8Array(grid.cols * grid.rows);
  const h = (c, r) => {
    const dx = Math.abs(c - g[0]);
    const dz = Math.abs(r - g[1]);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  const open = new MinHeap();
  gScore[startI] = 0;
  open.push(startI, h(s[0], s[1]));

  while (open.size) {
    const cur = open.pop();
    if (closed[cur]) continue;
    if (cur === goalI) return simplifyPath(reconstruct(grid, came, cur));
    closed[cur] = 1;
    const c = cur % cols;
    const r = (cur - c) / cols;
    for (const [dc, dr, cost] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (!isWalkableCell(grid, nc, nr)) continue;
      if (dc && dr && (!isWalkableCell(grid, c + dc, r) || !isWalkableCell(grid, c, r + dr))) continue;
      const ni = idx(nc, nr);
      if (closed[ni]) continue;
      const tentative = gScore[cur] + cost;
      if (tentative < gScore[ni]) {
        gScore[ni] = tentative;
        came[ni] = cur;
        open.push(ni, tentative + h(nc, nr));
      }
    }
  }
  return null;
}

/**
 * 走到「任一符合條件的格子」的最短路（Dijkstra）。
 * 用在導航到建築：終點是建築外牆附近、而且從起點走得到的格子，
 * 避免終點落在被其他建築包住的封閉空間。
 * @param {(center:[number,number]) => boolean} isGoal
 */
export function findPathTo(grid, startWorld, isGoal) {
  const s0 = worldToCell(grid, startWorld);
  if (!s0) return null;
  const s = nearestWalkableCell(grid, s0);
  if (!s) return null;
  const { cols } = grid;
  const n = grid.cols * grid.rows;
  const dist = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const startI = s[1] * cols + s[0];
  const open = new MinHeap();
  dist[startI] = 0;
  open.push(startI, 0);
  while (open.size) {
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const c = cur % cols;
    const r = (cur - c) / cols;
    if (isGoal(cellCenter(grid, c, r))) return simplifyPath(reconstruct(grid, came, cur));
    for (const [dc, dr, cost] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (!isWalkableCell(grid, nc, nr)) continue;
      if (dc && dr && (!isWalkableCell(grid, c + dc, r) || !isWalkableCell(grid, c, r + dr))) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const d = dist[cur] + cost;
      if (d < dist[ni]) {
        dist[ni] = d;
        came[ni] = cur;
        open.push(ni, d);
      }
    }
  }
  return null;
}

function reconstruct(grid, came, end) {
  const cells = [];
  for (let i = end; i !== -1; i = came[i]) {
    const c = i % grid.cols;
    cells.push(cellCenter(grid, c, (i - c) / grid.cols));
  }
  return cells.reverse();
}

/** 移除共線的中間點 */
export function simplifyPath(points) {
  if (points.length <= 2) return points.slice();
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = out.at(-1);
    const b = points[i];
    const c = points[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 1e-9) out.push(b);
  }
  out.push(points.at(-1));
  return out;
}

export function pathLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return len;
}

/** 從起點出發走得到的所有格子（BFS，4 方向） */
export function reachableMask(grid, startWorld) {
  const mask = new Uint8Array(grid.cols * grid.rows);
  const s0 = worldToCell(grid, startWorld);
  const s = s0 && nearestWalkableCell(grid, s0);
  if (!s) return mask;
  const queue = new Int32Array(grid.cols * grid.rows);
  let head = 0;
  let tail = 0;
  const start = s[1] * grid.cols + s[0];
  mask[start] = 1;
  queue[tail++] = start;
  while (head < tail) {
    const i = queue[head++];
    const c = i % grid.cols;
    const r = (i - c) / grid.cols;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (!isWalkableCell(grid, nc, nr)) continue;
      const ni = nr * grid.cols + nc;
      if (mask[ni]) continue;
      mask[ni] = 1;
      queue[tail++] = ni;
    }
  }
  return mask;
}

/** 從目前位置沿路線剩下幾公尺 */
export function remainingLength(pos, route) {
  if (!route?.length) return 0;
  let d = Math.hypot(route[0][0] - pos[0], route[0][1] - pos[1]);
  for (let i = 1; i < route.length; i++) d += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  return d;
}

/** 路線提示文字：剩幾公尺、步行約幾分鐘（一般人走路約每秒 1.3 公尺） */
export function routeHint(meters) {
  const m = Math.max(0, Math.round(meters / 5) * 5);
  const min = Math.max(1, Math.round(meters / 1.3 / 60));
  return m < 10 ? '快到了' : `剩 ${m} 公尺・步行約 ${min} 分鐘`;
}
