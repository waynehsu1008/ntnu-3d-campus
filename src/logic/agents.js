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
 * @param {{path, speed:number, offset?:number, s?:number, dir?:1|-1}} o
 * offset：往行進方向右側偏移幾公尺（車道、人行道）
 */
export function createAgent({ path, speed, offset = 0, s = 0, dir = 1 }) {
  return { path, speed, offset, s: Math.max(0, Math.min(path.length, s)), dir, paused: false };
}

/** 前進 dt 秒；走到端點就掉頭（來回） */
export function stepAgent(agent, dt) {
  if (agent.paused || agent.path.length === 0) return agent;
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
