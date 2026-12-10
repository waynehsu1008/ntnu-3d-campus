// 照現場平面圖組出的一層樓（配置由 src/logic/planfloor.js 算）：地板、牆、門與門牌、樓梯、電梯、廁所、家具、地上的房名。
// 牆只有 2.6 公尺高、沒有天花板，從上方斜看像剖面模型，整層一眼看得到。
import * as THREE from 'three';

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

function terrazzo() {
  const t = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#cfcbc2';
    g.fillRect(0, 0, W, H);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const v = 120 + Math.floor(r() * 110);
      g.fillStyle = `rgba(${v},${v - 6},${v - 14},0.55)`;
      g.fillRect(r() * W, r() * H, 1 + r() * 2.5, 1 + r() * 2.5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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
  const key = new THREE.DirectionalLight(0xfff2df, 1.4);
  key.position.set(cx + span * 0.3, 30, cz + span * 0.4);
  key.castShadow = highQuality;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 80 });
  key.target.position.set(cx, 0, cz);
  scene.add(key, key.target);

  // 地板：走廊磨石子、實驗室水泥灰、一般房間淺色地磚、不能走的區域深色
  const tz = terrazzo();
  const floorMat = { C: new THREE.MeshLambertMaterial({ map: tz }), lab: mat(0xa9a9a4), room: mat(0xe4ded2), V: mat(0x3a4047), W: mat(0xdfe6ea), S: mat(0xb9b4ab), E: mat(0x9aa0a6) };
  for (const r of layout.rects) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const m = r.kind === 'R' ? (isLab(r.name) ? floorMat.lab : floorMat.room) : floorMat[r.kind] ?? floorMat.room;
    const geo = new THREE.PlaneGeometry(w, d);
    if (r.kind === 'C') {
      const uv = geo.attributes.uv.array;
      for (let i = 0; i < uv.length; i += 2) { uv[i] *= w / 4; uv[i + 1] *= d / 4; }
    }
    const f = new THREE.Mesh(geo, m);
    f.rotation.x = -Math.PI / 2;
    f.position.set((r.x0 + r.x1) / 2, r.kind === 'V' ? 0.02 : 0.005, (r.z0 + r.z1) / 2);
    f.receiveShadow = true;
    scene.add(f);
  }

  // 牆
  const wallMat = mat(0xece9e2);
  const base = mat(0x8a8277);
  for (const w of layout.walls) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const g = new THREE.Group();
    g.position.set((w.a[0] + w.b[0]) / 2, 0, (w.a[1] + w.b[1]) / 2);
    g.rotation.y = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) * -1;
    box(len + 0.15, WALL_H, 0.15, wallMat, 0, WALL_H / 2, 0, g);
    box(len + 0.16, 0.12, 0.17, base, 0, 0.06, 0, g);
    scene.add(g);
  }

  // 門：門楣、門框、門牌（掛在走廊那側），目標門有黃圈與箭頭
  const frame = mat(0x6b7078);
  const spinners = [];
  for (const d of layout.doors) {
    const g = new THREE.Group();
    g.position.set(d.x, 0, d.z);
    g.rotation.y = Math.atan2(d.n[0], d.n[1]); // 群組 +z 朝走廊
    box(d.w + 0.3, WALL_H - 2.15, 0.17, wallMat, 0, 2.15 + (WALL_H - 2.15) / 2, 0, g);
    for (const s of [-1, 1]) box(0.06, 2.15, 0.2, frame, s * (d.w / 2 + 0.03), 1.075, 0, g);
    box(d.w + 0.12, 0.06, 0.2, frame, 0, 2.15, 0, g);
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
