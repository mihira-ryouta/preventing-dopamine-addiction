// ポップアップ
// 役割：今日の視聴時間・劣化レベルの表示。
//
// ===== 機能2：ポップアップに今日の状態を表示する =====
// ゴール：ツールバーのアイコンを押すと「今日の Shorts 視聴時間」と「劣化レベル」が見えること。
//         ポップアップを開いたまま Shorts を見ていると、数字がリアルタイムに増えること。
(async () => {
  const { levels, storageKeys } = globalThis.DOPA_CONFIG;

  // 今日の日付を "YYYY-MM-DD" 形式で返す（content.js と同じもの）
  const today = () => new Date().toLocaleDateString("sv-SE");

  // 秒数を "12分 34秒" の形の文字列にする
  // 例：754 秒 → 12分 34秒
  const formatTime = (sec) => {
    const min = Math.floor(sec / 60);
    const s = sec % 60;
    return `${min}分 ${s}秒`;
  };

  // 秒数から、劣化レベルの「番号」（0 〜 levels.length - 1）を求める
  // content.js の levelFor は「要素」を返したが、ここでは「何番目か」が欲しい
  const levelIndexFor = (sec) => levels.findLastIndex((level) => level.afterSec <= sec);

  // 受け取った視聴データで、ポップアップの表示を書き換える
  const render = (usage) => {
    // 保存がない、または今日のデータでないなら 0 秒として扱う（ここは完成済み）
    const sec = usage && usage.date === today() ? usage.shortsSec : 0;

    const index = levelIndexFor(sec);
    const maxLevel = levels.length - 1;

    document.getElementById("watch-time").textContent = formatTime(sec);

    // 劣化レベルを ■ と □ で表す。例：index = 2, maxLevel = 3 → "■■□"
    document.getElementById("level-bar").textContent = "■".repeat(index) + "□".repeat(maxLevel - index);

    document.getElementById("level-text").textContent = `${index} / ${maxLevel}`;
  };

  // ポップアップを開いたときに、1回表示する
  const data = await chrome.storage.local.get(storageKeys.usage);
  render(data[storageKeys.usage]);

  // storage の値が変わるたびに、表示を更新する
  // chrome.storage.onChanged のリスナーは (changes, areaName) を受け取る：
  //   changes  … { 変わったキー: { oldValue, newValue } } という形のオブジェクト
  //   areaName … "local" や "sync" など、どの storage が変わったか
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[storageKeys.usage]) {
      render(changes[storageKeys.usage].newValue);
    }
  });
})();
