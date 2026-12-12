// VRM 標準 Humanoid 骨架的程序化動作計算（純函式，不依賴 Three.js）。
// 座標系依 VRM 0.x 慣例：模型預設面朝 -Z（場景載入時外層旋轉 Y 軸 180° 轉向 +Z），
// 所有骨頭初始旋轉為 [0, 0, 0]（T-pose：左臂 -X、右臂 +X、雙腿 -Y、軀幹 +Y）。
// Euler 順序採用 Three.js 預設 'XYZ'（M = Rx * Ry * Rz）：
// - 手臂先以 Rz 貼身垂放（左 +Z、右 -Z），再以 Ry 內收、Rx 前後擺動，無萬向節鎖死。
// - 雙腿採用雙諧波＋高斯彎膝曲線，走路柔和自然、跑步前傾提膝緩衝且手臂屈肘收緊微握拳。

/** 步行與跑步的參考步速（公尺/秒，對應 1 個完整左右步週期/秒） */
export const POSE_STRIDE = { walk: 2.8, run: 3.6 };

/** 圓周高斯波峰（用於步態週期中的提膝、緩衝與蹬地相位） */
function cyclicPeak(t, center, width) {
  let d = (t - center) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  const x = d / width;
  return Math.exp(-0.5 * x * x);
}

const lerp = (a, b, t) => a + (b - a) * t;

/** 計算單腳（左或右）在步態相位 t（0=著地, π/2=支撐通過, π=蹬離, 3π/2=提膝前擺）的髖、膝、踝角度 */
function legAngles(t, rn) {
  // 走路：優雅自然步幅，前跨約 22°、後蹬約 17°；擺動期提膝 44°、著地微彎 9° 緩衝
  const wHip = 0.34 * Math.cos(t) + 0.04 * Math.cos(2 * t);
  const wKnee = -0.05 - 0.74 * cyclicPeak(t, Math.PI * 1.38, 0.72) - 0.15 * cyclicPeak(t, Math.PI * 0.25, 0.58);
  const wFoot = 0.1 * cyclicPeak(t, Math.PI * 0.04, 0.45) - 0.22 * cyclicPeak(t, Math.PI * 0.96, 0.52);

  // 跑步：重心前傾故大腿前抬多、後甩克制（前抬約 42°、後蹬約 27°），落地前維持微屈不踢直棍
  const rHip = 0.58 * Math.cos(t + 0.25) + 0.07 * Math.cos(2 * t) + 0.1;
  const rKnee = -0.18 - 1.28 * cyclicPeak(t, Math.PI * 1.18, 0.78) - 0.4 * cyclicPeak(t, Math.PI * 0.22, 0.65);
  const rFoot = 0.08 * cyclicPeak(t, Math.PI * 0.08, 0.45) - 0.32 * cyclicPeak(t, Math.PI * 0.86, 0.52);

  return {
    hipX: lerp(wHip, rHip, rn),
    kneeX: lerp(wKnee, rKnee, rn),
    footX: lerp(wFoot, rFoot, rn),
  };
}

/** 計算單臂在步態相位 ta（與對側腿同相）的上臂前後擺動、內收與手肘彎曲角度 */
function armAngles(ta, rn, sideSign) {
  // sideSign: 左臂 = -1, 右臂 = +1
  const c = Math.cos(ta);
  const fwd = Math.max(0, c);
  // 走路：自然小幅擺動，前擺手肘微屈、後擺放鬆伸展
  const wUpperX = 0.28 * c - 0.02;
  const wUpperY = sideSign * 0.04 * fwd;
  const wElbow = 0.12 + 0.22 * fwd;

  // 跑步：手肘緊實彎曲約 70°～92°，上臂前擺克制、後擺有力，前擺略向胸前內收
  const rUpperX = 0.5 * c - 0.12;
  const rUpperY = sideSign * (0.08 + 0.14 * (0.5 + 0.5 * c));
  const rElbow = 1.36 + 0.22 * c;

  return {
    upperX: lerp(wUpperX, rUpperX, rn),
    upperY: lerp(wUpperY, rUpperY, rn),
    elbow: lerp(wElbow, rElbow, rn),
  };
}

/**
 * 計算眨眼權重（0 = 張眼，1 = 閉眼）：每隔約 4 秒自然眨眼一次（持續約 0.16 秒）
 */
export function blinkWeight(clock, seed = 0) {
  const period = 3.6 + ((Math.abs(seed) * 0.73) % 1.8);
  const t = (clock + Math.abs(seed) * 1.17) % period;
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
 */
export function computeAnimePose({ phase = 0, clock = 0, moveBlend = 0, runBlend = 0, waveBlend = 0, seed = 0 }) {
  const mv = Math.max(0, Math.min(1, moveBlend));
  const rn = Math.max(0, Math.min(1, runBlend));
  const wv = Math.max(0, Math.min(1, waveBlend));
  const idle = 1 - mv;

  const breathe = Math.sin(clock * 2.1 + seed);

  // 雙腿（左右反相 π）
  const legL = legAngles(phase, rn);
  const legR = legAngles(phase + Math.PI, rn);
  const lHipX = legL.hipX * mv || 0;
  const rHipX = legR.hipX * mv || 0;
  const lKneeX = legL.kneeX * mv || 0;
  const rKneeX = legR.kneeX * mv || 0;
  const lFootX = legL.footX * mv || 0;
  const rFootX = legR.footX * mv || 0;

  // 雙臂（左臂與右腿同相 phase+π，右臂與左腿同相 phase）
  const armDrop = lerp(1.4, 1.38, rn * mv);
  const armL = armAngles(phase + Math.PI, rn, -1);
  const armR = armAngles(phase, rn, 1);
  const lArmX = armL.upperX * mv || 0;
  const lArmY = armL.upperY * mv || 0;
  const lElbowY = -(0.14 * idle + armL.elbow * mv);

  const rArmXBase = armR.upperX * mv || 0;
  const rArmYBase = armR.upperY * mv || 0;
  const rElbowYBase = 0.14 * idle + armR.elbow * mv;

  // 揮手（右手舉起招手）：與原本右手動作做線性混合
  const waveS = Math.sin(clock * 8.5);
  const rArmX = lerp(rArmXBase, 0.35, wv);
  const rArmY = lerp(rArmYBase, 0, wv);
  const rArmZ = lerp(-armDrop, 0.72, wv);
  const rElbowY = lerp(rElbowYBase, 0.45, wv);
  const rElbowZ = (0.95 + waveS * 0.32) * wv;

  // 軀幹前傾、自然扭腰與頭部平視補償（跑步前傾時抬頭直視前方）
  const lean = -(0.03 + 0.19 * rn) * mv;
  const twist = Math.cos(phase) * (0.055 + 0.065 * rn) * mv;
  const hipRoll = Math.sin(phase) * (0.025 + 0.015 * rn) * mv;
  const headIdleY = Math.sin(clock * 0.65 + seed * 1.3) * 0.11 * idle;
  const headIdleX = Math.sin(clock * 1.05 + seed) * 0.025 * idle;

  // 重心起伏：走路在單腳支撐通過微抬、跨步時貼地不沉陷；跑步在蹬離騰空輕盈彈起、著地微沉緩衝
  const walkBob = (1 - Math.cos(2 * phase)) * 0.014;
  const runBob = Math.cos(2 * phase + 0.55) * 0.042 - 0.008;
  const hipOffsetY = lerp(walkBob, runBob, rn) * mv + breathe * 0.005 * idle;

  // 手指自然曲度：站立／走路微彎放鬆不張掌，跑步時四指與拇指自然收握成拳，揮手時才張開
  const openHand = 1 - wv * 0.85;
  const fingerCurl = lerp(0.38, 1.05, rn * mv);
  const fingerTip = lerp(0.32, 1.05, rn * mv);
  const fingerEnd = lerp(0.22, 0.72, rn * mv);
  const thumbCurlX = -lerp(0.24, 0.55, rn * mv);
  const thumbAdductY = lerp(0.22, 0.48, rn * mv);
  const thumbTipZ = lerp(0.2, 0.52, rn * mv);

  return {
    bones: {
      J_Bip_C_Hips: [0, twist * 0.45, hipRoll],
      J_Bip_C_Spine: [lean * 0.58 + breathe * 0.014 * idle, -twist * 0.65, -hipRoll * 0.5],
      J_Bip_C_Chest: [lean * 0.42 + breathe * 0.018 * idle, -twist * 0.5, -hipRoll * 0.35],
      J_Bip_C_Neck: [-lean * 0.45, headIdleY * 0.4, 0],
      J_Bip_C_Head: [-lean * 0.5 + headIdleX, headIdleY * 0.6, 0.04 * waveS * wv],
      J_Bip_L_Shoulder: [0, 0, 0.05],
      J_Bip_R_Shoulder: [0, 0, lerp(-0.05, 0.18, wv)],
      J_Bip_L_UpperArm: [lArmX, lArmY, armDrop],
      J_Bip_R_UpperArm: [rArmX, rArmY, rArmZ],
      J_Bip_L_LowerArm: [0, lElbowY, 0],
      J_Bip_R_LowerArm: [0, rElbowY, rElbowZ],
      J_Bip_L_UpperLeg: [lHipX, 0, -0.025],
      J_Bip_R_UpperLeg: [rHipX, 0, 0.025],
      J_Bip_L_LowerLeg: [lKneeX, 0, 0.02],
      J_Bip_R_LowerLeg: [rKneeX, 0, -0.02],
      J_Bip_L_Foot: [lFootX, 0, 0],
      J_Bip_R_Foot: [rFootX, 0, 0],
      // 手指關節（站立走路放鬆微彎，跑步自然微握拳，大拇指同步收靠食指不豎起）
      J_Bip_L_Thumb1: [thumbCurlX, thumbAdductY, 0.12],
      J_Bip_L_Thumb2: [thumbCurlX * 0.6, 0, thumbTipZ],
      J_Bip_L_Thumb3: [thumbCurlX * 0.4, 0, thumbTipZ * 0.7],
      J_Bip_L_Index1: [0, 0, fingerCurl],
      J_Bip_L_Index2: [0, 0, fingerTip],
      J_Bip_L_Index3: [0, 0, fingerEnd],
      J_Bip_L_Middle1: [0, 0, fingerCurl + 0.06],
      J_Bip_L_Middle2: [0, 0, fingerTip + 0.06],
      J_Bip_L_Middle3: [0, 0, fingerEnd + 0.04],
      J_Bip_L_Ring1: [0, 0, fingerCurl + 0.12],
      J_Bip_L_Ring2: [0, 0, fingerTip + 0.1],
      J_Bip_L_Ring3: [0, 0, fingerEnd + 0.06],
      J_Bip_L_Little1: [0, 0, fingerCurl + 0.16],
      J_Bip_L_Little2: [0, 0, fingerTip + 0.12],
      J_Bip_L_Little3: [0, 0, fingerEnd + 0.08],
      J_Bip_R_Thumb1: [thumbCurlX * openHand, -thumbAdductY * openHand, -0.12 * openHand],
      J_Bip_R_Thumb2: [thumbCurlX * 0.6 * openHand, 0, -thumbTipZ * openHand],
      J_Bip_R_Thumb3: [thumbCurlX * 0.4 * openHand, 0, -thumbTipZ * 0.7 * openHand],
      J_Bip_R_Index1: [0, 0, -fingerCurl * openHand],
      J_Bip_R_Index2: [0, 0, -fingerTip * openHand],
      J_Bip_R_Index3: [0, 0, -fingerEnd * openHand],
      J_Bip_R_Middle1: [0, 0, -(fingerCurl + 0.06) * openHand],
      J_Bip_R_Middle2: [0, 0, -(fingerTip + 0.06) * openHand],
      J_Bip_R_Middle3: [0, 0, -(fingerEnd + 0.04) * openHand],
      J_Bip_R_Ring1: [0, 0, -(fingerCurl + 0.12) * openHand],
      J_Bip_R_Ring2: [0, 0, -(fingerTip + 0.1) * openHand],
      J_Bip_R_Ring3: [0, 0, -(fingerEnd + 0.06) * openHand],
      J_Bip_R_Little1: [0, 0, -(fingerCurl + 0.16) * openHand],
      J_Bip_R_Little2: [0, 0, -(fingerTip + 0.12) * openHand],
      J_Bip_R_Little3: [0, 0, -(fingerEnd + 0.08) * openHand],
    },
    hipOffsetY,
    blink: blinkWeight(clock, seed),
  };
}

/**
 * 依移動速度與是否跑步算出每秒步態週期數（Hz），兼顧腳步節奏與自然觀感（不會像快轉電風扇）
 */
export function cadenceHz(speed, runBlend = 0) {
  if (!(speed > 0.05)) return 0;
  const walkHz = Math.min(1.65, Math.max(0.72, 0.55 + speed * 0.25));
  const runHz = Math.min(2.0, Math.max(1.35, 1.1 + speed * 0.11));
  return lerp(walkHz, runHz, Math.max(0, Math.min(1, runBlend)));
}
