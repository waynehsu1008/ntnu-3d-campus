// 平面圖視窗：選一棟樓、一層樓，看房間配置（有現場平面圖的畫平面圖，其他列出這層的教室與單位）。
// 可以縮放、拖曳；點房間後按「帶我去」直接導航到那一間。
import { buildPlanFloor, roomAt } from '../logic/planfloor.js';
import { fitView, clampView, zoomAt, panBy, toMap, isTap } from '../logic/mapview.js';
import { floorName } from '../logic/floors.js';

const PX = 12; // 平面圖每公尺幾個像素（地圖座標）
const KIND_FILL = { C: '#dcd8cf', S: '#b9d3b0', E: '#b8c4d6', W: '#cfe3f2', V: '#5b626b' };
const KIND_TEXT = { S: '樓梯', E: '電梯', W: '廁所' };
const isLab = (name) => /實驗|工場|工廠|實習|機房|MAKER/.test(name);

/**
 * @param {{root: HTMLElement, title: HTMLElement, tabs: HTMLElement, canvas: HTMLCanvasElement, list: HTMLElement,
 *   info: HTMLElement, go: HTMLButtonElement, close: HTMLButtonElement, note: HTMLElement,
 *   onGo: (place, floor:number, label:string)=>void}} el
 */
export function createPlanViewer(el) {
  const g = el.canvas.getContext('2d');
  let cur = null; // { place, floors, floor, getPlan, getDoors, here, target }
  let layout = null; // 這層的平面配置（沒有平面圖為 null）
  let view = null;
  let picked = null; // 選中的房間 { label, floor }

  const size = () => {
    const dpr = Math.min(devicePixelRatio, 2);
    const w = el.canvas.clientWidth;
    const h = el.canvas.clientHeight;
    if (el.canvas.width !== Math.round(w * dpr) || el.canvas.height !== Math.round(h * dpr)) {
      el.canvas.width = Math.round(w * dpr);
      el.canvas.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  };
  const contentSize = () => {
    const b = layout.bounds;
    return [(b.maxX - b.minX) * PX, (b.maxZ - b.minZ) * PX];
  };
  const m2c = ([x, z]) => [(x - layout.bounds.minX) * PX, (z - layout.bounds.minZ) * PX];
  const c2m = ([cx, cz]) => [cx / PX + layout.bounds.minX, cz / PX + layout.bounds.minZ];

  function draw() {
    if (!layout) return;
    const { w, h, dpr } = size();
    const [cw, ch] = contentSize();
    view = clampView(view ?? fitView(cw, ch, w, h), cw, ch, w, h, { maxZoom: 4 });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#f4f1ea';
    g.fillRect(0, 0, w, h);
    g.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.ox, dpr * view.oy);
    const k = 1 / view.s; // 一個螢幕像素在地圖座標裡多大
    const rect = (r) => {
      const [x0, z0] = m2c([r.x0, r.z0]);
      const [x1, z1] = m2c([r.x1, r.z1]);
      return [x0, z0, x1 - x0, z1 - z0];
    };
    for (const r of layout.rects) {
      const label = [r.code, r.name].filter(Boolean).join(' ');
      const target = r.kind === 'R' && label && (label === cur.target || label === picked?.label);
      g.fillStyle = target ? '#ffd23f' : r.kind === 'R' ? (isLab(r.name) ? '#e4e4de' : '#fbf8f1') : KIND_FILL[r.kind] ?? '#eee';
      g.fillRect(...rect(r));
    }
    // 牆
    g.strokeStyle = '#3b3f46';
    g.lineWidth = Math.max(2 * k, 0.15 * PX);
    g.lineCap = 'square';
    g.beginPath();
    for (const wl of layout.walls) {
      g.moveTo(...m2c(wl.a));
      g.lineTo(...m2c(wl.b));
    }
    g.stroke();
    // 文字：房號＋名稱（字太小就不畫）
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const r of layout.rects) {
      const [x, y, rw, rh] = rect(r);
      const text = r.kind === 'R' ? [r.code, r.name].filter(Boolean) : KIND_TEXT[r.kind] ? [r.name || KIND_TEXT[r.kind]] : [];
      if (!text.length) continue;
      let fs = Math.min(rh / (text.length * 1.4), 14 * k * 1.3);
      const fit = (t) => {
        g.font = `bold ${fs}px "Microsoft JhengHei", sans-serif`;
        return g.measureText(t).width;
      };
      while (fs > 6 * k && text.some((t) => fit(t) > rw * 0.92)) fs *= 0.85;
      if (fs < 6 * k) continue;
      g.fillStyle = r.kind === 'R' ? '#2b3550' : '#1f3b26';
      text.forEach((t, i) => g.fillText(t, x + rw / 2, y + rh / 2 + (i - (text.length - 1) / 2) * fs * 1.2));
    }
    // 你在這裡
    if (cur.here && cur.here.floor === cur.floor) {
      const [x, y] = m2c(cur.here.pos);
      g.beginPath();
      g.arc(x, y, 7 * k, 0, Math.PI * 2);
      g.fillStyle = '#e53935';
      g.fill();
      g.lineWidth = 2 * k;
      g.strokeStyle = '#fff';
      g.stroke();
      g.font = `bold ${12 * k}px "Microsoft JhengHei", sans-serif`;
      g.fillStyle = '#e53935';
      g.fillText('你在這裡', x, y - 14 * k);
    }
    // 入口／樓梯口
    if (layout.exit) {
      const [x, y] = m2c(layout.exit);
      g.beginPath();
      g.arc(x, y, 6 * k, 0, Math.PI * 2);
      g.fillStyle = '#2f8f5b';
      g.fill();
    }
  }

  /** 沒有平面圖的樓層：列出教室與單位 */
  function renderList() {
    el.list.innerHTML = '';
    const doors = cur.getDoors(cur.floor);
    if (!doors.length) {
      el.list.textContent = '這層沒有教室或單位的資料。';
      return;
    }
    for (const d of doors) {
      const b = document.createElement('button');
      b.className = 'planview__chip' + (d.label === cur.target ? ' is-target' : '');
      b.textContent = d.label;
      b.onclick = () => pick(d.label);
      el.list.appendChild(b);
    }
  }

  function pick(label) {
    picked = label ? { label, floor: cur.floor } : null;
    el.info.textContent = label ? `${cur.place.name} ${floorName(cur.floor)}・${label}` : layout ? '點房間可以設定目的地；滾輪或雙指縮放、拖曳移動。' : '點教室或單位可以設定目的地。';
    el.go.hidden = !label;
    for (const c of el.list.querySelectorAll('.planview__chip')) c.classList.toggle('is-picked', c.textContent === label);
    draw();
  }

  function showFloor(floor) {
    cur.floor = floor;
    const plan = cur.getPlan(floor);
    layout = plan ? buildPlanFloor(plan) : null;
    view = null;
    picked = null;
    el.canvas.hidden = !layout;
    el.list.hidden = !!layout;
    el.note.textContent = layout ? '房間照現場平面圖描繪（位置與大小約略）' : '依校方分佈圖列出這層的教室與單位（沒有平面配置）';
    for (const t of el.tabs.children) t.classList.toggle('is-active', Number(t.dataset.floor) === floor);
    if (layout) requestAnimationFrame(draw);
    else renderList();
    pick(null);
  }

  // 平面圖的縮放與拖曳
  const pointers = new Map();
  let down = null;
  let pinchD = 0;
  const local = (e) => {
    const r = el.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  el.canvas.addEventListener('wheel', (e) => {
    if (!view) return;
    e.preventDefault();
    view = zoomAt(view, Math.exp(-e.deltaY * 0.0015), local(e));
    draw();
  }, { passive: false });
  el.canvas.addEventListener('pointerdown', (e) => {
    el.canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    down = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });
  el.canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !view) return;
    const prev = pointers.get(e.pointerId);
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) view = panBy(view, p[0] - prev[0], p[1] - prev[1]);
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinchD > 0) view = zoomAt(view, d / pinchD, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      pinchD = d;
    }
    draw();
  });
  const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type !== 'pointerup' || !down || !view || !layout) return;
    const tap = isTap(down, { x: e.clientX, y: e.clientY, t: performance.now() });
    down = null;
    if (!tap) return;
    const r = roomAt(layout, c2m(toMap(view, local(e))));
    const label = r ? [r.code, r.name].filter(Boolean).join(' ') : '';
    pick(label || null);
  };
  el.canvas.addEventListener('pointerup', release);
  el.canvas.addEventListener('pointercancel', release);

  el.go.onclick = () => {
    if (!picked) return;
    const { place } = cur;
    close();
    el.onGo(place, picked.floor, picked.label);
  };
  el.close.onclick = () => close();
  addEventListener('resize', () => cur && layout && draw());

  function close() {
    el.root.hidden = true;
    cur = null;
  }

  return {
    /**
     * @param {{place, floors:number[], floor?:number, getPlan:(f:number)=>object|null, getDoors:(f:number)=>{label:string}[],
     *   here?:{floor:number, pos:[number,number]}|null, target?:string|null}} o
     */
    open(o) {
      cur = { ...o, floor: null };
      el.root.hidden = false;
      el.title.textContent = `${o.place.name} 平面圖`;
      el.tabs.innerHTML = '';
      for (const f of o.floors) {
        const b = document.createElement('button');
        b.className = 'planview__tab';
        b.dataset.floor = String(f);
        b.textContent = floorName(f);
        b.onclick = () => showFloor(f);
        el.tabs.appendChild(b);
      }
      showFloor(o.floor ?? o.floors.find((f) => f === 1) ?? o.floors[0]);
    },
    close,
    isOpen: () => !!cur,
  };
}
