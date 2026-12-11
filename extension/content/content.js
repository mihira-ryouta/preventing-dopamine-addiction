// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用。
//
// ===== ステップ1：YouTube Shorts を見ている秒数を数える =====
// ゴール：Shorts を開いてタブを見ている間だけ、1秒ごとに秒数が増えて
//         DevTools のコンソールに表示されること。
//         （保存・劣化はステップ2以降でやる）
(() => {
  const { targets } = globalThis.DOPA_CONFIG;

  // config.js の targets から YouTube Shorts の設定を取り出す
  const shortsTarget = targets.find((t) => t.id === "youtube-shorts");

  // 1秒（ミリ秒で書く）
  const TICK_MS = 1000;

  // Shorts を見ていた合計秒数
  let watchedSec = 0;

  // 今のページが Shorts かどうか
  const isShorts = () => new RegExp(shortsTarget.pattern).test(location.href);

  const isVisible = () => document.visibilityState === "visible";

  // 1秒ごとに呼ばれる関数
  const tick = () => {
    if (isShorts() && isVisible()) {
      watchedSec += 1;
      console.debug(`[Dopa Guard] Shorts 視聴 ${watchedSec} 秒`);
    }
  };

  setInterval(tick, TICK_MS);
})();
