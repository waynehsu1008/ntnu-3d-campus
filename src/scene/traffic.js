// 街頭生活：行駛的汽車與機車、走路的行人、路邊停的機車、公車站、YouBike 站
import * as THREE from 'three';
import { buildPath, createAgent, stepAgent, agentPose, blockedBy, avoidOffset, sidewalkLines, createCrosser, stepCrosser, crosserPose, crosswalkEnds } from '../logic/agents.js';
import { boxCapsule, post } from '../logic/collision.js';
import { createNpc } from './character.js';
import { genderOf } from '../logic/people.js';
import { mergeStatic } from './merge.js';
import { buildRoadGraph, createVehicle, stepVehicle, vehiclePose, signalState, axisOf, signalPlan, signalPoles, redLeft } from '../logic/roadnet.js';
import { buildCrosswalkZones, stopLineSpots, shouldStopAtLine } from '../logic/trafficRule.js';
import { canParkScooterAt, placeCurbsideStation } from '../logic/roadmarks.js';

const CAR_KINDS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential']);
const WALK_KINDS = new Set(['footway', 'pedestrian', 'path', 'living_street', 'service']);

const segmentOf = (a, b) => ({ ax: a[0], az: a[1], bx: b[0], bz: b[1] });

function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

/** 行人號誌的小人（白色剪影，燈色由材質顏色決定） */
function pedestrianTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(32, 12, 7, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = '#fff';
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(32, 22); g.lineTo(30, 40); // 身體
  g.moveTo(30, 40); g.lineTo(22, 58); // 腳
  g.moveTo(30, 40); g.lineTo(40, 57);
  g.moveTo(31, 26); g.lineTo(21, 36); // 手
  g.moveTo(31, 26); g.lineTo(42, 34);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function part(geo, material, x, y, z, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m); // 路上物件很多，不算陰影以維持效能
  return m;
}

const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.23, 20);
wheelGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.24, 16);
rimGeo.rotateZ(Math.PI / 2);
const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.25, 12);
hubGeo.rotateZ(Math.PI / 2);
const tire = lam(0x181a1e);
const glass = lam(0x23313d, { emissive: 0x081118 });
const chrome = lam(0xd8dde3);

/** 建立含輪拱切口的流線車身下盤與內縮座艙幾何（車頭朝 +z） */
function buildToyotaBody(suv = false) {
  const hl = suv ? 2.18 : 2.26;
  const belt = suv ? 0.94 : 0.84;
  const roofY = suv ? 1.58 : 1.39;
  const fAxle = 1.35;
  const rAxle = -1.35;
  const archR = 0.39;

  // 下半部車身（含前後輪拱切口、流線引擎蓋與車尾）
  const lower = new THREE.Shape();
  lower.moveTo(-hl + 0.08, 0.24);
  lower.lineTo(rAxle - archR, 0.24);
  lower.absarc(rAxle, 0.24, archR, Math.PI, 0, true);
  lower.lineTo(fAxle - archR, 0.24);
  lower.absarc(fAxle, 0.24, archR, Math.PI, 0, true);
  lower.lineTo(hl - 0.06, 0.24);
  lower.quadraticCurveTo(hl + 0.04, 0.38, hl - 0.02, 0.62);
  lower.quadraticCurveTo(hl - 0.16, belt - 0.04, 0.92, belt);
  lower.lineTo(-0.98, belt - 0.02);
  lower.quadraticCurveTo(-hl + 0.14, belt - 0.02, -hl, 0.72);
  lower.quadraticCurveTo(-hl - 0.03, 0.44, -hl + 0.08, 0.24);
  const lowerGeo = new THREE.ExtrudeGeometry(lower, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  lowerGeo.translate(0, 0, -0.86);
  lowerGeo.rotateY(Math.PI / 2);

  // 上半部內縮流線座艙（A/C 柱斜背比例）
  const cabin = new THREE.Shape();
  cabin.moveTo(-1.12, belt - 0.04);
  cabin.lineTo(1.02, belt - 0.04);
  cabin.quadraticCurveTo(0.68, roofY - 0.02, 0.34, roofY);
  cabin.lineTo(suv ? -0.78 : -0.46, roofY);
  cabin.quadraticCurveTo(-0.96, roofY - 0.04, -1.12, belt - 0.04);
  const cabinW = 1.40;
  const cabinGeo = new THREE.ExtrudeGeometry(cabin, {
    depth: cabinW,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -cabinW / 2);
  cabinGeo.rotateY(Math.PI / 2);

  return { lowerGeo, cabinGeo, hl, belt, roofY, fAxle, rAxle };
}
const SEDAN_GEO = buildToyotaBody(false);
const SUV_GEO = buildToyotaBody(true);

/** 台灣街景常見 Toyota Altis / RAV4 風格房車與休旅車（車頭朝 +z） */
function makeCar(color, taxi) {
  const g = new THREE.Group();
  const isSuv = !taxi && ((color & 3) === 1);
  const spec = isSuv ? SUV_GEO : SEDAN_GEO;
  const body = lam(color);
  const rim = lam(0xc9cfd6);
  const dark = lam(0x1b1f24);

  const lowerMesh = new THREE.Mesh(spec.lowerGeo, body);
  lowerMesh.castShadow = lowerMesh.receiveShadow = true;
  const cabinMesh = new THREE.Mesh(spec.cabinGeo, body);
  cabinMesh.castShadow = cabinMesh.receiveShadow = true;
  g.add(lowerMesh, cabinMesh);

  // 內縮貼合的深色前後擋風玻璃與側窗（不突兀凸出）
  const wf = part(new THREE.BoxGeometry(1.32, 0.44, 0.04), glass, 0, spec.belt + 0.24, 0.69, g);
  wf.rotation.x = -0.86;
  const wr = part(new THREE.BoxGeometry(1.28, 0.44, 0.04), glass, 0, spec.belt + 0.24, isSuv ? -0.94 : -0.78, g);
  wr.rotation.x = isSuv ? 0.56 : 0.84;
  part(new THREE.BoxGeometry(1.48, 0.34, isSuv ? 1.48 : 1.24), glass, 0, spec.belt + 0.21, isSuv ? -0.14 : -0.05, g);

  // Toyota 風格梯形前氣壩、鍍鉻橫飾條與廠徽
  const fz = spec.hl + 0.02;
  const rz = -spec.hl - 0.02;
  part(new THREE.BoxGeometry(1.06, 0.22, 0.05), dark, 0, 0.39, fz, g);
  part(new THREE.BoxGeometry(1.16, 0.05, 0.05), chrome, 0, 0.57, fz, g);
  part(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12), chrome, 0, 0.62, fz + 0.01, g).rotation.x = Math.PI / 2;
  // 前後下護板／側裙
  part(new THREE.BoxGeometry(1.66, 0.10, 0.12), dark, 0, 0.25, spec.hl - 0.04, g);
  part(new THREE.BoxGeometry(1.66, 0.10, 0.12), dark, 0, 0.25, -spec.hl + 0.04, g);
  for (const sx of [-0.87, 0.87]) part(new THREE.BoxGeometry(0.06, 0.08, 2.1), dark, sx, 0.26, 0, g);

  // 流線後照鏡與門把
  for (const sx of [-1, 1]) {
    part(new THREE.BoxGeometry(0.18, 0.10, 0.12), body, sx * 0.86, spec.belt + 0.06, 0.56, g);
    for (const dz of [0.22, -0.45]) part(new THREE.BoxGeometry(0.03, 0.035, 0.15), chrome, sx * 0.90, spec.belt - 0.11, dz, g);
  }

  // 輪胎＋鋁合金輪圈＋輪軸蓋
  for (const [x, z] of [[-0.82, spec.fAxle], [0.82, spec.fAxle], [-0.82, spec.rAxle], [0.82, spec.rAxle]]) {
    part(wheelGeo, tire, x, 0.32, z, g);
    part(rimGeo, rim, x, 0.32, z, g);
    part(hubGeo, dark, x, 0.32, z, g);
  }

  // 銳利 LED 頭燈（帶斜角日行燈）與 LED 尾燈組＋車牌
  for (const sx of [-1, 1]) {
    const hl = part(new THREE.BoxGeometry(0.40, 0.11, 0.06), headLamp, sx * 0.60, spec.belt - 0.16, fz - 0.02, g);
    hl.rotation.y = sx * -0.18;
    const tl = part(new THREE.BoxGeometry(0.44, 0.12, 0.06), tailLamp, sx * 0.58, spec.belt - 0.12, rz + 0.02, g);
    tl.rotation.y = sx * 0.14;
  }
  part(new THREE.BoxGeometry(0.92, 0.03, 0.04), chrome, 0, spec.belt - 0.12, rz + 0.02, g);
  part(new THREE.BoxGeometry(0.36, 0.16, 0.03), lam(0xf2f2ee), 0, 0.45, rz + 0.01, g);

  if (taxi) {
    part(new THREE.BoxGeometry(0.48, 0.17, 0.22), lam(0xfff6d8, { emissive: 0xffe484, emissiveIntensity: 0.45 }), 0, spec.roofY + 0.11, 0.04, g);
  }
  return g;
}

// 車燈材質共用：晚上一起變亮（setTrafficNight）
const headLamp = lam(0xfff6d8, { emissive: 0xfff0c0, emissiveIntensity: 0.15 });
const tailLamp = lam(0xd0302a, { emissive: 0xff2a1a, emissiveIntensity: 0.2 });
/** 晚上 f=1、白天 f=0：車頭燈、車尾燈的亮度 */
export function setTrafficNight(f) {
  headLamp.emissiveIntensity = 0.15 + f * 1.6;
  tailLamp.emissiveIntensity = 0.2 + f * 1.4;
}

/**
 * 速克達＋騎士（台灣常見的樣子），車頭朝 +z。
 * 回傳外層群組（位置、方向），lean 是內層群組：轉彎時繞前後軸傾斜
 */
function makeScooter(color, helmet, withRider = true, seed = 0) {
  const g = new THREE.Group();
  const lean = new THREE.Group();
  g.add(lean);
  g.userData.lean = lean;
  const paint = lam(color);
  const dark = lam(0x1d1f24);
  const grey = lam(0x6b7078);
  // 車身：流線前斜板、透明小風鏡、圓潤車頭、座墊與排氣管
  part(new THREE.BoxGeometry(0.42, 0.08, 0.62), dark, 0, 0.28, 0.08, lean);
  const apron = part(new THREE.CapsuleGeometry(0.22, 0.56, 4, 10), paint, 0, 0.68, 0.45, lean);
  apron.rotation.x = -0.24;
  apron.scale.set(1.05, 1, 0.52);
  part(new THREE.CapsuleGeometry(0.14, 0.18, 4, 8), paint, 0, 1.06, 0.54, lean).rotation.z = Math.PI / 2;
  const shield = part(new THREE.BoxGeometry(0.32, 0.24, 0.03), glass, 0, 1.22, 0.58, lean);
  shield.rotation.x = -0.36;
  part(new THREE.BoxGeometry(0.2, 0.1, 0.04), headLamp, 0, 1.05, 0.68, lean);
  const rear = part(new THREE.CapsuleGeometry(0.22, 0.52, 4, 10), paint, 0, 0.62, -0.36, lean);
  rear.rotation.x = Math.PI / 2;
  rear.scale.set(1.08, 1, 0.92);
  part(new THREE.CapsuleGeometry(0.17, 0.54, 4, 8), dark, 0, 0.87, -0.3, lean).rotation.x = Math.PI / 2;
  const pipe = part(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 8), grey, 0.24, 0.26, -0.45, lean);
  pipe.rotation.x = Math.PI / 2 - 0.15;
  part(new THREE.BoxGeometry(0.22, 0.07, 0.04), tailLamp, 0, 0.74, -0.74, lean);
  part(new THREE.BoxGeometry(0.2, 0.12, 0.02), lam(0xf4f4f0), 0, 0.56, -0.74, lean);
  part(new THREE.BoxGeometry(0.06, 0.5, 0.06), grey, 0, 0.62, 0.62, lean).rotation.x = -0.3;
  part(new THREE.BoxGeometry(0.72, 0.04, 0.04), grey, 0, 1.17, 0.5, lean);
  for (const x of [-0.36, 0.36]) part(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 6), dark, x, 1.17, 0.5, lean).rotation.z = Math.PI / 2;
  for (const x of [-0.29, 0.29]) {
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4), grey, x, 1.27, 0.5, lean);
    part(new THREE.BoxGeometry(0.11, 0.07, 0.02), dark, x, 1.39, 0.5, lean);
  }
  const w = new THREE.CylinderGeometry(0.22, 0.22, 0.11, 14);
  w.rotateZ(Math.PI / 2);
  const wRim = new THREE.CylinderGeometry(0.12, 0.12, 0.12, 10);
  wRim.rotateZ(Math.PI / 2);
  for (const wz of [0.62, -0.56]) {
    part(w, tire, 0, 0.22, wz, lean);
    part(wRim, lam(0xc8cdd4), 0, 0.22, wz, lean);
  }
  if (withRider) {
    const shirts = [0x2f3540, 0x6d8798, 0xc0392b, 0xe9e2d6, 0x3d6b4a, 0x8a6d4e];
    const shirt = lam(shirts[Math.floor(seed * shirts.length) % shirts.length]);
    const pants = lam(seed > 0.5 ? 0x2a3140 : 0x4b5563);
    const skin = lam(0xd9a98a);
    // 上半身略往前傾
    const torso = part(new THREE.CapsuleGeometry(0.17, 0.36, 4, 8), shirt, 0, 1.28, -0.22, lean);
    torso.rotation.x = 0.22;
    // 安全帽與深色護目鏡
    part(new THREE.SphereGeometry(0.17, 12, 10), lam(helmet), 0, 1.72, -0.12, lean);
    part(new THREE.SphereGeometry(0.175, 12, 8, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.32, Math.PI * 0.26), lam(0x14181d), 0, 1.7, -0.1, lean);
    part(new THREE.SphereGeometry(0.1, 8, 6), skin, 0, 1.6, -0.09, lean); // 下巴
    // 手臂：肩膀到把手
    for (const sx of [-1, 1]) {
      const arm = part(new THREE.CapsuleGeometry(0.055, 0.5, 3, 6), shirt, sx * 0.24, 1.3, 0.14, lean);
      arm.rotation.x = 1.05;
      arm.rotation.z = -sx * 0.18;
      part(new THREE.SphereGeometry(0.05, 6, 5), skin, sx * 0.34, 1.18, 0.48, lean);
      // 大腿往前、小腿往下踩在踏板
      const thigh = part(new THREE.CapsuleGeometry(0.075, 0.36, 3, 6), pants, sx * 0.12, 0.96, -0.02, lean);
      thigh.rotation.x = 1.35;
      const shin = part(new THREE.CapsuleGeometry(0.065, 0.42, 3, 6), pants, sx * 0.13, 0.62, 0.18, lean);
      shin.rotation.x = 0.2;
      part(new THREE.BoxGeometry(0.1, 0.07, 0.22), dark, sx * 0.13, 0.37, 0.24, lean); // 鞋
    }
  }
  // 變化：約兩成是外送員（後座外送箱），約一成載乘客
  if (withRider && seed > 0.8) {
    const boxColor = seed > 0.9 ? 0xd70f64 : 0x06c167;
    part(new THREE.BoxGeometry(0.46, 0.42, 0.42), lam(boxColor), 0, 1.12, -0.62, lean);
    part(new THREE.BoxGeometry(0.47, 0.06, 0.43), lam(0xf4f4f0), 0, 1.36, -0.62, lean);
  } else if (withRider && seed < 0.1) {
    const p2 = lam(0x7a8aa0);
    part(new THREE.CapsuleGeometry(0.15, 0.32, 4, 8), p2, 0, 1.3, -0.55, lean).rotation.x = 0.12;
    part(new THREE.SphereGeometry(0.16, 12, 10), lam(0xf4f4f0), 0, 1.7, -0.5, lean);
  }
  // 同一台車依材質合併（約 30 個零件 → 10 個左右），轉彎傾斜仍然作用在 lean 上
  const merged = mergeStatic(lean);
  lean.clear();
  lean.add(...merged.children);
  return g;
}

/**
 * 騎腳踏車的人（YouBike 樣式：黃色車架、前面籃子），車頭朝 +z。
 * 回傳 { g, wheels }：wheels 是兩個輪子，前進時轉動
 */
function makeCyclist(seed) {
  const g = new THREE.Group();
  const frame = lam(0xf2b705);
  const dark = lam(0x1d1f24);
  const grey = lam(0x8d939a);
  const wheels = [];
  for (const z of [0.55, -0.5]) {
    const w = new THREE.Group();
    w.position.set(0, 0.34, z);
    const tireM = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 18), dark);
    tireM.rotation.y = Math.PI / 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.6, 0.02), grey);
    const spoke2 = spoke.clone();
    spoke2.rotation.x = Math.PI / 2;
    w.add(tireM, spoke, spoke2);
    g.add(w);
    wheels.push(w);
  }
  const bar = (len, x, y, z, rx, m = frame) => {
    const b = part(new THREE.BoxGeometry(0.05, 0.05, len), m, x, y, z, g);
    b.rotation.x = rx;
    return b;
  };
  bar(0.75, 0, 0.55, 0.02, 0.5); // 下管（低跨式）
  bar(0.5, 0, 0.62, -0.38, -1.1); // 座管
  bar(0.45, 0, 0.62, 0.5, 0.35); // 前叉
  part(new THREE.BoxGeometry(0.55, 0.04, 0.04), grey, 0, 0.98, 0.55, g); // 把手
  part(new THREE.BoxGeometry(0.34, 0.22, 0.26), lam(0x3a3f44), 0, 0.88, 0.78, g); // 籃子
  part(new THREE.BoxGeometry(0.14, 0.05, 0.26), dark, 0, 0.86, -0.45, g); // 座墊
  // 騎士：上身前傾、戴帽子或沒戴
  const shirts = [0x2f6db5, 0xe9e2d6, 0xc0392b, 0x3d6b4a, 0x2f3540, 0xd98a1f];
  const shirt = lam(shirts[Math.floor(seed * 997) % shirts.length]);
  const skin = lam(0xd9a98a);
  const torso = part(new THREE.CapsuleGeometry(0.16, 0.38, 4, 8), shirt, 0, 1.28, -0.28, g);
  torso.rotation.x = 0.32;
  part(new THREE.SphereGeometry(0.13, 10, 8), skin, 0, 1.72, -0.12, g);
  part(new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam(seed > 0.5 ? 0x15110f : 0x2e221b), 0, 1.76, -0.13, g); // 頭髮
  for (const sx of [-1, 1]) {
    const arm = part(new THREE.CapsuleGeometry(0.05, 0.45, 3, 6), shirt, sx * 0.2, 1.22, 0.2, g);
    arm.rotation.x = 1.0;
    const leg = part(new THREE.CapsuleGeometry(0.07, 0.55, 3, 6), lam(0x2a3140), sx * 0.11, 0.78, -0.2, g);
    leg.rotation.x = sx * 0.5;
  }
  return { g, wheels };
}

function textTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg;
  let px = 54;
  g.font = `bold ${px}px "Microsoft JhengHei", sans-serif`;
  while (px > 20 && g.measureText(text).width > 480) g.font = `bold ${--px}px "Microsoft JhengHei", sans-serif`; // 站名太長就縮字
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 公車站：站牌 + 候車亭 */
function makeBusStop(name) {
  const g = new THREE.Group();
  const metal = lam(0x5a6068);
  part(new THREE.BoxGeometry(3.2, 0.08, 1.4), lam(0x9fc3d6, { transparent: true, opacity: 0.6 }), 0, 2.5, 0, g);
  for (const x of [-1.5, 1.5]) part(new THREE.BoxGeometry(0.08, 2.5, 0.08), metal, x, 1.25, -0.6, g);
  part(new THREE.BoxGeometry(3.1, 1.6, 0.04), lam(0xbfe3f5, { transparent: true, opacity: 0.35 }), 0, 1.4, -0.65, g);
  part(new THREE.BoxGeometry(2.4, 0.08, 0.45), lam(0x9a6b43), 0, 0.5, -0.4, g);
  part(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), metal, 2.2, 1.4, 0.4, g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: textTexture(name, '#1f6fb5', '#ffffff'), side: THREE.DoubleSide }));
  sign.position.set(2.2, 2.75, 0.4);
  g.add(sign);
  return g;
}

/** YouBike 站：黃色腳踏車一排 + 服務機台 */
function makeBikeStation(name) {
  const g = new THREE.Group();
  const yellow = lam(0xf2c230);
  const frame = new THREE.BoxGeometry(0.06, 0.06, 1.0);
  const w = new THREE.TorusGeometry(0.3, 0.04, 6, 14);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Group();
    part(frame, yellow, 0, 0.6, 0, b).rotation.x = 0.2;
    part(w, tire, 0, 0.32, 0.5, b).rotation.y = Math.PI / 2;
    part(w, tire, 0, 0.32, -0.5, b).rotation.y = Math.PI / 2;
    part(new THREE.BoxGeometry(0.3, 0.2, 0.25), yellow, 0, 0.9, 0.5, b); // 車籃
    b.position.x = -3 + i * 0.75;
    g.add(b);
  }
  part(new THREE.BoxGeometry(0.6, 1.6, 0.4), lam(0xf2c230), -3.8, 0.8, 0, g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), new THREE.MeshBasicMaterial({ map: textTexture('YouBike', '#f2c230', '#1f2328'), side: THREE.DoubleSide }));
  sign.position.set(-3.8, 1.95, 0);
  g.add(sign);
  g.userData.name = name;
  return g;
}

/**
 * 建立街頭生活。回傳 update(dt, playerPos, camPos)
 */
export function createStreetLife(scene, campus, { center = [0, 0], radius = 320, highQuality = true, walkable = null, groupSpots = [], inCampus = () => false } = {}) {
  const r = rand(20261209);
  const near = (line) => line.some(([x, z]) => Math.hypot(x - center[0], z - center[1]) < radius);
  const carRoads = campus.roads.filter((rd) => CAR_KINDS.has(rd.kind) && rd.line.length >= 2 && near(rd.line)).map((rd) => ({ rd, path: buildPath(rd.line) })).filter((x) => x.path.length > 40);
  const walkRoads = campus.roads.filter((rd) => WALK_KINDS.has(rd.kind) && near(rd.line)).map((rd) => ({ rd, path: buildPath(rd.line) })).filter((x) => x.path.length > 15);
  // 大馬路兩側的人行道（走得到的段落），讓和平東路、師大路上也有人走
  const sidewalks = walkable
    ? sidewalkLines(campus.roads, walkable).filter((l) => near(l)).map((line) => ({ rd: { width: 2.4 }, path: buildPath(line) }))
    : [];

  // 依道路長度加權挑選
  const pickRoad = (list) => {
    const total = list.reduce((s, x) => s + x.path.length, 0);
    let t = r() * total;
    for (const x of list) if ((t -= x.path.length) <= 0) return x;
    return list.at(-1);
  };

  // 路網：車輛會在路口轉彎、看紅綠燈
  const graph = buildRoadGraph(campus.roads.filter((rd) => CAR_KINDS.has(rd.kind)), campus.meta.bounds);
  // 紅綠燈：路口（四個角都有燈桿）＋路段中間的行人穿越道；車子在這些節點照燈號停
  const plan = signalPlan(graph, campus.signals ?? [], campus.crossings ?? []);
  const lit = new Set([...plan.intersections, ...plan.midblock.map((m) => m.node)]);
  const nearEdges = graph.edges.map((e, i) => i).filter((i) => {
    const e = graph.edges[i];
    const p = graph.nodes[e.a].p;
    return e.len > 4 && Math.hypot(p[0] - center[0], p[1] - center[1]) < radius;
  });
  const pickEdge = () => {
    const total = nearEdges.reduce((s, i) => s + graph.edges[i].len, 0);
    let x = r() * total;
    for (const i of nearEdges) if ((x -= graph.edges[i].len) <= 0) return i;
    return nearEdges.at(-1);
  };
  const vehicles = [];
  const carColors = [0xf4f4f2, 0x1f2328, 0x9aa0a6, 0xc0392b, 0x2f5fa3, 0xd9d0c4, 0x3c4a55];
  if (nearEdges.length) {
    for (let i = 0; i < 26; i++) {
      const taxi = r() < 0.2;
      const obj = makeCar(taxi ? 0xf2c230 : carColors[Math.floor(r() * carColors.length)], taxi);
      const id = pickEdge();
      const edge = graph.edges[id];
      const v = createVehicle(graph, id, {
        forward: edge.oneway ? true : r() < 0.5,
        t: r() * edge.len,
        speed: 7 + r() * 4,
        laneRatio: 0.22,
      });
      vehicles.push({ obj, v, base: v.speed, len: 4.6 });
      scene.add(obj);
    }
    // 台北特色：機車很多，靠路邊騎
    for (let i = 0; i < 40; i++) {
      const obj = makeScooter([0xf4f4f2, 0x1f2328, 0xc0392b, 0x2f6db5, 0x9aa0a6, 0xe8b923][Math.floor(r() * 6)], [0xffffff, 0xe8b923, 0x2f6db5, 0x1f2328, 0xd94f8a][Math.floor(r() * 5)], true, r());
      const id = pickEdge();
      const edge = graph.edges[id];
      const v = createVehicle(graph, id, {
        forward: edge.oneway ? true : r() < 0.5,
        t: r() * edge.len,
        speed: 6 + r() * 4,
        laneRatio: edge.oneway ? 0.35 : 0.4,
      });
      vehicles.push({ obj, v, base: v.speed, len: 1.8 });
      scene.add(obj);
    }
  }

  // 會變色的紅綠燈（台灣樣式）：灰色燈桿、懸臂伸到車道上方、橫式三燈（紅黃綠由左到右），桿上掛行人小綠人
  // 燈的變色依南北向／東西向兩組號誌（signalState）；行人燈在它橫越的那條路是紅燈時變綠
  const lampOff = { r: 0x3a1010, y: 0x3a3010, g: 0x103a18 };
  const lampOn = { r: 0xff3b30, y: 0xffcc00, g: 0x30d158 };
  const carLamps = { ns: { r: [], y: [], g: [] }, ew: { r: [], y: [], g: [] } };
  const pedLamps = { ns: { r: [], g: [] }, ew: { r: [], g: [] } };
  const poleMat = lam(0x8d939a);
  const housing = lam(0x24262a);
  const manTex = pedestrianTexture();
  const lampGeo = new THREE.CircleGeometry(0.13, 14);
  const signals = new THREE.Group();
  /** 在 parent 上加一個朝 face 方向的群組 */
  const facing = (x, y, z, face, parent) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = Math.atan2(face[0], face[1]);
    parent.add(g);
    return g;
  };
  const carHead = (x, y, z, face, axis) => {
    const h = facing(x, y, z, face, signals);
    part(new THREE.BoxGeometry(1.05, 0.38, 0.28), housing, 0, 0, 0, h);
    for (const [c, lx] of [['r', -0.33], ['y', 0], ['g', 0.33]]) {
      const m = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: lampOff[c] }));
      m.position.set(lx, 0, 0.145);
      h.add(m);
      carLamps[axis][c].push(m);
      // 遮光罩
      part(new THREE.BoxGeometry(0.3, 0.03, 0.14), housing, lx, 0.15, 0.2, h);
    }
  };
  const pedHead = (x, y, z, face, axis) => {
    const h = facing(x, y, z, face, signals);
    part(new THREE.BoxGeometry(0.34, 0.66, 0.2), housing, 0, 0, 0, h);
    for (const [c, ly] of [['r', 0.16], ['g', -0.16]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: manTex, color: lampOff[c], transparent: true }));
      m.position.set(0, ly, 0.105);
      h.add(m);
      pedLamps[axis][c].push(m);
    }
  };
  const poleSpots = [];
  const pole = ([x, z], h = 5.8) => poleSpots.push([x, z]) && part(new THREE.CylinderGeometry(0.11, 0.14, h, 8), poleMat, x, h / 2, z, signals);
  const arm = ([x, z], [tx, tz], y) => {
    const len = Math.hypot(tx - x, tz - z);
    if (len < 0.3) return;
    const m = part(new THREE.CylinderGeometry(0.07, 0.08, len, 6), poleMat, (x + tx) / 2, y, (z + tz) / 2, signals);
    m.rotation.z = Math.PI / 2;
    m.rotation.y = -Math.atan2(tz - z, tx - x);
  };
  const unit = (v) => {
    const l = Math.hypot(v[0], v[1]) || 1;
    return [v[0] / l, v[1] / l];
  };
  for (const c of signalPoles(graph, plan)) {
    pole(c.p);
    if (c.type === 'mid') {
      arm(c.p, c.armTo, 5.6);
      carHead(c.armTo[0], 5.3, c.armTo[1], c.face, c.axis);
      carHead(c.p[0], 3.8, c.p[1], c.face, c.axis);
      pedHead(c.p[0] + c.across[0] * 0.2, 2.7, c.p[1] + c.across[1] * 0.2, c.across, c.axis);
      continue;
    }
    const P = graph.nodes[c.node].p;
    arm(c.p, c.a.armTo, 5.6);
    carHead(c.a.armTo[0], 5.3, c.a.armTo[1], c.a.u, c.a.axis);
    const towardB = unit([P[0] - c.p[0] - c.b.u[0] * 2, P[1] - c.p[1] - c.b.u[1] * 2]);
    carHead(c.p[0] + towardB[0] * 0.5, 4.2, c.p[1] + towardB[1] * 0.5, c.b.u, c.b.axis);
    // 行人燈：分別面向 a 路、b 路的對面
    for (const leg of [c.a, c.b]) {
      const t = (c.p[0] - P[0]) * leg.u[0] + (c.p[1] - P[1]) * leg.u[1];
      const across = unit([P[0] + leg.u[0] * t - c.p[0], P[1] + leg.u[1] * t - c.p[1]]);
      pedHead(c.p[0] + across[0] * 0.2, 2.7, c.p[1] + across[1] * 0.2, across, leg.axis);
    }
  }
  scene.add(signals);
  // 燈桿、懸臂、燈箱不會動：合併；會變色的燈留著單獨畫
  const lampSet = new Set([...Object.values(carLamps), ...Object.values(pedLamps)].flatMap((ax) => Object.values(ax).flat()));
  scene.add(mergeStatic(signals, { keep: (o) => lampSet.has(o) }));
  const signalState0 = {};
  let clockT = 0;
  const canEnter = (node, forward) => !lit.has(node) || signalState(clockT, axisOf(forward)) === 'green';

  // 路人
  const walkers = [];
  // 站著聊天的小團體：校內建築門口外幾公尺，兩三個人面對面
  const nWalk = 26;
  const nSide = sidewalks.length ? 10 : 0;
  const total = nWalk + nSide + groupSpots.reduce((s, g) => s + g.n, 0);
  if (walkRoads.length) {
    let gi = 0;
    let gk = 0;
    for (let i = 0; i < total; i++) {
      let agent;
      let face = null;
      if (i < nWalk + nSide) {
        const { rd, path } = pickRoad(i < nWalk ? walkRoads : sidewalks);
        agent = createAgent({ path, speed: 1.0 + r() * 0.5, offset: (r() - 0.5) * Math.min(rd.width, 3), s: r() * path.length, dir: r() < 0.5 ? 1 : -1, restAtEnds: 1 + r() * 3 });
      } else {
        // 小團體的第 gk 個人：圍著中心點站
        const g = groupSpots[gi];
        const a = (gk / g.n) * Math.PI * 2 + g.turn;
        const pos = [g.p[0] + Math.sin(a) * 0.75, g.p[1] + Math.cos(a) * 0.75];
        agent = createAgent({ path: buildPath([pos, [pos[0] + 0.01, pos[1]]]), speed: 0 });
        agent.paused = true;
        face = Math.atan2(g.p[0] - pos[0], g.p[1] - pos[1]);
        if (++gk >= g.n) {
          gk = 0;
          gi++;
        }
      }
      const w = { npc: null, agent, idle: face !== null, face, seed: i * 17 + 3, gender: genderOf(i, i * 17 + 3), talkCount: 0, talkUntil: 0 };
      walkers.push(w);
      // 模型是非同步複製的，好了再放進場景
      createNpc(i * 17 + 3, i).then((npc) => {
        w.npc = npc;
        scene.add(npc.object);
      });
    }
  }

  // 騎腳踏車經過的人：臺師大校內禁止騎乘腳踏車，只放在「完全位於校外」的大馬路人行道上
  const outsideSidewalks = sidewalks.filter(({ path }) => path.pts.every((pt) => !inCampus(pt)));
  const cyclists = [];
  for (let i = 0; i < 4 && outsideSidewalks.length; i++) {
    const { path } = pickRoad(outsideSidewalks);
    const { g, wheels } = makeCyclist(r());
    const agent = createAgent({ path, speed: 3.2 + r() * 1.2, offset: 0.4 + r() * 0.4, s: r() * path.length, dir: r() < 0.5 ? 1 : -1, restAtEnds: 0.5 });
    scene.add(g);
    cyclists.push({ g, wheels, agent, base: agent.speed });
  }

  // 過馬路的人：有號誌的斑馬線（路段中間的穿越道、路口 25 公尺內的斑馬線）各一位，照行人號誌來回走
  const signalCrossingsAll = [
    ...plan.midblock,
    ...(campus.crossings ?? []).filter((c) => [...plan.intersections].some((n) => Math.hypot(graph.nodes[n].p[0] - c.p[0], graph.nodes[n].p[1] - c.p[1]) < 25)),
  ].filter((c, i, all) => all.findIndex((o) => o.p === c.p) === i);
  const crosswalkZones = buildCrosswalkZones(signalCrossingsAll);
  const signalStopSpots = stopLineSpots(campus.crossings ?? [], campus.roads, campus.signals ?? []);
  const signalCrossings = signalCrossingsAll.filter((c) => Math.hypot(c.p[0] - center[0], c.p[1] - center[1]) < radius * 0.7);
  const crossers = [];
  signalCrossings.slice(0, 10).forEach((cw, k) => {
    const [a, b] = crosswalkEnds(cw);
    if (walkable && !(walkable(a) && walkable(b))) return;
    const flip = r() < 0.5;
    const c = createCrosser({ a: flip ? b : a, b: flip ? a : b, axis: axisOf(cw.dir), speed: 1.2 + r() * 0.3 });
    const i = total + k;
    const w = { npc: null, crosser: c, agent: createAgent({ path: buildPath([c.a, c.b]), speed: 0 }), seed: i * 17 + 3, gender: genderOf(i, i * 17 + 3), talkCount: 0, talkUntil: 0 };
    w.agent.paused = true;
    walkers.push(w);
    crossers.push(w);
    createNpc(i * 17 + 3, i).then((npc) => {
      w.npc = npc;
      scene.add(npc.object);
    });
  });

  // 會擋路的固定物件（停放的機車、候車亭、YouBike 站），交給 main 的碰撞
  const staticColliders = poleSpots.map((p) => post(p, 0.16)); // 紅綠燈桿
  /** 物件本地座標 (lx, lz) → 世界座標 */
  const toWorld = (g, lx, lz) => {
    const c = Math.cos(g.rotation.y);
    const s = Math.sin(g.rotation.y);
    return [g.position.x + lx * c + lz * s, g.position.z - lx * s + lz * c];
  };

  // 路邊停的機車（沒有騎士）：只在巷弄／次要道路非紅線側停放，嚴禁停在和平東路中央分隔島、紅線幹道、斑馬線與校內
  const parked = new THREE.Group();
  const parkCtx = { roads: campus.roads, crossings: campus.crossings ?? [], busStops: campus.busStops ?? [], inCampus };
  for (const { rd, path } of carRoads) {
    if (rd.oneway || ['primary', 'secondary'].includes(rd.kind)) continue;
    for (let s = 14; s < path.length - 14; s += 26) {
      if (r() < 0.55) continue;
      const side = r() < 0.5 ? 1 : -1;
      const n = 3 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        const ag = createAgent({ path, speed: 0, offset: side * (rd.width / 2 + 0.9), s: s + k * 0.85, dir: 1 });
        const { pos, heading } = agentPose(ag);
        if (!canParkScooterAt(pos, rd, parkCtx)) continue;
        const sc = makeScooter([0xf4f4f2, 0x1f2328, 0xc0392b, 0x2f6db5, 0x9aa0a6][Math.floor(r() * 5)], 0, false);
        sc.position.set(pos[0], 0.036, pos[1]);
        sc.rotation.y = heading + Math.PI / 2 + (side > 0 ? 0.35 : -0.35);
        parked.add(sc);
        staticColliders.push(boxCapsule(pos, sc.rotation.y, 1.6, 0.5));
      }
    }
  }
  // 停放的機車不會動：依材質合併（幾百台 × 十幾個零件，分開畫太慢）
  if (parked.children.length) scene.add(mergeStatic(parked));

  for (const stop of campus.busStops ?? []) {
    const g = makeBusStop(stop.name);
    const { pos, heading } = placeCurbsideStation(stop.p, campus.roads, { halfDepth: 0.75, clearance: 0.45 });
    g.position.set(pos[0], 0.028, pos[1]);
    g.rotation.y = heading;
    scene.add(g);
    // 後牆與長椅擋路，前面留給人站；站牌桿另外算
    staticColliders.push({ ...segmentOf(toWorld(g, -1.5, -0.55), toWorld(g, 1.5, -0.55)), r: 0.2 }, post(toWorld(g, 2.2, 0.4), 0.1));
  }
  for (const st of campus.bikeStations ?? []) {
    if (inCampus(st.p)) continue; // 校內不設腳踏車站點，僅保留校外人行道真實 YouBike 站
    const { pos, heading } = placeCurbsideStation(st.p, campus.roads, { halfDepth: 0.85, clearance: 0.55 });
    if (inCampus(pos)) continue; // 推出馬路後若落入校內範圍亦不擺放
    const g = makeBikeStation(st.name);
    g.position.set(pos[0], 0.028, pos[1]);
    g.rotation.y = heading;
    scene.add(g);
    staticColliders.push({ ...segmentOf(toWorld(g, -4.0, 0), toWorld(g, 2.4, 0)), r: 0.5 });
  }

  if (!highQuality) scene.traverse((o) => o.isMesh && o.parent && vehicles.some((v) => v.obj === o.parent) && (o.castShadow = false));

  return {
    staticColliders,
    trafficClock: () => clockT,
    signalZones: () => crosswalkZones,
    movingVehicles: () => vehicles.map((x) => ({
      pos: [x.obj.position.x, x.obj.position.z],
      heading: x.obj.rotation.y,
      len: x.len,
      width: x.len > 3 ? 1.8 : 0.6,
      speed: x.v.speed,
      active: (x.activeUntil ?? 0) > clockT,
      kind: x.len > 3 ? 'car' : 'scooter',
    })),
    /** 玩家附近會動的障礙：車子、路人（每格重新算） */
    dynamicColliders([px, pz], radius = 8) {
      const out = [];
      for (const x of vehicles) {
        const o = x.obj.position;
        if (Math.abs(o.x - px) > radius || Math.abs(o.z - pz) > radius) continue;
        out.push(boxCapsule([o.x, o.z], x.obj.rotation.y, x.len, x.len > 3 ? 1.8 : 0.6));
      }
      for (const w of walkers) {
        if (!w.npc) continue;
        const o = w.npc.object.position;
        if (Math.abs(o.x - px) > radius || Math.abs(o.z - pz) > radius) continue;
        out.push(post([o.x, o.z], 0.28));
      }
      return out;
    },
    /** 離玩家最近、距離 maxDist 內的路人 */
    nearestWalker(pos, maxDist = 2.6) {
      let best = null;
      let bd = maxDist;
      for (const w of walkers) {
        if (!w.npc) continue;
        const p = agentPose(w.agent).pos;
        const d = Math.hypot(p[0] - pos[0], p[1] - pos[1]);
        if (d < bd) {
          bd = d;
          best = w;
        }
      }
      return best;
    },
    /** 開始聊天：停下、轉身、揮手 */
    talk(w, seconds = 5) {
      w.talkUntil = clockT + seconds;
      w.npc.gesture('wave');
    },
    update(dt, playerPos, camPos) {
      clockT += dt;
      // 更新號誌燈色（狀態改變才換顏色）
      for (const axis of ['ns', 'ew']) {
        const st = signalState(clockT, axis);
        if (signalState0[axis] === st) continue;
        signalState0[axis] = st;
        for (const c of ['r', 'y', 'g']) {
          const on = (c === 'r' && st === 'red') || (c === 'y' && st === 'yellow') || (c === 'g' && st === 'green');
          for (const m of carLamps[axis][c]) m.material.color.setHex(on ? lampOn[c] : lampOff[c]);
        }
        // 行人燈：橫越的這條路紅燈時才是綠燈
        const walk = st === 'red';
        for (const m of pedLamps[axis].g) m.material.color.setHex(walk ? lampOn.g : lampOff.g);
        for (const m of pedLamps[axis].r) m.material.color.setHex(walk ? lampOff.r : lampOn.r);
      }
      const poses = vehicles.map((x) => vehiclePose(graph, x.v));
      vehicles.forEach((x, i) => {
        const pose = poses[i];
        // 禮讓行人、停止線紅燈與跟車：前方有玩家、紅燈停止線或同車道的車就先停
        const hitPlayer = blockedBy(pose.pos, pose.forward, playerPos, 3.8, 1.1);
        let blocked = hitPlayer;
        if (!blocked && signalState(clockT, axisOf(pose.forward)) !== 'green') {
          blocked = shouldStopAtLine(pose.pos, pose.forward, x.len, signalStopSpots);
        }
        for (const w of crossers) {
          if (blocked || w.crosser.state !== 'cross') continue;
          blocked = blockedBy(pose.pos, pose.forward, crosserPose(w.crosser).pos, 6.5, 1.4);
        }
        for (let j = 0; j < vehicles.length && !blocked; j++) {
          if (j === i) continue;
          const o = poses[j];
          if (o.forward[0] * pose.forward[0] + o.forward[1] * pose.forward[1] < 0.7) continue;
          blocked = blockedBy(pose.pos, pose.forward, o.pos, x.len / 2 + vehicles[j].len / 2 + 1.5, 1.0);
        }
        if (x.v.speed > 0.25 || hitPlayer) x.activeUntil = clockT + 1.2;
        x.v.speed = blocked ? 0 : x.base;
        stepVehicle(graph, x.v, dt, { canEnter, rnd: r, stopGap: 10.5 });
        if (x.v.ended && nearEdges.length) {
          const nid = pickEdge();
          const ne = graph.edges[nid];
          x.v.edge = nid;
          x.v.from = ne.oneway ? ne.a : (r() < 0.5 ? ne.a : ne.b);
          x.v.t = 0;
          x.v.ended = false;
        }
        const p = vehiclePose(graph, x.v);
        x.obj.position.set(p.pos[0], 0.038, p.pos[1]);
        // 轉彎時平滑轉向；機車往彎的內側傾斜
        let d = p.heading - x.obj.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const turn = d * Math.min(1, dt * 8);
        x.obj.rotation.y += turn;
        const lean = x.obj.userData.lean;
        if (lean && dt > 0) {
          const want = Math.max(-0.35, Math.min(0.35, -(turn / dt) * 0.22 * (x.v.speed / 6)));
          lean.rotation.z += (want - lean.rotation.z) * Math.min(1, dt * 5);
        }
      });
      const walkerPos = walkers.map((w) => agentPose(w.agent).pos);
      for (const cy of cyclists) {
        // 前面有路人或玩家就放慢
        const pose0 = agentPose(cy.agent);
        const slow = blockedBy(pose0.pos, pose0.forward, playerPos, 4, 0.9) || walkerPos.some((q) => blockedBy(pose0.pos, pose0.forward, q, 3, 0.7));
        cy.agent.speed = slow ? 0.8 : cy.base;
        stepAgent(cy.agent, dt);
        const p = agentPose(cy.agent);
        cy.g.position.set(p.pos[0], 0.04, p.pos[1]);
        cy.g.rotation.y = p.heading;
        const moving = cy.agent.rest > 0 ? 0 : cy.agent.speed;
        for (const w of cy.wheels) w.rotation.x += (moving * dt) / 0.32;
        cy.g.visible = Math.hypot(p.pos[0] - camPos[0], p.pos[1] - camPos[1]) < 220;
      }
      for (const [wi, w] of walkers.entries()) {
        if (w.crosser) {
          const c = w.crosser;
          const talking = w.talkUntil > clockT;
          if (!talking && stepCrosser(c, dt, (axis) => redLeft(clockT, axis), r)) w.agent.path = buildPath([c.a, c.b]);
          w.agent.s = c.s;
          if (!w.npc) continue;
          const pose = crosserPose(c);
          w.npc.object.position.set(pose.pos[0], 0.05, pose.pos[1]);
          w.npc.object.rotation.y = talking ? Math.atan2(playerPos[0] - pose.pos[0], playerPos[1] - pose.pos[1]) : pose.heading;
          const dCam = Math.hypot(pose.pos[0] - camPos[0], pose.pos[1] - camPos[1]);
          w.npc.object.visible = dCam < 260;
          if (dCam < 90) w.npc.update(dt, pose.moving && !talking ? c.speed : 0);
          continue;
        }
        if (w.idle) {
          // 站著聊天的人：不走動，偶爾比手勢；被玩家搭話時轉向玩家
          if (!w.npc) continue;
          const talking = w.talkUntil > clockT;
          const p = agentPose(w.agent).pos;
          w.npc.object.position.set(p[0], 0.05, p[1]);
          w.npc.object.rotation.y = talking ? Math.atan2(playerPos[0] - p[0], playerPos[1] - p[1]) : w.face;
          const nearCam = Math.hypot(p[0] - camPos[0], p[1] - camPos[1]);
          w.npc.object.visible = nearCam < 260;
          if (nearCam < 90) w.npc.update(dt, 0);
          continue;
        }
        // 前方有其他路人：往右手邊讓開，過了再慢慢回到原本的位置
        const pose = agentPose(w.agent);
        const others = walkerPos.filter((q, j) => j !== wi && Math.abs(q[0] - pose.pos[0]) < 4 && Math.abs(q[1] - pose.pos[1]) < 4);
        const wantOff = avoidOffset(w.agent, pose, others);
        w.agent.offset += (wantOff - w.agent.offset) * Math.min(1, dt * 2.5);
        stepAgent(w.agent, dt);
        if (!w.npc) continue;
        // 聊天中：停下來面向玩家
        const talking = w.talkUntil > clockT;
        // 玩家擋在正前方就先停下來等，不會穿過玩家；等太久就掉頭
        const pose0 = agentPose(w.agent);
        const waiting = !talking && blockedBy(pose0.pos, pose0.forward, playerPos, 1.1, 0.55);
        w.waitT = waiting ? (w.waitT ?? 0) + dt : 0;
        if (w.waitT > 2.5) {
          w.agent.dir *= -1;
          w.waitT = 0;
        }
        w.agent.paused = talking || waiting;
        const resting = w.agent.rest > 0;
        const p = agentPose(w.agent);
        w.npc.object.position.set(p.pos[0], 0.05, p.pos[1]);
        w.npc.object.rotation.y = talking ? Math.atan2(playerPos[0] - p.pos[0], playerPos[1] - p.pos[1]) : p.heading;
        // 只有鏡頭附近的路人才算手腳動作，省效能
        const near = Math.hypot(p.pos[0] - camPos[0], p.pos[1] - camPos[1]) < 90;
        w.npc.object.visible = Math.hypot(p.pos[0] - camPos[0], p.pos[1] - camPos[1]) < 260;
        if (near) w.npc.update(dt, w.agent.paused || resting ? 0 : w.agent.speed);
      }
    },
  };
}
