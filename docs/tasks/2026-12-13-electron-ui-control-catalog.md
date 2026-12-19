# Electron GUI 共通コントロール層の導入計画

> この資料は個別作業の履歴である。未完了作業は[統合開発計画](../DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

## 目的

標準HTML要素の操作・アクセシビリティ上の意味を保ちながら、要素と名前付きクラスの組み合わせで寸法、余白、境界、テーマ色、操作状態を統一する。仕様の正本は`docs/SPECIFICATION.md`とし、この資料は実装の順序と確認結果を記録する。

## 対象範囲

1. 現行の静的HTMLとJavaScript動的生成を棚卸しし、共通クラスの付与漏れを検出する回帰テストを追加する。
2. コントロール用寸法トークン、要素・クラス単位の基底スタイル、意味的な状態スタイルを定義する。
3. 静的HTMLと動的生成Adapterを移行し、ボタン、入力、選択、ダイアログ、グループ、開閉部品の共通規則を適用する。
4. 画面固有のレイアウト責務とコントロールの外観責務を分離し、共通クラスを迂回する重複ルールを縮小する。
5. DOM契約テスト、GUI操作スモーク、Node.jsテスト一式を実行し、標準`dist/`を更新する。

## 受け入れ確認

- 静的HTMLの操作要素が、要素型に対応する名前付き共通クラスを持つ。
- 動的生成する操作要素が共有生成Adapterを経由し、同じクラスを得る。
- 通常・ホバー・押下・フォーカス・無効状態、寸法、余白、角丸を名前付きトークンと共有クラスで定義する。
- ボタン、入力、選択、ダイアログ、設定グループの既定外観を要素とクラスの組で指定する。
- `ui-control-catalog`契約テスト、GUI Foundation関連suite、配布版GUIスモークで操作・表示を確認する。

## 実施記録

- `docs/SPECIFICATION.md`へElectron共通コントロールカタログを正本として追加した。WPF記述は移行元の記録として適用範囲を明確化した。
- `button.ui-button`、`input.ui-input`、`select.ui-select`、`textarea.ui-textarea`、`dialog.ui-dialog`、`fieldset.ui-group`、`label.ui-label`、`details.ui-disclosure`、`summary.ui-disclosure-trigger`を静的HTMLとCSSへ適用した。
- `src/electron/ui-control-catalog.js`を動的要素生成Adapterとして追加し、Project、MCP、OpenAPI、model parameterの生成経路から利用した。
- コントロール寸法・余白用CSS変数と、要素・クラス別の基底外観を追加した。チェックボックス、ラジオ、範囲入力はテキスト入力用最小高さの対象外にした。
- DOM/スタイル契約とAdapterテストを追加し、HTML完全一致に依存していた既存契約も名前付きクラスを確認する形に更新した。
- `npm run test:all`: 1,929成功、5スキップ、失敗0。
- `npm run test:all:links`: 5成功、失敗0。
- `npm run smoke:electron`: Electronが起動直後に終了コード`2147483651`を返し失敗。画面操作・最終描画は確認できず、GUI受け入れは未完了。
- `npm run smoke:packaged-electron`: 一時パッケージ処理がGitHubのDNS解決`ENOTFOUND github.com`で停止し、配布版GUIスモークは未確認。
- `ATARAXIA_PACKAGE_OVERWRITE=1 npm run package:desktop`: 成功。Windows x64、Electron 45.6.1を標準出力先`dist/electron-windows-x64/Ataraxia-win32-x64`へ更新した。
- GUIを実際に表示するスモークが未完了のため、描画結果の受け入れ確認が残る。失敗を環境制約と製品不具合のどちらかに断定していない。
