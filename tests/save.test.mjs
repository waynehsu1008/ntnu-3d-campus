import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSave, serializeSave, loadSave, writeSave, clearSave, SAVE_KEY, SAVE_VERSION } from '../src/logic/save.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    data,
  };
}

test('存檔來回轉換不失真（座標取到小數一位）', () => {
  const text = serializeSave({ visited: new Set(['H101', 'H202']), player: [1.234, -5.678] });
  assert.deepEqual(parseSave(text), { version: SAVE_VERSION, visited: ['H101', 'H202'], player: [1.2, -5.7] });
});

test('壞掉的 JSON、錯誤版本、錯誤型別都回傳 null', () => {
  assert.equal(parseSave('{壞掉'), null);
  assert.equal(parseSave(JSON.stringify({ version: 999, visited: [] })), null);
  assert.equal(parseSave(JSON.stringify({ version: SAVE_VERSION, visited: 'H101' })), null);
  assert.equal(parseSave('null'), null);
});

test('清掉 visited 裡的非字串與重複值；座標不合法時設為 null', () => {
  const s = parseSave(JSON.stringify({ version: SAVE_VERSION, visited: ['H101', 3, 'H101', null], player: [1, 'x'] }));
  assert.deepEqual(s.visited, ['H101']);
  assert.equal(s.player, null);
});

test('loadSave：沒有存檔、正常、損壞三種狀態', () => {
  assert.equal(loadSave(memoryStorage()).status, 'new');
  const ok = memoryStorage({ [SAVE_KEY]: serializeSave({ visited: ['H101'], player: null }) });
  assert.equal(loadSave(ok).status, 'loaded');
  assert.deepEqual(loadSave(ok).save.visited, ['H101']);
  const bad = memoryStorage({ [SAVE_KEY]: '亂碼' });
  const r = loadSave(bad);
  assert.equal(r.status, 'corrupt');
  assert.deepEqual(r.save.visited, []);
});

test('localStorage 被停用（丟錯）時不讓遊戲當掉', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); } };
  assert.equal(loadSave(broken).status, 'unavailable');
  assert.equal(writeSave(broken, { visited: [], player: null }), false);
  assert.equal(clearSave(broken), false);
});

test('writeSave 與 clearSave', () => {
  const s = memoryStorage();
  assert.equal(writeSave(s, { visited: ['H202'], player: [0, 0] }), true);
  assert.ok(s.data[SAVE_KEY]);
  clearSave(s);
  assert.equal(s.data[SAVE_KEY], undefined);
});
