// 建築量體：外牆（UV 以公尺計，貼圖窗戶會對齊樓層）、屋頂、女兒牆、斜屋頂
import * as THREE from 'three';
import { pointInPolygon, polygonArea } from '../logic/geometry.js';

export const SLOT = { WALL: 0, ROOF: 1, TRIM: 2, PITCH: 3, SHOP: 4 };
const PARAPET = 0.9;
const PITCHED = new Set(['gabled', 'hipped', 'pyramidal', 'quadruple_saltbox', 'round', 'dome']);

/** 累積多個量體的頂點，最後輸出一個帶 groups 的 BufferGeometry */
export class MassBuilder {
  constructor(slots = 5) {
    this.slots = Array.from({ length: slots }, () => ({ pos: [], nor: [], uv: [], col: [] }));
    this.tint = [1, 1, 1]; // 目前這棟建築的色調，乘在貼圖上
  }

  tri(slot, a, b, c, n, uvs) {
    const s = this.slots[slot];
    s.pos.push(...a, ...b, ...c);
    s.nor.push(...n, ...n, ...n);
    s.uv.push(...uvs);
    const [tr, tg, tb] = slot === SLOT.WALL || slot === SLOT.TRIM ? this.tint : [1, 1, 1];
    s.col.push(tr, tg, tb, tr, tg, tb, tr, tg, tb);
  }

  /** 一段直立的稜柱：外牆 + 屋頂 + 女兒牆 */
  prism(poly, y0, y1, { roof = 'flat', wallSlot = SLOT.WALL, parapet = true, crenel = false, shop = false } = {}) {
    if (poly.length < 3 || y1 - y0 < 0.5) return;
    // 懸空的分段（騎樓上方、空橋）把底面封起來
    if (y0 > 0.5) this.cap(poly, y0, SLOT.ROOF, true);
    // 街邊建築一樓是店面（台北常見的騎樓店家）
    if (shop && y0 === 0 && y1 > 5) {
      this.walls(poly, 0, 3.6, SLOT.SHOP, true);
      this.walls(poly, 3.6, y1, wallSlot, true);
    } else {
      this.walls(poly, y0, y1, wallSlot, true);
    }
    // 灰色石板斜屋頂：接近長方形用四坡頂／山形頂，其他形狀用沿外牆內縮的斜面
    if (roof === 'hipSlate' || roof === 'gableSlate') {
      if (this.pitchedRoof(poly, y1, roof === 'gableSlate')) return;
      if (this.mansardRoof(poly, y1)) return;
    } else if (PITCHED.has(roof) && this.pitchedRoof(poly, y1)) return;
    this.cap(poly, y1);
    if (crenel) this.crenellate(poly, y1);
    else if (parapet && y1 - y0 > 5) this.walls(poly, y1, y1 + PARAPET, SLOT.TRIM, false, true);
  }

  /** 城垛女兒牆：一段一段的磚垛，頂端白色壓頂 */
  crenellate(poly, y) {
    this.walls(poly, y, y + 0.6, SLOT.WALL, true, true);
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / len;
      const uz = (b[1] - a[1]) / len;
      for (let d = 0.6; d < len - 0.6; d += 2) {
        const cx = a[0] + ux * d;
        const cz = a[1] + uz * d;
        const hw = 0.45;
        const ht = 0.25;
        const rect = [
          [cx - ux * hw - uz * ht, cz - uz * hw + ux * ht],
          [cx + ux * hw - uz * ht, cz + uz * hw + ux * ht],
          [cx + ux * hw + uz * ht, cz + uz * hw - ux * ht],
          [cx - ux * hw + uz * ht, cz - uz * hw - ux * ht],
        ];
        this.walls(rect, y + 0.6, y + 1.3, SLOT.WALL, true);
        this.cap(rect, y + 1.3, SLOT.TRIM);
      }
    }
  }

  /** 任意形狀的斜屋頂：外牆往內縮一段距離、升高，內縮後的多邊形封頂 */
  mansardRoof(poly, y) {
    // 凹多邊形（L、U 形）內縮斜面會跨到中庭上方，改用石板平頂＋白色壓頂
    if (!isConvex(poly)) {
      this.cap(poly, y, SLOT.PITCH);
      this.walls(poly, y, y + 0.5, SLOT.TRIM, false, true);
      return true;
    }
    const area = Math.abs(polygonArea(poly));
    let perim = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const inset = Math.min(6, (0.42 * 2 * area) / perim);
    if (inset < 1) return false;
    const h = Math.min(inset * 0.75, 4.5);
    const n = poly.length;
    const inward = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let nx = -(b[1] - a[1]) / len;
      let nz = (b[0] - a[0]) / len;
      if (!pointInPolygon([(a[0] + b[0]) / 2 + nx * 0.05, (a[1] + b[1]) / 2 + nz * 0.05], poly)) {
        nx = -nx;
        nz = -nz;
      }
      inward.push([nx, nz]);
    }
    const inner = poly.map((p, i) => {
      const n1 = inward[(i - 1 + n) % n];
      const n2 = inward[i];
      let bx = n1[0] + n2[0];
      let bz = n1[1] + n2[1];
      const bl = Math.hypot(bx, bz) || 1;
      bx /= bl;
      bz /= bl;
      const cos = Math.max(0.35, bx * n1[0] + bz * n1[1]);
      return [p[0] + (bx * inset) / cos, p[1] + (bz * inset) / cos];
    });
    const innerArea = polygonArea(inner);
    if (Math.sign(innerArea) !== Math.sign(polygonArea(poly)) || Math.abs(innerArea) < area * 0.03) return false;
    if (!inner.every((p) => pointInPolygon(p, poly))) return false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const A = [poly[i][0], y, poly[i][1]];
      const B = [poly[j][0], y, poly[j][1]];
      const C = [inner[j][0], y + h, inner[j][1]];
      const D = [inner[i][0], y + h, inner[i][1]];
      this.slope(A, B, C);
      this.slope(A, C, D);
    }
    this.cap(inner, y + h, SLOT.PITCH);
    this.cap(poly, y); // 屋簷底封起來
    return true;
  }

  /** 斜面三角形：法線朝上，貼圖座標用世界座標 */
  slope(a, b, c) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[1] < 0) {
      [b, c] = [c, b];
      n = n.map((x) => -x);
    }
    const len = Math.hypot(...n) || 1;
    this.tri(SLOT.PITCH, a, b, c, n.map((x) => x / len), [a[0], a[2] + a[1], b[0], b[2] + b[1], c[0], c[2] + c[1]]);
  }

  walls(poly, y0, y1, slot, uvByHeight, bothSides = false) {
    let u = 0;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const len = Math.hypot(ex, ez);
      if (len < 0.05) continue;
      // 三角形 (a0, b0, b1) 的法線是 (-ez, 0, ex)；若指向內側就反轉方向
      let nx = -ez / len;
      let nz = ex / len;
      const mid = [(a[0] + b[0]) / 2 + nx * 0.05, (a[1] + b[1]) / 2 + nz * 0.05];
      let p = a;
      let q = b;
      if (pointInPolygon(mid, poly)) {
        nx = -nx;
        nz = -nz;
        p = b;
        q = a;
      }
      const v0 = uvByHeight ? y0 : 0;
      const v1 = uvByHeight ? y1 : y1 - y0;
      const u0 = u;
      const u1 = u + len;
      const A0 = [p[0], y0, p[1]];
      const B0 = [q[0], y0, q[1]];
      const B1 = [q[0], y1, q[1]];
      const A1 = [p[0], y1, p[1]];
      const nn = [nx, 0, nz];
      this.tri(slot, A0, B0, B1, nn, [u0, v0, u1, v0, u1, v1]);
      this.tri(slot, A0, B1, A1, nn, [u0, v0, u1, v1, u0, v1]);
      if (bothSides) {
        const inv = [-nx, 0, -nz];
        this.tri(slot, A0, B1, B0, inv, [u0, v0, u1, v1, u1, v0]);
        this.tri(slot, A0, A1, B1, inv, [u0, v0, u0, v1, u1, v1]);
      }
      u = u1;
    }
  }

  cap(poly, y, slot = SLOT.ROOF, down = false) {
    const contour = poly.map(([x, z]) => new THREE.Vector2(x, z));
    let tris;
    try {
      tris = THREE.ShapeUtils.triangulateShape(contour, []);
    } catch {
      return;
    }
    for (const [i, j, k] of tris) {
      let a = poly[i];
      let b = poly[j];
      const c = poly[k];
      // 讓三角形正面朝上：(b-a)×(c-a) 的 y 分量要為正
      const cy = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
      if (cy < 0 !== down) [a, b] = [b, a];
      this.tri(slot, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [0, down ? -1 : 1, 0], [a[0], a[1], b[0], b[1], c[0], c[1]]);
    }
  }

  /** 接近長方形的量體才做斜屋頂（四坡頂），回傳是否成功 */
  pitchedRoof(poly, y, gable = false) {
    const rect = orientedRect(poly);
    if (!rect || rect.fill < 0.8) return false;
    const { c, ax, aw, L, W } = rect;
    const h = Math.min(W * 0.35, 6);
    const inset = gable ? -0.4 : Math.min(L * 0.3, W * 0.5);
    const P = (u, w, yy) => [c[0] + ax[0] * u + aw[0] * w, yy, c[1] + ax[1] * u + aw[1] * w];
    const e = 0.4; // 屋簷外伸
    const c1 = P(-L / 2 - e, -W / 2 - e, y);
    const c2 = P(L / 2 + e, -W / 2 - e, y);
    const c3 = P(L / 2 + e, W / 2 + e, y);
    const c4 = P(-L / 2 - e, W / 2 + e, y);
    const r1 = P(-L / 2 + inset, 0, y + h);
    const r2 = P(L / 2 - inset, 0, y + h);
    const face = (a, b, cc) => this.slope(a, b, cc);
    face(c1, c2, r2); face(c1, r2, r1);
    face(c3, c4, r1); face(c3, r1, r2);
    face(c2, c3, r2);
    face(c4, c1, r1);
    // 屋簷底下封起來，從下面看才不會穿幫
    this.cap(poly, y);
    return true;
  }

  build() {
    const total = this.slots.reduce((n, s) => n + s.pos.length / 3, 0);
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    const col = new Float32Array(total * 3);
    const geo = new THREE.BufferGeometry();
    let start = 0;
    this.slots.forEach((s, i) => {
      const count = s.pos.length / 3;
      if (count) geo.addGroup(start, count, i);
      pos.set(s.pos, start * 3);
      nor.set(s.nor, start * 3);
      uv.set(s.uv, start * 2);
      col.set(s.col, start * 3);
      start += count;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }
}

/** 加入一棟建築：有分段就畫分段，否則畫外框 */
export function addBuilding(builder, building, opts = {}) {
  builder.tint = opts.tint ?? [1, 1, 1];
  // opts.roof 有指定時（例如古蹟的石板屋頂）覆蓋 OSM 標記；只套用在最高的分段
  const parts = building.parts?.length ? building.parts : [{ poly: building.poly, minH: 0, height: building.height, roof: building.roof }];
  const top = Math.max(...parts.map((p) => p.height));
  for (const part of parts) {
    const isTop = part.height >= top - 0.01;
    builder.prism(part.poly, part.minH, part.height, {
      ...opts,
      roof: opts.roof && opts.roof !== 'flat' && (isTop || parts.length < 4) ? opts.roof : part.roof,
      crenel: opts.crenel && isTop,
    });
  }
}

/** 以最長邊為方向的外接矩形；fill = 多邊形面積 / 矩形面積 */
function orientedRect(poly) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!best || len > best.len) best = { len, ax: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] };
  }
  if (!best) return null;
  const ax = best.ax;
  const aw = [-ax[1], ax[0]];
  let minU = Infinity, maxU = -Infinity, minW = Infinity, maxW = -Infinity;
  for (const [x, z] of poly) {
    const u = x * ax[0] + z * ax[1];
    const w = x * aw[0] + z * aw[1];
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minW = Math.min(minW, w); maxW = Math.max(maxW, w);
  }
  let L = maxU - minU;
  let W = maxW - minW;
  const cu = (minU + maxU) / 2;
  const cw = (minW + maxW) / 2;
  const c = [ax[0] * cu + aw[0] * cw, ax[1] * cu + aw[1] * cw];
  const fill = Math.abs(polygonArea(poly)) / (L * W || 1);
  if (W > L) return { c, ax: aw, aw: [-ax[0], -ax[1]], L: W, W: L, fill };
  return { c, ax, aw, L, W, fill };
}

/** 是否為凸多邊形（所有轉角同方向） */
function isConvex(poly) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const c = poly[(i + 2) % poly.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-6) continue;
    if (!sign) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}
