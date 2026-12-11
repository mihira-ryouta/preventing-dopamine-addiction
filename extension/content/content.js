// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用、一時解除。
//
// ===== 機能4-A：Shorts から離れると少しずつ回復する =====
// ゴール：劣化は「今日の合計秒数」ではなく「劣化ポイント（fatigueSec）」で決まること。
//         見ている間は 1 秒ごとに +1、離れていた時間に応じて recoveryRate ずつ減ること。
//         しばらく離れてから Shorts に戻ると、前より色が戻っていること。
//
// 保存する形（storageKeys.usage のキー）：
//   {
//     date: "2026-12-12",
//     shortsSec: 1234,           // 今日の合計視聴秒数（減らない。ポップアップ用）
//     fatigueSec: 420.5,         // 劣化ポイント（見ると増え、離れると減る）← 新しく追加
//     lastSeenAt: 1765500000000  // 最後に数えた時刻（ミリ秒のタイムスタンプ）← 新しく追加
//   }
(() => {
  // 機能4で recoveryRate も使うので取り出しを追加した
  const { targets, levels, unlockMinutes, recoveryRate, storageKeys } = globalThis.DOPA_CONFIG;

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
      return { date: today(), shortsSec: 0, fatigueSec: 0, lastSeenAt: Date.now() };
    }

    // 機能4より前に保存されたデータには fatigueSec / lastSeenAt がないので補う（完成済み）
    // ※ ... はスプレッド構文：usage の中身を全部コピーしてから、後ろの項目で上書き・追加する
    return {
      ...usage,
      fatigueSec: usage.fatigueSec ?? usage.shortsSec,
      lastSeenAt: usage.lastSeenAt ?? Date.now()
    };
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
    const until = Date.now() + UNLOCK_MS;
    await chrome.storage.local.set({ [storageKeys.unlockUntil]: until });
    console.debug(`[Dopa Guard] ${unlockMinutes} 分間 解除します`);
  };

  // 今が解除期間中かどうか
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

    for (let i = BREATH_SEC; i >= 1; i--) {
      count.textContent = i;
      await sleep(1000);
    }

    overlay.hidden = true;
  };

  button.addEventListener("click", async () => {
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
    if (isBreathing) return;

    // 解除中も秒数は数え続ける（解除が終わったら、進んだ段階に戻るようにするため）
    const usage = await loadUsage();

    // ---------- ここから機能4-A ----------

    // 「今」の時刻を1回だけ取っておく（途中で時刻がずれないように）
    const now = Date.now();

    // 前回数えてから、何秒「離れていた」か
    // 見続けているときも tick と tick の間は約1秒空くので、その 1 秒は「離れていた」に含めない
    // ヒント：now - usage.lastSeenAt はミリ秒。秒にするには？ そこから 1 を引く。
    //         タイマーのずれでマイナスになることがあるので、Math.max(0, ...) で 0 未満にならないようにする
    const awaySec = Math.max(0, (now - usage.lastSeenAt) / 1000 - 1);

    // 離れていた時間に応じて回復する劣化ポイント
    // ヒント：離れていた秒数 × 1秒あたりの回復量（config.js の recoveryRate）
    const recovered = awaySec * DOPA_CONFIG.recoveryRate;

    // 劣化ポイントを回復させる
    // ヒント：今の劣化ポイントから recovered を引く。ただし 0 より小さくはならないように（①と同じ考え方）
    usage.fatigueSec = Math.max(0, usage.fatigueSec - recovered);

    // 今見ている 1 秒分を足す（完成済み）
    usage.shortsSec += 1; // 今日の合計（減らない）
    usage.fatigueSec += 1; // 劣化ポイント

    // ヒント：次の tick で「何秒離れていたか」を計算できるよう、今の時刻を記録する
    usage.lastSeenAt = now;

    await saveUsage(usage);

    // ヒント：劣化の段階は、合計秒数ではなく「劣化ポイント」で決める
    const level = levelFor(usage.fatigueSec);

    if (await isUnlocked()) {
      // 解除中：劣化させず、ボタンも出さない
      applyFilter("");
      button.hidden = true;
    } else {
      applyFilter(level.filter);
      // 劣化しているときだけボタンを出す
      button.hidden = level.afterSec === 0;
    }

    console.debug(
      `[Dopa Guard] 今日の合計 ${usage.shortsSec} 秒 / 劣化ポイント ${usage.fatigueSec.toFixed(1)} / 回復 ${recovered.toFixed(1)} / filter: ${level.filter}`
    );
  };

  setInterval(tick, TICK_MS);
})();
