# テスト結果の提出と一時証跡の整理

## 方針

`tests-node/evidence/`はテスト実行中に結果を集める一時領域であり、リポジトリや通常のcheckoutには保持しない。現在のcheckoutにはディレクトリもファイルも存在しない。`npm test`と`npm run smoke:*`は実行時にこの領域を作成し、ローカルでは成功・失敗を問わず生成物と空ディレクトリを終了時に削除する。利用者へは実行したsuite、終了状態、件数、失敗、未確認範囲を作業報告で提出する。

動作を継続して確認する根拠は、pushとpull requestで反復されるテストsuiteと、そのrunごとの結果である。GitHub ActionsはWindows・macOS・Linuxの結果をWorkflow Artifactとして14日間提出・保持する。単発のローカル実行や一度限りの調査結果を、継続的な動作保証として扱わない。CI runが未実行、失敗、または未確認のOS・経路は合格扱いにしない。

## 実行時の整理

- `npm test`と`npm run smoke:*`は実行時だけ証跡領域を作成する。ローカルでは終了コードにかかわらず既知の合成結果を整理し、空の`tests-node/evidence/`を削除する。終了状態と診断出力は呼出し元へ返す。
- CIで`ATARAXIA_KEEP_TEST_EVIDENCE=1`を設定したrunだけ、各laneの結果をArtifact回収まで保持する。失敗したlaneの結果も`if: always()`で提出する。
- `npm run evidence:prune`は既定で削除候補を表示する。`npm run evidence:prune:apply`は既知の合成出力を整理する保守用コマンドであり、ローカル結果の保存には使わない。
- 整理対象は`tests-node/evidence/`直下の既知のテスト生成ファイルに限る。未知の名前、directory、再解析ポイント、owner marker不一致の画像は削除しない。
- 整理処理は製品データ、`projects/`、`runtime/`、他の作業領域を列挙・変更しない。

## Windows snapshot testの一時hardlink

Windowsのsnapshot Blob確定testは、完成済みの合成一時ファイルから同じGUID付きtest用一時領域内のcontent-addressed Blobへhardlinkを作り、非上書きの原子的確定を検査する。この限定したtest実行について、ユーザーは2026-12-10に一時hardlink作成を明示許可した。Windowsで`npm test`を実行するときは、初回からhardlink作成が許可されたfilesystem実行権限を使う。sandbox制限による`EPERM`を起こす実行環境では開始せず、許可された実行環境を確保できない結果は未確認として報告する。許可はtestが作成したGUID付き一時領域内のhardlinkだけに適用し、symlink、製品・ユーザーデータ、任意の既存pathには適用しない。test終了後は生成したhardlink、Blob、一時ファイル・directoryをtest runnerのcleanupで整理し、`tests-node/evidence/`も残さない。cleanupが確認できない実行は成功扱いにしない。

## 監査

整理器はREADME、資料、テスト、scripts、src、workflow、package定義から証跡参照を調べ、未知またはsourceから参照中のファイルを保護する。dry-runで候補数と保持分類を確認できる。残存物があればdirectoryを削除せず、所有範囲を確認する。
