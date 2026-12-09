# 期末專題 BRIEF：師大 3D 校園導覽（和平校區・新生版）

> 前一版主題「獎學金媒合」老師認為功能太簡單，已改題。舊版保留在 `docs/BRIEF-獎學金版.md`。

## 1. 課程與評分標準

- 課程：國立臺灣師範大學「學習分析工具」（AI Agent Literacy）
- 期末專題：自選主題，綜合課程所學，成品推上 GitHub

| # | 評分標準 | 本專題如何對應 |
|---|---|---|
| 1 | 實用性 | 新生開學前就能在網頁上先逛校園：找建築、看介紹、規劃路線，開學第一週不迷路 |
| 2 | 創意度 | 用 OpenStreetMap 開放資料自動生成 3D 校園，不手工建模；用「新生任務」引導認識校園 |
| 3 | 穩定性 | 遊戲規則（導航、碰撞、任務、存檔、搜尋）與 3D 畫面分離，全部有自動測試；資料測試保證「每個任務都走得到」；WebGL 不支援時有備援畫面；低效能裝置自動切換省電模式 |
| 4 | GitHub 協作 | Issue → branch → PR → CI 通過 → merge；Milestone 對應版本；內容（建築介紹、任務）與程式分離，組員不寫程式也能貢獻 |

## 2. 限制與原則

1. **完全免費**：不使用付費服務。
2. **部署在 GitHub Pages**：純靜態網站，沒有伺服器。
3. **網站執行時不呼叫 AI 或外部 API**：建築資料在開發時轉成 JSON 放進 repo。
4. **零依賴**：Three.js 直接放在 `vendor/`（MIT 授權），不需要 npm install；Node.js 只用來跑測試、資料轉換和本機伺服器。
5. **單人可完成，組員可隨時加入**：內容檔（`guide.json`、`quests.json`）與程式分開。
6. **內容誠實**：尚未向學校官方確認的介紹標示「介紹待確認」；地圖資料標示 OpenStreetMap 授權。

## 3. 資料來源

| 資料 | 來源 | 授權 |
|---|---|---|
| 建築輪廓、樓層、校方建築代號（H101 等）、道路、運動場 | OpenStreetMap | ODbL 1.0，需標示「© OpenStreetMap contributors」 |
| 建築介紹、新生任務 | 自行撰寫（`src/data/guide.json`、`quests.json`） | 待組員向學校網站核對 |

轉換流程：OSM 官方 API 下載和平校區範圍 → `scripts/build-campus-data.mjs` 投影成公尺座標 → `src/data/campus.json`（897 棟建築，校內 49 棟）。

## 4. 系統架構

```
src/
├─ main.js          操作、介面、組合場景
├─ scene/           建築立面、貼圖、街景、人物（Three.js）
├─ style.css
├─ logic/           純函式，不依賴 Three.js，可在 Node 測試
│  ├─ geometry.js   點在多邊形內、重心、距離
│  ├─ nav.js        格子地圖、A* 找路、走到建築旁的最短路
│  ├─ places.js     合併建築資料與介紹、抵達判定
│  ├─ quests.js     任務完成判定（all / any 兩種模式）
│  ├─ search.js     搜尋（中文、代號、別名、全形、臺/台）
│  └─ save.js       存檔讀寫與驗證（壞檔、停用 localStorage 都不當機）
└─ data/            campus.json、guide.json、quests.json
scripts/            資料轉換、本機伺服器
tests/              node --test 測試
vendor/three/       Three.js r186
```

## 5. 功能

### v1（初版，已完成）
- 3D 和平校區：校內建築紅磚色、校外建築淺灰；道路、操場、球場、公園
- 第三人稱角色：WASD／方向鍵移動、Shift 跑步、撞牆沿牆滑動
- 點擊地面自動走過去；點擊建築看介紹
- 搜尋建築（名稱、代號、別名）
- 導航：顯示路線、自動走過去、目的地標記
- 7 個新生任務，抵達建築自動完成，進度條與提示
- 存檔（位置、去過的建築），重新開始
- 俯瞰／跟隨視角切換、指北針
- 高畫質／省電切換；開場 FPS 過低自動切省電
- 手機版面；WebGL 不支援時顯示建築清單

### v0.2 場景細節（已完成）
- 紅磚與窗戶立面、樓板線、女兒牆、建築分段（塔樓、退縮樓層）、斜屋頂
- 行道樹、斑馬線、道路標線、路燈、紅綠燈、圍牆、水池
- 有關節與走跑動作的學生角色；可換成 glTF 模型
- 鏡頭防穿牆

### v0.3 GTA 風格（已完成）
- 門口黃色光圈＋按 E 進入；10 種示意室內（標示「示意」，非實際配置）
- 圓形小地圖、M 鍵大地圖點選目的地
- 連按兩下方向鍵跑步

### v2（加分）
- 建築內部樓層與處室資訊（需組員核對）
- 小地圖
- 社團、餐廳、ATM、YouBike 等生活機能點
- NPC 學長姐問答

### v3（有時間再做）
- 公館校區、林口校區
- 日夜變化
- 英文版（國際生）

## 6. 穩定性驗證

| 類型 | 內容 | 檔案 |
|---|---|---|
| 單元測試 | 幾何、找路（繞牆、不切角、被擋住回傳 null）、搜尋、任務、存檔（壞檔、版本不符、localStorage 被停用） | `tests/*.test.mjs` |
| 資料測試 | 每棟建築是合法多邊形；介紹和任務的代號都對得到建築；**從起點走得到每個任務目標** | `tests/data.test.mjs` |
| 瀏覽器實測 | 搜尋 → 導航 → 自動走到 → 任務完成；手機版面；主控台無錯誤 | `VERIFY.md` |
| CI | 每個 PR 自動跑測試，通過才能合併；合併進 main 自動部署 | `.github/workflows/pages.yml` |

待補：Playwright E2E 自動化、突變測試分數。

## 7. GitHub Roadmap

```
main（穩定版，自動部署到 GitHub Pages）
 └─ develop
     └─ feature/* | content/* | test/* | docs/*
```

| 版本 | 內容 | Branch |
|---|---|---|
| v0.1 | 初版：3D 校園、移動、導航、任務、存檔、測試、CI | `feature/prototype` |
| v0.2 | 內容核對：建築介紹改成官方資料、補任務 | `content/guide-verify`、`content/more-quests` |
| v0.3 | 小地圖、生活機能點 | `feature/minimap`、`feature/poi` |
| v1.0 | Playwright E2E、突變測試、找新生實測 | `test/e2e`、`test/mutation`、`docs/user-study` |
| v1.1 | 建築樓層資訊、NPC | `feature/floors`、`feature/npc` |

### 可以分給組員的 Issue
| 工作 | 需要的能力 |
|---|---|
| 核對 27 棟建築介紹（對照學校網站），把 `verified` 改成 true | 不需寫程式，改 JSON |
| 設計更多新生任務 | 不需寫程式，改 JSON |
| 找 5～10 位同學試玩，記錄問題 | 不需寫程式 |
| 小地圖 UI | 前端 |
| 補充測試 | 基礎程式 |
