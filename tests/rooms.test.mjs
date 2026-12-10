import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSchedule, describeRoom, periodTime, floorsFromHeight, knownSerials, prefixOf } from '../src/logic/rooms.js';
import { buildFloorLayout, nearestDoor, doorFront, CORRIDOR } from '../src/logic/floorplan.js';
import { roomColliders, blocked, moveCircle } from '../src/logic/collision.js';
import { interiorObstacles, interiorBounds } from '../src/logic/interior.js';

const data = JSON.parse(fs.readFileSync(new URL('../src/data/rooms.json', import.meta.url), 'utf8'));
const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
const P = Object.keys(data.buildings);
const placeOf = (id) => campus.buildings.find((b) => b.ref === id);

test('解析教室代號：有連字號、沒連字號、帶字母、地下室、全形', () => {
  const r = (t) => parseSchedule(t, P)?.room;
  assert.deepEqual(r('誠306'), { prefix: '誠', floor: 3, floorLabel: '3', serial: '06', code: '誠306' });
  assert.deepEqual(r('誠1-01'), { prefix: '誠', floor: 1, floorLabel: '1', serial: '01', code: '誠101' });
  assert.equal(r('綜1001').floor, 10);
  assert.equal(r('綜10-01').code, '綜1001');
  assert.deepEqual(r('正402A'), { prefix: '正', floor: 4, floorLabel: '4', serial: '02A', code: '正402A' });
  assert.equal(r('正 4-02A').code, '正402A');
  assert.equal(r('教B101').floor, -1);
  assert.equal(r('誠３０６').code, '誠306'); // 全形數字
  assert.equal(r('教 402').code, '教402'); // 地理系課表的寫法
});

test('解析整段課表：星期、節次、校區', () => {
  const p = parseSchedule('一 1-2 本部 誠1-01', P);
  assert.equal(p.day, '一');
  assert.deepEqual(p.periods, ['1', '2']);
  assert.equal(p.campus, '本部');
  assert.equal(p.room.code, '誠101');
  assert.deepEqual(parseSchedule('四 9-11 本部 教室自排', P).selfArranged, true);
  assert.equal(parseSchedule('五A-B 本部 綜1001', P).periods.join('-'), 'A-B');
  assert.equal(periodTime(['1', '2'], data.periods), '08:10–10:00');
  assert.equal(periodTime(['A', 'D'], data.periods), '18:40–22:15');
});

test('不是教室代號的文字回傳 null（交給一般搜尋）', () => {
  for (const t of ['圖書館', 'H202', '行政', '', '誠', '誠大樓', '306']) assert.equal(parseSchedule(t, P), null, t);
});

test('每筆已知教室都有出處，代號解析得出來、樓層不超過大樓', () => {
  for (const r of data.rooms) {
    assert.ok(data.sources[r.source], `${r.code} 沒有出處`);
    const p = parseSchedule(r.code, P);
    assert.ok(p?.room, r.code);
    const b = data.buildings[p.room.prefix];
    assert.equal(b.confirmed, true, `${r.code} 的大樓代號還沒確認`);
    const place = placeOf(b.place);
    assert.ok(place, `${b.place} 不在地圖裡`);
    assert.ok(p.room.floor <= floorsFromHeight(place.height), `${r.code} 超過 ${place.name} 推算的樓層`);
  }
  // 有網址的要是 https；使用者提供的校方圖檔沒有網址，要寫清楚是誰提供、什麼時候
  for (const s of Object.values(data.sources)) {
    if (s.url === null) assert.match(s.says, /使用者提供/);
    else assert.match(s.url, /^https:\/\//);
  }
});

test('結果說明：已知教室附出處；推測的大樓代號要提醒；其他校區與自排教室', () => {
  const ok = describeRoom(parseSchedule('一 1-2 本部 誠1-01', P), data, placeOf);
  assert.equal(ok.ok, true);
  assert.equal(ok.placeId, 'H108');
  assert.equal(ok.floor, 1);
  assert.ok(ok.lines.some((l) => l.includes('08:10–10:00')));
  assert.ok(ok.lines.some((l) => l.includes('出處')));
  const guess = describeRoom(parseSchedule('普201', P), data, placeOf);
  assert.equal(guess.ok, true);
  assert.ok(guess.lines.some((l) => l.includes('推測')));
  assert.equal(describeRoom(parseSchedule('三 3-4 公館 誠101', P), data, placeOf).ok, false);
  assert.match(describeRoom(parseSchedule('四 9-11 本部 11111', P), data, placeOf).lines.join(), /系所/);
  assert.match(describeRoom(parseSchedule('正909', P), data, placeOf).lines.join(), /可能不存在/);
  assert.equal(describeRoom(null, data, placeOf).ok, false);
});

test('反查與已知教室清單', () => {
  assert.equal(prefixOf(data, 'H107'), '正');
  assert.deepEqual(knownSerials(data, '正', 1), ['01', '02', '03', '04', '05', '06']);
  assert.deepEqual(knownSerials(data, '正', 4), ['02A']);
});

// ---------- 樓層走廊 ----------
const layoutOf = (o) => buildFloorLayout({ prefix: '正', floor: 1, floors: 5, buildingName: '正大樓', length: 40, ...o });

test('走廊：已知教室與目標教室一定有門，門牌照課表編號，門不重疊', () => {
  const L = layoutOf({ known: knownSerials(data, '正', 1), target: '03' });
  const codes = L.doors.map((d) => d.code);
  for (const c of ['正101', '正102', '正103', '正104', '正105', '正106']) assert.ok(codes.includes(c), c);
  assert.equal(new Set(codes).size, codes.length, '門牌重複');
  assert.equal(L.doors.find((d) => d.target).code, '正103');
  for (const side of [-1, 1]) {
    const xs = L.doors.filter((d) => d.side === side).map((d) => d.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 2, '門太近');
  }
  // 出口附近不放門
  assert.ok(L.doors.every((d) => d.side < 0 || Math.abs(d.x) > 4.5));
});

test('走廊：帶字母或編號很大的教室會把走廊加長', () => {
  const L = buildFloorLayout({ prefix: '正', floor: 4, floors: 5, buildingName: '正大樓', length: 26, known: ['02A'], target: '18' });
  const codes = L.doors.map((d) => d.code);
  assert.ok(codes.includes('正402A'));
  assert.ok(codes.includes('正418'));
  assert.ok(L.width > 26);
});

test('走廊：出生點站得住，從出生點走得到每一扇門、也走得到出口', () => {
  for (const o of [{ floor: 1 }, { floor: 3, floorLabel: '3', target: '06' }, { length: 56, floor: 2, floorLabel: '2' }]) {
    const L = layoutOf(o);
    const room = roomColliders(interiorObstacles(L), interiorBounds(L));
    assert.equal(blocked(room, L.spawn, 0.3), false, '出生點卡住');
    for (const goal of [...L.doors.map(doorFront), L.exit]) {
      let p = L.spawn;
      // 先走到走廊中線，再沿中線走，最後轉向目標（模擬點地面自動走路）
      for (const wp of [[p[0], 0], [goal[0], 0], goal]) {
        for (let t = 0; t < 30 && Math.hypot(wp[0] - p[0], wp[1] - p[1]) > 0.1; t += 1 / 60) {
          const d = Math.hypot(wp[0] - p[0], wp[1] - p[1]);
          const step = Math.min(d, 2 / 60);
          p = moveCircle(room, p, [((wp[0] - p[0]) / d) * step, ((wp[1] - p[1]) / d) * step], 0.3);
        }
      }
      assert.ok(Math.hypot(goal[0] - p[0], goal[1] - p[1]) < 0.7, `走不到 ${goal}，停在 ${p}`);
    }
  }
});

test('走廊：站在門口才會偵測到那扇門', () => {
  const L = layoutOf({});
  const d = L.doors[2];
  assert.equal(nearestDoor(L, doorFront(d)).code, d.code);
  assert.equal(nearestDoor(L, [d.x + 3, 0]), null);
  assert.equal(L.depth, CORRIDOR.depth);
});
