# UI設計ガイドライン

Electron GUIを設計・変更・レビューするときの実務指針。設計方針の正本は [DESIGN_PRINCIPLES.md](DESIGN_PRINCIPLES.md)、操作契約は [GUI_OPERATION_VERIFICATION.md](GUI_OPERATION_VERIFICATION.md) を参照する。実装上の共有スタイルは [styles.css](../src/electron/styles.css)、アイコンは [assets/ui-icons/](../assets/ui-icons/) を正本とする。

## 共通部品の選択と保守

同種の操作には[共通コントロールカタログ](SPECIFICATION.md#electron-共通コントロールカタログ)の既存部品を優先する。標準HTML要素の意味と既存の共有CSSを保ち、React移行時は複数画面で繰り返す構造や操作からAtaraxiaの共通部品にまとめる。単一画面の都合だけで汎用部品を増やさない（POL-006、POL-007、POL-021）。

- 色、寸法、余白、角丸は名前付きデザイントークンを参照する。外観と状態別の表示は共有CSS、部品間の配置は利用画面が担う。画面固有の上書きが機能上必要なら、理由と影響範囲を記録する。
- 共通部品が内部のHTML構造、アクセシブルな名前の反映、フォーカス、キーボード操作を管理する。利用画面は公開された引数とイベントを通じて表示値、操作可否、実行処理を渡す。内部DOMや内部クラスを直接操作しない。業務上の判断と実行制御はDomain・Applicationに保つ。
- 部品の追加・変更時はカタログの種類、用途、公開引数、使用例、実装への参照を更新する。操作の意味が変わる場合は [操作契約](UI_OPERATION_CONTRACTS.json) と利用先のテストも照合する。
- 部品単独の実DOMテストでは、名前、表示、キーボード操作、無効時の無反応、操作ごとの通知回数を確認する。利用画面では実際の組み合わせで配置、フォーカス復帰、保存や取消の結果を確認する。共通部品の変更時は同じ部品を使う他画面にも検証を広げる。

## 配置と操作

- 同じ目的の入力と操作をまとめ、利用可能幅に応じて横並びから縦並びへ折り返す。長い翻訳、拡大表示、狭い幅でも文字を切らず、視覚順とキーボードの移動順を揃える。
- 生成画面ではプロジェクト・セッション一覧と会話を分け、設定画面では一覧を隠す。設定検索はスクロール中も表示し、下の項目と重ならない領域を確保する。
- 常用操作は共有アイコンボタンを優先する。アイコン単独の操作にはアクセシブルな名前を付け、意味が伝わりにくい場合は即時表示の共有ツールチップで補う。
- 折りたたみは情報量と繰り返し操作の負荷を比較して選ぶ。少数の関連項目は見出しや間隔で整理する。補助操作はコンテキストメニューやダイアログへ置き、閉じた後のフォーカスを確認する。
- 検索欄とテキスト入力は共有テンプレートを使う。案内は未入力時だけ表示し、入力中に追加の枠線を重ねない。入力箇所とキーボード操作の位置は判別可能に保つ。

## 状態と配色

- 通常・ホバー・押下・選択・無効・キーボードフォーカスを確認する。背景と前景はテーマの意味色を組み合わせ、ライトとダークの両方で読めることを確認する。
- アイコンボタンは通常時に枠線を設けず、ホバーで押下可能であることを示す。無効状態では背景を透過し、無効を示す前景色を使う。選択中の文字とアイコンは選択状態の前景色を参照する。
- 会話パネル配下のアイコンボタンは通常時の背景を透過し、パネルの背景色と一体化させる。ホバーと押下では共有の状態色を使い、キーボードフォーカスも識別できるようにする。
- 入力、ボタン、グループの余白と丸みは共有変数を使う。局所的な上書きが必要な場合は理由と影響範囲を記録する。
- 削除などの確認では対象と不可逆性を明記し、キャンセルに初期フォーカスを置く。実行ボタンの警告色はホバー・押下でも維持する。

## 監査の実施

共有スタイル、テーマ、画面、操作契約の変更時に影響範囲を確認する。定期監査では前回からの変更と未確認項目を対象に加え、実施日と次回確認日を記録する。

| 確認対象 | 確認方法 | 証拠 |
|---|---|---|
| 共有スタイル・アイコン・翻訳 | Nodeテストで適用先と参照を確認する | テスト名、結果、対象ファイル |
| 操作・保存・取消 | 非表示GUIで操作し、最終状態と依存先への配送を確認する | 操作契約、実行結果 |
| 色・配置・描画 | ライト／ダーク、広幅／狭幅、拡大表示で確認する | 表示スモーク結果、必要に応じ画像 |
| フォーカス・ポインター・OS連携 | 実画面でキーボードとポインターを操作する | 実行環境、結果、未確認理由 |

自動検査で確認できない外観を成功と推定しない。共有部品の変更では、その部品を使う隣接画面にも確認を広げる。

`npm run audit:ui` は共有CSSのアイコン枠、設定検索の固定、プロジェクト行のホバーと操作ボタンの表示、入力の意味色の宣言を検査する。併せて [UI_DESIGN_AUDIT.json](UI_DESIGN_AUDIT.json) の必須規則、証拠、残作業、次回確認日を検査する。終了コード1は宣言または記録形式の不正、2は未確認・不適合・期限超過を表す。CSSの宣言と記録の検査だけでは画面の適合を証明できないため、証拠は実行結果と照合して更新する。共有資源を変更した際は関連する記録を再評価する。

GitHub Actionsの `ui-design-audit` は対象変更のプルリクエストと毎月18日、手動実行で監査する。プルリクエストでは未確認を警告として表示し、定期・手動実行では未完了として失敗を通知する。記録形式やCSS宣言の不正はすべての実行で失敗にする。

Windowsの非表示GUI suiteも同じ実行で検証する。実ポインターやOSフォーカス、表示版固有の確認には対話可能なWindows環境での表示スモークを使う。公開CIの成功は実行結果で確認する。

監査は `src/electron/`、`assets/ui-icons/`、`locales/`、本ガイドラインの内容指紋を照合します。変更後は `stale: true` として未完了を通知します。影響画面を再確認し、証拠と残作業を更新した後に、出力の `source_fingerprint` を監査記録へ転記します。指紋の一致だけで適合を認定しません。

画面別監査ではプロジェクト、会話、設定、ダイアログ、メニューについて、配置・配色・共有コントロール・アクセシビリティ・操作を個別に記録します。代表操作の成功だけでは画面全体を適合としません。未確認・不適合には理由と次の確認または修正を記します。全体の規則が適合でも、画面別に残作業があれば監査は未完了です。

表示スモークの証拠を再検査するときは、許可された対話環境で `ATARAXIA_KEEP_TEST_EVIDENCE=1` を設定して `npm run smoke:electron` を実行し、出力された報告パスを `npm run audit:ui:render -- <報告パス>` に渡す。実行前後と現在のUIソース指紋の一致、ソース版の成功、配置・ダイアログ測定を照合する。結果は測定した代表配置の証拠に限り、画面全体の適合は別途確認する。保持された証跡の清掃は既存の所有範囲の規則に従う。

画面別に適合を記録するときは、配置の通常幅・狭幅・拡大、配色の両テーマと各操作状態など、規則ごとの必須観測項目に証拠を付けます。対象外の項目には理由を記し、すべてを対象外として適合にすることはできません。

## 改善の追跡

### 利用経路の設計と検証

- プロジェクト選択、依頼送信、実行停止、再開、設定変更、失敗からの復旧を利用者の目的単位で確認する。操作数、画面遷移、判断箇所、入力の保持を記録する。
- 読込中、空、成功、失敗、取消、再表示を整理し、操作可能な条件と保存先を示す。失敗時には入力を保持し、再試行または修正先への移動を検討する。
- 保存先と選択対象、依頼と回答の対応、分岐と採用済み回答、即時・次回・再起動時の設定適用範囲を明確にする。進捗不明時は推測した完了率を表示しない。
- 長文、狭幅、拡大、両テーマ、両言語、強制色、動きを減らす設定を確認する。色以外でも状態を識別できるようにし、説明と結果を操作の近くに置く。
- キーボードで主要経路を完了できること、フォーカスが見え、閉じた後に適切な位置へ戻ることを確認する。通知の読み上げ過多と不足も実支援技術で確認する。

### 操作契約と監査

[操作契約一覧](UI_OPERATION_CONTRACTS.json) は代表経路の操作、期待状態、副作用、テスト、GUIスモーク項目を対応付ける。操作追加時は一覧と実行テストを更新する。参照の存在だけでは操作成功や全画面の網羅を証明しない。

`npm run audit:ui` は対応表と監査記録を検査する。Windowsで過去の監査記録と比較する場合は `npm.cmd run audit:ui -- --compare <過去の監査JSON>` を使う。解消判定には現行指紋と有効期限が必要である。静的宣言、DOM操作、計算済み描画、実OS操作を証拠の種類として区別する。共有部品や翻訳の変更で影響先が不明な場合は全体を再検証する。

配置検査は非表示Windowでテーマごとに拡大率を巡回し、元のテーマ・寸法・画面状態を復元する。実際の保存と失敗復元は別の操作検査で確認する。非表示GUIのOSフォーカス取得と表示を監査し、取得があれば失敗とする。実フォーカスやネイティブ操作は明示スモークに分離する。

表示文言の検査では操作IDと選択値を固定し、表示値を翻訳定義から取得する。翻訳専用テストではキー欠落、空文字、書式引数の破損と利用者入力の誤翻訳を検出する。

### 利用者評価と例外

代表タスクを説明し、初見での発見、完了・失敗・中断、経過時間、操作数、画面遷移数を記録する。利用者本文、ファイル名、参加者名は収集しない。匿名記録は操作契約ID、結果、ミリ秒、操作数、遷移数だけとし、`node scripts/ui-ux-evaluation.js <匿名評価JSON>` で集計する。完了時間は完了試行だけ、操作負荷は全試行を対象とする。環境や参加者条件が異なる結果を直接比較しない。

Windows実支援技術と強制色は対話可能な環境で、名前・状態・読み上げ順・操作・復帰を確認する。実施日、環境、対象操作、結果、未確認理由と再開条件を記録する。例外には対象、理由、影響範囲、再確認日を付ける。未実施の利用者評価を自動検査の成功から推定しない。

監査JSONの `exceptions` には `UIEX-NNN` のID、`surface`、`rule`、`reason`、`impact`、`review` を記録できる。再確認日を過ぎた例外は監査を未完了にする。例外の登録で個別の未確認状態を適合へ変更しない。

監査記録には対象画面・規則・状態・適合／不適合／未確認／対象外・証拠・例外理由・再確認日を記す。不適合は影響範囲と操作頻度で優先順位を付け、[DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) の統合計画へ登録する。修正時は再現テストを先に追加し、共通部品と利用画面の回帰を確認する。未確認項目には理由と再開条件を残し、次回監査で再評価する。
## 操作順のレビュー

POL-018とPOL-020に従い、同じ行やグループでは頻繁な操作を読み順の先頭に置き、危険な確定操作は分離する。DOM順、表示順、Tab移動順を揃え、折り返し時も関連する操作を隣接させる。

| 対象 | 現行の順序と理由 | 確認事項 |
| --- | --- | --- |
| 依頼入力の補助操作 | ファイル添付、メディア処理、Web検索、個人メモリの順に入力源をまとめる | 添付の取消とキーボード移動を確認する |
| セッション行 | 選択、新規作成、その他の操作の順に主要操作を置く | 狭い幅と右クリックで操作対象を維持する |
| 確認ダイアログ | キャンセルと実行を分離し、キャンセルへ初期フォーカスを置く | Escapeと危険な実行操作の区別を確認する |


## React移行の画面と操作の照合

DEV-265の移行先と主な回帰試験を以下に示す。ファイル名は src/electron/ と tests-node/electron/ を基準とする。保存・権限・非同期処理は既存のApplicationとAdapterへ接続する。

| 画面と操作 | 描画の担当 | 主な回帰試験 |
|---|---|---|
| プロジェクト一覧、作成、操作メニュー、名称変更、既定設定、アーカイブ | react-project-menu.js | react-project-menu.test.js、project-context-menu-dialog.test.js |
| セッション一覧、最近のセッション、固定・未読、分類、詳細メニュー | react-session-row.js、react-session-menu.js | react-session-row.test.js、react-session-menu.test.js、session-action-operation-smoke-contract.test.js |
| 会話表示、引用、編集、削除、分岐、関連会話 | react-conversation-row.js、react-conversation-quote.js、react-conversation-dialogs.js、react-session-branch-map.js、react-conversation-results.js | react-conversation-row.test.js、react-conversation-quote.test.js、react-conversation-dialogs.test.js |
| 会話のコピー、再生成、比較、確認、移動 | react-conversation-actions.js、react-conversation-navigation.js、react-text-renderer.js、react-text-comparison.js、react-workflow-clarification.js | react-conversation-actions.test.js、react-conversation-navigation.test.js、react-text-renderer.test.js、react-workflow-progress.test.js |
| 入力、候補、添付、再生成、順番待ち、実行中の操作 | react-composer.js、react-composer-choices.js、react-attachment-list.js、react-conversation-workflow.js | react-composer-choices.test.js、react-attachment-list.test.js、react-conversation-workflow.test.js |
| 設定、モデル入力、探索ディレクトリ、選択肢 | react-settings-controls.js、react-model-parameter-inputs.js、react-model-directories.js、react-options-renderer.js | react-settings-controls.test.js、react-model-parameter-inputs.test.js、react-model-directories.test.js、react-options-renderer.test.js |
| MCP・OpenAPIの操作一覧、資源入力 | react-operation-lists.js、react-mcp-resource-fields.js | react-operation-lists.test.js、react-mcp-resource-fields.test.js |
| RAG設定、検索、索引 | react-rag-settings.js | react-rag-settings.test.js |
| ロールプレイの一覧、編集、選択、背景画像 | react-roleplay-profiles.js、react-background-gallery.js | react-roleplay-profiles.test.js、react-background-gallery.test.js |
| クイックリクエストの変数、チェック一覧、実行状況 | react-quick-request-variables.js、react-checkbox-rows.js、react-workflow-progress.js | react-quick-request-variables.test.js、react-checkbox-rows.test.js、react-workflow-progress.test.js |
| 共通ボタン、ツールチップ、ダイアログ | react-ui-components.js、react-initial-controls.js | react-ui-components.test.js、ui-control-catalog.test.js |

ネイティブのdialogはモーダル表示とフォーカス管理に、言語選択の入力欄は既存selectとの値同期に使う。Markdownの安全な描画、キャンバス、描画先の要素はブラウザーとの接続を維持する。汎用の操作要素生成器は撤去し、ネイティブダイアログの生成だけをui-control-catalog.jsに残す。実表示と配布の主要操作はWindowsのGUIスモークで照合する。
