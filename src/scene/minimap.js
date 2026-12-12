// 小地圖（圓形、跟著鏡頭旋轉）與大地圖（M 鍵：滾輪／雙指縮放、拖曳平移；點建築看介紹與平面圖，點空地設定目的地）
import { fitView, clampView, zoomAt, panBy, centerOn, toMap as viewToMap, isTap } from '../logic/mapview.js';
import { pointInPolygon } from '../logic/geometry.js';
import { roadLines } from '../logic/roadlines.js';
import { nearestPoi } from '../logic/poi.js';
const PX = 2; // 底圖每公尺幾個像素

const COLORS = {
  bg: '#24303a',
  park: '#3e6a3c', forest: '#345c33', pitch: '#4c7d44', track: '#8a4a35', plaza: '#3b4752', water: '#3a6f9a',
  road: '#8b97a3', roadEdge: '#5e6872', foot: '#566470', city: '#3a4855', campus: '#c2563e', campusMisc: '#8e4a3a', campusGround: '#33404a',
};

/** 建築類別的顏色（大地圖圖例也用這組） */
export const CATEGORY_COLORS = {
  教學: '#c2563e', 行政: '#8e3fb0', 生活: '#d98a1f', 運動: '#2f8f5b', 藝文: '#c7457f', 宿舍: '#3d7cc9', 圖書: '#1f9aa6',
};

/** 把整張校園畫成一張底圖（只畫一次） */
function renderBase(campus, places) {
  const b = campus.meta.bounds;
  const W = Math.ceil((b.maxX - b.minX) * PX);
  const H = Math.ceil((b.maxZ - b.minZ) * PX);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const tx = (x) => (x - b.minX) * PX;
  const tz = (z) => (z - b.minZ) * PX;
  const poly = (pts, fill, stroke) => {
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  };
  g.fillStyle = COLORS.bg;
  g.fillRect(0, 0, W, H);
  for (const ring of campus.meta.campusRings) poly(ring, COLORS.campusGround);
  // 先畫廣場底面（如羅馬廣場），再畫草地花圃、跑道與球場，讓廣場內的幾何花圃清楚浮現
  const areaOrder = { plaza: 0, park: 1, forest: 2, track: 3, pitch: 4, water: 5 };
  for (const a of [...campus.areas].sort((x, y) => (areaOrder[x.kind] ?? 1) - (areaOrder[y.kind] ?? 1))) {
    poly(a.poly, COLORS[a.kind] ?? COLORS.plaza);
  }
  g.lineCap = g.lineJoin = 'round';
  const isFoot = (r) => ['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(r.kind);
  const isService = (r) => r.kind === 'service';
  const strokeRoad = (r, color, extra) => {
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.5, r.width * PX * 0.9 + extra);
    g.beginPath();
    r.line.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
    g.stroke();
  };
  for (const r of campus.roads) if (isFoot(r)) strokeRoad(r, COLORS.foot, 0);
  for (const r of campus.roads) if (isService(r)) strokeRoad(r, '#677480', 0);
  // 校外一般汽車道：先畫深色外框（路緣），再畫路面，路口自然接在一起
  for (const r of campus.roads) if (!isFoot(r) && !isService(r)) strokeRoad(r, COLORS.roadEdge, 2.2);
  for (const r of campus.roads) if (!isFoot(r) && !isService(r)) strokeRoad(r, COLORS.road, 0);
  // 標線（雙黃線、車道線），跟 3D 場景同一套（src/logic/roadlines.js）
  for (const l of roadLines(campus.roads, campus.crossings ?? [], campus.signals ?? [])) {
    if (l.color === 'curb' || l.color === 'red') continue;
    g.strokeStyle = l.color === 'yellow' ? '#e9c24a' : 'rgba(255,255,255,0.75)';
    g.lineWidth = 0.7;
    g.lineCap = 'butt';
    g.beginPath();
    l.line.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
    g.stroke();
  }
  g.lineCap = 'round';
  // 斑馬線
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (const { p, dir, width } of campus.crossings ?? []) {
    const n = [-dir[1], dir[0]];
    for (let w = -width / 2 + 0.6; w <= width / 2 - 0.6; w += 1.1) {
      const c = [p[0] + n[0] * w, p[1] + n[1] * w];
      g.save();
      g.translate(tx(c[0]), tz(c[1]));
      g.rotate(Math.atan2(dir[1], dir[0]));
      g.fillRect(-1.8 * PX, -0.3 * PX, 3.6 * PX, 0.6 * PX);
      g.restore();
    }
  }
  // 地下道：虛線（在地面下，不擋路面）
  g.setLineDash([3, 3]);
  for (const r of campus.tunnels ?? []) strokeRoad(r, 'rgba(214,222,230,0.85)', -0.8);
  g.setLineDash([]);
  // 校內建築依類別上色（大地圖右下有圖例）
  const catOf = new Map(places.flatMap((p) => p.buildingIds.map((id) => [id, p.category])));
  for (const bd of campus.buildings) {
    poly(bd.poly, catOf.has(bd.id) ? CATEGORY_COLORS[catOf.get(bd.id)] ?? COLORS.campus : bd.campus ? COLORS.campusMisc : COLORS.city, 'rgba(0,0,0,0.35)');
  }
  return { canvas: c, toMap: (x, z) => [tx(x), tz(z)], toWorld: (mx, mz) => [mx / PX + b.minX, mz / PX + b.minZ] };
}

// 設施圖示（依校園配置圖與 OSM 生活機能點）
const ICONS = {
  food: ['餐', '#e8792b'],
  atm: ['$', '#2f8f5b'],
  post: ['郵', '#b5543c'],
  convenience: ['超', '#0d8a8a'],
  nursing: ['哺', '#d94f8a'],
  health: ['+', '#c0392b'],
  book: ['書', '#2f6db5'],
  sport: ['⚽', '#5b6470'],
  bus: ['公', '#1f6fb5'],
  bike: ['單', '#e39a12'],
};
function drawIcon(g, x, y, key, r = 8) {
  const [glyph, color] = ICONS[key] ?? ['?', '#666'];
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = 'bold ' + Math.round(r * 1.2) + 'px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(glyph, x, y + 0.5);
}

function drawArrow(g, size, color = '#ffffff') {
  g.beginPath();
  g.moveTo(0, size);
  g.lineTo(size * 0.7, -size * 0.7);
  g.lineTo(0, -size * 0.3);
  g.lineTo(-size * 0.7, -size * 0.7);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = '#111';
  g.lineWidth = 1.5;
  g.stroke();
}

function drawBlip(g, x, y, color, label) {
  g.beginPath();
  g.arc(x, y, 7, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = '#111';
  g.lineWidth = 2;
  g.stroke();
  if (label) {
    g.fillStyle = '#111';
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, x, y + 0.5);
  }
}

/**
 * @param {{campus, places, mini: HTMLCanvasElement, big: HTMLCanvasElement, onWaypoint:(p:[number,number])=>void, onPlace?:(place)=>void}} opts
 */
export function createMinimap({ campus, places, pois = [], mini, big, onWaypoint, onPlace = null, onPoi = null, hasPlan = null }) {
  const base = renderBase(campus, places);
  const ctx = mini.getContext('2d');
  const bctx = big.getContext('2d');
  let bigOpen = false;
  let lastState = null;
  let bigView = null; // { s, ox, oy }：大地圖目前的縮放與位置（關掉再開會保留）
  let selected = null; // 大地圖上選中的建築（畫外框）
  let selectedPoi = null; // 大地圖上選中的生活機能點（畫黃色外圈）

  function resize(canvas) {
    const dpr = Math.min(devicePixelRatio, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  }

  /**
   * state: { player:[x,z], facing, heading（鏡頭方位角）, route:[[x,z]...]|null, target:[x,z]|null, quests:[[x,z]...], indoor:boolean }
   */
  function draw(state) {
    lastState = state;
    const { w, h, dpr } = resize(mini);
    const g = ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const R = w / 2;
    g.save();
    g.beginPath();
    g.arc(R, R, R - 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = COLORS.bg;
    g.fillRect(0, 0, w, h);
    const zoom = 0.9; // 底圖像素 → 螢幕像素
    const [px, pz] = base.toMap(...state.player);
    g.translate(R, R);
    g.rotate(state.heading);
    g.scale(zoom, zoom);
    g.translate(-px, -pz);
    g.drawImage(base.canvas, 0, 0);
    // 路線（紫色）
    if (state.route?.length) {
      g.strokeStyle = '#c04dd8';
      g.lineWidth = 3 / zoom;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(px, pz);
      for (const p of state.route) g.lineTo(...base.toMap(...p));
      g.stroke();
    }
    g.restore();

    // 標記：超出圓外就貼在邊緣
    const toScreen = (p) => {
      const [mx, mz] = base.toMap(...p);
      const dx = (mx - px) * zoom;
      const dz = (mz - pz) * zoom;
      const c = Math.cos(state.heading);
      const s = Math.sin(state.heading);
      let x = dx * c - dz * s;
      let y = dx * s + dz * c;
      const len = Math.hypot(x, y);
      const max = R - 10;
      if (len > max) {
        x *= max / len;
        y *= max / len;
      }
      return [R + x, R + y];
    };
    for (const p of places) {
      if (!p.style?.icons?.length) continue;
      const pos = p.entrance?.pos ?? p.center;
      const [mx, mz] = base.toMap(...pos);
      if (Math.hypot((mx - px) * zoom, (mz - pz) * zoom) > R - 10) continue; // 只畫小地圖範圍內的
      drawIcon(g, ...toScreen(pos), p.style.icons[0], 7);
    }
    // 生活機能點（ATM、郵局、便利商店、校內餐飲、公車站、YouBike 站）
    for (const poi of pois) {
      const [mx, mz] = base.toMap(...poi.p);
      if (Math.hypot((mx - px) * zoom, (mz - pz) * zoom) > R - 10) continue;
      drawIcon(g, ...toScreen(poi.p), poi.kind, 6);
    }
    for (const q of state.quests ?? []) drawBlip(g, ...toScreen(q), '#ffd23f', '!');
    if (state.target) drawBlip(g, ...toScreen(state.target), '#c04dd8', '');

    // 玩家箭頭
    g.save();
    g.translate(R, R);
    g.rotate(state.heading - state.facing);
    drawArrow(g, 9);
    g.restore();

    // 北方
    const north = toScreen([state.player[0], state.player[1] - 10000]);
    g.fillStyle = '#fff';
    g.font = 'bold 12px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.beginPath();
    g.arc(north[0], north[1], 9, 0, Math.PI * 2);
    g.fillStyle = '#1f2328';
    g.fill();
    g.fillStyle = '#fff';
    g.fillText('N', north[0], north[1] + 0.5);

    if (state.indoor) {
      g.fillStyle = 'rgba(20,24,30,0.55)';
      g.fillRect(0, h / 2 - 14, w, 28);
      g.fillStyle = '#fff';
      g.font = 'bold 13px sans-serif';
      g.fillText('室內', R, h / 2);
    }
    if (bigOpen) drawBig();
  }

  function drawBig() {
    const { w, h, dpr } = resize(big);
    const g = bctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#151b21';
    g.fillRect(0, 0, w, h);
    const cw = base.canvas.width;
    const ch = base.canvas.height;
    if (!w || !h) return;
    if (!bigView) {
      // 第一次打開：放大 2.5 倍、以玩家為中心
      const fit = fitView(cw, ch, w, h);
      bigView = { ...fit, s: fit.s * 2.5 };
      if (lastState) bigView = centerOn(bigView, base.toMap(...lastState.player), w, h);
    }
    bigView = clampView(bigView, cw, ch, w, h);
    const { s, ox, oy } = bigView;
    g.imageSmoothingEnabled = s < 2;
    g.drawImage(base.canvas, ox, oy, cw * s, ch * s);
    const at = (p) => {
      const [mx, mz] = base.toMap(...p);
      return [ox + mx * s, oy + mz * s];
    };
    if (selected) {
      g.strokeStyle = '#ffd23f';
      g.lineWidth = 3;
      for (const poly of selected.polys) {
        g.beginPath();
        poly.forEach((pt, i) => (i ? g.lineTo(...at(pt)) : g.moveTo(...at(pt))));
        g.closePath();
        g.stroke();
      }
    }
    if (selectedPoi) {
      const [sx, sy] = at(selectedPoi.p);
      g.beginPath();
      g.arc(sx, sy, 12, 0, Math.PI * 2);
      g.strokeStyle = '#ffd23f';
      g.lineWidth = 3;
      g.stroke();
    }
    g.font = `bold ${Math.round(Math.min(16, 10 + s * 1.5))}px "Microsoft JhengHei", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const poi of pois) drawIcon(g, ...at(poi.p), poi.kind, 7.5);
    for (const p of places) {
      (p.style?.icons ?? []).forEach((key, i) => {
        const [ix, iy] = at(p.entrance?.pos ?? p.center);
        drawIcon(g, ix + i * 17, iy, key, 8);
      });
      const [x, y] = at(p.center);
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(0,0,0,0.7)';
      g.strokeText(p.name, x, y);
      g.fillStyle = '#fff';
      g.fillText(p.name, x, y);
      // 有平面圖（樓層資料）的建築：名稱旁一個小方格圖示，點建築就能看
      if (hasPlan?.(p)) {
        const w = g.measureText(p.name).width;
        const bx = x + w / 2 + 6;
        g.fillStyle = '#ffffff';
        g.fillRect(bx, y - 6, 12, 12);
        g.strokeStyle = '#2b3550';
        g.lineWidth = 1.2;
        g.strokeRect(bx + 0.5, y - 5.5, 11, 11);
        g.beginPath();
        g.moveTo(bx + 6, y - 5.5);
        g.lineTo(bx + 6, y + 1);
        g.moveTo(bx + 0.5, y + 1);
        g.lineTo(bx + 11.5, y + 1);
        g.stroke();
      }
    }
    const st = lastState;
    if (!st) return;
    if (st.route?.length) {
      g.strokeStyle = '#c04dd8';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(...at(st.player));
      for (const p of st.route) g.lineTo(...at(p));
      g.stroke();
    }
    for (const q of st.quests ?? []) drawBlip(g, ...at(q), '#ffd23f', '!');
    if (st.target) drawBlip(g, ...at(st.target), '#c04dd8', '');
    g.save();
    g.translate(...at(st.player));
    g.rotate(-st.facing);
    drawArrow(g, 10);
    g.restore();
  }

  // 操作：滾輪縮放、單指／滑鼠拖曳平移、雙指縮放；沒有移動的點一下才算選取
  const pointers = new Map();
  let down = null;
  let pinch = null;
  const local = (e) => {
    const r = big.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const redraw = () => bigOpen && drawBig();
  big.addEventListener('wheel', (e) => {
    if (!bigView) return;
    e.preventDefault();
    bigView = zoomAt(bigView, Math.exp(-e.deltaY * 0.0015), local(e));
    redraw();
  }, { passive: false });
  big.addEventListener('pointerdown', (e) => {
    big.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) };
      down = null; // 雙指不算點一下
    }
  });
  big.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !bigView) return;
    const prev = pointers.get(e.pointerId);
    const cur = local(e);
    pointers.set(e.pointerId, cur);
    if (pointers.size === 1) {
      bigView = panBy(bigView, cur[0] - prev[0], cur[1] - prev[1]);
      big.style.cursor = 'grabbing';
    } else if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch.d > 0) bigView = zoomAt(bigView, d / pinch.d, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      pinch.d = d;
    }
    redraw();
  });
  const release = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    big.style.cursor = '';
    if (e.type !== 'pointerup' || !down || !bigView) return;
    const tap = isTap(down, { x: e.clientX, y: e.clientY, t: performance.now() });
    down = null;
    if (!tap) return;
    const [mx, mz] = viewToMap(bigView, local(e));
    if (mx < 0 || mz < 0 || mx > base.canvas.width || mz > base.canvas.height) return;
    const world = base.toWorld(mx, mz);
    const hitPoi = onPoi && nearestPoi(pois, world, 13 / (bigView.s * PX));
    if (hitPoi) {
      selected = null;
      selectedPoi = hitPoi;
      redraw();
      onPoi(hitPoi);
      return;
    }
    const hit = onPlace && places.find((pl) => pl.polys.some((poly) => pointInPolygon(world, poly)));
    if (hit) {
      selected = hit;
      selectedPoi = null;
      redraw();
      onPlace(hit);
    } else {
      selected = null;
      selectedPoi = null;
      onWaypoint(world);
    }
  };
  big.addEventListener('pointerup', release);
  big.addEventListener('pointercancel', release);

  /** 按鈕用：以畫面中心縮放 */
  const zoomCenter = (f) => {
    if (!bigView) return;
    bigView = zoomAt(bigView, f, [big.clientWidth / 2, big.clientHeight / 2]);
    redraw();
  };

  return {
    draw,
    setBigOpen(open) {
      bigOpen = open;
      if (!open) return;
      // 剛顯示出來的那一格畫布還沒有尺寸，等版面排好再畫（第一次打開才會以自己為中心）
      if (!big.clientWidth) requestAnimationFrame(() => bigOpen && drawBig());
      else drawBig();
    },
    isBigOpen: () => bigOpen,
    zoomIn: () => zoomCenter(1.5),
    zoomOut: () => zoomCenter(1 / 1.5),
    /** 回到玩家位置 */
    centerOnPlayer() {
      if (!bigView || !lastState) return;
      bigView = centerOn(bigView, base.toMap(...lastState.player), big.clientWidth, big.clientHeight);
      redraw();
    },
    clearSelection() {
      selected = null;
      selectedPoi = null;
      redraw();
    },
  };
}
