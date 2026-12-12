// 程式產生的貼圖（canvas），不需要下載圖片檔。
// 立面貼圖一格代表 4 公尺寬 × 3.6 公尺高（一個開間、一層樓），UV 以公尺為單位，由材質的 repeat 換算。
import * as THREE from 'three';

export const BAY_WIDTH = 4;
export const FLOOR_HEIGHT = 3.6;

// 固定種子的亂數，讓每次產生的貼圖一樣
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function canvasTexture(size, draw, repeat) {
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
  // 4. 師大商圈老紅磚公寓＋陽台欄杆
  const redBrick = canvasTexture(128, (g, s) => {
    g.fillStyle = '#a65c4a';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,245,235,0.12)';
    for (let y = 0; y < s; y += 8) g.fillRect(0, y, s, 1);
    drawWindow(g, 26, 22, 76, 62, { frame: '#f0e7dc', glass: ['#3a4854', '#728391'], mullions: 1 });
    g.fillStyle = '#cfc7bc';
    g.fillRect(14, 92, 100, 12); // 陽台底板
    g.strokeStyle = '#3d4248';
    g.lineWidth = 2;
    g.strokeRect(16, 74, 96, 18); // 鐵欄杆
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  // 5. 台北經典墨綠馬賽克磁磚老公寓＋白框氣密窗
  const greenTile = canvasTexture(128, (g, s) => {
    g.fillStyle = '#5c7c70';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    for (let i = 0; i < s; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
    }
    drawWindow(g, 28, 28, 72, 60, { frame: '#f3f5f6', glass: ['#3e4e57', '#7b929d'], mullions: 1 });
    g.fillStyle = '#d9dedc';
    g.fillRect(24, 90, 80, 6);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  // 6. 暖杏色洗石子立面＋深棕鋁窗＋雨遮
  const washStone = canvasTexture(128, (g, s) => {
    g.fillStyle = '#d7cbb8';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(70,58,44,0.12)';
    for (let i = 0; i < 64; i++) g.fillRect((i * 29) % s, (i * 43) % s, 2, 2);
    g.fillStyle = '#9f9382';
    g.fillRect(18, 22, 92, 7); // 遮雨棚
    drawWindow(g, 26, 29, 76, 60, { frame: '#55473a', glass: ['#424c55', '#788894'], mullions: 2 });
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  // 7. 現代淺白灰格柵商住大樓＋落地窗
  const modernGrid = canvasTexture(128, (g, s) => {
    g.fillStyle = '#e7e9ec';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#c4c9cf';
    g.fillRect(0, s - 10, s, 10);
    g.fillRect(0, 0, 8, s);
    g.fillRect(s - 8, 0, 8, s);
    drawWindow(g, 18, 18, 92, 86, { frame: '#343a40', glass: ['#4b6173', '#8ca4b5'], mullions: 2 });
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  return [tile, plaster, glass, redBrick, greenTile, washStone, modernGrid];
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

// ---------- 依參考照片做的各種立面 ----------

/** 日治時期哥德式紅磚（古蹟群）：深紅磚、白色水平飾帶、白框尖拱窗 */
export function historicBrickFacade() {
  return canvasTexture(256, (g, s) => {
    const r = rng(21);
    g.fillStyle = '#8f3a28';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 7) {
      const off = (y / 7) % 2 ? 14 : 0;
      for (let x = -28 + off; x < s; x += 28) {
        const v = 120 + Math.floor(r() * 45);
        g.fillStyle = `rgb(${v + 30},${Math.floor(v * 0.36)},${Math.floor(v * 0.26)})`;
        g.fillRect(x + 1, y + 1, 26, 5);
      }
    }
    // 白色水平飾帶（窗台線與樓板線）
    g.fillStyle = '#efe8dc';
    g.fillRect(0, s - 20, s, 20);
    g.fillRect(0, 186, s, 8);
    // 尖拱窗
    const x0 = 78, w = 100, top = 40, bottom = 182;
    g.fillStyle = '#f3eee6';
    g.beginPath();
    g.moveTo(x0 - 8, bottom + 4);
    g.lineTo(x0 - 8, top + 40);
    g.quadraticCurveTo(x0 - 8, top - 14, x0 + w / 2, top - 22);
    g.quadraticCurveTo(x0 + w + 8, top - 14, x0 + w + 8, top + 40);
    g.lineTo(x0 + w + 8, bottom + 4);
    g.closePath();
    g.fill();
    const grad = g.createLinearGradient(x0, top, x0 + w, bottom);
    grad.addColorStop(0, '#2f3d48');
    grad.addColorStop(0.6, '#5f7686');
    grad.addColorStop(1, '#2f3d48');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x0, bottom);
    g.lineTo(x0, top + 40);
    g.quadraticCurveTo(x0, top - 4, x0 + w / 2, top - 10);
    g.quadraticCurveTo(x0 + w, top - 4, x0 + w, top + 40);
    g.lineTo(x0 + w, bottom);
    g.closePath();
    g.fill();
    g.fillStyle = '#f3eee6';
    g.fillRect(x0 + w / 2 - 3, top - 8, 6, bottom - top + 8);
    for (const y of [top + 40, top + 90]) g.fillRect(x0, y, w, 5);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 行政大樓（H101，1928 年「小總督府」）：深紅磚、灰色洗石子仿石隅石與腰帶、雙開尖拱窗配洗石子拱頂石 */
export function adminBrickFacade() {
  return canvasTexture(256, (g, s) => {
    const r = rng(101);
    g.fillStyle = '#863222';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 7) {
      const off = (y / 7) % 2 ? 14 : 0;
      for (let x = -28 + off; x < s; x += 28) {
        const v = 115 + Math.floor(r() * 40);
        g.fillStyle = `rgb(${v + 34},${Math.floor(v * 0.34)},${Math.floor(v * 0.24)})`;
        g.fillRect(x + 1, y + 1, 26, 5);
      }
    }
    // 兩側灰色洗石子仿石壁柱（隅石交錯）
    for (let y = 0; y < s; y += 22) {
      const w = (y / 22) % 2 ? 22 : 16;
      g.fillStyle = '#cbc5ba';
      g.fillRect(0, y + 1, w, 19);
      g.fillRect(s - w, y + 1, w, 19);
    }
    // 灰色洗石子水平腰帶與窗台線
    g.fillStyle = '#d2ccc0';
    g.fillRect(0, s - 22, s, 22);
    g.fillRect(0, 184, s, 10);
    // 雙聯窄尖拱窗（左右對稱）
    for (const x0 of [46, 146]) {
      const w = 64, top = 46, bottom = 180;
      g.fillStyle = '#cfc9bd';
      g.beginPath();
      g.moveTo(x0 - 6, bottom + 4);
      g.lineTo(x0 - 6, top + 28);
      g.quadraticCurveTo(x0 - 6, top - 10, x0 + w / 2, top - 16);
      g.quadraticCurveTo(x0 + w + 6, top - 10, x0 + w + 6, top + 28);
      g.lineTo(x0 + w + 6, bottom + 4);
      g.closePath();
      g.fill();
      const grad = g.createLinearGradient(x0, top, x0 + w, bottom);
      grad.addColorStop(0, '#2a3742');
      grad.addColorStop(0.55, '#556c7c');
      grad.addColorStop(1, '#2a3742');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x0, bottom);
      g.lineTo(x0, top + 28);
      g.quadraticCurveTo(x0, top - 2, x0 + w / 2, top - 6);
      g.quadraticCurveTo(x0 + w, top - 2, x0 + w, top + 28);
      g.lineTo(x0 + w, bottom);
      g.closePath();
      g.fill();
      g.fillStyle = '#e6e0d4';
      g.fillRect(x0 + w / 2 - 2, top - 4, 4, bottom - top + 4);
      g.fillRect(x0, top + 44, w, 4);
      g.fillRect(x0, top + 90, w, 4);
    }
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 禮堂（H113，1929 年原高等學校講堂）：高聳紅磚扶壁柱、哥德式細長尖拱窗花格、洗石子滴水線 */
export function auditoriumBrickFacade() {
  return canvasTexture(256, (g, s) => {
    const r = rng(113);
    g.fillStyle = '#7d2e20';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 7) {
      const off = (y / 7) % 2 ? 14 : 0;
      for (let x = -28 + off; x < s; x += 28) {
        const v = 110 + Math.floor(r() * 38);
        g.fillStyle = `rgb(${v + 30},${Math.floor(v * 0.32)},${Math.floor(v * 0.22)})`;
        g.fillRect(x + 1, y + 1, 26, 5);
      }
    }
    // 兩側突出紅磚扶壁柱與陰影
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(26, 0, 8, s);
    g.fillRect(s - 34, 0, 8, s);
    g.fillStyle = '#cfc9bd';
    g.fillRect(0, 0, 26, 12);
    g.fillRect(s - 26, 0, 26, 12);
    g.fillRect(0, s - 18, s, 18);
    // 高挑哥德尖拱長窗
    const x0 = 84, w = 88, top = 26, bottom = 216;
    g.fillStyle = '#d8d2c6';
    g.beginPath();
    g.moveTo(x0 - 8, bottom + 4);
    g.lineTo(x0 - 8, top + 48);
    g.quadraticCurveTo(x0 - 8, top - 12, x0 + w / 2, top - 20);
    g.quadraticCurveTo(x0 + w + 8, top - 12, x0 + w + 8, top + 48);
    g.lineTo(x0 + w + 8, bottom + 4);
    g.closePath();
    g.fill();
    const grad = g.createLinearGradient(x0, top, x0 + w, bottom);
    grad.addColorStop(0, '#26343f');
    grad.addColorStop(0.5, '#4c6578');
    grad.addColorStop(1, '#26343f');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x0, bottom);
    g.lineTo(x0, top + 48);
    g.quadraticCurveTo(x0, top - 2, x0 + w / 2, top - 10);
    g.quadraticCurveTo(x0 + w, top - 2, x0 + w, top + 48);
    g.lineTo(x0 + w, bottom);
    g.closePath();
    g.fill();
    // 窗花石框直欞與橫欞
    g.fillStyle = '#e5dfd3';
    g.fillRect(x0 + w / 3 - 2, top + 12, 4, bottom - top - 12);
    g.fillRect(x0 + (w * 2) / 3 - 2, top + 12, 4, bottom - top - 12);
    for (const y of [top + 52, top + 106, top + 156]) g.fillRect(x0, y, w, 4);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 現代磁磚大樓：三種變化（紅褐方格窗、橘褐直條窗、深褐寬窗＋遮陽板） */
const TILE_VARIANTS = [
  { base: '#9a4f37', band: '#d9d0c4', win: [16, 22, 96, 76], mullions: 2 },
  { base: '#b06a48', band: '#efe6d8', win: [34, 14, 60, 92], mullions: 1 },
  { base: '#7e4436', band: '#c9c0b4', win: [8, 30, 112, 60], mullions: 3, fin: true },
];
const tileCache = new Map();
export function modernTileFacade(variant = 0) {
  const v = TILE_VARIANTS[variant % TILE_VARIANTS.length];
  if (tileCache.has(v)) return tileCache.get(v);
  const tex = canvasTexture(128, (g, s) => {
    g.fillStyle = v.base;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < s; i += 6) {
      g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
    }
    g.fillStyle = v.band;
    g.fillRect(0, s - 10, s, 10);
    drawWindow(g, ...v.win, { frame: '#3b3b3b', glass: ['#3c4a55', '#7d93a3'], mullions: v.mullions });
    if (v.fin) {
      g.fillStyle = v.band;
      g.fillRect(0, 20, s, 6); // 遮陽板
    }
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
  tileCache.set(v, tex);
  return tex;
}

/** 一樓店面：四間店一組（16 公尺），每間招牌顏色不同，有鐵捲門或玻璃 */
export function shopfrontTexture() {
  return canvasTexture(512, (g, s) => {
    const r = rng(91);
    const stores = [
      ['滷味', '#b83227'],
      ['鹽酥雞', '#d97724'],
      ['服飾', '#2c3e50'],
      ['手搖飲', '#2f8f5b'],
    ];
    for (let i = 0; i < 4; i++) {
      const x = i * 128;
      const [word, col] = stores[i];
      g.fillStyle = i % 2 ? '#545960' : '#656058';
      g.fillRect(x, 0, 128, s);
      // 招牌燈箱
      g.fillStyle = col;
      g.fillRect(x + 4, 34, 120, 88);
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = 3;
      g.strokeRect(x + 7, 37, 114, 82);
      g.fillStyle = '#fff';
      g.font = `bold ${word.length > 2 ? 36 : 48}px "Microsoft JhengHei", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(word, x + 64, 78);
      // 遮雨棚
      g.fillStyle = i % 3 === 0 ? '#a83228' : i % 3 === 1 ? '#295b8a' : '#326b49';
      g.fillRect(x + 2, 130, 124, 24);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let sx = x + 6; sx < x + 122; sx += 16) g.fillRect(sx, 130, 6, 24);
      // 店門：亮燈玻璃櫥窗或拉門
      if (r() > 0.25) {
        const grad = g.createLinearGradient(x, 162, x, s);
        grad.addColorStop(0, '#fae8b4');
        grad.addColorStop(1, '#9c8353');
        g.fillStyle = grad;
        g.fillRect(x + 8, 162, 112, s - 172);
        g.fillStyle = 'rgba(40,40,40,0.65)';
        g.fillRect(x + 62, 162, 4, s - 172);
      } else {
        g.fillStyle = '#9aa0a6';
        g.fillRect(x + 8, 162, 112, s - 172);
        g.fillStyle = 'rgba(0,0,0,0.16)';
        for (let y = 166; y < s - 10; y += 8) g.fillRect(x + 8, y, 112, 2);
      }
    }
  }, [16, FLOOR_HEIGHT]);
}

/**
 * 師大夜市多組一樓店面貼圖（8 組 × 4 間 = 32 種店景，避免巷弄重複貼圖）：
 * 0: 燈籠滷味總店／屈臣氏藥妝組  1: 師園鹽酥雞／手搖飲組
 * 2: 許記生煎包／古著服飾組      3: 麻辣天后／泰式料理組
 * 4: 師大.COM 現代美妝商場組     5: 教會團契素雅石牆木門組
 * 6: 好好味菠蘿油／阿諾可麗餅組   7: 牛魔王牛排／日式拉麵組
 */
export function nightMarketShopTextures() {
  const GROUPS = [
    [['燈籠滷味', '#8b1e16', '#f7d47c'], ['屈臣氏', '#008c8c', '#ffffff'], ['服飾精品', '#343b46', '#f2e8cf'], ['手搖飲', '#2d7a4f', '#ffffff']],
    [['師園鹽酥雞', '#e0a818', '#a31b14'], ['青蛙撞奶', '#2c6b45', '#fff8e1'], ['韓系飾品', '#5b435c', '#fceef5'], ['生活百貨', '#1f5a8c', '#ffffff']],
    [['許記生煎包', '#c43e2b', '#fff4dc'], ['古著選物', '#544639', '#efe5d1'], ['文青書屋', '#3b5249', '#f4efe6'], ['冰火菠蘿', '#c77d24', '#fff8e7']],
    [['麻辣天后', '#9e1919', '#ffd166'], ['泰式料理', '#2a6f68', '#fef3c7'], ['韓式烤肉', '#3c3430', '#f8d49a'], ['手作豆花', '#7c5338', '#fff5e4']],
    [['師大.COM', '#1e242b', '#9ad4ff'], ['美妝旗艦', '#b5446e', '#ffffff'], ['潮牌服飾', '#262626', '#f5f5f5'], ['咖啡烘焙', '#5c4033', '#f5e6cc']],
    [['迦南會團契', '#8d8374', '#ffffff'], ['教會書房', '#6b655a', '#f7f3eb'], ['素雅石牆', '#7a756b', '#f2ede4'], ['木門窗景', '#6b5344', '#f4ebd9']],
    [['阿諾可麗餅', '#b84b39', '#fff4db'], ['好好味菠蘿', '#d48221', '#ffffff'], ['異國餐酒', '#2e3a47', '#f5deb3'], ['日系雜貨', '#4e6353', '#f7f5ee']],
    [['牛魔王牛排', '#7a1c1c', '#ffe082'], ['日式拉麵', '#3b2d24', '#fcecc9'], ['港式茶餐', '#275c4a', '#fff6dc'], ['義式小館', '#46583a', '#f7f1e3']],
  ];
  return GROUPS.map((stores, gi) =>
    canvasTexture(512, (g, s) => {
      const r = rng(200 + gi * 37);
      const isChurch = gi === 5;
      for (let i = 0; i < 4; i++) {
        const x = i * 128;
        const [word, bgCol, fgCol] = stores[i];
        g.fillStyle = isChurch ? '#cfc8ba' : i % 2 ? '#4d5259' : '#5f5950';
        g.fillRect(x, 0, 128, s);
        if (isChurch) {
          // 教會團契：素雅洗石子牆＋木質十字窗門，不放夜市攤販招牌
          g.fillStyle = '#b9b1a2';
          g.fillRect(x + 8, 22, 112, 68);
          g.fillStyle = '#f5f1e8';
          g.font = 'bold 20px "Microsoft JhengHei", sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(word, x + 64, 56);
          g.fillStyle = '#6e4e37';
          g.fillRect(x + 24, 130, 80, s - 140);
          g.fillStyle = '#f5e8c8';
          g.fillRect(x + 34, 146, 60, 110);
          continue;
        }
        // 招牌燈箱
        g.fillStyle = bgCol;
        g.fillRect(x + 4, 30, 120, 90);
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = 3;
        g.strokeRect(x + 7, 33, 114, 84);
        g.fillStyle = fgCol;
        const fs = word.length >= 5 ? 23 : word.length >= 4 ? 27 : word.length === 3 ? 34 : 44;
        g.font = `bold ${fs}px "Microsoft JhengHei", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(word, x + 64, 75);
        // 遮雨棚
        g.fillStyle = i % 2 === 0 ? bgCol : '#2c3e50';
        g.fillRect(x + 2, 128, 124, 24);
        g.fillStyle = 'rgba(255,255,255,0.28)';
        for (let sx = x + 6; sx < x + 122; sx += 16) g.fillRect(sx, 128, 6, 24);
        // 明亮夜市櫥窗／攤台
        if (r() > 0.14) {
          const grad = g.createLinearGradient(x, 160, x, s);
          grad.addColorStop(0, '#ffe9b8');
          grad.addColorStop(1, '#9c7d48');
          g.fillStyle = grad;
          g.fillRect(x + 8, 160, 112, s - 170);
          g.fillStyle = 'rgba(35,35,35,0.65)';
          g.fillRect(x + 62, 160, 4, s - 170);
          // 食物攤台／吧台剪影
          g.fillStyle = '#4a3a2d';
          g.fillRect(x + 12, s - 120, 104, 110);
        } else {
          g.fillStyle = '#8f969c';
          g.fillRect(x + 8, 160, 112, s - 170);
          g.fillStyle = 'rgba(0,0,0,0.18)';
          for (let y = 164; y < s - 10; y += 8) g.fillRect(x + 8, y, 112, 2);
        }
      }
    }, [16, FLOOR_HEIGHT])
  );
}

/**
 * 師大夜市二樓以上老台北公寓立面（4 種不同風格）：
 * 0: 乳白馬賽克小磁磚＋綠色鐵窗＋冷氣室外機
 * 1: 淡粉米色二丁掛＋不鏽鋼鐵窗＋陽台花架
 * 2: 灰色洗石子＋深灰鋁窗＋橫向雨庇
 * 3: 現代深灰藍玻璃帷幕＋白鋁框（師大.COM 等較新大樓）
 */
export function nightMarketUpperFacades() {
  return [0, 1, 2, 3].map((idx) =>
    canvasTexture(128, (g, s) => {
      const r = rng(400 + idx * 41);
      if (idx === 0) {
        g.fillStyle = '#dcd7cc';
        g.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 6) {
          for (let x = 0; x < s; x += 6) {
            const v = 205 + Math.floor(r() * 24);
            g.fillStyle = `rgb(${v},${v - 4},${v - 11})`;
            g.fillRect(x, y, 5, 5);
          }
        }
        drawWindow(g, 20, 26, 88, 62, { frame: '#2e5d45', glass: ['#283640', '#4f6573'], mullions: 2 });
        // 綠色防盜鐵窗橫條
        g.fillStyle = 'rgba(215,222,218,0.65)';
        for (let wx = 26; wx < 104; wx += 14) g.fillRect(wx, 26, 2, 62);
        g.fillStyle = '#d4d0c8';
        g.fillRect(86, 72, 24, 16); // 冷氣室外機
      } else if (idx === 1) {
        g.fillStyle = '#d8bfb2';
        g.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 8) {
          for (let x = 0; x < s; x += 16) {
            const v = 0.92 + r() * 0.14;
            g.fillStyle = `rgb(${Math.round(216 * v)},${Math.round(190 * v)},${Math.round(176 * v)})`;
            g.fillRect(x + 1, y + 1, 14, 6);
          }
        }
        drawWindow(g, 18, 22, 92, 64, { frame: '#c8cdd2', glass: ['#32404a', '#5f7685'], mullions: 2 });
        g.fillStyle = '#b49c8f';
        g.fillRect(10, 92, 108, 18); // 陽台花台
      } else if (idx === 2) {
        g.fillStyle = '#b8b4aa';
        g.fillRect(0, 0, s, s);
        for (let i = 0; i < 800; i++) {
          const v = 160 + r() * 48;
          g.fillStyle = `rgba(${v},${v - 2},${v - 8},0.4)`;
          g.fillRect(r() * s, r() * s, 1, 1);
        }
        g.fillStyle = '#9b978d';
        g.fillRect(14, 16, 100, 7); // 窗頂雨庇
        drawWindow(g, 18, 25, 92, 62, { frame: '#3b4248', glass: ['#2a353e', '#516573'], mullions: 2 });
      } else {
        g.fillStyle = '#3b4652';
        g.fillRect(0, 0, s, s);
        drawWindow(g, 6, 12, 116, 98, { frame: '#cfd5dc', glass: ['#2e4356', '#567896'], mullions: 3 });
        g.fillStyle = '#9aa3ad';
        g.fillRect(0, 114, s, 14);
      }
    }, [BAY_WIDTH, FLOOR_HEIGHT])
  );
}

/** 白色清水混凝土＋水平帶狀窗（圖書館、綜合型大樓） */
export function ribbonFacade() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#e6e3dc';
    g.fillRect(0, 0, s, s);
    const grad = g.createLinearGradient(0, 30, 0, 96);
    grad.addColorStop(0, '#41566a');
    grad.addColorStop(1, '#8aa4b8');
    g.fillStyle = grad;
    g.fillRect(0, 34, s, 58);
    g.fillStyle = '#c9c5bc';
    for (let x = 0; x < s; x += 32) g.fillRect(x, 34, 3, 58);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.fillRect(0, 92, s, 4);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 鈦金屬板（美術館）：銀灰色金屬板、少量窄窗 */
export function titaniumFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(33);
    for (let y = 0; y < s; y += 32) {
      for (let x = 0; x < s; x += 64) {
        const v = 150 + Math.floor(r() * 40);
        const grad = g.createLinearGradient(x, y, x + 64, y + 32);
        grad.addColorStop(0, `rgb(${v},${v + 4},${v + 10})`);
        grad.addColorStop(1, `rgb(${v + 30},${v + 32},${v + 36})`);
        g.fillStyle = grad;
        g.fillRect(x + 1, y + 1, 62, 30);
      }
    }
    g.fillStyle = '#2f3a44';
    g.fillRect(88, 40, 10, 60);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 師大總圖書館、博愛大樓（依 2025/2 與 2011/3 Google 街景）：
 * 暖紅褐色細長丁掛面磚，搭配每層連續的深色鋁框細窗櫺水平帶窗
 */
export function libraryBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(202);
    // 暖紅褐色丁掛面磚（細長條錯縫）
    g.fillStyle = '#8b523f';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 5) {
      const off = (y / 5) % 2 ? 7 : 0;
      for (let x = -14 + off; x < s; x += 14) {
        const v = 0.88 + r() * 0.22;
        g.fillStyle = `rgb(${Math.round(166 * v)},${Math.round(102 * v)},${Math.round(79 * v)})`;
        g.fillRect(x + 1, y + 1, 12, 3.5);
      }
    }
    // 連續水平帶窗（較深色茶灰玻璃＋細垂直鋁窗櫺）
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 34, s, 4); // 窗上深影
    const grad = g.createLinearGradient(0, 38, 0, 82);
    grad.addColorStop(0, '#2a333b');
    grad.addColorStop(0.5, '#3e4c57');
    grad.addColorStop(1, '#262f36');
    g.fillStyle = grad;
    g.fillRect(0, 38, s, 44);
    // 玻璃微光反射與垂直細鋁框
    g.fillStyle = 'rgba(180,205,220,0.18)';
    g.fillRect(0, 42, s, 10);
    g.fillStyle = '#2d3135';
    g.fillRect(0, 37, s, 3);
    g.fillRect(0, 80, s, 3);
    for (let x = 0; x < s; x += 16) g.fillRect(x, 38, 2, 44);
    // 窗下淺色水平細飾條
    g.fillStyle = '#b48a78';
    g.fillRect(0, 83, s, 3);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 校內車道／廣場通道鋪面（依圖書館校區街景）：溫潤淺灰洗石子與透水磚，與校外黑柏油明顯區分 */
export function campusDriveTexture() {
  return canvasTexture(128, (g, s) => {
    const r = rng(91);
    g.fillStyle = '#b9b6ae';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const v = 160 + Math.floor(r() * 42);
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      g.fillRect(r() * s, r() * s, 2, 2);
    }
    g.strokeStyle = 'rgba(90,88,82,0.16)';
    g.lineWidth = 1;
    for (let y = 0; y < s; y += 32) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
    }
  }, [3, 3]);
}

/**
 * 誠正勤樸大樓、教育學院大樓、樂群樓（依 2025/2 Google 街景）：
 * 深暖紅褐面磚＋規律垂直深凹方窗格柵＋淺灰混凝土樓板細帶
 */
export function campusRedGridFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(108);
    g.fillStyle = '#8b4231';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.86 + r() * 0.24;
        g.fillStyle = `rgb(${Math.round(158 * v)},${Math.round(76 * v)},${Math.round(56 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 垂直紅磚壁柱陰影
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(14, 18, 4, 78);
    g.fillRect(74, 18, 4, 78);
    // 雙格深凹金屬窗（每開間兩組規律垂直方窗）
    for (const wx of [18, 78]) {
      g.fillStyle = '#2d343a';
      g.fillRect(wx, 20, 42, 70);
      g.fillStyle = '#3f4c56';
      g.fillRect(wx + 3, 23, 17, 64);
      g.fillRect(wx + 22, 23, 17, 64);
      g.fillStyle = 'rgba(180,205,220,0.2)';
      g.fillRect(wx + 4, 24, 6, 62);
      g.fillStyle = '#b4b0a7';
      g.fillRect(wx - 2, 90, 46, 5); // 淺灰窗台
    }
    // 淺灰混凝土樓板橫帶
    g.fillStyle = '#c5c0b6';
    g.fillRect(0, 118, s, 10);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 誠大樓（H106，依師大路街景）：
 * 10 層赤陶紅褐面磚＋兩側灰色洗石子角柱＋突出混凝土遮陽眉樑＋三開鋁框推拉窗
 */
export function chengBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(106);
    g.fillStyle = '#8f4534';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.86 + r() * 0.24;
        g.fillStyle = `rgb(${Math.round(162 * v)},${Math.round(78 * v)},${Math.round(58 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 兩側灰色洗石子角柱
    g.fillStyle = '#b8b3a8';
    g.fillRect(0, 0, 10, s);
    g.fillRect(s - 10, 0, 10, s);
    // 窗頂混凝土遮陽眉樑與陰影
    g.fillStyle = '#c8c3b8';
    g.fillRect(10, 16, s - 20, 7);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(10, 23, s - 20, 4);
    drawWindow(g, 14, 27, 100, 62, { frame: '#d0d4d8', glass: ['#2f3d47', '#556a78'], mullions: 2 });
    // 淺灰洗石子樓板帶
    g.fillStyle = '#bfbab0';
    g.fillRect(0, 116, s, 12);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 正大樓（H107，低層教學棟）：
 * 沉穩深紅褐面磚＋寬幅四連教學窗＋洗石子窗台與加厚樓板腰帶
 */
export function zhengBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(107);
    g.fillStyle = '#823c2d';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.85 + r() * 0.24;
        g.fillStyle = `rgb(${Math.round(146 * v)},${Math.round(68 * v)},${Math.round(50 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 寬幅教學窗配上方氣窗橫檔
    drawWindow(g, 8, 22, 112, 68, { frame: '#c4bfb6', glass: ['#2d3a44', '#566b79'], mullions: 3 });
    g.fillStyle = '#c4bfb6';
    g.fillRect(8, 38, 112, 4);
    // 加厚淺灰洗石子基座／樓板帶
    g.fillStyle = '#c9c4ba';
    g.fillRect(0, 112, s, 16);
    g.fillStyle = '#9e9a90';
    g.fillRect(0, 112, s, 2);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 勤大樓（H109，9 層教學研究棟）：
 * 暖紅褐磁磚＋粗壯灰色洗石子垂直肋柱＋深古銅窗框雙開窗
 */
export function qinBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(109);
    g.fillStyle = '#964c38';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.88 + r() * 0.2;
        g.fillStyle = `rgb(${Math.round(166 * v)},${Math.round(86 * v)},${Math.round(64 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 三道灰色洗石子垂直肋柱
    g.fillStyle = '#b9b5ac';
    g.fillRect(0, 0, 12, s);
    g.fillRect(58, 0, 12, s);
    g.fillRect(116, 0, 12, s);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(12, 0, 3, s);
    g.fillRect(70, 0, 3, s);
    // 雙組深古銅框直窗
    drawWindow(g, 16, 20, 38, 72, { frame: '#3d3935', glass: ['#2c3842', '#526776'], mullions: 1 });
    drawWindow(g, 74, 20, 38, 72, { frame: '#3d3935', glass: ['#2c3842', '#526776'], mullions: 1 });
    g.fillStyle = '#c4c0b6';
    g.fillRect(0, 118, s, 10);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 樸大樓（H110，前棟低層走廊校舍）：
 * 溫潤赭紅磚＋頂部深色挑簷陰影＋連續銀白框走廊長窗＋洗石子窗台
 */
export function puBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(110);
    g.fillStyle = '#9b4f3a';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.88 + r() * 0.22;
        g.fillStyle = `rgb(${Math.round(170 * v)},${Math.round(90 * v)},${Math.round(68 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 走廊挑簷深陰影
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 0, s, 16);
    // 連續銀白鋁框橫窗
    drawWindow(g, 0, 26, s, 56, { frame: '#d8dce0', glass: ['#2e3b45', '#5a6f7e'], mullions: 3 });
    g.fillStyle = '#cbc6bc';
    g.fillRect(0, 82, s, 7);
    g.fillStyle = '#b4afa5';
    g.fillRect(0, 118, s, 10);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 產學館、音樂系館（依 2021/2 與 2025 街景）：
 * 鮮明橘紅磚垂直密排柱列，柱間嵌深色窄長凹窗與淺灰混凝土樓板收邊
 */
export function verticalBrickPiersFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(209);
    g.fillStyle = '#a8573c';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.88 + r() * 0.22;
        g.fillStyle = `rgb(${Math.round(184 * v)},${Math.round(98 * v)},${Math.round(68 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 兩組深凹窄長垂直開窗＋粗橘紅磚柱列
    for (const wx of [20, 82]) {
      g.fillStyle = 'rgba(0,0,0,0.32)';
      g.fillRect(wx - 4, 14, 34, 92);
      g.fillStyle = '#252c33';
      g.fillRect(wx, 18, 28, 84);
      g.fillStyle = '#475764';
      g.fillRect(wx + 3, 21, 22, 36);
      g.fillRect(wx + 3, 61, 22, 36);
      g.fillStyle = 'rgba(180,210,230,0.22)';
      g.fillRect(wx + 4, 22, 8, 34);
    }
    g.fillStyle = '#bfb9ae';
    g.fillRect(0, 120, s, 8);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 進修推廣學院大樓／師大會館（依 2025/3 街景）：
 * 柔和粉橘米杏面磚、深色鋁框水平方窗與淺灰外凸窗台線腳
 */
export function salmonTowerFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(204);
    g.fillStyle = '#d9ad91';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) {
      for (let x = 0; x < s; x += 16) {
        const v = 0.92 + r() * 0.14;
        g.fillStyle = `rgb(${Math.round(220 * v)},${Math.round(176 * v)},${Math.round(148 * v)})`;
        g.fillRect(x + 1, y + 1, 14, 6.5);
      }
    }
    // 窗頂淺灰遮陽線腳＋深色橫方窗
    g.fillStyle = '#d8d5ce';
    g.fillRect(14, 24, 100, 6);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(14, 30, 100, 4);
    drawWindow(g, 18, 32, 92, 54, { frame: '#3b4046', glass: ['#33414c', '#5b7080'], mullions: 2 });
    g.fillStyle = '#d8d5ce';
    g.fillRect(14, 86, 100, 6);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 體育館、游泳館（依 2011/3 校內跑道街景）：
 * 厚實紅褐色面磚＋粗壯垂直磚柱＋整排規律高側方窗＋淺灰混凝土收邊
 */
export function brickGymFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(112);
    g.fillStyle = '#854639';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.85 + r() * 0.24;
        g.fillStyle = `rgb(${Math.round(148 * v)},${Math.round(78 * v)},${Math.round(64 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4.5);
      }
    }
    // 頂部淺灰混凝土橫帶與整排高側方窗（clerestory）
    g.fillStyle = '#9e9c96';
    g.fillRect(0, 0, s, 10);
    for (const wx of [14, 52, 90]) {
      g.fillStyle = '#273038';
      g.fillRect(wx, 18, 26, 30);
      g.fillStyle = '#485966';
      g.fillRect(wx + 3, 21, 20, 24);
    }
    // 下半段粗壯磚柱深槽陰影
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(0, 56, 8, 72);
    g.fillRect(62, 56, 6, 72);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 健康中心（依 2025/2 師大路街景）：
 * 橘紅面磚＋鮮明淺灰水平混凝土樓板帶＋銀鋁框寬幅雙開推拉窗
 */
export function clinicBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(104);
    g.fillStyle = '#a3563f';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      for (let x = 0; x < s; x += 14) {
        const v = 0.88 + r() * 0.2;
        g.fillStyle = `rgb(${Math.round(176 * v)},${Math.round(96 * v)},${Math.round(72 * v)})`;
        g.fillRect(x + 1, y + 1, 12, 4.5);
      }
    }
    // 鮮明淺灰水平混凝土帶
    g.fillStyle = '#c8c4bc';
    g.fillRect(0, 0, s, 12);
    g.fillRect(0, 102, s, 14);
    drawWindow(g, 14, 24, 100, 68, { frame: '#dfe2e4', glass: ['#35444e', '#657a88'], mullions: 2 });
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 樂智樓（依 2025/2 師大路街景）：
 * 淺灰洗石子外牆＋銀鋁框連續水平帶狀窗
 */
export function lezhiGrayFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(103);
    g.fillStyle = '#b9b7af';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const v = 160 + r() * 52;
      g.fillStyle = `rgba(${v},${v - 2},${v - 6},0.48)`;
      g.fillRect(r() * s, r() * s, 1, 1);
    }
    g.fillStyle = '#a2a098';
    g.fillRect(0, 0, s, 8);
    drawWindow(g, 0, 30, s, 58, { frame: '#d9dce0', glass: ['#2f3d47', '#5a6e7c'], mullions: 3 });
    g.fillStyle = '#ceccc4';
    g.fillRect(0, 88, s, 6);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 科技與工程學院、機械大樓（依街景）：紅褐色磚面、左側灰色清水混凝土柱、
 * 窗頂混凝土遮陽板、深色玻璃加鐵窗、樓板處混凝土橫帶
 */
export function techBrickFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(207);
    // 紅褐磚（小口磚，錯縫）
    g.fillStyle = '#7d4a3a';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -12 + off; x < s; x += 12) {
        const v = 0.85 + r() * 0.25;
        g.fillStyle = `rgb(${Math.round(156 * v)},${Math.round(82 * v)},${Math.round(60 * v)})`;
        g.fillRect(x + 1, y + 1, 10, 4);
      }
    }
    // 樓板混凝土橫帶與窗頂遮陽板
    g.fillStyle = '#c2c2bd';
    g.fillRect(0, 116, s, 12);
    g.fillRect(16, 22, s - 16, 8);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(16, 30, s - 16, 3);
    // 窗：深色玻璃、鐵窗
    g.fillStyle = '#28323a';
    g.fillRect(26, 36, 92, 48);
    g.fillStyle = 'rgba(160,190,210,0.25)';
    g.fillRect(30, 40, 30, 40);
    g.fillStyle = '#5b5f63';
    for (let x = 26; x <= 118; x += 9) g.fillRect(x, 36, 2, 48);
    for (let y = 36; y <= 84; y += 16) g.fillRect(26, y, 92, 2);
    g.fillStyle = '#9a9a94';
    g.fillRect(24, 84, 96, 5); // 窗台
    // 左側灰色柱
    g.fillStyle = '#bdbdb8';
    g.fillRect(0, 0, 16, s);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(14, 0, 2, s);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 師大綜合大樓主體立面（依 2025/2 Google 街景和平東路一段 129 號）：
 * 暖赤陶粉紅褐小方磚牆面，配貫穿多層的淺米白垂直突出壁柱，每層設規律雙扇銀框橫式鋁窗。
 */
export function zongheTowerFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(2019);
    g.fillStyle = '#c47f6e';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) {
      for (let x = 0; x < s; x += 8) {
        const v = 0.92 + r() * 0.14;
        g.fillStyle = `rgb(${Math.round(196 * v)},${Math.round(126 * v)},${Math.round(109 * v)})`;
        g.fillRect(x + 1, y + 1, 6, 6);
      }
    }
    // 左側貫穿多層的淺米白微粉垂直壁柱（pilaster）
    g.fillStyle = '#dfd3cc';
    g.fillRect(0, 0, 18, s);
    g.fillStyle = 'rgba(72,38,32,0.2)';
    g.fillRect(18, 0, 3, s);
    // 每層雙扇銀框橫式鋁窗
    drawWindow(g, 30, 32, 82, 52, { frame: '#dfe2e5', glass: ['#39464f', '#6b808d'], mullions: 2 });
    // 窗下淡淡水泥陰影線
    g.fillStyle = 'rgba(72,38,32,0.16)';
    g.fillRect(28, 84, 86, 4);
    g.fillStyle = '#b67160';
    g.fillRect(21, 120, s - 21, 8);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 綜合大樓（依 Google 街景）：米灰色洗石子外牆，粗的直向壁柱把窗分成一格一格凹進去，
 * 每層窗下有橫向窗台；淺綠玻璃、白色鋁窗框（冷氣機另外用立體物件掛在窗下）
 */
export function graniteBayFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(201);
    // 洗石子：米灰底上細碎的深淺石粒
    g.fillStyle = '#bdb5a6';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      const v = 150 + r() * 80;
      g.fillStyle = `rgba(${v},${v - 6},${v - 16},0.5)`;
      g.fillRect(r() * s, r() * s, 1, 1);
    }
    // 凹進去的窗格（比壁柱暗一點）
    g.fillStyle = 'rgba(70,60,45,0.16)';
    g.fillRect(24, 0, 104, s);
    // 窗：淺綠玻璃、白鋁框、中間分隔
    g.fillStyle = '#eef0ec';
    g.fillRect(44, 30, 66, 56);
    g.fillStyle = '#8fb3b0';
    g.fillRect(47, 33, 29, 50);
    g.fillRect(79, 33, 28, 50);
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillRect(49, 35, 10, 46);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(44, 30, 66, 3); // 窗頂陰影
    // 窗台（橫向突出）與下方陰影
    g.fillStyle = '#d6d0c4';
    g.fillRect(24, 90, 104, 7);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(24, 97, 104, 4);
    // 樓層之間的淺色橫帶
    g.fillStyle = '#cfc8ba';
    g.fillRect(24, 118, 104, 10);
    // 直向壁柱：較亮、右側有陰影
    g.fillStyle = '#cbc4b5';
    g.fillRect(0, 0, 24, s);
    for (let i = 0; i < 160; i++) {
      const v = 160 + r() * 70;
      g.fillStyle = `rgba(${v},${v - 6},${v - 14},0.5)`;
      g.fillRect(r() * 24, r() * s, 1, 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(24, 0, 4, s);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/**
 * 師大美術館（依街景）：深灰石板斜拼的外牆，夾著耐候鋼（鏽紅）板與窄長窗。
 * 一張貼圖涵蓋 2 開間 × 2 層，石板與鋼板交錯，不會每格都一樣
 */
export function slateCortenFacade() {
  return canvasTexture(256, (g, s) => {
    const r = rng(206);
    g.fillStyle = '#2c2f32';
    g.fillRect(0, 0, s, s);
    // 石板：每排往右錯一點，看起來像斜拼
    for (let row = 0; row < 16; row++) {
      const y = row * 16;
      for (let x = -48 + ((row * 10) % 48); x < s; x += 48) {
        const v = 52 + Math.floor(r() * 22);
        g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
        g.fillRect(x + 1, y + 1, 46, 14);
      }
    }
    // 耐候鋼板（四格裡只有一格），中間窄長窗
    for (const [x, y] of [[128, 0]]) {
      const grad = g.createLinearGradient(x, y, x + 128, y + 128);
      grad.addColorStop(0, '#6b3420');
      grad.addColorStop(0.5, '#8a4526');
      grad.addColorStop(1, '#5c2c1b');
      g.fillStyle = grad;
      g.fillRect(x + 6, y + 6, 116, 116);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 40; i++) g.fillRect(x + 6 + r() * 110, y + 6 + r() * 110, 3, 2);
      g.fillStyle = '#1b2126';
      g.fillRect(x + 70, y + 20, 12, 84);
      g.fillStyle = 'rgba(150,180,200,0.25)';
      g.fillRect(x + 72, y + 22, 4, 80);
    }
  }, [BAY_WIDTH * 2, FLOOR_HEIGHT * 2]);
}

/** 米色磁磚＋陽台（宿舍） */
export function dormFacade() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#e3d6c1';
    g.fillRect(0, 0, s, s);
    drawWindow(g, 22, 24, 84, 62, { frame: '#8a7a66', glass: ['#3f4a52', '#738591'], mullions: 1 });
    g.fillStyle = '#d0c2ab';
    g.fillRect(10, 92, 108, 18); // 陽台欄杆
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let x = 14; x < 118; x += 8) g.fillRect(x, 92, 2, 18);
    g.fillStyle = '#7fa8d6'; // 晾的衣服
    g.fillRect(30, 80, 10, 14);
    g.fillStyle = '#e8b0a8';
    g.fillRect(48, 80, 8, 12);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 灰黃洗石子＋外廊欄杆＋鋁窗（男一舍 H128，1975 學一舍） */
export function dormMaleFacade() {
  return canvasTexture(128, (g, s) => {
    const r = rng(128);
    g.fillStyle = '#cfc6b6';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const v = 178 + r() * 44;
      g.fillStyle = `rgba(${v},${v - 5},${v - 14},0.42)`;
      g.fillRect(r() * s, r() * s, 1, 1);
    }
    // 水平走廊欄牆與冷氣格柵
    g.fillStyle = '#b6ad9d';
    g.fillRect(0, 92, s, 26);
    g.fillStyle = '#9c9384';
    g.fillRect(0, 118, s, 10);
    drawWindow(g, 16, 20, 96, 60, { frame: '#d4d7da', glass: ['#35424c', '#617482'], mullions: 2 });
    // 冷氣室外機剪影
    g.fillStyle = '#e4e0d8';
    g.fillRect(92, 68, 22, 16);
    g.fillStyle = '#687078';
    g.fillRect(95, 71, 11, 10);
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 灰色混凝土＋高窗（體育館、游泳館） */
export function hallFacade() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#c9c6c0';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.07)';
    for (let x = 0; x < s; x += 16) g.fillRect(x, 0, 1, s);
    drawWindow(g, 12, 12, 104, 30, { frame: '#9a968e', glass: ['#46525c', '#8a9aa6'], mullions: 3 });
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 奶油色粉刷（音樂、藝術系館） */
export function creamFacade() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#efe3c8';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#d8c9a8';
    g.fillRect(0, s - 10, s, 10);
    drawWindow(g, 28, 24, 72, 70, { frame: '#ffffff', glass: ['#3f4a52', '#738591'], mullions: 1 });
  }, [BAY_WIDTH, FLOOR_HEIGHT]);
}

/** 深灰色石板瓦斜屋頂 */
export function slateRoofTexture() {
  return canvasTexture(128, (g, s) => {
    const r = rng(9);
    g.fillStyle = '#4c5258';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 10) {
      const off = (y / 10) % 2 ? 8 : 0;
      for (let x = -16 + off; x < s; x += 16) {
        const v = 66 + Math.floor(r() * 22);
        g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
        g.fillRect(x + 1, y + 1, 14, 8);
      }
    }
  }, [3, 3]);
}

// ---------- 夜間窗戶燈光 ----------
// 每種立面在貼圖上的窗戶位置（像素，對應各自貼圖的大小）
export const WINDOW_RECTS = {
  brick: [256, [58, 62, 140, 120]],
  historicBrick: [256, [78, 30, 100, 152]],
  adminBrick: [256, [46, 40, 164, 140]],
  auditoriumBrick: [256, [84, 20, 88, 196]],
  modernTile0: [128, [16, 22, 96, 76]],
  modernTile1: [128, [34, 14, 60, 92]],
  modernTile2: [128, [8, 30, 112, 60]],
  cityTile: [128, [24, 30, 80, 60]],
  cityPlaster: [128, [30, 28, 68, 64]],
  cityGlass: [128, [0, 0, 128, 118]],
  cityRedBrick: [128, [26, 22, 76, 62]],
  cityGreenTile: [128, [28, 28, 72, 60]],
  cityWashStone: [128, [26, 29, 76, 60]],
  cityModernGrid: [128, [18, 18, 92, 86]],
  nmUpper0: [128, [20, 26, 88, 62]],
  nmUpper1: [128, [18, 22, 92, 64]],
  nmUpper2: [128, [18, 25, 92, 62]],
  nmUpper3: [128, [6, 12, 116, 98]],
  ribbon: [128, [0, 34, 128, 58]],
  titanium: [128, [88, 40, 10, 60]],
  dorm: [128, [22, 24, 84, 62]],
  dormMale: [128, [16, 20, 96, 60]],
  hall: [128, [12, 12, 104, 30]],
  cream: [128, [28, 24, 72, 70]],
  techBrick: [128, [26, 36, 92, 48]],
  libraryBrick: [128, [0, 38, 128, 44]],
  campusRedGrid: [128, [18, 20, 102, 70]],
  chengBrick: [128, [14, 27, 100, 62]],
  zhengBrick: [128, [8, 22, 112, 68]],
  qinBrick: [128, [16, 20, 96, 72]],
  puBrick: [128, [0, 26, 128, 56]],
  verticalBrickPiers: [128, [20, 18, 90, 84]],
  salmonTower: [128, [18, 32, 92, 54]],
  brickGym: [128, [14, 18, 102, 30]],
  clinicBrick: [128, [14, 24, 100, 68]],
  lezhiGray: [128, [0, 30, 128, 58]],
  zongheTower: [128, [30, 32, 82, 52]],
  slateCorten: [128, [70, 20, 12, 84]],
};
const maskCache = new Map();
/**
 * 夜間發光貼圖：一張涵蓋 4×4 個開間，隨機有些窗戶亮（暖黃、日光白），其餘全黑。
 * 用在材質的 emissiveMap，白天強度設 0 就看不到。
 */
export function windowMask(kind) {
  if (maskCache.has(kind)) return maskCache.get(kind);
  const [size, [x, y, w, h]] = WINDOW_RECTS[kind] ?? WINDOW_RECTS.cityTile;
  const N = 4;
  const r = rng(kind.length * 131 + size);
  const tex = canvasTexture(size * N, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, size * N, size * N);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const v = r();
        if (v < 0.45) continue;
        g.fillStyle = v < 0.8 ? '#ffd9a0' : v < 0.93 ? '#f2f6ff' : '#9fd0ff';
        g.fillRect(i * size + x, j * size + y, w, h);
      }
    }
  }, [BAY_WIDTH * N, FLOOR_HEIGHT * N]);
  maskCache.set(kind, tex);
  return tex;
}
