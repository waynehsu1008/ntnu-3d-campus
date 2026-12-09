# 期末專題 BRIEF：師大獎學金媒合查詢網站

## 1. 課程與評分標準

- 課程：國立臺灣師範大學「學習分析工具」（AI Agent Literacy）
- 課程網頁：https://github.com/bigmoumou/AI-Agent-Literacy
- 期末專題：自選主題，綜合課程所學，成品推上 GitHub

| # | 評分標準 | 本專題如何對應 |
|---|---|---|
| 1 | 要解決什麼問題（實用性） | 獎學金公告分散、資格寫在長段文字或 PDF 裡，學生不知道自己能申請哪些；本站讓學生勾選條件就列出可申請的獎學金 |
| 2 | 創意度 | 用 AI 把非結構化公告整理成可篩選的資料；加入「常態性獎學金年曆」，預告每年固定開放的獎學金 |
| 3 | 穩定性（不能只有 Demo 時沒 bug） | 網站執行時不依賴任何外部服務；篩選邏輯以 TDD 開發；資料檔有 schema 驗證；GitHub Actions 每個 PR 自動測試 |
| 4 | 和組員合作的 GitHub branch roadmap | Issue → branch → PR → review → merge；Milestone 對應版本；資料組與網站組可獨立分工 |

## 2. 限制與原則

1. **完全免費**：不使用任何付費服務。
2. **部署在 GitHub Pages**：純靜態網站，沒有伺服器。
3. **網站執行時不使用 AI、不呼叫外部 API**：AI 只在「開發階段」整理資料，網站只讀取 repo 內的 JSON。
4. **單人可完成**：組員目前不常出席，架構必須讓我一人加 AI 能做完；同時拆成獨立模組，組員出現時可直接認領 Issue。
5. **不可用他人名義提交**：組員的貢獻必須由組員本人 commit / PR。
6. **個資保護**：只收錄「申請公告」，**不收錄「獲獎名單」**（含學生姓名）。
7. **尊重來源網站**：抓取時限速、只抓公開頁面；每筆資料附原始連結，並標示「以原公告為準」。

## 3. 資料來源

| 階段 | 來源 | 說明 |
|---|---|---|
| v1 | 師大獎學金公告系統 https://ap.itc.ntnu.edu.tw/Scholarship2020/ | 公開、免登入，約 40 筆；已含校內、政府、基金會、扶輪社、宗教團體等 |
| v2 | 教育部、縣市政府獎助學金公告 | 公部門 |
| v3 | 民間基金會、寺廟、同鄉會 | 先挑資料清楚的 20～50 筆 |

觀察到的技術特性：師大系統以 session 與 JavaScript 彈出視窗顯示內容，直接抓網址會出現「停留時間太久」錯誤，需用 Playwright 模擬瀏覽器點開每筆公告。

## 4. 系統架構

```
【開發階段（本機執行，不上線）】
Playwright 抓取公告 → data/raw/*.json（原始文字，不進網站）
        ↓
AI 擷取結構化欄位 → data/scholarships.json
        ↓
人工抽查 + schema 驗證（測試）

【網站階段（GitHub Pages，純靜態）】
Next.js（output: 'export'）讀取 data/scholarships.json
→ 條件篩選、排序、詳細頁、年曆
```

### 技術選擇

| 用途 | 工具 |
|---|---|
| 網站 | Next.js（靜態輸出）＋ TypeScript ＋ Tailwind CSS |
| 抓取 | Playwright（Node.js 腳本） |
| 資料驗證 | zod schema |
| 測試 | Vitest（邏輯）、Playwright（E2E）、Stryker（突變測試） |
| CI / 部署 | GitHub Actions → GitHub Pages |
| 使用者偏好保存 | localStorage（記住篩選條件、收藏） |

## 5. 資料格式（每筆獎學金）

```ts
{
  id: string,                 // 穩定識別碼
  name: string,               // 獎學金名稱
  provider: string,           // 提供單位
  type: "校內" | "政府" | "民間基金會" | "宗教團體" | "其他",
  amount: { min?: number, max?: number, note?: string },   // 金額，無法確定時寫在 note
  quota?: number | null,      // 名額，「待核定」為 null
  eligibility: {
    degree?: ("大學部" | "碩士" | "博士")[],
    grade?: number[],          // 年級
    minGpa?: number,           // 成績門檻
    identity?: string[],       // 清寒、原住民、僑生、身障……
    residence?: string[],      // 戶籍或就學地限制，例如「臺北市」
    other?: string[]           // 其他條件（面試、服務時數……）
  },
  applyStart?: string,         // ISO 日期
  applyEnd?: string,
  semester: string,            // 例如 "115-1"
  recurring: boolean,          // 是否為常態性（每學期/每年出現）
  summary: string,             // AI 改寫的一句話摘要（非原文）
  sourceUrl: string,           // 原始公告連結
  fetchedAt: string            // 資料擷取日期
}
```

無法判斷的欄位留空，不讓 AI 猜測。

## 6. 網站功能

### MVP（v1.0 必做）
1. **條件篩選**：學制、年級、身分、戶籍地、成績 → 列出符合的獎學金
2. **排序**：依截止日、金額
3. **詳細頁**：結構化資訊、AI 摘要、原始公告連結、資料擷取日期
4. **截止狀態**：開放中 / 即將截止（7 天內）/ 已截止
5. **免責聲明**：「資料由 AI 整理，以原公告為準」

### 加分（v1.1 以後）
6. **常態性獎學金年曆**：依歷年公告推估開放月份
7. 收藏清單（localStorage）
8. 匯出申請待辦清單

## 7. 穩定性驗證

- **TDD**：先寫測試再實作篩選邏輯，涵蓋以下邊界：
  - 沒有限制的欄位 = 所有人都符合
  - 截止日當天 23:59 仍算開放；跨年日期
  - 金額「待核定」、名額 null
  - 多重身分（同時清寒且原住民）
- **資料驗證測試**：`scholarships.json` 每筆都要通過 zod schema；`sourceUrl` 必填；不可含獲獎名單
- **E2E 測試**：開啟網站 → 勾選條件 → 結果正確 → 點進詳細頁
- **突變測試**：用 Stryker 跑篩選邏輯，分數記錄在 `TESTS.md`
- **CI**：每個 PR 自動執行 lint、測試、build，通過才能合併
- 驗證紀錄寫在 `VERIFY.md`

## 8. GitHub 協作與 Roadmap

### 分支策略
```
main（只放可部署的穩定版，部署到 GitHub Pages）
 └─ develop（整合用）
     └─ feature/* | data/* | test/* | docs/*
```
- 每個工作先開 Issue，branch 名稱對應 Issue
- 一律透過 PR 合併到 develop，CI 通過才能合併
- 版本穩定後由 develop 合併到 main

### Milestones

| 版本 | 內容 | Branch |
|---|---|---|
| v0.1 | 專案骨架、CI、GitHub Pages 部署 | `feature/setup`、`feature/ci-deploy` |
| v0.2 | 抓取師大公告、AI 擷取、schema 驗證 | `data/ntnu-scraper`、`data/extract`、`test/data-schema` |
| v0.3 | 篩選邏輯（TDD）＋列表與詳細頁 | `feature/filter-logic`、`feature/list-ui`、`feature/detail-page` |
| v1.0 | E2E、突變測試、使用者實測、文件 | `test/e2e`、`test/mutation`、`docs/user-study` |
| v1.1 | 常態性獎學金年曆、收藏 | `feature/calendar`、`feature/favorites` |
| v2.0 | 加入政府與民間資料來源 | `data/gov-sources`、`data/private-sources` |

### 可分給組員的獨立 Issue
| 工作 | 需要的能力 |
|---|---|
| 人工抽查 AI 擷取結果（每人 10 筆） | 不需寫程式 |
| 蒐集縣市政府、寺廟、基金會獎學金來源 | 不需寫程式 |
| 找 5～10 位同學實測並寫 user story | 不需寫程式 |
| 詳細頁或年曆的 UI | 前端 |
| 補充邊界測試 | 基礎程式 |

## 9. 交付文件

| 檔案 | 內容 |
|---|---|
| `BRIEF.md` | 本文件：目標、限制、規格 |
| `PLANS.md` | 實作步驟與進度 |
| `AGENTS.md` | 給 AI 代理的工作規則 |
| `TESTS.md` | 測試清單與突變測試結果 |
| `VERIFY.md` | 每版驗證紀錄 |
| `README.md` | 網站網址、使用方式、資料更新流程、分工表 |
