// 生活機能點（ATM、郵局／郵筒、便利商店、校內餐飲、公車站、YouBike）：合併、搜尋、點選與找路目標。純函式，不依賴 Three.js。
import { normalize } from './search.js';

/** 生活機能類別定義（與大地圖圖示、圖例共用） */
export const POI_KINDS = {
  atm: { label: 'ATM', glyph: '$', color: '#2f8f5b', aliases: ['atm', '提款機', '領錢', '銀行'] },
  post: { label: '郵局／郵筒', glyph: '郵', color: '#b5543c', aliases: ['郵局', '郵筒', '寄信', '中華郵政'] },
  convenience: { label: '便利商店', glyph: '超', color: '#0d8a8a', aliases: ['便利商店', '超商', '711', '7-11', '7-eleven', '小七', '全家', 'familymart'] },
  food: { label: '校內餐飲', glyph: '餐', color: '#e8792b', aliases: ['餐廳', '餐飲', '咖啡', '吃飯', '食物', '飲料', '學餐'] },
  bus: { label: '公車站', glyph: '公', color: '#1f6fb5', aliases: ['公車', '公車站', '站牌', 'bus'] },
  bike: { label: 'YouBike', glyph: '單', color: '#e39a12', aliases: ['youbike', 'ubike', '單車', '腳踏車', '微笑單車'] },
};

/**
 * 合併 poi.json 與 campus.json 內的公車站、YouBike 站成統一的生活機能清單
 * @returns {{id:string, kind:string, kindLabel:string, name:string, p:[number,number], note?:string, color:string, glyph:string}[]}
 */
export function buildPois(campus, poiData) {
  const out = [];
  const push = (id, kind, name, p, note) => {
    const meta = POI_KINDS[kind];
    if (!meta || !Array.isArray(p) || p.length < 2) return;
    out.push({ id, kind, kindLabel: meta.label, name, p, ...(note ? { note } : {}), color: meta.color, glyph: meta.glyph });
  };
  for (const item of poiData?.items ?? []) push(item.id, item.kind, item.name, item.p, item.note);
  (campus?.busStops ?? []).forEach((s, i) => push(`bus-${i}`, 'bus', `${s.name} 公車站`, s.p));
  (campus?.bikeStations ?? []).forEach((s, i) => push(`bike-${i}`, 'bike', `YouBike ${s.name}`, s.p));
  return out;
}

/**
 * 搜尋生活機能點：比對名稱、類別與別名；分數相同時以離 from 較近者優先
 */
export function searchPois(pois, query, { from = null, limit = 5 } = {}) {
  const q = normalize(query);
  if (!q) return [];
  const scored = [];
  for (const poi of pois) {
    const meta = POI_KINDS[poi.kind];
    const keys = [poi.name, poi.kindLabel, ...(meta?.aliases ?? [])].map(normalize);
    let score = 0;
    for (const k of keys) {
      if (k === q) score = Math.max(score, 3);
      else if (k.startsWith(q)) score = Math.max(score, 2);
      else if (k.includes(q)) score = Math.max(score, 1);
    }
    if (!score) continue;
    const dist = from ? Math.hypot(poi.p[0] - from[0], poi.p[1] - from[1]) : 0;
    scored.push({ poi, score, dist });
  }
  scored.sort((a, b) => b.score - a.score || a.dist - b.dist || a.poi.name.localeCompare(b.poi.name));
  return scored.slice(0, limit).map((s) => s.poi);
}

/**
 * 找距離 worldPos 最近且在 maxDist 公尺內的生活機能點（大地圖點擊圖示用）
 */
export function nearestPoi(pois, worldPos, maxDist = 10) {
  let best = null;
  for (const poi of pois) {
    const d = Math.hypot(poi.p[0] - worldPos[0], poi.p[1] - worldPos[1]);
    if (d <= maxDist && (!best || d < best.d)) best = { poi, d };
  }
  return best?.poi ?? null;
}

/**
 * 導航到生活機能點：部分 OSM 據點位在建築物多邊形內（例如校內全家或綜合大樓餐飲），
 * 以該點周圍 reach 公尺內任何走得到的格子作為終點。
 */
export function findPathToPoi(grid, start, poi, findPathTo, reach = 14) {
  return findPathTo(grid, start, (p) => Math.hypot(p[0] - poi.p[0], p[1] - poi.p[1]) <= reach);
}
