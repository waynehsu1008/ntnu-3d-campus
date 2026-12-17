import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { floorNum, floorLabel, floorName, floorList, floorDoors, searchUnits, unitInterior, withPlans } from '../src/logic/floors.js';
import { buildFloorLayout, nearestDoor, doorFront } from '../src/logic/floorplan.js';
import { parseSchedule } from '../src/logic/rooms.js';
import { roomColliders, blocked, moveCircle } from '../src/logic/collision.js';
import { interiorObstacles, interiorBounds, INTERIOR_TYPES } from '../src/logic/interior.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const data = load('floors.json');
const rooms = load('rooms.json');
const campus = load('campus.json');

test('樓層標籤：B2、B1、1、10 的轉換與排序', () => {
  assert.equal(floorNum('B2'), -2);
  assert.equal(floorNum('10'), 10);
  assert.equal(floorLabel(-1), 'B1');
  assert.deepEqual(floorList(data.buildings.H203, 11), [-2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // 科工、機械大樓改用現場平面圖：含 1.5F 夾層與科工的 TD 區
  const merged = withPlans(data, load('plans.json'));
  assert.deepEqual(floorList(merged.buildings.H208, 8), [1, 1.5, 2, 3, 4, 5]);
  assert.deepEqual(floorList(merged.buildings.H207, 6), [1, 2, 3, 4, 5, 1001, 1002, 1003, 1004]);
  assert.equal(floorLabel(1002), 'TD2');
  assert.equal(floorNum('TD2'), 1002);
  assert.equal(floorName(1002), 'TD 區 2F');
  assert.equal(floorName(1.5), '1.5F');
  assert.equal(floorName(-1), 'B1');
  // 平面圖的房間找得到：TC115 在機械大樓 1F、TD101 汽車工場在 TD 區 1F
  assert.deepEqual(searchUnits(merged, 'TC115 機電')[0], { placeId: 'H208', floor: 1, label: 'TC115 機電系 先進CNC工具機實習區', kind: 'unit' });
  assert.equal(searchUnits(merged, 'TB310')[0]?.placeId, 'H207');
  assert.equal(searchUnits(merged, 'TB-310')[0]?.label.startsWith('TB310'), true);
  assert.equal(searchUnits(merged, '汽車工場')[0].floor, 1001);
  assert.deepEqual(floorList(data.buildings.H108, 11), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], '誠大樓以分佈圖的 10 層為準');
  assert.deepEqual(floorList(data.buildings.H112, 7), [1, 2, 3, 4, 5, 6, 7], '只列部分樓層的補到推算樓層');
  assert.deepEqual(floorList(undefined, 3), [1, 2, 3]);
});

test('每棟都對得到地圖上的建築；教室編號的大樓字首與樓層和所在位置一致', () => {
  const prefixes = Object.keys(rooms.buildings);
  for (const [id, entry] of Object.entries(data.buildings)) {
    assert.ok(campus.buildings.some((b) => b.ref === id), `${id} 不在地圖裡`);
    assert.ok(data.sources[entry.source], `${id} 沒有出處`);
    for (const [label, f] of Object.entries(entry.floors)) {
      assert.ok(/^(B\d|\d{1,2})$/.test(label), `${id} 樓層 ${label}`);
      for (const code of f.rooms ?? []) {
        const room = parseSchedule(code, prefixes)?.room;
        assert.ok(room, `${code} 解析不出來`);
        assert.equal(rooms.buildings[room.prefix].place, id, `${code} 放錯大樓`);
        assert.equal(room.floor, floorNum(label), `${code} 放錯樓層`);
      }
    }
  }
});

test('每一層的門：教室在前、單位不重複', () => {
  const doors = floorDoors(data.buildings.H108, 4);
  assert.deepEqual(doors.map((d) => d.label), ['誠401', '誠402', '公民教育與活動領導學系']);
  assert.deepEqual(floorDoors(data.buildings.H108, 99), []);
});

test('找處室：註冊組在行政大樓 1 樓、英語學系在誠大樓、勤301', () => {
  const reg = searchUnits(data, '註冊組')[0];
  assert.equal(reg.placeId, 'H101');
  assert.equal(reg.floor, 1);
  const eng = searchUnits(data, '英語學系');
  assert.ok(eng.length >= 2 && eng.every((h) => h.placeId === 'H108'));
  assert.deepEqual(searchUnits(data, '勤301')[0], { placeId: 'H109', floor: 3, label: '勤301', kind: 'room' });
  assert.equal(searchUnits(data, '學')[0], undefined, '一個字不搜');
  assert.ok(searchUnits(data, '臺灣史').length === 1 && searchUnits(data, '台灣史').length === 1, '臺／台都找得到');
});

test('單位門後的室內類型都存在', () => {
  for (const entry of Object.values(data.buildings)) {
    for (const f of Object.values(entry.floors)) {
      for (const name of f.units ?? []) {
        const t = unitInterior(name);
        assert.ok(t === null || INTERIOR_TYPES.includes(t), `${name} → ${t}`);
      }
    }
  }
  assert.equal(unitInterior('202演講廳'), 'auditorium');
  assert.equal(unitInterior('停車場'), null);
});

test('照分佈圖畫的每一層：門牌齊全、目標門有標示、出生點與每扇門都走得到', () => {
  for (const [id, entry] of Object.entries(data.buildings)) {
    const b = campus.buildings.find((x) => x.ref === id);
    for (const floor of floorList(entry, Math.round(b.height / 3.6))) {
      const entries = floorDoors(entry, floor);
      const L = buildFloorLayout({ floor, floorLabel: floorLabel(floor), floors: floorList(entry, 1), buildingName: b.name, length: 40, entries, targetLabel: entries[0]?.label ?? null });
      assert.deepEqual(L.doors.map((d) => d.code), entries.map((e) => e.label), `${id} ${floor}F`);
      if (entries.length) assert.equal(L.doors.filter((d) => d.target).length, 1);
      const room = roomColliders(interiorObstacles(L), interiorBounds(L));
      assert.equal(blocked(room, L.spawn, 0.3), false, `${id} ${floor}F 出生點卡住`);
      for (const d of L.doors) {
        let p = L.spawn;
        const goal = doorFront(d);
        for (const wp of [[p[0], 0], [goal[0], 0], goal]) {
          for (let t = 0; t < 40 && Math.hypot(wp[0] - p[0], wp[1] - p[1]) > 0.1; t += 1 / 60) {
            const dist = Math.hypot(wp[0] - p[0], wp[1] - p[1]);
            const step = Math.min(dist, 2 / 60);
            p = moveCircle(room, p, [((wp[0] - p[0]) / dist) * step, ((wp[1] - p[1]) / dist) * step], 0.3);
          }
        }
        assert.equal(nearestDoor(L, p)?.code, d.code, `${id} ${floor}F 走不到 ${d.code}`);
      }
    }
  }
});

test('平面圖照片：照現場平面圖做的每一層都有照片檔，而且照片沒有帶 EXIF（拍攝地點等資訊）', async () => {
  const { planPhoto } = await import('../src/logic/floors.js');
  const plansData = JSON.parse(fs.readFileSync(new URL('../src/data/plans.json', import.meta.url), 'utf8'));
  let n = 0;
  for (const [id, b] of Object.entries(plansData.buildings)) {
    for (const key of Object.keys(b.floors)) {
      const url = new URL(`../${planPhoto(id, key)}`, import.meta.url);
      assert.ok(fs.existsSync(url), `${id} ${key} 沒有照片`);
      const buf = fs.readFileSync(url);
      assert.equal(buf[0], 0xff, `${id} ${key} 不是 JPEG`);
      assert.equal(buf.includes(Buffer.from('Exif\0\0')), false, `${id} ${key} 還帶著 EXIF`);
      n++;
    }
  }
  assert.equal(n, 15);
});
