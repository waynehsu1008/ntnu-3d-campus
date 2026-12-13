// 師大夜市（師大路、龍泉街、師大路 39/49/59 巷）分棟店家與立面配置（純函式，不依賴 Three.js）
import { seedOf } from './styles.js';

export const SHIDA_NIGHT_MARKET_BOUNDS = {
  minX: 45,
  maxX: 175,
  minZ: 120,
  maxZ: 265,
};

/** 判斷建築多邊形是否位於師大夜市核心街區 */
export function isNightMarketBuilding(poly) {
  if (!Array.isArray(poly) || poly.length === 0) return false;
  let sx = 0;
  let sz = 0;
  for (const [x, z] of poly) {
    sx += x;
    sz += z;
  }
  const cx = sx / poly.length;
  const cz = sz / poly.length;
  return (
    cx >= SHIDA_NIGHT_MARKET_BOUNDS.minX &&
    cx <= SHIDA_NIGHT_MARKET_BOUNDS.maxX &&
    cz >= SHIDA_NIGHT_MARKET_BOUNDS.minZ &&
    cz <= SHIDA_NIGHT_MARKET_BOUNDS.maxZ
  );
}

/**
 * 依 OSM 建築代號／名稱／街廓位置決定該棟的一樓店面群組與二樓以上公寓立面，
 * 避免整片師大夜市重複同一組「滷味／鹽酥雞／服飾／手搖飲」貼圖。
 */
export const NIGHT_MARKET_LANDMARKS = {
  // 師大路39巷口一帶：燈籠滷味創始總店（角間紅燈籠）
  w592159266: { shopGroup: 0, upperGroup: 0, landmark: 'lanternLuwei', label: '燈籠滷味' },
  w592159264: { shopGroup: 0, upperGroup: 1, landmark: null, label: '屈臣氏／藥妝' },
  // 師大路39巷14號一帶：師園鹽酥雞
  w592159262: { shopGroup: 1, upperGroup: 2, landmark: 'shiyuanChicken', label: '師園鹽酥雞' },
  // 龍泉街與39巷口：許記生煎包
  w592159243: { shopGroup: 2, upperGroup: 1, landmark: 'xujiBun', label: '許記生煎包' },
  // 師大路49巷／59巷間著名店家
  w592159235: { shopGroup: 3, upperGroup: 0, landmark: 'bladeSign', label: '麻辣天后' },
  w1047380684: { shopGroup: 4, upperGroup: 3, landmark: 'bladeSign', label: '師大.COM' },
  w592159163: { shopGroup: 5, upperGroup: 2, landmark: null, label: '基督教迦南會大專團契' },
};

const NON_LANDMARK_SHOP_GROUPS = [1, 2, 3, 4, 6, 7];

/**
 * 回傳每棟師大夜市建築的貼圖與街景細節規格：
 * - `shopGroup`: 對應 `nightMarketShopTextures()` 的索引 (0..7)
 * - `upperGroup`: 對應 `nightMarketUpperFacades()` 的索引 (0..3)
 * - `landmark`: 特殊街景物件 (`'lanternLuwei' | 'shiyuanChicken' | 'xujiBun' | 'bladeSign' | null`)
 * - `hasBladeSign`: 是否在巷弄側掛出台灣夜市經典直立燈箱招牌
 */
export function nightMarketBuildingSpec(building) {
  if (!building || building.campus || !isNightMarketBuilding(building.poly)) return null;
  const preset = NIGHT_MARKET_LANDMARKS[building.id];
  if (preset) {
    return {
      ...preset,
      hasBladeSign: preset.landmark !== null,
    };
  }
  const s = seedOf(building.id ?? 'nm');
  const shopIdx = NON_LANDMARK_SHOP_GROUPS[Math.floor(s * 97) % NON_LANDMARK_SHOP_GROUPS.length];
  const upperIdx = Math.floor(s * 53) % 4;
  // 約 45% 的巷弄建物加掛直立燈箱招牌，營造師大夜市錯落層次
  const hasBladeSign = (building.height ?? 0) >= 7.0 && ((Math.floor(s * 131) % 11) < 5);
  return {
    shopGroup: shopIdx,
    upperGroup: upperIdx,
    landmark: hasBladeSign ? 'bladeSign' : null,
    label: building.name || '師大夜市街屋',
    hasBladeSign,
  };
}
