// 教學大樓的樓層：一條走廊，兩側是教室門（門牌照課表的編號），一端有樓梯與電梯。
// 走廊長度依建築外觀推算；哪幾號教室在哪一側是示意。有出處的教室（rooms.json）一定會出現。
// 回傳的配置與 interior.js 的室內格式相同，可以直接交給 buildInteriorScene 與碰撞。純函式。

const DOOR_GAP = 6; // 相鄰兩扇教室門的間距（公尺）
const LOBBY = 4.5; // 出口兩側保留給樓梯、電梯的寬度

export const CORRIDOR = { depth: 4.4, height: 3.4 };

const pad = (n) => String(n).padStart(2, '0');
const serialNum = (s) => Number.parseInt(s, 10);

/** 門的位置：前牆（z<0）整排，後牆（z>0）避開中間的出口與樓梯電梯 */
function doorSlots(width) {
  const front = [];
  const back = [];
  for (let x = -width / 2 + 3; x <= width / 2 - 3 + 1e-9; x += DOOR_GAP) {
    front.push(x);
    if (Math.abs(x) > LOBBY + 0.6) back.push(x);
  }
  return { front, back };
}

/**
 * @param {{prefix:string, floor:number, floorLabel?:string, floors:number, buildingName:string, length:number,
 *   known?:string[], target?:string|null, seed?:number}} o
 */
export function buildFloorLayout({ prefix, floor, floorLabel = String(floor), floors, buildingName, length, known = [], target = null, seed = 0.5 }) {
  const { depth: D, height: H } = CORRIDOR;
  // 需要的門數：至少有已知與目標教室；一般每層 8～16 間
  const wanted = [...new Set([...known, ...(target ? [target] : [])])];
  const maxNum = Math.max(0, ...wanted.map(serialNum).filter(Number.isFinite));
  let width = Math.max(26, Math.min(56, Math.round(length / 2) * 2));
  let slots = doorSlots(width);
  const count = () => slots.front.length + slots.back.length;
  // 門不夠放編號最大的教室（或帶字母的額外教室）就把走廊加長
  const need = () => Math.max(maxNum, 1) + wanted.filter((s) => /[A-Z]$/.test(s)).length;
  while (count() < need() && width < 120) {
    width += DOOR_GAP * 2;
    slots = doorSlots(width);
  }

  // 編號：01、02…，有字母的（02A）排在同號後面
  const serials = [];
  for (let i = 1; i <= count(); i++) serials.push(pad(i));
  for (const s of wanted) if (!serials.includes(s)) serials.push(s);
  serials.sort((a, b) => serialNum(a) - serialNum(b) || a.localeCompare(b));
  serials.length = count();
  // 截掉後若有已知教室被擠掉，換掉最後幾個一般編號
  for (const s of wanted) {
    if (serials.includes(s)) continue;
    const i = serials.findLastIndex((x) => !wanted.includes(x));
    serials[i] = s;
    serials.sort((a, b) => serialNum(a) - serialNum(b) || a.localeCompare(b));
  }

  // 依序沿前牆由左到右，再沿後牆由右到左（像繞走廊一圈）
  const positions = [...slots.front.map((x) => [x, -1]), ...[...slots.back].reverse().map((x) => [x, 1])];
  const items = [];
  const doors = [];
  serials.forEach((serial, i) => {
    const [x, side] = positions[i];
    const code = `${prefix}${floorLabel}${serial}`;
    const door = { code, serial, x, side, z: side * (D / 2 - 0.05), known: known.includes(serial), target: serial === target };
    doors.push(door);
    items.push({ kind: 'classDoor', x, z: door.z, w: 1.3, d: 0.08, h: 2.3, solid: false, rot: side > 0 ? Math.PI : 0, code, known: door.known, target: door.target });
  });

  // 出口那面牆：左邊樓梯、右邊電梯，中間是出口（1 樓是大門，其他樓層是往 1 樓的樓梯口）
  items.push({ kind: 'stairs', x: -3.2, z: D / 2 - 0.55, w: 2.4, d: 1.0, h: 1.6, solid: true });
  items.push({ kind: 'elevator', x: 3.2, z: D / 2 - 0.06, w: 1.8, d: 0.1, h: 2.4, solid: false, rot: Math.PI, floor: floorLabel });
  // 對面牆上的大樓層號
  items.push({ kind: 'floorSign', x: 0, z: -D / 2 + 0.06, w: 1.6, d: 0.05, h: 0.9, y: 1.9, solid: false, text: `${floorLabel}F`, sub: buildingName });
  // 樓層指引：列出這一層的教室編號
  items.push({ kind: 'directory', x: -5.4, z: D / 2 - 0.06, w: 1.4, d: 0.05, h: 1.0, y: 1.2, solid: false, rot: Math.PI, lines: dirLines(prefix, floorLabel, serials, floors) });
  // 走廊上常見的東西：飲水機、滅火器、佈告欄、垃圾桶（位置是示意）
  const gapXs = slots.front.slice(0, -1).map((x) => x + DOOR_GAP / 2);
  gapXs.forEach((x, i) => {
    if (i % 3 === 0) items.push({ kind: 'bulletin', x, z: -D / 2 + 0.06, w: 1.8, d: 0.05, h: 1.0, y: 1.3, solid: false, seed: seed + i, rot: Math.PI });
    else if (i % 3 === 1) items.push({ kind: 'extinguisher', x, z: -D / 2 + 0.2, w: 0.3, d: 0.3, h: 0.7, solid: true });
  });
  items.push({ kind: 'fountain', x: width / 2 - 0.5, z: 0.6, w: 0.5, d: 0.5, h: 1.1, solid: true });
  items.push({ kind: 'bin', x: width / 2 - 0.5, z: -0.4, w: 0.4, d: 0.4, h: 0.7, solid: true });

  const exit = [0, D / 2 - 0.6];
  const spawn = target ? [3.2, D / 2 - 1.5] : [0, D / 2 - 1.6];
  return {
    type: 'corridor',
    title: `${buildingName} ${floorLabel} 樓`,
    width,
    depth: D,
    height: H,
    floor: 'terrazzo',
    windows: 'none',
    era: 'modern',
    items,
    doors,
    floorLabel,
    floors,
    spawn,
    exit,
    exitLabel: floor === 1 ? '出口 EXIT' : '樓梯・往 1 樓出口',
    wallHue: seed,
  };
}

function dirLines(prefix, floorLabel, serials, floors) {
  const first = serials[0];
  const last = serials[serials.length - 1];
  return [`本層 ${floorLabel}F`, `${prefix}${floorLabel}${first} ～ ${prefix}${floorLabel}${last}`, `全棟 1～${floors}F`];
}

/** 走廊上離玩家最近、在 reach 公尺內的教室門 */
export function nearestDoor(layout, [x, z], reach = 1.6) {
  let best = null;
  let bd = reach;
  for (const d of layout.doors ?? []) {
    const front = [d.x, d.z - d.side * 0.9];
    const dist = Math.hypot(front[0] - x, front[1] - z);
    if (dist < bd) {
      bd = dist;
      best = d;
    }
  }
  return best;
}

/** 從教室出來時站的位置（門口內側） */
export const doorFront = (door) => [door.x, door.z - door.side * 1.0];
