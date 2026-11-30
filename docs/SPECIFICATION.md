# Ataraxia 技術仕様書


## 目的

Ataraxia は PowerShell と KoboldCpp を用いてローカルで動作するソフトウェアである。本書は、[`REQUIREMENTS.md`](REQUIREMENTS.md) の製品成果と受け入れ条件を、現在のロール責務、データ項目、スキーマ、ワークフロー、GUI表示、設定、外部接続、安全境界、開発上の振る舞いとして具体化する。ここで定める実装・機能の詳細は要求を置き換えず、要求に新しい成果や制約を追加しない。廃止した旧タスク保存モデルや旧結果報告形式は製品動作の前提としない。

ユーザーが管理する製品成果・制約の宣言的な要求は [`REQUIREMENTS.md`](REQUIREMENTS.md) に記録する。要求の追加・変更・廃止はユーザーの明示指示による。


## 目次

- [目的](#目的)
- [用語定義](#用語定義)
- [入力、ワークフロー、ロール結果](#入力ワークフローロール結果)
  - [組込みロールの機能](#組込みロールの機能)
- [起動方法](#起動方法)
- [設計原則と段階的再設計](#設計原則と段階的再設計)
- [作業対象の変更とコマンド](#作業対象の変更とコマンド)
- [設定と依存関係](#設定と依存関係)
  - [JSON構造カタログ](#json構造カタログ)
  - [利用者データ JSON の修復](#利用者データ-json-の修復)
  - [GUI の抽象化とテスト](#gui-の抽象化とテスト)
  - [KoboldCpp の取得と起動手順](#koboldcpp-の取得と起動手順)
- [開発要件](#開発要件)
  - [単体テスト設計方法論](#単体テスト設計方法論)


## 用語定義

| 用語 | 定義 | 対応する識別子・表示 |
|---|---|---|
| ユーザークエリ | ユーザーが今回送信した入力。Coreへの構造化プロンプトに含める。 | `user_query` |
| 会話履歴 | それ以前のユーザーとエージェントのメッセージ列。新しいモデル要求のChat API `messages` に含める。 | `messages[]` |
| 構造化プロンプト | ユーザークエリと、ロールが今回の処理に必要とする構造化データをまとめた入力。作業対象や前段ロールの結果を含められる。 | ロール入力スキーマ、Chat API `messages[]` |
| Core | ユーザークエリに応じた構造化ワークフローを生成するロール。Core自身の実行結果もGUIに表示する。 | `core` |
| ワークフロー | Coreが設計した作業ロールを配列順に実行する定義。スクリプトは登録時に報告者を1段階だけ末尾へ追加する。 | Core回答の `workflow.roles[]`、`role`、`display_name` |
| ロール | ワークフローまたはCoreの実行により呼び出され、共通結果とロール固有の構造化出力を返す処理単位。 | `role`、入出力スキーマ、`result` |
| ロール結果 | ロールの表示名と折りたたみ可能な本文からなるGUI項目。呼出開始時に追加し、実行中の本文は空、完了後は出力スキーマ共通の `role_text` を表示する。報告者の本文には最終回答も続けて表示する。項目は実行順に縦方向へ並ぶ。 | `display_name`、`role_text`、報告者の `response_text` |
| 報告者 | ワークフローの最終ロール。通常のロール結果を出すことに加え、最終回答用テキストを生成する。 | `reporter`、`response_text` |
| 最終回答 | 報告者出力の `response_text` を用い、ロール結果とは別の選択可能な単純テキストとしてGUIに表示する。 | `response_text` |

### GUIコントロールの配置

GUIコントロールの位置関係は、`Grid` の行・列、`DockPanel`、`StackPanel` などの領域分割と、水平・垂直の位置揃え規則で定義する。`Canvas.Left` などの個別座標や、他コントロールとの座標差を加減算して配置を決めない。固定寸法はコントロール自体の大きさや最小サイズを定める場合に限り、位置の代用にしない。配置テストは座標の差分ではなく、所属する領域、行・列、位置揃え規則を確認する。

Coreのロール結果表示名はCoreのロール定義から得る。Core以外の各ロール表示名はワークフローに保持する。全ロールの出力スキーマは共通で `result:string` とGUI用の空でない `role_text:string` を必須とする。`role_text` が欠落、空文字、空白だけ、または文字列以外の場合、スキーマ不一致として `json_retry_limit` の回数まで検証内容を添えてモデルへ再生成を依頼する。上限までに有効な応答を得られない場合はロールを失敗させ、無効な結果を状態へ確定したり後続ロールへ渡したりしない。報告者出力スキーマはこれらに加えて `response_text:string` を必須とする。通常のロール結果表示には構造化出力全体や未パースのモデル応答を使わない。JSON解析・スキーマ検証の再試行を使い切った場合に限り、最後に返されたモデル応答をエラー表示へ含め、GUIのステータス欄で全文をコピーできるようにする。診断ログにはこの応答本文を記録しない。

## 入力、ワークフロー、ロール結果

以下は [`REQUIREMENTS.md`](REQUIREMENTS.md) の `REQ-012` と `REQ-013` に基づく現在の会話実行と表示の仕様である。

ユーザークエリを受け付けると、Coreを呼び出す。各ロールへのChat API要求には過去の会話履歴を `messages` として渡し、今回のユーザークエリおよび必要な作業情報は構造化プロンプトとして渡す。今回のユーザークエリは会話履歴メッセージへ重複して加えない。Coreは報告者を含まない作業ロールの順序付き段階を構造化出力し、スクリプトは出力スキーマで検証・パースした後、報告者段階を1つ末尾に追加してワークフローを登録する。Core自身のロール結果も同じ実行一覧に表示する。

Coreは依頼の達成条件に必要な最小の十分な作業ロールを選ぶ。直接の知識質問、手順説明、資料要約・翻訳・分析など情報回答が目的の依頼は、候補にある場合 `researcher` を1件選ぶ。計画のみ、レビューのみ、セキュリティ監査のみ、検証のみの依頼は、それぞれ候補にある `planner`、`reviewer`、`security_reviewer`、`verifier` を1件選ぶ。How-to質問は操作実行依頼と区別する。単純なファイル・コード変更は利用可能な `executor` のみを選ぶ。明確な単独・複合意図について、スクリプトは期待ロール列から生成スキーマの件数と `role` の許可値を制約し、生成後にも配列順を意味検証する。Core応答が既知意図の列と異なる場合は、該当する作業ロール定義の表示名を用いて期待列へ正規化してから、通常の出力スキーマ・ワークフロー検証を行う。計画・実装・レビュー・セキュリティ監査・検証を組み合わせるときは明示された段階だけを必要な順に配置する。その他の依頼では設定上限の範囲で利用可能な役割と依存順をCoreが設計し、ローカル検証する。

### 組込みロールの機能

以下は `configs/role-contracts.json` に定義される組込みロールの機能である。各ロールの責務の詳細は対応する `data/default-user/sysprompt/<system_prompt>.json` に置く。すべてのロール出力は共通の `result` と `role_text` を持ち、表の「固有出力」はロール固有スキーマで必須となる項目を示す。

| ロールID | 実行区分 | 機能 | 固有出力 |
|---|---|---|---|
| `core` | 各ユーザークエリで実行 | 目標、制約、作業対象、既存結果と候補ロールから、今回の作業ロールと実行順を設計する。タスク作業そのものは行わない。 | `workflow.roles` |
| `planner` | Coreが選択する作業ロール | 目標、制約、根拠、前段結果を実行可能な行動と測定可能な完了条件へ整理する。ロール選択や順序設計は行わない。 | `plan`、`actions`、`success_criteria` |
| `researcher` | Coreが選択する作業ロール | ユーザークエリを信頼できる一般知識、タスクデータ、必要に応じた追跡可能なワークスペース根拠で調べ、事実質問に回答する。 | `findings`、`workspace_sources`、`open_questions` |
| `executor` | Coreが選択する作業ロール | 承認済みの作業を、検証済みファイル差分と許可リスト内コマンドで実装する。生成スキーマは現在の作業対象のファイルハッシュと空ファイルの基準ハッシュを制約し、許可コマンドIDの一覧に従ってコマンド出力を制限する。 | `file_changes`、`commands`、`status` |
| `reviewer` | Coreが選択する作業ロール | 変更ファイルとコマンド結果を完了条件に照らして点検し、承認状態と必要な修正を示す。 | `approved`、`findings`、`next_actions` |
| `improver` | Coreが選択する作業ロール | レビューで示された問題を修正し、次の実行サイクルに必要な計画を示す。 | `changes`、`next_plan` |
| `verifier` | Coreが選択する作業ロール | 明示された条件と利用可能な根拠に基づいて、要求された成果を独立に検証する。 | `verified`、`findings`、`evidence` |
| `security_reviewer` | Coreが選択する作業ロール | パス逸脱、秘密情報、危険なコマンド、信頼できない入力、意図しない情報露出など具体的な安全リスクを評価する。 | `risk_level`、`findings`、`required_actions` |
| `impact_reviewer` | Coreが選択する作業ロール | 実装前に互換性、データ、依存関係、利用者に見える影響を評価し、釣り合いの取れた対策を提案する。 | `impact_level`、`affected_areas`、`findings`、`mitigations`、`reversible` |
| `reporter` | スクリプトが末尾へ自動追加 | 完了した作業結果を利用者向けに要約し、最終回答を作る。確認済みの具体的な値や成果物の内容を含め、完了したという説明だけで回答を済ませない。展開したロール結果に要約と最終回答を表示し、最終回答は独立した選択可能なテキストとしても示す。Coreの選択候補ではない。 | `response_text` |
| `router` | ワークフロー制御専用 | 現在の根拠と完了条件から、許可された次に実行する段階、完了、ユーザー待ち、Core再計画のいずれへ進むか選ぶ。作業ロールではない。 | `next_stage`、`rationale` |
| `context_compressor` | コンテキスト管理専用 | 判断、制約、根拠、未完了項目、最新段階の結果を保って蓄積コンテキストを圧縮する。作業ロールではない。 | `compressed_context`、`retained_facts`、`open_items` |
| `session_namer` | セッション管理専用 | 新規セッションの最初のユーザープロンプトから、設定言語の短いタイトルを作る。作業ロールではない。 | `title` |

Coreの `available_roles` はタスクのロール定義から作業ロールだけを渡す。組込みロールの表は既定セットであり、追加ロールはタスクのロール定義、対応プロンプト、入出力スキーマが用意されるとCoreの候補に含まれる。`core`、`router`、`context_compressor`、`session_namer` はシステム管理ロールとして、`reporter` は自動追加ロールとして候補から除く。ロールIDは役割の選択に用い、段階順序はCoreの `workflow.roles` 配列順で決める。

Core回答は必ずトップレベルの `workflow` オブジェクトと1件以上の `roles` を含む。単純または短い依頼でも省略・空配列にせず、専門ロールが不要に見える場合は最適な作業ロールを1つ選ぶ。`workflow.roles` は `workflow-settings.json` の `max_workflow_roles` 設定値以下の作業ロールとGUI表示名を配列順に含む。各要素は `role` と `display_name` のみで構成し、段階ID、遷移、結果キーなど冗長なフィールドを含めない。`role` は `available_roles` にあるIDと完全一致し、各カタログ項目は `id`、対応する `system_prompt` ファイル、`purpose` を対応付ける。`available_roles` は作業ロールだけを含み、システム管理ロールと報告者はCoreの選択候補から除外する。反復したロール選択を許可する。`display_name` は任意の文字列とし、長さ、文字種、空白などによる追加制約や正規化を行わず、作業内容と文脈に応じてCoreが設定する。報告者ロールをCore回答に含めてはならず、登録処理はロールを検証した後、報告者を1段階だけ末尾に追加する。追加段階の表示名は報告者のロール定義から取得する。内部段階IDはスクリプトが要求番号と配列位置から生成し、ロールIDやCore回答内の段階IDには依存しない。JSON・出力スキーマ・ワークフロー検証に失敗したCore出力は登録せず、`json_retry_limit` の回数まで検証内容を添えて再生成する。上限までに有効な出力を得られない場合は実行を失敗させ、無効なワークフローを保存・実行しない。配列の順序を唯一の実行順序とし、開始段階や段階ごとの次段階を別フィールドで重複指定しない。各ロールの構造化プロンプトにはユーザークエリと、そのロールに必要な作業対象・前段ロール結果などの構造化データを含める。過去の会話履歴はChat APIの `messages` に含める。

作業対象のファイル作成・変更・削除が依頼され、タスクのロール定義に `executor` がある場合、Coreは `executor` を含むワークフローを設計する。明示されたレビュー、セキュリティ監査、検証は `executor` の後に置き、検証依頼に `verifier` を使う場合は同じ目的を重ねる未依頼の `reviewer` を追加しない。生成スキーマの `executor.file_changes[].base_hash` は空ファイルの基準ハッシュと現在の作業対象で観測したハッシュに制約する。許可コマンドがない場合は `commands` を空配列に制限し、ある場合はIDを現在の許可一覧に限定する。ファイル差分操作も操作別の有効な件数・行数に制約し、ローカル検証を通過した差分だけを適用する。これらの生成時制約は共有ロール契約を変更せず、実行ごとの作業対象とコマンド設定から作成する。報告者は作業の完了説明だけでなく、先行ロールが確認した回答値や成果物の内容を最終回答に含め、成果物自体の形式制約を最終回答へ誤適用せず、`user_output_language` で回答する。

ロール呼出しを開始した時点で、スクリプトは空の応答を持つロール結果を状態へ保存し、実行ログを通じてGUIを更新する。GUIは表示名付きの折りたたみ項目として追加し、実行中の本文を空に保つ。応答をパース・検証した後、スクリプトは同じ結果項目を確定し、共通フィールド `role_text` を本文へ反映する。各ロールは共通フィールド `result` に主要な結果を返す。ロール結果は呼出順に上から下へ追加する。

報告者はワークフローの最終ロールとして実行され、他のロールと同じロール結果を表示する。報告者のロール結果を開くと、`role_text` の後に空行を挟んで `response_text` を表示する。さらに、同じ `response_text` を独立した最終回答として通常の選択可能なテキストでも表示する。最終回答表示には折りたたみコントロールやロール結果の見出しを付けない。

報告者の `response_text` は、今回のユーザークエリに直接答える。前段ロール結果を根拠として使うが、結果が工程の説明だけの場合は工程要約を回答の代わりにせず、簡単な質問には利用可能な知識と推論で答える。作業依頼では具体的な成果と確認状況を示す。根拠不足で完全に答えられない場合は、その制約と未解決点を明示し、未確認の成果を主張しない。

## 起動方法

| 構成要素 | 役割 |
| --- | --- |
| `Ataraxia.exe` | Windows GUI 用の薄い起動ラッパー。PowerShell を検出して引数を `scripts/Start-AtaraxiaGui.ps1` に渡す。PowerShell やランタイムは同梱しない。 |
| `launcher/AtaraxiaLauncher.cs` | 起動ラッパーのソースコード。Windows 標準の .NET Framework のみを使う。 |
| `tools/Build-Ataraxia.ps1` | Windows 標準の .NET Framework C# コンパイラーで、複数サイズのアイコンを埋め込んだ `Ataraxia.exe` を再生成する。 |
| `scripts/AgentHarness.ps1` | 指定された作業対象の読み込み、差分の検証、許可リストにあるコマンドの実行 |
| `scripts/WorkspaceDiff.ps1` | 行単位の構造化差分とハッシュの作成・検証 |
| `scripts/Start-AtaraxiaGui.ps1` | Windows GUI の起動と画面操作 |
| `scripts/Get-AtaraxiaWorkflowDiagnosis.ps1` | 最新のGUI実行に対応するワークフロー診断ログを要約 |
| `scripts/KoboldCppApi.ps1` | ローカルの KoboldCpp API との通信 |
| `scripts/KoboldCppSettings.ps1` | KoboldCpp 共通設定の読み込みと起動引数の作成 |
| `scripts/Initialize-KoboldCpp.ps1` | 任意の KoboldCpp 取得・初期化処理 |

共通スクリプトは `scripts/`、共有設定は `configs/`、表示言語の定義は `locales/` に置く。利用者データはソース管理から除外する。

`Ataraxia.exe` は配置場所を基準に GUI スクリプトを呼び出す。PowerShell 7 を優先し、見つからない場合は PATH または PATH の既定位置から Windows PowerShell を使う。Windows PowerShell 5.1 でも日本語を正しく解釈できるよう、実行される PowerShell スクリプトは UTF-8 BOM 付きで保存する。起動時のスプラッシュには `assets/splash/ataraxia-project-cover.png` を中央に表示し、最低 1.1 秒でメイン画面へ切り替える。`-NoSplash` を指定すると省略する。起動引数は GUI スクリプトへそのまま転送するため、`-ConfigPath` も指定できる。WPFウィンドウとタスクバーのアイコンは `assets/branding/ataraxia-app-icon.png` を直接読み込み、実行ファイルには同画像から生成したICOを埋め込む。エラー時にダイアログは表示せず、例外、呼出位置、スタックトレースをUTF-8ログへ保存する。GUI稼働中はステータス欄にログの場所を表示する。起動異常終了時のログには選択したPowerShellのパス、終了コード、標準出力、標準エラーを含める。ログは `%LOCALAPPDATA%\Ataraxia\logs` に作成し、書込できない場合は `%TEMP%\Ataraxia\logs` を使う。ラッパーは GUI スクリプトや PowerShell ランタイムを埋め込まず、追加のライブラリ依存を導入しない。ソース変更後は `tools/Build-Ataraxia.ps1` で実行ファイルを再生成する。

GUIからエージェント実行が失敗した場合、構造化診断ログ `gui-workflow-debug.jsonl` は会話本文を記録せず、実行イベントと例外位置を保持する。`scripts/Get-AtaraxiaWorkflowDiagnosis.ps1` は既定のログを読み、最新のGUI要求に対応する実行だけを選んで、開始・完了ロールと失敗箇所を要約する。別ログを調べる場合は `-Path`、機械処理向けJSONを得る場合は `-AsJson` を指定する。この診断はログの読み取りのみを行う。

画面下部右側のステータス欄は、操作ボタンと進捗表示を除いた利用可能な横幅まで伸長し、そのレイアウト幅を表示領域として使う。テキストは右端に揃え、幅を超えた場合は左側を見切れさせて末尾を表示する。ステータス欄の右隣には欄と同じ高さ・幅の正方形コピーアイコンを置く。クリック時は画面で見えている部分だけでなく、ステータス欄のテキスト全体をクリップボードへコピーする。処理内で捕捉した例外は例外内容・呼び出し位置・スタックトレースを含めてログへ記録し、同じ診断情報とログ保存先をステータス欄へ表示する。未処理例外によってウィンドウが終了する場合も終了前に例外情報をログへ記録する。例外ダイアログは表示せず、捕捉した例外情報はコピーアイコンから取得できる。

GUIインスタンスは、設定ファイルの絶対パスを大文字小文字を区別しないWindowsパスとして正規化した値ごとに、Windowsの対話セッション内で一つだけ許可する。同じ設定ファイルで再度起動したプロセスは新しい画面を作らず、既存インスタンスへ起動通知を送り、正常終了する。既存画面は最小化されていれば復元し、前面化を要求する。起動通知は既存画面の初期化中も失われない名前付き自動リセットイベントで受け渡し、GUIのディスパッチャー周期処理で消費する。異なる設定ファイルは別インスタンスとして起動できる。二回目の起動で渡された設定や起動オプションは既存インスタンスに適用しない。Mutexと通知イベントはGUIプロセスの寿命に合わせて保持・解放し、異常終了時はOSによるハンドル解放後に再起動を許可する。

## 設計原則と段階的再設計

Ataraxia の内部設計は、変更理由ごとの**高凝集**と、層・機能間の**疎結合**を目指す。責務を小さく明示的なモジュールへ分け、外部サービスやUI基盤の変更が他の機能へ波及しないようにする。抽象化は、外部I/O、環境差、複数の利用者が共有する契約など、変更可能性が実在する境界に設ける。将来の変更可能性だけを理由に汎用フレームワークや重複したラッパーを増やさない。


### 目標とする依存方向

| 層 | 責務 | 依存してよい対象 |
|---|---|---|
| Presentation | CLI引数、WPF表示、入力イベント、表示言語への変換 | Application のユースケースと表示用モデル |
| Application | GUI操作などのユースケースを調整 | Ports。具体的なアダプターは受け取って使う |
| Domain | ワークフロー、検証、遷移、差分計算などの規則 | Domain 内の値・契約のみ。OS、UI、ネットワーク、ファイルへの依存を持たない |
| Ports | LLM、時刻、ID、永続化、プロセス、設定などの入出力契約 | 共通データ型とDomainの型 |
| Adapters | KoboldCpp、ファイル、OSプロセス、WPF、ローカライズなどの具体的な接続 | 対応するPortと外部基盤 |
| Composition root | 起動時に設定を読み、PortsへAdapterを割り当て、Applicationを開始 | 全層。CLIとGUIの各エントリポイントに置く |

依存性逆転の原則に従い、内側の規則を外側の実装から独立させる。Application は具体的なストレージやHTTPクライアントを生成せず、Port越しに呼び出す。AdapterはPortの契約を満たす。PowerShellでは初期段階として、呼び出し単位に渡す依存オブジェクトとスクリプトブロックをPortとして利用できる。プロセス全体の可変グローバル状態や、テスト時だけの振る舞い分岐を導入しない。

現行GUIでは、Project/Session操作と表示モデルを `scripts/GuiApplication.ps1` に置き、WindowとSplashのXAMLを `scripts/presentation/` に分離している。WPFスクリプトはAdapterを組み立て、返却モデルを描画して入力イベントをつなぐ。Window構造とProject/Session Use CaseはWPFを起動しないヘッドレステストで検証する。イベント結線と長寿命の画面状態は段階的な移行対象であり、詳細を [アーキテクチャ再設計資料](ARCHITECTURE_REDESIGN.md) に記録する。

```mermaid
flowchart LR
    UI[GUI / CLI Presentation] --> APP[Application Use Cases]
    APP --> DOMAIN[Domain Rules]
    APP --> PORTS[Ports / Contracts]
    ADAPTERS[Infrastructure Adapters] -. implements .-> PORTS
    ROOT[Composition Roots] --> UI
    ROOT --> APP
    ROOT --> ADAPTERS
```

各モジュールは単一のまとまりある責務を持つ。複数層をまたぐ巨大スクリプト、無関係な関数の共通ユーティリティへの寄せ集め、同じ判断規則の複製を避ける。設定可能な業務方針は構造化設定へ置き、秘密や環境依存値をソースへ埋め込まない。詳しい現状評価、目標モジュール、移行順序は [アーキテクチャ再設計資料](ARCHITECTURE_REDESIGN.md) に定める。

再設計では大規模な一括書き換えを避ける。利用者から見える振る舞いを特性テストで固定してから、機能単位の縦切りで進める。各段階で依存境界を導入し、単体テスト、契約テスト、必要な統合テストを追加して全テストを通す。各段階は独立してレビュー・復旧できる状態にし、旧構造を残す期間と削除条件を明記する。後方互換性は既定で要求しないが、データ移行や破壊的変更の影響はテスト・資料で扱う。

## 作業対象の変更とコマンド

ファイル変更を適用する場合、相対パス、操作、変更前の SHA-256 ハッシュ、`retain` / `delete` / `insert` 操作からなる `file_changes[]` を適用前に対象ファイルとハッシュに照らして検証する。許可された作業対象の外に出るパス、再解析ポイントを経由するパス、重複したパス、不一致のハッシュ、削除対象行が一致しない差分は拒否する。絶対パス、上位・カレントディレクトリ参照、制御文字、Windows の予約名や不正なパス要素も拒否し、変更ファイル数と各差分の操作数に上限を設ける。適用するテキストは UTF-8 として検証し、NUL や許可されない制御文字、過大な内容を拒否する。

コマンドは `configs/agent-harness.json` の許可設定に、実行ファイルと引数が一致した場合だけ実行する。利用者入力やモデル出力から許可項目を追加することはできない。引数は文字列配列とし、個数・長さ・改行を検証する。標準出力・標準エラーは ANSI 制御列と危険な制御文字を除き、長さを制限して記録する。HTTP 通信先は絶対 HTTP(S) URI、エンドポイントは許可文字とパス要素を検証する。

ファイル差分、コマンド引数、モデル出力には個別のサイズ・個数上限を適用する。JSONの形式とサイズ制限は「JSON構造カタログ」の共通検証規則に従う。

プロジェクトの保存形式とプロジェクト内データの意味付けは本書では規定しない。プロジェクトデータは利用者データとして扱い、ソース管理から除外する。

## 設定と依存関係

`configs/config.json` は `koboldcpp-settings.json`、`role-contracts.json`、`agent-harness.json` を参照する。モデルの選択と配置はユーザーが行う。任意の初期化スクリプトは KoboldCpp を別途取得し、公開されている場合は SHA-256 ダイジェストを検証する。Ataraxia はモデルの重みを同梱またはダウンロードしない。

### JSON構造カタログ

この節はAtaraxiaが生成・読込・送信・受信するJSONの規範的な構造定義である。JSONのキーは大文字・小文字を区別する。以下の型表記はJSON型を表し、`?` は省略可能、`[]` は配列、`{string: T}` は任意の文字列キーから型 `T` へのオブジェクトを表す。特に追加可能と記した箇所を除き、規定されたキー以外は受け付けない。値の範囲、文字列上限、配列上限などは本節の下に記す検証規則も適用する。


#### 永続JSONファイル一覧

| ファイル・場所 | ルート型 | 用途・対応する構造 |
|---|---|---|
| `configs/config.json`、`config.example.json`、利用者指定設定 | object | 実行設定。下記「実行設定」 |
| `configs/koboldcpp-settings.json`、`koboldcpp_settings_path` の参照先 | object | KoboldCppの共有起動・生成設定。下記「KoboldCpp設定」 |
| `configs/model-parameter-presets.json` | object | Git管理する内蔵モデル系列プリセット。下記「モデルパラメータプリセット」 |
| `%LOCALAPPDATA%/Ataraxia/model-parameter-presets.json` | object | 利用者が作成・変更するプリセットと選択状態。Git管理外 |
| `configs/agent-harness.json` | object | 作業対象読込制限と外部コマンド許可設定。下記「ハーネス設定」 |
| `configs/workflow-settings.json` | object | Coreが設計する作業ロール数の上限。下記「ワークフロー設定」 |
| `configs/gui-dialog-contracts.json` | object | ダイアログ入出力契約。下記「GUIダイアログ契約」 |
| `configs/gui-themes.json` | object | GUIライト／ダークテーマの色パレット。下記「GUIテーマ色」 |
| `locales/ja.json`、`locales/en.json` | object | ローカライズキーから文字列への辞書 |
| `data/<resource-user>/sysprompt/<name>.json` | object | システムプロンプト文書。`name` と `content` を持つ |


#### GUIテーマ色

`configs/gui-themes.json` はテーマ色を提供するソース管理対象の静的データであり、利用者設定の `gui_theme` は選択状態だけを保持する。ルートobjectの全構造は次のとおり。`schema_version` は整数 `1` 固定、`themes` は `light` と `dark` の両方を必須とする。各パレットは次の12キーを過不足なく持ち、色は `#RRGGBB` 形式の6桁16進数とする。未知のキー、欠落、形式不正、未対応schema versionは拒否する。

```json
{
  "schema_version": 1,
  "themes": {
    "light": {
      "app_background": "#RRGGBB", "surface": "#RRGGBB",
      "panel": "#RRGGBB", "drawer": "#RRGGBB",
      "primary_text": "#RRGGBB", "secondary_text": "#RRGGBB",
      "border": "#RRGGBB", "accent": "#RRGGBB",
      "accent_text": "#RRGGBB", "icon": "#RRGGBB",
      "icon_hover": "#RRGGBB", "accent_icon_hover": "#RRGGBB"
    },
    "dark": {
      "app_background": "#RRGGBB", "surface": "#RRGGBB",
      "panel": "#RRGGBB", "drawer": "#RRGGBB",
      "primary_text": "#RRGGBB", "secondary_text": "#RRGGBB",
      "border": "#RRGGBB", "accent": "#RRGGBB",
      "accent_text": "#RRGGBB", "icon": "#RRGGBB",
      "icon_hover": "#RRGGBB", "accent_icon_hover": "#RRGGBB"
    }
  }
}
```

GUI Composition rootがこのJSONを一度読み込む。`GuiTheme.ps1` は注入された値を検証して選択中テーマの値モデルを返し、`adapters/WpfThemeAdapter.ps1` はその完成済みパレットをWPFリソースへ適用する。パレットの色設計は無彩色とし、通常文字と背景は輝度比7以上、入力欄の副次文字と背景は4.5以上を満たす。`icon_hover` は `drawer` と `icon` の色から計算した共通アイコンホバー色、`accent_icon_hover` は強調アイコンの背景と前景色から計算したホバー色であり、GUI実行中に混色せずそのまま適用する。


#### 実行設定

ルートはobject。`config.example.json` の全キーは次のとおり。利用者設定では各キーを必要に応じて省略でき、未知の設定キーも読み込み時には保持する。

| キー | 型 | 意味・制約 |
|---|---|---|
| `api_type` | string | 接続種別。現在は `koboldcpp` |
| `api_server` | string? | 旧形式互換の絶対HTTP(S) URI |
| `generate_path` | string? | 旧形式互換の生成APIパス |
| `override` | object? | 旧形式の生成パラメータ。指定時は正の整数 `context_size` と `max_tokens` または `max_completion_tokens` が必要。その他のKoboldCpp要求パラメータも保持する |
| `koboldcpp` | object? | 旧形式のKoboldCppパス設定 |
| `koboldcpp_settings_path` | string | KoboldCpp設定ファイルへの絶対パス、またはこの設定ファイルのディレクトリからの相対パス |
| `role_contracts_path` | string | ロール契約ファイルへの絶対パス、または設定ファイルからの相対パス |
| `workflow_settings_path` | string? | ワークフロー設定ファイルへの絶対パス、または設定ファイルからの相対パス。省略時は `configs/workflow-settings.json` |
| `agent_harness_path` | string | ハーネス設定ファイルへの絶対パス、または設定ファイルからの相対パス |
| `project_name` | string | `[A-Za-z0-9][A-Za-z0-9_-]{0,63}` に一致するプロジェクト名 |
| `resources_root` | string | 追加リソースのルート。空文字列を許可 |
| `resources_user` | string | システムプロンプト等のリソースユーザー名 |
| `json_retry_limit` | integer? | JSON解析または出力Schema不一致時の再試行回数。`-1` は無制限、それ以外は0以上 |
| `context_compression` | object? | `enabled:boolean`、`trigger_tokens:integer`、`target_tokens:integer`、`role:string`。`enabled=true` の場合、後三項目を必須としトークン値は正数 |
| `llm_input_format` | string | `json` または `markdown` |
| `json_pretty` | boolean | モデル入力JSONの字下げを有効化 |
| `json_indent` | integer | 0から8までの字下げ幅 |
| `interface_language` | string | GUI言語。`Japanese` または `English` |
| `gui_theme` | string | `system`、`light`、`dark` |
| `gui` | object | `recent_sessions_max:integer`（1以上） |
| `user_output_language` | string | ユーザー向け出力言語 |

#### ワークフロー設定

`configs/workflow-settings.json` はワークフロー生成の制限を保持する。ルートはobjectで、`max_workflow_roles` を1以上の32-bit整数で必須とする。Coreが返す `workflow.roles` は1件以上この設定値以下の作業ロールを配列順に含める。Core出力の各検証時に設定ファイルを再読込し、設定値を超えた出力は不適格として `json_retry_limit` の範囲で再試行する。設定ファイルが欠落・不正な場合は検証を失敗させ、無制限や既定値への暗黙の切り替えは行わない。


#### KoboldCpp設定

ルートobjectの構造は次のとおり。`startup_parameters` はKoboldCpp共通起動引数、`request_parameters` は選択中プリセットのChat Completion値、`thinking_enabled` は全モデルで共有する思考モード設定である。プリセット配列と選択IDは別のプリセットデータファイルに保存し、このファイルには含めない。

```json
{
  "server": { "host": "string", "port": "integer", "generate_path": "string" },
  "paths": {
    "install_directory": "string", "model_directory": "string",
    "model_file": "string", "executable": "string"
  },
  "startup_parameters": [{ "name": "string", "value": "scalar?" }],
  "thinking_enabled": "boolean",
  "request_parameters": {
    "context_size": "integer", "max_tokens": "integer",
    "temperature": "number", "top_p": "number", "top_k": "number",
    "presence_penalty": "number", "frequency_penalty": "number",
    "repetition_penalty": "number", "seed": "integer", "stop": ["string"]
  },
  "release_tag": "string?",
  "sha256": "string?"
}
```

`server.port` は1から65535、`server.host` はホスト名またはIPアドレス、`generate_path` は絶対パス形式である。`startup_parameters[]` の `name` は英字で始まる英数字・`_`・`-`、`value` は省略可能なJSONスカラーで、`model`、`port`、`contextsize` は予約済み。`request_parameters` は追加のKoboldCppスカラー設定を許可するが、Ataraxiaが編集する既知数値キーは画面側の範囲検証を通す。`stop` は文字列配列。

`request_parameters` はKoboldCppが受け付ける追加のスカラー設定キーも保持できる。Ataraxiaが編集する既知数値キーは画面側の範囲検証を通す。プリセットは「モデルパラメータプリセット」ファイルから合成して使う。モデルファイルと同じstemのJSONは一切読み込まず、起動・生成パラメータを上書きしない。モデルstemのJSONファイルが存在しても変更・削除しない。

`thinking_enabled` は設定画面の「思考モードを有効にする」で切り替え、共有KoboldCpp設定へ原子的に保存する。モデルパラメータプリセットには含めず、プリセットの切替でも変化しない。構造化JSON Schemaを要求するロール呼出しでは、文法制約と推論出力の競合を避けるため、保存設定にかかわらずその要求だけ `chat_template_kwargs.enable_thinking=false` と `reasoning_effort=none` を送る。設定値自体は変更しない。JSON Schemaの生成用コピーから `minLength`、`maxLength`、`pattern` を除き、KoboldCppの文法生成が扱えるオブジェクト・型・必須キーなどを制約する。応答後はこれらの文字列制約を含む元のロールスキーマ全体をAtaraxia側で検証し、違反時は `json_retry_limit` に従って再生成を依頼する。AtaraxiaがKoboldCppを起動するときはJinjaテンプレートを有効にする。外部で起動済みのKoboldCppへ接続する場合は `--jinja` を有効にしておく必要がある。テンプレートが思考制御に対応しないモデルでは、要求単位の指定が出力に反映されない場合がある。

Chat Completion応答では `choices[0].message.reasoning_content` と `choices[0].message.content` を別フィールドとして扱う。JSON Schema検証とロール結果に渡すのは `content` のみであり、`reasoning_content` はJSON本文へ連結せず、ロール結果やログにも保存しない。`content` が空で `reasoning_content` のみ返った場合は、有効なJSON応答として受け入れない。


#### モデルパラメータプリセット

プリセットの選択と生成値は全プロジェクト・全モデルで共通である。モデル選択時の自動切替は行わない。GUIの内蔵・個人プリセットは、Git管理カタログと利用者データを実行時に統合する。

Git管理カタログ `configs/model-parameter-presets.json` の全構造は次のとおり。

```json
{
  "schema_version": 1,
  "presets": [{
    "id": "string", "name": "string", "name_en": "string", "family": "string",
    "purpose": "string", "model_examples": ["string"],
    "source_url": "absolute HTTPS URL",
    "request_parameters": {
      "context_size": "integer", "max_tokens": "integer",
      "temperature": "number", "top_p": "number", "top_k": "integer",
      "presence_penalty": "number", "frequency_penalty": "number",
      "repetition_penalty": "number", "seed": "integer", "stop": ["string"]
    }
  }]
}
```

利用者データ `%LOCALAPPDATA%/Ataraxia/model-parameter-presets.json` の全構造は次のとおり。`overrides[]` は内蔵プリセットに対する利用者独自の名前と旧版で保存された値を保持する。現行GUIは値のoverrideを新規作成せず、値の変更は別の利用者プリセットへ保存する。既存の値overrideは読み込み時に維持される。

```json
{
  "schema_version": 1,
  "active_preset_id": "string",
  "presets": [{
    "id": "string", "name": "string",
    "request_parameters": {
      "context_size": "integer", "max_tokens": "integer",
      "temperature": "number", "top_p": "number", "top_k": "integer",
      "presence_penalty": "number", "frequency_penalty": "number",
      "repetition_penalty": "number", "seed": "integer", "stop": ["string"]
    }
  }],
  "overrides": [{
    "id": "built-in preset ID", "name": "string?",
    "request_parameters": "request_parameters object?"
  }],
  "pending_shared_settings": {
    "schema_version": 1,
    "request_parameters": "request_parameters object"
  }
}
```

両ファイルの `request_parameters` は同じキーと型を持ち、既知キー以外のKoboldCpp要求値も許容する。プリセットIDは空でなく、制御文字を含まず、128文字以下で一意とする。名前は前後空白を除去した後に1〜64文字で制御文字を含まず、大文字小文字を区別せず一意とする。`active_preset_id` は統合後の配列内IDを参照する。ユーザープリセットの追加・値変更・改名・削除と選択状態は利用者データだけへ保存する。内蔵プリセットの値は上書き・削除できず、選択中は上書き保存ボタンと削除ボタンを無効にする。内蔵値を調整して保持する場合は「別名で保存」で独立した利用者プリセットを作る。最後の利用可能プリセットは削除できない。初回移行では従来の共有 `request_parameters` とプリセットを利用者データへ複写し、既存値を温存する。`ATARAXIA_USER_DATA_DIRECTORY` が指定される場合は、そのディレクトリを利用者保存先として使う。

GUIがプリセット利用者データと共有KoboldCpp設定を続けて保存する際、先に利用者データを原子的に保存し、その後に共有設定を保存する。共有設定の保存に失敗したときは、利用者データへ任意の `pending_shared_settings` を追加して、直前の選択値を共有設定へ適用する必要があることを記録する。次回 `Import-KoboldCppSettings` でこの記録を検証し、`request_parameters` を含む共有設定を原子的に保存する。成功した場合のみジャーナルを利用者データから除去する。復旧保存が失敗した場合はジャーナルを保持し、次回起動時に再試行する。`pending_shared_settings` は `{schema_version:1, request_parameters:object}` であり、通常操作はこれを作成・編集しない。これは2ファイルをまたぐトランザクションの未完了状態を示す回復記録である。

内蔵プリセットはモデル提供元の公式推奨値または配布 `generation_config.json` を基準にする。`context_size=8192`、`max_tokens=2048`、各ペナルティの中立値、`seed=-1`、空の`stop`など、根拠資料にない値は共通の初期値として補完し、系列の公式推奨値とは扱わない。`min_p`など現行GUIに編集欄がない値は含めない。初期カタログの対象と根拠は次のとおり。

| 系列・プリセット | 推奨値の出典 |
|---|---|
| Qwen 3.5 Instruct・Thinking・精密コーディング | [Qwen 3.5 9B Best Practices](https://huggingface.co/Qwen/Qwen3.5-9B) |
| Llama 4 Instruct | [Meta公式 Llama 4 生成実装](https://github.com/meta-llama/llama-models/blob/main/models/llama4/generation.py) |
| Gemma 4 Instruct | [Google公式 Gemma 4 generation_config.json](https://huggingface.co/google/gemma-4-12B-it/blob/main/generation_config.json) |
| Mistral Small 3.2 Instruct | [Mistral公式 generation_config.json](https://huggingface.co/mistralai/Mistral-Small-3.2-24B-Instruct-2506/blob/main/generation_config.json) |
| DeepSeek R1 推論 | [DeepSeek R1公式推奨](https://huggingface.co/deepseek-ai/DeepSeek-R1) |


#### ハーネス設定

```json
{
  "workspace": {
    "max_file_bytes": "integer", "max_total_bytes": "integer",
    "max_media_bytes": "integer", "max_total_media_bytes": "integer",
    "media_extensions": ["string"], "ignored_directories": ["string"]
  },
  "allowed_commands": [{
    "id": "string", "executable": "string",
    "arguments_regex": "string", "timeout_seconds": "integer"
  }]
}
```

各許可コマンドの `id` は一意。実行可能ファイル、引数全体に一致する正規表現、正のタイムアウトを一組として固定し、タスクやモデル出力から許可項目を追加できない。読込上限はJSONのサイズ上限とは別に適用する。


#### GUI、言語資源、システムプロンプト

`gui-dialog-contracts.json` は `{schema_version:1, contract_id:string, kinds:{kind:{inputs:string[], outputs:string[], default_icon:string, actions:string[]}}}`。現在の`kind`は`message`、`confirm`、`input`、`multiline`、`file_picker`、`folder_picker`。それぞれの入出力名と許可操作は当該設定ファイルの各kind定義と一致させる。

確認ダイアログは「はい／いいえ」だけで操作の結果を表さず、実行ボタンに「削除する」など具体的な動詞を使い、反対側は「キャンセル」とする。キャンセルを初期フォーカスにし、Escapeキーとウィンドウを閉じる操作はキャンセルとして扱う。確認ボタンを既定ボタンにせず、Enterキーで意図せず確定しないようにする。破壊的操作は明示的な警告色で区別し、ホバー時にも識別できる専用の警告色を用意する。対象名と取り消せないことを本文に示す。表示と操作のスタイルは共有ダイアログAdapterに集約し、個別ユースケースは意味に合うタイトル・本文・操作ラベルを渡す。

`ja.json` と `en.json` は `{localization_key:string}` の各値が表示用stringの辞書。`<resource-user>/sysprompt/*.json` は `{name:string, content:string}`。`name` はファイル名から解決するプロンプト識別子、`content` はモデルへ送るUTF-8本文。これらの同梱JSONは利用者データではなく、破損時にユーザーデータ修復で置換しない。


#### ローカルAPIのJSON

Chat Completion要求bodyは `{messages:message[], stream:false, response_format:object, chat_template_kwargs:{enable_thinking:boolean}, ...request_parameters}`。各messageは `{role:string, content:string|content_part[]}`。roleは`system`、`user`、`assistant`、`developer`。テキストcontent partは `{type:"text", text:string}`、画像partは `{type:"image_url", image_url:{url:string}}`、音声partは `{type:"input_audio", input_audio:{data_base64:string, format:string}}`。生成上書きパラメータを要求rootへ展開し、`response_format`には `{type:"json_schema", json_schema:{name:string, strict:true, schema:object}}` を設定する。要求内の `schema` はKoboldCpp向け生成用コピーであり、文字列長・正規表現キーワードを除く。応答後は元のロールスキーマ全体で検証する。`chat_template_kwargs` はAtaraxiaの設定を正本とし、`request_parameters`内の同名値より優先させる。

Chat Completion応答からは `choices[0].message.content:string` を読む。互換応答としてrootの `text:string` も受け付ける。内容はロールoutput Schemaで検証するJSON objectである。token count要求は、文字列入力なら `{"prompt":string}`、message入力なら `{"messages":message[]}`。応答は `{value:integer}` で、値は0以上。モデル応答JSONは永続JSONとは別の境界で、最大1 MiB、単独JSON本文または単独のJSONコードフェンスだけを受け付ける。


#### 共通検証規則とサイズ

JSONファイルはUTF-8、BOMは任意、通常の読込上限は4 MiB。`state.json` は2 MiB、`run-changes.json` は8 MiB、モデル応答は1 MiB。JSON Schemaの型、必須キー、追加キー、文字列長・正規表現、配列数、数値範囲を検査し、文字列のUnicodeと制御文字も検証する。作業対象内にある利用者作成JSONはアプリケーションが内容を解釈しない限り不透明なファイルデータであり、上記のAtaraxia管理スキーマとは見なさない。

### 利用者データ JSON の修復

利用者データとして保存するJSONは、構文・UTF-8・期待するトップレベル型・ファイル種別ごとのスキーマを読み込み時に検査する。サイズ上限超過や単なる値検証エラーをJSON破損と誤認して修復対象にしてはならない。モデル応答JSONやソース管理下のアプリケーション資源は対話的修復の対象外とし、既存の検証エラーまたは資源復元手順を使う。

GUIで対象ファイルを開いた際に修復可能な破損を検出した場合、該当機能を使う前に修復ダイアログを提示する。ダイアログには対象ファイル、検出した問題の分類、保持または復元できる項目の概要、復元できない可能性のある項目、修復前バックアップの作成先を示し、修復を実行するか利用者に確認する。JSON内容そのものや機密値はダイアログや通常ログへ不用意に表示しない。拒否された場合は原本に一切書き込まず、そのファイルに依存する機能を中断して通常のエラー表示へ戻す。

承認された場合、ファイル種別に対応する既知の期待構造を基準に修復する。完全に読み取れるJSONプロパティや配列要素は型と個別制約を検証し、有効な値を保持する。壊れた箇所だけを既定値または安全な空構造で補い、既知の必須フィールドを復元する。構文が途中で壊れている場合は、境界と型を確定できる完全なプロパティ／要素だけを回収し、曖昧な断片を実行可能な値として推測しない。未知のフィールドもJSONとして完全に読め、既知のデータと衝突せず、サイズ上限内なら保持する。重複キーや競合値など一意に決められない箇所は採用規則を一貫させ、修復概要へ記録する。

修復適用前に元ファイルのバイト列を同じ保存領域へ変更不能なバックアップとして保存し、バックアップが原本と一致することを確認する。承認時から原本が変更されていた場合は修復を中止して、再読込と再提示を行う。修復候補を一時ファイルへ書き、UTF-8、JSON構文、期待トップレベル型、該当スキーマ、サイズ上限をすべて再検証した後、原子的に置換する。原本を直接切り詰めて書き換えてはならない。修復結果、保持できなかった情報、バックアップ先を利用者へ報告する。修復候補を安全に生成または検証できない場合は書き換えず、原本とバックアップを残して手動復元が必要と案内する。

実行状態、差分ジャーナル、`request-transaction.json` など、安全性・復元処理に関わるファイルでは、推測でロールバック記録や実行位置を作らない。型・整合性が確認できない履歴項目は有効な履歴として再生せず、既知の安全な初期状態へ戻せる範囲だけ修復する。CLIにはGUIダイアログを表示せず、対象パスと修復可能性を含む明確なエラーを返し、原本を変更しない。

### GUI の抽象化とテスト

KoboldCppの接続表示は定期ヘルスチェックで更新しない。GUI起動時、接続切替操作時、GUIから起動した取得処理の完了時、エージェント処理の完了時に得た最新の接続確認結果を表示し、次の確認結果が得られるまで保持する。KoboldCppを起動した直後は、接続結果を得るまで「起動中」とする。接続確認はバージョンAPIとモデルAPIを検査し、各APIの経路、応答時間、HTTP状態、失敗理由をワークフローデバッグログに記録する。応答本文は記録しない。

左側のプロジェクトドロワーでは、有効なプロジェクトフォルダーの新規作成と名前変更を行える。名前変更ではフォルダーを移動し、移動先が使用済みなら拒否する。プロジェクト行はWPF `Expander` とし、行の開閉は左端の共通シェブロンで操作する。プロジェクト名には名前変更、共通プロンプト編集、「プロジェクトを削除」のコンテキストメニューを持たせ、削除前にプロジェクト名と配下データがすべて削除されることを確認する。同じヘッダー行にそのプロジェクトの新規セッションボタンを置く。プロジェクト配下と最近のセッション一覧のセッション行を右クリックするとセッションコンテキストメニューを表示し、「セッションIDをコピー」「名前の変更」「セッションを削除」「プロンプトを編集」を提供する。削除は確認後に対象セッションだけを削除し、現在読み込んでいるセッションを削除した場合は読み込み状態を解除する。プロジェクト単位の「使用」ボタンは設けない。既存セッションを使う対象として選ぶ操作は、配下の個別セッションボタンから行い、プロジェクト切替とセッション選択を同時に行う。セッション選択と新規作成の操作は左ドロワーに集約し、画面右上にはセッション選択プルダウンと新規セッションボタンを置かない。ワークフロー実行中はプロジェクトを切り替えず、新規プロジェクト作成の要求は一度だけ保留して、ワークフロー終了後にダイアログを開く。個別データの読み込み中はプロジェクト操作を無効にする。ドロワー直下の単一のスクロール領域で、プロジェクト一覧と最近のセッションをまとめてスクロールする。

プロジェクト作成ボタンはアイコンと「新しいプロジェクト」ラベルを同じ行に左揃えで表示し、行幅全体へ伸長する。ラベルが操作を説明するためツールチップは付けない。作成ダイアログの入力欄には「プロジェクトの名前」、ユーザークエリ入力欄には「入力してください」と案内を表示する。ユーザークエリ欄の「コピー」と「編集」は会話履歴の各ユーザークエリを右クリックして開くコンテキストメニューに置く。「コピー」は選択したクエリ本文をクリップボードへ送り、「編集」は本文で初期化したダイアログを開き、確定時にその履歴項目だけを更新する。会話領域に別の「新しいタスク」ボタンや「直前のユーザークエリを編集」ボタンは置かない。画面上の新規作成操作と表示用語は「セッション」に統一する。

設定画面はドロワー列の内側ではなく、ウィンドウのルート表示領域に置く。開いている間はドロワー列の幅を空白として残さず、ウィンドウ全体を使用する。設定内容はスクロール領域の内側に20単位の余白を確保する。GUI起動時にモデルパラメータ設定を初期化し、各入力欄の表示名はローカライズする。モデルファイル一覧更新の失敗によりパラメータ設定の初期化・表示を妨げず、一覧更新の失敗は別途ステータスへ報告する。シード値入力欄の左にはダイスSVGアイコンの操作を置き、押すとシード値を自動選択の `-1` にする。すべてのプルダウン候補一覧は、折りたたみ時の選択欄から右端の開閉ボタン幅を除いた幅に合わせる。

プロジェクト一覧は縦方向の `StackPanel` とし、各プロジェクトはWPF `Expander` として縦に積む。最近のセッションとプロジェクト行は同じ `Expander` コントロールテンプレートを使い、テンプレート内の左側 `ToggleButton` と16単位の `Path` アイコンで開閉を明示する。プロジェクト名と最近のセッション見出しの文字列をクリックした場合も、矢印ボタンと同じ開閉状態を切り替える。 見出し領域にポインターが入ると、開閉ボタンと見出しの背景にテーマ設定済みのアイコンホバー色を適用する。プロジェクトの「新しいセッション」ボタンは通常時は非表示にし、プロジェクト見出し領域のホバー中だけ表示する。非表示中もレイアウト上の領域を保持する。線画アイコンは線端と接合部をRoundとし、アイコンの線を角張らせない。矢印の形状と配置はアプリケーション側で明示し、WPF標準の開閉グリフや暗黙の既定外観には依存しない。WPF `Expander` は開閉状態とコンテンツ表示の機構として使い、表示状態は画面非依存の状態・View Portを介して管理する。開閉ボタン領域は28単位とし、プロジェクトヘッダーの新規セッションボタンも16単位のアイコンと6単位の内側余白から28単位の正方形に定め、ヘッダー行の最小高さを同じ28単位にそろえる。 ヘッダーのホバー背景、アイコンボタン、入力欄などの角丸には共通リソース `ControlCornerRadius` を使い、同じ角丸寸法を再利用する。プロジェクト名と新規セッションボタンはこのヘッダー領域に配置し、アイコンの描画領域を欠かさない。Expanderの内容はセッション一覧の `StackPanel` とする。展開・折りたたみは共通のクリップ領域で表示し、後続行は親StackPanelの通常のレイアウト計測に従って再配置する。行の座標や隣接コントロールとの座標差で配置しない。

GUI は表示と入力イベントの結線を担当し、画面に依存しないアプリケーション処理は `scripts/GuiApplication.ps1`、モデル設定の保存順序と失敗伝達は `scripts/GuiModelParameterApplication.ps1`、会話表示モデルは `scripts/GuiConversationModel.ps1` に置く。`GuiApplication.ps1` は WPF を読み込まず、起動引数・スプラッシュ方針、セッションのタスクパス解決、エージェント実行ログの解析を提供する。モデル設定アプリケーションはユーザープリセット保存と共有KoboldCpp設定保存を注入Portで順に実行し、前段失敗時の後続書込み禁止と後段失敗時の部分保存状態をエラーに含める。メタデータ読み込みはスクリプトブロックで注入できるため、通常の単体テストは Fake Adapter と画面非依存のPortを使い、GUIを起動せずに引数の引用、起動オプション、セッション境界、ファイル名検証、役割イベント抽出、エラー出力のサニタイズ、プロジェクト操作の補償を確認する。`tests/run_tests.ps1` の既定実行はWPFアセンブリ・ウィンドウ、GUI実行ファイル、外部プロセスを起動しない。WPFアセンブリ未ロードもテスト末尾で検査する。実際のWPFコントロールを検証する場合は `pwsh -STA -File .\tests\run_wpf_control_tests.ps1` を使う。このテストはSTA上でXAMLとWPF Adapterを実体化し、パラメータ入力、テーマ色の切替、テーマ・モデル・プリセットの選択、会話モデルから `ItemsControl` への項目結線、スクロール状態に応じたジャンプボタンの表示を検証する。Measure/Arrangeと入力・イベント操作を行うが、Windowを表示せず外部プロセスも起動しない。実画面表示やAtaraxia.exeからの起動確認は `-GuiIntegration` スイッチを指定した場合だけ行い、環境変数の継承では有効にならない。思考モードのチェック欄はWPF CheckBoxの意味・入力制御を利用し、表示はSVGアイコンから生成したチェック／未チェックGeometryを使う独自テンプレートで描画する。画面遷移などの表示状態はframework-neutralなView Portへbooleanで渡し、WPF View Adapterが各コントロールのVisibilityへ変換する。Clipboardへの文字列設定も同Portの注入可能な操作とし、GUIスクリプトにWPF Clipboard APIを露出しない。プロジェクト見出しを右クリックすると「プロンプトを編集」からそのプロジェクトの共通プロンプト変数を編集できる。セッションおよびプロジェクトの共通プロンプト編集欄はダイアログの利用可能領域に収まり、入力が領域を超える場合は入力欄内の縦スクロールで内容を確認できる。ドロワーまたは最近のセッションの行を右クリックすると、同じ項目からそのセッションの共通プロンプトを編集できる。セッション選択後のセッション操作メニューからも現在のセッションを編集できる。編集対象はメニューを開いたプロジェクトまたはセッションであり、現在選択中の対象に置き換えない。セッション操作と会話コピー用メニューの生成・文言更新は `adapters/WpfContextMenuAdapter.ps1` が担当する。Windows 11（ビルド22000以降）では、Windows標準のタイトルバー背景色と文字色にも現在のライト／ダークテーマの配色を初回表示前に適用する。TextBoxの共通既定は複数行入力とし、3行分から内容に応じて最大10行分まで伸長し、それを超える内容は欄内でスクロールする。空欄の間はUI AutomationのNameなど入力対象のアクセシブルな名前を案内として欄内に表示し、入力開始後は隠す。入力対象のアクセシブルな名前は対応するラベルまたはダイアログの入力目的から設定する。単一行や読み取り専用の全文表示など用途が異なる欄は、行数・改行・折返し・スクロールの設定をコントロールごとに明示して共通既定を上書きする。ユーザークエリ欄はこの3〜10行の共通既定を継承する。GUI スクリプトはこのPortとアプリケーションモデルを組み合わせ、WPF固有の操作をPort/Adapterへ段階的に集約する。未移行の表示配線と状態はアーキテクチャ再設計資料に記録する。

### KoboldCpp の取得と起動手順

`scripts/Initialize-KoboldCpp.ps1` は取得・初期化専用である。GUI は起動時に設定された KoboldCpp 実行ファイルがない場合だけ、このスクリプトをバックグラウンド実行する。CLIやエージェント実行からは自動起動しない。処理順は次のとおり。

1. `configs/config.json` から `koboldcpp_settings_path` を解決して `configs/koboldcpp-settings.json` を読み、インストール先、モデル配置先、モデル名、サーバーポート、起動引数を取得する。
2. `runtime/koboldcpp/` と `models/`（設定で変更可能）を用意する。
3. `-Build` の既定値 `auto` では、Windows の `Win32_VideoController` 情報に NVIDIA／GeForce／Quadro／Tesla の名称がある場合に `cuda`、それ以外または情報取得失敗時に `nocuda` を選ぶ。旧世代GPUのCUDA互換性は名称から確定できないため、必要なら `-Build oldpc` を明示する。`cuda` は `koboldcpp.exe`、`nocuda` は `koboldcpp-nocuda.exe`、`oldpc` は `koboldcpp-oldpc.exe` を選ぶ。`-Build cuda|nocuda|oldpc` による自動判定の上書きを許可する。ダウンロード後、リリースの SHA-256 ダイジェストと照合してから `koboldcpp.exe` として保存し、共有設定へリリースタグとハッシュを記録する。
4. モデルは自動取得しない。ユーザーが GGUF をモデル配置先へ置き、`koboldcpp-settings.json` の `paths.model_file` にファイル名を指定する。
5. `-Launch` を指定した場合、モデルファイルの存在を確認し、共有 `koboldcpp-settings.json` の起動設定を使う。同じstemのJSONは読み込まない。
6. 有効設定から `--model`、`--port`、`--contextsize` と追加の起動パラメータを組み立て、`runtime/koboldcpp/koboldcpp.exe` をバックグラウンド起動する。既定のポートは `5001`、既定のコンテキストサイズは `8192`。
7. 指定ポートへの TCP 接続を最大60秒待ち、起動成功またはプロセス終了・タイムアウトを報告する。

実行例は `pwsh -File .\\scripts\\Initialize-KoboldCpp.ps1 -Launch`。`-Build` を省略すると `auto` を使う。`-Launch` を省略すると実行ファイルの取得・設定保存までを行い、KoboldCpp は起動しない。初期化スクリプトを実行するには GitHub へのネットワーク接続が必要である。GUI から起動しない場合、GUI とエージェントは `configs/koboldcpp-settings.json` のホスト・ポートにある既存 API を利用する。現行スクリプトは初期化を実行するたびに最新リリース情報を照会し、選択ビルドを取得する。

Ataraxia のソースコードは MIT ライセンスである。任意の外部実行ファイルである KoboldCpp は別の AGPL-3.0 ライセンスで提供され、同梱される各部品のライセンス表示も適用される。モデルとユーザー提供ファイルには、それぞれ固有の利用条件が適用される。コピーレフト対象のコードを Ataraxia に複製またはリンクしない。プロセスを分けることだけでは法的判断は確定しないため、連携方法と配布状況を記録し、ライセンスを個別に確認する。

## 開発要件


### 単体テスト設計方法論

テスト対象は実装行ではなく、利用者が観測できる振る舞い、データ不変条件、失敗時の安全性から選ぶ。各変更の前に、要求またはリスクを検証可能な条件へ分解し、対象機能とテストの対応を明確にする。

1. **振る舞いを特定する。** 入力、期待する出力・状態変化、守る不変条件、起こしてはいけない副作用を列挙する。既存処理の分岐だけでなく、要求・設定・障害条件からテスト観点を導く。
2. **依存境界を特定する。** 時刻、乱数・ID、ファイルシステム、ネットワーク、プロセス、UIフレームワークなど、再現性や起動コストを損なう境界を洗い出す。判断や変換は純粋な関数・アプリケーション層へ移し、外部I/Oは呼び出し単位のアダプターとして注入する。内部の細かな関数呼び出しを過剰にモックしない。
3. **ケースを組み立てる。** それぞれの重要な振る舞いに、正常系、境界値、異常系・拒否、依存先の失敗を適用する。副作用がある場合は、正しい引数・回数に加えて、検証失敗や拒否時に副作用が発生しないことも確認する。時刻や識別子は固定値を注入し、順序・乱数依存をなくす。
4. **テストを先に書く。** 追加・変更するテストが未実装の振る舞いで失敗することを確かめ、最小実装後にテスト一式を実行する。偽アダプターは本番アダプターと同じ入出力契約を使い、その契約自体も検証する。
5. **適切なテスト層に置く。**

| 層 | 対象 | 外部環境 | 方針 |
|---|---|---|---|
| 単体テスト | 純粋な変換、状態遷移、入力検証、エラー処理 | UI・ネットワーク・外部プロセスを起動しない | 偽依存を注入し、決定的に実行する。GUIロジックもウィンドウなしで検証する |
| 契約テスト | ストレージ、通信、プロセス等のアダプターとその利用側 | 通常は偽アダプター。必要な実装検証は専用環境に分離 | 本番実装と偽物で引数・戻り値・例外・副作用の意味を一致させる |
| 統合テスト | 実行ファイル、OSウィンドウ、実サーバー等の接続 | 実環境を使う場合がある | 時間・環境依存を明示し、通常の単体テストから分離して明示実行にする |

6. **網羅性をリスクで判断する。** 行カバレッジを単独の完了基準や目標値にしない。要求・不変条件・危険な失敗経路に対し、各観点のテストが存在するかをレビューする。特にパス境界、権限判定、部分失敗、再試行、キャンセル、ロールバック、空・最大入力を確認する。
7. **テストの独立性を保つ。** テストデータはケース内で作り、実ユーザーデータを読み書きしない。一時ファイルを使う場合はケース内に隔離して確実に片付ける。テスト順序を変えても結果が変わらないようにする。

- テスト駆動開発を行う。実装前に失敗するテストを追加または変更し、その後、テスト一式を実行する。
- 実装・調査・検証で再利用できる知見は `docs/ENGINEERING_KNOWLEDGE.md` の定義済み表形式で管理し、根拠・適用条件・検証方法・関連箇所を記録する。ユーザーが管理する宣言的要求は `docs/REQUIREMENTS.md` に記載し、本仕様書には技術的な定義と実装済みの動作を記載する。
- 共通処理と個別処理の責務境界は、確定した製品要求に基づいて定める。
- 中間データは構造化する。画面表示用の翻訳文は言語定義ファイルに置き、ユーザーデータは `projects/` 配下に置く。
- 旧スクリプト名や旧状態形式との互換性は、個別に要件として指定されない限り保証しない。
- インターフェース、状態、ワークフロー、依存関係を変更した場合は、この仕様書と README を更新する。
