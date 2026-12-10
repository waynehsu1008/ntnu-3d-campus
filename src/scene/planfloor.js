// 照現場平面圖組出的一層樓（配置由 src/logic/planfloor.js 算）：地板、牆、門與門牌、樓梯、電梯、廁所、家具、地上的房名。
// 牆只有 2.6 公尺高、沒有天花板，從上方斜看像剖面模型，整層一眼看得到。
import * as THREE from 'three';
import { corridorStyles, styleAt } from '../logic/planfloor.js';

const WALL_H = 2.6;
const mats = new Map();
const mat = (color, extra = {}) => {
  const k = `${color}${JSON.stringify(extra)}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, ...extra }));
  return mats.get(k);
};

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fitText(g, lines, W, H, max, font = '"Microsoft JhengHei", sans-serif') {
  let size = max;
  do {
    g.font = `bold ${size}px ${font}`;
    size -= 2;
  } while (lines.some((l) => g.measureText(l).width > W - 20) && size > 12);
  const lh = size * 1.3;
  lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * lh));
}

/** 門牌：編號一行、名稱一行（名稱太長再分一行） */
function plateTexture(code, name, target) {
  return canvasTex(512, 160, (g, W, H) => {
    g.fillStyle = target ? '#ffd23f' : '#f6f4ef';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3b4a6b';
    g.lineWidth = 6;
    g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#2b3550';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lines = [code, ...(name.length > 10 ? [name.slice(0, Math.ceil(name.length / 2)), name.slice(Math.ceil(name.length / 2))] : [name])].filter(Boolean);
    fitText(g, lines, W, H, 56);
  });
}

/** 地上的房名（大房間才畫，從上方看得到） */
function floorLabelTexture(text) {
  return canvasTex(512, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(40,50,70,0.55)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, [text], W, H, 64);
  });
}

/** 綠色逃生指示燈（白色人形＋箭頭的簡化版） */
let exitTex = null;
function exitSignTexture() {
  exitTex ??= canvasTex(128, 48, (g, W, H) => {
    g.fillStyle = '#1aa34a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.font = 'bold 30px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('←  EXIT', W / 2, H / 2 + 1);
  });
  return exitTex;
}

function signTexture(text, bg = '#1f4e79') {
  return canvasTex(256, 96, (g, W, H) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, [text], W, H, 44);
  });
}

/**
 * 走廊樣式（依現場照片）：
 * white：白牆、黑色踢腳板、酒紅色門、深咖啡框高窗、灰色水磨石、白色天花板與日光燈
 * wood：門兩側貼木紋牆板、深色門、黑色格柵天花板與燈片、淺灰水磨石
 */
const CORRIDOR = {
  white: { floor: '#9d9e9b', chips: 'light', wall: 0xf1f0ec, panel: false, door: 0x6a2730, frame: 0x1b1b1d, ceiling: 'white' },
  wood: { floor: '#c4c6c4', chips: 'mixed', wall: 0xf3f2ee, panel: true, door: 0x2f2a27, frame: 0x26211e, ceiling: 'grid' },
};

const seeded = (seed) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

/** 水磨石：底色上撒白、黑、灰色碎石，每 0.9 公尺一條分隔條（一張貼圖 1.8 公尺見方） */
export function terrazzo(base, chips) {
  const t = canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    const r = seeded(7);
    for (let i = 0; i < 9000; i++) {
      const k = r();
      const v = k < 0.45 ? 235 + r() * 20 : k < (chips === 'light' ? 0.7 : 0.8) ? 40 + r() * 50 : 120 + r() * 70;
      g.fillStyle = `rgba(${v | 0},${v | 0},${(v - 4) | 0},${0.5 + r() * 0.5})`;
      const sz = 1 + r() * (k < 0.45 ? 4 : 3);
      g.fillRect(r() * W, r() * H, sz, sz * (0.6 + r() * 0.8));
    }
    g.strokeStyle = 'rgba(70,70,68,0.55)';
    g.lineWidth = 2;
    for (const v of [1, W / 2]) {
      g.beginPath(); g.moveTo(v, 0); g.lineTo(v, H); g.stroke();
      g.beginPath(); g.moveTo(0, v); g.lineTo(W, v); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** 木紋牆板：橫向木紋，一張貼圖是一塊 0.9 公尺高的板（底部是板縫） */
function woodPanel() {
  const t = canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = '#bcab94';
    g.fillRect(0, 0, W, H);
    const r = seeded(11);
    for (let i = 0; i < 260; i++) {
      const y = r() * H;
      g.strokeStyle = r() < 0.5 ? 'rgba(150,120,88,0.35)' : 'rgba(222,205,180,0.35)';
      g.lineWidth = 0.5 + r() * 2;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(70,55,40,0.6)';
    g.fillRect(0, H - 2, W, 2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** 天花板：grid＝黑色格柵加燈片，white＝白色天花板加日光燈管（一張貼圖 1.2 公尺見方） */
export function ceilingTexture(kind) {
  const t = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = kind === 'grid' ? '#1d1e21' : '#eeeeea';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = kind === 'grid' ? '#5c5f66' : '#d2d2cc';
    g.lineWidth = 3;
    for (const v of [1, W / 2]) {
      g.beginPath(); g.moveTo(v, 0); g.lineTo(v, H); g.stroke();
      g.beginPath(); g.moveTo(0, v); g.lineTo(W, v); g.stroke();
    }
    g.fillStyle = '#fffbe8';
    if (kind === 'grid') g.fillRect(W * 0.08, H * 0.12, W * 0.34, H * 0.26);
    else g.fillRect(W * 0.05, H * 0.22, W * 0.9, H * 0.06);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** 平面的 UV 依實際尺寸重複：橫向每 su 公尺、縱向每 sv 公尺一張 */
function tileUV(geo, w, d, su, sv = su) {
  const uv = geo.attributes.uv.array;
  for (let i = 0; i < uv.length; i += 2) { uv[i] *= w / su; uv[i + 1] *= d / sv; }
  return geo;
}

function box(w, h, d, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const isLab = (name) => /實驗|工場|工廠|實習|機房|MAKER/.test(name);

/**
 * @param {ReturnType<import('../logic/planfloor.js').buildPlanFloor> & {targetLabel?:string, exitLabel?:string}} layout
 */
export function buildPlanScene(layout, highQuality) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1d22);
  const { bounds } = layout;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1.5));
  // 室內日光燈：整體補亮，牆面才會像照片一樣白
  scene.add(new THREE.AmbientLight(0xfffaf0, 0.9));
  const key = new THREE.DirectionalLight(0xfff2df, 1.4);
  key.position.set(cx + span * 0.3, 30, cz + span * 0.4);
  key.castShadow = highQuality;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 80 });
  key.target.position.set(cx, 0, cz);
  scene.add(key, key.target);

  // 走廊每一段的樣式（科工大樓同一層兩種都有，每層不同）；材質依樣式各做一份
  const segStyle = corridorStyles(layout, layout.corridor ?? 'white', `${layout.placeId ?? ''}|${layout.floorLabel ?? ''}`);
  const kit = {};
  const kitOf = (name) => {
    if (kit[name]) return kit[name];
    const cs = CORRIDOR[name] ?? CORRIDOR.white;
    kit[name] = {
      cs,
      floor: new THREE.MeshStandardMaterial({ map: terrazzo(cs.floor, cs.chips), roughness: 0.38, metalness: 0 }),
      // 天花板不受光（朝下的面只會吃到地面反光，會變得很暗），直接用貼圖原色
      ceil: new THREE.MeshBasicMaterial({ map: ceilingTexture(cs.ceiling), side: THREE.BackSide, color: 0xe6e6e6 }),
      wall: mat(cs.wall),
      wood: cs.panel ? new THREE.MeshLambertMaterial({ map: woodPanel() }) : null,
      frame: mat(cs.frame),
      leaf: mat(cs.door),
    };
    return kit[name];
  };
  const kitAt = (pt) => kitOf(styleAt(layout, segStyle, pt) ?? [...segStyle.values()][0] ?? 'white');
  // 地板：走廊水磨石（微亮）、實驗室水泥灰、一般房間淺色地磚、不能走的區域深色
  const floorMat = { C: null, lab: mat(0xa9a9a4), room: mat(0xe4ded2), V: mat(0x3a4047), W: mat(0xdfe6ea), S: mat(0xb9b4ab), E: mat(0x9aa0a6) };
  for (const r of layout.rects) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const m = r.kind === 'R' ? (isLab(r.name) ? floorMat.lab : floorMat.room) : r.kind === 'C' ? kitOf(segStyle.get(r.id)).floor : floorMat[r.kind] ?? floorMat.room;
    const geo = new THREE.PlaneGeometry(w, d);
    if (r.kind === 'C') tileUV(geo, w, d, 1.8);
    const f = new THREE.Mesh(geo, m);
    f.rotation.x = -Math.PI / 2;
    f.position.set((r.x0 + r.x1) / 2, r.kind === 'V' ? 0.02 : 0.005, (r.z0 + r.z1) / 2);
    f.receiveShadow = true;
    scene.add(f);
  }

  // 走廊上方的天花板：朝下的單面，從走廊裡抬頭看得到，從上方俯看是透明的
  for (const r of layout.rects.filter((x) => x.kind === 'C')) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const c = new THREE.Mesh(tileUV(new THREE.PlaneGeometry(w, d), w, d, 1.2), kitOf(segStyle.get(r.id)).ceil);
    c.rotation.x = -Math.PI / 2;
    c.position.set((r.x0 + r.x1) / 2, WALL_H, (r.z0 + r.z1) / 2);
    scene.add(c);
  }

  // 牆：房間那面淺色；走廊那面黑色踢腳板（wood 樣式再貼木紋牆板）；房間與走廊之間的牆上緣開一排高窗
  const wallMat = mat(CORRIDOR.white.wall);
  const base = mat(0x8a8277);
  const kick = mat(0x18181a);
  const glass = new THREE.MeshLambertMaterial({ color: 0x33424d, emissive: 0x1c2a33 });
  const winFrame = mat(0x3b2b22);
  const cork = mat(0xb88a55);
  const WIN_LO = 2.2;
  const WIN_HI = 2.52;
  for (const w of layout.walls) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const g = new THREE.Group();
    g.position.set((w.a[0] + w.b[0]) / 2, 0, (w.a[1] + w.b[1]) / 2);
    g.rotation.y = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) * -1;
    // 朝走廊的牆用那段走廊的樣式
    const k = w.face ? kitAt([(w.a[0] + w.b[0]) / 2 + w.face[0] * 0.6, (w.a[1] + w.b[1]) / 2 + w.face[1] * 0.6]) : null;
    const woodMat = k?.wood ?? null;
    box(len + 0.15, WALL_H, 0.15, k?.wall ?? wallMat, 0, WALL_H / 2, 0, g);
    if (!w.face) {
      box(len + 0.16, 0.12, 0.17, base, 0, 0.06, 0, g);
      scene.add(g);
      continue;
    }
    // 群組本地 +z 在世界裡的方向，判斷走廊在哪一面
    const lz = [Math.sin(g.rotation.y), Math.cos(g.rotation.y)];
    const side = lz[0] * w.face[0] + lz[1] * w.face[1] > 0 ? 1 : -1;
    box(len + 0.16, 0.14, 0.02, kick, 0, 0.07, side * 0.085, g);
    if (woodMat && len > 0.6) {
      const panel = new THREE.Mesh(tileUV(new THREE.PlaneGeometry(len, 2.1), len, 2.1, 2.4, 0.9), woodMat);
      panel.position.set(0, 0.14 + 1.05, side * 0.081);
      if (side < 0) panel.rotation.y = Math.PI;
      g.add(panel);
    }
    // 長長一面沒有門的牆中間掛軟木公布欄
    const ux0 = (w.b[0] - w.a[0]) / len;
    const uz0 = (w.b[1] - w.a[1]) / len;
    const doorNearMid = layout.doors.some((d) => Math.abs((d.x - w.a[0]) * uz0 - (d.z - w.a[1]) * ux0) < 0.4
      && Math.abs((d.x - w.a[0]) * ux0 + (d.z - w.a[1]) * uz0 - len / 2) < 1.6);
    if (len > 6 && !doorNearMid) {
      box(1.6, 0.9, 0.03, cork, 0, 1.5, side * 0.09, g);
      box(1.66, 0.05, 0.04, winFrame, 0, 1.97, side * 0.09, g);
      box(1.66, 0.05, 0.04, winFrame, 0, 1.03, side * 0.09, g);
    }
    // 高窗：只開在隔開房間與走廊的牆上（外牆不開），門的正上方不開
    const mx = (w.a[0] + w.b[0]) / 2 - w.face[0] * 0.3;
    const mz = (w.a[1] + w.b[1]) / 2 - w.face[1] * 0.3;
    const roomWall = layout.rects.some((r) => r.kind === 'R' && pointOnRect(r, mx, mz));
    if (roomWall && len > 1.4) {
      const ux = (w.b[0] - w.a[0]) / len;
      const uz = (w.b[1] - w.a[1]) / len;
      const gaps = layout.doors
        .filter((d) => Math.abs((d.x - w.a[0]) * uz - (d.z - w.a[1]) * ux) < 0.3)
        .map((d) => {
          const t = (d.x - w.a[0]) * ux + (d.z - w.a[1]) * uz - len / 2;
          return [t - d.w / 2 - 0.35, t + d.w / 2 + 0.35];
        });
      const n = Math.max(1, Math.round((len - 0.6) / 1.3));
      const pw = (len - 0.6) / n;
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + 0.3 + (i + 0.5) * pw;
        if (gaps.some(([a, b]) => x + pw / 2 > a && x - pw / 2 < b)) continue;
        for (const sd of [-1, 1]) box(pw - 0.08, WIN_HI - WIN_LO, 0.01, glass, x, (WIN_LO + WIN_HI) / 2, sd * 0.081, g);
        box(pw, 0.05, 0.19, winFrame, x, WIN_LO, 0, g);
        box(pw, 0.05, 0.19, winFrame, x, WIN_HI, 0, g);
        box(0.05, WIN_HI - WIN_LO, 0.19, winFrame, x - pw / 2 + 0.025, (WIN_LO + WIN_HI) / 2, 0, g);
      }
    }
    scene.add(g);
  }

  // 門：門楣、門框、往房間裡開著的門片、門牌（掛在走廊那側），目標門有黃圈與箭頭
  const knob = mat(0xc9ccd1);
  const plateMat = mat(0xd8c98a);
  const spinners = [];
  for (const d of layout.doors) {
    const g = new THREE.Group();
    g.position.set(d.x, 0, d.z);
    g.rotation.y = Math.atan2(d.n[0], d.n[1]); // 群組 +z 朝走廊
    const dk = kitAt([d.x + d.n[0] * 0.6, d.z + d.n[1] * 0.6]);
    const frame = dk.frame;
    const leafMat = dk.leaf;
    box(d.w + 0.3, WALL_H - 2.15, 0.17, wallMat, 0, 2.15 + (WALL_H - 2.15) / 2, 0, g);
    for (const s of [-1, 1]) box(0.06, 2.15, 0.2, frame, s * (d.w / 2 + 0.03), 1.075, 0, g);
    box(d.w + 0.12, 0.06, 0.2, frame, 0, 2.15, 0, g);
    // 門片開到房間裡、貼著門框一側（只是外觀，不擋路）；門旁有開關面板
    const leafW = d.w - 0.06;
    box(0.045, 2.08, leafW, leafMat, -d.w / 2 + 0.03, 1.05, -leafW / 2 - 0.08, g);
    box(0.08, 0.06, 0.06, knob, -d.w / 2 + 0.03, 1.0, -leafW + 0.02, g);
    box(0.09, 0.12, 0.015, plateMat, d.w / 2 + 0.35, 1.2, 0.085, g);
    if (d.label) {
      const target = layout.targetLabel === d.label;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), new THREE.MeshBasicMaterial({ map: plateTexture(d.code, d.name, target) }));
      plate.position.set(0, 2.38, 0.1);
      g.add(plate);
      if (target) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.7, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8 }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.03, 0.9);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
        arrow.rotation.x = Math.PI;
        arrow.position.set(0, 3.2, 0.3);
        arrow.userData.spin = true;
        g.add(ring, arrow);
      }
    }
    scene.add(g);
  }

  // 樓梯、電梯、廁所、不能走的區域
  for (const r of layout.rects) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const x = (r.x0 + r.x1) / 2;
    const z = (r.z0 + r.z1) / 2;
    if (r.kind === 'S') {
      const alongX = w >= d;
      const n = 10;
      for (let i = 0; i < n; i++) {
        const h = 0.17 * (i + 1);
        if (alongX) box(w / n, h, d * 0.48, mat(0xc3beb5), r.x0 + (i + 0.5) * (w / n), h / 2, r.z0 + d * 0.26, scene);
        else box(w * 0.48, h, d / n, mat(0xc3beb5), r.x0 + w * 0.26, h / 2, r.z0 + (i + 0.5) * (d / n), scene);
        if (alongX) box(w / n, 1.7 - h + 0.17, d * 0.48, mat(0xc3beb5), r.x1 - (i + 0.5) * (w / n), (1.7 - h + 0.17) / 2, r.z1 - d * 0.26, scene);
        else box(w * 0.48, 1.7 - h + 0.17, d / n, mat(0xc3beb5), r.x1 - w * 0.26, (1.7 - h + 0.17) / 2, r.z1 - (i + 0.5) * (d / n), scene);
      }
      label(scene, '樓梯', x, z, 2.2, '#3b6b3b');
      // 樓梯口外的走廊角落放滅火器、牆上掛綠色逃生指示燈
      const spot = [[r.x0 - 0.35, r.z0 - 0.35], [r.x1 + 0.35, r.z0 - 0.35], [r.x1 + 0.35, r.z1 + 0.35], [r.x0 - 0.35, r.z1 + 0.35]]
        .find(([px, pz]) => layout.rects.some((o) => o.kind === 'C' && pointOnRect(o, px, pz)));
      if (spot) {
        const ext = new THREE.Group();
        ext.position.set(spot[0], 0, spot[1]);
        const red = mat(0xc4161c);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 12), red);
        body.position.y = 0.25;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.1, 8), mat(0x222222));
        top.position.y = 0.55;
        ext.add(body, top);
        scene.add(ext);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.05), new THREE.MeshBasicMaterial({ map: exitSignTexture() }));
        sign.position.set(spot[0], 2.4, spot[1]);
        scene.add(sign);
      }
    } else if (r.kind === 'E') {
      box(w, WALL_H, d, mat(0x9aa0a6), x, WALL_H / 2, z, scene);
      label(scene, '電梯', x, z, WALL_H + 0.3, '#1f4e79');
    } else if (r.kind === 'W') {
      box(w, WALL_H, d, mat(0xdfe6ea), x, WALL_H / 2, z, scene);
      label(scene, r.name || '廁所', x, z, WALL_H + 0.3, '#2f6db5');
    } else if (r.kind === 'V') {
      box(w, 0.4, d, mat(0x4b5158), x, 0.2, z, scene);
      if (r.name && w * d > 20) floorText(scene, r.name, x, z, Math.min(w, d * 3, 8), 0.42);
    } else if (r.kind === 'R' && (r.code || r.name) && w * d > 12) {
      floorText(scene, [r.code, r.name].filter(Boolean).join(' '), x, z, Math.min(w * 0.9, 7), 0.02);
    }
  }

  // 家具
  for (const f of layout.furniture) {
    const g = new THREE.Group();
    g.position.set(f.x, 0, f.z);
    if (f.kind === 'desk') {
      box(f.w, 0.05, f.d, mat(0xc9a172), 0, f.h, 0, g);
      box(f.w * 0.9, f.h, 0.05, mat(0x55585e), 0, f.h / 2, -f.d / 2 + 0.05, g);
      box(0.42, 0.45, 0.42, mat(0x2f6db5), 0, 0.225, f.d / 2 + 0.3, g);
    } else if (f.kind === 'meetingTable') {
      box(f.w, 0.06, f.d, mat(0x7a5236), 0, f.h, 0, g);
      box(f.w * 0.8, f.h, f.d * 0.4, mat(0x5a3d28), 0, f.h / 2, 0, g);
    } else if (f.kind === 'bench') {
      box(f.w, 0.08, f.d, mat(0x6b7078), 0, f.h, 0, g);
      box(f.w * 0.95, f.h, f.d * 0.9, mat(0x8a9096), 0, f.h / 2, 0, g);
      box(f.w * 0.3, 0.35, f.d * 0.5, mat(0x2f3540), -f.w * 0.2, f.h + 0.2, 0, g);
    } else if (f.kind === 'officeDesk') {
      box(f.w, 0.05, f.d, mat(0xd8d2c4), 0, f.h, 0, g);
      box(f.w, f.h, 0.05, mat(0x9aa0a6), 0, f.h / 2, 0, g);
      box(0.5, 0.35, 0.05, mat(0x1d1f24), 0, f.h + 0.2, 0, g);
    } else if (f.kind === 'shelf') {
      box(f.w, f.h, f.d, mat(0x8a6d4e), 0, f.h / 2, 0, g);
    } else {
      box(f.w, f.h, f.d, mat(0xcccccc), 0, f.h / 2, 0, g);
    }
    scene.add(g);
  }

  // 出口地墊（1 樓是大門，其他樓層是樓梯口）
  const exitMat = new THREE.Mesh(new THREE.CircleGeometry(0.8, 32), new THREE.MeshBasicMaterial({ color: 0x46d17a, transparent: true, opacity: 0.55 }));
  exitMat.rotation.x = -Math.PI / 2;
  exitMat.position.set(layout.exit[0], 0.03, layout.exit[1]);
  scene.add(exitMat);
  label(scene, layout.exitLabel ?? '出口', layout.exit[0], layout.exit[1], 2.4, '#2f8f5b');

  scene.traverse((o) => o.userData.spin && spinners.push(o));
  return { scene, exitMat, spinners };
}

const pointOnRect = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

/** 立在半空中、永遠面向鏡頭的小牌子 */
function label(scene, text, x, z, y, bg) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(text, bg), depthTest: false }));
  s.scale.set(1.6, 0.6, 1);
  s.position.set(x, y, z);
  scene.add(s);
}

/** 平貼在地上的字 */
function floorText(scene, text, x, z, w, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: floorLabelTexture(text), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y + 0.01, z);
  scene.add(m);
}
