// 角色碰撞：所有障礙物都表示成「膠囊」——一條線段加上半徑（平面上，x/z 座標，公尺）。
//   建築外牆：多邊形每條邊，半徑 0
//   圍牆、欄杆：折線每一段，半徑＝牆厚一半
//   樹幹、燈桿、號誌桿：起點＝終點的膠囊（就是圓）
//   汽車、機車：沿車頭方向的線段＋車寬一半
// 角色是圓。移動時切成小步，每步把角色從重疊的膠囊推出去（只推垂直方向，所以會沿著牆滑動），
// 一步不超過半徑的一半，再薄的牆也穿不過去。純函式，不依賴 Three.js。
import { pointInPolygon, closestPointOnSegment } from './geometry.js';

/** @typedef {{ax:number, az:number, bx:number, bz:number, r:number}} Capsule */

export const capsule = (a, b, r = 0) => ({ ax: a[0], az: a[1], bx: b[0], bz: b[1], r });
export const post = (p, r) => capsule(p, p, r);

/** 中心在 c、沿 heading（three.js rotation.y）方向長 len、寬 width 的物體（車、長椅） */
export function boxCapsule([cx, cz], heading, len, width) {
  const half = Math.max(0, len / 2 - width / 2);
  const fx = Math.sin(heading) * half;
  const fz = Math.cos(heading) * half;
  return capsule([cx - fx, cz - fz], [cx + fx, cz + fz], width / 2);
}

/**
 * 建立靜態碰撞世界（含空間格子索引，查詢只看附近的障礙物）
 * @param {{polygons?: [number,number][][], lines?: {line:[number,number][], r:number}[], capsules?: Capsule[]}} src
 * @param {number} cellSize 索引格子大小（公尺）
 */
export function createColliders({ polygons = [], lines = [], capsules = [] } = {}, cellSize = 8) {
  const items = [...capsules];
  for (const poly of polygons) {
    // 外牆記下「往外」的法向量：角色中心不小心跨進牆線時，一律往建築外推
    const ccw = signedArea(poly) > 0 ? 1 : -1;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-9) continue;
      items.push({ ...capsule(a, b, 0), nx: (ccw * (b[1] - a[1])) / len, nz: (-ccw * (b[0] - a[0])) / len });
    }
  }
  for (const { line, r } of lines) {
    for (let i = 0; i < line.length - 1; i++) items.push(capsule(line[i], line[i + 1], r));
  }
  const cells = new Map();
  const key = (c, r) => `${c},${r}`;
  items.forEach((it, idx) => {
    const c0 = Math.floor((Math.min(it.ax, it.bx) - it.r) / cellSize);
    const c1 = Math.floor((Math.max(it.ax, it.bx) + it.r) / cellSize);
    const r0 = Math.floor((Math.min(it.az, it.bz) - it.r) / cellSize);
    const r1 = Math.floor((Math.max(it.az, it.bz) + it.r) / cellSize);
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const k = key(c, r);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(idx);
      }
    }
  });
  // 多邊形也建索引，用來判斷「中心已經在建築裡」
  const polyCells = new Map();
  polygons.forEach((poly, idx) => {
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    for (let c = Math.floor(Math.min(...xs) / cellSize); c <= Math.floor(Math.max(...xs) / cellSize); c++) {
      for (let r = Math.floor(Math.min(...zs) / cellSize); r <= Math.floor(Math.max(...zs) / cellSize); r++) {
        const k = key(c, r);
        if (!polyCells.has(k)) polyCells.set(k, []);
        polyCells.get(k).push(idx);
      }
    }
  });
  return { items, cells, cellSize, polygons, polyCells, count: items.length };
}

/** 半徑 radius 內可能碰到的靜態膠囊 */
export function nearby(world, [x, z], radius) {
  const { cellSize, cells, items } = world;
  const out = new Set();
  for (let c = Math.floor((x - radius) / cellSize); c <= Math.floor((x + radius) / cellSize); c++) {
    for (let r = Math.floor((z - radius) / cellSize); r <= Math.floor((z + radius) / cellSize); r++) {
      for (const i of cells.get(`${c},${r}`) ?? []) out.add(i);
    }
  }
  return [...out].map((i) => items[i]);
}

/** 點是否在任何建築（多邊形）裡 */
export function insideSolid(world, p) {
  const k = `${Math.floor(p[0] / world.cellSize)},${Math.floor(p[1] / world.cellSize)}`;
  return (world.polyCells.get(k) ?? []).some((i) => pointInPolygon(p, world.polygons[i]));
}

function signedArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}

/**
 * 角色（圓）與膠囊的重疊；回傳推出方向與深度，沒有重疊回傳 null
 * inside：角色中心已經在建築裡（跨過了牆線），這時外牆要往外推，不能往裡推
 */
function overlap(x, z, radius, c, inside = false) {
  const [px, pz] = closestPointOnSegment([x, z], [c.ax, c.az], [c.bx, c.bz]);
  const dx = x - px;
  const dz = z - pz;
  const d = Math.hypot(dx, dz);
  const min = radius + c.r;
  if (inside && c.nx !== undefined) {
    const behind = dx * c.nx + dz * c.nz; // 負的表示在牆內側
    const onSpan = (px - c.ax) * (c.bx - c.ax) + (pz - c.az) * (c.bz - c.az) > 0 && (px - c.bx) * (c.ax - c.bx) + (pz - c.bz) * (c.az - c.bz) > 0;
    if (behind < 0 && onSpan && -behind < min) return { nx: c.nx, nz: c.nz, depth: min - behind };
  }
  if (d >= min) return null;
  if (d < 1e-6) {
    // 剛好在線上：往線段的法向推
    const lx = c.bx - c.ax;
    const lz = c.bz - c.az;
    const l = Math.hypot(lx, lz) || 1;
    return { nx: -lz / l, nz: lx / l, depth: min };
  }
  return { nx: dx / d, nz: dz / d, depth: min - d };
}

/**
 * 移動角色並處理碰撞
 * @param {ReturnType<typeof createColliders>} world 靜態障礙
 * @param {[number,number]} pos 目前位置
 * @param {[number,number]} delta 想移動的量
 * @param {number} radius 角色半徑
 * @param {Capsule[]} [dynamic] 會動的障礙（車、路人），每格重新給
 * @returns {[number,number]} 移動後的位置
 */
export function moveCircle(world, pos, delta, radius, dynamic = []) {
  const len = Math.hypot(delta[0], delta[1]);
  const steps = Math.max(1, Math.ceil(len / (radius * 0.5)));
  const sx = delta[0] / steps;
  const sz = delta[1] / steps;
  let [x, z] = pos;
  const near = nearby(world, pos, len + radius + 2);
  const all = dynamic.length ? near.concat(dynamic) : near;
  for (let s = 0; s < steps; s++) {
    const px = x;
    const pz = z;
    x += sx;
    z += sz;
    // 迭代幾次，處理同時碰到兩面牆（牆角）
    for (let it = 0; it < 4; it++) {
      let moved = false;
      const inside = insideSolid(world, [x, z]);
      for (const c of all) {
        const o = overlap(x, z, radius, c, inside);
        if (!o) continue;
        x += o.nx * (o.depth + 1e-4);
        z += o.nz * (o.depth + 1e-4);
        moved = true;
      }
      if (!moved) break;
    }
    // 保險：推完還在建築裡（例如凹角互推），這一步就不走
    if (insideSolid(world, [x, z]) && !insideSolid(world, [px, pz])) {
      x = px;
      z = pz;
    }
  }
  return [x, z];
}

/** 位置是否和任何障礙物重疊（用來檢查出生點、存檔位置） */
export function blocked(world, p, radius, dynamic = []) {
  if (insideSolid(world, p)) return true;
  return nearby(world, p, radius + 2).concat(dynamic).some((c) => overlap(p[0], p[1], radius, c));
}

// ---------- 校園資料 → 障礙物 ----------

const WALL_HALF = { wall: 0.15, fence: 0.08 }; // 圍牆、欄杆厚度的一半
export const SIZES = { tree: 0.25, lamp: 0.15, signal: 0.15 }; // 樹幹、燈桿、號誌桿半徑

/**
 * 會擋路的地形：建築、水池、圍牆欄杆（導航格子與碰撞共用，導航才不會帶人撞牆）
 * @returns {{polygons: [number,number][][], lines: {line:[number,number][], r:number}[]}}
 */
export function campusBarriers(campus) {
  return {
    polygons: [
      // 一樓挑空的穿廊（open）不擋路，只有柱子擋
      ...campus.buildings.filter((b) => !b.open).map((b) => b.poly),
      ...(campus.pillars ?? []).map(([x, z]) => [[x - 0.25, z - 0.25], [x + 0.25, z - 0.25], [x + 0.25, z + 0.25], [x - 0.25, z + 0.25]]),
      ...campus.areas.filter((a) => a.kind === 'water').map((a) => a.poly),
    ],
    lines: (campus.barriers ?? []).map((b) => ({ line: b.line, r: WALL_HALF[b.kind] ?? 0.1 })),
  };
}

/**
 * 室外完整的靜態碰撞：地形＋樹、路燈、號誌桿，再加上場景另外擺的東西（候車亭、停放的機車）
 * @param {{trees?: [number,number][], lamps?: [number,number][], capsules?: Capsule[]}} extra
 */
export function campusColliders(campus, { trees = campus.trees ?? [], lamps = campus.lamps ?? [], signals = campus.signals ?? [], capsules = [] } = {}) {
  const { polygons, lines } = campusBarriers(campus);
  return createColliders({
    polygons,
    lines,
    capsules: [
      ...trees.map((p) => post(p, SIZES.tree)),
      ...lamps.map((p) => post(p, SIZES.lamp)),
      ...signals.map((p) => post(p, SIZES.signal)),
      ...capsules,
    ],
  });
}

/** 室內：家具外框＋房間四面牆 */
export function roomColliders(furniture, { minX, maxX, minZ, maxZ }) {
  return createColliders({ polygons: furniture, lines: [{ line: [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ], [minX, minZ]], r: 0 }] }, 4);
}
