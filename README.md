# 師大 3D 校園導覽（和平校區・新生版）

**▶ [直接點開就能玩：waynehsu1008.github.io/ntnu-3d-campus](https://waynehsu1008.github.io/ntnu-3d-campus/)**（電腦、手機瀏覽器都可以，不用安裝）

在瀏覽器裡先逛一遍師大和平校區：找建築、看介紹、規劃路線，完成新生任務。

- 3D 校園由 OpenStreetMap 開放資料自動生成
- 純靜態網站，可部署在 GitHub Pages，免費、不需登入
- 進度存在自己的瀏覽器

## 操作

| 動作 | 方法 |
|---|---|
| 移動 | W A S D 或方向鍵；按住 Shift 跑步 |
| 走到某處 | 點擊地面（手機：輕點） |
| 看建築介紹 | 點擊紅磚建築，或用上方搜尋（名稱、代號 H202、別名「總圖」都可以） |
| 導航 | 介紹視窗的「顯示路線」或「自動走過去」 |
| 視角 | 拖曳轉動、滾輪縮放；V 鍵切換俯瞰 |
| 說明 | H 鍵 |
| 跑步 | 連按兩下方向鍵，或按住 Shift |
| 進入建築／聊天 | 走到黃色光圈或路人旁按 E |
| 大地圖 | M 鍵，點一下設定目的地 |
| 指定時間 | 網址加 `?hour=21`（看夜景） |

## 本機執行

需要 Node.js 20 以上，不用安裝任何套件。

```sh
node scripts/serve.mjs
```

開啟 http://127.0.0.1:4173/ 。不能直接雙擊 index.html，瀏覽器會擋住 JSON 讀取。

## 測試

```sh
node --test tests/*.test.mjs
```

## 更新地圖資料

```sh
# 1. 從 OSM 官方 API 下載和平校區範圍（存到 repo 外或 data-raw/，不要提交）
curl -o data-raw/map.json "https://api.openstreetmap.org/api/0.6/map.json?bbox=121.5245,25.0235,121.5315,25.0285"
# 2. 轉換
node scripts/build-campus-data.mjs data-raw/map.json
# 3. 跑測試，確認任務都還走得到
node --test tests/*.test.mjs
```

## 修改內容（不需要寫程式）

- 建築介紹：`src/data/guide.json`，以建築代號（例如 `H202`）為鍵。核對過官方資料後把 `verified` 改成 `true`。
- 新生任務：`src/data/quests.json`。`mode: "all"` 要全部去過；`"any"` 去過其中一個即可。

改完跑一次測試，代號打錯會直接失敗。

## 部署

推到 `main` 後，GitHub Actions 會先跑測試，通過才部署到 GitHub Pages。第一次需要到 repo 的 Settings → Pages，把 Source 設成「GitHub Actions」。

## 檔案

| 路徑 | 內容 |
|---|---|
| `index.html`、`src/main.js`、`src/style.css` | 網頁與 3D 場景 |
| `src/logic/` | 遊戲規則（純函式，有測試） |
| `src/data/` | 地圖、介紹、任務資料 |
| `scripts/` | 資料轉換、本機伺服器 |
| `tests/` | 自動測試 |
| `vendor/three/` | Three.js r186（MIT） |
| `BRIEF.md` | 專題規格、評分對應、Roadmap |

## 授權與來源

- 地圖資料 © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors，ODbL 1.0
- Three.js © three.js authors，MIT（`vendor/three/LICENSE`）
- 人物模型：Quaternius「Ultimate Modular Men / Women」（quaternius.com，經 Poly Pizza 取得），CC0（`assets/people/LICENSE.txt`）
- 建築介紹為學生自行整理，標示「待確認」者尚未向學校核對，實際以學校公告為準
