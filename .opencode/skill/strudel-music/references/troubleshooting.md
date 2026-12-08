# 播放問題除障表

先索取（或重現）症狀 + DevTools Console 訊息，再對號入座。
修復後一律走 SKILL.md 的驗證清單收尾。

## 完全沒聲音、UI 正常顯示播放中

| 檢查 | 根因方向 |
|---|---|
| playSong 是否呼叫 `evaluate(code, true)` | evaluate 第二參數為假 → 不排程。這是 2026-08 靜音事故根因 |
| 是否有人解析 `evaluate` 回傳值取 pattern | 匯出的 evaluate 無 return，回傳 undefined；該段是死碼 |
| console 是否有「播放失敗」 | 有 → 看 error 本體（多半是 DSL 語法或未知函數） |
| title 卡在「音色載入中…」 | 主模組 import 失敗（網路/CDN/版本），或 20s 內 `globalThis.s` 未就緒 |

## 部分軌沒聲音

| 檢查 | 根因方向 |
|---|---|
| Console `[sampler] could not load "xxx"` | 該軌樣本 URL 404 或名稱未註冊 → HEAD 驗 URL、確認 prebake 有註冊該 key |
| Console `Could not load soundfont` 或 webaudiofontdata fetch 失敗 | GM 音色檔載入失敗 → 換音色名或稍後重試 |
| 只有第一次播放的前幾拍漏掉 | `[sampler] still loading sound` 是緩衝下載中的正常訊息，非 bug |

## 音高／音色異常

| 症狀 | 檢查與修法 |
|---|---|
| 音整體偏高/偏低或半音錯 | `n().scale()` 度數寫法 vs `note()` 音名寫法混用；scale() 會刪 n（見 api-contracts） |
| 音色隨音符改變、忽亮忽悶 | `s("gm_xxx:N")` 的 N 在無 n 時無效；在 n().scale() 鏈上更是恆為 0——要變體就脫離 scale 寫法 |
| 音色本身難聽 | 換同族 GM 變體（sax 族四支見 api-contracts）、調 attack/release/room/delay/lpf |
| 和弦音域亂跳 | `anchor("C4")` 未設或設太極端；voicing 前先 anchor |

## 音量問題

| 症狀 | 根因方向 |
|---|---|
| 滑桿拖了沒反應 | input/change 事件鏈斷掉，或 applyVolume 的 isPlaying/currentSongId 前置條件不成立 |
| 調音量時音樂重頭播 | 這是現行機制的副作用（hush→重新 evaluate）；防抖 120ms 只是減緩，若要無縫需改用 Web Audio master gain，屬架構級修改 |
| 一按播放瞬間爆音又變小聲 | 有人把 gain 掛在播放之後——契約 2，gain 必須在 evaluate 的 code 尾端 |

## 切歌／停止異常

| 症狀 | 根因方向 |
|---|---|
| 兩首歌疊在一起播 | hush 沒被呼叫：playSong 的 isPlaying 分支或 stopPlayback 沒走到 |
| hush 後不再出聲 | scheduler stop 後需重新 evaluate/play 才會啟動，屬預期行為 |

## 升級 Strudel 版本時

1. 同步更新主模組 URL、importmap 內的版本 pin。
2. 重新驗證五條契約（尤其 evaluate 簽名與 return 行為）。
3. 重跑驗證清單並實聽兩首現存曲目。
