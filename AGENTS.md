# AGENTS.md

1. 使用繁體中文回答與撰寫註解。
2. 規格以 `BRIEF.md` 為準；改動範圍超出 BRIEF 時先停下來詢問。
3. 遊戲規則寫在 `src/logic/`，必須是純函式、不依賴 Three.js，並附 `tests/` 測試；`src/main.js` 只放畫面與操作。
4. 不加入 npm 套件，不呼叫外部 API；網站必須能在 GitHub Pages 以靜態檔案運作。
5. 修改 `src/data/` 後必須跑 `node --test tests/*.test.mjs`。
6. 建築介紹沒有向學校官方資料確認前，`verified` 保持 `false`，不可編造處室位置等細節。
7. 地圖資料必須保留 OpenStreetMap 授權標示。
8. 完成一個版本後更新 `VERIFY.md`，寫清楚驗證了什麼、什麼沒驗證。
