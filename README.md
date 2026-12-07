# 🌍 地球與農曆 24 節氣 3D 互動天文實驗室

> 轉動一顆真實的 3D 地球，親眼看見太陽直射點的南北移動、晝夜長短的變化，理解「二十四節氣」背後的天文原理。

![Three.js](https://img.shields.io/badge/Three.js-r128-black?logo=three.js)
![PWA](https://img.shields.io/badge/PWA-ready-5A0FC8?logo=pwa)
![RWD](https://img.shields.io/badge/RWD-mobile%20%7C%20tablet%20%7C%20desktop-38bdf8)
![License](https://img.shields.io/badge/license-MIT-green)

純前端靜態網站（HTML + CSS + JavaScript），**不需要建置工具**，上傳到 GitHub Pages 即可使用。適合國中小自然、高中地球科學與跨領域課程（天文 × 節氣文化 × 臺灣農諺）。

---

## ✨ 功能特色

### 🔭 3D 天文模擬
- **擬真衛星地球**：NASA Blue Marble 日間貼圖、夜間城市燈火、海面反光、3D 雲層、瑞利散射大氣光暈（自訂 GLSL Shader）。
- **黃道 24 節氣環**：太陽沿黃道公轉，可點擊任一節氣圓點切換；地軸固定傾斜 23.44°。
- **太陽直射點雷射光束**、季節動態雪線、赤道／回歸線／極圈五大緯線光環。
- **五大地理場域**：臺灣北回歸線圭表觀象台、東亞農耕村、西太平洋氣象站、北極圈極光站、低軌太空站。
- **五位互動人物**：點擊名牌即可聽取（並可語音朗讀）與當前節氣連動的解說。

### 📊 即時天文儀表板
- 太陽黃經、直射緯度、北回歸線正午仰角、圭表影長比。
- 臺北晝夜比例環圖、全年「直射緯度 × 晝長」曲線（支援高解析度螢幕）。
- **📅 今日天象**：依裝置日期即時計算今天的太陽黃經、目前節氣，並倒數下一個節氣日期。
- **🌐 世界各地白晝長度**：新加坡、臺北、東京、倫敦、特羅姆瑟（極晝／極夜）、雪梨（南半球季節相反）。

### 📚 教學內容
| 分頁 | 內容 |
| --- | --- |
| 天文 | 今日天象、天文意義、七十二候、臺灣氣候特徵、世界白晝長度 |
| 人文 | 臺灣節氣農諺、民俗與養生、**節氣美食**、**當季花訊**、**二十四節氣歌**（目前節氣自動高亮） |
| 觀念 | 6 張觀念卡：四季成因、節氣是陽曆、圭表、晝長公式、極晝極夜、熱量延遲 |
| 測驗 | 14 題題庫隨機抽 5 題，附即時詳解 |
| 任務 | 8 項科學探究任務，進度自動儲存在瀏覽器（localStorage） |

### 🎵 其他
- Tone.js 四季五聲音階聲景與音效、Web Speech API 中文語音導覽。
- 公轉動畫可調速（0.25×–4×）、可開關節氣標籤／月球與太空站等圖層。
- 鍵盤快捷鍵：`←` `→` 切換節氣、`空白鍵` 公轉、`T` 今日、`R` 全景、`L` 圖層、`D` 儀表板、`M` 聲景、`?` 說明、`Esc` 關閉。

---

## 📱 RWD 響應式設計

| 裝置 | 版面行為 |
| --- | --- |
| 桌機 ≥ 1024px | 左側圖層面板＋右側儀表板同時展開 |
| 平板 768–1023px | 儀表板預設展開、面板寬度縮小 |
| 手機 < 768px | 按鈕只顯示圖示；面板改為抽屜，一次只開一個；全景鏡頭自動拉遠以容納完整黃道環 |
| 橫向手機（高度 < 520px） | 面板預設收合、隱藏圖表，保留 3D 視野 |

- 支援 iPhone 瀏海／動態島安全區域（`viewport-fit=cover` + `env(safe-area-inset-*)`）。
- 側邊面板高度依 header／footer 實際尺寸動態計算（`ResizeObserver`），不會互相遮擋。
- 手機自動降低像素比與星點數量以維持流暢度；支援 `prefers-reduced-motion`。

## 📲 PWA 漸進式網頁應用

- `manifest.webmanifest`：可「安裝」到手機主畫面或電腦桌面，以獨立視窗開啟；含 App 捷徑（今日節氣、節氣小測驗）。
- `sw.js` Service Worker 快取策略：
  - **本站檔案**：安裝時預先快取，Network First（上線時拿最新版、離線時用快取）。
  - **CDN 函式庫與 NASA 貼圖**：Cache First，第一次載入後即可**離線使用**。
- 有新版本時畫面底部會出現「🚀 有新版本可用」提示，按下即更新。
- 支援的瀏覽器會在標題列顯示「📲 安裝」按鈕；離線時會顯示「離線模式」標籤。

> ⚠️ Service Worker 只能在 **HTTPS** 或 **localhost** 下運作，直接以 `file://` 開啟時 PWA 功能不會啟用（其他功能正常）。

---

## 🗂️ 專案結構

```text
.
├── index.html               # 首頁（版面結構、PWA meta、CDN 函式庫）
├── manifest.webmanifest     # PWA 應用程式資訊清單
├── sw.js                    # Service Worker（離線快取）
├── css/
│   └── style.css            # 樣式與 RWD 斷點
├── js/
│   ├── data.js              # 24 節氣資料庫、美食花訊、測驗題庫、觀念卡
│   ├── app.js               # Three.js 場景、天文計算、UI 互動
│   └── pwa.js               # SW 註冊、安裝按鈕、更新提示、離線偵測
├── icons/
│   ├── icon.svg             # 向量圖示
│   ├── icon-192.png / icon-512.png
│   ├── icon-maskable-192.png / icon-maskable-512.png
│   ├── apple-touch-icon.png # iOS 主畫面圖示 (180×180)
│   └── favicon-32.png
├── .nojekyll                # 讓 GitHub Pages 直接提供靜態檔案
├── .gitignore
├── LICENSE
└── README.md
```

## 🚀 本機執行

任選一種方式啟動本機伺服器，再開啟 <http://localhost:8000>：

```bash
# Python 3
python -m http.server 8000

# 或 Node.js
npx serve -l 8000 .
```

## 🌐 上傳到 GitHub 並以 GitHub Pages 發佈

1. 在 GitHub 建立新的儲存庫（例如 `solar-terms-3d`）。
2. 在專案資料夾執行：

   ```bash
   git init
   git add .
   git commit -m "地球與農曆 24 節氣 3D 互動天文實驗室"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/solar-terms-3d.git
   git push -u origin main
   ```

3. 到儲存庫 **Settings → Pages**，Source 選擇 **Deploy from a branch**，Branch 選 `main`、資料夾選 `/ (root)`，按 **Save**。
4. 約 1–2 分鐘後即可在 `https://<你的帳號>.github.io/solar-terms-3d/` 瀏覽，並可從手機「加入主畫面」安裝。

> 所有路徑皆為相對路徑（`./`），因此放在子路徑（`/solar-terms-3d/`）下也能正常運作。

### 🔄 發佈新版本
修改程式後，請把 `sw.js` 開頭的 `VERSION`（例如 `v2.0.0` → `v2.0.1`）一併更新，使用者的瀏覽器才會清除舊快取並顯示更新提示。

---

## 🧮 天文計算說明

| 項目 | 公式 |
| --- | --- |
| 太陽赤緯 δ | `sin δ = sin ε · sin λ`（ε = 23.44°，λ = 太陽黃經） |
| 正午太陽仰角 | `h = 90° − |φ − δ|` |
| 圭表影長比 | `影長 ÷ 表高 = 1 / tan h` |
| 白晝長度 | `cos H = −tan φ · tan δ`，白晝 = `2H / 15°` 小時 |
| 今日太陽黃經 | 低精度太陽位置公式（平黃經 L、平近點角 g，誤差約 0.01°） |

節氣區間的判定：太陽黃經落在「該節氣黃經 ～ 黃經 + 15°」之間，即屬於該節氣。

## 🧰 使用技術

- [Three.js r128](https://threejs.org/)（WebGL 3D、OrbitControls、自訂 ShaderMaterial）
- [GSAP 3](https://gsap.com/)（鏡頭動畫）
- [Tone.js](https://tonejs.github.io/)（聲景合成）
- [Tailwind CSS](https://tailwindcss.com/)（Play CDN）＋自訂 CSS
- Web Speech API、Service Worker、Web App Manifest

## 📎 素材來源

- 地球貼圖：NASA Blue Marble / Black Marble，透過 [three-globe](https://github.com/vasturiano/three-globe) 範例圖檔提供。
- 雲層貼圖：[three.js examples](https://github.com/mrdoob/three.js/tree/r128/examples/textures/planets)。
- 若外部貼圖無法載入，程式會自動改用內建程序化地球貼圖。

## 📄 授權

本專案程式碼以 [MIT License](LICENSE) 釋出。第三方函式庫與貼圖依其原始授權條款使用。
