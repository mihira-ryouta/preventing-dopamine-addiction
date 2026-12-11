// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用、一時解除。
//
// ===== 機能3-A：ボタンで一時的に劣化を解除する =====
// ゴール：劣化が始まると画面右下に「解除」ボタンが出ること。
//         押すと config.js の unlockMinutes 分だけ劣化が止まり、ボタンが消えること。
//         時間が過ぎると、その間に進んだ段階で劣化が戻ってくること。
// ※ 次の 3-B で、ボタンを押したときに「5秒の深呼吸」を挟むようにする
(() => {
  // 機能3で unlockMinutes も使うので取り出しを追加した
  const { targets, levels, unlockMinutes, storageKeys } = globalThis.DOPA_CONFIG;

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

  // 視聴秒数から、今の劣化段階（levels の要素）を選ぶ
  const levelFor = (sec) => levels.filter((level) => level.afterSec <= sec).at(-1);

  // 画面全体に CSS filter をかける
  const applyFilter = (filter) => {
    document.documentElement.style.filter = filter;
  };

  // ---------- ここから機能3-A ----------

  // 解除しておく時間（ミリ秒）
  const UNLOCK_MS = unlockMinutes * 60 * 1000;

  // 解除が終わる時刻（ミリ秒のタイムスタンプ）を読み出す。保存がなければ 0（完成済み）
  // ※ ?? は「左が null か undefined のときだけ右を使う」演算子
  const loadUnlockUntil = async () => {
    const data = await chrome.storage.local.get(storageKeys.unlockUntil);
    return data[storageKeys.unlockUntil] ?? 0;
  };

  // 「今から UNLOCK_MS 後まで」を解除期間として保存する
  const unlock = async () => {
    // ヒント：今の時刻（1970年からのミリ秒）を返す関数は Date.now()。
    //         「今」に解除時間を足したものが「解除が終わる時刻」
    const until = Date.now() + UNLOCK_MS;
    await chrome.storage.local.set({ [storageKeys.unlockUntil]: until });
    console.debug(`[Dopa Guard] ${unlockMinutes} 分間 解除します`);
  };

  // 今が解除期間中かどうか
  // ヒント：「解除が終わる時刻」が「今」よりも未来なら解除中。
  //         loadUnlockUntil は async なので、await してから比べる（カッコの位置に注意）
  const isUnlocked = async () => (await loadUnlockUntil()) > Date.now();

  // 画面右下に出す「解除」ボタンを作る（見た目は content.css の #dopa-guard-unlock）
  const button = document.createElement("button");
  button.id = "dopa-guard-unlock";
  button.textContent = "😮‍💨 深呼吸して元に戻す";
  button.hidden = true; // 最初は隠しておく

  // ヒント：ボタンがクリックされたら unlock を呼ぶ。
  //         要素にイベントの処理を登録するメソッドと、イベントの名前は？
  button.addEventListener("click", async () => {
    await unlock();
  });

  // ページにボタンを追加する
  document.body.append(button);

  // 1秒ごとに呼ばれる関数
  const tick = async () => {
    if (!isShorts()) {
      // Shorts 以外のページでは劣化もボタンも消す
      applyFilter("");
      button.hidden = true;
      return;
    }
    if (!isVisible()) return;

    // 解除中も秒数は数え続ける（解除が終わったら、進んだ段階に戻るようにするため）
    const usage = await loadUsage();
    usage.shortsSec += 1;
    await saveUsage(usage);

    const level = levelFor(usage.shortsSec);

    // ヒント：上で作った「解除中かどうか」を調べる関数を使う（async なので注意）
    if (await isUnlocked()) {
      // 解除中：劣化させず、ボタンも出さない
      applyFilter("");
      button.hidden = true;
    } else {
      applyFilter(level.filter);
      // ヒント：まだ劣化していない段階（levels の先頭 = afterSec が 0 の段階）では
      //         ボタンを隠し、劣化しているときだけ出したい。
      //         hidden に入れるのは true / false。どんな条件式なら true になる？
      button.hidden = level.afterSec === 0;
    }

    console.debug(
      `[Dopa Guard] 今日の Shorts 視聴 ${usage.shortsSec} 秒 / filter: ${level.filter}`
    );
  };

  setInterval(tick, TICK_MS);
})();
