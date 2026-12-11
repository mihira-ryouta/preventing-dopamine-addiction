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
  const { levels, recoveryRate, demoSpeed } = globalThis.DOPA_CONFIG;

  // 今日の日付を "YYYY-MM-DD" 形式で返す（content.js・popup.js から移動）
  const today = () => new Date().toLocaleDateString("sv-SE");

  // storage から読み出した視聴データを「今日の、最新の形のデータ」に整える（content.js の loadUsage から移動）
  //   - 保存がない、または今日のデータでない → 0 から作り直す
  //   - 機能4より前の形のデータ → fatigueSec / lastSeenAt を補う
  //   - 機能5より前の形のデータ → shortsSec を totalSec / bySite に移しかえる
  //
  // 機能5からの保存の形：
  //   {
  //     date: "2026-12-12",
  //     totalSec: 1234,                                  // 今日の全サイト合計（減らない）
  //     bySite: { "youtube-shorts": 1000, "tiktok": 234 }, // サイトごとの今日の秒数
  //     fatigueSec: 420.5,                               // 劣化ポイント（全サイト共通）
  //     lastSeenAt: 1765500000000                        // 最後に数えた時刻
  //   }
  const normalize = (usage, now) => {
    if (!usage || usage.date !== today()) {
      return { date: today(), totalSec: 0, bySite: {}, fatigueSec: 0, lastSeenAt: now };
    }
    // 古い形には shortsSec しかない（その頃は Shorts だけを数えていた）
    const oldShortsSec = usage.shortsSec ?? 0;
    const { shortsSec, ...rest } = usage; // shortsSec だけを取り除いた残り
    return {
      ...rest,
      totalSec: usage.totalSec ?? oldShortsSec,
      bySite: usage.bySite ?? { "youtube-shorts": oldShortsSec },
      fatigueSec: usage.fatigueSec ?? oldShortsSec,
      lastSeenAt: usage.lastSeenAt ?? now
    };
  };

  // 離れていた時間ぶん回復したあとの劣化ポイントを計算する（content.js の tick から移動）
  // usage は書き換えず、結果を新しいオブジェクトで返す
  //   戻り値：{ fatigueSec: 回復後の劣化ポイント, recovered: 回復した量 }
  //   speed：デモモードの倍率（機能6-A で追加）。省略すると 1（= ふつうの速さ）
  //   ※ (usage, now, speed = 1) の「= 1」は引数の初期値（デフォルト引数）。
  //     4-B までの呼び出し方 recover(usage, now) のままでも動くようにしている
  const recover = (usage, now, speed = 1) => {
    const awaySec = Math.max(0, (now - usage.lastSeenAt) / 1000 - 1);
    const recovered = awaySec * recoveryRate * speed;
    const fatigueSec = Math.max(0, usage.fatigueSec - recovered);
    return { fatigueSec, recovered };
  };

  // 劣化ポイントから、劣化レベルの「番号」（0 〜 levels.length - 1）を求める（popup.js から移動）
  // 要素が欲しいときは levels[levelIndexFor(sec)] で取り出せる
  const levelIndexFor = (sec) => levels.findLastIndex((level) => level.afterSec <= sec);

  // 設定（storageKeys.settings）を最新の形に整える（機能5-B で追加）
  //   {
  //     enabled: true,                 // 拡張機能全体の ON/OFF（今は使っていない）
  //     disabledSiteIds: ["x"],        // 監視しないサイトの id の一覧
  //     demoMode: false                // デモモード（機能6-A で追加）
  //   }
  // 保存がない・古い形（disabledSiteIds がない）でも、空の一覧として扱う
  const normalizeSettings = (settings) => ({
    enabled: settings?.enabled ?? true,
    disabledSiteIds: settings?.disabledSiteIds ?? [],
    demoMode: settings?.demoMode ?? false
  });

  // 設定から「今の速さの倍率」を返す（機能6-A で追加）
  // デモモードなら demoSpeed（config.js の値）、そうでなければ 1
  // ヒント：「条件 ? 真のときの値 : 偽のときの値」と1行で書ける演算子（三項演算子）
  const speedFor = (settings) => settings.demoMode ? demoSpeed : 1;

  // 上の関数を DopaUsage という名前で公開する
  // 使う側では DopaUsage.today() や DopaUsage.recover(usage, now) のように呼ぶ
  globalThis.DopaUsage = { today, normalize, recover, levelIndexFor, normalizeSettings, speedFor };
})();
