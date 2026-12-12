// 全場景日系漫畫／動畫賽璐珞（Cel-Shading）渲染與漫畫墨線工具（與 character.js 共用）。
import * as THREE from 'three';
import {
  ANIME_PALETTE,
  toonRampLevels,
  shouldConvertToToon,
  inkPolicyForMesh,
} from '../logic/animeStyle.js';

const gradientCache = new Map();
const edgesCache = new WeakMap();
const hullMatCache = new Map();
const lineMatCache = new Map();

/** 共用的賽璐珞分階色帶紋理（character / world / foliage） */
export function getToonGradient(kind = 'world') {
  if (gradientCache.has(kind)) return gradientCache.get(kind);
  const levels = toonRampLevels(kind);
  const data = new Uint8Array(levels.length * 4);
  levels.forEach((v, i) => {
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  gradientCache.set(kind, tex);
  return tex;
}

/** 取得快取的漫畫邊線材質（支援遠景霧氣融合，遠處不糊黑） */
function getInkLineMaterial(opacity) {
  const key = opacity.toFixed(2);
  if (lineMatCache.has(key)) return lineMatCache.get(key);
  const mat = new THREE.LineBasicMaterial({
    color: ANIME_PALETTE.ink,
    transparent: opacity < 1,
    opacity,
    depthWrite: false,
    fog: true,
  });
  lineMatCache.set(key, mat);
  return mat;
}

/** 取得快取的背面法線外推描邊材質（適合圓潤樹冠、灌木等曲面物件） */
export function getAnimeHullMaterial(width = 0.045) {
  const key = width.toFixed(4);
  if (hullMatCache.has(key)) return hullMatCache.get(key);
  const mat = new THREE.MeshBasicMaterial({
    color: ANIME_PALETTE.ink,
    side: THREE.BackSide,
    fog: true,
  });
  mat.customProgramCacheKey = () => `anime-world-hull-${key}`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed += normalize( normal ) * ${width.toFixed(5)};`,
    );
  };
  hullMatCache.set(key, mat);
  return mat;
}

/** 為 InstancedMesh（例如樹冠、樹幹）建立共享 instanceMatrix 的日漫背面描邊 */
export function attachInstancedOutline(srcMesh, width = 0.045) {
  const outline = new THREE.InstancedMesh(srcMesh.geometry, getAnimeHullMaterial(width), srcMesh.count);
  // 直接共用同一份矩陣緩衝，主體 hideNear 縮放隱藏時描邊自動同步隱藏
  outline.instanceMatrix = srcMesh.instanceMatrix;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.frustumCulled = srcMesh.frustumCulled;
  outline.raycast = () => {};
  outline.userData.animeInk = true;
  outline.userData.animeSkip = true;
  return outline;
}

/** 取得快取的 EdgesGeometry（同幾何重複使用不重算） */
function getCachedEdges(geo, thresholdAngle) {
  let byAngle = edgesCache.get(geo);
  if (!byAngle) {
    byAngle = new Map();
    edgesCache.set(geo, byAngle);
  }
  if (!byAngle.has(thresholdAngle)) {
    byAngle.set(thresholdAngle, new THREE.EdgesGeometry(geo, thresholdAngle));
  }
  return byAngle.get(thresholdAngle);
}

/** 將單一 Lambert / Standard 材質轉為日漫賽璐珞 MeshToonMaterial（保留所有貼圖與夜間發光） */
export function convertMaterialToAnimeToon(srcMat, { kind = 'world', matMap = new Map() } = {}) {
  if (!srcMat) return srcMat;
  if (matMap.has(srcMat)) return matMap.get(srcMat);

  const hasEmissiveColor = Boolean(srcMat.emissive && srcMat.emissive.getHex() > 0);
  const hasEmissiveMap = Boolean(srcMat.emissiveMap);
  const ok = shouldConvertToToon({
    type: srcMat.type,
    isToon: srcMat.isMeshToonMaterial,
    transparent: srcMat.transparent,
    opacity: srcMat.opacity,
    hasEmissiveColor,
    hasEmissiveMap,
    skip: Boolean(srcMat.userData?.animeSkip),
  });
  if (!ok) return srcMat;

  const toon = new THREE.MeshToonMaterial({
    name: srcMat.name,
    color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
    map: srcMat.map ?? null,
    gradientMap: getToonGradient(kind),
    vertexColors: Boolean(srcMat.vertexColors),
    transparent: Boolean(srcMat.transparent),
    opacity: srcMat.opacity ?? 1,
    alphaTest: srcMat.alphaTest ?? 0,
    side: srcMat.side ?? THREE.FrontSide,
    depthWrite: srcMat.depthWrite ?? true,
    polygonOffset: Boolean(srcMat.polygonOffset),
    polygonOffsetFactor: srcMat.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: srcMat.polygonOffsetUnits ?? 0,
    fog: srcMat.fog ?? true,
  });

  if (hasEmissiveMap) {
    toon.emissive = srcMat.emissive ? srcMat.emissive.clone() : new THREE.Color(0xffffff);
    toon.emissiveMap = srcMat.emissiveMap;
    toon.emissiveIntensity = srcMat.emissiveIntensity ?? 0;
  } else {
    // 淡淡冷暖底光：背光面呈現日漫彩頁清透色塊、不發黑
    toon.emissive = new THREE.Color(0x181728);
    toon.emissiveIntensity = 0.08;
  }

  matMap.set(srcMat, toon);
  return toon;
}

/** 計算幾何體未縮放包圍盒高度與底面積（快取於 geometry.boundingBox） */
function measureGeometry(geo, scale) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return { height: 0, footprint: 0 };
  const sx = Math.abs(scale?.x ?? 1);
  const sy = Math.abs(scale?.y ?? 1);
  const sz = Math.abs(scale?.z ?? 1);
  const dx = (bb.max.x - bb.min.x) * sx;
  const dy = (bb.max.y - bb.min.y) * sy;
  const dz = (bb.max.z - bb.min.z) * sz;
  return { height: dy, footprint: dx * dz };
}

/**
 * 將整個場景（或室內群組）批次套用日系漫畫賽璐珞畫風與建築／物件墨線輪廓。
 * - 自動跳過標記 `userData.animeSkip` 的子樹（例如主角、NPC、已描邊的樹冠）。
 * - 回傳 `matMap`（舊材質 → 新 Toon 材質），供呼叫端同步更新 `nightMats`、`place.wallMat` 等動態引用。
 * @param {THREE.Object3D} root
 * @param {{ indoor?: boolean, allowInk?: boolean }} opts
 */
export function stylizeAnimeScene(root, { indoor = false, allowInk = true } = {}) {
  const matMap = new Map();
  const lineMat = getInkLineMaterial(indoor ? ANIME_PALETTE.indoorEdgeOpacity : ANIME_PALETTE.edgeOpacity);
  const targets = [];

  // 自訂走訪：遇到 userData.animeSkip 時跳過整個子樹（不碰日漫角色與天空球）
  const visit = (obj) => {
    if (!obj || obj.userData?.animeSkip || obj.userData?.animeInk) return;
    if (obj.isMesh && !obj.isSkinnedMesh) targets.push(obj);
    for (const child of obj.children) visit(child);
  };
  visit(root);

  for (const mesh of targets) {
    const kind = mesh.userData?.animeKind ?? 'world';
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => convertMaterialToAnimeToon(m, { kind, matMap }));
    } else if (mesh.material) {
      mesh.material = convertMaterialToAnimeToon(mesh.material, { kind, matMap });
    }

    if (!allowInk || !mesh.geometry) continue;
    const primaryMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const { height, footprint } = measureGeometry(mesh.geometry, mesh.scale);
    const policy = inkPolicyForMesh({
      isSkinned: mesh.isSkinnedMesh,
      isInstanced: mesh.isInstancedMesh,
      isFlat: Boolean(mesh.userData?.animeFlat),
      transparent: Boolean(primaryMat?.transparent),
      opacity: primaryMat?.opacity ?? 1,
      height,
      footprint,
      alreadyInked: Boolean(mesh.userData?.animeInked),
      skipInk: Boolean(mesh.userData?.animeNoInk),
    });

    if (policy.mode === 'edges') {
      const edgeGeo = getCachedEdges(mesh.geometry, policy.thresholdAngle);
      if (edgeGeo.attributes.position?.count > 0) {
        const lines = new THREE.LineSegments(edgeGeo, lineMat);
        lines.raycast = () => {}; // 不干擾滑鼠點擊建築與地面
        lines.userData.animeInk = true;
        lines.userData.animeSkip = true;
        mesh.add(lines);
        mesh.userData.animeInked = true;
      }
    }
  }

  return { matMap };
}
