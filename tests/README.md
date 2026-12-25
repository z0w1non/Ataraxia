# テスト

## 通常の検証

`npm test` は変更依存からNode.jsテストを選びます。全件は次のコマンドで実行します。

```powershell
npm run test:all
npm run test:all:links
npm run test:electron-node
```

リンク操作の検証は通常suiteから分離します。必要な場合に限り、テスト所有の合成一時領域を対象として権限を確保します。通常suiteは画面や実モデルを起動しません。

Node.js、Electron Node、スモークの実行入口は、ホーム、AppData相当、XDG、一時領域を `runtime/test-user-data/` 配下の所有マーカー付き領域へ差し替えます。子プロセス終了後に所有権とリンクの不在を確認して清掃します。テストを直接起動する場合も同じ隔離を用意してください。

## GUIと配布の検証

```powershell
npm run test:ui
npm run smoke:electron
npm run smoke:packaged-electron
```

`test:ui` はDOMテストと非表示Electron検証を実行します。可視スモークには対話可能なデスクトップが必要です。実行できない場合は未確認と記録します。ネイティブ選択と確認は `integration:native-picker` と `integration:native-confirmation` で明示実行します。

通常のnpm検証とGUI計測はホストで実行します。WSBの利用可否判定や起動は行いません。

性能調査用に保存したWSB資産を明示的に試す場合だけ、`node scripts/run-gui-sandbox.js test:ui` を実行します。通常全件とリンク専用の指定はそれぞれ `test:all:wsb` と `test:all:links:wsb` です。CLIが利用できない場合は失敗します。WSBでは既存セッションへの接続を拒否し、自身の結果を回収して自身のSandboxだけを停止します。全実行方式で接続画面を分離デスクトップに起動し、非アクティブのまま最小化を確認してからテストを開始します。WSBの資源計測値は仮想環境の値として扱います。

GUIの局所変更では `npm run test:ui -- --changed-path src/electron/gui-smoke-media.js` で対象を明示できます。複数のパスは `--changed-path` を繰り返します。監査済みの変更は逆依存テストと対応する非表示GUIを実行し、共有・未知・削除された変更は全GUIへ広げます。`npm run test:ui:changed` は作業ツリーの変更を使います。

差分指定時に、資料、Domainの独立した処理、Domain単体テスト、開発用の評価・計測スクリプトを候補として判定します。コードは逆依存をたどり、製品の他の層やGUI検証へ到達しない場合だけGUIテストとElectron起動を省略して `skipped-non-gui` を出力します。関連する通常テストは別途実行します。動的参照が不明な場合、削除、共有変更、候補外の変更は省略しません。明示的な全GUI実行と最終受け入れでは `npm run test:ui` を使用します。

Windows PowerShellで引数を渡す場合は、`npm.cmd run test:ui -- --changed-path src/electron/gui-smoke-media.js` のように `npm.cmd` を使います。

## 実モデルと通信

実モデル、外部プロセス、loopback接続は専用の統合スモークに分離します。コマンドは `package.json` を参照してください。実KoboldCpp評価には `ATARAXIA_KOBOLDCPP_EXECUTABLE` と `ATARAXIA_KOBOLDCPP_MODEL` の絶対パスを設定して `npm run integration:koboldcpp-workflow-e2e -- --case hold-034` を実行します。実行条件と結果は測定JSONに保存します。

## 移行台帳と証跡

旧PowerShellテストの識別子と検証先は `tests-node/legacy-test-crosswalk.json`、撤去時の宣言一覧は `tests-node/fixtures/legacy-powershell-test-inventory.json` に記録します。部分対応の残件は開発計画で追跡します。テスト証跡の保持と清掃は [証跡管理](../tests-node/EVIDENCE_RETENTION.md) を参照してください。
