import test from 'node:test';
import assert from 'node:assert/strict';
import { gaitFor, strideOf, STRIDES, PLAYER_SPEED } from '../src/logic/gait.js';
import { PEOPLE, PLAYER_MODEL } from '../src/logic/people.js';

const { walk: WALK_SPEED, run: RUN_SPEED, indoor: INDOOR } = PLAYER_SPEED;
const player = strideOf(PLAYER_MODEL);

test('每個人物模型都有量過的動作原速', () => {
  for (const { id } of PEOPLE) {
    assert.ok(STRIDES[id], id);
    assert.ok(STRIDES[id].run > STRIDES[id].walk);
  }
});

test('站著、走路、跑步依速度切換（主角一般 WASD 走 4 m/s 為走路，按 Shift 7 m/s 為跑步）', () => {
  assert.equal(gaitFor(0, player).clip, 'idle');
  assert.equal(gaitFor(0.05, player).clip, 'idle');
  assert.equal(gaitFor(NaN, player).clip, 'idle');
  assert.equal(gaitFor(1.3, player).clip, 'walk');
  assert.equal(gaitFor(WALK_SPEED, player).clip, 'walk');
  assert.equal(gaitFor(RUN_SPEED, player).clip, 'run');
});

test('主角室外、室內的走與跑，腳步都不滑', () => {
  for (const v of [WALK_SPEED, RUN_SPEED, WALK_SPEED * INDOOR, RUN_SPEED * INDOOR]) {
    const g = gaitFor(v, player, 'walk');
    assert.ok(g.slip < 0.01, `${v} 公尺/秒滑動 ${(g.slip * 100).toFixed(0)}%`);
  }
});

test('路人（1.0～1.5 公尺/秒）用走路動作且不滑', () => {
  for (const { id } of PEOPLE) {
    for (const v of [1.0, 1.25, 1.5]) {
      const g = gaitFor(v, strideOf(id));
      assert.equal(g.clip, 'walk', `${id} ${v}`);
      assert.ok(g.slip < 0.01, `${id} ${v} 公尺/秒滑動 ${(g.slip * 100).toFixed(0)}%`);
    }
  }
});

test('臨界速度附近不會每一格來回切換', () => {
  const v = player.walk * 1.6; // 介於改跑（1.7 倍）與改回走路（1.5 倍）之間
  assert.equal(gaitFor(v, player, 'walk').clip, 'walk');
  assert.equal(gaitFor(v, player, 'run').clip, 'run');
});

test('倍率有上下限', () => {
  const fast = gaitFor(50, player, 'run');
  assert.equal(fast.clip, 'run');
  assert.ok(fast.timeScale <= 2.6);
  assert.ok(fast.slip > 0.5);
  assert.ok(gaitFor(0.2, player).timeScale >= 0.35);
});
