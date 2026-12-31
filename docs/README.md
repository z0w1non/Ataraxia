# 資料案内

このページは資料の索引である。作業時は該当する正本の節だけを読む。未完了の開発計画は [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) に集約し、履歴は必要な場合だけ参照する。

## 正本と基本資料

| 資料 | 役割 |
|---|---|
| [`REQUIREMENTS.md`](REQUIREMENTS.md) | 製品に求める成果・制約・受け入れ条件を記すユーザー管理の正本。 |
| [`SPECIFICATION.md`](SPECIFICATION.md) | 現行ソースコードの動作と設定・データ形式を人間向けに説明するビュー。 |
| [JSON構造カタログ](SPECIFICATION.md#json-contracts) | 実装されたJSONの構造・制約・共通検証規則の説明。 |
| [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) | 実装・レビューで用いる設計原則。製品要求や具体的な動作仕様の代わりにはしない。 |
| [ルートの `README.md`](../README.md) | 利用者向けの概要、導入、基本的な使い方。 |
| [`AGENTS.md`](../AGENTS.md) | 作業時の共通指示。 |
| [`ENGINEERING_KNOWLEDGE.md`](ENGINEERING_KNOWLEDGE.md) | 開発判断に活用する知見、採否の理由、再検討条件の参考資料。 |

製品要求と設計原則はそれぞれの正本を参照する。機能詳細はソースコードを正本とし、資料との相違は要求・設計原則への適合を確認して解消する。開発知見は判断の参考として用いる。

## アーキテクチャと移行

| 資料 | 役割 |
|---|---|
| [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) | アーキテクチャ再設計の設計記録と段階的な移行状況。本文中で廃止とされた旧項目は履歴として扱う。 |
| [`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) | Node.js/Electron移行における機能・テスト・GUI操作の対応と移行証拠を追跡する台帳。 |
| [`NODEJS_MIGRATION_HISTORY.md`](NODEJS_MIGRATION_HISTORY.md) | 移行台帳から分離した日付付きの実施証拠。 |

移行の現在地を調べる際は、移行台帳と関連する実装・検証記録を確認する。日付付きの進捗は記録時点の事実であり、現在の完了状態を単独では保証しない。

## 開発時の資料参照

`node scripts/find-development-context.js --id REQ-014 --id POL-018` は識別子を正本へ解決し、一致行と見出しを表示する。`--file docs/DEVELOPMENT_PLAN.md --query DEV-121` で明示した資料を検索できる。見出し一覧は `--file` だけ、行範囲は `--file docs/DEVELOPMENT_PLAN.md --lines 590:610` を使う。

検索結果には総一致数と省略数を含める。件数は `--limit` で最大50件、行範囲は最大80行とする。長い行は省略表示する。必要な契約・共有利用箇所が見つからない場合は、対象ファイルや検索語を広げて確認する。検索対象は資料とプロジェクト専用スキルに限定し、`projects/` や生成物は読まない。

長い行の一部分は `--file docs/DEVELOPMENT_PLAN.md --lines 197:197 --characters 400:600` のように取得する。文字位置は UTF-16 の0始まりで、末尾位置を含まない。単一行で最大4,096文字を取得し、全長と続きの位置を返す。

一致行が上限を超える場合は、同じ識別子または検索条件で `continuation.offset` を `--offset` に、`continuation.document_sha256` を `--document-sha256` に指定して続きを取得する。資料が変わった場合は先頭から取得し直す。継続時は資料または識別子を一つに限定する。

文字列検査の確認には `node scripts/audit-test-assertions.js --file tests-node/electron/gui-smoke-evidence-contract.test.js --offset 0 --limit 40` を使う。行順の候補、表記一致群、省略群数を返す。続きは `next_offset` を指定する。候補の一致だけでは重複と確定しない。

長い作業の引き継ぎには `node scripts/development-checkpoint.js capture --file <変更元> --file <関連テスト> --item DEV-123 --record <性能記録ID>` を使う。出力JSONを作業記録に保存し、再開時は標準入力から `node scripts/development-checkpoint.js verify` へ渡す。対象ファイル、計画状態、環境、記録の指紋と、指定テストの成功・内容を照合する。終了コード2は再確認が必要な状態を示す。変更元の実行時点の同一性は証明しないため、関連する製品依存や外部状態の変更は別途確認する。

永続記録が必要な場合は `capture` に `--save` を加える。表示されたIDを `verify --saved <ID>` に渡す。所有マーカー付きの `runtime/development-checkpoints/` に新規記録を保存し、既存記録は上書きしない。対象テストの指紋が一致し、全ケース実行・成功・スキップなしの場合だけテスト範囲一致とする。再確認対象は `revalidation_paths` に出力する。

## GUI設計

| 資料 | 役割 |
|---|---|
| [動的メニューの操作契約](UI_DYNAMIC_MENU_CONTRACTS.md) | 対象と状態に応じたメニュー操作の契約。 |
| [GUIコントロール階層](DESIGN_PRINCIPLES.md#gui-control-hierarchy) | GUIのDOM親子関係とメニュー・ダイアログの配置関係。 |
| [画面要素の用語集](DESIGN_PRINCIPLES.md#gui-terminology) | 画面要素の統一名称、位置、従来の呼称。 |
| [UI設計ガイドライン](DESIGN_PRINCIPLES.md#ui-design-guidelines) | 共有資源を使う際の配置・状態・操作の実務指針。 |
| [`UI_DESIGN_AUDIT.json`](UI_DESIGN_AUDIT.json) | 画面と規則ごとの監査状態・証拠を機械処理する記録。 |
| [操作契約のテスト資産](../tests-node/contracts/ui-operation-contracts.json) | 操作経路と期待状態を検査する機械処理用の契約。 |
| [UI監査の証拠確認手順](DESIGN_PRINCIPLES.md#ui-audit-review-guide) | 監査証拠の確認順序と判定方法。 |

## 計画・調査

| 資料 | 役割 |
|---|---|
| [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) | 未完了作業の唯一の正本。優先順位、承認範囲、依存関係、進捗、受け入れ証拠を管理する。 |
| [`TEST_BOUNDARY_COVERAGE.md`](TEST_BOUNDARY_COVERAGE.md) | 重要な失敗経路と単体・操作・実行環境の検査先を対応付ける。 |
| [`DEVELOPMENT_EXECUTION_HISTORY.md`](DEVELOPMENT_EXECUTION_HISTORY.md) | 開発計画から分離した過去の状態と実施・検証記録。 |
| [`DOCUMENT_INVENTORY.json`](DOCUMENT_INVENTORY.json) | 資料の責務、正本、参照元、更新時刻と同一内容の候補を記録した棚卸し。 |

棚卸しは `node scripts/audit-document-inventory.js` で再生成する。更新時刻は走査時のファイル時刻を示す。参照は相対Markdownリンクと明示パスを対象とし、動的参照や意味的な重複は読取レビューで確認する。

旧計画書は実装・測定の経緯を保持する履歴資料である。現行でも必要な残件が見つかった場合は、開発計画に集約する。棚卸しの生成結果と監査記録は、記載された範囲の確認に用いる。

## 調査資料

| 資料 | 役割 |
|---|---|
| [`LOCAL_AGENT_FRONTEND_RESEARCH.md`](LOCAL_AGENT_FRONTEND_RESEARCH.md) | ローカルエージェント対話フロントエンドの調査・適合判断・計画。 |
| [`LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md`](LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md) | SillyTavern以外の製品調査と機能導入候補の記録。 |
| [`LOCAL_AGENT_RUNTIME_RESEARCH.md`](LOCAL_AGENT_RUNTIME_RESEARCH.md) | ローカルエージェント実行基盤の比較と追加機能の改善候補。 |
| [`LOCAL_AGENT_FRONTEND_HISTORY.md`](LOCAL_AGENT_FRONTEND_HISTORY.md) | 両調査の詳細な判断・実施証拠。現在の残作業は開発計画で管理する。 |
| [`CORE_RELIABILITY_HISTORY.md`](CORE_RELIABILITY_HISTORY.md) | Core評価の実施履歴と測定結果。 |
| [`ELECTRON_GUI_IMPROVEMENT_HISTORY.md`](ELECTRON_GUI_IMPROVEMENT_HISTORY.md) | Electron GUI改善の日時別の実施記録。 |
| [旧開発計画の記録](DEVELOPMENT_EXECUTION_HISTORY.md#旧開発計画の記録) | Core評価、GUI改善、MCP、プリセット、Markdown移行の過去の計画と検証記録。 |
| [個別作業の履歴](DEVELOPMENT_EXECUTION_HISTORY.md#individual-work-history) | 日付付きの個別作業記録。現在の残作業は開発計画で確認する。 |

調査資料の採否や提案は受け入れ済み要求とは区別する。過去の計画・調査記録は製品要求を追加したり、現在の仕様を上書きしたりしない。

## 検証・障害・運用記録

| 資料 | 役割 |
|---|---|
| [`GUI_OPERATION_VERIFICATION.md`](GUI_OPERATION_VERIFICATION.md) | GUI操作経路、検証対象、実施結果と未確認範囲の記録。 |
| [`GUI_OPERATION_VERIFICATION_HISTORY.md`](GUI_OPERATION_VERIFICATION_HISTORY.md) | GUI操作検証の日時別の結果と再確認記録。 |
| [`UI_DYNAMIC_MENU_CONTRACTS.md`](UI_DYNAMIC_MENU_CONTRACTS.md) | 動的メニューの表示条件、操作対象、権限境界と保存・取消の対応。 |
| [`STARTUP_FAILURE_REPORT.md`](STARTUP_FAILURE_REPORT.md) | GUI起動障害の観測、原因調査、修正、再確認の履歴。 |
| [`COMMAND_EXECUTION_BLOCKS.md`](COMMAND_EXECUTION_BLOCKS.md) | 実行を阻害されたコマンドについて、観測事実と制約を記録する台帳。 |
| [`VISIBLE_TEST_PERMISSIONS.md`](VISIBLE_TEST_PERMISSIONS.md) | 表示ありテストの実行先、必要な権限、失敗記録と切り分け。 |
| [`RAG_RETRIEVAL_REVIEW.md`](RAG_RETRIEVAL_REVIEW.md) | RAG検索集合の読取レビューと評価上の制約。 |

検証記録は記載された環境・日時・範囲に対する証拠として読む。過去の成功や阻害記録だけから、現在の状態や後続操作の許可を推定しない。

`runtime/` の証拠パスは実行環境に依存する。履歴では識別用の文字列として記録し、Gitの取得だけで実体を参照できるとは扱わない。証拠の再確認時はファイルの存在と対象実行を照合する。

## 知見・制約・ライセンス

| 資料 | 役割 |
|---|---|
| [`ISSUES.md`](ISSUES.md) | 現在の制約と関連する検証・改善の管理先を示す。 |
| [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | 実行時・配布時に含まれる第三者ソフトウェアのライセンス通知。 |

## 読み進め方

1. 製品が満たすべきことは [`REQUIREMENTS.md`](REQUIREMENTS.md) で確認する。
2. 現在の製品動作や設定は [`SPECIFICATION.md`](SPECIFICATION.md) を入口として、対応するソースコードで確認する。
3. 実装・レビュー上の判断は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) と関連する設計記録で確認する。
4. 移行、計画、調査、検証の経緯は上記の該当資料を参照し、日付と対象範囲を併せて読む。

資料を更新するときは、内容の役割を保ち、要求・仕様・方針・計画・証拠を一つの記述へ混在させない。参照先を追加・変更した場合は、この索引と関連資料のリンクも合わせて確認する。

## 資料項目の採番台帳

恒久参照する項目には台帳の次番号を使い、定義と台帳を同時に更新する。欠番・廃止番号は再利用しない。形式・重複・不明参照は自動検査し、履歴調査は不一致時に限る。詳細は [採番規則](../.agents/skills/ataraxia-docs/references/document-rules.md#資料項目の安定識別子) を参照する。

| 種別 | 形式 | 主な管理先 | 割当済み最大ID |
|---|---|---|---|
| 製品要求 | `REQ-NNN` | `docs/REQUIREMENTS.md` | `REQ-085` |
| 設計方針 | `POL-NNN` | `docs/DESIGN_PRINCIPLES.md` | `POL-021` |
| 開発知見 | `KNW-NNN` | `docs/ENGINEERING_KNOWLEDGE.md` | `KNW-078` |
| アーキテクチャ移行段階 | `MIG-NN` | `docs/ARCHITECTURE_REDESIGN.md` | `MIG-20` |
| 改善案 | `IMP-NNN` | 各改善案・履歴の管理資料 | `IMP-075` |
| 開発作業 | `DEV-NNN` | `docs/DEVELOPMENT_PLAN.md` | `DEV-437` |
