// 玩家與路人角色：使用 KayKit「Prototype Pete」glTF 模型（CC0，Kay Lousberg，assets/KayKit-License.txt），
// 含 Idle / Walk / Run 等骨架動作。模型載入失敗時，改用程式組出來的低多邊形學生，遊戲照樣能玩。
import * as THREE from 'three';
import { partOf, lookFor, PLAYER_LOOK } from '../logic/looks.js';

const MODEL_URL = new URL('../../assets/character.glb', import.meta.url);
const HEIGHT = 1.75; // 統一身高（公尺）

let template = null; // 載入一次，之後複製給每個角色
let loading = null;

/** 先載入模型（main 在建立路人之前呼叫）；失敗回傳 false */
export async function preloadCharacterModel() {
  loading ??= (async () => {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(MODEL_URL.href);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const s = HEIGHT / (box.max.y - box.min.y || 1);
      template = { gltf, scale: s, lift: -box.min.y * s };
      return true;
    } catch (err) {
      console.warn('人物模型載入失敗，改用內建角色', err);
      return false;
    }
  })();
  return loading;
}

/**
 * @returns {Promise<{object: THREE.Object3D, update(dt:number, speed:number):void, kind:string}>}
 * speed：0 靜止、約 6 走路、約 14 跑步（公尺/秒）
 */
export async function createCharacter() {
  await preloadCharacterModel();
  return template ? await modelCharacter({ ring: true, shadow: true, look: PLAYER_LOOK }) : proceduralStudent();
}

const clipByName = (name) => template.gltf.animations.find((c) => c.name === name);

/** 依部位替頂點上色（皮膚、頭髮、上衣、袖子、手、褲子、鞋子） */
function paintMesh(mesh, look) {
  const geo = mesh.geometry.clone();
  const pos = geo.attributes.position;
  const idx = geo.attributes.skinIndex;
  const wt = geo.attributes.skinWeight;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (wt.getComponent(i, k) > wt.getComponent(i, best)) best = k;
    const joint = mesh.skeleton.bones[idx.getComponent(i, best)]?.name ?? 'Body';
    c.setHex(look[partOf(joint, pos.getY(i), pos.getZ(i))]);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mesh.geometry = geo;
  mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
}

/** 配件：掛在骨頭上，跟著動作一起動。座標用模型空間（未縮放）寫，再換算到骨頭座標 */
function addAccessories(mesh, look) {
  const bones = Object.fromEntries(mesh.skeleton.bones.map((b, i) => [b.name, { bone: b, inv: mesh.skeleton.boneInverses[i] }]));
  const anchor = (name) => {
    const b = bones[name];
    if (!b) return null;
    const g = new THREE.Group();
    b.inv.decompose(g.position, g.quaternion, g.scale);
    b.bone.add(g);
    return g;
  };
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const head = anchor('Head');
  const body = anchor('Body');
  if (head && look.cap !== null) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(look.cap));
    cap.position.set(0, 1.24, -0.02);
    cap.scale.set(1.08, 0.75, 1.08);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.36), mat(look.cap));
    brim.position.set(0, 1.27, 0.5);
    brim.rotation.x = 0.12;
    head.add(cap, brim);
  }
  if (head && look.glasses) {
    const frame = mat(0x1d1f24);
    for (const x of [-0.17, 0.17]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 16), frame);
      lens.position.set(x, 1.08, 0.6);
      head.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), frame);
    bridge.position.set(0, 1.1, 0.61);
    head.add(bridge);
  }
  if (head && look.bun) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(look.hair));
    bun.position.set(0, 1.36, -0.44);
    head.add(bun);
  }
  if (body && look.bag !== null) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.2), mat(look.bag));
    bag.position.set(0, 0.48, -0.32);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.14, 0.21), mat(0x3a2a24));
    flap.position.set(0, 0.67, -0.32);
    body.add(bag, flap);
  }
}

/** 依模板複製一個會動的角色，套上外觀（配色＋配件） */
async function modelCharacter({ ring = false, shadow = false, look = PLAYER_LOOK } = {}) {
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(template.gltf.scene);
  model.scale.setScalar(template.scale);
  model.position.y = template.lift;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = shadow;
    if (o.isSkinnedMesh) {
      paintMesh(o, look);
      addAccessories(o, look);
    }
  });
  const object = new THREE.Group();
  object.add(model);
  if (ring) object.add(footRing());

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const [k, name] of [['idle', 'Idle'], ['walk', 'Walk'], ['run', 'Run'], ['wave', 'Wave']]) {
    const c = clipByName(name);
    if (c) actions[k] = mixer.clipAction(c);
  }
  let current = null;
  const play = (name) => {
    const next = actions[name] ?? actions.idle;
    if (!next || next === current) return;
    next.reset().fadeIn(0.2).play();
    current?.fadeOut(0.2);
    current = next;
  };
  play('idle');
  let gestureUntil = 0;
  let clock = 0;
  return {
    object,
    kind: 'gltf',
    /** 播一次動作（例如揮手），播完回到平常動作 */
    gesture(name) {
      const a = actions[name];
      if (!a) return;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      current?.fadeOut(0.15);
      a.reset().fadeIn(0.15).play();
      current = a;
      gestureUntil = clock + a.getClip().duration;
    },
    update(dt, speed) {
      clock += dt;
      if (clock < gestureUntil) {
        mixer.update(dt);
        return;
      }
      const mode = speed > 9 ? 'run' : speed > 0.1 ? 'walk' : 'idle';
      play(mode);
      // 動作快慢跟著移動速度，腳步比較不會滑
      if (mode === 'walk') actions.walk.timeScale = Math.min(1.8, Math.max(0.8, speed / 4));
      if (mode === 'run') actions.run.timeScale = Math.min(1.6, Math.max(0.8, speed / 10));
      mixer.update(dt);
    },
  };
}

function footRing() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.25, 32),
    new THREE.MeshBasicMaterial({ color: 0x2f6db5, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.22;
  return ring;
}

/** 路人：隨機衣著配色的同一套角色 */
const NPC_SHIRTS = [0xf4f4f2, 0x2f3540, 0xc0392b, 0x2f8f5b, 0xe8b923, 0x8e44ad, 0x6d8798, 0xe0a0b0];
const NPC_JACKETS = [0x2f5fa3, 0x1f2328, 0x9a6b43, 0x6b7078, 0xc9a98a, 0x3f7a3a, 0xb5543c, 0xf4f4f2];
const NPC_PANTS = [0x2f3540, 0x1d1f24, 0x3c4f6e, 0x7a6a58, 0xd9d0c4];
const NPC_HAIR = [0x2b211c, 0x1a1512, 0x4a3326, 0x6b4a2e];
export async function createNpc(seed) {
  const pick = (arr, k) => arr[Math.floor(((seed * 9301 + k * 49297) % 233280) / 233280 * arr.length) % arr.length];
  if (template) return modelCharacter({ look: lookFor(seed) });
  return proceduralStudent({
    shirt: pick(NPC_SHIRTS, 1), vest: pick(NPC_JACKETS, 2), pants: pick(NPC_PANTS, 3), hair: pick(NPC_HAIR, 4),
    bag: (seed * 7) % 3 < 1 ? null : pick([0xb5543c, 0x2f6db5, 0x1f2328, 0xe8b923], 5),
    skin: pick([0xf1c7a1, 0xe8b88f, 0xd9a07a], 6),
    npc: true,
  });
}

/** 程式組成的學生：關節分開，可以擺動手腳 */
function proceduralStudent(palette = {}) {
  const mats = new Map();
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color }));
    return mats.get(color);
  };
  const skin = mat(palette.skin ?? 0xf1c7a1);
  const shirt = mat(palette.shirt ?? 0xf4f4f2);
  const vest = mat(palette.vest ?? 0x2f5fa3);
  const pants = mat(palette.pants ?? 0x2f3540);
  const shoe = mat(0x1d1f24);
  const hair = mat(palette.hair ?? 0x2b211c);
  const bagMat = mat(palette.bag ?? 0xb5543c);
  const noBag = palette.bag === null;

  const root = new THREE.Group();
  const body = new THREE.Group(); // 走路時上下彈跳
  root.add(body);

  const mesh = (geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = !palette.npc; // 路人不算陰影
    return m;
  };

  // 軀幹
  const torso = mesh(new THREE.CapsuleGeometry(0.21, 0.36, 4, 10), shirt, 0, 1.22, 0);
  torso.scale.set(1.15, 1, 0.8);
  const jacket = mesh(new THREE.CapsuleGeometry(0.215, 0.3, 4, 10), vest, 0, 1.2, 0);
  jacket.scale.set(1.17, 0.95, 0.83);
  const collar = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 10), shirt, 0, 1.52, 0);
  body.add(torso, jacket, collar);

  // 頭
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);
  const headMesh = mesh(new THREE.SphereGeometry(0.17, 20, 16), skin, 0, 0.08, 0);
  headMesh.scale.set(1, 1.08, 1);
  const hairCap = mesh(new THREE.SphereGeometry(0.182, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.11, -0.01);
  const fringe = mesh(new THREE.BoxGeometry(0.3, 0.06, 0.08), hair, 0, 0.2, 0.13);
  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const eyeL = mesh(eyeGeo, mat(0x1a1a1a), -0.06, 0.1, 0.155);
  const eyeR = mesh(eyeGeo, mat(0x1a1a1a), 0.06, 0.1, 0.155);
  const nose = mesh(new THREE.SphereGeometry(0.02, 6, 4), skin, 0, 0.06, 0.17);
  headGroup.add(headMesh, hairCap, fringe, eyeL, eyeR, nose);
  body.add(headGroup);

  // 手臂（肩膀為轉軸）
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
  // 腿（髖關節為轉軸）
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

  // 背包
  const bag = mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), bagMat, 0, 1.25, -0.22);
  const flap = mesh(new THREE.BoxGeometry(0.37, 0.14, 0.17), mat(0x8e3b28), 0, 1.42, -0.22);
  const strapGeo = new THREE.BoxGeometry(0.04, 0.42, 0.02);
  const strapL = mesh(strapGeo, mat(0x3a2a24), -0.12, 1.28, 0.17);
  const strapR = mesh(strapGeo, mat(0x3a2a24), 0.12, 1.28, 0.17);
  if (!noBag) body.add(bag, flap, strapL, strapR);
  if (!palette.npc) root.add(footRing());

  let phase = 0;
  let blend = 0; // 0 靜止 → 1 移動，平滑切換
  let t = 0;
  return {
    object: root,
    kind: 'procedural',
    gesture() {},
    update(dt, speed) {
      t += dt;
      const moving = speed > 0.1 ? 1 : 0;
      blend += (moving - blend) * Math.min(1, dt * 10);
      const run = speed > 9;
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
