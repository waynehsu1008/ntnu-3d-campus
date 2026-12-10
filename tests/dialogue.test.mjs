import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickLine } from '../src/logic/dialogue.js';

const data = JSON.parse(fs.readFileSync(new URL('../src/data/tips.json', import.meta.url), 'utf8'));
const quest = { title: '找到體育館', hint: '體育課會用到的室內場館。' };

test('第一次聊天且有任務：打招呼並給任務提示', () => {
  const l = pickLine(data, { npcSeed: 3, talkCount: 0, quest });
  assert.match(l.text, /體育館/);
  assert.match(l.text, /體育課會用到/);
  assert.ok(data.roles.m.includes(l.speaker));
});

test('沒有任務（全部完成）時直接講小提示', () => {
  const l = pickLine(data, { npcSeed: 3, talkCount: 0, quest: null });
  assert.ok(data.tips.includes(l.text));
});

test('同一個路人多聊幾次，內容會換', () => {
  const a = pickLine(data, { npcSeed: 5, talkCount: 1 });
  const b = pickLine(data, { npcSeed: 5, talkCount: 2 });
  assert.notEqual(a.text, b.text);
});

test('同樣條件結果固定（可重現）；負數或小數種子也可以', () => {
  assert.deepEqual(pickLine(data, { npcSeed: 9, talkCount: 4 }), pickLine(data, { npcSeed: 9, talkCount: 4 }));
  assert.ok(pickLine(data, { npcSeed: -2.7, talkCount: 1 }).text.length > 0);
});

test('對話資料：每句都不空，沒有重複', () => {
  const lists = { 'roles.m': data.roles.m, 'roles.f': data.roles.f, greetings: data.greetings, tips: data.tips };
  for (const [key, list] of Object.entries(lists)) {
    assert.ok(list.length > 0);
    assert.ok(list.every((s) => typeof s === 'string' && s.trim()));
    assert.equal(new Set(list).size, list.length, `${key} 有重複`);
  }
});

test('稱呼跟性別一致：男生不叫學姊、女生不叫學長', () => {
  assert.ok(data.roles.m.every((r) => !/學姊|學姐/.test(r)));
  assert.ok(data.roles.f.every((r) => !/學長/.test(r)));
  for (let seed = 0; seed < 40; seed++) {
    assert.doesNotMatch(pickLine(data, { npcSeed: seed, talkCount: 1, gender: 'm' }).speaker, /學姊|學姐/);
    assert.doesNotMatch(pickLine(data, { npcSeed: seed, talkCount: 1, gender: 'f' }).speaker, /學長/);
  }
});

test('路人的性別跟模型一致（女生模型 → f）', async () => {
  const { genderOf, personFor } = await import('../src/logic/people.js');
  for (let i = 0; i < 34; i++) {
    const model = personFor(i, i * 17 + 3).model;
    assert.equal(genderOf(i, i * 17 + 3), model.startsWith('woman') ? 'f' : 'm', model);
  }
});
