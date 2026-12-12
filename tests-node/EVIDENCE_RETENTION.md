# テスト結果の提出と一時証跡の整理

## 方針

`tests-node/evidence/`はテスト実行中に結果を集める一時領域であり、リポジトリや通常のcheckoutには保持しない。現在のcheckoutにはディレクトリもファイルも存在しない。`npm test`、`npm run test:electron-node`、`npm run smoke:*`は実行時にこの領域を作成し、ローカルでは成功・失敗を問わず既知の生成物と空ディレクトリを終了時に削除する。利用者へは実行したsuite、終了状態、件数、失敗、未確認範囲を作業報告で提出する。Node suiteは個々のTAP行を端末へ大量出力せず、終了時に件数を要約する。失敗時はtest名とsource位置だけを証拠整理前に短く報告し、assertion本文は端末要約へ含めない。Electron同梱Node suiteも失敗batchと失敗test名を要約し、生TAP本文を端末へ流さない。

動作を継続して確認する根拠は、pushとpull requestで反復されるテストsuiteと、そのrunごとの結果である。GitHub ActionsはWindows・macOS・Linuxの結果をWorkflow Artifactとして14日間提出・保持する。単発のローカル実行や一度限りの調査結果を、継続的な動作保証として扱わない。CI runが未実行、失敗、または未確認のOS・経路は合格扱いにしない。

## 実行時の整理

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

## Windows snapshot testの一時hardlink

Windowsのsnapshot Blob確定testは、完成済みの合成一時ファイルから同じGUID付きtest用一時領域内のcontent-addressed Blobへhardlinkを作り、非上書きの原子的確定を検査する。この限定したtest実行について、ユーザーは2026-12-10に一時hardlink作成を明示許可した。Windowsで`npm test`を実行するときは、初回からhardlink作成が許可されたfilesystem実行権限を使う。sandbox制限による`EPERM`を起こす実行環境では開始せず、許可された実行環境を確保できない結果は未確認として報告する。許可はtestが作成したGUID付き一時領域内のhardlinkだけに適用し、symlink、製品・ユーザーデータ、任意の既存pathには適用しない。test終了後は生成したhardlink、Blob、一時ファイル・directoryをtest runnerのcleanupで整理し、`tests-node/evidence/`も残さない。cleanupが確認できない実行は成功扱いにしない。

## Windows GUI smokeのウィンドウ表示

GUI smokeは最初に`showInactive()`で画面へ表示しても、作業中のwindow focusを奪わない。実可視状態、`requestAnimationFrame`を使うlayout・scroll測定、キーボード入力、dialog操作を検査する間はwindowを最小化しない。段階ログごとの自動最小化を試したところ、最小化中の測定で100秒timeoutになり、復元処理を足した再試行でもbranch操作後のsnapshot cleanup UI待ちが失敗した。最小化処理を戻した後の同じWindows source GUI smokeは83,844 ms／100,000 msで成功し、現行操作331件の未確認0・可視有効31/31を確認した。GUI smoke開始前からwindowが最小化されていた場合や、実入力前には既存controllerが復元する。将来最小化を追加する場合は、連続した可視・描画測定から分離できる具体的な安全区間を定義し、sourceと配布exeのGUI smokeを両方通してから適用する。

## 監査

2026-12-12のsource GUI smokeは386 checks・操作332件で成功し、lane 99,287 ms／110,000 ms、evidence prune 330 ms／2,500 msを計測した。これは現行Windows環境での観測値であり、GUI smokeの上限110秒はこの実測を超える環境差の余裕を含む。macOS/Linuxでの必要時間は未計測。

整理器はREADME、資料、テスト、scripts、src、workflow、package定義から証跡参照を調べ、未知またはsourceから参照中のファイルを保護する。dry-runで候補数と保持分類を確認できる。残存物があればdirectoryを削除せず、所有範囲を確認する。
