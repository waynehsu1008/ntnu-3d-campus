// 校園步道旁的小物：長椅、垃圾桶、花台。位置是示意（沿校內步道每隔一段放一個，左右交替），不代表實際擺設。純函式。
import { buildPath, pointAt } from './agents.js';

const KINDS = ['bench', 'bin', 'planter', 'bench'];

/**
 * @param {{kind:string, width:number, line:[number,number][]}[]} roads
 * @param {(p:[number,number])=>boolean} free 這個位置可以放（走得到、不在門口、不在斑馬線上）
 * @param {(p:[number,number])=>boolean} inCampus 在校園範圍內
 * @returns {{kind:string, p:[number,number], heading:number}[]} heading：長椅面向步道
 */
export function campusProps(roads, free, inCampus, { spacing = 18, offset = 1.0, kinds = ['footway', 'pedestrian', 'path'] } = {}) {
  const out = [];
  let k = 0;
  for (const r of roads) {
    if (!kinds.includes(r.kind)) continue;
    const path = buildPath(r.line);
    for (let t = spacing / 2; t < path.length - 4; t += spacing) {
      const { p, dir } = pointAt(path, t);
      const side = k % 2 ? 1 : -1;
      const off = r.width / 2 + offset;
      const q = [p[0] - dir[1] * off * side, p[1] + dir[0] * off * side];
      if (!inCampus(q) || !free(q)) continue;
      if (out.some((o) => Math.hypot(o.p[0] - q[0], o.p[1] - q[1]) < 6)) continue;
      // 面向步道中心
      const heading = Math.atan2(p[0] - q[0], p[1] - q[1]);
      out.push({ kind: KINDS[k % KINDS.length], p: [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10], heading });
      k++;
    }
  }
  return out;
}
