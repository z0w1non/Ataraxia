# 表示ありテストの権限調査

## 調査範囲と結論

2026-12-26時点のWindows実行環境、実行入口・実装・阻害記録を調査した。対象は表示ありElectron／ネイティブ操作テストと、比較に必要な非表示検証・リンク専用検証・配布ビルドである。今回の実測と過去の記録を以下に分ける。

## 今回の実測

| 対象 | 実際の状態・結果 |
|---|---|
| 通常の実行トークン | `whoami /groups` は Low Mandatory Level（`S-1-16-4096`）。Administrators は deny-only。`whoami /priv` で有効だった特権は `SeChangeNotifyPrivilege`。 |
| 許可された実行トークン | `whoami /groups` は Medium Mandatory Level（`S-1-16-8192`）。Administrators は引き続き deny-only。許可された実行は管理者トークンではない。 |
| WSB CLI | 通常の `wsb --version` と `wsb list --raw` はともにWindowsAppsの `wsb.exe` 起動時に「ファイルにアクセスできません」で失敗。許可された照会では `0.8.114.0`、一覧 `WindowsSandboxEnvironments: []`、両方終了コード0。 |
| Electron資産 | `icacls` と `Get-Acl` で `node_modules/electron/dist` と `electron.exe` に `S-1-15-2-1`、`S-1-15-2-2` の `ReadAndExecute, Synchronize` を確認。distには明示的な子への継承許可があり、exeには継承されていた。調査者による既存ACLの変更は行っていない。 |
| 作業領域 | checkoutのACLには Authenticated Users の `M`、Users の `RX` が存在。通常実行のTEMPにはCodexのパッケージ領域が使われ、低整合性ラベルとパッケージSIDのACLが存在。これらのACL表示だけでは全操作の実効アクセスを確定できない。 |
| 実行時刻と経路 | ホスト時刻は2026-12-26 14時台、日本標準時、土曜日。方針設定は `true` のため表示あり5入口はWindows Sandboxへ振り分けられる。 |
| 可視ランタイム実試験 | 許可された `npm run smoke:electron-runtime` はWindows Sandboxの `ExistingLogin` で完走し、終了コード0。Electron 45.6.1、Node 24.23.0、Chromium 156.0.8078.129。可視ウィンドウ、二重起動時の活性化、独立起動、待機中の最小化、合成データ清掃を確認。主・二次・独立プロセスはすべて終了コード0。スモーク工程8,092 ms、証跡整理1,276 ms。 |
| ネイティブ選択実試験 | 許可された `npm run integration:native-picker` はSandboxの準備とテスト開始に到達したが、終了コード1。`Native picker Select failed: Dialog unavailable.` を観測。補助処理は12秒以内に対象PID・表示状態・タイトル・クラス `#32770` が一致するウィンドウを検出できなかった。アクセス拒否コードは出ておらず、権限不足と断定できない。選択・取消の完走は未確認。 |
| ネイティブ確認実試験 | 許可された `npm run integration:native-confirmation` は同じSandbox経路で終了コード0。取消・破棄の検証と所有fixtureの削除が成功。選択試験の失敗が全ネイティブ操作の一律拒否であるという証拠はない。 |
| 可視GUI全体実試験 | 許可された `npm run smoke:electron` はSandbox内で画面操作・最終受け入れ判定まで進み、終了コード1。`GUI smoke acceptance checks failed` を観測。タイムアウトではなく、アプリの検査失敗。スモーク工程120,221 ms。性能記録 `1570000d-927f-4dd7-8605-6850bd23d141` も failed、timed_out=false。取得した出力は省略を含み、個別の不合格項目はこの記録だけでは特定できない。 |
| 配布版実試験 | 許可された `npm run smoke:packaged-electron` はWindows x64・Electron 45.6.1の配布生成が成功。配布GUIは終了コード1で受け入れ検査に失敗。スモーク工程125,262 ms、タイムアウトなし。証跡整理は終了コード0。配布生成時の権限拒否は観測しなかった。 |
| 可視GUI再実行 | 同じ許可経路で再度終了コード1、116,640 ms、タイムアウトなし。`GUI smoke failed checks:` と `失敗判定:` の後に項目名は出なかった。`src/electron/main.js` は失敗判定に `!passed`、報告項目の抽出に `passed === false` を使う。報告が空の場合、偽値のうち厳密な `false` 以外が判定に含まれた可能性がある。今回の出力では該当値の名前は確定できなかった。 |
| 終了確認 | 最終の許可された `wsb list --raw` は `WindowsSandboxEnvironments: []`、終了コード0。調査終了時にWSBセッションは残っていなかった。 |
| 直近の非表示記録 | `runtime/test-performance/` の直近5組では `gui-hidden:all` が4回連続成功（113,470〜114,581 ms）。その前は失敗記録がある。対応する直近5件の `gui-combined:regular` は成功。記録だけでは以前の失敗原因や可視操作の成功は分からない。 |

WSBの通常実行拒否と許可実行成功は観測できた。整合性レベルの差も確認できたが、WindowsAppsのどのアクセス判定が拒否を発生させたかまでは確定していない。ElectronのRXが存在することから、今回の失敗をElectron資産のRX欠落で説明する根拠はない。

## 実行時に使われた権限の実体

| 対象 | 確認した実装と実行結果 |
|---|---|
| WSBホスト | `wsb.exe` はWindowsAppsの実行エイリアス。許可経路で `start`、`connect`、`exec --run-as ExistingLogin`、`stop` が動作し、最後の一覧は空だった。通常経路では `--version` と `list` 自体が起動できなかった。管理者グループの有効化は観測されなかった。 |
| 接続画面 | [接続処理](../scripts/gui-sandbox-window.cs) は `CreateDesktopW` にアクセスマスク `0x000F01FF` を指定し、`CreateProcessW` で接続を起動する。分離デスクトップ内の接続画面を列挙して最小化する。今回の許可経路では接続段階を通過した。 |
| 合成ファイル | [Sandbox実行器](../scripts/run-gui-sandbox.js) はソース・依存物を読み取り専用共有、出力を読み書き可能で共有する。ゲストは `C:\AtaraxiaWork` にコピーし、結果を出力へ書く。今回すべての試験がゲスト開始まで到達した。ネットワーク共有は無効。 |
| ネイティブ補助処理 | [補助処理](../tests-node/fixtures/windows/WindowsSmokeSupportMain.cs) は親PID、所有マーカー、WMIの `Win32_Process.CommandLine` を照合する。[ウィンドウ処理](../tests-node/fixtures/windows/WindowsSmokeSupport.cs) は `EnumWindows`、PID・タイトル・クラス照合、`PostMessage` を使う。確認試験は成功。選択試験は一致ウィンドウ検出前に失敗した。 |
| 配布資産 | 配布スモークはゲスト内の配置済みElectronからZIPを作り、Windowsの実行物を展開する。今回はパッケージ生成成功後にGUI検査が失敗。外部取得の許可不足を示す失敗は今回なかった。 |

表示ありテストには、実行環境によるプロセス起動、対話デスクトップ、合成領域へのアクセスが必要になる。Windows Sandbox経由では、さらにWSBの起動・接続・停止と分離デスクトップ作成が必要になる。Codexの実行許可、WindowsのACL、製品内の許可は別々に判定する。管理者権限を一律に付与する根拠は得られていない。

## 実装で確認したアクセス対象

| コマンド | 実装が使う操作・権限 | 今回の観測 |
|---|---|---|
| `npm run smoke:electron` | NodeからElectronを起動し、表示ウィンドウで描画・フォーカス・操作を検証する。合成設定・ユーザーデータの読書き、所有子プロセスの終了確認が必要。 | 許可経路で2回とも画面操作後に検査失敗 |
| `npm run smoke:electron-runtime` | 最小Electronの表示、独立起動と二重起動の確認。合成領域の作成とElectron起動が必要。 | 許可経路で成功 |
| `npm run smoke:packaged-electron` | 一時配布物の生成・展開・実行と表示検証。依存物・Electron資産の読取、所有出力先の書込が必要。未配置資産の取得が発生する場合は外部通信の許可も必要。 | 配布生成成功、GUI検査失敗 |
| `npm run integration:native-picker` | Windowsのファイル・ディレクトリ選択と取消を検証。対話セッションで所有Electronのダイアログを列挙し、ウィンドウメッセージを送る。 | 対象ウィンドウを検出できず失敗 |
| `npm run integration:native-confirmation` | 同じ補助処理で確認ダイアログの取消・破棄・閉じる・キー操作を検証。対象プロセスへの照会と対象ウィンドウへのメッセージ送信が必要。 | 許可経路で成功 |
| `npm run test:ui` / `smoke:electron:hidden` | GUI単体検査と非表示Electron検証。合成領域への読書きと子プロセス起動が必要。 | 直近の非表示4件は成功。今回の実行対象外 |
| `npm run test:all:links` | 所有GUID付きfixture内のhardlink・directory junction等の作成と清掃。 | 過去に通常実行で `EPERM`、許可実行で成功。今回の実行対象外 |

WindowsのElectronではAppContainer向けに実行資産の読み取り・実行（`RX`）、合成ユーザーデータの変更（`M`）を使う。実装は `S-1-15-2-1` と `S-1-15-2-2` に継承付きACLを設定する。Electronのインストール後処理は `node_modules/electron/dist` に `RX` を設定する。ACL設定には対象のDACL変更権限が必要であり、ドライブ全体や既存ユーザーデータへの付与を前提としない。ネイティブ補助プログラムは .NET Framework の `csc.exe` でキャッシュへコンパイルし、対象プロセスの照会とウィンドウ操作を行う。権限レベルやセッションが異なる対象への操作はWindowsに拒否され得る。

## ホストとWindows Sandbox

方針が有効なとき、現在のWindowsセッションがロック中ならホスト、解除中ならWindows Sandboxで実行する。状態は `tests-node/fixtures/windows/WindowsSmokeSupportMain.cs` の補助プログラムが Windows Terminal Services のセッション情報から取得する。取得失敗や不明の場合はSandboxを選ぶ。対象は表示あり5入口で、方針を無効にするとホストで実行する。

Sandbox経由では次の操作が加わる。

1. ホストで `wsb --version`、`wsb list --raw` を実行し、既存セッションがないことを確認する。`wsb start` にはWindows Sandbox機能とCLIの利用権限が必要。
2. 所有一時領域へソースを複製し、依存物を読み取り専用、結果領域を書込可能として共有する。ネットワーク・クリップボード等は無効。ゲスト側でコピー・ビルド・テストを行う。
3. 接続用PowerShellがC#を読み込み、分離デスクトップを作成して `wsb connect` を起動し、接続画面の最小化を確認する。Windowsの対話セッションとデスクトップ作成・接続操作が必要。
4. 表示ありは `wsb exec --run-as ExistingLogin` を使う。非表示は `System` を使う。起動したIDだけを停止し、終了確認後に所有領域を清掃する。

Sandboxが使えない場合は失敗する。ホストへの自動切替はない。通常の `test:ui` はホストで実行する。明示的なSandbox入口は `node scripts/run-gui-sandbox.js test:ui` などで、通常入口の時刻判定とは別である。

## 記録から分かること

| 記録 | 観測と判断 |
|---|---|
| [CMD-BLOCK-0028](COMMAND_EXECUTION_BLOCKS.md#cmd-block-0028-wsb-cliの通常権限での起動失敗) | `wsb --version` と `wsb list --raw` がWindowsAppsの実行ファイルへのアクセス失敗。WSB起動前の障害。OSの詳細原因は未特定。 |
| [CMD-BLOCK-0017](COMMAND_EXECUTION_BLOCKS.md#cmd-block-0017-非表示-electron-の起動失敗) | 通常実行のElectronは `2147483651` で操作前に終了。許可された別実行では成功したが、権限不足が原因と確定した証拠はない。 |
| [起動失敗の調査](STARTUP_FAILURE_REPORT.md#2026-12-09-electron最小ランタイム再調査) | 過去にはAppContainerのACL不足をChromiumのエラーで確認した。その後同じ終了値がACL確認後にも発生し、終了値だけでは原因を判定できない。 |
| [CMD-BLOCK-0016](COMMAND_EXECUTION_BLOCKS.md#cmd-block-0016-リンク専用テストの通常権限での失敗) | リンク専用検証で `EPERM`。許可された専用実行は成功。OSと実行環境のどちらの層が拒否したかは未特定。 |
| [CMD-BLOCK-0031](COMMAND_EXECUTION_BLOCKS.md#cmd-block-0031-配布ビルドの-electron-取得時の-dns-失敗) | 配布ビルドで `github.com` が `ENOTFOUND`。名前解決失敗を観測。ネットワーク権限が原因かどうかは未確定。 |
| [CMD-BLOCK-0001](COMMAND_EXECUTION_BLOCKS.md#cmd-block-0001-fake-apiを使うプロセスe2eのループバック接続拒否) | 子プロセスのloopback HTTP失敗。外部通信を必要としない検証でもローカル接続の実行許可が別に必要。 |

## 観測から確定できる範囲

今回の通常実行ではWSBの実行ファイル起動で拒否された。許可された実行では管理者グループがdeny-onlyのままWSB照会と可視ランタイム試験が成功した。したがって、この環境で確認できた差は管理者権限の有無ではなく、実行トークンの整合性レベルを含む実行環境の差である。拒否したWindows内部の判定は取得できていない。

ネイティブ選択では補助処理が対象ウィンドウを発見できず、確認ダイアログの試験は成功した。選択失敗の理由をWindowsのアクセス拒否とする証拠は得られていない。過去の `0x80000003` も権限不足の確定証拠にはならない。今回の実試験は許可されたSandbox経路であり、ホストの可視GUI動作は未測定である。

実装の参照先は [可視テスト方針](../scripts/visual-test-policy.js)、[Sandbox実行器](../scripts/run-gui-sandbox.js)、[Sandbox操作定義](../tests-node/test-infrastructure/gui-sandbox.js)、[ACL処理](../src/platform/electron-windows-sandbox-access.js)、[検証段階](../.agents/skills/ataraxia-verify/references/verification.md) にある。
