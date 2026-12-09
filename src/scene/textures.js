// 程式產生的貼圖（canvas），不需要下載圖片檔。
// 立面貼圖一格代表 4 公尺寬 × 3.6 公尺高（一個開間、一層樓），UV 以公尺為單位，由材質的 repeat 換算。
import * as THREE from 'three';

export const BAY_WIDTH = 4;
export const FLOOR_HEIGHT = 3.6;

// 固定種子的亂數，讓每次產生的貼圖一樣
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function canvasTexture(size, draw, repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) tex.repeat.set(1 / repeat[0], 1 / repeat[1]);
  return tex;
}

function drawWindow(g, x, y, w, h, { frame, glass, mullions = 1 }) {
  g.fillStyle = frame;
  g.fillRect(x - 5, y - 5, w + 10, h + 10);
  const grad = g.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, glass[0]);
  grad.addColorStop(0.55, glass[1]);
  grad.addColorStop(1, glass[0]);
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  // 反光斜線
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(x + w * 0.15, y + h);
  g.lineTo(x + w * 0.55, y);
  g.stroke();
  g.fillStyle = frame;
  for (let i = 1; i <= mullions; i++) g.fillRect(x + (w * i) / (mullions + 1) - 2, y, 4, h);
  g.fillRect(x, y + h * 0.3, w, 4);
  // 窗台
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(x - 8, y + h + 5, w + 16, 6);
}

/** 師大紅磚立面：磚縫、白色樓板線、窗戶 */
export function brickFacade() {
  return canvasTexture(256, (g, s) => {
    const r = rng(7);
    g.fillStyle = '#a84a33';
    g.fillRect(0, 0, s, s);
    const rowH = 8;
    for (let y = 0; y < s; y += rowH) {
      const offset = (y / rowH) % 2 ? 16 : 0;
      for (let x = -32 + offset; x < s; x += 32) {
        const shade = 150 + Math.floor(r() * 40);
        g.fillStyle = `rgb(${shade + 20},${Math.floor(shade * 0.42)},${Math.floor(shade * 0.3)})`;
        g.fillRect(x + 1, y + 1, 30, rowH - 2);
      }
    }
    // 樓板線（每層底部）
    g.fillStyle = '#e8e1d6';
    g.fillRect(0, s - 16, s, 16);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    g.fillRect(0, s - 18, s, 2);
    drawWindow(g, 58, 62, 140, 120, { frame: '#efe9e0', glass: ['#3c4f5e', '#6d8798'], mullions: 1 });
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 校外建築立面：三種樣式（磁磚、米色粉刷、玻璃帷幕） */
export function cityFacades() {
  const tile = canvasTexture(128, (g, s) => {
    g.fillStyle = '#cfcac2';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(0,0,0,0.06)';
    for (let i = 0; i < s; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
    }
    drawWindow(g, 24, 30, 80, 60, { frame: '#9b958c', glass: ['#46525c', '#7b8b96'], mullions: 1 });
    g.fillStyle = '#8a8a8a'; // 冷氣室外機
    g.fillRect(84, 98, 22, 14);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  const plaster = canvasTexture(128, (g, s) => {
    g.fillStyle = '#e4dccd';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(120,100,80,0.10)';
    g.fillRect(0, s - 8, s, 8);
    drawWindow(g, 30, 28, 68, 64, { frame: '#7d6f5f', glass: ['#3f4a52', '#738591'], mullions: 0 });
    g.strokeStyle = '#5a5a5a'; // 鐵窗
    g.lineWidth = 2;
    for (let x = 34; x < 98; x += 10) { g.beginPath(); g.moveTo(x, 24); g.lineTo(x, 96); g.stroke(); }
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  const glass = canvasTexture(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#5f7d92');
    grad.addColorStop(1, '#9db4c3');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#d7dde2';
    g.fillRect(0, s - 10, s, 10);
    g.fillRect(0, 0, 4, s);
    g.fillRect(s / 2 - 2, 0, 4, s);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  return [tile, plaster, glass];
}

/** 屋頂：水泥加一點斑駁 */
export function roofTexture() {
  return canvasTexture(128, (g, s) => {
    const r = rng(3);
    g.fillStyle = '#b8b4ac';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.07})`;
      g.fillRect(r() * s, r() * s, 2 + r() * 6, 2 + r() * 6);
    }
    g.strokeStyle = 'rgba(0,0,0,0.08)';
    g.strokeRect(0, 0, s, s);
  }, [8, 8]);
}

/** 柏油路面 */
export function asphaltTexture() {
  return canvasTexture(128, (g, s) => {
    const r = rng(11);
    g.fillStyle = '#6f747a';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const v = Math.floor(90 + r() * 40);
      g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
      g.fillRect(r() * s, r() * s, 1.5, 1.5);
    }
  }, [6, 6]);
}

/** 人行道地磚 */
export function pavingTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#d9d2c5';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(90,70,50,0.18)';
    g.lineWidth = 2;
    for (let i = 0; i <= s; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
    }
  }, [2, 2]);
}

/** 草地 */
export function grassTexture(base = '#7fb069') {
  return canvasTexture(128, (g, s) => {
    const r = rng(5);
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '40,80,30' : '200,230,150'},${r() * 0.18})`;
      g.fillRect(r() * s, r() * s, 1.5, 3);
    }
  }, [5, 5]);
}

/** PU 跑道：紅色加白色分道線 */
export function trackTexture() {
  return canvasTexture(64, (g, s) => {
    g.fillStyle = '#b9553a';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 200; i++) g.fillRect(Math.random() * s, Math.random() * s, 1, 1);
  }, [3, 3]);
}
