import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIT_DISTANCE,
  BIKE_STATION_DISTANCE,
  nearestBench,
  nearestBikeStation,
  parkedBikeSpot,
  nearestParkedBike,
  promptForOutdoor,
} from '../src/logic/interact.js';

test('nearestBench 找出距離最近且在範圍內的長椅並計算座點', () => {
  const benches = [
    { p: [10, 0], heading: 0 },
    { p: [1, 1], heading: Math.PI / 2 },
  ];
  const hit = nearestBench([0.2, 1], benches);
  assert.ok(hit);
  assert.equal(hit.bench, benches[1]);
  assert.ok(Math.abs(hit.seatPos[0] - 1.06) < 1e-6);
  assert.ok(Math.abs(hit.seatPos[1] - 1) < 1e-6);
  assert.equal(nearestBench([100, 100], benches, SIT_DISTANCE), null);
});

test('nearestBikeStation 找出最近 YouBike 站，超出範圍回傳 null', () => {
  const stations = [
    { name: '師大路口', p: [2, 3] },
    { name: '圖書館前', p: [20, 0] },
  ];
  const hit = nearestBikeStation([0, 3], stations);
  assert.ok(hit);
  assert.equal(hit.station.name, '師大路口');
  assert.equal(nearestBikeStation([0, 30], stations, BIKE_STATION_DISTANCE), null);
});

test('promptForOutdoor 依優先順序回傳互動提示', () => {
  assert.deepEqual(promptForOutdoor({ sitting: true, nearDoor: { place: { name: '誠大樓' } } }), { kind: 'stand', label: '起身' });
  assert.deepEqual(promptForOutdoor({ nearDoor: { place: { name: '行政大樓' }, entrance: { name: '大門' } } }), {
    kind: 'door',
    label: '進入',
    detail: '大門',
  });
  assert.deepEqual(promptForOutdoor({ riding: false, nearBikeStation: { station: { name: '師大' } } }), {
    kind: 'rideBike',
    label: '借 YouBike',
    detail: '師大',
  });
  assert.deepEqual(promptForOutdoor({ riding: true, nearBikeStation: { station: { name: '師大' } } }), {
    kind: 'returnBike',
    label: '還車',
    detail: '師大',
  });
  assert.deepEqual(promptForOutdoor({ riding: true }), { kind: 'dismount', label: '停放下車' });
  assert.equal(promptForOutdoor({ riding: true, moving: true }), null);
  assert.deepEqual(promptForOutdoor({ nearParkedBike: { bike: { p: [0, 0] } } }), { kind: 'remount', label: '騎上 YouBike' });
  assert.deepEqual(promptForOutdoor({ nearBench: { bench: {} } }), { kind: 'sit', label: '坐下' });
  assert.deepEqual(promptForOutdoor({ nearWalker: {} }), { kind: 'talk', label: '聊天' });
  assert.equal(promptForOutdoor({}), null);
});

test('parkedBikeSpot 與 nearestParkedBike 停放與偵測路邊單車', () => {
  const spot = parkedBikeSpot([10, 20], 0);
  assert.ok(spot.p[0] > 10.5);
  assert.ok(nearestParkedBike([10.5, 20], spot));
  assert.equal(nearestParkedBike([20, 20], spot), null);
});
