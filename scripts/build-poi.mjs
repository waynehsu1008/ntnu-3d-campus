// 從官方 OSM map.json 萃取和平校區與周邊的生活機能點（ATM、郵局／郵筒、便利商店、校內餐飲咖啡）
// 用法：node scripts/build-poi.mjs <OSM map.json 路徑> [輸出路徑]
// 資料來源：© OpenStreetMap contributors（ODbL 1.0）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pointInPolygon } from '../src/logic/geometry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const input = process.argv[2];
const output = process.argv[3] ?? path.join(here, '..', 'src', 'data', 'poi.json');
if (!input) {
  console.error('用法：node scripts/build-poi.mjs <OSM map.json> [輸出路徑]');
  process.exit(1);
}

const osm = JSON.parse(fs.readFileSync(input, 'utf8'));
const campus = JSON.parse(fs.readFileSync(path.join(here, '..', 'src', 'data', 'campus.json'), 'utf8'));
const { center, bounds, campusRings } = campus.meta;
const M_LAT = 111_320;
const M_LON = 111_320 * Math.cos((center.lat * Math.PI) / 180);
const r1 = (v) => Math.round(v * 10) / 10;
const proj = (lat, lon) => [r1((lon - center.lon) * M_LON), r1(-(lat - center.lat) * M_LAT)];
const inBounds = ([x, z]) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
const inCampus = (p) => campusRings.some((ring) => pointInPolygon(p, ring));

const nodes = new Map(osm.elements.filter((e) => e.type === 'node').map((e) => [e.id, e]));
const items = [];

for (const e of osm.elements) {
  const t = e.tags;
  if (!t) continue;
  let kind = null;
  if (t.amenity === 'atm' || (t.amenity === 'bank' && t.atm === 'yes')) kind = 'atm';
  else if (t.amenity === 'post_office' || t.amenity === 'post_box') kind = 'post';
  else if (t.shop === 'convenience') kind = 'convenience';
  else if (['restaurant', 'cafe', 'fast_food'].includes(t.amenity) && t.name) kind = 'food';
  if (!kind) continue;

  let lat;
  let lon;
  if (e.type === 'node') {
    lat = e.lat;
    lon = e.lon;
  } else if (e.type === 'way' && e.nodes?.length) {
    const pts = e.nodes.map((id) => nodes.get(id)).filter(Boolean);
    if (!pts.length) continue;
    lat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    lon = pts.reduce((s, p) => s + p.lon, 0) / pts.length;
  } else {
    continue;
  }

  const p = proj(lat, lon);
  if (!inBounds(p)) continue;
  // 餐飲店數量眾多，只保留校園範圍內的據點，避免夜市上百間塞爆地圖
  if (kind === 'food' && !inCampus(p)) continue;
  // 過濾 OSM 裡明顯為地名重複的文薈廳（已有獨立建築 H105）
  if (kind === 'food' && t.name === '文薈廳') continue;

  const fallbackName = kind === 'atm' ? 'ATM' : kind === 'post' ? (t.amenity === 'post_office' ? '郵局' : '郵筒') : '便利商店';
  const name = t.name ?? t.operator ?? t.brand ?? fallbackName;
  const note = kind === 'atm' && t.amenity === 'bank' ? `${name}（含 ATM）` : t.amenity === 'post_box' ? '郵筒' : undefined;
  items.push({
    id: `osm-${e.type[0]}${e.id}`,
    kind,
    name: kind === 'atm' && t.amenity === 'bank' ? `${name} ATM` : name,
    p,
    ...(note ? { note } : {}),
  });
}

items.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));

const data = {
  meta: {
    source: 'OpenStreetMap',
    attribution: '© OpenStreetMap contributors',
    license: 'ODbL 1.0',
    note: '和平校區範圍內的 ATM、郵局與郵筒、便利商店，以及校內餐飲與咖啡據點（營業狀態以現場為準）。',
  },
  items,
};
fs.writeFileSync(output, JSON.stringify(data, null, 2) + '\n');
console.log(`生活機能點 ${items.length} 筆 → ${output}`);
