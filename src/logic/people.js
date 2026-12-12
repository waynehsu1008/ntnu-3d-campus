// 人物外觀：Pixiv VRoid Studio 官方 CC0 範例日系動漫人物（assets/people/LICENSE.txt）。
// 每位路人依種子挑一個模型，再微調頭髮與服裝色調，讓 34 位路人各有特色、貼近日本漫畫校園畫風。

/** 可用的人物模型（檔名對應 assets/people/<id>.glb） */
export const PEOPLE = [
  { id: 'anime-boy-hoodie', label: '連帽外套男生', gender: 'm' },
  { id: 'anime-boy-shirt', label: '襯衫外套男生', gender: 'm' },
  { id: 'anime-girl-long', label: '長髮女生', gender: 'f' },
  { id: 'anime-girl-bob', label: '短髮女生', gender: 'f' },
  { id: 'anime-girl-casual', label: '休閒女生', gender: 'f' },
  { id: 'anime-girl-ponytail', label: '馬尾女生', gender: 'f' },
  { id: 'anime-girl-punk', label: '個性短髮女生', gender: 'f' },
];

/** 玩家固定用黑髮連帽外套的日漫男大學生（像新生） */
export const PLAYER_MODEL = 'anime-boy-hoodie';

/** 路人輪流使用的模型順序（男女交替、相鄰兩位不同，7 種模型皆出現） */
export const NPC_ORDER = [
  'anime-boy-shirt', 'anime-girl-long', 'anime-boy-hoodie', 'anime-girl-bob',
  'anime-boy-shirt', 'anime-girl-casual', 'anime-boy-hoodie', 'anime-girl-ponytail',
  'anime-boy-shirt', 'anime-girl-punk', 'anime-boy-hoodie', 'anime-girl-long',
  'anime-boy-shirt', 'anime-girl-bob', 'anime-boy-hoodie', 'anime-girl-casual',
  'anime-girl-ponytail',
];

/** 日漫校園路人髮色乘色（保留原始髮絲高光與漸層，偏自然黑、深棕、茶色、深藍黑） */
const HAIRS = [0xffffff, 0xe8ddd4, 0xd8c2b0, 0xc8a995, 0xb8c4d8, 0xd4b6c4];

/** 路人衣服柔和乘色（保留布料陰影貼圖層次，不會把貼圖染成死色） */
const CLOTH_TINTS = [
  0xffffff, 0xe6f0ff, 0xffe8e4, 0xe4f6ea, 0xfff4d6, 0xeee6ff, 0xdde7f0, 0xf7e6d6,
];

/**
 * 臺師大校園經典帽 T（NTNU Hoodie）配色清單（參考臺師大出版中心經典款式）：
 * - ntnu-crimson：經典師大紅（典範歲月紅），主角預設穿著
 * - ntnu-navy：黑幕丈青藍
 * - ntnu-heather：質感麻灰（師大紅印字）
 * - ntnu-cream：燕麥米白（師大紅印字）
 */
export const NTNU_HOODIES = [
  {
    id: 'ntnu-crimson',
    label: '師大經典酒紅帽T',
    base: '#962233',
    ink: '#f7eedb',
    accent: '#dfb45d',
    outline: '#58101c',
    stringColor: '#f3ece0',
    lift: 'rgba(255,235,235,0.05)',
  },
  {
    id: 'ntnu-navy',
    label: '師大丈青藍帽T',
    base: '#243a5c',
    ink: '#f6eedc',
    accent: '#e0b861',
    outline: '#122038',
    stringColor: '#ece6da',
    lift: 'rgba(225,238,255,0.05)',
  },
  {
    id: 'ntnu-heather',
    label: '師大質感灰帽T',
    base: '#b8bdc4',
    ink: '#861c2c',
    accent: '#4a1820',
    outline: '#e6e8ec',
    stringColor: '#f5f3ef',
    lift: 'rgba(255,255,255,0.02)',
  },
  {
    id: 'ntnu-cream',
    label: '師大燕麥白帽T',
    base: '#efe8da',
    ink: '#8c1d2e',
    accent: '#273c5e',
    outline: '#fbf7ef',
    stringColor: '#e4dac6',
    lift: 'rgba(255,255,255,0.01)',
  },
];

/** 判斷材質名稱是否為帽 T 上衣（VRoid M00_006_01_Tops_01_CLOTH） */
export function isHoodieTopMaterial(name) {
  const n = String(name ?? '').toLowerCase();
  return n.includes('_tops_') && n.includes('_cloth');
}

/** 依角色設定回傳對應的師大帽 T 款式（非帽 T 模型回傳 null） */
export function hoodieStyleFor(person) {
  if (!person || person.model !== 'anime-boy-hoodie') return null;
  if (person.hoodie) {
    const hit = NTNU_HOODIES.find((h) => h.id === person.hoodie);
    if (hit) return hit;
  }
  return NTNU_HOODIES[0];
}

/**
 * 材質名稱 → 用途。相容 VRoid 標準命名（*_SKIN, *_FACE, *_EYE, *_HAIR*, *_CLOTH）與簡稱
 * @returns {'skin'|'face'|'hair'|'cloth'}
 */
export function materialRole(name) {
  const n = String(name ?? '').toLowerCase();
  if (n.includes('_skin') || n.startsWith('skin')) return 'skin';
  if (n.includes('_face') || n.includes('_eye') || n === 'eye' || n === 'eyes' || n === 'eyebrows' || n === 'earrings') return 'face';
  if (n.includes('_hair') || n.startsWith('hair')) return 'hair';
  return 'cloth';
}

/**
 * 漫畫黑色墨線描邊粗細（世界公尺）：0 代表不加描邊（眼白、虹膜、睫毛、眉毛等透明層不可描邊）
 */
export function outlineWidthFor(name) {
  const role = materialRole(name);
  if (role === 'face') return 0;
  const n = String(name ?? '').toLowerCase();
  if (n.includes('face_00_skin')) return 0.002; // 臉頰輪廓細墨線，維持日漫清秀感
  if (role === 'hair') return 0.0036;
  if (role === 'cloth') return 0.0034;
  return 0.0028; // 身體皮膚
}

/** 種子 → 亂數產生器。先用整數雜湊打散，相鄰的種子也會得到差很多的結果 */
function rng(seed) {
  let h = Math.floor(Math.abs(seed) * 1000) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  let a = (h ^ (h >>> 16)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * 決定第 index 位路人的外觀：模型照 NPC_ORDER 輪流，髮色與衣服色調由種子決定
 * @returns {{model: string, hair: number, clothTint: number, clothHue: number}}
 */
export function personFor(index, seed = index) {
  const r = rng(seed);
  const model = NPC_ORDER[((index % NPC_ORDER.length) + NPC_ORDER.length) % NPC_ORDER.length];
  const hair = HAIRS[Math.floor(r() * HAIRS.length) % HAIRS.length];
  const clothTint = CLOTH_TINTS[Math.floor(r() * CLOTH_TINTS.length) % CLOTH_TINTS.length];
  const clothHue = 0.08 + r() * 0.84;
  // 校園中穿帽 T 的路人輪換 4 款經典師大帽 T 配色
  const hoodie = model === 'anime-boy-hoodie' ? NTNU_HOODIES[Math.floor(r() * NTNU_HOODIES.length) % NTNU_HOODIES.length].id : null;
  return { model, hair, clothTint, clothHue, hoodie };
}

/** 第 index 位路人的性別（'m'／'f'），對話稱呼用，跟模型一致 */
export function genderOf(index, seed = index) {
  const { model } = personFor(index, seed);
  return PEOPLE.find((p) => p.id === model)?.gender ?? 'm';
}

/** 玩家外觀：黑髮＋經典師大紅 NTNU 帽 T（典範歲月紅） */
export const PLAYER_PERSON = { model: PLAYER_MODEL, hair: 0xffffff, clothTint: 0xffffff, clothHue: 0, hoodie: 'ntnu-crimson' };
