// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用、一時解除。
//
// ===== 機能6-A：デモモード =====
// ゴール：ポップアップでデモモードを ON にすると、劣化・回復・解除時間が demoSpeed 倍で進むこと。
//         （30 倍なら 10 秒で 1 段階劣化し、解除は 6 秒で終わる）
//         今日の合計視聴時間（totalSec / bySite）は本物の秒数のまま増えること。
//
// 保存する形は shared/usage.js の normalize / normalizeSettings のコメントを参照
(() => {
  const { targets, levels, unlockMinutes, storageKeys } = globalThis.DOPA_CONFIG;

  // 1秒（ミリ秒で書く）
  const TICK_MS = 1000;

  // 設定を読み出す（毎回読むので、ポップアップで切り替えるとすぐ反映される）（完成済み）
  const loadSettings = async () => {
    const data = await chrome.storage.local.get(storageKeys.settings);
    return DopaUsage.normalizeSettings(data[storageKeys.settings]);
  };

  // ---------- ここから機能5-B ----------

  // 今のページが当てはまる「監視中の」対象（targets の要素）を返す。なければ undefined
  // 5-A の条件（URL が pattern に一致する）に、
  // 「そのサイトが監視しない一覧（settings.disabledSiteIds）に入っていない」という条件を足す
  // ヒント：2つの条件を「かつ」でつなぐ。popup.js の ① と同じメソッドが使える
  const currentTarget = (settings) =>
    targets.find(
      (target) => !settings.disabledSiteIds.includes(target.id) && new RegExp(target.pattern).test(location.href)
    );

  // タブが画面に表示されているかどうか
  const isVisible = () => document.visibilityState === "visible";

  // storage から今日の視聴データを読み出す
  // 「今日のデータでなければ作り直す」「古い形を補う」処理は DopaUsage.normalize に移動した
  const loadUsage = async () => {
    const data = await chrome.storage.local.get(storageKeys.usage);
    return DopaUsage.normalize(data[storageKeys.usage], Date.now());
  };

  // 視聴データを storage に保存する
  const saveUsage = async (usage) => {
    await chrome.storage.local.set({ [storageKeys.usage]: usage });
  };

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
  // 機能6-A：デモモードでは、解除時間も speed 倍で短くなる（3分 → 6秒）
  const unlock = async () => {
    const speed = DopaUsage.speedFor(await loadSettings());
    // ヒント：解除時間を speed 倍「短く」したい。UNLOCK_MS をどうすればいい？
    const until = Date.now() + UNLOCK_MS / speed;
    await chrome.storage.local.set({ [storageKeys.unlockUntil]: until });
    console.debug(`[Dopa Guard] ${(UNLOCK_MS / speed / 1000).toFixed(0)} 秒間 解除します`);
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
    // 今のページの監視対象（当てはまらなければ undefined）
    const settings = await loadSettings();
    const target = currentTarget(settings);

    // ヒント：監視対象のページでなければ（target が見つからなければ）
    if (!target) {
      // 監視対象以外のページでは劣化もボタンも消す
      applyFilter("");
      button.hidden = true;
      return;
    }
    if (!isVisible()) return;

    // 深呼吸中は何もしない（秒数も数えず、劣化もかけ直さない）
    if (isBreathing) return;

    // 解除中も秒数は数え続ける（解除が終わったら、進んだ段階に戻るようにするため）
    const usage = await loadUsage();

    // 「今」の時刻を1回だけ取っておく（途中で時刻がずれないように）
    const now = Date.now();

    // ---------- ここから機能6-A ----------

    // 今の速さの倍率（ふつうは 1、デモモードなら demoSpeed）
    const speed = DopaUsage.speedFor(settings);

    // 離れていた時間ぶん回復させる（デモモードなら回復も speed 倍速い）
    // ヒント：recover の 3 つ目の引数に倍率を渡す
    const { fatigueSec, recovered } = DopaUsage.recover(usage, now, speed);
    usage.fatigueSec = fatigueSec;

    // 今見ている 1 秒分を足す
    usage.totalSec += 1; // 今日の全サイト合計（本物の秒数。デモでも 1 ずつ）
    // ヒント：劣化ポイントは、デモモードなら 1 秒で speed ポイント増やしたい
    usage.fatigueSec += 1 * speed;

    // サイトごとの秒数を 1 増やす
    // bySite は { "youtube-shorts": 1000, "tiktok": 234 } のような形。キーは target.id
    // ヒント：そのサイトをまだ一度も見ていなければ、bySite[target.id] は undefined。
    //         undefined + 1 は NaN になってしまうので、「なければ 0」として 1 を足す（?? を使う）
    usage.bySite[target.id] = (usage.bySite[target.id] ?? 0) + 1;

    // 次の tick で「何秒離れていたか」を計算できるよう、今の時刻を記録する
    usage.lastSeenAt = now;

    await saveUsage(usage);

    // 劣化ポイントから今の段階（levels の要素）を選ぶ
    const level = levels[DopaUsage.levelIndexFor(usage.fatigueSec)];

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
      // ヒント：今見ているサイトの「表示用の名前」（targets の label）と、そのサイトの今日の秒数を出したい
      `[Dopa Guard] ${target.label} ${usage.bySite[target.id]} 秒 / 今日の合計 ${usage.totalSec} 秒 / 劣化ポイント ${usage.fatigueSec.toFixed(1)} / 回復 ${recovered.toFixed(1)} / filter: ${level.filter}`
    );
  };

  setInterval(tick, TICK_MS);
})();
