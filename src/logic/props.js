// 校園步道旁的小物：長椅、垃圾桶、花台。位置是示意（沿校內步道每隔一段放一個，左右交替），不代表實際擺設。純函式。
import { buildPath, pointAt } from './agents.js';
import { pointInPolygon } from './geometry.js';

const KINDS = ['bench', 'bin', 'planter', 'bench'];

/**
 * @param {{kind:string, width:number, line:[number,number][]}[]} roads
 * @param {(p:[number,number])=>boolean} free 這個位置可以放（走得到、不在門口、不在斑馬線上）
 * @param {(p:[number,number])=>boolean} inCampus 在校園範圍內
 * @returns {{kind:string, p:[number,number], heading:number}[]} heading：長椅面向步道
 */
export function campusProps(roads, free, inCampus, { spacing = 18, offset = 1.0, kinds = ['footway', 'pedestrian', 'path'] } = {}) {
  const out = [];
  let k = 0;
  for (const r of roads) {
    if (!kinds.includes(r.kind)) continue;
    const path = buildPath(r.line);
    for (let t = spacing / 2; t < path.length - 4; t += spacing) {
      const { p, dir } = pointAt(path, t);
      const side = k % 2 ? 1 : -1;
      const off = r.width / 2 + offset;
      const q = [p[0] - dir[1] * off * side, p[1] + dir[0] * off * side];
      if (!inCampus(q) || !free(q)) continue;
      if (out.some((o) => Math.hypot(o.p[0] - q[0], o.p[1] - q[1]) < 6)) continue;
      // 面向步道中心
      const heading = Math.atan2(p[0] - q[0], p[1] - q[1]);
      out.push({ kind: KINDS[k % KINDS.length], p: [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10], heading });
      k++;
    }
  }
  return out;
}

/**
 * 門口旁的腳踏車停車架：入口往外 3 公尺、沿牆往左或右 5～7 公尺，挑第一個放得下的位置（整排 5 公尺都要能放）
 * @param {{pos:[number,number], facing:number}[]} doors facing：面向建築
 * @returns {{p:[number,number], along:[number,number]}[]} along：停車架排列方向（沿牆）
 */
export function bikeRackSpots(doors, free) {
  const out = [];
  for (const d of doors) {
    const out0 = [-Math.sin(d.facing), -Math.cos(d.facing)]; // 往外
    const along = [-out0[1], out0[0]];
    for (const s of [5.5, -5.5, 7, -7]) {
      const c = [d.pos[0] + out0[0] * 3 + along[0] * s, d.pos[1] + out0[1] * 3 + along[1] * s];
      const ends = [-2.5, 0, 2.5].map((k) => [c[0] + along[0] * k, c[1] + along[1] * k]);
      if (!ends.every(free)) continue;
      if (out.some((o) => Math.hypot(o.p[0] - c[0], o.p[1] - c[1]) < 8)) continue;
      out.push({ p: [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10], along });
      break;
    }
  }
  return out;
}

/**
 * 需要樹穴的行道樹：離汽車道路緣 maxGap 公尺內、而且不在草地（公園、球場、樹林）裡
 * @returns {[number,number][]}
 */
export function streetTrees(trees, roads, areas, { maxGap = 5 } = {}) {
  const car = roads.filter((r) => ['primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(r.kind));
  const green = areas.filter((a) => ['park', 'forest', 'pitch'].includes(a.kind)).map((a) => a.poly);
  const distToRoad = (p, r) => {
    let best = Infinity;
    for (let i = 1; i < r.line.length; i++) {
      const a = r.line[i - 1];
      const b = r.line[i];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]));
    }
    return best - r.width / 2;
  };
  return trees.filter((p) => !green.some((poly) => pointInPolygon(p, poly)) && car.some((r) => {
    const g = distToRoad(p, r);
    return g > 0 && g < maxGap;
  }));
}

/** 點離多邊形任一邊是否在 d 公尺內 */
function near(p, poly, d) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]) < d) return true;
  }
  return false;
}

/**
 * 草地邊緣的矮灌木：沿草地邊界、靠近建築（9 公尺內）的那幾段，往草地內 inset 公尺每 step 公尺一叢；
 * 門口 5 公尺內與任何建築裡面不種
 * @returns {{p:[number,number], heading:number}[]} heading：沿邊界方向
 */
export function hedgeSpots(polys, lawns, doors, { inset = 0.7, step = 1.3, reach = 9, blockers = polys } = {}) {
  const out = [];
  for (const lawn of lawns) {
    const n = lawn.length;
    for (let i = 0; i < n; i++) {
      const a = lawn[i];
      const b = lawn[(i + 1) % n];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 2) continue;
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      for (let t = 0.8; t < L - 0.8; t += step) {
        const e = [a[0] + d[0] * t, a[1] + d[1] * t];
        // 往草地內側：兩個法向裡落在草地裡的那個
        let q = [e[0] - d[1] * inset, e[1] + d[0] * inset];
        if (!pointInPolygon(q, lawn)) q = [e[0] + d[1] * inset, e[1] - d[0] * inset];
        if (!pointInPolygon(q, lawn)) continue;
        if (!polys.some((poly) => near(q, poly, reach))) continue;
        if (doors.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 5)) continue;
        if (blockers.some((poly) => pointInPolygon(q, poly) || near(q, poly, 0.6))) continue;
        out.push({ p: [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100], heading: Math.atan2(d[0], d[1]) });
      }
    }
  }
  return out;
}

/** 拿掉指定圓形範圍內的樹（使用者指定擋路的樹，styles.json 的 showcase.clearTrees） */
export function clearTrees(trees, zones = []) {
  return trees.filter((t) => !zones.some(({ center: [x, z], radius }) => Math.hypot(t[0] - x, t[1] - z) < radius));
}

/**
 * 草地邊緣的矮路緣石：沿草地多邊形每條邊，步道（或車道）穿過的地方斷開
 * @param {[number,number][][]} lawns
 * @param {{line:[number,number][], width:number}[]} paths 會穿過草地的路
 * @returns {{a:[number,number], b:[number,number]}[]} 一段段直線
 */
export function lawnCurbs(lawns, paths, { step = 0.5, gap = 0.3, minLen = 0.8 } = {}) {
  const segDist = (p, a, b) => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
  };
  const boxes = paths.map((r) => {
    const m = r.width / 2 + gap;
    const xs = r.line.map((q) => q[0]);
    const zs = r.line.map((q) => q[1]);
    return [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...zs) - m, Math.max(...zs) + m];
  });
  const covered = (p) => paths.some((r, j) => {
    const [x0, x1, z0, z1] = boxes[j];
    if (p[0] < x0 || p[0] > x1 || p[1] < z0 || p[1] > z1) return false;
    for (let i = 0; i < r.line.length - 1; i++) if (segDist(p, r.line[i], r.line[i + 1]) < r.width / 2 + gap) return true;
    return false;
  });
  const out = [];
  for (const poly of lawns) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.01) continue;
      const n = Math.max(1, Math.round(L / step));
      let start = null;
      const at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      for (let k = 0; k <= n; k++) {
        const free = !covered(at(k));
        if (free && start === null) start = k;
        if ((!free || k === n) && start !== null) {
          const end = free ? k : k - 1;
          const p = at(start);
          const q = at(end);
          if (Math.hypot(q[0] - p[0], q[1] - p[1]) >= minLen) out.push({ a: p, b: q });
          start = null;
        }
      }
    }
  }
  return out;
}

/**
 * 「不在路面上」的判斷：離每條路（汽車道、校內車道、步道、樓梯）的路緣至少 clearance 公尺。
 * 給小物（長椅、停車架、灌木）用，人走的地方不放障礙物。地下道不算（在地面下）。
 * @returns {(p:[number,number]) => boolean}
 */
export function clearOfRoads(roads, clearance = 0.5) {
  const list = roads.filter((r) => !r.tunnel && r.line.length >= 2).map((r) => {
    const m = r.width / 2 + clearance;
    const xs = r.line.map((q) => q[0]);
    const zs = r.line.map((q) => q[1]);
    return { r, m, box: [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...zs) - m, Math.max(...zs) + m] };
  });
  return (p) => !list.some(({ r, m, box: [x0, x1, z0, z1] }) => {
    if (p[0] < x0 || p[0] > x1 || p[1] < z0 || p[1] > z1) return false;
    for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i];
      const b = r.line[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const L = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L));
      if (Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz) < m) return true;
    }
    return false;
  });
}

/**
 * 判斷鏡頭是否真的鑽進該棵樹的樹冠內部（需暫時隱藏樹冠避免整片綠色貼臉遮畫面）。
 * 僅限鏡頭水平距離小於樹冠內半徑（預設 1.45 m）且高度位於樹冠層（2.0～6.2 m）；
 * 角色靠近樹木或一般走過樹旁時絕不觸發，且樹幹永遠不隱藏。
 */
export function shouldHideTreeCanopy([tx, tz], cam, { radius = 1.45, minY = 2.0, maxY = 6.2 } = {}) {
  if (!cam) return false;
  if (cam.y < minY || cam.y > maxY) return false;
  return Math.hypot(tx - cam.x, tz - cam.z) < radius;
}

/**
 * 依道路寬度與街景規則整理樹木位置：
 * 1. 排除不應種樹的區域（例如宿舍區圍牆內）以及落在斑馬線上的樹
 * 2. 咬進主要道路（primary/secondary/tertiary）或校內車道／步道邊緣的樹，沿外側法向推回人行道樹穴
 * 3. 落在車道正中央（距離中心 < 1.2 m）的異常樹剔除，並去掉距離 < 1.2 m 的重複樹
 */
export function tidyTrees(trees, roads, { clearance = 0.65, crossings = [], excludePolys = [] } = {}) {
  const carRoads = (roads ?? []).filter((r) => !r.tunnel && ['primary', 'secondary', 'tertiary', 'service'].includes(r.kind) && r.line.length >= 2);
  const footRoads = (roads ?? []).filter((r) => !r.tunnel && ['footway', 'steps'].includes(r.kind) && r.line.length >= 2);
  const onCrosswalk = (x, z) =>
    (crossings ?? []).some((cw) => {
      const dx = x - cw.p[0];
      const dz = z - cw.p[1];
      const u = dx * cw.dir[0] + dz * cw.dir[1];
      const v = dx * -cw.dir[1] + dz * cw.dir[0];
      return Math.abs(u) < (cw.width ?? 3.6) / 2 + 1.0 && Math.abs(v) < (cw.length ?? 8) / 2 + 1.0;
    });
  const out = [];
  for (const [tx, tz] of trees ?? []) {
    if (excludePolys.some((poly) => poly?.length && pointInPolygon([tx, tz], poly))) continue;
    let x = tx;
    let z = tz;
    let drop = false;
    for (let pass = 0; pass < 2 && !drop; pass++) {
      for (const r of carRoads) {
        const need = r.width / 2 + clearance;
        for (let i = 0; i < r.line.length - 1; i++) {
          const [x1, z1] = r.line[i];
          const [x2, z2] = r.line[i + 1];
          const dx = x2 - x1;
          const dz = z2 - z1;
          const L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / L2));
          const px = x1 + t * dx;
          const pz = z1 + t * dz;
          const ox = x - px;
          const oz = z - pz;
          const d = Math.hypot(ox, oz);
          if (d < need) {
            if (d < 1.2) {
              drop = true;
              break;
            }
            x = px + (ox / d) * need;
            z = pz + (oz / d) * need;
          }
        }
        if (drop) break;
      }
    }
    if (drop) continue;
    if (onCrosswalk(x, z)) continue;
    // 避開人行步道正中央（留至少 0.9 m 通行空間）
    const onFoot = footRoads.some((r) => {
      for (let i = 0; i < r.line.length - 1; i++) {
        const [x1, z1] = r.line[i];
        const [x2, z2] = r.line[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / L2));
        if (Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz)) < 0.9) return true;
      }
      return false;
    });
    if (onFoot) continue;
    if (excludePolys.some((poly) => poly?.length && pointInPolygon([x, z], poly))) continue;
    if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 1.2)) continue;
    out.push([x, z]);
  }
  return out;
}
