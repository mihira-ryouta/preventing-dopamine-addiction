// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用、一時解除。
//
// ===== 機能3-B：解除の前に「5秒の深呼吸」を挟む =====
// ゴール：解除ボタンを押すと、画面全体が暗い幕で覆われ、動画が一時停止し、
//         5, 4, 3, 2, 1 とカウントダウンすること。
//         カウントダウンが終わると幕が消え、3-A と同じように一定時間解除されること。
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

  // ---------- ここから機能3-B ----------

  // 深呼吸する秒数
  const BREATH_SEC = 5;

  // 深呼吸中かどうか（深呼吸中は tick が劣化をかけ直さないようにするための目印）
  let isBreathing = false;

  // 指定したミリ秒だけ待つ関数。await sleep(1000) のように使う
  // ヒント：Promise は resolve を呼んだ時点で「完了」になる。
  //         「ms ミリ秒後に resolve を呼ぶ」ようにタイマーをセットすればよい。
  //         setInterval の「1回だけ版」のタイマー関数は？
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // 深呼吸画面（暗い幕）を作る（見た目は content.css の #dopa-guard-overlay）（完成済み）
  const overlay = document.createElement("div");
  overlay.id = "dopa-guard-overlay";
  overlay.hidden = true;
  const message = document.createElement("p");
  message.className = "message";
  message.textContent = "ゆっくり深呼吸…";
  const count = document.createElement("p");
  count.className = "count";
  overlay.append(message, count);

  // ページ内の動画をすべて一時停止する
  // ヒント：ページ内の <video> 要素を「全部」取ってくるメソッドは document.querySelectorAll。
  //         取れたものを forEach で1つずつ取り出し、動画を止めるメソッドを呼ぶ
  const pauseVideos = () => {
    document.querySelectorAll("video").forEach((v) => v.pause());
  };

  // 深呼吸画面を出して、BREATH_SEC 秒カウントダウンする
  const breathe = async () => {
    isBreathing = true;
    pauseVideos();
    applyFilter(""); // 幕の文字がぼやけないよう、劣化を外しておく
    button.hidden = true;
    overlay.hidden = false;

    // ヒント：i を BREATH_SEC（5）から 1 まで、1 ずつ減らしながらくり返す for 文
    for (let i = BREATH_SEC; i >= 1; i--) {
      count.textContent = i;
      // ヒント：上で作った関数で 1 秒待つ（待ち終わるまで次に進まないように）
      await sleep(1000);
    }

    overlay.hidden = true;
  };

  button.addEventListener("click", async () => {
    // ヒント：深呼吸が「終わってから」解除したい。breathe も async なので…
    await breathe();
    await unlock();
    // isBreathing を戻すのは、解除の保存が終わった「後」。
    // 先に戻すと、保存が終わるまでの一瞬に tick が劣化をかけ直してしまうため
    isBreathing = false;
  });

  // ページにボタンと深呼吸画面を追加する
  document.body.append(button, overlay);

  // 1秒ごとに呼ばれる関数
  const tick = async () => {
    if (!isShorts()) {
      // Shorts 以外のページでは劣化もボタンも消す
      applyFilter("");
      button.hidden = true;
      return;
    }
    if (!isVisible()) return;

    // 深呼吸中は何もしない（秒数も数えず、劣化もかけ直さない）
    // ヒント：上で作った「深呼吸中かどうか」の目印を使った早期リターン
    if (isBreathing) return;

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
