# 資料の確認事項

## 資料の言語

ルートの README.md を除き説明・見出し・表・注記は日本語にする。識別子、固有名詞、標準技術用語は原表記を保つ。

## 計画への登録と照合

[AGENTS.md](../../../../AGENTS.md#開発計画への追加と優先順位) に従い、開発計画の詳細、進捗行、選択条件を揃える。優先度、requires、parallel、resources、remaining、environment、resume、scope を必要な範囲で設定する。成果だけが必要なら requires に具体的な evidence、完了必須なら complete を指定する。未達の記述と部分一致しない根拠を使う。
選択が変わる場合は development-progress.js の --next 5 と必要な --item を前後で比較する。並行競合は --running で確認する。未知ID、重複、循環は該当範囲を修正する。完了・対象外の移動は開発計画の「履歴への移動」に従う。

## 資料項目の安定識別子

採番台帳は [AGENTS.md](../../../../AGENTS.md#資料項目の安定識別子) を参照する。定義と台帳を同時更新し、廃止番号を再利用しない。NNN は最低3桁、NN は最低2桁とする。既存重複は改番せず資料名で区別する。採番時は documentation-contracts.test.js を実行し、不一致時だけ必要な履歴を確認する。
