// 依街景照片替個別建築加的立體配件：擺在哪裡、會不會擋路。純函式，不依賴 Three.js。
//   colonnade：科技與工程學院正面一排落地的灰色混凝土柱（照片上柱子在外牆前、一路到頂）
//   acUnits：牆上的冷氣室外機（科工學院、機械大樓的照片都有很多）
//   museumPortal：師大美術館入口凸出的黑色方框門廊
import { closestPointOnSegment, pointInPolygon } from './geometry.js';
import { post, capsule } from './collision.js';

/** 入口所在的那面牆：牆上的點、沿牆方向、朝外法向、整段牆的兩端 */
export function entranceWall(polys, entrancePos) {
  let best = null;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const q = closestPointOnSegment(entrancePos, a, b);
      const d = Math.hypot(q[0] - entrancePos[0], q[1] - entrancePos[1]);
      if (!best || d < best.d) best = { q, d, a, b, poly };
    }
  }
  const len = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) || 1;
  const along = [(best.b[0] - best.a[0]) / len, (best.b[1] - best.a[1]) / len];
  let out = [-along[1], along[0]];
  // 法向要朝建築外：往外走一點不能在建築裡
  const probe = [best.q[0] + out[0] * 0.5, best.q[1] + out[1] * 0.5];
  if (pointInPolygon(probe, best.poly)) out = [-out[0], -out[1]];
  return { point: best.q, along, out, a: best.a, b: best.b, len };
}

/**
 * 柱列：沿入口那面牆，往外 offset 公尺，每 spacing 公尺一根；門口左右 clear 公尺內不放
 * @returns {[number,number][]}
 */
export function colonnadePosts(wall, { spacing = 6, offset = 1.6, margin = 1.5, clear = 3 } = {}) {
  const out = [];
  const t0 = (wall.point[0] - wall.a[0]) * wall.along[0] + (wall.point[1] - wall.a[1]) * wall.along[1];
  for (let t = margin; t <= wall.len - margin + 1e-9; t += spacing) {
    if (Math.abs(t - t0) < clear) continue;
    out.push([wall.a[0] + wall.along[0] * t + wall.out[0] * offset, wall.a[1] + wall.along[1] * t + wall.out[1] * offset]);
  }
  return out;
}

/** 固定種子的亂數 */
function rand(seed) {
  let s = Math.floor(seed * 2 ** 31) || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * 冷氣機：每面夠長的牆、每層、每隔約 every 公尺，有 prob 的機率掛一台（一樓以上，不擋路）
 * @returns {{p:[number,number], y:number, yaw:number}[]} yaw：three.js rotation.y，機器正面朝外
 */
export function acUnitSpots(poly, height, seed, { every = 4.5, prob = 0.4, floorH = 3.6 } = {}) {
  const r = rand(seed);
  const out = [];
  const floors = Math.max(1, Math.floor(height / floorH));
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 4) continue;
    const along = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let n = [-along[1], along[0]];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (pointInPolygon([mid[0] + n[0] * 0.5, mid[1] + n[1] * 0.5], poly)) n = [-n[0], -n[1]];
    for (let t = every / 2; t < len - 1; t += every) {
      for (let f = 1; f < floors; f++) {
        if (r() > prob) continue;
        out.push({ p: [a[0] + along[0] * t + n[0] * 0.25, a[1] + along[1] * t + n[1] * 0.25], y: f * floorH + 0.9, yaw: Math.atan2(n[0], n[1]) });
      }
    }
  }
  return out;
}

/**
 * 美術館門廊：從入口外牆往外凸出的方框。回傳尺寸與兩側牆的碰撞（中間留開口）
 */
export function museumPortal(wall, { width = 5.2, depth = 2.4, opening = 3.0 } = {}) {
  const side = (s) => {
    const x = (s * (width + opening)) / 4; // 側牆中心（開口與外框之間）
    const base = [wall.point[0] + wall.along[0] * x, wall.point[1] + wall.along[1] * x];
    return capsule(base, [base[0] + wall.out[0] * depth, base[1] + wall.out[1] * depth], (width - opening) / 4);
  };
  return { width, depth, opening, height: 4.4, colliders: [side(-1), side(1)] };
}

/** 柱子的碰撞（方柱寬 0.9 公尺，用半徑 0.5 的圓近似） */
export const postColliders = (posts, r = 0.5) => posts.map((p) => post(p, r));
