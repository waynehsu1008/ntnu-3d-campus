// 室內場景：依 logic/interior.js 的配置組出家具。
// 牆面只朝內（從房間外看是透明的），鏡頭在房外也能看進來，像剖面模型。
import * as THREE from 'three';
import { terrazzo, ceilingTexture } from './planfloor.js';

const mats = new Map();
function mat(color, extra = {}) {
  const key = `${color}-${JSON.stringify(extra)}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, ...extra }));
  return mats.get(key);
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const FLOORS = {
  wood: () => canvasTex(256, 256, (g, w, h) => {
    for (let y = 0; y < h; y += 32) {
      const shade = 150 + ((y / 32) % 3) * 12;
      g.fillStyle = `rgb(${shade + 40},${shade},${shade - 50})`;
      g.fillRect(0, y, w, 31);
      g.fillStyle = 'rgba(60,30,10,0.35)';
      g.fillRect(((y * 37) % w), y, 2, 31);
    }
  }),
  carpet: () => canvasTex(64, 64, (g) => { g.fillStyle = '#5b6f8a'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 64; i += 4) g.fillRect(0, i, 64, 1); }),
  tile: () => canvasTex(128, 128, (g) => { g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#c9c5bc'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 64, 64, 64); g.strokeRect(64, 0, 64, 64); g.strokeRect(0, 64, 64, 64); }),
  concrete: () => canvasTex(64, 64, (g) => { g.fillStyle = '#b9b6b0'; g.fillRect(0, 0, 64, 64); }),
  // 磨石子：灰底上細碎的石粒，每 2 公尺一條銅分隔條（台灣舊校舍走廊常見）
  terrazzo: () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#cfcbc2';
    g.fillRect(0, 0, w, h);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const v = 120 + Math.floor(r() * 110);
      g.fillStyle = `rgba(${v},${v - 6},${v - 14},0.55)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5);
    }
    g.fillStyle = '#a5875a';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, 0, 2, h);
  }),
  court: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d9a35e'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,70,20,0.18)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1); }),
  concrete: () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#535860';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 400; i++) g.fillRect((i * 37) % w, (i * 73) % h, 2, 2);
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, 0, 2, h);
  }),
};

function boxMesh(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 教室門牌：白底藍字，目標教室用黃底；單位名稱（較長）用寬牌子，太長分兩行 */
function doorPlate(code, target, unit = false) {
  const W = unit ? 512 : 256;
  const H = unit ? 160 : 96;
  return canvasTex(W, H, (g) => {
    g.fillStyle = target ? '#ffd23f' : '#f6f4ef';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1f4e79';
    g.lineWidth = 6;
    g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#1f4e79';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const chars = [...code];
    const lines = unit && chars.length > 8 ? [chars.slice(0, Math.ceil(chars.length / 2)).join(''), chars.slice(Math.ceil(chars.length / 2)).join('')] : [code];
    let size = unit ? 64 : 52;
    const fits = () => lines.every((l) => g.measureText(l).width < W - 24);
    do {
      g.font = `bold ${size}px "Microsoft JhengHei", sans-serif`;
      size -= 2;
    } while (!fits() && size > 14);
    const lh = size * 1.25;
    lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * lh + 2));
  });
}

function textSign(text, w, h) {
  const tex = canvasTex(256, 64, (g) => {
    g.fillStyle = '#1f4e79';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#fff';
    let px = 34;
    g.font = `bold ${px}px "Microsoft JhengHei", sans-serif`;
    while (px > 14 && g.measureText(text).width > 240) g.font = `bold ${--px}px "Microsoft JhengHei", sans-serif`; // 字太長就縮字
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

function painting(hue) {
  return canvasTex(128, 96, (g) => {
    g.fillStyle = `hsl(${(hue * 53) % 360},45%,82%)`;
    g.fillRect(0, 0, 128, 96);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `hsl(${(hue * 53 + i * 70) % 360},60%,${40 + i * 8}%)`;
      g.beginPath();
      g.arc(20 + ((hue + i) * 37) % 90, 15 + ((hue * 3 + i) * 23) % 66, 10 + i * 4, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** 依家具種類組模型，回傳 Group（原點在家具底部中心） */
function furniture(it) {
  const g = new THREE.Group();
  const add = (...m) => g.add(...m);
  const { w, d, h } = it;
  switch (it.kind) {
    case 'desk':
    case 'teacherDesk':
    case 'readingTable': {
      const top = it.kind === 'readingTable' ? 0x9a6b43 : it.kind === 'teacherDesk' ? 0x7a5236 : 0xc9a172;
      add(boxMesh(w, 0.05, d, mat(top), 0, h, 0));
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(boxMesh(0.05, h, 0.05, mat(0x55585e), sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06)));
      if (it.kind === 'readingTable') add(boxMesh(0.3, 0.3, 0.2, mat(0xf2e6c9, { emissive: 0x4a4020 }), 0, h + 0.17, 0));
      break;
    }
    case 'chair':
      add(boxMesh(0.42, 0.04, 0.42, mat(0x3c6e9e), 0, 0.45, 0));
      add(boxMesh(0.42, 0.42, 0.04, mat(0x3c6e9e), 0, 0.68, 0.2));
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(boxMesh(0.03, 0.45, 0.03, mat(0x55585e), sx * 0.18, 0.225, sz * 0.18));
      break;
    case 'blackboard':
      add(boxMesh(w + 0.12, h + 0.12, 0.05, mat(0x8a6a48), 0, 0, -0.01));
      add(boxMesh(w, h, 0.06, mat(it.staff ? 0xf4f4f0 : 0x2f5a46), 0, 0, 0));
      if (it.staff) for (let i = 0; i < 5; i++) add(boxMesh(w * 0.9, 0.015, 0.07, mat(0x222222), 0, -0.3 + i * 0.12, 0));
      else add(boxMesh(w * 0.5, 0.02, 0.07, mat(0xf4f4f0), -w * 0.15, 0.25, 0));
      break;
    case 'screen':
      add(boxMesh(w, h, d, mat(0xf7f7f5), 0, 0, 0));
      break;
    case 'podium':
      add(boxMesh(w, h, d, mat(0x7a5236), 0, h / 2, 0));
      break;
    case 'bookshelf': {
      add(boxMesh(w, h, d, mat(0x6e4b31), 0, h / 2, 0));
      const along = w >= d;
      const len = along ? w : d;
      for (let shelf = 0; shelf < 4; shelf++) {
        let pos = -len / 2 + 0.1;
        let i = shelf * 7;
        while (pos < len / 2 - 0.15) {
          const bw = 0.06 + ((i * 7) % 5) * 0.015;
          const bh = 0.32 + ((i * 3) % 4) * 0.03;
          const color = [0xb5543c, 0x2f6db5, 0x2f8f5b, 0xe8b923, 0x5b4a8a, 0xe9e2d6][i % 6];
          const y = 0.15 + shelf * 0.52 + bh / 2;
          for (const side of [-1, 1]) {
            const off = side * (along ? d : w) * 0.52;
            add(along ? boxMesh(bw, bh, 0.05, mat(color), pos, y, off) : boxMesh(0.05, bh, bw, mat(color), off, y, pos));
          }
          pos += bw + 0.01;
          i++;
        }
      }
      break;
    }
    case 'counter':
      add(boxMesh(w, h, d, mat(0xe9e2d6), 0, h / 2, 0));
      add(boxMesh(w + 0.1, 0.05, d + 0.1, mat(0x7a5236), 0, h, 0));
      break;
    case 'sign': {
      const s = textSign(it.text ?? '', w, h);
      s.position.set(0, 0, d / 2 + 0.45);
      s.rotation.y = Math.PI;
      add(s);
      const s2 = textSign(it.text ?? '', w, h);
      s2.position.set(0, 0, -(d / 2 + 0.45));
      add(s2);
      break;
    }
    case 'court': {
      const lines = new THREE.Group();
      const white = mat(0xffffff);
      const line = (lw, ld, x, z) => lines.add(boxMesh(lw, 0.01, ld, white, x, 0.01, z));
      line(w, 0.08, 0, -d / 2); line(w, 0.08, 0, d / 2); line(0.08, d, -w / 2, 0); line(0.08, d, w / 2, 0);
      line(w, 0.08, 0, 0);
      const circle = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.8, 40), white);
      circle.rotation.x = -Math.PI / 2;
      circle.position.y = 0.012;
      lines.add(circle);
      lines.rotation.y = Math.PI / 2;
      add(lines);
      break;
    }
    case 'hoop': {
      const face = it.z < 0 ? 1 : -1;
      add(boxMesh(0.15, h, 0.15, mat(0x3a3d42), 0, h / 2, -face * 0.1));
      add(boxMesh(1.8, 1.05, 0.05, mat(0xffffff, { transparent: true, opacity: 0.85 }), 0, h - 0.4, face * 0.15));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 6, 20), mat(0xe8792b));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, h - 0.85, face * 0.45);
      add(ring);
      break;
    }
    case 'bleacher':
      add(boxMesh(w, h, d, mat(0x8a96a3), 0, h / 2, 0));
      add(boxMesh(w * 0.9, 0.06, d, mat(0x2f6db5), 0, h + 0.03, 0));
      break;
    case 'bunk':
      for (const y of [0.45, 1.6]) {
        add(boxMesh(w, 0.08, d, mat(0x8a96a3), 0, y, 0));
        add(boxMesh(w * 0.95, 0.15, d * 0.95, mat(0xf2f2ee), 0, y + 0.11, 0));
        add(boxMesh(w * 0.6, 0.12, 0.35, mat(0xa9c7e8), 0, y + 0.24, -d / 2 + 0.3));
      }
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(boxMesh(0.05, h, 0.05, mat(0x55585e), sx * (w / 2), h / 2, sz * (d / 2)));
      break;
    case 'wardrobe':
    case 'cabinet':
      add(boxMesh(w, h, d, mat(it.kind === 'cabinet' ? 0xf2f2ee : 0x9a7b5a), 0, h / 2, 0));
      add(boxMesh(0.02, h * 0.9, 0.02, mat(0x333333), 0, h / 2, d / 2 + 0.01));
      break;
    case 'pedestal': {
      add(boxMesh(w, h, d, mat(0xf4f4f2), 0, h / 2, 0));
      const art = new THREE.Mesh(new THREE.TorusKnotGeometry(0.22, 0.07, 64, 8), mat(0xc9a14a));
      art.position.y = h + 0.35;
      add(art);
      break;
    }
    case 'frame': {
      const along = w >= d;
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(along ? w : d, h), new THREE.MeshLambertMaterial({ map: painting(it.hue ?? 0) }));
      if (!along) pic.rotation.y = Math.PI / 2;
      pic.position.z = along ? 0.04 : 0;
      pic.position.x = along ? 0 : 0.04;
      add(boxMesh(along ? w + 0.1 : 0.04, h + 0.1, along ? 0.04 : d + 0.1, mat(0x2b211c), 0, 0, 0), pic);
      break;
    }
    case 'bench':
      add(boxMesh(w, 0.08, d, mat(0x9a6b43), 0, h, 0));
      add(boxMesh(0.1, h, d * 0.8, mat(0x55585e), -w / 2 + 0.2, h / 2, 0), boxMesh(0.1, h, d * 0.8, mat(0x55585e), w / 2 - 0.2, h / 2, 0));
      break;
    case 'bed':
      add(boxMesh(w, 0.1, d, mat(0x8a96a3), 0, h - 0.15, 0));
      add(boxMesh(w * 0.95, 0.15, d * 0.95, mat(0xffffff), 0, h, 0));
      add(boxMesh(w * 0.6, 0.12, 0.35, mat(0xdbe9f6), 0, h + 0.12, -d / 2 + 0.3));
      break;
    case 'curtain':
      add(boxMesh(w, h, d, mat(0xa9d4e8, { transparent: true, opacity: 0.75 }), 0, h / 2 + 0.1, 0));
      break;
    case 'plant': {
      add(boxMesh(0.5, 0.45, 0.5, mat(0x7a5236), 0, 0.22, 0));
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), mat(0x3f7a3a));
      leaf.position.y = 0.95;
      add(leaf);
      break;
    }
    case 'stage':
      add(boxMesh(w, h, d, mat(0x8a5a36), 0, h / 2, 0));
      break;
    case 'curtainBack':
      add(boxMesh(w, h, d, mat(0x8e1f2a), 0, h / 2, 0));
      break;
    case 'seatRow':
      for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) {
        add(boxMesh(0.5, 0.1, 0.5, mat(0xa3242f), x, 0.45, 0));
        add(boxMesh(0.5, 0.5, 0.08, mat(0xa3242f), x, 0.75, 0.25));
      }
      break;
    case 'piano':
      add(boxMesh(w, 0.3, d, mat(0x151515), 0, h - 0.15, 0));
      add(boxMesh(w, 0.08, 0.25, mat(0xf4f4f0), 0, h - 0.25, d / 2 - 0.05));
      add(boxMesh(0.12, h - 0.3, 0.12, mat(0x151515), -w / 2 + 0.2, (h - 0.3) / 2, 0), boxMesh(0.12, h - 0.3, 0.12, mat(0x151515), w / 2 - 0.2, (h - 0.3) / 2, 0));
      break;
    case 'musicStand':
      add(boxMesh(0.03, h, 0.03, mat(0x222222), 0, h / 2, 0), boxMesh(0.4, 0.3, 0.02, mat(0x222222), 0, h, 0));
      break;
    case 'pool': {
      add(boxMesh(w + 0.6, 0.2, d + 0.6, mat(0xe9eef2), 0, 0.1, 0));
      const water = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), new THREE.MeshLambertMaterial({ color: 0x3fa3d6, transparent: true, opacity: 0.85, emissive: 0x0a2a40 }));
      water.position.y = 0.2;
      add(water);
      for (let i = 1; i < 6; i++) add(boxMesh(w, 0.06, 0.06, mat(i % 2 ? 0xe8b923 : 0xb5543c), 0, 0.24, -d / 2 + (i * d) / 6));
      break;
    }
    case 'startBlock':
      add(boxMesh(w, h, d, mat(0xf2f2ee), 0, h / 2, 0));
      break;
    case 'whiteboard':
      add(boxMesh(w + 0.1, h + 0.1, 0.05, mat(0xb9bec4), 0, 0, -0.01));
      add(boxMesh(w, h, 0.06, mat(0xfbfbf8), 0, 0, 0));
      add(boxMesh(w * 0.4, 0.02, 0.07, mat(0x2f6db5), -w * 0.2, 0.3, 0), boxMesh(w * 0.25, 0.02, 0.07, mat(0xb5543c), w * 0.15, 0.1, 0));
      add(boxMesh(w * 0.6, 0.05, 0.12, mat(0x9aa0a6), 0, -h / 2 - 0.05, 0.05));
      break;
    case 'oldDesk':
      // 木頭書桌（古蹟教室）：桌面加抽屜
      add(boxMesh(w, 0.06, d, mat(0x7a5236), 0, h, 0));
      add(boxMesh(w * 0.9, 0.18, d * 0.85, mat(0x6a4630), 0, h - 0.12, 0));
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(boxMesh(0.07, h, 0.07, mat(0x5a3a26), sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06)));
      break;
    case 'roundTable': {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.05, 24), mat(0xe9e2d6));
      top.position.y = h;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.25, h, 10), mat(0x55585e));
      leg.position.y = h / 2;
      add(top, leg);
      break;
    }
    case 'longDesk':
      add(boxMesh(w, 0.05, d, mat(0xc9a172), 0, h, 0), boxMesh(w, h, 0.05, mat(0x9a7b5a), 0, h / 2, -d / 2));
      break;
    case 'tier':
      add(boxMesh(w, h, d, mat(0x8a7a6a), 0, h / 2, 0));
      break;
    case 'pcDesk':
      add(boxMesh(w, 0.05, d, mat(0xe9e2d6), 0, h, 0), boxMesh(w, h, 0.05, mat(0xb9b6b0), 0, h / 2, -d / 2 + 0.03));
      for (let x = -w / 2 + 0.7; x < w / 2; x += 1.3) {
        add(boxMesh(0.55, 0.36, 0.04, mat(0x1b1d21), x, h + 0.32, -0.12));
        add(boxMesh(0.5, 0.3, 0.01, new THREE.MeshBasicMaterial({ color: 0x3f7fbf }), x, h + 0.32, -0.095));
        add(boxMesh(0.45, 0.02, 0.15, mat(0x2b2d31), x, h + 0.03, 0.12));
      }
      break;
    case 'workbench':
      add(boxMesh(w, 0.08, d, mat(0x6e7378), 0, h, 0), boxMesh(w * 0.95, 0.5, d * 0.9, mat(0x3f6f9e), 0, 0.3, 0));
      add(boxMesh(0.4, 0.3, 0.3, mat(0xe8b923), -w / 4, h + 0.19, 0), boxMesh(0.25, 0.25, 0.25, mat(0xb5543c), w / 4, h + 0.17, 0.2));
      break;
    case 'machine':
      add(boxMesh(w, h * 0.6, d, mat(0x5b7a5a), 0, h * 0.3, 0), boxMesh(w * 0.4, h * 0.4, d * 0.5, mat(0x4a5a48), w * 0.2, h * 0.8, 0));
      add(boxMesh(0.3, 0.3, 0.05, new THREE.MeshBasicMaterial({ color: 0xff5544 }), -w * 0.3, h * 0.5, d / 2 + 0.02));
      break;
    case 'toolWall':
      add(boxMesh(w, h, 0.05, mat(0xc9b28a), 0, h / 2 + 0.3, -d / 2));
      for (let i = 0; i < 9; i++) add(boxMesh(0.08, 0.4 + (i % 3) * 0.15, 0.05, mat(i % 2 ? 0x6b7078 : 0xb5543c), -w / 2 + 0.4 + i * 0.5, 1.4, -d / 2 + 0.05));
      break;
    case 'easel':
      add(boxMesh(0.05, h, 0.05, mat(0x9a7b5a), -0.25, h / 2, 0), boxMesh(0.05, h, 0.05, mat(0x9a7b5a), 0.25, h / 2, 0), boxMesh(0.05, h, 0.05, mat(0x9a7b5a), 0, h / 2, -0.3));
      add(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshLambertMaterial({ map: painting(Math.round((it.x + 7) * 3)), side: THREE.DoubleSide })));
      g.children.at(-1).position.set(0, h * 0.7, 0.05);
      break;
    case 'bulletin': {
      add(boxMesh(w, h, 0.04, mat(0xb88a5a), 0, 0, 0));
      const cols = [0xfff2a8, 0xa8d8ff, 0xffc2c2, 0xc8f0c0, 0xffffff];
      for (let i = 0; i < 6; i++) {
        const s = (it.seed ?? 0.5) * 10 + i;
        add(boxMesh(0.3 + (s % 2) * 0.1, 0.35, 0.01, mat(cols[Math.floor(s) % cols.length]), -w / 2 + 0.35 + i * 0.36, ((s * 7) % 5) * 0.08 - 0.15, -0.03));
      }
      break;
    }
    case 'clock': {
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 24), mat(0xffffff));
      face.rotation.x = Math.PI / 2;
      add(face, boxMesh(0.02, 0.18, 0.01, mat(0x111111), 0, 0.06, 0.03), boxMesh(0.13, 0.02, 0.01, mat(0x111111), 0.05, 0, 0.03));
      break;
    }
    case 'fan': {
      add(boxMesh(0.05, 0.4, 0.05, mat(0x333333), 0, 0.2, 0));
      for (let i = 0; i < 3; i++) {
        const blade = boxMesh(0.7, 0.02, 0.14, mat(0x6e4b31), 0.35, 0, 0);
        const pivot = new THREE.Group();
        pivot.rotation.y = (i / 3) * Math.PI * 2;
        pivot.add(blade);
        add(pivot);
      }
      g.userData.spin = true;
      break;
    }
    case 'ac':
      add(boxMesh(w, h, d, mat(0xf2f2ee), 0, 0, 0), boxMesh(0.02, 0.05, d * 0.9, mat(0x9aa0a6), -w / 2, -h / 3, 0));
      break;
    case 'bin':
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, h, 12), mat(0x3f7fbf)));
      g.children[0].position.y = h / 2;
      break;
    case 'locker':
      add(boxMesh(w, h, d, mat(0x8a96a3), 0, h / 2, 0), boxMesh(0.02, h * 0.9, d * 0.9, mat(0x6e7378), -w / 2, h / 2, 0));
      break;
    case 'menuBoard': {
      const tex = canvasTex(512, 128, (cg) => {
        cg.fillStyle = '#2b2420';
        cg.fillRect(0, 0, 512, 128);
        cg.fillStyle = '#ffd23f';
        cg.font = 'bold 30px "Microsoft JhengHei", sans-serif';
        cg.fillText('今日餐點', 16, 40);
        cg.fillStyle = '#f3eee6';
        cg.font = '22px "Microsoft JhengHei", sans-serif';
        ['套餐 A', '套餐 B', '麵食', '飲料'].forEach((s, i) => cg.fillText(s, 20 + (i % 2) * 250, 78 + Math.floor(i / 2) * 32));
      });
      add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })));
      break;
    }
    case 'fridge':
      add(boxMesh(w, h, d, mat(0xdfe3e6), 0, h / 2, 0));
      add(boxMesh(w * 0.85, h * 0.8, 0.02, new THREE.MeshLambertMaterial({ color: 0xbfe3f5, emissive: 0x2a3a44 }), 0, h * 0.5, d / 2 + 0.01));
      for (let i = 0; i < 4; i++) add(boxMesh(w * 0.7, 0.18, 0.1, mat([0xb5543c, 0x2f8f5b, 0xe8b923, 0x2f6db5][i]), 0, 0.4 + i * 0.4, d / 2 - 0.1));
      break;
    case 'diningTable':
    case 'longTable':
      add(boxMesh(w, 0.05, d, mat(it.kind === 'longTable' ? 0xe9e2d6 : 0x9a6b43), 0, h, 0));
      add(boxMesh(0.1, h, 0.1, mat(0x55585e), 0, h / 2, 0));
      add(boxMesh(0.35, 0.03, 0.25, mat(0xe8792b), -w * 0.2, h + 0.04, 0), boxMesh(0.08, 0.12, 0.08, mat(0xffffff), w * 0.2, h + 0.08, 0));
      break;
    case 'trayRack':
      add(boxMesh(w, h, d, mat(0x9aa0a6), 0, h / 2, 0));
      for (let i = 0; i < 5; i++) add(boxMesh(w * 0.9, 0.02, d * 0.9, mat(0xe8792b), 0, 0.3 + i * 0.2, 0));
      break;
    case 'parkingSlot':
      add(boxMesh(0.08, 0.02, d, mat(0xe8eaed), -w / 2, 0.01, 0), boxMesh(0.08, 0.02, d, mat(0xe8eaed), w / 2, 0.01, 0));
      add(boxMesh(w, 0.02, 0.08, mat(0xe8eaed), 0, 0.01, -d / 2));
      add(boxMesh(w * 0.72, 0.1, 0.16, mat(0x26292e), 0, 0.05, -d / 2 + 0.55));
      add(boxMesh(w * 0.24, 0.11, 0.17, mat(0xf2b705), -w * 0.18, 0.05, -d / 2 + 0.55), boxMesh(w * 0.24, 0.11, 0.17, mat(0xf2b705), w * 0.18, 0.05, -d / 2 + 0.55));
      break;
    case 'parkedCar': {
      const bodyMat = mat(it.color ?? 0x3b6ea5);
      add(boxMesh(w, h * 0.48, d, bodyMat, 0, h * 0.34, 0));
      add(boxMesh(w * 0.84, h * 0.38, d * 0.52, mat(0x2a333d), 0, h * 0.74, -0.15));
      add(boxMesh(w * 0.86, h * 0.06, d * 0.48, bodyMat, 0, h * 0.94, -0.15));
      for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) {
        for (const sz of [-d * 0.3, d * 0.3]) {
          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 12), mat(0x1b1d20));
          tire.rotation.z = Math.PI / 2;
          tire.position.set(sx, 0.3, sz);
          add(tire);
        }
      }
      add(boxMesh(0.28, 0.14, 0.04, mat(0xfff3b0), -w * 0.3, h * 0.36, d / 2), boxMesh(0.28, 0.14, 0.04, mat(0xfff3b0), w * 0.3, h * 0.36, d / 2));
      break;
    }
    case 'pillar':
      add(boxMesh(w, h, d, mat(0x8c929a), 0, h / 2, 0));
      add(boxMesh(w + 0.02, 0.35, d + 0.02, mat(0xf2b705), 0, 0.65, 0), boxMesh(w + 0.03, 0.14, d + 0.03, mat(0x1d1f24), 0, 0.65, 0));
      break;
    case 'parkingKiosk':
      add(boxMesh(w, h, d, mat(0x1f6b47), 0, h / 2, 0));
      add(boxMesh(w * 0.65, 0.42, 0.04, mat(0x88e1ff), 0, h * 0.68, d / 2 + 0.01));
      break;
    case 'parkingSign': {
      const tex = canvasTex(512, 112, (g, tw, th) => {
        g.fillStyle = it.exit ? '#1f7a4c' : '#1b4d89';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 4;
        g.strokeRect(4, 4, tw - 8, th - 8);
        g.fillStyle = '#ffffff';
        g.font = 'bold 46px "Noto Sans TC", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(it.label ?? 'B1 地下停車場', tw / 2, th / 2);
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ map: tex }));
      add(sign);
      break;
    }
    case 'classDoor': {
      // 門框、木門、門上小窗、門牌都用「只有正面」的平面：
      // 靠鏡頭那面牆是剖面（透明），牆上的門從牆外看會自動消失，不會擋住走廊
      const plane = (pw, ph, material, x, y, z) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), material);
        m.position.set(x, y, z);
        return m;
      };
      add(plane(w + 0.16, h + 0.08, mat(it.frameColor ?? 0x8a8f96), 0, (h + 0.08) / 2, 0.005));
      add(plane(w, h, mat(it.leaf ?? 0x9a6b43), 0, h / 2, 0.01));
      add(plane(w * 0.35, 0.5, new THREE.MeshLambertMaterial({ color: 0xbfe3f5, emissive: 0x31505f }), 0.2, h - 0.55, 0.015));
      add(plane(0.14, 0.05, mat(0xd6d6d6), -w / 2 + 0.15, 1.0, 0.02));
      if (it.unit) add(plane(1.5, 0.47, new THREE.MeshBasicMaterial({ map: doorPlate(it.code, it.target, true) }), 0, h + 0.4, 0.02));
      else add(plane(0.8, 0.3, new THREE.MeshBasicMaterial({ map: doorPlate(it.code, it.target) }), w / 2 + 0.55, 1.75, 0.02));
      if (it.target) {
        // 目標教室：門前地上一圈黃光，門上一個往下的箭頭
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.7, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.75 }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.02, 0.9);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
        arrow.rotation.x = Math.PI;
        arrow.position.set(0, h + (it.unit ? 0.95 : 0.5), 0.4);
        arrow.userData.spin = true;
        add(ring, arrow);
      }
      break;
    }
    case 'stairs': {
      // 往上的階梯（從出口旁往牆內爬），旁邊一塊「樓梯」標示
      for (let i = 0; i < 8; i++) add(boxMesh(w, 0.18 * (i + 1), d / 8, mat(0xb9b4ab), 0, 0.09 * (i + 1), d / 2 - (i + 0.5) * (d / 8)));
      add(boxMesh(0.05, 0.9, d, mat(0x55585e), -w / 2, 1.5, 0));
      const sign = textSign('樓梯 STAIRS', 1.2, 0.3);
      sign.position.set(0, 2.4, d / 2 - 0.02);
      sign.rotation.y = Math.PI;
      add(sign);
      break;
    }
    case 'elevator': {
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.3, h + 0.2), mat(0x9aa0a6));
      frame.position.set(0, (h + 0.2) / 2, 0.005);
      add(frame);
      for (const x of [-w / 4, w / 4]) {
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(w / 2 - 0.04, h - 0.1), mat(0xc9ced3, { emissive: 0x1a1d20 }));
        leaf.position.set(x, (h - 0.1) / 2, 0.012);
        add(leaf);
      }
      const shown = textSign(`電梯 ${it.floor}F`, 1.0, 0.26);
      shown.position.set(0, h + 0.35, 0.05);
      add(shown);
      const btn = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.22), mat(0x2b2f33));
      btn.position.set(w / 2 + 0.35, 1.1, 0.02);
      add(btn);
      break;
    }
    case 'floorSign': {
      const tex = canvasTex(256, 144, (cg) => {
        cg.fillStyle = '#1f4e79';
        cg.fillRect(0, 0, 256, 144);
        cg.fillStyle = '#fff';
        cg.textAlign = 'center';
        cg.font = 'bold 84px sans-serif';
        cg.fillText(it.text, 128, 92);
        cg.font = 'bold 24px "Microsoft JhengHei", sans-serif';
        cg.fillText(it.sub, 128, 130);
      });
      add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })));
      break;
    }
    case 'directory': {
      const tex = canvasTex(256, 192, (cg) => {
        cg.fillStyle = '#2b2f33';
        cg.fillRect(0, 0, 256, 192);
        cg.fillStyle = '#ffd23f';
        cg.font = 'bold 26px "Microsoft JhengHei", sans-serif';
        cg.fillText('樓層指引', 16, 36);
        cg.fillStyle = '#f3eee6';
        cg.font = '22px "Microsoft JhengHei", sans-serif';
        it.lines.forEach((l, i) => cg.fillText(l, 16, 80 + i * 36));
      });
      add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })));
      break;
    }
    case 'extinguisher':
      add(boxMesh(0.5, 0.75, 0.25, mat(0xb8bec4), 0, 0.375, -0.02));
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12), mat(0xc0392b)));
      g.children.at(-1).position.set(0, 0.35, 0.02);
      break;
    case 'fountain':
      add(boxMesh(w, h, d, mat(0xdfe3e6), 0, h / 2, 0));
      add(boxMesh(w * 0.8, 0.05, d * 0.6, mat(0x9aa0a6), 0, h + 0.02, 0.05));
      add(boxMesh(0.12, 0.06, 0.04, mat(0x2f6db5), -0.12, h * 0.8, d / 2 + 0.01), boxMesh(0.12, 0.06, 0.04, mat(0xc0392b), 0.12, h * 0.8, d / 2 + 0.01));
      break;
    default:
      add(boxMesh(w, h, d, mat(0xcccccc), 0, h / 2, 0));
  }
  return g;
}

/** 由配置產生整個室內場景 */
export function buildInteriorScene(layout, highQuality) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1d22);
  const { width: W, depth: D, height: H } = layout;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1.4));
  const key = new THREE.DirectionalLight(0xfff2df, 1.6);
  key.position.set(W * 0.3, H * 3, D * 0.6);
  key.castShadow = highQuality;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -W, right: W, top: D, bottom: -D, near: 1, far: H * 8 });
  scene.add(key);

  // 地板
  const historic = layout.era === 'historic';
  // 教學大樓走廊：照現場照片的樣子（灰色水磨石微亮、白牆黑踢腳板、門上高窗、白天花板日光燈）
  const hall = layout.type === 'corridor';
  const floorTex = hall ? terrazzo('#a3a4a1', 'light') : (FLOORS[historic ? 'wood' : layout.floor] ?? FLOORS.tile)();
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(W / (hall ? 1.8 : 4), D / (hall ? 1.8 : 4));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), hall
    ? new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.38, metalness: 0 })
    : new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 牆面（只朝內）：牆壁 + 踢腳板；有窗的牆加窗戶
  // 古蹟：米白牆＋深色木護牆板；現代：依建築種子挑一個淡色牆面
  const pastel = [0xf1ece3, 0xe6eef2, 0xf3ead8, 0xe9f0e4, 0xf0e4e4, 0xe8e4f0];
  const wallMat = new THREE.MeshLambertMaterial({ color: hall ? 0xf1f0ec : historic ? 0xf2ead8 : pastel[Math.floor((layout.wallHue ?? 0) * pastel.length) % pastel.length] });
  const wainscot = mat(0x6a4630);
  const base = mat(hall ? 0x18181a : 0x8a7a6a);
  const glass = new THREE.MeshLambertMaterial({ color: 0xbfe3f5, emissive: 0x6a8fa5 });
  const wall = (w, x, z, rotY, windows) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat);
    m.position.set(x, H / 2, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    scene.add(m);
    const bh = historic ? 1.2 : 0.15;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, bh), historic ? wainscot : base);
    b.position.set(x, bh / 2, z);
    b.rotation.y = rotY;
    b.translateZ(0.01);
    scene.add(b);
    if (windows) {
      const n = Math.max(1, Math.floor(w / 3));
      for (let i = 0; i < n; i++) {
        const tall = historic && windows !== 'high';
        const win = new THREE.Mesh(new THREE.PlaneGeometry(tall ? 1.3 : 1.6, windows === 'high' ? 1.2 : tall ? 2.4 : 1.5), glass);
        win.position.set(x, windows === 'high' ? H - 1.5 : tall ? 2.4 : 1.7, z);
        win.rotation.y = rotY;
        win.translateX(-w / 2 + (i + 0.5) * (w / n));
        win.translateZ(0.02);
        scene.add(win);
      }
    }
  };
  const winLeft = ['left', 'both', 'high'].includes(layout.windows) ? layout.windows === 'high' ? 'high' : true : false;
  const winRight = ['both', 'high'].includes(layout.windows) ? layout.windows === 'high' ? 'high' : true : false;
  wall(W, 0, -D / 2, 0, layout.windows === 'back');
  wall(W, 0, D / 2, Math.PI, false);
  wall(D, -W / 2, 0, Math.PI / 2, winLeft);
  wall(D, W / 2, 0, -Math.PI / 2, winRight);

  if (hall) {
    scene.add(new THREE.AmbientLight(0xfffaf0, 0.6));
    // 天花板只從下面看得到（朝下的單面），從上方俯看是透明的
    const ct = ceilingTexture('white');
    ct.repeat.set(W / 1.2, D / 1.2);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: ct, side: THREE.BackSide, color: 0xe6e6e6 }));
    ceil.rotation.x = -Math.PI / 2;
    ceil.position.y = H;
    scene.add(ceil);
    // 兩側長牆上緣一排高窗（深咖啡框），門的正上方、樓梯電梯與出口那段不開
    const glassHi = new THREE.MeshLambertMaterial({ color: 0x33424d, emissive: 0x1c2a33 });
    const frameHi = mat(0x3b2b22);
    const lo = 2.45;
    const hi = H - 0.25;
    for (const side of [-1, 1]) {
      const busy = layout.doors.filter((d) => d.side === side).map((d) => [d.x - 1.0, d.x + 1.0]);
      if (side > 0) busy.push([-5, 5]); // 出口那面牆中間有樓梯、電梯、出口
      for (let x = -W / 2 + 1; x + 1.3 <= W / 2 - 1; x += 1.3) {
        const cx = x + 0.65;
        if (busy.some(([a, b]) => cx + 0.65 > a && cx - 0.65 < b)) continue;
        const z = side * (D / 2 - 0.02);
        const g = new THREE.Mesh(new THREE.PlaneGeometry(1.22, hi - lo), glassHi);
        g.position.set(cx, (lo + hi) / 2, z);
        g.rotation.y = side > 0 ? Math.PI : 0;
        scene.add(g);
        for (const y of [lo, hi]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.05), frameHi);
          bar.position.set(cx, y, z);
          scene.add(bar);
        }
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, hi - lo, 0.05), frameHi);
        post.position.set(x, (lo + hi) / 2, z);
        scene.add(post);
      }
    }
  }
  // 天花板燈（漂浮的燈板，配合剖面視角不畫天花板）；走廊已經有天花板就不畫
  for (let x = -W / 2 + 3; x < W / 2 - 1 && !hall; x += 4) {
    for (let z = -D / 2 + 3; z < D / 2 - 1; z += 4) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xfffbea }));
      lamp.position.set(x, H - 0.05, z);
      scene.add(lamp);
    }
  }

  // 出口：門框 + 發光地墊
  const door = new THREE.Group();
  // 門只畫朝內的一面，鏡頭在房外時不會擋住視線
  const doorPlane = (w, h, color, y, off) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(color));
    m.position.set(0, y, D / 2 - off);
    m.rotation.y = Math.PI;
    return m;
  };
  door.add(doorPlane(1.8, 2.3, 0x6e4b31, 1.15, 0.02), doorPlane(1.5, 2.1, 0x3a2a20, 1.05, 0.03));
  const exitSign = textSign(layout.exitLabel ?? '出口 EXIT', layout.exitLabel ? 1.8 : 1.2, 0.3);
  exitSign.material = new THREE.MeshBasicMaterial({ map: exitSign.material.map, color: 0x7dffa0 });
  exitSign.position.set(0, 2.55, D / 2 - 0.08);
  exitSign.rotation.y = Math.PI;
  door.add(exitSign);
  const mat2 = new THREE.Mesh(new THREE.CircleGeometry(0.8, 32), new THREE.MeshBasicMaterial({ color: 0x46d17a, transparent: true, opacity: 0.55 }));
  mat2.rotation.x = -Math.PI / 2;
  mat2.position.set(layout.exit[0], 0.02, layout.exit[1]);
  door.add(mat2);
  scene.add(door);

  const leafColor = (layout.wallHue ?? 0) < 0.5 ? 0x6a2730 : 0x2f2a27;
  for (const it of layout.items) {
    if (hall && it.kind === 'classDoor') Object.assign(it, { leaf: leafColor, frameColor: 0x1b1b1d });
    const f = furniture(it);
    f.position.set(it.x, it.y ?? 0, it.z);
    if (it.rot) f.rotation.y = it.rot;
    scene.add(f);
  }
  const spinners = [];
  scene.traverse((o) => o.userData.spin && spinners.push(o));
  return { scene, exitMat: mat2, spinners };
}
