// 視聴データ（usage）の計算をまとめた共通関数。
// content.js と popup.js の両方から使う（どちらにも同じ計算が必要なため）。
//
// ===== 機能4-B：共通の計算を1か所にまとめる（リファクタリング） =====
// 読み込み順：config.js → usage.js → 使う側（content.js / popup.js）
// ※ usage.js は DOPA_CONFIG を使うので、config.js より後に読み込む必要がある
//
// ここにある関数は「storage を読み書きしない」「画面を触らない」純粋な計算だけにしている。
// そうしておくと、content script でも popup でも同じように使える。
(() => {
  const { levels, recoveryRate } = globalThis.DOPA_CONFIG;

  // 今日の日付を "YYYY-MM-DD" 形式で返す（content.js・popup.js から移動）
  const today = () => new Date().toLocaleDateString("sv-SE");

  // storage から読み出した視聴データを「今日の、最新の形のデータ」に整える（content.js の loadUsage から移動）
  //   - 保存がない、または今日のデータでない → 0 から作り直す
  //   - 機能4より前の形のデータ → fatigueSec / lastSeenAt を補う
  const normalize = (usage, now) => {
    if (!usage || usage.date !== today()) {
      return { date: today(), shortsSec: 0, fatigueSec: 0, lastSeenAt: now };
    }
    return {
      ...usage,
      fatigueSec: usage.fatigueSec ?? usage.shortsSec,
      lastSeenAt: usage.lastSeenAt ?? now
    };
  };

  // 離れていた時間ぶん回復したあとの劣化ポイントを計算する（content.js の tick から移動）
  // usage は書き換えず、結果を新しいオブジェクトで返す
  //   戻り値：{ fatigueSec: 回復後の劣化ポイント, recovered: 回復した量 }
  const recover = (usage, now) => {
    const awaySec = Math.max(0, (now - usage.lastSeenAt) / 1000 - 1);
    const recovered = awaySec * recoveryRate;
    const fatigueSec = Math.max(0, usage.fatigueSec - recovered);
    return { fatigueSec, recovered };
  };

  // 劣化ポイントから、劣化レベルの「番号」（0 〜 levels.length - 1）を求める（popup.js から移動）
  // 要素が欲しいときは levels[levelIndexFor(sec)] で取り出せる
  const levelIndexFor = (sec) => levels.findLastIndex((level) => level.afterSec <= sec);

  // 上の4つの関数を DopaUsage という名前で公開する
  // 使う側では DopaUsage.today() や DopaUsage.recover(usage, now) のように呼ぶ
  // ヒント：today, normalize, recover, levelIndexFor の4つをプロパティに持つオブジェクトを作る。
  //         「プロパティ名」と「入れたい変数名」が同じときは、{ today: today } を { today } と省略して書ける
  globalThis.DopaUsage = { today, normalize, recover, levelIndexFor };
})();
