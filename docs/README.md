# 資料案内

このページは、Ataraxia の資料を役割ごとに探すための索引である。要求・仕様・設計・証拠の正本は役割ごとに保ち、未完了の開発計画は [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) に集約する。旧計画と日付付き計画は履歴・根拠資料として残す。

## 正本と基本資料

| 資料 | 役割 |
|---|---|
| [`REQUIREMENTS.md`](REQUIREMENTS.md) | 製品に求める成果・制約・受け入れ条件を記すユーザー管理の正本。 |
| [`SPECIFICATION.md`](SPECIFICATION.md) | 現在の製品動作と設定・データ形式を記す仕様。要求を具体化し、要求自体は追加・変更しない。 |
| [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) | 実装・レビューで用いる設計原則。製品要求や具体的な動作仕様の代わりにはしない。 |
| [ルートの `README.md`](../README.md) | 利用者向けの概要、導入、基本的な使い方。 |
| [`AGENTS.md`](AGENTS.md) | 資料作成時の補足規則と、要求・仕様・設計資料の役割分担。 |

製品の要求、動作仕様、設計方針を確認するときは、それぞれの資料が扱う範囲を保つ。資料間で矛盾を見つけた場合、実装状況や古い計画記録から要求の意味を推定せず、該当する正本に照らして確認する。

## アーキテクチャと移行

| 資料 | 役割 |
|---|---|
| [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) | アーキテクチャ再設計の設計記録と段階的な移行状況。本文中で廃止とされた旧項目は履歴として扱う。 |
| [`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) | Node.js/Electron移行における機能・テスト・GUI操作の対応と移行証拠を追跡する台帳。 |

移行の現在地を調べる際は、移行台帳と関連する実装・検証記録を確認する。日付付きの進捗は記録時点の事実であり、現在の完了状態を単独では保証しない。

## 計画・調査

| 資料 | 役割 |
|---|---|
| [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) | 未完了作業の唯一の正本。優先順位、承認範囲、依存関係、進捗、受け入れ証拠を管理する。 |
| [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) | 再設計のアーキテクチャ判断と安定ID付き移行段階。未完了作業の進捗は統合開発計画と対応付ける。 |

既存の計画書は実装・測定の経緯を保持する履歴資料である。残件が現行でも有効な場合は、開始前に再監査して統合開発計画へ移す。

## 調査資料

| 資料 | 役割 |
|---|---|
| [`LOCAL_AGENT_FRONTEND_RESEARCH.md`](LOCAL_AGENT_FRONTEND_RESEARCH.md) | ローカルエージェント対話フロントエンドの調査・適合判断・計画。 |
| [`LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md`](LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md) | SillyTavern以外の製品調査と機能導入候補の記録。 |

調査資料の採否や提案は受け入れ済み要求とは区別する。過去の計画・調査記録は製品要求を追加したり、現在の仕様を上書きしたりしない。

## 検証・障害・運用記録

| 資料 | 役割 |
|---|---|
| [`GUI_OPERATION_VERIFICATION.md`](GUI_OPERATION_VERIFICATION.md) | GUI操作経路、検証対象、実施結果と未確認範囲の記録。 |
| [`STARTUP_FAILURE_REPORT.md`](STARTUP_FAILURE_REPORT.md) | GUI起動障害の観測、原因調査、修正、再確認の履歴。 |
| [`COMMAND_EXECUTION_BLOCKS.md`](COMMAND_EXECUTION_BLOCKS.md) | 実行を阻害されたコマンドについて、観測事実と制約を記録する台帳。 |

検証記録は記載された環境・日時・範囲に対する証拠として読む。過去の成功や阻害記録だけから、現在の状態や後続操作の許可を推定しない。

## 知見・制約・ライセンス

| 資料 | 役割 |
|---|---|
| [`ENGINEERING_KNOWLEDGE.md`](ENGINEERING_KNOWLEDGE.md) | 再利用可能な開発知見を安定ID付きで記録する。 |
| [`ISSUES.md`](ISSUES.md) | 既知の制約と改善候補を記録する。 |
| [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | 実行時・配布時に含まれる第三者ソフトウェアのライセンス通知。 |

## 読み進め方

1. 製品が満たすべきことは [`REQUIREMENTS.md`](REQUIREMENTS.md) で確認する。
2. 現在の製品動作や設定を調べるときは [`SPECIFICATION.md`](SPECIFICATION.md) を参照する。
3. 実装・レビュー上の判断は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) と関連する設計記録で確認する。
4. 移行、計画、調査、検証の経緯は上記の該当資料を参照し、日付と対象範囲を併せて読む。

資料を更新するときは、内容の役割を保ち、要求・仕様・方針・計画・証拠を一つの記述へ混在させない。参照先を追加・変更した場合は、この索引と関連資料のリンクも合わせて確認する。
