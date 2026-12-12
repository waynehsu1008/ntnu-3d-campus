import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCrosswalkZones,
  pointInCrosswalkZone,
  checkRedLightViolation,
  hitMovingVehicle,
  pickTrafficScold,
  stopLineSpots,
  shouldStopAtLine,
} from '../src/logic/trafficRule.js';

test('buildCrosswalkZones 將跨分隔島的兩段同向斑馬線合併為單一完整穿越區', () => {
  // 模擬和平東路同一處南北兩段斑馬線（中間隔著分隔島）
  const crossings = [
    { p: [0, -8], dir: [1, 0], length: 7, width: 3 },
    { p: [0, 8], dir: [1, 0], length: 7, width: 3 },
  ];
  const zones = buildCrosswalkZones(crossings);
  assert.equal(zones.length, 1, '非兩段式斑馬線應合併為同一完整區域');
  assert.ok(zones[0].halfLength > 10);
  // 馬路中間原本的分隔島也算在同一個穿越區內，不會在中間重新觸發
  assert.ok(pointInCrosswalkZone([0, 0], zones[0]));
});

test('checkRedLightViolation 在紅燈踏入時退回外側人行道，綠燈走進或走到一半變紅燈不退回', () => {
  const zones = buildCrosswalkZones([
    { p: [0, -8], dir: [1, 0], length: 7, width: 3 },
    { p: [0, 8], dir: [1, 0], length: 7, width: 3 },
  ]);
  // axis = 'ew'，clockT = 20 時東西向汽車綠燈 → 行人紅燈
  const hit = checkRedLightViolation({ pos: [0, 11], prevPos: [0, 13], zones, clockT: 20 });
  assert.ok(hit, '紅燈剛踏入應判定違規');
  assert.ok(hit.retreatPos[1] > 11.5, '應退回到原本那一側（北側）外側人行道，而非馬路中間');

  // 已經在斑馬線裡面走到一半才變紅燈，不算新踏入違規
  const mid = checkRedLightViolation({ pos: [0, 0], prevPos: [0, 2], zones, clockT: 20 });
  assert.equal(mid, null);

  // clockT = 2 時東西向汽車紅燈 → 行人綠燈，可正常通行
  const green = checkRedLightViolation({ pos: [0, 11], prevPos: [0, 13], zones, clockT: 2 });
  assert.equal(green, null);
});

test('hitMovingVehicle 僅對行駛中或剛煞停之活躍車輛觸發碰撞並算出側向彈開位移', () => {
  const cars = [
    { pos: [0, 0], heading: 0, len: 4, width: 1.8, speed: 6, kind: 'car' },
    { pos: [10, 0], heading: 0, len: 4, width: 1.8, speed: 0, active: false, kind: 'car' },
    { pos: [20, 0], heading: 0, len: 4, width: 1.8, speed: 0, active: true, kind: 'scooter' },
  ];
  const hit = hitMovingVehicle([0.5, 0], cars);
  assert.ok(hit);
  assert.ok(hit.push[0] > 0.5, '應往車輛右側彈開');
  assert.equal(hitMovingVehicle([10.5, 0], cars), null, '靜止等待紅燈的車不算撞到');
  assert.ok(hitMovingVehicle([20.2, 0], cars), '因玩家衝出剛急煞停的活躍車輛也應觸發開罵');
});

test('pickTrafficScold 依車種與騎車狀態回傳被罵台詞', () => {
  const c = pickTrafficScold('car', { count: 0 });
  const s = pickTrafficScold('scooter', { count: 1 });
  const b = pickTrafficScold('car', { riding: true, count: 0 });
  assert.equal(c.speaker, '汽車駕駛');
  assert.equal(s.speaker, '機車騎士');
  assert.ok(b.text.includes('YouBike'));
});

test('stopLineSpots 與 shouldStopAtLine 讓車輛停在斑馬線前的停止線後方', () => {
  const roads = [{ kind: 'secondary', width: 14, line: [[-50, 0], [50, 0]] }];
  const crossings = [{ p: [0, 0], dir: [1, 0], width: 3 }];
  const signals = [[0, -8], [0, 8]];
  const spots = stopLineSpots(crossings, roads, signals);
  assert.ok(spots.length >= 2, '應找出雙向停止線位置');
  const [sx, sz] = spots[0];
  // 假設車子在停止線後方（車長 4m，車中心離停止線 3.2m）應停下
  assert.equal(shouldStopAtLine([sx - 3.2, sz], [1, 0], 4, spots), true);
  // 已經越過停止線則不再阻擋（避免卡在斑馬線上）
  assert.equal(shouldStopAtLine([sx + 1.0, sz], [1, 0], 4, spots), false);
});
