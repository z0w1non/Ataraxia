# テスト証拠の提出と整理

## 保持方針

`tests-node/evidence/`は実行中だけ使う一時directoryであり、ローカル実行の成功・失敗にかかわらず終了後に削除する。利用者へ提出する根拠は、実行したテストの終了状態・件数・未確認範囲と要約に示す。長期にわたる動作の根拠は、push／pull requestごとにCIが反復するテスト結果Artifactであり、GitHub Actionsで14日間保存する。ArtifactはCI run単位の提出記録で、checkoutやローカルworkspaceに恒久directoryを作らない。

テストの全stdoutやデバッグ一時出力は必要最小限とし、CI Artifactと同一結果をローカルcheckoutへ複製して残さない。

## 自動整理

- `npm test`と`npm run smoke:*`は終了コードにかかわらず、ローカルの合成結果を整理し、空の`tests-node/evidence/`も取り除く。失敗の終了コードと診断出力は呼出し元へ返す。
- CIで`ATARAXIA_KEEP_TEST_EVIDENCE=1`を指定した場合だけ、各laneの結果をrun単位のWorkflow Artifactへ渡す。失敗したlaneの出力も`if: always()`で回収する。
- `npm run evidence:prune`は既定で削除候補だけを表示する。削除を適用する場合は`npm run evidence:prune:apply`を実行する。これは残存物を安全に確認・整理する保守用であり、ローカル結果を保存する手順ではない。
- 削除対象は`tests-node/evidence/`直下の通常ファイルに限り、既知のテスト生成名を満たすものとする。画面画像はGUID付きowner markerが画像名と一致し、画像・markerの両方が同時に候補となる場合だけ削除する。未知の名前、directory、再解析ポイント、owner不一致は削除しない。
- この整理処理は製品データ、`projects/`、`runtime/`、他の作業領域を列挙・変更しない。

## 参照と監査

整理器は`README.md`、`docs/`、`tests/`、`tests-node/`（証拠directoryを除く）、`scripts/`、`src/`、`.github/`とルートのpackage定義を検索し、未知またはsourceから参照中のファイルを保護する。実行前のdry-run出力で削除候補数と保持分類を確認できる。残存ファイルがある場合はdirectoryを維持し、所有範囲を確認してから処理する。
