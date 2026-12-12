// 全場景日系漫畫／動畫賽璐珞（Cel-Shading）畫風的純規則模組（不依賴 Three.js）。
// 與主角（character.js）共用色階與深暖墨線配色，讓建築、樹景、車輛、道具與室內統一成日漫彩頁畫風。

/** 統一的日漫調色盤 */
export const ANIME_PALETTE = {
  /** 深暖咖啡黑墨線（與主角描邊一致，比純黑更有日本彩漫溫潤感） */
  ink: 0x281e24,
  /** 建築與物件遠景融合用墨線透明度 */
  edgeOpacity: 0.62,
  /** 室內物件墨線透明度（較柔和不搶眼） */
  indoorEdgeOpacity: 0.45,
  /** 樹木葉叢日漫清透色票（明快嫩綠、翠綠、青綠） */
  foliageGreens: [0x5ea646, 0x70b84f, 0x4b9444, 0x7cc45b, 0x62ab48, 0x529b50],
};

/** 賽璐珞色階表（0～255，NearestFilter 分階色帶，背光面維持清透不死黑） */
const RAMPS = {
  character: [165, 206, 240, 255],
  world: [152, 204, 242, 255],
  foliage: [140, 198, 244, 255],
};

/**
 * 取得指定類別的賽璐珞階梯色帶（由暗到亮，保證單調遞增且落在 0..255）
 * @param {'character'|'world'|'foliage'} kind
 * @returns {number[]}
 */
export function toonRampLevels(kind = 'world') {
  return [...(RAMPS[kind] ?? RAMPS.world)];
}

/**
 * 判斷單一材質是否應轉換為日漫賽璐珞 Toon 材質。
 * 保留純發光動態材質（紅綠燈燈泡、車頭尾燈、路燈燈泡）與已轉換材質不重覆替換。
 * @param {{
 *   type?: string,
 *   isToon?: boolean,
 *   transparent?: boolean,
 *   opacity?: number,
 *   hasEmissiveColor?: boolean,
 *   hasEmissiveMap?: boolean,
 *   skip?: boolean,
 * }} info
 */
export function shouldConvertToToon(info = {}) {
  if (info.skip || info.isToon) return false;
  if (info.type !== 'MeshLambertMaterial' && info.type !== 'MeshStandardMaterial') return false;
  // 半透明玻璃（如地下道玻璃護欄、雨遮）或純發光小燈（紅綠燈／車燈）保留原材質
  if (info.transparent && (info.opacity ?? 1) < 0.85) return false;
  if (info.hasEmissiveColor && !info.hasEmissiveMap) return false;
  return true;
}

/**
 * 決定一個網格在日漫場景中應套用哪種漫畫墨線策略。
 * - 'edges'：建築、校門、車輛、柱子、家具等立體硬邊幾何 → EdgesGeometry 銳利線條（不破角、效能佳）
 * - 'none'：地面大平板、馬路標線、SkinnedMesh、透明玻璃、極小或已描邊物件 → 不加硬邊線
 * @param {{
 *   isSkinned?: boolean,
 *   isInstanced?: boolean,
 *   isFlat?: boolean,
 *   transparent?: boolean,
 *   opacity?: number,
 *   height?: number,
 *   footprint?: number,
 *   vertexCount?: number,
 *   alreadyInked?: boolean,
 *   skipInk?: boolean,
 * }} info
 * @returns {{ mode: 'edges'|'none', thresholdAngle: number }}
 */
export function inkPolicyForMesh(info = {}) {
  if (
    info.skipInk ||
    info.alreadyInked ||
    info.isSkinned ||
    info.isInstanced ||
    info.isFlat ||
    (info.transparent && (info.opacity ?? 1) < 0.85)
  ) {
    return { mode: 'none', thresholdAngle: 0 };
  }
  const h = info.height ?? 0;
  const fp = info.footprint ?? 0;
  // 高度幾乎為 0 的貼地幾何（地面、草皮、斑馬線、路面標線）不描墨線
  if (h < 0.14) return { mode: 'none', thresholdAngle: 0 };
  // 超大面積且極矮的平鋪底板不描墨線
  if (fp > 600 && h < 0.6) return { mode: 'none', thresholdAngle: 0 };
  // 建築（高大）用 28° 避免細碎斜三角面雜線；中小型物件（車輛、校門、家具）用 24° 保留俐落輪廓
  const thresholdAngle = h >= 4 ? 28 : 24;
  return { mode: 'edges', thresholdAngle };
}

/** 兩色線性混合（回傳 0xRRGGBB 整數） */
function mixHex(a, b, t) {
  const f = Math.max(0, Math.min(1, t));
  const c = (shift) => Math.round(((a >> shift) & 255) * (1 - f) + ((b >> shift) & 255) * f);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/**
 * 計算日漫動畫風格的天空霧色、日光色、環境頂光／底光色與曝光度。
 * 白天呈現清澈晴空藍＋溫暖日光＋淡紫藍柔和背光；黃昏暖橘粉；夜晚清透深靛藍。
 * @param {number} day 0（深藍夜）.. 1（晴朗白天）
 * @param {'night'|'dawn'|'day'|'dusk'} phase
 */
export function animeAtmosphere(day, phase = 'day') {
  const d = Math.max(0, Math.min(1, day));
  const golden = phase === 'dusk' || phase === 'dawn';
  const fogDay = golden ? 0xf6cdb2 : 0xc5e1f8;
  const fog = mixHex(0x131d38, fogDay, d);
  const sunColor = mixHex(0x9ab4ff, golden ? 0xffb37a : 0xfff7e6, d);
  const hemiSky = mixHex(0x526498, golden ? 0xffe4cf : 0xf2f8ff, d);
  // 背光底色帶微微冷紫藍／暖灰，是日本動畫彩頁「陰影清透帶藍紫」的關鍵
  const hemiGround = mixHex(0x283254, golden ? 0xb88b86 : 0xa9b6cf, d);
  const exposure = 0.92 + d * 0.2;
  return { fog, sunColor, hemiSky, hemiGround, exposure };
}
