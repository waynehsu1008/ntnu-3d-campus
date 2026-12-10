// 人物外觀：Quaternius「Ultimate Modular Men / Women」正常比例人物（CC0，assets/people/）。
// 每位路人依種子挑一個模型，再微調衣服色相與髮色，讓 34 位路人不會一眼看出重複。

/** 可用的人物模型（檔名對應 assets/people/<id>.glb） */
export const PEOPLE = [
  { id: 'man-casual', label: '休閒男生', gender: 'm' },
  { id: 'man-hoodie', label: '連帽外套男生', gender: 'm' },
  { id: 'man-suit', label: '西裝男性', gender: 'm' },
  { id: 'man-beach', label: '短褲男生', gender: 'm' },
  { id: 'man-punk', label: '龐克男生', gender: 'm' },
  { id: 'woman-dress', label: '洋裝女生', gender: 'f' },
  { id: 'woman-casual', label: '休閒女生', gender: 'f' },
  { id: 'woman-suit', label: '套裝女性', gender: 'f' },
  { id: 'woman-punk', label: '龐克女生', gender: 'f' },
];

/** 玩家固定用連帽外套的男生（像新生） */
export const PLAYER_MODEL = 'man-hoodie';

/** 路人輪流使用的模型順序（學生多、上班族少；相鄰兩位不會同一個模型） */
export const NPC_ORDER = [
  'man-casual', 'woman-casual', 'man-hoodie', 'woman-dress', 'man-beach', 'woman-punk',
  'man-casual', 'woman-casual', 'man-punk', 'woman-suit', 'man-hoodie', 'woman-dress',
  'man-beach', 'woman-casual', 'man-suit', 'woman-punk', 'man-hoodie',
];

/** 台灣學生多半是黑髮、深棕髮 */
const HAIRS = [0x15110f, 0x1d1714, 0x2e221b, 0x3b2a20, 0x4a3326, 0x5a3d2b];

/** 頭髮材質沒有叫 Hair 的模型（洋裝女生的紅髮與紅鞋共用「Red」材質） */
const HAIR_MATERIALS = { 'woman-dress': ['Red'] };

/**
 * 材質名稱 → 用途。glTF 材質名稱來自模型（Skin、Eye、Hair_Blond、Suit…）
 * @returns {'skin'|'face'|'hair'|'cloth'}
 */
export function materialRole(name, model = '') {
  if (HAIR_MATERIALS[model]?.includes(name)) return 'hair';
  const n = String(name ?? '').toLowerCase();
  if (n.startsWith('skin')) return 'skin';
  if (n === 'eye' || n === 'eyes' || n === 'eyebrows' || n === 'earrings') return 'face';
  if (n.startsWith('hair')) return 'hair';
  return 'cloth';
}

/** 種子 → 亂數產生器。先用整數雜湊打散，相鄰的種子也會得到差很多的結果 */
function rng(seed) {
  let h = Math.floor(Math.abs(seed) * 1000) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  let a = (h ^ (h >>> 16)) >>> 0;
  return () => {
    // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * 決定第 index 位路人的外觀：模型照 NPC_ORDER 輪流，髮色與衣服色相由種子決定
 * @returns {{model: string, hair: number, clothHue: number}} clothHue：衣服色相偏移（0～1 圈）
 */
export function personFor(index, seed = index) {
  const r = rng(seed);
  const model = NPC_ORDER[((index % NPC_ORDER.length) + NPC_ORDER.length) % NPC_ORDER.length];
  const hair = HAIRS[Math.floor(r() * HAIRS.length) % HAIRS.length];
  // 有彩度的衣服轉到別的色相；黑白灰本來就不受影響
  const clothHue = 0.08 + r() * 0.84;
  return { model, hair, clothHue };
}

/** 第 index 位路人的性別（'m'／'f'），對話稱呼用，跟模型一致 */
export function genderOf(index, seed = index) {
  const { model } = personFor(index, seed);
  return PEOPLE.find((p) => p.id === model)?.gender ?? 'm';
}

/** 玩家外觀：原色、黑髮 */
export const PLAYER_PERSON = { model: PLAYER_MODEL, hair: 0x1d1714, clothHue: 0 };
