# 2026-12-12 Electron UI整合とセッション承認導線

> この資料は個別作業の履歴である。未完了作業は[統合開発計画](../DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

## 対象と根拠

- 対象はツールチップ、Project／Session一覧、検索入力、設定の共通パネル、Sessionコマンド承認、Sessionコンテキストメニューである。
- 関連方針は `POL-013`（GUI操作から最終表示まで検証）と `POL-014`（報告経路の再現・検出漏れ確認）。要求正本 `docs/REQUIREMENTS.md` の内容は変更しない。
- 現状の調査では、Session選択色を通常背景が後から上書きする規則がある。コマンド承認UIはSettings配下に固定され、選択中Sessionを暗黙に保存先とする。

## 作業順

1. 失敗回帰テストを追加し、吹き出しの向き、選択色の可読性、Project／Session行の階層・伸長、検索クリアSVG、共有背景・グループStyleを固定する。
2. コマンド承認を各Sessionの`...`メニューに結び、対象Sessionを明示したDialogから読込・保存する。Settingsから旧表示を除く。
3. Sessionサブメニューはhoverとキーボードfocusで開き、ポインターが所有項目とサブメニュー間を移動しても閉じないようにする。
4. 影響するElectron UI suite、スモーク契約、構文・差分検査を実行し、可能なら正規配布先へ上書きする。

## 受け入れ確認

- 選択中Session名が選択面上で読め、Project選択面は不透明である。
- ProjectボタンとSessionボタンが一覧行幅を埋め、操作アイコンは枠線なし。Project行自体は枠線なし。
- SettingsとProject欄の面色は同じ共有トークン。複数グループの角丸・文字太さは共通Styleで揃う。
- SessionメニューからそのSessionの承認Dialogを開き、正しいSessionに保存できる。Session submenuはhover/focusで開く。
- テストで確認した内容と実画面／配布物の未確認条件を分けて報告する。
