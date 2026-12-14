# 統合開発計画

## 目的と正本

この資料をAtaraxiaの**唯一の未完了開発計画**とする。各作業の現状、優先順位、依存関係、受け入れ条件、未確認範囲をここで管理する。旧計画に残る作業候補はこの資料へ統合済みの履歴として扱い、進捗の正本にはしない。

製品要求の正本は [`REQUIREMENTS.md`](REQUIREMENTS.md)、動作仕様は [`SPECIFICATION.md`](SPECIFICATION.md)、設計原則は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) である。本計画はそれらを変更せず、既存要求を実装・検証する順序を定める。要求変更が必要になった場合は、既存の変更手続きに従い、本計画から要求を追加しない。

## 計画策定時の状態

過去計画と移行台帳には記録日時・実行環境の異なる記述がある。したがって、下記の未完了候補は着手時に現行ソース、テストカタログ、CI実行結果、実行可能な統合確認で再監査する。古い失敗記録を現在の失敗とみなさず、古い成功記録を現在の受け入れ根拠ともみなさない。

### 現在の進捗

| 優先項目 | 状態 | 現在の根拠・次の作業 |
|---|---|---|
| 1. 現行状態の再監査と移行証跡 | 実施中 | `legacy-test-crosswalk.json`は392件で、covered 236、partial 141、unreviewed 0、retired 15。LTC-0073の会話文脈包含表示、LTC-0248のworkflow失敗後snapshot復元、LTC-0252/0253/0254/0259、LTC-0263、LTC-0272～0279、LTC-0282～0295、LTC-0297～0299、LTC-0301～0306、LTC-0309～0311、LTC-0313/0314、LTC-0316～0321、LTC-0324/0325/0327、LTC-0328～0332、LTC-0336～0338、LTC-0356～0357、LTC-0358～0377、LTC-0378～0390、LTC-0392、LTC-0348～0351、LTC-0354/0355を現行契約と対応付けた。LTC-0245/0246/0250/0260はTask画面状態、GUI子プロセスcursor／起動Port、WPF ViewPortといったElectronへ移植しない旧実装契約としてretired。LTC-0300はユーザー指示に従いProject単位Core設定をretired。partialにはLTC-0247/0249/0256/0257/0271のGUI失敗遷移、workspace全体復元、全画面locale統合、Composer自動高さ、Project画面切替に加え、LTC-0280/0281のmedia inventory／通常Workflow連携、LTC-0296のPrompt Inspection要求照合、LTC-0307/0308/0312/0315/0322/0323/0326の候補挿入・補完、比較UI、queue GUI、preset snapshot、改訂テンプレート管理、プロフィールmenu locale経路に加え、LTC-0333～0335/0339のturn snapshot profile/evidence継承・直接編集GUI・role prompt対応表検査、およびLTC-0340～0347の実モデルE2E個別scenario、LTC-0352/0353の旧WPF操作coverage移行、LTC-0391のsummary非混入workflow回帰testが部分対応として残る。LTC-0269のrole見出しSVG利用も部分対応として残す。LTC-0323はテンプレート検証とMsty importはあるが、Project catalogのCRUDと選択・stale ID拒否の機能実装自体が確認できない。Project一覧・作成・名前変更・境界検査、Sessionタイトル検証、workspace retrieval・PDF/EPUB抽出・filesystem adapter、workspace変更検証・snapshot／checkpoint、prompt inspection、およびCore入力の空配列契約を対応testへ紐付けた。既存covered/partialには会話出力・Markdown・export・検索・翻訳・Session metadata・conversation import・model preset・KoboldCpp設定／起動・表示設定・数値parameter・conversation model・temporary chat・checkpoint／branch・command policy／process runner・診断bundle等の証跡があり、GUI統合不足をpartialに維持する。LTC-0187/0189のPowerShell固有UI契約とLTC-0234の旧SVG geometry parser、LTC-0261の旧C# launcher、LTC-0262/0264～0267のPowerShell/WPF専用試験・XAML資産は移行後の旧経路としてretired。2026-12-14の`npm run test:all`は403 files / 2032 tests（2027 pass、5 skipped、0 fail）で成功し、`npm run test:all:links`は4 files / 5 tests全件成功。crosswalk testは5/5成功。移行台帳はcovered 236、partial 141、unreviewed 0、retired 15。部分対応は優先項目2（GUI操作受け入れ・旧WPF契約の移行）、3（媒体・補完・テンプレート等の機能差）、4（実モデルE2Eの個別scenario）へ割り当てる。仕様書・設計方針・知見・類似製品調査の契約testを新設し通常suiteへ分類した。 |
| 2. Windows通常権限GUI受け入れ | 実施中 | 2026-12-14 10:40 UTC、通常権限のNode.js/Electron 45.6.1開発GUI smokeは387 checks成功、失敗0、表示・有効操作25/25。対して標準配布版`dist/electron-windows-x64/Ataraxia-win32-x64/Ataraxia.exe`を同じGUI smokeから直接起動すると、起動直後に2147483651（0x80000003）、標準出力・標準エラー・アプリ起動ログなしで終了した。配布フォルダーには`ALL APPLICATION PACKAGES`と`ALL RESTRICTED APPLICATION PACKAGES`の読み取りACEがある一方、親階層にはAppContainer用ACEがない。過去に許可された`S-1-15-2-2`通過権を`F:\`から配布フォルダーまで設定する試行は、通常の実行主体で`F:\`のDACL変更がAccess denied（終了5）となり、変更は発生しなかった。パッケージ化smokeはElectron runtime ZIPのGitHub取得でDNS `ENOTFOUND github.com`となった。プロフィール既定設定の画面常設を廃しProject「…」menu経由のdialogにした実装と回帰testは存在する。次は通常権限で配布版が即時終了する差を、実行ファイル・パッケージ内容・AppContainer起動診断から特定する。 |
| 3. 移行差分・実環境依存経路 | 承認済み・未着手 | MIG台帳では利用者データ・native picker・実KoboldCpp等が未確認。優先項目1の差分監査後、必要な個別laneへ分割する。 |
| 4. Core信頼性評価 | 承認済み・未着手 | 過去資料に測定・未達記録が混在する。現行benchmarkと最新artifactの再集計から始める。 |
| 5. OS別CIと旧基盤整理 | 承認済み・未着手 | workflowは存在する。remote実行履歴はこの開始監査では確認していない。旧基盤の削除は上流受け入れ後に限る。 |

本計画の実施はユーザー承認済み。承認済み作業は依存順に進め、受け入れ条件・権限境界を越える変更は別途停止する。

| 領域 | 再監査が必要な候補 | 参照資料 |
|---|---|---|
| Electron移行 | 旧PowerShellテスト392件の対応表、通常権限Windows起動、OS別CI・GUI、実KoboldCpp確認、旧基盤の削除条件 | [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md)、[`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) |
| GUIの操作と表示 | 動的生成要素の操作契約、未確認の異常経路、実画面のテーマ・レイアウト・支援技術確認 | [`ELECTRON_GUI_IMPROVEMENT_PLAN.md`](ELECTRON_GUI_IMPROVEMENT_PLAN.md)、[`GUI_HEADLESS_VALIDATION_PLAN.md`](GUI_HEADLESS_VALIDATION_PLAN.md) |
| Coreの実モデル評価 | 独立ケースでの全工程・Reporter評価、モデル／環境制約下の未完了経路 | [`CORE_RELIABILITY_PLAN.md`](CORE_RELIABILITY_PLAN.md)、[`CORE_COMPLEX_QUERY_PLAN.md`](CORE_COMPLEX_QUERY_PLAN.md) |
| Markdown移行 | 旧PowerShell assertionとの全件照合、他OSの実GUI、remote CI反復 | [`NODEJS_MARKDOWN_MIGRATION_PLAN.md`](NODEJS_MARKDOWN_MIGRATION_PLAN.md) |

## 優先順位と受け入れ条件

### 1. 現行状態の再監査と移行証跡の整理

- `MIG-07`、`MIG-08`～`MIG-19`、テストsuite catalog、GUI操作台帳、CI実行履歴を突合する。
- 旧PowerShell `Test-Case` 392件とMarkdown関連assertionを一件ずつ、移行済み・一部対応・廃止理由付き対象外に分類する。現状の392件はcovered 236、partial 141、retired 15、unreviewed 0である。
- 記録の不一致や参照切れは移行台帳の現行状態を確認して修正し、未照合を完了扱いにしない。
- partialの担当: LTC-0247/0249/0256/0257/0271、0280/0281、0296、0307/0308/0312/0315/0322/0323/0326、0333～0335/0339、0352/0353、0391は優先項目2または3で扱う。LTC-0269と0340～0347は優先項目2または4で扱う。
- **受け入れ:** 未照合項目が0件で、各部分対応には残る動作と担当する作業項目が紐づく。対応関係の検査が通常suiteで通過する。

### 2. Windows配布版の通常権限利用とGUI操作受け入れ

- 同一のWindows x64配布成果物を、対話デスクトップ上の通常権限ユーザーから起動し、AppContainer・ユーザーデータ領域・ログ・KoboldCpp接続・終了の境界を調べる。
- Project／Session、会話、設定、ダイアログ、動的メニューについて、表示要素の棚卸しから操作・最終画面状態・永続化までの契約を確認する。
- テーマ、viewport、フォーカス、アクセシビリティ名、失敗・取消・依存先拒否を、ヘッドレステストと実画面確認に分ける。
- **受け入れ:** 通常権限で配布版を起動し、代表的な主要経路の画面状態と保存結果を確認する。利用可能な操作要素に未確認が残る場合は対象を列挙し、その範囲を受け入れ済みにしない。

### 3. Node/Electron移行差分と実環境依存経路の解消

- 移行監査で見つかったユーザー可視機能・データ保持・安全境界の差を、既存要求と影響リスクから順序付ける。
- Project／Session・会話の実利用者データ経路、native picker、KoboldCpp実バイナリ／実モデル経路は、合成データの検証と別の明示実行laneで評価する。
- MCP stdio、設定・生成プリセット、Markdown描画などの既存計画に未完了項目が残るか再監査し、残る場合はこの統合計画の該当項目へ移す。
- **受け入れ:** 各差分に対応要求、ユーザー操作、保存・副作用の不変条件、担当suiteが明記され、通常テストと必要な統合確認が通過する。実環境で確認できない部分は未確認として記録する。

### 4. Coreの限定された信頼性評価

- `CORE_RELIABILITY_PLAN.md`と`CORE_COMPLEX_QUERY_PLAN.md`に蓄積された測定を、固定合成ケース、独立ケース、モデル反復、全工程E2Eに分けて再集計する。
- 実行環境で可能なら、異なる意図・分野・言語の独立レビュー済みケースを保留集合で測定し、生提案、正規化後の列、全工程完走、Reporter回答の品質を分けて記録する。
- モデル・ローカル通信・実行許可に依存するケースは、通常suiteへ混ぜず、実行前提・期限・終了処理を持つ明示laneにする。
- **受け入れ:** ケース単位の入力条件、モデル識別情報、成果物・Verifier証拠・Reporter回答が追跡可能で、失敗・中断・未実行が成功と混同されない。有限標本から普遍的な正確性や成功率を主張しない。

### 5. OS別CIと旧PowerShell／WPF経路の整理

- Windows/macOS/Linux、Node 22/24の既存CI matrixの最新実行を確認し、OS・実行lane別に成功・失敗・未実行を記録する。
- 実OS GUI、native picker、実モデル、署名・installerはNode matrixの成功とは分けて評価する。
- 旧PowerShell／WPFのコード、CLI、テスト、資料、CI参照を機能単位で棚卸しし、置換済みの責務だけを削除候補とする。
- **受け入れ:** 対応OSごとの根拠が取得され、未実行環境を合格扱いにしない。削除単位は置換先、参照の消失、回帰確認、復旧方法を示し、未移行責務を保持する。

## 依存関係と実施順

1. 現行状態を再監査し、古い計画の候補を解決済み・未完了・対象外に分類する。
2. 移行台帳と操作契約を更新し、実装すべき不足と検証だけが残る不足を分離する。
3. 通常権限のWindows配布版起動を先に確認し、GUI受け入れを妨げる環境・製品原因を切り分ける。
4. 要求とリスクに基づき、機能差、データ移行、外部プロセス経路を小さな縦切りで実装する。
5. Core実モデル測定とOS別CIを専用laneで実施し、結果を同じ計画の作業項目へ記録する。
6. 受け入れ済み単位に限り旧基盤を段階削除する。GUI成果物に影響する変更は必要suite成功後に標準`dist/`を更新する。

## 進捗の記録規則

- 新しい未完了開発計画を別ファイルに増やさず、本資料へ作業項目を追加・更新する。
- 個別作業の設計・検証証拠が詳細資料に必要な場合、その資料は根拠・履歴として保持し、未完了状態と次の作業は本資料へ要約する。
- 作業項目には状態、優先順位と理由、既存の要求ID／移行ID、対象・対象外、依存関係、現状、次の実行可能な作業、受け入れ条件、検証suite・環境、リスク・停止条件、検証結果、未確認範囲を記録する。
- 計画全体の承認後は、承認済み作業を依存・優先順に続けて実装し、通常の実装判断や項目間の移動で承認を取り直さない。ブロック項目は再開条件を残し、独立作業を継続する。計画外・要求変更・別承認境界を要する作業は承認済み項目と混ぜない。
- 進捗通知は開始・重要な原因判明・検証ゲート通過・阻害・完了の節目に絞る。ユーザーがGoalを求めた大きな計画ではGoalを全体成果に対応させ、全受け入れ条件が確認されるまで完了にしない。
- 要求や設計原則の変更は本計画へ書き込まず、それぞれの正本を更新する明示指示を要する。
- テスト・CI・GUI・実プロセス・配布物の結果は実施日時と実行環境を添えて記録し、古い記録を消さずに現在状態を追記で更新する。

### 作業項目の記録形式

```markdown
### 作業名
- 状態: 候補 / 承認済み / 実施中 / 保留 / 検証済み / 完了 / 対象外
- 優先順位と理由:
- 関連要求・移行ID:
- 対象 / 対象外:
- 依存項目:
- 現状と次の作業:
- 受け入れ条件:
- 検証suite・実行環境:
- リスク・停止条件:
- 結果・未確認範囲:
```

## 旧計画の扱い

次の資料は計画の経緯、実験値、実施結果を保存する履歴・根拠資料であり、現在の未完了作業の正本ではない。記載された残作業を継続する場合は、着手前に現状を再監査して本資料へ移す。

- Electron GUI: [`ELECTRON_GUI_IMPROVEMENT_PLAN.md`](ELECTRON_GUI_IMPROVEMENT_PLAN.md)、[`GUI_HEADLESS_VALIDATION_PLAN.md`](GUI_HEADLESS_VALIDATION_PLAN.md)
- Core: [`CORE_RELIABILITY_PLAN.md`](CORE_RELIABILITY_PLAN.md)、[`CORE_COMPLEX_QUERY_PLAN.md`](CORE_COMPLEX_QUERY_PLAN.md)、[`CORE_WORKFLOW_VALIDATION_PLAN.md`](CORE_WORKFLOW_VALIDATION_PLAN.md)
- Node移行・機能: [`NODEJS_MARKDOWN_MIGRATION_PLAN.md`](NODEJS_MARKDOWN_MIGRATION_PLAN.md)、[`MCP_STDIO_PLAN.md`](MCP_STDIO_PLAN.md)、[`MODEL_PARAMETER_PRESETS_PLAN.md`](MODEL_PARAMETER_PRESETS_PLAN.md)
- 2026-12-12～14の日付付き作業記録: [`tasks/`](tasks/) 内の各計画。作業当時の検証証拠を保管し、現行の合否はこの資料と移行台帳から判断する。

## 状態

優先項目1の移行台帳再監査と優先項目2のWindows GUI受け入れを実施中である。後続項目3～5は未着手であり、各旧計画の記載だけから現時点の未完了を断定しない。
