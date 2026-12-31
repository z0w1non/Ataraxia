---
name: ataraxia-docs
description: Ataraxiaの要求、仕様、設計、計画、履歴などの資料を整理・更新するときに使う。
---

# Ataraxiaの資料管理

## 適用条件

資料の作成、変更、参照整理を行う場合に使う。資料に書かれた機能を実装するだけの場合は必要な正本を直接参照する。

## 作業

1. 正本が分かる場合は該当節を直接読む。管理先が不明な場合だけ `docs/README.md` を参照する。
2. 要求は `docs/REQUIREMENTS.md`、設計原則は `docs/DESIGN_PRINCIPLES.md` を正本とする。機能詳細はソースコードを正本とし、`docs/SPECIFICATION.md` は人間向けの説明として扱う。要求・方針の変更にはユーザーの明示指示を要する。
3. 計画登録が必要な作業は `docs/DEVELOPMENT_PLAN.md` に集約する。[開発計画への追加と優先順位](../../../AGENTS.md#開発計画への追加と優先順位) に従い、関連する既存項目と選択結果を確認する。履歴の日時・証拠・安定IDを保持する。
4. 表記と参照は [資料の確認事項](references/document-rules.md) を使って確認する。
5. 要求の管理方法は [要求資料の管理](references/requirements-management.md) を参照する。要求の意味と承認はユーザー管理とする。

## 適用しない場面

資料への言及だけで要求変更の許可があったとは扱わない。
