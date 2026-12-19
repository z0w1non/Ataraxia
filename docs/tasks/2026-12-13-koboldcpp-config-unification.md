# KoboldCpp設定の `config.json` 統合計画

> この資料は個別作業の履歴である。未完了作業は[統合開発計画](../DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

## 目的

`koboldcpp-settings.json` を設定の正本から外し、KoboldCppの接続・配置・起動・生成設定を `config.json` の `koboldcpp` 項目へ統合する。既存利用者の設定値は初回起動時に移し、移行後はGUI、Electron、CLIが同じ設定を読む。

## 作業順

1. `configs/config.defaults.json` にKoboldCpp既定値を含め、既定値・既存config・旧JSONからの移行を検証する。
2. Electronの設定読込、GUI編集、保存、全設定初期化、起動処理を統合後のconfigへ接続する。
3. CLIと関連テスト・初期化資料から別ファイル参照を除き、旧ファイルの移行以外の読書きをなくす。
4. READMEと仕様書を更新し、全テスト、設定移行回帰、GUIスモークを実行する。
5. 必須テスト成功後に標準 `dist/` 出力先を上書き更新する。

## 受け入れ確認

- 既存 `config.json` の他項目を保持しながら、旧モデル設定を `koboldcpp` へ一度だけ移せる。
- 新旧どちらの入力でも `koboldcpp` の完全な設定値が得られ、以後の保存先は `config.json` だけとなる。
- 全設定初期化でKoboldCpp設定を含む全項目が `configs/config.defaults.json` に戻る。
- GUIとCLIのモデル設定・起動処理が別設定ファイルを要求しない。
- `configs/koboldcpp-settings.json` と通常運用上の `koboldcpp_settings_path` 参照を廃止する。
