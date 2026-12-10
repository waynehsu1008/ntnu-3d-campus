// 建築高度圖：每個格子記錄最高的建築高度。用來判斷鏡頭和玩家之間有沒有被建築擋住。
import { bbox, pointInPolygon } from './geometry.js';

/**
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}} bounds
 * @param {number} cellSize
 * @param {Array<{poly:[number,number][], height:number}>} items
 */
export function createHeightField(bounds, cellSize, items) {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / cellSize);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / cellSize);
  const heights = new Float32Array(cols * rows);
  for (const { poly, height } of items) {
    const box = bbox(poly);
    const c0 = Math.max(0, Math.floor((box.minX - bounds.minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.floor((box.maxX - bounds.minX) / cellSize));
    const r0 = Math.max(0, Math.floor((box.minZ - bounds.minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.floor((box.maxZ - bounds.minZ) / cellSize));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (heights[i] >= height) continue;
        const p = [bounds.minX + (c + 0.5) * cellSize, bounds.minZ + (r + 0.5) * cellSize];
        if (pointInPolygon(p, poly)) heights[i] = height;
      }
    }
  }
  return { bounds, cellSize, cols, rows, heights };
}

export function heightAt(field, x, z) {
  const c = Math.floor((x - field.bounds.minX) / field.cellSize);
  const r = Math.floor((z - field.bounds.minZ) / field.cellSize);
  if (c < 0 || r < 0 || c >= field.cols || r >= field.rows) return 0;
  return field.heights[r * field.cols + c];
}

/**
 * 從 from 到 to 的直線第一次碰到建築的比例（0～1）；沒被擋住回傳 1。
 * from、to 為 [x, y, z]。
 */
export function firstBlock(field, from, to, step = field.cellSize * 0.5) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.hypot(dx, dy, dz);
  if (len === 0) return 1;
  const n = Math.ceil(len / step);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (from[1] + dy * t < heightAt(field, from[0] + dx * t, from[2] + dz * t)) return (i - 1) / n;
  }
  return 1;
}
