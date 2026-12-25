import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BGM_TRACK,
  BGM_CHORDS,
  BGM_MELODY,
  BGM_TOTAL_STEPS,
  midiToFreq,
  bgmMoodForDaylight,
  parseBgmMuted,
  serializeBgmMuted,
  clampVolume,
  shouldAutoStartBgm,
  bgmButtonState,
} from '../src/logic/bgm.js';

test('BGM_TRACK 為原創無版權 Web Audio 合成設定且曲譜步數合法', () => {
  assert.equal(BGM_TRACK.mode, 'synth');
  assert.ok(BGM_TRACK.bpm > 60 && BGM_TRACK.bpm < 140);
  assert.ok(BGM_CHORDS.length >= 8);
  assert.ok(BGM_MELODY.length >= 16);
  for (const c of BGM_CHORDS) {
    assert.ok(c.step >= 0 && c.step < BGM_TOTAL_STEPS);
    assert.ok(c.notes.length >= 3);
  }
  for (const [s, midi, dur] of BGM_MELODY) {
    assert.ok(s >= 0 && s < BGM_TOTAL_STEPS);
    assert.ok(midi >= 48 && midi <= 84);
    assert.ok(dur > 0);
  }
});

test('midiToFreq 與 bgmMoodForDaylight 計算正確', () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-6);
  assert.ok(Math.abs(midiToFreq(60) - 261.625565) < 1e-3);
  assert.equal(bgmMoodForDaylight(1).mood, 'day');
  assert.equal(bgmMoodForDaylight(0.5).mood, 'dusk');
  assert.equal(bgmMoodForDaylight(0).mood, 'night');
  assert.equal(bgmMoodForDaylight(0).drums, false);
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

test('shouldAutoStartBgm 僅在未靜音、可用且尚未啟動時回傳 true', () => {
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
  assert.equal(missing.label, '音樂不可用');
});
