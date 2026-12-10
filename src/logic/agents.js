// 路上的行人與車輛：沿著折線來回移動。台灣靠右行駛，橫向偏移一律往行進方向的右側。

/** 預先算好每段的累積長度 */
export function buildPath(line) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  }
  return { pts: line, cum, length: cum.at(-1) };
}

/** 折線上距離起點 s 公尺的位置與切線方向 */
export function pointAt(path, s) {
  const { pts, cum, length } = path;
  const d = Math.max(0, Math.min(length, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const seg = cum[i] - cum[i - 1] || 1;
  const t = (d - cum[i - 1]) / seg;
  const a = pts[i - 1];
  const b = pts[i];
  const dx = (b[0] - a[0]) / seg;
  const dz = (b[1] - a[1]) / seg;
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [dx, dz] };
}

/**
 * @param {{path, speed:number, offset?:number, s?:number, dir?:1|-1, restAtEnds?:number}} o
 * offset：往行進方向右側偏移幾公尺（車道、人行道）
 * restAtEnds：走到端點先停幾秒再掉頭（看起來像在等人、看手機），0 是馬上掉頭
 */
export function createAgent({ path, speed, offset = 0, s = 0, dir = 1, restAtEnds = 0 }) {
  return { path, speed, offset, home: offset, s: Math.max(0, Math.min(path.length, s)), dir, paused: false, restAtEnds, rest: 0 };
}

/** 前進 dt 秒；走到端點就掉頭（來回） */
export function stepAgent(agent, dt) {
  if (agent.paused || agent.path.length === 0) return agent;
  if (agent.rest > 0) {
    agent.rest = Math.max(0, agent.rest - dt);
    return agent;
  }
  let s = agent.s + agent.speed * dt * agent.dir;
  let dir = agent.dir;
  const L = agent.path.length;
  // 一次跨過多個端點也能正確反彈
  for (let k = 0; k < 4 && (s < 0 || s > L); k++) {
    if (s > L) {
      s = 2 * L - s;
      dir = -1;
    } else if (s < 0) {
      s = -s;
      dir = 1;
    }
  }
  agent.s = Math.max(0, Math.min(L, s));
  if (dir !== agent.dir && agent.restAtEnds) agent.rest = agent.restAtEnds;
  agent.dir = dir;
  return agent;
}

/** 目前位置（含右側偏移）與面向角度（Three.js 的 rotation.y） */
export function agentPose(agent) {
  const { p, dir } = pointAt(agent.path, agent.s);
  const fx = dir[0] * agent.dir;
  const fz = dir[1] * agent.dir;
  // 行進方向 (fx, fz) 的右側：(-fz, fx)
  const x = p[0] - fz * agent.offset;
  const z = p[1] + fx * agent.offset;
  return { pos: [x, z], heading: Math.atan2(fx, fz), forward: [fx, fz] };
}

/** 玩家是否擋在前方（前方 ahead 公尺、左右 half 公尺內） */
export function blockedBy(agentPos, forward, target, ahead = 6, half = 1.5) {
  const dx = target[0] - agentPos[0];
  const dz = target[1] - agentPos[1];
  const along = dx * forward[0] + dz * forward[1];
  const side = Math.abs(dx * -forward[1] + dz * forward[0]);
  return along > 0 && along < ahead && side < half;
}

/**
 * 路人互相閃避：前方 ahead 公尺內、左右 half 公尺內有人迎面或同向擋路時，往自己右手邊讓開 step 公尺；
 * 沒人擋就慢慢回到原本的位置（home）。回傳想要的 offset，呼叫端再平滑地靠過去。
 * @param {{offset:number, home:number}} agent
 * @param {{pos:[number,number], forward:[number,number]}} pose
 * @param {[number,number][]} others 其他路人的位置
 */
export function avoidOffset(agent, pose, others, { ahead = 3, half = 0.7, step = 0.9, max = 1.6 } = {}) {
  const blocked = others.some((o) => blockedBy(pose.pos, pose.forward, o, ahead, half));
  const home = agent.home ?? 0;
  if (!blocked) return home;
  return Math.max(-max, Math.min(max, agent.offset + step));
}

/**
 * 沿著汽車道兩側的人行道：道路中心線往左右各偏移 路寬/2＋gap，每 step 公尺取一點，
 * 走得到（walkable）的連續段長度超過 minLen 才算一條人行道路線
 * @param {{kind:string, width:number, line:[number,number][]}[]} roads
 * @param {(p:[number,number])=>boolean} walkable
 * @returns {[number,number][][]}
 */
export function sidewalkLines(roads, walkable, { kinds = ['primary', 'secondary', 'tertiary', 'residential'], gap = 1.6, step = 2, minLen = 20 } = {}) {
  const out = [];
  for (const r of roads) {
    if (!kinds.includes(r.kind)) continue;
    for (const side of [1, -1]) {
      let run = [];
      const flush = () => {
        if (run.length >= 2 && (run.length - 1) * step >= minLen) out.push(run);
        run = [];
      };
      const path = buildPath(r.line);
      for (let t = 0; t <= path.length; t += step) {
        const { p, dir } = pointAt(path, t);
        const off = r.width / 2 + gap;
        const q = [p[0] - dir[1] * off * side, p[1] + dir[0] * off * side];
        if (walkable(q)) run.push([Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]);
        else flush();
      }
      flush();
    }
  }
  return out;
}

/**
 * 站著聊天的小團體位置：建築入口往外 dist 公尺（門口前的空地），要走得到；人數 2～3 輪流
 * @param {{pos:[number,number], facing:number}[]} doors 入口（facing：面向建築的方向角）
 * @returns {{p:[number,number], n:number, turn:number}[]}
 */
export function chatSpots(doors, walkable, { dist = 4.5, max = 6 } = {}) {
  const out = [];
  for (const d of doors) {
    if (out.length >= max) break;
    // facing 是面向建築，往外就是反方向；稍微偏到門的一側，不擋門口
    const ox = -Math.sin(d.facing);
    const oz = -Math.cos(d.facing);
    const p = [d.pos[0] + ox * dist - oz * 2.2, d.pos[1] + oz * dist + ox * 2.2];
    const ring = [0, 1, 2, 3].map((k) => [p[0] + Math.sin(k * 1.57) * 0.9, p[1] + Math.cos(k * 1.57) * 0.9]);
    if (!walkable(p) || !ring.every(walkable)) continue;
    out.push({ p: [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10], n: 2 + (out.length % 2), turn: out.length * 0.7 });
  }
  return out;
}

/**
 * 過馬路的行人：在斑馬線一端等，行人號誌綠燈而且剩下的時間夠走完才過；到對面休息幾秒，再等下一次綠燈走回來
 * @param {{a:[number,number], b:[number,number], axis:string, speed?:number}} o axis：橫越的那條路的車流方向
 */
export function createCrosser({ a, b, axis, speed = 1.3 }) {
  return { a, b, axis, speed, len: Math.hypot(b[0] - a[0], b[1] - a[1]), s: 0, state: 'wait', timer: 0 };
}

/**
 * @param {(axis:string)=>number} walkLeft 這條路還要紅燈幾秒（＝行人綠燈剩幾秒）
 * @returns {boolean} 這一步是否走到對面（呼叫端可以更新路徑）
 */
export function stepCrosser(c, dt, walkLeft, rnd = Math.random) {
  if (c.state === 'rest') {
    c.timer -= dt;
    if (c.timer <= 0) c.state = 'wait';
    return false;
  }
  if (c.state === 'wait') {
    if (walkLeft(c.axis) > c.len / c.speed + 1) c.state = 'cross';
    return false;
  }
  c.s += c.speed * dt;
  if (c.s < c.len) return false;
  // 到對面：起訖對調，休息 2～8 秒
  c.s = 0;
  [c.a, c.b] = [c.b, c.a];
  c.state = 'rest';
  c.timer = 2 + rnd() * 6;
  return true;
}

/** 目前位置與面向（等的時候面向對面） */
export function crosserPose(c) {
  const k = c.len ? c.s / c.len : 0;
  const pos = [c.a[0] + (c.b[0] - c.a[0]) * k, c.a[1] + (c.b[1] - c.a[1]) * k];
  return { pos, heading: Math.atan2(c.b[0] - c.a[0], c.b[1] - c.a[1]), moving: c.state === 'cross' };
}

/**
 * 有號誌的斑馬線兩端：中心往道路法向兩側各 路寬/2＋margin
 * @param {{p:[number,number], dir:[number,number], width:number}} crossing
 */
export function crosswalkEnds({ p, dir, width }, margin = 1.0) {
  const n = [-dir[1], dir[0]];
  const h = width / 2 + margin;
  return [[p[0] - n[0] * h, p[1] - n[1] * h], [p[0] + n[0] * h, p[1] + n[1] * h]];
}
