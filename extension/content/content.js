// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用。
//
// ===== ステップ3：視聴秒数に応じて画面を色あせさせる =====
// ゴール：今日の Shorts 視聴秒数が増えるほど、config.js の levels に従って
//         画面が段階的に色あせ・ぼやけていくこと。
//         Shorts 以外のページに移動したら、元の見た目に戻ること。
(() => {
  // ステップ3で levels も使うので取り出しを追加した
  const { targets, levels, storageKeys } = globalThis.DOPA_CONFIG;

  // config.js の targets から YouTube Shorts の設定を取り出す
  const shortsTarget = targets.find((t) => t.id === "youtube-shorts");

  // 1秒（ミリ秒で書く）
  const TICK_MS = 1000;

  // 今のページが Shorts かどうか
  const isShorts = () => new RegExp(shortsTarget.pattern).test(location.href);

  // タブが画面に表示されているかどうか
  const isVisible = () => document.visibilityState === "visible";

  // 今日の日付を "YYYY-MM-DD" 形式で返す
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

  // ---------- ここからステップ3 ----------

  // 視聴秒数から、今の劣化段階（levels の要素）を選ぶ
  // levels は afterSec の小さい順に並んでいる：
  //   [{ afterSec: 0, ... }, { afterSec: 300, ... }, { afterSec: 600, ... }, ...]
  // 例：sec = 400 なら { afterSec: 300, ... } を返したい
  const levelFor = (sec) => levels.filter((level) => level.afterSec <= sec).at(-1);

  // 画面全体に CSS filter をかける
  const applyFilter = (filter) => {
    document.documentElement.style.filter = filter;
  };

  // 1秒ごとに呼ばれる関数
  // ステップ3で「Shorts 以外なら劣化を外す」処理が必要になったので、
  // if をまとめずに早めに return する形（早期リターン）に書き換えた
  const tick = async () => {
    if (!isShorts()) {
      // Shorts 以外のページでは劣化を外して、元の見た目に戻す
      applyFilter("");
      return;
    }
    if (!isVisible()) return;

    const usage = await loadUsage();
    usage.shortsSec += 1;
    await saveUsage(usage);

    // 今の秒数に合った段階を選んで、その filter を画面にかける
    const level = levelFor(usage.shortsSec);
    // ヒント：level はオブジェクト。filter の文字列はどのプロパティに入っている？
    applyFilter(level.filter);

    console.debug(
      `[Dopa Guard] 今日の Shorts 視聴 ${usage.shortsSec} 秒 / filter: ${level.filter}`
    );
  };

  setInterval(tick, TICK_MS);
})();
