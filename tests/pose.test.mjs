import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAnimePose, blinkWeight, cadenceHz, solveLegIK } from '../src/logic/pose.js';

test('站立時雙臂自然垂下（不是 T-pose）、雙腿微開垂直不內夾', () => {
  const pose = computeAnimePose({ phase: 0, clock: 0, moveBlend: 0, runBlend: 0 });
  assert.ok(pose.bones.J_Bip_L_UpperArm[2] > 1.35, '左臂應自然貼身垂放 (+Z)');
  assert.ok(pose.bones.J_Bip_R_UpperArm[2] < -1.35, '右臂應自然貼身垂放 (-Z)');
  assert.equal(pose.bones.J_Bip_L_UpperLeg[0], 0);
  assert.equal(pose.bones.J_Bip_R_UpperLeg[0], 0);
  assert.ok(pose.bones.J_Bip_L_UpperLeg[2] < 0, '左腿微往外側 (-X) 開立');
  assert.ok(pose.bones.J_Bip_R_UpperLeg[2] > 0, '右腿微往外側 (+X) 開立');
});

test('走路與跑步時手腳反向擺動，膝蓋不反折且跑步落地維持屈膝緩衝', () => {
  // phase = 0：左腿向前跨出、右腿在後；此時右臂向前擺、左臂向後擺
  const walk = computeAnimePose({ phase: 0, clock: 1, moveBlend: 1, runBlend: 0 });
  const run = computeAnimePose({ phase: 0, clock: 1, moveBlend: 1, runBlend: 1 });
  assert.ok(walk.bones.J_Bip_L_UpperLeg[0] > 0.25);
  assert.ok(walk.bones.J_Bip_R_UpperLeg[0] < -0.2);
  assert.ok(walk.bones.J_Bip_R_UpperArm[0] > 0.15);
  assert.ok(walk.bones.J_Bip_L_UpperArm[0] < -0.15);

  // 跑步幅度與軀幹前傾大於走路，且手肘緊實彎曲、手指握拳
  assert.ok(run.bones.J_Bip_L_UpperLeg[0] > walk.bones.J_Bip_L_UpperLeg[0]);
  assert.ok(run.bones.J_Bip_C_Spine[0] < walk.bones.J_Bip_C_Spine[0]);
  assert.ok(run.bones.J_Bip_R_LowerArm[1] > 1.2, '跑步時手肘應緊實彎曲避免手臂僵直平伸');
  assert.ok(run.bones.J_Bip_L_Index1[2] > 0.7, '跑步時手指應自然微握拳');
  // 跑步時手臂前擺克制（不向前平舉超過 30°），後擺更有力
  assert.ok(run.bones.J_Bip_R_UpperArm[0] < 0.55);

  // 任何相位下膝蓋都不會往前反折，且跑步任何相位都保留微屈緩衝（<= -0.15）
  for (let i = 0; i < 32; i++) {
    const ph = (i / 32) * Math.PI * 2;
    const pw = computeAnimePose({ phase: ph, clock: i * 0.1, moveBlend: 1, runBlend: 0 });
    const pr = computeAnimePose({ phase: ph, clock: i * 0.1, moveBlend: 1, runBlend: 1 });
    assert.ok(pw.bones.J_Bip_L_LowerLeg[0] < 0 && pw.bones.J_Bip_R_LowerLeg[0] < 0);
    assert.ok(pr.bones.J_Bip_L_LowerLeg[0] <= -0.15 && pr.bones.J_Bip_R_LowerLeg[0] <= -0.15);
  }
});

test('步頻隨速度自然提升且有上限，不會像快轉電風扇', () => {
  assert.equal(cadenceHz(0, 0), 0);
  const npc = cadenceHz(1.2, 0);
  const walk = cadenceHz(4.0, 0);
  const run = cadenceHz(7.0, 1);
  assert.ok(npc >= 0.7 && npc <= 1.1, `路人步頻 ${npc}`);
  assert.ok(walk > npc && walk <= 1.7, `主角走路步頻 ${walk}`);
  assert.ok(run > walk && run <= 2.0, `主角跑步步頻 ${run}`);
});

test('揮手動作會把右臂舉高且隨時間左右擺動', () => {
  const a = computeAnimePose({ phase: 0, clock: 0.0, moveBlend: 0, runBlend: 0, waveBlend: 1 });
  const b = computeAnimePose({ phase: 0, clock: 0.2, moveBlend: 0, runBlend: 0, waveBlend: 1 });
  assert.ok(a.bones.J_Bip_R_UpperArm[2] > 0.4, '揮手時右臂舉高');
  assert.notEqual(a.bones.J_Bip_R_LowerArm[2], b.bones.J_Bip_R_LowerArm[2], '前臂應左右揮動');
});

test('坐姿動作會抬高大腿、彎曲膝蓋並降低骨盆高度', () => {
  const sit = computeAnimePose({ phase: 0, clock: 0, moveBlend: 0, runBlend: 0, sitBlend: 1 });
  assert.ok(sit.bones.J_Bip_L_UpperLeg[0] > 1.3, '坐姿大腿應向前抬起');
  assert.ok(sit.bones.J_Bip_L_LowerLeg[0] < -1.3, '坐姿小腿應向下彎曲');
  assert.ok(sit.hipOffsetY < -0.3, '坐姿骨盆應下降貼合椅面');
});

test('騎腳踏車動作會前傾握把、貼合座墊且上死點抬腿時膝蓋彎更深', () => {
  const top = computeAnimePose({ phase: 0, clock: 0, moveBlend: 1, runBlend: 0, rideBlend: 1 });
  const bottom = computeAnimePose({ phase: Math.PI, clock: 0.2, moveBlend: 1, runBlend: 0, rideBlend: 1 });
  assert.ok(top.bones.J_Bip_L_UpperArm[0] > 0.9, '騎車雙手應前伸握把');
  assert.ok(top.bones.J_Bip_C_Spine[0] < -0.18, '騎車軀幹應明顯前傾');
  assert.ok(top.hipOffsetY >= 0 && top.hipOffsetY <= 0.08, '騎車骨盆應貼合座墊而非浮空');
  assert.ok(top.bones.J_Bip_L_UpperLeg[0] > bottom.bones.J_Bip_L_UpperLeg[0], '上死點大腿應比下死點抬高');
  assert.ok(top.bones.J_Bip_L_LowerLeg[0] < bottom.bones.J_Bip_L_LowerLeg[0], '上死點膝蓋應比下死點彎更深');
  assert.ok(top.bones.J_Bip_L_LowerLeg[0] < 0 && bottom.bones.J_Bip_L_LowerLeg[0] < 0, '踩踏時膝蓋不反折');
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

test('solveLegIK 精確解算使腳踝貼合目標踏板座標（誤差 < 1mm）', () => {
  const hipY = 0.86;
  const hipZ = -0.02;
  const thighLen = 0.4;
  const shinLen = 0.39;
  for (let i = 0; i < 16; i++) {
    const ph = (i / 16) * Math.PI * 2;
    const targetY = 0.36 + 0.14 * Math.cos(ph) + 0.065;
    const targetZ = 0.08 + 0.14 * Math.sin(ph);
    const { hipX, kneeX, footX } = solveLegIK({ hipY, hipZ, targetY, targetZ, thighLen, shinLen });
    // 正向運動學驗算腳踝座標
    const ankleY = hipY - thighLen * Math.cos(hipX) - shinLen * Math.cos(hipX + kneeX);
    const ankleZ = hipZ + thighLen * Math.sin(hipX) + shinLen * Math.sin(hipX + kneeX);
    assert.ok(Math.abs(ankleY - targetY) < 1e-3, `Y 誤差過大：${ankleY} vs ${targetY}`);
    assert.ok(Math.abs(ankleZ - targetZ) < 1e-3, `Z 誤差過大：${ankleZ} vs ${targetZ}`);
    assert.ok(Math.abs(hipX + kneeX + footX) < 1e-6, '腳底應保持水平');
  }
});
