// 拡張機能全体で共有する設定値。
// content script・popup からは <script> / manifest の js 配列で読み込み、
// service worker からは importScripts で読み込む（ES modules を使わない構成）。
const DOPA_CONFIG = {
  // 監視対象（URL がこれらの正規表現に一致するときだけ計測・劣化させる）
  targets: [
    { id: "youtube-shorts", label: "YouTube Shorts", pattern: "^https://www\\.youtube\\.com/shorts/" },
    { id: "tiktok", label: "TikTok", pattern: "^https://www\\.tiktok\\.com/" },
    { id: "x", label: "X", pattern: "^https://x\\.com/" },
    { id: "instagram", label: "Instagram", pattern: "^https://www\\.instagram\\.com/" }
  ],

  // 劣化の段階（劣化ポイント = fatigueSec → 適用する CSS filter）
  // 揺れ・点滅は使わない方針（企画書 3章）
  levels: [
    { afterSec: 0, filter: "none" },
    { afterSec: 5 * 60, filter: "saturate(0.6)" },
    { afterSec: 10 * 60, filter: "saturate(0.3) blur(0.5px)" },
    { afterSec: 15 * 60, filter: "saturate(0) blur(1.5px) contrast(0.8)" }
  ],

  // 解除の儀式をしたあと、劣化を止めておく時間（分）
  // ※ 解除中も視聴秒数は数え続ける。解除が終わると、その分進んだ段階に戻る
  unlockMinutes: 3,

  // Shorts から離れていた 1 秒あたりに回復する劣化ポイント
  // 0.5 なら「離れた 2 秒で 1 ポイント回復」= 見た時間の 2 倍休めば元に戻る
  recoveryRate: 0.5,

  // デモモードの速さ（機能6-A）。劣化・回復・解除時間がこの倍率で速く進む
  // 30 なら：5分 → 10秒、15分 → 30秒、解除3分 → 6秒
  // ※ 今日の合計視聴時間（totalSec / bySite）は本物の秒数のまま
  demoSpeed: 30,

  // chrome.storage のキー
  storageKeys: {
    settings: "dopa:settings",
    usage: "dopa:usage",
    unlockUntil: "dopa:unlockUntil" // 解除が終わる時刻（ミリ秒のタイムスタンプ）
  }
};

globalThis.DOPA_CONFIG = DOPA_CONFIG;
