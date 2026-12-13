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
 * 2-Bone 平面逆向運動學（IK）：已知髖關節與目標腳踝位置，精確計算 hipX、kneeX、footX（使腳底保持水平）
 * 座標系：面向 +Z、頭頂 +Y，hipX > 0 為往前抬腿，kneeX < 0 為膝蓋向後彎曲。
 */
export function solveLegIK({ hipY, hipZ = 0, targetY, targetZ, thighLen = 0.4, shinLen = 0.39 }) {
  const fwd = targetZ - hipZ;
  const down = hipY - targetY;
  const minD = Math.abs(thighLen - shinLen) + 0.02;
  const maxD = thighLen + shinLen - 0.008;
  const rawD = Math.hypot(fwd, down) || 0.001;
  const d = Math.max(minD, Math.min(maxD, rawD));
  const baseAngle = Math.atan2(fwd, down);
  const cosAlpha = Math.max(-1, Math.min(1, (thighLen * thighLen + d * d - shinLen * shinLen) / (2 * thighLen * d)));
  const cosBeta = Math.max(-1, Math.min(1, (thighLen * thighLen + shinLen * shinLen - d * d) / (2 * thighLen * shinLen)));
  const alpha = Math.acos(cosAlpha);
  const beta = Math.acos(cosBeta);
  const hipX = baseAngle + alpha;
  const kneeX = -(Math.PI - beta);
  const footX = -(hipX + kneeX);
  return { hipX, kneeX, footX };
}

/**
 * 計算目前這一格的全身姿勢（各主要 VRM 骨頭的 Euler [rx, ry, rz] 與骨盆位移、眨眼權重）
 * @param {{
 *   phase: number,         // 步態相位（弧度，隨位移推進）
 *   clock: number,         // 經過時間（秒，待機呼吸與揮手用）
 *   moveBlend: number,     // 0 = 站立，1 = 移動中
 *   runBlend: number,      // 0 = 走路，1 = 跑步
 *   waveBlend?: number,    // 0 = 正常，1 = 揮手打招呼
 *   sitBlend?: number,     // 0 = 正常，1 = 坐在椅子上
 *   rideBlend?: number,    // 0 = 正常，1 = 騎乘腳踏車
 *   legMetrics?: { hipY:number, hipZ?:number, thighLen:number, shinLen:number, crankY?:number, crankZ?:number, crankR?:number, footH?:number },
 *   seed?: number,
 * }} params
 */
export function computeAnimePose({ phase = 0, clock = 0, moveBlend = 0, runBlend = 0, waveBlend = 0, sitBlend = 0, rideBlend = 0, legMetrics = null, seed = 0 }) {
  const mv = Math.max(0, Math.min(1, moveBlend));
  const rn = Math.max(0, Math.min(1, runBlend));
  const wv = Math.max(0, Math.min(1, waveBlend));
  const st = Math.max(0, Math.min(1, sitBlend));
  const rd = Math.max(0, Math.min(1, rideBlend));
  const idle = 1 - mv;

  const breathe = Math.sin(clock * 2.1 + seed);

  // 雙腿（左右反相 π）
  const legL = legAngles(phase, rn);
  const legR = legAngles(phase + Math.PI, rn);
  let lHipX = legL.hipX * mv || 0;
  let rHipX = legR.hipX * mv || 0;
  let lKneeX = legL.kneeX * mv || 0;
  let rKneeX = legR.kneeX * mv || 0;
  let lFootX = legL.footX * mv || 0;
  let rFootX = legR.footX * mv || 0;

  // 雙臂（左臂與右腿同相 phase+π，右臂與左腿同相 phase）
  const armDrop = lerp(lerp(1.4, 1.38, rn * mv), 1.26, rd);
  const armL = armAngles(phase + Math.PI, rn, -1);
  const armR = armAngles(phase, rn, 1);
  let lArmX = armL.upperX * mv || 0;
  let lArmY = armL.upperY * mv || 0;
  let lElbowY = -(0.14 * idle + armL.elbow * mv);

  let rArmXBase = armR.upperX * mv || 0;
  let rArmYBase = armR.upperY * mv || 0;
  let rElbowYBase = 0.14 * idle + armR.elbow * mv;

  // 騎腳踏車：用 2-Bone IK 讓左右腳踝在任何相位都精準黏在曲柄踏板上，上身前傾雙手握車把
  if (rd > 0) {
    const rideHipOffsetY = 0.02;
    const m = legMetrics ?? {};
    const hipY = (m.hipY ?? 0.84) + rideHipOffsetY;
    const hipZ = m.hipZ ?? -0.02;
    const thighLen = m.thighLen ?? 0.4;
    const shinLen = m.shinLen ?? 0.39;
    const crankY = m.crankY ?? 0.36;
    const crankZ = m.crankZ ?? 0.08;
    const crankR = m.crankR ?? 0.14;
    const footH = m.footH ?? 0.065;
    const ikL = solveLegIK({
      hipY,
      hipZ,
      targetY: crankY + crankR * Math.cos(phase) + footH,
      targetZ: crankZ + crankR * Math.sin(phase),
      thighLen,
      shinLen,
    });
    const ikR = solveLegIK({
      hipY,
      hipZ,
      targetY: crankY + crankR * Math.cos(phase + Math.PI) + footH,
      targetZ: crankZ + crankR * Math.sin(phase + Math.PI),
      thighLen,
      shinLen,
    });
    lHipX = lerp(lHipX, ikL.hipX, rd);
    rHipX = lerp(rHipX, ikR.hipX, rd);
    lKneeX = lerp(lKneeX, ikL.kneeX, rd);
    rKneeX = lerp(rKneeX, ikR.kneeX, rd);
    lFootX = lerp(lFootX, ikL.footX, rd);
    rFootX = lerp(rFootX, ikR.footX, rd);
    lArmX = lerp(lArmX, 1.12, rd);
    lArmY = lerp(lArmY, -0.05, rd);
    lElbowY = lerp(lElbowY, -0.24, rd);
    rArmXBase = lerp(rArmXBase, 1.12, rd);
    rArmYBase = lerp(rArmYBase, 0.05, rd);
    rElbowYBase = lerp(rElbowYBase, 0.24, rd);
  }

  // 坐姿：大腿水平前伸、小腿垂直下垂、雙手輕放腿上
  if (st > 0) {
    lHipX = lerp(lHipX, 1.5, st);
    rHipX = lerp(rHipX, 1.5, st);
    lKneeX = lerp(lKneeX, -1.54, st);
    rKneeX = lerp(rKneeX, -1.54, st);
    lArmX = lerp(lArmX, 0.34, st);
    lArmY = lerp(lArmY, -0.06, st);
    lElbowY = lerp(lElbowY, -0.45, st);
    rArmXBase = lerp(rArmXBase, 0.34, st);
    rArmYBase = lerp(rArmYBase, 0.06, st);
    rElbowYBase = lerp(rElbowYBase, 0.45, st);
  }

  // 揮手（右手舉起招手）：與原本右手動作做線性混合
  const waveS = Math.sin(clock * 8.5);
  const rArmX = lerp(rArmXBase, 0.35, wv);
  const rArmY = lerp(rArmYBase, 0, wv);
  const rArmZ = lerp(-armDrop, 0.72, wv);
  const rElbowY = lerp(rElbowYBase, 0.45, wv);
  const rElbowZ = (0.95 + waveS * 0.32) * wv;

  // 軀幹前傾、自然扭腰與頭部平視補償（跑步／騎車前傾時抬頭直視前方）
  let lean = -(0.03 + 0.19 * rn) * mv;
  lean = lerp(lean, -0.38, rd);
  lean = lerp(lean, -0.05, st);
  const twist = Math.cos(phase) * (0.055 + 0.065 * rn) * mv * (1 - st) * (1 - rd);
  const hipRoll = Math.sin(phase) * (0.025 + 0.015 * rn) * mv * (1 - st) * (1 - rd);
  const headIdleY = Math.sin(clock * 0.65 + seed * 1.3) * 0.11 * Math.max(idle * (1 - rd), st);
  const headIdleX = Math.sin(clock * 1.05 + seed) * 0.025 * Math.max(idle * (1 - rd), st);

  // 重心起伏：走路在單腳支撐通過微抬、跨步時貼地不沉陷；跑步在蹬離騰空輕盈彈起、著地微沉緩衝
  const walkBob = (1 - Math.cos(2 * phase)) * 0.014;
  const runBob = Math.cos(2 * phase + 0.55) * 0.042 - 0.008;
  let hipOffsetY = lerp(walkBob, runBob, rn) * mv + breathe * 0.005 * idle;
  hipOffsetY = lerp(hipOffsetY, 0.02, rd);
  hipOffsetY = lerp(hipOffsetY, -0.36, st);

  // 手指自然曲度：站立／走路微彎放鬆不張掌，跑步或騎車握把時自然握拳，揮手時才張開
  const openHand = 1 - wv * 0.85;
  const grip = Math.max(rn * mv, rd);
  const fingerCurl = lerp(0.38, 1.05, grip);
  const fingerTip = lerp(0.32, 1.05, grip);
  const fingerEnd = lerp(0.22, 0.72, grip);
  const thumbCurlX = -lerp(0.24, 0.55, grip);
  const thumbAdductY = lerp(0.22, 0.48, grip);
  const thumbTipZ = lerp(0.2, 0.52, grip);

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
