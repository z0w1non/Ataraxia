# Ataraxia アーキテクチャ再設計

## 目的

本書は、現行のスクリプト構成を、高凝集・疎結合・依存性逆転を満たす構成へ段階的に移行するための設計記録である。これは単なるフォルダー整理ではない。依存方向、責務、外部I/Oの境界、起動時の組み立て方、テスト可能性を一緒に再設計する。

旧タスクの永続化形式、旧ロール出力契約・報告形式、およびそれらを前提にした移行計画は廃止した。現在のユーザークエリ、Core生成ワークフロー、ロール結果、最終回答の製品モデルは [`REQUIREMENTS.md`](REQUIREMENTS.md) と [`SPECIFICATION.md`](SPECIFICATION.md) に定義する。以下の旧 `MIG` / `IMP` 項目は識別子を再利用しないため履歴として残すが、廃止と記した項目は実施目標・受け入れ条件ではない。現在の実装構成の記録から新たな製品意味を推定しない。

## 現状評価

2026-11-27 時点の作業ツリーをもとに、主な実行ファイルの規模と構造上の観察を記録する。記載する実装挙動は製品仕様の基準を意味しない。

| 現行ファイル | 概算規模 | 混在している責務・問題 | 目標 |
|---|---:|---|---|
| `scripts/Start-AtaraxiaGui.ps1` | 72 KB | WPF起動、イベント結線、残存GUI状態、KoboldCpp制御、画面描画が同居。Window / Splash XAMLとProject/Session Use Caseは分離済み | WPFイベントと表示処理をさらにPresentation moduleへ移し、状態を明示Modelへまとめる |
| `scripts/AgentCore.ps1` | 10 KB | 旧タスク実行モデルを実装する関数が残る。 | 旧モデルを前提とする移行目標は未定義 |
| `scripts/AgentHarness.ps1` | 32 KB | Workspace policy、inventory利用、diff apply、journal、rollbackが同居。Reader/FileStore/Process Portは接続済み | Safety validation、Workspace use case、Journalを責務ごとに分離 |
| `scripts/Invoke-Agent.ps1` | 18 KB | 旧CLIの実行ループとrole orchestration、設定、Adapter wiringが同居。Node CLIはProject/Session作成とWorkflowのrun/step/resumeを実装し、`createNodeAgentRuntime`とElectron共有の`createAgentWorkflowRuntime`を通じてApplication/Storeへ委譲 | CLIの会話履歴・復帰点など未移行機能をNodeへ接続し、全機能移行後に旧実行ループを撤去 |
| `scripts/GuiDialogs.ps1` | 17 KB | ダイアログ契約、状態、WPF描画、ファイルシステム参照が同居 | Dialog contract factory／action検証／renderer結果正規化とWPF / filesystem Adapter を分ける |

外部I/Oの注入は個別の機能に存在するが、全域で統一されたPort契約やComposition rootには至っていない。スクリプトをドットソースすることで関数とスコープを共有しており、GUIは可変な `$script:` 状態にも依存している。`WorkspaceReaderPort.ps1` と `WorkspaceFileSystem.ps1` は契約・Adapterの試作であり、現行Harnessから呼ばれていない。これらを一度に置き換えると障害の範囲とレビュー負荷が大きくなるため、振る舞いをテストで固定した後に縦切りで分離する。

## 移行状況

| スライス | 状態 | 達成した境界 | 次の作業 |
|---|---|---|---|
| GUI Application / View | Application Use Case実装済み、View資産分離済み | Project/Session Use Case、Window/Splash XAMLを外出し。会話表示モデルからアセットI/Oとglobal icon mapを除去し、geometryを引数注入。Theme状態は純粋モデル、Windowsのsystem theme読取とWPFブラシ適用は別Adapterへ分離。KoboldCpp接続先の検証と起動計画もApplicationへ移動。モデルパラメータ入力検証、KoboldCpp接続状態、session selector同期状態をheadlessモデル化。`GuiPresentationPort.ps1`を導入し、3種の一覧、状態メッセージ、theme/model/session選択、静的操作、動的ドロワー／設定部品操作、メニュー操作と展開状態、遅延UI処理、process timer、splash delayをWPF adapter経由で描画・結線。翻訳済みラベル・ツールチップ・テーマ選択肢は`GuiLocalizedPresentation.ps1`で表示データへまとめ、WPF View AdapterはキーとWPFプロパティの対応だけを担う。タスク・編集・保留中プロジェクト・ドロワー展開状態は`GuiScreenState.ps1`へ、モデル設定欄のloading／dirty／initialized状態は`GuiModelParameterEditorState.ps1`へ分離。会話／設定画面とドロワー表示の遷移は`GuiNavigationState.ps1`で決定し、View Portへ真偽値で渡す。プロセスのidle/running/completed/stopped、出力カーソル、実行ロール、終了コードは`GuiProcessState.ps1`で管理。出力ポーリング、完了時の表示・一覧更新判断、ロールバック要否、実行とSTA再起動の引数生成は`GuiProcessApplication.ps1`へ移し、`PowerShellGuiProcessAdapter.ps1`がエージェント、KoboldCpp本体、取得用プロセス、STA再起動子プロセスの開始・状態確認・停止・終了・待機を担う。ファイル出力Adapterを注入し、プロセス判断をWPFなしに検証 | Composition rootのController分割とKoboldCpp設定・接続処理のユースケース化 |
| ProcessRunner Port | 実装済み | `AgentHarness.ps1` は許可検証後に結果契約を検査する。OS process生成はAdapterに分離し、CLI compositionが注入 | command allowlist policyとprocess adapterの残存結合を評価 |
| Workspace Reader / FileStore Port | Workspace I/O境界を実装済み | Snapshot/mediaは共通inventoryを一度作って共有。Journal、state保存、diff apply、rollbackはFileStore経由でCLI compositionが注入 | workspace path/reparse安全検査とsystem prompt読込を適切な担当へ移す |
| AgentCore分割 | 廃止 | 旧モデルに基づく責務分割がソースに存在する | 新しい要求が定義されるまで目標を設定しない |
| GUI composition / view | 一部完了 | Window/Splash XAML資産とProject/Session application functionsを独立。Windowは約29 KBの別XML資産。子プロセス出力Adapter、純粋な出力解析、動的プロジェクト・セッションドロワーとモデル設定部品のWPF Adapterを分離。Dialog application serviceに契約生成・文言・結果変換依存を注入し、WPF renderer/path pickerと分離。設定画面遷移、Clipboard、focus、編集カーソル、会話スクロールをView Portへ移動。KoboldCppのmanaged restart順序と待機期限もcallback注入型application use caseへ移動 | 残るWPF固有の直接表示更新とGUI状態をView Adapterまたは画面状態モデルへ縦切りで移す |

`ProcessRunnerPort.ps1` / `PowerShellProcessRunner.ps1`、`WorkspaceReaderPort.ps1` / `WorkspaceFileSystem.ps1`、`WorkspaceFileStorePort.ps1` / `FileSystemWorkspaceStore.ps1` はCLI compositionから使われる。Readerは列挙・snapshot・mediaの読み取り境界、FileStoreはjournal/state/diff適用/rollbackの存在確認・読書き・置換境界を所有する。ApplicationとHarnessはStore契約だけに依存し、実filesystemはComposition rootが選択する。path/reparse防御の環境照会とsystem prompt読込はこのスライスの対象外である。

GUIのWindow/Splash XAMLは `scripts/presentation/*.xaml` に分離し、起動スクリプトは読み込み後のWPF control結線を行う。XML構造テストはWPFを起動しない。Project/Sessionユースケースは `GuiApplication.ps1` が所有する。Project/session overviewをStore portsから組み立て、UIは返されたprojectionを描画する。session選択は所属とtask pathを検証し、必要時だけproject activation portを呼ぶ。project準備は必要時のcreateとactivationを調整し、session create・project rename・session title updateも明示Adapter経由で実行する。GUI composition rootはProjectStore / SessionStoreの関数をAdapterとして束ねる。`GuiPresentationPort.ps1` は画面キー、boolean表示状態、Clipboard・focus・scroll・caret操作、項目一覧、操作契約、遅延実行優先度、周期timer、responsive delayを受け取るframework-neutral契約を持ち、`adapters/WpfGuiViewAdapter.ps1` がコントロール更新、booleanからWPF Visibilityへの変換、イベント結線、Dispatcher優先度、タイマー生成・停止、responsive waitへ変換する。この境界は会話・session・model一覧、状態メッセージ、theme/model/session選択、名前付きwindow/toolbar操作、ユーザー入力、会話スクロールイベントとscroll命令、Enter送信／Shift+Enter改行の解釈、会話更新の遅延処理、KoboldCpp status resolution、process polling、splash delayに接続し、fake adapterでWPFなしに表示・操作・スケジュール・時間制御を検証する。翻訳済みの固定表示データは`GuiLocalizedPresentation.ps1`の画面非依存モデルへ解決し、WPF Adapterがコントロール名と`Text` / `ToolTip`等のプロパティ対応を適用する。コンテキストメニューAdapterにも完成済みのローカライズ値を渡し、WPF側で翻訳キーを解決しない。動的設定部品・ドロワー行・コンテキストメニュー、キーと修飾キーの判定は `submit` 操作契約へ閉じ込め済み。ドロワー行やモデル設定部品などの動的対象はキーをPortへ登録してイベントを結線する。メニュー操作と展開状態はPort経由。セッション操作と会話コピーのContextMenu構築・ローカライズは `adapters/WpfContextMenuAdapter.ps1` が担う。滑らかな展開・折り畳みアニメーションのWPFイベント結線は `adapters/WpfSmoothExpanderAdapter.ps1` に分離済み。GUI起動スクリプトは個別イベントAPIを直接呼ばず、設定画面遷移をPort経由のboolean表示状態へ、Clipboard、focus、編集カーソル位置、会話スクロール操作もPortの注入可能な操作へ移動した。TextBoxの行数・改行・折返し・スクロールは共有Styleを既定とし、用途別の上書きだけを個別コントロールに宣言する。ユーザークエリ欄は3行から最大10行まで内容に応じて伸長し、それ以降を欄内スクロールする。残りは `$script:` 状態、その他表示更新とsession selector等の制御状態をPresentation/controllerへ分ける作業。会話表示変換は入力データとrole icon geometryのみを受け取り、WPF・ファイルシステム・global icon mapへ依存しない。SVG解析はXML文字列からgeometry文字列への変換とし、`adapters/WpfIconAssetAdapter.ps1` がアセット読込とWPF Geometry/Path変換を担う。テーマ設定と実効テーマの遷移は `GuiTheme.ps1` のheadless state modelが決定し、WPF側は設定保存・selector同期を行い、palette反映は `adapters/WpfThemeAdapter.ps1` が担う。session selectorのプログラム同期中かユーザー選択かの区別も `GuiApplication.ps1` の明示状態で表し、従来のGUI bool flagを除去した。これらのモデルはWPFなしで値入力による契約テストを実施する。

## 旧目標モジュール（PowerShell構成時）

以下は本再設計の旧ターゲットであり、ユーザーの2026-12-06の移行指示により新規実装の基盤としては使わない。既存PowerShell/WPF機能との対応を追跡する履歴・責務参照として維持する。ディレクトリは責務を示すものであり、ファイルを細分化すること自体を目標にしない。

| 目標モジュール | 所有する振る舞い | Port / Adapter 境界 |
|---|---|---|
| `scripts/domain/WorkspaceChanges.ps1` | 相対パス規則、差分操作、基準ハッシュの検証 | ファイルI/Oなし |
| `scripts/application/ProjectSessionService.ps1` | プロジェクトとセッションのユースケース、選択状態の投影 | ProjectStore、SessionStore、Clock、IdGeneratorを注入 |
| `scripts/application/WorkspaceService.ps1` | 作業対象読込、差分計画、適用、復元の調整 | WorkspaceStore、ChangeJournal、CommandRunnerを注入 |
| `scripts/application/GuiApplication.ps1` | GUIから呼ばれるユースケースと画面非依存の表示モデル | アプリケーションサービスを注入。WPF参照なし |
| `scripts/ports/*.ps1` | Adapterが満たす引数・戻り値・失敗の契約 | 共通データ形式のみ |
| `scripts/adapters/File*.ps1` | JSON、プロジェクト、セッション、ワークスペースのディスク操作 | .NET / PowerShell filesystem。Workspace journal/state/diff向けFileStore Adapterを実装 |
| `scripts/adapters/KoboldCpp*.ps1` | Token API、Chat Completion、KoboldCpp設定と起動 | HTTP、設定ファイル、プロセス |
| `scripts/adapters/Process*.ps1` | 許可済み外部コマンドのプロセス起動・終了 | OS process API |
| `scripts/presentation/AtaraxiaGui.ps1` | WPFウィンドウ、XAML、操作イベント、画面更新 | GUI Applicationの契約のみ |
| `scripts/presentation/AtaraxiaCli.ps1` | CLI引数・標準入出力とエラー表示 | Applicationの契約のみ |
| `scripts/Invoke-Agent.ps1`, `scripts/Start-AtaraxiaGui.ps1` | Composition root。設定ロード、Adapter生成、依存の束ね、起動 | 全層を参照してよい唯一の入口 |

利用者データJSONの読み込みは `StructuredData.ps1` が破損候補をファイル種別別に投影し、GUI Composition rootが承認コールバックと `New-AgentJsonFileSystemPort` で作成するファイルシステムポートを渡す。読込、属性確認、バックアップ作成、ステージ書込、置換、後始末はこのポートを通る。承認後の適用は完全バックアップ、原本ハッシュ再確認、一時ファイル検証、置換の順で行い、ステージ後・置換前にもハッシュを再確認する。実行ジャーナルとソース管理下のJSON資源は推測修復しない。読み込み・候補生成・承認拒否・バックアップ・競合拒否はGUIを起動しないテストで検証する。

プロジェクト、セッション、会話、共通プロンプトのJSON保存は `JsonFileStore.ps1` の `Write-AtaraxiaJsonStoreFile` に集約する。既定実装は同じディレクトリへ一意な一時ファイルを書き、JSONとして再読込できることを確認した後に置換する。プロジェクト・セッションstoreは同じ依存オブジェクトを使ってパス検査、ディレクトリ列挙・作成、項目属性取得、移動を行い、GUI Composition rootがOSファイルシステムadapterを組み立てる。各storeがreader/writerを差し替えられるため、アプリケーション層の判断と保存先の技術を分離できる。

ワークスペース走査の実OSアクセスは `WorkspaceFileSystem.ps1` に閉じ、`WorkspaceReaderPort.ps1` はその操作をreader契約へ接続する。reader portはファイル列挙・byte/hash読込に加え、root解決、存在種別、reparse point属性をpath portとして提供する。実行時の変更適用は `FileSystemWorkspaceStore.ps1` が同じpath portとmutation portを実装する。`AgentHarness.ps1` はワークスペースrootと変更先の安全検査をportへ委譲する。アプリケーション層ではbytes、hash、directory entry、path metadataの契約値を受け取り、PowerShell filesystem APIを直接呼ばない。ハーネス設定JSONも共通JSON storeから読む。

CLI composition rootの `Invoke-Agent.ps1` はconfig、task、session metadata、stateのJSON読込・保存をJSON storeへ、実行排他を `TaskExecutionLock.ps1` のacquire/release portへ委譲する。stateとworkspace変更のjournal適用はworkspace mutation storeを使う。CLI本体は具体的なPowerShell filesystem APIを呼ばず、各既定adapterがOS依存処理を所有する。

KoboldCppの共通設定とモデルsidecarも `JsonFileStore.ps1` 経由で読み書きする。GUIは承認付きreaderをstoreへ注入し、CLI/initializerは既定readerを使用する。設定の一時書込・JSON検証・置換も共通writerに一本化する。

`Initialize-KoboldCpp.ps1` はrelease asset選択とdigest検証付き取得を `KoboldCppInstaller.ps1` serviceへ委譲する。release取得、download、directory作成、hash、staging削除、配置はadapter依存で、serviceはHTTPS URLとSHA-256を検証してからdestinationを置換し、失敗経路では一時downloadを必ず削除する。KoboldCppの起動、TCP endpoint probe、process state、clock、sleepも同serviceへ注入し、起動完了・早期終了・timeoutを時間待ちなしでテストできる。

`-Build auto`のGPU名称取得は `WindowsHardwareInfoAdapter.ps1` が行い、選択規則はadapter結果を受ける純粋関数に保持する。情報取得に失敗した場合の`nocuda` fallbackと明示build overrideも注入テストで確認する。

目標依存グラフは次のとおり。

```mermaid
flowchart TD
    CLI[CLI Presentation] --> APP[Application Services]
    GUI[GUI Presentation] --> APP
    APP --> DOMAIN[Domain Rules]
    APP --> PORTS[Ports]
    ADAPTERS[Adapters] -. implement .-> PORTS
    CLIROOT[CLI Composition Root] --> CLI
    GUIROOT[GUI Composition Root] --> GUI
    CLIROOT --> ADAPTERS
    GUIROOT --> ADAPTERS
```

DomainからApplication、Presentation、Adapterへ向かう依存を作らない。Applicationは具体的なAdapterの生成方法を知らない。Portsは内部向きの契約であり、Adapterが実装する。Composition rootだけが具体的な設定と実装を選ぶ。

## 設計規則

本書の移行作業には、共通設計方針の正本である [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) の `POL-001` から `POL-016` を適用する。ここでは方針本文を重複させず、移行順、担当モジュール、依存方向、検証、移行コードの削除条件を各段階に記録する。

## 移行手順

| ID | 作業 | 完了条件 |
|---|---|---|
| MIG-00 | 基準固定：利用者から見える入出力・状態・安全条件をヘッドレステストで記録 | 現行スイートがGUIなしで再現し、重要な異常系と副作用なしを含む |
| MIG-01 | Port契約：LLM、TokenCounter、Clock、ID、Store、Logger、CommandRunnerの呼出・戻り・失敗形を定義 | 本番AdapterとFake Adapterが同じ契約テストを通る |
| MIG-02 | 廃止 | 旧エージェント実行モデルに依存するため適用しない |
| MIG-03 | Workspace分割：AgentHarnessから読込、差分・Journal、コマンドを分離 | 拒否時に無変更、途中失敗時の復元をApplicationテストで確認 |
| MIG-04 | 廃止 | 旧タスク／ワークフロー実行モデルに依存するため適用しない |
| MIG-05 | GUI Composition：GUI状態を明示オブジェクトへ移し、セッション・モデル・実行・テーマの操作をUse Case化 | Presentationは入力を変換して呼び出し、返却Modelを描画する。通常テストはWPFをロードしない |
| MIG-06 | 旧構造撤去：重複ファサード、不要なスクリプトグローバル、移行コードを削除 | 参照検索で孤立コードがなく、全テストと必要な統合テストが通る |

新しいアーキテクチャ変更を計画する場合は、改めて定義された製品要求と現状の実装から縦切りの計画を作る。旧AgentCoreの責務分離と旧タスク実行モデルを前提にしたCLI移行計画は使用しない。WorkspaceのReaderとFileStoreなど、独立した安全境界の実装記録は参照資料として残す。

## Electron・Node.js・Chromiumへのクロスプラットフォーム移行

2026-12-07時点で、Electron配布bundleには診断ZIP回収とWorkflow診断要約が含まれる。`--collect-diagnostics`と`--diagnose-workflow`はMain GUI moduleを読み込まずに実行できる。Workflow診断入口はNode.jsへ統合し、現行ログに対象イベントがない場合はWindowsの旧JSONLを読む。旧PowerShell workflow recorderの詳細イベント群は旧実行経路に残る。対応履歴と制約は `NODEJS_MIGRATION_TRACEABILITY.md` に記録する。

機能・テスト・GUI操作・OS依存APIの細目は [`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) で追跡する。

### 目的と維持する契約

ユーザーの2026-12-06の指示に基づき、製品の実行基盤をPowerShell/WPFからElectron、Node.js、Chromiumへ段階的に置き換える。初期の対応OSはWindows、macOS、Linuxとする。これは `REQUIREMENTS.md` をエージェントが書き換えるものではなく、この依頼で明示された実装スコープである。

現行 `SPECIFICATION.md`、`DESIGN_PRINCIPLES.md`、`ENGINEERING_KNOWLEDGE.md`、`GUI_OPERATION_VERIFICATION.md` と既存テストを移行の振る舞い正本として使う。移植時にこれらを一括書き換えず、各縦切りを実装・検証して受け入れた後、その機能仕様とテスト証拠を更新する。`REQ-NNN`、`POL-NNN`、`KNW-NNN` と既存 `MIG-00`～`MIG-06` は再採番・再利用しない。

共通実行基盤はOS固有の規則を持たず、Node.js ApplicationがPortを介して永続化、LLM、プロセス、資格情報、ファイル選択、音声などの副作用を呼び出す。OS依存コードは `adapters/platform/<platform>` または同等の小さなAdapterに閉じ、同じPort契約を対象OSごとに実装・検証する。ElectronのRendererにはNode.js APIを直接公開せず、context isolation、sandbox、限定したPreload API、検証済みIPC、CSPを基本境界とする。現在のJSON設定、ロール契約、スキーマ、ワークフロー列、会話・セッション・snapshot形式、安全規則、ローカライズ資源は各移行スライスで対応する同等仕様が検証されるまで正本として保持する。

### 目標依存グラフ

```mermaid
flowchart TD
    R[Electron Renderer: Chromium UI] --> P[限定Preload API]
    P --> M[Electron Main: IPCと起動]
    M --> A[Application Use Cases]
    A --> D[Domain Rulesとデータ契約]
    A --> PORT[Ports]
    AD[Node.js Adapters] -. implement .-> PORT
    OS[Windows / macOS / Linux Adapters] -. implement .-> PORT
    TEST[Node.js headless tests] --> D
    TEST --> A
    E2E[明示的なElectron/OS統合確認] --> R
    E2E --> M
```

### 段階計画

安定IDの進捗はこの表で更新し、完了は受け入れ条件と証拠が揃った場合に限る。全機能と操作対象の対応表は既存資料を拡張して管理し、同じ詳細仕様を複製しない。

| ID | 縦切り | 完了条件 | 状態 |
|---|---|---|---|
| MIG-07 | 基準と移行台帳：仕様、要求、知見、テストスイート、GUI操作、設定・永続ファイル、外部依存、OS専用APIを現行実装へ対応付ける。既存MIG ID・資料を保持し、現在のベースラインを記録する。 | すべての現行仕様節・GUI操作・テストケースに移行先または理由付き対象外がある。Windowsでの基準テスト、主要データfixture、ライセンス・ネイティブ依存一覧を保存し、ユーザーデータを読まずに再現可能。 | 完了 |
| MIG-08 | Electron実行シェル：ロックファイル付きNode.jsパッケージ、Electron Main/Preload/Renderer、セキュリティ境界、ヘッドレスNodeテスト入口を追加する。 | ElectronアプリがWindowsで起動し、実行条件を記録する。context isolation・Renderer nodeIntegration無効・sandbox・CSP・IPC検証・外部遷移拒否をテストする。macOS/Linuxのbuild jobも構成する。 | 実装中。Windows可視smokeで実WindowとMain/Preload/Renderer操作を確認。2026-12-09に実配布Windows x64 bundleのGUI smoke 341検査が成功し、380操作要素を棚卸し、可視・有効29件すべてを操作した。Tab順の計測誤認、英語検索状態のboolean/string比較、検索欄viewportの形式比較をTDDで修正した。Electron 45.6.1のWindows x64 bundle起動・操作・永続化・終了と一時bundle cleanupを確認した。実Packagerが渡すroot-relative pathで`models/`除外が漏れ、4.2 GB超のGGUFをASARへ追加しようとして失敗した問題も回帰test付きで修正済み。`.github/workflows/node-platform-tests.yml`にNode 22のWindows/macOS/Linux matrixと配布GUI smokeを登録した。remote workflow結果、macOS/Linuxの実行結果、署名は未確認。sandbox無効化を使わない方針を維持する |
| MIG-09 | プロジェクト・セッション縦切り：既存データ形式を読み、一覧・選択・新規作成・名称変更と保存をApplication Port経由でElectron画面へつなぐ。 | 合成旧形式fixtureの読込と書込・不正データ拒否・安全なパス・原子的保存・既存データ非破壊をWindowsおよびNode unit testsで確認する。GUI操作から保存後の再読込まで完了する。 | 実装中。Project一覧・作成・Core workflow設定・名称変更、Session一覧・作成・選択をNode testsとWindows可視GUI smokeで確認。新規Session taskは`working_directory: "workspace"`を保存し、Project rename後も相対契約を保つ。PowerShell時代の絶対workspace pathは、旧位置を参照せずSession IDに対応する現在のworkspaceへNode Store/resolverで解決し、branch/snapshot復元では相対pathで保存する回帰testを追加した。`npm run migration:legacy-projects:plan`で明示rootのdry-runを行い、内容hash、衝突、symbolic link、不正名を報告する。plan SHA-256を明示確認した`migration:legacy-projects:apply`を追加し、衝突を上書きせず、sourceを保持したcopy-only移行、Project単位のhash検証、マーカーによる検証中Projectの非表示、失敗時の所有確認付き部分コピー削除を合成データで検証。`migration:legacy-projects:recover`は明示Project名・owner token、owner PID停止、link/special file不在を確認した未完了コピーだけを削除する。実CLIのWindows smokeでdry-run、stale plan拒否、apply/hash検証、中断marker回復を確認し、3 OS CI matrixで反復する。backupはsource保持で代替し、自動rollbackは未実装。実利用者rootへの移行、旧絶対workspace path一括移行は未実施。Session metadataとWindows可視GUI・配布exe smokeの確認は継続。|
| MIG-10 | 会話・結果・再開データ：会話履歴、応答候補、Reporter回答、branch、snapshot、checkpoint、tag/status/priorityを含むSession metadata、検索、import/exportを段階的に移す。 | 既存JSON fixtureのround-trip、ID/ancestry/state invariants、失敗時の復元、インポート元の本文/分岐保持と拒否条件を検証する。既存データへの変更はバックアップまたはdry-runで検査できる。 | 実装中。既存conversation契約の検証、依頼追加、親entry ID、再試行時の子孫切捨て、turn status更新をDomain/Storeへ移し、可視GUIから記録・再表示する経路をWindows smokeで確認。Reporter応答候補とsnapshot Manifestを結び、通常Workflowでbase/completed snapshotを保存する。base/completed/checkpointの保存・読込・復元、workspace/task/state/prompt metadataの復元を実Node filesystemで検証。分岐はDomainからSession Storeのstage/rename作成経路、snapshot時点のtask/state/workspace/prompt、親Session metadata、IPC/Preload/Renderer操作まで接続し、失敗時のstage cleanup・活動journal拒否・古い依頼snapshot復元をNode testsで確認した。可視Windows smokeで分岐操作と選択Session維持を確認。checkpoint管理はWindows可視sourceと配布`Ataraxia.exe`のsmokeで選択Sessionの作成・取消・10件会話entryの復元と描画読戻し・dialog再表示後の確認削除まで実操作した。orphan 0時のcleanup disabledに加え、合成orphan 1件の確認・取消・確定削除・容量0件の再読込・実blob消失までWindows可視source/package GUI smokeで確認。cleanup文のnull checkpoint参照とrefresh後に消える成功statusを回帰test付きで修正。最新改訂candidateのsnapshot capture、参照保存、Project rename後の読み戻しも可視確認した。会話6形式のclipboard出力とファイル保存をMain/Preload/Rendererへ接続し、可視Windows smokeで各clipboard形式とJSON保存内容を確認した。Ataraxia/SillyTavern/ChatGPT/Claude/ChatbotUI/LibreChat/Open WebUI JSON/JSONLのimportをDomain/Store/Application/IPC/Preload/Rendererへ接続し、ChatGPTの`current_node`親枝、Claudeのtext block/flat text、ChatbotUI v1のhistory/message変換、LibreChat parent graph/terminal lineage、Open WebUI currentId枝とsession metadata保存、複数会話dialogでの対象選択、entry ID再発行、staging公開をNode testsと過去の可視Windows smokeで確認した。ChatGPT ZIPはbounded extractionとJSON Adapterに加え、Windows可視Electron・実配布smokeで複数候補dialog、取消後のSession不変、選択候補だけの新Session作成・本文・metadata読戻しまで確認した。conversation import metadataはApplication viewで保持し、Open WebUIのtags/pinned/archivedはSession metadataへ分けて保存する。利用者向けnative picker、実利用者のZIP archive、native pickerによる実ファイル選択、利用者Sessionの実データ、macOS/Linuxは未完了。Windows可視GUI smokeでは合成Ataraxia/SillyTavern JSONLおよびLibreChat recursive JSONをProject import画面から保存し、本文・metadata・候補・active swipe・非選択branch除外をStoreから読戻し済み。Session status/priorityはNode Domain/Store/Application/IPC/Rendererへ移し`updated_at`を維持する。pinned/archived/unreadもDomain/Store/Application/IPC/Preload/Rendererへ接続し、Windows GUI smokeと配布exe smokeで保存・一覧操作を確認。グローバル「最近のセッション」一覧をDomain/Application/IPC/Preload/Rendererへ実装し、最新user query時刻、pinned/unread順位、未固定既読件数上限をNode testsで確認。2026-12-07のWindows可視Electron smokeで会話分岐・複数候補取込、最近一覧の描画・選択、Project rename後のSession読み戻しを確認。|
| MIG-11 | エージェントApplication：ロール契約・system prompt解決・Coreのrole列・順序実行・構造化出力再試行・Verifier/Reporter完了条件をJS側へ移す。 | 既存契約ケースで旧実装と入出力・状態遷移を比較し、Fake APIを使う全工程E2Eが同じ受け入れ条件、ロール結果、最終回答、保存形式を満たす。実モデル品質は合成ケースの証拠範囲だけ報告する。 | 実装中。Session task/state Store、モデル設定解決、prompt・Completion・Role・Workflow Composition、信頼済みIPC、依頼/失敗状態/Reporter結果保存、Chromiumの段階別要約表示、role完了前のtoken予算検査、token-balancedな再帰context compressor分割・再計数、段階間の蓄積結果要約と永続化を接続。Conversation Workflowは実行前base snapshot、Reporter保存後completed snapshotを作り、response candidateへmanifest名・revisionを関連付ける。Coreの決定的role hint分類とApplicationへのhint伝達、NodeベンチマークCLIを追加。旧PowerShellのCore意図回帰群から80件以上をNode testへ移し、移植から漏れていた選択値追従・一覧の欠落項目・添付計算規則・境界値一貫性、順序計画・波及評価・共有端末のsecurity判定を実装した。2026-12-09時点で既存86 benchmarkは全件一致。標本の一致は実モデル品質や一般的な成功率を保証しない。Windows sandbox内では一時blob公開のhardlinkがEPERMとなったが、sandbox外の同一Windows hostで`npm test`は1156/1156成功・失敗0・skip 0。可視Windows Fake Role smokeで依頼からReporter回答、改訂candidate追加、改訂snapshot参照の保存・rename後再読込まで確認。実モデルのcontext圧縮品質、実KoboldCpp応答・Verifier成果条件・モデル品質E2Eは未確認 |
| MIG-12 | Workspaceとコマンド安全：inventory/reference検索、パス・reparse/link検査、差分/hash、journal、適用・rollback、allowlistを移す。 | 不正パス・古いhash・不許可コマンドを副作用前に拒否し、失敗・中断後に既存データを復元できる。Windows/macOS/Linuxのpath境界fixtureで同じ契約を確認する。 | 一部実装。Session内の相対working_directory解決、リンク・予約名・traversal検査、上限付きWorkspace snapshot、SHA-256差分検査とjournal復旧を接続。global allowlistの検証・原子的保存UI、task別fingerprint承認UI、Executorの承認済みrule射影、bounded regex評価、`shell:false` Process Runnerを接続。`smoke:executor-process`でFake Roleの全工程、実FS差分、許可Process、失敗後Rollback、PDF/EPUB参照配送を確認。bounded text/PDF/EPUB readerとBM25に加え、選択profile限定のloopback Embedding、cosine順位・閾値、source/profile/settings/query署名付き64件結果cacheをNode Applicationへ接続。Node suite 672件成功、synthetic loopback Embedding smoke成功。可視Windows Electron runtimeとGUI smokeもsandbox無効化なしで成功。明示添付のNode/Electron操作は実装済みで、Node suiteとWindows可視smokeで確認した。Executor安全検査の拒否コード・理由を構造化Role retryへ戻し、承認前の変更を行わず受け入れ候補をcommit前にも再検証する。`npm test` 690件成功、`smoke:executor-process`成功。inventory検索、実利用者workspace・実モデルWorkflow、POSIX実プロセスグループ、macOS/Linux反復結果は未確認。共有Process Tree Adapterへ許可コマンド・KoboldCpp・MCP stdioの終了処理を集約し、Windowsでは合成親子プロセスsmokeでtaskkill `/T`後に両PIDの終了を確認した。電源断時fsync保証も未確認。MIG-12は未完了 |
| MIG-13 | ローカルモデル・KoboldCpp：API/profile/tokenizer/embedding、設定・preset・model inventory、download/hash検証、process/readiness/stop、model comparisonを移す。 | Fake API/process testsと明示的な実KoboldCpp E2Eが接続先制約・起動失敗・timeout・出力・終了code・ログを確認する。Windows/macOS/Linuxで利用できるKoboldCpp配布物の可否を個別に確認し、未対応OSを成功扱いしない。 | 一部実装。Model Settings Applicationでprofile CRUDと接続診断操作を実装。Node Adapterはloopbackの`/v1/models`、設定済みTokenizer endpoint、任意のEmbedding endpointをtimeout・応答byte上限付きで照合する。Electron `app.getGPUInfo('complete')`を使うAdapterへWMI照会を移し、GPU検出失敗時はno-CUDAへ決定的にfallbackする。KoboldCpp release asset選択・Node fetch/hash検証付きinstallをWindows x64、Linux x64、macOS ARM64向けに実装し、利用不能な組合せを拒否する。Process Applicationは設定済み引数、readiness timeout、stop、終了・失敗ログをPort経由で扱う。Windowsの合成Process tree smokeと配布Windows `Ataraxia.exe` GUI smoke、Node testsで移行経路を確認した。LM Studio SDK adapterはloaded model照合、Chat template適用、token count、timeout、client disposalまでNode化し、fake SDKで確認。共有parameter presetとSession固有snapshotはNode/Electronへ接続済み。実KoboldCpp・実モデル・Tokenizer/Embedding/LM Studioサービス、live release asset取得、model inventoryのOS別実測、macOS/Linuxでの配布・process smoke、remote CI実行は未確認 |
| MIG-14 | 主要GUI操作：設定、検索、テーマ、会話編集、composer、添付、生成中断・継続、履歴選択・branch、モデル・profile・preset、ダイアログをChromium UIへ置き換える。 | `GUI_OPERATION_VERIFICATION.md` の全操作を実コントロール・入力・最終DOM/UI Automation状態・Fake Port副作用へ対応付ける。共通Style、キーボード、コントラスト、focus、キャンセル、複数OS実画面を検証する。 | 実装中。Project/Session検索query、モデル設定profile CRUD・接続テスト・thinking・request parameters、表示設定4項目、設定グループ検索、複数行依頼の拡大編集をDomain/Application/IPC/Rendererへ接続。可視Windows smokeで検索、profile CRUD・Fake接続診断、削除dialog、theme選択・適用、会話branch、設定永続化を確認。回答のコードブロックコピー、Ctrl+N/K/L/カンマ、ComposerのCtrl+Enter/B/I/K、および6分類50項目の絵文字PickerをDomain・Rendererへ接続し、下書き保護、caret復帰、会話未送信を可視Windows smokeで確認。`npm test` 753件中752成功・0失敗・1 skip、Windows GUI smokeと実配布exe smokeで全項目成功（ASAR 1,046項目）。Sessionのpinned/archived/unread行操作、アーカイブ一覧、未読の既読化、検索・復元を信頼済みIPC経由で接続し、可視GUIと実配布exe smokeで保存後状態を確認。全操作棚卸し、未移行GUI機能、macOS/Linux実画面・CI反復は未確認。グローバル最近一覧の順位・件数上限はDomain/Application/IPC/Preload/Rendererに実装済み。Node testsとWindows可視GUI smokeでProject行の一意表示、最近一覧・選択、Project rename後の保存状態を確認。|
| MIG-15 | ユーザー作成・再利用機能：agent profiles、personal/project memories、prompt components/macros/history、quick requests、response refinement/follow-up、translation/narration、temporary chat、import/exportを移す。 | 各機能の保存境界、取消、文字数・形式上限、context除外条件をNode testsとRenderer操作テストで検証し、利用者に見える主要操作を証拠に残す。 | 実装中。Quick Requestのcatalog検証、型付き変数解析・展開、Open WebUI JSONの決定的IDと重複統合preview、project.jsonへの原子的保存、信頼済みIPC/Preload、project単位の管理欄、`/`からの選択、値入力取消・下書き挿入までNode/Electronへ接続。回答改訂はloopback限定Domain plan、最新候補のstale判定、編集可能previewとcancel/accept Application、atomic Store、信頼済みIPC/Preload、最新候補ボタン、編集・取消・保存UI、保存後snapshot接続まで実装。対象test 33件と全suite 246件が成功。可視Windows Electron smokeでは改訂のdialog取消・編集・保存、Reporter保持、snapshot参照のrename後読戻しまで成功した。証拠は（当時の実行証拠ファイルはローカル削除済み）。実local model通信・品質は未確認。SillyTavern Prompt Manager presetはDomain変換、component検証、同一preset再取込時の更新、project/session Store保存、role prompt組立をNodeへ移行し、file picker adapter、Main composition、信頼済みIPC/Preload、project/session取込操作、編集可能な確認dialogも接続した。Node suite 310件成功。可視Windows smokeで取消後未保存、編集後保存、project rename後読戻し、session対象previewを確認。証拠は（当時の実行証拠ファイルはローカル削除済み）。native file picker、実local model、macOS/Linuxは未確認。Msty取込は三カタログへの決定的Domain変換、安全な一階層filesystem reader、既存catalog統合・cancel/stale防止Application、三catalogのProject Store一括atomic保存、信頼済みIPC/Preload、編集可能な確認・取消UIまで接続。個人メモリの検証・検索・原子的専用Store・信頼済みIPC・共有JSON管理・検索結果からの出典付きComposer挿入もNode/Electronへ接続。全suite 325件が成功し、可視Windows Electron smokeで取消不変・編集保存・三catalog読戻し・個人メモリ検索/挿入/未送信・専用ファイル読戻し・rename後保持を確認。証拠は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)に記録。native folder pickerとmacOS/Linuxは未確認。agent profilesはNode Domain/Store/Application、snapshot優先順位、Role prompt注入、信頼済みIPC/Preload、カタログ・利用者/Project/Session選択UIまで接続。読み上げ・翻訳のDomain/Application/IPC/Preload/Renderer実装を追加しNode suite 358件成功。今回、一時チャット／サイドチャットを揮発Domain/Application、信頼済みIPC/Preload、Renderer modalまで接続しNode suite 371件成功。証拠は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)に記録した。可視GUI smokeはElectron起動前の終了コード2147483651で停止し、読み上げ・翻訳・一時チャットの画面操作は未確認。名前付きプロンプト履歴はDomain/Store/Application/IPC/Rendererを移行しProject／Session両scopeを可視Windows smokeで確認。共通prompt、作業プロフィール、role system prompt、prompt componentの実行時macroをDomain/Session Workflow/Role Applicationへ移しNode suite 387件成功。Fake Role GUI smokeはmacro展開の受入れ根拠に含めない。実ローカルモデルと複数OS実行は未確認 |
| MIG-16 | 外部・拡張連携：MCP stdio/HTTP/resources/prompts/OAuth、資格情報、OpenAPI、明示Web検索・ページ読取を移す。 | loopback許可と外部接続境界、OAuth state/PKCE/single-use、secret非ログ、stdio環境のcuration、toolごとの明示確認、無効URL拒否を契約テストと分離したloopback/process integrationで検証する。 | 一部実装。Node DomainでMCP server設定とstdio環境curation、ApplicationでHarness allowlist/regex、stdio process adapterでshellなし・環境curation・JSONL上限・process-tree終了を実装。Streamable HTTPはinitialize/version negotiation、ページング一覧、JSON/SSE応答、session再利用/DELETE終了、timeout・size limit・redirect拒否、loopback/HTTPS endpoint検証を実装。Electron Main/信頼済みIPC/Preload/Rendererにtools/listと個別確認付きtools/call、resources一覧・read、prompts一覧・schema検証付き取得、読み取り専用preview・明示挿入・キャンセルを接続。MCP Bearer tokenはElectron safeStorageとNode filesystemで暗号化し、server ID/canonical endpointへ束縛する。Linuxのbasic_text/unknown backendと暗号化不能時は拒否し、資格情報UIは保存・状態表示・削除を提供する。HTTP transportは資格情報をAuthorization headerへ限定し、設定・session context・IPC応答へ含めない。OAuth metadata discovery、PKCE/callback、loopback、safeStorage保存、期限前refresh/token rotation、Rendererからの認可開始・完了・取消と明示確認付き切断を接続。切断はrefresh/access双方をremote revokeし、両方成功した場合だけclient IDと暗号化recordを削除する。Windows可視GUI smokeで合成認可、保存、切断取消、両token失効、ローカル削除、切断後表示を確認。OpenAPIのDomain/Application/redirect拒否HTTP adapter/safeStorage資格情報vaultをNodeへ移し、信頼済みIPC/Preload/Rendererの設定・資格情報・操作画面まで接続。Node suite 538件成功（最新TAP証拠は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)）。Web検索・ページ読取はDomain/Application/HTTP、信頼済みIPC/Preload/Rendererまで接続し、Windows可視Electron smokeで合成結果・preview・明示挿入・未送信を確認した。`npm run smoke:web-research-loopback`で実Node HTTP listenerを使うloopback統合確認も成功。実SearXNG serviceとインターネット、macOS/Linuxは未確認。Windows可視Electron smokeで合成仕様の登録・取得、暗号化資格情報の保存・送信、応答表示、明示挿入と会話未送信、削除確認・取消・削除を確認（証拠と残範囲は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)）。実MCP Bearer server、実IDP、実OpenAPI endpoint、実SearXNG／インターネット通信、macOS/Linuxは未確認 |
| MIG-17 | メディア・システム連携：音声/画像添付、音声認識・caption、microphone、clipboard/file dialogs/system theme、通知・window制御、OS資格情報をPort別に移す。 | 各OS Adapterが同じ契約テストを通り、未対応機能は明示状態になる。権限拒否・キャンセル・上限超過・プロセス停止時に入力や秘密情報を保存・送信しない。 | 実装中。Node Domain/Applicationでworkspace内PNG/JPEG/WebP・WAV/MP3/FLACの10MiB/MIME/署名検査、loopback限定caption・音声認識を実装。信頼済みIPCからworkspace picker、編集可能な結果、明示挿入・破棄まで接続。Chromium microphoneはaudio-only permission、最大60秒のメモリ内16kHz mono PCM WAVとtrack/context解放を実装。Node suite 552件成功。実HTTP loopback smokeとWindows実画面GUI smokeで合成メディア、caption、音声ファイル、マイクUI、下書き挿入・未送信を確認。実native picker、実マイク、実KoboldCpp/vision model、macOS/Linuxは未確認。MIG-17の他のOS連携と全面受入れは継続中。 |
| MIG-18 | クロスプラットフォーム証拠と配布：Windows/macOS/Linuxのlockfile install、build、起動、データ保存、ローカルモデル接続、署名・notarization要否、依存ライセンス表示を検証する。 | 各対象OS上で少なくともアプリ起動、プロジェクト/会話の永続化、1件のFakeおよび対応可能なローカルモデルE2E、ログ回収を実行し、OS・配布物hash・条件・結果を保存する。Chromium/Electron/Nodeとnpm依存の通知を配布物へ含める。 | 着手。GitHub ActionsにNode 22のWindows/macOS/Linux matrixと全suite・全smoke・一時package GUI起動をpush/pull requestごとに登録した。利用者向けbundleは移行中Windows x64の`Ataraxia.exe`だけとし、`npm run package:desktop`はこのtarget以外を拒否する。CIのmacOS/Linux packageはGUID所有一時領域での検証後に削除し、配布しない。Windowsでは実配布bundleとGUI smokeを確認し、ASAR 1,032項目でモデル・利用者data・旧スクリプト・開発用指示・command shim除外、第三者通知と主要license収録を検査。継続CI remote結果、macOS/Linux実行結果、実local model、署名/notarization、全推移依存のnotice完全性は未確認。機能移行とOS別受け入れ完了後にほかのOS用起動bundleを提供する |
| MIG-19 | 旧実行基盤の撤去：受け入れ済み機能がElectron側へ揃った後にPowerShell runtime、WPF/XAML、C# GUI launcher、旧互換レーンと旧ビルド入口を整理する。 | 旧実装を呼ぶ製品経路がないことを静的参照検査で確認する。Node/Electronだけで全通常・統合テストとOS matrixが通り、要求成果物とユーザーデータの移行確認を完了してから撤去する。 | 未着手 |

2026-12-10、Node CLIはSession作成に加え、共有Agent Workflow Runtime経由のrun/step/resumeを実装した。`createNodeAgentRuntime`はNodeのfilesystem/path/process、Role prompt、Completion、Workspace実行Adapterを組み立て、Electron Mainと同じ`createAgentWorkflowRuntime`を注入する。実filesystemとFake Completionを用いるCLI統合テストで、開始・段階実行・再開時のRole順とtask/state永続化を確認する。CLIの会話履歴・復帰点操作など全機能同等性、実local model、macOS/Linuxは未確認。PowerShellテスト基盤と他の旧機能は引き続き残り、MIG-11とMIG-19は未完了。

同日、旧CLIのReporter単独継続をNode CLIへ接続した。`run <session-id> <request> --continue-reporter`はSession Workflowから既存のReporter継続判定へ渡り、最後の完了Reporterだけを再実行する。元の`task.goal`と先行Role結果は維持され、不適格な状態はWorkflow状態やRoleを変更する前に拒否される。TDDで追加した契約・Session Workflow・実filesystem CLI統合を含めNode全suite 1,321/1,321成功（失敗0、skip 0）。sandbox内では既知のhardlink制約で3件がEPERMとなったため、以前許可済みの一時hardlinkを使う同一suiteを実行し全件成功した。テストrunnerは生成evidence 1件を削除し、`tests-node/evidence/`を残さなかった。実local model、Windows配布bundleでのCLI、macOS/Linux、CLIの会話履歴・復帰点操作は未確認。

MIG-13は、上記のAPI/profile/preset実装に加えてKoboldCpp GPUビルド選択、公式リリース資産のOS/CPU選択、制限付きHTTP取得、stream SHA-256検証、一時ファイルの原子的配置、installation manifest保存、GGUFモデル選択の永続化、Node `spawn`による明示的な起動・停止をElectron経路へ追加した。ロード済みモデル名をloopback `/api/v1/model`で検査する。Domain/Application/IPC/UIは合成データを使ってWindows可視画面までテスト済みだが、実GitHub通信・実binary起動・実local model、macOS/Linuxは未確認。詳細と証拠は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)に記録した。MIG-13は未完了であり、PowerShell/WPF実行経路は引き続き残っている。

継続テスト基盤では、全Node suiteと`package.json`の全`smoke:*`をpush/pull requestごとにWindows/macOS/Linuxで実行し、LinuxのElectron画面経路はXvfbを使う。KoboldCpp process portは追加のloopback統合laneで合成子プロセスのreadiness・停止・listener閉鎖を確認する。Windows Node v22.15.0の単発結果は（当時の実行証拠ファイルはローカル削除済み）に保存した。GitHub Actionsのmatrix結果はまだ未取得のため、OS横断の継続確認は保留する。

2026-12-10 MIG-10/MIG-18追記：会話分岐マップのWindows source GUI操作は子Session選択、cancelとfocus復帰、明示的な親Session切替まで成功した。GUI smokeで発見した選択順とdialog close event raceを回帰修正した。snapshot名とprofile import review JSONの入力も実DOMイベントを通す。Node suite 1,278/1,278成功。現行Windows x64 package smokeは生成`Ataraxia.exe`のGUI起動・終了、348 checks、dialog 34/34、confirmation 7/7、ASAR 1,076 entries、third-party notices、モデル/開発ツール除外まで成功した。source GUI操作台帳は390/401、表示・有効29/29で、readonly preview 2、孤立blobなしの無効cleanup 1、detached動的要素8を含む11件の操作は記録されていない。Windows単発結果に限られ、macOS/Linuxとremote CI反復、未操作状態、MIG-07～MIG-19全体の受け入れは未完了。

### 機能保存・受け入れ規則

- 機能移行単位は利用者操作から永続化・外部依存・エラー表示までを含む。旧実装を単に薄いラッパーから起動する移植を完了扱いにしない。
- 既存の役割ID、schema、prompt、ローカライズ、workflows、safety limits、user-data structuresをsource-of-truthとして保ち、移植テストは固定fixtureと独立した挙動結果の照合を行う。
- `GUI_OPERATION_VERIFICATION.md` の操作棚卸し、`SPECIFICATION.md` の全機能節、テストsuite catalogを機械的に照合する。新Renderer操作の追加は同時に契約・テスト・証拠行を追加する。
- PowerShell版とElectron版が並存する間は、新機能追加を両方へ広げず、受け入れ済み縦切りだけをElectronで有効にする。既存アプリは移行スライスの検証に必要な間だけ保持する。
- 実プロセス・ネットワーク・表示GUIは明示的なintegration laneへ置く。単体suiteでElectronウィンドウ、KoboldCpp、loopback listener、OS資格情報を起動しない。
- ログ、E2E結果、依存ライセンス、OS別テスト結果は再監査可能な形で記録し、実施していないOS・機能を合格と報告しない。

### 主なリスクと対処

| リスク | 対処 |
|---|---|
| PowerShellとWPFに組み込まれた機能が単なるUI以外にも多数ある | 先に仕様・操作・suiteから機能台帳を作り、縦切りごとに所有モジュール・データ・副作用・証拠を対応付ける。 |
| RendererがNode権限を直接持つとローカルファイルやプロセス境界が崩れる | 最小Preload APIと厳格なIPC schema、sender検査、CSP、外部navigation制限を基盤段階の受け入れに含める。 |
| Windows向けCredential Manager、WPF dialog、WinMM、GPU probe、path/process semanticsの移植 | 共通PortとOS Adapterを分け、OS専用処理をDomain/Applicationへ持ち込まない。対象OSごとの受け入れを記録する。 |
| JSON/session/snapshot移植で既存利用者データを破損 | 合成fixtureを先行し、データmigrationはdry-run・hash・backup・atomic replaceで検証する。実ユーザーデータをテスト材料にしない。 |
| Electron/Chromium/npm依存の更新と通知要件、アプリ配布サイズ | exact lockfileと定期更新を使い、製品dependencyのlicense inventoryと配布物内noticeをCIで検査する。 |
| 単一Windows環境で他OSの完全な互換性を断言する | Windows/macOS/Linux別の実行結果を分け、実OS runnerの証拠がない対象は未確認として残す。 |

移行段階の進捗は本節の `MIG-07`～`MIG-19` を更新する。旧 `MIG-00`～`MIG-06` の意味と履歴は変更しない。

## 再設計のレビュー基準

- 新しい依存はどのPortを通り、どのComposition rootがAdapterを選ぶか。
- そのモジュールは何の振る舞いと不変条件を所有し、何を所有しないか。
- 変更が他の層へ波及しないことを、どの単体・契約テストで確かめるか。
- Fakeだけでなく、既定Adapterの契約も同じ意味を満たすか。
- 抽象化が複雑さを減らしているか。既存の抽象と重複していないか。
- 変更途中の状態、ロールバック、後方互換性をどう扱い、いつ中間コードを削除するか。

## 内部ロジック改善の実行順

以下は、既存のモジュール分割と並行実行を避け、各項目をテスト付きの独立スライスとして順に進める。完了時に状態と次の対象を更新する。

| ID | 改善 | 対象・境界 | 主な振る舞い確認 | 状態 |
|---|---|---|---|---|
| IMP-001 | 廃止 | 旧ロール出力契約を前提とするため適用しない | - | 廃止 |
| IMP-002 | タスク状態とワークスペース変更の競合防止 | `Invoke-Agent.ps1` がタスクディレクトリの `.ataraxia-run.lock` を排他オープンし、実行・再開・ロールバック全体を保護する | 同時更新を検出し、古い状態を上書きしない。失敗時に不完全な変更を残さない | 完了 |
| IMP-003 | 廃止 | 旧AgentCore / Workflow / Role構成に依存するため適用しない | - | 廃止 |
| IMP-004 | 廃止 | 旧タスク／Workflow設定を前提とするため適用しない | - | 廃止 |
| IMP-005 | 廃止 | 旧ロールベース文脈圧縮を前提とするため適用しない | - | 廃止 |
| IMP-006 | Workspace走査結果の再利用 | `Get-AgentWorkspaceContext` が一度の列挙結果をテキスト snapshot と media 抽出へ渡す | 既存の除外・サイズ・リンク安全条件を維持しつつ、同一コンテキスト構築で一度だけ列挙する | 完了 |

廃止されていない改善記録も、新しい要求がない限り作業計画として実施しない。`IMP-002` の排他ファイルは現行実装の事実を示すが、旧タスク概念を含む動作を今後維持する要求ではない。

2026-12-07、MIG-13のKoboldCppモデル設定画面に音声認識とEmbeddingの補助モデル選択を追加した。種類別拡張子、通常ファイル、共通モデル配置先を検証し、主モデルの配置先変更時は設定済み補助モデルが新しい配置先にもあることを確認する。Windows可視GUI smokeで合成モデル3種の選択と永続化を確認した。実モデルの読込・推論は行っていない。

2026-12-07、MIG-13のモデル比較をDomain/Application層へ移行開始。明示profile選択・loopback制約・並列応答の分離と現在の回答候補の前後再検証を実装した。比較結果保存用にactive選択を保つCandidate Storeと任意回答本文付きcompleted snapshotを追加した。Node suiteは610件成功。ただしMain/IPC/Renderer、snapshotとの実結合、候補選択復元、可視画面、実model通信は未接続・未確認であり、旧WPF経路を撤去できる段階ではない。

2026-12-07、MIG-13の候補選択復元をMain IPC/Preload/Rendererまで接続した。completed snapshotを持つ最新回答の選択UIと復元Applicationを追加。全Node suite 612件成功。Windows可視GUI smokeで候補切替後のsnapshot本文・active候補・Reporter回答保持を確認した（当時の実行証拠ファイルはローカル削除済み）。合成profileを比較して候補へ登録するUI/APIは未接続、実local modelとmacOS/Linuxの画面経路は未確認である。旧WPF経路が残り、MIG-13と全面移行は継続中。

2026-12-07、MIG-13のモデル比較で2〜4件のloopback profileを明示選択し、最新の検証済みReporter回答から一回だけChat Completionを実行するElectron UIと保存経路を追加した。比較profileごとに失敗を隔離し、正常終了した回答だけをcandidate化する。completed snapshotを候補IDと共に保存し、snapshot準備中の取消では候補を書き込まない。候補を追加しても元の選択を保ち、利用者の選択操作でcandidate固有snapshotへ切り替える。全Node suite 616件成功。Windows可視GUI smokeで2件の合成候補、取消無変更、永続化、候補状態の復元・切戻しまで確認した（当時の実行証拠ファイルはローカル削除済み）。実ローカルモデル通信、他OSの実画面、旧WPF経路の撤去は未確認であり、MIG-13と全面移行は継続中。


2026-12-07、MIG-14の旧WPF表示設定（文字サイズ、会話幅、動きを減らす、自動追従）をElectron設定UIへ移した。gui-theme Applicationを拡張し、範囲検証、直列化した永続化、信頼済みIPC、Preload、RendererのCSSと追従動作へ接続した。全Node suite 626件成功。Windows可視smokeはUI操作、設定値再読込、CSSの19.2px適用、reduce-motion反映を確認した（当時の実行証拠ファイルはローカル削除済み）。複数OS画面、OS設定連動、無効時のスクロール位置保持以外の履歴追従詳細は引き続き確認対象。


2026-12-07、旧WPFの複数行依頼拡大エディターをElectronへ移した。改行を含む下書きだけにボタンを出し、dialogへ初期値をコピーする。編集ごとに元Composerへ同期し、送信や保存は行わない。閉じるボタンとEscapeで現在下書きを保持し、起動ボタンへfocusを戻す。Node操作契約test 3件成功。Windows可視smokeで初期値・focus・label・テーマ色・Grid表示、ライブ同期、未送信、閉じた後の保持、Escape動作を確認（当時の実行証拠ファイルはローカル削除済み）。macOS/Linux画面は未確認。

MIG-15追記（2026-12-07）：文章補完の候補生成・取消しをNode Applicationと信頼済みIPCへ移し、loopback限定要求、下書きと応答の上限、編集可能候補dialogをWindows可視Electron smokeで確認した。詳細と証拠は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。実モデル・macOS/Linuxは未確認。

MIG-15追記（2026-12-07）：追加質問候補のDomain/Application/IPC/Preload/Renderer経路を実装し、最新完了turnとactive candidateをMainで読み直して照合する。loopback限定要求、候補形式検証、選択後の明示挿入と未送信を契約テストで確認した。`npm test`は737件中736成功・0失敗・1 skip。可視Windows GUI smokeと配布exe smokeは全項目成功（ASAR 1,043項目）。macOS/Linux実画面とCI反復は未確認。詳細は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。

MIG-12追記（2026-12-07）：workspace内テキストの日本語bigram、chunk化、BM25順位、source hash、結果byte budget、untrusted reference context整形をChromium互換のNode Domainへ移した後、安全なUTF-8/PDF/EPUB readerとworkflow Applicationから利用者向けRole入力への検索結果配送を接続した。参照ファイル・総byte・件数を制限し、symlink、binary/不正UTF-8、変化したsnapshotを除外する。PDF.js 6.5.438でテキスト層と1～512ページの出典を抽出し、4 MiB入力・設定済み抽出量上限を適用する。PDF.jsの任意Canvas依存は`.npmrc`で省き、OS別native binaryなしで合成PDF抽出を確認した。抽出失敗はファイル名や本文を含めず拡張子だけをMain診断ログへ記録する。全Node suite 659件成功、所有管理された合成PDF/EPUBからExecutor入力への検索抜粋・ページ/章出典配送、変更・rollback・cleanupをProcess smokeで確認した。Embedding、cacheはNode suiteおよびloopback smokeで確認し、明示添付はNode suiteおよびWindows可視Electron smokeで確認した。利用者workspaceとmacOS/Linux実画面は未確認でありMIG-12の完了を示さない。詳細は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。

2026-12-07、MIG-10のsnapshot整理を実装した。同一依頼位置のretry `base`を保存後、同Sessionの全Manifest契約と参照Blobの実体・hashを監査し、監査完了後に限り旧base Manifestと不要Blobを回収する。別stageや別依頼が参照するBlobは保持する。実Filesystemのsnapshotテストで並行base保存、completed candidate、checkpointの保持を確認した。空き容量検査と全体移行は継続中。

2026-12-07、MIG-10のsnapshot容量検査を実装した。Node filesystem Adapterは`statfs`からBigIntの空きbyte数を返し、Session Snapshot Storeは各新規Blob前にBlobサイズ＋16 MiBを確認する。不足はmanifest作成前に拒否し、診断数値を記録してGUI statusへlogs位置を返す。Windowsの実Electron/Chromium Runtime smokeを再確認した。容量競合後の実コピー失敗、macOS/Linux、全体移行は継続中。

2026-12-07、MIG-14の回答コードブロックコピーをNode/Electronへ移した。Domainは最大1 Mi文字の回答から完全な3 backtick fenceを出現順に抽出し、64 block・256 Ki文字上限と未完了fenceを検査する。信頼済みRendererだけがPreload/IPC経由でMain clipboardへ本文を渡す。Windows可視Electron GUI smokeで再描画後のSessionを選択し直し、回答内ボタンの実クリック、fence・言語タグ・周辺文章を含まないclipboard内容を確認した。通常Node suiteのdomain/bridge/IPC契約テストと可視GUI smokeを継続ゲートへ含めた。macOS/Linuxは未確認でMIG-14と全面移行は継続中。

2026-12-07、MIG-08のElectron package entryを`src/electron/bootstrap.js`へ移した。WindowsではMain moduleを読み込む前に`%LOCALAPPDATA%\Ataraxia\logs\ataraxia-startup.jsonl`を用意し、module評価失敗とプロセス異常を記録する。注入されたimport失敗をNode testで記録・終了確認し、Electron Runtime smokeと可視Windows GUI smokeを実行した。macOS/Linux起動ログの実OS確認、反復CI結果、配布packageは未確認であり、MIG-08と全面移行は継続中。

MIG-12補記（2026-12-07）：Node Workspace snapshotのrecursive inventoryを最大100,000 entryに制限し、超過時はhash・本文読込の前に拒否する。旧実装のinventory列挙はsnapshot/media/reference検索の内部処理で、独立した利用者向けinventory検索画面は仕様・GUI棚卸しにないと再確認した。OS matrixの反復結果は未確認。

2026-12-07、MIG-08/MIG-13/MIG-17のElectron app lifecycleを`app-lifecycle.js`へ分離した。ready後の開始、起動失敗ログ、終了前のKoboldCpp停止待ちと失敗ログ、Window資源解放、Windows/Linux終了・macOS activate再作成を5件のFake event契約テストで確認した。Node suiteは704件成功し、Windows配布版GUI smokeも再実行成功した。実KoboldCppをアプリ終了時に停止する統合確認、macOS/Linuxの実Window/終了動作、反復CI結果は未確認。

2026-12-10 MIG-08/MIG-14/MIG-18のWindows可視受け入れを再実行した。Codex process sandbox内のElectron起動`0x80000003`は同一hostのsandbox外でElectron 45.6.1起動が成功したため実行環境制約と切り分けた。source GUI smokeとWindows x64配布`Ataraxia.exe` smokeは各341/341検査、可視・有効29操作すべて成功。配布物のASAR 1,064項目、third-party notices、モデル・開発ツールの除外、所有一時bundle cleanupを確認した。macOS/Linux実画面、remote CI反復、実モデル品質は未確認。詳細な実行条件と証拠は[`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md)を参照。

2026-12-10 MIG-18の反復範囲を維持する回帰契約として、Node suiteから`package.json`の全`smoke:*`登録、Windows/macOS/Linux matrix、Linux Electron GUIのXvfb起動、14日Artifact保持を照合するtestを追加した。suiteは1,186/1,186成功。これはCI定義の静的検査であり、GitHub Actions上のremote lane実行結果が揃うまでMIG-18は未完了とする。

2026-12-10 MIG-11のCore role hint benchmark CLIを`npm run benchmark:core`から利用可能にし、Node testでJSON reportと終了code契約を固定した。PowerShellとNodeの現行合成benchmark集計は86/86で一致する。Node suiteは追加testを含め1,188/1,188成功した。remote CIの反復結果と実モデル品質評価は未確認。

2026-12-10 MIG-13/MIG-18補記：継続CIの`smoke:koboldcpp-process`で合成KoboldCpp parentからNode descendantを起動し、readiness確認後の停止処理でdirect child、descendant、HTTP listenerがすべて閉じることを検査する。Windows Node 22.15.0で一回成功し、PID終了とevidence cleanupを確認。既存のcross-platform matrixにも同じlaneを含むが、macOS/Linux remote実行結果は未取得である。KoboldCpp実バイナリとPOSIX process groupの実OS動作は受け入れ済みとして扱わず、MIG-13/MIG-18/全面移行は継続中。

2026-12-10 MIG-11追加：Workflow Execution Applicationは`maxSteps`で段階境界に停止し、非完了stateを保存して返す。`resume:true`は保存されたtask/stateから継続し、完了済みRoleを再実行しない。詳細と未接続のCLI入口は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)に記録する。
MIG-11追記（2026-12-10）：PowerShell知識ノートの保存済みカタログ検索をNode Domain/Applicationへ縦切り移行し、共有Workspace Executionから作業ロールへ不信参考情報として注入する。Electron MainとNode CLI双方で同じApplicationを組み立て、根拠snapshotをSession metadataへ保存する。詳細・範囲・未確認事項は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。編集/import画面、可視GUI、実モデル、他OSを含むMIG-11/MIG-19の完了は示さない。

MIG-11追記（2026-12-10）：Project UIに知識メモ編集とOpen WebUI Markdown／text取込を追加し、候補確認・編集・取消・明示保存・再読込をWindows可視Electron smokeで検証した。Node全suite 1,346/1,346成功。PDF／ZIP／Lorebook import、他OS GUI、実モデル、remote CIは未確認であり、MIG-11とMIG-19は継続中。詳細は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。

MIG-11追記（2026-12-10）：Open WebUI Knowledge Base ZIPをProject画面の知識メモreview/save経路へ接続した。ZIPは展開せずNode Domainで検証し、Windows Main file pickerからopaque bytesで渡す。Node全suite 1,351/1,351成功、Windows可視Electron GUI smoke exit 0。smokeでZIP chooserの実クリックはしていない。Lorebook／World Info、PDF note import、macOS/Linux GUIとremote CI反復は未確認であり、MIG-11/MIG-19と全面移行は継続中。証拠範囲は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)に記録する。

MIG-11追記（2026-12-10）：独立したSillyTavern World Info JSONを既存知識メモのreview/save経路へ接続した。最大4 MiB単一UTF-8 JSON、最大128 entry、activation/boolean/scan depth/regex mappingをNode Domainで検証し、Windows可視Electron smokeから合成候補の確認・編集・保存・再読込まで通した。Node全suite 1,356/1,356成功。native file dialog実選択、Character Card PNG内Lorebook、macOS/Linux実画面、remote CI反復は未確認。移行記録は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。MIG-11/MIG-19と全面移行は継続中。


MIG-11追記（2026-12-10）：Open WebUI Knowledge Base PDF noteを知識メモのreview/save経路へ移行した。PDF.jsによる抽出をPort経由で使い、入力4 MiB・最大512ページ・出力16 KiBの境界、ページ根拠の表示、候補の編集・保存・再読込をNode testsとWindows可視Electron smokeで確認した。Node全suite 1,360/1,360成功（失敗0、skip 0）。native picker/実PDF、OCR、macOS/Linux GUI、remote CI反復は未確認。MIG-11/MIG-19と全面移行は継続中。詳細は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)を参照。


MIG-11追記（2026-12-10）：既存PowerShell Character Book変換をNode知識メモのreview/save経路へ移行した。既存PNG Domain parserの`chara`/`ccv3` CRC検証を再利用し、Lorebookのactivation/regex/選択条件/属性を保存形式へ変換する。Windows可視Electron smokeで合成PNGの画面確認・編集・保存・再読込に成功。Node全suiteは1,365/1,365成功（失敗0、skip 0）。native picker/実データ、macOS/Linux GUI、remote CI反復は未確認。MIG-11/MIG-19および全面移行は継続中。

MIG-11追記（2026-12-10）：Character Card JSON v1/v2/v3内の`character_book`もPNGと同じLorebook変換・明示review/save経路へ接続した。追加前にDomain/Applicationテストが失敗することを確認し、修正後の該当20件とNode全suite 1,367/1,367（失敗0、skip 0）が成功。Windows可視Electron smokeは継続成功（操作可能な可視要素29/29、未検証0）だが、今回はPNG経路を画面操作し、JSON埋込Lorebookの画面操作は未確認。実ファイルpicker、macOS/Linux GUI、remote CI反復は未確認。全面移行は継続中。

MIG-14追記（2026-12-10）：旧WPF Request Queueのセッション別FIFO、最大件数、本文上限、workspace相対添付pathとSHA-256、編集・削除、完了後dispatch条件をNode Domain/Applicationへ抽出した。契約test 8件が成功。Electron RendererのComposer/Queue UIおよびWorkflow完了後dispatchはまだ未接続で、現行Electron UIのロック動作が続く。移行追跡資料に次の縦切りとして残し、完了扱いにはしない。

MIG-14追記（2026-12-10）：Request QueueをElectron Composer UIとWorkflow完了処理へ接続し、実行中依頼と同一Sessionの順番待ち追加、編集保存・取消、削除、成功後dispatch条件を実装した。Windows可視GUI smokeは同じSessionを選択した状態で合成Workflowを実行し、Queue操作と別Sessionの下書き保持を確認する。実行中Queue編集がSession IDではなく項目IDを渡していた不具合は、操作経路smokeで検出し、識別子を分離して回帰testを追加した。全Node suiteと最終GUI smokeの結果・未確認範囲は移行追跡台帳を参照する。macOS/Linux GUIとCI反復は未確認であり、全面移行は継続中。

MIG-14追記（2026-12-10）：旧WPFのSession内関連会話意味検索をElectronへ移し、保存済みuser query/Reporter最終回答だけを対象にローカルembedding検索する。検索上限・類似度・読み取り専用契約を維持し、結果を会話・依頼・agent contextへ追加しない。Domain/Application/IPC/GUI契約と全Node suite 1,400件が成功。Windows可視source GUI smokeで実button click、検索結果、会話/Composer不変、現行未確認0、表示有効29/29を確認した。配布Windows x64 `Ataraxia.exe` smokeもexit 0、365 checks、dialog 37/37、確認dialog 7/7、診断bundleとWorkflow diagnosis、第三者notice、モデルと開発tools除外を確認した。macOS/Linux画面、実埋め込みモデルとremote CIは未確認。詳細は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)、知見は[KNW-077](ENGINEERING_KNOWLEDGE.md)を参照する。

MIG-14追記（2026-12-10）：旧WPFセッション要約をNode/Electronへ移した。summary Domain、分離した`summary.json`保存、信頼済みIPC/Preload、Session action/dialogを接続し、候補確認後の明示保存、取消、直前版復元をWindows可視GUIおよび配布smokeの必須gateに含めた。全Node suite 1,416/1,416、Windows source GUI smokeとx64配布exe smokeが成功。実モデル品質、macOS/Linux GUI、remote CI反復は未確認であり、MIG-14と全面移行は継続中。詳細と未確認範囲は[NODEJS_MIGRATION_TRACEABILITY.md](NODEJS_MIGRATION_TRACEABILITY.md)、知見は[KNW-078](ENGINEERING_KNOWLEDGE.md)を参照する。
