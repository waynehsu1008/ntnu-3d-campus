import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDeepLink, shareUrl } from '../src/logic/deeplink.js';

test('分享連結：讀得出建築與教室，亂填的不理', () => {
  assert.deepEqual(parseDeepLink('?place=h202'), { place: 'H202', room: null });
  assert.deepEqual(parseDeepLink('?room=%E8%AA%A0306'), { place: null, room: '誠306' });
  assert.deepEqual(parseDeepLink('?place=<script>'), { place: null, room: null });
  assert.deepEqual(parseDeepLink(''), { place: null, room: null });
});

test('分享網址保留網站路徑、只帶需要的參數', () => {
  assert.equal(shareUrl('https://a.github.io', '/ntnu-3d-campus/', { place: 'H202' }), 'https://a.github.io/ntnu-3d-campus/?place=H202');
  assert.equal(shareUrl('https://a.github.io', '/x/', {}), 'https://a.github.io/x/');
  assert.equal(parseDeepLink(new URL(shareUrl('https://a', '/', { room: '誠306' })).search).room, '誠306');
});
