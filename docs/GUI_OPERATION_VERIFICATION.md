# GUI操作可能性の検証記録

## 対象と判定方法

2026-12-06 時点で、Ataraxia の実装済みGUI機能へ到達できることを、画面定義、操作経路、実コントロールテスト、Windows統合確認から確認した。要求の正本は変更していない。

確認に使った基準は次のとおり。

- XAMLの名前付き操作コントロールを抽出し、非表示STAテストでWPFの正しい名前スコープから取得できる。
- クリック、入力、選択、展開、キー、スクロール等のイベントを実コントロールで発火し、画面状態またはFake Portへ届く値を確認する。
- 動的に生成するメニュー、行、ダイアログも生成元Adapter経由で操作する。
- OS上のWindow表示・UI Automationが必要な範囲は明示的なGUI統合テストで確認する。

ソース文字列の存在確認だけは、操作可能性の証拠として扱わない。

## 操作対象の棚卸し

| 対象 | 棚卸し結果 | 検証根拠 |
|---|---:|---|
| `AtaraxiaWindow.xaml` の名前付き要素 | 214 | XAMLから機械的に列挙 |
| 名前付き操作コントロール | 84 | `Button`、`ComboBox`、`TextBox`、`CheckBox`、`RadioButton`、`Slider`、`TabItem`、`ListBox`、`Expander`、`MenuItem`、`TreeView`等 |
| 非表示WPFテストが実名で取得する操作コントロール | 84 / 84 | `Every named XAML interaction control is included in hidden WPF coverage` と `tests/run_wpf_control_tests.ps1` |
| `Wpf*Adapter.ps1` | 32 / 32 | 全ファイルをSTAテストから読込 |
| `New-AtaraxiaWpf*` ファクトリ | 27 | STAテストから直接、またはプロジェクトドロワー等の合成経路から実体化 |

`tests/run_tests.ps1` にファクトリ数と全ファクトリのSTAテスト対応を照合する監査テストを加えた。合成経路で使うセッションメニューとプレビューは、ドロワー操作テストがメニュー操作と `ToolTipOpening` 発火まで検査することをゲートに含めた。

テキスト比較ダイアログは以前、実コントロール操作テストがなかった。今回、比較結果の表示、比較後の入力変更による結果無効化、明示適用時の正確な本文配送、キャンセル時に適用されないことを非表示STAテストへ追加した。

## GUIから実行する代表経路

| 機能領域 | GUIの入口・操作 | 操作後に確認する結果 | テスト証拠 |
|---|---|---|---|
| 起動・Window | `Ataraxia.exe` 起動、同じ設定での二重起動 | 初期化完了、主Window生成、同一設定の単一起動 | `tests/run_launcher_smoke.ps1`、GUI統合の「repeated launch」 |
| 設定・表示 | 設定タブ、テーマ、フォント幅、動きを減らす、検索 | 選択値・テーマ色・表示状態が更新される | `presentation` ケース、非表示STAコントロールテスト、GUI統合の表示確認 |
| 作業入力 | 依頼入力、Ctrl+Enter、書式ショートカット、入力補完、添付、文章比較 | 入力保持、期待する操作だけを配送、比較結果確認後のみ適用 | 入力・キーイベントのSTAテスト、Fake Portテスト、今回追加した文章比較テスト |
| プロジェクト・セッション | ドロワー、セッション行、検索、状態・優先度・お気に入り、コンテキストメニュー | 対象IDと操作がFake Portへ渡り、行・メニュー・プレビューが対象セッションに結び付く | `WpfProjectDrawerAdapter`、`WpfContextMenuAdapter`、`WpfSessionPreviewAdapter` を通すSTAテスト |
| 会話・結果 | クエリ編集、回答候補、分岐、役割結果、最終回答、引用、フィードバック | 選択した会話要素・候補ID・引用本文を保ち、最終回答を選択可能に表示 | 会話テンプレートとContextMenuを実体化するSTAテスト、会話Applicationテスト |
| モデル・生成 | モデル選択、数値入力・スピナー、プリセット、思考設定、KoboldCpp操作 | 値検査、設定保存・選択、ボタン状態を確認 | `presentation` ケース、スピナーのWindows GUI統合、STAモデル設定テスト |
| Web・MCP・OpenAPI | 検索・ページ確認、MCP tool/resource/prompt、資格情報、OAuth、OpenAPI操作 | 明示選択・確認後にFake依存へ配送し、結果を表示してから挿入 | 各WPF AdapterのSTA操作テストとApplication層Fakeテスト |
| その他の編集・確認 | インポート、拡張入力、応答改訂、比較、会話一時表示、成果物プレビュー | 対象値、確定・キャンセル、読み取り専用表示、永続化の有無を確認 | 各ダイアログAdapterの非表示STAテストとFake Portテスト |

## 実行結果

| 確認 | 結果 |
|---|---|
| 起動前の再現 | `-StartupCheckFull` が `BranchOverview` の未束縛で失敗。その後の初期化では入力補完のViewPort登録漏れと、セッションプレビュー依存の誤った関数スコープ配置も再現した。 |
| 起動修正後の非表示完全初期化 | 成功。`ATX_STARTUP_CHECK_FULL_PASS controls=16 initialized=true visible=false` |
| Ataraxia.exe 経由の起動スモーク | 成功。PowerShell、GUI設定、セッション状態、必須コントロールを初期化し、Windowを表示せずKoboldCppを起動せず終了。 |
| `tests/run_tests.ps1 -Suite presentation` | 97 成功、0 失敗。非表示STAテストも自動実行され成功。 |
| `tests/run_wpf_control_tests.ps1` | 成功。Window非表示、外部プロセスなし。 |
| `tests/run_tests.ps1 -GuiIntegration -NamePattern 'Optional GUI integration'` | 5 成功、0 失敗。Window再利用、入力表示、テーマ、ダイアログ取消、数値スピナーを確認。可視起動はruntime設定の安全な射影を使い、エラーログと一時領域所有条件も検査。 |
| GUI統合を含む全件実行 | 394 成功、0 失敗。単体・統合・非表示STA・可視Windows GUIの各レーンを含む。 |

## 実環境とテストの起動条件差

- `tests/run_launcher_smoke.ps1` は `Ataraxia.exe --startup-check-full` を実行する。`scripts/Start-AtaraxiaGui.ps1` はGUI初期化後に成功を出力して終了し、通常起動で続くKoboldCpp取得確認と `$window.ShowDialog()` には進まない。このスモーク成功は通常起動や主画面表示の成功を示さない。
- 可視GUI統合テストは通常の `Ataraxia.exe -NoSplash -ConfigPath ...` 起動を行う。設定の基礎は `configs/config.example.json` とし、`configs/config.json` から言語、GUI表示、JSON再試行など起動時に参照する項目を取り込む。API endpoint、MCP/OpenAPI接続先、ユーザープロジェクトは持ち込まず、KoboldCpp実行ファイルとモデル配置先をテスト用に置き換える。これにより実際のWindows Window、UI Automation、通常起動時の画面初期化を確認しつつ、外部サービスやユーザーデータへの副作用を避ける。
- GUI統合は起動後のエラーログも検査する。Windowが一時的に見えただけでは合格にせず、通常初期化の例外ログがあれば失敗する。テスト一時領域はGUID所有マーカー、TEMP直下の実パス、子プロセス終了、再解析ポイントなしを確認してから削除する。
- この確認は利用者の `configs/config.json` 全項目、実際のKoboldCpp・モデル、既存ユーザーデータを使う起動そのものではない。モデル実行は明示E2Eレーンで別に検証する。今回のテスト結果だけから、利用者環境のクラッシュ原因までは特定できていない。
- この実行環境ではユーザーセッションの永続的な `%LOCALAPPDATA%`・`%TEMP%` と実プロセス情報にアクセスできず、ユーザー環境で記録されたクラッシュログとの対応付けは未確認である。

## 修正内容

- `scripts/Start-AtaraxiaGui.ps1` のXAML参照登録へ `BranchOverview`、`TemporaryChat`、`CompareText`、`ExpandComposer` を追加した。
- 入力補完イベント名 `prompt_autocomplete` を、`SuggestPromptCompletion` 実コントロールへ結び付けた。
- セッションプレビュー処理を、実際に利用する `Refresh-ProjectSessionTree` のスコープへ移した。
- GUI統合スピナーテストの初期化に `GuiNavigationState.ps1` を追加した。これは実行時不具合ではなく、テスト単独実行時の依存読込漏れだった。
- `tests/run_wpf_control_tests.ps1` に文章比較ダイアログの実操作確認を追加した。

## 残る検証範囲

- Windows GUI統合で合成設定による可視Window上の操作を直接確認したのは5経路である。他のGUI機能は、実WPFコントロールを非表示STAでイベント発火するテストと、Fake PortによるUse Caseテストで確認している。
- GUI表示が必要な全機能を人が画面上で一つずつ操作する実利用E2Eは実施していない。そのため、全ての環境・表示条件における視覚的な操作可能性までは保証しない。
- 全件テストのMCP OAuth transport factory失敗は単独実行で再現しなかったが、全件実行時の原因特定は未完了である。

以上の証拠により、現在のXAML操作コントロールの棚卸し、WPF Adapter経路、主要GUI統合経路と起動初期化は確認済みである。全機能の可視Window上E2Eを実施したという意味での「全操作実証」は未完了として扱う。
