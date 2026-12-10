// 操場的標線：跑道分道線、起跑線，中間足球場的邊線、中線、中圈、禁區、球門區。純函式，不依賴 Three.js。
// 位置依 OSM 的跑道與內場輪廓推算；尺寸用國際標準（分道寬 1.22 m、足球場依內場大小縮放），不代表實際劃線。
import { polygonCentroid } from './geometry.js';

/** 多邊形每個頂點沿外法向（兩邊法向平均）往外推 d 公尺；適合操場這種凸的橢圓 */
export function offsetPolygon(poly, d) {
  const c = polygonCentroid(poly);
  const n = poly.length;
  return poly.map((p, i) => {
    const a = poly[(i + n - 1) % n];
    const b = poly[(i + 1) % n];
    const t = [b[0] - a[0], b[1] - a[1]];
    const L = Math.hypot(...t) || 1;
    let nx = -t[1] / L;
    let nz = t[0] / L;
    if (nx * (p[0] - c[0]) + nz * (p[1] - c[1]) < 0) [nx, nz] = [-nx, -nz];
    return [p[0] + nx * d, p[1] + nz * d];
  });
}

/** 主軸：中心、長軸方向 u、短軸方向 v、沿 u／v 的半長 */
export function principalFrame(poly) {
  const c = polygonCentroid(poly);
  let sxx = 0;
  let szz = 0;
  let sxz = 0;
  for (const [x, z] of poly) {
    sxx += (x - c[0]) ** 2;
    szz += (z - c[1]) ** 2;
    sxz += (x - c[0]) * (z - c[1]);
  }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const u = [Math.cos(ang), Math.sin(ang)];
  const v = [-u[1], u[0]];
  let hu = 0;
  let hv = 0;
  for (const [x, z] of poly) {
    hu = Math.max(hu, Math.abs((x - c[0]) * u[0] + (z - c[1]) * u[1]));
    hv = Math.max(hv, Math.abs((x - c[0]) * v[0] + (z - c[1]) * v[1]));
  }
  return { c, u, v, hu, hv };
}

/** 跑道分道線：內場邊緣往外每 laneW 一條，共 lanes＋1 條（閉合折線） */
export function laneLines(infield, lanes = 6, laneW = 1.22) {
  return Array.from({ length: lanes + 1 }, (_, k) => {
    const ring = offsetPolygon(infield, 0.3 + k * laneW);
    return [...ring, ring[0]];
  });
}

/**
 * 足球場標線（折線陣列）：場地放在內場裡、沿長軸，四周留 margin；
 * 大小依內場縮放，最大 105×68（國際標準），禁區、球門區、中圈照比例
 */
export function pitchLines(frame, { margin = 4 } = {}) {
  const L = Math.min(105, (frame.hu - margin) * 2 * 0.86);
  const W = Math.min(68, (frame.hv - margin) * 2 * 0.92);
  const k = W / 68;
  const P = (a, b) => [frame.c[0] + frame.u[0] * a + frame.v[0] * b, frame.c[1] + frame.u[1] * a + frame.v[1] * b];
  const rect = (a0, b0, a1, b1) => [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), P(a0, b0)];
  const circle = (a, b, r, from = 0, to = Math.PI * 2) => Array.from({ length: 33 }, (_, i) => {
    const t = from + ((to - from) * i) / 32;
    return P(a + Math.cos(t) * r, b + Math.sin(t) * r);
  });
  const lines = [rect(-L / 2, -W / 2, L / 2, W / 2), [P(0, -W / 2), P(0, W / 2)], circle(0, 0, 9.15 * k)];
  for (const s of [-1, 1]) {
    const goalLine = (s * L) / 2;
    lines.push(rect(goalLine, -20.15 * k, goalLine - s * 16.5 * k, 20.15 * k)); // 禁區
    lines.push(rect(goalLine, -9.16 * k, goalLine - s * 5.5 * k, 9.16 * k)); // 球門區
  }
  return { lines, L, W, P };
}
