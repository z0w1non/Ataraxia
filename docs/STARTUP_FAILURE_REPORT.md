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

`scripts/Collect-AtaraxiaDiagnostics.ps1` は直近14日間の `gui-startup-*.log`、`gui-error-*.log`、`gui-workflow-debug.jsonl` を `diagnostics-manifest.json` とともにZIPへまとめる。設定ファイル、プロジェクトデータ、その他のログは含めない。ZIPは自動送信せず、利用者が内容を確認してから修正依頼に添付できる。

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
