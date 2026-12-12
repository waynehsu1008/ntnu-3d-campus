// 拆裝中的實習教學車：機械大樓與科工 TD 區之間走道（車輛實習工廠旁），位置在 styles.json 的 showcase。
// 造型依大學車輛／能源實習工場常見的拆裝教學車、節能競賽車與電動車實作現場細節示意。
import * as THREE from 'three';
import { boxCapsule } from '../logic/collision.js';
import { mergeStatic } from './merge.js';

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const tire = lam(0x1b1d21);
const rim = lam(0xc4c9cf);
const brakeDisc = lam(0x9ca2a8);
const caliperRed = lam(0xc92820);
const glass = lam(0x223342, { emissive: 0x0b1722 });
const black = lam(0x23262a);
const darkMetal = lam(0x464b52);
const chrome = lam(0xdce2e8);
const headLight = lam(0xf4f6f0, { emissive: 0xfff8dc, emissiveIntensity: 0.25 });
const tail = lam(0xd0302a, { emissive: 0xff2a1a, emissiveIntensity: 0.22 });
const metal = lam(0x959ca3);
const jack = lam(0xdca61a);
const orange = lam(0xf07616);
const batt = lam(0x373e46);
const toolRed = lam(0xb8271f);
const coneOrange = lam(0xef651a);
const white = lam(0xf2f2ef);
const oilBlue = lam(0x2060a8);

function box(g, sx, sy, sz, x, y, z, m, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  g.add(mesh);
}

function cyl(g, rTop, rBot, h, x, y, z, m, rx = 0, rz = 0, seg = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, 0, rz);
  g.add(mesh);
}

function wheel(g, r, w, x, z, y = r) {
  cyl(g, r, r, w, x, y, z, tire, 0, Math.PI / 2, 16);
  cyl(g, r * 0.58, r * 0.58, w + 0.02, x, y, z, rim, 0, Math.PI / 2, 10);
  cyl(g, r * 0.2, r * 0.2, w + 0.04, x, y, z, darkMetal, 0, Math.PI / 2, 8);
}

/** 輪胎拆下後外露的煞車碟盤與紅色卡鉗 */
function exposedBrake(g, x, y, z, r = 0.16) {
  cyl(g, r, r, 0.04, x, y, z, brakeDisc, 0, Math.PI / 2, 12);
  box(g, 0.06, 0.1, 0.08, x, y + r * 0.55, z + r * 0.35, caliperRed);
}

/** 拆下來平放在地上的輪胎 */
function looseWheel(g, r, w, x, z, y = w / 2) {
  cyl(g, r, r, w, x, y, z, tire, 0, 0, 16);
  cyl(g, r * 0.58, r * 0.58, w + 0.02, x, y, z, rim, 0, 0, 10);
}

/** 三角柱頂車架（馬椅，輪子拆掉的地方撐住車底） */
function stand(g, x, z, h) {
  box(g, 0.32, 0.04, 0.32, x, 0.02, z, jack);
  cyl(g, 0.045, 0.11, h * 0.65, x, h * 0.34, z, jack, 0, 0, 4);
  box(g, 0.06, h * 0.4, 0.06, x, h * 0.8, z, darkMetal);
  box(g, 0.16, 0.03, 0.09, x, h, z, darkMetal);
}

/** 引擎：汽缸本體、氣門室蓋、進氣歧管與皮帶輪 */
function engine(g, x, y, z, s = 1) {
  box(g, 0.64 * s, 0.42 * s, 0.54 * s, x, y + 0.21 * s, z, metal);
  box(g, 0.52 * s, 0.11 * s, 0.46 * s, x, y + 0.47 * s, z, black);
  for (const dz of [-0.15, -0.05, 0.05, 0.15]) {
    box(g, 0.24 * s, 0.06 * s, 0.05 * s, x + 0.2 * s, y + 0.46 * s, z + dz * s, chrome, 0, 0, -0.35);
  }
  cyl(g, 0.09 * s, 0.09 * s, 0.05 * s, x, y + 0.24 * s, z + 0.29 * s, darkMetal, Math.PI / 2, 0, 10);
}

/** 反光三角錐 */
function cone(g, x, z) {
  box(g, 0.34, 0.03, 0.34, x, 0.015, z, black);
  cyl(g, 0.04, 0.14, 0.52, x, 0.28, z, coneOrange, 0, 0, 10);
  cyl(g, 0.075, 0.105, 0.12, x, 0.32, z, white, 0, 0, 10);
}

/** 實習區小型說明立牌（放於第一輛車旁地墊邊緣） */
function showcaseSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f6f8';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1d4f8c';
  g.fillRect(0, 0, 256, 36);
  g.strokeStyle = '#1d4f8c';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 252, 124);
  g.fillStyle = '#ffffff';
  g.font = 'bold 20px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('車輛實習教學區', 128, 19);
  g.fillStyle = '#24292e';
  g.font = 'bold 18px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  g.fillText('實習拆裝教學車（示意）', 128, 68);
  g.fillStyle = '#5c6470';
  g.font = '14px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  g.fillText('操作實習車輛，請勿攀爬', 128, 102);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * 拆裝中的車，車頭朝 +z（車輛實習工場實作現場）：
 * - 競賽車／學生方程式：流線車身、防滾籠斜撐、後擴散器、鼻錐／前翼／左前輪拆下並外露煞車碟盤
 * - 電動實習車：斜前擋風玻璃與車窗柱、外露馬達與橘色高壓配電盒 PDU、拆下電池組與兩輪
 * - 教學轎車：斜前後窗、引擎蓋附油壓撐桿、水箱護罩、前保桿與右前輪拆下並外露煞車碟盤
 */
function makeShowcaseCar(kind, color) {
  const g = new THREE.Group();
  const paint = lam(new THREE.Color(color).getHex());
  if (kind === 'formula') {
    const lift = 0.14;
    box(g, 0.64, 0.38, 2.55, 0, 0.34 + lift, 0, paint);
    box(g, 0.44, 0.22, 0.65, 0, 0.3 + lift, 1.4, paint, 0.15); // 傾斜前段車鼻座
    box(g, 1.24, 0.32, 1.15, 0, 0.3 + lift, -0.35, paint); // 左右側箱
    for (const x of [-0.62, 0.62]) box(g, 0.06, 0.24, 0.32, x, 0.3 + lift, 0.22, black); // 側箱進氣口
    box(g, 0.5, 0.14, 0.78, 0, 0.56 + lift, 0.16, black); // 賽車桶椅座艙
    // 防滾架＋後方三角斜撐
    cyl(g, 0.032, 0.032, 0.56, 0, 0.8 + lift, -0.28, chrome);
    box(g, 0.52, 0.06, 0.06, 0, 1.06 + lift, -0.28, chrome);
    for (const x of [-0.22, 0.22]) cyl(g, 0.025, 0.025, 0.66, x, 0.78 + lift, -0.58, chrome, -0.68);
    engine(g, 0, 0.38 + lift, -1.05, 0.82); // 引擎與排氣歧管外露
    // 尾翼與後擴散器
    box(g, 1.12, 0.05, 0.42, 0, 1.1 + lift, -1.78, black, 0.12);
    for (const x of [-0.54, 0.54]) box(g, 0.04, 0.36, 0.46, x, 0.98 + lift, -1.78, paint);
    for (const x of [-0.14, 0.14]) box(g, 0.04, 0.62, 0.06, x, 0.76 + lift, -1.62, black);
    box(g, 0.86, 0.16, 0.24, 0, 0.2 + lift, -1.65, darkMetal);
    // 輪胎與外露左前煞車碟盤
    wheel(g, 0.26, 0.24, 0.7, 1.05, 0.26 + lift);
    for (const x of [-0.7, 0.7]) wheel(g, 0.26, 0.24, x, -1.0, 0.26 + lift);
    exposedBrake(g, -0.64, 0.26 + lift, 1.05, 0.15);
    stand(g, -0.48, 1.05, 0.38);
    box(g, 1.28, 0.03, 0.04, 0, 0.32 + lift, 1.05, black); // 雙 A 臂懸吊
    box(g, 1.28, 0.03, 0.04, 0, 0.22 + lift, 1.05, black);
    // 拆下來的零件：鼻錐、前翼、左前輪
    box(g, 0.4, 0.24, 0.92, -1.78, 0.13, 1.28, paint);
    box(g, 1.48, 0.05, 0.38, -1.78, 0.03, 0.1, black);
    for (const dz of [-0.18, 0.18]) box(g, 0.04, 0.18, 0.38, -1.05, 0.1, 0.1 + dz * 0, paint);
    looseWheel(g, 0.26, 0.24, -1.72, -1.1);
  } else if (kind === 'ev') {
    const lift = 0.18;
    box(g, 1.64, 0.62, 2.25, 0, 0.62 + lift, -0.58, paint); // 後半車身
    box(g, 1.62, 0.2, 1.25, 0, 0.42 + lift, 1.12, black); // 電動底盤框架
    box(g, 1.5, 0.58, 1.55, 0, 1.22 + lift, -0.58, glass); // 車艙玻璃
    box(g, 1.54, 0.07, 1.48, 0, 1.54 + lift, -0.58, paint); // 車頂
    // 斜前擋風與 A 柱＋後視鏡
    box(g, 1.48, 0.05, 0.72, 0, 1.24 + lift, 0.32, glass, 0.72);
    for (const x of [-0.74, 0.74]) {
      box(g, 0.06, 0.06, 0.72, x, 1.24 + lift, 0.32, paint, 0.72);
      box(g, 0.16, 0.09, 0.1, x * 1.16, 1.04 + lift, 0.32, black);
    }
    // 外露驅動馬達、橘色高壓配電盒 (PDU)、高壓橘線與冷卻排
    cyl(g, 0.22, 0.22, 0.56, 0, 0.68 + lift, 1.02, metal, 0, Math.PI / 2, 12);
    box(g, 0.46, 0.22, 0.38, -0.35, 0.72 + lift, 0.85, darkMetal);
    box(g, 0.34, 0.14, 0.28, -0.35, 0.88 + lift, 0.85, orange); // 高壓 PDU 蓋
    for (const dx of [0.22, 0.34]) box(g, 0.06, 0.06, 0.78, dx, 0.72 + lift, 0.72, orange);
    box(g, 1.1, 0.36, 0.08, 0, 0.62 + lift, 1.68, darkMetal); // 前散熱排
    // 打開的前蓋＋兩根撐桿
    box(g, 1.52, 0.05, 1.12, 0, 1.38 + lift, 0.74, paint, -1.02);
    for (const x of [-0.66, 0.66]) cyl(g, 0.016, 0.016, 0.72, x, 1.06 + lift, 0.96, chrome, -0.35);
    box(g, 1.52, 0.09, 0.05, 0, 0.84 + lift, -1.72, tail);
    // 右側雙輪、左側拆下並外露碟盤＋頂車架
    for (const z of [1.1, -1.1]) {
      wheel(g, 0.31, 0.2, 0.78, z, 0.31 + lift);
      exposedBrake(g, -0.74, 0.31 + lift, z, 0.16);
      stand(g, -0.58, z, 0.5);
    }
    // 拆下來的：高壓電池模組（橘色警示標記）、疊放兩輪
    box(g, 1.12, 0.18, 1.72, -1.9, 0.09, 0.22, batt);
    box(g, 1.0, 0.02, 1.52, -1.9, 0.19, 0.22, orange);
    for (const dz of [-0.5, 0, 0.5]) box(g, 0.92, 0.04, 0.3, -1.9, 0.21, 0.22 + dz, darkMetal);
    looseWheel(g, 0.31, 0.2, -1.85, -1.52);
    looseWheel(g, 0.31, 0.2, -1.85, -1.52, 0.31);
  } else {
    const lift = 0.16;
    box(g, 1.78, 0.66, 3.85, 0, 0.62 + lift, -0.28, paint);
    box(g, 1.58, 0.54, 1.95, 0, 1.2 + lift, -0.52, glass);
    box(g, 1.62, 0.07, 1.85, 0, 1.5 + lift, -0.52, paint);
    // 斜前擋風、後窗與左右後視鏡、門把
    box(g, 1.54, 0.05, 0.76, 0, 1.22 + lift, 0.62, glass, 0.78);
    box(g, 1.54, 0.05, 0.68, 0, 1.2 + lift, -1.62, glass, -0.82);
    for (const x of [-0.92, 0.92]) {
      box(g, 0.18, 0.1, 0.12, x, 1.04 + lift, 0.45, paint);
      box(g, 0.04, 0.04, 0.18, x * 0.97, 0.8 + lift, -0.1, chrome);
      box(g, 0.04, 0.04, 0.18, x * 0.97, 0.8 + lift, -0.95, chrome);
    }
    // 頭燈、尾燈與水箱散熱框架
    for (const x of [-0.66, 0.66]) box(g, 0.32, 0.14, 0.06, x, 0.72 + lift, 1.66, headLight);
    box(g, 1.62, 0.12, 0.05, 0, 0.8 + lift, -2.22, tail);
    box(g, 1.0, 0.38, 0.1, 0, 0.62 + lift, 1.64, darkMetal);
    engine(g, 0, 0.58 + lift, 1.15, 1.12); // 引擎室外露
    // 掀開的引擎蓋＋油壓撐桿
    box(g, 1.7, 0.05, 1.32, 0, 1.54 + lift, 1.02, paint, -1.08);
    for (const x of [-0.72, 0.72]) cyl(g, 0.016, 0.016, 0.82, x, 1.18 + lift, 1.24, chrome, -0.28);
    for (const [x, z] of [[-0.86, 1.45], [-0.86, -1.45], [0.86, -1.45]]) wheel(g, 0.33, 0.22, x, z, 0.33 + lift);
    exposedBrake(g, 0.82, 0.33 + lift, 1.45, 0.17);
    stand(g, 0.7, 1.45, 0.49);
    // 拆下來的：前保險桿、右前輪
    box(g, 0.22, 0.32, 1.82, -1.9, 0.16, 0.5, paint);
    box(g, 0.12, 0.1, 1.82, -1.9, 0.36, 0.5, chrome);
    looseWheel(g, 0.33, 0.22, -1.9, -1.3);
  }
  toolCart(g, -1.9, 2.15);
  cone(g, -2.65, -2.35);
  return g;
}

/** 紅色工具推車（含抽屜把手、手推桿、機油桶與扳手零件盤） */
function toolCart(g, x, z) {
  box(g, 0.92, 0.86, 0.52, x, 0.5, z, toolRed);
  for (const y of [0.28, 0.48, 0.68, 0.82]) box(g, 0.8, 0.025, 0.025, x, y, z + 0.27, chrome);
  for (const dx of [-0.38, 0.38]) for (const dz of [-0.18, 0.18]) cyl(g, 0.045, 0.045, 0.04, x + dx, 0.045, z + dz, black, 0, Math.PI / 2, 8);
  box(g, 0.94, 0.04, 0.54, x, 0.95, z, black);
  // 側推桿
  cyl(g, 0.018, 0.018, 0.44, x + 0.52, 0.96, z, chrome, Math.PI / 2, 0, 8);
  // 頂部零件盤、機油桶與扳手
  box(g, 0.32, 0.04, 0.24, x - 0.22, 0.99, z, chrome);
  box(g, 0.24, 0.02, 0.05, x + 0.06, 0.98, z + 0.08, chrome, 0, 0.4, 0);
  box(g, 0.16, 0.26, 0.12, x + 0.28, 1.1, z - 0.06, oilBlue);
}

/**
 * @param {{p:[number,number], heading:number, kind:string, color:string}[]} cars
 * @returns {import('../logic/collision.js').Capsule[]}
 */
export function addShowcaseCars(scene, cars = []) {
  if (!cars.length) return [];
  const all = new THREE.Group();
  const signs = new THREE.Group();
  const mat = lam(0x4a4f55);
  const edge = lam(0xe8e4da);
  const signMat = new THREE.MeshBasicMaterial({ map: showcaseSignTexture() });

  cars.forEach((c, idx) => {
    const g = makeShowcaseCar(c.kind, c.color);
    g.position.set(c.p[0], 0.06, c.p[1]);
    g.rotation.y = c.heading;
    // 展示用的深灰地墊、白邊
    const pad = new THREE.Group();
    pad.position.set(c.p[0], 0, c.p[1]);
    pad.rotation.y = c.heading;
    box(pad, 4.6, 0.05, 5.6, -0.75, 0.03, 0, edge);
    box(pad, 4.4, 0.06, 5.4, -0.75, 0.04, 0, mat);
    all.add(g, pad);

    // 在中間那輛車（電動車）走道側立一塊小型「車輛實習教學區（示意）」立牌（在地墊範圍內不擋走道）
    if (idx === 1) {
      const sg = new THREE.Group();
      sg.position.set(c.p[0], 0.06, c.p[1]);
      sg.rotation.y = c.heading;
      box(sg, 0.05, 1.05, 0.05, -2.7, 0.52, 2.35, darkMetal);
      box(sg, 0.06, 0.48, 0.92, -2.7, 1.02, 2.35, darkMetal);
      all.add(sg);

      const board = new THREE.Group();
      board.position.set(c.p[0], 0.06, c.p[1]);
      board.rotation.y = c.heading;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.44), signMat);
      face.position.set(-2.74, 1.02, 2.35);
      face.rotation.y = -Math.PI / 2;
      board.add(face);
      signs.add(board);
    }
  });

  scene.add(mergeStatic(all, { castShadow: true }));
  scene.add(signs);
  return cars.map((c) => boxCapsule(c.p, c.heading, 5.0, 4.4));
}
