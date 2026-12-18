# 旧WPF版の案内

以下はPowerShellとWPFを使っていた版の案内を日本語で保存した履歴資料である。現行Electron版の導入と操作は[ルートのREADME](../README.md)を参照する。製品動作の正本は[技術仕様書](SPECIFICATION.md)、要求の正本は[宣言的要求](REQUIREMENTS.md)である。

![Ataraxia プロジェクト画像](../assets/splash/ataraxia-project-cover.png)

## 実行環境

- Windows PowerShell 5.1またはPowerShell 7以降
- ローカルのGGUFモデルを使うKoboldCpp
- 組込みWPF GUI用のWindowsデスクトップPowerShell

追加のPowerShellモジュールやローカルWebサーバーは不要だった。GUIとCLIの機能は画面とコマンドヘルプで案内していた。

## 設定

`configs/config.defaults.json` は初期値の正本である。KoboldCppの接続、モデル、起動引数、生成パラメータは利用者の `config.json` 内の `koboldcpp` で管理する。旧 `koboldcpp_settings_path` と `koboldcpp-settings.json` は起動時に一度だけ統合する。既定のプロジェクト名は `Ataraxia` である。

旧GUIは設定されたKoboldCpp実行ファイルがなければ、別の初期化処理でバックグラウンド取得していた。取得対象はKoboldCpp本体である。モデルは `models/` に配置し、`paths.model_file` に設定する。手動取得の入口は次のとおりである。

```powershell
pwsh -File .\scripts\Initialize-KoboldCpp.ps1
```

初期化の既定値 `-Build auto` はNVIDIA表示アダプターが検出された場合にCUDA版、それ以外では `nocuda` 版を選ぶ。必要に応じて `-Build cuda`、`-Build nocuda`、`-Build oldpc` を指定し、取得とモデル設定の後に起動する場合は `-Launch` を追加する。旧案内では取得後のサーバー起動も説明していた。実際の現行動作は仕様書を確認する。

主要モデル系列の生成プリセットはリポジトリで管理する。利用者による変更、選択、追加プリセットは `%LOCALAPPDATA%\Ataraxia\model-parameter-presets.json` に保存し、プロジェクトとモデルで共有する。モデルと同じ名前のJSONは読み込まない。

## GUIと起動

ダイアログ、確認、テキスト入力、ファイル・フォルダー選択は独自のSVG外観を使う。`configs/gui-dialog-contracts.json` は画面非依存の入出力を定義し、`scripts/GuiDialogs.ps1` は翻訳済み契約を組み立てて、契約、文言、結果、描画、パス選択の依存へ処理を渡す。`scripts/adapters/WpfDialogAdapter.ps1` は描画とWPF操作を担当し、`scripts/adapters/PowerShellDialogPathAdapter.ps1` はファイルシステムの項目を供給する。

メイン画面と起動スプラッシュのXAMLは `scripts/presentation/` に置く。プロジェクトとセッションの操作は `scripts/GuiApplication.ps1` が調整する。`GuiPresentationPort.ps1` は画面更新、操作、遅延処理、タイマーを定義する。`WpfGuiViewAdapter.ps1` はコントロールとイベント、Dispatcherへ対応付け、`WpfSmoothExpanderAdapter.ps1` は展開アニメーション、`WpfThemeAdapter.ps1` は配色、`WpfIconAssetAdapter.ps1` はSVG読込とWPF Geometry変換を担当する。画面の組み立てと残るイベント配線は起動側に置く。

この境界は会話・セッション・モデル一覧、状態文言、テーマ・モデル・セッション選択、名前付き操作、動的な一覧行とモデルパラメータ、入力・スクロール、Enter送信とShift+Enter、レイアウト更新、プロセス監視、スプラッシュ、メニューと展開状態を扱っていた。詳細は[再設計記録](ARCHITECTURE_REDESIGN.md)を参照する。

```powershell
.\Ataraxia.exe
.\Ataraxia.exe -NoSplash
```

WPF版の薄い実行ファイルはPowerShell 7またはWindows PowerShellを探し、引数を `scripts/Start-AtaraxiaGui.ps1` へ渡す。PowerShellスクリプトはWindows PowerShell 5.1で日本語を読めるようUTF-8 BOM付きで保存する。ウィンドウとタスクバーのアイコンは `assets/branding/ataraxia-app-icon.png` を使い、実行ファイルには同じ画像から作ったICOを埋め込む。操作アイコンは `assets/ui-icons/` のSVGで管理する。動的アイコンには共有Automation Name Adapterを使い、入力と選択にはWPF標準コントロールを使う。

起動エラーはダイアログを開かず、GUIの状態欄に保存先を表示する。起動失敗時の標準出力、標準エラー、終了コード、例外情報は `%LOCALAPPDATA%\Ataraxia\logs` にUTF-8で記録し、利用できない場合は `%TEMP%\Ataraxia\logs` を使う。実行ファイルにPowerShellランタイムや第三者ライブラリは含めない。

同じWindowsセッションで同じ設定ファイルを指定したGUIは一つだけ開く。再起動操作は既存ウィンドウをアクティブにし、最小化中なら復元する。異なる `-ConfigPath` は別インスタンスとして扱う。再起動操作は既存の設定と起動オプションを変更しない。実行ファイルとセリフ体の「A」アイコンはWindowsの.NET Framework C#コンパイラーで再構築できる。

```powershell
pwsh -File .\tools\Build-Ataraxia.ps1
```

左側の一覧では `projects/` のプロジェクトを切り替え、作成、改名できた。テーマはLight、Dark、Systemから選ぶ。KoboldCppの状態は接続中を緑、起動・停止・停止確認待ちを黄、未接続を赤で表示する。停止要求直後は停止中と表示し、管理対象プロセスの終了後もAPIが応答する場合は停止未確認と表示して操作を無効にする。ツールチップはAPIが応答している旨を示す。準備確認は `GET /api/extra/version` と `GET /api/v1/model` を使い、経過時間による打切りは行わない。GUIが起動したプロセスはGUI終了時に停止する。配色は `configs/gui-themes.json` で管理する。

モデルパラメータは `context_size` の1,024〜16,384、`max_tokens` の256〜16,384から始まり、256単位で変更し、入力欄の幅を揃える。生成設定には粗いスライダー、細かい数値入力、増減ボタン、テキスト入力がある。APIキーと同じ名前を表示し、名前にポインターを置くと説明を示す。コンテキスト長は256単位、他のスライダーは項目別の刻み幅を使う。Seedにはスライダーを設けず、全桁を表示する。直接入力と増減ボタンでは細かい値を保持する。

変更は `config.json` の `koboldcpp` に保存する。組込みプリセットは上書き・削除できず、変更を残す場合は「別名で保存」を使う。利用者のプリセットは作成、保存、改名、削除、切替ができる。プロジェクトとモデルで共有し、同名のモデルJSONによる上書きは行わない。

モデル選択行の右側に接続表示と起動・停止ボタンを置く。GUIが起動したプロセスには停止操作を提供し、既に応答している外部APIは接続済みとして表示して停止しない。旧案内には、不足する本体を初期化処理で取得した後、モデルを設定して起動する手順も記録されている。

## 会話とロール結果

各ターンは過去の依頼と報告者の回答をChat APIの `messages` に、現在の依頼と作業データを構造化入力に渡す。Coreは報告者段階を含めず、作業ロールIDと表示名を順に生成する。検証後、スクリプトはロール定義の表示名から報告者段階を一つ追加し、配列順に実行する。全ロールは共通の `result` を含む構造化出力を返す。

GUIは実行開始時に名前付きの折りたたみ結果を追加し、完了後に `role_text` を表示する。報告者にもロール結果があり、`response_text` は選択可能な最終回答として別に表示する。

## 設計と検証

旧タスク保存モデルは廃止された。`AgentHarness.ps1` は作業領域と許可コマンドを検証し、WPF非依存のGUI処理は `GuiApplication.ps1` などに置く。文脈圧縮でトークン数が減らない場合は明示的に失敗する。スナップショットとメディアはプロンプト構築ごとに同じディレクトリ一覧を使う。

設計ではDomainとApplicationの責務をまとめ、外部作用に明示的なPort、基盤にAdapter、CLIとGUIにComposition rootを設ける。DomainはWPF、ファイルシステム、HTTP、プロセスに依存しない。プロセス実行は `AgentHarness.ps1` が検証して委譲し、`PowerShellProcessRunner.ps1` がOSプロセスを生成し、`Invoke-Agent.ps1` が組み立てる。GUI出力の一時パス、行選択、清掃は `PowerShellGuiProcessOutputAdapter.ps1` に分離する。

KoboldCppの接続先解釈と到達確認はApplicationと `TcpConnectionAdapter.ps1`、起動計画はApplication、Windowsテーマ検出は `WindowsSystemThemeAdapter.ps1` が扱う。プロジェクト・セッション一覧とモデルパラメータは `WpfProjectDrawerAdapter.ps1` と `WpfModelParameterAdapter.ps1` が描画する。ダイアログ結果の解釈、WPF描画、パス列挙も分離する。段階的な分割と依存方向は[再設計記録](ARCHITECTURE_REDESIGN.md)に残す。

```powershell
pwsh -File .\tests\run_tests.ps1
pwsh -STA -File .\tests\run_wpf_control_tests.ps1
```

通常の単体テストはGUIやWPFを起動せず、Fake Portで画面非依存のモデル、プロジェクト操作の回復、プリセットと共有設定の保存順を確認する。非表示STAテストは実WPFコントロール、設定選択、テーマ資源、会話テンプレートを検査する。Windows GUI起動の統合確認は `tests/run_tests.ps1 -GuiIntegration` で明示実行する。環境変数では有効にしない。

テストは観測可能な振る舞い、境界値、拒否、依存先失敗から導き、拒否後に副作用がないことを確認する。JSONは上限付きUTF-8として読み、モデル応答はJSONとスキーマを検証する。プロンプトの収容判定は全メッセージと予約応答に対するKoboldCppのトークン数を使う。作業パス、差分、API接続先、許可コマンドの引数と出力は各境界で検証する。

## ライセンス

| 構成要素 | 利用条件 |
|---|---|
| Ataraxia | MIT。 [LICENSE](../LICENSE) を参照する。 |
| PowerShellとWindows WPF | プラットフォーム提供の実行環境を使用する。 |
| KoboldCpp | 別途配置する実行ファイル。AGPL-3.0と同梱要素の通知が適用される。Ataraxiaは再配布しない。 |
| GGUFモデルと利用者のファイル | 各提供者・所有者の条件に従う。 |

モデルは同梱しない。利用前に各モデルのライセンスとハードウェア要件を確認する。プロセスの分離だけでは配布や統合に関する法的判断は確定しない。
