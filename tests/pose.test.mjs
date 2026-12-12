import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAnimePose, blinkWeight } from '../src/logic/pose.js';

test('站立時雙臂自然垂下（不是 T-pose）、雙腿微開垂直不內夾', () => {
  const pose = computeAnimePose({ phase: 0, clock: 0, moveBlend: 0, runBlend: 0 });
  assert.ok(pose.bones.J_Bip_L_UpperArm[2] > 1.3, '左臂應自然貼身垂放 (+Z)');
  assert.ok(pose.bones.J_Bip_R_UpperArm[2] < -1.3, '右臂應自然貼身垂放 (-Z)');
  assert.equal(pose.bones.J_Bip_L_UpperLeg[0], 0);
  assert.equal(pose.bones.J_Bip_R_UpperLeg[0], 0);
  assert.ok(pose.bones.J_Bip_L_UpperLeg[2] < 0, '左腿微往外側 (-X) 開立');
  assert.ok(pose.bones.J_Bip_R_UpperLeg[2] > 0, '右腿微往外側 (+X) 開立');
});

test('走路與跑步時手腳反向擺動，膝蓋只往後彎（<= 0）', () => {
  const walk = computeAnimePose({ phase: Math.PI / 2, clock: 1, moveBlend: 1, runBlend: 0 });
  const run = computeAnimePose({ phase: Math.PI / 2, clock: 1, moveBlend: 1, runBlend: 1 });
  // 左腿向前抬時，右臂向前擺、左臂向後擺
  assert.ok(walk.bones.J_Bip_L_UpperLeg[0] > 0.3);
  assert.ok(walk.bones.J_Bip_R_UpperLeg[0] < -0.3);
  assert.ok(walk.bones.J_Bip_R_UpperArm[0] > 0.2);
  assert.ok(walk.bones.J_Bip_L_UpperArm[0] < -0.2);
  // 跑步幅度比走路大，且軀幹前傾更明顯
  assert.ok(run.bones.J_Bip_L_UpperLeg[0] > walk.bones.J_Bip_L_UpperLeg[0]);
  assert.ok(run.bones.J_Bip_C_Spine[0] < walk.bones.J_Bip_C_Spine[0]);
  // 任何相位下膝蓋都不會往前反折（rx <= 0）
  for (let i = 0; i < 32; i++) {
    const p = computeAnimePose({ phase: (i / 32) * Math.PI * 2, clock: i * 0.1, moveBlend: 1, runBlend: 1 });
    assert.ok(p.bones.J_Bip_L_LowerLeg[0] <= 0);
    assert.ok(p.bones.J_Bip_R_LowerLeg[0] <= 0);
  }
});

test('揮手動作會把右臂舉高且隨時間左右擺動', () => {
  const a = computeAnimePose({ phase: 0, clock: 0.0, moveBlend: 0, runBlend: 0, waveBlend: 1 });
  const b = computeAnimePose({ phase: 0, clock: 0.2, moveBlend: 0, runBlend: 0, waveBlend: 1 });
  assert.ok(a.bones.J_Bip_R_UpperArm[2] > 0.4, '揮手時右臂舉高');
  assert.notEqual(a.bones.J_Bip_R_LowerArm[2], b.bones.J_Bip_R_LowerArm[2], '前臂應左右揮動');
});

test('眨眼權重在 0～1 之間，平時張眼、週期性閉眼', () => {
  let maxBlink = 0;
  let zeros = 0;
  for (let t = 0; t < 10; t += 0.04) {
    const w = blinkWeight(t, 3);
    assert.ok(w >= 0 && w <= 1);
    if (w > maxBlink) maxBlink = w;
    if (w === 0) zeros++;
  }
  assert.ok(maxBlink > 0.8, '週期內應完整眨眼');
  assert.ok(zeros > 100, '大多數時間應張眼');
});
