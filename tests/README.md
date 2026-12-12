# テスト

旧PowerShell/WPF suiteは対象に応じて3段階で実行します。通常の旧単体テストは外部AIサービス、WPF、GUI実行ファイルを起動せず、WPFアセンブリもロードしません。画面非依存のモデル・ユースケースをFake Adapterと抽象Port経由で検証します。

## Electron移行用Node.jsテスト

### 実モデルCore Workflow E2E

実KoboldCpp binaryとGGUFを使うNode縦切りrunnerは明示実行専用です。通常のNode suiteやGUI smokeからは起動しません。`ATARAXIA_KOBOLDCPP_EXECUTABLE`と`ATARAXIA_KOBOLDCPP_MODEL`に絶対パスを設定し、caseを1件選ぶか全件実行するかを明示します。runnerは`127.0.0.1`だけを使い、合成project/sessionとworkspaceをOS一時領域に作成します。プロセス終了、GUID owner marker、temp root境界、再解析ポイント不在を確認できた場合だけ後片付けします。

```powershell
$env:ATARAXIA_KOBOLDCPP_EXECUTABLE = 'C:\models\koboldcpp.exe'
$env:ATARAXIA_KOBOLDCPP_MODEL = 'C:\models\model.gguf'
npm run integration:koboldcpp-workflow-e2e -- --case hold-034 --repetitions 2 --seed 42
```

benchmark全件は`--case`の代わりに`--all`を指定します。起動パラメータJSONが必要な場合は`ATARAXIA_KOBOLDCPP_STARTUP_PARAMETERS_JSON`へJSON配列を指定できます。出力は`runtime/koboldcpp/measurements/`の一意名JSONで、benchmark/model/executable hash、版、生成設定、seed、warmup数、Core生提案、正規化列、実行Role、各Roleの保存結果、Verifier根拠、Reporter回答、回答評価、所要時間、workspace生成物本文・encoding・サイズ・hashを保持します。workspace証跡は最大100ファイル・合計5 MBに制限し、超過時はE2Eを失敗扱いにします。

測定JSONの`result: pass`はその実行条件とbenchmark gateを通過したことだけを示します。契約test・合成process smokeは実modelの出力品質を保証しません。E2Eを走らせていない環境は未確認のまま記録し、モデルの起動または実行が失敗した測定も失敗結果として保存します。

Electron版のヘッドレス契約テストはNode.js標準の`node:test`を使い、既存PowerShell suiteとは別に実行します。ElectronのMain/Rendererや外部プロセスを起動しません。

```powershell
npm ci
npm test
```

`tests-node/test-suites.json`はNode test fileをDomain、Application、GUI責務、Platform、test infrastructureへ重複なく分類します。GUIは基盤、プロジェクト・セッション、連携、会話、Workflow表示、横断契約、Electron runtimeに分けます。Node suite test自身が全test fileの割当漏れ・重複を検査します。`npm test`はGit上の変更pathから影響testを選択し、変更がない場合は全Node testを実行します。CIや全件確認では`npm run test:all`を使います。Domain、Application、Platformは通常source moduleと同責務のtest fileを1対1で対応させ、例外や共有moduleだけ複数test fileを明示します。GUIもsource fileごとに関連契約testへ結び付け、共通Renderer・style・Main/Preloadは対応する複数testを選びます。すべてのmodule fileに対応があることをcatalog testで検査します。開発中に責務suiteを手動で絞る場合は次の形式を使います。

```powershell
npm run test:node-suite -- domain
npm run test:node-suite -- application
npm run test:node-suite -- gui-foundation
npm run test:node-suite -- gui-project-session
npm run test:node-suite -- gui-integrations
npm run test:node-suite -- gui-conversation
npm run test:node-suite -- gui-workflow-feedback
npm run test:node-suite -- gui-crosscutting
npm run test:node-suite -- electron-runtime
npm run test:node-suite -- platform
npm run test:node-suite -- test-infrastructure
```

変更した製品コードから影響suiteを自動選択する場合は、変更pathを指定します。複数指定した場合はsuiteを統合し、未登録pathは誤った過少実行を防ぐためエラーにします。

```powershell
npm run test:node-suite -- changed-path=src/domain/conversation-model.js changed-path=src/application/conversation-application.js
```

`npm ci`後の`postinstall`が固定versionのElectron runtimeを取得します。通常のNode testはGUIや外部プロセスを起動しません。Node test実行期限は20秒、証跡整理期限は2.5秒です。loopback、process、Electron表示、package起動確認は責務の明示された`smoke:*`レーンに分離します。全suiteと全smokeは`.github/workflows/node-platform-tests.yml`でWindows/macOS/LinuxとNode 22/24に対して反復します。Windowsのユーザーデータとログは`%LOCALAPPDATA%\Ataraxia`へ保存します。可視Electron起動は明示的なGUI統合laneとして`npm run smoke:electron`を対話可能なWindowsデスクトップと必要なプロセス起動権限で実行し、画面表示・起動ログ・操作結果を確認します。隔離実行ではElectronがMain起動前に終了する場合があります。その結果は合格扱いせず、実デスクトップで再検証できなければ未確認と記録します。旧PowerShell/WPF suiteは移行参照として別に維持します。

旧PowerShell `Test-Case` 392件とNode側の移行先は`tests-node/legacy-test-crosswalk.json`で照合します。各caseに`LTC-NNNN`を割り当て、移行先が未監査・部分一致・充足・廃止のどれかを記録します。case数が一致することだけでは移植完了とせず、部分一致には未確認の振る舞いを記録します。Node側の台帳テストは旧テスト宣言の追加・削除・移動、ID重複、存在しないtarget test参照を検出します。

実ローカルモデルのKoboldCpp E2Eは通常suite・CI matrixから分離し、利用者が明示した既存実行ファイルとGGUFだけで実行します。ファイルをダウンロード・変更せず、KoboldCppをGUID所有の一時作業ディレクトリから起動し、loopback経由で実Completionを1回送り、JSON schema応答とプロセス停止を確認します。一時領域はプロセス終了、owner marker、実path、再解析点不在を確認して削除します。停止または削除を確認できない場合は強制削除せず、残存pathとerror codeを証跡へ出します。起動180秒、Completion 300秒、終了処理を含めlane全体を540秒で制限します。実行できるPCには対応するKoboldCpp実行ファイルとローカルGGUFが必要です。

```powershell
$env:ATARAXIA_KOBOLDCPP_EXECUTABLE = 'C:\path\to\koboldcpp.exe'
$env:ATARAXIA_KOBOLDCPP_MODEL = 'C:\path\to\model.gguf'
npm run integration:koboldcpp-local-model
Remove-Item Env:ATARAXIA_KOBOLDCPP_EXECUTABLE, Env:ATARAXIA_KOBOLDCPP_MODEL
```

任意の`ATARAXIA_KOBOLDCPP_STARTUP_PARAMETERS_JSON`は追加起動引数をJSON配列で渡します。shell経由では起動せず、model/port等の管理対象flagはLaunch Planで拒否します。modelが設定されていない環境では`SMOKE_PATH_REQUIRED`で終了し、KoboldCppを起動しません。

Node suite runnerは子process tree停止と証跡整理を含む有限時間で制限します。suiteまたは整理のtimeout・失敗は成功扱いしません。

旧PowerShell版のProject/session data移行は、まずsourceとdestinationの絶対pathを明示して読み取り専用planを実行します。実rootを指定すると内容hashのため全ファイルを読みます。project名、件数・byte数・集約hash、destination衝突、symlinkと不正名の除外、plan全体のSHA-256をJSONで返します。1 root当たり2分、2,000 project、20 GiB、200,000 filesを上限とします。

```powershell
npm run migration:legacy-projects:plan -- --source-projects <旧projects絶対path> --destination-projects <新projects絶対path>
```

出力された`planSha256`とproject名・衝突・除外内容を確認してから、同じrootに明示適用します。applyは候補Projectだけを新規コピーし、衝突先を上書きせず、旧sourceも変更しません。内容hash検証が終わるまで新Projectを一覧から隠します。書込み前にplanを再走査しhashが変わっていれば拒否します。

```powershell
npm run migration:legacy-projects:apply -- --source-projects <旧projects絶対path> --destination-projects <新projects絶対path> --apply --expected-plan-sha256 <planSha256>
```

各Projectは個別に検証・公開します。途中失敗時に公開済みProjectは残り、sourceも保持されます。再度planを実行すると完了済みのProjectは衝突として表示されます。自動rollbackはなく、書込み前にsourceを保持できるバックアップとして扱います。実利用者rootではまだ実行していません。

apply processが強制終了してProject内に移行中markerが残った場合は、通常plan/applyは安全のため停止します。markerのowner tokenを読み、表示されたPIDのprocessが終了済みであることを確認してから、Project名とtokenを明示して、その未完了コピーだけを回復削除します。processが生存中、token不一致、symbolic link/reparse/special fileを含む場合は拒否します。公開済みProjectはこの回復コマンドで削除しません。

```powershell
npm run migration:legacy-projects:recover -- --destination-projects <新projects絶対path> --recover-incomplete --project-name <Project名> --expected-owner-token <marker内token>
```

smoke共通runnerは通常laneを4分、GUI laneを3分30秒、配布laneを9分、証拠整理を30秒で制限します。配布lane内部はbuild 6分、GUI smoke 2分です。期限超過時はWindows process treeまたはPOSIX process groupの停止完了を待ち、確認できないときは成功扱いにせずcleanupを拒否します。

旧Project dataのdry-run、stale plan拒否、copy-only apply、source保持、destination hash検証を、通常suiteから分離したプロセス統合smokeで確認します。合成source・destinationだけを使い、終了後にGUID所有領域を検査して削除します。このsmokeはWindows/macOS/LinuxのCI matrixで反復します。

```powershell
npm run smoke:legacy-project-migration
```

Node lifecycle契約テストはElectron ready後の起動、起動失敗の記録、終了前の管理プロセス停止と停止失敗時の終了、Window資源解放、Windows/Linux/macOSのclose・activate差をFake app event portで検査します。可視Electron smokeは配布版の実起動・Window操作・アプリ終了経路も確認します。

利用者向けbundleは現段階ではWindows x64の`Ataraxia.exe`だけです。`npm run package:desktop`はWindows x64以外を拒否します。`npm run smoke:packaged-electron`はGUID所有マーカー付き一時bundleを作り、CI検証用に各OS向けbundleも一時的に生成して、そのOSの実行ファイルを起動します。可視GUI smoke後に子プロセス終了・実パス・所有マーカー・再解析ポイント不在を確認して一時bundleを削除します。CI内のmacOS/Linux bundleは利用者へ提供する成果物ではありません。ほかのOS向け起動ツール、署名・installerは機能移行完了後に用意します。

NodeのQuick Request契約テストは`tests-node/domain/quick-request.test.js`、保存経路は`tests-node/projects/project-store.test.js`、Application/IPC境界は対応する`tests-node/application`・`tests-node/electron`配下で確認します。可視操作はQuick Request管理欄、Open WebUI取込preview取消、空Composerの`/`選択、型付き変数入力と取消、下書き挿入後の未送信をElectron smokeで確認します。ヘッドレスsuite成功だけで実画面操作を合格とはしません。

承認済みコマンドのMain Process Adapterを実プロセスで確認する場合は、読み取り専用の`git_status`と、Nodeでテストsuiteを起動する`run_project_tests`をRepository rootで実行します。通常の`npm test`には含めず、明示的に次を実行します。出力本文は証跡へ記録せず、終了code・所要時間・出力量・テスト件数・失敗数だけをsmoke結果へ記録します。ローカルの結果ファイルは一時出力であり、後続の証拠整理で不要なものを削除します。このlaneは有限timeoutとWindows `taskkill /T`またはPOSIX process groupによる子孫停止を検証します。

```powershell
npm run smoke:command
```

Executorの差分検証から合成Workspace上の実Process起動、Reporterとstate確定までを明示的に確認する統合スモークは次を実行します。通常Node testsではworkspace path/hash拒否をroleの`json_retry_limit`再試行内で検査し、拒否候補はcommitせず、受け入れ候補だけを再検査してcommitすることも確認します。GUID付き所有マーカーのある専用一時領域を使い、`git init`で合成リポジトリを用意し、終了後に所有確認して削除します。

```powershell
npm run smoke:executor-process
```

Project/Sessionの一覧・作成・選択と名前検索、Core workflow設定、名称変更、会話依頼の記録・描画・入力欄クリアとfocus復帰を、可視Electron Windowの実DOMから明示的な統合スモークで確認します。Project名・Session名の大文字小文字を区別しない絞り込みで、一致・不一致の行が表示へ反映されることも検査します。保存後の再読込、Escape取消、status・アクセシビリティ名も検査します。会話依頼は現状ローカルに記録するだけで、モデル実行には未接続です。GUIを表示できない環境で合格扱いにしません。テスト専用GUID領域は子プロセス終了、所有マーカー、実パス、reparse point不在を確認後に削除し、結果JSONはローカルで一時生成します。CIは各job終了時に結果をArtifactへ14日間保存します。

```powershell
npm run smoke:electron
```

## Prompt Autocompleteのloopback統合確認

Prompt Autocompleteの本番HTTP transportを実際のloopback listenerへ接続する確認は、通常suiteから分離した統合テストで実行します。要求・応答と取消によるworker解放を確認します。合成fixtureのみを使い、外部ネットワーク、GUI、KoboldCppは起動しません。通常suiteはloopback通信を行わず、権限昇格なしで実行できます。

専用loopbackテストは、最初の呼出しからloopback接続を許可する権限・環境を指定してください。遮断されるsandboxで先行実行してから再試行する運用にしません。権限を確保できない環境では実行せず、未確認として報告します。loopback許可は外部ネットワークの許可ではありません。

```powershell
pwsh -File .\tests\run_tests.ps1
```

```powershell
pwsh -NoProfile -File .\tests\run_prompt_autocomplete_loopback_integration.ps1
```

## loopbackテストの実行環境

保存された失敗記録では、Fake API listenerを起動できた一方、制限付き実行の子プロセスからのloopback要求がlistenerへ届かない、または応答を完了できず、Reporter継続テストのcompletion要求数が0件になりました。同じテストはloopback通信が許可された単独実行で合格しています。この比較は実行環境によるloopback socket制限を原因と判断する根拠です。保存記録には完全なargv、OS error code、具体的な拒否文がないため、どの低水準APIが拒否したかまでは断定しません。製品HTTP処理の不具合を示す証拠はなく、単独合格だけで他の実行条件まで検証したとは扱いません。詳細な失敗試行と証拠の所在は [実行を阻害されたコマンドの記録](../docs/COMMAND_EXECUTION_BLOCKS.md) の `CMD-BLOCK-0001` を参照してください。

テスト実行前に、対象がloopback listener、socket、HTTP fixture、またはloopback接続を行う子プロセスを使うか分類します。該当する専用統合テストは、実行コマンドとloopback限定の接続先を示して、最初の呼出しからその接続に必要な権限・環境を既存の実行許可機構で確保してから開始します。権限のない通常実行を診断目的で先行させたり、失敗後に別の権限・実行主体・シェル・経路へ切り替えて再試行したりしません。権限を確保できない場合は開始せず、環境制約で未確認と報告します。既存loopbackテストを通常suiteから分離し、通常suiteはloopback通信なしで通常権限のまま実行します。全suiteへの一括した権限付与は行いません。権限付き全suiteでは`Default unit suite does not load WPF assemblies`検査が失敗し通常権限では合格した記録があるためです。

loopback統合テストの失敗時は、listenerのbind結果、要求受信数、worker例外、子プロセス終了コード、実行権限条件を記録し、待ち時間切れだけで製品不具合とも環境拒否とも決めません。再実行が必要な場合は、失敗した権限設定を変えて試すのではなく、原因を確認し、既存の実行許可機構で適切な実行条件が確保された新しい実行として最初から行います。loopback許可は外部ネットワーク許可ではありません。

MCP stdioの通常テストはProcess PortをFakeに差し替え、許可コマンドの拒否、JSONL protocol、サイズ・時間制限、取消時の解放を高速に確認します。実Process Adapterとの接続は通常スイートから分け、テスト専用子プロセスだけを使う統合テストで個別に確認します。KoboldCpp、製品GUI、実MCPサーバーは起動しません。

```powershell
pwsh -NoProfile -File .\tests\run_mcp_stdio_process_integration.ps1
```

MCP resources/list・resources/read・resources/templates/listのStreamable HTTP境界は、明示実行するloopback統合テストで本番HTTP transportとテスト用TCP listener間の交換を確認できます。外部接続や実MCP server、KoboldCppは使いません。実行ホストがloopback接続をsandboxで遮断する場合、テストは応答なしとして失敗します。ローカル接続が許可されたテスト環境で実行してください。

```powershell
pwsh -NoProfile -File .\tests\run_mcp_resources_loopback_integration.ps1
```

通常テストは変更領域に合わせたスイートへ分割できます。利用可能な単位は `-ListSuites` で確認できます。スイートとテスト名の絞り込みを併用すると、両方に一致したケースだけを実行します。未選択ケースは実行せず、件数を表示します。

```powershell
pwsh -File .\tests\run_tests.ps1 -Suite conversation
pwsh -File .\tests\run_tests.ps1 -Suite local-model -NamePattern 'token count'
pwsh -File .\tests\run_tests.ps1 -Suite workflow,workspace
pwsh -File .\tests\run_tests.ps1 -Changed
pwsh -File .\tests\run_tests.ps1 -ChangedPath scripts/ConversationStore.ps1
pwsh -File .\tests\run_tests.ps1 -ListSuites
```

現在のスイートは `local-model`（接続・Tokenizer・音声・画像）、`workflow`（Core契約・ロール・Harness）、`conversation`（会話・セッション・履歴）、`workspace`（作業対象・添付・知識・ファイル安全）、`presentation`（GUI・WPF・テーマ）、`settings`（構成・モデル設定）、`prompts`（Prompt Inspector・macro）、`startup`（ランチャー起動）、`documentation`（資料）、`test-infrastructure`（テストコード）です。テスト名の分類に加え、`source_paths` は変更コードから影響スイートを導く依存関係です。依存先の未登録やテスト名の未分類を `Test suite catalog maps every registered test to a focused suite` が検出します。分類規則とコード依存関係は `test-suites.json` にあります。

ソース変更からスイートを導出できます。`-ChangedPath` はファイルまたはディレクトリを受け取り、登録済みの依存先から影響するスイートを選びます。`-Changed` はGitのHEADとの差分と未追跡ファイルを読み取ります。どのスイートにも結び付かないパスは、テスト範囲を曖昧にしないためエラーにします。`-NamePattern` は導出されたスイートの中でさらにテストを絞ります。

Ataraxiaのランチャービルドは `tools/Build-Ataraxia.ps1` から .NET Framework の `csc.exe` を呼び出し、テスト実行はPowerShellです。リポジトリにMakefileもGNU Make実行環境もないため、同じ依存グラフを既存の `test-suites.json` に宣言し、PowerShellランナーが利用します。依存関係の推測ではなく明示的な辺を管理する点はMakefile方式と同じです。

WPF実体化、GUI表示、実モデル、Whisper、別プロセスE2Eはそれぞれの実行境界を保ちます。`run_tests.ps1` の全件実行または `presentation` スイート実行は、非表示STAのWPF操作テストも自動起動し、その失敗をテスト結果へ反映します。変更依存から `presentation` が選ばれる実行も同じです。純粋な高速テストを `-NamePattern` で反復するときはWPF層を起動しません。画面統合が必要な変更ではGUI統合スモークも明示実行します。

変更箇所を頻繁に反復する場合は、テスト名を正規表現で絞り、選択したケースだけを実行できます。たとえばプロジェクト設定の回帰確認は次のように実行します。

```powershell
pwsh -File .\tests\run_tests.ps1 -NamePattern 'Project Core workflow preference|Core workflow toggle'
```

通常テストのcompletionとtoken countは `New-AgentDependencies -SendCompletion -CountTokens` で差し替えます。ロール出力の検証・再試行、状態遷移、結果の正規化を実モデルなしで反復し、CLI構成の受け渡しはローカルFake APIを使うプロセス境界E2Eで別に確認します。実モデルとKoboldCppの起動・通信・生成を検証する `run_koboldcpp_workflow_e2e.ps1` は明示実行する低頻度の遅い統合確認です。通常の `run_tests.ps1` からKoboldCppや実モデルを起動しません。
実モデルの確認は、設定済みのローカルKoboldCppとモデルを使う次の明示コマンドで個別に実行します。この経路は起動・通信・テキスト生成を含むため時間がかかり、通常の反復テストには含めません。IntentMatrixや複数回の反復測定は必要な評価時だけ指定してください。

```powershell
pwsh -NoProfile -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot (Get-Location).Path
```

実行環境がローカルSocket接続を拒否した場合、準備待ちを続けず権限エラーとして終了します。実モデルE2EはKoboldCppへのループバック接続が許可された環境で実行してください。

音声文字起こしの実Whisper統合も通常テストから分離しています。Windowsのインストール済み音声合成で短い合成WAVをメモリ上に作成し、指定したループバックKoboldCppの`/v1/audio/transcriptions`へ送ります。「Turn left at the next street」という既知の発話に含まれる語句を検査し、文字数と処理時間だけを出力します。音声サンプルや認識本文はファイル・ログへ保存しません。KoboldCppとWhisperモデルが既に起動済みの場合だけ明示実行します。既定 endpoint は`http://127.0.0.1:5001`です。

Push-to-Talk録音の通常テストは実マイクを開かず、Fake capture PortからPCMを注入します。WAVヘッダー・サンプル境界・60秒と10 MiBの上限・Runspaceの中断通知・メモリ内応答を高速に確認します。WinMMの実マイク取得とWhisper生成は通常テストでは実行しません。

```powershell
pwsh -NoProfile -File .\tests\run_koboldcpp_audio_transcription_e2e.ps1
```

WPFコントロールの構築・操作は、STAスレッドで実際のXAMLとAdapterを使って検証します。パラメータ入力とスピナー、テーマ色の切替、テーマ・会話文字サイズと表示幅・低モーション設定・モデル・プリセット選択、プリセット種別に応じた保存・削除ボタン状態、プロジェクト／セッションのプロンプト部品編集メニュー、会話項目とスクロール位置に応じたジャンプボタン表示、セッションの親・兄弟・子孫間の切替とキーボード順序に加え、実プロセス出力形式を使った会話ジャーニーを確認します。ジャーニーではロール進捗、途中結果、最終回答の表示、完了後の進捗停止まで接続します。会話表示設定では倍率・幅スライダーの範囲・段階・読み上げ名と、ユーザー依頼・ロール結果・最終回答への倍率反映、実体化済みカードの幅と領域変更時の再計算、低モーション時に進捗アニメーションを停止して状態欄を維持する動作を確認します。会話一覧や進捗表示をTab移動の対象から外し、初期画面の主要操作順と設定パネルの開閉によるフォーカス対象の切替も論理ツリーから検査します。ウィンドウは生成しますが表示せず、GUI実行ファイルや外部プロセスも起動しません。通常は次のコマンドで実行します。全件または `presentation` スイート実行時は `run_tests.ps1` から自動でも起動します。

最新の完了済み依頼メニューから成果物プレビューを開く経路は、非表示STAテストでメニュー対象と選択中候補IDの配送、読み取り専用TextBox、ファイル選択、未対応形式を選んだ場合に読取Adapterを呼ばないことまで確認します。通常テストでは開始前／完了スナップショット差分、対象外相対パス、重複パス、依頼ハッシュ不一致、サイズ、形式、SHA-256、UTF-8、バイナリ制御文字を検査します。HTMLやSVGを含む対応ファイルもテキストとして渡すだけで、レンダラーや外部プロセスを使いません。

```powershell
pwsh -STA -File .\tests\run_wpf_control_tests.ps1
```

OpenAPI HTTP transportのloopback統合確認は、外部ネットワークへ接続せず、テストプロセス内で起動した127.0.0.1のfixtureだけを使う。必要なときだけ個別に実行する。

```powershell
pwsh -File .\tests\run_openapi_loopback_integration.ps1
```

WPFの実画面表示やAtaraxia.exeからの起動を確認するときだけ、明示スイッチを指定します。この統合テストは画面を表示し、Ataraxia.exeも起動します。環境変数では有効にできません。

```powershell
pwsh -File .\tests\run_tests.ps1 -GuiIntegration
```

ユーザータスクデータを含む既存の `projects/` はテスト対象にしません。KoboldCppの実モデルE2Eだけは、`projects/Ataraxia-e2e-<GUID>` に合成プロジェクトを作成します。このプロジェクトは成功・失敗のどちらでもE2Eの終了処理で削除し、失敗診断には `runtime/koboldcpp/e2e-*` のログだけを残します。削除に失敗した場合はE2Eを成功扱いにせず、残存パスを報告します。

KoboldCpp実モデルE2Eは通常 `configs/koboldcpp-settings.json` のポートを使います。既存のローカルサービスを妨げず別ポートで実行する場合は `-ServerPort 5101` のように指定します（1024–65535、0は設定値を使用）。この値はE2E用の一時設定だけに適用され、指定ポートが使用中なら未知プロセスを操作せず開始を拒否します。

GUIのクエリ保存はWPF非依存のPortを偽物に差し替え、タスク・セッション・会話の順序保存、書込み失敗時の補償、プロセス中断後に残った回復ジャーナルの再生、破損ジャーナルを変更せず拒否する動作を確認します。

Reporterの回答継続は明示的なヘッドレス統合テストで確認できます。実際のCLIランナーを別プロセスで起動し、completionとトークン数だけを同一プロセス内のループバックFake APIで応答します。GUI、KoboldCpp、実モデル、外部AIサービスは起動しません。合成プロジェクトはGUID所有マーカー、専用ルート、プロセス終了、再解析ポイント検査の後に削除し、実行ログだけを `runtime/reporter-continuation-e2e/` に残します。制限環境で子プロセスのループバック通信が拒否された場合、統合テストは必要なローカル実行権限で明示的に実行してください。

LM Studio SDK Tokenizerブリッジのプロトコルは、Fake SDKを一時配置する独立ヘッドレス統合テストで確認できます。Node.jsプロセスを1つ起動し、選択モデル、チャットテンプレート適用、元メッセージと文字列の計数、クライアント再利用、終了時の破棄を検証します。LM Studio GUI、実モデル、実SDK、外部ネットワークは使わず、GUID所有マーカーとパス境界を確認して一時SDK領域を削除します。このテストは実LM StudioにおけるモデルTokenizerの一致を証明しません。

```powershell
pwsh -NoProfile -File .\tests\run_lmstudio_tokenizer_bridge_integration.ps1
```

```powershell
pwsh -NoProfile -File .\tests\run_reporter_continuation_e2e.ps1 -RepositoryRoot (Get-Location).Path
```

プロジェクト固有のCoreロール連鎖を無効にした経路は、合成セッションとローカルFake APIで実CLIを起動するヘッドレスE2Eで確認できます。Coreを呼び出さず、`researcher → reporter`だけが実行され、最終回答がstateへ保存されることを検査します。

```powershell
pwsh -NoProfile -File .\tests\run_core_chain_disabled_e2e.ps1 -RepositoryRoot (Get-Location).Path
```

Fake APIに不正なReporter出力を返させる失敗経路では、CLI終了後に実行ジャーナルのRollbackと送信前スナップショットの復元を実行し、タスクと終端状態の復元、失敗依頼本文の保持を確認します。

```powershell
pwsh -NoProfile -File .\tests\run_reporter_continuation_e2e.ps1 -RepositoryRoot (Get-Location).Path -FailureMode
```

非Reporter失敗の復元は別のヘッドレス統合テストで確認します。Fake APIは最初のExecutor要求へ2ファイルの差分を返し、次のVerifier要求を不正JSONにします。実CLIプロセスが失敗した後、CLI RollbackとGUI失敗回復ユースケースを実行し、送信前の既存ファイル・新規ファイル・タスク状態への復元と、失敗依頼の保持を確認します。外部サービス、GUI、KoboldCpp、実モデルは起動しません。

```powershell
pwsh -NoProfile -File .\tests\run_non_reporter_failure_e2e.ps1 -RepositoryRoot (Get-Location).Path
```

この環境では権限制限により通常実行時の子プロセスからループバックFake APIへの接続が拒否されたため、合成APIが`127.0.0.1`だけで待ち受ける条件を確認したうえで、成功・失敗の両経路をローカル実行権限付きで実行し通過しました。GUID所有マーカー、プロセス終了、パス境界、再解析ポイントを確認できない合成プロジェクトは削除しません。

## 定型依頼のヘッドレス確認

通常テストの `Project quick requests validate and persist as reusable user input` はプロジェクト単位の定型依頼を検証し、保存・再読込、入力本文の保持、不正IDと過大入力の拒否を確認します。WPF非表示コントロール試験は選択内容がドラフトのキャレット位置へ挿入されることを確認します。

## 作業対象のローカル文書検索

通常テストの `Workspace reference retrieval ranks bounded excerpts with verifiable provenance` は英語・日本語の関連資料、無関係資料の除外、長い1行の末尾検索、出典行とSHA-256、信頼されていない参考データの表示、出力上限を確認します。`Large workspace documents supply ranked local references without changing workspace snapshots` は許可拡張子と作業対象境界、通常workspace snapshotの本文上限を超えた資料の取得、各ロールcontextへの参照追加、同一内容・依頼時のメモリ内再利用、内容ハッシュ変更後の再取得を確認します。別テストはローカル埋め込みHTTP Adapterの要求形式、loopback拒否、応答ベクトルの順序・有限値検証、Fakeベクトルによる意味類似度検索を確認します。接続診断もFake応答でモデル一覧・Tokenizer・埋め込みendpointを通し、実モデルの意味品質は主張しません。テストは合成データと注入Adapterを使い、WPFウィンドウ、GUI実行ファイル、KoboldCpp、実ネットワークを起動しません。

Nodeの`workspace snapshot`は再帰一覧の合計entry数を100,000件に制限し、上限超過ではhash計算前に拒否します。`rejects an oversized workspace inventory before hashing or reading any file`が小さな注入上限でこの境界と先行副作用の不在を確認します。独立したworkspace inventory検索UIは旧画面・仕様には見当たらず、旧`Get-AgentWorkspaceFileEntries`はsnapshot・media・参照検索用の内部列挙です。これを利用者向け検索機能が移行済みという意味には扱いません。


## ランチャーの起動確認

`tools/Build-Ataraxia.ps1`はC#ランチャーをコンパイルし、ソースとexeのSHA-256を`launcher/AtaraxiaLauncher.build.json`へ記録します。通常テストはこの2つのハッシュ一致とヘッドレス起動確認の配線を検証します。`pwsh -STA -File .\tests\run_launcher_smoke.ps1`は実際の`Ataraxia.exe --startup-check-full`を起動し、設定・ローカライズ・View Port・セッション状態・WPFコントロールとイベント配線まで初期化したうえで、Windowを表示せず、KoboldCppも起動しない状態で終了します。同じ設定で別インスタンスが稼働中の場合は誤って成功扱いしません。

## PowerShell 7とWindows PowerShell 5.1の両対応確認

通常suiteはPowerShell 7で全件実行します。Windows PowerShell 5.1は専用の互換性レーンで、5.1固有の文章比較回帰テストと、Ataraxia.exeが5.1を選択した状態での完全初期化を確認します。通常のヘッドレスsuiteからは外部PowerShellやAtaraxia.exeを起動せず、両環境を横断する明示実行テストだけが子プロセスを起動します。

両バージョンを続けて確認する場合はPowerShell 7から実行します。

```powershell
pwsh -File .\tests\run_dual_powershell_tests.ps1
```

可視GUIを含む統合スイートもPowerShell 7で実行する場合:

```powershell
pwsh -File .\tests\run_dual_powershell_tests.ps1 -GuiIntegration
```

この入口は、PowerShell 7の全件suiteが成功した後にWindows PowerShell 5.1の互換性レーンを実行します。5.1側はテスト専用の合成設定とGUID付き一時ユーザーデータを使い、`PATH`をWindows PowerShell 5.1とWindows標準ディレクトリだけに一時限定してからランチャーを起動します。起動済みユーザー設定やプロジェクトデータへテスト結果を書き込みません。

GUI統合スイートには、存在しない設定ファイルを渡して起動失敗を発生させるケースがあります。終了コードと `%LOCALAPPDATA%\Ataraxia\logs` 配下のログを検査し、プロセスがダイアログ待ちで停止しないことを確認します。テストが作成した一意なログだけを、プロセス終了後に内容と保存場所を確認して削除します。

起動失敗やGUI例外のログを修正依頼に添付する場合は、配布版では `Ataraxia.exe --collect-diagnostics`、ソース作業環境では次のコマンドで診断ZIPを作ります。Electron起動ログと許可済みの旧GUIログ、内容一覧、SHA-256を含み、設定やプロジェクトデータは含めません。共有前にZIPの内容を確認します。Workflowの開始・完了Roleと失敗コードは配布版の `Ataraxia.exe --diagnose-workflow` またはソース版の `npm run workflow:diagnose` で調べられます。どちらも会話本文や例外メッセージを出力しません。

```powershell
node .\scripts\collect-diagnostics.js
```

## MCP Streamable HTTPのloopback統合確認

MCP Streamable HTTPのloopback統合smokeはNode通常suiteから分離している。実際の`127.0.0.1` HTTP listenerとNode `fetch`の間でtools/list、tools/call、session終了を確認する。結果JSONはローカルで一時生成し、CI Artifactへ保存する。

```powershell
npm run smoke:mcp-http-loopback
```

## Workspace意味検索のloopback統合確認

選択中の接続profileにEmbedding model IDが設定された場合のHTTP batch境界を、合成Embedding応答を返すIPv4 loopback listenerと実Node `fetch`で確認する。最大32件batch、入力順序、指定endpoint、listener終了を結果JSONに記録する。外部通信は行わない。loopback実行権限を得られない環境では開始せず未確認とする。

```powershell
npm run smoke:workspace-embedding-loopback
```

このsmokeはtoolsに加え、resources/list、resources/templates/list、resources/readの実HTTP往復を検査する。

メディア連携のNode契約テストは通常の`npm test`に含まれます。音声認識のHTTP境界はloopback限定の実通信レーンとして分離しています。IPv4 `127.0.0.1`だけに一時listenerをbindし、外部接続は行いません。必要なloopback実行権限を得られない環境では実行せず未確認と記録します。

```powershell
npm run smoke:audio-transcription-loopback
npm run smoke:electron
```

Windows可視Electron smokeのメディア経路は合成ファイル、Fake Completion、Fake Web Audio captureを使います。実native picker、実マイク権限・音声入力、実KoboldCpp/vision modelを証明するものではありません。

## テスト証拠の保持と削除

`tests-node/evidence/`はリポジトリ内に残さない一時directoryで、現在のcheckoutには存在しません。`npm test`／`npm run smoke:*`は実行時に結果を一時生成し、ローカル実行の終了時に既知の生成物と空directoryを削除します。受け入れ根拠はテスト結果と継続実行のCI結果として提出します。CIは反復実行ごとのテスト結果Artifactを14日間保存しますが、これはローカルcheckoutへdirectoryを残す設定ではありません。未知のファイル、directory、symbolic linkは安全のため自動削除せず、残った場合は手動確認が必要です。詳細は[証拠保持方針](../tests-node/EVIDENCE_RETENTION.md)を参照してください。
