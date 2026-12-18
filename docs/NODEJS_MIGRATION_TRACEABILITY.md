# Node.js移行の機能対応台帳

## 目的と扱い

この台帳は、PowerShell/WPF版の機能・操作・検査資産をElectron/Node.js版へ漏れなく結び付ける。製品の要求正本は [`REQUIREMENTS.md`](REQUIREMENTS.md)、現行動作の正本は [`SPECIFICATION.md`](SPECIFICATION.md)、段階と受け入れ条件は [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) の `MIG-07`～`MIG-19` とする。この台帳は機能を新規要求したり、未実装を受け入れ済みにしたりしない。

移行中は既存仕様節、テストsuite、GUI操作をそれぞれ出典として追跡する。旧動作の削除・置換は、対応するElectron側の操作から最終状態まで検証でき、データ・安全境界・ログも確認した後に限る。対象外と判断する場合は、その機能名、根拠、影響、ユーザー可視差を行単位で記録する。

ローカル実行の一時結果は終了時に整理し、生成物を除いた後に空となる`tests-node/evidence/`も削除する。この台帳の件数・操作結果は当時の作業記録であり、checkoutに一時証拠ディレクトリを残さない。CIはNode suiteとsmokeを反復し、run中に作成したテスト結果を個別Workflow Artifact（14日保持）として提出する。CI Artifactはcheckoutへ恒久保存する資料ではない。

## 旧GUIの機能別整理

2026-12-17に旧起動経路・検査・現行実装を照合した。以下の単位は旧コードの即時削除対象ではない。旧起動スクリプトからの参照と旧検査の依存が残っている。

| 機能 | 旧実装と参照 | 現行の責務と検証 | 削除条件 |
|---|---|---|---|
| 設定検索 | `scripts/adapters/WpfSettingsSearchAdapter.ps1`。 `scripts/Start-AtaraxiaGui.ps1` が結線し、`tests/run_tests.ps1` と `tests/run_wpf_control_tests.ps1` が検査する。 | `src/electron/settings-search.js` と `project-ui.js`。 `tests-node/electron/settings-search.test.js` で検索先、複数一致、解除、フォーカスを検査し、表示・非表示GUIでも操作する。 | 旧入口の結線と旧suiteの利用方針を整理するまで保持する。旧版の例外通知経路と現行の失敗表示を同一とみなさない。 |
| セッション分岐一覧 | `scripts/adapters/WpfSessionBranchMapAdapter.ps1`。旧起動スクリプト、`tests/run_tests.ps1`、`tests/run_wpf_control_tests.ps1`、`tests/test-suites.json` が参照する。 | `src/electron/session-branch-map-renderer.js` と `project-ui.js`。 `tests-node/electron/session-branch-navigation-ui-contract.test.js` とGUIスモークで階層、取消、明示的な切替を検査する。 | 旧入口・STA検査・変更パス選択の参照をまとめて見直すまで保持する。 |

削除を実施する場合は、各参照とCIの旧suite利用を再検索し、現行の単体・GUI検査を再実行する。旧経路を復旧する際は、削除したAdapter、起動時の読込み、旧検査とsuite登録を同じ変更単位から復元する。残る旧GUI機能の監査は継続する。

## クロスプラットフォーム継続テストの設定と履歴

2026-12-10 `package.json`へ`smoke:*`を追加した際にworkflowへの登録を忘れると、特定OSだけ継続suiteから漏れるため、platform CI coverage契約testを追加した。現在登録された全smoke script、Windows/macOS/Linux、Node 22.x、Linux Electron runtime/GUI/packaged GUIのXvfb経路、14日Artifact保存をNode suiteから照合する。全Node suiteは1,186/1,186成功、失敗0、skip 0。ローカル証拠はrunner終了後に整理され、`tests-node/evidence/`は残っていない。契約testはworkflow sourceを検査するものであり、remote GitHub Actionsの各OS laneが実行された証拠ではない。remote run結果と他OSの実行成功は引き続き未確認。

`.github/workflows/node-platform-tests.yml` はpushとpull requestごとにNode 22.x・24.xのWindows・macOS・Linux matrixでlockfile install、`npm test`、全`smoke:*`レーンを実行する。Electron runtimeとGUI smokeは各OSで起動し、LinuxではXvfb内で実行する。Windows専用PowerShell 7 jobは旧移行suiteの参照に限り、Windows PowerShell 5.1と削除済みroot `Ataraxia.exe`を起動する互換レーンは2026-12-15に廃止した。各Node platform jobはrun中に`tests-node/evidence/`を生成し、その内容を14日間のArtifactとして保存する。smoke間の証拠整理では当該runの出力を保持するが、job後のcheckoutには残さない。

動作の根拠はworkflowの個別run結果と添付Artifactで確認する。ローカルで一度成功した結果、workflow定義だけの存在、未実行runは継続動作の保証として扱わない。WindowsでのElectron runtimeとGUIの過去の単発成功は機能調査の証拠であり、継続的な保証を示さない。公開されている[GitHub Actions run #2](https://github.com/z0w1non/Ataraxia/actions/runs/48318871438)はcommit `4e53b67`でWindows/macOS/Linuxの全Node jobが`npm test`段階で失敗している。ログ本文は認証なしでは取得できず、run画面だけでは原因を断定できない。このcheckoutのHEADは`8645036`であり、同commitのsource GUI・配布GUI・Node suiteの結果をremote runの合格とはみなさない。現在のcheckoutでは当時のEnglish locale timeout契約不一致を修正済みで、Node 22.15.0の`npm test`が1,546/1,546成功しているが、修正後remote runは未確認である。3 OSの修正後反復結果、Artifact内容の監査、実モデルE2E、全推移依存noticeの完全性は未確認のまま扱う。必須jobが失敗・未実行なら、その対象を合格扱いせず、同じレーンを修正後に再実行する。

2026-12-10の[GitHub Actions run #3](https://github.com/z0w1non/Ataraxia/actions/runs/48540840014)もcommit `8645036`で失敗している。公開サマリーではWindows/macOS/Linuxの各Node jobが`npm test`工程で失敗し、Windows PowerShell参照jobも失敗した。ArtifactはNode 22.xの3 OS分のみで、workflowにNode 24.x matrixはまだなかった。ログ詳細はGitHub sign-inを要求するため直接取得できないが、同commitの再現でNode suiteの契約testが70秒を要求する一方、GUI smoke runnerの期限は45秒という不一致を特定した。このtest不一致は現行作業ツリーでrunnerの実期限に沿うよう修正し、Node全suite 1,562/1,562成功を確認した。別の一時checkoutでPowerShell 7/Windows PowerShell 5.1参照laneも成功しており、remoteの旧lane failureは互換性testの失敗を示さない。run時点ではActions v4にNode 20 runtime deprecation警告も記録されていた。現在の未commit作業ツリーではNode 22.x/24.x matrixとActions v7へ更新済みだが、修正後のremote反復結果は未確認である。

今回、KoboldCppの実行境界に対する`smoke:koboldcpp-process`を追加した。合成Node子プロセスを実際にspawnし、`127.0.0.1`の`/api/v1/model` readiness、Applicationのrunning状態、SIGTERM停止、停止後のlistener閉鎖と`ECONNREFUSED`を一連で検査し、接続試行・応答・終了状態・ライフサイクルイベントをJSON証拠にする。Windows Node v22.15.0でこの専用laneを実行し、全項目を確認した（当時の実行証拠ファイルはローカル削除済み）。CI matrixにも登録した。これはKoboldCpp本体・モデル・GPUの動作証拠ではなく、実KoboldCpp未確認範囲を置き換えない。remote CIでの反復結果とArtifact回収は未確認である。

CI checkoutに証拠ディレクトリは含めない。`npm test`とsmoke wrapperが必要な時点で`tests-node/evidence/`を作成し、symlinkでない通常ディレクトリであることを確認してからアクセスする。終了時はローカル実行なら生成物と空ディレクトリを削除し、Artifact保存を有効にしたCI runではArtifact回収まで証拠を保つ。回帰testはこの起動前提、全smoke laneのworkflow登録、各suite実行のTAP証拠保存を確認する。最新の全suiteは662件成功（当時の実行証拠ファイルはローカル削除済み）。

2026-12-07、MIG-09/MIG-10/MIG-14のSession固定・未読・アーカイブ操作をElectronへ接続した。boolean値をDomainで検証し、StoreはSession metadataの他項目を保持して書き換え、`updated_at`を変更しない。信頼済みMain IPC/Preload経由でSession行の固定・解除、未読・既読切替、アーカイブ・復元をRendererへ接続した。未読行は表示文字とアクセシブル名で識別し、開くと既読にする。アーカイブ済みSessionはプロジェクト別の折りたたみ欄へ移り、検索結果から選択可能である。既定・範囲外boolean、未読化、選択時の既読化、アーカイブ移動・復元、既存status/priority/tag保持、`updated_at`不変をDomain/Application/Store/IPC testsとWindows可視操作で確認した。`npm test`: 753件中752成功・0失敗・1 skip（Windows sandboxがsymlink fixture作成を拒否）。`npm run smoke:electron`はWindows可視Electron上で固定・未読・既読化・アーカイブ・検索・復元を確認し成功。`npm run smoke:packaged-electron`は実配布Windows x64 `Ataraxia.exe`とChromiumで成功し、ASAR 1,046項目、診断回収、Workflow診断、一時bundle cleanupを確認した。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。ローカルテスト証拠と一時bundleは終了後に整理され、`tests-node/evidence/`は存在しない。グローバル「最近のセッション」一覧とpinned/unread順位・未固定既読件数の制限、macOS/Linuxの画面、remote CI反復は未確認である。全移行は継続中。

2026-12-07、MIG-09/MIG-10/MIG-14のグローバル最近一覧をDomain/Application/IPC/Preload/Rendererへ接続した。最終user_query時刻で降順化し、pinned+unread、pinned+read、unpinned+unread、上限付きunpinned+readの順に並べる。アーカイブ済み・依頼履歴のないSessionは除外し、既定件数上限は5、0件なら固定・未読だけを残す。domain/application/IPC/bridgeの対象test 43件が成功し、全suiteは758件中757成功・失敗0・1 skip（Windows sandboxがsymlink fixture作成を拒否）。Windows GUI smokeは会話・セッション前段を通過した後、会話分岐・取り込み工程で90秒超過し、最近一覧描画・選択まで到達しなかった。原因箇所を特定するためtraceを追加したが、GUI受け入れは未達である。`tests-node/evidence/`はsmoke wrapperが生成結果を回収後に削除し、実行後に存在しない。次の受け入れ条件は同じWindows可視画面経路で全会話smokeを完走し、recent順位・上限・項目選択を確認すること。クロスOS CIの反復結果は未確認である。
## 現行機能仕様からの移行先

### 2026-12-07 MIG-12 workspace参照検索のNode接続

workspaceのbounded text readerをNode file adapterへ追加し、symlink skip、UTF-8/BOM処理、binary・不正UTF-8拒否、file/total/entry上限、snapshot hash不一致の除外を検査する。PDF.js 6.5.438を遅延ロードし、4 MiB原本、512ページ、設定済み抽出byte上限を適用したページ単位のテキスト抽出を追加する。Node標準ZIP処理とfast-xml-parser 5.12.1でEPUBのcontainer/OPF/spine/XHTMLを検査し、spine順本文と章内メンバー出典を抽出する。DTD/ENTITY、逸脱・重複path、CRC不正、過剰展開を拒否する。PDF/EPUB抽出失敗時は本文・パスを出さず拡張子だけ記録する。`.npmrc`でPDF.jsの任意native Canvas依存を省き、Windows Node 22.15.0上でPDF/EPUB抽出testが通ることを確認。workflow Applicationでは`core`、`router`、`context_compressor`、`session_namer`、`reporter`を除くRoleに対し、goal/requestを検索語としてbounded BM25結果をuntrusted reference contextへ追加する。Windows Node 22.15.0の`npm test`は659件成功（当時の実行証拠ファイルはローカル削除済み）。所有マーカー付き合成Session/workspaceを使う明示Process統合smokeでは、合成PDF/EPUBの検索抜粋・出典配送、変更commit、許可Process、失敗時rollback、Session状態永続化、終了後cleanupまで確認した（当時の実行証拠ファイルはローカル削除済み）。後続のWindows Electron可視smokeではsandbox無効化を使わない実WindowとMain/Preload/Renderer操作を再確認した。参照検索のEmbedding、cache、明示添付は当時未移行だったが、Embedding経路は本台帳の「2026-12-07 MIG-12意味検索接続」で追加した。この記録時点では明示添付・inventory検索が未確認だった。明示添付は本台帳末尾の後続記録でNode/Electronへ接続した。inventory検索、利用者workspaceと実モデルの意味品質、macOS/Linuxは引き続き未確認で、旧PowerShell実装の撤去条件を満たさない。

### 2026-12-07 MIG-12 意味検索接続

Domainに非同期cosine類似度検索を追加し、正規化vector寸法・有限数・zero vector、類似度閾値、Embedding chunk上限、既存の出典とUTF-8 context byte上限を検査する。Platform Adapterは選択profileに明示されたEmbedding model ID/pathへloopbackだけでHTTP POSTし、最大32入力ずつbatch化、入力順序、30秒timeout、redirect拒否、response byte上限、vector寸法とindexを検証する。Workflow Applicationはactive profileにEmbedding設定がある場合だけこの経路を使い、同一source hash・query・profile・limitsに対する結果を最大64件cacheする。設定がない場合はBM25を保ち、明示Embedding要求の失敗は部分結果・BM25へ暗黙に置き換えない。Windows Node 22.15.0のNode suite 672件成功。synthetic IPv4 loopback smokeで33入力を32+1 batchとして実HTTP `fetch`し、vector順序とlistener終了を確認。専用laneをpackage scriptとWindows/macOS/Linux CI matrixへ登録した。Electron 45.6.1/Chromium 156.0.8078.129の可視runtime smokeと既存GUI smokeも、sandbox無効化なしの承認済みWindows desktop実行で成功。通常隔離shellではruntimeが終了値2147483651、可視Windowなしで失敗し、desktop権限経路との差を確認した。実利用者profile/modelでのEmbedding品質・timeout/HTTP失敗実環境、remote CI反復結果、他OS画面は未確認。現在の追加範囲はEmbedding transport/retrieval/cacheであり、MIG-12全体や全面移行完了を意味しない。

### 2026-12-06 の進捗

MIG-15からProject Quick Requestの縦切りを移した。既存契約を保つDomain validator/parser/expanderは64件、ID、名前、UTF-8本文、control character、system macro、全14型、必須/default/選択肢/数値step、最終本文サイズを検証する。Open WebUI Prompt JSONは4 MiB上限、safe command、重複拒否、SHA-256由来ID、metadata無視で統合previewを作り、保存操作まではproject.jsonを変更しない。Storeは不正catalogを他のproject設定から分離し、設定更新時に他フィールドを保持してatomic saveする。IPC/Preload/Rendererではproject別catalog編集、preview取消、空Composerの`/`選択、共通typed-field dialog、取消後の不変性、利用者確認済み値の下書き挿入まで配線した。合成テスト8件を追加し、`npm test`は235件成功。可視Windows smokeで同操作経路を実行し、picker、dialog取消、下書き挿入、送信なし、project rename後の保存を確認。最新証拠は（当時の実行証拠ファイルはローカル削除済み）。一時合成データの掃除も成功。Quick Request以外のMIG-15機能は未移行。SillyTavern取込は後続段階で実装済み、Msty取込はDomain変換・filesystem reader・Application preview/saveまで移行済み。Electron folder picker/IPC/UIとProject Store統合が未接続。

MIG-15のSillyTavern Prompt Manager presetについて、default `prompt_order`選択、互換system promptの抽出、既定macro、unsupported macro除外、ID安定化、有効状態・順序・全workflow role割当をDomainへ移した。共通prompt component検証、同じpresetを再取込した場合の決定的ID更新、review・cancel・saveのApplication orchestration、project/session componentの原子的保存とworkflow taskからの利用可能role ID集約を実装した。さらに4 MiB上限file picker adapter、Main composition、信頼済みIPC/Preload、project/sessionの取込ボタン、編集可能なレビューdialog、確認後のみ保存するRenderer経路を接続し、IPCでtrusted senderを検証する。実行時はproject/session catalogを明示Portで読み、Domainの決定的な組立規則によりenabled・対象role・order・ID順を適用する。Node単体suiteは310件成功。Windows可視Electron smokeでは合成presetのレビュー表示、取消後の未保存、編集確認後のproject保存、rename後の内容読戻し、session対象previewと取消を検証した。証拠は（当時の実行証拠ファイルはローカル削除済み）。Electron 45.6.1、同梱Node 24.23.0、Chromium 156.0.8078.129を使い、GUID所有の合成user-data/project/sessionの掃除も成功した。通常の制限実行環境では製品起動と最小Electron windowの両方が`2147483651`で終了するが、実デスクトップ権限で同じ最小windowと可視GUI smokeが成功した。比較証拠は（当時の実行証拠ファイルはローカル削除済み）。file pickerの実native dialog、実local model通信、macOS/Linuxは未確認であり、MIG-15全体の受入れではない。

MIG-14のGUIテーマを追加移行した。versioned light/dark palette、色形式、文字コントラストをDomainで検証し、Applicationが`system`/`light`/`dark`を管理する。選択値は既存`config.json`を保ったまま原子的に保存し、Electron `nativeTheme`のsystem変更とRenderer CSS custom propertiesへ接続した。テストはDomain/Application/Renderer/IPC/Preloadの計7件を追加し、`npm test`は227件成功。`node --check`と`git diff --check`も成功。可視Windows Electron smokeでテーマ選択、CSS palette適用、設定永続化を確認。最新証拠は（当時の実行証拠ファイルはローカル削除済み）。OS theme変更イベントとmacOS/Linuxは未確認。

MIG-10のSession分岐を追加し、選択したuser queryまでの会話・task/state・workspace・prompt/profile時点情報を新Sessionへ複製する。過去の依頼は検証済みcompleted snapshotを必須とし、最新依頼だけは現在状態から分岐できる。リンク・非通常ファイル・case-insensitive衝突・容量超過・journal・活動中Sessionを拒否し、stagingからrenameで公開する。分岐UI/IPC、snapshot candidateとの関連付け、workflow開始前のbase snapshotとReporter回答後のcompleted snapshotも接続した。Fake filesystemおよびApplication/IPC契約を含む`npm test`は220件成功、`node --check`と`git diff --check`も通過。今回の最新`npm run smoke:electron`は終了コード`2147483651`でMain起動前に終了し、GUI分岐経路は未確認。診断artifactは（当時の実行証拠ファイルはローカル削除済み）。活動lockは単一Main内のregistryのみでプロセス間排他と強制終了回復は未実装。従ってSession分岐を受け入れ済みとはしない。

MIG-14の検索縦切りとしてquery parserをDomain、一覧と会話の読取をApplication、呼出し境界をIPC/Preload、結果表示をRendererへ配置した。全語一致、OR、引用句、Unicode wildcard、tag/project/pinned/archived filter、case mode、256文字・16語・8群上限を実装し、不正構文は本文を読まず空結果とする。title/tagまたはProject名で先に一致したセッションはconversation読取を省略する。タグはSession metadataの任意配列として読み書きする。

続いてModel Settings ApplicationとRendererフォームを接続し、profile ID・loopback host・endpoint/tokenizer/embedding/media契約と既知parameter範囲を保存前に検証する。profile追加・編集・削除は保存成功後に反映し、最後のprofile削除を拒否し、削除時は残る先頭profileを選択する。接続診断ApplicationとNode Adapterを追加し、loopback `/v1/models`、設定済みTokenizer、任意Embeddingをtimeoutと応答byte上限付きで検査する。LM Studio SDK tokenizerもNode Adapterへ移し、loaded modelの照合、chat template適用、token count、timeout、client disposalを実装した。Fake API/SDKで正常系、欠損Model ID、契約不正、応答サイズ超過とstream中断、Embedding、SDK root読み込み・client disposalを確認した。実loopback/API通信は実行していない。現在のNode suiteは209件成功。profile CRUDと設定永続化の既存Windows GUI証拠は （当時の実行証拠ファイルはローカル削除済み）。接続診断UIを含むsmokeはElectron起動直後に`2147483651`で終了。スモーク診断で子stdout/stderrの双方を保存するようにしたが、stdoutは改行のみ、stderrと起動ログは空で、可視画面も未確認。Electron本体の通常起動も`--version`単独で`-2147483645`終了を再現した（`--no-sandbox --disable-gpu`付きの版表示は成功したが、受け入れ条件を変えるためGUI検証には使用していない）。最新証拠は （当時の実行証拠ファイルはローカル削除済み）。Electron 45.6.1、Node 24.23.0、Chromium 156.0.8078.129。実Tokenizer/Embedding、実LM Studio SDK serviceも未確認。

MIG-11の追加縦切りとして、Completion送信前に実トークン数と応答予算を含むcontext上限を検査し、超過時に設定済み`context_compressor`を使って圧縮・再計数し、圧縮要求自体が予算を超える場合はUnicode grapheme境界でトークン数を均衡させて分割し、逐次圧縮して再結合する処理をNode Applicationへ移した。圧縮進行がなければ対象Completion前に拒否する。さらに段階開始時に蓄積したロール結果を`trigger_tokens`で計測し、超過した場合は`target_tokens`を指定して要約し、stateへ保存して後続ロールの`context_summary`へ渡す経路も移した。token count portの欠落・異常・不正値ではCompletionを送らず失敗する。KoboldCpp tokenizer APIとLM Studio SDK tokenizerをNode Adapterで接続し、HTTP入力・応答のサイズ、loopback制約、timeout、限定再試行を検査する。偽Adapterの拒否・圧縮・再計数・各protocol契約テストを含むNode suiteは203件成功。実モデルによる圧縮品質と実tokenizer接続は未確認。

接続診断の可視UI・実loopback、実Tokenizer/embedding/LM Studio SDK service呼出し、全query構文の可視UI、テーマ切替の可視操作、composer/添付、会話編集・分岐、他の既存操作、macOS/Linux実画面は未確認でありMIG-13/MIG-14は継続中。context圧縮の実モデル挙動、圧縮後の情報保持、Coreから全工程を通したcontext予算の実証もMIG-11の未確認項目である。

2026-12-06にNode suiteを再実行し203件すべて成功した。Electron 45.6.1の引数別起動診断では、`--version`が終了値2147483651、`--no-sandbox --version`が成功、`--disable-gpu --version`が同じ異常終了となった。これはsandbox初期化の関与を示唆するが、根本原因の確定ではない。sandboxを無効にした実行は製品・GUI受け入れに使わない。WSL `--status`と`--list --quiet`はどちらも`Wsl/E_ACCESSDENIED`となり、この環境からLinux suiteを実行できなかった。従ってNodeの現行suite成功をLinux互換性の証拠とは扱わず、MIG-18の正式なLinux/macOS環境検証を未確認として保留する。詳細は[KNW-031](ENGINEERING_KNOWLEDGE.md)を参照。

MIG-10の小さな縦切りとして、Reporter完了時に依頼entryへactive response candidateを追加し、お気に入り追加・解除をDomain検証、atomic Store、Application、信頼済みIPC、Preload、Rendererボタンまで接続した。候補のID・本文・作成時刻・favorite状態を保持し、操作後は同じボタンへfocusを戻す。候補比較・選択、snapshot/manifestとの連携、改訂履歴、過去turnからの分岐、import済み候補は未実装であり、今回の操作はElectron起動失敗により可視確認できていない。

MIG-10のsnapshot移植として、Application StoreにSession workspaceの走査、task/state/conversation Blob捕捉、turn Manifest保存を実装した。session pathからworkspaceと`turn-snapshots/blobs`を解決し、symbolic link、workspace外path、非通常ファイル、10,000件超、512 MiB超を拒否する。全workspace fileのpreflight後に相対path順でSHA-256を計算し、重複内容は同一Blobにまとめる。Node filesystem adapterはbyte上限付きstream copyを一時ファイルへ完了させ、hard linkのatomic creationで既存Blobを上書きせず確定する。Manifestはsession ID、依頼index/hash、stage/revision、task/state/checkpoint conversation hash、prompt/profile/generation/knowledge evidence snapshot、Reporter candidate data、workspace file hash/sizeを持ち、Domain契約で検証する。base/completed/checkpointの実Filesystem保存、同一Storeの並行revision採番を確認した。read-only選択ではcurrent conversationの依頼とManifestを照合し、全参照Blobのhash/size、checkpoint会話を検証する。テストでBlob改変が拒否されることも確認した。全suiteは209件成功。processをまたぐSession lock、孤立Blob回収、全Manifest参照整合性監査、candidate conversationへのcommit、snapshot復元時のstage・rollback、GUI接続は未実装であり、snapshot機能完了の証拠ではない。

2026-12-07、SPECIFICATION.md「会話スナップショットの整理」に基づき、同一依頼の再試行`base`を新規保存した後、Session内の全snapshot ManifestとBlob参照を検証し、検証が通った場合だけ旧`base` Manifestと未参照Blobを整理するApplication処理を追加した。別依頼、completed候補、名前付きcheckpointの参照Blobは保持する。manifest／Blob監査が拒否された場合に旧baseを保持する実Filesystem回帰も追加した。Windows Node 22.15.0の全suiteは662件成功（当時の実行証拠ファイルはローカル削除済み）。空き容量の事前検査、実Electron画面、複数OSでのsnapshot動作は未確認であり、MIG-10を完了扱いにしない。

2026-12-07、snapshotの各新規Blob書込み前に注入可能な空き容量照会を実行し、Blobサイズと16 MiB予備量を確保できない場合はmanifest確定前に拒否する処理を追加した。Node filesystem Adapterは`statfs`の利用可能block数をBigIntで返す。実Filesystem testは必要量より1 byte少ない場合の拒否とBlob／manifest無変更、必要量ちょうどの受入を検証した。Workflowのbase snapshot失敗はモデル実行前にSessionをfailedへ更新し、診断hookへエラーを渡す。Mainは容量・必要量をユーザー本文なしでログに記録し、GUIは不足／照会失敗とログ位置を表示する。差し替え可能容量port、diagnostic logger、Workflow契約testを追加した。画面メッセージはPresentation純関数へ分離し、ログ失敗・fallback・無関係エラーを含む3契約testを追加した。Windowsの可視Electron/Chromium基盤smokeは成功（当時の実行証拠ファイルはローカル削除済み）。Renderer変更後の可視Windows GUI smokeも成功し、全機能の既存操作・保存・Fake Role workflowを再確認した（当時の実行証拠ファイルはローカル削除済み）。この段階のWindows Node 22.15.0全suiteは666件成功（当時の実行証拠ファイルはローカル削除済み）。容量不足をGUIから実注入する操作、空き容量競合後の実書込失敗、他OS runnerは未確認。

`SPECIFICATION.md` の見出しは移植する契約を見つけるための出典であり、同じ説明を本表へ複製しない。

2026-12-06のMIG-15回答改訂vertical sliceとして、loopback HTTPだけに送る限定prompt、入力とモデル出力の上限、最新完了済みuser turnおよびactive candidateの照合、確認まで保存しないpreview、取消、stale source拒否、確認後の編集済み候補保存とsnapshot captureをNode/Electronへ接続した。candidateには改訂処理metadataとsnapshot参照を保持し、Reporter結果と元候補は維持する。信頼済みIPC/PreloadとRenderer操作を追加し、対象test 33件、全suite 246件が成功。可視Windows smokeで取消・focus復帰・編集・保存・Reporter保持を確認し、snapshot参照をrename後に読み戻した。証拠は（当時の実行証拠ファイルはローカル削除済み）。Fake completionのため実local model通信・品質は未確認で、MIG-15全体の移行完了を示す証拠ではない。

2026-12-06のMIG-10会話exportの縦切りとして、JSON、Ataraxia JSONL、学習用JSONL、テキスト、Markdown、CSVを純粋なDomain変換へ移した。候補と親entry、state内role結果の保持、未回答を学習用データへ含めないこと、CSV引用と表計算式の無害化を契約testで確認した。指定Session IDの保存内容をコピーでき、保存先選択、形式別拡張子、portable filename、リンク拒否、明示的な上書き確認、UTF-8 atomic file saveも実装した。可視Windows smokeではSession行から全6形式をclipboardへコピーし、JSONファイルを保存してsession IDと会話本文を読戻した。全suite 262件成功。Fake Roleのため実モデル呼出しはない。証拠は（当時の実行証拠ファイルはローカル削除済み）。全形式の実画面ファイル保存、上書き確認の対話操作、会話importは未確認または未移行。

2026-12-06のMIG-10会話importとして、Ataraxia JSON/JSONL、SillyTavern JSON/JSONL、ChatGPT JSON/公式ZIP、Claude、ChatbotUI v1、LibreChat、Open WebUI JSONをNode Domainへ移した。Claudeは順序・時刻、text blockと旧flat textを保ちthinking/tool内容を除外する。ChatbotUIはversion 4と`history[]`を検査しuser/assistant/system本文を保つ。LibreChatはID・親参照・循環を検証し、flat/recursive graphの最後の終端枝を選ぶ。Open WebUI標準・legacy形式は`currentId`の親枝を復元し、tags・pinned・archivedだけをSession metadataへ移す。Session metadataも会話と同じstaging Sessionへ保存する。会話の`import_metadata`はApplication viewで保持する。Open WebUI export配列に異形式・未対応recordが混ざるケースを追加し、拒否を確認した。ChatGPT ZIPは最大256 MiB、4096項目、一意な`conversations.json`、展開後16 MiB、ZIP CRCを検証し、ディスクへ展開せずNode標準`zlib`で読み込む。対象形式・欠落・重複・破損・上限をPlatform/Adapter testsで検証した。全suite 292件成功。可視Windows smokeではOpen WebUIの2候補から選び、取り込みSessionの本文・source metadata・tags `smoke/imported`・pinned・archivedを読み戻した。最新証拠は（当時の実行証拠ファイルはローカル削除済み）。Claude、ChatbotUIについても別の可視Windows smokeを実施済み。Fake file selectionのため実native Open dialogは未確認。ZIP対応後の可視Windows smokeはElectronがMain起動前にexit 2147483651となり失敗した。証拠は（当時の実行証拠ファイルはローカル削除済み）。別途Electron `--version`も同じ終了コードで終了し、当該実行では起動ログが生成されず、プロセス一覧も取得できなかったため、GUIのファイル選択とSession作成は未確認。全形式横断の異常fixtureも未確認。

| 現行仕様の節・データ | 移行段階 | Electron側で必要な証拠 |
|---|---|---|
| 用語定義・GUIコントロール配置 | MIG-07、MIG-14 | 操作語彙と配置契約を維持し、Rendererのレイアウト・アクセシビリティ属性を検査する |
| 入力、ワークフロー、ロール結果・生成予算・組込みロール | MIG-11 | ロール配列、prompt解決、schema、再試行、出力順、Reporter最終回答を契約testとFake API E2Eで照合する |
| 起動方法 | MIG-08、MIG-18 | Electron起動、設定選択、二重起動・失敗ログ、各OS配布物での通常起動を確認する |
| 設計原則と依存方向 | MIG-07、MIG-08、MIG-19 | Main/Preload/Renderer/Application/Domain/Ports/Adaptersの依存グラフ、Renderer権限、旧実装参照の消失を検査する |
| 作業対象の変更とコマンド | MIG-12 | path/hash/operation検証、allowlist、journal、rollback、拒否後の副作用なしをWindows/macOS/Linuxで確認する |
| 永続JSON一覧・プロジェクト設定 | MIG-09、MIG-10、MIG-13、MIG-15 | 各形式のfixture読込・保存往復、未知の拡張値保持、破損拒否、移行・backupを照合する |
| SillyTavern/Open WebUI Prompt取込 | MIG-15 | SillyTavernのDomain/Application/Store/file picker adapter/IPC/Preload/Rendererとrole prompt適用を接続。Node suite 310件成功。Windows可視GUI smokeで取消・編集保存・project rename後読戻し・session previewを確認。native file picker、実local model、macOS/Linuxは未確認 |
| 会話履歴・応答候補・分岐・checkpoint・snapshot | MIG-10 | branch ancestry、candidate選択、snapshot復元、blob GC、空き容量、破損時の不変性を検証する |
| 会話export（JSON/JSONL/学習用JSONL/テキスト/Markdown/CSV） | MIG-10 | 6形式のclipboard出力・Session行からのファイル保存・実ファイル読戻し・連続操作・Markdown保存取消と既存内容保持をWindows可視Electron smokeで確認済み。最新smokeは形式・対象Sessionの一致を読戻し検査。OS native pickerの実表示・実選択・上書き対話、macOS/Linuxは未確認 |
| 回答コードブロックのコピー | MIG-14 | complete fenceの抽出、文字数・block数上限、trusted IPC、Main clipboard、実Renderer操作を検証する |
| 会話import（Ataraxia/SillyTavern/ChatGPT JSON/ZIP/Claude/ChatbotUI/LibreChat/Open WebUI JSON/JSONL） | MIG-10 | regular fileのsize/UTF-8検査、parse前副作用なし、新ID・候補・親参照、各形式のrole/content/active branch、Open WebUI tags/pinned/archivedのsession metadata分離、ZIP central directory/CRC/項目数/圧縮・展開サイズ上限、複数会話選択、staging公開と保存読戻しを確認する。ChatGPT ZIPは合成2会話archiveの取消無変更、指定候補だけのWindows可視Electron・実配布GUI取込を確認。実native picker、実利用者archive、macOS/Linuxは未確認 |
| GUIテーマ・実行設定・workflow設定・KoboldCpp設定 | MIG-09、MIG-13、MIG-14 | schema/range、保存先、profile別上書き、Theme/Settings画面値と永続状態の一致を検証する |
| モデルパラメータプリセット・ハーネス設定 | MIG-12、MIG-13 | 内蔵一覧、適用、個人preset CRUD、削除確認取消、active削除後のfallback、外部JSONのreview/取消/明示保存、active設定不変、保存先、保存失敗時の補償に加え、session固有snapshotの選択・全Role適用・branch継承をNode testsと可視Windows画面で確認する |
| GUI、言語資源、system prompt、local API JSON | MIG-11、MIG-14、MIG-16 | locale引数、BOM JSONの既存読込、role IDからpromptへの解決、API contractを維持する |
| 利用者JSON修復 | MIG-10 | 承認前原本不変、backup/hash、atomic replace、競合と失敗時の復元を検証する |
| 回答読み上げ・成果物プレビュー | MIG-14、MIG-17 | 読上げ停止、read-only/inert preview、snapshot由来・hashとアクセシブルな最終表示を確認する |
| KoboldCpp取得・起動・ローカルAPI・Token/Embedding・モデル比較 | MIG-13 | digest、staging cleanup、接続profile、timeout、子プロセス終了、要求順序とモデル由来情報を検証する |
| Security Reviewer証拠、Core自由判断、合成E2E | MIG-11、MIG-12 | 期待列、生提案、正規化列、成果物、Verifier、Reporterを別指標として保存し既存合成結果と照合する |
| 会話Queue・複数モデル比較・追跡質問・Markdown・時刻・添付media | MIG-10、MIG-14、MIG-16、MIG-17 | FIFO/selection、候補の不変性、bounded Markdown、local time、media limitsを実コントロールまで検証する |
| project quick requests、prompt履歴、response評価、branch map、preview、一時会話 | MIG-10、MIG-14、MIG-15 | 選択対象、保存有無、scope、取消、read-only性をoperation testsで検査する |
| Open WebUI Notes、過去会話引用、Agent profile、Msty Library | MIG-10、MIG-15 | import parse/limit、source provenance、profile snapshot、draftへの挿入のみを検証する |
| query構文検索、応答改訂、拡大入力欄 | MIG-14、MIG-15 | syntax/error/selection、候補確定、cancel、focusとdraft同期を検証する |

## 既存テストsuiteからの移行先

2026-12-15、LTC-0232のWindows GUI分岐検査で、選択時の回答候補に対応する履歴snapshotと分岐先のtask・state・作業ファイルの一致、元ファイルとの書込み隔離を確認した。

2026-12-15、LTC-0027はCLIのFake API loopbackで部分変更後の復元を確認した。Electron GUI smokeでも合成Verifier失敗後のtask/state・既存ファイル・部分変更の復元と、同一依頼IDによる再試行を確認した。Electron構成で欠落していた基準snapshot存在確認を接続した。

| 現行suite ID | 移行段階 | 置換後の確認 |
|---|---|---|
| `all` | MIG-19 | Node.js標準testおよび分離したIntegration全件を選択し、失敗を集約する |
| `local-model` | MIG-13、MIG-16、MIG-17 | Fake local API、Tokenizer、audio/image、process adapter testsと実モデルE2E |
| `workflow` | MIG-11、MIG-12 | Core contract、role execution、Harness、restore side-effects |
| `conversation` | MIG-10、MIG-14 | persistence/application、branch、candidate、UI操作と表示値 |
| `workspace` | MIG-12 | traversal/hash/reparse、attachment、knowledge、transaction/rollback |
| `presentation` | MIG-14～MIG-17 | DOM操作・ARIA/UI Automation・Renderer IPC、focus/theme/dialogとOS別GUI smoke |
| `settings` | MIG-09、MIG-13、MIG-14、MIG-17 | JSON validation、profile isolation、storage、credentials/platform adapter |
| `prompts` | MIG-11、MIG-15 | role system prompt、macro、input projection、import/editor flows |
| `test-infrastructure` | MIG-07、MIG-19 | suite catalog、feature traceability、runner isolation、process/network gating |
| `startup` | MIG-08、MIG-18 | Electron main startup, config resolution, logs, package launch on each target OS |
| `documentation` | MIG-19 | README/spec/design/knowledge links, feature coverage evidence and unsupported scopes |

現在のテスト名とpatternを一件も落とさずにこの移行先へ割り当てる。旧PowerShellテスト名を新Nodeテストへ変換する途中で同じ振る舞いに複数名がある場合は、出典名を別名として残して一つの検証契約へまとめる。

## GUI操作対象からの移行先

[`GUI_OPERATION_VERIFICATION.md`](GUI_OPERATION_VERIFICATION.md) は現行WPF操作の84コントロール、生成要素、代表操作を記録している。Electron版では旧コントロール名だけを移すのではなく、意味のある利用者操作・状態・アクセシビリティ名・副作用を対応付ける。

| 既存操作領域 | 移行段階 | 到達状態の証拠 |
|---|---|---|
| 起動、Window、同一設定二重起動 | MIG-08、MIG-18 | main process state、表示window、startup log、重複抑制 |
| 設定、Theme、表示検索、フォント/幅/motion | MIG-14 | selected values、色、表示・focus・ARIA状態 |
| 依頼入力、keyboard、autocomplete、添付、比較 | MIG-14、MIG-15、MIG-17 | draft value、selection、明示apply/cancel、Port配送 |
| Project/Session drawer、search、status、priority、menu、preview | MIG-09、MIG-10、MIG-14 | stable IDs、保存先、対象行との関連、可視menu/preview |
| 会話、候補、branch、結果、Reporter回答、引用・feedback | MIG-10、MIG-14 | exact selected entry/candidate、snapshot、selectable final answer |
| Model、generation、KoboldCpp、spinner、preset、thinking | MIG-13、MIG-14 | validated model/config、process state、profile-specific parameter values |
| Web、MCP、OAuth、OpenAPI、credentials | MIG-16 | explicit consent, validated request, safe output insertion, no secret log |
| import/export、expanded editor、response refinement、temporary chat、artifact preview | MIG-10、MIG-14、MIG-15 | exact destination/content, save/cancel outcome, read-only state |
| microphone、caption、transcription、system integrations | MIG-17 | permission, capture/stop, size/type limits, editable draft, platform status |

Electron操作は実DOM要素を取得し、実イベントを発火し、ユーザーが観測する描画テキスト・可視/有効状態・keyboard/focus/ARIA値とFake Port副作用を確認する。表示が必要な経路は対応OSで明示的に起動し、未確認をヘッドレス成功から推測しない。

## OS依存境界の棚卸し

| 現行OS依存 | 移行段階 | 方針 |
|---|---|---|
| Windows PowerShell、.NET、WPF、XAML、STA、Dispatcher、Windows GUI launcher | MIG-08、MIG-14、MIG-19 | Electron/Node実行とChromium Rendererへ置換し、完了後は製品実行経路から撤去する |
| `WindowsCredentialManagerAdapter.ps1` / `advapi32.dll` | MIG-17、MIG-19 | MCP/OpenAPI資格情報をElectron `safeStorage`とNode filesystemの専用vaultへ移行済み。OS鍵管理backendが利用できないLinux構成では保存を拒否し、平文fallbackを作らない。Windows/macOS実機backendと旧PowerShell参照の撤去は未確認 |
| `WindowsHardwareInfoAdapter.ps1` / `Get-CimInstance Win32_VideoController` | MIG-13、MIG-17 | Node/Electronは`app.getGPUInfo('complete')`のAdapterへ置換済み。vendor/device名から既存build選択を行い、検出失敗時のno-CUDA fallbackを維持する。PowerShell実装はMIG-19撤去まで旧参照として残す |
| `WinMmAudioCapture.cs`、`System.Speech` | MIG-17、MIG-19 | microphone captureはChromium media permission、読み上げはChromium SpeechSynthesisへ移行済み。実マイク・音声voiceのOS別可用性と旧参照の撤去は未確認 |
| WPF File/Folder Picker、Clipboard、UI Automation、System Theme | MIG-14、MIG-17、MIG-19 | Electron dialog/clipboard/nativeThemeとChromium DOM・accessibilityへ移行済み。合成picker契約とWindows GUIを確認済み。利用者によるnative picker選択、OS別theme変化、macOS/Linuxの画面・accessibilityは未確認 |
| WPF Window activation、通知・Taskbar API | MIG-08、MIG-17、MIG-19 | 旧`activate_window`は最小化解除、非表示時の表示、activate、focusを行う。Electronのsingle-instance lifecycleへ移行し、Windows runtime smokeで二重起動時の復元を確認した。旧`Start-AtaraxiaGui.ps1`と`Wpf*Adapter.ps1`を含む`scripts/`のPowerShell source、および`src/`のC#/XAML sourceに通知、Tray、taskbar progress APIの呼出しは見つからず、移行対象となる既存通知機能はない。これは当該source inventoryの結果であり、別の旧配布物・未収録ソースにAPIが存在しないことまでは証明しない |
| Win32 process tree inspection、process signals、temporary files、atomic replace | MIG-12、MIG-13、MIG-18 | Process/Storage PortsでPOSIXとWindows双方の終了・共有・rename semanticsを確認する |
| `%LOCALAPPDATA%`, `%TEMP%`, Windows path separators | MIG-09、MIG-12、MIG-17 | Electron `app.getPath()` とNode `path`をAdapter内で用い、portable persisted relative pathsを守る |
| `runtime/koboldcpp/koboldcpp.exe` とGPU build選択 | MIG-13、MIG-17 | 利用OS/architectureごとの配布可能性・署名・GPU backendを検証し、未対応モデル取得を成功扱いしない |
| `tests/run_*_loopback*`, Windows desktop WPF integration | MIG-16、MIG-18、MIG-19 | Node runnerへ移し、loopback/process/visible desktopを明示的な別laneで管理する |

## 完了判定と証拠

`MIG-07` は上記機能・suite・GUI・OS境界の台帳が現行仕様の各見出しと運用資産をすべて覆い、既存Windowsベースラインが記録された時点で完了する。移行全体は `MIG-07`～`MIG-19` が完了し、対応する仕様・知見・ライセンス表示が更新され、Windows/macOS/Linuxの各証拠が保存された場合のみ完了とする。単一OS上のCIや合成APIだけでは、他OSで実際のWindow・資格情報・音声・KoboldCppを検証した証拠に代えない。

## 実施履歴

過去の実施・検証結果は [Node.js移行の実施履歴](NODEJS_MIGRATION_HISTORY.md) に保管する。
