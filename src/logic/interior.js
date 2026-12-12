// 室內配置產生器（純資料）。依建築類型產生「示意」室內：家具位置、可走範圍、出口。
// 室內並非各建築的實際配置，畫面上會標示「示意」。
// 座標：房間中心為原點，x 向右、z 向後（出口在 +z 那面牆），單位公尺。

/** 建築代號或分類 → 室內類型 */
const BY_ID = {
  H104: 'clinic', H111: 'pool', H112: 'gym', H113: 'auditorium',
  H114: 'music', H130: 'music', H126: 'gallery', H206: 'gallery', H202: 'library',
  H127: 'dorm', H128: 'dorm', H101: 'office',
};
const BY_CATEGORY = { 教學: 'classroom', 圖書: 'library', 運動: 'gym', 行政: 'office', 宿舍: 'dorm', 藝文: 'gallery', 生活: 'office' };

export const INTERIOR_TITLES = {
  restaurant: '餐廳',
  classroom: '一般教室', library: '圖書館閱覽區', gym: '室內球場', office: '行政服務櫃台',
  dorm: '宿舍房間', gallery: '展覽室', clinic: '保健室', auditorium: '禮堂', music: '音樂教室', pool: '室內游泳池',
};

export function interiorTypeFor(place) {
  return BY_ID[place.id] ?? BY_CATEGORY[place.category] ?? 'classroom';
}

/**
 * @returns {{type, title, width, depth, height, floor, items, spawn:[number,number], exit:[number,number]}}
 * items: {kind, x, z, w, d, h, y?, solid}，x/z 為中心，w 沿 x、d 沿 z
 */
export function buildInterior(type, opts = {}) {
  const { variant = 'rows', era = 'modern', seed = 0.5 } = opts;
  const make = LAYOUTS[type] ?? LAYOUTS.classroom;
  const room = make({ variant, era, seed });
  addDecor(room, { era, seed, type });
  const exit = [0, room.depth / 2 - 0.6];
  const title = opts.title ?? (type === 'classroom' ? VARIANT_TITLES[variant] ?? INTERIOR_TITLES.classroom : INTERIOR_TITLES[type] ?? '室內');
  return { type, variant, era, title: era === 'historic' ? `${title}・古蹟` : title, spawn: [0, room.depth / 2 - 2.2], exit, wallHue: seed, ...room };
}

export const CLASSROOM_VARIANTS = ['rows', 'groups', 'ushape', 'tiered', 'computer', 'lab', 'studio'];
const VARIANT_TITLES = {
  rows: '一般教室', groups: '分組討論教室', ushape: '研討室', tiered: '階梯演講廳', computer: '電腦教室', lab: '實驗工廠', studio: '美術工作室',
};

// 固定種子的亂數
function rand(seed) {
  let s = Math.floor(seed * 2 ** 31) || 1;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** 牆上與角落的小東西：佈告欄、時鐘、冷氣或吊扇、垃圾桶、置物櫃、盆栽 */
function addDecor(room, { era, seed, type }) {
  const r = rand(seed + 0.123);
  const W = room.width, D = room.depth, items = room.items;
  const backZ = D / 2 - 0.06;
  // 後牆（出口那面）佈告欄，避開門口
  items.push({ kind: 'bulletin', x: -W / 2 + 2.2, z: backZ, w: 2.4, d: 0.05, h: 1.2, y: 1.2, solid: false, seed: r() });
  // 時鐘掛在前牆上方
  items.push({ kind: 'clock', x: W / 2 - 1.5, z: -D / 2 + 0.06, w: 0.5, d: 0.05, h: 0.5, y: room.height - 0.8, solid: false });
  if (era === 'historic') {
    for (let x = -W / 2 + 3; x < W / 2 - 2; x += 5) items.push({ kind: 'fan', x, z: 0, w: 1.4, d: 1.4, h: 0.4, y: room.height - 0.5, solid: false });
  } else {
    items.push({ kind: 'ac', x: W / 2 - 0.2, z: -D / 4, w: 0.25, d: 1.0, h: 0.35, y: room.height - 0.7, solid: false });
  }
  if (!['pool', 'gym', 'auditorium'].includes(type)) {
    items.push({ kind: 'bin', x: W / 2 - 0.5, z: D / 2 - 0.5, w: 0.35, d: 0.35, h: 0.6, solid: true });
    if (r() > 0.3) items.push({ kind: 'plant', x: -W / 2 + 0.5, z: D / 2 - 0.6, w: 0.6, d: 0.6, h: 1.4, solid: true });
  }
  if (type === 'classroom' && era !== 'historic' && room.items.every((it) => !(it.x > W / 2 - 1.2 && Math.abs(it.z) < 2))) {
    for (let i = 0; i < 4; i++) items.push({ kind: 'locker', x: W / 2 - 0.3, z: -1.5 + i * 0.75, w: 0.5, d: 0.7, h: 1.8, solid: true });
  }
}

const box = (kind, x, z, w, d, h, extra = {}) => ({ kind, x, z, w, d, h, solid: true, ...extra });
const deco = (kind, x, z, w, d, h, extra = {}) => ({ kind, x, z, w, d, h, solid: false, ...extra });

const LAYOUTS = {
  classroom({ variant, era }) {
    const historic = era === 'historic';
    let width = 12, depth = 14;
    if (variant === 'tiered') { width = 16; depth = 16; }
    if (variant === 'lab') { width = 16; depth = 14; }
    const items = [];
    const front = -depth / 2;
    const board = historic ? 'blackboard' : 'whiteboard';
    if (variant !== 'lab') items.push(deco(board, 0, front + 0.06, 6, 0.1, 1.3, { y: 1.1 }));
    if (!historic && variant !== 'lab') items.push(deco('screen', -width / 2 + 2.2, front + 0.1, 2.4, 0.05, 1.6, { y: 1.3 }));
    if (!['lab', 'studio'].includes(variant)) {
      items.push(box('podium', 0, front + 1.6, 1.4, 0.7, 1.1));
      items.push(box('teacherDesk', 3.2, front + 1.6, 1.8, 0.8, 0.78));
    }
    if (variant === 'rows') {
      for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
        const x = -4.5 + c * 1.8, z = -2.6 + r * 1.7;
        items.push(box(historic ? 'oldDesk' : 'desk', x, z, 1.1, 0.6, 0.75));
        items.push(deco('chair', x, z + 0.55, 0.45, 0.45, 0.85));
      }
    } else if (variant === 'groups') {
      for (const [x, z] of [[-3.2, -2], [0, -2], [3.2, -2], [-3.2, 1.6], [3.2, 1.6]]) {
        items.push(box('roundTable', x, z, 1.5, 1.5, 0.75));
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          items.push(deco('chair', x + Math.cos(a) * 1.05, z + Math.sin(a) * 1.05, 0.45, 0.45, 0.85, { rot: -a + Math.PI / 2 }));
        }
      }
    } else if (variant === 'ushape') {
      items.push(box('desk', -3.6, -0.5, 0.7, 5.6, 0.75));
      items.push(box('desk', 3.6, -0.5, 0.7, 5.6, 0.75));
      items.push(box('desk', 0, 2.4, 6.6, 0.7, 0.75));
      for (let i = 0; i < 6; i++) {
        items.push(deco('chair', -4.3, -2.8 + i * 0.95, 0.45, 0.45, 0.85, { rot: -Math.PI / 2 }));
        items.push(deco('chair', 4.3, -2.8 + i * 0.95, 0.45, 0.45, 0.85, { rot: Math.PI / 2 }));
      }
      for (let i = 0; i < 6; i++) items.push(deco('chair', -2.6 + i * 1.05, 3.1, 0.45, 0.45, 0.85));
    } else if (variant === 'tiered') {
      // 階梯：越後面越高，右側留走道
      for (let r = 0; r < 5; r++) {
        const z = -3.4 + r * 1.5, y = r * 0.3;
        items.push(box('tier', -1.2, z, 11.6, 1.5, y + 0.02));
        items.push(deco('longDesk', -1.2, z - 0.3, 11, 0.45, 0.75, { y }));
        for (let c = 0; c < 10; c++) items.push(deco('chair', -6.2 + c * 1.1, z + 0.3, 0.45, 0.45, 0.85, { y }));
      }
    } else if (variant === 'computer') {
      for (let r = 0; r < 4; r++) for (const x of [-3.3, 3.3]) {
        const z = -2.6 + r * 2;
        items.push(box('pcDesk', x, z, 4, 0.7, 0.75));
        for (let c = 0; c < 3; c++) items.push(deco('chair', x - 1.3 + c * 1.3, z + 0.6, 0.45, 0.45, 0.85));
      }
    } else if (variant === 'lab') {
      for (const [x, z] of [[-4, -3], [4, -3], [-4, 1.5], [4, 1.5]]) items.push(box('workbench', x, z, 3.6, 1.4, 0.9));
      items.push(box('machine', -6, -5.8, 2.6, 1.6, 1.8));
      items.push(box('machine', 6, -5.8, 2.6, 1.6, 1.8));
      items.push(box('toolWall', 0, front + 0.3, 5, 0.4, 2.2));
    } else if (variant === 'studio') {
      items.push(box('readingTable', 0, -1.2, 4, 1.6, 0.8));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        items.push(deco('easel', Math.cos(a) * 3.8, -1.2 + Math.sin(a) * 3.2, 0.7, 0.6, 1.7, { rot: -a - Math.PI / 2 }));
      }
      items.push(box('pedestal', 0, front + 1.4, 0.8, 0.8, 1.0));
    }
    const floor = historic ? 'wood' : variant === 'lab' ? 'concrete' : variant === 'computer' ? 'carpet' : 'tile';
    return { width, depth, height: historic ? 4.2 : 3.4, floor, items, windows: 'left' };
  },
  library() {
    const width = 18, depth = 18, items = [];
    for (let r = 0; r < 4; r++) items.push(box('bookshelf', -4.5, -6 + r * 2.6, 6, 0.6, 2.2));
    for (let i = 0; i < 4; i++) items.push(box('bookshelf', -width / 2 + 0.35, -6 + i * 3, 0.6, 2.6, 2.4, { rot: 0 }));
    for (let r = 0; r < 3; r++) {
      items.push(box('readingTable', 4.5, -5 + r * 4, 3, 1.4, 0.75));
      for (const dx of [-1, 0, 1]) {
        items.push(deco('chair', 4.5 + dx, -5 + r * 4 - 1, 0.45, 0.45, 0.85));
        items.push(deco('chair', 4.5 + dx, -5 + r * 4 + 1, 0.45, 0.45, 0.85, { rot: Math.PI }));
      }
    }
    items.push(box('counter', 4, depth / 2 - 3.5, 4, 0.8, 1.05));
    items.push(deco('sign', 4, depth / 2 - 3.5, 1.6, 0.05, 0.4, { y: 1.4, text: '借還書' }));
    return { width, depth, height: 4, floor: 'carpet', items, windows: 'both' };
  },
  gym() {
    const width = 28, depth = 22, items = [];
    items.push(deco('court', 0, -1, 24, 14, 0.01));
    items.push(box('hoop', 0, -9.3, 1.8, 0.4, 3.9));
    items.push(box('hoop', 0, 7.3, 1.8, 0.4, 3.9));
    // 看台：三階，越後面越高
    for (let i = 0; i < 3; i++) items.push(box('bleacher', -11.6 - i * 0.8, -1, 0.8, 12, 0.5 * (i + 1)));
    return { width, depth, height: 9, floor: 'court', items, windows: 'high' };
  },
  office() {
    const width = 14, depth = 10, items = [];
    items.push(box('counter', 0, -1.2, 9, 0.8, 1.05));
    for (const x of [-3, 0, 3]) items.push(deco('sign', x, -1.2, 1.4, 0.05, 0.35, { y: 1.35, text: '服務窗口' }));
    for (const x of [-3.5, -1, 1.5, 4]) items.push(box('desk', x, -3.4, 1.4, 0.7, 0.75));
    for (let i = 0; i < 6; i++) items.push(deco('chair', -4 + i * 1.6, 2.2, 0.5, 0.5, 0.85, { rot: Math.PI }));
    items.push(box('plant', -6.2, 3.8, 0.6, 0.6, 1.4));
    items.push(box('plant', 6.2, 3.8, 0.6, 0.6, 1.4));
    return { width, depth, height: 3.4, floor: 'tile', items, windows: 'left' };
  },
  dorm() {
    const width = 6, depth = 7, items = [];
    items.push(box('bunk', -2.1, -1.9, 1.0, 2.1, 1.8));
    items.push(box('bunk', 2.1, -1.9, 1.0, 2.1, 1.8));
    items.push(box('desk', -2.2, 1.3, 0.8, 1.2, 0.75));
    items.push(box('desk', 2.2, 1.3, 0.8, 1.2, 0.75));
    items.push(box('wardrobe', 0, -3.1, 1.6, 0.6, 2.0));
    return { width, depth, height: 3, floor: 'wood', items, windows: 'back' };
  },
  gallery() {
    const width = 16, depth = 14, items = [];
    for (const [x, z] of [[-3, -2], [3, -2], [0, 1.5]]) items.push(box('pedestal', x, z, 1, 1, 1.1));
    for (let i = 0; i < 4; i++) items.push(deco('frame', -6 + i * 4, -depth / 2 + 0.08, 2.4, 0.06, 1.6, { y: 1.3, hue: i }));
    for (let i = 0; i < 3; i++) items.push(deco('frame', -width / 2 + 0.08, -4 + i * 3.5, 0.06, 2.2, 1.4, { y: 1.3, hue: i + 4 }));
    items.push(box('bench', 0, 4, 2.4, 0.6, 0.45));
    return { width, depth, height: 4.5, floor: 'concrete', items, windows: 'none' };
  },
  clinic() {
    const width = 10, depth = 9, items = [];
    for (const x of [-3, 0]) {
      items.push(box('bed', x, -2.6, 1.0, 2.0, 0.65));
      items.push(deco('curtain', x + 0.8, -2.6, 0.05, 2.2, 2.0));
    }
    items.push(box('desk', 3, -1, 1.6, 0.8, 0.75));
    items.push(box('cabinet', 4.6, -3.9, 0.6, 1.2, 1.9));
    for (let i = 0; i < 3; i++) items.push(deco('chair', -2 + i * 1.2, 2.4, 0.5, 0.5, 0.85, { rot: Math.PI }));
    return { width, depth, height: 3.2, floor: 'tile', items, windows: 'left' };
  },
  auditorium() {
    const width = 22, depth = 24, items = [];
    items.push(box('stage', 0, -depth / 2 + 3, 16, 5, 1.0));
    items.push(deco('curtainBack', 0, -depth / 2 + 0.2, 16, 0.2, 5, { y: 1 }));
    for (let r = 0; r < 7; r++) {
      for (const side of [-1, 1]) items.push(box('seatRow', side * 5, -3 + r * 1.6, 7, 0.6, 0.9));
    }
    return { width, depth, height: 8, floor: 'wood', items, windows: 'none' };
  },
  music() {
    const width = 12, depth = 12, items = [];
    items.push(box('piano', -3, -3.8, 2.2, 1.4, 1.0));
    items.push(deco('blackboard', 2, -depth / 2 + 0.06, 5, 0.1, 1.2, { y: 1.1, staff: true }));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) items.push(deco('chair', -3.2 + c * 1.6, -0.6 + r * 1.6, 0.45, 0.45, 0.85));
    for (let c = 0; c < 5; c++) items.push(deco('musicStand', -3.2 + c * 1.6, -1.2, 0.4, 0.2, 1.2));
    return { width, depth, height: 3.6, floor: 'wood', items, windows: 'left' };
  },
  restaurant({ variant }) {
    const width = 16, depth = 14, items = [];
    const food = variant === 'foodcourt';
    // 點餐櫃台、菜單看板、飲料櫃
    items.push(box('counter', food ? -3 : 0, -depth / 2 + 1.6, food ? 8 : 7, 0.8, 1.05));
    items.push(deco('menuBoard', food ? -3 : 0, -depth / 2 + 0.08, food ? 7 : 6, 0.05, 1.2, { y: 2.1 }));
    items.push(box('fridge', width / 2 - 0.6, -depth / 2 + 1, 0.9, 0.8, 2.0));
    if (food) items.push(box('fridge', width / 2 - 1.6, -depth / 2 + 1, 0.9, 0.8, 2.0));
    // 用餐區
    const cols = food ? 4 : 3;
    for (let r = 0; r < 3; r++) for (let c = 0; c < cols; c++) {
      const x = -width / 2 + 2.6 + c * ((width - 5) / (cols - 1));
      const z = -1.6 + r * 2.4;
      items.push(box(food ? 'longTable' : 'diningTable', x, z, food ? 2 : 1.1, food ? 0.9 : 1.1, 0.75));
      for (const dz of [-0.85, 0.85]) {
        const n = food ? 3 : 1;
        for (let k = 0; k < n; k++) items.push(deco('chair', x - (n - 1) * 0.35 + k * 0.7, z + dz, 0.45, 0.45, 0.85, { rot: dz < 0 ? 0 : Math.PI }));
      }
    }
    items.push(box('trayRack', -width / 2 + 0.5, 1, 0.8, 1.6, 1.3));
    return { width, depth, height: 3.6, floor: 'tile', items, windows: 'both' };
  },
  pool() {
    const width = 30, depth = 22, items = [];
    items.push(box('pool', 0, -2, 25, 12.5, 0.2, { water: true }));
    for (let i = 0; i < 6; i++) items.push(deco('startBlock', -10 + i * 4, 4.6, 0.6, 0.6, 0.7));
    items.push(box('bench', -10, 8.5, 4, 0.6, 0.45));
    items.push(box('bench', 10, 8.5, 4, 0.6, 0.45));
    return { width, depth, height: 8, floor: 'tile', items, windows: 'high' };
  },
  parking({ seed = 0.5 } = {}) {
    const width = 28, depth = 22, items = [];
    const carColors = [0xd8dde3, 0x2c3440, 0x2f5f9e, 0xa83832, 0x4b5563, 0xc79a2b];
    // 北排與南排停車格（中間保留雙向車道與出入口動線）
    for (let i = 0; i < 6; i++) {
      const x = -10 + i * 4;
      items.push(deco('parkingSlot', x, -7.2, 2.7, 5.2, 0.08));
      if ((i + Math.round(seed * 10)) % 3 !== 1) {
        items.push(box('parkedCar', x, -7.2, 1.9, 4.2, 1.45, { color: carColors[i % carColors.length] }));
      }
      // 南側中間留出出入口通道（x = 0 附近不放車格）
      if (Math.abs(x) > 2.5) {
        items.push(deco('parkingSlot', x, 7.2, 2.7, 5.2, 0.08, { rot: Math.PI }));
        if ((i + 1) % 2 === 0) {
          items.push(box('parkedCar', x, 7.2, 1.9, 4.2, 1.45, { color: carColors[(i + 2) % carColors.length], rot: Math.PI }));
        }
      }
    }
    // 地下室水泥結構柱（黃黑防撞條紋）
    for (const px of [-6, 6]) {
      for (const pz of [-3.4, 3.4]) {
        items.push(box('pillar', px, pz, 0.85, 0.85, 3.8));
      }
    }
    // 出口繳費機與牆面指示燈箱
    items.push(box('parkingKiosk', -3.2, depth / 2 - 1.2, 0.9, 0.7, 1.8));
    items.push(deco('parkingSign', 0, -depth / 2 + 0.08, 5.2, 0.08, 0.8, { y: 2.7, label: 'B1 地下停車場' }));
    items.push(deco('parkingSign', 0, depth / 2 - 0.08, 4.2, 0.08, 0.7, { y: 2.7, rot: Math.PI, label: 'EXIT 出口 ↑', exit: true }));
    return { width, depth, height: 3.8, floor: 'concrete', items, windows: 'none' };
  },
};

export const INTERIOR_TYPES = Object.keys(LAYOUTS);

/** 家具（solid）的外框多邊形，可直接丟給 nav.createGrid 當障礙 */
export function interiorObstacles(layout) {
  return layout.items
    .filter((it) => it.solid)
    .map((it) => {
      const hw = it.w / 2, hd = it.d / 2;
      return [[it.x - hw, it.z - hd], [it.x + hw, it.z - hd], [it.x + hw, it.z + hd], [it.x - hw, it.z + hd]];
    });
}

/** 房間可走範圍（留 0.4 公尺給牆壁厚度） */
export function interiorBounds(layout) {
  const m = 0.4;
  return { minX: -layout.width / 2 + m, maxX: layout.width / 2 - m, minZ: -layout.depth / 2 + m, maxZ: layout.depth / 2 - m };
}
