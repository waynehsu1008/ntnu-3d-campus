// 不會動的物件（停放的機車、腳踏車架…）依材質合併成少數幾個網格，減少繪製次數
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 把 group 裡的網格（含子孫）依材質合併，回傳新的群組。
 * keep(o) 為 true 的網格不合併、留在原處（例如會變色的紅綠燈）；合併掉的網格會從原本的群組移除
 */
export function mergeStatic(group, { castShadow = false, keep = null } = {}) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  const used = [];
  group.traverse((o) => {
    if (!o.isMesh || keep?.(o)) return;
    used.push(o);
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    geo.applyMatrix4(o.matrixWorld);
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(geo);
  });
  if (keep) for (const o of used) o.removeFromParent();
  const out = new THREE.Group();
  for (const [mat, geos] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    out.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  return out;
}
