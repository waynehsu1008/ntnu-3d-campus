// 照現場拍的平面圖（src/data/plans.json）組出一層樓：房間、走廊、牆、門、樓梯電梯廁所、家具。
// 房間可以直接走進去；牆和家具都有碰撞。純函式，不依賴 Three.js。
//
// 平面圖的矩形是照片上的像素座標，乘上 s（每像素公尺數）換成公尺，以整層的中心為原點。
// 牆的判斷：沿每個矩形的邊每 0.2 公尺取一點，看外側緊鄰的是什麼：
//   房間的邊：外側是走廊 → 牆（中間開一扇門）；外側是別的房間、樓梯、外面 → 牆（同名的房間相連不隔牆）
//   走廊的邊：外側是外面 → 外牆；走廊接走廊 → 不隔
//   樓梯、電梯、廁所、不能走的區域：本身是實心方塊，邊上接外面時補外牆

const STEP = 0.2;
const PROBE = 0.55;
const SOLID = new Set(['S', 'E', 'W', 'V']);

/** 平面圖 → 公尺座標的矩形 */
export function planRects(floor) {
  const xs = floor.rects.flatMap((r) => [r[1], r[3]]);
  const ys = floor.rects.flatMap((r) => [r[2], r[4]]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const s = floor.s;
  const m = (x, y) => [(x - cx) * s, (y - cy) * s];
  const rects = floor.rects.map(([kind, x0, y0, x1, y1, code = '', name = ''], id) => {
    const [ax, az] = m(Math.min(x0, x1), Math.min(y0, y1));
    const [bx, bz] = m(Math.max(x0, x1), Math.max(y0, y1));
    return { id, kind, code, name, x0: ax, z0: az, x1: bx, z1: bz };
  });
  return { rects, toMeters: m };
}

const inside = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
const sameRoom = (a, b) => a.kind === 'R' && b.kind === 'R' && (a.code || a.name) && a.code === b.code && a.name === b.name;

/** 每個矩形的四條邊：起點、方向、長度、朝外法向 */
function edges(r) {
  return [
    { a: [r.x0, r.z0], d: [1, 0], len: r.x1 - r.x0, n: [0, -1] },
    { a: [r.x1, r.z0], d: [0, 1], len: r.z1 - r.z0, n: [1, 0] },
    { a: [r.x1, r.z1], d: [-1, 0], len: r.x1 - r.x0, n: [0, 1] },
    { a: [r.x0, r.z1], d: [0, -1], len: r.z1 - r.z0, n: [-1, 0] },
  ];
}

/** 一個矩形的邊上，每一小段外側緊鄰的是哪個矩形（null＝外面） */
function edgeRuns(r, rects) {
  return edges(r).map((e, ei) => {
    const samples = [];
    for (let t = STEP / 2; t < e.len; t += STEP) {
      // 往外探 0.55 公尺：描圖時相鄰的格子之間常有幾像素到半公尺的縫，探太近會以為是外面
      const q = [e.a[0] + e.d[0] * t + e.n[0] * PROBE, e.a[1] + e.d[1] * t + e.n[1] * PROBE];
      // 外側同時落在兩個矩形（描圖重疊）時，取走廊優先
      const hits = rects.filter((o) => o !== r && inside(o, q[0], q[1]));
      const nb = hits.find((o) => o.kind === 'C') ?? hits[0] ?? null;
      samples.push({ t, nb });
    }
    return { e, ei, samples };
  });
}

/** 連續相同條件的取樣點合成一段 [t0, t1] */
function runs(samples, test) {
  const out = [];
  let cur = null;
  for (const s of samples) {
    if (test(s)) {
      if (cur) cur.t1 = s.t + STEP / 2;
      else cur = { t0: s.t - STEP / 2, t1: s.t + STEP / 2 };
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** 依名稱放家具（盡量貼牆，門口 1.6 公尺內不放） */
function furnish(r, door) {
  const name = `${r.code} ${r.name}`;
  const items = [];
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const m = 0.7;
  if (w < 2.2 || d < 2.2) return items;
  const nearDoor = (x, z, hw, hd) => door && Math.abs(x - door.x) < hw + 1.6 && Math.abs(z - door.z) < hd + 1.6;
  const push = (kind, x, z, iw, id, h) => {
    if (x - iw / 2 < r.x0 + m - 0.01 || x + iw / 2 > r.x1 - m + 0.01 || z - id / 2 < r.z0 + m - 0.01 || z + id / 2 > r.z1 - m + 0.01) return;
    if (nearDoor(x, z, iw / 2, id / 2)) return;
    items.push({ kind, x, z, w: iw, d: id, h, room: r.id });
  };
  const along = w >= d; // 長邊方向
  if (/教室|研討|會議|演講/.test(name)) {
    // 一排一排的桌子（會議室是中間一張長桌）
    if (/會議/.test(name)) push('meetingTable', (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, along ? w * 0.55 : 1.4, along ? 1.4 : d * 0.55, 0.75);
    else {
      for (let z = r.z0 + 1.6; z < r.z1 - 1.0; z += 1.5) for (let x = r.x0 + 1.4; x < r.x1 - 1.0; x += 1.6) push('desk', x, z, 1.1, 0.55, 0.75);
    }
  } else if (/實驗|工場|工廠|實習|中心|工作|MAKER|攝影|影像|機房/.test(name)) {
    // 實驗桌／工作台：沿長邊兩排
    const n = Math.max(1, Math.floor(((along ? w : d) - 2) / 3));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      if (along) {
        push('bench', r.x0 + 1 + t * (w - 2), r.z0 + m + 0.5, 2.2, 0.9, 0.9);
        if (d > 5) push('bench', r.x0 + 1 + t * (w - 2), r.z1 - m - 0.5, 2.2, 0.9, 0.9);
      } else {
        push('bench', r.x0 + m + 0.5, r.z0 + 1 + t * (d - 2), 0.9, 2.2, 0.9);
        if (w > 5) push('bench', r.x1 - m - 0.5, r.z0 + 1 + t * (d - 2), 0.9, 2.2, 0.9);
      }
    }
  } else if (/研究室|辦公|系學會|院長|工友|庫房|倉庫|儲藏/.test(name) || r.name) {
    // 辦公桌貼著離門最遠的牆，加一個書櫃
    const far = door ? (Math.abs(door.z - r.z0) > Math.abs(door.z - r.z1) ? 'z0' : 'z1') : 'z0';
    const z = far === 'z0' ? r.z0 + m + 0.35 : r.z1 - m - 0.35;
    push('officeDesk', (r.x0 + r.x1) / 2, z, Math.min(1.6, w - 2 * m), 0.7, 0.75);
    push('shelf', r.x0 + m + 0.2, (r.z0 + r.z1) / 2, 0.4, Math.min(1.8, d - 2 * m), 1.9);
  }
  return items;
}

/**
 * 一層樓的完整配置
 * @returns {{rects, walls:{a,b,face}[], doors:{rect,code,name,label,x,z,n,w}[], solids:[number,number][][], furniture, spawn, exit, bounds}}
 */
export function buildPlanFloor(floor, { doorWidth = 1.2 } = {}) {
  const { rects, toMeters } = planRects(floor);
  const walls = [];
  const doors = [];
  // face：牆朝走廊那一面的法向（走廊那面要貼牆板、踢腳板、開高窗）；兩面都不是走廊為 null
  const add = (e, t0, t1, face = null) => {
    if (t1 - t0 < 0.05) return;
    walls.push({ a: [e.a[0] + e.d[0] * t0, e.a[1] + e.d[1] * t0], b: [e.a[0] + e.d[0] * t1, e.a[1] + e.d[1] * t1], face });
  };
  // 先決定每間房的門：接走廊最長的那一段，門開在中間
  const doorOf = new Map();
  for (const r of rects.filter((x) => x.kind === 'R')) {
    let best = null;
    for (const { e, ei, samples } of edgeRuns(r, rects)) {
      for (const run of runs(samples, (s) => s.nb?.kind === 'C')) {
        if (!best || run.t1 - run.t0 > best.run.t1 - best.run.t0) best = { e, ei, run };
      }
    }
    // 不接走廊的內側房間：門開向相鄰的房間
    if (!best) {
      for (const { e, ei, samples } of edgeRuns(r, rects)) {
        for (const run of runs(samples, (s) => s.nb?.kind === 'R' && !sameRoom(r, s.nb))) {
          if (!best || run.t1 - run.t0 > best.run.t1 - best.run.t0) best = { e, ei, run };
        }
      }
    }
    if (!best) continue;
    const { e, ei, run } = best;
    const w = Math.min(doorWidth, (run.t1 - run.t0) * 0.8);
    const tc = (run.t0 + run.t1) / 2;
    const door = {
      rect: r.id, code: r.code, name: r.name, label: [r.code, r.name].filter(Boolean).join(' '),
      x: e.a[0] + e.d[0] * tc, z: e.a[1] + e.d[1] * tc, n: e.n, w, e, ei, t0: tc - w / 2, t1: tc + w / 2,
    };
    doorOf.set(r.id, door);
    doors.push(door);
  }
  // 牆
  for (const r of rects) {
    for (const { e, ei, samples } of edgeRuns(r, rects)) {
      const door = doorOf.get(r.id);
      const isDoor = (s) => door && door.ei === ei && s.t > door.t0 && s.t < door.t1;
      let test;
      if (r.kind === 'R') {
        test = (s) => !isDoor(s) && !(s.nb && sameRoom(r, s.nb)) && !(s.nb?.kind === 'R' && s.nb.id < r.id && !sameRoom(r, s.nb))
          // 鄰房開門到這間的那一段也要留空
          && !(s.nb?.kind === 'R' && doorOf.get(s.nb.id) && doorOnPoint(doorOf.get(s.nb.id), e, s.t));
      } else if (r.kind === 'C') {
        // 走廊的外牆：走廊在內側
        for (const run of runs(samples, (s) => s.nb === null)) add(e, run.t0, run.t1, [-e.n[0], -e.n[1]]);
        continue;
      } else {
        test = (s) => s.nb === null || (r.kind === 'V' && s.nb.kind === 'C');
      }
      const toCorridor = (s) => s.nb?.kind === 'C';
      for (const run of runs(samples, (s) => test(s) && toCorridor(s))) add(e, run.t0, run.t1, e.n);
      for (const run of runs(samples, (s) => test(s) && !toCorridor(s))) add(e, run.t0, run.t1);
    }
  }
  const furniture = rects.filter((r) => r.kind === 'R').flatMap((r) => furnish(r, doorOf.get(r.id)));
  const solids = rects.filter((r) => SOLID.has(r.kind)).map((r) => [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]]);
  const spawn = toMeters(...floor.spawn);
  const xs = rects.flatMap((r) => [r.x0, r.x1]);
  const zs = rects.flatMap((r) => [r.z0, r.z1]);
  const bounds = { minX: Math.min(...xs) - 1, maxX: Math.max(...xs) + 1, minZ: Math.min(...zs) - 1, maxZ: Math.max(...zs) + 1 };
  return {
    rects, walls, solids, furniture, spawn, exit: spawn, bounds,
    doors: doors.map(({ e, ei, t0, t1, ...d }) => d),
  };
}

/** 鄰房的門是否開在這一點（兩間房共用的那道牆） */
function doorOnPoint(door, e, t) {
  const p = [e.a[0] + e.d[0] * t, e.a[1] + e.d[1] * t];
  return Math.hypot(p[0] - door.x, p[1] - door.z) < door.w / 2;
}

/** 門內側（房間裡）與外側（走廊上）的站立點 */
export const doorInside = (d, k = 0.8) => [d.x - d.n[0] * k, d.z - d.n[1] * k];
export const doorOutside = (d, k = 0.8) => [d.x + d.n[0] * k, d.z + d.n[1] * k];

/** 室內的碰撞與導航用障礙：牆（線）＋樓梯電梯廁所與家具（多邊形） */
export function planObstacles(layout) {
  const furniture = layout.furniture.map((f) => [[f.x - f.w / 2, f.z - f.d / 2], [f.x + f.w / 2, f.z - f.d / 2], [f.x + f.w / 2, f.z + f.d / 2], [f.x - f.w / 2, f.z + f.d / 2]]);
  return { polygons: [...layout.solids, ...furniture], lines: layout.walls.map((w) => ({ line: [w.a, w.b], r: 0.08 })) };
}

/** 玩家在哪一間房（給畫面顯示「現在在 TC115」） */
export function roomAt(layout, [x, z]) {
  return layout.rects.find((r) => r.kind === 'R' && inside(r, x, z)) ?? null;
}

/** 字串 → 0～1 的固定亂數 */
function hash01(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

/**
 * 每段走廊的樣式：'white'（白牆酒紅門）或 'wood'（木紋牆板黑格柵天花板）
 * mode 是 'white'／'wood' 時整層一樣；'mixed'（科工大樓：同一棟兩種都有）時依樓層與走廊段固定亂數決定，
 * 每層木紋的比例不同（25%～75%），同一層至少兩種都有（只有一段走廊時除外）
 * @returns {Map<string, 'white'|'wood'>} 走廊矩形 id → 樣式
 */
export function corridorStyles(layout, mode = 'white', seedKey = '') {
  const cs = layout.rects.filter((r) => r.kind === 'C');
  const out = new Map();
  if (mode !== 'mixed') {
    for (const r of cs) out.set(r.id, mode === 'wood' ? 'wood' : 'white');
    return out;
  }
  const share = 0.25 + hash01(`${seedKey}|share`) * 0.5;
  for (const r of cs) out.set(r.id, hash01(`${seedKey}|${r.id}`) < share ? 'wood' : 'white');
  const kinds = new Set(out.values());
  if (cs.length > 1 && kinds.size === 1) {
    // 全部抽到同一種：最長的那段改成另一種
    const longest = [...cs].sort((a, b) => Math.max(b.x1 - b.x0, b.z1 - b.z0) - Math.max(a.x1 - a.x0, a.z1 - a.z0))[0];
    out.set(longest.id, out.get(longest.id) === 'wood' ? 'white' : 'wood');
  }
  return out;
}

/** 某一點所在（或 tol 公尺內最近）的走廊段樣式 */
export function styleAt(layout, styles, [x, z], tol = 0.8) {
  let best = null;
  for (const r of layout.rects) {
    if (r.kind !== 'C') continue;
    const dx = Math.max(r.x0 - x, 0, x - r.x1);
    const dz = Math.max(r.z0 - z, 0, z - r.z1);
    const d = Math.hypot(dx, dz);
    if (d <= tol && (!best || d < best.d)) best = { d, r };
  }
  return best ? styles.get(best.r.id) : null;
}
