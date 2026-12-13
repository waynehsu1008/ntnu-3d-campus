// 依街景照片加的建築配件（位置由 src/logic/extras.js 算，有測試）：
// 科工學院的落地柱列與入口台階、牆上的冷氣室外機、美術館的黑色方框門廊與屋頂綠化
import * as THREE from 'three';
import { canvasTexture } from './textures.js';

const concrete = new THREE.MeshLambertMaterial({ color: 0xbdbdb8 });
const yawOf = (dir) => Math.atan2(dir[0], dir[1]);

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 柱列＋柱頂橫樑＋入口台階 */
export function addColonnade(scene, wall, posts, height) {
  const g = new THREE.Group();
  for (const [x, z] of posts) {
    const c = box(0.9, height, 0.9, concrete, x, height / 2, z, g);
    c.rotation.y = yawOf(wall.out);
  }
  // 柱頂橫樑：沿牆一整條，再用短樑接回外牆
  if (posts.length >= 2) {
    const proj = posts.map(([x, z]) => (x - wall.a[0]) * wall.along[0] + (z - wall.a[1]) * wall.along[1]);
    const t0 = Math.min(...proj) - 0.45;
    const t1 = Math.max(...proj) + 0.45;
    const off = (posts[0][0] - wall.a[0]) * wall.out[0] + (posts[0][1] - wall.a[1]) * wall.out[1];
    const mid = (t0 + t1) / 2;
    const beam = box(t1 - t0, 0.8, 0.9, concrete, wall.a[0] + wall.along[0] * mid + wall.out[0] * off, height - 0.4, wall.a[1] + wall.along[1] * mid + wall.out[1] * off, g);
    beam.rotation.y = yawOf(wall.out);
    for (const [x, z] of posts) {
      const tie = box(0.5, 0.6, off, concrete, x - wall.out[0] * (off / 2), height - 0.5, z - wall.out[1] * (off / 2), g);
      tie.rotation.y = yawOf(wall.out);
    }
  }
  // 入口台階：門前三階（街景照片上有）
  const stepMat = new THREE.MeshLambertMaterial({ color: 0xc9c6bf });
  for (let i = 0; i < 3; i++) {
    const d = 1.2 - i * 0.4;
    const s = box(6.5 - i * 0.4, 0.12, d, stepMat, 0, 0.06 + i * 0.12, 0, g);
    s.position.set(wall.point[0] + wall.out[0] * (d / 2), 0.1 + i * 0.12, wall.point[1] + wall.out[1] * (d / 2));
    s.rotation.y = yawOf(wall.out);
  }
  scene.add(g);
}

function acTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#e7e7e2';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#c9c9c3';
    g.fillRect(0, s - 10, s, 10);
    // 風扇網罩
    g.fillStyle = '#5a5d60';
    g.beginPath();
    g.arc(s * 0.38, s * 0.5, s * 0.32, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#a8aaa8';
    g.lineWidth = 3;
    for (const r of [0.1, 0.2, 0.3]) {
      g.beginPath();
      g.arc(s * 0.38, s * 0.5, s * r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#9da0a2';
    for (let y = 20; y < s - 20; y += 8) g.fillRect(s * 0.78, y, s * 0.16, 3);
  });
}

/** 冷氣室外機（InstancedMesh，正面有風扇） */
export function addAcUnits(scene, spots) {
  if (!spots.length) return;
  const geo = new THREE.BoxGeometry(0.85, 0.6, 0.32);
  const tex = acTexture();
  const side = new THREE.MeshLambertMaterial({ color: 0xdcdcd6 });
  const front = new THREE.MeshLambertMaterial({ map: tex });
  const im = new THREE.InstancedMesh(geo, [side, side, side, side, front, side], spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((s, i) => {
    m.makeRotationY(s.yaw);
    m.setPosition(s.p[0], s.y, s.p[1]);
    im.setMatrixAt(i, m);
  });
  im.castShadow = true;
  scene.add(im);
}

/** 美術館：入口黑色方框門廊、耐候鋼內襯、玻璃門；屋頂邊緣一圈綠化 */
export function addMuseumPortal(scene, wall, portal, roofEdges) {
  const g = new THREE.Group();
  g.position.set(wall.point[0], 0.1, wall.point[1]);
  g.rotation.y = yawOf(wall.out); // 群組的 +z 朝外
  const black = new THREE.MeshLambertMaterial({ color: 0x2a2c2e });
  const corten = new THREE.MeshLambertMaterial({ color: 0x7a3a22 });
  const { width: W, depth: D, height: H, opening: O } = portal;
  const sideW = (W - O) / 2;
  for (const s of [-1, 1]) box(sideW, H, D, black, s * (O / 2 + sideW / 2), H / 2, D / 2, g);
  box(W, H - 3.2, D, black, 0, 3.2 + (H - 3.2) / 2, D / 2, g);
  // 門框內側鏽紅鋼板、玻璃門、地上深色石材
  for (const s of [-1, 1]) box(0.05, 3.2, D, corten, s * (O / 2 - 0.03), 1.6, D / 2, g);
  box(O - 0.1, 2.9, 0.06, new THREE.MeshLambertMaterial({ color: 0x1b2126, emissive: 0x0e1a22 }), 0, 1.45, 0.1, g);
  box(0.04, 2.9, 0.08, new THREE.MeshLambertMaterial({ color: 0x8a8f96 }), 0, 1.45, 0.14, g);
  box(W + 2, 0.04, D + 2.5, new THREE.MeshLambertMaterial({ color: 0x8c8a86 }), 0, 0.02, D / 2 + 0.6, g);
  scene.add(g);

  // 屋頂綠化：沿最高屋頂的邊緣種一圈灌木（街景照片屋頂邊上有植物）
  const bush = new THREE.MeshLambertMaterial({ color: 0x4f7a3a });
  const geo = new THREE.IcosahedronGeometry(0.55, 0);
  const spots = [];
  for (const { poly, y } of roofEdges) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let t = 0.6; t < len - 0.6; t += 1.1) spots.push([a[0] + ((b[0] - a[0]) * t) / len, y + 0.35, a[1] + ((b[1] - a[1]) * t) / len]);
    }
  }
  if (spots.length) {
    const im = new THREE.InstancedMesh(geo, bush, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, y, z], i) => {
      m.makeScale(1, 0.7 + ((i * 37) % 10) / 25, 1);
      m.setPosition(x, y, z);
      im.setMatrixAt(i, m);
    });
    scene.add(im);
  }
}

/**
 * 師大總圖書館（H202，依 2025/2 與 2011/3 Google 街景）：
 * 1. 南側（面向和平東路）西側塔樓頂白色立體「NTNU」字牌
 * 2. 屋頂中央大型透光採光天窗（1～8 樓中空採光）
 * 3. 北側圓弧正門上方橫式由右至左金色「館書圖」門楣牌
 */
export function addLibraryDetails(scene, building, wall) {
  if (!building) return;
  const poly = building.poly;
  const minX = Math.min(...poly.map((p) => p[0]));
  const maxX = Math.max(...poly.map((p) => p[0]));
  const minZ = Math.min(...poly.map((p) => p[1]));
  const maxZ = Math.max(...poly.map((p) => p[1]));
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const topY = Math.max(...(building.parts ?? [building]).map((p) => p.height));
  // 依圖書館南側面向和平東路之長邊計算建物實際旋轉角度，讓屋頂天窗與 NTNU 字牌完全平行牆面
  let bestLen = 0;
  let libYaw = 0;
  for (let i = 0; i < poly.length; i++) {
    const p0 = poly[i];
    const p1 = poly[(i + 1) % poly.length];
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const l = Math.hypot(dx, dz);
    if (l > bestLen && Math.abs(dx) > Math.abs(dz)) {
      bestLen = l;
      libYaw = Math.atan2(-dz, dx);
    }
  }

  // 1. 南立面西塔樓頂白色「NTNU」字牌（對齊南牆角度面向和平東路）
  const ntnuCanvas = document.createElement('canvas');
  ntnuCanvas.width = 256;
  ntnuCanvas.height = 96;
  const ng = ntnuCanvas.getContext('2d');
  ng.clearRect(0, 0, 256, 96);
  ng.fillStyle = 'rgba(0,0,0,0.32)';
  ng.font = 'bold 64px "Arial Black", "Noto Sans TC", sans-serif';
  ng.textAlign = 'center';
  ng.textBaseline = 'middle';
  ng.fillText('NTNU', 130, 52);
  ng.fillStyle = '#f5f5f2';
  ng.fillText('NTNU', 128, 48);
  const ntnuTex = new THREE.CanvasTexture(ntnuCanvas);
  ntnuTex.colorSpace = THREE.SRGBColorSpace;
  const ntnuSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 2.7),
    new THREE.MeshBasicMaterial({ map: ntnuTex, transparent: true }),
  );
  ntnuSign.position.set(minX + (maxX - minX) * 0.22, topY - 2.4, maxZ + 0.14);
  ntnuSign.rotation.y = libYaw;
  scene.add(ntnuSign);

  // 2. 屋頂中央大型透光採光天窗（旋轉對齊建物主軸）
  const skyW = Math.min(18, (maxX - minX) * 0.36);
  const skyD = Math.min(14, (maxZ - minZ) * 0.34);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x52575c });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x8fb5c9, emissive: 0x1a3040, emissiveIntensity: 0.25 });
  const skylight = new THREE.Group();
  skylight.position.set(cx, topY + 0.35, cz);
  skylight.rotation.y = libYaw;
  box(skyW, 0.7, skyD, frameMat, 0, 0, 0, skylight);
  box(skyW - 0.8, 0.25, skyD - 0.8, glassMat, 0, 0.42, 0, skylight);
  for (let i = -2; i <= 2; i++) box(0.22, 0.32, skyD - 0.6, frameMat, (skyW / 6) * i, 0.45, 0, skylight);
  scene.add(skylight);

  // 3. 北側圓弧正門上方橫式由右至左金色「館書圖」門楣
  if (wall) {
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = 384;
    titleCanvas.height = 96;
    const tg = titleCanvas.getContext('2d');
    tg.fillStyle = '#8b523f';
    tg.fillRect(0, 0, 384, 96);
    tg.font = 'bold 58px "DFKai-SB", "Noto Serif TC", serif';
    tg.textAlign = 'center';
    tg.textBaseline = 'middle';
    ['館', '書', '圖'].forEach((ch, i) => {
      const x = 96 + i * 96;
      tg.fillStyle = 'rgba(40,25,12,0.55)';
      tg.fillText(ch, x + 2, 52);
      tg.fillStyle = '#e2c268';
      tg.fillText(ch, x, 48);
    });
    const titleTex = new THREE.CanvasTexture(titleCanvas);
    titleTex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.05),
      new THREE.MeshLambertMaterial({ map: titleTex }),
    );
    plaque.position.set(wall.point[0] + wall.out[0] * 0.14, 4.7, wall.point[1] + wall.out[1] * 0.14);
    plaque.rotation.y = yawOf(wall.out);
    scene.add(plaque);
  }
}

/** 建立 CanvasTexture 工具（SRGB 色彩空間） */
function makeCanvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 依 2025/1 Google 街景繪製綜合大樓 1 樓單間商店高解析門面（含頂部燈箱招牌＋深框落地玻璃門窗＋店內暖光與海報） */
function shopfrontBayTexture(shop) {
  return makeCanvasTex(512, 320, (g, w, h) => {
    // 1. 整體淺米白騎樓底牆
    g.fillStyle = '#e8e2d8';
    g.fillRect(0, 0, w, h);

    const signH = 74;
    const signPad = 12;

    if (shop.kind === 'lobby') {
      // 正門大廳（左 68%）＋右側水粵香櫥窗（右 32%）
      const splitX = Math.round(w * 0.68);
      // 兩側幾何紋飾暖褐磚牆
      g.fillStyle = '#8b6e5c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(240,224,205,0.16)';
      for (let y = 0; y < h; y += 22) {
        for (let x = 0; x < w; x += 22) {
          if (((x / 22 + y / 22) | 0) % 2 === 0) g.fillRect(x + 2, y + 2, 18, 18);
        }
      }
      // 挑高雙開自動門大廳（深鋁框＋透亮大廳暖光）
      g.fillStyle = '#2a2422';
      g.fillRect(26, 62, splitX - 44, h - 62);
      const grad = g.createLinearGradient(0, 62, 0, h);
      grad.addColorStop(0, '#f4ebd9');
      grad.addColorStop(0.6, '#d9cbb6');
      grad.addColorStop(1, '#8c8175');
      g.fillStyle = grad;
      g.fillRect(36, 72, splitX - 64, h - 72);
      // 自動門中線與兩側立框
      g.fillStyle = '#2a2422';
      const doorW = (splitX - 64) / 4;
      for (let i = 1; i < 4; i++) g.fillRect(36 + doorW * i - 3, 72, 6, h - 72);
      g.fillRect(36, 128, splitX - 64, 5);

      // 大廳門楣白色立體字「國立臺灣師範大學綜合大樓」
      g.fillStyle = 'rgba(28,18,16,0.55)';
      g.fillRect(14, 10, w - 28, 44);
      g.fillStyle = '#ffffff';
      g.font = 'bold 28px "Noto Serif TC", "Microsoft JhengHei", serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('國立臺灣師範大學綜合大樓', w * 0.5, 33);

      // 右側水粵香中式合菜暖色櫥窗海報
      g.fillStyle = '#2a2220';
      g.fillRect(splitX + 8, 66, w - splitX - 24, h - 84);
      g.fillStyle = '#8e2324';
      g.fillRect(splitX + 16, 74, w - splitX - 40, h - 100);
      g.fillStyle = '#f6d692';
      g.font = 'bold 26px "Noto Serif TC", "Microsoft JhengHei", serif';
      g.fillText('水粵香', (splitX + w - 8) * 0.5, 114);
      g.fillStyle = '#f3e5c8';
      g.font = 'bold 14px "Microsoft JhengHei", sans-serif';
      g.fillText('港式點心・合菜', (splitX + w - 8) * 0.5, 144);
      // 簡筆桌菜圓盤意象
      for (const [ox, oy, col] of [[-26, 204, '#e9b263'], [24, 202, '#d86c43'], [0, 248, '#f0d79a']]) {
        g.fillStyle = '#fff5e4';
        g.beginPath(); g.arc((splitX + w - 8) * 0.5 + ox, oy, 20, 0, Math.PI * 2); g.fill();
        g.fillStyle = col;
        g.beginPath(); g.arc((splitX + w - 8) * 0.5 + ox, oy, 14, 0, Math.PI * 2); g.fill();
      }
      return;
    }

    // 2. 一般店家上方橫式發光燈箱招牌
    g.fillStyle = '#2a2624';
    g.fillRect(signPad - 3, 10, w - (signPad - 3) * 2, signH + 6);
    g.fillStyle = shop.bg;
    g.fillRect(signPad, 13, w - signPad * 2, signH);

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (shop.kind === 'seven') {
      // 7-ELEVEN 經典雙連開間三色橫條（橘、綠、紅）＋中央 7 標誌
      const draw711 = (cx, bw) => {
        const x0 = cx - bw / 2;
        g.fillStyle = '#f37021'; g.fillRect(x0, 20, bw, 15);
        g.fillStyle = '#007a4d'; g.fillRect(x0, 42, bw, 15);
        g.fillStyle = '#d9261c'; g.fillRect(x0, 64, bw, 14);
        // 中央白色圓角牌放 7-ELEVEN
        g.fillStyle = '#ffffff';
        g.fillRect(cx - 46, 16, 92, 66);
        g.fillStyle = '#f37021';
        g.font = '900 44px Arial Black, sans-serif';
        g.fillText('7', cx - 6, 49);
        g.fillStyle = '#007a4d';
        g.fillRect(cx - 38, 45, 76, 12);
        g.fillStyle = '#ffffff';
        g.font = 'bold 11px Arial, sans-serif';
        g.fillText('ELEVEN', cx, 52);
      };
      draw711(w * 0.27, w * 0.42);
      draw711(w * 0.73, w * 0.42);
    } else if (shop.kind === 'saizeriya') {
      // 薩莉亞白底綠框＋紅綠義大利字樣
      g.strokeStyle = '#1d7a3e';
      g.lineWidth = 6;
      g.strokeRect(signPad + 4, 17, w - (signPad + 4) * 2, signH - 8);
      g.fillStyle = '#c92a2a';
      g.font = 'italic 900 38px Georgia, serif';
      g.fillText('Saizeriya', w * 0.38, 50);
      g.fillStyle = '#1d7a3e';
      g.font = '900 32px "Microsoft JhengHei", sans-serif';
      g.fillText('薩莉亞', w * 0.76, 50);
    } else if (shop.kind === 'tsudin') {
      // 紀咖啡 TSUDIN（兩格連續黑底白字）
      g.fillStyle = shop.fg;
      g.font = 'bold 30px "Microsoft JhengHei", sans-serif';
      g.fillText('紀咖啡  TSUDIN', w * 0.28, 50);
      g.fillText('紀咖啡  TSUDIN', w * 0.73, 50);
      g.fillStyle = '#555';
      g.fillRect(w * 0.5 - 2, 16, 4, signH - 6);
    } else if (shop.kind === 'starbucks') {
      // STARBUCKS 黑底白字＋左側經典深綠圓徽記
      g.fillStyle = '#00704a';
      g.beginPath(); g.arc(82, 50, 26, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 3;
      g.beginPath(); g.arc(82, 50, 20, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ffffff';
      g.font = '900 40px "Trebuchet MS", Arial, sans-serif';
      g.fillText('STARBUCKS', w * 0.56, 51);
    } else if (shop.kind === 'donburi') {
      // 街口炙燒（深酒紅底白字＋上方碗蓋圖示）
      g.strokeStyle = '#f8f2e6'; g.lineWidth = 3;
      g.beginPath(); g.arc(w * 0.5, 29, 12, Math.PI, 0); g.stroke();
      g.beginPath(); g.moveTo(w * 0.5 - 18, 31); g.lineTo(w * 0.5 + 18, 31); g.stroke();
      g.fillStyle = shop.fg;
      g.font = 'bold 28px "Microsoft JhengHei", sans-serif';
      g.fillText('街口炙燒', w * 0.5, 55);
      g.fillStyle = shop.accent;
      g.font = 'bold 13px "Microsoft JhengHei", sans-serif';
      g.fillText('— 炙燒專賣 —', w * 0.5, 76);
    } else if (shop.kind === 'sanshang') {
      // 三商巧福（橘紅底白字＋左側湯碗圖示）
      g.strokeStyle = '#ffffff'; g.lineWidth = 3.5;
      g.strokeRect(48, 25, 48, 48);
      g.beginPath(); g.arc(72, 52, 14, 0, Math.PI); g.stroke();
      g.beginPath(); g.moveTo(58, 52); g.lineTo(86, 52); g.stroke();
      g.fillStyle = '#ffffff';
      g.font = '900 46px "Microsoft JhengHei", sans-serif';
      g.fillText('三商巧福', w * 0.58, 51);
    }

    // 3. 下半部深色鋁框大落地玻璃門窗（透出溫暖明亮的店內燈光與商品／海報）
    const winTop = 94;
    g.fillStyle = '#232426';
    g.fillRect(10, winTop, w - 20, h - winTop);

    const interiorGrad = g.createLinearGradient(0, winTop, 0, h);
    if (shop.kind === 'seven') {
      interiorGrad.addColorStop(0, '#fffdf5');
      interiorGrad.addColorStop(0.55, '#eef3eb');
      interiorGrad.addColorStop(1, '#c8d1c8');
    } else if (shop.kind === 'starbucks' || shop.kind === 'tsudin') {
      interiorGrad.addColorStop(0, '#5a4332');
      interiorGrad.addColorStop(0.5, '#8a6949');
      interiorGrad.addColorStop(1, '#3b2d22');
    } else {
      interiorGrad.addColorStop(0, '#f3e5c8');
      interiorGrad.addColorStop(0.6, '#c7a47b');
      interiorGrad.addColorStop(1, '#634f3d');
    }
    g.fillStyle = interiorGrad;
    g.fillRect(18, winTop + 8, w - 36, h - winTop - 14);

    // 玻璃門窗分隔直框與斜角玻璃反光
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.moveTo(30, winTop + 8); g.lineTo(130, winTop + 8); g.lineTo(80, h - 6); g.lineTo(18, h - 6);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(280, winTop + 8); g.lineTo(350, winTop + 8); g.lineTo(300, h - 6); g.lineTo(240, h - 6);
    g.closePath(); g.fill();

    // 各店特色落地窗海報與看板細節
    if (shop.kind === 'saizeriya') {
      // 左側綠底義大利麵大幅海報
      g.fillStyle = '#1f7a3e';
      g.fillRect(22, winTop + 14, 150, h - winTop - 24);
      g.fillStyle = '#f8f2d8';
      g.font = 'bold 24px "Microsoft JhengHei", sans-serif';
      g.fillText('義式料理', 97, winTop + 56);
      g.fillStyle = '#e76f51';
      g.beginPath(); g.arc(97, winTop + 128, 42, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f4d35e';
      g.beginPath(); g.arc(97, winTop + 128, 28, 0, Math.PI * 2); g.fill();
    } else if (shop.kind === 'donburi') {
      // 左下 3x3 丼飯彩色圖文菜單看板（對應 2025/1 街景）
      g.fillStyle = '#6b2425';
      g.fillRect(22, winTop + 84, 154, h - winTop - 94);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          g.fillStyle = '#fff5e0';
          g.beginPath(); g.arc(52 + c * 46, winTop + 122 + r * 54, 17, 0, Math.PI * 2); g.fill();
          g.fillStyle = (r + c) % 2 ? '#d47c37' : '#b8422b';
          g.beginPath(); g.arc(52 + c * 46, winTop + 122 + r * 54, 12, 0, Math.PI * 2); g.fill();
        }
      }
    } else if (shop.kind === 'seven') {
      // 超商貨架與促銷海報色塊
      g.fillStyle = '#f37021'; g.fillRect(34, winTop + 110, 68, 76);
      g.fillStyle = '#007a4d'; g.fillRect(114, winTop + 110, 68, 76);
      g.fillStyle = '#e5b842'; g.fillRect(390, winTop + 110, 74, 76);
    } else if (shop.kind === 'sanshang') {
      g.fillStyle = '#dc4a24'; g.fillRect(34, winTop + 80, 96, 110);
      g.fillStyle = '#fff3d6';
      g.font = 'bold 20px "Microsoft JhengHei", sans-serif';
      g.fillText('原汁牛肉麵', 82, winTop + 118);
    }

    // 鋁框直柱與門把
    g.fillStyle = '#232426';
    for (const fx of [0.34, 0.66]) g.fillRect(Math.round(w * fx) - 4, winTop, 8, h - winTop);
    g.fillRect(10, winTop + 62, w - 20, 5);
  });
}

/** 綜合大樓正中央 2～3 樓「大師師大」大型幾何彩繪壁面（依 2025/1 街景） */
function zongheMuralTexture() {
  return makeCanvasTex(512, 256, (g, w, h) => {
    // 暖米黃底
    g.fillStyle = '#dfbe8f';
    g.fillRect(0, 0, w, h);

    // 大面積酒紅、赭黃、深灰圓拱與方塊構成
    g.fillStyle = '#8b3a42';
    g.fillRect(0, 88, w * 0.25, h - 88);
    g.fillRect(w * 0.42, 16, w * 0.28, h - 16);
    g.fillStyle = '#b97e57';
    g.fillRect(w * 0.25, 118, w * 0.17, h - 118);
    g.fillStyle = '#c89b6e';
    g.fillRect(w * 0.70, 0, w * 0.30, h);

    // 左右對稱半圓拱門意象
    g.fillStyle = '#6e767b';
    g.beginPath(); g.arc(w * 0.125, 165, 34, Math.PI, 0); g.lineTo(w * 0.125 + 34, h); g.lineTo(w * 0.125 - 34, h); g.closePath(); g.fill();
    g.fillStyle = '#e7cfa9';
    g.beginPath(); g.arc(w * 0.56, 140, 44, Math.PI, 0); g.lineTo(w * 0.56 + 44, h); g.lineTo(w * 0.56 - 44, h); g.closePath(); g.fill();
    g.fillStyle = '#73828a';
    g.fillRect(w * 0.80, 62, 46, 130);

    // 條紋格子裝飾塊
    g.fillStyle = 'rgba(255,244,225,0.35)';
    for (let y = 128; y < 220; y += 12) g.fillRect(w * 0.36, y, 78, 5);

    // 左上角酒紅「大師師大」方形印章與暖金圓徽
    g.fillStyle = '#7b2830';
    g.fillRect(42, 18, 58, 58);
    g.fillStyle = '#f2d99b';
    g.font = 'bold 20px "DFKai-SB", "Noto Serif TC", serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('大師', 71, 36);
    g.fillText('師大', 71, 59);
    g.strokeStyle = '#9b6b43';
    g.lineWidth = 4;
    g.beginPath(); g.arc(132, 47, 22, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(132, 47, 10, 0, Math.PI * 2); g.stroke();

    // 鋁格柵水平／垂直分割線（街景金屬立面格網）
    g.strokeStyle = 'rgba(130,115,105,0.65)';
    g.lineWidth = 3;
    for (let x = 0; x <= w; x += w / 8) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    for (let y = 0; y <= h; y += h / 3) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }

    // 右下白色立體感「國立臺灣師範大學綜合大樓」
    g.fillStyle = 'rgba(30,20,18,0.45)';
    g.fillRect(w * 0.44, h - 38, w * 0.54, 34);
    g.fillStyle = '#ffffff';
    g.font = 'bold 20px "Noto Serif TC", "Microsoft JhengHei", serif';
    g.fillText('國立臺灣師範大學綜合大樓', w * 0.71, h - 20);
  });
}

/** 兩側 FORTUNE PLAZA 直立多格彩色店家導覽燈箱柱貼圖（依 2025/1 街景） */
function fortunePylonTexture() {
  const rows = [
    ['水粵香', '#b6352f', '#ffffff'],
    ['街口炙燒', '#66282a', '#f7efe2'],
    ['7-ELEVEN', '#ffffff', '#007a4d'],
    ['STARBUCKS', '#1f2321', '#ffffff'],
    ['紀咖啡 TSUDIN', '#262422', '#f7f4ee'],
    ['薩莉亞 Saizeriya', '#f4f8f3', '#1d7a3e'],
    ['三商巧福', '#dc4a24', '#ffffff'],
    ['FORTUNE PLAZA', '#f5f2eb', '#4d4640'],
  ];
  return makeCanvasTex(160, 512, (g, w, h) => {
    g.fillStyle = '#3b3532';
    g.fillRect(0, 0, w, h);
    const pad = 10;
    const rh = (h - pad * 2) / rows.length;
    rows.forEach(([label, bg, fg], i) => {
      const y = pad + i * rh;
      g.fillStyle = bg;
      g.fillRect(pad, y + 3, w - pad * 2, rh - 6);
      if (label === '7-ELEVEN') {
        g.fillStyle = '#f37021'; g.fillRect(pad, y + 10, w - pad * 2, 7);
        g.fillStyle = '#d9261c'; g.fillRect(pad, y + rh - 17, w - pad * 2, 7);
      }
      g.fillStyle = fg;
      g.font = `bold ${label.length > 9 ? 14 : 18}px "Microsoft JhengHei", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, w / 2, y + rh / 2 + 1);
    });
  });
}

/**
 * 師大綜合大樓（H201，和平東路一段 129 號）1 樓商店街門面、2～3 樓白色垂直折板與「大師師大」幾何彩繪壁面、
 * 戶外陽傘桌椅（星巴克／7-ELEVEN）、FORTUNE PLAZA 店家導覽柱與復古公共電話亭（依 2025/1–2025/2 Google 街景）。
 */
export function addZongheArcade(scene, wall, layout) {
  const yaw = yawOf(wall.out);
  const { a, along, out, len } = wall;
  const pt = (s, d = 0) => [a[0] + along[0] * s + out[0] * d, a[1] + along[1] * s + out[1] * d];

  const group = new THREE.Group();

  // 1. 一樓 7 大店面高解析燈箱與落地櫥窗（高度 0 ~ 4.1 m，貼牆外 0.16 m）
  const shopH = 4.1;
  for (const shop of layout.shops) {
    const tex = shopfrontBayTexture(shop);
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      emissive: 0xfff4e0,
      emissiveMap: tex,
      emissiveIntensity: 0.22, // 招牌燈箱與室內落地櫥窗柔和自發光
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(shop.width - 0.12, shopH), mat);
    m.position.set(shop.center[0], shopH / 2 + 0.03, shop.center[1]);
    m.rotation.y = yaw;
    group.add(m);
  }

  // 1 樓頂部淺灰騎樓挑簷樑（y = 4.15）
  const beamMat = new THREE.MeshLambertMaterial({ color: 0xe3dfd6 });
  const midWall = pt(len / 2, 0.42);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.42, 0.85), beamMat);
  beam.position.set(midWall[0], 4.28, midWall[1]);
  beam.rotation.y = yaw;
  group.add(beam);

  // 騎樓淺灰凹槽壁柱＋彩虹 FORTUNE PLAZA 小柱牌
  const colMat = new THREE.MeshLambertMaterial({ color: 0xd9d6ce });
  const badgeMat = new THREE.MeshLambertMaterial({ color: 0xe7a948 });
  for (const { p } of layout.pillars) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 4.15, 0.55), colMat);
    col.position.set(p[0], 2.08, p[1]);
    col.rotation.y = yaw;
    col.castShadow = true;
    group.add(col);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.57), badgeMat);
    badge.position.set(p[0], 1.55, p[1]);
    badge.rotation.y = yaw;
    group.add(badge);
  }

  // 2. 2～3 樓白色垂直折板裙樓＋正中央「大師師大」大型幾何彩繪壁面（y = 4.45 ~ 10.6 m）
  const podiumY = 7.52;
  const podiumH = 6.1;
  const whitePanelMat = new THREE.MeshLambertMaterial({ color: 0xf1f0ec });
  const darkWinMat = new THREE.MeshLambertMaterial({ color: 0x3f4346 });
  const lobby = layout.lobby;
  const muralStart = lobby ? Math.max(4, lobby.start - 1.5) : len * 0.37;
  const muralEnd = lobby ? Math.min(len - 4, lobby.start + lobby.width + 1.5) : len * 0.63;
  const muralW = muralEnd - muralStart;

  // 左翼與右翼潔白垂直凹凸折板＋狹長單窗
  const addWhiteWing = (s0, s1) => {
    const w = s1 - s0;
    if (w < 1) return;
    const c = pt((s0 + s1) / 2, 0.36);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, podiumH, 0.62), whitePanelMat);
    panel.position.set(c[0], podiumY, c[1]);
    panel.rotation.y = yaw;
    group.add(panel);
    // 垂直立體折板肋條與窄長單窗
    const ribs = Math.max(3, Math.round(w / 2.2));
    for (let i = 1; i < ribs; i++) {
      const rs = s0 + (w * i) / ribs;
      const rc = pt(rs, 0.7);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, podiumH - 0.1, 0.22), whitePanelMat);
      rib.position.set(rc[0], podiumY, rc[1]);
      rib.rotation.y = yaw;
      group.add(rib);
      if (i % 2 === 1) {
        const wc = pt(rs - w / (ribs * 2), 0.72);
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.0, 0.08), darkWinMat);
        win.position.set(wc[0], podiumY + 0.35, wc[1]);
        win.rotation.y = yaw;
        group.add(win);
      }
    }
  };
  addWhiteWing(0, muralStart);
  addWhiteWing(muralEnd, len);

  // 正中央「大師師大」大型幾何彩繪壁面
  const muralTex = zongheMuralTexture();
  const muralCenter = pt((muralStart + muralEnd) / 2, 0.7);
  const muralMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(muralW, podiumH - 0.12),
    new THREE.MeshLambertMaterial({ map: muralTex }),
  );
  muralMesh.position.set(muralCenter[0], podiumY, muralCenter[1]);
  muralMesh.rotation.y = yaw;
  group.add(muralMesh);

  // 3. 戶外陽傘桌椅（星巴克深綠傘、7-ELEVEN 米白 CITY CAFE 傘）
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x3b3d40 });
  const tableMat = new THREE.MeshLambertMaterial({ color: 0x524841 });
  for (const u of layout.umbrellas) {
    const ug = new THREE.Group();
    ug.position.set(u.p[0], 0.03, u.p[1]);
    // 圓桌＋中柱
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.35, 8), poleMat);
    pole.position.y = 1.18;
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 12), tableMat);
    tbl.position.y = 0.74;
    // 傘面八角錐
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.46, 8), new THREE.MeshLambertMaterial({ color: u.color }));
    canopy.position.y = 2.38;
    canopy.castShadow = true;
    ug.add(pole, tbl, canopy);
    // 兩張簡約圓椅
    for (const s of [-0.62, 0.62]) {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.45, 8), poleMat);
      ch.position.set(s, 0.23, 0);
      ug.add(ch);
    }
    group.add(ug);
  }

  // 水粵香紅底直立關東旗（在 7-ELEVEN 左側廣場邊）
  if (lobby) {
    const fp = pt(lobby.start + lobby.width * 0.96, 2.0);
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.4, 6), poleMat);
    flagPole.position.set(fp[0], 1.2, fp[1]);
    const flagTex = makeCanvasTex(64, 192, (g, w, h) => {
      g.fillStyle = '#c42b2b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffe599'; g.font = 'bold 34px "Noto Serif TC", serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      ['水', '粵', '香'].forEach((ch, i) => g.fillText(ch, w / 2, 42 + i * 52));
    });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.65), new THREE.MeshLambertMaterial({ map: flagTex, side: THREE.DoubleSide }));
    flag.position.set(fp[0], 1.45, fp[1]);
    flag.rotation.y = yaw;
    group.add(flagPole, flag);
  }

  // 4. 東西兩端 FORTUNE PLAZA 直立式店家導覽燈箱柱
  const pylonTex = fortunePylonTexture();
  const pylonSideMat = new THREE.MeshLambertMaterial({ color: 0x3b3532 });
  const pylonFaceMat = new THREE.MeshLambertMaterial({ map: pylonTex, emissive: 0xffffff, emissiveMap: pylonTex, emissiveIntensity: 0.2 });
  const pylonMats = [pylonFaceMat, pylonFaceMat, pylonSideMat, pylonSideMat, pylonFaceMat, pylonFaceMat];
  for (const p of layout.pylons) {
    const py = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.05, 0.55), pylonMats);
    py.position.set(p[0], 1.55, p[1]);
    py.rotation.y = yaw;
    py.castShadow = true;
    group.add(py);
  }

  // 5. 經典復古紅框玻璃公共電話亭（對應 2025/1 街景中東側人行道）
  const pb = layout.phoneBooth;
  if (pb) {
    const booth = new THREE.Group();
    booth.position.set(pb[0], 0.03, pb[1]);
    booth.rotation.y = yaw;
    const redMat = new THREE.MeshLambertMaterial({ color: 0x8f332c });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x9cc0cf, transparent: true, opacity: 0.42 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, 1.05), redMat);
    roof.position.y = 2.28;
    const bodyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.08, 0.88), glassMat);
    bodyGlass.position.y = 1.08;
    booth.add(roof, bodyGlass);
    for (const sx of [-0.45, 0.45]) {
      for (const sz of [-0.45, 0.45]) {
        const postM = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.2, 0.07), redMat);
        postM.position.set(sx, 1.1, sz);
        booth.add(postM);
      }
    }
    group.add(booth);
  }

  scene.add(group);
  return group;
}

/** 樂智樓（H103）1 樓全家便利商店、臺北師大郵局、師大學生餐廳門面貼圖 */
function lezhiShopTexture(shop) {
  return makeCanvasTex(512, 320, (g, w, h) => {
    const signH = 88;
    g.fillStyle = shop.bg;
    g.fillRect(0, 0, w, signH);

    // 品牌色條
    if (shop.kind === 'familymart') {
      g.fillStyle = '#009944';
      g.fillRect(0, 0, w, 16);
      g.fillStyle = '#0071bc';
      g.fillRect(0, signH - 14, w, 14);
    } else if (shop.kind === 'post') {
      g.fillStyle = '#006b3f';
      g.fillRect(0, 0, w, signH);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(54, signH / 2, 24, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#006b3f';
      g.font = 'bold 26px "Microsoft JhengHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('郵', 54, signH / 2 + 1);
    } else {
      g.fillStyle = shop.accent;
      g.fillRect(0, 0, w, 14);
      g.fillRect(0, signH - 8, w, 8);
    }

    g.fillStyle = shop.kind === 'post' ? '#ffffff' : shop.fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cx = shop.kind === 'post' ? w / 2 + 24 : w / 2;
    g.font = 'bold 34px "Microsoft JhengHei", sans-serif';
    g.fillText(shop.name, cx, 36);
    if (shop.sub) {
      g.fillStyle = shop.kind === 'post' ? '#dff5e8' : shop.accent;
      g.font = 'bold 17px "Microsoft JhengHei", sans-serif';
      g.fillText(shop.sub, cx, 66);
    }

    // 落地玻璃櫥窗
    const winY = signH + 6;
    const winH = h - winY;
    const grad = g.createLinearGradient(0, winY, 0, h);
    if (shop.kind === 'canteen') {
      grad.addColorStop(0, '#5a3a22');
      grad.addColorStop(1, '#c8894c');
    } else if (shop.kind === 'post') {
      grad.addColorStop(0, '#2a4538');
      grad.addColorStop(1, '#688c79');
    } else {
      grad.addColorStop(0, '#29404d');
      grad.addColorStop(1, '#7fa6b8');
    }
    g.fillStyle = grad;
    g.fillRect(0, winY, w, winH);

    // 室內陳列／燈箱反光與自動門框
    g.fillStyle = 'rgba(255,250,232,0.22)';
    g.fillRect(22, winY + 26, w * 0.42, 42);
    g.fillRect(w * 0.56, winY + 26, w * 0.36, 42);
    g.strokeStyle = '#d5dbe0';
    g.lineWidth = 4;
    for (const mx of [w * 0.28, w * 0.5, w * 0.74]) {
      g.beginPath(); g.moveTo(mx, winY); g.lineTo(mx, h); g.stroke();
    }
    g.fillStyle = '#333a40';
    g.fillRect(0, h - 14, w, 14);
  });
}

/**
 * 師大樂智樓（H103）1 樓商店街：全家便利商店、臺北師大郵局、師大學生餐廳與經典綠紅雙筒郵筒
 */
export function addLezhiArcade(scene, wall, layout) {
  const yaw = yawOf(wall.out);
  const { a, along, out, len } = wall;
  const pt = (s, d = 0) => [a[0] + along[0] * s + out[0] * d, a[1] + along[1] * s + out[1] * d];
  const group = new THREE.Group();

  const shopH = 3.85;
  for (const shop of layout.shops) {
    const tex = lezhiShopTexture(shop);
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      emissive: 0xfff5e4,
      emissiveMap: tex,
      emissiveIntensity: 0.24,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(shop.width - 0.1, shopH), mat);
    m.position.set(shop.center[0], shopH / 2 + 0.03, shop.center[1]);
    m.rotation.y = yaw;
    group.add(m);
  }

  const beamMat = new THREE.MeshLambertMaterial({ color: 0xdcd8cf });
  const midWall = pt(len / 2, 0.38);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.36, 0.78), beamMat);
  beam.position.set(midWall[0], 4.02, midWall[1]);
  beam.rotation.y = yaw;
  group.add(beam);

  const colMat = new THREE.MeshLambertMaterial({ color: 0xcfcac0 });
  for (const { p } of layout.pillars) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.9, 0.48), colMat);
    col.position.set(p[0], 1.95, p[1]);
    col.rotation.y = yaw;
    col.castShadow = true;
    group.add(col);
  }

  // 郵局門口經典綠＋紅雙筒郵筒
  if (layout.postBox) {
    const boxG = new THREE.Group();
    boxG.position.set(layout.postBox[0], 0.03, layout.postBox[1]);
    boxG.rotation.y = yaw;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.35), new THREE.MeshLambertMaterial({ color: 0x555b62 }));
    base.position.y = 0.06;
    boxG.add(base);
    for (const [dx, col] of [[-0.18, 0x007a4d], [0.18, 0xc0392b]]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.08, 0.26), new THREE.MeshLambertMaterial({ color: col }));
      tube.position.set(dx, 0.66, 0);
      tube.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.28, 10), new THREE.MeshLambertMaterial({ color: col }));
      cap.rotation.x = Math.PI / 2;
      cap.position.set(dx, 1.2, 0);
      boxG.add(tube, cap);
    }
    group.add(boxG);
  }

  scene.add(group);
  return group;
}

/**
 * 校門口水池「水平方」精緻造景：花崗岩池壁＋石材壓頂、深淺水層＋流動水紋、中央雙層噴泉石盤與動態水花
 * 回傳 { update(dt) } 供主迴圈驅動水波與噴泉脈動
 */
export function addCampusPond(scene, poly) {
  const group = new THREE.Group();
  let cx = 0;
  let cz = 0;
  for (const [x, z] of poly) {
    cx += x;
    cz += z;
  }
  cx /= poly.length;
  cz /= poly.length;
  const radius = poly.reduce((s, [x, z]) => s + Math.hypot(x - cx, z - cz), 0) / poly.length;

  // 1. 深青藍池底與半透明流動水紋水面
  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const floorGeo = new THREE.ShapeGeometry(shape);
  floorGeo.rotateX(-Math.PI / 2);
  const bedMat = new THREE.MeshLambertMaterial({ color: 0x1e4c63 });
  const bed = new THREE.Mesh(floorGeo, bedMat);
  bed.position.y = 0.04;
  group.add(bed);

  const waterTex = makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3c8eb5';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(215, 245, 255, 0.35)';
    g.lineWidth = 3;
    for (let i = 0; i < 18; i++) {
      const rx = (i * 53) % w;
      const ry = (i * 79) % h;
      g.beginPath();
      g.ellipse(rx, ry, 28, 10, 0.3, 0, Math.PI * 2);
      g.stroke();
    }
  });
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(4, 4);
  const waterMat = new THREE.MeshLambertMaterial({
    map: waterTex,
    transparent: true,
    opacity: 0.78,
    emissive: 0x10384c,
    emissiveIntensity: 0.3,
  });
  const waterMesh = new THREE.Mesh(floorGeo, waterMat);
  waterMesh.position.y = 0.28;
  group.add(waterMesh);

  // 2. 花崗岩矮牆池壁＋淺米白石材壓頂
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x6f757c });
  const capMat = new THREE.MeshLambertMaterial({ color: 0xd6d2c9 });
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    const segLen = Math.hypot(x2 - x1, z2 - z1);
    if (segLen < 0.1) continue;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, segLen + 0.16), wallMat);
    wall.position.set((x1 + x2) / 2, 0.21, (z1 + z2) / 2);
    wall.rotation.y = ang;
    wall.castShadow = wall.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, segLen + 0.22), capMat);
    cap.position.set((x1 + x2) / 2, 0.44, (z1 + z2) / 2);
    cap.rotation.y = ang;
    cap.castShadow = true;
    group.add(wall, cap);
  }

  // 3. 中央雙層石造噴水盤＋主副動態水柱與水波漣漪環
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
  const basePedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.55, 20), stoneMat);
  basePedestal.position.set(cx, 0.28, cz);
  const basin1 = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.15, 0.28, 24), capMat);
  basin1.position.set(cx, 0.65, cz);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.72, 16), stoneMat);
  stem.position.set(cx, 1.05, cz);
  const basin2 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.5, 0.22, 20), capMat);
  basin2.position.set(cx, 1.42, cz);
  group.add(basePedestal, basin1, stem, basin2);

  const jetMat = new THREE.MeshBasicMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.72 });
  const mainJet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.4, 10), jetMat);
  mainJet.position.set(cx, 2.15, cz);
  const sprayCap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), jetMat);
  sprayCap.scale.set(1.3, 0.65, 1.3);
  sprayCap.position.set(cx, 2.85, cz);
  group.add(mainJet, sprayCap);

  const sideJets = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.9, 8), jetMat);
    j.position.set(cx + Math.cos(a) * 0.75, 1.05, cz + Math.sin(a) * 0.75);
    j.rotation.z = -Math.cos(a) * 0.35;
    j.rotation.x = Math.sin(a) * 0.35;
    group.add(j);
    sideJets.push(j);
  }

  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xeaf9ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const ripple1 = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.92, 32), rippleMat);
  ripple1.rotation.x = -Math.PI / 2;
  ripple1.position.set(cx, 0.3, cz);
  const ripple2 = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.82, 32), rippleMat.clone());
  ripple2.rotation.x = -Math.PI / 2;
  ripple2.position.set(cx, 0.3, cz);
  group.add(ripple1, ripple2);

  // 4. 池邊點綴景觀石與池底暖白小燈
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x62676d });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const rDist = Math.max(2.2, radius - 1.3);
    const rx = cx + Math.cos(a) * rDist;
    const rz = cz + Math.sin(a) * rDist;
    if (i % 2 === 0) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.12, 0), rockMat);
      rock.scale.set(1.2, 0.75, 1.0);
      rock.position.set(rx, 0.25, rz);
      group.add(rock);
    } else {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lightMat);
      lamp.position.set(cx + Math.cos(a) * 2.1, 0.2, cz + Math.sin(a) * 2.1);
      group.add(lamp);
    }
  }

  scene.add(group);
  let t = 0;
  return {
    update(dt) {
      t += dt;
      waterTex.offset.x = (waterTex.offset.x + dt * 0.04) % 1;
      waterTex.offset.y = (waterTex.offset.y + dt * 0.025) % 1;
      const pulse = 1 + Math.sin(t * 6.5) * 0.12;
      mainJet.scale.set(1, pulse, 1);
      sprayCap.position.y = 2.8 + Math.sin(t * 6.5) * 0.14;
      sprayCap.scale.setScalar(0.95 + Math.sin(t * 8) * 0.12);
      for (let i = 0; i < sideJets.length; i++) {
        sideJets[i].scale.set(1, 0.92 + Math.sin(t * 7 + i) * 0.14, 1);
      }
      const p1 = (t * 0.45) % 1;
      const p2 = (t * 0.45 + 0.5) % 1;
      ripple1.scale.setScalar(1 + p1 * 1.4);
      ripple1.material.opacity = (1 - p1) * 0.48;
      ripple2.scale.setScalar(1 + p2 * 1.4);
      ripple2.material.opacity = (1 - p2) * 0.48;
    },
  };
}

/**
 * 誠大樓（H106）與日光大道邊緣街景細節：1 樓紅磚騎樓柱列、貳樓餐廳落地玻璃櫥窗、與「誠正勤樸」校訓石碑
 */
export function addChengArcade(scene, wall) {
  const yaw = yawOf(wall.out);
  const { a, along, out, len } = wall;
  const pt = (s, d = 0) => [a[0] + along[0] * s + out[0] * d, a[1] + along[1] * s + out[1] * d];
  const group = new THREE.Group();

  const brickMat = new THREE.MeshLambertMaterial({ color: 0x9b4b38 });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c6 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2f343a });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x67889c, transparent: true, opacity: 0.72 });

  // 1 樓騎樓頂樑與紅磚柱列（沿著建築邊緣整齊排列）
  const mid = pt(len / 2, 0.48);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.38, 0.96), trimMat);
  beam.position.set(mid[0], 3.85, mid[1]);
  beam.rotation.y = yaw;
  beam.castShadow = true;
  group.add(beam);

  const count = Math.max(4, Math.floor(len / 5.2));
  for (let i = 0; i <= count; i++) {
    const s = (len * i) / count;
    const p = pt(s, 0.78);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.68, 0.46), brickMat);
    col.position.set(p[0], 1.84, p[1]);
    col.rotation.y = yaw;
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.54), trimMat);
    cap.position.set(p[0], 3.62, p[1]);
    cap.rotation.y = yaw;
    group.add(col, cap);
  }

  // 一樓連續深色鋁框落地玻璃與「貳樓餐廳」招牌燈箱
  const glassW = Math.min(len * 0.78, 13.5);
  const glassMid = pt(len * 0.5, 0.14);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(glassW, 3.2), glassMat);
  glass.position.set(glassMid[0], 1.65, glassMid[1]);
  glass.rotation.y = yaw;
  group.add(glass);

  const signTex = makeCanvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#2d241f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c89e64';
    g.lineWidth = 4;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#f6efe4';
    g.font = 'bold 42px "Microsoft JhengHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('貳樓餐廳 Second Floor', w / 2, h / 2 - 12);
    g.fillStyle = '#d6b27c';
    g.font = '20px "Microsoft JhengHei", sans-serif';
    g.fillText('師大路側 2F · BRUNCH & DINING', w / 2, h / 2 + 28);
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.95, 0.16), new THREE.MeshBasicMaterial({ map: signTex }));
  const signPos = pt(len * 0.5, 0.25);
  sign.position.set(signPos[0], 4.65, signPos[1]);
  sign.rotation.y = yaw;
  group.add(sign);

  // 日光大道側「誠正勤樸」校訓石碑
  const steleTex = makeCanvasTex(160, 384, (g, w, h) => {
    g.fillStyle = '#8b877f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#5c5852';
    g.lineWidth = 6;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#f7e5b7';
    g.font = 'bold 54px "DFKai-SB", "Noto Serif TC", serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['誠', '正', '勤', '樸'].forEach((ch, idx) => g.fillText(ch, w / 2, 72 + idx * 78));
  });
  const stelePos = pt(len * 0.85, 1.85);
  const steleBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.7), darkMat);
  steleBase.position.set(stelePos[0], 0.14, stelePos[1]);
  steleBase.rotation.y = yaw;
  const stele = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.85, 0.34), [
    trimMat, trimMat, trimMat, trimMat,
    new THREE.MeshLambertMaterial({ map: steleTex }),
    trimMat,
  ]);
  stele.position.set(stelePos[0], 1.2, stelePos[1]);
  stele.rotation.y = yaw;
  stele.castShadow = true;
  group.add(steleBase, stele);

  scene.add(group);
  return group;
}

/**
 * 師大夜市街景立體招牌與經典攤位（燈籠滷味紅燈籠、師園鹽酥雞、許記生煎包、巷弄直立燈箱招牌）
 */
export function addNightMarketDetails(scene, entries, nightMats) {
  const group = new THREE.Group();
  const bracketMat = new THREE.MeshLambertMaterial({ color: 0x2c3036 });
  const bladeLabels = [
    ['鹽酥雞', '#d99b16', '#9b1c14'],
    ['滷味', '#8b1e16', '#ffd980'],
    ['古著', '#3b4a54', '#f4efe6'],
    ['飲料', '#276e49', '#ffffff'],
    ['韓食', '#4d3632', '#ffe0a3'],
    ['泰式', '#1f6b64', '#fff5d6'],
    ['服飾', '#2d333b', '#f2e8cf'],
  ];

  // 預先建立共用直立招牌材質（7 種配色）
  const bladeMats = bladeLabels.map(([text, bg, fg]) => {
    const tex = makeCanvasTex(96, 256, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 4;
      g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = fg;
      g.font = 'bold 34px "Microsoft JhengHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const chars = [...text];
      const step = Math.min(58, (h - 36) / chars.length);
      const startY = h / 2 - ((chars.length - 1) * step) / 2;
      chars.forEach((ch, idx) => g.fillText(ch, w / 2, startY + idx * step));
    });
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0,
    });
    if (nightMats) nightMats.push(mat);
    return mat;
  });

  const lanternMat = new THREE.MeshLambertMaterial({
    color: 0xd9261c,
    emissive: 0xff4422,
    emissiveIntensity: 0.35,
  });
  if (nightMats) nightMats.push(lanternMat);

  entries.forEach(({ building, spec, wall }, idx) => {
    if (!wall || !spec) return;
    const yaw = yawOf(wall.out);
    const { a, along, out, len } = wall;
    const pt = (s, d = 0) => [a[0] + along[0] * s + out[0] * d, a[1] + along[1] * s + out[1] * d];

    // 1. 燈籠滷味：簷下高掛整排紅燈籠
    if (spec.landmark === 'lanternLuwei') {
      const count = Math.max(4, Math.min(7, Math.floor(len / 1.4)));
      for (let i = 0; i < count; i++) {
        const s = (len * (i + 0.5)) / count;
        const p = pt(s, 0.55);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lanternMat);
        lantern.scale.set(1, 1.25, 1);
        lantern.position.set(p[0], 3.15, p[1]);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8), bracketMat);
        cap.position.set(p[0], 3.45, p[1]);
        group.add(lantern, cap);
      }
    }

    // 2. 師園鹽酥雞：醒目黃底紅字直立招牌
    if (spec.landmark === 'shiyuanChicken') {
      const tex = makeCanvasTex(96, 256, (g, w, h) => {
        g.fillStyle = '#e5ad15';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#a31b14';
        g.lineWidth = 5;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#a31b14';
        g.font = 'bold 30px "Microsoft JhengHei", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        ['師', '園', '鹽', '酥', '雞'].forEach((ch, ci) => g.fillText(ch, w / 2, 34 + ci * 46));
      });
      const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
      if (nightMats) nightMats.push(mat);
      const pos = pt(Math.min(1.2, len * 0.2), 0.55);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.72), [mat, mat, bracketMat, bracketMat, bracketMat, bracketMat]);
      sign.position.set(pos[0], 4.6, pos[1]);
      sign.rotation.y = yaw;
      group.add(sign);
    }

    // 3. 許記生煎包：街角遮雨棚與煎台燈箱
    if (spec.landmark === 'xujiBun') {
      const pos = pt(len * 0.5, 0.55);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(Math.min(len * 0.7, 4.2), 0.16, 1.15), new THREE.MeshLambertMaterial({ color: 0xc43e2b }));
      awning.position.set(pos[0], 2.95, pos[1]);
      awning.rotation.y = yaw;
      group.add(awning);
    }

    // 4. 巷弄直立燈箱招牌
    if (spec.hasBladeSign && spec.landmark !== 'shiyuanChicken') {
      const bMat = bladeMats[(idx + Math.round(building.height)) % bladeMats.length];
      const pos = pt(len * 0.25, 0.52);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.52), bracketMat);
      arm.position.set(pos[0], 4.6, pos[1]);
      arm.rotation.y = yaw;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.58), [bMat, bMat, bracketMat, bracketMat, bracketMat, bracketMat]);
      blade.position.set(pos[0], 4.6, pos[1]);
      blade.rotation.y = yaw;
      blade.castShadow = true;
      group.add(arm, blade);
    }
  });

  scene.add(group);
  return group;
}
