import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PEOPLE, PLAYER_MODEL, PLAYER_PERSON, NPC_ORDER, NTNU_HOODIES, personFor, materialRole, outlineWidthFor, isHoodieTopMaterial, hoodieStyleFor } from '../src/logic/people.js';

const ids = new Set(PEOPLE.map((p) => p.id));
// 與 traffic.js 相同：第 i 位路人，種子 i * 17 + 3
const npcs = () => Array.from({ length: 34 }, (_, i) => personFor(i, i * 17 + 3));

const REQUIRED_BONES = [
  'J_Bip_C_Hips', 'J_Bip_C_Spine', 'J_Bip_C_Chest', 'J_Bip_C_Neck', 'J_Bip_C_Head',
  'J_Bip_L_UpperArm', 'J_Bip_R_UpperArm', 'J_Bip_L_LowerArm', 'J_Bip_R_LowerArm',
  'J_Bip_L_UpperLeg', 'J_Bip_R_UpperLeg', 'J_Bip_L_LowerLeg', 'J_Bip_R_LowerLeg',
  'J_Bip_L_Foot', 'J_Bip_R_Foot',
];

test('每個人物模型檔都存在、含標準骨架與眨眼目標、檔案輕量且已合併網格', () => {
  for (const { id } of PEOPLE) {
    const buf = fs.readFileSync(new URL(`../assets/people/${id}.glb`, import.meta.url));
    assert.equal(buf.readUInt32LE(0), 0x46546c67, `${id} 不是 GLB`);
    const len = buf.readUInt32LE(12);
    const json = JSON.parse(buf.subarray(20, 20 + len).toString());
    const nodeNames = new Set((json.nodes ?? []).map((n) => n.name));
    for (const bone of REQUIRED_BONES) assert.ok(nodeNames.has(bone), `${id} 缺少骨頭 ${bone}`);
    const hasBlink = (json.meshes ?? []).some((m) => m.extras?.targetNames?.includes('blink'));
    assert.ok(hasBlink, `${id} 缺少 blink 眨眼變形目標`);
    const prims = (json.meshes ?? []).reduce((s, m) => s + m.primitives.length, 0);
    assert.ok(prims <= 24, `${id} primitive 過多（${prims}），應先合併`);
    assert.ok(buf.length < 3_000_000, `${id} 太大：${buf.length}`);
  }
});

test('玩家模型在清單裡且保留原色貼圖', () => {
  assert.ok(ids.has(PLAYER_MODEL));
  assert.equal(PLAYER_PERSON.model, PLAYER_MODEL);
  assert.equal(PLAYER_PERSON.hair, 0xffffff);
  assert.equal(PLAYER_PERSON.clothTint, 0xffffff);
});

test('同一個種子外觀固定', () => {
  assert.deepEqual(personFor(3, 54), personFor(3, 54));
});

test('34 位路人至少用到 7 種模型，男女都有', () => {
  const people = npcs();
  for (const p of people) assert.ok(ids.has(p.model), p.model);
  const models = new Set(people.map((p) => p.model));
  assert.ok(models.size >= 7, `只用到 ${models.size} 種模型`);
  const genders = new Set(people.map((p) => PEOPLE.find((x) => x.id === p.model).gender));
  assert.deepEqual([...genders].sort(), ['f', 'm']);
});

test('模型輪替：相鄰兩位不同，7 種模型全部出現', () => {
  for (const id of NPC_ORDER) assert.ok(ids.has(id), id);
  for (let i = 0; i < NPC_ORDER.length; i++) {
    assert.notEqual(NPC_ORDER[i], NPC_ORDER[(i + 1) % NPC_ORDER.length], `第 ${i} 位`);
  }
  const count = {};
  for (const p of npcs()) count[p.model] = (count[p.model] ?? 0) + 1;
  assert.equal(Object.keys(count).length, PEOPLE.length, '每種模型都要出現');
});

test('同模型的路人外觀變化足夠多', () => {
  const people = npcs();
  const combos = new Set(people.map((p) => `${p.model}:${p.hair.toString(16)}:${p.clothTint.toString(16)}:${p.clothHue.toFixed(2)}`));
  assert.ok(combos.size >= 30, `34 位路人只有 ${combos.size} 種外觀`);
});

test('路人乘色保持明亮，不會把貼圖壓成全黑', () => {
  for (let i = 0; i < 200; i++) {
    const p = personFor(i, i * 7);
    assert.ok(p.clothHue > 0 && p.clothHue < 1);
    const hlum = ((p.hair >> 16) & 255) + ((p.hair >> 8) & 255) + (p.hair & 255);
    const clum = ((p.clothTint >> 16) & 255) + ((p.clothTint >> 8) & 255) + (p.clothTint & 255);
    assert.ok(hlum >= 3 * 160, `髮色乘色太暗：${p.hair.toString(16)}`);
    assert.ok(clum >= 3 * 200, `衣服乘色太暗：${p.clothTint.toString(16)}`);
  }
});

test('材質分類與漫畫墨線描邊規則', () => {
  assert.equal(materialRole('M00_000_00_Face_00_SKIN'), 'skin');
  assert.equal(materialRole('M00_001_01_Body_00_SKIN'), 'skin');
  assert.equal(materialRole('M00_000_00_EyeIris_00_EYE'), 'face');
  assert.equal(materialRole('F00_000_00_FaceEyelash_00_FACE'), 'face');
  assert.equal(materialRole('F00_000_Hair_00_HAIR_01'), 'hair');
  assert.equal(materialRole('M00_006_01_Tops_01_CLOTH'), 'cloth');
  assert.equal(materialRole(undefined), 'cloth');

  // 眼睛與五官透明層不加描邊，實心臉、身體、頭髮、衣服加墨線
  assert.equal(outlineWidthFor('M00_000_00_EyeIris_00_EYE'), 0);
  assert.equal(outlineWidthFor('F00_000_00_FaceEyelash_00_FACE'), 0);
  assert.ok(outlineWidthFor('M00_000_00_Face_00_SKIN') > 0);
  assert.ok(outlineWidthFor('M00_000_00_Face_00_SKIN') < outlineWidthFor('F00_000_Hair_00_HAIR_01'));
  assert.ok(outlineWidthFor('M00_006_01_Tops_01_CLOTH') > 0);
});

test('師大帽 T 款式設定與上衣材質判定', () => {
  assert.ok(NTNU_HOODIES.length >= 4);
  const playerHoodie = hoodieStyleFor(PLAYER_PERSON);
  assert.equal(playerHoodie?.id, 'ntnu-crimson');
  assert.equal(isHoodieTopMaterial('M00_006_01_Tops_01_CLOTH'), true);
  assert.equal(isHoodieTopMaterial('M00_001_01_Bottoms_01_CLOTH'), false);
  // 非帽 T 模型不套用帽 T 貼圖
  assert.equal(hoodieStyleFor({ model: 'anime-girl-long' }), null);
  // 34 位路人中穿帽 T 者會配到有效的師大帽 T 款式
  const hoodieNpcs = npcs().filter((p) => p.model === 'anime-boy-hoodie');
  assert.ok(hoodieNpcs.length >= 4);
  const used = new Set(hoodieNpcs.map((p) => hoodieStyleFor(p)?.id));
  assert.ok(used.size >= 2, `帽 T 路人應有多種師大帽 T 配色，實際只有 ${used.size} 種`);
});
