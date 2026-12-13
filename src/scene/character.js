// 玩家與路人角色：Pixiv VRoid Studio 官方 CC0 日系動漫人物（assets/people/LICENSE.txt），
// 搭配日本漫畫畫風渲染（賽璐珞分階陰影 MeshToonMaterial＋深墨線描邊）與 VRM Humanoid 程序化骨架動畫（含眨眼）。
// 模型載入失敗時，改用程式組出來的學生，遊戲照樣能玩。
import * as THREE from 'three';
import { materialRole, outlineWidthFor, personFor, PLAYER_PERSON, isHoodieTopMaterial, hoodieStyleFor } from '../logic/people.js';
import { gaitFor, strideOf } from '../logic/gait.js';
import { computeAnimePose, cadenceHz } from '../logic/pose.js';
import { ANIME_PALETTE } from '../logic/animeStyle.js';
import { getToonGradient } from './animeStyle.js';
import { ntnuHoodieTexture } from './hoodie.js';

const HEIGHT = 1.72; // 統一身高（公尺）
const OUTLINE_COLOR = ANIME_PALETTE.ink; // 日漫深暖咖啡黑墨線（與全場景統一）
const modelUrl = (id) => new URL(`../../assets/people/${id}.glb`, import.meta.url).href;

const templates = new Map(); // id → Promise<{gltf, scale, lift} | null>
const outlineMatCache = new Map();

/** 建立漫畫墨線描邊材質（沿法線外推並畫背面；有 MASK 裁切的貼圖保留其透明輪廓） */
function getOutlineMaterial(srcMat, width) {
  const hasAlphaCut = Boolean(srcMat.map && srcMat.alphaTest > 0);
  const key = `${width.toFixed(4)}|${hasAlphaCut ? srcMat.map.uuid : 'solid'}`;
  if (outlineMatCache.has(key)) return outlineMatCache.get(key);
  const m = new THREE.MeshBasicMaterial({
    color: OUTLINE_COLOR,
    side: THREE.BackSide,
    map: hasAlphaCut ? srcMat.map : null,
    alphaTest: hasAlphaCut ? srcMat.alphaTest : 0,
  });
  m.customProgramCacheKey = () => `manga-outline-${width.toFixed(4)}-${hasAlphaCut ? 1 : 0}`;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed += normalize( normal ) * ${width.toFixed(5)};`,
    );
    if (hasAlphaCut) {
      // 只取貼圖 alpha 裁切輪廓，不讓貼圖顏色覆蓋純墨線色
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\nvec4 sampledDiffuseColor = texture2D( map, vMapUv );\ndiffuseColor.a *= sampledDiffuseColor.a;\n#endif',
      );
    }
  };
  outlineMatCache.set(key, m);
  return m;
}

/** 把標準 glTF 材質轉成日系賽璐珞 Toon 材質（含臉部／眼部清透補光） */
function toMangaMaterial(srcMat, person, isPlayer) {
  const name = srcMat.name ?? '';
  const role = materialRole(name);
  const low = name.toLowerCase();
  const isFaceSkin = low.includes('face_00_skin');
  const isEyeOrFace = role === 'face';

  const hoodieStyle = isHoodieTopMaterial(name) ? hoodieStyleFor(person) : null;
  const map = hoodieStyle && srcMat.map ? ntnuHoodieTexture(srcMat.map, hoodieStyle) : (srcMat.map ?? null);

  const color = srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff);
  if (!isPlayer) {
    if (role === 'hair' && person.hair != null) color.multiply(new THREE.Color(person.hair));
    // 已套用師大帽 T 專屬貼圖者不再額外乘色，避免把師大紅／丈青藍染偏
    if (role === 'cloth' && !hoodieStyle && person.clothTint != null) color.multiply(new THREE.Color(person.clothTint));
  }

  const mat = new THREE.MeshToonMaterial({
    name,
    color,
    map,
    gradientMap: getToonGradient('character'),
    transparent: srcMat.transparent === true,
    opacity: srcMat.opacity ?? 1,
    alphaTest: srcMat.alphaTest ?? 0,
    side: srcMat.side ?? THREE.FrontSide,
    depthWrite: srcMat.transparent ? false : true,
  });
  // 臉部與眼睛加柔和補光：保留日漫彩頁清透感，背對太陽也不會變黑臉
  if (isEyeOrFace || isFaceSkin) {
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveMap = srcMat.map ?? null;
    mat.emissiveIntensity = isEyeOrFace ? 0.45 : 0.22;
  } else {
    mat.emissive = new THREE.Color(0x141018);
    mat.emissiveIntensity = 0.08;
  }
  return mat;
}

/** 載入一個人物模型（同一個只載一次）；失敗回傳 null */
function loadModel(id) {
  if (!templates.has(id)) {
    templates.set(id, (async () => {
      try {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        const gltf = await new GLTFLoader().loadAsync(modelUrl(id));
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const s = HEIGHT / (box.max.y - box.min.y || 1);
        return { gltf, scale: s, lift: -box.min.y * s };
      } catch (err) {
        console.warn(`人物模型 ${id} 載入失敗，改用內建角色`, err);
        return null;
      }
    })());
  }
  return templates.get(id);
}

/** 先載入玩家模型（main 在建立路人之前呼叫）；失敗回傳 false */
export async function preloadCharacterModel() {
  return (await loadModel(PLAYER_PERSON.model)) !== null;
}

/**
 * @returns {Promise<{object: THREE.Object3D, update(dt:number, speed:number):void, gesture(name:string):void, kind:string}>}
 * speed：實際移動速度（公尺/秒）；主角室外約 4 走、7 跑
 */
export async function createCharacter() {
  const t = await loadModel(PLAYER_PERSON.model);
  return t ? await modelCharacter(t, PLAYER_PERSON, { ring: true, shadow: true, isPlayer: true, seed: 1 }) : proceduralStudent();
}

/** 依模板複製一個會動、具日漫賽璐珞與黑色墨線描邊的角色 */
async function modelCharacter(template, person, { ring = false, shadow = false, isPlayer = false, seed = 0 } = {}) {
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(template.gltf.scene);
  model.scale.setScalar(template.scale);
  model.position.y = template.lift;
  // VRM 0.x 預設面朝 -Z，轉 180° 對齊遊戲角色前方 (+Z)
  model.rotation.y = Math.PI;

  const bones = new Map();
  const blinkMeshes = [];
  const outlinePairs = [];

  model.traverse((o) => {
    if (o.isBone) bones.set(o.name, o);
    if (!o.isMesh) return;
    o.castShadow = shadow;
    o.receiveShadow = false;
    o.frustumCulled = false; // 骨架動畫包圍盒會偏移，避免走到邊緣消失
    if (o.morphTargetInfluences?.length) blinkMeshes.push(o);

    const origMats = Array.isArray(o.material) ? o.material : [o.material];
    const mangaMats = origMats.map((m) => toMangaMaterial(m, person, isPlayer));
    o.material = Array.isArray(o.material) ? mangaMats : mangaMats[0];

    // 為實心輪廓（臉頰、身體、頭髮、衣服）加一層漫畫墨線描邊（共用同一份 geometry 與 skeleton）
    if (o.isSkinnedMesh && !Array.isArray(o.material)) {
      const ow = outlineWidthFor(origMats[0]?.name);
      if (ow > 0) {
        // 轉回未縮放的幾何局部空間粗細
        const localWidth = ow / template.scale;
        const outlineMat = getOutlineMaterial(origMats[0], localWidth);
        outlinePairs.push({ src: o, mat: outlineMat });
      }
    }
  });

  for (const { src, mat } of outlinePairs) {
    const outMesh = new THREE.SkinnedMesh(src.geometry, mat);
    outMesh.name = `${src.name}_outline`;
    outMesh.bind(src.skeleton, src.bindMatrix);
    outMesh.frustumCulled = false;
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    if (src.morphTargetInfluences) {
      outMesh.morphTargetInfluences = src.morphTargetInfluences;
      outMesh.morphTargetDictionary = src.morphTargetDictionary;
    }
    src.parent.add(outMesh);
  }

  const hipsBone = bones.get('J_Bip_C_Hips');
  const baseHipY = hipsBone ? hipsBone.position.y : 0;

  const object = new THREE.Group();
  object.userData.animeSkip = true; // 角色已有專屬日漫材質與墨線，不重複套用場景轉換
  object.add(model);
  if (ring) object.add(footRing());

  // 在 T-pose 下量測模型實際髖高、大腿與小腿長度，供騎車 2-Bone IK 精準踩踏使用
  object.updateMatrixWorld(true);
  const wp = (name) => {
    const b = bones.get(name);
    if (!b) return null;
    const v = new THREE.Vector3();
    b.getWorldPosition(v);
    return v;
  };
  const vHip = wp('J_Bip_L_UpperLeg') ?? wp('J_Bip_C_Hips');
  const vKnee = wp('J_Bip_L_LowerLeg');
  const vFoot = wp('J_Bip_L_Foot');
  const legMetrics = vHip && vKnee && vFoot
    ? {
        hipY: vHip.y,
        hipZ: vHip.z,
        thighLen: vHip.distanceTo(vKnee),
        shinLen: vKnee.distanceTo(vFoot),
        crankY: 0.36,
        crankZ: 0.08,
        crankR: 0.14,
        footH: Math.max(0.05, vFoot.y),
      }
    : null;

  const stride = strideOf(person.model);
  let gait = 'idle';
  let smooth = 0;
  let phase = Math.random() * Math.PI * 2;
  let clock = Math.random() * 4;
  let moveBlend = 0;
  let runBlend = 0;
  let waveBlend = 0;
  let sitBlend = 0;
  let rideBlend = 0;
  let waveUntil = 0;
  let mode = 'normal';
  let bike = null;

  const applyPose = () => {
    const pose = computeAnimePose({ phase, clock, moveBlend, runBlend, waveBlend, sitBlend, rideBlend, legMetrics, seed });
    for (const [name, [rx, ry, rz]] of Object.entries(pose.bones)) {
      const b = bones.get(name);
      if (b) b.rotation.set(rx, ry, rz, 'XYZ');
    }
    if (hipsBone) hipsBone.position.y = baseHipY + pose.hipOffsetY / template.scale;
    for (const m of blinkMeshes) m.morphTargetInfluences[0] = pose.blink;
  };

  // 套用初始自然站姿，避免第一幀呈現 T-pose
  applyPose();

  return {
    object,
    kind: 'gltf',
    /** 播一次動作（例如揮手打招呼） */
    gesture(name) {
      if (name === 'wave') waveUntil = clock + 2.2;
    },
    /** 切換互動模式：'normal' | 'sit' | 'ride' */
    setMode(next) {
      mode = next;
      if (next === 'ride' && !bike) {
        bike = createYouBikeMesh();
        object.add(bike.group);
      }
      if (bike) bike.group.visible = next === 'ride';
    },
    update(dt, speed) {
      clock += dt;
      smooth += (speed - smooth) * Math.min(1, dt * 12);
      if (speed < 0.05 && smooth < 0.25) smooth = 0;

      const g = gaitFor(smooth, stride, gait);
      gait = g.clip;
      const targetMove = g.clip === 'idle' ? 0 : 1;
      const targetRun = g.clip === 'run' ? 1 : 0;
      const targetWave = clock < waveUntil ? 1 : 0;
      const targetSit = mode === 'sit' ? 1 : 0;
      const targetRide = mode === 'ride' ? 1 : 0;

      const k = Math.min(1, dt * 10);
      moveBlend += (targetMove - moveBlend) * k;
      runBlend += (targetRun - runBlend) * k;
      waveBlend += (targetWave - waveBlend) * Math.min(1, dt * 8);
      sitBlend += (targetSit - sitBlend) * Math.min(1, dt * 20);
      rideBlend += (targetRide - rideBlend) * Math.min(1, dt * 16);

      if (mode === 'ride') {
        if (smooth > 0.05) {
          phase += (smooth / 0.36) * dt;
          if (bike) {
            for (const w of bike.wheels) w.rotation.x += (smooth / 0.32) * dt;
            bike.crank.rotation.x = phase;
            for (const p of bike.pedals) p.rotation.x = -phase;
          }
        }
      } else if (moveBlend > 0.01 && mode !== 'sit') {
        // 依自然步頻（Hz）推進步態相位，路人悠閒漫步、主角步行輕快、按 Shift 衝刺俐落
        phase += Math.PI * 2 * cadenceHz(smooth, runBlend) * dt;
      }
      applyPose();
    },
  };
}

/** 建立可掛載於玩家身上或停放於路邊的 YouBike 黃色單車模型（車頭朝 +z） */
export function createYouBikeMesh() {
  const group = new THREE.Group();
  const lam = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: getToonGradient('character') });
  const frame = lam(0xf2b705);
  const dark = lam(0x1d1f24);
  const grey = lam(0x8d939a);
  const wheels = [];
  for (const z of [0.58, -0.46]) {
    const w = new THREE.Group();
    w.position.set(0, 0.32, z);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 18), dark);
    tire.rotation.y = Math.PI / 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.56, 0.02), grey);
    const spoke2 = spoke.clone();
    spoke2.rotation.x = Math.PI / 2;
    w.add(tire, spoke, spoke2);
    group.add(w);
    wheels.push(w);
  }
  const bar = (len, x, y, z, rx, m = frame) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), m);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  bar(0.7, 0, 0.52, 0.14, 0.45); // 下管
  bar(0.48, 0, 0.62, -0.18, -1.15); // 座管
  bar(0.46, 0, 0.64, 0.5, 0.32); // 前叉
  const handle = bar(0.56, 0, 0.94, 0.46, 0, grey);
  handle.rotation.y = Math.PI / 2;
  bar(0.18, 0, 0.86, 0.50, 0, dark); // 車籃支架
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.24), lam(0x3a3f44));
  basket.position.set(0, 0.85, 0.58);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.26), dark);
  saddle.position.set(0, 0.83, -0.06);
  // 中軸曲柄與左右踏板（座標與 pose.js legMetrics crankY/crankZ/crankR 完全對齊）
  const crank = new THREE.Group();
  crank.position.set(0, 0.36, 0.08);
  const pedals = [];
  for (const [sx, py] of [[-0.14, 0.14], [0.14, -0.14]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.03), grey);
    arm.position.set(sx * 0.85, py * 0.5, 0);
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.08), dark);
    pedal.position.set(sx, py, 0);
    crank.add(arm, pedal);
    pedals.push(pedal);
  }
  group.add(basket, saddle, crank);
  return { group, wheels, crank, pedals };
}

function footRing() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.25, 32),
    new THREE.MeshBasicMaterial({ color: 0x2f6db5, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  return ring;
}

/** 第 index 位路人：模型照順序輪替，配色依種子；模型載入失敗就用內建學生 */
const NPC_SHIRTS = [0xf4f4f2, 0x2f3540, 0xc0392b, 0x2f8f5b, 0xe8b923, 0x8e44ad, 0x6d8798, 0xe0a0b0];
const NPC_JACKETS = [0x2f5fa3, 0x1f2328, 0x9a6b43, 0x6b7078, 0xc9a98a, 0x3f7a3a, 0xb5543c, 0xf4f4f2];
const NPC_PANTS = [0x2f3540, 0x1d1f24, 0x3c4f6e, 0x7a6a58, 0xd9d0c4];
const NPC_HAIR = [0x2b211c, 0x1a1512, 0x4a3326, 0x6b4a2e];
export async function createNpc(seed, index = seed) {
  const person = personFor(index, seed);
  const t = await loadModel(person.model);
  if (t) return modelCharacter(t, person, { seed });
  const pick = (arr, k) => arr[Math.floor(((seed * 9301 + k * 49297) % 233280) / 233280 * arr.length) % arr.length];
  return proceduralStudent({
    shirt: pick(NPC_SHIRTS, 1), vest: pick(NPC_JACKETS, 2), pants: pick(NPC_PANTS, 3), hair: pick(NPC_HAIR, 4),
    bag: (seed * 7) % 3 < 1 ? null : pick([0xb5543c, 0x2f6db5, 0x1f2328, 0xe8b923], 5),
    skin: pick([0xf1c7a1, 0xe8b88f, 0xd9a07a], 6),
    npc: true,
  });
}

/** 程式組成的學生（模型載入失敗時的備援） */
function proceduralStudent(palette = {}) {
  const mats = new Map();
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient('character') }));
    return mats.get(color);
  };
  const skin = mat(palette.skin ?? 0xfbe0c8);
  const shirt = mat(palette.shirt ?? 0xf4f4f2);
  const vest = mat(palette.vest ?? 0x2f5fa3);
  const pants = mat(palette.pants ?? 0x2f3540);
  const shoe = mat(0x1d1f24);
  const hair = mat(palette.hair ?? 0x2b211c);
  const bagMat = mat(palette.bag ?? 0xb5543c);
  const noBag = palette.bag === null;

  const root = new THREE.Group();
  root.userData.animeSkip = true;
  const body = new THREE.Group();
  root.add(body);

  const mesh = (geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = !palette.npc;
    return m;
  };

  const torso = mesh(new THREE.CapsuleGeometry(0.21, 0.36, 4, 10), shirt, 0, 1.22, 0);
  torso.scale.set(1.15, 1, 0.8);
  const jacket = mesh(new THREE.CapsuleGeometry(0.215, 0.3, 4, 10), vest, 0, 1.2, 0);
  jacket.scale.set(1.17, 0.95, 0.83);
  const collar = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 10), shirt, 0, 1.52, 0);
  body.add(torso, jacket, collar);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);
  const headMesh = mesh(new THREE.SphereGeometry(0.17, 20, 16), skin, 0, 0.08, 0);
  headMesh.scale.set(1, 1.08, 1);
  const hairCap = mesh(new THREE.SphereGeometry(0.182, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.11, -0.01);
  const fringe = mesh(new THREE.BoxGeometry(0.3, 0.06, 0.08), hair, 0, 0.2, 0.13);
  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const eyeL = mesh(eyeGeo, mat(0x1a1a1a), -0.06, 0.1, 0.155);
  const eyeR = mesh(eyeGeo, mat(0x1a1a1a), 0.06, 0.1, 0.155);
  headGroup.add(headMesh, hairCap, fringe, eyeL, eyeR);
  body.add(headGroup);

  const arm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 1.45, 0);
    const upper = mesh(new THREE.CapsuleGeometry(0.06, 0.24, 3, 8), shirt, 0, -0.17, 0);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.33, 0);
    const lower = mesh(new THREE.CapsuleGeometry(0.052, 0.22, 3, 8), skin, 0, -0.14, 0);
    const hand = mesh(new THREE.SphereGeometry(0.06, 8, 6), skin, 0, -0.3, 0);
    elbow.add(lower, hand);
    shoulder.add(upper, elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };
  const leg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.9, 0);
    const thigh = mesh(new THREE.CapsuleGeometry(0.085, 0.3, 3, 8), pants, 0, -0.2, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    const shin = mesh(new THREE.CapsuleGeometry(0.075, 0.3, 3, 8), pants, 0, -0.2, 0);
    const foot = mesh(new THREE.BoxGeometry(0.13, 0.08, 0.26), shoe, 0, -0.43, 0.05);
    knee.add(shin, foot);
    hip.add(thigh, knee);
    root.add(hip);
    return { hip, knee };
  };
  const arms = [arm(-1), arm(1)];
  const legs = [leg(-1), leg(1)];
  const pelvis = mesh(new THREE.CapsuleGeometry(0.17, 0.08, 3, 10), pants, 0, 0.95, 0);
  pelvis.scale.set(1.2, 1, 0.85);
  root.add(pelvis);

  const bag = mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), bagMat, 0, 1.25, -0.22);
  const flap = mesh(new THREE.BoxGeometry(0.37, 0.14, 0.17), mat(0x8e3b28), 0, 1.42, -0.22);
  const strapGeo = new THREE.BoxGeometry(0.04, 0.42, 0.02);
  const strapL = mesh(strapGeo, mat(0x3a2a24), -0.12, 1.28, 0.17);
  const strapR = mesh(strapGeo, mat(0x3a2a24), 0.12, 1.28, 0.17);
  if (!noBag) body.add(bag, flap, strapL, strapR);
  if (!palette.npc) root.add(footRing());

  let phase = 0;
  let blend = 0;
  let t = 0;
  return {
    object: root,
    kind: 'procedural',
    gesture() {},
    setMode() {},
    update(dt, speed) {
      t += dt;
      const moving = speed > 0.1 ? 1 : 0;
      blend += (moving - blend) * Math.min(1, dt * 10);
      const run = speed > 5;
      phase += dt * (run ? 11 : 7.5) * (moving ? 1 : 0.5);
      const amp = (run ? 0.95 : 0.6) * blend;
      const s = Math.sin(phase);
      legs[0].hip.rotation.x = s * amp;
      legs[1].hip.rotation.x = -s * amp;
      legs[0].knee.rotation.x = Math.max(0, -Math.sin(phase + 0.6)) * amp * 1.3;
      legs[1].knee.rotation.x = Math.max(0, Math.sin(phase + 0.6)) * amp * 1.3;
      arms[0].shoulder.rotation.x = -s * amp * 0.9;
      arms[1].shoulder.rotation.x = s * amp * 0.9;
      arms[0].elbow.rotation.x = -(run ? 1.2 : 0.35) * blend;
      arms[1].elbow.rotation.x = -(run ? 1.2 : 0.35) * blend;
      arms[0].shoulder.rotation.z = -0.08;
      arms[1].shoulder.rotation.z = 0.08;
      body.position.y = Math.abs(Math.cos(phase)) * 0.05 * blend + Math.sin(t * 2) * 0.008 * (1 - blend);
      body.rotation.x = (run ? 0.18 : 0.05) * blend;
      headGroup.rotation.y = Math.sin(t * 0.7) * 0.15 * (1 - blend);
    },
  };
}
