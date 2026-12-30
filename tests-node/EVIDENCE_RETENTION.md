# テスト結果の提出と一時証跡の整理

## 検証段階の選択

| 条件 | 実行する検証 |
|---|---|
| 局所変更 | 関連テストと逆依存を確認する。削除、未知の変更、依存を確定できない場合は全件へ広げる。 |
| 最終受け入れまたは影響不明 | Windowsで `npm run test:all` と、許可条件を満たした環境で `npm run test:all:links` を別々に実行する。 |
| GUI変更 | 通常・リンク専用検証に加え `npm run test:ui` を実行する。実フォーカス、可視性、ネイティブ操作に影響する場合は表示スモークを追加する。 |
| GUI実行成果物に影響する変更 | 必須テスト成功後に `npm run package:desktop` で標準配布先を更新する。配布経路に影響する操作は `npm run smoke:packaged-electron` で確認する。 |
| 検証失敗・環境制約 | 原因と未確認範囲を記録し、必要な権限を確保して再実行する。 |

通常suiteはホストで実行する。可視5入口は時刻設定に従ってホストまたはWindows Sandboxへ振り分ける。Sandbox実行では専用領域で結果を回収する。

## テスト実行権限

Windowsでは次の実測・実装に基づき、必要な実行許可を初回から既存の許可機構で確保する。Codexの通常実行は低整合性、許可された実行は中整合性で、いずれもAdministratorsはdeny-onlyだった。`require_escalated` はCodexの実行環境の許可を要求する指定であり、Windows管理者権限の付与を意味しない。許可機構の判断は適用される。

| 対象 | 初回の実行条件と根拠 |
|---|---|
| `npm run test:all`、`npm test`、純粋なNode単体検査 | 通常実行。合成領域のファイル読書きとNode子プロセスを使う。リンク操作は専用suiteに分離される。 |
| `npm run test:all:links` | 所有GUID付きfixtureでhardlink・junction等を作成するため、初回から `require_escalated`。過去の通常実行では7件が `EPERM`、許可実行では7件成功。 |
| `npm run test:ui`、`npm run test:ui:changed`、`npm run smoke:electron:hidden` | 初回から `require_escalated`。WindowsのElectron起動、合成領域のACL設定・読書き・子プロセス終了を許可範囲とする。過去の非表示GUIは許可実行で成功している。 |
| `npm run test:electron-node` | Electron同梱Nodeを `ELECTRON_RUN_AS_NODE=1` で起動する。通常の低整合性ではElectron実行ファイルの起動失敗が記録されているため、初回から `require_escalated` を指定する。このNode専用経路の今回の実測はない。 |
| `npm run smoke:electron`、`npm run smoke:electron-runtime` | 初回から `require_escalated`。現行設定では土日7〜24時および平日7〜9時・19〜24時にWSBを使う。過去に通常実行の `wsb` 起動は拒否、許可実行で起動・可視ランタイム成功。ホスト実行でも対話デスクトップとElectron起動を含む許可を確保する。 |
| `npm run integration:native-picker`、`npm run integration:native-confirmation` | 初回から `require_escalated`。WSBまたはホストの対話デスクトップ、所有プロセスの照会とウィンドウメッセージを使う。許可実行で確認は成功、選択はダイアログ検出失敗。追加昇格で選択が成功する証拠はない。 |
| `npm run smoke:packaged-electron` | 初回から `require_escalated`。可視GUIと所有一時配布先の生成・実行を許可する。今回WSB内の配布生成は成功、GUI受け入れは失敗。 |
| `npm run package:desktop` | ローカル配置済み資産と出力先を使用する。取得が必要な場合は外部HTTPSの許可を別に確保する。過去に通常実行で `github.com` の `ENOTFOUND` が発生し、許可実行で成功した。取得を伴う場合は初回から取得先の許可を含める。 |
| `smoke:electron-safe-storage` | Electron起動とOS暗号化機能、合成資格情報の保存を使う。WindowsのElectron起動とACL操作を含む `require_escalated` を初回から指定する。 |
| `smoke:node-cli-workflow-loopback`、`smoke:workspace-embedding-loopback`、`smoke:mcp-http-loopback`、`smoke:mcp-oauth-loopback`、`smoke:web-research-loopback`、`smoke:audio-transcription-loopback`、`smoke:prompt-autocomplete-loopback`、`smoke:koboldcpp-completion-loopback`、`smoke:model-comparison-loopback` | 所有listenerのloopback待受・接続と対象子プロセスの許可を初回から `require_escalated` で確保する。過去にloopbackの `EACCES` を観測。 |
| `smoke:command`、`smoke:node-cli`、`smoke:session-lock`、`smoke:executor-process`、`smoke:mcp-stdio`、`smoke:legacy-project-migration`、`integration:windows-hidden-console`、`integration:backend-lifecycle-process` | 通常実行。所有合成領域の読書きと子プロセス起動・終了を使用する。 |
| `integration:local-web` | Electron、Edgeのheadless起動、loopback待受・接続を含めて初回から `require_escalated`。 |
| `integration:lan-web-loopback` | メモリ内の合成証明書と127.0.0.1限定のHTTPS待受・接続を使う。初回から `require_escalated` を指定する。 |
| `smoke:koboldcpp-process`、`integration:koboldcpp-local-model`、`integration:koboldcpp-workflow-e2e`、`integration:whisper-local` | 所有プロセスとloopbackの許可を初回から確保する。実モデル・GPU・外部資源の使用はそれぞれの承認範囲に従う。 |

起動後の製品検査失敗は権限不足と区別する。修正や実行条件の変更後は必要な範囲を再実行できる。許可が必要な再実行では既存機構で権限を確保する。実表示の実測は [権限調査](../docs/VISIBLE_TEST_PERMISSIONS.md) に記録した。

対象が重なる場合も必須の最終検証を省略しない。成功再利用は監査済みの純粋テストを差分実行する場合に限る。GUIの表示・配布検証を非表示検証で代替しない。

### 開発作業の測定記録

`scripts/development-work-measurement.js --events` は標準入力のJSONイベントを集計する。`--record` は同じ集計を所有マーカー付きの `runtime/development-work/` に新規保存する。既存記録を上書き・削除しない。

`case_id` と `conditions` に識別子を指定し、`events` を単調時計の `at_ms` 順で渡す。先頭は `start`、末尾は `finish` とする。`tool` は出力量の `output_bytes`、`check` は検証の `id` と `passed`、`retry` は再試行を表す。未取得の出力量は省略する。開始・終了の `goal` は取得できた場合だけ `scope` と `tokens` を指定する。共有利用枠の `quota` は `used_percent`、`window_minutes`、`resets_at` を指定し、作業への帰属は行わない。本文やコマンドは入力しない。

集計は入力された観測値に依存する。記録器がCodexの全ツール呼出しや利用量を自動取得するわけではない。実測の範囲と条件を確認してから比較する。

## 方針

`tests-node/evidence/`はテスト実行中に結果を集める一時領域であり、リポジトリや通常のcheckoutには保持しない。通常はディレクトリもファイルもGit管理対象に含めない。`npm test`、`npm run test:electron-node`、`npm run smoke:*`は実行時にこの領域を作成し、ローカルでは成功・失敗を問わず既知の生成物と空ディレクトリを終了時に削除する。利用者へは実行したsuite、終了状態、件数、失敗、未確認範囲を作業報告で提出する。Node suiteは個々のTAP行を端末へ大量出力せず、終了時に件数を要約する。失敗時はtest名とsource位置だけを証拠整理前に短く報告し、assertion本文は端末要約へ含めない。Electron同梱Node suiteも失敗batchと失敗test名を要約し、生TAP本文を端末へ流さない。

動作を継続して確認する根拠は、pushとpull requestで反復されるテストsuiteと、そのrunごとの結果である。GitHub ActionsはWindows・macOS・Linuxの結果をWorkflow Artifactとして14日間提出・保持する。単発のローカル実行や一度限りの調査結果を、継続的な動作保証として扱わない。CI runが未実行、失敗、または未確認のOS・経路は合格扱いにしない。

## 実行時の整理

### 高速化した実行経路

- 通常Node suiteは成功時の個別TAP出力を省き、件数・時間分布・遅いケースを記録する。失敗名・位置・例外と関連する出力は証跡に残す。移行台帳の実行監査は従来のTAPを使う。
- Electron Nodeの最終確認は npm run test:electron-node を使う。開発中は node tests-node/run-electron-node-suite.js --changed または --changed-path <相対パス> を指定できる。明示対応と逆依存を合わせ、未対応・不整合では全件を実行する。選択時間も別途報告する。
- 純粋な引用変換は成功結果の再利用対象とする。テスト・実装・実行規則・環境の指紋が変われば再実行する。全件実行は再利用しない。
- フォーカス復帰と拡大Composerの単体検査では仮想時計を使う。実GUIのフォーカス・描画・保存確認は引き続き実行する。実際の遅延結果の抑止や音声記録時間を確認する待機は維持する。
- GUI変更の機能別実行は監査済みの変更に限る。共有・不明変更は全GUIへ戻す。逐次実行は失敗時に後続を開始せず、証跡整理は最後に一度行う。

### 共有環境の時間分布と改善

通常のNode.js suiteと非表示GUIスモークは、既存の実行から時刻・条件・終了状態を
`runtime/test-performance/` に記録する。通常実行では追加のテスト実行、並列化、定期的な資源監視は行わない。
所有マーカーと識別子が一致する記録だけを最大100件保持する。破損・未知のファイルは削除しない。
CIでは同じ記録と集計を既存のArtifactへ14日間保存する。CIの実行間比較には過去のArtifactを取得する必要がある。

- 時間は単調時計で測る。Nodeのファイル時間はテストファイルの実行時間、ケース分布はケースの経過時間である。入れ子のケース時間は重なり得るため合計を全体時間として扱わない。
- 遅いケースは直近実行の上位20件をソース位置と名前のハッシュで記録する。名前や本文は保存しない。行移動や名前変更で識別子は変わる。
- GUIの全体時間には起動・合成データ準備・英語表示検証を含む。段階のCPU時間とRSSはElectron Mainの値であり、Rendererを含む総量やピークではない。

### Windowsの任意資源測定

同条件で資源を比較するときは `node scripts/profile-test-resources.js regular 5` を明示実行する。リンクは `links`、GUIは `ui` を指定する。リンクとGUIには各専用suiteの実行許可を先に確保する。通常suiteは通常権限で実行する。

各実行の前にウォームアップを1回行い、その後は逐次実行する。Windowsジョブ内のプロセスツリーのCPU時間とI/Oを記録し、作業セット合計を200 ms間隔で標本化する。作業セットには共有ページの重複や短命プロセスの取り逃しがあり、I/Oにはディスク以外の操作も含まれる。測定補助にも小さな負荷があるため、同じ測定方法で比較する。

記録には対象ソースと静的資産の指紋を含める。測定前後で不一致なら結果を採用しない。システムCPU稼働率は外部処理だけの値ではない。混雑、欠測、条件差がある場合は改善率の判定を保留する。既存の実行履歴と測定範囲が異なる記録は直接比較しない。
- システムCPUの開始・終了差分は全体混雑の参考値である。外部処理の特定、I/O待ち、単一コア競合、GPU負荷は測定できない。低混雑でも無干渉を保証しない。
- Node親プロセスのCPUとRSSは子プロセスを含まない。実行失敗、タイムアウト、欠測、再利用の有無は別に記録する。失敗を外部負荷と決めつけない。
- キャッシュ状態は既定では不明とする。実際に状態を揃えて検証した場合だけ、PowerShellで `$env:ATARAXIA_TEST_CACHE_STATE='warm'` または `'cold'` を指定する。実行後は環境変数を戻す。宣言が不正確なら比較も無効になる。

### 報告と調査

- `npm run test:performance:report` は条件別の成功時間の中央値・90/95百分位・最大、状態別件数、混雑・欠測、遅い対象を表示する。`-- --json` で機械読取形式を取得できる。
- 直近5回と直前5回の比較は探索用である。条件・対象・ケース数・成功状態・キャッシュ状態が一致し、混雑参考値が0.85以下の場合に比較する。欠測、少数標本、大きなばらつきは保留する。
- 増加候補は中央値の差が100 ms、基準中央値の25%、両群の中央絶対偏差の3倍の最大値以上の場合に示す。統計的な因果関係の証明にはならない。外れ値は元記録に残す。
- 確認済み基準と比較する場合は、別々に保存した記録ディレクトリを `npm run test:performance:report -- --baseline <基準ディレクトリ> --current <比較ディレクトリ>` で指定する。基準は自動更新しない。`--check` は増加候補で1、保留・破損で2、それ以外で0を返す。通常のテスト合否は時間判定に依存しない。
- 候補は遅いファイル・GUI段階の順で調べる。失敗や操作経路の欠落を先に解決し、共有負荷・キャッシュ・変更内容を確認する。必要なら同条件の通常実行を交互に比較し、対象の検査範囲を維持して改善する。再測定結果を確認してから基準を更新する。

### 開発作業の実行と報告

- Windowsでは `npm.cmd run verify:development -- --scope local --file scripts/example.js` で指定変更の差分検証を行う。`--file` は複数指定できる。`--scope gui` はGUI全体、`--scope all` は通常とリンクの両方を実行する。
- GUIまたは全体検証に `--package` を追加すると、成功後に `package:desktop` を実行する。失敗・証拠不足時は配布しない。配布結果と検証要約はJSONで出力する。
- `npm.cmd run review:development -- --documents --ui` は資料とUIを読み取り専用で監査する。`--workflow` は統合ログの診断、`--checkpoint <記録ID>` は保存済み引き継ぎの照合を明示的に追加する。未確認は終了コード2で返す。
- JSON報告を `npm.cmd run report:development` の標準入力に渡すと、結果を短い日本語に整形する。テスト一時領域は既存の所有領域実行器が清掃する。
- `node scripts/update-development-plan.js` は標準入力のJSONから更新案の確認トークンを返す。`id`、`state`、`evidence`、`date` を指定する。現行項目の選択条件を変える場合は `rule` も指定する。同じ入力と `--apply <確認トークン>` で明示適用する。完了・対象外では詳細、進捗行、選択条件を履歴へ移す。承認や証拠の意味は呼出側が判断する。

### 追加の差分検証と時間比較

- `npm test` はGitの変更を選択する。明示する場合は `node tests-node/run-test-and-prune.js --changed-path <相対パス>` を使う。
- 監査済みの純粋な単体2ファイルは、コード、実行規則、環境が一致した成功結果だけを `node_modules/.cache/ataraxia/pure-test-results.json` から再利用する。内容変更、破損、未監査、特殊なNode起動条件では再実行する。全件・リンク・監査実行では再利用しない。監査対象を増やす際は依存と副作用を確認して指紋を更新する。
- GUI実行補助と時間報告の限定変更は、監査済みの対応に限りケースを選択する。ほかの変更やテスト定義の変更ではファイル全体へ戻す。
- `npm run test:ui:changed` は監査済みの設定・メディア検証補助だけの変更で実GUIを機能別に実行する。GUI単体suiteは全て実行する。共有・不明変更は全GUIへ戻し、最終受け入れは `npm run test:ui` を使う。
- `npm run test:profile:gui -- gui-crosscutting` の出力を同条件で各3回以上取得した基準・比較ログへ保存し、`npm run test:profile:compare -- <基準ログ> <比較ログ>` で比較する。条件・対象・成功状態が異なる場合は保留し、中央値が100 ms以上かつ1.5倍以上増加したファイルを報告する。終了コードは正常0、増加1、保留2とする。

### 開発時の機能別検証と計測

- `npm run smoke:electron:hidden -- settings`、`project`、`conversation`、`media` は指定機能の操作だけを合成一時領域で実行する。機能別実行は全体受け入れや英語表示検証を満たさない。全体は `npm run test:ui` で実行する。
- `npm run test:profile:gui -- gui-crosscutting` はNodeのGUI単体suiteをファイル別に計測する。引数なしでは全GUI単体suiteを対象とする。Electronウィンドウは起動しない。
- `npm run test:selection:evaluate` は合成変更の選択件数と指定した必須テストの欠落を評価する。`ATARAXIA_EXPLAIN_TEST_SELECTION=1` は変更選択の理由を出力する。
- 依存選択の再利用結果は `node_modules/.cache/ataraxia/dependency-selection.json` に置く。内容指紋や検査用ハッシュが一致しなければ再解析する。保存失敗時も通常の解析を続ける。
- 非表示GUI全体の段階時間、MainプロセスのCPU時間とRSSを結果へ含める。RSSは各区間の終了時点であり、Rendererを含む合計やピーク値ではない。

- `npm test`、`npm run test:electron-node`、`npm run smoke:*`は実行時だけ証跡領域を作成する。ローカルでは終了コードにかかわらず既知の合成結果を整理し、空の`tests-node/evidence/`を削除する。終了状態と診断出力は呼出し元へ返す。
- `npm run test:electron-node`はElectron同梱Node.jsを`ELECTRON_RUN_AS_NODE=1`で起動し、全Node test fileをWindows引数長に収まるbatchで反復する。suite合計40秒・batchあたり最大10秒を計測し、Electron/Node version・OS/architecture・batch別件数・終了状態・経過時間をJSON証跡に保存する。ローカルは既知のJSON証跡を終了時に削除し、CIは`ATARAXIA_KEEP_TEST_EVIDENCE=1`によりArtifactへ保持する。
- `smoke:node-cli`は子プロセスの終了・標準出力、合成project/sessionの保存読戻し、診断イベントを機械読取可能な結果として記録し、他suiteと同じ保存・整理規則を使う。
- `smoke:node-cli-workflow-loopback`は`127.0.0.1`の一時listenerだけを使い、別processのCLIからFake completionを含むWorkflowを完走する。受信本文は証拠に残さず、listenerとGUID所有user dataを終了後に回収する。
- `smoke:model-comparison-loopback`は127.0.0.1だけにbindし、実completion HTTP adapter経由で選択Profileを並列実行する。出力証拠は応答本文を含めず、Profile名ではなくendpoint path・model ID・peer address・認証header有無だけを記録する。実測158 ms、共通runner timeoutは10秒とし、listenerとevidenceを終了後に整理する。
- Node suiteの期限は20秒。Electron同梱Node suiteはWindowsで1,695件／363 filesを10 batchesに分けて17.376秒で完了した。batch別実測は0.221〜5.567秒。batch 2が一度10秒上限を超えた実行は再現せず、全体40秒のrunner期限とbatch 10秒を維持した。最新証拠整理はNode suite 1.171秒、Electron suite 0.342秒で各2.5秒以内。Windows実測であり、他OS CIで必要性が確認された場合は見直す。
- 配布smokeはGUI child 100.607秒・outer lane 108.987秒を再実測した。別の実行は110秒時点でGUI操作途中となりtimeoutしたため、実測された超過分を含めchild上限を125秒、build/cleanup込みlane上限を150秒へ設定した。package工程は8.145秒、英語locale工程は22.674秒だった。直近変更後の成功値とtimeout値はWindows実測であり、他OS CI実測で必要性が確認された場合に見直す。
- 旧Project移行CLI smokeはWindowsで403〜455 msだったため、各CLI子processの上限を15秒から3秒、lane上限を共通30秒から10秒へ設定した。合成Projectのdry-run、stale plan拒否、hash検証付きcopy-only適用、source保持、中断copy回復を短縮後3回連続で確認した。
- 共通smoke上限は最長のcommand process lane 7.7秒の実測に約2倍の余裕を加え、30秒から15秒へ短縮した。短縮後のlaneは終了code 0、process tree timeoutケースでroot/descendant両方の終了を確認した。一般smokeより長いGUI・package・loopback・migration laneは個別実測値と上限を使う。
- CIで`ATARAXIA_KEEP_TEST_EVIDENCE=1`を設定したrunだけ、各laneの結果をArtifact回収まで保持する。失敗したlaneの結果も`if: always()`で提出する。
- `npm run evidence:prune`は既定で削除候補を表示する。`npm run evidence:prune:apply`は既知の合成出力を整理する保守用コマンドであり、ローカル結果の保存には使わない。
- 整理対象は`tests-node/evidence/`直下の既知のテスト生成ファイルに限る。未知の名前、directory、再解析ポイント、owner marker不一致の画像は削除しない。
- 整理処理は製品データ、`projects/`、`runtime/`、他の作業領域を列挙・変更しない。

## test内のhardlink・symlink境界操作

Windowsのsnapshot testはGUID付きtest fixture内にhardlinkを作り、model inventory testは同じ所有fixture内にdirectory symlink／junctionを作る。これらは `npm run test:all:links` に分離する。初回権限は [テスト実行権限](#テスト実行権限) に従う。許可対象は各testが作成・所有するGUID付き一時fixture内のlinkとする。各testは所有マーカー、絶対path、再解析ポイントを確認してfixtureをcleanupする。cleanupを確認できない実行は成功扱いにしない。

## Windows GUI smokeのウィンドウ表示

GUI smokeは最初に`showInactive()`で画面へ表示しても、作業中のwindow focusを奪わない。実可視状態、`requestAnimationFrame`を使うlayout・scroll測定、キーボード入力、dialog操作を検査する間はwindowを最小化しない。段階ログごとの自動最小化を試したところ、最小化中の測定で100秒timeoutになり、復元処理を足した再試行でもbranch操作後のsnapshot cleanup UI待ちが失敗した。最小化処理を戻した後の同じWindows source GUI smokeは83,844 ms／100,000 msで成功し、現行操作331件の未確認0・可視有効31/31を確認した。GUI smoke開始前からwindowが最小化されていた場合や、実入力前には既存controllerが復元する。将来最小化を追加する場合は、連続した可視・描画測定から分離できる具体的な安全区間を定義し、sourceと配布exeのGUI smokeを両方通してから適用する。

## 監査

2026-12-12のsource GUI smokeは386 checks・操作332件で成功し、lane 99,287 ms／110,000 ms、evidence prune 330 ms／2,500 msを計測した。これは現行Windows環境での観測値であり、GUI smokeの上限110秒はこの実測を超える環境差の余裕を含む。macOS/Linuxでの必要時間は未計測。

整理器はREADME、資料、テスト、scripts、src、workflow、package定義から証跡参照を調べ、未知またはsourceから参照中のファイルを保護する。dry-runで候補数と保持分類を確認できる。残存物があればdirectoryを削除せず、所有範囲を確認する。
## テスト定義の指紋

Node実行器は選択したテスト定義、パッケージ設定、テスト選択・実行規則のSHA-256を実行前後で照合する。結果を性能記録の `test_definitions_sha256` と `test_definitions_stable` に保存する。不一致または取得失敗は検証失敗として扱う。生ログを保持した場合は同じ情報をメタデータから確認できる。

性能記録の各ファイルには内容の `sha256`、成功、スキップ数、全件実行の `complete` を保存する。名前で絞った実行、成功再利用、リンク専用ケースを含むファイルは全件実行の証拠に使わない。

この指紋は製品ソース、外部状態、すべての依存の同一性を証明しない。成功結果の再利用には既存の監査済み純粋テストの条件を使う。性能記録は所有マーカーを確認したうえで直近100件を保持する。

## 失敗診断

失敗時の `NODE_SUITE_DIAGNOSTICS` は、観測した例外コード、テスト位置、取得できた作業ツリー内のスタック位置を集約する。未知の例外は `unknown` とし、本文や未知コードを要約に含めない。位置は原因調査の手掛かりであり、根本原因の確定には詳細ログを確認する。

修正後は対象を `node tests-node/run-test-and-prune.js --changed-path <相対パス>` で再実行する。未知の依存や削除では全件へ戻る。詳細が必要な再実行では `ATARAXIA_KEEP_TEST_EVIDENCE=1` を明示し、検証後に通常の所有・清掃規則を確認する。権限不足の場合は必要な許可を確保して再実行する。

## GUI検証の要約

`npm run test:ui` は各段階の時間、終了コード、期限切れなどの状態を出力する。非表示検証は `GUI_HIDDEN_EVIDENCE` に環境、画面ソース指紋、性能記録の識別子を出す。指紋は画面ソース、アイコン、翻訳定義、画面設計資料を対象に実行前後で照合する。全製品依存や表示品質の保証には使わない。

実行器出力を `node scripts/summarize-development-test-output.js` に渡すと、通常suiteとGUI段階の結果、記録先を取得できる。欠測や未完了は終了コード2となる。失敗したGUI検証の詳細は保存された性能記録と該当実行器で確認する。表示・配布スモークの実施状況は別途確認する。
