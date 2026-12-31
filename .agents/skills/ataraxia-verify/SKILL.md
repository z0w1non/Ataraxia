---
name: ataraxia-verify
description: AtaraxiaのWindowsテスト選択、検証失敗、ロール契約や実モデル評価の確認に使う。
---

# Ataraxiaの検証

## 適用条件

変更後の検証や失敗調査に使う。資料の閲覧だけには適用しない。変更内容に応じて次の参照を選ぶ。

- 通常・リンク・GUI・配布の検証は [検証段階](references/verification.md)。
- 開発品質と単体テスト設計は [開発品質とテスト設計](references/development-quality.md)。
- UI監査の実行と証拠の扱いは [UI監査の検証手順](references/ui-audit.md)。
- loopback失敗の診断や合成領域の清掃は [失敗診断と清掃](references/safety-diagnostics.md)。
- ロールID、プロンプト、スキーマ、Core実行列の変更は [ロール契約](references/role-contracts.md)。
- 実モデル評価の変更・結果確認は [Core評価](references/core-evaluation.md)。モデル起動や外部接続の許可は別途確認する。

## 作業

変更と失敗リスクから必要な検証を選ぶ。最終受け入れと影響不明時は必須検証を実施する。終了コード、件数、スキップ、失敗を記録し、`scripts/summarize-development-test-output.js` の要約が不足する場合は詳細を確認する。

## 適用しない場面

このスキルは外部通信、既存データ削除、権限拡大を許可しない。未実行の検証を成功扱いしない。
