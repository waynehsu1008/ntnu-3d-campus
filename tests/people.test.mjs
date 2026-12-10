import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PEOPLE, PLAYER_MODEL, PLAYER_PERSON, NPC_ORDER, personFor, materialRole } from '../src/logic/people.js';

const ids = new Set(PEOPLE.map((p) => p.id));
// 與 traffic.js 相同：第 i 位路人，種子 i * 17 + 3
const npcs = () => Array.from({ length: 34 }, (_, i) => personFor(i, i * 17 + 3));

test('每個人物模型檔都存在，且只留下走、跑、待機、揮手動作', () => {
  for (const { id } of PEOPLE) {
    const buf = fs.readFileSync(new URL(`../assets/people/${id}.glb`, import.meta.url));
    const len = buf.readUInt32LE(12);
    const json = JSON.parse(buf.subarray(20, 20 + len).toString());
    const names = json.animations.map((a) => a.name).sort();
    assert.deepEqual(names, ['Idle', 'Run', 'Walk', 'Wave'], id);
    assert.ok(buf.length < 1_200_000, `${id} 太大：${buf.length}`);
  }
});

test('玩家模型在清單裡', () => {
  assert.ok(ids.has(PLAYER_MODEL));
  assert.equal(PLAYER_PERSON.model, PLAYER_MODEL);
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

test('模型輪替：相鄰兩位不同，每種模型最多出現 6 次', () => {
  for (const id of NPC_ORDER) assert.ok(ids.has(id), id);
  for (let i = 0; i < NPC_ORDER.length; i++) {
    assert.notEqual(NPC_ORDER[i], NPC_ORDER[(i + 1) % NPC_ORDER.length], `第 ${i} 位`);
  }
  const count = {};
  for (const p of npcs()) count[p.model] = (count[p.model] ?? 0) + 1;
  for (const [id, n] of Object.entries(count)) assert.ok(n <= 6, `${id} 出現 ${n} 次`);
  assert.equal(Object.keys(count).length, PEOPLE.length, '每種模型都要出現');
});

test('同模型的路人衣服顏色大多不同', () => {
  const people = npcs();
  const combos = new Set(people.map((p) => `${p.model}:${p.clothHue.toFixed(2)}`));
  assert.ok(combos.size >= 30, `34 位路人只有 ${combos.size} 種外觀`);
});

test('色相偏移在 0～1 之間，髮色偏深', () => {
  for (let i = 0; i < 200; i++) {
    const p = personFor(i, i * 7);
    assert.ok(p.clothHue > 0 && p.clothHue < 1);
    const lum = ((p.hair >> 16) & 255) + ((p.hair >> 8) & 255) + (p.hair & 255);
    assert.ok(lum < 3 * 110, `髮色太淺：${p.hair.toString(16)}`);
  }
});

test('材質分類：皮膚、五官、頭髮、衣服', () => {
  assert.equal(materialRole('Skin'), 'skin');
  assert.equal(materialRole('Skin_Darker'), 'skin');
  assert.equal(materialRole('Eye'), 'face');
  assert.equal(materialRole('Eyebrows'), 'face');
  assert.equal(materialRole('Earrings'), 'face');
  assert.equal(materialRole('Hair'), 'hair');
  assert.equal(materialRole('Hair_Blond'), 'hair');
  assert.equal(materialRole('Suit'), 'cloth');
  assert.equal(materialRole('Purple'), 'cloth');
  assert.equal(materialRole(undefined), 'cloth');
  assert.equal(materialRole('Red', 'woman-dress'), 'hair'); // 洋裝女生的紅髮
  assert.equal(materialRole('Red', 'man-punk'), 'cloth');
});
