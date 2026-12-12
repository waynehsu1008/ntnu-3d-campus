// VRM 標準 Humanoid 骨架的程序化動作計算（純函式，不依賴 Three.js）。
// 座標系依 VRM 0.x 慣例：模型預設面朝 -Z（場景載入時外層旋轉 Y 軸 180° 轉向 +Z），
// 所有骨頭初始旋轉為 [0, 0, 0]（T-pose：左臂 -X、右臂 +X、雙腿 -Y、軀幹 +Y）。
// Euler 順序採用 Three.js 預設 'XYZ'（M = Rx * Ry * Rz），因此先以 Rz 垂放手臂，再以 Rx 前後擺動，不會萬向節鎖死。

/** 步行與跑步的參考步幅（一個完整左右步週期前進的公尺數，依 1.72m 身高腿長約 0.85m 推算） */
export const POSE_STRIDE = { walk: 1.56, run: 2.75 };

/**
 * 計算眨眼權重（0 = 張眼，1 = 閉眼）：每隔約 4 秒自然眨眼一次（持續約 0.16 秒）
 */
export function blinkWeight(clock, seed = 0) {
  const period = 3.6 + ((Math.abs(seed) * 0.73) % 1.8);
  const t = ((clock + Math.abs(seed) * 1.17) % period);
  const dur = 0.16;
  if (t > dur) return 0;
  return Math.sin((t / dur) * Math.PI);
}

/**
 * 計算目前這一格的全身姿勢（各主要 VRM 骨頭的 Euler [rx, ry, rz] 與骨盆位移、眨眼權重）
 * @param {{
 *   phase: number,         // 步態相位（弧度，隨位移推進）
 *   clock: number,         // 經過時間（秒，待機呼吸與揮手用）
 *   moveBlend: number,     // 0 = 站立，1 = 移動中
 *   runBlend: number,      // 0 = 走路，1 = 跑步
 *   waveBlend?: number,    // 0 = 正常，1 = 揮手打招呼
 *   seed?: number,
 * }} params
 * @returns {{
 *   bones: Record<string, [number, number, number]>,
 *   hipOffsetY: number,
 *   blink: number,
 * }}
 */
export function computeAnimePose({ phase = 0, clock = 0, moveBlend = 0, runBlend = 0, waveBlend = 0, seed = 0 }) {
  const mv = Math.max(0, Math.min(1, moveBlend));
  const rn = Math.max(0, Math.min(1, runBlend));
  const wv = Math.max(0, Math.min(1, waveBlend));
  const idle = 1 - mv;

  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const breathe = Math.sin(clock * 2.1 + seed);

  // 腿部擺幅與膝蓋彎曲：走路自然邁步，跑步抬腿幅度更大
  const legAmp = (0.46 + 0.42 * rn) * mv;
  const kneeAmp = (0.62 + 0.65 * rn) * mv;
  // 左腿向前抬時（s > 0）膝蓋微彎、向後蹬起離地時（c > 0）膝蓋往後折
  const lHipX = s * legAmp || 0;
  const rHipX = -s * legAmp || 0;
  const lKneeX = -Math.max(0, -Math.sin(phase - 0.55)) * kneeAmp - 0.04 * mv;
  const rKneeX = -Math.max(0, Math.sin(phase - 0.55)) * kneeAmp - 0.04 * mv;
  const lFootX = -lHipX * 0.25 - lKneeX * 0.25;
  const rFootX = -rHipX * 0.25 - rKneeX * 0.25;

  // 手臂自然下垂角度（左臂 +Z、右臂 -Z，約 79° 貼近身體兩側不顯僵硬），跑步時手肘彎曲收緊
  const armDrop = 1.38 - 0.08 * rn * mv;
  const armSwing = (0.38 + 0.52 * rn) * mv;
  const lArmX = -s * armSwing;
  const rArmXBase = s * armSwing;
  const elbowBend = 0.18 + (0.16 + 0.85 * rn) * mv;

  // 揮手（右手舉起招手）：與原本右手動作做線性混合
  const waveS = Math.sin(clock * 8.5);
  const rArmX = rArmXBase * (1 - wv) + 0.35 * wv;
  const rArmZ = -armDrop * (1 - wv) + 0.72 * wv;
  const rElbowY = elbowBend * (1 - wv) + 0.45 * wv;
  const rElbowZ = (0.95 + waveS * 0.32) * wv;

  // 軀幹與頭部：移動時微前傾＋輕微扭腰，待機時柔和呼吸與四處張望
  const lean = -(0.04 + 0.14 * rn) * mv;
  const twist = s * (0.06 + 0.06 * rn) * mv;
  const headIdleY = Math.sin(clock * 0.65 + seed * 1.3) * 0.12 * idle;
  const headIdleX = Math.sin(clock * 1.05 + seed) * 0.03 * idle;

  // 骨盆上下起伏（兩隻腳每踏出一步起伏一次）
  const hipOffsetY = (Math.abs(c) - 0.5) * (0.035 + 0.035 * rn) * mv + breathe * 0.005 * idle;

  return {
    bones: {
      J_Bip_C_Hips: [0, twist * 0.5, 0],
      J_Bip_C_Spine: [lean * 0.6 + breathe * 0.015 * idle, -twist * 0.7, 0],
      J_Bip_C_Chest: [lean * 0.4 + breathe * 0.02 * idle, -twist * 0.5, 0],
      J_Bip_C_Neck: [-lean * 0.3, headIdleY * 0.4, 0],
      J_Bip_C_Head: [-lean * 0.4 + headIdleX, headIdleY * 0.6, 0.04 * waveS * wv],
      J_Bip_L_Shoulder: [0, 0, 0.06],
      J_Bip_R_Shoulder: [0, 0, -0.06 * (1 - wv) + 0.18 * wv],
      J_Bip_L_UpperArm: [lArmX, 0, armDrop],
      J_Bip_R_UpperArm: [rArmX, 0, rArmZ],
      J_Bip_L_LowerArm: [0, -elbowBend, 0],
      J_Bip_R_LowerArm: [0, rElbowY, rElbowZ],
      J_Bip_L_UpperLeg: [lHipX, 0, -0.025],
      J_Bip_R_UpperLeg: [rHipX, 0, 0.025],
      J_Bip_L_LowerLeg: [lKneeX, 0, 0.02],
      J_Bip_R_LowerLeg: [rKneeX, 0, -0.02],
      J_Bip_L_Foot: [lFootX, 0, 0],
      J_Bip_R_Foot: [rFootX, 0, 0],
      // 手指自然微彎放鬆（不僵直張開）
      J_Bip_L_Index1: [0, 0, 0.25],
      J_Bip_L_Middle1: [0, 0, 0.3],
      J_Bip_L_Ring1: [0, 0, 0.35],
      J_Bip_L_Little1: [0, 0, 0.4],
      J_Bip_R_Index1: [0, 0, -0.25],
      J_Bip_R_Middle1: [0, 0, -0.3],
      J_Bip_R_Ring1: [0, 0, -0.35],
      J_Bip_R_Little1: [0, 0, -0.4],
    },
    hipOffsetY,
    blink: blinkWeight(clock, seed),
  };
}
