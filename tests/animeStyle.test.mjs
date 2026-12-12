import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIME_PALETTE,
  toonRampLevels,
  shouldConvertToToon,
  inkPolicyForMesh,
  animeAtmosphere,
} from '../src/logic/animeStyle.js';

test('賽璐珞色階表：各類別單調遞增且落在 0..255，背光面不死黑', () => {
  for (const kind of ['character', 'world', 'foliage', 'unknown']) {
    const ramp = toonRampLevels(kind);
    assert.ok(ramp.length >= 3);
    assert.ok(ramp[0] >= 120, `${kind} 最暗階應保持清透 (>=120)`);
    assert.equal(ramp.at(-1), 255);
    for (let i = 1; i < ramp.length; i++) {
      assert.ok(ramp[i] > ramp[i - 1], `${kind} 色階必須遞增`);
    }
  }
});

test('shouldConvertToToon：轉換實心 Lambert／Standard，跳過半透明玻璃與純發光小燈', () => {
  assert.equal(shouldConvertToToon({ type: 'MeshLambertMaterial' }), true);
  assert.equal(shouldConvertToToon({ type: 'MeshStandardMaterial' }), true);
  // 夜間窗戶發光建築（有 emissiveMap）仍要轉為 Toon
  assert.equal(shouldConvertToToon({ type: 'MeshLambertMaterial', hasEmissiveColor: true, hasEmissiveMap: true }), true);
  // 紅綠燈／車頭尾燈（純 emissive 顏色無 emissiveMap）保留原材質讓動態變色運作
  assert.equal(shouldConvertToToon({ type: 'MeshLambertMaterial', hasEmissiveColor: true, hasEmissiveMap: false }), false);
  // 半透明玻璃保留原材質
  assert.equal(shouldConvertToToon({ type: 'MeshStandardMaterial', transparent: true, opacity: 0.4 }), false);
  // 已是 Toon 或標記略過者不重複轉換
  assert.equal(shouldConvertToToon({ type: 'MeshToonMaterial', isToon: true }), false);
  assert.equal(shouldConvertToToon({ type: 'MeshLambertMaterial', skip: true }), false);
});

test('inkPolicyForMesh：建築與立體物件加墨線，地面平板／角色／半透明玻璃不加', () => {
  const bld = inkPolicyForMesh({ height: 14, footprint: 220 });
  assert.equal(bld.mode, 'edges');
  assert.equal(bld.thresholdAngle, 28);

  const car = inkPolicyForMesh({ height: 1.5, footprint: 8 });
  assert.equal(car.mode, 'edges');
  assert.equal(car.thresholdAngle, 24);

  // 地面鋪面與道路標線不加墨線
  assert.equal(inkPolicyForMesh({ height: 0.02, footprint: 500 }).mode, 'none');
  assert.equal(inkPolicyForMesh({ height: 0.4, footprint: 1000 }).mode, 'none');
  // 角色 SkinnedMesh、InstancedMesh、已描邊或玻璃不重複加硬邊線
  assert.equal(inkPolicyForMesh({ height: 1.7, isSkinned: true }).mode, 'none');
  assert.equal(inkPolicyForMesh({ height: 3, isInstanced: true }).mode, 'none');
  assert.equal(inkPolicyForMesh({ height: 2.5, transparent: true, opacity: 0.35 }).mode, 'none');
  assert.equal(inkPolicyForMesh({ height: 10, alreadyInked: true }).mode, 'none');
});

test('animeAtmosphere：白天晴空偏藍、黃昏偏暖橘、夜晚深靛藍且曝光合理', () => {
  const day = animeAtmosphere(1, 'day');
  const dusk = animeAtmosphere(0.55, 'dusk');
  const night = animeAtmosphere(0, 'night');

  // 白天霧色偏晴空藍（B > R）
  assert.ok((day.fog & 255) > ((day.fog >> 16) & 255));
  // 黃昏霧色偏暖橘（R > B）
  assert.ok(((dusk.fog >> 16) & 255) > (dusk.fog & 255));
  // 夜晚比白天暗且曝光較低
  assert.ok(night.exposure < day.exposure);
  assert.ok(((night.fog >> 16) & 255) < 40);
  // 調色盤墨線與日漫樹葉綠有效
  assert.equal(ANIME_PALETTE.ink, 0x281e24);
  assert.ok(ANIME_PALETTE.foliageGreens.length >= 4);
});
