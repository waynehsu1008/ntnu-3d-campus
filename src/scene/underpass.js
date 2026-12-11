// 地下道入口：往下的樓梯（貼圖越往下越暗）、兩側矮牆與扶手、下半段的雨遮和「地下道」指示牌
import * as THREE from 'three';
import { boxCapsule } from '../logic/collision.js';
import { mergeStatic } from './merge.js';

const lam = (color) => new THREE.MeshLambertMaterial({ color });

/** 樓梯貼圖：上方淺色石階，往下一階比一階暗，最下面接近全黑 */
function stairTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const k = 1 - i / (steps - 1);
    const shade = (v) => Math.round(v * (0.12 + 0.88 * k * k));
    const y = (i * c.height) / steps;
    const h = c.height / steps;
    g.fillStyle = `rgb(${shade(196)},${shade(192)},${shade(184)})`;
    g.fillRect(0, y, c.width, h);
    g.fillStyle = `rgb(${shade(120)},${shade(116)},${shade(110)})`; // 踏階前緣的陰影
    g.fillRect(0, y + h * 0.78, c.width, h * 0.22);
    g.fillStyle = `rgb(${shade(230)},${shade(200)},${shade(60)})`; // 黃色止滑條
    g.fillRect(4, y + h * 0.1, c.width - 8, h * 0.08);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function signTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1f5aa6';
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.strokeRect(4, 4, 248, 56);
  g.fillStyle = '#ffffff';
  g.font = 'bold 34px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('⇣ 地下道', 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @param {ReturnType<import('../logic/underpass.js').underpassStairs>} stairs
 * @returns {import('../logic/collision.js').Capsule[]} 碰撞（整個樓梯口擋住，只能從入口按 E）
 */
export function addUnderpassStairs(scene, stairs) {
  if (!stairs.length) return [];
  const solid = new THREE.Group();
  const flat = new THREE.Group();
  const wall = lam(0xa7a39a);
  const rail = lam(0x2f4f43);
  const roof = lam(0x5f7f74);
  const stairMat = new THREE.MeshLambertMaterial({ map: stairTexture() });
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture() });
  const colliders = [];
  for (const s of stairs) {
    const w = Math.max(2, s.width);
    const L = s.length;
    const g = new THREE.Group();
    g.position.set(s.top[0], 0, s.top[1]);
    g.rotation.y = Math.atan2(s.dir[0], s.dir[1]); // 本地 +z：由地面往下的方向
    const box = (sx, sy, sz, x, y, z, m) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      mesh.position.set(x, y, z);
      g.add(mesh);
    };
    const hw = w / 2 + 0.12;
    for (const x of [-hw, hw]) {
      box(0.24, 1.0, L + 0.24, x, 0.5, L / 2, wall); // 矮牆
      box(0.08, 0.06, L + 0.1, x, 1.12, L / 2, rail); // 扶手
      for (let z = 0.3; z < L; z += 1.6) box(0.05, 0.14, 0.05, x, 1.04, z, rail);
    }
    box(w + 0.48, 1.0, 0.24, 0, 0.5, L + 0.12, wall); // 最下面那頭的牆
    // 雨遮：蓋住樓梯下半段，四根柱子
    const z0 = L * 0.45;
    const rl = L - z0 + 0.5;
    box(w + 0.9, 0.12, rl, 0, 2.75, z0 + rl / 2 - 0.25, roof);
    for (const x of [-hw, hw]) for (const z of [z0, L + 0.1]) box(0.1, 1.75, 0.1, x, 1.9, z, rail);
    // 指示牌掛在雨遮前緣，面向入口
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), signMat);
    sign.position.set(0, 2.47, z0 - 0.24);
    sign.rotation.y = Math.PI;
    g.add(sign);
    solid.add(g);
    // 樓梯本身（只有貼圖的平面，蓋在步道鋪面上面）
    const step = new THREE.Mesh(new THREE.PlaneGeometry(w, L), stairMat);
    step.rotation.x = -Math.PI / 2;
    step.position.set(0, 0.17, L / 2);
    const holder = new THREE.Group();
    holder.position.copy(g.position);
    holder.rotation.copy(g.rotation);
    holder.add(step);
    flat.add(holder);
    const mid = [s.top[0] + (s.dir[0] * L) / 2, s.top[1] + (s.dir[1] * L) / 2];
    colliders.push(boxCapsule(mid, g.rotation.y, L + 0.4, w + 0.6));
  }
  scene.add(mergeStatic(solid, { castShadow: true, keep: (o) => o.material === signMat })); // 指示牌有貼圖，不合併
  scene.add(solid, flat);
  return colliders;
}
