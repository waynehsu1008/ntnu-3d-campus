// 展示車：機械大樓與科工 TD 區之間走道上的幾輛車（位置在 styles.json 的 showcase，造型是示意）
import * as THREE from 'three';
import { boxCapsule } from '../logic/collision.js';
import { mergeStatic } from './merge.js';

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const tire = lam(0x1b1d21);
const rim = lam(0xb9bec4);
const glass = lam(0x22303b, { emissive: 0x0a141c });
const black = lam(0x24272b);
const chrome = lam(0xd8dde2);
const light = lam(0xfff6d8, { emissive: 0xfff0c0, emissiveIntensity: 0.2 });
const tail = lam(0xd0302a, { emissive: 0xff2a1a, emissiveIntensity: 0.2 });

function box(g, sx, sy, sz, x, y, z, m, rx = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rx;
  g.add(mesh);
}

function wheel(g, r, w, x, z) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), tire);
  t.rotation.z = Math.PI / 2;
  t.position.set(x, r, z);
  g.add(t);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10), rim);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(x, r, z);
  g.add(hub);
}

/** 車頭朝 +z */
function makeShowcaseCar(kind, color) {
  const g = new THREE.Group();
  const paint = lam(new THREE.Color(color).getHex());
  if (kind === 'formula') {
    // 開放式輪子的方程式賽車：細長車身、側箱、前後翼、防滾架
    box(g, 0.62, 0.42, 2.6, 0, 0.36, 0, paint);
    box(g, 0.4, 0.26, 0.9, 0, 0.3, 1.65, paint); // 鼻錐
    box(g, 1.15, 0.34, 1.1, 0, 0.32, -0.35, paint); // 側箱
    box(g, 0.5, 0.12, 0.7, 0, 0.6, 0.15, black); // 座艙
    box(g, 0.08, 0.5, 0.08, 0, 0.82, -0.3, chrome); // 防滾架
    box(g, 0.5, 0.08, 0.08, 0, 1.06, -0.3, chrome);
    box(g, 1.45, 0.05, 0.38, 0, 0.14, 2.0, black); // 前翼
    for (const x of [-0.7, 0.7]) box(g, 0.04, 0.2, 0.4, x, 0.22, 2.0, paint);
    box(g, 1.05, 0.05, 0.42, 0, 1.08, -1.55, black); // 尾翼
    for (const x of [-0.5, 0.5]) box(g, 0.04, 0.32, 0.42, x, 0.98, -1.55, paint);
    for (const x of [-0.12, 0.12]) box(g, 0.04, 0.6, 0.06, x, 0.75, -1.4, black);
    for (const [x, z] of [[-0.68, 1.05], [0.68, 1.05], [-0.68, -1.0], [0.68, -1.0]]) wheel(g, 0.26, 0.24, x, z);
    for (const z of [1.05, -1.0]) box(g, 1.2, 0.03, 0.04, 0, 0.3, z, black); // 懸吊
  } else if (kind === 'ev') {
    // 小型電動車：短車頭、大片玻璃
    box(g, 1.6, 0.62, 3.4, 0, 0.62, 0, paint);
    box(g, 1.5, 0.62, 2.1, 0, 1.24, -0.25, glass);
    box(g, 1.52, 0.07, 1.9, 0, 1.58, -0.3, paint);
    box(g, 1.5, 0.08, 0.05, 0, 0.78, 1.71, light);
    box(g, 1.5, 0.08, 0.05, 0, 0.85, -1.71, tail);
    box(g, 1.62, 0.18, 3.42, 0, 0.36, 0, black); // 下緣飾板
    for (const [x, z] of [[-0.76, 1.1], [0.76, 1.1], [-0.76, -1.1], [0.76, -1.1]]) wheel(g, 0.31, 0.2, x, z);
  } else {
    // 三廂轎車
    box(g, 1.78, 0.66, 4.5, 0, 0.62, 0, paint);
    box(g, 1.58, 0.56, 2.2, 0, 1.22, -0.25, glass);
    box(g, 1.6, 0.07, 2.0, 0, 1.52, -0.25, paint);
    box(g, 1.6, 0.12, 0.05, 0, 0.74, 2.26, light);
    box(g, 1.6, 0.12, 0.05, 0, 0.8, -2.26, tail);
    box(g, 1.8, 0.1, 0.12, 0, 0.42, 2.28, chrome);
    for (const [x, z] of [[-0.84, 1.45], [0.84, 1.45], [-0.84, -1.45], [0.84, -1.45]]) wheel(g, 0.33, 0.22, x, z);
  }
  return g;
}

/**
 * @param {{p:[number,number], heading:number, kind:string, color:string}[]} cars
 * @returns {import('../logic/collision.js').Capsule[]}
 */
export function addShowcaseCars(scene, cars = []) {
  if (!cars.length) return [];
  const all = new THREE.Group();
  const mat = lam(0x4a4f55);
  const edge = lam(0xe8e4da);
  for (const c of cars) {
    const g = makeShowcaseCar(c.kind, c.color);
    g.position.set(c.p[0], 0.06, c.p[1]);
    g.rotation.y = c.heading;
    // 展示用的深灰地墊、白邊
    const pad = new THREE.Group();
    pad.position.set(c.p[0], 0, c.p[1]);
    pad.rotation.y = c.heading;
    box(pad, 2.9, 0.05, 5.4, 0, 0.03, 0, edge);
    box(pad, 2.7, 0.06, 5.2, 0, 0.04, 0, mat);
    all.add(g, pad);
  }
  scene.add(mergeStatic(all, { castShadow: true }));
  return cars.map((c) => boxCapsule(c.p, c.heading, 4.6, 2.0));
}
