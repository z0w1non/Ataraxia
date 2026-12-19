# テスト

## 通常の検証

`npm test` は変更依存からNode.jsテストを選びます。全件は次のコマンドで実行します。

```powershell
npm run test:all
npm run test:all:links
npm run test:electron-node
```

リンク操作の検証は通常suiteから分離します。必要な場合に限り、テスト所有の合成一時領域を対象として権限を確保します。通常suiteは画面や実モデルを起動しません。

## GUIと配布の検証

```powershell
npm run test:ui
npm run smoke:electron
npm run smoke:packaged-electron
```

`test:ui` はDOMテストと非表示Electron検証を実行します。可視スモークには対話可能なデスクトップが必要です。実行できない場合は未確認と記録します。ネイティブ選択と確認は `integration:native-picker` と `integration:native-confirmation` で明示実行します。

## 実モデルと通信

実モデル、外部プロセス、loopback接続は専用の統合スモークに分離します。コマンドは `package.json` を参照してください。実KoboldCpp評価には `ATARAXIA_KOBOLDCPP_EXECUTABLE` と `ATARAXIA_KOBOLDCPP_MODEL` の絶対パスを設定して `npm run integration:koboldcpp-workflow-e2e -- --case hold-034` を実行します。実行条件と結果は測定JSONに保存します。

## 移行台帳と証跡

旧PowerShellテストの識別子と検証先は `tests-node/legacy-test-crosswalk.json`、撤去時の宣言一覧は `tests-node/fixtures/legacy-powershell-test-inventory.json` に記録します。部分対応の残件は統合開発計画で追跡します。テスト証跡の保持と清掃は [証跡管理](../tests-node/EVIDENCE_RETENTION.md) を参照してください。
