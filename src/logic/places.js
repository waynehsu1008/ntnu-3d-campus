// 把 OSM 建築資料與 guide.json 的介紹合併成「地點」清單
import { polygonCentroid, distanceToPolygon } from './geometry.js';

export const ARRIVE_DISTANCE = 6; // 距離建築外牆幾公尺內算抵達

/**
 * 只收錄有校方代號（ref）的校內建築；同一代號有多個多邊形時合併
 */
export function buildPlaces(campus, guide) {
  const byRef = new Map();
  for (const b of campus.buildings) {
    if (!b.campus || !b.ref) continue;
    const ref = b.ref.split(';')[0].trim();
    if (!byRef.has(ref)) byRef.set(ref, { ref, name: b.name ?? ref, polys: [], height: b.height, buildingIds: [] });
    const entry = byRef.get(ref);
    entry.polys.push(b.poly);
    entry.buildingIds.push(b.id);
    entry.height = Math.max(entry.height, b.height);
  }
  const places = [];
  for (const entry of byRef.values()) {
    const info = guide.places?.[entry.ref] ?? {};
    const biggest = entry.polys.reduce((a, p) => (p.length > a.length ? p : a));
    places.push({
      id: entry.ref,
      ref: entry.ref,
      name: entry.name,
      category: info.category ?? '其他',
      aliases: info.aliases ?? [],
      summary: info.summary ?? '介紹待補充。',
      verified: info.verified === true,
      polys: entry.polys,
      buildingIds: entry.buildingIds,
      center: polygonCentroid(biggest),
      height: entry.height,
    });
  }
  return places.sort((a, b) => a.ref.localeCompare(b.ref));
}

export function distanceToPlace(p, place) {
  return Math.min(...place.polys.map((poly) => distanceToPolygon(p, poly)));
}

/**
 * 建築入口：走得到（mask）、離外牆最近的格子。用在門口標記與「按 E 進入」。
 * 回傳世界座標與面向建築的方向（弧度），找不到回傳 null。
 */
export function entranceFor(grid, mask, place) {
  let best = null;
  for (const poly of place.polys) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    const m = ARRIVE_DISTANCE;
    const c0 = Math.max(0, Math.floor((minX - m - grid.bounds.minX) / grid.cellSize));
    const c1 = Math.min(grid.cols - 1, Math.floor((maxX + m - grid.bounds.minX) / grid.cellSize));
    const r0 = Math.max(0, Math.floor((minZ - m - grid.bounds.minZ) / grid.cellSize));
    const r1 = Math.min(grid.rows - 1, Math.floor((maxZ + m - grid.bounds.minZ) / grid.cellSize));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!mask[r * grid.cols + c]) continue;
        const p = [grid.bounds.minX + (c + 0.5) * grid.cellSize, grid.bounds.minZ + (r + 0.5) * grid.cellSize];
        const d = distanceToPolygon(p, poly);
        // 同樣靠近外牆時，選離建築中心較近的（通常在正面）
        const score = d + distanceToPolygon(p, [place.center]) * 0.002;
        if (!best || score < best.score) best = { p, score, d };
      }
    }
  }
  if (!best || best.d > ARRIVE_DISTANCE) return null;
  const facing = Math.atan2(place.center[0] - best.p[0], place.center[1] - best.p[1]);
  return { pos: best.p, facing };
}

/** 導航到地點：終點是外牆抵達範圍內、走得到的位置 */
export function findPathToPlace(grid, start, place, findPathTo) {
  const reach = ARRIVE_DISTANCE - grid.cellSize / 2;
  return findPathTo(grid, start, (p) => distanceToPlace(p, place) <= reach);
}

/** 玩家目前位置在哪些地點的抵達範圍內 */
export function placesInReach(p, places, maxDistance = ARRIVE_DISTANCE) {
  return places.filter((pl) => distanceToPlace(p, pl) <= maxDistance);
}
