// バックグラウンド（service worker）
// 役割：インストール時の初期設定、日付が変わったときのリセットなど。
importScripts("../shared/config.js");

chrome.runtime.onInstalled.addListener(async () => {
  const { storageKeys } = DOPA_CONFIG;
  const current = await chrome.storage.local.get(storageKeys.settings);
  if (!current[storageKeys.settings]) {
    await chrome.storage.local.set({
      [storageKeys.settings]: { enabled: true }
    });
  }
  // TODO: 日付リセット（chrome.alarms）を実装する
});
