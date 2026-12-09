import test from 'node:test';
import assert from 'node:assert/strict';
import { isQuestComplete, questProgress, visitPlace, nextQuest } from '../src/logic/quests.js';

const all = { id: 'a', targets: ['H107', 'H108'], mode: 'all' };
const any = { id: 'b', targets: ['H127', 'H128'], mode: 'any' };
const single = { id: 'c', targets: ['H101'] }; // 沒寫 mode 預設 all

test('all：全部去過才完成', () => {
  assert.equal(isQuestComplete(all, ['H107']), false);
  assert.equal(isQuestComplete(all, ['H107', 'H108']), true);
});

test('any：去過一個就完成', () => {
  assert.equal(isQuestComplete(any, ['H128']), true);
  assert.equal(isQuestComplete(any, []), false);
});

test('沒有目標的任務永遠不算完成', () => {
  assert.equal(isQuestComplete({ targets: [], mode: 'all' }, ['H101']), false);
});

test('進度計算', () => {
  assert.deepEqual(questProgress(all, ['H107']), { done: 1, total: 2 });
  assert.deepEqual(questProgress(any, ['H127', 'H128']), { done: 1, total: 1 });
});

test('visitPlace 只回報「這次新完成」的任務，重複抵達不重複回報', () => {
  const quests = [all, any, single];
  let r = visitPlace(quests, new Set(), 'H101');
  assert.deepEqual(r.newlyCompleted.map((q) => q.id), ['c']);
  r = visitPlace(quests, r.visited, 'H101');
  assert.deepEqual(r.newlyCompleted, []);
  r = visitPlace(quests, r.visited, 'H107');
  assert.deepEqual(r.newlyCompleted, []);
  r = visitPlace(quests, r.visited, 'H108');
  assert.deepEqual(r.newlyCompleted.map((q) => q.id), ['a']);
});

test('visitPlace 不修改傳入的集合', () => {
  const v = new Set(['H101']);
  visitPlace([single], v, 'H107');
  assert.deepEqual([...v], ['H101']);
});

test('nextQuest 依順序找下一個未完成任務', () => {
  const quests = [single, all];
  assert.equal(nextQuest(quests, []).id, 'c');
  assert.equal(nextQuest(quests, ['H101']).id, 'a');
  assert.equal(nextQuest(quests, ['H101', 'H107', 'H108']), null);
});
