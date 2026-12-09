// 資料完整性：確保資料檔改壞時 CI 會失敗
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPlaces, findPathToPlace, distanceToPlace, ARRIVE_DISTANCE } from '../src/logic/places.js';
import { createGrid, findPathTo, isWalkable, NAV_CELL_SIZE } from '../src/logic/nav.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const campus = load('campus.json');
const guide = load('guide.json');
const quests = load('quests.json');
const places = buildPlaces(campus, guide);
const grid = createGrid(campus.meta.bounds, NAV_CELL_SIZE, campus.buildings.map((b) => b.poly));

test('campus.json 有授權標示與合理的數量', () => {
  assert.match(campus.meta.attribution, /OpenStreetMap/);
  assert.ok(campus.buildings.length > 100);
  assert.ok(places.length >= 20, `校內地點只有 ${places.length} 個`);
});

test('每棟建築都是合法多邊形（至少 3 點、座標為有限數字、高度為正）', () => {
  for (const b of campus.buildings) {
    assert.ok(b.poly.length >= 3, b.id);
    assert.ok(b.poly.every(([x, z]) => Number.isFinite(x) && Number.isFinite(z)), b.id);
    assert.ok(b.height > 0, b.id);
  }
});

test('guide.json 的每個代號都對得到真實建築', () => {
  const ids = new Set(places.map((p) => p.id));
  for (const ref of Object.keys(guide.places)) assert.ok(ids.has(ref), `guide 裡的 ${ref} 找不到建築`);
});

test('每個地點都有分類和介紹，分類在允許清單內', () => {
  for (const p of places) {
    assert.ok(guide.categories.includes(p.category) || p.category === '其他', `${p.id} 分類 ${p.category}`);
    assert.ok(p.summary.length > 0);
  }
});

test('任務 id 不重複，目標都是存在的地點', () => {
  const ids = new Set(places.map((p) => p.id));
  assert.equal(new Set(quests.map((q) => q.id)).size, quests.length);
  for (const q of quests) {
    assert.ok(q.targets.length > 0, q.id);
    assert.ok(['all', 'any'].includes(q.mode), q.id);
    for (const t of q.targets) assert.ok(ids.has(t), `任務 ${q.id} 的目標 ${t} 不存在`);
  }
});

test('起點可以站立', () => {
  assert.equal(isWalkable(grid, campus.meta.spawn), true);
});

test('從起點走得到每個任務目標（任務不會卡關）', () => {
  const targets = new Set(quests.flatMap((q) => q.targets));
  for (const id of targets) {
    const place = places.find((p) => p.id === id);
    const path = findPathToPlace(grid, campus.meta.spawn, place, findPathTo);
    assert.ok(path && distanceToPlace(path.at(-1), place) <= ARRIVE_DISTANCE, `${id} 終點不在抵達範圍內`);
    assert.ok(path, `走不到 ${id} ${place.name}`);
  }
});
