言語: 日本語 | [English](docs/README/en/README.md)

# Ataraxia

AtaraxiaはPowerShellとKoboldCppを用いてローカルで動作するソフトウェアです。このREADMEでは、導入方法、GUI、設定、開発手順と、ユーザークエリからCoreのワークフロー生成、ロール結果、報告者の最終回答に至る現在の会話実行モデルを案内します。旧タスク保存モデルは廃止し、現在の処理・表示モデルは[技術仕様書](docs/SPECIFICATION.md)に定義しています。

![Ataraxiaプロジェクトカバー](assets/splash/ataraxia-project-cover.png)

## 必要な環境

- Windows PowerShell 5.1 または PowerShell 7 以降
- ローカルのGGUFモデルを使うKoboldCpp
- 内蔵WPF GUIを使う場合はWindowsデスクトップ版PowerShell

PowerShellモジュールやローカルWebサーバーは不要です。GUIとCLIから利用できる機能は、現在の画面とコマンド案内を参照してください。

## 初期設定

`configs/config.example.json` を `configs/config.json` にコピーします。既定のプロジェクト名は `Ataraxia` です。必要に応じて言語と書式設定を変更します。KoboldCppへの接続、モデル、起動引数、生成パラメータは `configs/koboldcpp-settings.json` で設定します。

設定したKoboldCpp実行ファイルが見つからない場合、GUIは別の初期化スクリプトをバックグラウンドで起動します。KoboldCppだけをダウンロードします。モデルのダウンロードは行いません。取得済み実行ファイルがある場合はGUI起動時にサーバーを起動し、実行ファイルの取得後も自動で起動します。手動で取得するには次を実行します。

```powershell
pwsh -File .\scripts\Initialize-KoboldCpp.ps1
```

初期化スクリプトの既定値 `-Build auto` は、WindowsがNVIDIAディスプレイアダプターを報告した場合はCUDA版、それ以外では `nocuda` 版を選びます。必要なら `-Build cuda`、`-Build nocuda`、`-Build oldpc` を指定します。ダウンロード後にKoboldCppを起動するには `-Launch` を追加します。

モデルは利用者が選び、`models/` 以下へ配置して `paths.model_file` に設定します。Ataraxiaはモデルをダウンロード・推奨しません。主要モデル群向けの生成プリセットはGitで管理されます。利用者による変更、選択、追加プリセットは `%LOCALAPPDATA%\Ataraxia\model-parameter-presets.json` に保存され、すべてのプロジェクトとモデルで共有されます。モデルファイルと同名のJSONは読み込みません。

## GUI

ダイアログ、確認、テキスト入力、ファイル・フォルダー選択にはAtaraxia独自のSVGベース画面を使います。基盤に依存しない入力・結果の契約は `configs/gui-dialog-contracts.json` にあり、`scripts/GuiDialogs.ps1` がローカライズ済みUIを構成します。エラー詳細はログへ記録し、モーダルなエラーダイアログは表示しません。ログの場所はGUIのステータス欄に表示され、起動失敗時は `%LOCALAPPDATA%\Ataraxia\logs`（使用できない場合は `%TEMP%\Ataraxia\logs`）へ保存します。

画面下部右側のステータス欄は利用可能な横幅まで伸び、テキスト末尾を右揃えで表示します。長いメッセージは左側が見切れます。右隣の正方形アイコンを押すと、表示中のステータス全文をコピーできます。

```powershell
pwsh -File .\scripts\Start-AtaraxiaGui.ps1
```

エージェント実行で問題が起きた場合は、ログの手動切り出しをせず、直近の実行を次のコマンドで要約できます。対象ログを指定する場合は `-Path`、JSON形式で受け取る場合は `-AsJson` を追加します。

```powershell
pwsh -File .\scripts\Get-AtaraxiaWorkflowDiagnosis.ps1
```

ビルド済みの薄い実行ファイルから起動する場合は `Ataraxia.exe` を使います。GUIではプロジェクト、テーマ、モデル、生成パラメータを管理できます。左ドロワーのプロジェクトと最近のセッションは共通のExpander表示を使い、開閉アイコンはアプリケーション側で明示します。プロジェクト名の行では新しいセッションを作れ、既存セッションを使う場合は配下のセッション名を選びます。プロジェクト単位の「使用」ボタンはありません。モデル設定の最上段では `context_size`（1024～16384）、次段では `max_tokens`（256～16384）を編集できます。どちらも256刻みで、数値欄の幅は同じです。テーマはライト、ダーク、システム設定に対応し、パレットは無彩色です。状態表示色は例外とし、KoboldCppの接続は緑、起動中・停止中・停止未確認は琥珀色、切断は赤で表します。停止操作時は「停止中」を即時表示し、管理対象プロセスの終了後もAPIが応答する場合は「停止未確認」と表示します。詳細はボタンのツールチップに表示します。接続確認にはKoboldCppのバージョンとモデルを返すAPIを使います。GUI起動時には設定済みモデルでKoboldCppを起動し、実行ファイルが未取得の場合は取得後に起動します。モデルファイル選択行の右側に接続状態と起動／停止を切り替えるボタンをまとめています。GUIを終了すると、GUI自身が起動したKoboldCppも停止します。テーマの定義値は `configs/gui-themes.json` にあります。

## アーキテクチャと開発

旧タスク実行基盤の一部は現行ソースに残っていますが、永続タスクモデルを製品仕様とはしません。作業対象の安全性とコマンド許可は `AgentHarness.ps1` が扱います。GUIのWPF非依存処理は `GuiApplication.ps1` などに分離されています。

## エージェントの処理と表示

会話の各ターンでは、過去のユーザー発話と報告者回答をChat APIの `messages` 履歴として渡し、今回のユーザークエリや作業データを構造化入力に含めます。ロール数上限は `configs/workflow-settings.json` で設定し、Core出力の検証ごとに再読込します。Coreは `workflow.roles` に報告者を含まない作業ロールの順序と文脈に合わせた表示名を返します。各要素は `role` と `display_name` のみで、段階IDや実行順序などの重複情報を含みません。スクリプトはJSON・スキーマ・ワークフロー検証に失敗した出力を `json_retry_limit` の回数まで再試行し、有効な出力の後ろにロール定義の表示名を持つ報告者段階を追加します。配列順に順次実行し、内部段階IDはスクリプトが生成します。すべてのロールは共通の `result` と空でない `role_text` を含む構造化出力を返します。要約が欠落または空の場合は設定回数まで再試行し、有効にならなければそのロールを失敗させます。各ロールの開始時に名前付きの折りたたみ結果を追加し、完了後に出力の `role_text` を表示します。報告者の結果を開くと、要約に続けて `response_text` も表示します。さらに同じ最終回答を、独立した選択可能なテキストとして表示します。詳細は[技術仕様書](docs/SPECIFICATION.md)と[宣言的要求](docs/REQUIREMENTS.md)を参照してください。

プロジェクトはテスト駆動で開発します。PowerShellテスト一式は次で実行できます。

```powershell
pwsh -File .\tests\run_tests.ps1
```

WPFコントロール、テーマ資源、会話テンプレートをウィンドウ表示なしで検証するには次を実行します。

```powershell
pwsh -STA -File .\tests\run_wpf_control_tests.ps1
```

GUI起動を含むWindows統合スモークテストは明示的に `-GuiIntegration` を指定した場合のみ実行されます。

詳細は[技術仕様書](docs/SPECIFICATION.md)、[開発要件](docs/REQUIREMENTS.md)、[アーキテクチャ再設計資料](docs/ARCHITECTURE_REDESIGN.md)を参照してください。

## 依存関係とライセンス

| コンポーネント | ライセンス・用途 |
|---|---|
| KoboldCpp | GPL-3.0。ローカル推論サーバーとして利用。モデルは別途入手。 |
| Newtonsoft.Json | MIT。配布バイナリをJSON処理に使用。 |
| Ataraxia | MIT。 |
