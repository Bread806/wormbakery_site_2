# API 契約細節與原始碼證據

以下全部從 `@strudel/web@1.0.3` 與 `@strudel/soundfonts@1.0.1` 的發行代碼
（jsDelivr `dist/index.mjs`）逐行驗證。版本升級時應重新驗證一次。

## 模組載入

- 主模組必須指向 ESM：`https://cdn.jsdelivr.net/npm/@strudel/web@1.0.3/dist/index.mjs`
  （裸 URL 會解析到 UMD，無 named exports，`evaluate` 直接不可用）。
- soundfonts：`https://cdn.jsdelivr.net/npm/@strudel/soundfonts@1.0.1/dist/index.mjs`
  它 import 裸名 `@strudel/core`、`@strudel/webaudio`、`sfumato`、
  `soundfont2-esm`——由 MiniStrudelPlayer 的 importmap 全部導回主模組同一
  instance，這是 registry 共享的唯一機制。

## evaluate（匯出本體）

```js
// 發行代碼（還原後）
async function sD(code, autoPlay = true) {
  const { pattern } = await ZA(code);   // transpile + eval
  autoPlay && pattern.play();
}                                        // ← 無 return，永遠回傳 undefined
```

- `Pattern.prototype.play()`：scheduler 未初始化會 throw；內部
  `Gc.then(() => scheduler.setPattern(this, true))`——**會等 initStrudel 的
  prebake 完成**才排程，所以 evaluate 不用自己等音色註冊。
- `hush()` = `scheduler.stop()`；之後再 `.play()`/evaluate 會重新啟動排程，
  phase 歸零。切歌流程就是 hush → 重新 evaluate。

## transpiler（zA）與執行包裹

- 把 mininotation 字串替換為 `m("...", loc)` 呼叫；使用者 code 內的裸
  `samples(...)` 呼叫會被自動加上 `await`。
- **把最後一個運算式敘述轉成 `return <expr>;`**——這是「尾端串接 .gain()」
  能成立的核心。最後一個敘述若是宣告（let/const）會 throw
  "unexpected ast format without body expression"。
- 整段 code 被 `(async ()=>{ ... })()` 包裹後 `new Function` 執行；
  DSL 函數來自 evalScope 同步到 `globalThis`（所以元件輪詢 `globalThis.s`
  判斷就緒是可靠的）。`setcpm` 原生已註冊。

## 音色註冊

- `samples(map, baseUrl)`：map 形式合法，value 可為字串或 URL 陣列；每個路徑
  會被 prefix 上 baseUrl（全 URL 時給空字串即可）。逐項呼叫
  `registerSound(name, onTrigger, { type:'sample', samples })`。
- 字串形式 `samples('github:owner/repo')` → fetch
  `https://raw.githubusercontent.com/<owner>/<repo>/main/strudel.json` 後走 map 流程。
- `registerSoundfonts()`（同步函數）：對每個 GM 樂器呼叫
  `registerSound(name, triggerFn, { type:'soundfont', fonts })`。
- 觸發時：soundfont 取樣編號 = `getSoundIndex(hap.n, fonts.length)`
  （n 缺省 → 0）；**音高來自 hap 的 note/freq**。`.scale()` control 會把
  度數轉成 note 並刪除 `n`——因此 `n().scale()` 鏈上指定 `:N` 變體無效。
  soundfont 實際音源檔 fetch 自
  `https://felixroos.github.io/webaudiofontdata/sound/<font>.js`。

## 初始化時序

`initStrudel(options)` 回傳 undefined 且不 await prebake：
內部啟動非同步鏈 `mountControls → prebake`，同時同步建立 scheduler。
因此呼叫端要輪詢 `globalThis.s` 等 DSL 就緒（MiniStrudelPlayer 有 20s deadline
與 setcpm fallback）。AudioContext 由 `initAudioOnFirstClick` 在首次點擊解鎖，
播放按鈕本身就是手勢來源，不需額外處理 autoplay policy。

## 已驗證可用的音色資產（2026-08 驗證）

TR-909（BASE = `https://raw.githubusercontent.com/geikha/tidal-drum-machines/main/machines/RolandTR909/`，全數 HTTP 200）：

| key | 路徑 |
|---|---|
| 909bd | `rolandtr909-bd/Bassdrum-01.wav` |
| 909sd | `rolandtr909-sd/sd01.wav` |
| 909hh | `rolandtr909-hh/hh01.wav` |
| 909oh | `rolandtr909-oh/Hat Open.wav` |
| 909rim | `rolandtr909-rim/rs01.wav` |
| 909cp | `rolandtr909-cp/Clap.wav` |

GM soundfonts（songs 目前使用＋已確認存在的 sax 族）：

`gm_epiano1`、`gm_epiano2`、`gm_glockenspiel`、`gm_acoustic_guitar_nylon`、
`gm_acoustic_bass`、`gm_tenor_sax`、`gm_alto_sax`、`gm_soprano_sax`、
`gm_baritone_sax`

完整清單以 grep soundfonts dist 為準（見 SKILL.md「驗證音色存在」）。
