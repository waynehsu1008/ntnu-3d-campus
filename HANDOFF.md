# 交接資料（2026-12-12）

## 現況
- 網站：https://waynehsu1008.github.io/ntnu-3d-campus/ （GitHub Pages，main 合併後自動部署）
- Repo：waynehsu1008/ntnu-3d-campus，最新 main = v0.59（全場景日系漫畫賽璐珞畫風與漫畫墨線、日漫角色著臺師大經典帽 T 與自然走跑步態、精細重建綜合大樓 1 樓商店街與 2～3 樓彩繪立面、精修道路標線／師大路口西側斑馬線／YouBike 與候車亭退回人行道／取消已填平地下道／修復樹破圖與貼樹不消失與腳底貼地／校內零腳踏車、生活機能點與任務擴充、比照 Google 街景重塑校門／總圖／羅馬廣場與 15 棟建築立面、師大特色對話擴充）
- 測試：`node --test tests/*.test.mjs`，264 項全過
- 本機執行：`node scripts/serve.mjs` → http://localhost:4173（`?hour=21` 看夜景）
- 規則：看 `AGENTS.md`（純函式放 `src/logic/` 並附測試、不加 npm 套件、不呼叫外部 API、`verified` 沒對過官方資料保持 false、保留 OSM 授權、每版更新 `VERIFY.md`）
- 每一版做了什麼、驗證了什麼：`VERIFY.md`（最新在最上面，目前到 v0.59）

## 程式架構（找東西從這裡開始）
| 位置 | 內容 |
|---|---|
| `src/main.js` | 組場景、操作、HUD、E 鍵互動（進建築、聊天、地下道） |
| `src/data/campus.json` | OSM 轉出的建築、道路（含 `tunnel`、`oneway`、`lanes`）、樹、斑馬線、號誌、公車站 |
| `src/data/styles.json` | 每棟建築的外觀、入口位置；`passages`（穿廊）；`showcase`（科工 TD 區走道的展示車與拿掉的樹，使用者指定） |
| `src/data/tips.json` | 路人台詞：`tips`（地圖提示）、`life`（師大活動，來源在 `_sources`）、`byRole`（身分專屬） |
| `src/data/poi.json` | OSM 轉出的 24 處生活機能點（ATM、郵局／郵筒、便利商店、校內餐飲），搭配公車站與 YouBike 共 39 處 |
| `src/logic/poi.js` | 生活機能點彙整、搜尋（依距離排序）、大地圖點擊命中與室外可抵達找路目標 |
| `src/logic/pose.js` | VRM Humanoid 標準骨架程序化動作（站姿、走跑、揮手、眨眼） |
| `src/logic/animeStyle.js` | 全場景日漫賽璐珞色階、墨線策略與天空光照氛圍純規則 |
| `src/logic/roadlines.js` | 道路標線（連續、路口斷開、單向道照 lanes、同名同向路段補齊缺漏 lanes） |
| `src/logic/roadmarks.js` | 停止線、機車停等區、路口轉彎車道箭頭（6 種方向）、公車停靠區、人孔蓋 |
| `src/logic/props.js` | 長椅、停車架、行道樹、灌木、草地路緣、`clearOfRoads`（人行道不放東西） |
| `src/logic/underpass.js` | 地下道入口與穿越 |
| `src/scene/*.js` | 對應的 3D 畫法（traffic 車流與路人、showcase 拆裝中的車、underpass、landmarks 入口招牌…） |
| `scripts/build-campus-data.mjs` | 從 OSM 重建 `campus.json`（需要網路；重建後要跑測試） |

## 使用者給過的要求（不要違反）
- 單機遊玩，不要做分享、連線功能
- 人行道、步道上不要放障礙物
- 道路標線要連續、跟實際吻合
- 平面圖照使用者提供的照片描，不要直接貼照片
- repo、commit、PR 不提任何參考遊戲的名字
- 使用者的照片檔（class01.jpg、class02.jpg、ntnu01m.jpg、ntnu02m.jpg、入口對照圖.png）不要 commit

## 流程
1. 從 main 開分支 `feature/...`
2. 改完跑測試、在瀏覽器確認（用另開的分頁，不要動使用者正在用的分頁）
3. 更新 `VERIFY.md`，commit，push，開 PR，等 CI 的 `test` 過，合併
4. 合併後看 `deploy` 有沒有成功。GitHub Pages 偶爾出錯（「artifact metadata failed」「No／Multiple artifacts named github-pages」）：不要「重跑失敗的工作」，到 GitHub 的 Actions 頁對 pages.yml 按 Run workflow（workflow_dispatch）重新跑一次就好（PR #20、#21 那次就是這樣修好的）。PR #22 起 workflow 會自動等 30 秒重試一次，應該比較少遇到

## 還沒做 / 可以接著做
- 建築介紹 `verified` 目前皆仍是 false，需要逐棟對照臺師大官方網站確認後再改為 true
- 尚餘 5 棟外圍建築（男一舍 H127、女一舍 H128、美術系館 H126、管理學院 H129、音樂學院 H130）尚未比對街景立面
- 博愛大樓 1 樓舊圖書館古典圓柱門廊可再細化立體幾何（綜合大樓 1 樓商店街與 2～3 樓「大師師大」彩繪裙樓已於 v0.58 完成）
- 實體手機效能與首次載入時間沒有測過（目前 7 款日漫模型合計約 14.8 MB）
- 轉彎車道箭頭係由路網幾何自動推算，若需對應特定路口禁左／專用道標誌可再手動微調
