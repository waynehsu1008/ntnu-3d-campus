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

/** 導航到地點：終點是外牆抵達範圍內、走得到的位置 */
export function findPathToPlace(grid, start, place, findPathTo) {
  const reach = ARRIVE_DISTANCE - grid.cellSize / 2;
  return findPathTo(grid, start, (p) => distanceToPlace(p, place) <= reach);
}

/** 玩家目前位置在哪些地點的抵達範圍內 */
export function placesInReach(p, places, maxDistance = ARRIVE_DISTANCE) {
  return places.filter((pl) => distanceToPlace(p, pl) <= maxDistance);
}
