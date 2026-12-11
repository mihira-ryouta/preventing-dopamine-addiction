// ポップアップ
// 役割：今日の視聴時間・劣化度の表示、一時解除、設定。
(async () => {
  const { storageKeys } = globalThis.DOPA_CONFIG;
  const data = await chrome.storage.local.get(storageKeys.settings);
  const settings = data[storageKeys.settings];

  document.getElementById("status").textContent =
    settings?.enabled ? "有効" : "無効";

  // TODO: 今日の視聴時間・劣化レベルを表示
})();
