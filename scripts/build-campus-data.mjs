// 把 OpenStreetMap 的 map.json 匯出檔轉成遊戲用的 src/data/campus.json
// 用法：node scripts/build-campus-data.mjs <OSM map.json 路徑> [輸出路徑]
// 資料來源：© OpenStreetMap contributors（ODbL 1.0）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pointInPolygon, polygonCentroid, closestPointOnPolyline } from '../src/logic/geometry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const input = process.argv[2];
const output = process.argv[3] ?? path.join(here, '..', 'src', 'data', 'campus.json');
if (!input) {
  console.error('用法：node scripts/build-campus-data.mjs <OSM map.json> [輸出路徑]');
  process.exit(1);
}

const osm = JSON.parse(fs.readFileSync(input, 'utf8'));
const nodes = new Map();
const ways = new Map();
const relations = [];
for (const e of osm.elements) {
  if (e.type === 'node') nodes.set(e.id, e);
  else if (e.type === 'way') ways.set(e.id, e);
  else if (e.type === 'relation') relations.push(e);
}

// 以邊界中心做等距投影：x 向東、z 向南（Three.js 慣例，北方為 -z），單位公尺
const b = osm.bounds;
const center = { lat: (b.minlat + b.maxlat) / 2, lon: (b.minlon + b.maxlon) / 2 };
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LON = 111_320 * Math.cos((center.lat * Math.PI) / 180);
const r1 = (v) => Math.round(v * 10) / 10;
const project = (n) => [r1((n.lon - center.lon) * M_PER_DEG_LON), r1(-(n.lat - center.lat) * M_PER_DEG_LAT)];

function wayPoints(way) {
  const pts = [];
  for (const id of way.nodes) {
    const n = nodes.get(id);
    if (!n) return null; // 有節點在下載範圍外，略過整條
    pts.push(project(n));
  }
  return pts;
}

function closedRing(way) {
  if (way.nodes.length < 4 || way.nodes[0] !== way.nodes.at(-1)) return null;
  const pts = wayPoints(way);
  return pts ? pts.slice(0, -1) : null;
}

// 把多邊形關係的 outer 成員接成封閉環
function assembleRings(relation) {
  const segs = relation.members
    .filter((m) => m.type === 'way' && m.role === 'outer' && ways.has(m.ref))
    .map((m) => ways.get(m.ref).nodes.slice());
  const rings = [];
  while (segs.length) {
    let ring = segs.shift();
    let grew = true;
    while (ring[0] !== ring.at(-1) && grew) {
      grew = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (s[0] === ring.at(-1)) ring = ring.concat(s.slice(1));
        else if (s.at(-1) === ring.at(-1)) ring = ring.concat(s.slice(0, -1).reverse());
        else if (s.at(-1) === ring[0]) ring = s.slice(0, -1).concat(ring);
        else if (s[0] === ring[0]) ring = s.slice(1).reverse().concat(ring);
        else continue;
        segs.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (ring[0] === ring.at(-1) && ring.every((id) => nodes.has(id))) {
      rings.push(ring.slice(0, -1).map((id) => project(nodes.get(id))));
    }
  }
  return rings;
}

const campusRel = relations.find((r) => r.tags?.education === 'university' && /師範大學/.test(r.tags.name ?? ''));
const campusRings = campusRel ? assembleRings(campusRel) : [];
const inCampus = (p) => campusRings.some((ring) => pointInPolygon(p, ring));

function buildingHeight(tags) {
  const h = parseFloat(tags.height);
  if (Number.isFinite(h) && h > 0) return Math.min(h, 160);
  const lv = parseFloat(tags['building:levels']);
  if (Number.isFinite(lv) && lv > 0) return Math.min(lv * 3.6, 160);
  if (['university', 'school', 'college'].includes(tags.building)) return 16;
  return 9;
}

const buildings = [];
const areas = [];
const roads = [];
const AREA_KIND = (t) => {
  if (t.leisure === 'track') return 'track';
  if (t.leisure === 'pitch') return 'pitch';
  if ((t.leisure === 'park' && /廣場|Square/i.test(t.name ?? '')) || t.leisure === 'recreation_ground' || (t.highway === 'pedestrian' && t.area === 'yes')) return 'plaza';
  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass') return 'park';
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest';
  if (t.natural === 'water' || t.leisure === 'swimming_pool') return 'water';
  return null;
};
const ROAD_WIDTH = {
  primary: 16, secondary: 14, tertiary: 11, unclassified: 8, residential: 7, living_street: 6,
  service: 5, pedestrian: 5, footway: 2.5, path: 2, steps: 2.5, cycleway: 2.5,
};

const CAR_ROADS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'primary_link']);
const parts = [];
const trees = [];
const crossingWays = [];
const barriers = [];
const LEVEL_H = 3.6;
const roofShape = (t) => t['roof:shape'] ?? t.roof ?? 'flat';

for (const way of ways.values()) {
  const t = way.tags;
  if (!t) continue;
  // 建築分段：有樓層高度差的立體造型（塔樓、退縮樓層）
  if (t['building:part']) {
    const poly = closedRing(way);
    if (!poly || poly.length < 3) continue;
    const h = buildingHeight(t);
    const minLv = parseFloat(t['building:min_level']);
    const minH = Number.isFinite(parseFloat(t.min_height)) ? parseFloat(t.min_height) : Number.isFinite(minLv) ? minLv * LEVEL_H : 0;
    if (h - minH < 1) continue;
    parts.push({ poly, minH: r1(minH), height: r1(h), roof: roofShape(t) });
    continue;
  }
  // 穿越道（橫過馬路的步道線）改畫成斑馬線，不畫成人行道
  if (t.highway === 'footway' && t.footway === 'crossing') {
    const line = wayPoints(way);
    if (line && line.length >= 2) crossingWays.push(line);
    continue;
  }
  if (t.natural === 'tree_row') {
    const line = wayPoints(way);
    if (line) for (const p of sampleLine(line, 7)) trees.push(p);
    continue;
  }
  if (t.barrier === 'wall' || t.barrier === 'fence') {
    const line = wayPoints(way);
    if (line && line.length >= 2) barriers.push({ kind: t.barrier, line });
    continue;
  }
  if (t.building && t.building !== 'roof') {
    const poly = closedRing(way);
    if (!poly || poly.length < 3) continue;
    const c = polygonCentroid(poly);
    const campus = /^H\d+/.test(t.ref ?? '') || inCampus(c);
    buildings.push({
      id: `w${way.id}`,
      name: t.name ?? null,
      ref: t.ref ?? null,
      campus,
      height: r1(buildingHeight(t)),
      roof: roofShape(t),
      poly,
    });
    continue;
  }
  const kind = AREA_KIND(t);
  if (kind) {
    const poly = closedRing(way);
    if (poly && poly.length >= 3) areas.push({ id: `w${way.id}`, kind, name: t.name ?? null, poly });
    continue;
  }
  if (t.highway && ROAD_WIDTH[t.highway]) {
    const line = wayPoints(way);
    if (line && line.length >= 2) {
      if (t.oneway === '-1') line.reverse(); // 單向道：折線方向＝行車方向
      roads.push({ id: `w${way.id}`, name: t.name ?? null, kind: t.highway, width: ROAD_WIDTH[t.highway], line, ...(t.tunnel === 'yes' ? { tunnel: true } : {}), ...(['yes', '-1'].includes(t.oneway) ? { oneway: true } : {}), ...(parseInt(t.lanes, 10) > 0 ? { lanes: parseInt(t.lanes, 10) } : {}) }); // 地下道不畫在地面上；單向道與車道數給標線用
    }
  }
}

// 多邊形關係形式的建築（例如科技與工程學院大樓 H207：外框加中庭）只取外框
for (const rel of relations) {
  const t = rel.tags;
  if (!t?.building || t.building === 'roof' || t.type !== 'multipolygon') continue;
  for (const poly of assembleRings(rel)) {
    if (poly.length < 3) continue;
    buildings.push({
      id: `r${rel.id}`,
      name: t.name ?? null,
      ref: t.ref ?? null,
      campus: /^H\d+/.test(t.ref ?? '') || inCampus(polygonCentroid(poly)),
      height: r1(buildingHeight(t)),
      roof: roofShape(t),
      poly,
    });
  }
}

// 多邊形關係形式的區域（例如操場）
for (const rel of relations) {
  const kind = rel.tags && AREA_KIND(rel.tags);
  if (!kind || rel.tags.type !== 'multipolygon') continue;
  for (const poly of assembleRings(rel)) {
    areas.push({ id: `r${rel.id}`, kind, name: rel.tags.name ?? null, poly });
  }
}

// 把建築分段指派給所在的建築；有分段的建築用分段來畫（OSM 3D 建築慣例）
for (const part of parts) {
  const c = polygonCentroid(part.poly);
  const owner = buildings.find((bd) => pointInPolygon(c, bd.poly));
  if (owner) (owner.parts ??= []).push(part);
}
for (const bd of buildings) {
  if (!bd.parts) continue;
  // 分段沒有一個從地面開始（只畫了上半部）時，補上建築本體當底座
  const lowest = Math.min(...bd.parts.map((p) => p.minH));
  if (lowest > 0) bd.parts.push({ poly: bd.poly, minH: 0, height: r1(Math.min(bd.height, lowest)), roof: 'flat' });
  bd.height = r1(Math.max(...bd.parts.map((p) => p.height)));
}

// 樹、斑馬線、路燈、紅綠燈
const nodeWays = new Map();
for (const road of ways.values()) {
  if (!CAR_ROADS.has(road.tags?.highway)) continue;
  road.nodes.forEach((id, i) => {
    if (!nodeWays.has(id)) nodeWays.set(id, []);
    nodeWays.get(id).push({ road, i });
  });
}
const crossings = [];
const lamps = [];
const signals = [];
const busStops = [];
const bikeStations = [];
for (const n of nodes.values()) {
  const t = n.tags;
  if (!t) continue;
  const p = project(n);
  if (t.natural === 'tree') trees.push(p);
  else if (t.highway === 'street_lamp') lamps.push(p);
  else if (t.highway === 'traffic_signals') signals.push(p);
  else if (t.highway === 'bus_stop' || (t.public_transport === 'platform' && t.bus === 'yes')) {
    if (!busStops.some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 8)) busStops.push({ p, name: t.name ?? '公車站' });
  } else if (t.amenity === 'bicycle_rental') bikeStations.push({ p, name: (t.name ?? 'YouBike').replace(/^YouBike2.0_/, '') });
  else if (t.highway === 'crossing' && nodeWays.has(n.id)) {
    const { road, i } = nodeWays.get(n.id)[0];
    const a = nodes.get(road.nodes[Math.max(0, i - 1)]);
    const c = nodes.get(road.nodes[Math.min(road.nodes.length - 1, i + 1)]);
    if (!a || !c) continue;
    const [ax, az] = project(a);
    const [cx, cz] = project(c);
    const len = Math.hypot(cx - ax, cz - az);
    if (len < 0.1) continue;
    const dir = [r1(((cx - ax) / len) * 100) / 100, r1(((cz - az) / len) * 100) / 100];
    if (crossings.some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 4)) continue;
    crossings.push({ p, dir, width: ROAD_WIDTH[road.tags.highway] ?? 8 });
  }
}

// 穿越道：斑馬線的長條沿著車道方向（垂直於穿越道），橫跨穿越道全長
for (const line of crossingWays) {
  const a = line[0];
  const c = line.at(-1);
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  if (len < 2) continue;
  const p = [r1((a[0] + c[0]) / 2), r1((a[1] + c[1]) / 2)];
  const across = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const dir = [r1(-across[1] * 100) / 100, r1(across[0] * 100) / 100];
  const i = crossings.findIndex((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 6);
  const entry = { p, dir, width: r1(len) };
  if (i >= 0) crossings[i] = entry; // 穿越道的方向與長度比節點推算的準
  else crossings.push(entry);
}

function sampleLine(line, step) {
  const out = [];
  let carry = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [x1, z1] = line[i];
    const [x2, z2] = line[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (let d = carry; d < len; d += step) out.push([r1(x1 + ((x2 - x1) * d) / len), r1(z1 + ((z2 - z1) * d) / len)]);
    carry = (carry - len) % step;
    if (carry < 0) carry += step;
  }
  return out;
}

// 起點：和平東路上最靠近行政大樓的位置（新生從校門進來）
const admin = buildings.find((x) => x.ref === 'H101');
let spawn = [0, 0];
if (admin) {
  const target = polygonCentroid(admin.poly);
  let best = null;
  for (const road of roads.filter((r) => /和平東路/.test(r.name ?? ''))) {
    const p = closestPointOnPolyline(target, road.line);
    const d = Math.hypot(p[0] - target[0], p[1] - target[1]);
    if (!best || d < best.d) best = { p, d };
  }
  if (best) spawn = best.p.map(r1);
}

const half = {
  x: r1(((b.maxlon - b.minlon) / 2) * M_PER_DEG_LON),
  z: r1(((b.maxlat - b.minlat) / 2) * M_PER_DEG_LAT),
};
const data = {
  meta: {
    source: 'OpenStreetMap',
    attribution: '© OpenStreetMap contributors',
    license: 'ODbL 1.0',
    center,
    bounds: { minX: -half.x, maxX: half.x, minZ: -half.z, maxZ: half.z },
    spawn,
    campusRings,
  },
  buildings,
  areas,
  roads,
  trees,
  crossings,
  lamps,
  signals,
  barriers,
  busStops,
  bikeStations,
};
fs.writeFileSync(output, JSON.stringify(data));
console.log(
  `建築 ${buildings.length}（校內 ${buildings.filter((x) => x.campus).length}，有分段 ${buildings.filter((x) => x.parts).length}）、分段 ${parts.length}、區域 ${areas.length}、道路 ${roads.length}、樹 ${trees.length}、斑馬線 ${crossings.length}、路燈 ${lamps.length}、紅綠燈 ${signals.length}、公車站 ${busStops.length}、YouBike ${bikeStations.length}、圍牆 ${barriers.length} → ${output}`,
);
