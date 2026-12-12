import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPois, searchPois, nearestPoi, findPathToPoi, POI_KINDS } from '../src/logic/poi.js';
import { createGrid, findPathTo, NAV_CELL_SIZE } from '../src/logic/nav.js';
import { campusBarriers } from '../src/logic/collision.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const campus = read('../src/data/campus.json');
const poiData = read('../src/data/poi.json');
const pois = buildPois(campus, poiData);

test('poi.json 保留 OpenStreetMap 授權標示，座標皆在地圖範圍內', () => {
  assert.match(poiData.meta.attribution, /OpenStreetMap/);
  assert.match(poiData.meta.license, /ODbL/);
  const b = campus.meta.bounds;
  assert.ok(poiData.items.length >= 15);
  for (const item of poiData.items) {
    assert.ok(POI_KINDS[item.kind], `未知類型：${item.kind}`);
    assert.ok(item.name.length > 0);
    assert.ok(Number.isFinite(item.p[0]) && Number.isFinite(item.p[1]));
    assert.ok(item.p[0] >= b.minX && item.p[0] <= b.maxX);
    assert.ok(item.p[1] >= b.minZ && item.p[1] <= b.maxZ);
  }
});

test('buildPois 涵蓋 6 類生活機能（ATM、郵局、便利商店、餐飲、公車站、YouBike）', () => {
  const kinds = new Set(pois.map((p) => p.kind));
  for (const k of Object.keys(POI_KINDS)) assert.ok(kinds.has(k), `缺少類別 ${k}`);
});

test('searchPois 支援中文類別、別名與店名，並依距離排序', () => {
  const atms = searchPois(pois, 'ATM', { from: campus.meta.spawn });
  assert.ok(atms.length >= 2);
  assert.ok(atms.every((p) => p.kind === 'atm'));
  // 距離應由近到遠（同分數）
  const d0 = Math.hypot(atms[0].p[0] - campus.meta.spawn[0], atms[0].p[1] - campus.meta.spawn[1]);
  const d1 = Math.hypot(atms[1].p[0] - campus.meta.spawn[0], atms[1].p[1] - campus.meta.spawn[1]);
  assert.ok(d0 <= d1);

  assert.ok(searchPois(pois, '便利商店').some((p) => p.kind === 'convenience'));
  assert.ok(searchPois(pois, '全家').some((p) => /全家/.test(p.name)));
  assert.ok(searchPois(pois, '郵局').some((p) => /郵局/.test(p.name)));
  assert.ok(searchPois(pois, 'YouBike').some((p) => p.kind === 'bike'));
  assert.ok(searchPois(pois, '公車').some((p) => p.kind === 'bus'));
  assert.deepEqual(searchPois(pois, ''), []);
});

test('nearestPoi 命中距離內最近點，超出距離回傳 null', () => {
  const target = pois[0];
  assert.equal(nearestPoi(pois, [target.p[0] + 1, target.p[1] - 1], 5)?.id, target.id);
  assert.equal(nearestPoi(pois, [9999, 9999], 10), null);
});

test('從起點走得到每一個範圍內的生活機能點', () => {
  const barriers = campusBarriers(campus);
  const grid = createGrid(campus.meta.bounds, NAV_CELL_SIZE, barriers.polygons, barriers.lines);
  const b = campus.meta.bounds;
  // 排除落在邊界外的公車站（例如古亭捷運站羅斯福路站牌在 bounds 外）
  const inBoundsPois = pois.filter(({ p }) => p[0] >= b.minX + 5 && p[0] <= b.maxX - 5 && p[1] >= b.minZ + 5 && p[1] <= b.maxZ - 5);
  assert.ok(inBoundsPois.length >= 25);
  for (const poi of inBoundsPois) {
    const path = findPathToPoi(grid, campus.meta.spawn, poi, findPathTo);
    assert.ok(path, `從起點走不到 ${poi.name} (${poi.id})`);
  }
});
