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
  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass') return 'park';
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest';
  if (t.leisure === 'recreation_ground' || (t.highway === 'pedestrian' && t.area === 'yes')) return 'plaza';
  return null;
};
const ROAD_WIDTH = {
  primary: 16, secondary: 14, tertiary: 11, unclassified: 8, residential: 7, living_street: 6,
  service: 5, pedestrian: 5, footway: 2.5, path: 2, steps: 2.5, cycleway: 2.5,
};

for (const way of ways.values()) {
  const t = way.tags;
  if (!t) continue;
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
      roads.push({ id: `w${way.id}`, name: t.name ?? null, kind: t.highway, width: ROAD_WIDTH[t.highway], line });
    }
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
};
fs.writeFileSync(output, JSON.stringify(data));
console.log(
  `建築 ${buildings.length}（校內 ${buildings.filter((x) => x.campus).length}）、區域 ${areas.length}、道路 ${roads.length}、校區外框 ${campusRings.length} 個 → ${output}`,
);
