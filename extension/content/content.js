// 対象ページに注入されるスクリプト
// 役割：視聴時間の計測、劣化レベルに応じた CSS filter の適用。
(() => {
  const { targets } = globalThis.DOPA_CONFIG;

  const isTarget = (url) =>
    targets.some((t) => new RegExp(t.pattern).test(url));

  // TODO: 視聴時間の計測（タブが表示中のときだけカウント → chrome.storage に保存）
  // TODO: SPA の URL 変化を監視（YouTube は /shorts/ 以外への遷移もページ再読み込みなし）
  // TODO: 経過時間に応じて DOPA_CONFIG.levels の filter を documentElement に適用
  // TODO: 解除の「儀式」UI

  if (isTarget(location.href)) {
    console.debug("[Dopa Guard] 監視対象ページです:", location.href);
  }
})();
