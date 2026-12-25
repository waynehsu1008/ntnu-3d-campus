# VERIFY

## v0.95 修復自動導航途中擦撞或遇到車輛時中斷導航的問題（2026-12-25）

### 改動
- `src/main.js`：
  - 擦撞車輛觸發彈開與被罵字幕時不再將 `state.autoWalk` 設為 `false`，讓自動導航可繼續前往目的地
  - `watchAutoWalk()` 偵測周邊 `5.5 m` 內有行駛中車輛時暫不累計卡住秒數，禮讓車輛通過後繼續自動走
  - `checkArrival()` 於 `state.targetRoom.autoEnter` 尚未抵達大門前不提前清除導航路線

### 驗證
- `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：298 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機測試跨和平東路自動導航途中遇到車流之續走行為

## v0.94 補齊說明頁開源與素材授權出處、移除右上角「安全」分數顯示（2026-12-25）

### 改動
- `index.html`：
  - 於「說明」視窗補齊完整素材與開源授權出處（OpenStreetMap ODbL、Three.js MIT、VRoid Studio Sample Models CC0 1.0、原創 Web Audio BGM／程式繪製貼圖、店名商標聲明）
  - 移除右上角 `.hud-clock` 的 `安全 100`（`#hud-score`）顯示
- `src/style.css`、`src/main.js`：移除 `.hud-clock__score` 樣式與 `safetyScore`／`updateSafetyHud()`，闖紅燈保留退回斑馬線外與語音字幕提醒但不顯示扣分

### 驗證
- `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：298 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機檢視右上角時鐘與「說明」視窗內的授權出處排版

## v0.93 改用原創免版權 Web Audio Lo-fi 校園 BGM 並移除受版權保護之 MP3 音檔（2026-12-25）

### 改動
- `src/logic/bgm.js`、`tests/bgm.test.mjs`：新增原創 8 小節 F 大調校園 Lo-fi 和弦進行（`BGM_CHORDS`）與旋律（`BGM_MELODY`）、`midiToFreq()` 與日夜氛圍切換 `bgmMoodForDaylight()`
- `src/scene/bgmSynth.js`：以純 Web Audio API 實作無縫循環電鋼琴（Rhodes）＋貝斯＋柔和 Lo-fi 輕打擊與空間迴音合成器，不需任何外部音檔
- `src/main.js`：`setupBgm()` 改接 `createBgmSynth()`，並於日夜切換時同步呼叫 `bgmCtrl?.setDaylight(s.day)` 微調濾波器與節奏氛圍
- 移除 `assets/audio/be-the-star.mp3`（9.6 MB）並更新 `assets/audio/README.md`

### 驗證
- `node --check src/logic/bgm.js`、`src/scene/bgmSynth.js`、`src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：298 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機聆聽白天／黃昏／夜晚三段氛圍下的原創 BGM 音色與音量平衡

## v0.92 修正搜尋教室直接導航至大門口並無條件自動進門（2026-12-17）

### 改動
- `src/main.js`：
  - `routeToPlace()` 在 `state.targetRoom.autoEnter` 時優先尋路至 `place.entrance.pos`（大門口 `2.5 m` 內），不再只走到建築另一側外牆
  - `updateMovement()` 室外導航終點抵達後直接呼叫 `enterPlace(tp)` 自動進門，不再因大樓尺寸導致門口距離檢查失敗而卡在門外

### 驗證
- `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機搜尋 `TB310` 點擊「帶我去」確認自動走到門口後進門

## v0.91 修復抵達大樓門口距離判定過嚴導致未自動進樓導航至教室的問題（2026-12-17）

### 改動
- `src/main.js`：
  - `routeToPlace()` 當玩家已在目標大樓門口附近（`path.length < 2`）且帶有 `state.targetRoom.autoEnter` 時直接進門並導航到目標教室
  - `updateMovement()` 室外自動尋路結束時放寬門口半徑判定（由 `4.5 m` 改為 `12 m`，匹配 `ARRIVE_DISTANCE`），確保抵達大樓後必定自動進門並於室內一路走到目標教室（如 `TB310`）

### 驗證
- `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機搜尋 `TB310` 點擊「帶我去」確認自動進門與室內尋路

## v0.90 提升教室編號搜尋精準度並支援一鍵從室外走到室內目標教室（2026-12-17）

### 改動
- `src/logic/floors.js`：`searchUnits()` 改以教室前綴代號精確比對（支援 `TB310`、`TB-310`、`TB 310` 等寫法並將完全相符代號排在最前）
- `src/main.js`：
  - `showRoomCard()` 與 `showUnitCard()` 按下「帶我去」時設定 `state.targetRoom.autoEnter = true`
  - 室外自動尋路抵達目標建築門口後自動進門並切至目標樓層，接著在室內平面圖（`plan`）或走廊（`floor`）自動規劃路徑走到該教室門口／房間中央（例如搜尋 `TB310` 可一路自動走進科技與工程學院大樓並走到 `TB310 科技系 3D列印教育研發中心`）
- `tests/floors.test.mjs`：新增 `TB310` 與 `TB-310` 精確搜尋排序測試

### 驗證
- `node --check src/logic/floors.js` 與 `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機搜尋 `TB310` 並點擊「帶我去」完整觀看從校外一路走進樓層到達 `TB310` 的動畫

## v0.89 修復新手歡迎視窗在矮螢幕／窄視窗被裁切無法點擊的問題（2026-12-17）

### 改動
- `src/style.css`：`.modal` 提升至 `z-index: 50` 並改為可捲動置中容器；`.modal__card` 加上 `max-height: calc(100dvh - 32px); overflow-y: auto;` 與略微精簡的表格行距，確保任何螢幕尺寸下都看得到標題與「開始探索」按鈕並可正常捲動點擊

### 驗證
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器不同視窗高度實機檢視新手說明視窗捲動與「開始探索」按鈕點擊

## v0.88 限制建築資訊卡最大高度避免與頂部搜尋列重疊（2026-12-17）

### 改動
- `src/style.css`：為 `.info` 加上 `max-height: calc(100vh - 334px); overflow-y: auto;`（窄螢幕 `@media (max-width: 720px)` 為 `max-height: calc(100vh - 246px)`），確保長介紹或含樓層簡介的建築卡片（如 `H207`）可捲動而不頂到上方 `.topbar` 搜尋列

### 驗證
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機開啟 `H207` 資訊卡確認頂部不再與搜尋列重疊

## v0.87 對齊師大圖書館屋頂天窗與 NTNU 字牌、及綜合大樓等屋頂結構角度（2026-12-13）

### 改動
- `src/scene/extras.js`：`addLibraryDetails()` 改依圖書館南側長邊計算建物實際旋轉角 `libYaw`，讓屋頂中央採光天窗與 `NTNU` 字牌平行建物牆面（不再維持 0° 正交歪斜）
- `src/scene/streetscape.js`：`addRooftops()` 為屋頂樓梯間／機房（含綜合大樓等平頂建物）依建物最長邊旋轉對齊，不再在俯視時呈現歪斜方塊

### 驗證
- `node --check src/scene/extras.js` 與 `node --check src/scene/streetscape.js`：語法檢查通過
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器俯視實機確認圖書館天窗與綜合大樓屋頂結構對齊狀況

## v0.86 修正圖書館校區大門與中央安全島歪斜角度，對齊雙車道方向（2026-12-13）

### 改動
- `src/logic/gate.js`：`libraryGateSpec()` 朝向向量 `out` 由誤植的 `[+0.15, +0.99]` 改為對齊圖書館校區雙車道（`w206087119` / `w592105245`）的 `[-0.15, +0.99]`，使中央安全島與兩側門柱完全平行車道與和平東路

### 驗證
- `node --check src/logic/gate.js`：語法檢查通過
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機重新整理確認圖書館校區安全島與電動柵欄擺正外觀

## v0.85 強制汽車全程靠右行駛（含單行道轉雙向道防呆）（2026-12-13）

### 改動
- `src/scene/traffic.js`：汽車生成時統一使用靠右車道比例 `laneRatio: 0.22`，不再於單行道生成左側 `-0.18` 車道車輛
- `src/logic/roadnet.js`：`createVehicle()` 與 `stepVehicle()` 於雙向道路強制取 `Math.abs(laneRatio)`，確保車輛從單行道轉入雙向道後不會逆向行駛在對向車道
- `tests/roadnet.test.mjs`：新增汽車由單行道轉入雙向道維持靠右車道單元測試

### 驗證
- `node --check src/logic/roadnet.js` 與 `node --check src/scene/traffic.js`：語法檢查通過
- `node --test tests/*.test.mjs`：297 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機觀察和平東路與師大路車流靠右行駛狀況

## v0.84 對齊圖書館校區雙車道邊緣門柱、修正 YouBike 懸空車籃（2026-12-13）

### 改動
- `src/logic/gate.js`、`src/scene/gate.js`：修正 `libraryGateSpec()` `laneHalf` 由 `4.3` 改為 `6.9`（並加設 `medianHalf: 1.6`），使現代石材門柱對齊西側與東側車道外側人行道邊緣、不再站在雙車道中央；中央安全島電動柵欄由中間島兩緣向外橫跨兩車道
- `src/scene/character.js`：`createYouBikeMesh()` 將前車籃往車手把收近（`z = 0.58`）並補上黑色車籃支架，修正懸空問題

### 驗證
- `node --check` 檢查 `src/logic/gate.js`、`src/scene/gate.js`、`src/scene/character.js` 皆通過
- `node --test tests/*.test.mjs`：296 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機重新整理（建議 `Ctrl+Shift+R` 強制重整）檢視圖書館校區入口門柱、警衛室與 YouBike 車籃外觀

## v0.83 升級汽車為 Toyota Altis / RAV4 風格雙層流線房車與休旅車模型（2026-12-13）

### 改動
- `src/scene/traffic.js`：`buildToyotaBody()` 與 `makeCar()` 改為含前後輪拱切口（`absarc`）、內縮斜背座艙（房車與休旅車兩種車身比例）、梯形進氣壩、鍍鉻飾條與廠徽、斜角 LED 頭尾燈、車牌、側裙、門把與鋁合金輪圈（外胎＋輪圈＋輪軸蓋）

### 驗證
- `node --check src/scene/traffic.js`：語法檢查通過
- `node --test tests/*.test.mjs`：296 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機檢視路上行駛中的 Toyota 風格房車與休旅車外觀

## v0.82 騎乘 YouBike 移動時隱藏「E 停放下車」提示，停下時才顯示（2026-12-13）

### 改動
- `src/logic/interact.js`：`promptForOutdoor()` 新增 `moving` 參數，騎車移動中（`riding && moving`）回傳 `null` 不顯示「停放下車」，停下時才出現 `[E] 停放下車`
- `src/main.js`：於動畫迴圈記錄 `state.moving` 並傳入互動提示與 `E` 鍵觸發邏輯
- `tests/interact.test.mjs`：新增騎車移動中不顯示下車提示之單元測試

### 驗證
- `node --check src/logic/interact.js` 與 `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：296 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機騎乘 YouBike 移動與煞停確認提示出現時機

## v0.81 修復路緣石（curb）覆蓋斑馬線中央造成截斷的顯示問題（2026-12-13）

### 改動
- `src/logic/roadlines.js`：`roadLines()` 的路緣石（`curb`）改為同步在斑馬線範圍（`crossingHalf + 1.2`）斷開，不再橫跨過斑馬線中央
- `src/scene/streetscape.js`：`addCrossings()` 提高斑馬線繪製高度與 `polygonOffsetFactor: -3`，確保白色斑馬線始終完整連貫顯示於路面與路緣石之上
- `tests/roadlines.test.mjs`：新增路緣石於斑馬線處斷開之單元測試

### 驗證
- `node --check src/logic/roadlines.js` 與 `node --check src/scene/streetscape.js`：語法檢查通過
- `node --test tests/*.test.mjs`：296 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機重新整理確認和平東路斑馬線中央已無淺灰路緣帶遮擋

## v0.80 依街景重建圖書館校區警衛室、現代石材門柱與中央分隔島電動柵欄（2026-12-13）

### 改動
- `src/scene/gate.js`、`src/main.js`：
  - 將圖書館校區西側警衛室（`w389641570`）從 `campusMisc` 抽離獨立建立：淺灰洗石子主體、深灰鋁板挑簷雨庇、面向和平東路與車道側的環繞觀景窗與「警衛室」門牌
  - 移除原本誤用的校本部古蹟城垛門柱、黑鐵尖矛門片與亮綠地面條紋，改為現代淺灰洗石子＋深灰壓頂石材門柱、兩側灰色不鏽鋼圓柱車阻，以及西側門柱「國立臺灣師範大學 圖書館校區（和平東路一段129號）」校名牌
  - 於雙車道中央建立安全島與黃色電動柵欄機箱＋紅白相間橫桿，並於主迴圈呼叫 `libraryGate.update(dt, playerPos())` 讓玩家靠近 `8.5 m` 內自動升起放行

### 驗證
- `node --check src/scene/gate.js` 與 `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：295 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機走到圖書館校區和平東路入口（`[85.1, -86.5]`）檢視警衛室與電動柵欄升起效果

## v0.79 依師大夜市街景實作龍泉街與師大路 39/49/59 巷分棟店面與立體招牌（2026-12-13）

### 改動
- `src/logic/nightmarket.js`、`tests/nightmarket.test.mjs`：
  - 新增 `SHIDA_NIGHT_MARKET_BOUNDS`、`isNightMarketBuilding()` 與 `nightMarketBuildingSpec()` 純函式，依 OSM 建物位置與名稱為師大夜市核心街區（師大路、龍泉街、師大路 39/49/59 巷）各棟分配不同店面組別、公寓上層立面與立體招牌旗標
  - 標定重點地標：`w592159266`（燈籠滷味）、`w592159262`（師園鹽酥雞）、`w592159243`（許記生煎包）、`w592159235`（麻辣天后）、`w1047380684`（師大.COM）、`w592159163`（基督教迦南會大專團契）
- `src/scene/textures.js`：
  - 新增 `nightMarketShopTextures()`（8 組 × 4 間 = 32 種不同店面櫥窗與招牌，不再整區重複同一張貼圖）
  - 新增 `nightMarketUpperFacades()`（4 種老台北公寓 2F 以上立面：乳白馬賽克＋綠色鐵窗＋冷氣室外機、淡粉二丁掛＋陽台花架、灰洗石子＋雨庇、現代深藍玻璃帷幕）與對應 `WINDOW_RECTS`
- `src/scene/extras.js`、`src/main.js`：新增 `addNightMarketDetails()`，於面向巷弄道路的外牆建立燈籠滷味紅燈籠、師園鹽酥雞直立招牌、許記生煎包街角遮雨棚與夜間發光直立燈箱招牌

### 驗證
- `node --check` 檢查 `nightmarket.js`、`textures.js`、`extras.js`、`main.js` 皆通過
- `node --test tests/*.test.mjs`：295 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機走進龍泉街與師大路 39/49/59 巷檢視各棟店面、紅燈籠與直立燈箱招牌外觀

## v0.78 依街景與校園建築特色為各棟核心大樓製作專屬獨立立面貼圖（2026-12-13）

### 改動
- `src/scene/textures.js`：新增 7 種獨立建築立面貼圖函式與對應 `WINDOW_RECTS` 夜間點燈區域，取代原本多棟共用 `campusRedGrid`、`historicBrick`、`dorm` 的重複貼圖：
  - `adminBrickFacade()`（行政大樓 `H101`）：1928 年「小總督府」深紅磚、灰色洗石子仿石隅石與腰帶、雙聯尖拱窗
  - `auditoriumBrickFacade()`（禮堂 `H113`）：1929 年原高等學校講堂高聳紅磚扶壁柱、哥德式細長尖拱窗花格與洗石子滴水線
  - `chengBrickFacade()`（誠大樓 `H106`）：10 層赤陶紅褐面磚、洗石子角柱、混凝土遮陽眉樑與三開鋁框推拉窗
  - `zhengBrickFacade()`（正大樓 `H107`）：低層沉穩紅褐面磚、四連教學寬窗配氣窗橫檔與加厚洗石子樓板帶
  - `qinBrickFacade()`（勤大樓 `H109`）：9 層暖紅褐面磚、三道灰色洗石子垂直肋柱與深古銅雙開窗
  - `puBrickFacade()`（樸大樓 `H110`）：低層赭紅磚走廊校舍、頂部挑簷陰影與連續銀白鋁框長窗
  - `dormMaleFacade()`（男一舍 `H128`）：1975 年學一舍灰黃洗石子外牆、外廊欄牆、三開鋁窗與冷氣室外機剪影
- `src/main.js`：於 `facadeTex` 註冊上述 7 種立面材質
- `src/data/styles.json`：將 `H101`、`H113`、`H106`、`H107`、`H109`、`H110`、`H128` 切換至各自專屬 `facade` 與街景說明

### 驗證
- `node --check src/scene/textures.js` 與 `node --check src/main.js`：語法檢查通過
- `node --test tests/*.test.mjs`：292 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機巡覽和平校區各棟建築確認立面細節與夜間點燈效果

## v0.77 修正誠大樓貳樓餐廳招牌朝東面向師大路二樓立面（2026-12-13）

### 改動
- `src/main.js`：`chengArcade` 改以 `[50, 65]` 鎖定誠大樓（`H106`）東側外牆（法向朝東 `+x` 面向師大路，修正原本誤選北側牆面的問題）
- `src/scene/extras.js`：`addChengArcade()` 將「貳樓餐廳 Second Floor」招牌燈箱移至二樓高度（`y = 4.65 m`）面向師大路
- `tests/extras.test.mjs`：新增誠大樓貳樓餐廳立面法向朝東面向師大路驗證測試

### 驗證
- `node --test tests/extras.test.mjs`：8 項全部通過
- `node --test tests/*.test.mjs`：292 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機沿師大路檢視誠大樓東側 2 樓「貳樓餐廳」招牌外觀

## v0.76 升級汽車與機車流線模型、移除樂智樓虛構咖啡店、擴展探索範圍至師大夜市（2026-12-13）

### 改動
- `src/scene/traffic.js`：
  - `makeCar()` 改用 `ExtrudeGeometry` 側面流線轎車輪廓（斜傾前後擋風玻璃、引擎蓋、行李廂、前後保險桿、前進氣格柵、後照鏡與輪胎＋鋁合金輪圈）取代原本方塊疊積木
  - `makeScooter()` 升級圓潤斜板車頭、透明小風鏡、流線座墊、側邊排氣管與鋁框輪圈
- `src/logic/extras.js`：移除樂智樓不存在的「樂智輕食咖啡」，調整為真實的全家便利商店、臺北師大郵局與師大學生餐廳
- `src/scene/textures.js`：`shopfrontTexture()` 改為師大夜市特色店面（滷味、鹽酥雞、服飾、手搖飲＋遮雨棚＋亮燈櫥窗），移除虛構咖啡店招牌
- `src/logic/bounds.js`、`src/main.js`：`PLAY_BOUNDS` 擴展至 `{ minX: -245, maxX: 295, minZ: -245, maxZ: 278 }` 納入師大夜市核心街區（師大路 39/49/59 巷、龍泉街、雲和街），街頭生活半徑擴大至 `380 m`

### 驗證
- `node --test tests/*.test.mjs`：291 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機檢視流線汽車／機車模型與師大夜市周邊街景外觀

## v0.75 將過馬路兩段式空白斷開處連成單一連續斑馬線（2026-12-13）

### 改動
- `src/logic/roadmarks.js`：新增 `crossingsWithBridges()` 純函式，偵測同一組過馬路且中間留有 `0.2～8 m` 空白斷開處的兩段斑馬線，補上中央連接斑馬線段，不在馬路中間留下可停等的空白區
- `src/scene/streetscape.js`：`addCrossings()` 改以 `crossingsWithBridges(crossings)` 繪製連續不斷開的單段白色斑馬線
- `tests/roadmarks.test.mjs`：新增 `crossingsWithBridges` 單元測試

### 驗證
- `node --test tests/roadmarks.test.mjs`：16 項全部通過
- `node --test tests/*.test.mjs`：291 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機檢視和平東路斑馬線連成單一段的地面外觀

## v0.74 宿舍區開門洞、清除斑馬線／宿舍內樹木、補齊誠大樓周邊街景細節（2026-12-13）

### 改動
- `src/data/campus.json`、`src/main.js`：於男一舍／女一舍宿舍區西側圍牆（`[55.7, 9.0]`～`[56.3, 3.0]`）開出 `6 m` 入口缺口並加設紅磚門柱，讓玩家可自由走進宿舍區參觀
- `src/logic/props.js`、`src/main.js`：擴充 `tidyTrees()` 排除宿舍區圍牆（`campusRings[2]`）內所有樹木、清除落在斑馬線矩形區域與人行步道上的樹木
- `src/scene/extras.js`、`src/data/styles.json`、`src/main.js`：於誠大樓（`H106`）靠日光大道／師大路側新增 `addChengArcade()`（1 樓紅磚騎樓柱列、落地玻璃、「貳樓餐廳」招牌燈箱與「誠正勤樸」校訓石碑）
- `tests/props.test.mjs`：新增宿舍區內無樹、斑馬線上無樹與所有道路外推驗證測試

### 驗證
- `node --test tests/props.test.mjs tests/data.test.mjs`：21 項全部通過
- `node --test tests/*.test.mjs`：290 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機走進宿舍區、檢視誠大樓騎樓與「誠正勤樸」石碑及各斑馬線周邊樹木位置

## v0.73 改為圖書館校區雙開黑鐵柵欄門並移除電動欄杆（2026-12-13）

### 改動
- `src/scene/gate.js`、`src/main.js`：
  - 移除校本部正門與圖書館校區的黃色電動欄杆機箱與紅白條紋桿，恢復校本部正門原本的雙開黑鐵尖矛門與門柱
  - 圖書館校區和平東路入口（`[85.1, -86.5]`）改建為雙開黑鐵柵欄門（敞開停在門柱內側）、紅磚門柱與兩側綠色行人專用小入口＋不鏽鋼車阻柱

### 驗證
- `node --test tests/*.test.mjs`：290 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機查看校本部與圖書館校區門口柵欄門外觀

## v0.72 比對街景修正道路與人行道樹木位置（2026-12-13）

### 改動
- `src/logic/props.js`：新增 `tidyTrees()` 純函式，對照道路寬度將咬進和平東路一段等柏油車道邊緣的行道樹沿外側法向推回人行道樹穴，並剔除誤長在車道正中央（`d < 1.2 m`）的異常樹與座標重疊之重複樹
- `src/main.js`：於建立樹木、樹穴與碰撞前套用 `tidyTrees()`
- `tests/props.test.mjs`：新增測試驗證整理後所有樹木皆位於汽車道半寬 `+ 0.35 m` 以外的人行道／綠地上

### 驗證
- `node --test tests/props.test.mjs`：10 項全部通過
- `node --test tests/*.test.mjs`：290 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機沿和平東路與校內車道巡檢修正後的樹木與樹穴位置

## v0.71 新增圖書館校區和平東路入口電動柵欄與行人小入口（2026-12-13）

### 改動
- `src/logic/gate.js`：新增 `libraryGateSpec()` 定義圖書館校區雙車道出入口（`[85.1, -86.5]`，面向和平東路）的柵欄跨距與兩側行人小入口寬度
- `src/scene/gate.js`：新增 `addLibraryGate()` 建立黃色電動柵欄機箱、雙向紅白相間柵欄桿（靠近 `7.5 m` 內自動抬起放行）、兩側門柱、綠色行人通道標示與不鏽鋼車阻柱
- `src/main.js`：於動畫迴圈呼叫 `libraryGate.update(dt, playerPos())`
- `tests/gate.test.mjs`：新增圖書館校區電動柵欄觸發與行人小入口寬度測試

### 驗證
- `node --test tests/gate.test.mjs`：3 項全部通過
- `node --test tests/*.test.mjs`：289 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機走到圖書館校區和平東路入口檢視電動柵欄與行人小入口外觀

## v0.70 修復單行道（含和平東路雙側分隔車道）車輛逆向行駛問題（2026-12-13）

### 改動
- `src/logic/roadnet.js`：
  - `buildRoadGraph()` 記錄每條路段的 `oneway` 旗標
  - `createVehicle()` 在 `oneway` 路段強制順向（`from = e.a`）
  - `nextEdge()` 嚴禁逆向進入 `oneway` 邊（`!e.oneway || e.a === atNode`），單行道盡頭不再逆向掉頭而是回傳 `null` 標記 `v.ended = true`
- `src/scene/traffic.js`：汽車與機車於單行道生成時強制順向並正確分配車道偏移；開到單行道地圖邊界盡頭時重新派發至其他路段起點
- `tests/roadnet.test.mjs`：新增單行道順向行駛與不逆向掉頭測試

### 驗證
- `node --test tests/roadnet.test.mjs`：11 項全部通過
- `node --test tests/*.test.mjs`：288 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機觀察和平東路雙側分隔車道及單行道巷弄車流方向

## v0.69 讓車輛依實際停止線停在斑馬線前等紅燈（2026-12-13）

### 改動
- `src/logic/trafficRule.js`：新增 `stopLineSpots()` 與 `shouldStopAtLine()` 純函式，由 `stopMarks()` 算出有號誌斑馬線前的真實停止線中心點，偵測車頭距離停止線 `0.1～2.1 m` 內且非綠燈時停下
- `src/scene/traffic.js`：車輛於紅／黃燈時依 `shouldStopAtLine()` 準確停在各路段（含校門口和平東路中段斑馬線）停止線後方，不壓斑馬線；綠燈亮起即刻起步通過
- `tests/trafficRule.test.mjs`：新增 `stopLineSpots` 與 `shouldStopAtLine` 單元測試

### 驗證
- `node --test tests/trafficRule.test.mjs`：5 項全部通過
- `node --test tests/*.test.mjs`：287 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機觀察校門口與各路口紅燈時車輛停在白色停止線後方之畫面

## v0.68 修復車輛停在路口中央／斑馬線與被車撞觸發條件（2026-12-13）

### 改動
- `src/logic/roadnet.js`：`stepVehicle()` 僅於 `v.t <= stopAt + 0.5` 時在紅燈停止線前停等；已越過停止線進入路口中央的車輛繼續通過清空路口，不再卡死在路中央
- `src/scene/traffic.js`：
  - 將 `stepVehicle` 的 `stopGap` 調整為 `10.5 m`，讓車輛確實停在斑馬線停止線後方而非斑馬線上
  - 縮小 `blockedBy` 禮讓玩家範圍（`3.8 m`、半寬 `1.1 m`）並追蹤 `activeUntil`（行駛中或剛因玩家衝出而緊急煞停 `1.2 s` 內皆標記為 `active`）
- `src/logic/trafficRule.js`：`hitMovingVehicle()` 同步判定行駛中或剛緊急煞停之活躍車輛（`v.speed > 0.25 || v.active`），確保衝進車道撞車或逼停車輛時能穩定觸發被罵對話
- `tests/roadnet.test.mjs`、`tests/trafficRule.test.mjs`：補齊已過停止線清空路口與活躍急煞車輛碰撞測試

### 驗證
- `node --test tests/roadnet.test.mjs tests/trafficRule.test.mjs`：14 項全部通過
- `node --test tests/*.test.mjs`：286 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機觀察十字路口車流停止線站位與衝向行駛中車輛觸發被罵對話

## v0.67 調整預設出生點至校門口人行道（2026-12-13）

### 改動
- `src/data/campus.json`：將 `meta.spawn` 從和平東路車道中線 `[-39.7, -66]` 移至和平東路校門口外側人行道 `[-43.4, -52.2]`
- `index.html`：更新歡迎對話框文字為「你站在和平東路校門口的人行道上…」

### 驗證
- `node --test tests/*.test.mjs`：286 項全部通過（含起點可站立、起點無碰撞、起點走得到全部任務目標、從和平東路走得進校門）

### 尚未驗證
- 尚未於瀏覽器清除舊存檔（或點擊「重新開始」）後實機檢視首次進場站位

## v0.66 新增校門口電動車道柵欄與兩側行人小入口（2026-12-13）

### 改動
- `src/logic/gate.js`：於 `gateFixtures()` 計算 `pedestrianGap`（兩側行人小入口寬度）與 `laneHalf`（中央車道電動柵欄跨距），並新增 `barrierLiftTarget()` 純函式判斷靠近校門時自動升起放行
- `src/scene/gate.js`：於和平東路校門中央車道建立黃色電動柵欄機箱、紅白相間柵欄桿（含紅綠狀態指示燈，靠近自動抬起 `75°` 放行），並在兩側保留行人專用小入口（綠色人行鋪面＋不鏽鋼車阻柱）
- `src/main.js`：於動畫迴圈呼叫 `campusGate?.update(dt, playerPos())` 驅動柵欄升降
- `tests/gate.test.mjs`：新增 2 項測試驗證行人小入口寬度、中央車道柵欄跨距與靠近自動升起邏輯

### 驗證
- `node --test tests/gate.test.mjs tests/collision.test.mjs`：全部通過（包含「從和平東路走得進校門」）
- `node --test tests/*.test.mjs`：286 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機靠近和平東路校門檢視電動柵欄自動升起放行與兩側行人小入口外觀

## v0.65 新增樂智樓 1 樓生活機能店面與重做校門口「水平方」噴水池（2026-12-13）

### 改動
- `src/logic/extras.js`、`src/data/styles.json`：新增 `LEZHI_SHOPS` 與 `lezhiArcadeLayout()`（於樂智樓 `H103` 東側依序配置全家便利商店、中華郵政臺北師大郵局、師大學生餐廳與樂智輕食咖啡，並算出郵筒碰撞座標）
- `src/scene/extras.js`：
  - 新增 `addLezhiArcade()`：製作全家／郵局／學餐／咖啡吧發光燈箱招牌、玻璃櫥窗、騎樓柱列與郵局門口經典綠＋紅雙筒郵筒
  - 新增 `addCampusPond()`：重做校門口「水平方」水池，包含花崗岩矮牆池壁＋石材壓頂、深青藍池底、半透明流動水波紋水面、中央雙層圓形噴水石盤＋主副動態水柱與擴散漣漪環、景觀石與夜間水底燈點
- `src/main.js`：串接樂智樓 1 樓店面與 `addCampusPond()` 水波／噴泉動畫更新
- `tests/extras.test.mjs`：新增樂智樓 1 樓生活機能配置與郵筒不落入建築內部測試

### 驗證
- `node --test tests/extras.test.mjs`：8 項全部通過
- `node --test tests/*.test.mjs`：284 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機查看樂智樓東側全家／郵局／學餐招牌與校門口噴水池流水動畫效果

## v0.64 改造校園地下停車場出入口並新增 B1 地下停車場室內場景（2026-12-13）

### 改動
- `src/logic/interior.js`：新增 `parking` 地下停車場室內佈局（雙向車道、兩排白色停車格與輪擋、停放多色汽車、4 根黃黑防撞水泥結構柱、自動繳費機與 B1／EXIT 指示燈箱）
- `src/scene/interiors.js`：新增 `concrete` 水泥地板貼圖與 `parkingSlot`、`parkedCar`、`pillar`、`parkingKiosk`、`parkingSign` 五種地下停車場 3D 物件
- `src/main.js`：將校園西側兩處停車場出入口改建為**三面實體外牆包住＋雙層挑簷小涼亭屋頂＋正面玻璃感應門與「P 地下停車場」燈箱**（門內可見往下延伸的階梯），走到入口黃色光圈按 `E` 即可下去參觀地下停車場，走回綠色出口地墊按 `E` 回到地面

### 驗證
- `node --test tests/interior.test.mjs`：包含新增 `parking` 佈局的出生點、出口可達性與碰撞路徑測試全部通過
- `node --test tests/*.test.mjs`：283 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機走到操場西側停車場出入口檢視外觀與進入地下停車場互動

## v0.63 新增周邊街區多樣化建築貼圖與未解鎖區域邊界限制（2026-12-13）

### 改動
- `src/logic/bounds.js`：新增活動範圍純函式（`PLAY_BOUNDS = { minX: -245, maxX: 265, minZ: -245, maxZ: 260 }`、`inPlayArea`、`buildingInPlayArea`、`clampToPlayArea`）
- `src/scene/textures.js`：`cityFacades()` 由原本 3 種擴充至 7 種台北師大周邊街區立面（淺灰二丁掛、老公寓粉刷＋鐵窗、玻璃帷幕、老紅磚公寓＋陽台欄杆、墨綠馬賽克磁磚、暖杏洗石子＋雨遮、現代白灰格柵商住樓），並補齊 `WINDOW_RECTS` 夜間亮燈遮罩
- `src/main.js`：已解鎖核心區內校外建築套用 7 種街區立面與店面貼圖，範圍外建築維持素色遠景剪影；地面畫出虛線邊界框；嘗試跨出邊界時限制位移並提示「這邊是未解鎖區域」
- `tests/bounds.test.mjs`：新增 2 項測試驗證邊界夾限與所有校內建築及出生點皆位於 `PLAY_BOUNDS` 內

### 驗證
- `node --test tests/bounds.test.mjs`：2 項全部通過
- `node --test tests/*.test.mjs`：282 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機查看 7 種街區立面日夜顯示效果與走到紅線邊界時的阻擋提示

## v0.62 新增闖紅燈退回扣分與被車撞觸發對話（2026-12-13）

### 改動
- `src/logic/trafficRule.js`：新增純函式模組：
  - `buildCrosswalkZones()`：將跨分隔島的同向有號誌斑馬線合併為單一完整穿越區（本校斑馬線非兩段式，不設中央停等）
  - `checkRedLightViolation()`：僅於紅燈剛從外側踏入斑馬線時觸發違規，並依踏入側退回至整條斑馬線外側人行道（絕不退至馬路中央）
  - `hitMovingVehicle()`、`pickTrafficScold()`：偵測行駛中汽車／機車碰撞，往車側彈開並依車種與騎乘狀態挑選駕駛／騎士被罵台詞
- `src/scene/traffic.js`：匯出 `trafficClock()`、`signalZones()`、`movingVehicles()`
- `index.html`、`src/style.css`、`src/main.js`：右上角新增「安全 100」分數顯示，實作闖紅燈退回＋警告＋扣 10 分，以及被行駛中車輛撞到時彈開並觸發被罵對話
- `tests/trafficRule.test.mjs`：新增 4 項單元測試覆蓋非兩段式斑馬線合併、紅綠燈判定與退回方向、行駛中車輛碰撞與被罵台詞

### 驗證
- `node --test tests/trafficRule.test.mjs`：4 項全部通過
- `node --test tests/*.test.mjs`：280 項全部通過

### 尚未驗證
- 尚未於瀏覽器實際在紅燈時踏入和平東路斑馬線或衝向行駛中車輛測試實際視覺與退回手感

## v0.61 新增場景互動：長椅坐下與 YouBike 騎乘（2026-12-13）

### 改動
- `src/logic/interact.js`：新增場景互動純函式（`nearestBench`、`nearestBikeStation`、`parkedBikeSpot`、`nearestParkedBike`、`promptForOutdoor`）
- `src/logic/pose.js`：新增 2-Bone 平面逆向運動學純函式 `solveLegIK()` 並整合進 `computeAnimePose()`，依模型實際髖高與大腿／小腿骨長精確算出 `hipX`、`kneeX` 與水平補償 `footX`，讓雙腳在任何相位下皆緊貼曲柄踏板
- `src/scene/character.js`：載入模型時量測實際骨長 `legMetrics`，踏板維持水平旋轉（`pedal.rotation.x = -phase`），匯出 `createYouBikeMesh()`
- `src/main.js`、`index.html`：串接長椅坐下／起身、YouBike 借車／還車，以及路邊「`E` 停放下車」時將單車整齊停放於旁（可隨時再按 `E` 騎乘，不再憑空消失）
- `tests/interact.test.mjs`、`tests/pose.test.mjs`：新增 `solveLegIK` 正向運動學誤差 < 1 mm 驗算、路邊停車與重騎測試

### 驗證
- `node --test tests/*.test.mjs`：276 項全部通過

### 尚未驗證
- 尚未於瀏覽器實際操控驗證 2-Bone IK 腳貼踏板與路邊停放單車視覺效果

## v0.60 新增遊戲內 BGM 播放器與開關（師大營歌《Be The Star》）（2026-12-13）

### 改動
- `assets/audio/be-the-star.mp3`：匯入使用者提供的師大伯樂大學堂營歌《Be The Star》音檔（9,593,208 bytes）
- `scripts/serve.mjs`：補上 `.mp3: 'audio/mpeg'` MIME type
- `src/logic/bgm.js`：新增 BGM 純函式邏輯（`BGM_TRACK` 指向 `./assets/audio/be-the-star.mp3`、`parseBgmMuted` / `serializeBgmMuted`、`clampVolume`、`shouldAutoStartBgm`、`bgmButtonState`）
- `tests/bgm.test.mjs`：新增 5 項單元測試覆蓋路徑設定、偏好讀寫、音量夾限、首次互動自動啟動判定與按鈕文案狀態
- `index.html`、`src/main.js`：工具列新增「音樂」切換鈕與 `B` 鍵快捷鍵、`#help` 說明表補上音樂控制說明、實作 `setupBgm()`（首次互動自動循環播放、靜音記憶於 `localStorage`、音檔未放置時靜默提示不報錯）
- `assets/audio/README.md`：補充音檔命名與放置說明

### 驗證
- `node --test tests/bgm.test.mjs`：5 項全部通過
- `node --test tests/*.test.mjs`：269 項全部通過

### 尚未驗證
- 尚未於瀏覽器實機點擊確認《Be The Star》實際出聲播放與靜音切換互動

## v0.59 修正角色靠近樹木時樹木消失的問題（2026-12-12）

### 改動
- 於 `src/logic/props.js` 新增純函式 `shouldHideTreeCanopy([tx, tz], cam, { radius = 1.45, minY = 2.0, maxY = 6.2 })`：
  - 將原本 `4.8 m` 大半徑把整棵樹（含樹幹）直接隱藏的行為，修正為僅在鏡頭本體真的鑽進樹冠內部（水平 `< 1.45 m` 且高度位於樹冠層 `2.0～6.2 m`）時才暫時隱藏樹冠避免擋死畫面
  - 樹幹永遠保持顯示不消失，角色貼近或繞行樹旁時整棵樹穩穩留在原地
- 更新 `src/scene/streetscape.js`、`tests/props.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：264 項全部通過（新增 `shouldHideTreeCanopy` 測試）
- 瀏覽器貼樹實測（`http://127.0.0.1:4173/?hour=14`）：讓主角貼著和平東路行道樹樹幹站立並左右旋轉鏡頭，確認樹幹與樹冠＋墨線描邊完整顯示不消失，主控台 0 錯誤

### 尚未驗證
- 尚未逐一測試所有公園密林內把鏡頭刻意拖進低矮樹冠中心時的遮蔽切換體驗

## v0.58 比照 2025 Google 街景精細重建綜合大樓（H201）1 樓商店街與 2～3 樓彩繪立面（2026-12-12）

### 改動
- 依 2025/1–2025/2 Google 街景（和平東路一段 129 號「國立臺灣師範大學綜合大樓」）完整重建綜合大樓南立面與主體外觀：
  - `src/logic/extras.js`：新增 `ZONGHE_SHOPS`（由西到東 7 大門面：薩莉亞 Saizeriya、紀咖啡 TSUDIN、STARBUCKS、綜合大樓正門與水粵香、7-ELEVEN、街口炙燒、三商巧福）與 `zongheArcadeLayout(wall)` 純函式（計算店面開間、11 處騎樓柱列、戶外陽傘桌椅、東西兩端 FORTUNE PLAZA 導覽柱與東側公共電話亭座標及碰撞，避開正門出入口）
  - `src/scene/extras.js`：新增 `addZongheArcade(scene, wall, layout)`，含高解析發光燈箱招牌與落地玻璃櫥窗、騎樓凹槽柱列與柱牌、2～3 樓潔白垂直凹凸折板裙樓＋正中央「大師師大」幾何彩繪壁面、星巴克深綠傘、7-ELEVEN 米白 CITY CAFE 傘、水粵香紅底直立關東旗、兩端 FORTUNE PLAZA 多格彩色導覽燈箱柱與復古紅框玻璃公共電話亭
  - `src/scene/textures.js`：新增 `zongheTowerFacade()`（暖赤陶粉紅褐小方磚＋淺米白垂直壁柱＋雙扇銀框橫窗）並加入 `WINDOW_RECTS.zongheTower` 夜間亮燈遮罩
  - `src/data/styles.json`、`src/main.js`：更新 `H201` 設定為 `facade: 'zongheTower'`、`extras: 'zongheArcade'`，南門改用專屬正門大廳（不重疊通用小雨遮），並自動納入全場景日漫賽璐珞與漫畫墨線
- 更新 `tests/extras.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：263 項全部通過（新增綜合大樓 1 樓 7 大門面配置、比例總和、戶外擺設不擋正門入口測試）
- 瀏覽器日夜三視角實測（`http://127.0.0.1:4173/?hour=14` 與 `?hour=21`）：
  - 白天全景與 1 樓商店街近景：由西到東薩莉亞、紀咖啡 TSUDIN、STARBUCKS（深綠傘）、綜合大樓正門＋水粵香、7-ELEVEN（米白傘）、街口炙燒、三商巧福、FORTUNE PLAZA 導覽柱、紅框電話亭、2～3 樓白折板與「大師師大」幾何彩繪壁面、4～10 樓赤陶紅磚塔樓皆清晰無破面，正門入口黃圈對齊無重疊
  - 夜晚（`?hour=21`）：1 樓商店街招牌櫥窗與 4～10 樓窗戶皆柔和亮燈
  - 全程主控台 0 錯誤

### 尚未驗證
- 綜合大樓東西側山牆頂端延伸彩繪與地下停車場 129 號紅磚車道入口尚未獨立建模

## v0.57 修正 YouBike 站與公車候車亭偏移進馬路並對齊人行道方向（2026-12-12）

### 改動
- 於 `src/logic/roadmarks.js` 新增純函式 `placeCurbsideStation(pos, roads, { halfDepth, clearance, maxRoadDist })`：
  - 讓 YouBike 站與公車候車亭長邊一律平行最近汽車道路（取代原本 `r() * Math.PI` 亂數旋轉斜插車道），正面朝向馬路
  - 若原始 OSM 站點座標因車道寬度而落於柏油車道內，自動沿外側人行道法向推開至 `w / 2 + halfDepth + clearance` 以外，並避開對向車道／中央分隔島
- 更新 `src/scene/traffic.js`：全部 YouBike 站與公車候車亭改由 `placeCurbsideStation()` 定位，且推離馬路後若落入 `inCampus` 校內範圍亦不擺放
- 更新 `tests/roadmarks.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：262 項全部通過（新增 `placeCurbsideStation` 測試驗證全部 5 座 YouBike 站皆移出所有汽車柏油車道外且不斜插）
- 瀏覽器斜俯視實測（`http://127.0.0.1:4173/?hour=14`）：確認和平龍泉街口與臺灣師範大學（圖書館）南北兩側 YouBike 站與公車候車亭皆整齊平行停放於紅線外人行道上、不佔柏油車道亦不撞建築，主控台 0 錯誤

### 尚未驗證
- 尚未於畫面實景逐一飛至最遠離校園之錦安區民活動中心站點特寫（已由單元測試與幾何腳本確認距離車道外且未撞建築）

## v0.56 清除和平東路違停機車、補齊師大路口西側斑馬線、移除已填平地下道、修復樹破圖與腳底沉地（2026-12-12）

### 改動
- **清除和平東路中央分隔島與斑馬線旁違停機車**（`src/logic/roadmarks.js`、`src/scene/traffic.js`）：
  - 新增純函式 `canParkScooterAt()`，禁止於主要紅線幹道（`primary`／`secondary`）、單向分隔島道路、斑馬線（13 m 內）、公車站（11 m 內）、主幹道路口及校園內生成停放機車
- **師大路口西側新增行人穿越道**（`src/data/styles.json`、`src/main.js`）：
  - 於 `styles.json` 加入 `extraCrossings` 補齊和平東路一段×師大路口西側（東行 `[40.8, -58.7]` 與西行 `[42.1, -75.4]`）南北向兩段斑馬線，自動連動產生東行進口機車停等區、停止線與轉彎箭頭
- **移除已填平取消的人行地下道**（`src/main.js`、`src/scene/minimap.js`）：
  - 移除 3D 地下道階梯與雨遮入口、移除「按 E 走地下道」互動與小地圖／大地圖地下道虛線，並過濾舊 OSM `tunnel` 與地下道樓梯線段，讓原入口處回復平整人行道
- **修復尖頂樹破圖與人物腳底沉沒地下**（`src/scene/streetscape.js`、`src/scene/character.js`、`src/scene/roaddetails.js`、`src/scene/sportsfield.js`、`src/scene/props.js`、`src/scene/traffic.js`、`src/main.js`）：
  - 修正 `addTrees().hideNear()` 漏隱藏 `sides` 與 `cones` 且誤讀尖頂樹 `zero0` 矩陣造成「無樹幹浮空大綠錐」破圖的缺陷，改由獨立 `baseMatrices` 同步控制全部 5 層樹木網格與描邊
  - 全面壓薄室外地表、道路與標線高度層級（`0.006～0.052 m`），將主角與所有室外路人統一設於 `OUTDOOR_Y = 0.05`（室內為 `0`），腳底藍色光圈降至 `0.015`，解決主角走在斑馬線與人行道時雙腳沉沒地下的問題
- 更新 `tests/roadmarks.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：261 項全部通過（新增 `canParkScooterAt` 與師大路口西側新增行人穿越道測試）
- 瀏覽器三視角實測（`http://127.0.0.1:4173/?hour=14`）：
  - 師大路口俯瞰：確認西側新增南北向兩段斑馬線與東行機車停等區、和平東路中央分隔島無違停機車、地下道入口與小地圖虛線皆已清除
  - 和平東路斑馬線近景：主角雙腳鞋子完整穩踩斑馬線不沉沒、騎士停於停等區禮讓、路面與分隔島無違停機車
  - 樂智樓北側人行道與行道樹旁：原地下道已完全移除平整、行道樹與尖頂樹皆完整無破圖、主角雙腳穩踩人行道
  - 全程主控台 0 錯誤

### 尚未驗證
- 尚未於高影格率與實體手機裝置實測壓薄後 0.004 m 層間距在遠距視角是否會出現輕微深度緩衝閃爍

## v0.55 全面修正地上道路標線與移除校內腳踏車（2026-12-12）

### 改動
- **地上道路標線全面修整**（`src/logic/roadmarks.js`、`src/logic/roadlines.js`、`src/scene/roaddetails.js`、`src/main.js`）：
  - 新增 `inCrossRoad()` 與出口側判斷：十字路口「出口側」斑馬線不再於路口中央誤畫停止線、機車停等區與轉彎箭頭，僅於進入路口的來車側繪製
  - `roadLines()` 補齊未共用精確頂點之交叉道路幾何交會切除，並濾除路口內極短殘線（`< 3.5 m`），消除師大路口中央白十字殘影線
  - `fillMissingLanes()` 優先繼承較長主路段車道數，修正師大路長路段被 17 m 路口轉彎段帶歪車道數導致左右不對稱的問題
  - 路緣紅線避開「公車停靠區」黃框，不再重疊於黃框邊緣
  - 調整路面高度層級為「人行道 `0.10` < 校內車道 `0.11` < 一般汽車柏油 `0.13` < 標線 `0.17～0.20`」，消除橫穿路口之灰條人行道切斷柏油路的破圖問題
  - 修正「公車停靠區」貼圖 `flipV` 解決文字上下顛倒；重繪高解析（`512×256`）加粗白色方向箭頭，並將多車道寬幅機車停等區升級為雙組並排清晰機車剪影＋「機車停等區」標字
- **移除校內所有腳踏車**（`src/main.js`、`src/scene/traffic.js`）：
  - 移除校內教學／生活建築門口旁所有腳踏車停車架（不再呼叫 `addBikeRacks`）
  - 限制騎腳踏車之行進 NPC 僅能行駛於「完全位於校外」的大馬路人行道（排除 `campusRings` 內所有步道與校內車道），並過濾落於校內之腳踏車站點，確保校內零腳踏車（保留校外馬路旁 5 座真實 YouBike 站點）
- 更新 `tests/roadlines.test.mjs`、`tests/roadmarks.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：259 項全部通過（新增路口出口側不畫停等區／停止線／箭頭、路緣紅線避讓公車停靠區、師大路主線車道數一致化等測試）
- 瀏覽器三視角實測（`http://127.0.0.1:4173/?hour=10`）：
  - 師大校門與和平東路×師大路口俯瞰：路口中央無殘影白線與出口側停等區、灰條不再切斷柏油、師大路雙向對稱、校內無腳踏車架與校內腳踏車
  - 和平東路×泰順街大十字路口俯瞰：僅進口側畫機車停等區／停止線／粗白轉彎箭頭，路口南側柏油完整無遮擋
  - 和平東路近距斜俯視：「公車停靠區」黃字正向清晰且紅線於黃框處斷開、雙組機車停等區圖示與白色箭頭皆銳利清楚
  - 全程主控台 0 錯誤

### 尚未驗證
- 尚未逐一巡檢地圖最外圍（距離校門 400 公尺以外）巷弄之全部標線

## v0.54 角色服裝升級為臺師大經典帽 T（NTNU Hoodie）（2026-12-12）

### 改動
- 參考臺師大出版中心經典帽 T 款式與配色，於 `src/logic/people.js` 新增：
  - `NTNU_HOODIES`（4 款經典配色：師大經典酒紅 `ntnu-crimson`、丈青藍 `ntnu-navy`、質感麻灰 `ntnu-heather`、燕麥米白 `ntnu-cream`）
  - `isHoodieTopMaterial(name)` 與 `hoodieStyleFor(person)` 純函式
  - 主角 `PLAYER_PERSON` 預設穿著最具辨識度的經典師大酒紅帽 T（`ntnu-crimson`）；校園中穿帽 T 的路人則依種子自動輪換 4 款師大帽 T 配色
- 新增 `src/scene/hoodie.js`（`ntnuHoodieTexture()`）：
  - 以 VRoid 帽 T 原始白色布料褶皺貼圖為底，透過 Canvas `multiply` 疊色保留原本手繪日漫褶皺陰影與立體層次（不額外增加 GLB 檔容量）
  - 保留兩側米白棉繩＋淡金色繩頭細節
  - 前胸正中央印上拱形美式學院風 `NTNU`、飾線、`TAIWAN NORMAL` 與 `EST. 1922`；後背垂帽下方正中央（對齊 UV 中線接縫）印上拱形 `NTNU`、簡約師大古蹟三拱門意象徽記、`NATIONAL TAIWAN NORMAL` 與 `EST. 1922`；左袖上臂加印金色 `1922` 小標
- 更新 `src/scene/character.js`、`tests/people.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：257 項全部通過（含新增師大帽 T 款式設定與上衣材質判定測試）
- 瀏覽器正背面特寫實測（`http://127.0.0.1:4173/?hour=10`）：於校門噴水池廣場拍攝主角背面與正面特寫，確認師大酒紅布料褶皺、米白抽繩與金色繩頭、胸前與後背 `NTNU`／三拱門意象／`EST. 1922` 皆清晰置中、無左右鏡像反字亦無後背中線錯位，主控台 0 錯誤

### 尚未驗證
- 尚未逐一追蹤全校 8 位以上穿不同配色師大帽 T 路人的特寫畫面（4 款共用同一套 UV 與合成程式，已由單元測試驗證全部款式皆有效）

## v0.53 全場景升級為日系漫畫／動畫賽璐珞畫風與漫畫墨線輪廓（2026-12-12）

### 改動
- 新增純規則模組 `src/logic/animeStyle.js`（＋ `tests/animeStyle.test.mjs`）：
  - 定義與主角統一的日漫調色盤 `ANIME_PALETTE`（深暖咖啡黑墨線 `0x281e24`、清透日漫樹葉綠色票與室內／室外墨線透明度）
  - 提供 `toonRampLevels(kind)`（角色／建築世界／樹葉三種 4 階清透賽璐珞色帶）、`shouldConvertToToon()`（保留半透明玻璃與純發光車燈／號誌燈不誤轉）、`inkPolicyForMesh()`（立體建築／車輛／家具加硬邊墨線，地面鋪面與標線不加）與 `animeAtmosphere(day, phase)`（白天清澈晴空藍＋淡紫藍柔和背光、黃昏暖橘粉、夜晚深靛藍）
- 新增共用渲染模組 `src/scene/animeStyle.js`：
  - 統一 `getToonGradient()`、`convertMaterialToAnimeToon()`、`stylizeAnimeScene()`（批次把場景中建築、校門、地下道、車流、街景與室內轉為 `MeshToonMaterial` 並疊加快取 `EdgesGeometry` 遠景霧化墨線，墨線關閉 `raycast` 不干擾點擊）與 `attachInstancedOutline()`（共享 `instanceMatrix` 的 `InstancedMesh` 背面描邊）
- 串接既有場景：
  - `src/scene/character.js`：共用 `getToonGradient('character')` 與 `ANIME_PALETTE.ink`，並標記 `animeSkip` 避免重複套用
  - `src/scene/streetscape.js` 與 `src/scene/props.js`：樹木改用日漫清透葉色並加上同步 `hideNear` 隱藏的漫畫描邊；長椅、垃圾桶、花台加上細緻墨線描邊
  - `src/main.js`：套用日漫晴空／黃昏／夜空氛圍與柔冷背光，在室外場景與室內走廊／教室建立時自動呼叫 `stylizeAnimeScene()`，並同步重映射 `nightMats`、`shopMat` 與 `place.wallMat` 確保夜間亮燈與點選變色維持正常
- 更新 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：256 項全部通過（新增 4 項 `animeStyle.test.mjs` 測試）
- 瀏覽器多場景實測（`http://127.0.0.1:4173/?hour=10` 與 `?hour=21`）：
  - 白天校門／主角／樹木／行政大樓近景：建築、校門、樹冠與主角完美融為同一日漫畫風，點擊行政大樓正常開啟介紹卡（墨線不擋點擊）
  - 斜俯瞰整個校本部與圖書館校區：全區建築與周邊高樓具俐落墨線並自然淡入日漫晴空霧氣，遠景不糊黑
  - 夜晚（`?hour=21`）：天空呈深靛藍，校內外建築窗戶暖黃發光、路燈與車輛頭尾燈皆正常亮起
  - 室內（行政大樓 1F）：走廊、樓梯、電梯、門牌與布告欄皆具備日漫賽璐珞著色與柔和墨線
  - 全程主控台 0 錯誤

### 尚未驗證
- 尚未於低階實體手機裝置實測疊加全區建築邊線與樹木描邊後的平均 FPS（省電模式開關維持運作）

## v0.52 優化日漫角色走路與跑步動作姿勢、步頻與手指曲度（2026-12-12）

### 改動
- 修正日漫角色走路與跑步動作（`src/logic/pose.js`、`src/logic/gait.js`、`src/scene/character.js`）：
  - 調整步態切換門檻（`POSE_STRIDE = { walk: 2.8, run: 3.6 }`、`LIMITS.walk = [0.35, 1.85]`），讓一般移動（`4 m/s`）呈現優雅輕快的步行姿態，按 Shift／雙擊衝刺（`7 m/s`）才切換為跑步，不再一按方向鍵就強制狂奔
  - 新增 `cadenceHz(speed, runBlend)` 控制自然步頻上限（路人悠閒漫步、主角步行輕快、衝刺俐落），解決原本步頻過快像快轉電風扇的問題
  - 重寫 `legAngles()` 與 `armAngles()`：改用雙諧波＋圓周高斯屈膝曲線，走路柔和前跨與提膝緩衝，跑步重心前傾、大腿前抬克制後甩且全週期維持微屈膝緩衝（不再踢出直棍腿）；跑步手臂緊實彎肘約 70°～92°、上臂克制前擺並略向胸前內收（解決原本前臂往前平伸攤手的怪姿）
  - 修正軀幹前傾時的頸部／頭部反向平視補償，並依走路（支撐中期微抬、跨步貼地不沉陷）與跑步（蹬離彈起、著地微沉）分開計算 `hipOffsetY`
  - 補齊左右手全部三節指骨（`Index1–3`、`Middle1–3`、`Ring1–3`、`Little1–3`）與大拇指（`Thumb1–3`）自然曲度：站立與走路放鬆微彎不張掌，跑步時四指與大拇指自然收握成拳，揮手打招呼時才張開
- 更新 `tests/gait.test.mjs`、`tests/pose.test.mjs` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：252 項全部通過（新增 `cadenceHz`、走路 `4 m/s`／跑步 `7 m/s` 切換門檻、跑步屈膝緩衝、彎肘與握拳等測試）
- 瀏覽器側面與前側面實測（`http://127.0.0.1:4173/?hour=10`）：於校內空曠噴水池廣場分別實測一般走路（`KeyD`）與按 Shift 全速跑步（`ShiftLeft + KeyA`／`KeyS+KeyD`）並逐張檢視截圖，確認步態、膝蓋曲度、彎肘貼身、手指與大拇指握拳、腳掌著地高度皆自然流暢，主控台 0 錯誤

### 尚未驗證
- 尚未於高影格率（120Hz+）與低階實體手機裝置實測長時間連續跑走的視覺流暢度

## v0.51 比照 Google 街景升級北側與校本部 12 棟建築立面（2026-12-12）

### 改動
- 依第二批 Google 街景檢視結果（2025/2 師大路與校本部、2025/3 進修推廣學院、2021/2 和平東路產學館、2011/3 校內操場視角），於 `src/scene/textures.js` 新增 6 套專屬立面貼圖與夜間窗戶發光遮罩：
  - `campusRedGridFacade()`（深暖紅褐面磚＋規律垂直深凹方窗＋淺灰樓板橫帶）：套用於誠、正、勤、樸四棟校訓大樓（H107–H110）、教育學院大樓（H205）與樂群樓（H106）；正大樓與樂群樓同步加上灰色斜屋頂（`hipSlate`）
  - `verticalBrickPiersFacade()`（橘紅磚垂直密排柱列與深凹窄窗）：套用於產學館（H209）與音樂系館（H114）
  - `salmonTowerFacade()`（柔和粉橘米杏面磚＋深色水平方窗與淺灰窗台）：套用於進修推廣學院大樓（H204）
  - `brickGymFacade()`（厚實紅褐面磚＋粗壯磚柱＋頂層規律高側方窗＋淺灰屋頂線腳）：套用於體育館（H112）與游泳館（H111）
  - `clinicBrickFacade()`（橘紅面磚＋鮮明淺灰水平混凝土帶＋銀框雙開窗）：套用於健康中心（H104）
  - `lezhiGrayFacade()`（淺灰洗石子外牆＋銀鋁框連續水平帶窗）：套用於樂智樓（H103）
- 更新 `src/data/styles.json`（每棟皆附 `facadeNote` 註明參考街景日期與角度）、`src/main.js` 與 `HANDOFF.md`

### 驗證
- `node --test tests/*.test.mjs`：251 項全部通過
- 瀏覽器斜俯視實測（`http://127.0.0.1:4173/?hour=10`）：截圖確認校本部（誠正勤樸、樂群、健康中心、樂智、體育館、游泳館、音樂系館）與圖書館校區（進修推廣、教育學院、產學館、總圖、博愛、羅馬廣場）共 12 棟升級建築之色彩、屋頂與窗格立面皆正常無破面，主控台 0 錯誤

### 尚未驗證
- 各棟建築背向馬路之其餘立面（係依單側或雙側街景視角推估全棟一致材質）
- 男一舍／女一舍、美術系館、管理學院、音樂學院四棟尚未逐一比對街景

## v0.50 比照 Google 街景重塑和平東路地標與圖書館校區、擴充師大特色對話（2026-12-12）

### 改動
- **師大校門正門大牌樓**（`src/scene/gate.js`，參考 2025/2 Google 街景和平東路一段 162 號）：
  - 警衛室升為實際 2 層樓高（`GUARD_HEIGHT = 6.0`），補上淺灰洗石子基座、淺灰城垛女兒牆與 1／2 樓白鋁框雙開窗
  - 門柱升級為 7.4 m 三段式紅棕面磚與淺灰城垛冠部，橫跨中央大門加上淺灰混凝土大橫梁與由右至左橫式金色浮雕「學大範師灣臺立國」
  - 門柱內側補上敞開的黑鐵尖矛雙開門、左側小型金色門牌匾額與車道白色減速條紋
- **師大總圖書館 H202 與博愛大樓 H203**（`src/scene/textures.js`、`src/scene/extras.js`、`src/data/styles.json`，參考 2025/2 與 2011/3 街景）：
  - 新增 `libraryBrickFacade()`（暖紅褐色丁掛面磚＋深色鋁框細窗櫺水平帶窗）並同步加入夜間窗戶發光遮罩
  - 總圖書館補上南側西塔樓頂白色「NTNU」字牌、屋頂中央大型玻璃採光天窗與北側圓弧入口金色由右至左「館書圖」門楣
- **師大和平人行地下道入口**（`src/scene/underpass.js`，參考 2025/1 街景）：
  - 改建為深黑拋光花崗石低矮基座＋無框透明玻璃護欄＋端頭淺灰石柱＋銀色不鏽鋼扶手＋白色鋼構方柱與斜向鋼拉桿懸吊的微傾斜清透玻璃平板雨遮
- **圖書館校區地圖與羅馬廣場修復**（`src/data/campus.json`、`scripts/build-campus-data.mjs`、`src/data/styles.json`、`src/main.js`、`src/scene/minimap.js`）：
  - 羅馬廣場大外框 `w592227591` 由 `park` 改為 `plaza`，調整鋪面高度層級讓 18 塊對稱幾何草坪花圃清晰浮現
  - 羅馬廣場東西兩側 5 處無名構造物（`w592227609`～`w592227628`）加入 `passages` 改為一樓挑空開放柱廊，不再顯示成封閉紅磚小屋
  - 新增 `campusDriveTexture()`，校內 `service` 通道在 3D 場景與大地圖改以溫潤淺灰鋪面呈現，與和平東路黑柏油區隔
- **路人對話擴充**（`src/data/tips.json`）：新增羅馬廣場二一傳說、誠溪冷知識、總圖半圓弧與天窗、博愛樓保留 1952 舊圖書館山頭、紅樓古蹟、維也納森林、噴水池、校慶啦啦隊、三校聯盟與校門題字等特色台詞並附 `_sources` 出處

### 驗證
- `node --test tests/*.test.mjs`：251 項全部通過（含更新 `tests/entrances.test.mjs` 驗證羅馬廣場 `plaza` 與 7 處挑空柱廊穿廊）
- 瀏覽器實測（`http://127.0.0.1:4173/?hour=10`）：截圖確認師大校門正門、總圖書館南立面與地下道入口、圖書館校區與羅馬廣場俯瞰皆與街景相符，主控台 0 錯誤

### 尚未驗證
- 總圖書館北側於 2024/9 街景包覆施工鷹架，北側圓弧細節係參考 2011/3 街景；博愛大樓 1 樓古典門廊立體幾何待後續進一步細化

## v0.49 地下道入口與實習展示車外觀細節升級（2026-12-12）

### 改動
- `src/scene/underpass.js`（參考臺北市傳統人行地下道特徵強化）：
  - 兩側矮牆改用淺米灰磁磚貼圖＋深灰石材頂帽、亮銀雙層不鏽鋼圓管扶手與立柱
  - 入口前端加黃黑警示貼條與貼地導盲磚；階梯貼圖加上右側腳踏車牽引斜坡帶
  - 原本平板雨遮改為圓弧鋼骨肋條＋半透明藍綠採光罩與內部日光燈條
  - 招牌改為臺北市標準藍底白字雙語「⇣ 人行地下道 / PEDESTRIAN UNDERPASS」
- `src/scene/showcase.js`（科工 TD 走道車輛實習教學區強化）：
  - 三輛拆裝展示車新增防滾架斜撐、斜前後擋風玻璃、後視鏡、引擎蓋油壓撐桿、外露煞車碟盤與紅色卡鉗、電動車橘色高壓配電盒（PDU）與散熱排
  - 工具推車補上手推桿、零件盤、扳手與機油桶；作業墊旁加反光三角錐與小型「車輛實習教學區（示意）」立牌（全部位於原有地墊與碰撞範圍內，不擋走道）
- 同步更新 `HANDOFF.md` 至最新進度（v0.49）

### 驗證
- `node --test tests/*.test.mjs`：251 項全部通過
- 瀏覽器近景實測（`http://127.0.0.1:4173/?hour=10`）：截圖確認和平東路地下道入口與機械／科工 TD 走道三輛展示車、引擎蓋撐桿、立牌字跡與走道淨寬皆正常無破面，主控台 0 錯誤

### 尚未驗證
- 地下道入口與展示車細節係依臺北市傳統地下道與大學車輛實習工場常見特徵示意，若使用者提供現場實景照片可再微調配色與細節

## v0.48 路口俯瞰檢查、缺漏車道數補齊與轉彎車道箭頭（2026-12-12）

### 改動
- `src/logic/roadlines.js` 新增 `fillMissingLanes`：OSM 未標 `lanes` 的汽車道由同名、同單雙向、同等級且相接或最近的路段繼承車道數（修正金山南路二段北行原本推算成 4 線與南行 2 線不對稱、和平東路一段路口短段跳成 4 線等問題）
- `src/logic/roadmarks.js` 新增 `junctionTurns`、`arrowKindForLane`：依斑馬線前方路口的實際汽車道分支（遵守單向道方向，不指向逆向單行道），為每個車道自動指派直行、左轉、右轉、直左、直右、左右箭頭；並改用同名路段檢查 `onSameRoad`，修正跨 OSM 短段接點（如和平東路×師大路東行）漏畫箭頭的問題
- `src/scene/roaddetails.js`：`arrowTexture(kind)` 依箭頭種類繪製 6 種白色標線箭頭並分組合併網格

### 驗證
- `node --test tests/*.test.mjs`：251 項全部通過（新增：缺漏 `lanes` 補齊驗證金山南路二段全線 2 車道；路口轉彎箭頭左右與單行道禁逆向、和平東路×師大路東行進口不漏畫）
- 瀏覽器俯瞰實測（`http://127.0.0.1:4173/?hour=10`）：逐一檢查**和平東路一段×師大路**、**和平東路一段×金山南路二段**、**和平東路一段×龍泉街／141巷／泰順街**三個主要路口；確認金山南路二段雙向皆為 2 車道、各路口直左／直行／直右箭頭彎向正確、中央分隔島路口斷開整齊，主控台 0 錯誤

### 尚未驗證
- 轉彎車道分配係由路網幾何推算（OSM 無 `turn:lanes` 標籤），非逐一對照每個路口現場禁左／專用道標誌

## v0.47 生活機能點與新生任務擴充（2026-12-12）

### 改動
- 新增 `scripts/build-poi.mjs` 與 `src/data/poi.json`（來源：OpenStreetMap，保留 ODbL 1.0 授權）：收錄和平校區範圍內 24 處真實生活機能點（ATM 5 處、郵局與郵筒 6 處、便利商店 6 處、校內餐飲與咖啡 7 處），加上 `campus.json` 的 10 處公車站與 5 處 YouBike 站，共 39 處
- 新增 `src/logic/poi.js`（純函式，附 `tests/poi.test.mjs`）：統一彙整生活機能點、支援中文名稱／類別／別名搜尋（依距離排序）、大地圖點選命中與可抵達室外找路終點
- 大地圖與小地圖顯示所有生活機能點圖示，大地圖圖例補齊 ATM／郵局／便利商店／校內餐飲，且在大地圖直接點圖示可開啟卡片並一鍵「帶我去」
- 上方搜尋框整合生活機能點搜尋（如輸入「ATM」「全家」「7-11」「郵局」「星巴克」「YouBike」「公車」），`guide.json` 亦為樂智樓（H103）、健康中心（H104）、游泳館（H111）補上常用別名（`verified` 維持 `false`）
- `src/data/quests.json` 新增 3 個新生任務（認識樂智樓、走訪普通大樓與文薈廳、探索和平東路北側教學大樓），合計 11 個任務
- 修正極近距離點擊地面產生單點路線時 `offsetLine` 拋出錯誤的邊界情況

### 驗證
- `node --test tests/*.test.mjs`：249 項全部通過（新增 `tests/poi.test.mjs` 5 項，確認 OSM 授權、搜尋排序、大地圖命中，以及從起點走得到每一個範圍內生活機能點與全部 11 個任務）
- 瀏覽器（本機 `http://127.0.0.1:4173/?hour=10`）：已驗證 11 個任務清單、搜尋「ATM」顯示結果與卡片並啟動路線、大地圖顯示新增生活機能圖示與圖例，主控台 0 錯誤

### 尚未驗證
- 店家營業狀態與 ATM／郵筒現場變動（依 OpenStreetMap 資料，畫面已標示以現場為準）

## v0.46 日漫畫風角色模型與賽璐珞墨線渲染（2026-12-12）

### 改動
- 依使用者要求優化角色外觀並改為日本漫畫畫風：主角與全部 34 位路人改用 Pixiv VRoid Studio 官方 **CC0** 範例日系動漫模型（7 款男女角色，來源與授權見 `assets/people/LICENSE.txt`），移除舊的 9 款低多邊形人物模型
- 新增 `scripts/slim-vrm.py`：精簡貼圖為 512px／256px、移除未用 MToon 貼圖與縮圖、只保留眨眼（`blink`）變形目標，並合併同材質網格（單一模型從 15～20 MB 降至 1.65～2.64 MB、primitives 從 63～131 個合併至 15～18 個）
- 新增 `src/logic/pose.js`（純函式，附 `tests/pose.test.mjs`）：驅動 VRM 標準 Humanoid 骨架的待機呼吸、自然站姿、走路、跑步、揮手與週期性眨眼，並依移動速度與步幅推進相位避免滑步
- `src/scene/character.js`：改用 `MeshToonMaterial` + 4 階日漫賽璐珞色帶、臉部與眼部清透補光，以及反面法線外推的深咖啡黑漫畫墨線描邊（`outlineWidthFor` 排除眼部與透明五官層，MASK 裁切材質沿貼圖 alpha 輪廓描邊）

### 驗證
- `node --test tests/*.test.mjs`：244 項全部通過（新增 `tests/pose.test.mjs` 4 項，更新 `tests/people.test.mjs` 檢查 7 款日漫模型骨架、眨眼目標、網格合併與描邊規則）
- 瀏覽器（本機 `http://127.0.0.1:4173/?hour=10`）：主角正面、側面奔跑與行政大樓門口日漫路人近景皆已截圖確認；五官清晰無黑臉、墨線描邊乾淨、動作方向正確且腳部貼地；主控台 0 錯誤

### 尚未驗證
- 實體手機同時載入 7 款日漫模型（總計約 14.8 MB）的首次載入時間與實際幀率

## v0.45 部署自動重試（2026-12-12）

- PR #18、#20、#21 合併後的部署都失敗在 `deploy-pages`（剛上傳的 artifact 查不到），手動重跑就成功
- `pages.yml`：第一次部署失敗時等 30 秒再試一次；PR 的測試和 main 的部署分開排隊，PR 不會取消 main 的部署
- 驗證：合併後看 main 的部署結果（見 PR #22）

## v0.44 地圖上的公車站與 YouBike 站、交接資料（2026-12-12）

- 大地圖、小地圖加上公車站（藍色「公」）與 YouBike 站（橘色「單」）圖示，位置來自 OSM（`campus.json` 的 busStops、bikeStations）；大地圖圖例加這兩項
- 新增 `HANDOFF.md`：現況、程式架構、使用者要求、開發流程、還沒做的事
- 驗證：240 項測試通過；瀏覽器打開大地圖看過圖示與圖例，主控台無錯誤
- 部署：PR #20 合併後部署失敗（GitHub Pages 找不到 artifact），手動觸發 workflow_dispatch 後成功

## v0.43 人行道不放障礙物、車道箭頭、公車停靠區（2026-12-12）

### 人行道不放障礙物（使用者要求）
- `src/logic/props.js` 新增 `clearOfRoads`：離每條路（汽車道、校內車道、步道、樓梯；地下道除外）的路緣至少一段距離
- 長椅、垃圾桶、花台（0.6 公尺）、腳踏車停車架（1.2 公尺）、灌木（0.8 公尺）都要在路面外
- 結果：停車架 15 處裡有 7 處原本壓在路上，改到別的位置或不放（剩 11 處）；灌木 62 叢裡 48 叢貼著步道，拿掉（剩 14 叢）
- 原本這批要加的人行道消防栓也拿掉

### 標線
- 停止線後面每個車道一個直行箭頭（10 公尺以上的路，115 個）：車道數照 OSM 的 `lanes`，單向道只在來車那頭；離其他斑馬線太近的不畫
- 公車站旁的「公車停靠區」：站牌最近的汽車道、靠站牌那側路邊，15 公尺黃框加黃字（9 處）

### 驗證
- 240 項測試通過（新增：箭頭位置與方向、單向道箭頭、停靠區位置、clearOfRoads）
- 瀏覽器：和平東路×師大路的箭頭方向；羅馬廣場旁步道不再有灌木；樸大樓門口停車架在鋪面上、不在路上

### 尚未驗證
- 箭頭一律畫直行，沒有轉彎車道的資料
- 停靠區的長度與位置是示意

## v0.42 招牌字不再被切掉（2026-12-12）

- 使用者回報招牌太小：入口招牌原本固定 4.2 公尺寬、64px 字，字多的（例如「科工大樓 TD 區入口」）兩端被切掉
- 入口招牌改成板子寬度跟著字數變（高 1.15 公尺，最寬 7.4 公尺，超過才縮字）
- 公車站牌、YouBike 站牌、室內標示牌、校門警衛室牌：字太長就縮字
- 驗證：237 項測試通過；瀏覽器看過科工 TD 區入口招牌完整顯示
- 部署：PR #18 合併後的部署失敗（重跑時 GitHub Pages 找到兩個同名的 artifact），這次合併重新部署

## v0.41 拆裝中的展示車、標線照 OSM 單向與車道數、學長姐台詞（2026-12-12）

### 展示車
- 使用者要求：車子停正、做成被拆裝過的樣子。三輛車改成與機械大樓南牆平行
- 方程式賽車：鼻錐、前翼、左前輪拆下來放旁邊，引擎外露，頂車架撐著
- 電動車：前半車殼拆掉、前蓋打開、馬達與高壓線外露，左側兩輪拆下疊著，電池組放地上
- 轎車：引擎蓋打開、前保險桿與右前輪拆下
- 每輛旁邊一台紅色工具推車；地墊往走道那側放寬，碰撞範圍包含零件

### 標線
- 向 OSM 查道路標籤，`campus.json` 加上 `oneway`（76 條）與 `lanes`（24 條），`build-campus-data.mjs` 重建會保留
- 單向道：不畫雙黃線，車道數照 `lanes` 畫白虛線（沒有就依路寬），一線道不畫；斑馬線只有來車那頭留停止線、停等區的空間，過了斑馬線馬上接回來
- 停止線、機車停等區：單向道只畫在來車那一側、橫跨整個路面（原本當雙向道畫，斑馬線另一頭也多了一個停等區，看起來很亂）
- 雙向道有 `lanes` 時，每個方向的車道數照它平分
- 單向道接成一條時不會被反過來接

### 台詞
- `tips.json` 新增 `life`（19 句師大活動與生活：西瓜節、伯樂大學堂、社團博覽會、校慶、迎新宿營、接駁車、國語教學中心、師大龍泉商圈與夜市…）與 `byRole`（交換學生、研究生、助教、大一同學、社團與系學會學長姐的專屬台詞）；來源列在 `_sources`
- 對話邏輯：每三句有一句講自己身分的事，其他輪流講地圖提示與師大生活

### 驗證
- 237 項測試通過（新增：單向道車道線、只在來車側留空、雙向道車道平分、單向道不反接、單向停止線與停等區、台詞每句都講得到、專屬台詞、來源）
- 瀏覽器：和平東路×師大路路口俯瞰；照使用者截圖角度看拆裝中的車

### 尚未驗證
- OSM 沒標 `lanes` 的路仍依路寬推算
- 台詞裡的活動細節（例如西瓜節月份）來自新聞報導，每年可能不同；「社博攤位有小點心」「系服」這類是角色閒聊的示意

## v0.40 草地路緣石（2026-12-12）

- 草地（`park`）邊緣加一圈矮路緣石（寬 16 公分、高 13 公分），步道、車道穿過草地的地方斷開，共 115 段；矮到可以跨過，不算碰撞
- `src/logic/props.js` 新增 `lawnCurbs`（先用外框篩掉離很遠的路，載入多花約 36 ms）
- 驗證：231 項測試通過（新增：沿邊緣、步道穿過處斷開）；瀏覽器看過行政大樓前的草地

## v0.39 科工 TD 區走道：展示車、移除擋路的樹（2026-12-12）

- 使用者指定：機械工程大樓南牆與科工大樓 TD 區入口之間的走道，靠機械大樓那側放展示車（那邊是車輛實習工廠），TD 區入口前的樹拿掉
- `styles.json` 新增 `showcase`：拿掉樹的範圍（OSM 的 3 棵樹）、3 輛展示車的位置與造型（方程式賽車、小型電動車、轎車，放在深灰地墊上，撞得到）；車子造型是示意
- `src/logic/props.js` 新增 `clearTrees`
- 驗證：230 項測試通過（新增：範圍內的樹拿掉、展示車不壓到建築）；瀏覽器照使用者截圖的角度看過

## v0.38 地下道（2026-12-12）

### 問題
和平東路（總圖前）與師大路的人行地下道，在地圖資料裡是一條步道，原本畫成人行道鋪面直接橫越馬路，看起來像馬路中間有一條步道。

### 改動
- 向 OpenStreetMap 查過全部 212 條道路的標籤：`tunnel=yes` 的有 4 條（和平東路地下道本體與南北兩端的通道、師大路地下道），在 `campus.json` 標上 `tunnel: true`；`build-campus-data.mjs` 之後重建也會保留
- 地下道不畫在地面上；接到地下道的 6 段樓梯畫成往下的入口：越往下越暗的石階（黃色止滑條）、兩側矮牆與扶手、下半段雨遮、藍色「地下道」牌子；整個樓梯口撞得到
- 走到入口按 E，淡出後從同一組地下道最遠的那個入口出來（和平東路南北互通、師大路東西互通）
- 大地圖用虛線畫地下道

### 驗證
- 228 項測試通過（新增 `tests/underpass.test.mjs`：樓梯頂端判斷、出口選擇、校園資料 6 個入口且南北互通）
- 瀏覽器：和平東路不再有橫越的鋪面；近看北側入口；按 E 從北側出口到南側（總圖那邊）

### 尚未驗證
- 入口的外觀（雨遮、牆的顏色）是示意，沒有對照實景
- 其他 `layer=-1` 但沒有標 `tunnel` 的步道（例如博愛樓前一圈）維持原樣

## v0.37 草地邊緣灌木（2026-12-12）

- 沿草地邊界、靠近建築（9 公尺內）的那幾段，往草地內種一排矮灌木（62 叢，示意）；門口 5 公尺內與任何建築裡不種；撞得到
- 驗證：224 項測試通過；瀏覽器看過羅馬廣場旁的灌木

## v0.36 機車變化、停放腳踏車、行道樹樹穴（2026-12-12）

- 路上的機車：約兩成是外送員（粉紅、綠色外送箱）、約一成載乘客
- 停放的腳踏車加輪輻、一半有籃子
- 人行道上的行道樹（離汽車道路緣 5 公尺內、不在草地裡）加方形樹穴（226 棵）
- 驗證：223 項測試通過（新增：行道樹判斷）；瀏覽器近看外送員機車、行道樹樹穴

## v0.35 道路標線連續化、路面接縫、樹、騎腳踏車的人、大地圖道路細節（2026-12-12）

### 問題
使用者要求地面道路標線跟實際吻合、不要突然斷開或接不起來。原因：
- 標線有兩套程式重複畫，都以「每一小段」為單位從頭畫：虛線每段重新起算、實線在折點斷開或重疊
- 和平東路是分隔島兩側各一條單向路，卻在每一邊中間畫雙黃線
- 標線與路緣石直接穿過路口與斑馬線
- 路面也是一段段方塊，彎道外側與路段交會處缺一塊三角形

### 改動
- `src/logic/roadlines.js`：同名同種、首尾相接的路段接成一條；偏移線轉角斜接；虛線依整條路的里程每 10 公尺畫 4 公尺；分隔島兩側的單向道（同名平行道路）畫白色車道線，雙向道路才畫雙黃線；路口（兩條以上的路交會點）與斑馬線（含停止線、有號誌的機車停等區）範圍內不畫；路緣石只在路口斷開
- 路面帶子改用斜接、路段交會處補圓形路面（用最窄路寬，不會鋪到人行道）
- 樹：闊葉樹三團樹冠、大小顏色各不同，約四分之一是高瘦的尖頂樹
- 騎腳踏車經過的人（YouBike 樣式、輪子會轉），遇到路人或玩家放慢
- 大地圖：汽車道加深色外框、畫出車道線與雙黃線（跟 3D 同一套）、斑馬線

### 驗證
- `node --test tests/*.test.mjs`：222 項全部通過（新增：斜接偏移、路段串接、虛線跨接點不重新起算、路口與斑馬線不畫、和平東路判定為分隔單向道）
- 瀏覽器：和平東路×師大路路口標線、路口不再有橫穿的白線；音樂系館旁路口沒有缺角或斑塊；樹形；騎腳踏車的人近看；大地圖道路細節

### 尚未驗證
- 每條路實際的車道數與標線（依路寬推算）
- 校外較遠的路口（只抽看了兩個路口）

## v0.34 拿掉分享功能（2026-12-12）

- 使用者表示這是單機遊玩、不需要分享：移除建築卡與教室卡的「分享」按鈕、`?place=`／`?room=` 連結（`src/logic/deeplink.js`）
- 驗證：217 項測試通過

## v0.33 屋頂細節、教室分享（2026-12-12）

- 屋頂水塔與樓梯間：平頂的校內建築也有，有分段的建築放在最高那段（水塔 395 → 458 個）
- 教室卡片加「分享」，複製 `?room=` 連結（教室代號可以再被讀回來）
- 驗證：219 項測試通過；瀏覽器看過屋頂、教室代號來回轉換

## v0.32 分享連結（2026-12-12）

- 建築介紹卡加「分享」：複製 `?place=H202` 連結（瀏覽器不讓複製時把網址顯示出來）
- 打開 `?place=H202` 直接選到那棟樓、`?room=誠306` 直接顯示教室卡片；亂填的參數不理（`src/logic/deeplink.js`）
- 驗證：219 項測試通過；瀏覽器打開兩種連結都正確
- 未驗證：剪貼簿在各瀏覽器的權限（Safari 等）

## v0.31 時間切換（2026-12-12）

- 右下角加「現在／白天／黃昏／夜晚」按鈕（T 鍵），記在這台裝置；晚上打開不用再看全黑的校園
- 驗證：217 項測試通過（新增：時間模式循環）；瀏覽器按四次依序切換、記住設定

## v0.30 地圖平面圖標示、載入進度、黑色物件修正（2026-12-12）

- 大地圖：有平面圖（樓層資料）的建築名稱旁加小方格圖示，圖例同步
- 載入畫面顯示目前步驟（建立建築與道路／載入路人、車輛與紅綠燈）
- 修正：行政大樓附近的門廊、塔樓等用了頂點顏色材質但沒有頂點顏色，畫成全黑；補上白色頂點顏色後顯示紅磚白邊
- 驗證：216 項測試通過；瀏覽器看過大地圖圖示、行政大樓附近門廊顏色；場景中缺頂點顏色的網格從有到 0

## v0.29 紅綠燈合併、平面圖房間篩選（2026-12-12）

- 效能：紅綠燈的燈桿、懸臂、燈箱合併，只留會變色的燈（網格 5,081 → 4,837）；合併後燈號照常變色
- 平面圖視窗加「找這層的房間」篩選框（科工 1F 輸入「辦公」從 17 間剩 3 間）
- 驗證：216 項測試通過；瀏覽器看過紅綠燈近看、平面圖篩選

## v0.28 手機搖桿、效能（2026-12-12）

- 觸控裝置左下出現虛擬搖桿：推多遠走多快、推到底就跑（`stickVector`），開始走時自動收起任務面板
- 效能：停放的機車（616 台）、腳踏車架依材質合併；行駛中的機車每台零件合併（`src/scene/merge.js`）。場景網格 14,502 → 5,081
- 驗證：216 項測試通過；手機尺寸模擬（375×812、觸控）推搖桿 2.5 秒走 17.8 公尺；合併後機車、腳踏車外觀不變
- 未驗證：實機手機的搖桿手感；低階手機的實際幀率

## v0.27 校內路燈、搜尋改善（2026-12-12）

- 校內步道每 30 公尺一盞路燈（示意，夜間會亮、會擋路），長椅避開路燈
- 搜尋：建築結果前加類別色點（跟大地圖一樣）、找不到時給範例、按「/」跳到搜尋框；下拉選單不再被任務面板蓋住
- 驗證：215 項測試通過；瀏覽器看過夜間校園、搜尋「大樓」的結果與色點、「/」快捷鍵

## v0.26 地圖圖例、步道小物、停車架、路線提示、任務面板收合（2026-12-12）

- 大地圖：校內建築依類別上色（教學、行政、生活、運動、藝文、宿舍、圖書），右下圖例；第一次打開以自己為中心（修正畫布尚未排版時尺寸為 0）
- 點小地圖直接打開大地圖
- 路線提示：上方顯示「前往 X・剩幾公尺・步行約幾分鐘」（以每秒 1.3 公尺估算），可按 ✕ 取消
- 任務面板可收合，記在這台裝置；窄螢幕預設收起來
- 校內步道旁的長椅、垃圾桶、花台（`src/logic/props.js`，示意位置，不擋門口與斑馬線，會擋路）
- 教學、生活類建築門口旁的腳踏車停車架（示意）
- 驗證：215 項測試通過；瀏覽器看過圖例、長椅、停車架、路線提示、面板收合、大地圖置中
- 未驗證：長椅、停車架的實際位置（示意）；手機上的面板收合

## v0.25 操場細節（2026-12-11）

- `src/logic/track.js`：由 OSM 內場輪廓推算 6 條分道線（1.22 m）、主軸方向、足球場標線（邊線、中線、中圈、禁區、球門區，依內場縮放、最大 105×68）
- `src/scene/sportsfield.js`：白色分道線與起跑線、內場割草條紋、足球場標線、兩座球門
- 內場草地原本被跑道整塊蓋住、還會跟跑道閃爍：改成內場畫在跑道上方 7 公分
- 驗證：212 項測試通過（新增：分道線間距、足球場在內場裡）；瀏覽器俯瞰看過，沒有閃爍
- 未驗證：實際操場是否有足球場標線、跑道幾道、內場是真草還是人工草皮（依標準樣式示意）

## v0.24 綜合大樓外牆依 Google 街景（2026-12-11）

- 新立面 `graniteBay`：米灰洗石子、直向壁柱分格的凹窗、窗下橫向窗台、淺綠玻璃白鋁框；加上窗下冷氣機（acUnits）
- 參考：Google 街景和平東路一段北側看綜合大樓南面（只看一個角度）
- 驗證：210 項測試通過；瀏覽器近看外牆與街景相近
- 未驗證：其他三面是否一樣；冷氣機數量比實際少（沿用原本的冷氣機擺放規則）

## v0.23 平面圖改用現場平面配置圖整理成的乾淨線稿（2026-12-11）

### 問題
使用者反映平面圖視窗畫得歪七扭八，要照他拍的圖；但直接放照片又很醜、跟介面不搭。
原本的平面圖是用描圖的房間矩形畫出來的（當時看縮圖目測描，位置與大小有誤差）。

### 改動
- `scripts/clean-plan-photos.py`＋`scripts/plan-photos.json`：把 15 張現場照片裁出平面圖區域、去掉光線不均、自動扶正，黑線轉深藍、底色轉米白，紅綠標示保留顏色，輸出到 `assets/plans/<建築>-<樓層>.jpg`（不帶 EXIF）
- 平面圖視窗：科工、機械各樓層顯示這些線稿（可縮放、拖曳、點兩下放大），下方一排房間按鈕可「帶我去」；其他大樓維持列出分佈圖的教室與單位
- 描圖的房間矩形仍用在 3D 室內（走得進去、有碰撞），平面圖視窗不再用它

### 驗證
- `node --test tests/*.test.mjs`：210 項全部通過（新增：每個平面圖樓層都有圖檔、圖檔不帶 EXIF）
- 逐張檢查 15 張線稿：沒有裁掉平面圖、沒有混到標題或圖例（科工 1F、機械 1F 裁切位置修過一次）
- 瀏覽器（本機）：機械 1F 開平面圖顯示線稿與房間按鈕，標示「你在這」

### 尚未驗證
- 照片有些微透視（拍攝角度），線稿四邊不是完全垂直
- 手機上縮放拖曳沒有在實機測過

## v0.22 俯瞰模式像地圖一樣操作（2026-12-11）

### 改動
- 俯瞰：左鍵（單指）拖曳平移、滾輪往游標縮放、右鍵（雙指）旋轉；平移沿地面，鏡頭中心不會拖出地圖範圍（`clampTarget`）；切到俯瞰時從玩家上方開始
- 跟隨視角維持原本的操作（左鍵轉視角）
- 建築介紹卡加「平面圖」按鈕（有樓層資料的建築），俯瞰點建築就能看平面圖

### 驗證
- `node --test tests/*.test.mjs`：209 項全部通過（新增：鏡頭中心限制）
- 瀏覽器（本機）：俯瞰左鍵拖曳後鏡頭中心移動；點機械工程大樓 → 介紹卡 → 平面圖視窗打開

### 尚未驗證
- 手機上俯瞰的單指平移、雙指旋轉沒有在實機測過

## v0.21 科技大樓與機械大樓之間的穿廊一樓挑空（2026-12-11）

### 問題
使用者指出往機械大樓北側的樓梯口走會被牆擋住，現場那裡沒有牆。原因：OSM 把兩棟之間的連接走廊畫成兩塊 10.8 m 高的建築（w602157709、w602157712），碰撞整塊當成實心；機械大樓北側入口因此被推到旁邊。

### 改動
- `styles.json` 的 `passages`：這兩塊一樓挑空（淨高約 3.4 m，約略）
- `src/logic/passages.js`：挑空的建築改成從 3.4 m 起蓋（parts.minH），轉角放柱子；碰撞與導航只擋柱子
- 畫出二樓樓板底面與柱子；機械大樓北側入口回到使用者標的位置（穿廊下的樓梯口）

### 驗證
- `node --test tests/*.test.mjs`：208 項全部通過（新增：穿廊底下走得到、柱子擋路、北側入口離標記 1.2 m 內）
- 瀏覽器（本機）：穿廊一樓挑空、只有柱子，入口光圈在穿廊下；穿廊下東西向整條走得過去

### 尚未驗證
- 穿廊實際淨高、柱子數量與位置沒有對照現場
- 科工大樓那一端（穿廊接科技大樓處）有沒有入口不知道，沒有加

## v0.20 科工走廊混搭、其他大樓走廊、路人照號誌過馬路（2026-12-11）

### 改動
- 使用者確認兩張走廊照片都在科工大樓拍的，同一棟兩種都有：科工大樓每段走廊依樓層與段落固定亂數選白牆（酒紅門、白天花板）或木紋牆板（深色門、黑格柵天花板），每層木紋比例 25%～75%，同一層兩種都有；機械大樓沒有照片，先用白牆樣式
- 其他教學大樓的示意走廊也照照片：灰色水磨石（微亮）、白牆黑踢腳板、兩側門上高窗、白天花板與日光燈、酒紅或深色門片配黑框
- 窄螢幕時樓層按鈕不再擋住室內名牌（CSS 順序問題）
- 有號誌的斑馬線（校門口穿越道、路口 25 公尺內的斑馬線，最多 10 處）各一位路人：行人綠燈而且剩下秒數夠走完才過，到對面休息 2～8 秒再走回來；車子會讓正在過馬路的人

### 驗證
- `node --test tests/*.test.mjs`：207 項全部通過（新增：走廊樣式混搭與每層不同、過馬路的狀態轉換、剩下的紅燈秒數）
- 瀏覽器（本機）：科工 1F 同一層看得到木紋與白牆兩段；誠大樓 1F 示意走廊；校門口兩位路人在中央分隔島等候，綠燈後往相反方向過馬路；樓層按鈕與名牌不重疊

### 尚未驗證
- 科工每一段走廊實際是哪一種樣式沒有對照現場（固定亂數）
- 其他大樓走廊的樣子是借用科工照片，沒有各自的照片

## v0.19 走廊、斑馬線、紅綠燈、大地圖與平面圖、機車路人、稱呼（2026-12-11）

### 改動
- **路人稱呼**：依模型性別挑稱呼（男生學長、女生學姊；研究生、助教等中性稱呼兩邊都有）
- **走廊（依使用者現場照片）**：水磨石地板（分隔條、微亮）、黑色踢腳板、房間與走廊之間的高窗、往房間裡開的門片與開關面板、軟木公布欄、樓梯口滅火器與逃生指示燈；天花板只從下面看得到。機械大樓＝白牆＋酒紅色門＋白天花板；科工大樓＝木紋牆板＋深色門＋黑色格柵天花板
- **斑馬線**：只留在汽車道上的，貼齊道路中心線與方向、長度等於路寬、去掉重複（141 → 79）；校內車道與人行道上的不再畫
- **紅綠燈**：OSM 號誌分給路口或路段中間的穿越道；路口每個角一根燈桿（懸臂、橫式三燈、行人小綠人），校門口過和平東路的穿越道兩側也有；燈桿不站在路面上、撞得到；車子照燈號停
- **大地圖**：滾輪／雙指縮放、拖曳、＋－、回到我；點建築出現卡片（帶我去、平面圖），點空地設定目的地
- **平面圖視窗**：切換樓層；科工、機械畫出現場平面圖，其他大樓列出分佈圖上的教室與單位；點房間「帶我去」直接導航；室內按「平面圖」或 P 標出目前位置
- **機車**：新造型（前擋板、後車殼、照後鏡、頭燈尾燈、騎士握把踩踏板、安全帽護目鏡）、轉彎傾斜；汽車與機車的車燈晚上會亮
- **路人**：互相閃避（往右讓）、走到底先停一下再回頭、大馬路兩側人行道上也有人走、幾棟樓門口有人站著聊天

### 驗證
- `node --test tests/*.test.mjs`：204 項全部通過（新增：稱呼與性別一致、走廊牆面朝向、斑馬線整理、紅綠燈配置與燈桿位置、地圖縮放平移、路人閃避／休息／人行道／聊天位置）
- 瀏覽器（本機）：機械／科工走廊對照照片；校門口與和平東路×師大路的紅綠燈與斑馬線；大地圖縮放、回到我、點機械大樓開平面圖、點 TC111「帶我去」設定路線；科工大樓裡按 P 顯示「你在這裡」；機車近看造型；主控台沒有錯誤

### 尚未驗證
- （已更正於 v0.20：兩張照片都是科工大樓）
- 各路口實際的號誌桿位置與燈頭數量沒有對照現場，只依 OSM 號誌點與路型配置
- （v0.20 已加上照行人號誌過馬路的路人）
- 手機上雙指縮放大地圖與平面圖沒有在實機測過

## v0.18 其他建築改用 OpenStreetMap 標的入口（2026-12-11）

### 問題
使用者指出圖書館正門在北側弧面，遊戲裡的入口卻在西南角；其他建築的入口也有些怪。原因：除了科工、機械（v0.17 手動指定），其他建築都是程式自動挑「離外牆最近、走得到的格子」，跟真正的門無關。

### 改動
- `scripts/build-entrances.mjs`：把 Overpass 匯出的 `entrance=*` 節點轉成 `src/data/entrances.json`（27 個點，2026-12-10 的 OSM 資料，保留 ODbL 授權標示）
- `src/logic/entrances.js` 的 `osmDoorsFor`：離外牆 4 m 內的入口才算；有主入口（`entrance=main`）只用主入口，沒有就用一般入口（最多 2 個）；同時貼著兩棟樓的點（相連處的門）不算
- 入口優先順序：`styles.json` 手動指定 → OSM 入口 → 自動猜
- 改用 OSM 的 12 棟：行政、普通、正、誠、樸、禮堂、男一舍、女一舍、綜合、圖書館、博愛、教育學院

### 驗證
- `node --test tests/*.test.mjs`：187 項全部通過（新增：OSM 入口都在門外走得到、圖書館正門朝北、只取主入口與排除相連處的規則）
- 瀏覽器（本機）：圖書館入口在北側弧面 (48.3, −135.1)，靠近顯示「按 E 進入 師大圖書館」
- 新舊入口對照圖：`入口對照圖.png`（本機產生，未放進 repo）

### 尚未驗證
- OSM 的入口是志工標的，沒有一一到現場確認；圖書館北側主入口與使用者截圖位置相符
- 仍是自動猜的 14 棟（樂智樓、健康中心、文薈廳、樂群樓、勤大樓、游泳館、體育館、音樂系館、美術系館、管理學院、音樂學院、進修推廣學院、美術館、產學館）OSM 沒有標入口，需要現場資訊才能修
- 樂智樓、進修推廣學院、美術館附近 OSM 有入口點，但離建築輪廓 11～16 m，沒有採用

## v0.17 科工、機械、TD 區的實際入口（2026-12-10）

### 問題
使用者在科工大樓西側（羅馬廣場）找不到入口進不去。原本每棟樓的入口是程式自動挑「離建築最近、走得到的格子」，科工落在南側靠機械大樓那邊；TD 區沒有自己的門；機械大樓只有北側一個門。

### 改了什麼
- `styles.json` 的 `doors`：指定每個門大約在哪（世界座標）、進門到哪一層、平面圖上的出生點；`src/logic/entrances.js` 把它貼到最近的外牆，再找門外走得到的格子
  - 科工大樓大門：西立面中段，面向羅馬廣場（使用者確認）→ 1F
  - 科工 TD 區入口：東南側矮樓的南面（使用者確認 TD 在東南）→ TD 區 1F
  - 機械大樓正門：南側電梯樓梯旁（使用者確認電梯樓梯凸出在南側）→ 1F 電梯旁
  - 機械大樓北側門（往科技大樓）：→ 1F 西北角樓梯口
- 一棟樓可以有好幾個門：每個門都有黃色光圈與雨遮招牌，靠近時提示門的名稱；從哪個門進去就從哪個門出來；存檔記住用的是哪個門
- 科工的落地柱列跟著移到西側大門那面
- 修正：淡出期間連續觸發兩次「離開建築」會出錯

### 測試
184 項全部通過（新增入口 3 項：每個門貼在外牆外且走得到、進門樓層在平面圖裡、出生點在走廊上；科工大門朝西、TD 入口在東南、機械正門在南與側門在北；貼牆法向朝外）

### 瀏覽器實測
- 四個門逐一走過去按 E：提示「進入 科技與工程學院大樓 大門」等名稱，分別進到科工 1F、TD 區 1F、機械 1F（電梯旁／西北樓梯口），離開後回到原本的門
- 從羅馬廣場看科工西立面：雨遮、招牌、台階、黃色光圈、柱列都在

### 依使用者標記微調
- 使用者在 Google 地圖標出現場拍平面圖的三個位置：科工西牆偏南（1F 大門）、科工南面偏東（TD 區）、機械大樓北面靠西（往科技大樓的通道口）
- 科工大門由西牆中段往南移約 7 公尺，TD 入口往東移約 5 公尺；機械北側門原本就在標記處
- 調整後門的位置：科工大門 (178.8, −148.6)、TD 入口 (225.3, −127.6)、機械北側門 (189.3, −123.1)，與標記相符

### 尚未驗證
- 使用者標的位置是大概的，門的位置也是大概對齊
- 科技大樓與機械大樓之間的穿廊：使用者決定不做（太複雜）

## v0.16 科工大樓、機械大樓照現場平面圖重做室內（2026-12-10）

### 資料
- 使用者到現場拍了 15 張「平面配置暨緊急疏散方向圖」：科工大樓主樓 1F～5F、TD 區 1F～4F、機械大樓 1F、1.5F 夾層、2F～5F
- 逐張描成 `src/data/plans.json`：每個房間、走廊、樓梯、電梯、廁所、中庭都是一個矩形（照片像素座標 × 比例），房間編號與名稱照牌子抄
- 方向經使用者確認：機械大樓「往科技大樓」那側靠科工大樓；科工大門面向西邊的羅馬廣場；TD 區是東南側矮樓。據此推出機械與科工 2F～5F 圖上方＝東，科工 1F 那張轉了 180°
- 描圖時沒有名稱的小房間不掛名稱牌；圖上同號的研究室（TD202、TD203）保留原編號，只在名稱區分 1～10

### 改了什麼
- `src/logic/planfloor.js`：由矩形自動算出牆（沿每條邊每 0.2 公尺看外側是走廊、別的房間還是外面）、每間房的門（開在接走廊最長那段的中間）、依房名擺家具（教室排桌椅、實驗室工作台、會議室長桌、研究室辦公桌與書櫃）
- `src/scene/planfloor.js`：地板（走廊磨石子、實驗室水泥灰）、2.6 公尺高的牆（沒有天花板，從上方看得到整層）、門楣與門框、門牌（編號＋名稱）、兩段式樓梯、電梯、廁所、中庭、大房間地上寫房名
- 房間可以直接走進去；牆與家具都有碰撞。資訊列顯示「現在在：TC115 …」；用搜尋帶路時，走進目標房間就顯示「到了！」
- 樓層：機械大樓 1F、1.5F、2F～5F；科工大樓 1F～5F 加 TD 區 1F～4F（樓層按鈕主樓在上、TD 區在下）
- 搜尋找得到這兩棟每一間房：例如「汽車工場」→ 科工 TD 區 1F、「TC115」→ 機械 1F
- 分佈圖抄的 H207、H208 系所清單改由平面圖取代

### 測試
181 項全部通過（新增平面圖 6 項：資料格式、出生點在走廊上、每一間有名稱的房間都有門且從出生點走得到〔用實際的牆與家具算路徑〕、每扇門用碰撞走得過、牆擋得住、同名房間不隔牆且家具不擋門口；樓層測試加上 1.5F、TD 區與平面圖房間搜尋）
- 測試在開發中抓到：描圖時房間與走廊之間留了縫導致門開錯邊、樓梯口平台沒接到走廊、廁所蓋到走廊、TD 區左上角房間的走廊沒接通、一扇只有 0.9 公尺寬的門，都已修正

### 瀏覽器實測
- 主控台無錯誤
- 機械 1F、科工 2F、TD 區 1F 的俯視截圖與平面圖對照，房間排列一致
- 搜尋「汽車工場」→ 帶我去 → 直接進 TD 區 1F，TD101 門口有黃圈；把角色放進 TB214 → 顯示「到了！TB214 科技系 系學會辦公室」

### 尚未驗證
- 房間大小與位置是依照片估計，沒有實測；平面圖不是等比例，整層的長寬與 3D 外觀不完全對得上
- 室內與外觀沒有對位（進門後是另一個場景），TD 區與主樓之間的連通也沒有做
- 其他大樓仍是分佈圖＋示意走廊

## v0.15 校方分佈圖的樓層、科工學院／機械大樓／美術館外觀（2026-12-10）

### 資料
- 使用者提供校方「和平校區分佈圖（一）（二）」與「和平校區Ⅰ、Ⅱ配置圖」。逐格抄成 `src/data/floors.json`：16 棟大樓各樓層的教室編號與單位（誠正勤樸的教室、行政大樓與普通大樓的處室、教育學院／綜合／博愛／進修推廣／科工／機械大樓的系所）。圖上字太小、看不清楚的格子沒有抄
- 圖上有 勤301、樸105 等教室，勤、樸的教室代號改為「已確認」；普 仍是推測
- 樓層數以分佈圖為準（誠、勤 10 層，原本 OSM 推算 11 層）；圖上只列部分樓層的（體育館、產學館、圖書館）標 `partial`，其餘樓層由 OSM 高度推算
- **科技與工程學院大樓（H207）原本不在地圖上**：OSM 裡它是「多邊形關係」，轉換程式只處理一般封閉線而漏掉。已修正 `scripts/build-campus-data.mjs`；因 repo 沒有原始 OSM 檔，另用 OSM 官方 API 下載該關係與附近分段，照同樣規則補進 `campus.json`（只多這一棟，其他資料逐項比對完全相同）。投影用 H208、H205 對齊，誤差 6 公分內

### 改了什麼
- 搜尋找得到處室與系所：「註冊組」→ 行政大樓 1F；「圖文傳播」→ 科工學院 B2／B1／1F…；帶我去會直接到那一層，門上方黃色大牌子
- 16 棟大樓可換樓層（含 B1、B2），門牌照分佈圖；單位門牌放門上方、名稱太長分兩行；單位門後依名稱用辦公室／演講廳／展覽室等示意室內
- 建築資訊卡多了「樓層簡介」，標明出處
- 外觀依使用者提供的 Google 街景截圖（只當參考，沒有放進專案）：
  - 科工學院、機械大樓：紅褐磚面＋灰色混凝土柱、窗頂遮陽板、鐵窗、牆上冷氣機；科工學院入口那面加一排落地大柱與柱頂橫樑、入口三階台階
  - 美術館：深灰石板外牆夾耐候鋼板與窄長窗、入口黑色方框門廊（內側鏽紅鋼板、玻璃門）、屋頂邊緣綠化、深色女兒牆
- 點地面的引導線變細：3D 路線寬 1.4 → 0.45 公尺，小地圖、大地圖的線也變細
- 柱子與門廊側牆都加入碰撞；測試確認從入口外面走得到門口、門廊開口走得進去、側牆擋得住

### 測試
175 項全部通過（新增樓層 6 項：樓層標籤、每棟對得到建築且教室編號放對樓層、每層的門、找處室含臺／台、單位室內類型、每棟每層每扇門都走得到；配件 5 項：H207 有入口、入口牆法向、柱列不擋門口且走得到、冷氣機位置、門廊開口與側牆）

### 瀏覽器實測
- 主控台無錯誤
- 搜尋「註冊組」→ 卡片顯示行政大樓 1F 與出處 → 帶我去 → 進行政大樓直接在 1F，門上方黃色門牌可讀
- 科工學院：樓層按鈕 5F～B2；1F 門牌為技術職業教育研究中心、工業教育學系、圖文傳播學系
- 外觀截圖：科工學院（柱列、冷氣機、台階）、美術館（石板、鏽紅鋼板、黑色門廊）。頁面被隱藏時另外用一個渲染器把場景畫出來截圖

### 尚未驗證
- 外觀只依幾張街景照片，機械大樓的白色山牆、建築間的穿廊都還沒做
- 分佈圖上看不清楚的小字單位沒有收錄；走廊上門的順序與左右側是示意
- 分佈圖的年份未標示，單位可能已搬遷
- 沒有組員以外的人試用過

## v0.14 課表教室查詢、可換樓層的教學大樓（2026-12-10）

### 查到的資料（都在 `src/data/rooms.json` 記出處與查證日期）
| 資料 | 出處 | 怎麼確認的 |
|---|---|---|
| 教室碼規則：大樓＋樓層＋兩碼流水號（誠＝1、正＝2、綜合大樓＝7）；範例 誠1-01、正4-02A、綜10-01；11111＝教室自排 | 臺師大開課查詢「上課地點時間欄位說明」PDF | PDF 中文字層是舊編碼抽不出字，改把頁面轉成圖片逐頁看 |
| 教402、正205、正206、誠207、綜1001；節次 1～10、A～D 的時間 | 地理系 111-2 日間課表總表 | 同上，看圖片 |
| 正大樓 1 樓是 正101～正106 | 進修推廣學院「正大樓指示圖」 | 同上，看圖片 |
| 誠306 | 臺大聯盟課程查詢（Python程式設計入門，113-1） | 網頁文字 |

- 確認過的大樓代號：誠、正、綜（綜合大樓）、教（教育學院大樓）。勤、樸、普是依大樓名稱推測（`confirmed: false`），查詢時畫面會提醒
- 處室在哪一層（教務處、學務處等）網路上查不到，**沒有放**
- 室內照片：網路搜尋找不到誠正勤樸大樓的室內公開照片；瀏覽器面板連 Wikimedia Commons、廠商案例頁都被擋。走廊與教室內部維持「示意」

### 改了什麼
- 搜尋可以輸入課表教室（`src/logic/rooms.js`）：「誠306」「誠1-01」「綜1001」「正402A」「教B101」或整段「一 1-2 本部 誠1-01」；顯示大樓、樓層、上課時間、出處；公館／林口校區、教室自排、樓層超過大樓都有提示
- 「帶我去」：自動走到那棟大樓，進門直接到那一層，目標教室門上有黃色箭頭與地上光圈；進教室後顯示「到了！」
- 教學大樓改成可換樓層（`src/logic/floorplan.js`）：走廊兩側教室門牌照課表編號（有出處的教室一定出現）、樓梯、電梯、樓層號、樓層指引、飲水機、滅火器、佈告欄、磨石子地板；左側樓層按鈕或 Q／R 換樓層；教室門口按 E 進教室，出口回到同一扇門前
- 樓層數由 OSM 高度推算（每層約 3.6 公尺），不是官方資料
- 開發中修正：靠鏡頭那面牆的教室門原本是立體方塊，從牆外看變成一片片灰板擋住走廊；改成只有正面的平面

### 測試
164 項全部通過（新增 10 項：代號解析、整段課表、非代號不誤判、已知教室都有出處且大樓代號已確認、結果說明、反查；走廊門牌、加長、每扇門與出口都走得到、門口偵測）

### 瀏覽器實測
- 搜尋「一 1-2 本部 誠1-01」→ 第一筆「教室 誠101｜誠大樓 1 樓，01 號教室」
- 搜尋「誠306」→ 卡片顯示位置與出處 → 帶我去 → 規劃路線 → 進誠大樓直接到 3F，誠306 標為目標 → 按 E 進教室，顯示「到了！」→ 出口回到 3F 誠306 門前
- R／Q 換樓層正常；正大樓 1 樓出現 正101～正106；行政大樓等非教學大樓維持原本的單一室內
- 主控台無錯誤

### 尚未驗證
- 沒有組員以外的人試用過
- 勤、樸、普的大樓代號；各樓層實際有幾間教室、在走廊哪一側
- 手機上的樓層按鈕操作

## v0.13 鏡頭不再讓角色打轉、道路細節、校門與圍牆（2026-12-10）

### 鏡頭（`src/logic/camera.js`）
- 原因：方向鍵照鏡頭方向換算，鏡頭又一直自動轉到角色背後。按左右時「側邊」跟著鏡頭轉，角色繞圈；按後退時鏡頭要繞到背後、後退方向又翻過來，角色原地打轉
- 修正：只有「只按前進」或自動走路時鏡頭才跟到背後；側移、後退時鏡頭不動
- 測試重現了舊問題：舊做法按住後退 3 秒、右鍵 5 秒，角色都轉超過 360°；新做法分別只轉 180°、90°
- 瀏覽器實測：按住 S 4 秒角色共轉 180°、按住 D 4 秒共轉 90°

### 道路細節（`src/logic/roadmarks.js` 算位置、`src/scene/roaddetails.js` 畫）
- 停止線：8 公尺以上道路的斑馬線前，依右側通行畫在來車那半邊
- 機車停等區：10 公尺以上、25 公尺內有紅綠燈的斑馬線前，白框＋機車圖示與「機車停等區」字樣，字給等紅燈的騎士正著看
- 主要道路的白色車道虛線（斑馬線前後 9 公尺斷開）、路緣紅線、人孔蓋、排水溝蓋、柏油補丁
- 斑馬線資料的 `width` 是穿越道長度（斜穿路口會到 36 公尺），改成找方向一致的車道、用該道路的寬度
- 只畫出生點 450 公尺內。這些是依台灣常見標線畫法的示意，不是實際路段的標線配置

### 校門與圍牆（`src/logic/gate.js`、`src/scene/gate.js`，示意，沒有對照實際照片）
- 由 OSM 兩間「警衛室」推出校門位置：開口約 15.4 公尺、朝向和平東路
- 警衛室 OSM 沒有高度，原本用預設 10 公尺畫成紅磚樓；改成一層樓（3.4 公尺）＋石材屋簷＋「警衛室」門牌
- 兩根紅磚門柱（石材底座、柱頭、門燈），一根掛直式「國立臺灣師範大學」校名牌；收起的不鏽鋼伸縮門與地面軌道
- OSM 的圍牆（wall）改成 0.9 公尺紅磚矮牆＋每 3 公尺一根磚柱＋鐵欄杆；欄杆（fence）維持原樣
- 門柱與伸縮門加入碰撞；測試確認從和平東路走得進校門、門柱擋得住

### 測試
154 項全部通過（新增鏡頭 5 項、道路與校門 8 項、校門碰撞 1 項）

### 瀏覽器實測
- 主控台無錯誤；校門、校名牌、警衛室、紅磚圍牆、停等區（騎士視角）、人孔蓋、排水溝蓋、紅線都有截圖確認
- 開發中修正：停等區圖示原本上下顛倒；車道虛線原本穿過停等區中間

### 尚未驗證
- FPS：瀏覽器仍被節流（每秒 1 格），新增的網格都已合併或 instanced，但沒量到實際數字
- 校門與圍牆的樣式、校名牌位置沒有和實際照片比對

## v0.12 腳步不滑、角色碰撞（2026-12-10）

### 腳步滑動
- 在瀏覽器逐格播放 Walk／Run，量著地那隻腳相對身體的速度＝動作原速：男生走 1.2～1.3、跑 2.6～2.8；女生走 1.0、跑 2.3 公尺/秒（`src/logic/gait.js` 的 `STRIDES`）
- 播放倍率改成「實際速度 ÷ 動作原速」，超過走路原速 1.7 倍改播跑步（1.5 倍以下才切回走路，避免在臨界速度來回切換）
- 經使用者選擇，主角速度從走 6／跑 14 改成 4／7 公尺/秒（室內乘 0.45）；路人 1.0～1.5 公尺/秒
- 實測（逐格模擬，量著地時腳在世界座標的速度，0 表示完全不滑）：主角走 4 → 約 0.1、衝刺 7 → 約 0.5、室內 1.8 → 約 0；路人約 0。原本主角走 6 公尺/秒時腳會以約 3.7 公尺/秒滑動

### 碰撞（`src/logic/collision.js`）
- 原本只用 1.5 公尺的導航格子判斷，格子中心在建築裡才擋。用同樣的情境（從校內建築四周衝向建築 5 秒，共 145 次）測舊做法：3 次角色中心進到建築裡，身體最多和牆重疊 0.6 公尺；樹、路燈、圍牆、車、路人都沒有碰撞
- 新做法：障礙物都表示成「線段＋半徑」，角色是半徑 0.35 公尺的圓，移動切成不超過半徑一半的小步，碰到就往外推（會沿著牆滑動）
  - 靜態：建築外牆、水池、圍牆欄杆、樹幹、路燈、號誌桿、停放的機車、候車亭、YouBike 站
  - 動態：行駛中的汽機車、路人（每格只取玩家附近 8 公尺內）
  - 室內：家具與房間四面牆
- 圍牆、水池也加進導航格子，自動走路不會帶人撞牆；所有任務仍走得到
- 自動走路被導航格子沒記錄的東西（機車、樹）擋住超過 1 秒就跳過該路線點，連續 3 次就停下並提示「前面被擋住了」
- 路人遇到玩家擋在正前方會停下，等 2.5 秒就掉頭
- 開發中發現：行政大樓的入口點離外牆只有 0.003 公尺，斜著往牆走時一小步就跨過牆線、被往內推，結果整個卡住不動。改成建築外牆一律往外推，並加回歸測試

### 測試
140 項全部通過（新增步伐 6 項、碰撞 14 項；室內測試改成用碰撞實際從出生點走到出口）

### 瀏覽器實測
- 主控台無錯誤
- 從行政大樓入口自動走向建築中心：沿外牆滑動約 5 公尺，從未進到建築裡（修正前完全卡住）

### 尚未驗證
- 室內碰撞沒有在瀏覽器即時操作：頁面被隱藏、動畫迴圈停止，只用測試與直接呼叫驗證
- 效能：瀏覽器被節流，FPS 仍未量到；每格碰撞只查附近的障礙物，理論上成本很小
- 停放機車排成一整排時，玩家要找空隙才過得去，實際手感沒有試玩

## v0.11 正常比例人物（2026-12-10）

### 改了什麼
- 使用者覺得 Q 版人物醜，要正常比例。Quaternius 的 Google Drive 回傳「下載額度已滿」，改從 Poly Pizza（Quaternius 官方帳號上傳，CC0）下載同系列「Ultimate Modular Men / Women」9 個角色
- 男：休閒、連帽外套（主角）、西裝、短褲、龐克；女：洋裝、休閒、套裝、龐克。授權與來源編號在 `assets/people/LICENSE.txt`
- 新增 `scripts/slim-glb.mjs`（只用 Node 內建模組）：只留 Idle／Walk／Run／Wave 四段動作，每個檔約 1.5 MB → 0.85 MB，9 個共 7.7 MB
- 路人照 `NPC_ORDER` 輪流分配模型（學生多、上班族少、相鄰不同），髮色改深色、有彩度的衣服依種子轉色相（`src/logic/people.js`）
- 材質改霧面（原本帶金屬光澤像塑膠）
- 移除 KayKit 模型、`looks.js` 與其測試；模型載入失敗仍會退回程式組成的角色

### 測試
120 項全部通過（移除外觀 5 項，新增人物 8 項：模型檔存在且只有 4 段動作、檔案小於 1.2 MB、玩家模型、種子固定、34 位路人用到全部 9 種模型且男女都有、相鄰不同且每種最多 6 次、衣色組合、材質分類含洋裝女生的紅髮）

### 瀏覽器實測（本機伺服器）
- 主控台無錯誤；主角走動動作與面向正確
- 疊一個小場景並排 10 位路人比對：第一版亂數讓 10 人裡 6 個同模型，改成輪替後解決；洋裝女生頭髮材質叫「Red」被當衣服轉成紫色，已修正
- 遊戲中路人正常出現、霧面材質

### 尚未驗證
- 效能：這次瀏覽器視窗被節流（每 1000 ms 一格、沒有長任務），量不到真實 FPS；骨架角色從約 1,000 面增加到約 6,000 面，需要在前景重新量，實體手機也還沒測
- 主角走路速度（約 6 公尺/秒）比動作原速快很多，腳步會滑；只依路人速度調了播放倍率
- 聊天揮手（Wave）在新模型上沒有實際按 E 測試

## v0.10 Q 版人物換上不同外觀（2026-12-10）

- 使用者決定沿用 KayKit Q 版模型，但不要全部一樣、不要都是黃色
- 依骨頭與高度把頂點分成皮膚、頭髮、上衣、袖子、手、褲子、鞋子，各自上色（`src/logic/looks.js`）
- 配件掛在骨頭上跟著動作：棒球帽、眼鏡、髮髻、背包；每位路人依種子挑配色與配件
- 主角固定造型：黑髮、深藍外套、白上衣、牛仔褲、紅背包
- 測試：117 項全部通過（新增外觀 5 項：部位分類、34 位路人至少 30 種外觀、上衣至少 6 色、褲子不與上衣同色、不會出現原本的黃色）
- 實測：主角正面與背面、路人配色正常；主控台無錯誤

## v0.9 日夜、路人對話、手機版面（2026-12-10）

### 改了什麼
- 日夜：依真實時間（6 點日出、18 點日落）調整太陽位置、光線顏色、天空、霧；網址加 `?hour=21` 可指定時間（簡報用）
- 夜晚：各種立面的窗戶隨機亮燈（emissiveMap，白天強度 0）、店面招牌發亮、路燈地面光圈；主要道路每 28 公尺補一盞路燈
- 路人對話：靠近路人出現「E 聊天」，按 E 對方停下、轉身、揮手（模型的 Wave 動作），下方字幕顯示新生小提示；第一次聊天會給目前任務的提示。對話內容在 `src/data/tips.json`，只放有來源的資訊
- 選取建築改用外牆變色表示（emissive 留給夜間窗戶）
- 修正：任務面板桌機位置的 CSS 蓋掉手機版設定；自動省電偵測改成暖機 2 秒後才開始量

### 測試
112 項全部通過（新增日夜 6 項、對話 5 項）。

### 瀏覽器實測
- 20:30 夜景：窗戶與店面亮燈、路燈光圈；17:48 黃昏色調；15:00 白天
- 對話：「交換學生：歡迎來到師大！你在找『行政大樓』嗎？……」
- 手機尺寸（375×812）載入完成後約 60 FPS（桌機 GPU 模擬，實體手機未測）；版面正常

### 尚未驗證
- 實體手機效能
- 路人還不會看紅綠燈過馬路

## v0.8 glTF 人物模型（2026-12-10）

- 經使用者同意，從 OpenGameArt 下載 KayKit Character Animations 1.2（CC0，約 8 MB），只取 `KayKit_AnimatedCharacter_v1.2.glb`（450 KB）放到 `assets/character.glb`，授權檔放 `assets/KayKit-License.txt`
- 主角與 34 位路人改用模型（SkeletonUtils 複製、各自的動作混合器），路人依種子換色調；Idle／Walk／Run 依移動速度切換並調整播放速度
- 模型載入失敗時自動退回程式組成的角色
- 實測：35 個骨架角色、主控台無錯誤、約 50 FPS；走路動作正常
- 限制：這個模型是黃色 Q 版原型假人，不是寫實學生造型

## v0.7 路網、紅綠燈、台北街景細節（2026-12-10）

### 改了什麼
- 路網：道路共用的 OSM 節點接成路口，車輛在路口轉彎（直行機率最高），地圖邊緣是死路會掉頭
- 紅綠燈：38 個號誌對應到路口，南北／東西向輪流（綠 14 秒、黃 3 秒），車輛紅燈停在停止線前；燈頭會變色
- 跟車：同方向前車太近就停，不會穿過去
- 直立式招牌 105 塊（牛肉麵、補習班、牙醫等，往街道突出）、人行道緣石、右上角時鐘

### 測試
101 項全部通過。新增路網 8 項，以及用真實路網模擬 20 輛車各跑 10 分鐘：不會卡在紅燈或死路、不會開出地圖（這項測試抓到 OSM 道路延伸到地圖外的問題，已改成只用範圍內路段）。

### 瀏覽器實測
主控台無錯誤；機車從角色旁騎過、店面與緣石正常。

### 尚未驗證
- 紅綠燈的燈頭方向只是兩面固定朝向，沒有對齊每條路
- 路人不會看紅綠燈過馬路
- 手機效能

## v0.6 街頭臨場感：肩後視角、車流與行人（2026-12-09）

### 目標
讓街道更有臨場感：肩後低視角、街上有行人與車流、紅綠燈與人行道細節、天空與遠景霧化。

### 改了什麼
- 鏡頭：肩後低視角（角色後方 6 公尺、高 2.8 公尺），移動時自動轉到角色身後，拖曳後 1.5 秒內不干擾；角色恢復真實比例
- 畫面：Three.js Sky 天空、ACES 色調、較近的遠景霧
- 街頭生活：26 輛汽車（含計程車）、40 台機車（靠路邊騎）、34 位路人沿人行道與校內道路走動；車輛遇到玩家擋在前方會停下
- 路邊斜停的機車、10 個公車站（站名取自 OSM）、5 個 YouBike 站
- 鏡頭鑽進樹冠時暫時隱藏該棵樹；懸空建築分段補上底面；凹形古蹟改用石板平頂，避免斜面蓋到中庭
- 效能：路人與車輛不算陰影，桌機約 43 FPS

### 測試
92 項全部通過（新增路線移動 6 項：內插、端點掉頭、暫停、靠右偏移、面向、前方阻擋判斷）。

### 尚未驗證
- 手機效能（物件明顯變多）
- 車輛只沿單一道路來回，不會轉彎到其他路；路口不會依紅綠燈停車
- 人物仍為程式組成的低多邊形，尚未換成 glTF 模型

## v0.5 依官方配置圖修正用途、外觀去重複（2026-12-09）

### 位置核對
- 參考 Wikimedia Commons 上的「國立臺灣師範大學和平校區Ⅰ配置圖」照片，比對 H101～H130 的相對位置：行政大樓、普通大樓、誠正勤樸四棟、樂智樓／健康中心／文薈廳／樂群樓（師大路側由北到南）、體育館、游泳館、禮堂、音樂系館、宿舍、運動場都與 OSM 資料一致
- 錯誤在**用途**：配置圖在樂群樓（H106）與樂智樓（H103）標示餐廳，原本做成教室。已改成餐廳；樂群樓的「貳樓餐廳」名稱依師大合作優惠店家清單
- 地圖加上設施圖示：餐廳、ATM、郵筒、哺集乳室（樂智樓）、保健（健康中心）、圖書館、體育館；新增任務「找到樂群樓的貳樓餐廳」

### 外觀去重複
- 每棟建築依代號產生固定色調（頂點顏色）；現代磁磚立面有 3 種窗型
- 校外建築：8 種色調 × 3 種立面、一樓店面招牌（四間一組、鐵捲門或亮燈店面）、屋頂水塔與鐵皮頂樓加蓋

### 測試
86 項全部通過（含餐廳室內可走到出口）。

### 瀏覽器實測
- 主控台無錯誤；樂群樓門口顯示「E 進入 樂群樓」、抵達完成美食任務；餐廳室內正常；街區有店面與不同色調

### 尚未驗證
- 其他建築的細部位置（入口實際位置、側門）仍是推估；配置圖照片解析度有限
- 樂智樓 1 樓餐飲的實際店名未查到，畫面只寫「1 樓餐飲區」

## v0.4 依參考照片做出每棟不同的外觀與室內（2026-12-09）

### 參考來源（只看不轉貼，模型全部自己做）
- Wikimedia Commons「National Taiwan Normal University Main Campus」分類的公開照片：校門、行政大樓與古蹟群鳥瞰、教育學院大樓
- 維基百科「國立臺灣師範大學」：原臺北高等學校校舍（行政大樓、講堂、文薈廳、普字樓，1926–1929，哥德式、尖拱窗、城垛女兒牆）、自由之鐘、圖書館 8 層、美術館鈦金屬外牆

### 改了什麼
- `src/data/styles.json`：27 棟建築各自的立面、屋頂、入口、室內設定
- 7 種立面：古蹟紅磚（白飾帶＋白框尖拱窗）、現代紅褐磁磚、白色帶狀窗、鈦金屬板、宿舍陽台、體育館高窗、奶油色粉刷
- 古蹟群灰色石板斜屋頂（長方形用四坡頂／山形頂，其他形狀用內縮斜面）、行政大樓城垛與鐘樓（自由之鐘）
- 每棟入口：古蹟是紅磚門廊＋尖拱門＋尖塔，現代建築是雨遮＋玻璃門；都掛上建築名稱招牌
- 教室 7 種變化（一般、分組、研討、階梯演講廳、電腦教室、實驗工廠、美術工作室）× 古蹟／現代兩種年代；牆色、佈告欄等裝飾依建築而不同；古蹟教室有木課桌、木護牆板、高窗、吊扇

### 自動測試
85 項全部通過（新增：7 種教室 × 2 年代都能走到出口、27 棟建築的設定值合法且室內可走、不同建築的裝飾不同）。

### 瀏覽器實測（1280×800）
- 主控台無錯誤；鳥瞰可分辨古蹟灰屋頂、宿舍、圖書館、誠正勤樸
- 行政大樓門廊、招牌、鐘樓正常；普字樓古蹟教室、勤大樓階梯演講廳正常

### 尚未驗證
- 外觀細節（窗型、樓層、顏色）是依少量照片推估，未逐棟核對；室內仍為示意
- 其他 25 棟的室內只跑了自動測試，沒有逐一截圖

## v0.3 遊戲化導覽：室內、小地圖、連按跑步（2026-12-09）

### 改了什麼
- 每棟建築門口有黃色光圈，走進去按 E 進入室內；室內走到綠色出口地墊或按 E 離開，進出有淡出淡入
- 10 種示意室內：教室、圖書館、室內球場、行政櫃台、宿舍、展覽室、保健室、禮堂、音樂教室、游泳池（畫面標示「示意」，非實際配置）
- 剖面式室內：牆面只朝內，鏡頭在房外也看得到裡面
- 右下改左下圓形小地圖（跟著鏡頭旋轉、任務黃色驚嘆號、紫色路線、北方標記）；M 鍵大地圖，點一下設定目的地
- 連按兩下方向鍵跑步，Shift 保留

### 自動測試
69 項全部通過。新增：10 種室內各自檢查「出生點能站、走得到出口、家具不超出房間」、配置可重現、類型對應；連按跑步 5 項；每棟建築都有走得到的入口。

### 瀏覽器實測（1280×800）
| 項目 | 結果 |
|---|---|
| 主控台錯誤 | 無 |
| 進入圖書館（書架、閱讀桌、借還書櫃台）、教室（黑板、講台、30 套桌椅） | 正常；進門也算完成任務 |
| 按 E 離開 → 回到門口光圈 | 正常 |
| 大地圖點選體育館附近 → 紫色路線、提示距離 | 正常 |
| 小地圖方向（鏡頭朝南時北方在下） | 正常 |

開發中修正：門板從房外看是實心擋住角色；室內名稱牌與提示訊息重疊。

### 尚未驗證
- 連按跑步只做了單元測試，實機手感沒有測（測試時使用者同時在操作頁面，量到的速度不可靠）
- 室內球場、游泳池、禮堂等 8 種室內只跑了自動測試，沒有逐一截圖檢查
- 手機版面的小地圖位置與觸控進門

## v0.2 場景細節（2026-12-09）

### 改了什麼
- 建築：外牆有紅磚與窗戶貼圖（窗戶對齊每 3.6 公尺一層）、白色樓板線、女兒牆、屋頂；使用 OSM 的 942 個建築分段，做出塔樓與退縮樓層；接近長方形且標記斜屋頂的分段畫成四坡頂
- 校外建築三種立面（磁磚、粉刷加鐵窗、玻璃帷幕）
- 街景：樹 458 棵＋公園補植、斑馬線 141 處、黃色雙實線與白色虛線、路燈、紅綠燈、圍牆、水池
- 人物：程式組成的學生（頭髮、眼睛、制服背心、背包），手腳有關節，走路與跑步有擺動動作；預留載入 glTF 模型的介面
- 鏡頭防穿牆：用建築高度圖判斷遮擋，被擋住就把鏡頭拉近

### 自動測試
50 項全部通過（新增高度圖 5 項、資料 2 項：建築分段不浮空、斑馬線方向為單位向量）。

### 瀏覽器實測（1280×800）
| 項目 | 結果 |
|---|---|
| 主控台錯誤 | 無 |
| 效能 | 高畫質約 58 FPS |
| 校門、水池、斑馬線、行道樹、紅綠燈 | 正常 |
| 中庭內鏡頭被建築包圍 | 自動拉近，不會卡在牆後 |

開發中發現並修正：大量頂點用 `push(...陣列)` 造成堆疊溢位；樹太大擋住視線；穿越道被畫成人行道。

### 尚未驗證
- 實體手機效能（場景物件變多）
- glTF 人物模型（尚未下載模型）

## v0.1 初版（2026-12-09）

### 自動測試
`node --test tests/*.test.mjs`：43 項全部通過（幾何 7、導航 9、搜尋 7、任務 7、存檔 6、資料 7）。

資料測試在開發中實際抓到兩個問題：
1. 原本的介紹把圖書館寫成在和平東路「南側」，地圖資料顯示是北側，已修正。
2. 正大樓被中庭包住，導航終點落在封閉空間；改成「走到建築外牆旁、從起點走得到的位置」。

### 瀏覽器實測（Claude 內建瀏覽器，本機伺服器）
| 項目 | 結果 |
|---|---|
| 載入、說明視窗、主控台錯誤 | 正常，無錯誤 |
| 俯瞰視角：校內建築、道路、操場、標籤 | 正常 |
| 搜尋「行政」→ Enter → 介紹視窗 | 正常 |
| 自動走到行政大樓 → 任務完成 → 重新整理後進度保留 | 正常 |
| 搜尋別名「總圖」→ 自動走過和平東路 → 抵達圖書館 | 正常 |
| 手機尺寸（375×812）版面 | 正常 |
| 效能 | 陰影貼圖 4096 時只有 16 FPS，改成 2048 後約 50 FPS；另加開場 FPS 偵測，過低自動切換省電 |

### 尚未驗證
- 實體手機（iOS Safari、Android Chrome）的觸控操作
- WebGL 不支援時的備援畫面（只檢查程式邏輯，沒有在真的不支援的裝置上測）
- GitHub Pages 實際部署（repo 尚未建立）
- 「重新開始」按鈕（使用瀏覽器的確認視窗，自動化測試沒有點）
