// 拆裝中的車：機械大樓與科工 TD 區之間走道（車輛實習工廠旁），位置在 styles.json 的 showcase，造型是示意
import * as THREE from 'three';
import { boxCapsule } from '../logic/collision.js';
import { mergeStatic } from './merge.js';

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const tire = lam(0x1b1d21);
const rim = lam(0xb9bec4);
const glass = lam(0x22303b, { emissive: 0x0a141c });
const black = lam(0x24272b);
const chrome = lam(0xd8dde2);
const tail = lam(0xd0302a, { emissive: 0xff2a1a, emissiveIntensity: 0.2 });
const metal = lam(0x8d949b);
const jack = lam(0xd6a21e);
const orange = lam(0xf07a1a);
const batt = lam(0x3b4148);
const toolRed = lam(0xb3261e);

function box(g, sx, sy, sz, x, y, z, m, rx = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rx;
  g.add(mesh);
}

function wheel(g, r, w, x, z, y = r) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), tire);
  t.rotation.z = Math.PI / 2;
  t.position.set(x, y, z);
  g.add(t);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10), rim);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(x, y, z);
  g.add(hub);
}

/** 拆下來平放在地上的輪胎 */
function looseWheel(g, r, w, x, z, y = w / 2) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), tire);
  t.position.set(x, y, z);
  g.add(t);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10), rim);
  hub.position.set(x, y, z);
  g.add(hub);
}

/** 頂車架（輪子拆掉的地方用它撐著） */
function stand(g, x, z, h) {
  box(g, 0.28, 0.04, 0.28, x, 0.02, z, jack);
  box(g, 0.08, h, 0.08, x, h / 2, z, jack);
}

/** 引擎：本體、汽缸蓋、進氣管 */
function engine(g, x, y, z, s = 1) {
  box(g, 0.62 * s, 0.42 * s, 0.5 * s, x, y + 0.21 * s, z, metal);
  box(g, 0.5 * s, 0.1 * s, 0.42 * s, x, y + 0.47 * s, z, black);
  for (const dz of [-0.14, 0, 0.14]) box(g, 0.06 * s, 0.14 * s, 0.06 * s, x + 0.22 * s, y + 0.5 * s, z + dz * s, chrome);
}

/**
 * 拆裝中的車，車頭朝 +z（實習工廠的作品）：
 * 方程式賽車：鼻錐與前翼拆下放旁邊、左前輪拆下、引擎外露；
 * 小型電動車：前蓋打開、左側兩輪拆下、電池組放地上；
 * 轎車：引擎蓋打開、前保險桿拆下、右前輪拆下。
 */
function makeShowcaseCar(kind, color) {
  const g = new THREE.Group();
  const paint = lam(new THREE.Color(color).getHex());
  if (kind === 'formula') {
    const lift = 0.12;
    box(g, 0.62, 0.42, 2.6, 0, 0.36 + lift, 0, paint);
    box(g, 1.15, 0.34, 1.1, 0.0, 0.32 + lift, -0.35, paint); // 側箱
    box(g, 0.5, 0.12, 0.7, 0, 0.6 + lift, 0.15, black); // 座艙
    box(g, 0.08, 0.5, 0.08, 0, 0.82 + lift, -0.3, chrome); // 防滾架
    box(g, 0.5, 0.08, 0.08, 0, 1.06 + lift, -0.3, chrome);
    engine(g, 0, 0.42 + lift, -1.05, 0.8); // 引擎外露（車殼拆掉）
    box(g, 1.05, 0.05, 0.42, 0, 1.08 + lift, -1.75, black); // 尾翼
    for (const x of [-0.5, 0.5]) box(g, 0.04, 0.32, 0.42, x, 0.98 + lift, -1.75, paint);
    for (const x of [-0.12, 0.12]) box(g, 0.04, 0.6, 0.06, x, 0.75 + lift, -1.6, black);
    wheel(g, 0.26, 0.24, 0.68, 1.05, 0.26 + lift);
    for (const x of [-0.68, 0.68]) wheel(g, 0.26, 0.24, x, -1.0, 0.26 + lift);
    stand(g, -0.5, 1.05, 0.36);
    box(g, 1.2, 0.03, 0.04, 0, 0.3 + lift, 1.05, black); // 懸吊
    // 拆下來的零件：鼻錐、前翼、左前輪
    box(g, 0.4, 0.26, 0.9, -1.75, 0.13, 1.3, paint);
    box(g, 1.45, 0.05, 0.38, -1.75, 0.03, 0.1, black);
    looseWheel(g, 0.26, 0.24, -1.7, -1.1);
  } else if (kind === 'ev') {
    const lift = 0.18;
    box(g, 1.6, 0.62, 2.2, 0, 0.62 + lift, -0.6, paint); // 前半段車殼拆掉，只剩後半
    box(g, 1.6, 0.2, 1.2, 0, 0.42 + lift, 1.1, black); // 底盤
    box(g, 1.5, 0.62, 1.6, 0, 1.24 + lift, -0.55, glass);
    box(g, 1.52, 0.07, 1.5, 0, 1.58 + lift, -0.55, paint);
    box(g, 0.5, 0.35, 0.5, 0, 0.7 + lift, 1.05, metal); // 馬達
    box(g, 0.08, 0.08, 0.6, 0.3, 0.75 + lift, 0.7, orange); // 高壓線
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 1.1), paint); // 打開的前蓋
    hood.position.set(0, 1.35 + lift, 0.7);
    hood.rotation.x = -1.0;
    g.add(hood);
    box(g, 1.5, 0.08, 0.05, 0, 0.85 + lift, -1.71, tail);
    for (const z of [1.1, -1.1]) wheel(g, 0.31, 0.2, 0.76, z, 0.31 + lift);
    for (const z of [1.1, -1.1]) stand(g, -0.6, z, 0.5);
    // 拆下來的：電池組、兩顆輪胎
    box(g, 1.1, 0.18, 1.7, -1.9, 0.09, 0.2, batt);
    box(g, 1.0, 0.02, 1.5, -1.9, 0.19, 0.2, orange);
    looseWheel(g, 0.31, 0.2, -1.85, -1.5);
    looseWheel(g, 0.31, 0.2, -1.85, -1.5, 0.31); // 疊兩顆
  } else {
    const lift = 0.15;
    box(g, 1.78, 0.66, 3.9, 0, 0.62 + lift, -0.3, paint);
    box(g, 1.58, 0.56, 2.2, 0, 1.22 + lift, -0.45, glass);
    box(g, 1.6, 0.07, 2.0, 0, 1.52 + lift, -0.45, paint);
    box(g, 1.6, 0.12, 0.05, 0, 0.8 + lift, -2.26, tail);
    engine(g, 0, 0.6 + lift, 1.15, 1.1); // 引擎室外露
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 1.3), paint);
    hood.position.set(0, 1.55 + lift, 1.05);
    hood.rotation.x = -1.1;
    g.add(hood);
    for (const [x, z] of [[-0.84, 1.45], [-0.84, -1.45], [0.84, -1.45]]) wheel(g, 0.33, 0.22, x, z, 0.33 + lift);
    stand(g, 0.7, 1.45, 0.48);
    // 拆下來的：前保險桿、右前輪
    box(g, 0.2, 0.3, 1.8, -1.9, 0.15, 0.5, paint);
    box(g, 0.12, 0.1, 1.8, -1.9, 0.35, 0.5, chrome);
    looseWheel(g, 0.33, 0.22, -1.9, -1.3);
  }
  toolCart(g, -1.9, 2.15);
  return g;
}

/** 紅色工具推車 */
function toolCart(g, x, z) {
  box(g, 0.9, 0.85, 0.5, x, 0.5, z, toolRed);
  for (const y of [0.3, 0.5, 0.7]) box(g, 0.8, 0.02, 0.02, x, y, z + 0.26, chrome);
  for (const dx of [-0.38, 0.38]) box(g, 0.08, 0.08, 0.08, x + dx, 0.04, z, black);
  box(g, 0.92, 0.04, 0.52, x, 0.94, z, black);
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
    box(pad, 4.6, 0.05, 5.6, -0.75, 0.03, 0, edge); // 往走道那側放寬，放拆下來的零件
    box(pad, 4.4, 0.06, 5.4, -0.75, 0.04, 0, mat);
    all.add(g, pad);
  }
  scene.add(mergeStatic(all, { castShadow: true }));
  return cars.map((c) => boxCapsule(c.p, c.heading, 5.0, 4.4));
}
