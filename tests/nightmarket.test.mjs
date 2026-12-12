import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SHIDA_NIGHT_MARKET_BOUNDS,
  isNightMarketBuilding,
  nightMarketBuildingSpec,
} from '../src/logic/nightmarket.js';

const campus = JSON.parse(
  fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8')
);

test('isNightMarketBuilding 正確辨識師大夜市核心範圍內外建物', () => {
  assert.equal(
    isNightMarketBuilding([[75, 160], [85, 160], [85, 170], [75, 170]]),
    true
  );
  assert.equal(
    isNightMarketBuilding([[0, 0], [10, 0], [10, 10], [0, 10]]),
    false
  );
  assert.equal(SHIDA_NIGHT_MARKET_BOUNDS.minX < SHIDA_NIGHT_MARKET_BOUNDS.maxX, true);
});

test('nightMarketBuildingSpec 為燈籠滷味、師園鹽酥雞、許記生煎包與一般街屋分配不同樣式', () => {
  const bLantern = campus.buildings.find((b) => b.id === 'w592159266');
  const bShiyuan = campus.buildings.find((b) => b.id === 'w592159262');
  const bXuji = campus.buildings.find((b) => b.id === 'w592159243');
  assert.ok(bLantern && bShiyuan && bXuji);

  const s1 = nightMarketBuildingSpec(bLantern);
  const s2 = nightMarketBuildingSpec(bShiyuan);
  const s3 = nightMarketBuildingSpec(bXuji);
  assert.equal(s1.landmark, 'lanternLuwei');
  assert.equal(s2.landmark, 'shiyuanChicken');
  assert.equal(s3.landmark, 'xujiBun');
  assert.notEqual(s1.shopGroup, s2.shopGroup);
  assert.notEqual(s2.shopGroup, s3.shopGroup);

  const nmBuildings = campus.buildings.filter((b) => !b.campus && isNightMarketBuilding(b.poly));
  assert.ok(nmBuildings.length >= 60, `預期師大夜市建物 >= 60 棟，實際 ${nmBuildings.length}`);
  const uniqueShopGroups = new Set(nmBuildings.map((b) => nightMarketBuildingSpec(b).shopGroup));
  assert.ok(uniqueShopGroups.size >= 6, `應有多樣化店面貼圖群組，實際 ${uniqueShopGroups.size}`);
});

test('校內建築不套用師大夜市店面規格', () => {
  const admin = campus.buildings.find((b) => b.ref === 'H101');
  assert.ok(admin);
  assert.equal(nightMarketBuildingSpec(admin), null);
});
