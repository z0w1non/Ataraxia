言語: 日本語 | [English](docs/README/en/README.md)

# Ataraxia

> **⚠️ 開発中です。現時点では実用に耐える品質・安定性に達していません。日常業務や重要なデータを扱う用途での使用は推奨しません。**

AtaraxiaはPowerShellとKoboldCppを用いてローカルで動作するソフトウェアです。このREADMEでは、導入方法、GUI、設定、開発手順と、ユーザークエリからCoreのワークフロー生成、ロール結果、報告者の最終回答に至る現在の会話実行モデルを案内します。旧タスク保存モデルは廃止し、現在の処理・表示モデルは[技術仕様書](docs/SPECIFICATION.md)に定義しています。

Coreは明確な依頼に加え、期限内の段取り、具体的な変更の波及整理、案内文の解釈齟齬、端末に残ったアカウント状態などを機械的に分類し、必要な作業ロールを入力制約として渡します。規則に一致しない依頼はCoreが選びます。機械分類は決定的な補助であり、意味の正しさを保証しません。評価状況と未検証範囲は[Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md)に記録しています。

モデル応答の診断には完了理由とAPIが提供するトークン数を記録し、検証拒否は固定カテゴリで集計します。ユーザー入力、応答本文、検証エラー自由文は診断へ記録しません。実モデルの複合ワークフロー検証では、構造検証を通過したロール出力が最終回答として適切かも別に確認し、失敗例を信頼性検証計画へ記録します。

Security Reviewerが参加した回答では、Reporterのリスク水準の言語、Reviewer記録への帰属、尤度表現の根拠を検証します。回答言語はタスク内の明示指定を設定より優先します。再試行後も適合しない場合は、確認済みの実行記録から範囲を限定した回答を組み立てます。 Verifierも先行ロールの記録を事実確認と区別し、明示成果物をローカル構造だけ検査した場合は、その要約を確認済み範囲へ限定します。

Reviewerの所見を受けたImproverが修正案を返す場合、Improverの要約を決定的に「未適用」と整形し、適用済みと誤報しないようにします。Executorの構造化応答は、作業対象へ適用する前に同じ差分・ハッシュ・パス検査で副作用なしに検証します。不正な差分はこの検証段階で拒否してExecutorの応答再試行へ戻し、規定回数を超えた場合も拒否後にファイルを変更しません。タスクがテスト未実行の開示を求めている場合、ReporterはExecutorのコマンド実行記録を確認し、未実行を明記します。Verifierによるソース検査だけでテストや実行時動作を成功扱いしません。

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

ダイアログ、確認、テキスト入力、ファイル・フォルダー選択にはAtaraxia独自のSVGベース画面を使います。確認操作は実行内容をボタン名に示し、キャンセルに初期フォーカスを置きます。削除などの破壊的操作は警告色で区別し、対象と取り消せないことを確認文に示します。基盤に依存しない入力・結果の契約は `configs/gui-dialog-contracts.json` にあり、`scripts/GuiDialogs.ps1` がローカライズ済みUIを構成します。捕捉した例外はログへ記録し、例外情報とログ保存先を右下のステータス欄に表示してコピーできるようにします。未処理例外でウィンドウが終了する場合も、終了前に例外情報をログへ記録します。モーダルなエラーダイアログは表示しません。ログは `%LOCALAPPDATA%\Ataraxia\logs`（使用できない場合は `%TEMP%\Ataraxia\logs`）へ保存します。

画面下部右側のステータス欄は利用可能な横幅まで伸び、テキスト末尾を右揃えで表示します。長いメッセージは左側が見切れます。右隣の正方形アイコンを押すと、表示中のステータス全文をコピーできます。

ユーザークエリの入力欄は3行分から始まり、入力に応じて最大10行分まで伸長し、それを超える内容は欄内でスクロールします。TextBox全般の共通既定も同じ3〜10行で、単一行など用途が異なる欄だけ個別に上書きします。空欄には入力対象のアクセシブルな名前を案内として表示し、入力すると隠します。

```powershell
pwsh -File .\scripts\Start-AtaraxiaGui.ps1
```

エージェント実行で問題が起きた場合は、ログの手動切り出しをせず、直近の実行を次のコマンドで要約できます。対象ログを指定する場合は `-Path`、JSON形式で受け取る場合は `-AsJson` を追加します。

```powershell
pwsh -File .\scripts\Get-AtaraxiaWorkflowDiagnosis.ps1
```

ビルド済みの薄い実行ファイルから起動する場合は `Ataraxia.exe` を使います。GUIではプロジェクト、テーマ、モデル、生成パラメータ、思考モードを管理できます。思考モードは設定画面から切り替えます。構造化JSON Schema要求では文法制約を優先してその呼び出しだけ推論を無効化し、保存した思考モード設定は変更しません。JSON Schema向けの本文 `content` と `reasoning_content` は別々に扱い、検証対象は `content` のみです。Ataraxiaが起動するKoboldCppではJinjaを有効にし、外部起動のKoboldCppには `--jinja` が必要です。セッションの選択と新規作成は左ドロワーに集約しています。新しいプロジェクトボタンはアイコンとラベルを左揃えで行幅いっぱいに表示し、作成欄には「プロジェクトの名前」と案内します。ワークフロー実行中に作成操作を行った場合は、終了後に作成ダイアログを一度だけ開きます。ユーザークエリ欄には「入力してください」と表示します。会話履歴のユーザークエリを右クリックすると「コピー」と「編集」が使えます。編集ダイアログは選択した本文で初期化され、確定後は該当する履歴だけを更新します。右側に独立した「新しいタスク」ボタンや直前のクエリ編集ボタンはなく、作成操作の名称は「セッション」に統一しています。 KoboldCppの接続表示は定期確認で切り替えず、起動時、接続操作後、ワークフロー完了時に得た最後の確認結果を次の結果まで表示します。設定画面の内容にはスクロール領域の内側に20単位の余白があります。 モデルパラメータ設定はGUI起動時に表示名をローカライズして初期化するため、モデルファイル一覧の更新に失敗しても設定欄を表示します。左ドロワーのプロジェクトと最近のセッションは共通のExpander表示を使い、開閉アイコンはアプリケーション側で明示します。プロジェクト名の行にポインターを重ねると新しいセッション用ボタンが表示され、そこから新しいセッションを作れ、既存セッションを使う場合は配下のセッション名を選びます。ドロワー内のセッションを右クリックすると、IDのコピー、名前変更、確認付き削除、対象セッションの共通プロンプト編集を行えます。長い共通プロンプトは入力欄内をスクロールして編集できます。プロジェクト名を右クリックすると、そのプロジェクトの共通プロンプト変数を編集したり、「プロジェクトを削除」から配下のセッションとデータを確認後に削除したりできます。プロジェクト作成は「新しいプロジェクト」ボタンから行い、名前入力欄には入力目的が案内として表示されます。セッションの右クリックメニューでは誤認防止のため「セッションを削除」と表示します。最近のセッションの右クリックメニューにも共通プロンプト編集があります。プロジェクト単位の「使用」ボタンはありません。モデル設定の最上段では `context_size`（1024～16384）、次段では `max_tokens`（256～16384）を編集できます。どちらも256刻みで、数値欄の幅は同じです。シード値欄の左のダイスアイコンを押すと、自動選択を示す `-1` に設定します。全ComboBoxの候補一覧は、折りたたみ時のComboBox全体と同じ幅で表示します。ツールチップはテーマ色と共通角丸を使う独自テンプレートで描画します。テーマはライト、ダーク、システム設定に対応し、パレットは無彩色です。Windows 11（ビルド22000以降）では、標準タイトルバーの背景色と文字色にも選択中のテーマを初回表示前に反映します。状態表示色は例外とし、KoboldCppの接続は緑、起動中・停止中・停止未確認は琥珀色、切断は赤で表します。停止操作時は「停止中」を即時表示し、管理対象プロセスの終了後もAPIが応答する場合は「停止未確認」と表示します。詳細はボタンのツールチップに表示します。接続確認にはKoboldCppのバージョンとモデルを返すAPIを使います。GUI起動時には設定済みモデルでKoboldCppを起動し、実行ファイルが未取得の場合は取得後に起動します。モデルファイル選択行の右側に接続状態と起動／停止を切り替えるボタンをまとめています。GUIを終了すると、GUI自身が起動したKoboldCppも停止します。テーマの定義値は `configs/gui-themes.json` にあります。

## アーキテクチャと開発

旧タスク実行基盤の一部は現行ソースに残っていますが、永続タスクモデルを製品仕様とはしません。作業対象の安全性とコマンド許可は `AgentHarness.ps1` が扱います。GUIのWPF非依存処理は `GuiApplication.ps1` などに分離されています。

## エージェントの処理と表示

会話の各ターンでは、過去のユーザー発話と報告者回答をChat APIの `messages` 履歴として渡し、今回のユーザークエリや作業データを構造化入力に含めます。ロール数上限は `configs/workflow-settings.json` で設定し、Core出力の検証ごとに再読込します。 明確に認識できる意図には `required_workflow_roles` として機械推定した必要ロール列をCore入力へ渡し、Coreプロンプトにも同じ順序を明示します。推定できない依頼では空配列を渡し、Core自身が設計します。Coreは毎回 `workflow` と1件以上の `roles` を返し、単純な依頼でも最適な作業ロールを選びます。利用者が求める成果が一つなら通常一つの専門ロールを選び、複数の内部手順や受け入れ条件だけでは `planner` を加えません。`planner` は計画自体が依頼された場合に使います。明示語がなくても、具体的な波及・影響先の評価は `impact_reviewer`、攻撃経路・悪用可能な弱点・情報露出の分析は `security_reviewer`、結果と受け入れ条件の比較は `verifier` を使います。作業や外部操作を求めない直接質問では、単一の適切な作業ロールだけを選びます。質問・手順説明・要約・翻訳・分析には `researcher`、計画のみには `planner`、レビューのみには `reviewer`、セキュリティ監査には `security_reviewer`、検証のみには `verifier` を優先します。How-to質問をファイル変更依頼と誤認しないよう検証し、単純なファイル変更依頼は `executor` だけに制約し、明示された追加条件がある場合にのみ他ロールを加えます。計画・実装・レビュー・検証が組み合わさる場合は依頼された段階だけを必要な順序で選びます。明確な依頼ではCoreのロール数とIDを生成スキーマとローカル検証で制約し、応答が期待列に合わなければロール契約に沿って補正してから登録します。ファイル変更の検証に `verifier` を使うときは同じ目的の未依頼レビューを重ねません。既知意図に対するCore出力が期待列と異なる場合はロール契約に沿って正規化し、それ以外の不正な出力は検証理由を添えて再生成します。`workflow.roles` に報告者を含まない作業ロールの順序と文脈に合わせた表示名を返します。各要素は `role` と `display_name` のみで、段階IDや実行順序などの重複情報を含みません。スクリプトはJSON・スキーマ・ワークフロー検証に失敗した出力を `json_retry_limit` の回数まで再試行し、有効な出力の後ろにロール定義の表示名を持つ報告者段階を追加します。配列順に順次実行し、内部段階IDはスクリプトが生成します。すべてのロールは共通の `result` と空でない `role_text` を含む構造化出力を返します。JSON・スキーマ検証の再試行を使い切ったときは、最後に返されたJSONをステータス欄に表示し、既存のコピーアイコンで全文をコピーできます。要約が欠落または空の場合は設定回数まで再試行し、有効にならなければそのロールを失敗させます。各ロールの開始時に名前付きの折りたたみ結果を追加し、完了後に出力の `role_text` を表示します。`executor` の生成スキーマは現在の作業対象に存在するファイルハッシュと空ファイルの基準ハッシュだけを許可し、許可コマンドIDがなければコマンド配列を空に制限します。依頼に成果物パスが明示されている場合、Executorへ `required_artifact_paths` を渡して対象パスごとに差分を1件だけ要求し、適用前に不足・重複を拒否します。Verifierは成果物が現在のワークスペースに存在し読み取り可能なことを確認し、成果物ごとの要求パスと明示見出しを証拠に示さなければ通りません。報告者は工程の説明だけで済ませず、`response_text` でユーザークエリへ直接回答します。作業依頼では確認済みの具体的な値や成果物の内容と確認状況を述べ、成果物自体の形式制約と最終回答の言語・形式は区別します。Security Reviewerが実行された場合、Reporterの最終回答にはReviewerの記録したリスク水準と、根拠・所見・未確認条件の要点を含めます。欠落時は対象を示して再試行し、上限後も欠ける場合はReviewer記録だけを属性付きで報告し、Verifier未実行なら検証済みと主張しません。日本語回答のフォールバックでは、既知の共有キオスクセッション所見とログアウト・タイムアウト等の対応を日本語で要約し、証拠引用は原文で保持します。この限定的な変換は未知の表現を網羅しません。根拠不足の点は未解決として明示します。報告者の結果を開くと、要約に続けて `response_text` も表示します。さらに同じ最終回答を、独立した選択可能なテキストとして表示します。詳細は[技術仕様書](docs/SPECIFICATION.md)と[宣言的要求](docs/REQUIREMENTS.md)を参照してください。

Executorの差分では `operations[].lines` の各要素を論理1行として扱います。末尾に付いた単一のCRLF/LF/CRは適用前に除去し、要素内に残る改行は拒否して再試行します。上限検証と適用は同じ正規化後の差分を使います。

成果物に最大行数や各見出しの箇条書き数などの形式制約が明示されている場合、Executorには抽出した `required_artifact_max_lines` などの構造化条件も渡します。依頼文が箇条書きに特定ラベルを付けるよう明示した場合は、Executor出力とVerifierの双方でその接頭辞を検査します。差分を適用する前にスクリプトが同じ条件を検査し、違反した差分は適用せず再試行します。Verifierが成功を返す場合も、現在のファイル内容に明示見出しが順序どおり存在し、箇条書き数と行数上限が指定条件を満たすことを再確認します。モデルが見出しごとの証拠を省いた場合は、現行ファイルを検査して、確認できた見出し位置を回答言語に合わせたローカル証拠として補います。根拠不足を明示する依頼では、提案と確認済み事実を区別し、成果物自身の記述を事実根拠の代わりにしないようVerifierが確認します。Reporterが検証範囲を越える包括的な完了表現を出すと、対象条件ごとの確認結果だけを回答するよう修正指示付きで再試行します。上限後も拒否される場合は成功Verifierの証拠と成果物の現在状態に基づく限定回答へ切り替えます。この検査は既知の完了表現を対象とし、回答全体の意味的正確さは保証しません。Security Reviewerの構造化リスク水準が高または重大の場合は、利用者向け要約がその重大度を否定していないことも検査します。

Coreは同じ責務を重複ロールで表現せず、利用者が別々の作業パスを明示した場合にだけ同じロールを再度選びます。計画内容を設計するPlanner結果と、依頼された計画書ファイルなどの成果物を作成するExecutorの仕事も区別します。ファイル成果物が明示された依頼には、Plannerを使う場合もExecutorを含めます。変更後の成果物をレビュー・監査・検証するロールはExecutorの後に実行し、作成前の影響評価はExecutorの前に実行します。

プロジェクトはテスト駆動で開発します。PowerShellテスト一式は次で実行できます。

```powershell
pwsh -File .\tests\run_tests.ps1
```

直接質問の最小E2EはフラグなしでCoreからResearcher、Reporterまで実行し、日本語の最終回答に計算結果が含まれることを確認します。モデル回答の意味評価を広く代替するものではありません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -Seed 42 -Temperature 0.2 -StartupThreads 4
```

含みのある情報要求を実機で確かめるには `-ImplicitInformationTask` を指定します。暗黙的な質問の `researcher` 選択、日本語回答、要求された結果と説明語句を機械検査します。Researcherは最大8件の異なる所見を返し、所見が依頼要約だけの場合は再試行します。Reporterは空回答を拒否し、実回答の後ろに付く既知の不要な役割説明だけを除去します。2026-12-02の修正後、同じ合成算術ケースはseed 42と123でKoboldCpp実機E2Eを完了しました。以前の修正段階では再試行後も失敗した例があり、今回の2 seedだけでは意味的な適切さ全般や一般化を証明しません。詳細は[Core信頼性計画](docs/CORE_RELIABILITY_PLAN.md)を参照してください。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ImplicitInformationTask -Seed 42 -Temperature 0.2 -StartupThreads 4
```

複雑なワークフローをローカルKoboldCppで実際に実行する合成E2E検証は、明示して次を実行します。`-ModelFile` を指定すると、`models/` にある別のモデルで同じシナリオを実行できます。`-StartupThreads` はこの隔離実行だけで `threads` を上書きし、既定値 `-1` では共有設定をそのまま使います。0はKoboldCppの自動選択です。

間接的な説明要求をCore、Researcher、Reporterで通す検証には`-ImplicitInformationTask`を指定します。既定は算術説明で、間接的な科学質問の実回答を確認するには`-InformationScenario material_perception`を追加します。後者は金属と木の熱伝導の違いを最終回答で確認します。これは固定合成例1件のE2Eで、Core自由判断の正答率や汎用性を表しません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ImplicitInformationTask -InformationScenario material_perception -ModelFile Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf -Seed 42 -Temperature 0.2
```

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ComplexTask
```

別分野の複合依頼シナリオ（CSVからJSON Lines形式へのデータ取込計画）を実行するには `-ComplexScenario data_import` を追加します。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ComplexTask -ComplexScenario data_import
```

Verifierが成果物を確認できなかった場合の失敗時回答だけを許容して実機経路を確認するには、`-AllowIncomplete` を追加します。このモードも全ロールの実行を要求し、最終回答が成果物名を含む未完了回答であることを検査します。成功扱いの完了条件を緩和するオプションではありません。

KoboldCppの起動時スレッド選択を比較する場合は、例えば次のように指定します。値は実行ログへ記録され、共有設定ファイルには保存されません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ComplexTask -StartupThreads 4 -Seed 7
```

既存資料の読み取り専用レビューをCoreからReporter回答まで検証するには `-ReviewTask` を指定します。合成チェックリストへの根拠付き指摘、ファイルが変更されていないこと、最終回答を検査します。読み取り専用レビューでExecutorが実行されない場合、Reviewer所見がユーザー指定言語ならその所見をReporter回答に使い、そうでなければReporter回答の最初の段落を使います。括弧内の補足を除き、確認可能な対象パスと無変更状態を付加します。この整形は追加の説明を抑えますが、残った文章の意味上の正しさを保証しません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ReviewTask -StartupThreads 4 -Seed 123
```

Security Reviewer単独の実モデル評価には `-SecurityTask -SecurityBenchmarkCase <ケースID>` を指定します。評価ケースは `tests/data/security-review-benchmark-2026-12.json` にあり、2026-12時点で開発用ケース5件（英語3件、日本語2件）の肯定対照・否定対照を含みます。所見は `observed` / `conditional`、逐語の `evidence_quote`、前提を示す `condition` などを持つ構造化項目です。`required_actions` も `verify`（条件を確かめる）と`mitigate`（観測済みリスクを是正する）を区別します。実行時検証は引用元一致、入力上の省略付き引用の順序・出典・長さを保った逐語化、未確認事項を観測所見にしないこと、根拠のない尤度や条件付き所見だけによるmedium以上の水準を拒否します。条件付き所見の明白な日英極性矛盾やリスクでない保護効果のみの記述は除外し、除外件数を記録します。これらは限定的な文言パターンであり、意味上の正しさ全般を保証しません。成功した測定JSONにはケースID、採点票のSHA-256と許容リスク水準、モデル識別情報、生成設定、各ロール結果、所要時間を保存します。E2Eはロール選択、実行順、出力契約、構造化リスク水準の範囲に加え、ケース別に定義した最終回答の必須・禁止パターンも照合します。これは限定的な機械採点であり、所見・回答の意味上の正しさを独立採点するものではありません。日本語Reporterの既知フォールバックは、共用キオスクのセッション所見とシェル注入の所見・対処を限定パターンで日本語化し、根拠引用を原文で保持します。未知の表現への一般翻訳は保証しません。この集合は開発用・独立レビュー前です。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -SecurityTask -SecurityBenchmarkCase sec-en-positive-path-traversal -StartupThreads 4 -Seed 42 -Temperature 0.2
```

肯定対照は観測所見の件数だけでなく、ケース固有の攻撃経路を所見文で検出できたことも必要です。Security Reviewerの生成出力は最大5所見・5行動とし、各文字列長もスキーマで制限します。要求由来のファイルパス結合後に同じ対象を読むコードと、観測済みパストラバーサル所見を検出した場合は、承認済みルートへの包含確認を `mitigate` 行動として補います。モデルがコード変更を `verify` と誤分類した場合も、この既知パターンでは `mitigate` へ再分類し、Reviewerの要約に機械補正を明記します。E2E記録のロール別計測には、実際に送信した `max_tokens` と `temperature`、再試行・所要時間を保存します。これらの採点は固定開発ケースの機械判定であり、所見の意味的な正確さは独立レビューされていません。

Coreの実モデル選択を、バージョン管理された二言語86件のベンチマーク（機械ヒントなし10件、うち9件は保留集合）で測る場合は `-IntentMatrix` を指定します。生のモデル提案と補正後の実行列を分け、開発・保留集合、言語、意図、ヒント有無別の一致率、モデルSHA-256、seed、生成設定、経過時間を出力します。無ヒントケースはCoreの実モデル判断を評価し、機械ヒント生成の精度とは分けて集計します。すべての不一致を記録して残りも測る場合は `-ContinueOnIntentMismatch` を追加します。測定用ユーザープリセットはE2Eセッション内に隔離し、KoboldCpp設定の実効seedが指定値と一致しなければ開始しません。seedは `-Seed` で指定でき、既定値は42です。

Coreの実モデル選択は、二言語86件のベンチマークで`-IntentMatrix`を指定して測定します。機械ヒントなし10件（うち9件は初回保留測定後の開発データ）を含み、生提案と正規化後の実行列を分け、分割・言語・意図・ヒント有無別に記録します。seedは`-Seed`で指定し、実効seedが要求値と一致しなければ測定を開始しません。
別の評価JSONは`-IntentBenchmarkFile`に`tests/data/`直下のファイル名を指定します。パス要素は受け付けません。英日24件の開発集合の例は次のとおりです。現行の前処理は全24件で機械ヒントを導出し、Coreの生提案と制約適用後の実行列を別々に採点します。この集合は同じ作業者が作成・採点した開発データで、独立レビュー済みの評価集合ではありません。
加えて、以前の集合と完全一致しない自由判断開発集合16件（英語8件、日本語8件）を全件空ヒントで測定しました。Huihui Gemma 4 12Bはseed42・123の両方で6/16（37.5%）完全一致し、15/16件で生提案列がseed間一致しました。レビュー・セキュリティ・検証・実装の10ケースでは同じ誤選択が再現しました。ラベルは単独作成者の暫定値であり、独立評価や信頼性推定ではありません。同じ16入力への別seed結果は合算しません。自由判断の全工程測定では、Coreが`researcher`を余分に加えながら最終回答自体は成立したケースを確認しました。その後、提供資料のメモと読者の迷いを組み合わせた明確なレビュー要求に機械ヒントを拡張し、通常経路のKoboldCpp E2Eでは`reviewer`単独を選び、証拠所見・日本語最終回答・元資料の非変更まで確認しました。この固定合成ケースは分類・実行の回帰確認であり、自由判断全般の成功率や汎用性を示しません。再現時は`-IntentHintMode unhinted -IntentBenchmarkFile core-workflow-free-judgment-generalization-challenge-2026-12.json -ContinueOnIntentMismatch`を指定します。

後続の分類器拡張後、同じ16件の開発集合をヒント付き10件と無ヒント6件に分けてseed42・123で実測し、Huihui Gemma 4 12Bでは両seedともそれぞれ10/10、6/6が一致しました。別GGUFでは変更前に生提案9/16、無ヒント0/6でした。明示的な準備順・グループ影響の機械判定を追加した後は、ヒント付き14件の生提案13/14、正規化14/14、無ヒント観察2件は0/2でした。対象条件が変わったため、変更前後の割合を性能改善として比較しません。Huihuiの全ケース生提案列はseed間で同一でしたが、同一入力の反復なので独立ケース数は16件のままです。ヒント付き結果は自由判断性能を示さず、無ヒント2件を全件無ヒントの評価へ外挿しません。条件・artifact・限界は [Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md) に記録しています。条件が変わる測定値は過去値と合算しません。

日本語文書レビューの全工程ケースをKoboldCppで再実行するには、次を使います。

```powershell
pwsh -NoProfile -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -DocumentReviewTask -ModelFile Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf -Seed 42 -Temperature 0.2
```

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentBenchmarkFile 'core-workflow-challenge-2026-12.json' -ContinueOnIntentMismatch -Seed 123
```

`core-workflow-initial-holdout-2026-12.json` は、初回保留測定8/24（33.3%、ヒント有3/10、無ヒント5/14）の後、開発用チャレンジと意味カテゴリが重なることが分かったため、現在は初回測定済み開発データとして扱います。独立レビュー済みの最終評価集合ではありません。初回結果は履歴値として保持し、変更後の性能主張には使いません。次の保留評価には独立レビュー済みの新しいクエリを用意してください。手順・限界・測定条件は [Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md) を参照してください。

ユーザーが明示したセキュリティ監査については、ReporterがSecurity Reviewerのリスク水準と根拠付き要点も回答に含め、data_import E2Eがこれを照合します。Security Reviewerは証拠にない制御を「存在しない」と断定せず、裏付けなしに条件付き懸念の尤度を付けないよう定義しています。高・重大の構造化リスク水準は要約欄にも決定的に反映し、明示的矛盾は拒否します。検証結果は実際に確認した基準の範囲で報告し、構造検査を意味的正しさの保証として扱いません。成功したIntentMatrix測定は、モデルハッシュ・生成設定・集計・ケース単位の期待列、機械ヒント、生提案、実行列、正誤、時間を持つJSONを `runtime/koboldcpp/measurements/` に原子的に保存します。その他の成功した実モデルE2Eも、選択・実行ロール、各ロール結果、Verifier状態、Reporter回答、合成作業域内の生成ファイル本文とSHA-256を同じ場所へ保存します。結果JSONスキーマv6はロール別のモデル要求回数、出力拒否数、要求・文脈適合時間、token-count APIの呼出・完了・失敗数、合計時間、成功時token数、フォールバック結果に加え、Security Reviewer測定時は採点票ID・ハッシュ・許容リスク水準と、観測所見数・verify/mitigate要件・Reporter最終回答の必須／禁止パターン判定も保存します。これは限定的な機械判定であり独立意味採点ではありません。生成ファイル名は実行ごとに異なります。機械ヒント生成器だけをヘッドレス評価するには `pwsh -NoProfile -File .\scripts\Measure-AgentCoreWorkflowBenchmark.ps1` を実行します。この結果は登録済みヒント契約との一致を測るもので、Coreの実モデル精度ではありません。`hint_roles` が空のケースはCore判断へ委譲する対象として別掲します。

Security Reviewerは条件付き所見の前提と、認証・経路公開・権限など影響を左右する入力上の未確定事項について、具体的な`verify`アクションを返す必要があります。実モデルでのケース別結果と制約は [Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md) に記録しています。

サンプリング温度を比較するには `-Temperature` を0〜2で指定します。既定値は共有設定の1です。複雑タスクE2Eでは専用の0.2設定を使います。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -Seed 42
```

機械ヒントなし、またはヒント付きの部分集合だけを同じ条件で再測定するには `-IntentHintMode unhinted` または `-IntentHintMode hinted` を指定します。既定の `all` は全件です。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentHintMode unhinted -ContinueOnIntentMismatch -Seed 123
```

同じ合成クエリを同一KoboldCppプロセス内で繰り返す場合は `-IntentCase` にケースIDまたは完全一致するクエリを指定し、`-IntentRepetitions` を1〜10で設定します。反復別の生提案と一致率を出力します。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentCase hold-021 -IntentRepetitions 5 -Seed 123
```

同じケースの前に別ベンチマーククエリを同一KoboldCppプロセスへ送るには `-IntentWarmupCount` を0〜85で指定します。ウォームアップは一致率の分母に含めず、使用したケースIDを出力します。反復指定と同様に、`-IntentMatrix` と単一の `-IntentCase` が必要です。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentCase hold-021 -IntentWarmupCount 20 -IntentRepetitions 5 -Seed 123
```

このシナリオの受け入れ条件と実機で確認した結果は[複雑依頼の検証計画](docs/CORE_COMPLEX_QUERY_PLAN.md)に記録しています。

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

## 作業ロールの選択

Coreは依頼に応じて、情報調査、計画、実装、レビュー、改善計画、検証、セキュリティ監査、影響評価の8種類の作業ロールから必要なものを選びます。 特定資料の分かりにくさ・不完全さの指摘は明示的な「レビュー」という語がなくても `reviewer` を選びます。具体的な変更案を評価しない一般的な選択肢比較では `impact_reviewer` を追加せず、情報ロールで扱います。`impact_reviewer` は成果物ファイルのレビューではなく、提案された変更の影響を事前評価します。そのため計画書ファイルの作成も依頼された場合は、Planner、Impact Reviewer、Executorの順に進み、生成物への監査・検証はExecutorの後に行います。変更とその対象へのセキュリティ監査を同時に依頼された場合も、`security_reviewer` はExecutorの後で適用済み変更を監査します。変更前の提案監査が明示された場合だけExecutorより前に実行します。`improver` はレビュー所見から修正計画を作り、修正適用は依頼された場合に `executor` が行います。詳しい選択条件は[技術仕様書](docs/SPECIFICATION.md)を参照してください。

Security Reviewerは提示された実装証拠から所見を構成します。明示された実装前レビューでコードがなく、再試行後も裏付けのない攻撃面を挙げる場合は、脆弱性なしとは判定せず、所見を保留して必要証拠を確認事項として返します。この静的パターンによる措置は意味的な脆弱性の網羅を保証しません。

### 実モデルによるCore選択の評価状況

現行Coreの機械ヒントを含む自由判断開発集合16件では、KoboldCpp上のGemma 4 E4B Q8 seed42、Huihui Gemma 4 12B Q4 seed42・123がそれぞれ16/16のロール列一致でした。このうち実行時にヒントなしだったのは英日各1件で、残る14件は機械ヒント付きです。別の自由複合意図開発集合8件ではE4B seed42が8/8一致しましたが、全件機械ヒント付きです。これらはCoreの選択列だけを測る限定された開発集合の結果で、最終回答の全工程品質、一般的な成功率、独立評価による保証を示しません。artifact・実行条件・限界は[Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md)を参照してください。

完全無ヒントの情報要求開発集合8件（英日各4件）では、Gemma 4 E4B Q8とHuihui Gemma 4 12B Q4がそれぞれ2 seedで8/8一致しました。別のGemma 4 12B Q4 variantは0/8であり、モデルによる差が見られます。この集合は `researcher` 単独の選択だけを測るため、ほかのロールや最終回答の正確さを保証しません。

共有キオスクの前利用者セッションに関するSecurity Reviewer全工程ケースでは、Huihui Gemma 4 12B Q4が「低」と判定してE2Eを通過した一方、Gemma 4 E4B Q8はseed42・123の両方で「高」と判定して期待重大度ゲートを通過しませんでした。重大度rubricは未独立レビューのため、この差は未解決の品質問題として扱い、失敗したE2Eを成功率へ含めません。

別の読取専用文書レビューケースでは、Gemma 4 E4B Q8がseed42・123の両方で `core -> reviewer -> reporter` を完走しました。Reporterは二つの解釈と未確定の意味を説明し、元文書不変更も確認されました。これは一つの合成ケースでの全工程再現であり、一般のReviewer品質を保証しません。
