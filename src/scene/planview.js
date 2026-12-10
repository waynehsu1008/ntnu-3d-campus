// 平面圖視窗：選一棟樓、一層樓看配置。
// 科工、機械大樓：顯示由現場「平面配置暨緊急疏散方向圖」照片整理成的乾淨平面圖（scripts/clean-plan-photos.py；可縮放、拖曳），下方列出這層的房間；
// 其他大樓：列出分佈圖上這層的教室與單位。點房間後按「帶我去」直接導航到那一間。
import { fitView, clampView, zoomAt, panBy, isTap } from '../logic/mapview.js';
import { floorName } from '../logic/floors.js';

/**
 * @param {{root: HTMLElement, title: HTMLElement, tabs: HTMLElement, photoBox: HTMLElement, img: HTMLImageElement,
 *   rooms: HTMLElement, list: HTMLElement, info: HTMLElement, go: HTMLButtonElement, close: HTMLButtonElement, note: HTMLElement,
 *   onGo: (place, floor:number, label:string)=>void}} el
 */
export function createPlanViewer(el) {
  let cur = null; // { place, floors, floor, getPhoto, getRooms, getDoors, here, target }
  let view = null; // 照片的縮放與位置
  let picked = null; // 選中的房間 { label, floor }

  const boxSize = () => [el.photoBox.clientWidth, el.photoBox.clientHeight];
  const imgSize = () => [el.img.naturalWidth, el.img.naturalHeight];
  function apply() {
    if (!el.img.naturalWidth) return;
    const [W, H] = boxSize();
    const [cw, ch] = imgSize();
    view = clampView(view ?? fitView(cw, ch, W, H, 8), cw, ch, W, H, { maxZoom: 3, pad: 8 });
    el.img.style.transform = `translate(${view.ox}px, ${view.oy}px) scale(${view.s})`;
  }
  el.img.addEventListener('load', () => {
    view = null;
    apply();
  });

  let chipSource = null; // [container, labels]：篩選時重畫用
  /** 一排房間按鈕（照片樓層：平面圖上的房間；其他大樓：分佈圖上的教室與單位）；有輸入篩選字就只列符合的 */
  function renderChips(container, all) {
    chipSource = [container, all];
    const q = (el.filter?.value ?? '').trim().toLowerCase();
    const labels = q ? all.filter((l) => l.toLowerCase().includes(q)) : all;
    container.innerHTML = '';
    if (q && !labels.length) {
      container.textContent = '這層沒有符合的房間。';
      return;
    }
    if (!labels.length) {
      container.textContent = '這層沒有教室或單位的資料。';
      return;
    }
    for (const label of labels) {
      const b = document.createElement('button');
      b.className = 'planview__chip' + (label === cur.target ? ' is-target' : '');
      b.textContent = label;
      b.onclick = () => pick(label);
      container.appendChild(b);
    }
  }

  function pick(label) {
    picked = label ? { label, floor: cur.floor } : null;
    el.info.textContent = label ? `${cur.place.name} ${floorName(cur.floor)}・${label}` : '點房間可以設定目的地。';
    el.go.hidden = !label;
    for (const c of el.root.querySelectorAll('.planview__chip')) c.classList.toggle('is-picked', c.textContent === label);
  }

  function showFloor(floor) {
    cur.floor = floor;
    if (el.filter) el.filter.value = '';
    picked = null;
    const photo = cur.getPhoto(floor);
    el.photoBox.hidden = !photo;
    el.rooms.hidden = !photo;
    el.list.hidden = !!photo;
    if (photo) {
      view = null;
      if (el.img.getAttribute('src') !== photo) el.img.src = photo;
      else apply();
      el.img.alt = `${cur.place.name} ${floorName(floor)} 平面配置暨緊急疏散方向圖`;
      renderChips(el.rooms, cur.getRooms(floor));
      const here = cur.here?.floor === floor ? '你在這一層。' : '';
      el.note.textContent = `${here}依現場「平面配置暨緊急疏散方向圖」整理（紅點「現在位置」是那張圖掛的地方）。滾輪或雙指縮放、拖曳移動，點兩下放大。`;
    } else {
      renderChips(el.list, cur.getDoors(floor).map((d) => d.label));
      el.note.textContent = '依校方分佈圖列出這層的教室與單位（沒有平面配置圖）';
    }
    for (const t of el.tabs.children) t.classList.toggle('is-active', Number(t.dataset.floor) === floor);
    pick(null);
  }

  // 照片的縮放與拖曳
  const pointers = new Map();
  let pinchD = 0;
  const local = (e) => {
    const r = el.photoBox.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  el.photoBox.addEventListener('wheel', (e) => {
    if (!view) return;
    e.preventDefault();
    view = zoomAt(view, Math.exp(-e.deltaY * 0.0015), local(e));
    apply();
  }, { passive: false });
  el.photoBox.addEventListener('pointerdown', (e) => {
    el.photoBox.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });
  el.photoBox.addEventListener('pointermove', (e) => {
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
    apply();
  });
  const release = (e) => pointers.delete(e.pointerId);
  el.photoBox.addEventListener('pointerup', release);
  el.photoBox.addEventListener('pointercancel', release);
  // 雙擊：放大一倍／回到整張
  let lastTap = null;
  el.photoBox.addEventListener('click', (e) => {
    const now = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (lastTap && isTap(lastTap, now, { tol: 20, maxMs: 350 }) && view) {
      const [W, H] = boxSize();
      const fit = fitView(...imgSize(), W, H, 8);
      view = view.s > fit.s * 1.5 ? fit : zoomAt(view, 2, local(e));
      apply();
      lastTap = null;
    } else lastTap = now;
  });

  el.go.onclick = () => {
    if (!picked) return;
    const { place } = cur;
    close();
    el.onGo(place, picked.floor, picked.label);
  };
  el.close.onclick = () => close();
  el.filter?.addEventListener('input', () => chipSource && renderChips(...chipSource));
  addEventListener('resize', () => cur && apply());

  function close() {
    el.root.hidden = true;
    cur = null;
  }

  return {
    /**
     * @param {{place, floors:number[], floor?:number, getPhoto:(f:number)=>string|null, getRooms:(f:number)=>string[],
     *   getDoors:(f:number)=>{label:string}[], here?:{floor:number}|null, target?:string|null}} o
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
        b.textContent = floorName(f) + (o.here?.floor === f ? '・你在這' : '');
        b.onclick = () => showFloor(f);
        el.tabs.appendChild(b);
      }
      showFloor(o.floor ?? o.floors.find((f) => f === 1) ?? o.floors[0]);
    },
    close,
    isOpen: () => !!cur,
  };
}
