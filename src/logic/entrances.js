// 指定位置的入口：一棟樓可以有好幾個門，每個門進去是哪一層（styles.json 的 doors）。
// 位置用「大約在哪」（世界座標）描述，貼到最近的外牆上，再找門外走得到的格子。純函式，不依賴 Three.js。
import { closestPointOnSegment, pointInPolygon, distanceToPolygon } from './geometry.js';
import { worldToCell, cellCenter } from './nav.js';

/** 離 near 最近的外牆：牆上的點、朝外法向 */
export function wallNear(polys, near) {
  let best = null;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const q = closestPointOnSegment(near, a, b);
      const d = Math.hypot(q[0] - near[0], q[1] - near[1]);
      if (!best || d < best.d) best = { q, d, a, b, poly };
    }
  }
  const len = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) || 1;
  let out = [-(best.b[1] - best.a[1]) / len, (best.b[0] - best.a[0]) / len];
  if (pointInPolygon([best.q[0] + out[0] * 0.5, best.q[1] + out[1] * 0.5], best.poly)) out = [-out[0], -out[1]];
  return { point: best.q, out };
}

/**
 * 門外站的位置：從牆往外 offset 公尺，找最近、從出生點走得到的格子（mask）
 * @returns {{pos:[number,number], facing:number, wall:[number,number], out:[number,number]} | null}
 */
export function doorFromSpec(polys, near, grid, mask, { offset = 1.5, search = 8 } = {}) {
  const { point, out } = wallNear(polys, near);
  const want = [point[0] + out[0] * offset, point[1] + out[1] * offset];
  const c0 = worldToCell(grid, want);
  if (!c0) return null;
  const R = Math.ceil(search / grid.cellSize);
  let best = null;
  for (let dr = -R; dr <= R; dr++) {
    for (let dc = -R; dc <= R; dc++) {
      const c = c0[0] + dc;
      const r = c0[1] + dr;
      if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows || !mask[r * grid.cols + c]) continue;
      const p = cellCenter(grid, c, r);
      // 偏好正對牆面（沿法向往外）的格子
      const along = (p[0] - point[0]) * out[0] + (p[1] - point[1]) * out[1];
      const side = Math.abs((p[0] - point[0]) * -out[1] + (p[1] - point[1]) * out[0]);
      const score = Math.hypot(p[0] - want[0], p[1] - want[1]) + side * 0.5 + (along < 0.3 ? 10 : 0);
      if (!best || score < best.score) best = { p, score };
    }
  }
  if (!best) return null;
  return { pos: best.p, facing: Math.atan2(point[0] - best.p[0], point[1] - best.p[1]), wall: point, out };
}

/**
 * OpenStreetMap 標的入口（entrances.json）轉成這棟樓的門：離外牆 maxDist 公尺內的才算；
 * 同時貼著別棟樓的（兩棟相連處的門）不算，因為不是從室外進去的門。
 * 有主入口（entrance=main）就只用主入口；沒有的話用一般入口，最多 maxDoors 個。
 * 第一個門用建築名稱，其他叫「側門」。
 * @returns {{name:string, near:[number,number], floor:string, source:string}[]}
 */
export function osmDoorsFor(place, points, places = [place], { maxDist = 4, maxDoors = 2 } = {}) {
  const dist = (pl, p) => Math.min(...pl.polys.map((poly) => distanceToPolygon(p, poly)));
  const near = points
    .map((e) => ({ ...e, d: dist(place, e.p) }))
    .filter((e) => e.d <= maxDist && !places.some((o) => o !== place && o.id !== place.id && dist(o, e.p) <= e.d + 0.5));
  const main = near.filter((e) => e.kind === 'main');
  const pick = (main.length ? main : near).sort((a, b) => a.d - b.d || a.id - b.id).slice(0, maxDoors);
  return pick.map((e, i) => ({
    name: i === 0 ? place.name : `${place.name} 側門`,
    near: e.p,
    floor: '1',
    source: 'OSM',
  }));
}
