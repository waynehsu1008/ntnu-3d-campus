// 角色外觀：把 KayKit Prototype Pete 的頂點依骨頭與高度分成身體部位，再依種子挑配色與配件。
// 模型座標（未縮放）：腳底 y=0、頭頂約 y=1.9；頭部骨頭涵蓋 y 0.7～1.9，身體骨頭涵蓋 y 0～0.73，臉朝 +z。

/** 頂點屬於哪個部位 */
export function partOf(joint, y, z) {
  if (joint === 'Head') {
    if (y > 1.45) return 'hair'; // 頭頂
    if (y > 1.22 && z < 0.3) return 'hair'; // 後腦與上方
    return 'skin';
  }
  if (joint === 'armLeft' || joint === 'armRight' || joint === 'handSlotLeft' || joint === 'handSlotRight') {
    return y < 0.3 ? 'hand' : 'sleeve';
  }
  // Body：上衣、褲子、鞋子
  if (y > 0.34) return 'shirt';
  if (y > 0.07) return 'pants';
  return 'shoes';
}

const SKINS = [0xf6d2b4, 0xeec19a, 0xd9a47c, 0xc68a62, 0xf9dcc4];
const HAIRS = [0x1d1714, 0x2e221b, 0x4a3326, 0x6b4a2e, 0x8a6d4e, 0x111111, 0x7a3b2e];
const SHIRTS = [0xf4f4f2, 0x2f5fa3, 0xc0392b, 0x2f8f5b, 0xe8b923, 0x8e44ad, 0x1f2328, 0xe0a0b0, 0x6d8798, 0xe8792b, 0x9fc3d6];
const PANTS = [0x2f3540, 0x1d1f24, 0x3c4f6e, 0x5b6b8a, 0x7a6a58, 0xd9d0c4, 0x4a4a4a];
const SHOES = [0xf4f4f2, 0x1d1f24, 0x8a6d4e, 0xc0392b, 0x2f6db5];
const ACCENTS = [0xc0392b, 0x1f2328, 0x2f6db5, 0xe8b923, 0x2f8f5b, 0xf4f4f2];

function rng(seed) {
  let s = (Math.floor(Math.abs(seed) * 1000) ^ 0x9e3779b9) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 2 ** 32;
  };
}

/**
 * 依種子產生一套外觀：顏色＋配件
 * @returns {{skin,hair,shirt,sleeve,hand,pants,shoes, cap:number|null, glasses:boolean, bag:number|null, bun:boolean}}
 */
export function lookFor(seed) {
  const r = rng(seed);
  const pick = (arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const skin = pick(SKINS);
  const shirt = pick(SHIRTS);
  // 有一半的人穿外套：袖子跟上衣不同色
  const jacket = r() < 0.35 ? pick(SHIRTS) : shirt;
  let pants = pick(PANTS);
  if (pants === shirt) pants = PANTS[0];
  return {
    skin,
    hand: skin,
    hair: pick(HAIRS),
    shirt,
    sleeve: jacket,
    pants,
    shoes: pick(SHOES),
    cap: r() < 0.25 ? pick(ACCENTS) : null,
    glasses: r() < 0.3,
    bag: r() < 0.5 ? pick(ACCENTS) : null,
    bun: r() < 0.25,
  };
}

/** 玩家固定造型：深藍連帽外套、白上衣、牛仔褲、紅色背包 */
export const PLAYER_LOOK = {
  skin: 0xf6d2b4, hand: 0xf6d2b4, hair: 0x1d1714, shirt: 0xf4f4f2, sleeve: 0x2f3f66,
  pants: 0x3c4f6e, shoes: 0xf4f4f2, cap: null, glasses: false, bag: 0xb5543c, bun: false,
};
