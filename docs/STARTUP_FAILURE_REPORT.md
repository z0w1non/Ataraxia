# GUI 起動失敗の調査記録

## 観測された症状

`Ataraxia.exe` の起動処理が、画面を表示する前の初期化中に例外で終了していた。従来のランチャースモークはXAMLと主要コントロールを生成した直後に終了していたため、この失敗を検出できなかった。

## 原因と修正

1. 進捗状態のView Portは `progress_running` というキーを要求していたが、GUIのコントロールマップには `progress` として登録されていた。初期化中の状態更新で「WPF GUI value target is not mapped: progress_running」が発生する。マップのキーを契約に合わせた。
2. キーボードショートカットのイベントはWPF Adapterに実装されていたが、ApplicationのView Portが許可するイベント種別に `shortcut` がなかった。登録時にパラメーター検証例外となるため、View Port契約へ追加した。

## 再発防止

- `Ataraxia.exe --startup-check-full` は通常のランチャーと同じPowerShell起動・設定・ローカライズ・View Port・WPFコントロール・イベント配線・セッション状態の初期化を通る。
- チェックはメインウィンドウを表示せず、KoboldCppや他の外部プロセスも起動しない。別インスタンスが同じ設定を使用中なら成功扱いせず失敗する。
- `tests/run_launcher_smoke.ps1` がビルド済みexeから完全初期化チェックを実行し、通常テストはexeとソースのSHA-256一致を確認する。
- 進捗View Portのキーと `shortcut` イベント登録を単体回帰テストに追加した。

## 検証結果

2026-12-04に次を実行した。

- `pwsh -File .\tools\Build-Ataraxia.ps1` — 成功。ソース一致のexeとSHA-256マニフェストを再生成。
- `pwsh -STA -File .\tests\run_launcher_smoke.ps1` — 成功。Ataraxia.exe経由の完全初期化を確認。
- `pwsh -STA -File .\tests\run_wpf_control_tests.ps1` — 成功。ウィンドウ非表示のWPFコントロール確認。
- `pwsh -File .\tests\run_tests.ps1` — 247件成功、失敗0件。

GUI統合テストは画面を表示するため実行していない。全テスト中、合成KoboldCppキャッシュの残骸をテスト環境が削除できない警告が一度出たが、そのテストと全体は成功した。

## 起動失敗ログと回収経路

2026-12-06に、ランチャーの起動失敗時に出ていたWindowsエラーダイアログを撤去した。終了コード、Launcher/PowerShellのPID、PowerShellパス、標準出力・標準エラー、ランチャー例外をUTF-8ログへ記録し、`%LOCALAPPDATA%\Ataraxia\logs` が書込不可なら `%TEMP%\Ataraxia\logs` へ退避する。GUI側のログ書込がランチャー指定パスで失敗した場合も、LOCALAPPDATAとTEMPのログ先を順に試す。

現行Electron配布版では `Ataraxia.exe --collect-diagnostics` がMain GUI moduleを読み込まず、直近14日間の `ataraxia-startup.jsonl` と許可済み旧GUIログを `diagnostics-manifest.json` とともにZIPへまとめ、Explorerで出力を表示する。ソース作業環境では `npm run diagnostics:collect` も使える。設定ファイル、プロジェクトデータ、その他のログは含めない。ZIPは自動送信せず、利用者が内容を確認してから修正依頼に添付できる。旧PowerShell/WPF版の回収には `scripts/Collect-AtaraxiaDiagnostics.ps1` を使う。

## 追加検証

- GUI統合テストで存在しない一時設定ファイルを渡し、`Ataraxia.exe` がエラーダイアログを表示せず非ゼロ終了すること、ログにプロセスID・終了コード・標準エラー・一時パスが記録されることを確認する。
- 合成ログを使う回収テストで、対象ログとマニフェストだけが診断ZIPへ入ること、無関係な設定JSONが除外されることを確認する。
- 明示ログパスへの書込失敗後に、別の `Ataraxia/logs` 保存先へエラー詳細を保全できることをFake writerで確認する。

検証結果:

- `pwsh -File .\tools\Build-Ataraxia.ps1` — 成功。ランチャー実行ファイルとSHA-256マニフェストを再生成。
- `pwsh -STA -File .\tests\run_launcher_smoke.ps1` — 成功。
- `pwsh -File .\tests\run_tests.ps1 -GuiIntegration` — 396件成功、失敗0件。ログなしの起動失敗ケース、ZIP回収、通常suite、非表示STA、可視Windows GUIを含む。

## 2026-12-06 の実ログ再調査と修正

利用者環境の `%LOCALAPPDATA%\Ataraxia\logs` から回収した最新の `gui-startup-20261206T051023225Z-abe24bb16e194361b31cb2e8d03e35b7.log` と `gui-startup-20261206T051009900Z-f7082411ea6a4788bd87048e4ce14987.log` は、Launcher PID と PowerShell PID、終了コード1、PowerShellの実パスを記録していた。実パスは `C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe`。標準エラーは `scripts/GuiTextCompare.ps1` の9行目で `MissingEndSquareBracket` が発生したことを示す。

原因は、文章比較のLCS表で使っていた `$table[$row,$column]` 形式の添字がWindows PowerShell 5.1の構文では無効だったこと。配列を一次元化し、行・列を一次元添字へ決定的に変換する実装に変更した。既存の文章比較テストへこの二次元添字を禁止する回帰条件を先に追加し、修正前に失敗することを確認した。

検出漏れの原因は、既存の関数テストと起動スモークがPowerShell 7で通る一方、実利用環境で選択されたWindows PowerShell 5.1で当該スクリプト群を解析・起動する確認が不足していたこと。今後同じ構文問題を見逃さないよう、回帰テストに禁止条件を残し、修正後はWindows PowerShell 5.1で関連スクリプトの構文解析と完全初期化を確認した。

検証結果:

- 修正前 `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern '^Text comparison aligns revisions and rejects excessive input$'` — 回帰条件で失敗。
- 修正後の同コマンド — 1件成功。
- Windows PowerShell 5.1 `Parser::ParseFile` — `Start-AtaraxiaGui.ps1` と `GuiTextCompare.ps1` の解析エラーなし。
- `powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File .\scripts\Start-AtaraxiaGui.ps1 -StartupCheckFull` — 完全初期化成功、不可視、16コントロール。
- Windows PowerShell 5.1だけをPATHに置いた条件で `Ataraxia.exe --startup-check-full` — 終了コード0。
- `pwsh -File .\tools\Build-Ataraxia.ps1` — 成功。
- `pwsh -File .\tests\run_tests.ps1 -GuiIntegration` — 396件成功、失敗0件。起動失敗時のログ出力・ダイアログ抑止、GUI統合、非表示STAを含む。


## 2026-12-09 Electron最小ランタイム再調査

Electron 45.6.1の最小アプリ（アプリ本文はdata URLの固定HTML、Window表示後に300 msで終了）を明示起動したが、Window表示・Rendererログ前に2147483651（0x80000003）で終了した。アプリのbootstrap/Main/Preloadを通らない構成でも再現したため、AtaraxiaのGUI初期化だけを原因とはできず、Electron実行環境または配布バイナリの起動層を含む原因候補が残る。Electron実行ファイルへの--versionも同じ終了コードで、stdoutは改行のみ、stderrとChromiumログは空だった。--disable-gpu、--no-sandbox、--js-flags=--jitlessを個別に指定した診断起動も全て同じ結果。Node自体は通常コマンドと全テストを実行できる。各smokeは終了し、一時作業域のcleanup成功、Electron/Node子プロセス残存なし。Electron可視GUI、画面遷移、実配置矩形の受入れは依然未確認。現在の実行環境ではElectronバイナリ起動層が阻害要因であり、可視デスクトップでの再確認が必要。

## 2026-12-09 修正と再確認

再調査で原因を特定した。Electron 45.6.1のsandbox起動が、`node_modules/electron/dist`にAppContainer (`S-1-15-2-1`) の読み取り・実行ACLがないため拒否されていた。Windows smokeで`--no-sandbox`だけを指定しても解消せず、stderrに当該ACL付与を明示するChromium FATALが出た。

`npm ci`のpostinstallでElectron runtimeの`dist`に継承付きRX権限を設定する。smoke用一時アプリ領域にもRX、`user-data`には書込み権Mを継承付きで設定する。これらのACLを実際に反映した後、Windows runtime smokeは`--no-sandbox`なしで可視Windowを作成し、終了コード0で完了した。smoke起動引数から通常の`--no-sandbox`適用を外し、診断用明示overrideだけを残した。

GUI smokeは前回の`--no-sandbox`付き起動でWindowを作成してRenderer操作を開始し、後段の`settingsDetails.valid=false`で終了コード1だった。その後、dist・smoke app・user-dataへACLを設定したsandbox有効条件で再実行し、Electron Windowとzoom-settings配置測定まで到達した。GUI smoke runnerは`modelRequestParameters`が`modelSettings`領域外にあると判定して不合格となった。Electronプロセス自体は終了コード0、一時データcleanupは成功。GUI smoke全体の合格は未確認である。

回帰テストはWindows ACL引数、非Windowsでの無操作、ACL設定失敗、smoke引数のWindows限定適用を検証する。変更後`npm test`は957件中955成功・1失敗・1 skip。失敗は未変更の`layout-audit.test.js`が、入力fixtureにzoom sampleがすでに含まれる状態で「zoom sampleが欠けるはず」と検証する不整合だった。Electron起動修正と無関係である。実KoboldCpp、通常sandbox有効状態でのWindows製品起動、他OS GUIは未確認。

### 2026-12-09 起動再発の追試

その後のWindows最小runtime smokeでは、標準sandbox・GPU・JIT条件（起動overrideなし）で再び`2147483651 (0x80000003)`となった。固定HTMLの最小BrowserWindowは可視化されず、証拠に残った標準エラーとChromiumログはいずれも空。一時作業域は所有marker・実パス・プロセス終了・再解析ポイント不在の確認後に削除された。よって以前のACL修正後の成功は再現可能な恒久解決を意味しない。今回の証拠だけではACL、Electron/V8、Windows実行hostのどれが原因かを決められず、製品sandboxや権限を変更しない。Node suiteは1,061件成功・失敗0・skip 0。可視GUIと画面配置は未確認である。

2026-12-09時点の外部情報も照合した。Electronの[issue #54614](https://github.com/electron/electron/issues/54614)はWindows 11 26H2上の44.4.1/44.7.0における類似終了値を記録するが、再現test待ちで、当プロジェクトの45.6.1原因を示すものではない。公式[v45.6.2 release notes](https://github.com/electron/electron/releases/tag/v45.6.2)にも同終了値への修正は記載されていない。したがって45.6.2への更新を起動障害の解決と仮定せず、別途version更新する場合は通常の回帰評価を行う。

2026-12-09追記：その後の`npm run smoke:electron`と`npm run smoke:electron-runtime`はいずれも5秒以内にWindow生成前の`2147483651 (0x80000003)`で終了した。読み取り専用の`icacls`確認では`node_modules/electron/dist`と`electron.exe`に`APPLICATION PACKAGE AUTHORITY\ALL APPLICATION PACKAGES`のRX ACEが存在する一方、F:、親ディレクトリ、Temp階層では同じACEを確認できなかった。現在のdist ACLは過去のACL不足とは異なるが、親パスのアクセス判定を含む起動原因は特定できない。ACL変更やsandbox無効化は行っていない。smokeの所有一時領域・証跡はrunnerが削除し、Node／Electron残留processはない。

### 2026-12-09 AppContainer ACLの定量再確認

読み取り専用`icacls`を6パス（`%LOCALAPPDATA%`、`%LOCALAPPDATA%\Packages`、`F:\`、`F:\ChatGPT`、checkout root、`node_modules\electron\dist`）へ実行した。`ALL APPLICATION PACKAGES`のRX ACEは6パス中1パス（Electron `dist`）にあり、実行ファイルまでの親3階層（F:、F:\ChatGPT、checkout root）は0/3。Local AppData親には識別できていない`S-1-15-2-*` ACEが2/2件あり、Packages直下は同形式0件。したがって「ACEがない親階層」という観測は確認できたが、2つのSIDが正規のpackage SIDか残存SIDかは0/2件未解決である。`Get-AppxPackage`によるpackage照合は実行hostからアクセス拒否（1/1）となり、SIDの持主を特定できなかった。ACL変更は0件。

同日時点のElectron可視smokeはWindow到達0/1で、終了値は`2147483651 (0x80000003)`。画面矩形サンプルは0件。Electron上流の[issue #54614](https://github.com/electron/electron/issues/54614)は確認時点でOpenかつ`blocked/need-repro`（単一issue 0/1解決）で、Electron 44.4.1/44.7.0を扱い、45.6.1の原因確定には使えない。[Electron 45.6.2のrelease notes](https://github.com/electron/electron/releases/tag/v45.6.2)の修正記載は2項目中0項目がSTATUS_BREAKPOINT修正だった。別件の[GitHub Desktop issue #22184](https://github.com/desktop/desktop/issues/22184)はLocal AppDataの孤立SIDを外部conflictとして除去後に解消した事例だが、本環境の2 SIDとの一致は0/2確認であり、同根拠として扱わない。調査の結論はACL原因確定ではなく、SID照合・runtime再現とも未達である。

最小runtime smokeはGUID付きTemp領域に合成`main.cjs`と`package.json`を作る一方、Electron processの`cwd`をF:上のcheckoutにしていた。AppContainerから見えない可能性のあるパスを診断対象へ混ぜないよう、合成rootを`cwd`にする契約testを追加し、旧設定での失敗を確認してから変更した。変更後も最小runtime smokeは同じ終了値で失敗したため、checkout CWDだけが原因とは言えない。Electron executable自体の配置・親パスを含む切り分けは残る。

### 2026-12-09 最新GUI smoke再確認

`npm test`は1,121件成功・失敗0・skip 0で終了し、Node実行環境は応答した。一方、`npm run smoke:electron`はWindow生成前に終了コード`2147483651 (0x80000003)`で失敗した。子標準出力は改行のみで、stderrとChromium起動ログは空。smoke runnerは所有証跡を削除し、終了後にNode／Electronプロセスは残っていない。原因を特定できる新しいログは得られず、実画面、画面遷移、配置計測は未確認である。以前の成功記録を今回の現環境へ適用せず、GUI受入れは保留する。

## 2026-12-09 追加のhost診断

`npm run smoke:electron`は4.1秒でWindow生成前に同じ終了コード`2147483651 (0x80000003)`となった。失敗JSONはsmoke所有領域へ保持され、stdoutはCRLF 2文字、stderr・startup log・Chromium logは空。一時データcleanup成功、終了後Node／Electron processなし。読み取り専用`icacls`では`node_modules/electron/dist`と`electron.exe`に`APPLICATION PACKAGE AUTHORITY\ALL APPLICATION PACKAGES`の継承RX ACEがある一方、`F:\`、`F:\ChatGPT`、`F:\ChatGPT\Ataraxia`には該当ACEがない。Application event logの検索は実行hostから`unauthorized operation`で拒否され、ユーザーのCrashDumps／WER ReportArchive／ReportQueueにもElectron該当項目はなかった。これらの観測だけでは親directory ACLが原因と断定できないため、権限・sandbox・製品起動条件は変更していない。配置矩形・画面遷移は未確認。

## 2026-12-09 Electron配置パス仮説の比較診断

F:上のElectron runtimeがAppContainer childから参照できない仮説を切り分けるため、node_modules/electron/distの73 file・375,112,891 byteをGUID付きTemp診断領域へ一時複製し、コピー先の`electron.exe --version`を起動した。コピー先はCodex AppContainer用Temp配下で、smoke用user-data／Rendererを作らずに比較した。結果は同じ2147483651（0x80000003）、標準出力の改行以外なし、標準エラーなし。よって実行ファイル配置の親path ACLだけでは説明できない。GUID marker、Temp rootとの実path関係、reparse point 0件を確認後に一時領域を削除（cleanup 1/1）。ACL変更0件。`cdb`、`windbg`、`procdump`は利用可能host commandに0/3導入されておらず、この実行hostではexception stackを回収できない。
