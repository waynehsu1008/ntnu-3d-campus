// 道路標線（連續版）：同一條路的路段接成一條長線，轉彎處斜接不斷開，虛線依整條路的里程排、不會每段重新起算；
// 雙黃線只畫在雙向道路，分隔島兩側的單向道路畫白色車道線；路口與斑馬線（含停止線、機車停等區）範圍內不畫。純函式。
// 依台灣常見畫法示意（車道虛線 4 公尺、間隔 6 公尺），不代表實際每條路的標線。

const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified']);
const key = ([x, z]) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const unit = (v) => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l];
};

/** 左側法向（與 roadmarks.js 的 n=(-d.z, d.x) 一致） */
const normal = (a, b) => {
  const d = unit(sub(b, a));
  return [-d[1], d[0]];
};

/** 折線往法向偏移 d 公尺，轉角用斜接（不會在折點斷開或重疊） */
export function offsetLine(line, d) {
  const n = line.length;
  if (n < 2) return line.map((p) => [...p]);
  return line.map((p, i) => {
    const n1 = i > 0 ? normal(line[i - 1], p) : normal(p, line[i + 1]);
    const n2 = i < n - 1 ? normal(p, line[i + 1]) : n1;
    const m = unit([n1[0] + n2[0], n1[1] + n2[1]]);
    const cos = Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [p[0] + (m[0] * d) / cos, p[1] + (m[1] * d) / cos];
  });
}

/** 折線的累積里程 */
function cumulative(line) {
  const s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1] + len(sub(line[i], line[i - 1])));
  return s;
}

/** 取折線上里程 s0～s1 那一段（含中間的折點） */
export function sliceLine(line, cum, s0, s1) {
  const at = (s) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
  };
  const out = [at(s0)];
  for (let i = 0; i < line.length; i++) if (cum[i] > s0 && cum[i] < s1) out.push(line[i]);
  out.push(at(s1));
  return out;
}

const roadLength = (r) => {
  let total = 0;
  for (let i = 1; i < r.line.length; i++) total += len(sub(r.line[i], r.line[i - 1]));
  return total;
};

/**
 * 補齊 OSM 未標 lanes 的汽車道：從同名、同單雙向、同等級且相接（優先最長段）或最近最長的路段繼承 lanes，
 * 避免同一條大路跨過路口後車道數突然跳變（例如金山南路二段、和平東路一段、師大路 17m 短轉彎段帶歪長路段）。
 */
export function fillMissingLanes(roads) {
  const car = roads.filter((r) => CAR.has(r.kind) && r.line.length >= 2);
  const withLanes = car.filter((r) => r.lanes > 0 && r.name).map((r) => ({ r, L: roadLength(r) }));
  const endpoints = (r) => [key(r.line[0]), key(r.line.at(-1))];
  const midOf = (r) => r.line[Math.floor(r.line.length / 2)];
  return roads.map((r) => {
    if (!CAR.has(r.kind) || r.lanes > 0 || !r.name || r.line.length < 2) return r;
    const cands = withLanes.filter(({ r: o }) => o.name === r.name && o.kind === r.kind && !!o.oneway === !!r.oneway);
    if (!cands.length) return r;
    const eps = new Set(endpoints(r));
    // 相接的候選優先取較長的主路段（避免 15~20m 路口局部加寬段蓋過 200m 主線車道數）
    const connected = cands.filter(({ r: o }) => endpoints(o).some((k) => eps.has(k))).sort((a, b) => b.L - a.L);
    if (connected.length) return { ...r, lanes: connected[0].r.lanes };
    const m = midOf(r);
    let best = null;
    for (const { r: o, L } of cands) {
      const om = midOf(o);
      const d = Math.hypot(om[0] - m[0], om[1] - m[1]);
      // 距離相近時優先選較長主路段
      const score = d - Math.min(L, 120) * 0.15;
      if (!best || score < best.score) best = { score, lanes: o.lanes };
    }
    return best ? { ...r, lanes: best.lanes } : r;
  });
}

/**
 * 把同名、同種類、首尾相接而且方向接近的路段接成一條（中間那個點只有這兩段路經過才接）
 * @returns {{kind:string, width:number, name:string|null, line:[number,number][]}[]}
 */
export function chainRoads(roads) {
  const list = fillMissingLanes(roads).filter((r) => CAR.has(r.kind) && r.line.length >= 2).map((r) => ({ ...r, line: [...r.line] }));
  const degree = new Map();
  for (const r of list) for (const p of r.line) degree.set(key(p), (degree.get(key(p)) ?? 0) + 1);
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length && !merged; i++) {
      for (let j = 0; j < list.length && !merged; j++) {
        if (i === j) continue;
        const a = list[i];
        const b = list[j];
        if (a.kind !== b.kind || a.name !== b.name || a.width !== b.width) continue;
        if (!!a.oneway !== !!b.oneway || a.lanes !== b.lanes) continue; // 車道數或單雙向不同的地方，標線本來就會變
        const end = a.line.at(-1);
        let bl = null;
        if (key(b.line[0]) === key(end)) bl = b.line;
        else if (key(b.line.at(-1)) === key(end) && !a.oneway) bl = [...b.line].reverse(); // 單向道不能反過來接（方向＝行車方向）
        if (!bl || degree.get(key(end)) !== 2) continue;
        const d1 = unit(sub(end, a.line.at(-2)));
        const d2 = unit(sub(bl[1], bl[0]));
        if (d1[0] * d2[0] + d1[1] * d2[1] < 0.8) continue; // 方向差太多（約 37 度）就不接
        a.line.push(...bl.slice(1));
        list.splice(j, 1);
        merged = true;
      }
    }
  }
  return list;
}

/** 點到折線的最近距離與里程 */
function project(p, line, cum) {
  let best = { d: Infinity, s: 0 };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const v = sub(line[i], a);
    const L2 = v[0] * v[0] + v[1] * v[1] || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / L2));
    const q = [a[0] + v[0] * t, a[1] + v[1] * t];
    const d = len(sub(p, q));
    if (d < best.d) best = { d, s: cum[i - 1] + Math.sqrt(L2) * t };
  }
  return best;
}

/**
 * 分隔島兩側的單向道路：同名、另一條路平行而且就在旁邊（兩邊路緣相距 0～14 公尺）的取樣點過半
 */
export function isDual(chain, chains) {
  const others = chains.filter((o) => o !== chain && o.name && o.name === chain.name);
  if (!others.length) return false;
  const cum = cumulative(chain.line);
  let hit = 0;
  let total = 0;
  for (let s = 5; s < cum.at(-1) - 5; s += 10) {
    const p = sliceLine(chain.line, cum, s, s)[0];
    total++;
    for (const o of others) {
      const pr = project(p, o.line, cumulative(o.line));
      const gap = pr.d - chain.width / 2 - o.width / 2;
      if (gap > -0.5 && gap < 14) {
        hit++;
        break;
      }
    }
  }
  return total > 0 && hit / total >= 0.5;
}

/** 把 [0, L] 扣掉 cuts 這些區間，回傳剩下的區間 */
function subtract(L, cuts) {
  const sorted = cuts.map(([a, b]) => [Math.max(0, a), Math.min(L, b)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out = [];
  let cur = 0;
  for (const [a, b] of sorted) {
    if (a > cur) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < L) out.push([cur, L]);
  return out.filter(([a, b]) => b - a > 0.5);
}

/** 判斷兩條線段是否相交（或端點貼近另一段），回傳交點 [x,z] 或 null */
function segCross(a1, a2, b1, b2) {
  const r = sub(a2, a1);
  const s = sub(b2, b1);
  const denom = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(denom) < 1e-6) return null;
  const qp = sub(b1, a1);
  const t = (qp[0] * s[1] - qp[1] * s[0]) / denom;
  const u = (qp[0] * r[1] - qp[1] * r[0]) / denom;
  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
    return [a1[0] + r[0] * Math.max(0, Math.min(1, t)), a1[1] + r[1] * Math.max(0, Math.min(1, t))];
  }
  return null;
}

/** 檢查點 p 是否落在另一條不同方向交叉道路的路口範圍內 */
function nearCrossChain(p, ci, dir, chains, margin = 2.0) {
  for (let cj = 0; cj < chains.length; cj++) {
    if (cj === ci) continue;
    const o = chains[cj];
    for (let i = 1; i < o.line.length; i++) {
      const a = o.line[i - 1];
      const b = o.line[i];
      const v = sub(b, a);
      const L = len(v);
      if (L < 0.5) continue;
      const od = [v[0] / L, v[1] / L];
      if (Math.abs(od[0] * dir[0] + od[1] * dir[1]) > 0.78) continue;
      const t = Math.max(0, Math.min(L, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / (L * L)));
      const q = [a[0] + v[0] * t, a[1] + v[1] * t];
      if (len(sub(p, q)) < o.width / 2 + margin) return true;
    }
  }
  return false;
}

/** 取得折線在里程 s 處的切線單位向量 */
function tangentAt(line, cum, s) {
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  return unit(sub(line[i], line[i - 1]));
}

/**
 * 全部道路標線
 * @param {{p:[number,number], dir:[number,number], width:number}[]} crossings 整理過的斑馬線
 * @param {[number,number][]} signals 紅綠燈位置（有號誌的斑馬線前有機車停等區，標線要更早停）
 * @param {{ crossingHalf?: number, busBays?: {c:[number,number], u:[number,number], hu:number, hv:number}[] }} opts
 * @returns {{color:'yellow'|'white'|'red'|'curb', width:number, line:[number,number][]}[]}
 */
export function roadLines(roads, crossings = [], signals = [], { crossingHalf = 1.8, busBays = [] } = {}) {
  const chains = chainRoads(roads);
  // 路口：出現在兩條以上的路上的點
  const owners = new Map();
  chains.forEach((c, ci) => c.line.forEach((p) => {
    const k = key(p);
    if (!owners.has(k)) owners.set(k, { p, set: new Set() });
    owners.get(k).set.add(ci);
  }));
  const junctions = [...owners.values()].filter((o) => o.set.size >= 2).map((o) => ({ p: o.p, chains: [...o.set] }));
  const out = [];
  chains.forEach((c, ci) => {
    const cum = cumulative(c.line);
    const L = cum.at(-1);
    if (L < 3) return;
    const cuts = [];
    const jcuts = [];
    for (const j of junctions) {
      if (!j.chains.includes(ci)) continue;
      const r = Math.max(...j.chains.filter((x) => x !== ci).map((x) => chains[x].width)) / 2 + 1.8;
      const pr = project(j.p, c.line, cum);
      cuts.push([pr.s - r, pr.s + r]);
      jcuts.push([pr.s - r, pr.s + r]);
    }
    // 補齊幾何交叉但未共用精確頂點的十字路口（例如分隔島兩側單向道與橫向馬路的短交會段），消滅路口中央白線殘影
    for (let cj = 0; cj < chains.length; cj++) {
      if (cj === ci) continue;
      const o = chains[cj];
      for (let i = 1; i < c.line.length; i++) {
        const a1 = c.line[i - 1], a2 = c.line[i];
        const ad = unit(sub(a2, a1));
        for (let k = 1; k < o.line.length; k++) {
          const b1 = o.line[k - 1], b2 = o.line[k];
          const bd = unit(sub(b2, b1));
          if (Math.abs(ad[0] * bd[0] + ad[1] * bd[1]) > 0.78) continue;
          const hit = segCross(a1, a2, b1, b2);
          if (!hit) continue;
          const pr = project(hit, c.line, cum);
          const r = o.width / 2 + 1.8;
          cuts.push([pr.s - r, pr.s + r]);
          jcuts.push([pr.s - r, pr.s + r]);
        }
      }
    }
    const curbCuts = [...jcuts];
    for (const x of crossings) {
      const pr = project(x.p, c.line, cum);
      if (pr.d > c.width / 2) continue;
      curbCuts.push([pr.s - (crossingHalf + 1.2), pr.s + (crossingHalf + 1.2)]);
      const signalled = signals.some((q) => Math.hypot(q[0] - x.p[0], q[1] - x.p[1]) < 25);
      const d = tangentAt(c.line, cum, pr.s);
      const halfBox = crossingHalf + (signalled && c.width >= 10 ? 5.4 : c.width >= 8 ? 1.4 : 0.6);
      const halfPlain = crossingHalf + 0.6;
      // 檢查斑馬線前後哪一側不在路口內：只有路口外的來車側有停等區，出口側只切斑馬線寬度
      const backProbe = [x.p[0] - d[0] * (crossingHalf + 3.5), x.p[1] - d[1] * (crossingHalf + 3.5)];
      const fwdProbe = [x.p[0] + d[0] * (crossingHalf + 3.5), x.p[1] + d[1] * (crossingHalf + 3.5)];
      const backClear = !nearCrossChain(backProbe, ci, d, chains, 2.0);
      const fwdClear = !nearCrossChain(fwdProbe, ci, d, chains, 2.0);
      const cutBefore = backClear ? halfBox : halfPlain;
      const cutAfter = c.oneway === true ? halfPlain : (fwdClear ? halfBox : halfPlain);
      cuts.push([pr.s - cutBefore, pr.s + cutAfter]);
    }
    // 過濾夾在兩個路口／斑馬線之間極短的殘線（< 3.5m），避免十字路口中央留下零碎短線
    const pieces = subtract(L, cuts).filter(([a, b]) => b - a >= 3.5);
    const curbPieces = subtract(L, curbCuts); // 路緣石在路口與斑馬線處斷開，讓斑馬線連貫不斷裂
    // 單向道：OSM 有標 oneway 的照標；沒標的主要道路，用「分隔島兩側同名平行」判斷
    const oneway = c.oneway === true || (c.oneway === undefined && ['primary', 'secondary'].includes(c.kind) && isDual(c, chains));
    const specs = [];
    if (oneway) {
      // 單向道路：車道數照 OSM 的 lanes，沒有就依路寬（約 3.5 公尺一道）；車道之間白色虛線，一線道不畫
      const lanes = c.lanes ?? (['primary', 'secondary'].includes(c.kind) ? Math.max(2, Math.round(c.width / 3.5)) : 1);
      for (let k = 1; k < lanes; k++) specs.push({ off: -c.width / 2 + (c.width * k) / lanes, color: 'white', dash: true, w: 0.15 });
    } else if (c.width >= 9) {
      specs.push({ off: -0.18, color: 'yellow', w: 0.12 }, { off: 0.18, color: 'yellow', w: 0.12 });
      // 每個方向的車道數：OSM 的 lanes 平分，沒有就看路寬
      const perSide = c.lanes ? Math.max(1, Math.round(c.lanes / 2)) : c.width >= 14 ? 2 : 1;
      for (const s of [-1, 1]) for (let k = 1; k < perSide; k++) specs.push({ off: (s * c.width * k) / (2 * perSide), color: 'white', dash: true, w: 0.15 });
    } else if (c.width >= 6) {
      specs.push({ off: 0, color: 'white', dash: true, w: 0.12 });
    }
    // 主要道路路緣紅線（禁止臨時停車），避開公車停靠區
    if (['primary', 'secondary'].includes(c.kind)) for (const s of [-1, 1]) specs.push({ off: s * (c.width / 2 - 0.25), color: 'red', w: 0.15, red: true });
    // 路緣石（路面兩側的淺色邊）
    if (c.width >= 7) for (const s of [-1, 1]) specs.push({ off: s * (c.width / 2), color: 'curb', w: 0.36, curb: true });
    for (const sp of specs) {
      const line = offsetLine(c.line, sp.off);
      const lcum = cumulative(line);
      const scale = lcum.at(-1) / L; // 偏移後長度不同，里程照比例換算
      let usePieces = sp.curb ? curbPieces : pieces;
      if (sp.red && busBays.length) {
        const extra = [...cuts];
        for (const bay of busBays) {
          const bp = project(bay.c, line, lcum);
          if (bp.d < bay.hv + 1.5) {
            const sMid = bp.s / (scale || 1);
            extra.push([sMid - bay.hu - 0.3, sMid + bay.hu + 0.3]);
          }
        }
        usePieces = subtract(L, extra).filter(([a, b]) => b - a >= 2.5);
      }
      for (const [a, b] of usePieces) {
        if (!sp.dash) {
          out.push({ color: sp.color, width: sp.w, line: sliceLine(line, lcum, a * scale, b * scale) });
          continue;
        }
        // 虛線依整條路的里程：每 10 公尺畫 4 公尺
        for (let s = Math.ceil(a / 10) * 10; s < b; s += 10) {
          const s1 = Math.min(s + 4, b);
          if (s1 - s > 1) out.push({ color: sp.color, width: sp.w, line: sliceLine(line, lcum, s * scale, s1 * scale) });
        }
      }
    }
  });
  return out;
}
