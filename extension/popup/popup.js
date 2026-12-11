// ポップアップ
// 役割：今日の視聴時間・劣化レベルの表示。
//
// ===== 機能4-B：劣化レベルを「劣化ポイント」で表示する =====
// ゴール：劣化レベルのバーが、content.js と同じ「劣化ポイント（回復込み）」で表示されること。
//         Shorts から離れてポップアップを開いたままにすると、■ が少しずつ □ に戻っていくこと。
//         「今日の Shorts 視聴」は今までどおり合計秒数（shortsSec）で表示すること。
(async () => {
  const { levels, storageKeys } = globalThis.DOPA_CONFIG;

  // today と levelIndexFor は shared/usage.js（DopaUsage）に移動した

  // 秒数を "12分 34秒" の形の文字列にする
  // 例：754 秒 → 12分 34秒
  const formatTime = (sec) => {
    const min = Math.floor(sec / 60);
    const s = sec % 60;
    return `${min}分 ${s}秒`;
  };

  // 最後に storage から受け取った視聴データ（1秒ごとの再表示で使う）
  let latestUsage;

  // 受け取った視聴データで、ポップアップの表示を書き換える
  const render = (rawUsage) => {
    const now = Date.now();

    // 保存がない・今日でない・古い形のデータを整える
    const usage = DopaUsage.normalize(rawUsage, now);

    // 劣化レベルは「今この瞬間の」劣化ポイントで決める。
    // Shorts から離れている間は storage が更新されないので、保存された値のままだと古い。
    // ヒント：content.js と同じく DopaUsage.recover を使う。
    //         戻り値のオブジェクトのうち、欲しいのは fatigueSec だけ（プロパティを1つ取り出す）
    const fatigue = DopaUsage.recover(usage, now).fatigueSec;

    const index = DopaUsage.levelIndexFor(fatigue);
    const maxLevel = levels.length - 1;

    document.getElementById("watch-time").textContent = formatTime(usage.shortsSec);

    // 劣化レベルを ■ と □ で表す。例：index = 2, maxLevel = 3 → "■■□"
    document.getElementById("level-bar").textContent = "■".repeat(index) + "□".repeat(maxLevel - index);

    document.getElementById("level-text").textContent = `${index} / ${maxLevel}`;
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

  // Shorts から離れている間は storage が変わらないので、onChanged だけでは回復が表示されない。
  // そこで 1 秒ごとに、最後に受け取ったデータで表示し直す（回復の計算は render の中でやっている）
  // ヒント：ステップ1の content.js と同じタイマー関数。
  //         ただし render には引数（latestUsage）を渡したいので、関数そのものではなくアロー関数で包む
  setInterval(() => render(latestUsage), 1000);
})();
