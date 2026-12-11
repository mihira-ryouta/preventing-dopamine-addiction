// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用。
//
// ===== ステップ2：視聴秒数を chrome.storage に保存する =====
// ゴール：ページを再読み込みしても、別の Shorts タブを開いても、
//         「今日の視聴秒数」が続きから数えられること。
//         日付が変わったら 0 からやり直すこと。
//
// 保存する形（storageKeys.usage のキーに入れる）：
//   { date: "2026-12-12", shortsSec: 42 }
(() => {
  const { targets, storageKeys } = globalThis.DOPA_CONFIG;

  // config.js の targets から YouTube Shorts の設定を取り出す
  const shortsTarget = targets.find((t) => t.id === "youtube-shorts");

  // 1秒（ミリ秒で書く）
  const TICK_MS = 1000;

  // ※ ステップ1の watchedSec 変数は削除した（storage に移すため）

  // 今のページが Shorts かどうか
  const isShorts = () => new RegExp(shortsTarget.pattern).test(location.href);

  // タブが画面に表示されているかどうか
  const isVisible = () => document.visibilityState === "visible";

  // 今日の日付を "YYYY-MM-DD" 形式で返す（ここは完成済み）
  // ※ スウェーデン語の日付表記がちょうど YYYY-MM-DD なのを利用した小技
  const today = () => new Date().toLocaleDateString("sv-SE");

  // storage から今日の視聴データを読み出す
  const loadUsage = async () => {
    const data = await chrome.storage.local.get(storageKeys.usage);
    const usage = data[storageKeys.usage];

    // 「まだ何も保存されていない」または「保存された日付が今日ではない」なら
    // 今日のデータを 0 から作り直す
    if (!usage || usage.date !== today()) {
      return { date: today(), shortsSec: 0 };
    }
    return usage;
  };

  // 視聴データを storage に保存する
  const saveUsage = async (usage) => {
    await chrome.storage.local.set({ [storageKeys.usage]: usage });
  };

  // 1秒ごとに呼ばれる関数
  const tick = async () => {
    if (isShorts() && isVisible()) {
      const usage = await loadUsage();
      usage.shortsSec += 1;
      await saveUsage(usage);
      console.debug(`[Dopa Guard] 今日の Shorts 視聴 ${usage.shortsSec} 秒`);
    }
  };

  setInterval(tick, TICK_MS);
})();
