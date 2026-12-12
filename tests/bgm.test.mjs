import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BGM_TRACK,
  parseBgmMuted,
  serializeBgmMuted,
  clampVolume,
  shouldAutoStartBgm,
  bgmButtonState,
} from '../src/logic/bgm.js';

test('BGM_TRACK 預留師大營歌 Be The Star 的靜態音檔路徑', () => {
  assert.equal(BGM_TRACK.src, './assets/audio/be-the-star.mp3');
  assert.ok(BGM_TRACK.title.includes('Be The Star'));
});

test('parseBgmMuted / serializeBgmMuted 來回轉換且預設不靜音', () => {
  assert.equal(parseBgmMuted(null), false);
  assert.equal(parseBgmMuted(undefined), false);
  assert.equal(parseBgmMuted('0'), false);
  assert.equal(parseBgmMuted('1'), true);
  assert.equal(parseBgmMuted('true'), true);
  assert.equal(serializeBgmMuted(true), '1');
  assert.equal(serializeBgmMuted(false), '0');
});

test('clampVolume 限制在 0..1 並處理非有限數值', () => {
  assert.equal(clampVolume(0.5), 0.5);
  assert.equal(clampVolume(-0.2), 0);
  assert.equal(clampVolume(1.8), 1);
  assert.equal(clampVolume(Number.NaN), BGM_TRACK.defaultVolume);
});

test('shouldAutoStartBgm 僅在未靜音、音檔存在且尚未啟動時回傳 true', () => {
  assert.equal(shouldAutoStartBgm({ muted: false, missing: false, started: false }), true);
  assert.equal(shouldAutoStartBgm({ muted: true, missing: false, started: false }), false);
  assert.equal(shouldAutoStartBgm({ muted: false, missing: true, started: false }), false);
  assert.equal(shouldAutoStartBgm({ muted: false, missing: false, started: true }), false);
});

test('bgmButtonState 依狀態產生按鈕文案與 aria-pressed', () => {
  const open = bgmButtonState({ muted: false, missing: false });
  assert.equal(open.label, '音樂：開');
  assert.equal(open.pressed, false);

  const muted = bgmButtonState({ muted: true, missing: false });
  assert.equal(muted.label, '音樂：關');
  assert.equal(muted.pressed, true);

  const missing = bgmButtonState({ muted: false, missing: true });
  assert.equal(missing.label, '音樂未放置');
  assert.ok(missing.title.includes('assets/audio/be-the-star.mp3'));
});
