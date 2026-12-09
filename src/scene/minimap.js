// GTA 風格小地圖（圓形、跟著鏡頭旋轉）與大地圖（M 鍵，點一下設定目的地）
const PX = 2; // 底圖每公尺幾個像素

const COLORS = {
  bg: '#24303a',
  park: '#3e6a3c', forest: '#345c33', pitch: '#4c7d44', track: '#8a4a35', plaza: '#3b4752', water: '#3a6f9a',
  road: '#8b97a3', foot: '#566470', city: '#3a4855', campus: '#c2563e', campusMisc: '#8e4a3a', campusGround: '#33404a',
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
  for (const a of campus.areas) poly(a.poly, COLORS[a.kind] ?? COLORS.plaza);
  g.lineCap = g.lineJoin = 'round';
  for (const foot of [true, false]) {
    for (const r of campus.roads) {
      const isFoot = ['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(r.kind);
      if (isFoot !== foot) continue;
      g.strokeStyle = isFoot ? COLORS.foot : COLORS.road;
      g.lineWidth = Math.max(1.5, r.width * PX * 0.9);
      g.beginPath();
      r.line.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
      g.stroke();
    }
  }
  const placeIds = new Set(places.flatMap((p) => p.buildingIds));
  for (const bd of campus.buildings) {
    poly(bd.poly, placeIds.has(bd.id) ? COLORS.campus : bd.campus ? COLORS.campusMisc : COLORS.city, 'rgba(0,0,0,0.35)');
  }
  return { canvas: c, toMap: (x, z) => [tx(x), tz(z)], toWorld: (mx, mz) => [mx / PX + b.minX, mz / PX + b.minZ] };
}

// 設施圖示（依校園配置圖）
const ICONS = { food: ['🍴', '#e8792b'], atm: ['$', '#2f8f5b'], post: ['✉', '#b5543c'], nursing: ['哺', '#d94f8a'], health: ['+', '#c0392b'], book: ['書', '#2f6db5'], sport: ['⚽', '#5b6470'] };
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
 * @param {{campus, places, mini: HTMLCanvasElement, big: HTMLCanvasElement, onWaypoint:(p:[number,number])=>void}} opts
 */
export function createMinimap({ campus, places, mini, big, onWaypoint }) {
  const base = renderBase(campus, places);
  const ctx = mini.getContext('2d');
  const bctx = big.getContext('2d');
  let bigOpen = false;
  let lastState = null;
  let bigView = null;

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
    // 路線（GTA 紫色）
    if (state.route?.length) {
      g.strokeStyle = '#c04dd8';
      g.lineWidth = 6 / zoom;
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
    const s = Math.min((w - 40) / base.canvas.width, (h - 40) / base.canvas.height);
    const ox = (w - base.canvas.width * s) / 2;
    const oy = (h - base.canvas.height * s) / 2;
    bigView = { s, ox, oy };
    g.drawImage(base.canvas, ox, oy, base.canvas.width * s, base.canvas.height * s);
    const at = (p) => {
      const [mx, mz] = base.toMap(...p);
      return [ox + mx * s, oy + mz * s];
    };
    g.font = 'bold 12px "Microsoft JhengHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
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
    }
    const st = lastState;
    if (!st) return;
    if (st.route?.length) {
      g.strokeStyle = '#c04dd8';
      g.lineWidth = 4;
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

  big.addEventListener('click', (e) => {
    if (!bigView) return;
    const rect = big.getBoundingClientRect();
    const mx = (e.clientX - rect.left - bigView.ox) / bigView.s;
    const mz = (e.clientY - rect.top - bigView.oy) / bigView.s;
    if (mx < 0 || mz < 0 || mx > base.canvas.width || mz > base.canvas.height) return;
    onWaypoint(base.toWorld(mx, mz));
  });

  return {
    draw,
    setBigOpen(open) {
      bigOpen = open;
      if (open) drawBig();
    },
    isBigOpen: () => bigOpen,
  };
}
