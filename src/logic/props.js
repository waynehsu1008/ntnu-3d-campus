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
