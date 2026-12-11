// ポップアップ
// 役割：今日の視聴時間・劣化レベル・サイト別の内訳の表示、監視するサイトの ON/OFF。
//
// ===== 機能6-A：デモモードとリセットボタン =====
// ゴール：「デモモード」にチェックを入れると、劣化が demoSpeed 倍速で進むこと（設定は保存される）。
//         「今日のデータをリセット」を押すと、視聴データと解除状態が消えて 0 に戻ること。
//         発表のデモを、何度でも最初からやり直せるようにするための機能。
(async () => {
  // 機能5-B で targets も使うので取り出しを追加した
  // 機能6-A で demoSpeed も使うので取り出しを追加した
  const { targets, levels, demoSpeed, storageKeys } = globalThis.DOPA_CONFIG;

  // 秒数を "12分 34秒" の形の文字列にする
  // 例：754 秒 → 12分 34秒
  const formatTime = (sec) => {
    const min = Math.floor(sec / 60);
    const s = sec % 60;
    return `${min}分 ${s}秒`;
  };

  // ---------- ここから機能5-B：設定の読み書き ----------

  // 設定を読み出す（保存がなければ「全部監視する」）（完成済み）
  const settingsData = await chrome.storage.local.get(storageKeys.settings);
  const settings = DopaUsage.normalizeSettings(settingsData[storageKeys.settings]);

  // 設定を保存する（完成済み）
  const saveSettings = async () => {
    await chrome.storage.local.set({ [storageKeys.settings]: settings });
  };

  // ---------- サイト別の一覧を作る（ポップアップを開いたときに1回だけ） ----------
  // ※ 1秒ごとに作り直すと、クリックの途中でチェックボックスが入れ替わってしまうので、
  //    一覧は1回だけ作り、時間の文字だけを render で書き換える
  const siteList = document.getElementById("site-list");

  targets.forEach((target) => {
    // <li><label><input type="checkbox"> YouTube Shorts</label><span>12分 34秒</span></li> を作る
    const li = document.createElement("li");
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";

    // 監視中のサイトならチェックを入れておく
    // ヒント：「監視しないサイトの一覧（settings.disabledSiteIds）」に target.id が「含まれていない」なら監視中。
    //         配列に値が含まれているかを true / false で返すメソッドは？
    checkbox.checked = settings.disabledSiteIds.indexOf(target.id) === -1;

    // チェックが切り替わったら、設定を書き換えて保存する
    checkbox.addEventListener("change", async () => {
      if (checkbox.checked) {
        // チェックを入れた = 監視する → 一覧から target.id を「取り除く」
        // ヒント：条件に合うものだけを残した新しい配列を作るメソッド。「target.id ではないもの」を残す
        settings.disabledSiteIds = settings.disabledSiteIds.filter((id) => id !== target.id);
      } else {
        // チェックを外した = 監視しない → 一覧に target.id を「追加する」
        // ヒント：元の配列の中身を全部広げて（スプレッド構文 ...）、最後に target.id を足した新しい配列
        settings.disabledSiteIds = [...settings.disabledSiteIds, target.id];
      }
      await saveSettings();
    });

    label.append(checkbox, target.label);

    // 時間を表示する場所。render から見つけられるよう id を付けておく（例：time-tiktok）
    const time = document.createElement("span");
    time.className = "site-time";
    time.id = `time-${target.id}`;

    li.append(label, time);
    siteList.append(li);
  });

  // ---------- ここから機能6-A：デモ用 ----------

  // デモモードのチェックボックス（完成済み）
  const demoCheckbox = document.getElementById("demo-mode");
  document.getElementById("demo-speed").textContent = demoSpeed;
  demoCheckbox.checked = settings.demoMode;

  demoCheckbox.addEventListener("change", async () => {
    // ヒント：チェックボックスの今の状態（true / false）を、そのまま設定の demoMode に入れる
    settings.demoMode = demoCheckbox.checked;
    await saveSettings();
  });

  // リセットボタン
  document.getElementById("reset").addEventListener("click", async () => {
    // ヒント：chrome.storage.local から「視聴データ」と「解除が終わる時刻」の2つのキーを消す。
    //         消すメソッドは remove。複数のキーは配列でまとめて渡せる（Service Worker の Console で使ったコマンドと同じ）
    //         キーは storageKeys の中にある
    await chrome.storage.local.remove([storageKeys.usage, storageKeys.unlockUntil]);
    // 消すと storage.onChanged が呼ばれ、newValue が undefined になる → normalize で 0 からの表示になる
  });

  // ---------- 表示の更新 ----------

  // 最後に storage から受け取った視聴データ（1秒ごとの再表示で使う）
  let latestUsage;

  // 受け取った視聴データで、ポップアップの表示を書き換える
  const render = (rawUsage) => {
    const now = Date.now();

    // 保存がない・今日でない・古い形のデータを整える
    const usage = DopaUsage.normalize(rawUsage, now);

    // 劣化レベルは「今この瞬間の」劣化ポイント（回復込み）で決める
    // デモモードなら回復も速いので、倍率を渡す（機能6-A）
    const fatigue = DopaUsage.recover(usage, now, DopaUsage.speedFor(settings)).fatigueSec;

    const index = DopaUsage.levelIndexFor(fatigue);
    const maxLevel = levels.length - 1;

    document.getElementById("watch-time").textContent = formatTime(usage.totalSec);

    // 劣化レベルを ■ と □ で表す。例：index = 2, maxLevel = 3 → "■■□"
    document.getElementById("level-bar").textContent = "■".repeat(index) + "□".repeat(maxLevel - index);

    document.getElementById("level-text").textContent = `${index} / ${maxLevel}`;

    // サイトごとの今日の時間を書き換える
    targets.forEach((target) => {
      // ヒント：usage.bySite からそのサイトの秒数を取り出す。まだ一度も見ていないサイトは undefined なので 0 にする
      const sec = usage.bySite[target.id] ?? 0;
      document.getElementById(`time-${target.id}`).textContent = formatTime(sec);
    });
  };

  // ポップアップを開いたときに、1回表示する
  const data = await chrome.storage.local.get(storageKeys.usage);
  latestUsage = data[storageKeys.usage];
  render(latestUsage);

  // storage の値が変わるたびに、表示を更新する
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[storageKeys.usage]) {
      latestUsage = changes[storageKeys.usage].newValue;
      render(latestUsage);
    }
  });

  // 離れている間の回復も表示されるよう、1 秒ごとに表示し直す
  setInterval(() => render(latestUsage), 1000);
})();
