// 師大 3D 校園導覽：場景、操作與介面。遊戲規則放在 src/logic/（可單獨測試）。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/CSS2DRenderer.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { createGrid, findPath, findPathTo, isWalkable, pathLength, worldToCell, remainingLength, routeHint, NAV_CELL_SIZE } from './logic/nav.js';
import { chatSpots } from './logic/agents.js';
import { buildPlaces, placesInReach, distanceToPlace, findPathToPlace } from './logic/places.js';
import { searchPlaces } from './logic/search.js';
import { buildPois, searchPois, findPathToPoi, POI_KINDS } from './logic/poi.js';
import { isQuestComplete, questProgress, visitPlace, nextQuest } from './logic/quests.js';
import { loadSave, writeSave, clearSave } from './logic/save.js';
import { MassBuilder, addBuilding } from './scene/buildings.js';
import { historicBrickFacade, adminBrickFacade, auditoriumBrickFacade, modernTileFacade, ribbonFacade, titaniumFacade, dormFacade, dormMaleFacade, hallFacade, creamFacade, techBrickFacade, libraryBrickFacade, campusRedGridFacade, chengBrickFacade, zhengBrickFacade, qinBrickFacade, puBrickFacade, verticalBrickPiersFacade, salmonTowerFacade, brickGymFacade, clinicBrickFacade, lezhiGrayFacade, zongheTowerFacade, slateCortenFacade, slateRoofTexture, graniteBayFacade } from './scene/textures.js';
import { buildEntrance, buildTower } from './scene/landmarks.js';
import { windowMask } from './scene/textures.js';
import { sunState, mixColor, TIME_MODES, nextTimeMode } from './logic/daytime.js';
import { BGM_TRACK, BGM_STORAGE_KEY, parseBgmMuted, serializeBgmMuted, clampVolume, shouldAutoStartBgm, bgmButtonState } from './logic/bgm.js';
import { createBgmSynth } from './scene/bgmSynth.js';
import { BIKE_SPEED_MULTIPLIER, nearestBench, nearestBikeStation, parkedBikeSpot, nearestParkedBike, promptForOutdoor } from './logic/interact.js';
import { checkRedLightViolation, hitMovingVehicle, pickTrafficScold } from './logic/trafficRule.js';
import { PLAY_BOUNDS, buildingInPlayArea, clampToPlayArea } from './logic/bounds.js';
import { pickLine } from './logic/dialogue.js';
import { tidyCrossings, busBays } from './logic/roadmarks.js';
import { applyPassages } from './logic/passages.js';
import { roadLines, offsetLine } from './logic/roadlines.js';
import { createPlanViewer } from './scene/planview.js';
import { addTrackDetails } from './scene/sportsfield.js';
import { campusProps, streetTrees, hedgeSpots, clearTrees, tidyTrees, lawnCurbs, clearOfRoads } from './logic/props.js';
import { pointInPolygon } from './logic/geometry.js';
import { addCampusProps, addHedges, addLawnCurbs } from './scene/props.js';
import { clampTarget } from './logic/mapview.js';
import { planPhoto } from './logic/floors.js';
import { styleFor, seedOf } from './logic/styles.js';
import { brickFacade, cityFacades, roofTexture, asphaltTexture, campusDriveTexture, pavingTexture, grassTexture, trackTexture } from './scene/textures.js';
import { scatterTrees, addTrees, addCrossings, addRoadLines, addLamps, addBarriers, addRooftops, addVerticalSigns, addTreePits } from './scene/streetscape.js';
import { shopfrontTexture, nightMarketShopTextures, nightMarketUpperFacades } from './scene/textures.js';
import { nightMarketBuildingSpec } from './logic/nightmarket.js';
import { createCharacter, preloadCharacterModel, createYouBikeMesh } from './scene/character.js';
import { PLAYER_SPEED } from './logic/gait.js';
import { shouldFollow, followYaw, turnToward } from './logic/camera.js';
import { campusBarriers, campusColliders, roomColliders, createColliders, moveCircle, blocked, post, boxCapsule } from './logic/collision.js';
import { findGate, gateFixtures, libraryGateSpec } from './logic/gate.js';
import { parseSchedule, describeRoom, knownSerials, prefixOf, floorsFromHeight } from './logic/rooms.js';
import { buildFloorLayout, nearestDoor, doorFront } from './logic/floorplan.js';
import { floorList, floorDoors, floorLabel, floorName, floorNum, searchUnits, unitInterior, withPlans } from './logic/floors.js';
import { doorFromSpec, osmDoorsFor } from './logic/entrances.js';
import { buildPlanFloor, planObstacles, planRects, roomAt } from './logic/planfloor.js';
import { buildPlanScene } from './scene/planfloor.js';
import { addCampusGate, addLibraryGate, addBrickWalls, plainBrickTexture, GUARD_HEIGHT } from './scene/gate.js';
import { addRoadDetails } from './scene/roaddetails.js';
import { entranceWall, colonnadePosts, acUnitSpots, museumPortal, postColliders, zongheArcadeLayout, lezhiArcadeLayout } from './logic/extras.js';
import { addColonnade, addAcUnits, addMuseumPortal, addLibraryDetails, addZongheArcade, addLezhiArcade, addCampusPond, addChengArcade, addNightMarketDetails } from './scene/extras.js';
import { createHeightField, firstBlock } from './logic/heightfield.js';
import { createRunDetector, stickVector } from './logic/input.js';
import { buildInterior, interiorTypeFor, interiorObstacles, interiorBounds } from './logic/interior.js';
import { reachableMask } from './logic/nav.js';
import { entranceFor } from './logic/places.js';
import { buildInteriorScene } from './scene/interiors.js';
import { createMinimap, CATEGORY_COLORS } from './scene/minimap.js';
import { createStreetLife, setTrafficNight } from './scene/traffic.js';
import { underpassStairs, isTunnel } from './logic/underpass.js';
import { addShowcaseCars } from './scene/showcase.js';
import { animeAtmosphere } from './logic/animeStyle.js';
import { stylizeAnimeScene } from './scene/animeStyle.js';

const $ = (id) => document.getElementById(id);
// 主角速度與動作原速對齊，腳步才不會滑（src/logic/gait.js）
const { walk: WALK_SPEED, run: RUN_SPEED, indoor: INDOOR_SLOW } = PLAYER_SPEED;
const PLAYER_RADIUS = 0.35; // 角色碰撞半徑（公尺）
const INDOOR_RADIUS = 0.3;
const ENTER_DISTANCE = 3.5; // 離門口多近會出現「按 E 進入」
const OUTDOOR_Y = 0.05; // 室外地面基準高度（與柏油／斑馬線對齊，角色鞋底完整露出不沉沒）
const LABEL_RANGE = 140; // 超過這個距離的建築標籤隱藏

const COLORS = {
  ground: 0xdfe5d8,
  campusGround: 0xeadfd2,
  campusBuilding: 0xb5543c,
  campusVisited: 0xc9785f,
  otherBuilding: 0xd6d3cd,
  road: 0x8d939b,
  path: 0xf1ede6,
  pitch: 0x7fb069,
  track: 0xc4623e,
  park: 0x9cc58a,
  forest: 0x5f9a59,
  plaza: 0xe8dcc8,
  route: 0xe8792b,
};

main().catch((err) => {
  console.error(err);
  $('loading').querySelector('.loading__text').textContent = '載入失敗，請重新整理頁面。';
});

async function main() {
  const [campus, guide, quests, styles, tips, roomData, floorDataRaw, plans, osmEntrances, poiData] = await Promise.all(
    ['campus.json', 'guide.json', 'quests.json', 'styles.json', 'tips.json', 'rooms.json', 'floors.json', 'plans.json', 'entrances.json', 'poi.json'].map((f) =>
      fetch(new URL(`./data/${f}`, import.meta.url)).then((r) => {
        if (!r.ok) throw new Error(`無法載入 ${f}`);
        return r.json();
      }),
    ),
  );
  // 斑馬線：合併 OSM 與 styles.extraCrossings（例如師大路口西側新增行人穿越道），貼齊道路、去掉重複
  campus.crossings = tidyCrossings([...(campus.crossings ?? []), ...(styles.extraCrossings ?? [])], campus.roads);
  // 和平東路與師大路人行地下道已填平取消：過濾舊 OSM tunnel 與對應地下道樓梯，人行道回復平整
  const removedStairIds = new Set(underpassStairs(campus.roads).map((st) => st.id));
  campus.tunnels = [];
  campus.roads = campus.roads.filter((r) => !isTunnel(r) && !removedStairIds.has(r.id));
  // 使用者指定拿掉的樹（科工 TD 區入口前，styles.json 的 showcase）
  const dormRing = campus.meta.campusRings[2];
  campus.trees = tidyTrees(clearTrees(campus.trees ?? [], styles.showcase?.clearTrees), campus.roads, {
    crossings: campus.crossings,
    excludePolys: dormRing ? [dormRing] : [],
  });
  // 一樓挑空的穿廊：從底下走得過去，只有柱子擋（styles.json 的 passages）
  Object.assign(campus, applyPassages(campus, styles.passages));
  const loadingText = (t) => {
    const el = document.querySelector('.loading__text');
    if (el) el.textContent = t;
  };
  loadingText('建立校園建築與道路…');
  const places = buildPlaces(campus, guide);
  const pois = buildPois(campus, poiData);
  const placeById = new Map(places.map((p) => [p.id, p]));
  // 科工、機械大樓的樓層與房間改用現場平面圖（plans.json）
  const floorData = withPlans(floorDataRaw, plans);
  const buildingByRef = new Map(campus.buildings.filter((b) => b.ref).map((b) => [b.ref, b]));
  // 人物模型和其他資料一起先載好，路人才能直接用模型
  const modelReady = preloadCharacterModel();

  if (!webglAvailable()) {
    showFallback(places);
    return;
  }

  // 導航格子：建築、水池、圍牆欄杆都不可通行（和碰撞用同一份資料，導航才不會帶人撞牆）
  const barriers = campusBarriers(campus);
  const grid = createGrid(campus.meta.bounds, NAV_CELL_SIZE, barriers.polygons, barriers.lines);
  // 鏡頭防穿牆用的建築高度圖
  const heightField = createHeightField(
    campus.meta.bounds,
    2,
    campus.buildings.flatMap((x) => (x.parts?.length ? x.parts.map((p) => ({ poly: p.poly, height: p.height })) : [{ poly: x.poly, height: x.height }])),
  );
  const { save, status } = loadSave(safeStorage());
  const state = {
    visited: new Set(save.visited.filter((id) => places.some((p) => p.id === id))),
    selected: null,
    route: null, // 路線點（世界座標）
    autoWalk: false,
    overview: false,
    highQuality: !matchMedia('(max-width: 720px)').matches,
    keys: new Set(),
    sitting: null,
    riding: false,
  };

  // ---------- 場景 ----------
  const app = $('app');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = state.highQuality;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 電影感色調（ACES），讓亮部不死白、暗部有層次
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  app.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(innerWidth, innerHeight);
  Object.assign(labelRenderer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
  app.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  const initAtmo = animeAtmosphere(1, 'day');
  scene.background = new THREE.Color(initAtmo.fog);
  // 遠景霧化：清透日漫晴空藍霧氣，遠景自然淡化又有動畫空氣感
  scene.fog = new THREE.Fog(initAtmo.fog, 100, 660);
  const sky = new Sky();
  sky.scale.setScalar(5000);
  sky.userData.animeSkip = true;
  Object.assign(sky.material.uniforms.turbidity, { value: 4.5 });
  sky.material.uniforms.rayleigh.value = 1.9;
  sky.material.uniforms.mieCoefficient.value = 0.005;
  sky.material.uniforms.mieDirectionalG.value = 0.78;
  scene.add(sky);

  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.15, 6000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 2.5;
  controls.maxDistance = 700;
  // 使用者拖曳視角後的一段時間內，不自動把鏡頭轉回角色身後
  let lastDrag = -10;
  let lastInput = {}; // 這一格的方向鍵（決定鏡頭要不要跟到背後）
  controls.addEventListener('start', () => (lastDrag = performance.now() / 1000));

  const hemi = new THREE.HemisphereLight(initAtmo.hemiSky, initAtmo.hemiGround, 1.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(initAtmo.sunColor, 2.25);
  sun.position.set(-180, 260, 140);
  sky.material.uniforms.sunPosition.value.copy(sun.position).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -380, right: 380, top: 380, bottom: -380, near: 10, far: 900 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const b = campus.meta.bounds;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(b.maxX - b.minX + 400, b.maxZ - b.minZ + 400),
    new THREE.MeshLambertMaterial({ color: COLORS.ground }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.animeFlat = true;
  scene.add(ground);

  // 地面：校園鋪面、草地、跑道、水池
  const paving = new THREE.MeshLambertMaterial({ map: pavingTexture() });
  const grass = new THREE.MeshLambertMaterial({ map: grassTexture() });
  const forest = new THREE.MeshLambertMaterial({ map: grassTexture('#5f8f4f') });
  const areaMat = {
    pitch: new THREE.MeshLambertMaterial({ map: grassTexture('#6fae5a') }),
    track: new THREE.MeshLambertMaterial({ map: trackTexture() }),
    park: grass,
    forest,
    plaza: paving,
    water: new THREE.MeshLambertMaterial({ color: 0x6fa8c8 }),
  };
  for (const ring of campus.meta.campusRings) addFlat(scene, ring, paving, 0.006);
  // 壓薄各層地表高度（0.006～0.030）防止 Z-fighting 同時不吃掉角色鞋底；羅馬廣場 0.012，草坪 0.018 自然浮現
  const ponds = [];
  for (const area of campus.areas) {
    if (area.kind === 'water') {
      ponds.push(addCampusPond(scene, area.poly));
      continue;
    }
    const y = area.kind === 'track' ? 0.024 : area.kind === 'pitch' ? 0.03 : area.kind === 'plaza' ? 0.012 : 0.018;
    addFlat(scene, area.poly, areaMat[area.kind] ?? paving, y);
  }
  addTrackDetails(scene, campus); // 操場：分道線、足球場標線、割草條紋、球門
  addRoads(scene, campus.roads, campus.meta.campusRings);
  // 道路標線：同一條路接成連續的線，路口、斑馬線與公車停靠區前正確斷開（src/logic/roadlines.js）
  const bays = busBays(campus.busStops ?? [], campus.roads);
  const lines = roadLines(campus.roads, campus.crossings, campus.signals ?? [], { busBays: bays });
  addRoadLines(scene, lines.filter((l) => l.color === 'curb'), 0.042); // 路緣石在標線下面
  addRoadLines(scene, lines.filter((l) => l.color !== 'curb'), 0.046);
  addCrossings(scene, campus.crossings ?? []);

  // 建築材質：校內紅磚，校外三種立面
  const roofMat = new THREE.MeshLambertMaterial({ map: roofTexture(), vertexColors: true });
  const campusTrim = new THREE.MeshLambertMaterial({ color: 0xe9e2d6, side: THREE.DoubleSide, vertexColors: true });
  const cityTrim = new THREE.MeshLambertMaterial({ color: 0xa9a49b, side: THREE.DoubleSide, vertexColors: true });
  const brick = brickFacade();
  const slateMat = new THREE.MeshLambertMaterial({ map: slateRoofTexture(), side: THREE.DoubleSide, vertexColors: true });
  // 夜間窗戶燈光：emissiveMap 只有窗戶，白天強度 0
  const nightMats = [];
  const withWindows = (mat, kind) => {
    mat.emissive.setHex(0xffffff);
    mat.emissiveMap = windowMask(kind);
    mat.emissiveIntensity = 0;
    nightMats.push(mat);
    return mat;
  };
  const CITY_FACADE_NAMES = ['cityTile', 'cityPlaster', 'cityGlass', 'cityRedBrick', 'cityGreenTile', 'cityWashStone', 'cityModernGrid'];
  const cityMats = cityFacades().map((map, i) => withWindows(new THREE.MeshLambertMaterial({ map, vertexColors: true }), CITY_FACADE_NAMES[i]));
  // 依參考照片的校內立面樣式
  const facadeTex = {
    historicBrick: historicBrickFacade(), adminBrick: adminBrickFacade(), auditoriumBrick: auditoriumBrickFacade(),
    modernTile: modernTileFacade(), ribbon: ribbonFacade(), titanium: titaniumFacade(),
    dorm: dormFacade(), dormMale: dormMaleFacade(), hall: hallFacade(), cream: creamFacade(), techBrick: techBrickFacade(), libraryBrick: libraryBrickFacade(),
    campusRedGrid: campusRedGridFacade(), chengBrick: chengBrickFacade(), zhengBrick: zhengBrickFacade(), qinBrick: qinBrickFacade(), puBrick: puBrickFacade(),
    verticalBrickPiers: verticalBrickPiersFacade(), salmonTower: salmonTowerFacade(),
    brickGym: brickGymFacade(), clinicBrick: clinicBrickFacade(), lezhiGray: lezhiGrayFacade(), zongheTower: zongheTowerFacade(),
    slateCorten: slateCortenFacade(), graniteBay: graniteBayFacade(),
  };
  const historicTrim = new THREE.MeshLambertMaterial({ color: 0xefe8dc, side: THREE.DoubleSide, vertexColors: true });
  const darkTrim = new THREE.MeshLambertMaterial({ color: 0x34373a, side: THREE.DoubleSide, vertexColors: true });
  const brickMat = withWindows(new THREE.MeshLambertMaterial({ map: facadeTex.historicBrick, vertexColors: true }), 'historicBrick');

  // 校外建築依立面樣式分三批合併，減少繪製次數；校內沒有代號的小建築也合併
  // 每棟建築一個固定色調，避免整排看起來一模一樣
  const CITY_TINTS = [[1, 1, 1], [1, 0.93, 0.86], [0.92, 0.95, 1], [1, 0.9, 0.9], [0.88, 0.88, 0.86], [0.95, 1, 0.92], [1, 0.97, 0.8], [0.8, 0.78, 0.76]];
  const tintFor = (id, strength = 1) => {
    const t = CITY_TINTS[Math.floor(seedOf(id) * CITY_TINTS.length) % CITY_TINTS.length];
    return t.map((v) => 1 - (1 - v) * strength);
  };
  const shopTex = shopfrontTexture();
  let shopMat = new THREE.MeshLambertMaterial({ map: shopTex, vertexColors: true, emissive: 0xffffff, emissiveMap: shopTex, emissiveIntensity: 0 });
  nightMats.push(shopMat); // 夜裡店面招牌亮起來
  const nmShopMats = nightMarketShopTextures().map((tex) => {
    const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
    nightMats.push(m);
    return m;
  });
  const nmUpperMats = nightMarketUpperFacades().map((map, i) =>
    withWindows(new THREE.MeshLambertMaterial({ map, vertexColors: true }), `nmUpper${i}`)
  );
  const nmBuilders = new Map();
  const nmEntries = [];
  const nmRoadPts = campus.roads
    .filter((r) => /師大路|龍泉街/.test(r.name ?? ''))
    .flatMap((r) => r.line ?? []);
  const cityBuilders = cityMats.map(() => new MassBuilder());
  const lockedCityBuilder = new MassBuilder();
  const campusMisc = new MassBuilder();
  const historicMisc = new MassBuilder();
  // 古蹟群附近沒有代號的小建築（校門門柱、警衛室）也用古蹟紅磚
  const adminPlace = places.find((p) => p.id === 'H101');
  // 校門：由兩間警衛室推出位置（src/logic/gate.js）；警衛室 OSM 沒有高度，改成一層樓
  const gate = findGate(campus.buildings, campus.meta.spawn);
  const gateFx = gate && gateFixtures(gate);
  const guardIds = new Set(gate?.houses.map((h) => h.id) ?? []);
  const libGuardHouse = campus.buildings.find((b) => b.id === 'w389641570');
  const parkingSpots = [];
  for (const x of campus.buildings) {
    if (x.campus && x.ref) continue;
    if (x.id === 'w389641570') continue;
    if (guardIds.has(x.id)) {
      addBuilding(historicMisc, { ...x, height: GUARD_HEIGHT, parts: undefined });
      continue;
    }
    if (x.campus && /停車場/.test(x.name ?? '')) {
      const cx = x.poly.reduce((s, p) => s + p[0], 0) / x.poly.length;
      const cz = x.poly.reduce((s, p) => s + p[1], 0) / x.poly.length;
      if (!parkingSpots.some((s) => Math.hypot(s.center[0] - cx, s.center[1] - cz) < 4)) {
        parkingSpots.push({ id: x.id, name: x.name, center: [cx, cz] });
      }
      continue;
    }
    const c = x.poly[0];
    const nearHistoric = adminPlace && Math.hypot(c[0] - adminPlace.center[0], c[1] - adminPlace.center[1]) < 90 && x.height < 15;
    if (x.campus && nearHistoric) addBuilding(historicMisc, x, { crenel: true });
    else if (x.campus) addBuilding(campusMisc, x);
    else if (buildingInPlayArea(x.poly)) {
      const nmSpec = nightMarketBuildingSpec(x);
      if (nmSpec) {
        const key = `${nmSpec.upperGroup}:${nmSpec.shopGroup}`;
        if (!nmBuilders.has(key)) nmBuilders.set(key, { upper: nmSpec.upperGroup, shop: nmSpec.shopGroup, bld: new MassBuilder() });
        addBuilding(nmBuilders.get(key).bld, x, { tint: tintFor(x.id, 0.35), shop: true });
        if ((nmSpec.landmark || nmSpec.hasBladeSign) && nmRoadPts.length > 0) {
          const cx = x.poly.reduce((s, p) => s + p[0], 0) / x.poly.length;
          const cz = x.poly.reduce((s, p) => s + p[1], 0) / x.poly.length;
          let bestPt = nmRoadPts[0];
          let bestD = Infinity;
          for (const rp of nmRoadPts) {
            const d = Math.hypot(rp[0] - cx, rp[1] - cz);
            if (d < bestD) { bestD = d; bestPt = rp; }
          }
          nmEntries.push({ building: x, spec: nmSpec, wall: entranceWall([x.poly], bestPt) });
        }
      } else {
        const idx = Math.floor(seedOf(x.id) * cityBuilders.length) % cityBuilders.length;
        addBuilding(cityBuilders[idx], x, { tint: tintFor(x.id), shop: true });
      }
    } else {
      addBuilding(lockedCityBuilder, x, { tint: [0.92, 0.93, 0.95] });
    }
  }
  const otherMeshes = cityBuilders.map((bld, i) => new THREE.Mesh(bld.build(), [cityMats[i], roofMat, cityTrim, slateMat, shopMat]));
  for (const { upper, shop, bld } of nmBuilders.values()) {
    otherMeshes.push(new THREE.Mesh(bld.build(), [nmUpperMats[upper], roofMat, cityTrim, slateMat, nmShopMats[shop]]));
  }
  if (nmEntries.length > 0) addNightMarketDetails(scene, nmEntries, nightMats);
  const lockedMat = new THREE.MeshLambertMaterial({ color: 0xc8cdd4, vertexColors: true });
  otherMeshes.push(new THREE.Mesh(lockedCityBuilder.build(), [lockedMat, roofMat, cityTrim, slateMat]));
  otherMeshes.push(new THREE.Mesh(campusMisc.build(), [new THREE.MeshLambertMaterial({ map: facadeTex.modernTile, vertexColors: true }), roofMat, campusTrim, slateMat]));
  otherMeshes.push(new THREE.Mesh(historicMisc.build(), [brickMat, roofMat, historicTrim, slateMat]));
  for (const m of otherMeshes) {
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  // 在地面標示已解鎖探索範圍邊界（半透明虛線框）
  {
    const { minX, maxX, minZ, maxZ } = PLAY_BOUNDS;
    const pts = [
      new THREE.Vector3(minX, 0.08, minZ),
      new THREE.Vector3(maxX, 0.08, minZ),
      new THREE.Vector3(maxX, 0.08, maxZ),
      new THREE.Vector3(minX, 0.08, maxZ),
      new THREE.Vector3(minX, 0.08, minZ),
    ];
    const borderGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const borderLine = new THREE.Line(borderGeo, new THREE.LineDashedMaterial({ color: 0xe85d3f, dashSize: 4, gapSize: 3, transparent: true, opacity: 0.7 }));
    borderLine.computeLineDistances();
    scene.add(borderLine);
  }
  // 穿廊：二樓樓板的底面（從下面看得到）＋一樓的柱子
  const soffitMat = new THREE.MeshLambertMaterial({ color: 0xd9d6cf, side: THREE.DoubleSide });
  for (const x of campus.buildings.filter((b) => b.open)) addFlat(scene, x.poly, soffitMat, x.clear - 0.01);
  for (const [px, pz] of campus.pillars ?? []) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 0.45), new THREE.MeshLambertMaterial({ color: 0xcfc8bb }));
    col.position.set(px, 1.7, pz);
    col.castShadow = true;
    scene.add(col);
  }

  // 街景
  const treePoints = tidyTrees([...(campus.trees ?? []), ...scatterTrees(campus.areas, 17)], campus.roads, {
    crossings: campus.crossings,
    excludePolys: dormRing ? [dormRing] : [],
  });
  const trees = addTrees(scene, treePoints, state.highQuality);
  addTreePits(scene, streetTrees(campus.trees ?? [], campus.roads, campus.areas)); // 行道樹的方形樹穴
  // 路燈：OSM 標記的路燈，加上沿主要道路每 28 公尺補一盞（兩側交錯）
  const extraLamps = [];
  for (const rd of campus.roads) {
    if (!['primary', 'secondary', 'tertiary'].includes(rd.kind)) continue;
    let carry = 0;
    let side = 1;
    for (let i = 1; i < rd.line.length; i++) {
      const [x1, z1] = rd.line[i - 1];
      const [x2, z2] = rd.line[i];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.1) continue;
      const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
      for (let d = carry; d < len; d += 28) {
        const off = side * (rd.width / 2 + 0.8);
        extraLamps.push([x1 + ((x2 - x1) * d) / len + nx * off, z1 + ((z2 - z1) * d) / len + nz * off]);
        side = -side;
      }
      carry = (carry - len) % 28;
      if (carry < 0) carry += 28;
    }
  }
  // 校內步道旁每 30 公尺一盞路燈（示意），晚上校園裡才不會一片黑
  const inCampus = (q) => campus.meta.campusRings.some((ring) => pointInPolygon(q, ring));
  for (const s of campusProps(campus.roads, (q) => isWalkable(grid, q) && !treePoints.some((t) => Math.abs(t[0] - q[0]) < 1.2 && Math.abs(t[1] - q[1]) < 1.2), inCampus, { spacing: 30, offset: 0.6 })) {
    if (!extraLamps.some((l) => Math.hypot(l[0] - s.p[0], l[1] - s.p[1]) < 12)) extraLamps.push(s.p);
  }
  const lamps = addLamps(scene, [...(campus.lamps ?? []), ...extraLamps]);
  // 紅綠燈改由 traffic.js 產生（會變色）
  // 圍牆：紅磚矮牆＋磚柱＋鐵欄杆；欄杆維持原本的畫法
  const brickTex = plainBrickTexture();
  addBarriers(scene, (campus.barriers ?? []).filter((b) => b.kind !== 'wall'));
  addBrickWalls(scene, (campus.barriers ?? []).filter((b) => b.kind === 'wall'), { brickTex });
  if (gate) addCampusGate(scene, gate, gateFx, { brickTex });
  const libraryGate = addLibraryGate(scene, libraryGateSpec(), { brickTex, guardHouse: libGuardHouse });
  // 宿舍區西側入口門柱（對應師大路側新開的 6 m 圍牆入口）
  for (const [px, pz] of [[55.7, 9.2], [56.3, 2.8]]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.3, 0.75), new THREE.MeshLambertMaterial({ map: brickTex }));
    col.position.set(px, 1.15, pz);
    col.castShadow = true;
    scene.add(col);
  }
  // 道路細節：停止線、機車停等區、車道線、紅線、人孔蓋、排水溝蓋（只畫出生點 450 公尺內）
  addRoadDetails(scene, campus, ([x, z]) => Math.hypot(x - campus.meta.spawn[0], z - campus.meta.spawn[1]) < 450);
  // 屋頂水塔、樓梯間：校外建築，加上平頂的校內建築（斜屋頂、穿廊不放）
  const flatCampus = (b) => b.campus && !b.open && (b.ref ? styleFor(b.ref, styles).roof === 'flat' : (b.roof ?? 'flat') === 'flat');
  addRooftops(scene, campus.buildings, state.highQuality, (b) => !b.campus || flatCampus(b));
  addVerticalSigns(scene, campus.buildings, campus.roads.filter((rd) => ['primary', 'secondary', 'tertiary', 'residential'].includes(rd.kind)), campus.meta.spawn);
  loadingText('載入路人、車輛與紅綠燈…');
  await modelReady;
  // 室外碰撞：建築外牆、水池、圍牆、樹幹、路燈、號誌桿、停放的機車、候車亭
  // 依街景照片加的建築配件（科工學院柱列、冷氣機、美術館門廊）；柱子和門廊也會擋路
  const mask = reachableMask(grid, campus.meta.spawn);
  // 入口：styles.json 有指定的照指定位置（可以好幾個門、各自進到哪一層）；
  // 沒有的用 OpenStreetMap 標的入口（entrances.json）；都沒有才自動找最靠近建築的走得到的位置
  for (const place of places) {
    const specs = styleFor(place.id, styles).doors ?? osmDoorsFor(place, osmEntrances.entrances, places);
    place.entrances = specs
      .map((d) => {
        const e = doorFromSpec(place.polys, d.near, grid, mask);
        return e && { ...e, name: d.name, floor: floorNum(d.floor), spawnPx: d.spawn ?? null };
      })
      .filter(Boolean);
    if (!place.entrances.length) {
      const e = entranceFor(grid, mask, place);
      if (e) place.entrances = [{ ...e, name: place.name, floor: null, spawnPx: null }];
    }
    place.entrance = place.entrances[0] ?? null; // 主要入口（存檔、離開建築、任務提示用）
  }
  // 街頭生活：車、機車、路人、公車站、YouBike（以校園為中心）；路人也走大馬路的人行道，幾棟樓門口有人站著聊天
  const reachable = (p) => {
    const c = worldToCell(grid, p);
    return !!c && !!mask[c[1] * grid.cols + c[0]];
  };
  const chatDoors = ['H101', 'H202', 'H201', 'H106', 'H207', 'H102', 'H203'].map((id) => placeById.get(id)?.entrance).filter(Boolean);
  const life = createStreetLife(scene, campus, {
    center: campus.meta.spawn, radius: 380, highQuality: state.highQuality, walkable: reachable, groupSpots: chatSpots(chatDoors, reachable), inCampus,
  });
  const extrasColliders = [];
  const acSpots = [];
  for (const place of places) {
    const st = styleFor(place.id, styles);
    if (!st.extras) continue;
    const ent = place.entrance;
    if (!ent) continue;
    const wall = entranceWall(place.polys, ent.pos);
    if (st.extras === 'colonnade') {
      const posts = colonnadePosts(wall);
      extrasColliders.push(...postColliders(posts));
      addColonnade(scene, wall, posts, Math.min(18, place.height));
    }
    if (st.extras === 'museumPortal') {
      const portal = museumPortal(wall);
      extrasColliders.push(...portal.colliders);
      const b = buildingByRef.get(place.id);
      const top = Math.max(...(b.parts ?? [b]).map((x) => x.height));
      addMuseumPortal(scene, wall, portal, (b.parts ?? [{ poly: b.poly, height: b.height }]).filter((x) => x.height >= top - 0.01).map((x) => ({ poly: x.poly, y: x.height })));
    }
    if (st.extras === 'libraryDetails') {
      addLibraryDetails(scene, buildingByRef.get(place.id), wall);
    }
    if (st.extras === 'zongheArcade') {
      // 鎖定綜合大樓面向和平東路之南側長牆（[127.3, -85] 附近）繪製 1 樓商店街與 2～3 樓彩繪裙樓
      const southWall = entranceWall(place.polys, [127.3, -85]);
      if (southWall) {
        const arc = zongheArcadeLayout(southWall);
        addZongheArcade(scene, southWall, arc);
        extrasColliders.push(...arc.colliders);
      }
    }
    if (st.extras === 'lezhiArcade') {
      const eastWall = entranceWall(place.polys, [35, -5]);
      if (eastWall) {
        const arc = lezhiArcadeLayout(eastWall);
        addLezhiArcade(scene, eastWall, arc);
        extrasColliders.push(...arc.colliders);
      }
    }
    if (st.extras === 'chengArcade') {
      const eastWall = entranceWall(place.polys, [50, 65]);
      if (eastWall) addChengArcade(scene, eastWall);
    }
    if (st.extras === 'colonnade' || st.extras === 'acUnits') {
      for (const poly of place.polys) acSpots.push(...acUnitSpots(poly, Math.min(place.height, 21.6), seedOf(place.id)));
    }
  }
  addAcUnits(scene, acSpots);
  const gateColliders = gate ? [...gateFx.pillars.map((p) => post(p, gateFx.pillarSize / 2 + 0.15)), boxCapsule(gateFx.folded.center, Math.atan2(gate.along[0], gate.along[1]), gateFx.folded.len + 0.5, 0.5)] : [];
  // 校內步道旁的長椅、垃圾桶、花台：走得到、不擋門口、不在斑馬線上、離樹 1.5 公尺以上
  const doorSpots = places.flatMap((pl) => (pl.entrances ?? []).map((e) => e.pos));
  // 步道與校內車道（大家走路的地方）上不放任何東西：長椅、停車架、灌木都要在路面外
  const offRoad = (clearance) => clearOfRoads(campus.roads, clearance);
  const benchFree = offRoad(0.6);
  const propSpots = campusProps(campus.roads, (q) => reachable(q) && benchFree(q)
    && !doorSpots.some((d) => Math.hypot(d[0] - q[0], d[1] - q[1]) < 5)
    && !campus.crossings.some((c) => Math.hypot(c.p[0] - q[0], c.p[1] - q[1]) < 6)
    && !treePoints.some((t) => Math.abs(t[0] - q[0]) < 1.5 && Math.abs(t[1] - q[1]) < 1.5)
    && !extraLamps.some((l) => Math.abs(l[0] - q[0]) < 1.8 && Math.abs(l[1] - q[1]) < 1.8),
  inCampus);
  const propColliders = addCampusProps(scene, propSpots);
  const benches = propSpots.filter((x) => x.kind === 'bench');
  const bikeStations = (campus.bikeStations ?? []).filter((s) => !inCampus(s.p));
  // 面向草地的建築牆腳種一排矮灌木（不擋門口）
  const lawns = campus.areas.filter((a) => a.kind === 'park').map((a) => a.poly);
  addLawnCurbs(scene, lawnCurbs(lawns, campus.roads)); // 草地邊緣的矮路緣石，步道穿過處斷開
  const hedgeFree = offRoad(0.8);
  propColliders.push(...addHedges(scene, hedgeSpots(places.flatMap((pl) => pl.polys), lawns, doorSpots, { blockers: campus.buildings.filter((b) => !b.open).map((b) => b.poly) }).filter((h) => hedgeFree(h.p))));
  // 臺師大和平校區校內不設腳踏車架、亦不騎乘腳踏車（僅保留校外馬路旁真實 YouBike 站點）；地下道已填平取消
  propColliders.push(...addShowcaseCars(scene, styles.showcase?.cars)); // 機械大樓旁的展示車
  const colliders = campusColliders(campus, { trees: treePoints, lamps: [...(campus.lamps ?? []), ...extraLamps], signals: [], capsules: [...life.staticColliders, ...gateColliders, ...extrasColliders, ...propColliders] });

  // 校內建築：每個地點一個網格，可點選、可變色
  const placeMeshes = [];
  const buildingById = new Map(campus.buildings.map((x) => [x.id, x]));
  const labels = new Map();
  for (const place of places) {
    place.style = styleFor(place.id, styles);
    const builder = new MassBuilder();
    const historic = place.style.facade === 'historicBrick';
    // 校內建築：同一種立面也依建築換窗型與色調
    // 古蹟與依街景做的立面（科工、機械、美術館）照原色，不套隨機色調
    const tint = historic || ['techBrick', 'slateCorten'].includes(place.style.facade) ? [1, 1, 1] : tintFor(place.id, 0.45);
    for (const id of place.buildingIds) addBuilding(builder, buildingById.get(id), { roof: place.style.roof, crenel: place.style.parapet === 'crenel', tint });
    const variant = Math.floor(seedOf(place.id + 'w') * 3);
    const tex = place.style.facade === 'modernTile' ? modernTileFacade(variant) : facadeTex[place.style.facade] ?? brick;
    const wallMat = withWindows(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }), place.style.facade === 'modernTile' ? `modernTile${variant}` : place.style.facade);
    // 美術館外牆整片深色，女兒牆也用深灰，不用白色壓頂
    const trim = historic ? historicTrim : place.style.facade === 'slateCorten' ? darkTrim : campusTrim;
    const mesh = new THREE.Mesh(builder.build(), [wallMat, roofMat, trim, slateMat]);
    place.wallMat = wallMat;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.placeId = place.id;
    scene.add(mesh);
    placeMeshes.push(mesh);
    place.mesh = mesh;

    const el = document.createElement('div');
    el.className = 'label';
    el.textContent = place.name;
    const label = new CSS2DObject(el);
    label.position.set(place.center[0], place.height + 4, place.center[1]);
    scene.add(label);
    labels.set(place.id, { el, label });
  }

  // 玩家（assets/people/ 的人物模型；載入失敗就用內建角色）
  const character = await createCharacter();
  const player = character.object;
  player.scale.setScalar(1);
  const start = save.player && isWalkable(grid, save.player) && !blocked(colliders, save.player, PLAYER_RADIUS) ? save.player : campus.meta.spawn;
  player.position.set(start[0], OUTDOOR_Y, start[1]);
  scene.add(player);

  // 路線與目的地標記
  let routeMesh = null;
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 5, 4),
    new THREE.MeshLambertMaterial({ color: COLORS.route, emissive: 0x6b2a00 }),
  );
  marker.rotation.x = Math.PI;
  marker.visible = false;
  marker.userData.animeSkip = true;
  scene.add(marker);

  // 入口：門口的黃色光圈，走進去按 E 進入室內
  const doorMarkers = [];
  const ringGeo = new THREE.RingGeometry(1.1, 1.5, 40);
  const beamGeo = new THREE.CylinderGeometry(1.3, 1.3, 3, 24, 1, true);
  beamGeo.translate(0, 1.5, 0);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  for (const place of places) {
    if (!place.entrance) continue;
    const lm = { brick: brickMat, trim: place.style.facade === 'historicBrick' ? historicTrim : campusTrim };
    place.entrances.forEach((e, i) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      g.add(ring, new THREE.Mesh(beamGeo, beamMat));
      g.position.set(e.pos[0], 0, e.pos[1]);
      scene.add(g);
      doorMarkers.push(g);
      // 入口門廊／雨遮與招牌（側門的招牌寫門的名字）；美術館與綜合大樓南側商店街改用專屬街景立面（scene/extras.js）
      const customFront = (place.style.extras === 'museumPortal' && i === 0) || (place.style.extras === 'zongheArcade' && e.pos[1] > -95);
      if (!customFront) scene.add(buildEntrance({ ...place, entrance: e, name: i === 0 ? place.name : e.name }, place.style, lm));
    });
    if (place.style.tower) scene.add(buildTower(place, place.style, lm));
  }
  // 地下停車場出入口：以採光棚、往下階梯與藍底「P 地下停車場」牌取代空白方塊，並設黃色光圈入口
  const parkingPlace = {
    id: 'PARKING',
    name: '地下停車場',
    category: '設施',
    style: { interior: { type: 'parking' } },
    entrances: [],
  };
  for (const spot of parkingSpots) {
    const [cx, cz] = spot.center;
    const doorPos = [cx + 5.2, cz];
    const entrance = { name: '地下停車場', pos: doorPos, facing: Math.PI / 2 };
    parkingPlace.entrances.push(entrance);
    parkingPlace.entrance ??= entrance;

    // 地下停車場入口小亭／電梯井造型：三面實體外牆包住＋屋頂雨遮＋正面玻璃門入口
    const booth = new THREE.Group();
    booth.position.set(cx, 0, cz);
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xdad4c8 });
    const plinthMat = new THREE.MeshLambertMaterial({ color: 0x8d9299 });
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x3b424c });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x8fc4dd, transparent: true, opacity: 0.48, side: THREE.DoubleSide });
    const roofMatBooth = new THREE.MeshLambertMaterial({ color: 0x5c646e });
    const stairDark = new THREE.MeshLambertMaterial({ color: 0x1e2228 });
    const stepMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    const W = 7.4;
    const D = 4.2;
    const H = 2.95;

    // 內部深色地面與往地下延伸的階梯
    const pit = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.12, D - 0.4), stairDark);
    pit.position.set(0, 0.04, 0);
    booth.add(pit);
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.2), stepMat);
      step.position.set(1.8 - s * 0.55, 0.12 - s * 0.06, 0);
      booth.add(step);
    }

    // 三面實體圍牆包住（西側背牆、南北兩側牆）＋ 基座踢腳線
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, H, D), wallMat);
    backWall.position.set(-W / 2 + 0.12, H / 2, 0);
    backWall.castShadow = backWall.receiveShadow = true;
    booth.add(backWall);
    for (const sz of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.68, 0.24), wallMat);
      sideWall.position.set(0, (H * 0.68) / 2, sz * (D / 2 - 0.12));
      sideWall.castShadow = sideWall.receiveShadow = true;
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, H * 0.24, 0.1), glassMat);
      sideGlass.position.set(0, H * 0.8, sz * (D / 2 - 0.12));
      const sideTop = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.12, 0.24), plinthMat);
      sideTop.position.set(0, H - (H * 0.12) / 2, sz * (D / 2 - 0.12));
      booth.add(sideWall, sideGlass, sideTop);
    }

    // 正面（東側 +x）：兩側門牆＋上方門楣＋中央雙開玻璃門框
    for (const sz of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.24, H, 1.05), wallMat);
      pier.position.set(W / 2 - 0.12, H / 2, sz * (D / 2 - 0.525));
      pier.castShadow = pier.receiveShadow = true;
      booth.add(pier);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, D - 2.0), plinthMat);
    lintel.position.set(W / 2 - 0.12, H - 0.36, 0);
    booth.add(lintel);
    // 玻璃門框與半透明感應門（正中間 2.1m 寬）
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.18, 2.05), glassMat);
    doorGlass.position.set(W / 2 - 0.16, 1.09, 0);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.22, 0.08), frameMat);
    doorFrame.position.set(W / 2 - 0.15, 1.11, 0);
    booth.add(doorGlass, doorFrame);

    // 小涼亭式雙層挑簷屋頂
    const eaves = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 0.16, D + 0.7), plinthMat);
    eaves.position.set(0, H + 0.08, 0);
    eaves.castShadow = true;
    const capRoof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.28, D + 0.2), roofMatBooth);
    capRoof.position.set(0, H + 0.28, 0);
    capRoof.castShadow = true;
    booth.add(eaves, capRoof);

    // 藍底「P 地下停車場」牌（掛在正面門楣上）
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 128;
    const sg = sc.getContext('2d');
    sg.fillStyle = '#1b4d89';
    sg.fillRect(0, 0, 512, 128);
    sg.strokeStyle = '#ffffff';
    sg.lineWidth = 6;
    sg.strokeRect(6, 6, 500, 116);
    sg.fillStyle = '#ffffff';
    sg.font = 'bold 54px "Microsoft JhengHei", sans-serif';
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';
    sg.fillText('P 地下停車場', 256, 66);
    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 3.0), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(W / 2 + 0.08, H - 0.34, 0);
    booth.add(sign);
    scene.add(booth);

    const g = new THREE.Group();
    g.position.set(doorPos[0], 0.04, doorPos[1]);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring, new THREE.Mesh(beamGeo, beamMat));
    scene.add(g);
    doorMarkers.push(g);
  }

  // 全室外場景統一轉為日系漫畫／動畫賽璐珞（MeshToonMaterial）＋深暖墨線輪廓（與主角畫風融合）
  const { matMap: animeMatMap } = stylizeAnimeScene(scene, { indoor: false });
  for (let i = 0; i < nightMats.length; i++) {
    if (animeMatMap.has(nightMats[i])) nightMats[i] = animeMatMap.get(nightMats[i]);
  }
  if (animeMatMap.has(shopMat)) shopMat = animeMatMap.get(shopMat);
  for (const place of places) {
    if (animeMatMap.has(place.wallMat)) place.wallMat = animeMatMap.get(place.wallMat);
  }

  // 室內狀態
  const runDetector = createRunDetector(300);
  let indoor = null; // { place, layout, scene, grid, exitMat, armed }
  let activeScene = scene;
  let lastHeading = 0;
  let nearDoor = null;

  // 小地圖
  const minimap = createMinimap({
    campus,
    places,
    pois,
    mini: $('minimap'),
    big: $('bigmap-canvas'),
    onWaypoint: (p) => {
      if (indoor) return toast('先離開室內再設定目的地');
      const path = findPath(grid, playerPos(), p);
      if (!path) return toast('那裡走不到');
      closeBigMap();
      setRoute(path, false);
      toast(`已設定目的地，約 ${Math.round(pathLength(path))} 公尺`);
    },
    onPlace: (place) => showMapCard(place),
    onPoi: (poi) => showPoiMapCard(poi),
    hasPlan: (place) => hasFloors(place),
  });
  $('bigmap-close').onclick = closeBigMap;
  // 大地圖圖例：建築類別顏色、生活機能、任務、目的地、自己
  $('bigmap-legend').innerHTML = [
    ...Object.entries(CATEGORY_COLORS).map(([k, c]) => `<div><i style="background:${c}"></i>${k}</div>`),
    '<div><i style="background:#fff;border:1.5px solid #2b3550;border-radius:1px"></i>有平面圖（點建築看）</div>',
    ...Object.values(POI_KINDS).map((k) => `<div><i class="dot" style="background:${k.color}"></i>${k.label}</div>`),
    '<div><i class="dot" style="background:#ffd23f"></i>任務地點</div>',
    '<div><i class="dot" style="background:#c04dd8"></i>目的地</div>',
    '<div><i style="background:#fff;clip-path:polygon(50% 0,100% 100%,50% 70%,0 100%)"></i>你</div>',
  ].join('');
  // 任務面板收合（記在這台裝置；窄螢幕預設收起來，不擋畫面）
  const questCollapsed = (() => { try { return localStorage.getItem('campus.questsCollapsed'); } catch { return null; } })();
  const setQuestsCollapsed = (on) => {
    $('quests').classList.toggle('is-collapsed', on);
    $('quest-toggle').setAttribute('aria-expanded', String(!on));
    try { localStorage.setItem('campus.questsCollapsed', on ? '1' : '0'); } catch { /* 不能存就算了 */ }
  };
  setQuestsCollapsed(questCollapsed === null ? innerWidth <= 720 : questCollapsed === '1');
  $('quest-toggle').onclick = () => setQuestsCollapsed(!$('quests').classList.contains('is-collapsed'));
  $('bigmap-in').onclick = () => minimap.zoomIn();
  $('minimap').onclick = () => openBigMap(); // 點小地圖打開大地圖
  $('route-cancel').onclick = () => clearRoute();
  $('bigmap-out').onclick = () => minimap.zoomOut();
  $('bigmap-me').onclick = () => minimap.centerOnPlayer();
  $('mapcard-close').onclick = () => {
    $('mapcard').hidden = true;
    minimap.clearSelection();
  };

  // 平面圖：大地圖的建築卡片、或在室內按「平面圖」（P）打開
  const planViewer = createPlanViewer({
    root: $('planview'),
    title: $('planview-title'),
    tabs: $('planview-tabs'),
    photoBox: $('planview-photo'),
    img: $('planview-img'),
    rooms: $('planview-rooms'),
    filter: $('planview-filter'),
    list: $('planview-list'),
    info: $('planview-info'),
    go: $('planview-go'),
    close: $('planview-close'),
    note: $('planview-note'),
    onGo: (place, floor, label) => goToRoom(place, floor, label),
  });
  function openPlan(place) {
    const here = indoor?.place === place && indoor.mode === 'floor' ? { floor: indoor.floor } : null;
    planViewer.open({
      place,
      floors: floorsOf(place),
      floor: here?.floor ?? (state.targetRoom?.placeId === place.id ? state.targetRoom.floor : undefined),
      // 有現場照片的樓層：assets/plans/<建築>-<樓層>.jpg（plans.json 有這一層才有照片）
      getPhoto: (f) => (plans.buildings[place.id]?.floors[floorLabel(f)] ? planPhoto(place.id, floorLabel(f)) : null),
      getRooms: (f) => floorDoors(floorData.buildings[place.id], f).map((d) => d.label),
      getDoors: (f) => floorDoors(floorData.buildings[place.id], f),
      here,
      target: state.targetRoom?.placeId === place.id ? state.targetRoom.label : null,
    });
  }
  /** 從平面圖選的房間：同一棟樓裡直接換到那一層，不然先走到那棟樓 */
  function goToRoom(place, floor, label) {
    state.targetRoom = { placeId: place.id, floor, floorLabel: floorLabel(floor), label, code: label };
    if (indoor?.place === place && indoor.mode === 'floor') {
      enterPlace(place, { floor, via: indoor.via });
      toast(`到 ${floorName(floor)} 找 ${label}（黃色的門）`);
      return;
    }
    if (indoor) exitIndoor(true);
    closeBigMap();
    selectPlace(place, true);
    routeToPlace(place, true);
    toast(`前往 ${place.name}，進門後會直接到 ${floorName(floor)}`);
  }
  function showMapCard(place) {
    $('mapcard').hidden = false;
    $('mapcard-title').textContent = `${place.name}`;
    $('mapcard-sub').textContent = place.summary;
    $('mapcard-plan').hidden = !hasFloors(place);
    $('mapcard-plan').onclick = () => openPlan(place);
    $('mapcard-go').onclick = () => {
      $('mapcard').hidden = true;
      if (indoor) exitIndoor(true);
      closeBigMap();
      selectPlace(place, true);
      routeToPlace(place, true);
    };
  }
  function showPoiMapCard(poi) {
    $('mapcard').hidden = false;
    $('mapcard-title').textContent = poi.name;
    $('mapcard-sub').textContent = `${poi.kindLabel}${poi.note ? `・${poi.note}` : ''}（資料來源：OpenStreetMap，實際營業與位置以現場為準）`;
    $('mapcard-plan').hidden = true;
    $('mapcard-go').onclick = () => {
      $('mapcard').hidden = true;
      if (indoor) exitIndoor(true);
      closeBigMap();
      routeToPoi(poi, true);
    };
  }
  $('btn-plan').onclick = () => indoor && openPlan(indoor.place);
  $('btn-map').onclick = () => (minimap.isBigOpen() ? closeBigMap() : openBigMap());
  $('prompt').onclick = () => interact();

  // 俯瞰時鏡頭中心不能拖出地圖
  controls.addEventListener('change', () => {
    if (!state.overview || indoor) return;
    const [x, z] = clampTarget([controls.target.x, controls.target.z], campus.meta.bounds, 20);
    const dx = x - controls.target.x;
    const dz = z - controls.target.z;
    if (dx || dz) {
      controls.target.x += dx;
      controls.target.z += dz;
      camera.position.x += dx;
      camera.position.z += dz;
    }
  });
  // 用了頂點顏色材質、但幾何沒有頂點顏色的網格（塔樓、門廊等）會畫成全黑：補上白色頂點顏色
  scene.traverse((o) => {
    if (!o.isMesh || !o.material?.vertexColors || o.geometry.attributes.color) return;
    const n = o.geometry.attributes.position.count;
    o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  });
  setFollowCamera(true);

  // ---------- 介面 ----------
  renderQuests();
  refreshLabels();
  $('loading').hidden = true;
  if (status === 'new') $('help').hidden = false;
  if (status === 'corrupt') toast('存檔損毀，已從頭開始');
  if (status === 'unavailable') toast('瀏覽器不允許儲存，進度不會保留');
  if (status === 'loaded' && state.visited.size) toast(`歡迎回來！已走過 ${state.visited.size} 棟建築`);
  setQuality(state.highQuality);
  if (new URLSearchParams(location.search).get('photo') === '1') {
    document.body.classList.add('photo-mode');
    $('help').hidden = true;
    const r = player.rotation.y;
    camera.position.set(player.position.x - Math.sin(r) * 14.5, 4.2, player.position.z - Math.cos(r) * 14.5);
    controls.target.set(player.position.x + Math.sin(r) * 5, 4.4, player.position.z + Math.cos(r) * 5);
    controls.update();
  }

  $('help-close').onclick = () => ($('help').hidden = true);
  $('btn-help').onclick = () => ($('help').hidden = false);
  const bgmCtrl = setupBgm();
  $('btn-view').onclick = () => setFollowCamera(state.overview);
  $('btn-quality').onclick = () => setQuality(!state.highQuality);
  $('btn-reset').onclick = () => {
    if (!confirm('確定要清除任務進度並回到起點嗎？')) return;
    if (indoor) exitIndoor(true);
    standUp();
    clearParkedBike();
    if (state.riding) setRiding(false);
    clearSave(safeStorage());
    state.visited.clear();
    player.position.set(campus.meta.spawn[0], OUTDOOR_Y, campus.meta.spawn[1]);
    clearRoute();
    closeInfo();
    renderQuests();
    refreshLabels();
    setFollowCamera(true);
    toast('已重新開始');
  };
  $('info-close').onclick = closeInfo;
  $('btn-route').onclick = () => state.selected && routeToPlace(state.selected, false);
  $('btn-walk').onclick = () => state.selected && routeToPlace(state.selected, true);

  // 搜尋
  const searchInput = $('search');
  const resultsEl = $('search-results');
  let results = [];
  let active = -1;
  /** 樓層顯示：1F、10F、B1 */
  const roomPrefixes = Object.keys(roomData.buildings);
  searchInput.addEventListener('input', () => {
    // 課表上的教室（誠306、一 1-2 本部 誠1-01）排在最前面
    const parsed = parseSchedule(searchInput.value, roomPrefixes);
    // 處室、系所（註冊組、英語學系…）：照校方分佈圖
    const units = parsed ? [] : searchUnits(floorData, searchInput.value, 4).filter((u) => placeById.has(u.placeId)).map((u) => ({ kind: 'unit', ...u }));
    // 生活機能點（ATM、便利商店、郵局、校內餐飲、公車站、YouBike）：離玩家近的排前面
    const poiHits = parsed ? [] : searchPois(pois, searchInput.value, { from: playerPos(), limit: 5 }).map((poi) => ({ kind: 'poi', poi }));
    results = [...(parsed ? [{ kind: 'room', parsed }] : []), ...units, ...searchPlaces(places, searchInput.value), ...poiHits];
    active = results.length ? 0 : -1;
    renderResults();
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      renderResults();
    } else if (e.key === 'Enter' && active >= 0) {
      choose(results[active]);
    } else if (e.key === 'Escape') {
      resultsEl.hidden = true;
      searchInput.blur();
    }
  });
  searchInput.addEventListener('blur', () => setTimeout(() => (resultsEl.hidden = true), 150));
  function renderResults() {
    resultsEl.innerHTML = '';
    if (!searchInput.value.trim()) {
      resultsEl.hidden = true;
      return;
    }
    if (!results.length) {
      resultsEl.innerHTML = '<li class="empty">找不到這個地點。可以試試：誠306、註冊組、圖書館、ATM、YouBike</li>';
    }
    results.forEach((p, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.innerHTML = `<span></span><span class="ref"></span>`;
      if (p.kind === 'unit') {
        li.children[0].textContent = p.label;
        li.children[1].textContent = `${placeById.get(p.placeId).name} ${floorName(p.floor)}`;
      } else if (p.kind === 'poi') {
        const d = Math.round(Math.hypot(p.poi.p[0] - playerPos()[0], p.poi.p[1] - playerPos()[1]));
        li.children[0].textContent = p.poi.name;
        li.children[1].textContent = `${p.poi.kindLabel} · 約 ${d}m`;
        const dot = document.createElement('i');
        dot.className = 'cat-dot';
        dot.style.background = p.poi.color;
        li.children[0].prepend(dot);
      } else if (p.kind === 'room') {
        const info = describeRoom(p.parsed, roomData, (id) => buildingByRef.get(id), floorData);
        li.children[0].textContent = info.ok ? `教室 ${info.code}` : info.title;
        li.children[1].textContent = info.ok ? info.lines.find((l) => l.startsWith('位置')).replace('位置：', '') : '課表查詢';
      } else {
        li.children[0].textContent = p.name;
        li.children[1].textContent = `${p.ref} · ${p.category}`;
        // 建築類別色點（跟大地圖的顏色一樣）
        const dot = document.createElement('i');
        dot.className = 'cat-dot';
        dot.style.background = CATEGORY_COLORS[p.category] ?? '#c2563e';
        li.children[0].prepend(dot);
      }
      li.onmousedown = () => choose(p);
      resultsEl.appendChild(li);
    });
    resultsEl.hidden = false;
  }
  function choose(place) {
    searchInput.value = '';
    resultsEl.hidden = true;
    searchInput.blur();
    if (place.kind === 'room') return showRoomCard(place.parsed);
    if (place.kind === 'unit') return showUnitCard(place);
    if (place.kind === 'poi') return showPoiCard(place.poi);
    selectPlace(place, true);
  }

  // 教室卡片：顯示課表教室在哪棟、幾樓，按「帶我去」就自動走到那棟，進門後直接到那一層
  function showRoomCard(parsed) {
    const info = describeRoom(parsed, roomData, (id) => buildingByRef.get(id), floorData);
    const card = $('roomcard');
    card.hidden = false;
    $('roomcard-title').textContent = info.title;
    $('roomcard-lines').innerHTML = '';
    for (const l of info.lines) {
      const li = document.createElement('li');
      li.textContent = l;
      $('roomcard-lines').appendChild(li);
    }
    const go = $('roomcard-go');
    go.hidden = !info.ok;
    go.onclick = () => {
      card.hidden = true;
      const place = placeById.get(info.placeId);
      if (!place) return;
      state.targetRoom = { placeId: info.placeId, floor: info.floor, floorLabel: info.floorLabel, serial: parsed.room.serial, code: info.code, label: info.code, autoEnter: true };
      if (indoor?.place === place && indoor.mode === 'floor') {
        enterPlace(place, { floor: info.floor, via: indoor.via });
        return;
      }
      if (indoor) exitIndoor(true);
      selectPlace(place, true);
      routeToPlace(place, true);
      toast(`前往 ${place.name}，進門後會直接帶你走到 ${info.code}`);
    };
  }
  $('roomcard-close').onclick = () => ($('roomcard').hidden = true);

  /** 處室卡片：在哪棟、幾樓，出處是校方分佈圖 */
  function showUnitCard(u) {
    const place = placeById.get(u.placeId);
    const entry = floorData.buildings[u.placeId];
    const card = $('roomcard');
    card.hidden = false;
    $('roomcard-title').textContent = u.label;
    $('roomcard-lines').innerHTML = '';
    for (const l of [`位置：${place.name} ${floorName(u.floor)}`, `出處：${floorData.sources[entry.source].title}${entry.source === 'plans' ? '（房間位置照現場平面圖，約略）' : '（樓層照圖，走廊配置是示意）'}`]) {
      const li = document.createElement('li');
      li.textContent = l;
      $('roomcard-lines').appendChild(li);
    }
    const go = $('roomcard-go');
    go.hidden = false;
    go.onclick = () => {
      card.hidden = true;
      const unitCode = u.label.split(/\s+/)[0] ?? u.label;
      state.targetRoom = { placeId: u.placeId, floor: u.floor, floorLabel: floorLabel(u.floor), label: u.label, code: unitCode, autoEnter: true };
      if (indoor?.place === place && indoor.mode === 'floor') {
        enterPlace(place, { floor: u.floor, via: indoor.via });
        return;
      }
      if (indoor) exitIndoor(true);
      selectPlace(place, true);
      routeToPlace(place, true);
      toast(`前往 ${place.name} ${floorName(u.floor)}，進門後會直接帶你走到 ${unitCode}`);
    };
  }

  /** 生活機能卡片（搜尋點選後顯示距離、來源與「帶我去」） */
  function showPoiCard(poi) {
    const card = $('roomcard');
    card.hidden = false;
    $('roomcard-title').textContent = poi.name;
    $('roomcard-lines').innerHTML = '';
    const d = Math.round(Math.hypot(poi.p[0] - playerPos()[0], poi.p[1] - playerPos()[1]));
    for (const l of [
      `類型：${poi.kindLabel}${poi.note ? `（${poi.note}）` : ''}`,
      `距離目前位置約 ${d} 公尺`,
      '資料來源：© OpenStreetMap 貢獻者（實際位置與營業狀況以現場為準）',
    ]) {
      const li = document.createElement('li');
      li.textContent = l;
      $('roomcard-lines').appendChild(li);
    }
    const go = $('roomcard-go');
    go.hidden = false;
    go.onclick = () => {
      card.hidden = true;
      if (indoor) exitIndoor(true);
      routeToPoi(poi, true);
    };
  }

  // 鍵盤
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      state.keys.add(k);
      if (!e.repeat) runDetector.keyDown(k, performance.now());
      if (k !== 'shift') state.autoWalk = false;
      if (k.startsWith('arrow')) e.preventDefault();
    }
    if (k === 'v' && !indoor) setFollowCamera(state.overview);
    if (k === 'e' && !e.repeat) interact();
    if (k === 'm' && !e.repeat) (minimap.isBigOpen() ? closeBigMap() : openBigMap());
    if (e.key === '/' && !e.repeat) {
      e.preventDefault();
      searchInput.focus(); // 「/」跳到搜尋框
    }
    if (k === 'p' && !e.repeat && indoor && hasFloors(indoor.place)) (planViewer.isOpen() ? planViewer.close() : openPlan(indoor.place));
    if (k === 'h') $('help').hidden = !$('help').hidden;
    if (k === 'b' && !e.repeat) $('btn-bgm')?.click();
    if (k === 't' && !e.repeat) $('btn-time').click();
    // 走廊裡換樓層：PageUp／PageDown，或 Q（下樓）／R（上樓）
    if (indoor?.mode === 'floor' && !e.repeat && ['pageup', 'r', 'pagedown', 'q'].includes(k)) {
      e.preventDefault();
      stepFloor(k === 'pageup' || k === 'r' ? 1 : -1);
    }
    if (k === 'escape') {
      if (planViewer.isOpen()) return planViewer.close(); // 先關平面圖，大地圖留著
      closeBigMap();
      closeInfo();
      $('help').hidden = true;
      $('roomcard').hidden = true;
    }
  });
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    state.keys.delete(k);
    runDetector.keyUp(k);
  });
  addEventListener('blur', () => {
    state.keys.clear();
    runDetector.reset();
  });

  // 點擊：區分「點一下」與「拖曳轉視角」
  const raycaster = new THREE.Raycaster();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (indoor) {
      const p = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return;
      const path = findPath(indoor.grid, playerPos(), [p.x, p.z]);
      if (path) setRoute(path, true, true);
      return;
    }
    const hit = raycaster.intersectObjects([...placeMeshes, ...otherMeshes, ground], false)[0];
    if (!hit) return;
    const id = hit.object.userData.placeId;
    if (id) {
      selectPlace(placeById.get(id), false);
    } else {
      const target = [hit.point.x, hit.point.z];
      const path = findPath(grid, playerPos(), target);
      if (path) setRoute(path, true);
      else toast('那裡走不到');
    }
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    labelRenderer.setSize(innerWidth, innerHeight);
  });

  // ---------- 主迴圈 ----------
  const clock = new THREE.Clock();
  let reachTimer = 0;
  let saveTimer = 0;
  let prevOutdoorPos = playerPos();
  let redLightCooldownUntil = 0;
  let vehicleHitCooldownUntil = 0;
  let scoldCount = 0;
  const trafficZones = life.signalZones();
  // 效能偵測：開場 4 秒平均 FPS 太低就自動改成省電模式
  const perf = { frames: 0, time: 0, checked: false };
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.2); // 分頁切回來時不要一次暴衝
    const before = player.position.clone();
    // 低幀率時分段移動，每段最多 0.05 秒，避免一步跨過牆
    for (let left = dt; left > 1e-6; left -= 0.05) updateMovement(Math.min(left, 0.05));
    if (!indoor) {
      const nowMs = performance.now();
      const curPos = playerPos();
      const redHit = nowMs >= redLightCooldownUntil
        ? checkRedLightViolation({ pos: curPos, prevPos: prevOutdoorPos, zones: trafficZones, clockT: life.trafficClock(), riding: state.riding })
        : null;
      if (redHit) {
        redLightCooldownUntil = nowMs + 3500;
        state.autoWalk = false;
        const [rx, rz] = moveCircle(colliders, redHit.retreatPos, [0, 0], PLAYER_RADIUS);
        player.position.set(rx, OUTDOOR_Y, rz);
        prevOutdoorPos = [rx, rz];
        toast('紅燈停！請退回斑馬線外等候綠燈');
        showSubtitle('交通安全提醒', state.riding ? '騎 YouBike 也要看紅綠燈喔！請先退回斑馬線外等候綠燈。' : '紅燈停、綠燈行！和平東路車很多，請退回斑馬線外等綠燈再過。');
      } else {
        prevOutdoorPos = curPos;
      }
      if (nowMs >= vehicleHitCooldownUntil) {
        const vHit = hitMovingVehicle(playerPos(), life.movingVehicles());
        if (vHit) {
          vehicleHitCooldownUntil = nowMs + 3500;
          tryMove(vHit.push[0], vHit.push[1]);
          prevOutdoorPos = playerPos();
          const scold = pickTrafficScold(vHit.vehicle.kind, { riding: state.riding, count: scoldCount++ });
          showSubtitle(scold.speaker, scold.text);
        }
      }
    }
    const moved = Math.hypot(player.position.x - before.x, player.position.z - before.z);
    state.moving = dt > 0 && moved / dt > 0.2;
    character.update(dt, dt > 0 ? moved / dt : 0);
    if (!indoor) life.update(dt, playerPos(), [camera.position.x, camera.position.z]);
    if (!indoor) for (const pond of ponds) pond.update(dt);
    if (!indoor) libraryGate.update(dt, playerPos());
    if (!indoor && reachTimer === 0) trees.hideNear(camera.position);
    // 前 2 秒是載入與著色器編譯，不算進效能偵測
    perf.warm = (perf.warm ?? 0) + dt;
    if (!perf.checked && perf.warm > 2) {
      perf.frames++;
      perf.time += dt;
      if (perf.time > 4) {
        perf.checked = true;
        if (perf.frames / perf.time < 24 && state.highQuality) {
          setQuality(false);
          toast('畫面較不順，已自動切換為省電模式');
        }
      }
    }
    // 跟隨視角：相機與玩家同步平移
    if (!state.overview) {
      const delta = player.position.clone().sub(before);
      camera.position.add(delta);
      controls.target.add(delta);
    }
    // 只在按前進或自動走路時把鏡頭帶到背後；側移、後退時鏡頭不動，角色才不會繞圈打轉
    if (!state.overview && moved > 0.01 && shouldFollow(lastInput) && performance.now() / 1000 - lastDrag > 1.5) followBehind(dt);
    controls.update();
    if (!state.overview && !indoor) avoidOcclusion();
    for (const d of doorMarkers) d.children[0].scale.setScalar(1 + Math.sin(clock.elapsedTime * 4) * 0.08);

    if (marker.visible) {
      marker.position.y = (marker.userData.baseY ?? 10) + Math.sin(clock.elapsedTime * 3) * 1.2;
      marker.rotation.y += dt * 1.5;
    }
    reachTimer += dt;
    if (reachTimer > 0.25) {
      reachTimer = 0;
      if (!indoor) {
        checkArrival();
        refreshLabels();
      }
      updatePrompt();
      if (state.selected) updateDistance();
    }
    saveTimer += dt;
    if (saveTimer > 3) {
      saveTimer = 0;
      persist();
    }
    if (indoor) checkExit();
    if (!indoor) lastHeading = controls.getAzimuthalAngle();
    if (reachTimer === 0) {
      applyDaytime();
      const now = new Date();
      const hh = hourOverride ?? now.getHours() + now.getMinutes() / 60;
      $('hud-time').textContent = `${String(Math.floor(hh) % 24).padStart(2, '0')}:${String(Math.floor((hh % 1) * 60)).padStart(2, '0')}`;
    }
    const nq = nextQuest(quests, state.visited);
    if (state.route && !indoor) $('route-dist').textContent = routeHint(remainingLength(playerPos(), state.route));
    minimap.draw({
      player: indoor ? (indoor.via ?? indoor.place.entrance).pos : playerPos(),
      facing: indoor ? (indoor.via ?? indoor.place.entrance).facing : player.rotation.y,
      heading: lastHeading,
      route: indoor ? null : state.route,
      target: indoor ? null : state.route?.length ? state.route.at(-1) : state.selected?.center ?? null,
      quests: nq ? nq.targets.filter((id) => !state.visited.has(id)).map((id) => placeById.get(id)?.entrance?.pos ?? placeById.get(id)?.center).filter(Boolean) : [],
      indoor: !!indoor,
    });
    renderer.render(activeScene, camera);
    if (!indoor) labelRenderer.render(scene, camera);
  });
  addEventListener('pagehide', persist);

  // 測試與除錯用（E2E 測試透過它讀取狀態）
  window.__campus = { scene, camera, controls, state, player, grid, places, quests, isWalkable: (p) => isWalkable(grid, p), enter: (id) => enterPlace(placeById.get(id)), setHour: (h) => { hourOverride = h; applyDaytime(); }, exit: () => exitIndoor(), get indoor() { return indoor; } };

  // 手機虛擬搖桿（觸控裝置才出現）：推多遠走多快的方向、推到底就跑
  const stick = { x: 0, y: 0, mag: 0 };
  if (matchMedia('(pointer: coarse)').matches) {
    const pad = $('joystick');
    const knob = pad.querySelector('i');
    pad.hidden = false;
    let id = null;
    const R = 46;
    const move = (e) => {
      const r = pad.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      Object.assign(stick, stickVector(dx, dy, R));
      const k = Math.min(1, R / (Math.hypot(dx, dy) || 1));
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    };
    pad.addEventListener('pointerdown', (e) => {
      if (!$('quests').classList.contains('is-collapsed')) setQuestsCollapsed(true); // 開始走路就把任務面板收起來
      id = e.pointerId;
      try { pad.setPointerCapture(id); } catch { /* 有些瀏覽器的合成事件不能 capture，照樣可以用 */ }
      move(e);
    });
    pad.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      Object.assign(stick, { x: 0, y: 0, mag: 0 });
      knob.style.transform = '';
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }

  // ---------- 函式 ----------
  // 移動時鏡頭慢慢轉到角色身後，保持高度與距離
  function followBehind(dt) {
    const tgt = controls.target;
    const off = camera.position.clone().sub(tgt);
    const flat = Math.hypot(off.x, off.z);
    const a = followYaw(Math.atan2(off.x, off.z), player.rotation.y, dt);
    camera.position.set(tgt.x + Math.sin(a) * flat, camera.position.y, tgt.z + Math.cos(a) * flat);
  }

  let standLockUntil = 0;
  function sitOnBench(hit) {
    state.autoWalk = false;
    state.sitting = { returnPos: playerPos() };
    player.position.set(hit.seatPos[0], OUTDOOR_Y, hit.seatPos[1]);
    player.rotation.y = hit.seatHeading;
    character.setMode?.('sit');
    updatePrompt();
  }

  function standUp() {
    if (!state.sitting) return;
    const [rx, rz] = state.sitting.returnPos;
    player.position.set(rx, OUTDOOR_Y, rz);
    state.sitting = null;
    standLockUntil = performance.now() + 140;
    character.setMode?.(state.riding ? 'ride' : 'normal');
    updatePrompt();
  }

  let parkedBike = null;
  function clearParkedBike() {
    if (!parkedBike) return;
    scene.remove(parkedBike.mesh);
    parkedBike = null;
  }

  function parkBikeHere() {
    clearParkedBike();
    const spot = parkedBikeSpot(playerPos(), player.rotation.y);
    const bike = createYouBikeMesh();
    bike.group.position.set(spot.p[0], OUTDOOR_Y, spot.p[1]);
    bike.group.rotation.y = spot.heading;
    scene.add(bike.group);
    parkedBike = { p: spot.p, heading: spot.heading, mesh: bike.group };
  }

  function setRiding(on, stationName = '', { park = false } = {}) {
    state.riding = on;
    character.setMode?.(on ? 'ride' : 'normal');
    if (on) {
      clearParkedBike();
      toast(stationName ? `已借用 YouBike（${stationName}），按 E 可停放下車` : '已騎上 YouBike，按 E 可停放下車');
    } else if (park) {
      parkBikeHere();
      toast('已將 YouBike 停放在旁，靠近按 E 可再騎乘');
    } else {
      clearParkedBike();
      toast(stationName ? `已歸還 YouBike（${stationName}）` : '已下車');
    }
    updatePrompt();
  }

  // E 鍵 / 提示按鈕：門口就進去，室內靠近出口就出來
  function interact() {
    if (indoor) {
      const d = Math.hypot(player.position.x - indoor.layout.exit[0], player.position.z - indoor.layout.exit[1]);
      const door = indoor.mode === 'floor' && nearestDoor(indoor.layout, playerPos());
      if (door) return enterClassroom(door);
      if (d < 2.5) return leaveRoom();
      toast(indoor.layout.type === 'plan' ? '房間可以直接走進去；左邊的樓層按鈕或 Q／R 換樓層，綠色地墊是出口' : indoor.mode === 'floor' ? '走到教室門口按 E 進教室；左邊的樓層按鈕可以換樓層' : '走到綠色出口地墊就能離開');
      return;
    }
    const pos = playerPos();
    const nearBikeStation = nearestBikeStation(pos, bikeStations);
    const nearParked = state.riding ? null : nearestParkedBike(pos, parkedBike);
    const nearBench = state.riding ? null : nearestBench(pos, benches);
    const w = life.nearestWalker(pos);
    const action = promptForOutdoor({
      nearDoor,
      nearWalker: w,
      sitting: !!state.sitting,
      riding: state.riding,
      moving: !!state.moving,
      nearBikeStation,
      nearParkedBike: nearParked,
      nearBench,
    });
    if (!action) return;
    if (action.kind === 'stand') return standUp();
    if (action.kind === 'door') return enterPlace(nearDoor.place, { via: nearDoor.entrance });
    if (action.kind === 'rideBike') return setRiding(true, nearBikeStation.station.name);
    if (action.kind === 'returnBike') return setRiding(false, nearBikeStation.station.name);
    if (action.kind === 'dismount') return setRiding(false, '', { park: true });
    if (action.kind === 'remount') return setRiding(true);
    if (action.kind === 'sit') return sitOnBench(nearBench);
    if (action.kind === 'talk' && w) {
      const nq = nextQuest(quests, state.visited);
      const line = pickLine(tips, { npcSeed: w.seed, talkCount: w.talkCount++, gender: w.gender, quest: nq });
      life.talk(w, 6);
      showSubtitle(line.speaker, line.text);
    }
  }

  let subtitleTimer = null;
  function showSubtitle(speaker, text) {
    const el = $('subtitle');
    el.innerHTML = '<b></b>：<span></span>';
    el.querySelector('b').textContent = speaker;
    el.querySelector('span').textContent = text;
    el.hidden = false;
    clearTimeout(subtitleTimer);
    subtitleTimer = setTimeout(() => (el.hidden = true), 6000);
  }

  function updatePrompt() {
    const el = $('prompt');
    if (indoor?.layout.type === 'plan') {
      // 顯示現在在哪一間；走進目標房間就算到了
      const room = roomAt(indoor.layout, playerPos());
      const label = room ? [room.code, room.name].filter(Boolean).join(' ') : '';
      $('room-type').textContent = label ? `現在在：${label}` : indoor.layout.notes;
      if (label && state.targetRoom?.placeId === indoor.place.id && state.targetRoom.label === label) {
        toast(`到了！${label}`);
        state.targetRoom = null;
      }
    }
    if (indoor) {
      const door = indoor.mode === 'floor' && nearestDoor(indoor.layout, playerPos());
      if (door) {
        el.hidden = false;
        el.innerHTML = '<kbd>E</kbd> 進入 <b></b>';
        el.querySelector('b').textContent = door.code;
        return;
      }
      const d = Math.hypot(player.position.x - indoor.layout.exit[0], player.position.z - indoor.layout.exit[1]);
      el.hidden = d > 2.5;
      el.innerHTML = indoor.mode === 'classroom' ? '<kbd>E</kbd> 回到走廊' : '<kbd>E</kbd> 離開';
      return;
    }
    const pos = playerPos();
    nearDoor = null;
    let best = ENTER_DISTANCE;
    for (const p of [...places, parkingPlace]) {
      for (const e of p.entrances ?? []) {
        const d = Math.hypot(e.pos[0] - pos[0], e.pos[1] - pos[1]);
        if (d < best) {
          best = d;
          nearDoor = { place: p, entrance: e };
        }
      }
    }
    const nearBikeStation = nearestBikeStation(pos, bikeStations);
    const nearParked = state.riding ? null : nearestParkedBike(pos, parkedBike);
    const nearBench = state.riding ? null : nearestBench(pos, benches);
    const action = promptForOutdoor({
      nearDoor,
      nearWalker: life.nearestWalker(pos),
      sitting: !!state.sitting,
      riding: state.riding,
      moving: !!state.moving,
      nearBikeStation,
      nearParkedBike: nearParked,
      nearBench,
    });
    if (action) {
      el.hidden = false;
      el.innerHTML = action.detail ? `<kbd>E</kbd> ${action.label} <b></b>` : `<kbd>E</kbd> ${action.label}`;
      if (action.detail) el.querySelector('b').textContent = action.detail;
    } else {
      el.hidden = true;
    }
  }

  async function fade(fn) {
    const f = $('fade');
    f.classList.add('fade--on');
    await new Promise((r) => setTimeout(r, 260));
    fn();
    await new Promise((r) => requestAnimationFrame(() => r()));
    f.classList.remove('fade--on');
  }

  // 教學大樓（課表有大樓代號的）：進門是 1 樓走廊，可以換樓層、走進教室
  // 有樓層的大樓：分佈圖上有的照圖畫門牌；只知道大樓代號的用示意編號
  const hasFloors = (place) => buildingByRef.has(place.id) && (floorData.buildings[place.id] || prefixOf(roomData, place.id));
  function floorsOf(place) {
    const b = buildingByRef.get(place.id);
    const list = floorList(floorData.buildings[place.id], floorsFromHeight(b.height));
    const t = state.targetRoom?.placeId === place.id ? state.targetRoom.floor : null;
    return t !== null && !list.includes(t) ? [...list, t].sort((x, y) => x - y) : list;
  }
  function floorLayoutFor(place, floor, spawnPx = null) {
    const plan = plans.buildings[place.id]?.floors[floorLabel(floor)];
    if (plan) return planLayout(place, floor, spawnPx ? { ...plan, spawn: spawnPx } : plan);
    const prefix = prefixOf(roomData, place.id);
    const b = buildingByRef.get(place.id);
    const xs = b.poly.map((p) => p[0]);
    const zs = b.poly.map((p) => p[1]);
    const length = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    const tr = state.targetRoom?.placeId === place.id && state.targetRoom.floor === floor ? state.targetRoom : null;
    const entry = floorData.buildings[place.id];
    const common = { floor, floorLabel: floorLabel(floor), floors: floorsOf(place), buildingName: place.name, length, seed: seedOf(place.id) + floor * 0.01 };
    if (entry) {
      const entries = floorDoors(entry, floor);
      // 課表上的教室不在分佈圖的這一層（例如圖上沒列）時，補一扇門，帶路才有終點
      if (tr && !entries.some((e) => e.label === tr.label)) entries.push({ kind: 'room', label: tr.label });
      return buildFloorLayout({ ...common, entries, targetLabel: tr?.label ?? null });
    }
    return buildFloorLayout({ ...common, prefix, known: knownSerials(roomData, prefix, floor), target: tr?.serial ?? null });
  }

  /** 照現場平面圖的一層：房間可以直接走進去 */
  function planLayout(place, floor, plan) {
    const L = buildPlanFloor(plan);
    const tr = state.targetRoom?.placeId === place.id && state.targetRoom.floor === floor ? state.targetRoom : null;
    const w = L.bounds.maxX - L.bounds.minX;
    const d = L.bounds.maxZ - L.bounds.minZ;
    return {
      ...L, type: 'plan', title: `${place.name} ${floorName(floor)}`, floorLabel: floorLabel(floor), floors: floorsOf(place),
      notes: '房間照現場平面圖（位置與大小約略）', exitLabel: floor === 1 || floor === 1001 ? '出口' : '樓梯口', targetLabel: tr?.label ?? null,
      width: w, depth: d, height: 2.6,
      corridor: styleFor(place.id, styles).interior.corridor ?? 'white', // 走廊樣式（依現場照片；mixed＝同一棟兩種都有）
      placeId: place.id,
    };
  }

  /** via：從哪個門進來（決定進到哪一層、出生在哪、離開時回到哪個門） */
  function enterPlace(place, { floor = null, spawn = null, via = null } = {}) {
    if (!place?.entrance) return;
    if (indoor && floor === null) return;
    standUp();
    if (state.riding) setRiding(false, '', { park: true });
    const multi = hasFloors(place);
    const door = via ?? indoor?.via ?? place.entrance;
    const startFloor = floor ?? (state.targetRoom?.placeId === place.id ? state.targetRoom.floor : door.floor ?? 1);
    const layout = multi
      ? floorLayoutFor(place, startFloor, floor === null && door.floor === startFloor ? door.spawnPx : null)
      : buildInterior(place.style.interior.type ?? interiorTypeFor(place), { ...place.style.interior, seed: seedOf(place.id) });
    openIndoor(place, layout, { mode: multi ? 'floor' : 'room', floor: multi ? startFloor : null, spawn, via: door });
  }

  /** 走進走廊上的某間教室（示意教室，出口回到同一扇門前） */
  function enterClassroom(door) {
    const variants = ['rows', 'rows', 'groups', 'ushape', 'tiered', 'computer'];
    const s = seedOf(door.code);
    const unitType = door.kind === 'unit' ? unitInterior(door.code) : 'classroom';
    if (!unitType) return toast(`${door.code}：這裡不能進去`);
    const layout = unitType === 'classroom'
      ? buildInterior('classroom', { variant: variants[Math.floor(s * variants.length) % variants.length], seed: s, title: door.kind === 'unit' ? door.code : `${door.code} 教室` })
      : buildInterior(unitType, { seed: s, title: door.code });
    const back = { place: indoor.place, floor: indoor.floor, door };
    openIndoor(indoor.place, layout, { mode: 'classroom', back });
    if (state.targetRoom?.code === door.code) {
      setTimeout(() => toast(`到了！${door.code}（室內是示意）`), 500);
      state.targetRoom = null;
    }
  }

  function openIndoor(place, layout, { mode, floor = null, spawn = null, back = null, via = null }) {
    const built = layout.type === 'plan' ? buildPlanScene(layout, state.highQuality) : buildInteriorScene(layout, state.highQuality);
    if (built.exitMat) built.exitMat.userData = { ...(built.exitMat.userData ?? {}), animeSkip: true };
    stylizeAnimeScene(built.scene, { indoor: true });
    const plan = layout.type === 'plan' && planObstacles(layout);
    const old = indoor;
    fade(() => {
      if (old) old.scene.traverse((o) => o.geometry?.dispose?.());
      clearRoute();
      closeInfo();
      // 進入建築也算抵達
      if (!state.visited.has(place.id)) {
        const { visited, newlyCompleted } = visitPlace(quests, state.visited, place.id);
        state.visited = visited;
        renderQuests();
        if (newlyCompleted.length) setTimeout(() => toast(`任務完成：${newlyCompleted.map((q) => q.title).join('、')}`), 600);
      }
      indoor = {
        place,
        layout,
        mode,
        floor,
        back,
        via: via ?? old?.via ?? place.entrance,
        scene: built.scene,
        exitMat: built.exitMat,
        spinners: built.spinners,
        grid: plan ? createGrid(layout.bounds, 0.25, plan.polygons, plan.lines) : createGrid(interiorBounds(layout), 0.25, interiorObstacles(layout)),
        colliders: plan ? createColliders(plan) : roomColliders(interiorObstacles(layout), interiorBounds(layout)),
        armed: false,
      };
      built.scene.add(player);
      player.scale.setScalar(1);
      const sp = spawn ?? layout.spawn;
      player.position.set(sp[0], 0, sp[1]);
      player.rotation.y = Math.PI; // 面向房間裡面（-z）
      activeScene = built.scene;
      labelRenderer.domElement.hidden = true;
      state.overview = false;
      controls.minDistance = 3;
      controls.maxDistance = Math.max(layout.width, layout.depth) * 1.6;
      controls.target.set(player.position.x, 1, player.position.z);
      camera.position.set(player.position.x, layout.height + 5, player.position.z + 9);
      controls.update();
      $('room-banner').hidden = false;
      $('room-name').textContent = mode === 'floor' ? `${place.name} ${floorName(floor)}` : mode === 'classroom' ? layout.title : place.name;
      $('room-type').textContent = mode === 'floor' ? layout.notes : `${layout.title}（示意）`;
      $('btn-plan').hidden = !hasFloors(place);
      renderFloorBar();
      if (state.targetRoom?.placeId === place.id && state.targetRoom.floor === floor && state.targetRoom.autoEnter) {
        const tr = state.targetRoom;
        tr.autoEnter = false;
        let targetPt = null;
        if (layout.type === 'plan') {
          const rm = layout.rects.find(
            (r) =>
              r.kind === 'R' &&
              ([r.code, r.name].filter(Boolean).join(' ') === tr.label ||
                (r.code && (r.code === tr.code || tr.label.startsWith(r.code))))
          );
          if (rm) targetPt = [(rm.x0 + rm.x1) / 2, (rm.z0 + rm.z1) / 2];
        } else if (layout.doors?.length) {
          const door = layout.doors.find(
            (d) => d.code === tr.code || d.label === tr.label || (d.code && tr.label.startsWith(d.code))
          );
          if (door) targetPt = doorFront(door);
        }
        if (targetPt) {
          const indoorPath = findPath(indoor.grid, playerPos(), targetPt);
          if (indoorPath) {
            setRoute(indoorPath, true, true);
            toast(`已進入 ${place.name}，正在帶你走到 ${tr.code || tr.label}`);
          }
        }
      }
      persist();
    });
  }

  // 樓層按鈕：在教學大樓的走廊裡才出現
  function renderFloorBar() {
    const bar = $('floor-bar');
    bar.innerHTML = '';
    if (indoor?.mode !== 'floor') {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    // 主樓由高到低，TD 區（科工大樓東南側矮樓）排在下面
    const fl = indoor.layout.floors;
    for (const f of [...fl.filter((x) => x < 1000).reverse(), ...fl.filter((x) => x > 1000).reverse()]) {
      const btn = document.createElement('button');
      btn.className = 'floor-bar__btn';
      btn.textContent = floorName(f);
      if (f === indoor.floor) btn.setAttribute('aria-current', 'true');
      if (state.targetRoom?.placeId === indoor.place.id && state.targetRoom.floor === f) btn.classList.add('floor-bar__btn--target');
      btn.onclick = () => changeFloor(f);
      bar.appendChild(btn);
    }
  }

  function changeFloor(f) {
    if (indoor?.mode !== 'floor' || f === indoor.floor || !indoor.layout.floors.includes(f)) return;
    // 照平面圖的大樓用該層平面圖上的出生點（樓梯口）；示意走廊從電梯旁出來
    enterPlace(indoor.place, { floor: f, spawn: plans.buildings[indoor.place.id] ? null : [3.2, indoor.layout.depth / 2 - 1.5] });
  }
  /** 上一層／下一層（跳過不存在的 0 樓） */
  function stepFloor(dir) {
    const list = indoor.layout.floors;
    const i = list.indexOf(indoor.floor) + dir;
    if (i >= 0 && i < list.length) changeFloor(list[i]);
  }

  function exitIndoor(instant = false) {
    if (!indoor) return;
    const place = indoor.place;
    const leaving = indoor;
    const go = () => {
      // 淡出期間又觸發一次離開（例如連按 E、踩到出口地墊）時，第二次什麼都不做
      if (indoor !== leaving) return;
      scene.add(player);
      player.scale.setScalar(1);
      const door = indoor.via ?? place.entrance; // 從哪個門進來就從哪個門出去
      const [x, z] = door.pos;
      player.position.set(x, OUTDOOR_Y, z);
      player.rotation.y = door.facing + Math.PI; // 背對建築
      indoor.scene.traverse((o) => {
        o.geometry?.dispose?.();
      });
      indoor = null;
      activeScene = scene;
      labelRenderer.domElement.hidden = false;
      controls.minDistance = 2.5;
      controls.maxDistance = 700;
      setFollowCamera(true);
      $('room-banner').hidden = true;
      $('floor-bar').hidden = true;
      $('btn-plan').hidden = true;
      clearRoute();
    };
    if (instant) go();
    else fade(go);
  }

  // 站上出口地墊就離開（要先離開地墊一次，避免剛進門就被傳出去）
  function checkExit() {
    const d = Math.hypot(player.position.x - indoor.layout.exit[0], player.position.z - indoor.layout.exit[1]);
    indoor.exitMat.material.opacity = 0.4 + Math.sin(clock.elapsedTime * 4) * 0.15;
    for (const s of indoor.spinners) s.rotation.y += 0.08;
    if (d > 1.5) indoor.armed = true;
    if (indoor.armed && d < 0.7) leaveRoom();
  }

  /** 出口地墊：教室 → 回到走廊那扇門前；走廊或一般室內 → 走出建築 */
  function leaveRoom() {
    if (indoor?.mode === 'classroom' && indoor.back) {
      const { place, floor, door } = indoor.back;
      indoor.armed = false;
      return enterPlace(place, { floor, spawn: doorFront(door) });
    }
    exitIndoor();
  }

  function openBigMap() {
    $('bigmap').hidden = false;
    minimap.setBigOpen(true);
  }
  function closeBigMap() {
    $('bigmap').hidden = true;
    $('mapcard').hidden = true;
    minimap.setBigOpen(false);
  }

  // 跟隨視角時，若建築擋在玩家與鏡頭之間，就把鏡頭拉近；沒擋住時回到原本距離
  let camDist = null;
  let pulled = false;
  function avoidOcclusion() {
    const tgt = controls.target;
    const dir = camera.position.clone().sub(tgt);
    if (!pulled || camDist === null) camDist = dir.length();
    dir.normalize();
    const far = tgt.clone().addScaledVector(dir, camDist);
    const t = firstBlock(heightField, [tgt.x, tgt.y + 1, tgt.z], [far.x, far.y, far.z]);
    if (t < 1) {
      camera.position.copy(tgt).addScaledVector(dir, Math.max(3, camDist * t - 1.5));
      pulled = true;
    } else if (pulled) {
      camera.position.copy(far);
      pulled = false;
    }
  }

  function playerPos() {
    return [player.position.x, player.position.z];
  }

  function updateMovement(dt) {
    const k = state.keys;
    let mx = 0;
    let mz = 0;
    if (k.has('w') || k.has('arrowup')) mz += 1;
    if (k.has('s') || k.has('arrowdown')) mz -= 1;
    if (k.has('a') || k.has('arrowleft')) mx -= 1;
    if (k.has('d') || k.has('arrowright')) mx += 1;
    // 手機虛擬搖桿
    if (stick.mag > 0) {
      mx += stick.x;
      mz += stick.y;
      state.autoWalk = false;
    }
    lastInput = { mx, mz, autoWalk: !(mx || mz) && state.autoWalk };
    if (state.sitting && (mx || mz || (state.autoWalk && state.route?.length))) standUp();
    if (performance.now() < standLockUntil) return;
    const running = k.has('shift') || runDetector.isRunning() || stick.mag > 0.85;
    const bikeMul = state.riding && !indoor ? BIKE_SPEED_MULTIPLIER : 1;
    const speed = (running ? RUN_SPEED : WALK_SPEED) * bikeMul * (indoor ? INDOOR_SLOW : 1) * dt;

    let dir = null;
    if (mx || mz) {
      // 依相機朝向換算成世界方向
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      dir = forward.multiplyScalar(mz).add(right.multiplyScalar(mx)).normalize();
    } else if (state.autoWalk && state.route?.length) {
      const next = state.route[0];
      const dx = next[0] - player.position.x;
      const dz = next[1] - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.8) {
        state.route.shift();
        if (!state.route.length) {
          state.autoWalk = false;
          clearRoute(true);
          if (!indoor && state.targetRoom?.autoEnter && state.targetRoom.placeId) {
            const tp = placeById.get(state.targetRoom.placeId);
            if (tp) enterPlace(tp);
          }
        }
        return;
      }
      dir = new THREE.Vector3(dx / d, 0, dz / d);
    }
    if (!dir) return;
    const bx = player.position.x;
    const bz = player.position.z;
    tryMove(dir.x * speed, dir.z * speed);
    if (!(mx || mz)) watchAutoWalk(Math.hypot(player.position.x - bx, player.position.z - bz) / Math.max(speed, 1e-6), dt);
    // 平滑轉身
    player.rotation.y = turnToward(player.rotation.y, Math.atan2(dir.x, dir.z), dt);
  }

  // 自動走路被導航格子沒記錄的東西（停放的機車、樹、車）擋住時：先跳過這個路線點，一直過不去就停下來
  let stuckT = 0;
  let skips = 0;
  function watchAutoWalk(progress, dt) {
    if (progress > 0.5) {
      stuckT = Math.max(0, stuckT - dt);
      if (stuckT === 0) skips = 0;
      return;
    }
    stuckT += dt;
    if (!indoor && life.movingVehicles().some((v) => Math.hypot(v.pos[0] - player.position.x, v.pos[1] - player.position.z) < 5.5)) {
      stuckT = 0;
      return;
    }
    if (stuckT < 1.5) return;
    stuckT = 0;
    if (state.route.length > 1 && skips < 3) {
      state.route.shift();
      skips++;
      return;
    }
    state.autoWalk = false;
    skips = 0;
    toast('前面被擋住了，用方向鍵繞過去吧');
  }

  // 碰撞：角色是圓，碰到牆、樹、車、路人會被推開並沿著表面滑動（src/logic/collision.js）
  let lockedAreaCooldownUntil = 0;
  function tryMove(dx, dz) {
    const p = player.position;
    const pos = [p.x, p.z];
    let [x, z] = indoor
      ? moveCircle(indoor.colliders, pos, [dx, dz], INDOOR_RADIUS)
      : moveCircle(colliders, pos, [dx, dz], PLAYER_RADIUS, life.dynamicColliders(pos));
    if (!indoor) {
      const clamped = clampToPlayArea([x, z]);
      if (clamped.clamped) {
        [x, z] = clamped.pos;
        state.autoWalk = false;
        const nowMs = performance.now();
        if (nowMs >= lockedAreaCooldownUntil) {
          lockedAreaCooldownUntil = nowMs + 3000;
          toast('這邊是未解鎖區域');
          showSubtitle('導覽範圍提醒', '這邊是未解鎖區域，目前開放師大和平校區、周邊街區與師大夜市！');
        }
      }
    }
    p.set(x, 0, z);
  }

  function checkArrival() {
    for (const place of placesInReach(playerPos(), places)) {
      if (state.visited.has(place.id)) continue;
      const { visited, newlyCompleted } = visitPlace(quests, state.visited, place.id);
      state.visited = visited;
      tintPlace(place);
      if (newlyCompleted.length) {
        toast(`任務完成：${newlyCompleted.map((q) => q.title).join('、')}`);
        if (!nextQuest(quests, state.visited)) setTimeout(() => toast('🎉 新生任務全部完成！你已經認識和平校區了'), 2200);
      } else {
        toast(`抵達 ${place.name}`);
      }
      if (state.route && state.selected?.id === place.id && !(state.targetRoom?.autoEnter && state.targetRoom.placeId === place.id)) clearRoute();
      renderQuests();
      persist();
    }
  }

  /** 資訊卡的樓層簡介（校方分佈圖），點一樓層就帶過去 */
  function renderInfoFloors(place) {
    const el = $('info-floors');
    const entry = floorData.buildings[place.id];
    el.innerHTML = '';
    el.hidden = !entry;
    if (!entry) return;
    const cap = document.createElement('div');
    cap.className = 'info__floors-cap';
    cap.textContent = `樓層簡介（${floorData.sources[entry.source].title}）`;
    el.appendChild(cap);
    for (const f of [...floorList(entry, 1)].reverse()) {
      const doors = floorDoors(entry, f);
      if (!doors.length) continue;
      const row = document.createElement('div');
      row.className = 'info__floor';
      row.innerHTML = '<b></b><span></span>';
      row.children[0].textContent = floorName(f);
      row.children[1].textContent = doors.map((d) => d.label).join('、');
      el.appendChild(row);
    }
  }

  function selectPlace(place, focus) {
    state.selected = place;
    $('info').hidden = false;
    $('info-name').textContent = place.name;
    $('info-ref').textContent = place.ref;
    $('info-cat').textContent = place.category;
    $('info-summary').textContent = place.summary;
    $('info-verified').hidden = place.verified;
    renderInfoFloors(place);
    $('btn-info-plan').hidden = !hasFloors(place);
    $('btn-info-plan').onclick = () => openPlan(place);
    updateDistance();
    for (const p of places) tintPlace(p);
    refreshLabels();
    if (focus) {
      const target = new THREE.Vector3(place.center[0], 0, place.center[1]);
      if (state.overview) controls.target.copy(target);
      else lookToward(target);
    }
  }

  function closeInfo() {
    state.selected = null;
    $('info').hidden = true;
    for (const p of places) tintPlace(p);
    refreshLabels();
  }

  function updateDistance() {
    const d = distanceToPlace(playerPos(), state.selected);
    $('info-distance').textContent = d === 0 || state.visited.has(state.selected.id) && d < 8
      ? '你就在這裡附近。'
      : `直線距離約 ${Math.round(d)} 公尺`;
  }

  function routeToPlace(place, walk) {
    const doorPos = walk && state.targetRoom?.autoEnter && state.targetRoom.placeId === place.id ? place.entrance?.pos : null;
    const path = (doorPos && findPathTo(grid, playerPos(), (p) => Math.hypot(p[0] - doorPos[0], p[1] - doorPos[1]) <= 2.5))
      || findPathToPlace(grid, playerPos(), place, findPathTo);
    if (!path) {
      toast('找不到可以走過去的路');
      return;
    }
    if (path.length < 2) {
      if (walk && state.targetRoom?.autoEnter && state.targetRoom.placeId === place.id) {
        enterPlace(place);
        return;
      }
      toast(`你已經在 ${place.name} 附近了`);
      return;
    }
    setRoute(path, walk, false, place.name);
    toast(`路線約 ${Math.round(pathLength(path))} 公尺`);
  }

  function routeToPoi(poi, walk) {
    const path = findPathToPoi(grid, playerPos(), poi, findPathTo);
    if (!path) {
      toast('找不到可以走過去的路');
      return;
    }
    if (path.length < 2) {
      toast(`你已經在 ${poi.name} 附近了`);
      return;
    }
    setRoute(path, walk, false, poi.name);
    toast(`前往 ${poi.name}，路線約 ${Math.round(pathLength(path))} 公尺`);
  }

  function setRoute(path, walk, inside = false, label = '目的地') {
    clearRoute();
    if (!path || path.length < 2) return;
    state.route = path.slice(1);
    state.autoWalk = walk;
    if (inside) return; // 室內只自動走，不畫路線
    $('route-name').textContent = `前往 ${label}`;
    $('route-hud').hidden = false;
    routeMesh = new THREE.Mesh(
      ribbonGeometry([playerPos(), ...state.route], 0.45, 0.3), // 引導線寬 0.45 公尺
      new THREE.MeshBasicMaterial({ color: COLORS.route, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    scene.add(routeMesh);
    const end = path.at(-1);
    marker.position.set(end[0], 8, end[1]);
    marker.userData.baseY = 8;
    marker.visible = true;
  }

  function clearRoute(keepMarker = false) {
    state.route = null;
    state.autoWalk = false;
    $('route-hud').hidden = true;
    if (routeMesh) {
      scene.remove(routeMesh);
      routeMesh.geometry.dispose();
      routeMesh = null;
    }
    if (!keepMarker) marker.visible = false;
    else setTimeout(() => (marker.visible = false), 1500);
  }

  function renderQuests() {
    const list = $('quest-list');
    list.innerHTML = '';
    const current = nextQuest(quests, state.visited);
    let done = 0;
    for (const q of quests) {
      const complete = isQuestComplete(q, state.visited);
      if (complete) done++;
      const li = document.createElement('li');
      li.className = `quest${complete ? ' quest--done' : ''}${q === current ? ' quest--current' : ''}`;
      const prog = questProgress(q, state.visited);
      li.innerHTML = `<span class="quest__check">${complete ? '✓' : ''}</span>
        <div><div class="quest__title"></div><div class="quest__hint"></div>
        ${!complete && prog.total > 1 ? `<div class="quest__progress">${prog.done} / ${prog.total}</div>` : ''}</div>`;
      li.querySelector('.quest__title').textContent = q.title;
      li.querySelector('.quest__hint').textContent = q.hint;
      li.title = complete ? '已完成' : '點一下顯示目的地';
      li.onclick = () => {
        const targetId = q.targets.find((t) => !state.visited.has(t)) ?? q.targets[0];
        const place = placeById.get(targetId);
        if (place) selectPlace(place, true);
      };
      list.appendChild(li);
    }
    $('quest-count').textContent = `${done} / ${quests.length}`;
    $('quest-bar').style.width = `${(done / quests.length) * 100}%`;
    for (const p of places) tintPlace(p);
  }

  // 去過的建築外牆帶一點綠色
  function tintPlace(place) {
    const selected = state.selected?.id === place.id;
    place.wallMat.color.setHex(selected ? 0xffb890 : state.visited.has(place.id) ? 0xcfe9cf : 0xffffff);
  }

  // 日夜：依真實時間；網址加 ?hour=21 可以指定時間（簡報展示用）
  const isPhotoMode = new URLSearchParams(location.search).get('photo') === '1';
  const hourParam = Number(new URLSearchParams(location.search).get('hour'));
  let hourOverride = isPhotoMode ? 14 : (Number.isFinite(hourParam) && new URLSearchParams(location.search).has('hour') ? hourParam : null);
  // 時間切換按鈕（現在／白天／黃昏／夜晚），記在這台裝置；網址有 ?hour= 時以網址為準
  let timeMode = (() => { try { return localStorage.getItem('campus.timeMode') ?? 'now'; } catch { return 'now'; } })();
  const applyTimeMode = (key) => {
    const m = TIME_MODES.find((x) => x.key === key) ?? TIME_MODES[0];
    timeMode = m.key;
    $('btn-time').textContent = m.label;
    if (m.hour !== null || (!isPhotoMode && !new URLSearchParams(location.search).has('hour'))) hourOverride = m.hour;
  };
  applyTimeMode(timeMode);
  $('btn-time').onclick = () => {
    applyTimeMode(nextTimeMode(timeMode).key);
    try { localStorage.setItem('campus.timeMode', timeMode); } catch { /* 不能存就算了 */ }
    applyDaytime();
    toast(`時間：${$('btn-time').textContent}`);
  };
  function applyDaytime() {
    const now = new Date();
    const hours = hourOverride ?? now.getHours() + now.getMinutes() / 60;
    const s = sunState(hours);
    const night = 1 - s.day;
    const el = (Math.max(s.elevation, -10) * Math.PI) / 180;
    const az = (s.azimuth * Math.PI) / 180;
    // 東方 = +x、南方 = +z；太陽從東邊升起、經過南方天空、在西邊落下
    sun.position.set(Math.cos(az) * Math.cos(el) * 300, Math.max(20, Math.sin(el) * 300), Math.sin(az) * Math.cos(el) * 120 + 80);
    sky.material.uniforms.sunPosition.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el) * 0.4);
    const atmo = animeAtmosphere(s.day, s.phase);
    sun.intensity = 0.3 + s.day * 1.95;
    sun.color.setHex(atmo.sunColor);
    hemi.intensity = 0.65 + s.day * 0.95;
    hemi.color.setHex(atmo.hemiSky);
    hemi.groundColor.setHex(atmo.hemiGround);
    scene.fog.color.setHex(atmo.fog);
    scene.background.setHex(atmo.fog);
    renderer.toneMappingExposure = atmo.exposure;
    for (const m of nightMats) m.emissiveIntensity = night * (m === shopMat ? 0.75 : 0.5);
    lamps.setNight(s.lightsOn ? night : 0);
    setTrafficNight(s.lightsOn ? night : 0); // 車頭燈、車尾燈
    bgmCtrl?.setDaylight(s.day);
    return s;
  }

  function refreshLabels() {
    const pos = playerPos();
    const camPos = [camera.position.x, camera.position.z];
    for (const place of places) {
      const { el, label } = labels.get(place.id);
      const isTarget = state.selected?.id === place.id;
      const near = Math.hypot(place.center[0] - pos[0], place.center[1] - pos[1]) < LABEL_RANGE;
      const camNear = Math.hypot(place.center[0] - camPos[0], place.center[1] - camPos[1]) < LABEL_RANGE * 1.6;
      label.visible = isTarget || state.overview || (near && camNear);
      el.className = `label${isTarget ? ' label--target' : state.visited.has(place.id) ? ' label--visited' : ''}`;
    }
  }

  function setFollowCamera(follow) {
    state.overview = !follow;
    $('btn-view').textContent = follow ? '俯瞰' : '跟隨';
    $('btn-view').setAttribute('aria-pressed', String(!follow));
    if (follow) {
      // 肩後低視角：在角色身後約 6 公尺、高 2.8 公尺
      const r = player.rotation.y;
      controls.target.set(player.position.x, 1.5, player.position.z);
      camera.position.set(player.position.x - Math.sin(r) * 6, 2.8, player.position.z - Math.cos(r) * 6);
    } else {
      // 從玩家上方斜看下去
      controls.target.set(player.position.x, 0, player.position.z);
      camera.position.set(player.position.x, 230, player.position.z + 150);
    }
    // 俯瞰像看地圖：左鍵（單指）拖曳平移、滾輪往游標縮放、右鍵（雙指）旋轉；跟隨時左鍵轉視角
    controls.mouseButtons = follow
      ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      : { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    controls.touches = follow ? { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    controls.screenSpacePanning = false; // 平移沿著地面
    controls.zoomToCursor = !follow;
    controls.panSpeed = follow ? 1 : 1.4;
    controls.update();
    refreshLabels();
  }

  // 轉動相機，讓玩家與目標都在畫面內
  function lookToward(target) {
    const p = player.position;
    const dir = new THREE.Vector3(target.x - p.x, 0, target.z - p.z);
    const dist = dir.length();
    if (dist < 1) return;
    dir.normalize();
    const back = Math.max(45, dist * 0.6);
    controls.target.set(p.x, 2, p.z);
    camera.position.set(p.x - dir.x * back, Math.max(40, dist * 0.55), p.z - dir.z * back);
    controls.update();
  }

  function setQuality(high) {
    state.highQuality = high;
    renderer.shadowMap.enabled = high;
    sun.castShadow = high;
    renderer.setPixelRatio(high ? Math.min(devicePixelRatio, 2) : 1);
    scene.traverse((o) => o.material && (o.material.needsUpdate = true));
    $('btn-quality').textContent = high ? '高畫質' : '省電';
    $('btn-quality').setAttribute('aria-pressed', String(!high));
  }

  function persist() {
    writeSave(safeStorage(), { visited: state.visited, player: indoor ? (indoor.via ?? indoor.place.entrance).pos : playerPos() });
  }

  /** 背景音樂播放器：使用原創免版權 Web Audio Lo-fi 合成器，依日夜調整氛圍 */
  function setupBgm() {
    const btn = $('btn-bgm');
    if (!btn) return null;
    const storage = safeStorage();
    let muted = parseBgmMuted(storage?.getItem?.(BGM_STORAGE_KEY));
    const synth = createBgmSynth({ volume: clampVolume(BGM_TRACK.defaultVolume) });
    const missing = !synth;
    let started = false;

    const syncButton = () => {
      const ui = bgmButtonState({ muted, missing });
      btn.textContent = ui.label;
      btn.title = ui.title;
      btn.setAttribute('aria-pressed', String(ui.pressed));
    };

    const tryPlay = () => {
      if (muted || missing) return;
      synth.start().then((ok) => {
        if (ok) started = true;
      });
    };

    const onFirstGesture = () => {
      if (shouldAutoStartBgm({ muted, missing, started })) tryPlay();
      if (started || missing || muted) {
        window.removeEventListener('pointerdown', onFirstGesture);
        window.removeEventListener('keydown', onFirstGesture);
      }
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });

    btn.onclick = () => {
      if (missing) {
        toast('目前瀏覽器不支援背景音樂合成');
        return;
      }
      muted = !muted;
      try { storage?.setItem?.(BGM_STORAGE_KEY, serializeBgmMuted(muted)); } catch { /* 不能存就算了 */ }
      if (muted) synth.pause();
      else tryPlay();
      syncButton();
      toast(muted ? '背景音樂：已關閉' : `背景音樂：${BGM_TRACK.title}`);
    };

    syncButton();
    return synth;
  }
}

// ---------- 幾何建構 ----------

function addFlat(scene, poly, material, y) {
  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function addRoads(scene, roads, campusRings = []) {
  const car = [];
  const drive = []; // 校內通道（service）：溫潤淺灰鋪面，與校外黑柏油區隔
  const foot = [];
  const isFoot = (r) => ['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(r.kind);
  const inCampus = (p) => campusRings.some((ring) => pointInPolygon(p, ring));
  const isCampusDrive = (r) => r.kind === 'service' && r.line.some(inCampus);
  for (const r of roads) {
    const g = ribbonGeometry(r.line, r.width, 0);
    if (isFoot(r)) foot.push(g);
    else if (isCampusDrive(r)) drive.push(g);
    else car.push(g);
  }
  // 路口：兩條以上的路交會的點補一塊圓形路面，轉角不會缺一塊三角形
  for (const [list, geos] of [
    [roads.filter((r) => !isFoot(r) && !isCampusDrive(r)), car],
    [roads.filter(isCampusDrive), drive],
    [roads.filter(isFoot), foot],
  ]) {
    const nodes = new Map();
    for (const r of list) {
      r.line.forEach((p, i) => {
        const k = `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
        const n = nodes.get(k) ?? { p, ways: 0, ends: 0, w: Infinity };
        n.ways++;
        if (i === 0 || i === r.line.length - 1) n.ends++;
        n.w = Math.min(n.w, r.width); // 用最窄的路寬，T 字路口不會把柏油鋪到人行道上
        nodes.set(k, n);
      });
    }
    for (const n of nodes.values()) if (n.ways >= 2 && (n.ends > 0 || n.ways >= 3)) geos.push(discGeometry(n.p, n.w / 2));
  }
  const make = (geos, map, y) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }));
    m.position.y = y;
    m.receiveShadow = true;
    scene.add(m);
  };
  // 路面高度層級（壓薄避免吃掉角色鞋底）：人行道 (0.026) < 校內車道 (0.030) < 一般汽車柏油路 (0.036) < 標線 (0.042~0.052)
  // 確保橫跨路口的人行道／校內通道不會蓋過柏油馬路，過馬路處以白色斑馬線呈現
  make(foot, pavingTexture(), 0.026);
  make(drive, campusDriveTexture(), 0.03);
  make(car, asphaltTexture(), 0.036);
}

// 折線 → 平放的帶狀網格（轉角斜接，彎道外側不會缺角）
function ribbonGeometry(line, width, y) {
  const pos = [];
  const L = offsetLine(line, width / 2);
  const R = offsetLine(line, -width / 2);
  for (let i = 0; i < line.length - 1; i++) {
    const a = [L[i][0], y, L[i][1]];
    const b2 = [R[i][0], y, R[i][1]];
    const c = [L[i + 1][0], y, L[i + 1][1]];
    const d = [R[i + 1][0], y, R[i + 1][1]];
    pos.push(...a, ...b2, ...c, ...c, ...b2, ...d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // 貼圖座標直接用世界座標（公尺）
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i], pos[i + 2]);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  // 讓法線一律朝上（帶子方向不一，避免背面被剔除）
  const n = geo.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return geo;
}

/** 平放的圓形（路口補丁），貼圖座標用世界座標、法線朝上 */
function discGeometry([cx, cz], r, seg = 18) {
  const pos = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    pos.push(cx, 0, cz, cx + Math.cos(a0) * r, 0, cz + Math.sin(a0) * r, cx + Math.cos(a1) * r, 0, cz + Math.sin(a1) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i], pos[i + 2]);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [0, 1, 0]).flat(), 3));
  return geo;
}

// 合併多個非索引幾何（只保留 position、normal）
function mergeGeometries(geos) {
  let total = 0;
  const parts = geos.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    total += ng.attributes.position.count;
    return ng;
  });
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let offset = 0;
  for (const g of parts) {
    position.set(g.attributes.position.array, offset * 3);
    normal.set(g.attributes.normal.array, offset * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, offset * 2);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.computeBoundingSphere();
  return merged;
}

// ---------- 其他 ----------

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function showFallback(places) {
  $('loading').hidden = true;
  $('fallback').hidden = false;
  const list = $('fallback-list');
  for (const p of places) {
    const li = document.createElement('li');
    li.textContent = `${p.ref} ${p.name}（${p.category}）：${p.summary}`;
    list.appendChild(li);
  }
}

function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2400);
}
