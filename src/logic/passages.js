// 一樓挑空的穿廊（例如科技大樓與機械大樓之間的連接走廊）：樓上有建築、一樓可以從底下走過去。
// OSM 把它畫成一般建築，碰撞會變成一道牆；這裡把一樓拿掉、只留柱子。純函式，不依賴 Three.js。
import { polygonCentroid } from './geometry.js';

/**
 * @param {{buildings:object[]}} campus
 * @param {Record<string, {clear:number}>} passages 建築 id → 一樓淨高（公尺）
 * @returns {{buildings:object[], pillars:[number,number][]}} 新的建築陣列（挑空的加上 open、parts）與柱子位置
 */
export function applyPassages(campus, passages = {}) {
  const pillars = [];
  const buildings = campus.buildings.map((b) => {
    const spec = passages[b.id];
    if (!spec) return b;
    const clear = spec.clear ?? 3.2;
    // 柱子：每個轉角往內縮 0.35 公尺；太短的邊（描圖的小折角）不放；跟已有的柱子太近也不放
    const c = polygonCentroid(b.poly);
    const n = b.poly.length;
    for (let i = 0; i < n; i++) {
      const p = b.poly[i];
      const prev = b.poly[(i + n - 1) % n];
      const next = b.poly[(i + 1) % n];
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 1.5 && Math.hypot(p[0] - next[0], p[1] - next[1]) < 1.5) continue;
      const d = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1;
      const q = [p[0] + ((c[0] - p[0]) / d) * 0.35, p[1] + ((c[1] - p[1]) / d) * 0.35];
      if (pillars.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 2.5)) continue;
      pillars.push([Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
    }
    return { ...b, open: true, clear, parts: [{ poly: b.poly, minH: clear, height: b.height, roof: b.roof ?? 'flat' }] };
  });
  return { buildings, pillars };
}
