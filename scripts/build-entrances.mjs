// 把 OpenStreetMap 的入口點（entrance=*）轉成 src/data/entrances.json
// 用法：node scripts/build-entrances.mjs <Overpass 匯出的 json> [輸出路徑]
// 查詢（範圍同 campus.json）：node["entrance"](25.0235,121.5245,25.0285,121.5315); out body;
// 資料來源：© OpenStreetMap contributors（ODbL 1.0）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const input = process.argv[2];
const output = process.argv[3] ?? path.join(here, '..', 'src', 'data', 'entrances.json');
if (!input) {
  console.error('用法：node scripts/build-entrances.mjs <Overpass json> [輸出路徑]');
  process.exit(1);
}

const osm = JSON.parse(fs.readFileSync(input, 'utf8'));
const campus = JSON.parse(fs.readFileSync(path.join(here, '..', 'src', 'data', 'campus.json'), 'utf8'));
// 投影方式與 build-campus-data.mjs 相同（以 campus.json 的中心點為原點，x 向東、z 向南）
const { lat, lon } = campus.meta.center;
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LON = 111_320 * Math.cos((lat * Math.PI) / 180);
const r1 = (v) => Math.round(v * 10) / 10;

const entrances = osm.elements
  .filter((e) => e.type === 'node' && e.tags?.entrance)
  .map((e) => ({
    id: e.id,
    p: [r1((e.lon - lon) * M_PER_DEG_LON), r1(-(e.lat - lat) * M_PER_DEG_LAT)],
    kind: e.tags.entrance === 'main' ? 'main' : 'yes',
    ...(e.tags.access ? { access: e.tags.access } : {}),
  }))
  .sort((a, b) => a.id - b.id);

const data = {
  meta: {
    source: 'OpenStreetMap（entrance=*）',
    attribution: '© OpenStreetMap contributors',
    license: 'ODbL 1.0',
    fetched: osm.osm3s?.timestamp_osm_base ?? null,
  },
  entrances,
};
// 一個入口一行，方便看 diff
const body = entrances.map((e) => '  ' + JSON.stringify(e)).join(',\n');
fs.writeFileSync(output, `{"meta":${JSON.stringify(data.meta)},\n "entrances":[\n${body}\n]}\n`);
console.log(`寫入 ${entrances.length} 個入口到 ${output}`);
