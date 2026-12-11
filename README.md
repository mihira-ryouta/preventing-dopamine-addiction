# preventing-dopamine-addiction

ドパガキ防止 Chrome 拡張機能（学内ハッカソン作品）。
**見すぎるほど、世界がつまらなくなるブラウザ。**

企画の詳細は [docs/proposal.md](docs/proposal.md) を参照。

## ディレクトリ構成

```
.
├── docs/
│   └── proposal.md          # 企画書
└── extension/               # Chrome 拡張機能本体（Manifest V3・ビルド不要）
    ├── manifest.json
    ├── background/
    │   └── service-worker.js  # 初期設定・日付リセット
    ├── content/
    │   ├── content.js         # 視聴時間の計測・画面劣化
    │   └── content.css
    ├── popup/                 # ツールバーのポップアップ
    │   ├── popup.html
    │   ├── popup.js
    │   └── popup.css
    ├── shared/
    │   └── config.js          # 対象サイト・劣化段階などの共通設定
    └── icons/
```

## 開発中の拡張機能を読み込む

1. Chrome で `chrome://extensions` を開く
2. 右上の「デベロッパーモード」をオン
3. 「パッケージ化されていない拡張機能を読み込む」→ `extension/` フォルダを選択
4. コードを変更したら、拡張機能カードの更新ボタン（↻）を押し、対象ページを再読み込み

## ブランチ運用

| ブランチ | 用途 |
|---|---|
| `main` | 発表・提出用の安定版 |
| `develop` | 開発の統合ブランチ |
| `feature/*` | 機能ごとに `develop` から作成し、`develop` へマージ |
