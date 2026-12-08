---
name: strudel-music
description: 維護本網站的 Strudel 網頁音樂播放系統——新增歌曲、修改歌曲、停用/恢復歌曲、換音色、換鼓組樣本、調整音量與播放行為，以及診斷播放問題（沒聲音、部分軌靜音、音色怪、音高不對）。Use when 使用者提到 songs.ts、MiniStrudelPlayer.astro、@strudel/web、superdough、strudel 音樂/播放器/NOW_PLAYING，或要求新增/修改/維護網站音樂。
---

# Strudel 音樂維護

本站音樂是瀏覽器端即時合成：Astro 元件把 Strudel DSL 字串丟給 CDN 載入的
`@strudel/web` 執行。所有改動都圍繞兩個檔案：

| 檔案 | 職責 |
|---|---|
| `src/data/songs.ts` | 歌曲清單（DSL code 字串）、`disabled` 停用標記 |
| `src/components/MiniStrudelPlayer.astro` | 浮動播放器：載入 Strudel、註冊音色、播放、音量 |

音色來源三條路（皆在 `initStrudel` 的 `prebake` 註冊）：
1. **dirt-samples**（github）— `bd` `sd` `hh` `rm` `cp` 等經典鼓樣本
2. **TR-909 自訂 map** — `909bd` `909sd` `909hh` `909oh` `909rim` `909cp`
3. **GM soundfonts** — `gm_epiano1` `gm_tenor_sax` 等 `gm_` 開頭音色

## 五條契約（違反任何一條就會重演靜音事故）

這些是從 `@strudel/web@1.0.3` 發行代碼逐行驗證過的行為，不是推測：

1. **匯出的 `evaluate(code, autoPlay=true)` 不回傳 pattern**——它內部沒有
   `return`。解析它的回傳值必然得到 `undefined`；第二個參數為假值時連播都不播。
   播放只有一條正路：`evaluate(code, true)`。
2. **音量靠尾端串接**：`\`${code}\n.gain(${v})\`` 再 evaluate。前提是歌曲 code
   的最後一個敘述必須是運算式（如 `stack(...)`）——transpiler 只對最後一個
   運算式敘述做 `return`，跨行成員鏈是合法語法會自動串接。
3. **`.gain()` 是 transformation**：回傳新 pattern，呼叫後丟棄返回值等於沒呼叫。
4. **音色全在 `prebake` 註冊**：dirt-samples / 909 map / `registerSoundfonts()`
   都在這裡。新音色來源要加在 `initStrudel` 的 `prebake` 內。
5. **importmap 是 soundfonts 的命脈**：`<script type="importmap">` 把
   `@strudel/core`、`@strudel/webaudio`、`sfumato`、`soundfont2-esm` 全部導回
   同一個 bundle instance，GM 音色才能寫進播放器用的同一份 sound registry。
   動了它，soundfonts 會註冊到另一個 instance，全部靜默失效。

細節與原始碼證據：讀 [references/api-contracts.md](references/api-contracts.md)。

## 流程 A：新增歌曲

1. 在 `songs.ts` 的 `ALL_SONGS` 加一筆 `{ id, title, code }`。
2. 撰寫 `code` 時遵守契約 2（最後一個敘述是運算式，建議以 `stack(...)` 收尾）。
   - 節奏：`setcpm(<數字>)` 開頭（原生已存在，無需 polyfill）。
   - 音色名先查再寫：GM 用 `gm_` 前綴，查法見下方「驗證音色存在」；
     鼓組限縮到上述三條路已註冊的名稱，或先在 prebake 註冊新 map。
3. `npm run build` 必須通過。
4. 請使用者 `npm run dev` 實聽（見驗證清單）；agent 本身聽不到聲音，
   完成準則以使用者實聽回報為準。

## 流程 B：修改既有歌曲（旋律／音色／編制）

1. 定位問題屬於哪一層：
   - **音高不對** → 查 `n().scale(...)` 用法：`scale()` 會把度數轉成 note 並刪掉
     `n`；此時 `s("gm_xxx:N")` 的 `:N` 失去作用（恆用第 0 個取樣）。要指定
     取樣編號就不要走 `n().scale()`，改用 `note()` 直接給音名。
   - **音色怪** → 換同族 GM 變體：`gm_soprano_sax` / `gm_alto_sax` /
     `gm_tenor_sax` / `gm_baritone_sax` 等；或調 `attack/release/room/delay`。
   - **和弦編制** → `chord("<...>").dict('ireal').anchor("C4").voicing()`，
     `anchor` 控制音域。
   - **整軌沒聲音** → 先查該軌音色是否已註冊（契約 4），再看除障表。
2. 改完跑 `npm run build`，再請使用者實聽。

## 流程 C：停用 / 恢復歌曲

該曲目物件加（或移除）`disabled: true` 一行即可——`SONGS` 匯出時會過濾，
播放器選單與預設曲目自動排除，code 完整保留供日後修復。
完成準則：build 通過 + 播放器選單不再出現（或重新出現）該曲。

## 流程 D：播放壞掉了（沒聲音／怪音／console 有警告）

按 [references/troubleshooting.md](references/troubleshooting.md) 的
症狀對照表診斷，不要憑感覺改播放器邏輯。歷史教訓：靜音事故的根因幾乎都在
「誤解 `evaluate` 契約」（見五條契約第 1 條），先核對現行代碼是否符合契約。

## 驗證音色存在（改動前的低成本檢查)

- **GM 音色名**：下載 soundfonts 發行檔 grep 名稱——
  `curl -sL https://cdn.jsdelivr.net/npm/@strudel/soundfonts@1.0.1/dist/index.mjs -o $env:TEMP\sf.mjs`
  後搜尋 `gm_<名稱>`。
- **樣本 URL**：對 wav 逐一發 HTTP HEAD，必須 200。路徑含空格要 `encodeURI`
  （如 `Hat%20Open.wav`）。
- 已驗證可用的 909 URL 與 GM 名稱清單見 api-contracts.md 末節。

## 每次改動後的驗證清單

1. `npm run build` 通過（型別與打包錯誤在此攔截）。
2. `npm run dev` → 開首頁，請使用者依序確認：
   - 第一次按 ▶：title 顯示「音色載入中…」，之後恢復歌名
   - 各軌出聲（鼓組 / 和弦 / bass 分得清楚）
   - 拖曳音量滑桿 ~120ms 內生效、無先大聲再變小聲的閃跳
   - 切換選單曲目能直接換歌
3. 若使用者回報異常，索取 DevTools Console 訊息，對照 troubleshooting.md。
