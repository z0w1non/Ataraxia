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
