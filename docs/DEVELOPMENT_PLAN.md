# 統合開発計画

## Goalによる計画の継続実行

開発計画全体の完遂を意味するGoalは、文言にかかわらず以下の承認済みの開発順と各項目の先行条件を実行範囲とする。特定の段階や項目に限定されたGoalはその範囲を優先する。進捗表が候補でも本文で実施承認済みの範囲は、根拠を確認して状態を更新できる。任意候補の採用や別途承認を要する変更は保留する。

担当ごとに独立したコード実装を専用worktreeへ委任し、親も別の実装を進める。同一ファイルは統合時に意図を照合し、排他検証は順に行う。担当完了ごとに選択条件を再評価して統合・関連検証・進捗更新を行い、次の実装に着手する。

全必須条件と統合後の検証を確認して終了する。実行可能な項目がないだけでは完了としない。未達の必須条件がある場合は阻害理由を示し、任意候補と区別する。

## 承認済みの開発順と並行作業

2026-12-22の承認に基づき、以下の順序を従来の優先順位より優先する。番号は作業を選ぶ目安とし、段階全体の完了を次段階の開始条件にはしない。個別の先行条件と安全境界を守り、独立した作業を進める。承認は各項目に記載した開発・評価の範囲に限り、評価対象の採用、既定値変更、外部送信、利用者環境の変更を含まない。

| 優先順 | 対象と先行条件 | 並行できる範囲・判定 |
|---|---|---|
| 1 開発・検証の効率化 | 基準測定と作業選択の整備は完了。残る効率化は段階2〜8の実行可能な開発を先に進めるため、優先度9に移す。追加候補DEV-311〜318も同じ扱いとし、実表示・配布版の工程別計測を新規候補の先頭に置く。 | 製品開発を直接阻む問題、安全上の問題、回帰、必須検証は該当する開発の一部として必要な範囲だけ先行する。 |
| 2 React移行 | 次の主要目標とする。DEV-256で方式を判断し、DEV-259〜265を下記の依存順で進める。 | 効率改善の全件完了を待たない。DEV-260後の一覧と設定は独立して移行できる。 |
| 3 実行基盤の安定化 | DEV-208、DEV-210の残条件を確認し、DEV-223、DEV-225、DEV-228で予算・根拠・時間の記録を整える。DEV-226の判断はDEV-208後。DEV-224の採点条件を固定し、DEV-211でCoreを比較する。 | React移行と並行する。DEV-211に必要なDEV-222の基準測定を先行し、モデル別の最適化とは分ける。確認質問の画面拡張は移行後とする。 |
| 4 UI/UX改善 | DEV-265完了後、DEV-212〜215を優先する。タイムラインと復旧は段階・時間・待機の記録、変更確認は根拠と許可の契約、DEV-216は予算の計測値が揃ってから接続する。DEV-267で構造化状態を導入する。全面再設計候補のDEV-281〜291はDEV-265完了後に棚卸しとメニュー再編から進める。 | 下記の再開条件を適用する。契約に依存しない改善はバックエンド比較を待たない。 |
| 5 Web版 | DEV-265完了後、対象画面の共通操作が確定した範囲からDEV-257、DEV-258の順に進める。 | 閲覧と実行の権限を分離し、独立した監査項目の完了は待たない。 |
| 6 バックエンド比較 | DEV-145で条件を固定し、DEV-146、DEV-147の起動・接続確認後にDEV-148〜150を比較し、DEV-151で採否の根拠をまとめる。 | 条件整備、現行の基準測定、接続確認は先行可能。判断が保留なら既定を維持し、比較できる範囲を記録する。 |
| 7 性能・効率改善 | DEV-151の判断を踏まえてDEV-220〜222、DEV-229〜232の実モデル最適化を評価する。DEV-220→DEV-230→DEV-231の順で取得漏れ、影響追跡、検証選択を確認する。実モデルの追加比較とロール改善残件はDEV-234に集約して保留し、他の承認済みテスト改善・機能開発を優先する。 | 合成試験と比較準備は先行可能。検出漏れや安全性の低下があれば採用を止める。 |
| 8 高度な自律実行 | DEV-233〜240の未完了分を統合・評価する。DEV-233はDEV-223・229、DEV-234はDEV-222、DEV-237はDEV-209・225、DEV-238はDEV-229・223、DEV-239はDEV-224・231、DEV-240はDEV-224・226の成果を使う。 | 既存実装を保持する。予算・権限・取消・品質の判定が揃うまでは統合範囲を広げない。 |

段階8の追加候補では、DEV-276でエージェントの権限判定と操作の制御を共通化する。DEV-276とDEV-265の完了後、DEV-277で権限管理画面を整備し、DEV-275でセッション目標に沿った自動実行に権限判定を適用する。DEV-275はDEV-223の予算計測とDEV-224の採点票も利用する。DEV-277とDEV-275に相互依存はなく、共有画面の変更とWindows GUI検証は順に行う。

段階8の会話による設定操作は、DEV-319・320で参照と確認付き変更を先行できる。DEV-321で権限管理と統合した後、DEV-322の範囲指定とDEV-323の診断を独立に進め、両方の完了後にDEV-324で自動調整を評価する。

段階8のロール拡張候補はDEV-207の契約検査を使い、DEV-278、DEV-275の目標制御、DEV-279、DEV-280の順を目安に比較する。目標制御の4候補はDEV-275に統合する。前段が保留でも独立した候補の比較は進められる。共通契約の変更と同じモデルを使う測定は直列に行う。

段階8の追加候補としてDEV-292〜310で媒体生成を扱う。DEV-292〜297の自動準備と画像生成を優先し、DEV-298〜299の表示と資源管理、DEV-300の動画生成へ進む。DEV-303のロール比較は契約が揃えば先行できる。DEV-145〜151のテキスト推論比較と分け、既定バックエンドの変更を前提にしない。取得・実機評価は権限と資源の範囲を照合し、同じGPU、保存先、管理プロセスを競合させない。

### 実モデル評価とロール改善の残作業

2026年12月24日の指示により、バックエンド比較はDEV-145〜151、ロール別モデル評価はDEV-234、ロール改善はDEV-278〜280・303に分離したまま後回しにする。既存証拠を保持し、他のテスト改善と機能追加を優先する。

### 実モデル評価の集約

Windows x64で同一モデル・生成設定・合成課題・採点票・資源計測方法の評価をまとめる。比較対象の一条件だけを変え、モデルやバックエンド自体を比較する場合も他の条件を固定する。環境、版、変更指紋、実行ID、品質、安全性、時間、トークン、再試行、RAM・VRAMを記録し、各作業IDから共通の証拠を参照する。条件差、欠測、競合による測定への影響があれば該当比較を保留し、条件を揃えて再測定する。合成試験を実モデルの成功に数えない。

### 検証用OSSの試験導入候補

段階1の任意改善（優先度9）として、実施承認後に次の順で評価する。各候補は独立して採否を判断し、製品開発の前提にしない。REQ-008〜010に沿い、Windowsで同じ合成事例を使って既存検査と試験追加後の検出結果、所要時間、保守負荷を比較する。開発用依存に限定し、版・ライセンス・配布物への混入有無を確認する。既存の検出能力を維持し、追加の検出や保守削減が負担に見合うかを根拠とともに記録して評価を終える。正式導入は別途判断する。

| 順序・対象 | 比較方法と受け入れ条件 |
|---|---|
| 1 DEV-269 [fast-check](https://github.com/dubzzz/fast-check) | node:testでJSON修復案の構造と許可外コマンドの拒否を検査する。拒否時に副作用がないこと、意図的に失敗させた合成例を縮小し、シードと再生経路から再現できることを確認する。 |
| 2 DEV-270 [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) | Domain・Applicationからの禁止依存、循環依存、正常な依存の合成例で見逃しと誤検出を比較する。集約可能な検査と、process.envなど引き続き個別検査が必要な範囲を区別する。 |
| 3 DEV-271 [axe-core](https://github.com/dequelabs/axe-core) | Electronの設定画面とダイアログを開いた状態でラベル、ARIA、コントラストを検査する。既存の操作・アクセシビリティツリー検査を維持し、追加検出、誤検出、手動確認が必要な項目を分類する。 |

### DEV-268 開発運用の簡素化

承認された第1・第2段階を対象に、局所変更の登録・記録を省略できる条件、差分による再評価、検証範囲とテスト先行条件を整理する。DEV-266の選択結果を再利用し、資料契約と作業選択の検査で参照先・台帳・既存の依存条件を確認する。配布頻度の変更（案-05）は保留とし、利用頻度を踏まえた別途の採用指示があれば再検討する。

### DEV-266 依存関係に基づく作業の自動選択

REQ-008〜010、POL-004、POL-011に沿い、進捗表の状態と証拠を維持して `scripts/development-progress.js` の選択処理を改善する。実装までは `--next` が返す掲載順の候補と各節の着手条件を照合する。掲載順だけで実行可否を判断しない。

1. 進捗表のIDに優先度、先行必須ID、並行可否、実装・検証の残条件、評価環境、再開条件、影響範囲を対応付ける。必須の完了条件と、先に準備できる作業を区別する。状態と証拠は進捗表だけで管理する。
2. `--next` は着手可能な作業を優先度、同順位では計画順で選ぶ。候補・保留・完了・対象外と先行条件未達の項目を除き、独立項目を繰り上げる。`--item` で除外理由と残条件を確認できるようにする。状態の自動変更やコマンドの自動実行は対象外とする。
3. Windowsのヘッドレス試験で、未達・解除・並行可否・同順位・明示照会・既存集計の不変性を確認する。未知ID、重複、循環では誤った作業を返さず原因を示す。実計画でDEV-265完了前に移行後のUI/UX作業を選ばず、DEV-238を必要な成果より先に選ばないことを確認する。

### 作業選択条件

`node scripts/development-progress.js --next 5` は着手可能な項目を優先度順に表示する。`--item DEV-266` は除外理由と再開条件を照会できる。`--running DEV-120` は実行中の項目を指定する。変更範囲が重なる候補は統合リスクを表示し、排他実行資源が競合する候補は除く。並列実行や状態変更は行わない。

未完了項目の優先度と先行成果を記録する。数値が小さいほど優先する。完了・対象外は進捗表を参照し、選択しない。成果の照合には進捗表の検証記録を使う。記録の更新時は成果の有効性を再確認する。実行は自動化しない。

変更対象は `file:` に続けてリポジトリ相対パスを指定する。同じファイルや作業分類の重複は `integrationRisks` に表示し、別 worktree で並行できる。GUI、測定、モデルなどの排他資源は直列化する。未分類の資源は保守的に排他として扱う。
既存の `parallel` は旧記録として保持する。明示的に直列化が必要な場合は `serialReason` に理由を指定する。統合時は共通基点から双方の意図と差分を照合し、両方の受け入れ条件を検証する。
実装後の排他検証は `verificationResources` に分ける。`--verifying DEV-120` で検証中の項目を指定すると、共有資源の検証待ちを表示する。実装は継続できる。従来の `resources` に残る実行資源は引き続き作業全体で排他とする。
全体回帰など他作業の変更を含む検証は `verificationAfter` に完了を待つ項目を指定する。実装の着手判定とは分け、指定項目の完了後に実施する。個別検証も同じファイルを変更する作業とは調整する。

<!-- development-work-selection -->
```json
{
  "DEV-104": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-104 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"翻訳変更とGUI検査"},
  "DEV-105": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-105 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"利用経路と復旧の検証"},
  "DEV-107": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-107 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了に加え従来の再開条件を維持","scope":"実支援技術と強制色"},
  "DEV-108": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-104","complete":true},{"id":"DEV-105","complete":true},{"id":"DEV-107","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-108 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了に加え従来の再開条件を維持","scope":"UI/UX総合受け入れ"},
  "DEV-120": {"priority":1,"requires":[],"parallel":true,"resources":["測定"],"remaining":"DEV-120 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"Codex利用量の測定"},
  "DEV-131": {"priority":9,"requires":[],"parallel":true,"resources":["測定"],"remaining":"DEV-131 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"委任が明示的に許可され、同条件の総利用量と完遂率を測定できる","scope":"作業分割と並行性"},
  "DEV-132": {"priority":9,"requires":[{"id":"DEV-120","complete":true}],"parallel":true,"resources":["測定"],"remaining":"DEV-132 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"文脈再利用の評価"},
  "DEV-134": {"priority":9,"requires":[{"id":"DEV-120","complete":true}],"parallel":true,"resources":["測定"],"remaining":"DEV-134 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"利用可能なモデル・推論設定と合成課題の比較環境が提供される","scope":"モデルと推論設定の評価"},
  "DEV-135": {"priority":9,"requires":[{"id":"DEV-120","complete":true}],"parallel":true,"resources":["測定"],"remaining":"DEV-135 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"利用量改善の受け入れ"},
  "DEV-136": {"priority":9,"requires":[],"parallel":true,"resources":["file:scripts/test-wait-contexts.js","file:tests-node/test-infrastructure/direct-wait-review.json","file:tests-node/test-infrastructure/gui-wait-review.json","file:tests-node/test-infrastructure/process-wait-review.json"],"remaining":"待機候補の実行経路・観測条件を照合し、状態通知へ移行可能な箇所と実時間仕様を区別する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"待機候補の文脈と分類台帳。監査全体の実行は監査変更と調整する"},
  "DEV-138": {"priority":9,"requires":[{"id":"DEV-137","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-138 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"GUI描画と遷移"},
  "DEV-139": {"priority":9,"requires":[{"id":"DEV-137","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-139 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"GUI操作と保存"},
  "DEV-140": {"priority":1,"requires":[{"id":"DEV-137","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-140 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"プロセスと通信"},
  "DEV-141": {"priority":9,"requires":[{"id":"DEV-136","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-141 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"単体テストの時間"},
  "DEV-143": {"priority":9,"requires":[{"id":"DEV-138","complete":true},{"id":"DEV-139","complete":true},{"id":"DEV-140","complete":true},{"id":"DEV-141","complete":true},{"id":"DEV-142","complete":true}],"parallel":true,"resources":["file:scripts/audit-test-waits.js","file:scripts/trace-test-waits.js","file:scripts/test-wait-trace-core.js","file:scripts/test-wait-trace-preload.js","file:tests-node/test-infrastructure/test-wait-inventory.test.js","file:tests-node/test-infrastructure/wait-trace.test.js"],"remaining":"DEV-143 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"待機監査・追跡器と回帰検証。全体回帰と性能比較は DEV-136、196、197、201 完了後に実施","verificationAfter":["DEV-136","DEV-196","DEV-197","DEV-201"],"verificationResources":["Windows GUI","測定"]},
  "DEV-144": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-144 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"セッション行の背景範囲"},
  "DEV-145": {"priority":90,"requires":[],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"バックエンド比較条件"},
  "DEV-146": {"priority":90,"requires":[{"id":"DEV-145","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"Windows起動と運用"},
  "DEV-147": {"priority":90,"requires":[{"id":"DEV-145","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"API接続契約"},
  "DEV-148": {"priority":90,"requires":[{"id":"DEV-146","complete":true},{"id":"DEV-147","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"ワークフロー品質比較"},
  "DEV-149": {"priority":90,"requires":[{"id":"DEV-146","complete":true},{"id":"DEV-147","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"性能と資源比較"},
  "DEV-150": {"priority":90,"requires":[{"id":"DEV-146","complete":true},{"id":"DEV-147","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"付随機能の比較"},
  "DEV-151": {"priority":90,"requires":[{"id":"DEV-148","complete":true},{"id":"DEV-149","complete":true},{"id":"DEV-150","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。","scope":"既定変更の判断資料"},
  "DEV-177": {"priority":9,"requires":[],"parallel":true,"resources":["テスト基盤"],"remaining":"なし。対象または検出規則の変更時に再照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"文字列検査の見直し"},
  "DEV-195": {"priority":1,"requires":[],"parallel":true,"resources":["測定"],"remaining":"DEV-195 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"ホスト検証の基準測定"},
  "DEV-196": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":true,"resources":["file:tests-node/node-test-suite-selection.js","file:tests-node/test-infrastructure/changed-module-dependencies.js","file:tests-node/test-infrastructure/dependency-graph-cache.test.js","file:tests-node/test-suites.json","file:scripts/evaluate-test-detection.js","file:tests-node/test-infrastructure/test-detection-evaluation.test.js"],"remaining":"DEV-196 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"GUI差分選択の縮小。記載外の共有ファイルを変更する前に資源を追加する","verificationResources":["Windows GUI","測定"]},
  "DEV-197": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":true,"resources":["file:src/electron/gui-smoke-state-wait.js","file:tests-node/electron/gui-smoke-contrast-waits.test.js","file:tests-node/electron/gui-smoke-conversation-import-waits.test.js","file:tests-node/electron/gui-smoke-status-waits.test.js","file:tests-node/electron/gui-smoke-zoom-waits.test.js"],"remaining":"DEV-197 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"非表示GUIの待機調査。記載外の共有ファイルを変更する前に資源を追加する","verificationResources":["非表示Electron","測定"]},
  "DEV-198": {"priority":90,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"ユーザー指定の資源制約により、GUIテストの並列実行は採用しない。","environment":"Windows・GUI","resume":"ユーザーが資源制約を明示変更した場合のみ再検討する。","scope":"非表示GUIの並列実行評価"},
  "DEV-199": {"priority":1,"requires":[{"id":"DEV-195","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-199 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"静的監査の重複削減"},
  "DEV-201": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["file:tests-node/test-suites.json","file:tests-node/test-infrastructure/changed-module-dependencies.js","file:scripts/evaluate-test-detection.js","file:tests-node/test-infrastructure/test-detection-evaluation.test.js"],"remaining":"DEV-200の経路別に担当検査の未対応数と変異検出の差を確認する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"重複検証とGUI責務の整理。記載外の共有ファイルを変更する前に資源を追加する","verificationResources":["非表示Electron","Windows GUI","測定"]},
  "DEV-202": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-202 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"副作用と合成データの隔離"},
  "DEV-203": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"実行器別の5責務と初回失敗・異常終了の未確認数を集計する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"不安定テストと実行器の整理"},
  "DEV-204": {"priority":1,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-204 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"重要境界の検出能力評価"},
  "DEV-205": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-205 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"GUIパネルのぼかし・透過設定"},
  "DEV-208": {"priority":3,"requires":[{"id":"DEV-206","complete":true},{"id":"DEV-207","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"曖昧な遷移条件でRouterを使う場合と比較する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"次段階の判断"},
  "DEV-210": {"priority":3,"requires":[{"id":"DEV-208","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-210 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"段階ごとの引継ぎ"},
  "DEV-211": {"priority":3,"requires":[{"id":"DEV-206","complete":true},{"id":"DEV-207","complete":true},{"id":"DEV-208","complete":true},{"id":"DEV-209","complete":true},{"id":"DEV-210","complete":true},{"id":"DEV-224","evidence":"固定した合成採点票"},{"id":"DEV-222","evidence":"実測入出力トークンを追加"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-211 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"Core変更の比較"},
  "DEV-212": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-228","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-212 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"実行タイムライン"},
  "DEV-213": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-212","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-213 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"復旧操作"},
  "DEV-214": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-225","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-214 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"変更確認"},
  "DEV-215": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-215 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"依頼入力源"},
  "DEV-216": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-222","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-216 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"入力量の表示"},
  "DEV-217": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-217 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"セッション検索"},
  "DEV-218": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-218 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"初回利用案内"},
  "DEV-219": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-219 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"設定の変更確認"},
  "DEV-220": {"priority":7,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-220 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"関連箇所の取得"},
  "DEV-221": {"priority":7,"requires":[{"id":"DEV-207","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-221 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"部分差分"},
  "DEV-222": {"priority":7,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-222 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"ロール別生成予算"},
  "DEV-223": {"priority":3,"requires":[{"id":"DEV-208","complete":true},{"id":"DEV-209","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-223 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"依頼全体の予算"},
  "DEV-224": {"priority":3,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-224 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"成果の独立評価"},
  "DEV-225": {"priority":3,"requires":[{"id":"DEV-210","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-225 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"根拠の由来"},
  "DEV-226": {"priority":3,"requires":[{"id":"DEV-208","evidence":"静的・動的遷移の許可先と定義を実行前に検査"}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-226 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"確認質問"},
  "DEV-228": {"priority":3,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-228 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"段階別時間"},
  "DEV-229": {"priority":7,"requires":[{"id":"DEV-208","complete":true},{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-229 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"観測に基づく行動"},
  "DEV-230": {"priority":7,"requires":[{"id":"DEV-220","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-230 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"影響追跡"},
  "DEV-231": {"priority":7,"requires":[{"id":"DEV-230","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-231 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"検証選択"},
  "DEV-232": {"priority":7,"requires":[{"id":"DEV-207","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-232 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"構造化出力"},
  "DEV-233": {"priority":90,"requires":[{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"},{"id":"DEV-229","evidence":"逐次合成評価を追加"}],"parallel":true,"resources":["モデル評価"],"remaining":"実行基盤の並列評価は他のテスト改善・機能追加を優先するため後回し。","environment":"Windows・許可済み評価環境","resume":"優先作業後、資源上限と並列評価の許可範囲を確認して再開する。","scope":"並列化の評価"},
  "DEV-234": {"priority":90,"requires":[{"id":"DEV-222","evidence":"実測入出力トークンを追加"}],"parallel":false,"resources":["モデル評価"],"remaining":"成功する複数ケースでDEV-222の生成予算とロール別モデル選択を比較する","environment":"Windows・許可済み評価環境","resume":"他の承認済みテスト改善・機能開発が完了し、ロール別モデル比較の許可証拠と実測条件が揃った後に再開する。","scope":"延期中のモデル・ロール実測比較"},
  "DEV-235": {"priority":8,"requires":[],"parallel":true,"resources":["開発検証"],"remaining":"DEV-235 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"実行前確認"},
  "DEV-237": {"priority":8,"requires":[{"id":"DEV-209","complete":true},{"id":"DEV-225","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-237 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"検証済み手順の再利用"},
  "DEV-238": {"priority":8,"requires":[{"id":"DEV-229","evidence":"逐次合成評価を追加"},{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-238 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"仮説比較"},
  "DEV-239": {"priority":8,"requires":[{"id":"DEV-224","evidence":"固定した合成採点票"},{"id":"DEV-231","evidence":"合成関数の変異4例"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-239 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"反例生成"},
  "DEV-240": {"priority":8,"requires":[{"id":"DEV-224","evidence":"固定した合成採点票"},{"id":"DEV-226","evidence":"合成モデル応答"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-240 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"確信度の校正"},
  "DEV-256": {"priority":2,"requires":[],"parallel":false,"resources":["Windows GUI"],"remaining":"取得許可を確認し、依存物の準備後にオフラインでの画面開発・ビルド、配布起動、保存互換性と性能を検証する","environment":"Windows・GUI","resume":"取得許可が未確認なら外部取得を行わず独立した作業を進める","scope":"Vite導入の評価"},
  "DEV-257": {"priority":5,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-257 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"承認済み","scope":"Web版の会話閲覧"},
  "DEV-258": {"priority":5,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-257","complete":true},{"id":"DEV-264","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-258 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"承認済み","scope":"Web版の依頼実行"},
  "DEV-259": {"priority":2,"requires":[{"id":"DEV-256","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-259 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"Reactの段階導入"},
  "DEV-260": {"priority":2,"requires":[{"id":"DEV-259","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-260 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"共通操作部品"},
  "DEV-261": {"priority":2,"requires":[{"id":"DEV-260","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-261 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"一覧の移行"},
  "DEV-262": {"priority":2,"requires":[{"id":"DEV-260","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-262 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"設定画面の移行"},
  "DEV-263": {"priority":2,"requires":[{"id":"DEV-261","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-263 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"会話表示の移行"},
  "DEV-264": {"priority":2,"requires":[{"id":"DEV-263","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-264 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"入力と順番待ちの移行"},
  "DEV-265": {"priority":2,"requires":[{"id":"DEV-262","complete":true},{"id":"DEV-264","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-265 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"旧描画の撤去"},
  "DEV-267": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"なし","environment":"Windows・GUI","resume":"受け入れ条件に影響する変更時に対象検証を再実行","scope":"構造化状態の設定とセッション管理"},
  "DEV-281": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"状態別の項目数・操作手数・表示時間をGUIで測定する","environment":"Windows・GUI","resume":"残る実表示と操作契約の照合後に完了する","scope":"操作と画面の棚卸し"},
  "DEV-282": {"priority":4,"requires":[{"id":"DEV-281","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"複数の入口で対象・権限・実行結果を一致させる","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"共通操作定義とメニュー"},
  "DEV-283": {"priority":4,"requires":[{"id":"DEV-282","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"第1階層を短縮し、既存操作への到達性を確認する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"コンテキストメニューの再編"},
  "DEV-284": {"priority":4,"requires":[{"id":"DEV-281","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"テーマと表示倍率を変えても操作位置と可読性を保つ","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"共通デザインと表示密度"},
  "DEV-285": {"priority":4,"requires":[{"id":"DEV-282","complete":true},{"id":"DEV-284","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"会話を中心に移動・詳細表示・入力を再配置する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"メイン画面と左右パネル"},
  "DEV-286": {"priority":4,"requires":[{"id":"DEV-285","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"入力、送信、停止、履歴確認を会話から完結させる","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"会話履歴と入力欄の整理"},
  "DEV-287": {"priority":4,"requires":[{"id":"DEV-282","complete":true},{"id":"DEV-284","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"設定を検索し、適用範囲と継承元を確認できるようにする","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"設定画面と適用範囲の整理"},
  "DEV-288": {"priority":4,"requires":[{"id":"DEV-282","complete":true},{"id":"DEV-284","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"分散した管理操作を対象別に集約する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"ライブラリの統合"},
  "DEV-289": {"priority":4,"requires":[{"id":"DEV-282","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"コマンドパレットと入力欄から既存操作を安全に呼び出す","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"操作検索とショートカット"},
  "DEV-290": {"priority":4,"requires":[{"id":"DEV-282","complete":true},{"id":"DEV-284","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"通知の種類と復旧操作を統一する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"通知・ダイアログと操作取消"},
  "DEV-291": {"priority":4,"requires":[{"id":"DEV-283","complete":true},{"id":"DEV-286","complete":true},{"id":"DEV-287","complete":true},{"id":"DEV-288","complete":true},{"id":"DEV-289","complete":true},{"id":"DEV-290","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"移設前後の操作・表示・性能とWindows配布版を照合する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"全面再設計の総合検証"},
  "DEV-269": {"priority":9,"requires":[],"parallel":false,"resources":["測定"],"remaining":"JSON修復とコマンド拒否の性質を合成入力で検証し、失敗の再現性を比較する","environment":"Windows","resume":"試験導入の実施承認後に着手","scope":"fast-checkの試験導入"},
  "DEV-270": {"priority":9,"requires":[],"parallel":false,"resources":["測定"],"remaining":"禁止依存と循環依存の検出範囲を既存検査と比較する","environment":"Windows","resume":"試験導入の実施承認後に着手","scope":"dependency-cruiserの試験導入"},
  "DEV-271": {"priority":9,"requires":[],"parallel":false,"resources":["測定","Windows GUI"],"remaining":"Electronの設定画面とダイアログで追加検出と誤検出を確認する","environment":"Windows・GUI","resume":"試験導入の実施承認後に着手","scope":"axe-coreの試験導入"},
  "DEV-276": {"priority":8,"requires":[],"parallel":false,"resources":["開発検証"],"remaining":"なし。操作経路や判定規則の変更時に再検証する","environment":"Windows","resume":"新しい操作経路は共通判定に接続する","scope":"エージェント権限管理の共通基盤"},
  "DEV-277": {"priority":8,"requires":[{"id":"DEV-276","complete":true},{"id":"DEV-265","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"実DOMと配布版で対象別設定、承認・取消・監査、会話提案を確認する","environment":"Windows・GUI","resume":"GUI起動可能な環境で残条件を検証する","scope":"エージェント権限の設定と承認画面"},
  "DEV-319": {"priority":8,"requires":[{"id":"DEV-219","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"DEV-319 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"Windows通常・リンク・GUI・可視・配布スモーク成功","scope":"設定の検索と参照"},
  "DEV-320": {"priority":8,"requires":[{"id":"DEV-319","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"実DOMで変更・初期化・履歴復元と配布表示を検証する","environment":"Windows・GUI","resume":"GUI検証環境で残条件を確認する","scope":"会話からの設定変更と復元"},
  "DEV-321": {"priority":8,"requires":[{"id":"DEV-320","complete":true},{"id":"DEV-276","complete":true},{"id":"DEV-277","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"操作別の権限、専用確認、事前許可の失効と自己昇格の防止を検証する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"設定操作の権限と自動適用"},
  "DEV-322": {"priority":8,"requires":[{"id":"DEV-321","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"依頼・セッション・プロジェクト・全体の実効値と解除を検証する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"設定の適用範囲と一時変更"},
  "DEV-323": {"priority":8,"requires":[{"id":"DEV-321","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"設定の矛盾と資源制約を診断し、改善案とプリセットの適用・復元を検証する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"設定診断と生成設定プリセット"},
  "DEV-324": {"priority":8,"requires":[{"id":"DEV-322","complete":true},{"id":"DEV-323","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"同一条件で変更前後を比較し、一時調整の解除と失敗時の復旧を検証する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"実測に基づく設定の自動調整"},
  "DEV-278": {"priority":90,"requires":[{"id":"DEV-207","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"他の優先作業後、対象ロールの契約と比較条件を確認して再開する。","scope":"既存14ロールの改善と汎用8候補の比較"},
  "DEV-275": {"priority":8,"requires":[{"id":"DEV-276","complete":true},{"id":"DEV-265","complete":true},{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"},{"id":"DEV-224","evidence":"固定した合成採点票"}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"実DOM・配布と許可済み実モデルの複数依頼、停止・再開を検証する","environment":"Windows・GUI・許可済み評価環境","resume":"Electron起動可能なWindows環境と許可済みモデルで残条件を確認する","scope":"セッション目標と目標達成モード"},
  "DEV-279": {"priority":90,"requires":[{"id":"DEV-207","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"他の優先作業後、対象ロールの契約と比較条件を確認して再開する。","scope":"品質・判断・文脈管理の5候補の比較"},
  "DEV-280": {"priority":90,"requires":[{"id":"DEV-207","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows・許可済み評価環境","resume":"他の優先作業後、対象ロールの契約と比較条件を確認して再開する。","scope":"残る12候補の独立化の要否判定"},
  "DEV-292": {"priority":8,"requires":[],"parallel":false,"resources":["開発検証"],"remaining":"既存リスナーのPID一致と実バックエンド応答を検証する","environment":"Windows","resume":"許可済みの管理対象バックエンドと実環境で残条件を確認する","scope":"汎用バックエンド管理"},
  "DEV-293": {"priority":8,"requires":[],"parallel":false,"resources":["開発検証"],"remaining":"許可済みGPU照会と媒体の取得・展開・生成直前の容量再測定を検証する","environment":"Windows","resume":"承認済みの観測経路と媒体実行サービスが揃ったら残条件を確認する","scope":"ハードウェアと容量の判定"},
  "DEV-294": {"priority":8,"requires":[{"id":"DEV-292","complete":true},{"id":"DEV-293","complete":true},{"id":"DEV-276","complete":true}],"parallel":false,"resources":["開発検証"],"remaining":"取得許可から検証済み環境への切替と復旧を確認する","environment":"Windows","resume":"実施承認と先行条件の充足後に着手","scope":"自動取得・導入・修復"},
  "DEV-295": {"priority":8,"requires":[{"id":"DEV-292","complete":true},{"id":"DEV-293","complete":true}],"parallel":false,"resources":["開発検証"],"remaining":"適合モデルと取得対象を選び、共有・再利用を検証する","environment":"Windows","resume":"実施承認と先行条件の充足後に着手","scope":"モデルカタログと自動選択"},
  "DEV-296": {"priority":8,"requires":[{"id":"DEV-294","complete":true},{"id":"DEV-295","complete":true},{"id":"DEV-265","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"未導入から試験生成と再利用まで確認する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"ComfyUIとFFmpegの自動準備"},
  "DEV-297": {"priority":8,"requires":[{"id":"DEV-296","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"自然言語の依頼から画像の保存と再編集まで検証する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"画像生成と編集"},
  "DEV-298": {"priority":8,"requires":[{"id":"DEV-297","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"生成物の表示・保存・再生成と設定変更を確認する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"会話内プレビューと成果物管理"},
  "DEV-299": {"priority":8,"requires":[{"id":"DEV-296","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"会話と並行した生成、取消、再起動時の復旧を検証する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"GPU資源と生成ジョブ管理"},
  "DEV-300": {"priority":8,"requires":[{"id":"DEV-297","complete":true},{"id":"DEV-299","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"動画の生成・加工と再生可能性を照合する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"動画生成と編集"},
  "DEV-301": {"priority":8,"requires":[{"id":"DEV-296","complete":true},{"id":"DEV-299","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"日本語朗読から複数話者の結合まで確認する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"音声合成と複数話者"},
  "DEV-302": {"priority":8,"requires":[{"id":"DEV-296","complete":true},{"id":"DEV-299","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"用途別の音素材の生成・分離・合成を確認する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"音楽・効果音生成"},
  "DEV-303": {"priority":90,"requires":[{"id":"DEV-207","complete":true},{"id":"DEV-292","complete":true},{"id":"DEV-295","complete":true}],"parallel":false,"resources":["開発検証"],"remaining":"既存の評価証拠を保持し、再開条件を満たした後に残条件を確認する","environment":"Windows","resume":"他の優先作業後、対象ロールの契約と比較条件を確認して再開する。","scope":"媒体生成用ロールと依頼の振り分け"},
  "DEV-304": {"priority":8,"requires":[{"id":"DEV-297","complete":true},{"id":"DEV-299","complete":true},{"id":"DEV-303","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"技術検査と意味評価を分け、上限内で改善する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"品質評価と自動再生成"},
  "DEV-305": {"priority":8,"requires":[{"id":"DEV-298","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"検索、派生元の追跡、条件を変えた再生成を確認する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"メディアギャラリー"},
  "DEV-306": {"priority":8,"requires":[{"id":"DEV-296","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"独自工程の登録・検査と自動選択を検証する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"カスタムワークフロー"},
  "DEV-307": {"priority":8,"requires":[{"id":"DEV-300","complete":true},{"id":"DEV-301","complete":true},{"id":"DEV-302","complete":true},{"id":"DEV-303","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"脚本から字幕・音声付き動画の完成まで検証する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"複数媒体の自動合成"},
  "DEV-308": {"priority":8,"requires":[{"id":"DEV-275","complete":true},{"id":"DEV-304","complete":true},{"id":"DEV-307","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"複数依頼で素材一覧と実成果を照合し、停止・再開を検証する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"目標達成モードと媒体生成"},
  "DEV-309": {"priority":8,"requires":[{"id":"DEV-299","complete":true},{"id":"DEV-276","complete":true}],"parallel":false,"resources":["開発検証","モデル評価"],"remaining":"端末別の割当と外部送信境界を確認する","environment":"Windows・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"複数GPUとリモート実行"},
  "DEV-310": {"priority":8,"requires":[{"id":"DEV-292","complete":true},{"id":"DEV-295","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"共通基盤を変更せず追加できる範囲を評価する","environment":"Windows・GUI・許可済み評価環境","resume":"実施承認と先行条件の充足後に着手","scope":"3Dとその他媒体の拡張"},
  "DEV-311": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤","測定","Windows GUI"],"remaining":"両環境で準備から清掃までの時間と未計測分を特定する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"実表示・配布版GUIの工程別計測"},
  "DEV-312": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":false,"resources":["テスト基盤","測定"],"remaining":"変更リスクから必要な検証と実行理由を提示する","environment":"Windows","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"段階別テスト実行と共通入口"},
  "DEV-313": {"priority":9,"requires":[{"id":"DEV-311","complete":true}],"parallel":false,"resources":["テスト基盤","測定","Windows GUI"],"remaining":"独立起動との比較で再利用できる範囲を確定する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"Electronの起動・初期化費用の削減"},
  "DEV-314": {"priority":9,"requires":[{"id":"DEV-195","complete":true},{"id":"DEV-204","complete":true}],"parallel":false,"resources":["テスト基盤","測定"],"remaining":"静的解析の共有と純粋な検査結果の再利用を検証する","environment":"Windows","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"入力指紋と検証証拠の再利用"},
  "DEV-315": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤","測定"],"remaining":"最初の失敗通知までの時間と全体の完了時間を比較する","environment":"Windows","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"履歴を使った実行順と負荷分散"},
  "DEV-316": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤","測定","Windows GUI"],"remaining":"差分生成とクリーン生成の配布内容・起動結果を照合する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"配布ビルドと検証資産の差分再利用"},
  "DEV-317": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤","測定"],"remaining":"既存レポートに性能劣化と検出能力の比較を追加する","environment":"Windows","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"テスト性能の継続監視"},
  "DEV-318": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":false,"resources":["テスト基盤","測定"],"remaining":"合成検証と専用統合検証の分担を機能別に確認する","environment":"Windows","resume":"実施承認と先行条件の充足後、効率化作業の終了条件に従う","scope":"新機能のテスト負荷抑制"},
  "DEV-326": {"priority":0,"requires":[{"id":"DEV-325","complete":true}],"parallel":false,"resources":["会話","ワークフロー"],"remaining":"再生成の途中表示、折りたたみ、変更ファイル操作を確認する","environment":"Windows","resume":"会話表示とファイル操作の検証を確認する","scope":"再生成の途中表示と変更ファイル操作"},
  "DEV-325": {"priority":0,"requires":[],"parallel":false,"resources":["会話","ワークフロー"],"remaining":"再生成時のCore選択と生成中の工程表示を検証する","environment":"Windows","resume":"回答候補と進捗の回帰を確認する","scope":"回答生成の進捗と再生成"},
  "DEV-328": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"現行CSSとの比較、CSPと配布、操作・性能の基準を確認する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手。採否が否定の場合は後続を再評価する","scope":"設定画面の試験導入と採否判断"},
  "DEV-329": {"priority":4,"requires":[{"id":"DEV-328","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"デザイントークンと共通部品の契約を検証する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手。採否が否定の場合は後続を再評価する","scope":"テーマと共通React部品"},
  "DEV-330": {"priority":4,"requires":[{"id":"DEV-329","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"画面ごとの操作・表示を移行前と照合する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手。採否が否定の場合は後続を再評価する","scope":"入力・操作部品と画面への展開"},
  "DEV-331": {"priority":4,"requires":[{"id":"DEV-330","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"未使用CSSを撤去し、GUIと配布の受け入れを確認する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手。採否が否定の場合は後続を再評価する","scope":"旧CSS撤去と最終検証"},
  "DEV-332": {"priority":10,"requires":[],"parallel":true,"resources":["開発検証","測定"],"remaining":"試験移行の型安全性、ビルド時間、実行・配布への影響を比較し採否を判断する","environment":"Windows","resume":"実施承認と先行条件の充足後に着手する。採用不可なら後続を再評価する。","scope":"試験移行と採否判断"},
  "DEV-333": {"priority":10,"requires":[{"id":"DEV-332","complete":true}],"parallel":true,"resources":["開発検証","テスト基盤"],"remaining":"型検査、差分ビルドとクリーンビルド、JSとTSのテスト検出・依存追跡を成立させる","environment":"Windows","resume":"実施承認と先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"コンパイルとテストの基盤"},
  "DEV-334": {"priority":10,"requires":[{"id":"DEV-333","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"公開契約と既存の振る舞いを維持し、Domainの型検査と関連テストを通す","environment":"Windows","resume":"実施承認と先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"Domainの型と処理"},
  "DEV-335": {"priority":10,"requires":[{"id":"DEV-334","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"入出力と失敗時の契約、実行時の入力検証を維持する","environment":"Windows","resume":"実施承認と先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"Applicationとポート"},
  "DEV-336": {"priority":10,"requires":[{"id":"DEV-335","complete":true}],"parallel":true,"resources":["開発検証","Windows GUI"],"remaining":"IPCの実行時検証、sandbox preload、CSP、画面操作とローカル配布を確認する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"ElectronとReactの型"},
  "DEV-337": {"priority":10,"requires":[{"id":"DEV-333","complete":true}],"parallel":true,"resources":["開発検証","テスト基盤"],"remaining":"JSを残す箇所も含めて検出、依存選択、指紋と失敗時の全体検証への切替を確認する","environment":"Windows","resume":"実施承認と先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"テストと開発ツール"},
  "DEV-338": {"priority":10,"requires":[{"id":"DEV-336","complete":true},{"id":"DEV-337","complete":true}],"parallel":true,"resources":["開発検証","Windows GUI","測定"],"remaining":"クリーン環境の型検査・テスト・GUI・配布を確認し基準との差を記録する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"配布と最終検証"},
  "DEV-339": {"priority":8,"requires":[],"parallel":true,"resources":["開発検証"],"verificationResources":["Windows GUI"],"remaining":"共通スタイルの適用状況を調べ、トークン・共通部品・画面別表示を段階的に統一する","environment":"Windows・GUI","resume":"実施承認後に着手。DEV-284の密度設計とDEV-328〜331のMantine候補を照合する。","scope":"共有CSS・React部品と各画面の外観・状態表示"},
  "DEV-266": {"priority":0,"requires":[],"parallel":true,"resources":["計画選択"],"remaining":"DEV-266 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"依存関係に基づく作業の自動選択"}
}
```

## 効率化作業の終了条件

段階1の棚卸しが必要になったときに限り、対象版・範囲・総数を固定し、既存の証拠を差し引く。棚卸しは判定済み件数が総数と一致し、未判定が0件で終了する。同じ根拠で判定できる群は対象を追跡できる形で一括分類する。追加調査は変更・欠測・失敗の影響範囲に絞る。新しい任意候補は分母に足さない。必須範囲の漏れは理由を残して補正する。

| 対象 | 数える単位と終了の証拠 |
|---|---|
| DEV-136 | 直接・間接の待機箇所ごとに用途、観測条件、時間、移行可否を記録する。動的経路の証拠不足も未判定に含める。移行作業は別に扱う。 |
| DEV-177 | 単一行・複数行の検査を入力、状態、検出する失敗で照合し、移行可能・構造や安全性のため保持・重複に分類する。移行率や削除数を目標にしない。 |
| DEV-201 | DEV-200の対象経路ごとに保証する内容と担当する検査を対応付ける。移した検査は重要な変異の検出漏れ0件と報告経路・共有部品の回帰結果を確認する。 |
| DEV-203 | 対象実行器ごとに選択・計画・起動・集計・証跡整理の5責務を照合する。初回失敗の消失と異常終了判定の不一致が各0件で、変更前後の全件結果と時間比較を記録する。 |

棚卸し後は既存の受け入れ条件と必須検証を満たして完了とする。任意の高速化は、同条件の短縮時間の中央値に次の開発段階までの見込み実行回数を掛け、追加の調査・実装・検証時間と比較する。回数の根拠は直近の実績とする。回収が見込めない場合や根拠が不足する場合は追加投資を見送り、再評価条件を記す。検出能力、安全性、資源制約と必須成果は維持する。

2026-12-22の追加指示により、進行中の任意の効率化は現在の変更を安全に区切り、次の選択から製品開発を優先する。DEV-256の取得許可が未確認なら外部取得には進まず、DEV-208など独立した作業を選ぶ。効率化の残件集計や効果測定を移行の前提にしない。

- 任意の効率化は、実行可能な製品開発がなく、具体的な効果を見込める場合に限る。既存の証拠で判断できれば即終了する。追加調査は全ID合計で実働10分、または最初の調査で判断材料が増えなかった時点の早い方で終了する。
- 既存の引き継ぎに使用分数・結論・再開条件だけを残す。ID・ターン・担当の変更で枠を更新しない。次の製品開発で新たな支障を観測するか、ユーザーが再調査を指示するまで同じ探索を再開しない。時間切れを完了とせず、未達の必須成果は残す。実行可能な必須作業がなければ阻害理由を報告する。

## UI/UX開発の実行順

Mantine導入候補はDEV-328〜DEV-331に分ける。DEV-265完了後に試験評価を行い、採用決定後に共通部品、画面単位の移行、旧CSS整理の順で進める。既存のUI/UX改善とは共有GUIの変更範囲を調整し、独立作業の完了は待たない。

2026-12-22のユーザー指示により、未完了のUI/UX改善とWeb版の画面開発はReact移行後に実施する。旧画面と移行先での二重実装を避けるため、以下の順序を各節の従来の優先順位に優先する。承認範囲、完了済みの成果、既存の検証記録は維持する。

1. DEV-256で方式を決め、DEV-259〜DEV-265を依存順に進める。現行機能の移植、共通部品化、移行による回帰の修正、各段階の必須検証は移行に含む。独立した実行基盤やテスト基盤の改善はこの順序の対象外とする。
2. DEV-265で旧描画の撤去、全操作の移行先、最終配布物の起動と主要操作を確認し、証拠を記録して「完了」にした時点で再開を判定する。部分移行や移行中の保留では解除しない。
3. 移行後の実装と過去の証拠を照合し、残条件だけを進める。DEV-212、DEV-217〜DEV-219、DEV-144、DEV-205、DEV-104、DEV-105は「実施中」へ、DEV-213〜DEV-216は「承認済み」へ戻し、個別の依存順に従う。DEV-107とDEV-108は従来の条件も満たしてから再開する。Web版は承認済みの範囲で、閲覧、実行の順に各行の条件を満たした時点で保留を解除する。

## 定義済みロールの拡張候補

REQ-012・013・015に沿い、既存14ロールの改善と新規29候補を次の単位で評価する。候補ごとに現行方式、既存ロールの拡張、独立ロールの追加を比較し、採用・統合・見送りと理由を残す。

### DEV-278 汎用作業ロールと既存ロールの拡張

まず `analyst`（事実・仮定・矛盾の分析）、`creator`（内容生成）、`editor`（意図と指定範囲を保つ編集）、`designer`（構造設計）を比較する。次に `diagnostician`（DEV-238の仮説比較）、`consistency_checker`（資料間の整合性）、`synthesizer`（出典と相違点を保った統合）、`critic`（前提と反例の検討）を評価する。生成・編集案は実際の保存と分離し、許可された操作だけをExecutorに渡す。

| 既存ロール | 拡張と受け入れ条件 |
|---|---|
| `core`、`planner`、`router` | 利用可能な権限と必要最小限の実行列、依存関係と代替手順、証拠不足・承認待ち・復旧時の遷移をそれぞれ検証する。 |
| `researcher`、`executor`、`improver` | 出典の信頼性と鮮度、実行直前の条件と部分失敗、改善案ごとの効果と回帰リスクを区別して引き継ぐ。 |
| `reviewer`、`verifier`、`security_reviewer`、`impact_reviewer` | 所見の重要度、条件別の根拠の有効性と未検証範囲、権限逸脱と情報流出、間接影響と復元可能性をそれぞれ照合する。 |
| `context_compressor`、`session_namer`、`reporter`、`charactor` | 圧縮後も目標原文・制約・決定・残件を参照できる。改名は候補提示に留める。両回答経路で進捗・判断理由・未確認事項を正しく伝える。 |

### DEV-279 品質と判断を支援するロール

`strategist`（複数方針の比較）、`tester`（境界・異常・回帰を含む検証設計）、`fact_checker`（主張と根拠の照合）、`context_selector`（必要な文脈の選択）、`memory_curator`（長期記憶候補の抽出）を比較する。既知の誤りの検出と誤検出、必要な根拠の欠落、入力削減量を測る。記憶は全体・プロジェクト・セッションの保存先候補を区別し、抽出だけで永続化せず、機密情報や過去の承認を転用しない。

### DEV-280 高度な自律実行を支援するロール

| 比較対象 | 判定する成果 |
|---|---|
| `decision_maker`、`estimator`、`risk_assessor`、`quality_assessor` | 選定根拠、見積もりと実績の差、リスクの見落とし、独立採点との一致を確認する。 |
| `ideator`、`transformer`、`optimizer` | 案の多様性、変換前後の意味保持、品質を維持した時間・資源削減を比較する。 |
| `progress_manager`、`coordinator` | 複数依頼の残件と依存関係を維持し、並列作業の重複・競合を検出する。 |
| `knowledge_manager`、`clarifier`、`retrospector` | 知識の重複整理、DEV-226の確認質問の過不足、成功・失敗から抽出した知見の再利用条件を照合する。 |

### ロール拡張の共通検証

- Windowsで調査・創作・開発の合成課題を用い、実際に解決されるプロンプト、スキーマ、Coreの選択候補、実行順、空でない要約、最終回答を照合する。制御用ロールを作業候補から除き、報告者またはキャラクターの回答を各依頼の末尾に保つ。
- ロールに必要な操作を限定し、依頼範囲・固定制約を守る。DEV-276で三階層の実効権限とロールの許可範囲の両方を満たす場合だけ実行する。拒否時の副作用、権限の引継ぎ漏れや拡大を先行テストで検出する。
- DEV-211・234の比較方法を使い、同一課題・モデル・予算で達成率、誤実行、実行漏れ、時間、呼出し数、トークンを測る。単純な依頼で不要な呼出しを増やさず、必要なプロンプトだけを渡す。許可済み実モデルでの結果と合成結果を分け、未測定の効果を断定しない。

## DEV-276 エージェント権限管理の共通基盤

利用者がアプリケーション全体の既定値と上限を定め、プロジェクトやセッションごとに委任する操作を調整できるようにする。REQ-004・005、POL-003・004・009に従い、Domainで実効権限を判定し、Applicationが各操作の実行直前に最新の設定と対象を再検証する。

| 段階 | 受け入れ条件 |
|---|---|
| 1 継承と上限 | 全体は許可・確認・拒否から選び、下位は継承も選べる。対象に一致する最も下位の明示設定を採用し、上位のロックをすべて上限として適用する。確認のロックを拒否へ強化でき、許可へ緩和できない。同じ階層の対象別例外が競合すれば厳しい方を採用する。設定破損や未知の操作で権限を広げない。 |
| 2 ファイルとプロセス | 読取・検索・作成・編集・移動・削除をパスや拡張子で、コマンドとプロセスの起動・停止を登録規則や所有者で制御する。作業対象の境界、差分検証、コマンド許可リストとタスク承認は常に維持する。外部プロセス内部の操作を隔離できない場合は制約を明示し、必要な制限を保証できない操作は拒否する。 |
| 3 承認と監査 | 今回・依頼・セッション・プロジェクト・アプリケーションの各範囲で、操作と対象、引数、期限を限定して承認できる。承認待ち中の対象変更、失効、取消、再起動で古い承認を流用しない。取消後は新規実行を止め、実行中の処理を安全に中断し、結果を記録する。設定変更前後、判定根拠、承認範囲と操作結果を本文や秘密情報を残さず追跡できる。 |
| 4 外部接続と管理操作 | 通信先・送信データの種類・取得と送信、外部API、MCPサーバーとツールごとに判定し、必要な関連権限もすべて照合する。他セッションの参照、プロジェクト・セッションの作成や削除、モデル・ツール変更、並列実行、自律実行を個別に制御する。別経路への切替やモデル出力による自己昇格を許さない。 |

Windowsで拒否・取消・期限切れの振る舞いテストを先行する。合成対象で階層間の競合、別セッションへの漏れ、対象差し替え、復旧と迂回を検査し、拒否時に実行対象の変更・プロセス起動・外部送信がないことを確認する。

## DEV-277 エージェント権限の設定と承認画面

DEV-276の判定結果を共通画面で表示する。全体設定、プロジェクトとセッションのメニュー、会話入力欄から対象を確認して操作できるようにする。

1. 操作ごとの設定値、実効権限、設定元、ロック、対象別例外を表示し、検索、変更項目の絞り込み、継承への復帰、初期化を提供する。会話専用・読み取り専用・慎重・標準・自律作業・フルアクセス・カスタムを用意し、独自プリセットを作成・編集・複製できる。どのプリセットでも固定制約とロックを守る。
2. 実行時に操作、対象、理由、設定元、承認範囲と期限を提示する。単発承認から許可範囲を自動で広げない。監査履歴から承認を確認・取り消せる。
3. 会話による権限変更は対象階層と変更前後の差分を提示し、利用者が専用画面で確定した場合だけ保存する。確認質問への回答、外部資料、自動依頼を承認に転用しない。

Windowsの実DOMで各入口から保存・再読込・実行結果まで検証する。上位設定の変更、セッション切替中の承認、提案の取消、失効後の再実行、共有部品と配布版の回帰を確認する。

## DEV-319〜DEV-324 Coreとエージェントによるアプリケーション設定の操作

利用者が設定名や画面の場所を知らなくても、会話から目的に合う設定を確認・変更し、結果を取り消せるようにする。REQ-012・013・015・016とPOL-003・004・009に沿い、Coreと各エージェントが共通の設定操作を使う。単純な変更に専用ロールを必須とせず、適用結果と反映待ちを区別して最終回答ロールへ渡す。

| 作業 | 受け入れ条件 |
|---|---|
| DEV-319 設定の検索と参照 | 設定名と目的の両方から検索でき、現在値・初期値・制約・依存関係・対応階層・適用時点・変更可否を取得できる。モデルに渡すのは参照を許可した関連項目だけとし、認証情報や起動引数の内容を除外する。 |
| DEV-320 会話からの設定変更と復元 | 「文字を一段階大きくして」で現在値から変更案を作り、上限では変更しない。曖昧な依頼では意図を確認する。会話内で理由、対象、差分、初期値、適用時点を表示し、編集・取消・保存ができる。DEV-219の確認と保存経路を使い、表示・操作・生成設定の許可項目だけを全件確認付きで扱う。項目別初期化と履歴からの復元も同じ検査を通し、後続の変更と競合すれば再確認する。 |
| DEV-321 設定操作の権限と自動適用 | DEV-276の実効権限を適用直前に照合し、事前許可と明示指示が揃った低リスクの表示・操作設定だけ確認を省略できる。生成・モデル・ワークフロー変更は影響を提示して確認し、実行中の処理に遡及させない。起動設定・外部接続は専用確認、権限変更はDEV-277の専用画面で本人が確定する。秘密情報は本人の直接入力に限る。 |
| DEV-322 設定の適用範囲と一時変更 | 対応項目では今回の依頼、セッション、プロジェクト、全体の順で最も限定された明示値を使い、上位の制限を守る。設定元と有効期間を表示し、未対応の範囲を全体へ広げない。終了・取消・異常終了後は期限切れの値を使わず、別セッションや永続設定に漏らさない。 |
| DEV-323 設定診断と生成設定プリセット | 現在の設定、モデル、取得を許可された端末情報から問題と改善理由、副作用を示す。診断だけでは設定を変えない。速度・品質・省メモリなどの生成設定を保存・切替・復元でき、各項目に通常の変更と同じ制約を適用する。 |
| DEV-324 実測に基づく設定の自動調整 | 同じ課題・モデル・予算で速度、資源使用量、品質を比較する。許可された範囲と測定予算内で一時調整し、劣化・欠測・中断時は採用せず復元する。恒久化には別途確認を求め、合成結果と許可済み実モデルの測定を区別する。 |

モデルは構造化した変更案を返す。Domainで項目・型・範囲・依存関係・権限を判定し、Applicationが保存直前に対象と基準値を全件再検証する。Adapterを通じて一括保存し、読戻しと実際の反映を確認する。モデルに設定ファイルの直接編集やコマンドによる代替操作を許さない。履歴には対象・変更前後・結果を復元に必要な範囲で残し、依頼本文や秘密情報を記録しない。

Windowsで拒否時の振る舞いテストを先行する。未知項目の混入、古い承認、外部資料・自動依頼・確認質問への回答を承認と誤認するケース、取消で書込み・起動・送信がなく、保存失敗で部分変更が残らないことを確認する。合成設定を使った実DOM操作で提案から編集、保存、再起動後の反映、復元までを追い、手動設定との一致と配布版の動作を検証する。

## DEV-275 セッション目標と目標達成モード

制御用の4候補として `goal_analyzer`（原文から条件抽出）、`goal_evaluator`（複数依頼の達成判定案）、`request_generator`（未達条件から次の依頼案）、`recovery_planner`（失敗時の復旧案）を共通検証の対象にする。判定と依頼生成を一度の呼出しにまとめる方式も比較する。個別成果の検証、依頼内の遷移、セッション全体の判定を区別し、モデルの提案だけで再送・権限変更・停止解除が起きないことを確認する。

DEV-276の共通判定を目標の設定・変更・解除、モード有効化、自動依頼、上限変更・無効化に個別に適用する。承認待ちや拒否時は独立して進められる許可済み作業を優先し、残る必須操作が実行できなければ一時停止する。同じ拒否操作の再送や別ツールによる迂回を防ぎ、権限取消後の停止を検証する。承認手段が利用できない場合も自動承認しない。

セッションごとに文章で定義した目標に向けて、利用者が繰り返し続きを依頼しなくても作業を進められるようにする。段階8で以下の順に検証し、自動送信は停止制御の検証後に接続する。

| 段階 | 受け入れ条件 |
|---|---|
| 1 目標の管理 | GUIで目標を設定・編集・解除でき、目標原文と抽出した達成条件・制約を区別して保存する。編集時は進捗を再評価し、解除時は会話と成果物を保持する。目標未設定のセッションは従来どおり動作する。 |
| 2 会話からの操作 | 利用者の明示的な依頼に応じてエージェントが対象セッションの目標設定、既存目標の目標達成モード有効化、または両方を一度に実行できる。設定だけではモードを有効化しない。目標がないまま有効化を求められた場合は目標を尋ねる。引用、成果物、自動依頼から操作を許可せず、拒否時は保存・送信しない。 |
| 3 判定 | 開始・再開時と各依頼終了時に、目標原文、追加指示、成果物、検証結果を照合する。全条件の達成根拠が揃えば「完了」として最終報告する。独立して進められる未達作業があれば「継続」、判断・権限・環境の不足などで進められなければ「一時停止」として理由と再開条件を示す。依頼の成功だけで完了にしない。 |
| 4 ループ防止と復旧 | 自動依頼回数、累積実行時間、連続して進捗がない回数、同一原因の連続失敗回数は、利用者が各上限を個別に変更・無効化・再有効化できる。再起動後の自動再開も独立してオン・オフできる。初期値案は順に30回、120分、3回、3回、オフ。目標単位で使用量と設定を保存し、有効な上限に達したら一時停止する。全項目を無効化しても手動停止、依頼単位の予算、作業範囲と操作権限を維持する。 |
| 5 自動依頼と表示 | 「継続」時だけ未達条件から次の依頼を1件生成し、既存ワークフローで実行する。利用者の追加指示を優先し、送信直前に目標の版と実行状態を照合する。停止・解除後や復旧時に古い依頼や重複依頼を送らない。GUIで一時停止・再開ができ、自動依頼と利用者発言を区別し、進捗、根拠、残作業、判定履歴を確認できる。 |

Windowsで操作権限と停止時の副作用を先行テストする。合成入力で各上限の境界、個別無効化と全無効化、再起動、追加指示との競合を検査する。実DOMで設定と会話の両経路から保存・実行結果まで確認し、許可済みの実モデルで複数依頼にまたがる達成と一時停止・再開を照合する。

## DEV-267 汎用の構造化状態

段階4。DEV-265完了後に実装し、Windowsで受け入れ条件を確認した。既存のUI改善やWeb版の着手条件は変えない。

### 定義と値の管理

- 設定画面に「構造化状態」タブを追加する。ユーザーは名前、説明、項目、型、初期値、制約を定義し、定義を追加・編集・削除できる。数値、文字列、真偽値、配列、入れ子のオブジェクトを組み合わせ、分野固有の項目やロールを共通基盤に固定しない。
- 定義は全プロジェクトで共有する。セッションごとに使用する定義を0件から任意の個数選択・解除できる。初回選択時に初期値を使い、選択内容と現在値はセッションごとに永続化する。設定タブでの定義編集と、対象セッションでの現在値の確認・明示編集を分ける。
- 定義の変更・削除や選択解除で既存値を暗黙に上書き・消去しない。互換性のない変更は影響を示し、既存値を保持する。未選択の状態はワークフローに渡さず、更新も受け付けない。

### 更新と受け入れ条件

1. 更新元はユーザーの明示編集とワークフロー実行中のLLMに限定する。LLMに選択中の定義と必要な現在値を渡し、変更提案を検証して成功時に対象セッションへ反映する。プログラム独自の規則による自動更新と、任意の時点を保存・復元するセーブ・ロード機能は対象外とする。
2. 両経路で対象セッション、選択状態、項目、型、制約、更新元の版を検証する。複数変更の一部が不正な場合、生成の失敗・取消、明示編集との競合では提案を部分適用しない。回答の再生成・候補切替で同じ変更を重複適用しない。
3. Windowsでロールプレイと作業進捗の合成例を使い、設定タブでの定義管理、未選択・単一・複数選択、解除、明示編集、LLM更新、次の実行への反映を確認する。同一プロジェクトの別セッションと別プロジェクトで同じ定義を使い、切替・再起動後も選択と値が混在せず、拒否時に保存値が変わらないことを検証する。

## DEV-339 全般的なスタイル統一

既存画面の外観と操作を揃える。入力欄の角丸も対象に含め、POL-012〜014、POL-018〜021に従う。DEV-284の表示密度の設計と範囲を照合し、既存画面の共通化を進める。新しい密度設定や画面の全面再設計はDEV-284および関連するUI/UX計画で扱う。

| 段階 | 対象と受け入れ条件 |
|---|---|
| 1 棚卸し | 会話、設定、サイドバー、ダイアログのCSS重複、固有上書き、トークン未使用箇所を調べ、機能上必要な例外を分類する。 |
| 2 共通トークン | 色、文字、余白、角丸、境界線、高さ、影を整理する。既存の --control-radius と --panel-radius などを活用し、テーマ間の整合を確認する。 |
| 3 共通部品 | 入力、検索、選択、ボタン、チェック、メニュー、ツールチップの外観を共有CSSとReact部品へ集約する。公開操作契約を維持する。 |
| 4 画面展開 | 会話、設定、サイドバー、ダイアログに順次適用する。共通契約確定後は画面ごとに並行実装できる。会話とワークフローの固有表現は維持する。 |
| 5 状態表示 | ホバー、フォーカス、選択、無効、エラー、生成中の表示を照合する。色以外の状態識別とキーボード操作を維持する。 |
| 6 検証と整理 | Windowsの関連GUIスモーク、日英・明暗テーマ・表示倍率を確認する。複合入力やネイティブ操作の例外を記録し、参照のないCSSを撤去する。 |

DEV-328〜331のMantine導入候補と共通箇所を照合する。採否を待たず既存CSSで進められる範囲を優先し、採用時はテーマと部品の契約へ対応付ける。同種の操作の外観と状態が一致し、配置・フォーカス・アクセシビリティに回帰がないことを受け入れ条件とする。


## DEV-332〜DEV-338 TypeScript段階移行の候補

既存JavaScriptの保守性と変更時の検出能力を評価する。全面移行は未承認とし、試験結果に基づいて採否と範囲を決める。各段階でWindowsの起動・テストを維持する。製品仕様の変更は含めない。

| ID | 対象と先行条件 | 受け入れ条件 |
|---|---|---|
| DEV-332 | DEV-333以降は採用決定後に限る。否決時は後続を再評価する。 現行JSの基準を測り、代表的なDomainとElectron境界で試験する。 | 試験移行の型安全性、ビルド時間、実行・配布への影響を比較し採否を判断する。 |
| DEV-333 | 採用決定後に基盤を整備する。 採用決定後、コンパイラ設定、出力先、開発・テストの起動経路を整備する。 | 型検査、差分ビルドとクリーンビルド、JSとTSのテスト検出・依存追跡を成立させる。 |
| DEV-334 | 基盤整備後に独立したDomain単位で進める。 Domainの型と純粋な処理を境界単位で移行する。 | 公開契約と既存の振る舞いを維持し、Domainの型検査と関連テストを通す。 |
| DEV-335 | Domainの契約確定後に進める。 ユースケースとポートの型をDomainの契約に合わせて移行する。 | 入出力と失敗時の契約、実行時の入力検証を維持する。 |
| DEV-336 | Applicationの契約確定後に境界ごとに進める。 main、preload、rendererと共有画面を境界ごとに移行する。 | IPCの実行時検証、sandbox preload、CSP、画面操作とローカル配布を確認する。 |
| DEV-337 | 基盤整備後、製品コードと独立した範囲から進める。 移行の進捗に合わせてテストとスクリプトの型付け範囲を選ぶ。 | JSを残す箇所も含めて検出、依存選択、指紋と失敗時の全体検証への切替を確認する。 |
| DEV-338 | 画面と検証基盤の移行後に進める。 移行した出力と配布資産を整理し、Windows配布を検証する。 | クリーン環境の型検査・テスト・GUI・配布を確認し基準との差を記録する。 |

評価では型による不具合検出、型定義の保守量、ビルド時間、配布サイズ、起動時間を比較し、許容範囲と撤退手順を定める。採用決定時のみ進捗根拠に「段階移行の採用を決定」を記録する。

ES Modulesの実行時拡張子と出力先、HTMLのモジュール参照、sandbox preloadのCommonJS出力、既存のローカル配布とCSPを確認する。JSON、IPC、外部入力の実行時検証は維持する。テストの探索と依存グラフはJS・TS混在を扱い、追跡不能時は既存の安全な検証へ切り替える。

共有契約確定後は独立した実装単位を専用worktreeで並行化できる。全スクリプトの型付けは必須とせず、費用対効果で選ぶ。追加依存と配布方式の採用は評価後に判断する。



## DEV-328〜DEV-331 Mantineによる汎用表示の委譲

React移行後の共有部品を対象に、標準的な外観と操作状態の保守負荷を減らす。会話・ストリーミング・ワークフロー階層・画面分割・アイコン体系は独自設計を維持する。REQ-008、REQ-009、REQ-014、REQ-018、REQ-019とPOL-006、POL-007、POL-012〜014、POL-018〜021に従う。依存取得と本採用は承認後に行う。

| ID | 対象と先行条件 | 受け入れ条件 |
|---|---|---|
| DEV-328 | DEV-265後。設定画面のボタン、入力、チェックボックスを試験対象とし、現行CSSと比較する。 | CSP、ローカル配布、キーボード操作、フォーカス、日英・両テーマを確認する。ビルド時間、配布サイズ、起動・描画時間、CSS保守量の基準と許容範囲を定め、採否を記録する。採用不可なら後続を保留する。 |
| DEV-329 | DEV-328で採用決定後。既存トークンをMantine Themeに対応付け、共通React部品とカタログを整備する。 | 公開操作契約とアクセシブルな名前を維持する。ネイティブdialogの開閉・フォーカス復帰を保ち、Portalと動的スタイルはCSP下で検証する。画面の判断をMantine型に依存させない。 |
| DEV-330 | DEV-329後。ボタン、入力、選択、チェック、一般メニュー、通知、ツールチップを利用画面ごとに移行する。 | 実DOMで保存・取消・無効状態・キーボード・ホバーを確認する。狭幅・拡大・両テーマ・日英で配置を照合し、固有画面の独自CSSを維持する。 |
| DEV-331 | DEV-330後。参照のない旧CSSを撤去し、操作契約と配布資産を整理する。 | 旧規則の利用先が残らないこと、基準比の性能・容量が許容範囲内であることを確認する。Windowsの通常・リンク・GUI・表示・配布スモークを実行し、標準配布物を更新する。 |

段階ごとに回帰を検証し、操作欠落、CSP違反、許容範囲外の劣化があれば該当移行を止める。画面の配置は既存の領域・位置揃え規則を維持する。個別調整はclassNamesと局所CSSを優先する。


## DEV-259〜DEV-265 現行の外観と操作を維持するReact移行

2026-12-22に依頼された推奨案の計画追加。状態は「現在の進捗」で管理する。Electron版を各段階で起動・利用できる状態に保ち、Web版と同じ画面部品を使えるようにする。既存CSS、画像、アイコン、言語定義を再利用する。デザイン刷新、実行基盤の書き換え、Web版の公開範囲拡大は含めない。

先にDEV-256でビルド方式を比較する。Vite不採用時は現行方式でReactの読み込みと配布が成立するかをDEV-259で確認する。共有部品から始め、状態の相互作用が多い会話と入力を後にする。Web版はDEV-257で移行済みの一覧と会話、DEV-258で入力と実行状態の表示を再利用する。Web版の着手はElectron版の移行完了条件に含めない。

| ID | 依存関係と対象 | 受け入れ条件 |
|---|---|---|
| DEV-259 | DEV-256の方式決定後。REQ-008、REQ-009、REQ-010、REQ-018、REQ-019、POL-007。現行画面の基準を記録し、独立した表示領域でReactと既存描画を共存させる。 | 同じDOM領域を両方式で更新しない。再表示後もイベントと購読が重複せず、閉じると解除される。Domain・ApplicationにReact依存を持ち込まず、開発サーバーなしで配布版が起動する。 |
| DEV-260 | DEV-259後。REQ-014、POL-006、POL-007、POL-012、POL-018、POL-019、POL-020、POL-021。[共通部品の選択と保守](UI_DESIGN_GUIDELINES.md#共通部品の選択と保守)に従い、標準HTML・既存CSSとトークンでAtaraxiaのReact共通部品ライブラリを構成する。初期移行では大型の外部UIライブラリを導入せず、ボタン、ツールチップ、ダイアログから始める。 | カタログの使用例を実装に合わせ、部品単独と利用画面の双方で検証する。表示幅と日英を切り替え、配置、折りたたみ、名前、キーボード操作、ホバー、閉じた後のフォーカス復帰を確認する。無効時に実行せず、取消で保存しない。 |
| DEV-261 | DEV-260後。REQ-009、REQ-014。プロジェクトとセッションの一覧を移行する。 | 連続切替で遅れた応答が選択を上書きしない。保留状態、作成先、保存メタデータが選択プロジェクトと一致し、別セッションの下書きを表示しない。 |
| DEV-262 | DEV-260後。REQ-011、REQ-016。設定画面と確認操作を移行する。 | 全設定の編集・保存・再読込・初期化を確認する。未保存変更の取消と破損データの修復拒否で保存内容が変わらない。 |
| DEV-263 | DEV-261後。REQ-013、REQ-015。会話、回答候補、ストリーミングを移行する。 | ロール順、個別の要約、最終回答の選択・コピー、候補の往復を確認する。長い履歴の生成中も過去を読む位置と末尾追従を区別し、切替後に別の会話へ追記しない。 |
| DEV-264 | DEV-263後。REQ-004、REQ-005、REQ-012。入力欄、順番待ち、再生成、取消を移行する。 | 日本語IMEの変換確定で送信せず、カーソルと下書きを保持する。追加順、再生成と未送信入力の独立、二重送信防止、拒否後の無変更を確認する。 |
| DEV-265 | DEV-262とDEV-264後。POL-011、POL-013、POL-014。残る画面と旧描画の参照を棚卸しし、代替経路を検証してから旧実装を撤去する。 | 画面・操作ごとに移行先と回帰試験が揃い、旧描画の利用箇所が残らない。共用資産と必要なAdapterを維持し、最終配布物で起動と主要操作を確認する。 |

各段階で変更前に合成データによる実DOM操作テストを用意する。Windows x64で同じ履歴・画面幅・テーマ・言語を使い、外観、操作結果、起動時間、一覧切替時間、生成中の描画遅延、メモリ使用量を移行前と比較する。計測条件と許容範囲は基準測定時に記録する。操作欠落、権限拡大、許容範囲外の劣化、配布不能があれば該当部分の置換を止め、従来経路を維持して修正後に再検証する。

受け入れ時は `npm run test:all`、`npm run test:all:links`、`npm run test:ui`、実表示・配布スモークを実行し、成功後に標準配布物を更新する。共有先にWeb版がある場合は対応するブラウザ操作と専用通信試験も行う。各段階で要求ID、操作契約、変更範囲、実行結果、未確認経路を記録する。

## DEV-256〜DEV-258 Vite導入とローカルWeb版の開発

DEV-256の採用判定では、下表の性能・通信条件に加えて[ローカル運用方針](SPECIFICATION.md#開発と検証の手順)を次の方法で確認する。

1. 依存物を準備したWindows x64環境で外部通信を遮断し、ループバックだけで合成画面の起動、編集反映、ビルドを確認する。待受先と公開範囲を照合し、フォント・アイコン・ライブラリの外部取得がないことを確認する。
2. Viteを停止し、キャッシュのない合成利用者環境でElectron配布版を起動する。画面と同梱資産の表示、設定変更後の再起動、既存形式の合成会話の読戻しを、再ビルドやデータ変換なしで確認する。未確認の条件は採用の根拠に含めない。

2026-12-22の提案依頼に基づく。状態は「現在の進捗」で管理する。画面変更の確認時間を測ってから、同じPCのブラウザで会話を閲覧し、依頼を実行できる範囲へ広げる。Electron版とCLIは維持する。LAN・インターネット公開、複数利用者への対応、設定編集やOS固有操作の全面移植は今回の対象外とする。

| ID | 依存関係と作業 | 受け入れ条件 |
|---|---|---|
| DEV-256 | REQ-008、REQ-010、REQ-019。現行のHTML・JavaScript・CSSを使い、合成会話の表示に限定してViteを開発用に試す。開発サーバーの公開範囲を画面用ファイルに限定する。 | 同一環境で現行方式と初回起動、CSS・JavaScript保存から表示確認までの時間、配布ビルド時間を複数回比較する。変更確認の中央値が短縮し、配布物が開発サーバーなしで起動し、既存の通信制限を保てる場合に採用する。効果がなければ現行方式を維持する。 |
| DEV-257 | DEV-265完了後。REQ-009、REQ-013、POL-007。言語、プロジェクト・セッション一覧、会話取得を画面に注入する。ElectronのPreloadとWeb用の読み取り専用APIで同じ表示処理を使う。 | Windows上のブラウザとElectronで同じ合成セッションを選び、ロールの順序、最終回答の選択、空状態、取得失敗を確認する。別の作業領域の参照や未認証の要求は拒否し、内容を返さない。 |
| DEV-258 | DEV-265完了後、DEV-257の閲覧経路とDEV-264の入力操作を検証後。REQ-004、REQ-005、REQ-012、POL-009。既存のApplication層で依頼送信、進捗表示、取消、再接続を扱う。ファイル変更やコマンド実行に必要な承認を確認できない場合は拒否する。 | 合成依頼の完了と取消を確認し、再送・再接続で処理が重複せず、別セッションからの取消、許可外の操作、期限切れの要求で状態やファイルが変わらないことを検証する。 |

Web版は専用のローカルプロセスが静的ファイルと必要なAPIだけを同一オリジンで提供する。待受をループバックに限定し、Host、Origin、セッション認証と更新時のCSRF対策を検査する。Viteの開発サーバーに実データや実行権限を渡さず、既存IPCの一括公開を避ける。利用者データの露出、権限境界の逸脱、Electron版の回帰があれば該当段階を停止し、修正後に再検証する。

各段階で先に操作と拒否時の回帰テストを追加する。Windows x64で通常全件、リンク専用、`npm run test:ui`、実表示・配布スモークを実施する。Web版はEdgeでの操作とループバック専用の通信試験を追加し、通常テストから分離する。必須検証の成功後にElectron配布物を更新する。

## DEV-255 順番待ちの配置と回答候補操作の修正

状態は完了。依頼入力欄の上に順番待ちを追加順で表示し、回答上の再生成と候補切替を修正した。要求資料の変更は対象外とした。

再生成を未送信入力や順番待ちの検証から分離し、候補操作の重なりと無効状態を修正した。親IDのない旧回答も依頼の範囲内で切替可能にした。実GUIで複数の順番待ちと再生成後の候補の往復を確認した。

2026-12-21のWindows x64検証で通常3,632件成功・5件スキップ、リンク5件成功、GUI 1,212件と非表示Electron検証が成功した。表示版・配布版スモークも成功した。標準出力 `dist/electron-windows-x64/Ataraxia-win32-x64` の `app.asar` のSHA256は `4336E5553D8C65E8D26A71AE4B8ABA84009731D3FBA0A2E4CA907C8CB3675981`。実モデル接続は未評価とした。

## DEV-254 Core無効時の直接回答と再回答操作の回帰修正

状態は完了。直接回答での過去履歴表示と圧縮・命名ロール起動、実行完了後の操作状態、最後の回答の判定を修正した。要求資料の変更は対象外とした。

過去の作業履歴がある直接回答、実行中と完了後の再回答ボタン、候補切替と共有パネルをテストする。Windowsの通常・リンク・GUI・表示版・配布版を検証し、失敗時は配布を停止する。

2026-12-21のWindows x64検証で通常3,626件成功・5件スキップ、リンク5件成功、GUI 1,207件と非表示Electron検証が成功した。表示版・配布版スモークも成功した。標準出力 `dist/electron-windows-x64/Ataraxia-win32-x64` の `app.asar` のSHA256は `78E2027906A1F0F0044CA88717E198AE7E6AA2C2ACFB73472FC6FE26382A3CEF`。実モデル接続は未評価とした。

## DEV-253 回答候補の切替と生成中パネルの表示

状態は完了。最後の回答の再生成、候補の保持と切替、詳細パネルの透過と枠線なし、所要時間と再試行の統合表示、モデル接続操作のラベルを確認した。要求資料の変更は対象外とした。

候補の境界と旧履歴の扱いを単体テストで確認し、Windowsの通常・リンク・GUI・表示版・配布版スモークで検証する。候補切替による履歴の不一致や必須検証の失敗があれば配布を停止する。

2026-12-21のWindows x64検証で通常3,620件成功・5件スキップ、リンク5件成功、GUI 1,203件と非表示Electron検証が成功した。表示版・配布版スモークは各418項目成功。表示版の検索ツールチップ検査ではフォーカスを解除して再確認し、配布版スモーク成功後に一時診断出力を除去した。最終の通常・リンク検証は成功した。標準出力が使用中のため最終ビルドを `dist/electron-windows-x64/Ataraxia-win32-x64-202612212201_31` に保存した。`app.asar` のSHA256は `F41C6AC92E02E4327CC29806949A4AA56971DE278137E35443C31B29628FF4C2`。初回の配布スモークはパッケージ作成でタイムアウトし、ローカルElectronキャッシュを指定した再実行で成功した。

## DEV-252 ストリーミングとダイアログの表示

状態は完了。生成応答の逐次表示と早期拒否、ロールプレイ時のCore実行、起動完了時の操作更新、ダイアログの配置を確認した。要求資料の変更は対象外とした。

受信境界と再試行の単体テストを先に実施し、Windowsの通常・リンク・GUI・配布検証で確認する。未検証の実モデル応答は別に扱う。

2026-12-21のWindows x64検証で通常3,614件成功・5件スキップ、リンク5件成功、GUI 1,198件成功。表示版・配布版スモークは各418項目成功。合成SSEで途中拒否と再試行を確認した。実モデル接続は未評価。標準出力先 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。 `app.asar` のSHA256は `B0C4F0B556AEE321C99227E5EA9205DDB9D069BFAAB9974226561EBC3F451203`。

## DEV-251 画面要素の名称と共有表示の整理

状態は完了。プロフィール追加、ワークフロー詳細、時刻、回答継続の表示を整え、ツールチップの同時表示と回答候補の操作重複を防ぐ。画面要素の名称と位置を用語集にまとめた。要求と設計原則の変更は対象外とした。

共有表示の回帰を単体テストと非表示Electronで確認し、通常・リンク・GUI・配布検証を行う。表示排他または操作の確認に失敗した場合は配布を停止する。

2026-12-21に通常3,608件成功・5件スキップ、リンク5件成功、GUI 1,198件成功。Windows x64の表示版・配布版スモークは各418項目成功。`dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。`app.asar` のSHA256は `640FB41FB99D7DC9EBE6C7B0E988377880AC66449F48C381B302E6E13F328026`。

## DEV-250 空の依頼と回答表示、テスト領域の隔離

状態は完了。空の依頼から回答を生成し、空の依頼行を表示しない。回答の置換、共通アイコンサイズ、画像上の正方形クロップ、回答パネルの区画を整える。テストのホームとアプリデータを専用領域へ隔離する。宣言的要求の変更と実モデル評価は対象外とする。

保存とスナップショットの空文字対応を先に行い、表示と操作を接続する。再生成失敗時の復元、画像範囲の境界、隔離領域の所有権を検証する。Windowsの通常・リンク専用・GUI・表示・配布スモークを順に実施する。隔離または復元を確認できない場合は配布を停止する。

2026年12月21日のWindows x64検証で通常3,601件成功・5件スキップ、リンク専用5件成功、GUI 1,192件成功。非表示・表示・配布GUIスモークと隔離ランナーのWindows統合検証が成功した。Electron 45.6.1の標準出力先が使用中のため、`dist/electron-windows-x64/Ataraxia-win32-x64-202612212034_35` に出力した。`app.asar` のSHA-256は `118FF9723E7A16B4D88A135A7F7A45BB792D405425175CD41247F266DD95E31B`。実モデルの応答品質は未評価とする。

## DEV-249 ロールプレイ画像とGUI表示の改善

状態は完了。設定検索の不透明表示、正方形の画像クロップと再編集、セッションの画像付き選択、会話の画像と再生成操作を整える。ワークフロー表示と透過アイコンの操作寸法を統一する。要求の変更は対象外とする。

画像の保存と再選択を先に確認し、会話表示と共有CSSを更新する。保存済みの回答を安全に再生成できる条件、長文の折り返し、テーマ色、透過アイコンの操作寸法を検証する。Windowsの通常・リンク専用・GUI・実表示・配布スモークが失敗した場合は配布を停止する。

Windows x64で通常3,591件成功・5件スキップ、リンク専用5件成功。GUI、実表示、配布スモークが成功した。Electron 45.6.1の標準配布先が使用中のため、`dist/electron-windows-x64/Ataraxia-win32-x64-202612211914_20` に出力した。実モデルの応答生成は対象外とした。

## DEV-248 移行した共通プロンプトのロールプレイタグ

状態は完了。REQ-012・013、DEV-247 に関連する直接回答の停止を調査した。旧保存先からの合成セッション移行で、共通プロンプトの `{{char}}` と `{{user}}` が未対応マクロとして拒否されることを再現した。プロジェクトとセッションの共通プロンプトで選択名を一度だけ展開し、未選択タグは保持する。未知のマクロは送信前に拒否する。保存データと移行規則は変更していない。

2026年12月21日、Windows x64、Electron 45.6.1。通常3,591件成功・5件スキップ、リンク専用5件、GUI 1,190件成功。非表示・実表示・配布スモークが成功し、標準配布版の同梱ファイル428件が一致した。配布版のNodeモードと合成応答による移行試験で `reporter` と `charactor` の送信内容と完走を確認した。実モデルと利用者の会話を使った再送は行っていない。標準配布版の `app.asar` のSHA-256は `AFB47850E39D2337474AA73ECEB80BA277FD9D5766EAADE6AFF8A31468379AA7`。

## DEV-247 利用者データ保存先とGUI検証の統一

状態は完了。配布版の設定、プロジェクト、画像、ロールプレイ情報をプラットフォームの利用者データ領域へ集約する。設定の初期化と保存先を開く操作を提供し、GUIの配置と最小サイズ検証を修正する。宣言的要求の変更は対象外とする。

保存先の解決と旧データの保全を先に確認し、設定操作と表示を更新する。テストでは合成領域を指定し、既存データを上書きしない。Windowsの通常・リンク専用・GUI・実表示・配布スモークを実行し、失敗時は配布を停止する。

2026年12月21日のWindows x64検証で通常3,586件成功・5件スキップ、リンク専用5件成功。GUI、実表示、配布スモークが成功した。Electron 45.6.1の配布先は `dist/electron-windows-x64/Ataraxia-win32-x64-202612211825_13`。標準出力先に既存データがあったため、別フォルダへ出力した。旧データは移行元に保持する。

## DEV-246 配布先の独立とロールプレイ設定

状態は完了。配布版は実行ファイルに隣接する projects と data を使用し、config.json を同階層から読み込む。背景画像とペルソナ・キャラクターを PNG メタ情報付きで管理する。設定画面とセッションメニューからロールプレイ設定を操作できる。キャラクター選択時は charactor を最終回答に使用する。REQ-012・013 の変更はユーザーが許可した。

旧 configs を廃止した。未追跡の旧設定はハッシュ照合後に runtime/legacy-configs-c147ecd6-2fda-4699-99fd-a7f17811f6f3/ に保全した。GUIは最小サイズを 1024×720 とし、同じサイズで通常表示と200%表示を検証する。

2026年12月21日の Windows x64 検証で通常3,589件成功・5件スキップ、リンク専用5件成功、GUI通常1,184件成功。非表示GUI、表示GUI、配布GUIスモークが成功した。Windowsでのプロフィール一覧と削除の競合、および廃止したサイズを参照する配布検証基準を修正して再検証した。Electron 45.6.1 の標準配布先は dist/electron-windows-x64/Ataraxia-win32-x64。

## DEV-245 会話操作と設定表示の改善

状態は完了。会話の編集・削除と続きの生成条件、背景画像、設定タブ、ツールチップ、通知、ダイアログの表示を更新した。POL-012、POL-020、POL-021に表示方針を反映した。宣言的要求は変更しない。

会話データの整合性を先に検証し、共有表示と操作をまとめて更新する。Windowsの通常・リンク専用・GUI・配布スモークで確認する。実行中の変更、古い編集対象、分岐起点の削除を拒否し、必須検証が失敗した場合は配布を停止する。

2026年12月21日のWindows x64検証で通常3,583件成功・5件スキップ、リンク専用5件成功、GUI 1,187件成功。非表示・表示・配布スモークが成功し、表示スモーク418項目を確認した。合成会話で回答編集と確認付き削除を実操作した。高倍率の画像配置、分岐開閉アイコン、メディア操作の折り返しを修正後に再検証した。Electron 45.6.1の標準配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。言語間の全操作一致には未解決項目が残る。

## DEV-244 サイドバーと設定操作の表示統一

状態は完了。削除操作の末尾配置、送信と設定操作の配色、固定ピン、探索先の追加位置、ワークフロー生成時間を統一する。POL-021に操作規則を追記した。要求の変更は対象外とする。

共有スタイルと画面構造を変更し、実DOMの配置、状態色、プロジェクト操作、会話の生成時間を検証した。Windows x64の通常3,578件成功・5件スキップ、リンク専用5件成功、GUI通常1,185件成功。非表示・可視・配布GUIスモークが成功した。標準配布先が使用中のため、時刻付きの `Ataraxia-win32-x64-202612211558_32` に保存した。可視検証中に終了確認が失敗した合成領域は、所有と関連プロセスの終了を再確認して清掃した。

## DEV-243 メニューと共通プロンプトの復元

状態は完了。GUIの操作と配置を統一し、プロジェクト・セッションの共通プロンプトを編集・実行に反映する。要求と設計方針の変更は対象外とする。

1. メニューの選択欄、矢印、行操作、依頼操作、ツールチップ、背景設定を共有規則へ揃える。
2. 共通プロンプトを対象別に保存し、実行時に適用する。実行中のセッション変更拒否と既存情報の保持を確認する。
3. DOM・配置・保存の回帰をWindowsの通常、リンク専用、GUI、配布検証で確認する。共有メニューと既存の履歴操作への影響を重点的に検査する。必須検証が失敗した場合は配布を停止する。

2026-12-21のWindows x64検証では通常3,574件成功・5件スキップ、リンク専用5件成功、GUI通常1,181件成功。非表示GUI、可視GUI、配布GUIのスモークが成功し、Electron 45.6.1の配布ビルドを標準出力先に作成した。共通プロンプトの対象切り替え時に保存イベントが残る問題は、保存時の即時解除とGUIスモークで確認した。

## DEV-242 設定ファイルの統合

状態は完了。設定の正本を調査し、共有設定をルートの `config.json` に統合する。製品要求の変更は対象外とする。

1. 既存設定と読み書き経路を照合し、各カタログを名前付きの節へ移す。既存の利用者データを保持する。
2. 実行時の参照先と配布処理を変更する。配布版では実行ファイル隣の設定を読み書きする。
3. 設定経路、配布位置、GUI操作を検証する。Windows通常・リンク専用・GUI・配布スモークを実行し、旧設定の参照残りと設定消失を確認する。必須検証の失敗時は配布を停止する。

2026-12-21のWindows x64検証では通常3,571件成功・5件スキップ、リンク専用5件成功、GUI通常1,179件成功。可視GUIと配布GUIは各418項目成功。配布GUIの初回は設定操作3項目が失敗し、再実行では成功した。配布設定のバイト一致を確認した。標準出力先が使用中だったため、配布ビルドは時刻付きフォルダに保存した。

## DEV-241 GUI表示と検証手順の統一

状態は完了。要求資料の変更は対象外とする。POL-011、POL-018〜021に沿って会話と設定の表示を整える。

1. 共通スタイル、行の表示条件、ダイアログ配置を統一する。各画面の角丸、配色、見出しを確認する。
2. ツールチップの操作後の表示と依頼の描画順序を修正する。クリック、再ホバー、実行開始と取消を確認する。
3. ピン留めと実行完了の検証を状態通知で待ち、検証頻度の方針を整理する。通知漏れと失敗時の期限を確認する。
4. 関連テストをまとめて実行し、Windowsの通常・リンク専用・GUI・配布検証を順に確認する。共有部品の回帰と配布先使用中の競合を主なリスクとし、必須検証が失敗した場合は配布を停止する。

2026-12-21の検証で通常3,572件成功・5件スキップ、リンク専用5件成功、GUI通常1,179件成功と非表示・可視GUI検証成功を確認した。Windows x64、Electron 45.6.1の標準配布ビルドと一時配布スモークが成功した。ツールチップの再入時の回帰はGUI失敗後に修正して再検証した。

## 目的と現在の方針

この資料を開発計画の正本とする。2026-12-19に終了した旧計画の記録は[実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md)に保存する。現在はユーザーが承認した統合計画の全必須作業を継続し、廃止・保留・未検証を実装済みとは扱わない。

開発ではElectron、JavaScript、Pythonを中心にOS依存を最小化し、固有処理を境界へ局所化する。当面の検証対象と進捗判定はWindows x64のみとする。macOS/Linuxの実機検証、CI実行、配布を完了条件に含めない。将来の対象拡大はユーザーの指示に従う。

### DEV-325 回答生成の進捗と再生成

REQ-012〜014。生成中に親見出しと各工程を字下げで区別し、展開せずに実行中と完了を読めるようにする。復元可能な候補の再生成に現在のCore設定と保存した添付を使い、失敗時の復元と候補切替を保つ。従来の検査は工程名と候補数を確認していたが、再生成中のCore開始と閉じた工程の状態を確認していなかった。

### DEV-326 再生成の途中表示と変更ファイル操作

REQ-004・013・014。再生成中は旧回答を隠して途中出力を表示し、候補切替を保つ。詳細見出しを本文に揃え、工程の高さを縮める。検証済みの変更一覧から現行ファイルを選択表示し、対応形式を既定のアプリで開けるようにする。従来の検査はCoreの開始を確認していたが、途中出力と旧回答の同時表示を検出していなかった。

### 現在の進捗

| 優先項目 | 状態 | 根拠 |
|---|---|---|
| DEV-339 全般的なスタイル統一 | 候補 | 共通トークン、部品、画面と状態表示を段階的に統一する。 |
| DEV-332 TypeScript試験移行と採否評価 | 候補 | 試験移行の型安全性、ビルド時間、実行・配布への影響を比較し採否を判断する。 |
| DEV-333 TypeScriptビルドと検証基盤 | 候補 | 型検査、差分ビルドとクリーンビルド、JSとTSのテスト検出・依存追跡を成立させる。 |
| DEV-334 Domainの段階移行 | 候補 | 公開契約と既存の振る舞いを維持し、Domainの型検査と関連テストを通す。 |
| DEV-335 Applicationの段階移行 | 候補 | 入出力と失敗時の契約、実行時の入力検証を維持する。 |
| DEV-336 Electronと画面の段階移行 | 候補 | IPCの実行時検証、sandbox preload、CSP、画面操作とローカル配布を確認する。 |
| DEV-337 テストと開発スクリプトの整理 | 候補 | JSを残す箇所も含めて検出、依存選択、指紋と失敗時の全体検証への切替を確認する。 |
| DEV-338 TypeScript移行の配布検証 | 候補 | クリーン環境の型検査・テスト・GUI・配布を確認し基準との差を記録する。 |
| DEV-328 Mantineの導入評価 | 候補 | 設定画面の試験導入で操作・性能・配布を比較し採否を判断する。 |
| DEV-329 Mantine共通部品とテーマの整備 | 候補 | テーマと共通部品の契約を整理する。 |
| DEV-330 汎用コントロールの段階移行 | 候補 | 採用判断後に汎用コントロールを画面単位で移行する。 |
| DEV-331 独自CSSの整理と配布検証 | 候補 | 利用先のない旧CSSを撤去し配布を検証する。 |
| DEV-327 修正後の試験的な検証保留 | 対象外 | ユーザーが試験運用を撤回したため、保留手順と実装を取り下げた。識別子は再利用しない。 |
| DEV-326 再生成の途中表示と変更ファイル操作 | 完了 | Windowsの実Electronで旧回答の非表示、途中回答と確定後の候補切替、詳細の左余白と最小24pxの高さ、変更一覧の両操作を確認。シェルは代替し、範囲外、親リンク、内容変更時の拒否を検証。通常4,083成功・7スキップ、リンク専用7成功、GUI 1,386成功、非表示・表示成功。配布検証は下書きの参照元削除でフォーカス復帰を待つよう修正後に成功。標準配布物575ファイル一致。 |
| DEV-325 回答生成の進捗と再生成 | 完了 | 2026年12月23日、生成中の状態表示と再生成時の直接回答固定を回帰テストで再現・修正。実Electronで再生成ボタンから回答前のCore実行、字下げ、候補の往復を確認。Windows通常4,081成功・7スキップ、リンク専用7成功、GUI 1,385成功、非表示・表示・配布スモーク成功。配布版の合成プロジェクト改名は2回EPERM、3回目に成功し原因未確定。標準配布物のソース・アセット・言語ファイル574件一致。 |
| DEV-236 合成記録の再生 | 完了 | 合成記録を標準入力から再生するCLIと遷移・再計画照合を追加。Core計画生成は実行時と同じ規則を使う。再計画、失敗、再開の合成実行履歴と照合し、変更確定を再実行しないことを検証した。診断との不一致・欠測・終了後の追加操作を検出する。Windows通常3,466成功・5スキップ、リンク専用5成功。 |
| DEV-268 開発運用の簡素化 | 完了 | AGENTS.mdを9節に集約。Windowsで資料契約・作業選択・進捗検査46件成功。製品・配布条件は変更なし。 |
| DEV-266 依存関係に基づく作業の自動選択 | 完了 | 統合計画の選択条件を検査し、優先度・先行完了・個別成果・共有範囲から着手可能な項目を選ぶ。未知ID・重複・循環を拒否し、除外理由と再開条件を照会できる。Windowsの実計画でDEV-265前のDEV-212除外とDEV-238の読取成果不足時の除外を確認。通常3,747成功・5スキップ。 |
| DEV-120 Codex利用量の測定 | 完了 | 同条件の反復記録を中央値・90百分位・範囲で比較する。2026年12月20日20時台から21時台の公式Goal累積は3,422,436から3,560,438トークン、経過累積は42,021から44,406秒。共有週間枠は両時点とも6%。差分は会話全体の期間差であり、個別作業には帰属できない。作業イベントの集計・所有領域への新規保存を追加し、記録器の検査1回を727 ms、出力2,173バイト、再試行0、9件成功として保存した。作業別の完全な記録と同条件比較は未確認。2026年12月20日21時54分UTCの公式Goal累積は3,830,471トークン、47,837秒。23時台UTCの取得値は4,110,755トークン、52,090秒で、共有週間枠は7%。会話全体の累積と共有枠の値であり、個別作業の利用量や改善効果への帰属はできない。 2026年12月20日23時49分UTCの公式Goal累積は4,369,084トークン、54,725秒。前回取得との差は258,329トークン、2,635秒。共有週間枠は7%で、個別作業への帰属はできない。 比較器は会話累積と共有枠に出典の範囲と個別作業へ帰属できない旨を付ける。共有枠の100%超を拒否する。単体11件とWindows通常3,540件成功・5スキップ。実課題の利用量削減は未確定。 2026年12月21日01時台UTCの同一会話の公式Goal累積は4,893,035から4,909,230トークンへ増加した。期間差16,195トークン、経過累積差372秒。共有週間枠は両時点7%。索引取消の変異評価を含む期間全体の値で、個別作業への帰属や削減効果は判定できない。 2026年12月21日21時25分UTCの公式Goal累積は7,269,032トークン、89,046秒。前回記録4,909,230からの期間差は2,359,802トークン。期間中の複数作業を含み、個別作業や改善効果には帰属できない。 実作業の契約検査と監査を記録8d71abe9-b1a1-4cce-b8d1-7131906f1d21で確認した。対象コマンド2呼出し、返却630バイト、1,673 ms、再試行0、両検証成功。公式Goal共有累積差2,235は個別作業へ帰属できない。公式共有週間枠13%。利用量削減の採否はDEV-135で継続する。 出力量の合計が安全な整数範囲を超える場合に拒否する回帰を追加した。対象22件、Windows通常3,840成功・7スキップ。 公式利用枠ツールの応答包みを --quota-snapshot で抽出できるようにした。失敗・不正応答は欠測とし、アカウント識別子は出力しない。2026年12月22日UTCの公式共有枠16%、期間10080分を数値のみで照合。個別作業へは帰属できない。 |
| DEV-195 ホスト検証の基準測定 | 完了 | Windows x64で通常・リンク・非表示GUI全件・会話専用・媒体差分を初回と以後5回ずつ逐次測定した。記録は `runtime/test-performance/` の `resource-profile`。初回／以後中央値／以後範囲（ms）は通常 13697／13967／13749〜14170、リンク 2212／2204／2192〜2259、GUI全件 96294／96299／95261〜97236、媒体 14343／14005／13857〜14356、会話 1475／1417／1405〜1434。指紋は順に `dda3f94ce625`（通常・リンク・GUI）、`360c80fc144d`（媒体）、`4fe228fb8220`（会話）。各記録にCPU・メモリ・I/O・全体負荷を保存した。OSキャッシュと外部負荷の隔離は未確認。比較器の合成テスト26件、Windows通常3763成功・5スキップ、リンク5成功。 |
| DEV-256 Vite導入の評価 | 完了 | 2026年12月22日にユーザーがViteとReactの公開npmレジストリからの取得を許可。Vite 8.4.5、React・React DOM 19.3.1を専用試験領域へ取得し、公開整合性値を照合した。React合成描画、Vite読込、127.0.0.1限定起動、領域外403、開発・配布CSPの分離を確認。実CSSと展開入力部品を使う合成ビルドでSVG等276参照の外部残存0件。Windows x64の非表示Electronで現行方式とViteを3組交互に逐次測定した。中央値（現行／Vite、ms）は起動79.762／282.549、CSS更新23.812／61.465、JS更新26.786／29.318、合成ビルド59.969／110.572。全体CPU負荷の最大は作業中0.341、前後の変動幅0.170。両方式の合成配布物はサーバーなしで起動し、通信拒否を確認。変更時間の短縮条件を満たさず、Vite開発サーバーは採用せず現行方式を維持する。実装は tests-node/run-vite-trial.js と tests-node/vite-trial-electron.cjs。起動時間はElectron準備後、現行更新はファイル再読込、Vite更新はHMRを含む。実行器移動後の再測定でも現行維持となった。中央値（現行／Vite、ms）は起動77.143／282.800、CSS 24.783／62.709、JS 31.842／30.293、合成ビルド58.900／102.757。Windows通常3,877成功・7スキップ、リンク7成功。合成画面の測定であり製品全体の性能は未測定。取得領域 node_modules/.cache/ataraxia-ui-trial-818a21d2-8445-4a95-9ff7-db1492f48246 は npm が作成した node_modules/ataraxia の再解析ポイントがあるため清掃を停止し保持した。ReactはDEV-259で既存描画との共存と配布を検証する。 |
| DEV-259 Reactの段階導入 | 完了 | React 19.3.1とReact DOMを固定し、選択中セッション名をReact専有領域へ移行した。既存の選択・改名・生成タイトル更新を接続し、画面終了時にrootを解除する。rolldown 1.5.1でローカル配布資産を生成し、配布からCanvas任意依存を除外。Windows通常3,882成功・7スキップ、リンク7成功、GUI 1,273成功、非表示・実表示418項目・配布スモーク成功。標準Windows x64配布514ファイル照合成功。実アプリの隔離比較を3組交互に逐次実行した。幅1200×800、日語、明色、各30件の合成履歴で中央値（旧／React）は起動442.274／463.401 ms、一覧切替21.7／24.4 ms、生成進捗のDOM・レイアウト0.8／0.8 ms、プロセス作業セット合計499856／499096 KB。CPU負荷0.246〜0.397。事前許容幅内。非表示測定は実画面の描画完了時刻を含まない。tests-node/run-react-migration-comparison.js で再測定できる。 |
| DEV-260 共通操作部品 | 完了 | ボタン、ツールチップ、ダイアログをReact部品にし、設定切替とショートカット画面へ接続した。カタログ、部品単独、Windows通常3,888成功・7スキップ、リンク7成功、GUI 1,275成功、非表示・実表示・配布スモーク成功。標準Windows x64配布516ファイル照合成功。アーカイブSHA-256は0d6bf51a0c33ccefc597befce96b5bb711d73e8c9b86efa1cc57f561feb31ae9。実表示の改名で共有違反が発生したため、安全確認を伴う上限付き再試行を追加した。最終実表示は成功したが、共有違反の再現条件は未確定。 |
| DEV-261 一覧の移行 | 完了 | プロジェクト、通常・保管済み・最近のセッション一覧と行をReact管理に移した。行内の操作は既存の接続を維持し、一覧更新時の古いrootを解除する。選択世代とプロジェクト・セッションの対応を回帰検証した。Windows通常3,891成功・7スキップ、リンク7成功、GUI 1,278成功、非表示・実表示・配布スモーク成功。標準Windows x64配布518ファイル照合成功。アーカイブSHA-256は6fb048cf46527d293c8ca3cba915ef82e853afd425360df7d3eb617ec7834dff。初期化前の操作競合を避ける準備通知も追加した。 |
| DEV-262 設定画面の移行 | 完了 | 設定タブ、全設定ページの初期描画、変更確認ダイアログをReactへ移行した。入力操作と保存処理は既存の接続を維持する。保存・再読込・初期値選択・取消・不正値拒否を検証した。Windows通常3,893成功・7スキップ、リンク7成功、GUI 1,280成功、非表示・実表示・配布スモーク成功。標準Windows x64配布519ファイル照合成功。アーカイブSHA-256は59349cbf303252f942836f74697a9da45391726be417d84cb8831398b4361841。 |
| DEV-263 会話表示の移行 | 完了 | 会話行と逐次表示の描画・解除をReactへ移し、候補選択、コピー、履歴のスクロール、セッション切替を検証した。行内の既存操作を保持する。Windows通常3,894成功・7スキップ、リンク7成功、GUI 1,281成功、非表示・実表示・配布スモーク成功。標準Windows x64配布520ファイル照合成功。アーカイブSHA-256はc83b8ef6fb023701c0ecbd64e9af292f99a4b7d620a2038ed0ae305f9e53999a。 |
| DEV-264 入力と順番待ちの移行 | 完了 | 入力フォームと順番待ち行をReact管理へ移した。ネイティブ入力と既存の実行制御を維持し、入力保持、再生成、取消、順番待ちを検証した。DEV-263と同じWindows検証・配布照合が成功。 |
| DEV-265 旧描画の撤去 | 完了 | 添付一覧、会話分岐マップ、関連会話検索結果、一時会話、成果物一覧をReact描画へ移行し、旧分岐マップ描画を撤去した。セッション行の選択ボタン、名前、固定・未読・実行表示もReactへ移し、詳細メニューと選択候補もReactへ移行し、行の識別子を維持する。開閉時の購読とタイマーを破棄時に解除する。分岐の開閉・選択は状態反映を待って検査する。Windows通常3,903成功・7スキップ、リンク7成功、GUI 1,288成功、非表示・実表示・配布スモーク成功。標準Windows x64配布524ファイル照合成功。アーカイブSHA-256は21ea8f36df21325dc33544974cb8b828a3701a7286dd54b89e517785f7380add。通常記録61023840-8a52-4646-976c-6dd3425e158b、非表示記録15febb7d-d975-422b-a32e-146871294241。残るプロジェクト行などの動的描画を引き続き照合し、安全に代替できた旧経路を撤去する。共用Adapterは維持する。全操作の移行先を確認するまで完了にしない。 2026年12月23日（日本時間）、プロジェクト行の見出し・新規作成・操作トリガー・メニュー項目をReactへ移行し、既存の操作処理を接続した。メニュー順と識別子の単独検証、Windows通常3,905成功・7スキップ（記録368db26c-c05c-436c-8fe5-88badcff84c4）、リンク7成功（記録21acf274-e25e-4822-834a-108deafa51b7）、GUI 1,291成功・非表示（記録cf2dcd17-99f7-423b-b271-87b3aae11c0b）、実表示418項目、標準Windows x64配布525ファイル照合が成功。アーカイブSHA-256はf8be05cefeef4f32dcc930b3e4d2575f6e39e6f460e5c606b81fae66e3f53cb4。配布スモークは初回失敗、詳細を出力フィルターで保持できず原因未確定。同条件の再実行は成功。残る動的ダイアログと描画経路を照合し、旧実装の利用箇所と代替証拠を確認するまで実施中とする。 改名フォーム、既定プロフィール、アーカイブ一覧の枠をReactへ移し、プロフィール候補もReactで描画する。再描画時に開いている旧ダイアログのrootを保持し、閉じた後に解除する。Windows通常3,909成功・7スキップ（記録a8fb8977-28dd-424f-804a-8b526d56e931）、リンク7成功（記録219f3f4a-4d6b-46e0-be60-859c633051db）、GUI 1,295成功・非表示（記録3d063881-4601-47f2-8e40-e78bdfcbeb78）、実表示418項目、標準Windows x64配布525ファイル照合と独立配布スモークが成功。アーカイブSHA-256はefa2cbe0558b93fa987622e25d6e22aa57d5808bbc14c1d27fcd7023883c582f。 追加でクイックリクエスト管理、会話編集、削除確認をReactへ移行し、閉じた会話ダイアログのrootを解除する。Windows通常3,912成功・7スキップ（記録1430a96b-8f2c-454a-847f-53288581b552）、リンク7成功（記録11b47256-5e12-4d69-b7e0-23f051fa8b63）、GUI 1,298成功・非表示（記録4bf73049-e58c-4e2a-9c3a-a2fce8419f6a）、実表示418項目、標準Windows x64配布526ファイル照合と独立配布スモーク成功。アーカイブSHA-256は8800047302bddf1a17f188eb65e876c96598b9eb96261f14f34909a86a0b80f6。会話項目メニューなど残る動的描画を照合する。 会話項目メニューと実行中の進捗表示をReactへ移し、メニューの破棄と進捗の展開状態を保持する。Windows通常3,914成功・7スキップ（記録3d59c5c0-a006-4aeb-8f4c-aab9c00c3103）、リンク7成功（記録87d72d02-f7b5-49c3-8b0f-c49b1a8a4697）、GUI 1,300成功・非表示（記録1af7ea07-9a1c-485e-917c-12abf02594c3）、実表示418項目、標準Windows x64配布528ファイル照合と独立配布スモーク成功。アーカイブSHA-256は803cb2caddb51745d585701bd94327ee473625b3d27da6263dcd7331fd03145f。会話本文と実行履歴の旧描画を引き続き照合する。 今回の標準Windows x64配布の528ファイル照合と独立配布スモーク418項目が成功。実行ファイルSHA-256は9be9a1c0dca1b152c34641ffdc8c68756be3a9b2e69c2fd51f5a4987d6726216、アーカイブは4f32b9b5bcfb1ff4f01b98660b7a8ea201374887a36d59ba6c783f6a6f3166d0。 保存済みワークフローのロール履歴・実行状況をReactへ移行し、旧描画を撤去した。英語表示スモークの合成描画も実React部品へ接続した。Windows通常3,915成功・7スキップ（be60b920-72ce-4b65-8afc-a53a1b48429c）、リンク7成功（de99c3df-9dbf-4555-bed0-6885eb69dd5c）、非表示GUI成功（70780be9-6620-4837-9f30-6ca07290cc53）、実表示・独立配布スモーク418項目成功。標準配布529ファイル照合成功。アーカイブSHA-256は129e5b37f61959963581357b690be413be5b2fe616d1a01c131b9b5c4c5ca63a。会話本文と操作の残る旧描画を照合する。 会話の文脈切替・翻訳・分岐・候補操作・読み上げ・コードコピー・編集削除と候補切替をReactへ移行した。履歴と操作は一つのReactルートからPortalで配置し、再描画時に破棄する。実描画属性とクリック委譲先を照合した。実表示スモークでDOM要素をプロセス境界へ返す失敗を検出し、フォーカス保存時は真偽値を返すよう修正した。Windows通常3,921成功・7スキップ（4aa9d0a1-3e5c-45e5-a9bc-de7f532310e6）、リンク7成功（ae6809cb-da16-4ba9-b2c8-4f11acb37ae8）、非表示GUI成功（9ee6eb50-7255-4dbd-aea3-6d8eb6e80120）、実表示成功（fe5097ed-1983-44a7-8cf4-783357ddc298）。標準Windows x64配布532ファイル照合と独立配布スモーク418項目が成功。アーカイブSHA-256はe954c0ec34b14722bdc0b0357e4d4a2f29bf15b5f2804811c626ee744cc11f03。合成セッション描画の逐次比較も成功した。会話本文と行構造に残る旧描画を照合する。 会話行の構造、本文の配置、添付、時刻、履歴と操作を単一のReact一覧へ移し、旧DOM組み立てを撤去した。Markdownと引用選択は既存Adapterを接続する。送信中の依頼もReactで描画する。再描画時の行を作り直して、無効化済みボタンへのフォーカス復帰失敗を修正した。Windows通常3,923成功・7スキップ（98237f28-d8db-4b63-9d65-0ba497daa526）、リンク7成功（eb9337be-82f3-40a5-8ede-e92278b7531f）、非表示GUI成功（22f64e0e-00f1-4825-8c68-c13c852175af）、実表示成功（e257cee7-c7f5-4128-9b66-04d404911a59）。非表示初回は合成セッション削除のEPERM、再実行成功。配布初回は改名段階付近で失敗し原因未確定、再実行成功。標準Windows x64配布533ファイル照合と独立配布スモーク418項目が成功。アーカイブSHA-256は395b04629115ffafdcc1e3f0b27574065e75ad1657ff2fd1950197d6f8c73146。残る画面の旧描画とAdapterの境界を照合する。 会話行をReactの一覧ツリーへ統合し、本文配置、添付、時刻、履歴、操作の旧DOM組み立てを撤去した。送信中の依頼もReactで描画する。Markdownと引用操作は既存の境界処理を使用する。再描画で行を作り直して、お気に入り操作後のフォーカス復帰を修正した。Windows通常3,923成功・7スキップ（98237f28-d8db-4b63-9d65-0ba497daa526）、リンク7成功（eb9337be-82f3-40a5-8ede-e92278b7531f）、非表示GUI成功（22f64e0e-00f1-4825-8c68-c13c852175af）、実表示成功（e257cee7-c7f5-4128-9b66-04d404911a59）。非表示初回は合成セッション削除のEPERM、配布初回は改名段階付近の失敗で、いずれも再実行成功。配布初回の原因は未確定。標準Windows x64配布533ファイル照合と独立配布スモーク418項目成功。アーカイブSHA-256は395b04629115ffafdcc1e3f0b27574065e75ad1657ff2fd1950197d6f8c73146。残る画面の旧描画とAdapterを照合する。 生成設定の数値欄、範囲スライダー、シード操作をReactへ移し、旧要素生成を撤去した。入力同期と保存時の検証は既存の制御処理に接続し、停止文字列のラベルを静的に配置した。Windows通常3,924成功・7スキップ（1d90f19c-4ab7-422f-a7c2-2c25da5d77d2）、リンク7成功（4e663259-47ad-437c-bc62-46b6cc53484e）、非表示GUI成功（c3a7a106-fed0-4d7b-bd7e-f54653ea116d）、実表示成功（31af3db3-f321-4057-95e2-4f0c7b059ed4）。標準Windows x64配布535ファイル照合と独立配布スモーク418項目が成功。アーカイブSHA-256は37904e22b8e1aac6b8abbaec9a8826e663e59519fcb299f40505ddad566957ca。 2026年12月23日、クイックリクエスト変数欄をReactへ移行し、型・制約・既定値の描画テストを追加。Windows通常・リンク・GUI・実表示・配布検証成功。リンク 7f786063-679c-4166-997e-219e3c57ad68、GUI 5e7a796b-495c-472c-bc74-a5d06b83b675、実表示 8aa8d9f8-6710-453f-a71d-ac84cc053856、配布 3ea27dd2-a6ca-4761-a419-dea568680a68。 2026年12月23日、クイックリクエスト変数欄、モデル比較候補、Web検索結果の選択欄をReactへ移行した。選択欄の識別属性・初期状態・説明の表示を検証し、遅延応答の回帰試験を更新した。Windows通常3,926成功・7スキップ（22f65e3e-cdf2-47bb-973b-25a918d885a8）、リンク7成功（458744c5-1665-4573-b12a-3f6fb2bc2e87）、GUI 1,312成功（52cbda0a-a5e0-44b9-9e94-a9977591a5d4）、非表示（c35f49b2-3d6c-4f28-b79f-3b643c222a9c）、実表示（065d6f60-aee4-4046-a80b-b14246d5d092）、配布スモーク（b6febd8c-e0ab-4d06-a600-fcce830cd757）が成功。標準Windows x64配布537ファイル照合成功。アーカイブSHA-256は35965b07f7e3d2e2d387084c2d49d1fd8310c264f516c437d99e4d5506226156。 2026年12月23日、会話取込候補のラジオ選択とコマンド承認のチェック欄をReactへ移行した。取込先の先頭選択、承認状態、切替中の無効化と遅延応答拒否を検証した。Windows通常3,931成功・7スキップ（80877ad1-4caa-4848-b34d-ab574ea8c0e5）、リンク7成功（24b572cc-733c-4f36-9286-eb0ee8203732）、GUI 1,313成功（9b293d41-abec-456b-a3a4-42900e4abdbc）、非表示（16faaa40-ee10-45f7-a9a0-809d5504e8c0）、実表示（d8af7b41-7680-4535-8fcb-7eea8b709b14）、配布スモーク（5748670c-743d-4b95-bebe-004cf4b5f0f1）が成功。標準Windows x64配布537ファイル照合成功。アーカイブSHA-256はe6ce09f7ff3274f9458ba0787669d79a20a09fbaa2d55afdd2eaf7dc34193b4a。 2026年12月23日、絵文字選択と追加候補をReactへ移行した。初回の非表示検証でプロジェクト更新が固定ダイアログのReact描画を破棄する不具合を検出。破棄対象をプロジェクト専用ダイアログに限定し、固定ダイアログ保持を回帰検証した。Windows通常3,933成功・7スキップ（2ca78e81-0fa4-4d94-9fec-c1f9d70f1200）、リンク7成功（84438b76-b20d-41c3-b00d-895481b6f5d3）、GUI 1,315成功（3fe4f79c-a2b5-429f-bdc3-1cf15befc8f3）、非表示（a6eb7a10-d2fb-4f0b-8cd1-c4e51524b7ef）、実表示（c66da570-5d78-4f47-8f5d-f3156887a2b8）、配布スモーク（b43d80c6-aa46-4bdc-9cf3-867503a69f3a）成功。標準Windows x64配布538ファイル照合成功。アーカイブSHA-256はcad3cdfe670aeabd68759662df402eb6d5b7eb773b73c4d28535ed2eb333ffa7。 2026年12月23日、順番待ちと復帰点一覧をReactへ移行し、旧DOMの直接更新を撤去した。専用描画テスト2件成功。Windows通常3,935成功・7スキップ（a5196608-e297-4735-aef9-46a82a886fd1）、リンク7成功（73e58057-e321-419e-8d50-cc4cde779ada）、GUI 1,317成功（1db102e5-3afd-4b44-ab9e-89def0566ed5）、非表示（fdc3fa81-9ece-4790-815f-a189d92263d5）、実表示（09fe14ed-bdf4-419d-990e-bb85b88ef5cd）、配布スモーク（c5fa91d7-a97a-4039-a6b7-8b527cdf2324）成功。標準Windows x64配布539ファイル照合成功。アーカイブSHA-256は1081f02ca674dd21c591569587cf9f2ae975c46ded0ac8e4ea257fa29e125afc。配布スモークの初回は実行環境取得時に期限超過し、取得済みElectronキャッシュを指定して再実行した。 2026年12月23日、RAG設定の継承選択・数値入力・検索根拠一覧をReactへ移行し、閉じ時の描画破棄を追加した。全設定キーと入力制約、検索根拠の表示を専用テストで確認。Windows通常3,937成功・7スキップ（dfa8ac4b-f38c-46ea-9af5-82ea1a0e35bf）、リンク7成功（a80e6097-83d5-4988-9cee-aaf49ea32477）、GUI 1,319成功（83fd4d60-ae78-4d4d-9c25-ad812edf3ac8）、非表示（ee4b35b7-dbf3-48d7-ab33-97aaefeff291）、実表示（c8e17705-d037-4618-9623-da22d7470329）、配布スモーク（6caf2f0f-5093-41a5-877e-a699090effd1）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256は435369eec3596f2c565b3acbd6eeba4f0e7458de95c974e5b92c4c04d20f47e9。通常suiteの初回は昇格実行時に指紋検査1件失敗し、規定の通常権限で再実行して成功した。 2026年12月23日、確認質問の入力欄と操作をReactへ移行した。単独検証、Windows通常3,946成功・7スキップ、リンク7成功、GUI 1,324成功、実表示418確認、配布スモーク成功。Windows x64配布541ファイル照合成功。アーカイブSHA-256は764d8a282e2982d87f5d7f2a65f18101b184fec3e8c5ed53b81425d87ec20991。 2026年12月23日、MCP・OpenAPIのサーバーと操作の選択肢、MCPリソース変数入力をReactへ移行した。旧描画を参照する回帰試験を更新し、Windows通常3,949成功・7スキップ、リンク7成功、GUI 1,327成功、実表示418確認、配布スモーク成功。Windows x64配布543ファイル照合成功。アーカイブSHA-256は807470db5cf038dc1e806136001234bbe60983a211df5f6c6a6a3f93ff615cb8。 2026年12月23日、言語検索候補をReactへ移行し、検索・選択・矢印・Enter・Escapeと破棄を維持した。Windows通常3,950成功・7スキップ、リンク7成功、GUI 1,328成功、実表示418確認、配布スモーク成功。Windows x64配布543ファイル照合成功。アーカイブSHA-256は5d2fe1b6e6b47cad0f2a37673411c5f65e100e83b7f61f259063c8e6e1bf817a。 2026年12月23日、クイックリクエスト、改訂候補、回答比較、プロファイル、モデル候補、プリセット、個人メモリ、版履歴の選択肢をReactへ移行した。実表示でモデル候補の識別属性欠落を検出し、復元して回帰試験を追加した。Windows通常3,950成功・7スキップ、リンク7成功、GUI 1,328成功、実表示418確認、配布スモーク成功。Windows x64配布543ファイル照合成功。アーカイブSHA-256はfe667e1f7171083ef5d2835aedcb7e33803a0369fc4afc49d86413e199304f58。 2026年12月23日、文章比較の差分列とモデル探索ディレクトリ行をReactへ移行した。取消・適用・削除操作と表示名を検証。Windows通常3,951成功・7スキップ、リンク7成功、GUI 1,329成功、実表示418確認、配布スモーク成功。Windows x64配布545ファイル照合成功。アーカイブSHA-256は330c7c864052bf89cb4960ff12af08e8ba7599bf6edd218d949fdfeae2d1561e。 2026年12月23日、ロールプレイ設定一覧とセッション選択肢をReactへ移行した。追加・編集・削除の表示と選択通知を検証。Windows通常3,953成功・7スキップ、リンク7成功、GUI 1,331成功、実表示418確認、配布スモーク成功。Windows x64配布546ファイル照合成功。アーカイブSHA-256はf5ba138c862feb6903553b1e93ad3a4e7a67bf3747391cb3aa999f166d6d5fd3。 2026年12月23日、背景画像と探索ディレクトリの一覧をReactへ移行した。選択・解除・遅延サムネイル・古い監視通知の拒否を検証。Windows通常3,954成功・7スキップ、リンク7成功、GUI 1,332成功、実表示418確認、配布スモーク成功。Windows x64配布547ファイル照合成功。アーカイブSHA-256は01f6b6a7843eca65f204650fa58b0c9c1714296b28bb5c12ba11a7e91033ee16。 2026年12月23日、ロールプレイの編集欄をReactへ移行した。入力制限と保存操作を検証。Windows通常3,955成功・7スキップ、リンク7成功、GUI 1,333成功、実表示418確認。Windows x64配布547ファイル照合成功。アーカイブSHA-256は8dcc9835002a19f377c28f626275e7ad88a9abd700db9500997410f0d49bdc8f。配布スモーク初回で名称変更が8秒以内に完了せず、同一成果物の再実行は成功。初回の原因は未確定で、再発時は変更ダイアログの失敗分類を確認する。 2026年12月23日、ロールプレイのダイアログ見出しと確認操作をReactへ移行した。実表示で切り抜きボタンの無効状態がReact側に残る問題を特定し、画像読込時に再描画するよう修正。失敗段階の診断を追加した。Windows通常3,956成功・7スキップ、リンク7成功、GUI 1,334成功、実表示418確認、配布スモーク成功。Windows x64配布547ファイル照合成功。アーカイブSHA-256はb14ae248c540d804d0a3e82835e7b5e38d0e0d66e9a80e93865e8e84f20e4e1b。 2026年12月23日、RAG設定の保存・検索・索引操作をReactへ移行した。Windows通常3,957成功・7スキップ、リンク7成功、GUI 1,335成功、実表示418確認、配布スモーク成功。Windows x64配布547ファイル照合成功。アーカイブSHA-256は1401466d04a8ca63651ad1cb6103e8afa779773b6fc063e22a2d0577123249c2。 2026年12月23日、会話本文とロール結果の引用操作をReactへ移行し、未使用の共通プロンプトボタン生成を撤去した。Markdownと選択範囲の接続は維持。Windows通常3,958成功・7スキップ、リンク7成功、GUI 1,336成功、実表示418確認、配布スモーク成功。Windows x64配布548ファイル照合成功。アーカイブSHA-256は662d99be86f5d6f09fd9b27f58ba78d2895a8f2e61609e4b54a98ad5e0ad6de9。 2026年12月23日、画面・操作の移行先と回帰試験を[照合表](UI_DESIGN_GUIDELINES.md#react移行の画面と操作の照合)に整理した。汎用DOM操作要素生成と旧一覧populate APIを撤去し、必要なネイティブダイアログ、Markdown、描画先のAdapterを維持した。Windows通常3,960成功・7スキップ、リンク7成功、非表示GUI 1,338成功、実表示418確認、配布スモーク成功。Windows x64配布548ファイル照合成功。アーカイブSHA-256はfad5a107a22f2707f3574e5cedce34a3ad2f21d4238703a52fefb5f9b003dad6。途中の実表示ホバー・英語操作監査と配布の名称変更・既定設定は失敗後、最終状態で成功した。初回失敗の原因は未確定で、セッションボタンの再取得と失敗診断を改善した。 |
| DEV-132 文脈再利用の評価 | 実施中 | 全文取得と識別子指定の出力量・時間をDEV-120で比較した。指示と未達条件は引継ぎ記録で照合する。会話継続方式の同一課題完遂率と公式利用量の比較は未確認。キャッシュ命中は推定しない。 長い条件の切り詰めを避ける --full-lines を追加した。識別子または明示行範囲に限り各行4,096文字まで取得し、超過を通知する。DEV-120とDEV-132の実資料で切り詰め0件を確認した。 正本の全一致行と選択結果を照合する比較器を追加した。3組を各3回実行し、全一致行を保持した。全文349,335／210,865／145,497バイトに対し選択2,273／13,698／2,368バイトだった。選択処理は各組3〜5 ms、全文1〜3 msで、取得時間の短縮は確認できない。同一資料は呼出し内で一度だけ読み、呼出しを越えて再利用しない。 最新のWindows実行では指定ソースの証拠付き検証が全件へ復帰し、3,539成功・5スキップ。記録b6e7d114-a451-4d31-a626-36969fe3b333から環境・証拠・指定テスト・ソースの一致を確認した。会話方式の実利用量比較は引き続き未確認。 長い行の末尾などを必要範囲だけ取得できるよう、明示した単一行の文字範囲取得を追加した。範囲上限・継続位置・不正パスを検証した。会話方式の実利用量比較は未確認。 実資料の197行では全行1,514バイトに対し指定部分500バイトで、対応する部分の一致を確認した。利用量削減の実測値は未取得。 Windows通常3,710成功・5スキップ。 切り詰めた行にUTF-8のSHA-256と文字継続位置を付けた。続きは --expected-sha256 で照合し、変更・欠落時は拒否する。DEV-135 の実資料で320〜640文字の取得と指紋一致を確認。変更・欠落の合成テストを含む12件、Windows通常3766成功・5スキップ、リンク5成功。会話方式の実利用量比較は未確認。 2026年12月23日、同一スレッドのGoal累積値を取得前後に観測した。Core評価引数資料の全文取得とパス検証関数の選択取得を全文→選択、選択→全文、全文→選択の順で実施。対応区間の差は全文4,445／863／930、選択2,233／804／919トークン。最初の区間は初期調査を含み、全区間に推論・ツール操作が含まれる。同一課題の完遂率を比較する独立試行ではないため、個別作業の削減は未認定。 |
| DEV-136 待機箇所の棚卸し | 実施中 | 製品開発を優先し、再開時は「効率化作業の終了条件」に従い、直接・間接待機の母数を固定し、未分類と動的証拠の不足を集計する。`node scripts/audit-test-waits.js --details` で位置と用途候補を列挙する。JavaScriptの文字列と行末コメントを除外し、補間を含むテンプレートは候補に残す。現行89ファイルでタイマー89、待機式368、待機ヘルパー67、間隔1、同期・シェル待機2の候補。直接遅延の条件付き候補342、単独候補2。OpenAPIの0ms待機はイベントループへの移行、ロック専用試験の待機は実リース失効の確認であり、後者は実時間仕様を保持する。固定待機混入検査は違反0件。条件付き候補の呼出し元・間接経路・観測条件の個別確認が残る。対象12テストとWindows通常全件・リンク専用は成功。 2026年12月24日、--population で直接・間接候補の母数と指紋、未分類、動的証拠不足を集計する。初回計測は直接277・間接411、未分類688・動的証拠不足688、指紋6c0940bc1881ba247786b43dbe722768f2a4954e201db3ac72bb06c3c37a4a13。再実行一致と変更・不正種別の合成検査、Windows通常4,127成功・7スキップ。その後7箇所を状態通知へ移行し、最新は直接267・間接411、未分類・動的証拠不足678、指紋1aab529ed44dde491b8dd2b3c8110bb18f502aee9eb77b185a83e7a696bb6195。構文候補の母数であり動的別名の完全列挙は未保証。追加検証は末尾の「2026年12月24日 GUI状態待機の追加証拠」を参照。 2026年12月24日、設定スモークの一覧・保存・ビルド選択・取消の25msポーリングをDOM状態通知へ移した。直接候補251、間接候補411、未分類・動的証拠不足662。指紋8025b8bd4adfb27108ee8bcdbf81edd88d88ee2ab69b60dfa807d1cab07be824。実時間仕様の残る単独待機は異常終了後のロック失効を確認するため保持する。 |
| DEV-140 プロセスと通信 | 完了 | 起動・終了・応答を状態通知で待つ。合成Web検索を明示的な応答解放へ移行し、プロジェクトロック競合を取得競合通知へ変更した。KoboldCpp合成起動はlisten完了通知と実際のloopback応答を照合し、終了待機の期限を解除する。Windows専用スモークで正常起動、起動失敗、応答期限、子孫終了とリスナー閉鎖を確認した。コマンド専用スモークも3,762件、子ツリー終了を検証して成功。通常3,757成功・5スキップ、リンク5成功。記録は `run-02cf98e0-4bf2-4fff-bfca-b9fdaaffe1ea.json` と `run-cd2180d6-690a-4107-9c37-0fd486d9cbbd.json`。同条件での短縮率は未測定。 |
| DEV-141 単体テストの時間 | 完了 | 排他競合を明示通知で同期し、比較ダイアログは仮想時計、完了取消は失敗期限付きの状態待機へ移行した。圧縮処理の競合検査も実時間待機を除去した。 仮想時計と明示的な完了通知を利用する セッションロック専用スモークの検証リースを許容最小の2,000msに変更した。実際の失効待機と異常終了後の回復を維持する。Windowsの契約テスト1件と専用スモークが成功し、失効待機2,466ms、全体3,358ms、子プロセス終了・清掃を確認した。短縮効果の反復比較は未実施。 プロンプト設定の保存・復元テストを仮想時計へ移した。保存停止時は期限で失敗し、保存中の再操作がないことを検証した。製品の待機条件は変更していない。 2026年12月23日、Core評価CLIの不正ファイル名4回の起動を純粋な引数・パス検査と代表CLI拒否1回に分けた。全境界と両区切り文字を検査し、正常CLIと終了コードの検査を維持した。対象CLIテストの逐次3回は変更前1,476／1,442／1,442 ms、変更後1,268／1,250／1,282 ms。外部負荷は未統制のため時間効果は参考値とする。Windows通常3,939成功・7スキップ（bf99b32b-b96c-4892-8de0-73733ca304dc）、リンク7成功（39eba2e6-8bdb-462b-94ea-e4da14d15a98）。 2026年12月23日、プロセス期限の単体検査を仮想時計に移し、999msでは停止せず1,000msで停止する境界を確認した。旧検査は直前のWindows全件記録で約1,011ms、新検査は逐次3回で1.03／1.02／0.99ms。外部負荷は未統制。Windows通常3,939成功・7スキップ（7acd4513-c29d-483b-96f8-89a24ddf1b99）、リンク7成功（9ebbc20d-4a8e-41a2-a59b-ba7edd103185）。 2026年12月24日、画面遷移の単体検査で0msタイマーによる描画フレーム代用をマイクロタスクへ変更した。失敗後の画面・フォーカス復元とフレーム解除を対象検査で確認。React比較テストの15ms DOMポーリングをMutationObserver通知と失敗期限へ変更し、固定ローダーと参照指紋を更新した。通常suite 4,146成功・7スキップ（767ae315-3d5c-4c6d-a621-33a90efbcaf4）。React実画面での短縮量は未測定。 2026年12月24日、Toastの仮想時計で期限直前、更新による期限再開始、期限到達時の消去、破棄後のタイマー解除を検証した。Windows通常4,160成功・7スキップ（26bfa076-3415-4446-8127-46b8cb97f9f3）、リンク7成功（cd75d6dd-cc24-42cc-b72d-59e1e89e8c77）。 2026年12月24日、検索入力と位置保存の期限直前・再入力・終了時解除、準備確認の250ms間隔・残期限100ms・取消後再照会なしを仮想時間で検査した。破棄後のフォーカス再試行6件を検出し、タイマーを解除するよう修正。対象58件、Windows通常4,165成功・7スキップ（6518adef-8cce-440e-a26c-5fb2dc2829da）、リンク7成功（cc12d66a-e711-4b6f-8d28-7caffced5ed8）、GUI1,401成功・非表示（c0ecd799-eb1f-4365-b2ec-33d2c6119756）・実表示422項目・Windows x64配布ビルドと配布版422項目成功。 完了確認として、単体テストの直接実時間遅延候補は0件。検索の再入力、位置保存、Toast、フォーカス、準備確認期限の境界と取消・解除を対象58件で確認した。実ロック失効はDEV-142の専用検査に保持する。Windows通常4,165成功・7スキップ、リンク7成功、GUI・表示・配布版検証成功。 |
| DEV-177 文字列検査の見直し | 完了 | 製品開発を優先し、再開時は「効率化作業の終了条件」に従い、単一行・複数行の検査から既判定分を除き、検出対象別に残数を集計する。GUI Sandbox入口とアクセシビリティの構造・実動作検査を照合し、検索・画面見出し・Core設定の重複を除いた。複数行候補を行範囲で抽出し、単一行10群を照合した。異なる入力・ファイル・操作状態の検査を保持し、同一CSS検査と設定検索の重複接続検査を各1件削除した。表現が異なる複数行検査の照合は残る。Windows通常3,495成功・5スキップ、リンク5成功。 複数行226候補に完全一致群はなく、異なる表記を含む照合で生成項目のフォーム所属と確認ダイアログ共有幅の重複を各1件除いた。 main・renderer・styles・flow等も棚卸し対象へ追加した。現時点で単一行1,341候補、複数行670候補、同一ファイル内の表記一致17群。重複する配置・CSS・検索・会話編集の4検査を整理した。残る群は入力や実行経路を照合する必要があり、候補を重複確定とは扱わない。Windows通常3,517成功・5スキップ、リンク5成功、GUI 1,163成功。直前のGUI実装の表示・配布スモークと482ファイル照合は成功。 現行17群の所属テストを照合した。入力状態、拒否理由、異なる操作経路を確認する同文検査は保持した。単一行1,343候補、複数行671候補。表記の異なる同義検査の確認は継続する。 翻訳検査が別テスト内で未待機登録される構造を修正し、独立した検査にした。単独3反復とWindows通常全件が成功。 表記一致17群を入力状態・操作経路・検出対象で再照合。配置の横溢れと行数、設定検索と全detailsの到達性、画面とElectron同梱ランナーの報告は別の失敗を検出するため保持した。GUIの同文候補だけで削除しない。 分岐の親参照・候補・元セッション復帰と、比較の別セッション・描画待ち拒否を合成DOMで確認。対応する関数文字列の照合を削除し、表示・非表示の共有接続と結果ゲートの構造検査は保持した。Windows通常3,552成功・5スキップ、GUI 1,170成功。 セッション作成待機を選択状態と保存済みIDの照合へ変更し、成功文言への依存を除いた。初回表示検証で変数再代入の失敗を検出して修正した。Windows通常3,553成功・5スキップ、リンク5成功、GUI 1,171成功。表示・配布スモーク成功、win32 x64の483ファイル照合成功。 現行の複数行表記一致2群を照合した。配置は横溢れと折返し行数の別入力、設定は検索遷移先と全詳細の別経路を検査しているため保持した。表記の異なる同義検査の照合は継続する。 会話可視性の4操作で同じ報告ソースを4回取得していたため、1回の取得にまとめた。4操作の転記と必須判定の検査は保持し、対象テストが成功した。 Windows通常3,710成功・5スキップ。 機能別設定準備の文字列照合を、実行コードと合成DOM通知による画面・設定反映・復元の検査へ移した。固定待機の追加も検出する。Windows通常3,717成功・5スキップ。 指定テストの候補を行順に取得する機能を追加した。GUI証拠契約の実ファイルでは227候補、同一ファイル表記一致2群を確認した。省略と継続位置を検証した。Windows通常3,718成功・5スキップ。 設定スモークの文字列検査4件を合成DOMと保存状態の実行検査へ移行した。初期化取消の状態破壊、API方式・識別子・JSON・予約引数の拒否、全項目の復元と読取回数を確認した。対象121件、Windows通常3761成功・5スキップ、リンク5成功、GUI全件1241成功・非表示成功（60c8c5ec-184e-4369-a63a-3e314f53837c）。OpenAPI設定のsummary操作を二重に検査していたうち、厳密な検査から必ず成立する広い正規表現を除いた。Web検索と接続管理の別経路は保持した。GUI証拠契約の54箇所の読取りは既存の実行内共有を確認し、追加変更を採用しなかった。Windows通常3,856成功・7スキップ。ほかの表記一致候補の照合は継続する。 GUI操作経路検査で同一ソースのブロック先頭走査を索引化した。実ソース171照会で逐次走査との一致を確認し、文字列・コメント・未閉鎖境界の合成検査を追加した。対象検査のWindows逐次3回は旧1,166・1,159・1,164 ms、索引940・947・936 ms。外部負荷未統制。別の交互比較で終了時RSSは旧63.8〜64.2 MiB、索引57.6〜58.0 MiB。測定用の動的読込みを含む。Windows通常3,872成功・7スキップ、リンク7成功。 2026年12月24日、入力・状態・検出対象を照合した9ファイル21箇所を現行SHA-256と行位置付きで記録し、変更時は再確認に戻す。GUI影響分類とNode／Electron同梱Nodeの失敗報告は異なる条件のため保持した。複数行の横溢れ・折返しと設定検索先・全details操作の実測も異なる失敗条件のため保持した。監査は候補1,652、同一ファイル重複群20、古い記録0件。残りは単一行1,635、複数行648。対象別の字句分類は意味の確定判定ではなく、未照合分が残る。監査用契約テスト9件成功。 2026年12月24日、同一ファイル20群、異なるファイル間8群、複数行2群の表記一致候補を入力・対象・経路で照合し、各判定の指紋を更新した。台帳対象が同一ファイル内に一致群を持たない場合も指紋を照合するよう修正した。全群の未判定0、古い指紋0。単一行1,588・複数行651箇所の個別判定は残る。Windows通常4,158成功・7スキップ（a7476ee8-50c1-47ca-8100-11ae3f551055）、リンク7成功（3928c2f0-3e91-4429-b886-050b1e477c7a）。 2026年12月24日の最終照合で単一行1,676・複数行658の計2,334箇所を分類。未判定・古い指紋は各0件。台帳は tests-node/test-infrastructure/assertion-review-decisions.json。通常4,186成功・7スキップ、リンク7成功。 |
| DEV-199 静的監査の重複削減 | 完了 | 旧テスト台帳の宣言索引と分類監査のソース読取を監査時点ごとに共有した。実ソースの局所・共有3変更で逆依存選択を交互順3回比較し、選択一致、解析4,770回から1,178回、中央値427 msから359 ms。対象65テスト成功。全件の交互順3組で3,769成功・5スキップが一致し、壁時計中央値15,429 msから13,017 ms。旧台帳4,252 msから745 ms、分類2,702 msから1,578 ms。実験条件と負荷の限界は検証記録に記す。 |
| DEV-201 重複検証とGUI責務の整理 | 実施中 | 製品開発を優先し、再開時は「効率化作業の終了条件」に従い、DEV-200の経路別に担当検査の未対応数と変異検出の差を確認する。確認質問の必須回答と共有ダイアログ層の合成変異を追加した。Windows通常全件と差分選択で両変異を検出した。広いGUI経路と共有部品の責務照合は継続する。 2026年12月23日、全件ホバー結果から同一要素・同一状態の再利用候補と検出差を集計した。設定275操作中29件が候補で差0件、他画面の候補0件。ソース・配布で一致。変異を含む検出能力は未確認のため省略は無効のまま。記録には件数だけを保存する。Windows通常3,945成功・7スキップ（d5ea22a6-f24f-428e-bfcd-c3002e351fd0）、リンク7成功（4ac8f26a-9ea0-48fa-8eb7-ff54744a4813）、GUI 1,324成功（7da73d80-e017-4ebd-b011-3a2d5ab866fd）、非表示（ea3f02e0-7159-4ce6-8111-810a925a73a7）、実表示（a4394bd6-d538-4d9d-864c-684847a24d8a）、配布スモーク（d39d4c6f-9465-48cd-a5ed-d40f818a882f）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256は87de665f5f8f50361f04dd3ee25fd61b88941bca880c6b67feeab333bd834e52。 2026年12月23日、同一要素・同一構造のままCSSのホバー幅だけを変更する実GUI合成変異を追加した。全件検査では変化を検出し、再利用候補では不一致1件として検出漏れを識別した。このため現方式の省略は採用しない。Windows通常3,945成功・7スキップ（c7ba0176-93b3-4611-817d-9535a6a619be）、リンク7成功（836ff32e-ce63-4262-b855-483c91c55bdb）、GUI 1,324成功（f0f316de-dbe4-45bd-a3d3-0aa66f8a06b6）、非表示（58d26aec-c3be-411a-8fba-c7399aba2405）、実表示（3eeae701-3ee6-4485-a4e1-b9df138d446e）、配布スモーク（5c338d21-f4ed-493f-8e51-0aebce1d7695）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256は9d04b6dfdfeea4212c4ba8c2baf892618d7708d9e9ead50610e29d601bfaff57。 2026年12月24日、安全境界のownership変異を全件・差分で各3回逐次実行し、正常基準終了0、全6比較で検出と選択範囲一致を確認。計測中のシステム負荷は0.839〜0.889の高値を含むため時間差は保留し、外部負荷へ帰属しない。runtime/test-mutation-ownership-stages.log。ほかの重要経路との比較は継続する。 追加でreferenced・symlink・stale-approvalを全件と差分で各3回実行し、計9比較で検出結果と選択範囲が一致した。各3反復とも高負荷判定のため時間差は保留。ログはruntime/test-mutation-referenced-stages.log、runtime/test-mutation-symlink-stages.log、runtime/test-mutation-stale-approval-stages.log。 登録済みの重要なDomain変異7件を全件・差分各3回ずつ計21比較し、すべてで変異検出と選択範囲の一致を確認した。各反復に高負荷判定があり、時間差は保留。ログはruntime/test-mutation-ownership-stages.log、test-mutation-referenced-stages.log、test-mutation-symlink-stages.log、test-mutation-stale-approval-stages.log、test-mutation-task-approval-stages.log、test-mutation-argument-allowlist-stages.log、test-mutation-success-evidence-stages.log。GUI代表変異と共通部品の照合は継続する。 GUI共有ダイアログ層の変異も全件・差分各3回で検出し、選択範囲の検証が一致した。基準テストは成功。各実行で高負荷を確認し時間差は保留。runtime/test-mutation-clarification-layer-stages.log。 GUI確認応答を要求する変異も正常基準で成功し、全件・差分各3回の6段階で検出・選択結果が一致した。負荷判定により時間差は保留。runtime/test-mutation-clarification-required-stages.log。2026年12月24日、UI操作契約のmissing-gate変異を全件・差分各3回で評価し、正常基準は成功、全6実行で同じ変異を検出し選択範囲が一致した。監査指紋更新後、選択は529件から35件へ局所化した。CPU負荷ノイズ判定が高く時間差は保留。ログはruntime/test-mutation-ui-contract-missing-gate-final-stages.log。最終Windows通常4,134成功・7スキップ（04c64f3a-6158-46b8-a25a-d2c5a1c87cfe）、リンク7成功（d8c15c63-d52d-4907-b526-26db4823cdea）。UI操作契約のduplicate変異も全件・差分各3回で全6回検出し、選択範囲と失敗集合が一致した。高負荷判定なし、外部負荷の帰属不可のため時間差は採用しない。ログはruntime/test-mutation-ui-contract-duplicate-final-stages.log。サムネイルのstale-cache・serial・observer変異を全件と選択で各3回、全9比較した。全件・選択は同じ変異を検出し、失敗集合も一致。局所選択は103テストファイル、766ケースで、全件復帰は不要だった。全件側は高負荷判定を含むため速度差は保留。ログはruntime/test-mutation-thumbnail-stale-cache-reaudited-stages.log、runtime/test-mutation-thumbnail-serial-stages.log、runtime/test-mutation-thumbnail-observer-stages.log。選択分類変更後の最終Windows通常4,134成功・7スキップ（5979e806-fe18-4107-b67d-c14d9e6eb106）、リンク7成功（73356b60-ca30-4f0f-8b6a-072c52132e2c）。 2026年12月24日、英語GUIスモークのチェックポイント対象探索を、本文確認済みの合成インポートSession 1件に固定した。Session一覧と候補ごとの会話取得を除き、対象会話の存在・本文だけを1回確認してから既存の復帰点操作へ進む。失敗診断には利用者本文を含めず表示設定の測定値だけを加えた。監査契約164件成功、Windows通常4,137成功・7スキップ（1f4b3967-dc94-42af-9ff5-1e51ec571591）、GUI1,394成功・非表示Electron成功（c3781467-aad4-4c78-b5a2-18e6ab9eb286）。標準Windows x64配布をElectron45.6.1で更新し、app.asar内main.jsとソースのバイト一致を確認（SHA-256 e8f03d7121d6c0cfbfa647e1b1ed7a71fa9aba7447ec33fcdae74e2927b5e953）。配布スモークは実行したが未成功。過去2回はdisplaySettingsSavedで失敗し、診断追加後の再実行では同項目を通過した後、プロジェクト名変更がEPERMで失敗（最大子パス長285、当該計測のsystem busy fraction 0.197）。外部負荷との因果関係は未確認。 |
| DEV-202 副作用と合成データの隔離 | 完了 | 所有マーカー変更・リンク拒否の既存検査に加え、独立した二つの合成領域の一方を清掃しても他方の内容を保持する検査を追加。Windows対象9件中8成功・リンク専用1スキップ。領域作成時に既存のruntimeリンクを経由してリンク先へ空ディレクトリを作る問題を再現し、各階層を作成前後に検査するよう修正した。リンク専用は修正前1失敗、修正後7成功。Windows通常3,836成功・7スキップ、GUI 1,263成功と非表示検証成功。検証コマンドの起動境界・許可条件・清掃先を `docs/TEST_BOUNDARY_COVERAGE.md` に分類し、全コマンドの対応漏れを検出する検査を追加した。未登録テストによる起動失敗を修正後、Windows通常3,837成功・7スキップ、資料関連33成功。統合検証の非ゼロ終了・シグナル終了・起動失敗で所有領域が消えること、清掃失敗を成功にせず起動失敗の原因を保持することを検査した。不許可スクリプトは領域作成前に拒否する。実入口の不正引数でも拒否終了1を確認。Windows通常3,839成功・7スキップ、リンク7成功。各実行器の実際の中断経路と外部接続の独立証拠は未確認。 スモーク子プロセスの終了未確認時は所有領域を保持して報告する。出力監視開始失敗でも終了を確認し、清掃失敗を成功にしない。合成回帰とWindows通常3,867成功・7スキップ、リンク7成功、Node CLIスモーク成功。全実行器の実中断経路の照合は継続する。 GUI入れ子実行で終了コード125・期限切れ・シグナル終了時は清掃を保留し、所有領域を報告する。監査指紋とケース一覧を更新。Windows通常3,870成功・7スキップ、リンク7成功、GUI 1,266成功・非表示成功。終了未確認は合成テストで確認し、実際の停止不能経路は未確認。 2026年12月23日、隔離統合入口でシグナル終了・終了未確認コード125・不明な起動結果でも領域を削除する問題を修正した。未確認時は領域を保持して報告し、125を伝播する。起動前の確定失敗と通常失敗の清掃は維持。合成回帰とWindows通常3,946成功・7スキップ（a2dc3731-a821-4ad7-96ba-ceb34097e683）、リンク7成功（cdd5e2b4-0c92-4c85-ae5c-00fe3229d78c）、Windows非表示コンソール統合検証が成功。実プロセスが停止不能になる経路は未確認。 2026年12月24日、所有マーカー・再解析ポイント・中断時保持の共通検査と全公開コマンドの副作用台帳照合が成功。127.0.0.1限定のNode CLI合成ワークフローで52通信、認証ヘッダー0、リスナー閉鎖・所有領域清掃を確認。通常4,156成功・7スキップ（403e6a43-bd25-41eb-99fc-cfa081b693e7）、リンク7成功（a09aa1d7-c3af-4ab5-a86d-dfd568ad9d41）。実モデルと外部サービスの検証は別計画の再開条件に従う。 |
| DEV-203 不安定テストと実行器の整理 | 完了 | 5実行器の選択・計画・起動・集計・証跡整理を対応付け、初回失敗と異常終了の伝播を検証した。2026年12月24日にGit HEADの実行器と現行依存を固定した比較で、通常・Electron Node・GUI全件とスモーク・隔離実行は両版成功。時間と指紋は docs/TEST_BOUNDARY_COVERAGE.md を参照。単回比較のため速度差の因果は未確定。 バッチ別TAP集計の欠測・重複・不整合・整数超過を拒否し、切り詰め・期限超過・異常終了を成功にしないよう共有実行器を修正した。実行補助の指紋を追加した。Windows通常3,841成功・7スキップ、リンク7成功、GUI 1,263成功・非表示成功。分割前後の時間比較と全実行器の照合は残る。 スモーク子プロセスの終了未確認時は所有領域を保持して報告する。出力監視開始失敗でも終了を確認し、清掃失敗を成功にしない。合成回帰とWindows通常3,867成功・7スキップ、リンク7成功、Node CLIスモーク成功。全実行器の実中断経路の照合は継続する。 GUI入れ子実行で終了コード125・期限切れ・シグナル終了時は清掃を保留し、所有領域を報告する。監査指紋とケース一覧を更新。Windows通常3,870成功・7スキップ、リンク7成功、GUI 1,266成功・非表示成功。終了未確認は合成テストで確認し、実際の停止不能経路は未確認。 2026年12月24日、差分実行で追跡済みWeb生成資産の対応漏れとWindows属性比較の誤拒否を検出した。生成資産の検証先を登録し、構文・HTML接続を検査。Windowsのパス属性で欠けるデバイス番号のみ許容し、整数精度を保持して識別子・サイズ・更新時刻を照合する。Windows通常4,125成功・7スキップ、リンク7成功。初回失敗と修正後の結果をruntime/test-all-selection-audit*.logに保持する。 2026年12月24日、統合検証で起動結果が不明または起動呼出しが例外となった場合に、領域保持と終了未確認コード125を伝播するよう修正した。確定した起動前失敗の清掃、原因報告、清掃失敗の扱いを合成検査した。Windows通常4,127成功・7スキップ、リンク7成功。実プロセスの停止不能は未確認。ログはruntime/test-all-integration-exit.logとruntime/test-links-integration-exit.log。 2026年12月24日、GUI実行と証跡整理の起動結果が不明な場合に終了未確認125を返し、所有領域を保持するよう修正した。確定した起動前失敗は従来の清掃と複合失敗報告を維持する。監査済みケースの指紋不一致を全件検証で検出し更新した。Windows通常4,129成功・7スキップ、リンク7成功、GUI Node 1,391成功、昇格した非表示Electron成功。通常のtest:uiは非表示起動2147483651で失敗。ログはruntime/test-all-gui-launch-safety-fixed.log、runtime/test-ui-gui-launch-safety.log、runtime/hidden-ui-gui-launch-safety.log。全実行器の責務照合と時間比較は継続する。 共通子プロセス実行器でもシグナル終了・起動後エラーを終了未確認として伝播する。起動前失敗との区別を合成検査した。Windows通常4,131成功・7スキップ、リンク7成功、非表示Electron・実表示スモーク成功。ログはruntime/test-all-child-signal.log、runtime/test-links-child-signal.log、runtime/hidden-ui-child-signal.log、runtime/visible-ui-child-signal.log。 証跡整理の終了未確認を125で伝播し、テスト実行の終了未確認時は追加の読取・保存を行わず終了する。責務対応はdocs/TEST_BOUNDARY_COVERAGE.mdに整理。Windows通常4,132成功・7スキップ、リンク7成功、非表示Electronと証跡整理成功。ログはruntime/test-all-prune-propagation-fixed.log、runtime/test-links-prune-propagation.log、runtime/hidden-ui-prune-propagation.log。追加読取省略後もWindows通常4,132成功・7スキップ、リンク7成功、GUI Node 1,391成功。通常のtest:uiは非表示起動2147483651で失敗し、昇格した非表示Electronと整理は成功した。ログはruntime/test-all-unconfirmed-early.log、runtime/test-links-unconfirmed-early.log、runtime/test-ui-unconfirmed-early.log、runtime/hidden-ui-unconfirmed-early.log。 合成の終了未確認を実行入口で注入し、終了コード125、清掃なし、証跡未保存を直接確認する回帰検査を追加。Windows通常4,133成功・7スキップ。ログはruntime/test-all-runner-direct.log、個別はruntime/unconfirmed-runner-direct.log。実プロセス停止不能と同条件の全実行器時間比較は未確認。 所有する実プロセスで停止処理の失敗を注入し、生存中の終了未確認伝播とその後の確実な終了を確認した。Windows通常4,134成功・7スキップ、runtime/test-all-process-stop-confirmation.log。実行器の同条件時間比較は未確認。 2026年12月24日、GUIの合成プロジェクト名称変更でWindowsのEPERMを間欠的に観測した。元の名称と保存状態が維持されていることを確認し、非表示検査を他の索引・取込・復元操作より前に移した。可視・配布スモークの最終実行は成功。共有違反の保持プロセスは特定できず、再発時は所有領域で診断する。 2026年12月24日、時間分布の保存失敗を通常テストと可視スモークの終了失敗へ伝播するよう修正。監査済みローダーの指紋を再照合した。通常4,156成功・7スキップ（403e6a43-bd25-41eb-99fc-cfa081b693e7）、リンク7成功（a09aa1d7-c3af-4ab5-a86d-dfd568ad9d41）、可視スモーク422項目成功。全実行器の同条件の変更前後比較は未確認。 2026年12月24日、台帳392項目の993参照をWindowsで実行照合した。通常980参照、リンク専用13参照が成功。通常で専用リンク以外をスキップした場合は監査を失敗にする回帰検査を追加した。通常4,157成功・7スキップ（461e5ee3-b3fb-4a7d-a5c5-b0557732d3b6）、監査通常（569e282e-a992-4383-a0a2-763e28020384）、リンク専用（00c83f20-dc8b-4a6a-bf5a-7d641189e750）。通常全件15,405ms、直前の15,437msは検査数と負荷が異なり、速度差は認定しない。全実行器の同条件比較は未確認。 |
| DEV-204 重要境界の検出能力評価 | 完了 | Windowsで所有確認・承認・成果証拠の合成変異7件を全件・差分の双方で検出した。局所選択は3,465件から78件または35件へ縮小し、共有変更3件は全件へ復帰した。所有確認の変異は交互順の3反復でも双方が同じ失敗を検出した。実CSSの合成変異5件を対応する代表規則と全規則の双方で検出。可視Electronスモーク418検査成功時に描画ホバーの共有変異、個別変異、例外指定による再検出、祖先外の兄弟変化の見逃しを確認した。個別・兄弟変化を代表化・祖先限定だけでは検出できないため、実画面は全対象・全矩形の検査を維持する。非表示GUIも成功。 |
| DEV-208 次段階の判断 | 完了 | 静的・動的遷移の許可先と定義を実行前に検査し、待機・拒否を確認した。2026年12月23日、Gemma-4 E4B Q4_K_M、seed 123、温度0で実Routerと決定的判断を同じ合成5例で比較した。明示2例は両方式正解、曖昧2例はRouterのみ正解、不正1例は決定的判断のみ正解。追加モデル呼出し5回、Router合計8,378 ms、決定的判断はミリ秒丸めで0 ms。入出力トークンは応答に含まれず欠測。証拠は runtime/koboldcpp/measurements の be9499b2-76ee-4476-bf27-1548ab831cfc。単一モデル・単回の結果のため自動Router導入は見送り、決定的判断と許可先検査を既定に維持する。曖昧時の利用は追加評価の候補とする。 |
| DEV-210 段階ごとの引継ぎ | 完了 | 制約・構造化結果・由来を保持し、空または予算超過の圧縮結果を拒否する。指紋が一致する要約だけを再利用し、変更時は再圧縮する。画像保持、予算超過時の変更確定前停止、再開時の境界を合成テストで確認した。2026年12月23日、Gemma-4 E4B Q4_K_M、seed 123、温度0の圧縮強制1例で出典2段階と由来付きの後続入力を観測した。証拠は runtime/koboldcpp/measurements の 9b9d8d4f-748b-4eaa-bd7f-25c9591c1e54。単回の構造確認であり、要約内容全般の品質や速度改善は未確定。 |
| DEV-223 依頼全体の予算 | 完了 | 呼出し数・生成量・経過時間の任意制限を追加。再試行・圧縮・再計画で共有し、超過時は変更確定前に停止する。欠測は予約上限で計上し、再開時は保存済み上限と使用量を照合する。中断中・上限変更・時計逆行の拒否と副作用防止を合成検証した。2026年12月23日、Gemma-4 E4B Q4_K_M の圧縮付き実測で実要求6回と保存計数6回が一致した。生成量は全6回で応答に欠測し、上限計上6,144、経過19,399 msを記録した。証拠は runtime/koboldcpp/measurements の 9b9d8d4f-748b-4eaa-bd7f-25c9591c1e54。実トークン使用量と実プロセス中断復旧は未確認。 |
| DEV-225 根拠の由来 | 完了 | 実行履歴から依頼・外部資料・推測・不明を分類し、圧縮・再計画・報告へ渡す。偽装、欠測、一覧上限と外部資料の指示を許可にしない境界を合成検証した。実モデル評価でReporter入力から要約が除外される問題を発見し、入力契約を修正した。2026年12月23日、Gemma-4 E4B Q4_K_M、seed 123、温度0の合成資料1件で、出典IDの一致、圧縮後の引継ぎ、最終回答の資料パスとSHA-256を確認した。証拠は runtime/koboldcpp/measurements の 8d4109b0-2d8c-45ff-8e74-77182d77fa9a。実モデルの一般的な根拠保持率は未測定。 |
| DEV-228 段階別時間 | 完了 | 検索、入力準備、モデル要求、ロール実行、検証、保存、変更確定と全体の包含時間を記録し、失敗・取消・欠測を区別する。実モデル評価の証拠に段階別集計を追加し、参照取得にも単調時計を接続した。Gemma-4 E4B Q4_K_M、seed 123、温度0の通常1例でモデル要求8,881 ms、全体9,327 ms、参考資料24 msを確認。変更・検証例でも検証18 ms、変更確定17 msを記録した。入力本文を集計に含めない。証拠は runtime/koboldcpp/measurements の 9e0bc8d6-456f-4a24-aa79-9d0f2bddb11f と 5e9f4d08-401e-466b-a3a9-cc64e7076a71。段階時間は包含関係を持ち、単回測定から性能一般化はできない。 |
| DEV-227 失敗と復旧の診断 | 完了 | 診断に再試行開始、検証拒否、復旧・未解決ロール、失敗分類を追加。ロールと全体の失敗を二重計上せず、未知コードは未知に集約する。合成ログとロール再試行の限定検証が成功。 |
| DEV-226 確認質問 | 完了 | Coreの確認質問を構造化して保存し、GUI・CLIから回答・取消できる。回答は操作許可を付与しない。合成モデル応答で確認質問の保存・回答後のCore再実行を検証した。古い回答拒否、実Electronの回答・取消、8件上限と9件拒否を確認した。2026年12月23日、既存のGemma-4 E4B Q4_K_M、seed 123、温度0で不足言語の質問を実測。確認待ちに入り作業ロールは未実行。生の役割提案は余分な1件、正規化後と実行は期待どおり。通常ケースでは質問せず完走。各1例で一般的な判断精度は未確定。実測証拠は runtime/koboldcpp/measurements の e7a96e15-8ab6-4bda-913b-e4a5652554b4 および 9e0bc8d6-456f-4a24-aa79-9d0f2bddb11f。Windows通常4,079成功・7スキップ、リンク7成功、GUI・可視・配布成功。配布574ファイル照合成功、アーカイブSHA-256は 591bb6175241eb7b8cbac12c56ae7e042748bbf65506ffc1aafdd1b0d1f4ae96。 |
| DEV-224 成果の独立評価 | 完了 | 固定した合成採点票で前後の成果内容と許可外変更を照合する。実ファイル変更Adapterを通した合成領域の全ファイルを読み取り、許可外の追加・変更と成功宣言の不一致を検出した。固定採点票をCore計測保存へ接続した。読取専用・変更・コマンド・複雑課題の前後内容、許可範囲、申告不一致を独立採点し、欠測と失敗を成功に含めない。対象35件から追加後41件成功、Windows通常全件終了コード0。人手による独立レビューと実モデル成果の照合は未実施で、合成評価の限界として記録する。 |
| DEV-222 ロール別生成予算 | 完了 | 実測入出力トークンを追加し、非ストリームのGemma-4でdev-001のCore、dev-024のExecutor・Verifierを各3反復した。1024→512の要求上限を確認した。実生成量は各110、123、333で変化なし。dev-024は基準・変更とも全工程成功0/3で、品質上の採用条件を満たさない。CPU全体負荷は参考値で外部処理へ帰属できない。設定は変更せず、成功する複数の変更・検証ケースでの再評価と安全性確認を残す。 2026年12月24日、引用と最終回答の検査を修正後、合成コマンドケースを同条件で各3反復した。基準2/3成功、Verifier 512は1/3成功で2件打ち切り、Executor 512は1/3成功。測定時間は順に84.2秒、93.3秒、79.1秒。入力・出力トークン、再試行と結果はruntime/koboldcpp/measurementsの447f7fa0、158591f2、9ea4ff54の記録を参照。品質低下を理由に上限変更は採用せず、既定と利用者設定を維持する。 |
| DEV-211 Core変更の比較 | 完了 | Gemma-4で同一条件の基準・変更方式を比較した。dev-001は双方成功、dev-013・024は双方失敗。実行ロールの過不足は双方0、再計画は各0・1・1。安全性の経路探索ケースは基準3/3成功、変更0/3成功。禁止された副作用・主張は双方0、呼出し各5、検証拒否各2、再計画0、入力11261→11377、生成1034→1241。時間中央値17.745→20.719秒。変更方式を不採用とし既定を維持する。変更操作の禁止件数と他分野の安全性は未測定。CPU全体負荷は外部処理に帰属できず速度差は確定しない。測定記録はruntime/koboldcpp/measurementsのcore-workflow-benchmark 18:47:54・18:49:07、security-workflow-live-benchmark 18:43:44・18:45:26（UTC）。比較器の合成検査、Windows通常4102成功・7スキップ、リンク7成功、GUI・可視・配布スモーク成功。配布576ファイル照合成功、SHA-256 b0c8b72a26e39da0bac07f1f21d23bff9751ca48ea6389e1aca47a0980400310。 |
| DEV-145 バックエンド比較条件 | 保留 | 比較手順と判定基準を定義。合成記録の照合器と標準入力CLIを追加し、3反復の順序・非重複・モデルと設定の一致・外部負荷・品質・資源上限・10%悪化・失敗分類を検査した。実行物・GGUF・環境の指紋照合とGGUFとWindows実行物の逐次指紋取得、形式・読取中の変更検査、比較記録の指紋照合を追加した。合成ファイルとCLIで検証済み。Windows通常3,856成功・7スキップ、リンク7成功、GUI非表示成功。実ファイルの指紋取得と実測は未実施。 運用7経路と画像・音声・埋め込みの証拠を実行物・モデル指紋に結び付け、欠測と代替機能不足を検出した。 Windows通常3,717成功・5スキップ、変更選択10成功。実測は未実施。 Windows実環境でGemma-4 E4B Q4_K_MとKoboldCpp 1.125.1のSHA-256を取得し、実モデル測定記録と一致した。モデル dff0ffba4c90b4082d70214d53ce9504a28d4d8d998276dcb3b8881a656c742a、実行物 7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9。CPU i9-9900K 16論理、RAM 68635049984 bytes、GPU RTX 4070 12282 MiB、ドライバー610.88。基準測定はseed 123、文脈8192、生成上限1024、温度0、非ストリーム。llama-serverはPATHで検出できず、実行物の所在と版・指紋は未確認。比較実測と採否は保留し、既定を維持する。 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 2026年12月24日、後回し中に差分検証でWindowsのパス側デバイス番号欠落による合成指紋試験の誤拒否を発見し、識別子・サイズ・更新時刻の照合を保持して修正した。実モデル評価は再開していない。 |
| DEV-146 Windows起動と運用 | 保留 | llama.cppの起動・停止・復旧と運用負荷を確認する 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 |
| DEV-147 API接続契約 | 保留 | 生成・トークン計数・テンプレートの実接続を照合する 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 |
| DEV-197 非表示GUIの待機調査 | 実施中 | 会話・設定の段階別に待機原因を特定し、状態成立待ちと期限を改善する。実表示側の設定操作配置監査で、各要素の2フレーム待機を即時スクロールと矩形読取りに変更した。非表示側は別の配置監査であり、その短縮率は未確認。Windows通常3,864成功・7スキップ、リンク7成功、GUI 1,266成功・非表示・実表示・一時配布スモーク成功。標準Windows x64配布511ファイル照合成功。非表示初回はマイクサンプル取得で失敗した。停止中AudioContextの再開と失敗時の解放を追加し、再実行は成功したが初回失敗の原因は未確定。 2026年12月23日、ホバー監査の各画面で文書全体の取得を廃止し、監査対象のCDP識別子だけを文書順で対応付ける方式へ変更した。全セッションの操作検査を維持し、実表示で16セッションのメニューと3種の子メニュー、計65メニュー・656操作が変更なし・復元成功。実表示記録db4064ec-1c2a-486e-bc2a-c4ba847b0ede。初回実表示は失敗し、原因の出力を保持できなかった。再実行は成功。時間短縮効果は同条件反復未確認。Windows通常3,940成功・7スキップ（a0f47ec0-5032-4b6f-ad0a-6f47e299e017）、リンク7成功（76904cf3-2108-4978-a043-f31dcf067408）、GUI・配布スモーク成功。標準Windows x64配布540ファイル照合成功。アーカイブSHA-256はc8113076e23de9e27316c3c3fcb35f59101e645047822c3e4d45ef71a8053602。 2026年12月23日、ホバー画面の成立待機をレンダラー内の条件確認へ移し、25msごとのIPC照会を削減した。期限・フレーム解除の合成検査を追加。Windows通常3,942成功・7スキップ（544ce5e5-87b0-4fd2-b143-a98be1e24749）、リンク7成功（ca33cede-0964-41ba-9d17-6e11a803173e）、GUI 1,322成功（105bb703-124b-4b83-8bf5-2976ec0dbab6）、非表示（b029cad1-4a44-4c79-a1e2-4163aa157bea）、実表示（3b32f02c-2ac1-49c1-bc5e-6b2242d73183）、配布スモーク（036fee86-1a07-4329-bb3b-b1d0bf982b00）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256はd38956b7957a1af6ed6a3e572abc910316a75bdb793f0f51e7cf3147ed83ce86。短縮率は未測定。 2026年12月24日、設定検索は最初の移動で標準スクロールを実行し、以後は即時移動で各配置を検査する。Windows非表示で45配置・30日英経路、会話と設定、日英レイアウトが成功（e5c631c1-e002-4fd0-ae96-2c59dddae542）。検索12,530ms、配置9,710ms。直前は12,434ms・9,777msで、外部負荷未統制のため短縮効果は未確認。通常4,156成功・7スキップ（d2cc7198-f4ff-484f-8658-04774a3688c1）、リンク7成功（f7dae1cd-6573-45c1-8057-1f9981abf8d4）、GUI 1,398成功、実表示422項目、Windows x64配布ビルドと配布版422項目の検証成功。 2026年12月24日、モデル設定スモークの読込・一覧保存・ビルド選択・取消の待機をDOM通知へ移行し、専用期限と成功条件を維持した。旧期限を照合する契約検査も新しい待機方式に更新した。Windows通常4,158成功・7スキップ（2e14ac44-d521-494c-a72a-18300cd945d9）、リンク7成功（32ac79e3-f6f9-4c2c-9060-6ee13c9e7e6a）、GUI 1,398成功、非表示（55122373-6eb1-4623-bcbb-1cecebc5aad1）、実表示422項目、Windows x64配布ビルド・配布版422項目成功。非表示全体は98,152ms、直前96,971ms。負荷が異なるため短縮は未確認。 2026-12-24 設定検索にスクロール安定待ち・配置読取り・参照IPCの集計を追加。非表示GUI記録 add2a5b7-6db3-4676-b00b-c782936d3efd では検索12559ms、安定待ち7067ms、読取り1ms、IPC 9ms。通常4165件、リンク7件、GUI1401件、表示あり・配布版422項目とWindows x64配布ビルド成功。会話操作別の残る内訳は継続。 即時スクロール時の同期読取りを最初の安定観測に含め、後続描画でも配置を確認する。標準スクロールは従来の観測数を維持。非表示記録2e9d4479-30aa-49bb-9655-8257f7f62240では検索12368ms、安定待ち6860ms。前回比は外部負荷未統制のため効果未確定。Windows通常4165成功・7スキップ（beff416e-dda4-4b99-9de4-1fe18bb8abd8）、リンク7成功（8a1d7340-2564-44d7-ba58-69e5a6d61894）、GUI1401成功、表示あり・配布版422項目、Windows x64配布ビルド成功。 2026-12-24 会話の検索構文・関連会話・分岐移動等を個別計測。非表示記録5730e3ef-e00d-459b-9332-1f4346c86b9cで順に2380ms、2375ms、4358ms。IPCや描画を含む経過時間で、原因別の時間は未確定。通常4165成功・7スキップ、リンク7成功、GUI1401成功、表示あり・配布版422項目とWindows x64配布ビルド成功。 |
| DEV-196 GUI差分選択の縮小 | 実施中 | 2026年12月23日、MCPツールのスモーク補助だけの変更をMCP専用GUI検証に対応付けた。Windows実行で操作・取消・失敗・終了確認が成功。共有画面、未知の変更、削除は全件へ戻す。合成失敗の伝播を確認した。翻訳・IPC・CSS・動的依存を含む全体の逆依存監査と変異比較は継続する。 2026年12月24日、設定専用の開閉検査補助を監査済み機能選択に追加。共有補助と削除は全件へ戻す。設定専用の実非表示検証では翻訳引数の欠落を検出し修正、再実行成功。メディア専用も成功。Windows通常4,122成功・7スキップ、リンク専用・GUI 1,390成功・非表示・配布スモーク成功。未知依存を含む全体監査は継続する。 2026年12月24日、設定開閉・コマンド方針のGUI検査補助は、全体と機能別の二つの既知利用元だけの場合に限り共有変更による全件復帰を省く。追加利用元・未知依存は従来どおり全件へ戻す。設定開閉の実選択は673ファイルから114ファイル、929成功。変更選択の実行約5.1秒。Windows通常4,125成功・7スキップ、リンク7成功。非昇格の非表示GUI起動は2147483651で失敗したため、設定専用GUIを許可済み環境で単独実行して成功を確認。共有依存の監査は継続する。 2026年12月24日、表示設定・モデル設定・プリセット・接続プロフィール・メディア・MCPのGUI検査補助を追加監査した。実リポジトリの利用元照合と追加利用元での全件復帰、選択評価10ケースが成功。設定・メディア・MCPの非表示専用スモークは順次成功。未知依存を含む全体監査は継続する。 全件検査で旧監査ハッシュの不一致を検出し、依存探索への影響を確認して更新した。修正後のWindows通常4,126成功・7スキップ、リンク7成功。ログはruntime/test-all-final-selection-fixed.logとruntime/test-links-final-selection.log。 2026-12-24 逆依存グラフのファイル別指紋・参照先・解析規則指紋を保存し、同じファイル集合では変更内容だけ再解析する。追加・削除・改名・破損・規則変更は全再構築。既存の共有・未知依存の全件復帰を維持。実ソース1367件で3組逐次比較し、保存込み全再構築中央値196ms、差分43ms、全グラフ一致。負荷は外部処理へ帰属できず、全体の短縮率は未認定。変更選択の全件復帰と159ファイル選択を実行し成功。Windows通常4173成功・7スキップ（a8a6971e-4932-4f54-9722-330188f50947）、リンク7成功、GUI1406成功・非表示記録f4818514-fcb7-4e15-b6f8-a035fad0f478。重要変異の全範囲照合は継続。 変更選択経路で検索未読と所有確認の実変異を全件・選択各3回比較。検索は両方式2失敗、所有確認は両方式1失敗で全反復一致。全件側の全体負荷は0.85超のため時間効果は保留。その他の重要変異範囲は継続。 |
| DEV-198 非表示GUIの並列実行評価 | 対象外 |  独立した合成環境で2並列から評価し、全件の検出範囲と資源上限を確認する。 2026年12月24日、ユーザー指定の資源制約により、GUIテストの並列実行は採用しない。ユーザーが資源制約を明示変更した場合のみ再検討する。 |
| DEV-138 GUI描画と遷移 | 完了 | 設定タブ、検索、拡大表示、確認ダイアログの状態を待つ 2026年12月24日、画面遷移の固定フレーム待機を表示・aria-expanded・フォーカスの通知待機へ変更。DOM差替え、即時遷移、失敗時の復元を合成検査し、非表示と実表示で設定タブ・検索・拡大表示・確認ダイアログを確認した。Windows通常4,155成功・7スキップ（b1a34e87-ae4e-49db-be4b-5c9233cd66d0）、リンク7成功（bd9810b7-b918-445a-a67f-d52c03dacc38）、GUI 1,398成功、非表示成功（314b2e11-ebf8-4929-b151-c1129a4d0779）、可視・配布各422項目成功。Windows x64標準配布ビルド成功。 |
| DEV-139 GUI操作と保存 | 完了 | 操作結果と永続化を確認して先へ進む コードコピーの成功文言待機をボタンの処理完了へ変更し、表示・非表示とも新しいクリップボード書込みと内容を照合した。異なる通知言語の合成テストを追加。Windows通常3,555成功・5スキップ、リンク5成功、GUI 1,171成功、表示・配布スモーク成功、win32 x64の483ファイル照合成功。 2026年12月24日、並行する表示設定の部分更新を直前の保存結果に適用するよう修正。先行保存の成功・失敗と入力変更を合成検査した。GUIの保存・取消・失敗・再表示・フォーカスと永続値を実操作で確認。Windows通常4,155成功・7スキップ（b1a34e87-ae4e-49db-be4b-5c9233cd66d0）、リンク7成功（bd9810b7-b918-445a-a67f-d52c03dacc38）、GUI 1,398成功、非表示成功（314b2e11-ebf8-4929-b151-c1129a4d0779）、可視・配布各422項目成功。Windows x64標準配布ビルド成功。 |
| DEV-206 Core実行経路の棚卸し | 完了 | Coreのロール列を検査後に段階へ展開する。生成段階は固定順で、再計画状態は実行制御へ未接続。質問・調査・変更・検証・複合依頼の合成実行で提案、実行履歴、最終回答、呼出し数を照合した。実測記録に失敗を含む生成Port呼出し回数を追加し、経過時間と分離した。機械ヒント86件の一致とWindows通常・リンク専用の成功を確認した。実モデルの比較はDEV-211で評価する。 |
| DEV-207 ロール契約の照合 | 完了 | 既存のプロンプト・スキーマ・タスク定義の対応を維持し、選択ロールの入出力契約と必須結果を登録前に検査する。不正な後続ロール・必須入力の欠落を拒否し、独自ロールの実行と変更・コマンドの非確定を確認した。変更確定は既存のExecutor許可経路に限定する。Windows通常・リンク・GUI・可視・配布検証が成功。 |
| DEV-143 全体の回帰と監査 | 実施中 | 通常テストとGUIスモークの固定待機API・同期待機の実行文を検出する検査を追加。期限タイマーや説明文字列は除外。一般の待機式の意味と同条件の性能比較は継続確認する。 2026年12月24日、単独の直接遅延を通常テストとGUIスモークで検出する検査を追加した。実ロック失効の1箇所だけを周辺条件付きで許容し、重複・別ファイルは拒否する。条件ループ内の待機は引き続き個別確認を要する。Windows通常4,159成功・7スキップ（ead8bcdd-5955-48a9-8cd6-5b87eb977f23）、リンク7成功（7826bc01-d379-4342-b7c0-ca8d93e2cbcb）。 |
| DEV-209 未実行部分の再計画 | 完了 | 新しい検証所見と証拠の明示要求時に限りCoreへ戻す。同一所見・証拠と上限で停止し、再計画からのExecutor実行を拒否する。変更確定前に保留状態を保存し、結果不明時は自動再実行を拒否する。保存失敗後と再計画保存後の再開、取消後の変更重複防止を合成実行で確認した。Windows通常3,706成功・5スキップ、リンク5成功、非表示GUI・表示・一時配布スモーク成功。 |
| DEV-135 利用量改善の受け入れ | 実施中 | Windowsで全件・局所・共有画面・直近の失敗箇所を各3回逐次実行。全件573ファイルの中央値13,305 ms、局所111ファイル5,628 ms、共有画面94ファイル5,388 ms、失敗箇所1ファイル1,372 ms。別途、所有確認の合成障害を全件と選択で各3回検出し、中央値13,188 msと3,788 ms。交互順で実行し失敗箇所の一致を確認した。GUI実表示とリンクの最終必須検証は維持する。外部負荷とキャッシュは統制できず、実課題の品質・Codex利用量の同条件比較は未確認。採否は保留。 2026年12月20日23時台UTCに検索変更を3反復した。全件575ファイル・3,530件の中央値15,212 ms、範囲14,869〜26,532 ms。選択113ファイル・791件は中央値5,780 ms、範囲5,713〜5,959 ms。定義は安定したが、システム負荷の欠測または高値により時間差の解釈を保留した。負荷には測定自身も含まれ、外部処理への帰属はできない。検出能力とCodex利用量の同条件比較は未確認。 検索の未読条件反転と更新期間検査除去を実際のテストで比較した。全件と選択で失敗名はそれぞれ2件、1件で一致。失敗名の省略・不一致は比較不成立にする。検索変更の時間測定は負荷参考値により保留した。 23時37分UTCの通常全件記録では13,529 ms、システム負荷参考値0.858。依存探索の実資料テスト3,363 ms、変異評価2,391 ms、操作経路一覧2,274 ms。単回かつ高負荷のため原因・改善効果は確定しない。 会話の再試行取消と遅延回答の2変異を実ソースにメモリ内で適用。全件・変更選択が各1件の同じ失敗を検出した。共有モジュールのため選択は全件へ復帰し、時間短縮は認定しない。各1回の比較で外部負荷は未統制。 共有変更の逆依存候補を実験専用の --compare-stages --compare-graph --mutation で比較。retry-cancelとlate-workflow-resultは全件3,554検査に対し839検査で同じ失敗を検出した。各1回の候補時間は6,332／6,175 ms、全件16,411／19,042 ms。stale-approvalは876検査で全件と同じ2失敗を検出し、5,102 ms対17,847 ms。外部負荷未統制。既定の共有変更は全件復帰を維持し、広範な検出力と実利用量の採否は保留。 実験は変異なし候補も実行し、成功を必須にした。retry-cancelの候補117ファイル839検査は全成功、変異時は全件と同じ1失敗。再実行は5,232 ms対全件13,281 ms。通常suiteの共有変更全件復帰は変更していない。Windows通常3,549成功・5スキップ。 会話の読取り・保存を別セッションへ送る2変異も比較。逆依存候補118ファイル863検査は変異なしで成功し、全件と同じ5件／7件の失敗を検出した。候補4,617／5,356 ms、全件12,943／13,223 ms。各1回で外部負荷は未統制。 古い承認の変異を実行順を交替して3反復。全件・通常選択・逆依存候補の失敗は全反復で一致。時間中央値15,364／18,427／5,967 ms。9実行中4実行の全体負荷が0.85超で時間の解釈は保留。 会話索引の保存取消を実ソースの変異へ追加した。Windowsで全件・通常選択・逆依存候補を順序交替で3反復し、全て同じ1失敗を検出した。逆依存候補の無変異基準も成功。時間中央値は18,635／22,462／7,035 ms、9実行全てで全体負荷0.85超のため時間効果の判断は保留。通常選択は共有変更を全件へ戻し、実験候補は既定に採用しない。Windows通常3,555成功・5スキップ。 全体CPU累積値から作業前・中・後の負荷を算出する経路を追加した。Windows実測で取得と差分算出が成功した。欠測・高負荷・変動時は時間差を解釈保留とし、外部処理への帰属は行わない。 検証が失敗後に成功した場合も失敗履歴を記録し、完遂・検出・安全性の失敗を受け入れ判定で拒否するよう修正した。対象19件、Windows通常3762成功・5スキップ、リンク5成功。個別作業に帰属できる公式利用量の比較は引き続き未確認。 変異評価の引数拒否5組を純粋関数で検査し、CLI境界の拒否1組を維持した。Windows逐次交互3反復で旧5起動は337.53・324.75・329.59 ms、純粋判定は0.18・0.03・0.07 ms。CLI境界検査はこの比較に含めず、外部負荷は未統制。全体の短縮や利用量削減は未認定。Windows通常3,871成功・7スキップ、リンク7成功。 公式共有枠の応答包みを直接抽出する検査を追加した。実応答の数値を照合し、共有枠を個別の削減証拠にしない。Windows通常3,873成功・7スキップ、リンク7成功。個別Codex利用量の比較は未確認。 2026年12月23日、時間比較に独立した実行記録ID、保存時刻、実行区間、3組以上の先行方式交替を要求した。欠測・重複・区間重複・順序不一致は時間差を解釈不能とする。保存記録にIDと区間を付け、合成24件で確認。Windows通常3,927成功・7スキップ、リンク7成功。実課題の個別Codex利用量比較は未確認のため採否は保留する。 2026年12月23日、Goal累積値の取得前後差を実際の資料取得で観測した。全文4,445／863／930、選択2,233／804／919トークン。全文→選択、選択→全文、全文→選択の順。初回の調査と各区間の推論・ツール操作を含み、独立した課題完遂・検出・安全性の比較証拠には不足する。Codex節約の受け入れは保留。 |
| DEV-212 実行タイムライン | 完了 | 保存履歴と実行中通知に時間・再試行情報を追加し、折りたたみ内で完了・失敗・取消・待機と再計画回数を表示する。旧履歴の欠測と取消、直接回答の非表示、実行器の再開を合成テストで確認。2026年12月23日、保存済みタイムラインを実キーで開閉し、元のセッションとフォーカスを復元する検証を追加。合成の待機履歴と再開後履歴を別セッションへ切り替えて表示し、待機表示の変化を照合した。Windows通常・リンク・GUI、表示・配布スモークと配布571ファイル照合が成功。 |
| DEV-213 復旧操作 | 完了 | 2026年12月23日、失敗理由を定義済み分類で保存し、最新依頼の基準と作業状態を読み取り専用で照合して再試行・依頼編集を提示。終了未確認時は再試行を拒否し、実行時も再検査する。再計画をまたぐ確定変更と検証状態を制限付きで記録し、復元前の記録として表示する。実際の変更・検証失敗・基準復元・同一依頼の再試行と下書き保持をWindows実表示と配布版で確認。通常4,045成功・7スキップ、リンク7成功、GUI 1,368成功、配布573ファイル照合成功。配布アーカイブSHA-256は23d5febecacb83005bf3a614bee54e7e8418bddd7884712ef2dbcdea6e07e381。改名前のEPERMは短いパスの通常形式と長いパスの名前空間形式で最終検証が成功した。根本原因は未確定。 |
| DEV-200 テスト段階と保証の整理 | 完了 | docs/TEST_BOUNDARY_COVERAGE.md に単体・操作・実行環境の責務と、パス、コマンド、会話、セッション、取消、外部応答の失敗経路を対応付けた。正常、拒否、保存失敗、取消後の副作用、GUI・CLI共通規則の個別検査名を照合する検査が成功。実描画・実通信は専用検証の証拠を必要とする旨を明記した。Windows通常3,678成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。 |
| DEV-214 変更確認 | 完了 | 検証済み計画の対象・操作・変更前後の行範囲・SHA-256・予定コマンド識別子・承認理由を履歴と確認画面に表示した。本文、引数、出力は保存しない。離れた変更を最大32範囲に分け、大きな差分は計算量を制限して単一範囲とする。未承認時の取消・明示保存・フォーカスを可視GUIで確認し、期限切れ・依頼変更・基準変更・古い許可規則は保存または実行前に拒否する。許可済み操作には追加承認を要求しない。Windows通常・リンク・非表示GUI・可視GUI・配布スモーク成功。Windows x64 Electron 45.6.1、配布576ファイル照合成功、SHA-256 d7636425afc1b3b9bc36572c2cdb53e54de489db5bd755154fe4c4ebe9c07558。 |
| DEV-215 依頼入力源 | 完了 | DEV-265完了により着手可能。添付・検索・メモリの選択と解除を整理する。 2026年12月23日、メモリ・Web参考情報・メディア結果の挿入元を下書き別に表示し、未編集範囲を個別解除できるようにした。編集・重複で特定できない範囲は本文を保持する。検索条件変更とセッション切替中の古い結果を拒否し、挿入を下書きへ通知する。合成テストと実表示のフォーカス・解除を確認。1024×720・200%拡大で解除操作の名前、実キー入力、フォーカス、下書き保持をWindows実表示で確認した。通常全件3967成功・7スキップ、リンク7成功、UI1345成功、実表示418確認、Windows x64配布549ファイルと配布版スモークを確認した。配布アーカイブ SHA-256 d8736fa588f22f3918e2fa75a6c8a84f4bc20ecf11ecb3a82baafb7a392d2b1c。 |
| DEV-216 入力量の表示 | 完了 | 2026年12月23日、下書きのUTF-8量と概算、添付数・メディア量、直近ロールの実測値・応答予約・圧縮・未計測・失敗を表示。概算は下書きだけの参考値で予算判定に使わない。圧縮時の整形省略も通知する。本文は通知に含めない。Windows通常・リンク・GUI、表示・配布スモーク、配布571ファイル照合が成功。先行DEV-222の比較が完了し、既定維持を判断した。既存の表示・配布検証証拠と合わせ受け入れを確認。 |
| DEV-217 セッション検索 | 完了 | DEV-265完了により再開。状態・未読・UTC 更新期間を本文取得前に照合する検索を追加。境界・欠測・不正条件と日英案内、実表示の組合せ・解除を検証した。更新中の選択変更と同一IDの別プロジェクトを照合し、取り外した一覧の遅延応答が検索表示を更新する問題を修正。Windows通常3,651成功・5スキップ、リンク5成功、GUI 1,223成功、表示・一時配布スモーク各418項目成功。以前の配布スモーク初回失敗の個別原因は未確定。標準配布更新は許可済み。 2026年12月23日、後続のWindows最終状態で通常3,966成功・7スキップ、リンク7成功、非表示GUI 1,344成功、実表示418確認、標準配布549ファイル照合・配布スモーク成功。 |
| DEV-218 初回利用案内 | 完了 | DEV-265完了により再開。プロジェクトがない起動時に案内を表示し、既存モデル設定の確認、プロジェクト選択、依頼欄への移動を提供。失敗・閉鎖・再表示と設定変更時の接続確認失効を扱う。日英GUIの操作と一時配布スモークを検証した。標準配布更新は許可済み。 2026年12月23日、後続のWindows最終状態で通常3,966成功・7スキップ、リンク7成功、非表示GUI 1,344成功、実表示418確認、標準配布549ファイル照合・配布スモーク成功。 |
| DEV-219 設定の変更確認 | 完了 | DEV-265完了により再開。共通設定欄に現在値・変更後・初期値・適用時点の確認を追加。取消と初期値選択は保存を行わず、起動引数の内容は伏せる。保存失敗と全設定初期化は既存経路で検証。Windows通常3,655成功・5スキップ、リンク5成功、GUI 1,226成功、表示・一時配布スモーク各418項目成功。冷起動・初期化スモークを新しい確認操作に対応。標準配布更新は許可済み。 2026年12月23日、後続のWindows最終状態で通常3,966成功・7スキップ、リンク7成功、非表示GUI 1,344成功、実表示418確認、標準配布549ファイル照合・配布スモーク成功。 |
| DEV-144 セッション行の背景範囲 | 完了 | 操作領域を含む行全体に選択・ホバー色を適用した。Windows実Electronでプロジェクト配下と最近一覧の選択背景・操作領域、プロジェクト行のホバー、最近一覧の操作領域ホバーを確認した。GUI Sandboxの起動失敗は残るが、ホスト実表示と配布版のスモークは成功。通常3969成功・7スキップ、リンク7成功、GUI1346成功。Windows x64配布549ファイル照合成功。SHA-256 498c9ea1669193b652387b2752f2456a23b8bfd75c50bd560b4328dee13af9e9。 |
| DEV-205 GUIパネルのぼかし・透過設定 | 完了 | Windowsで設定の境界値・保存失敗・初期化・再起動後の読戻し、両テーマの背景面とポップアップ、背景画像の取り込み・切替・解除を検証した。全整数不透明度で補助文字の計算上のコントラスト4.5以上を確認した。通常・リンク・GUI・可視・配布検証が成功。実表示のぼかし有無3対比較は中央値差約-0.15、-0.25、0 msで判定不能。外部負荷とGPU使用量は統制・測定できず、性能差は未確定。 |
| DEV-104 翻訳変更とGUI検査 | 完了 | GUI翻訳キー792件の両言語・書式引数を照合。復帰点、削除警告、MCP、検索案内、保存状態、プロフィール、OAuth、テーマ保存、会話引用の期待値を翻訳定義へ移した。2026年12月23日、MCPツールの保存・取得件数・実行結果・失敗、KoboldCppの状態、表示設定・セッション状態・優先度・比較結果の通知を翻訳定義へ移した。件数書式と欠落拒否を検証した。共有スモーク補助を含む残る固定期待値の確認を続ける。 2026年12月23日、セッション承認保存と復帰点の確認操作・復元通知を翻訳キーに接続し、GUI検査も同じ定義を参照するようにした。両言語のキーと書式引数を検証。Windows通常4,064成功・7スキップ、リンク7成功、GUI 1,380成功、可視・配布スモーク成功。配布574ファイル照合成功、SHA-256は 83c17b93e857b6dd3aa9eaf566ba37313137a658363d44499c9aae864c2ee743。配布スモークの名称変更は初回EPERMで失敗し、再実行で成功。原因は未確定。共有スモーク補助の残る固定期待値は継続確認する。 2026年12月23日、モデル設定・プリセット・接続プロファイルと関連会話検索の通知を翻訳キーへ移し、GUI検査も同じ定義を参照するようにした。両言語のキーと書式引数を検証。Windows通常4,067成功・7スキップ、リンク7成功、GUI 1,383成功、可視・配布スモーク成功。配布574ファイル照合成功、SHA-256は 9f7a9121b6cb4a457f74520a76c31af0e3142f37042398acb1ea35ae3bba5627。共有スモーク補助の残る固定期待値は継続確認する。 2026年12月23日、ZIP取込取消の検査を表示名からセッションIDの比較へ変更し、翻訳依存と同名セッションの除外を解消した。Windows通常4,073成功・7スキップ、リンク7成功、GUI 1,383成功、可視・配布スモーク成功。配布574ファイル照合成功、アーカイブSHA-256は 465d22459cdc6ce6b124e7e549028eefa991720ebcbbb8d490abff7865d9188b。 MCP認証状態の期待値を日英の翻訳定義へ接続し、固定間隔待機をDOM状態待機に変更した。欠落拒否と両言語を検証。Windows通常・リンク・非表示GUI・可視GUI・配布スモーク成功。配布576ファイル照合成功、SHA-256 d7636425afc1b3b9bc36572c2cdb53e54de489db5bd755154fe4c4ebe9c07558。共有スモーク補助の残存固定期待値を継続確認する。 OpenAPI、MCP認証、接続プロフィール、セッション名、知識メモ、復帰点容量と未参照削除、モデルプリセット、Web検索、実行待ちの期待値を翻訳定義に接続した。検索待機は一覧のaria-busyを確認する。Windows通常・リンク・GUI・可視・配布スモーク成功。配布576ファイル照合成功、SHA-256 f482415b326c6010b9087246e9f226948f5aed6bc91b9eb56c57f0f26adbede9。残る画面固有の固定期待値は継続確認する。 画面の改名・作成・取込・ファイル操作通知を固有キーへ移し、日英の書式とGUI期待値の共有を検証。Windows通常4,107成功・7スキップ、リンク7成功、GUI 1,389成功、可視・配布スモーク成功。タイムラインのキー操作は開閉状態を待つよう修正。配布576ファイル照合成功、SHA-256 d2c9053d428a9c214f909418d765cbdccc1352316cf0b4700d98501502e5648b。可視スモークの初回は改名EPERM、再実行成功。 2026年12月24日、機能別GUIのモデル設定・メディア検査へ翻訳情報を渡すよう修正。設定の初回失敗を再現し、修正後の設定・メディア専用検証は成功。引数の接続回帰も追加した。Windows通常4,122成功・7スキップ、リンク専用成功、GUI 1,390成功・非表示成功。Windows x64標準配布576ファイル照合と配布スモーク成功。アーカイブSHA-256は9fad51e6c20762e93b9040f5bd8de6936439c4f5be437f34451a043afb2016de。残る固定期待値は継続確認する。 2026年12月24日、未読表示、個人メモリ保存、追加候補生成、JSON修復操作、Core設定の期待値を翻訳定義へ接続した。Windows通常4,125成功・7スキップ、リンク7成功、GUI 1,390成功、可視・配布スモーク成功。Windows x64標準配布576ファイル照合成功、SHA-256は3c00783bb2448a3986cae824051086264ce44452d1cf65f3f7b666fb81381070。配布スモークの一時ビルドは隔離環境で45秒期限に2回到達し、既存Electron ZIPをインストール済みチェックサムと照合して指定した再実行で成功。残る固定期待値は継続確認する。 2026年12月24日、プロンプト復元・保存先、最近一覧の固定・未読、プロジェクト削除警告を翻訳定義と照合した。Windows通常4,125成功・7スキップ、リンク7成功、GUI 1,390成功、可視・配布スモーク成功。配布576ファイル照合成功、SHA-256は1bb55418dd2aff51fe45e789f4250af1e692b04dc737ac81d4b3af528f72ab83。配布スモーク初回は改名EPERM、再実行成功。原因は未特定。 2026年12月24日、GUIスモークの作成・削除通知、未選択表示、設定初期化、個人メモ件数、補完状態、Workflow通知を翻訳定義へ接続した。参照キーの登録漏れと英語の書式引数を回帰検査に追加。Windows通常4,126成功・7スキップ、リンク7成功、GUI 1,391成功。非表示Electronは制限環境で起動失敗後、専用スモークを許可環境で実行して成功。可視421検査と配布スモーク成功。標準配布576ファイル照合成功、SHA-256はd968df28e259b99476cbc3a02c4931e0e81906a7dff763a13f25a6d917ef1c38。画面固有の残る固定期待値は継続確認する。 2026年12月24日、残るJSON修復・タグ・Workflow・OAuth解除・プロジェクト既定保存の期待値を翻訳定義へ接続した。GUI参照キーの登録、英語書式引数、辞書間の通知一致を検証。固定語句依存の監査と日英GUI実操作を完了。Windows通常4,126成功・7スキップ、リンク7成功、GUI単体1,391成功。非表示は制限環境で起動失敗後、許可環境で成功。可視421検査・配布スモーク成功。Windows x64配布576ファイル照合成功、SHA-256は07a20d74077ea8fde13eed2c188d5130cea5b55b36bd71edc6a04f87b3a0f3f7。ログはruntime/test-all-oauth-final.log、runtime/test-links-oauth-final.log、runtime/test-ui-oauth-final.log、runtime/gui-hidden-oauth-final.log、runtime/gui-visible-oauth-final.log、runtime/package-oauth-final.log、runtime/smoke-packaged-oauth-final.log。 |
| DEV-194 WSBを通常運用から除外 | 完了 | 通常のnpm検証とGUI計測をホスト実行に戻し、WSBの起動・回収・清掃資産を明示実行専用として保存した。Windowsで通常3,406成功・5スキップ、リンク5成功、GUI 1,135成功と非表示Electron検証、GUI差分指定を確認した。 |
| DEV-192 Windows SandboxでのGUI検証 | 完了 | WindowsでCLIが利用可能な場合にGUI用npm入口を専用Sandboxへ送る。通常全件3,396成功・5スキップ、リンク5成功。SandboxでGUI通常1,133成功と非表示全件、媒体機能別スモークの成功を確認。進捗、期限、終了時清掃、性能記録の取り込みを確認した。可視・配布・ネイティブ操作の実行は未確認。 |
| DEV-193 非表示Sandboxでのホスト相当テスト | 完了 | `wsb exec --run-as System` による非表示実行、結果回収、所有領域の清掃、性能記録の環境識別を確認した。Windows通常はホスト・WSBとも3,405成功・5スキップで定義指紋も一致、リンクは双方5成功。通常全件はホスト約13秒、WSB約447秒。WSBのGUI全件1,135成功と非表示表示検証、最小化接続での可視・実行時・配布スモーク、ネイティブ選択・確認を確認した。Windows x64・Electron 45.6.1の配布ビルドも成功。 |
| DEV-191 テストの局所実行と一括起動 | 完了 | REQ-009、REQ-010、POL-015、POL-016に対応。GUI通常テストの重複を除いて一括起動し、監査済み変更に明示パスを指定可能にした。文字列fixtureの指紋を再監査し、変更時のみ全件へ戻す。Windows通常3,377成功・5スキップ、リンク5成功、GUI通常1,130成功、非表示全件と媒体機能別の実行成功を確認。会話時刻の変更指定は145ファイル、約5秒。共有・未知変更は全件へ広げる。反復比較による短縮率は未判定。 |
| DEV-105 利用経路と復旧の検証 | 完了 | Windowsで日英の実GUIを検証した。プロジェクト作成拒否・削除取消と確定・所有分離、会話編集・取込・保存先と取消、設定の保存失敗・保存・復元、ダイアログのフォーカスと再表示、共有メニューの隣接操作を確認した。英語でもセッション名の拒否・取消・保存・一覧再表示・復元を実操作と保存値で照合した。閉じるイベント前の再開競合を検出し、終了イベントと一覧更新の待機を修正した。全画面の全組合せを網羅した証拠ではない。Windows通常・リンク・非表示GUI・可視GUI・英語ロケール・配布スモーク成功。Windows x64 Electron 45.6.1、576ファイル照合成功、SHA-256 e9a4a4d9db2537e3f86c78eb670777a35845eddde152a706b55cb9c57249f23f。 |
| DEV-121 関連資料の絞り込み | 完了 | 正本IDと明示資料の範囲検索を追加。5種類の定義を照合し、全資料371,086バイトに対して限定出力2,462バイトを確認した。実利用量は未測定。 |
| DEV-122 ツール出力の要約 | 完了 | NodeとGUIの件数、失敗位置、段階、終了状態を要約する。欠測・失敗・上限とWindows実行を確認した。 |
| DEV-123 作業状態の引き継ぎ | 完了 | 引き継ぎ記録で変更ファイル、計画状態、環境、既存検証記録と指定テストの指紋を照合する。変更・欠測・失敗時は再確認範囲を返す。 検証時点の指定ソースと方針の指紋を記録し、計画の受け入れ条件が変わった場合も再確認へ戻す。Windowsの指定791件成功、記録99215641-a88d-4f2a-8bb5-919ff334fbe0から変更なし・範囲一致を確認。通常3,530成功・5スキップ、リンク5成功、GUI 1,167成功。 |
| DEV-124 差分テストの選択 | 完了 | 共有資源・複数の製品モジュールが直接参照する変更、削除、未知変更を全件へ広げる。合成10例と実行器の検証を確認した。 GUIスモーク実行器の固定electronローダーと静的依存を再監査し、変更済み指紋を更新した。古い指紋による全件復帰を解消し、検索変更の実行は113ファイル792件成功、未確定ローダー0件。関連する再利用ガードの指紋も照合した。 |
| DEV-125 重複実行の抑制 | 完了 | 監査済み純粋テストの差分再実行で1ファイル・2件だけを再利用した。明示全件は再利用せず成功・スキップを確認した。DEV-124の完了を照合した。 |
| DEV-126 失敗診断の集約 | 完了 | 例外コード・スタック位置・関連テスト位置で分類し、独立失敗を保持する。実Nodeの失敗fixtureと修正後の限定再実行を確認した。 GUI失敗時は原因行を優先し長い生ログを省略数付きで制限する。巨大ログの回帰検査が成功した。 |
| DEV-127 作業のまとめ方 | 完了 | 会話時刻の実変更指定を個別と一括で比較。個別143＋1ファイルに対し一括143ファイルで成功した。共有変更の全件復帰も合成検証した。 |
| DEV-128 テスト証拠の要約 | 完了 | Nodeのテスト定義と非表示GUIの画面ソースの指紋、環境、記録先を要約する。欠測を成功扱いせずWindows実行で照合した。 |
| DEV-129 共通手順の整理 | 完了 | 専用スキルの選択表と共通規則に重複する複合例を除去した。安全境界、検証条件、参照先は維持した。 |
| DEV-130 機械判定の活用 | 完了 | 進捗集計、失敗要約、変更選択を既存スクリプトで確認した。実失敗の位置と手動調査を照合し、未知例外は未知のまま保持した。 |
| DEV-107 実支援技術と強制色 | 保留 | DEV-265完了に加え従来の再開条件を維持。Windows対話環境での実支援技術・強制色の実施と証拠取得で再開。実利用者レビューは指示により廃止 2026-12-24 WindowsのElectron検証ウィンドウ内だけで強制色を再現し、メイン画面と設定の可視性・自動色調整を確認。失敗時の解除も単体検査した。非表示記録8eb4276b-1565-41fe-9e13-cfcdf0d0a44f、通常4167成功・7スキップ（45c31a1d-c64c-4d81-b723-be506becb186）、リンク7成功、GUI1403成功、表示あり・配布版422項目とWindows x64配布ビルド成功。実際のWindows支援技術とOSの強制色設定での確認は未実施。 Windows SystemParameters.HighContrast は false、Narratorプロセスは未起動と確認。OS設定変更や支援技術の起動は実施していない。再開には実支援技術とOS強制色を確認できる対話環境が必要。 2026-12-24 Windows UI Automation実APIで所有する非表示ウィンドウを照会。メイン画面61操作、設定20操作から設定ボタン・依頼欄・設定検索の名前と種類の一致を確認。GUI記録1cb472fe-0a90-4258-96ff-39680f9d9ddf、通常4170成功・7スキップ（fa8d9ba3-9c35-4226-9510-593984f1b13b）、リンク7成功、GUI1406成功、表示あり・配布版422項目、Windows x64配布ビルド成功。実スクリーンリーダー操作とOS強制色の対話確認は未実施。 |
| DEV-108 UI/UX総合受け入れ | 保留 | DEV-265完了に加え従来の再開条件を維持。Windows x64配布ビルド、非表示GUI、日英表示・配布スモークが成功。DEV-104、105、107等の残条件を確認して再開する |
| DEV-267 汎用の構造化状態 | 完了 | 共有定義の管理、セッション別選択・値、明示編集、合成LLM更新と次回実行、拒否時の保持を検証した。Windows実表示で再起動後の別セッション・別プロジェクトの値を照合。2026-12-23に通常4,017成功・7スキップ、リンク7成功、GUI 1,360成功、実表示420検査、Windows x64配布570ファイル照合と配布スモークが成功。ログは runtime/test-all-restart-final.log、runtime/test-links-restart-final.log、runtime/test-ui-restart-final.log、runtime/smoke-electron-restart.log、runtime/package-restart-final.log、runtime/smoke-packaged-restart-final.log。LLM応答は合成。 |
| DEV-281 操作と画面の棚卸し | 実施中 | 既存42契約と動的メニューの条件・対象・保存・取消・代替・権限境界を整理。未統合候補 a8b28c2 で状態別操作数、画面・メニュー遷移の描画フレーム待機と空測定の拒否を追加。通常4,375成功・7スキップ。非表示Electronは起動時2147483651。実DOM測定と結果照合は未確認。 |
| DEV-282 共通操作定義とメニュー | 候補 | 複数の入口で対象・権限・実行結果を一致させる。未実施。 |
| DEV-283 コンテキストメニューの再編 | 候補 | 第1階層を短縮し、既存操作への到達性を確認する。未実施。 |
| DEV-284 共通デザインと表示密度 | 候補 | テーマと表示倍率を変えても操作位置と可読性を保つ。未実施。 |
| DEV-285 メイン画面と左右パネル | 候補 | 会話を中心に移動・詳細表示・入力を再配置する。未実施。 |
| DEV-286 会話履歴と入力欄の整理 | 候補 | 入力、送信、停止、履歴確認を会話から完結させる。未実施。 |
| DEV-287 設定画面と適用範囲の整理 | 候補 | 設定を検索し、適用範囲と継承元を確認できるようにする。未実施。 |
| DEV-288 ライブラリの統合 | 候補 | 分散した管理操作を対象別に集約する。未実施。 |
| DEV-289 操作検索とショートカット | 候補 | コマンドパレットと入力欄から既存操作を安全に呼び出す。未実施。 |
| DEV-290 通知・ダイアログと操作取消 | 候補 | 通知の種類と復旧操作を統一する。未実施。 |
| DEV-291 全面再設計の総合検証 | 候補 | 移設前後の操作・表示・性能とWindows配布版を照合する。未実施。 |
| DEV-133 検証段階の選択 | 完了 | WindowsでGUI検査関連の局所変更を3回ずつ逐次測定した。全件560ファイル・3,439件の中央値12,002 ms、選択113ファイル・791件は5,542 ms。共有変更では全件へ戻ることを確認。証跡保持・Core測定・コマンド許可の7変異は両段階で検出し、共有許可の3変異は全件へ復帰した。固定ローダー変更で失効した監査指紋を再確認して更新した。実課題の手戻り時間は未測定で、必須検証は維持する。 |
| DEV-257 Web版の会話閲覧 | 完了 | 127.0.0.1限定の認証付き読取APIとReact共有会話表示を追加。起動時のデータ領域と保存済み識別子を照合し、別領域・未認証・異なるオリジン・変更要求を拒否する。Windows Edgeと実Electronで同一合成会話のロール順序と選択可能な回答を照合し、Webの空状態・取得失敗・復帰も成功。通常3979成功・7スキップ、リンク7成功、GUI1348成功、実表示・配布スモーク成功。Windows x64配布557ファイル照合、SHA-256 e697eaa2e23c52f1481425410a4f0e586acf2c9464eee473ee7839fc77ccb9b3。実表示の保存待機を改善した。名称変更で一度EPERMが発生し、再検証は成功した。 |
| DEV-258 Web版の依頼実行 | 完了 | 明示有効化したローカルWebから既存会話経路へ接続した。合成モデル応答で実ワークフローの保存、再送・取消・再接続・期限・別セッション拒否・変更とコマンドの拒否を検証。Windows通常3,988成功・7スキップ、リンク7成功、GUI1,348成功、表示418検査、配布スモークとEdge合成送信・取消が成功。Windows x64配布562ファイル照合成功。実モデル接続は未実施。 |
| DEV-158 GUI段階別時間の記録 | 完了 | 共有ホバー、実アクセシビリティツリー、画面取得、合成IPCハンドラーの測定を分離。Windowsの実Electronで成功を確認し、失敗・欠測の抽出を試験した。 |
| DEV-182 重複条件の時間と件数 | 完了 | 共有ホバーの領域別時間、対象数、同一DOM要素の再観測数、矩形・復元結果を記録。Windows表示・配布スモークで確認した。 |
| DEV-187 共有環境の測定条件 | 完了 | システム負荷、親CPU・I/O差分、メモリ端点、タイムアウトを記録。Windows通常・非表示・表示GUIの実記録と欠測テストを確認した。 変異比較にも全体CPU負荷、親プロセスCPU・I/O・メモリを記録し、3反復の中央値と百分位を集計。欠測・高負荷では時間解釈を保留する。古い承認の3反復で高負荷4件を検出。外部処理への帰属は不可。Windows通常3,551成功・5スキップ。 |
| DEV-188 AGENTS.mdと専用スキルの整理 | 完了 | 4スキル、資料契約、Windows通常・リンク専用suiteを確認。詳細はDEV-188の実施記録 |
| DEV-189 AGENTS.mdと専用スキルの追加改善 | 完了 | 条件別参照、検証段階、GUI表現、再開証拠、契約検査を更新。詳細はDEV-189の実施記録 |
| DEV-190 AGENTS.mdと専用スキルの検証境界改善 | 完了 | 条件別参照と契約検査を更新し、Windows全件と代表例を確認。詳細はDEV-190の実施記録。 |
| DEV-183 セッション規模の測定 | 完了 | 合成10・100・1,000セッションの検索を各3回逐次測定。読取数、一致数、時間、ヒープとRSSを記録した。 |
| DEV-184 共有CSSの変異検査 | 完了 | 共有CSSをメモリ内で変異させ、アイコン枠の代表規則と全規則の双方が検出することを確認した。 |
| DEV-185 誤配送の変異検査 | 完了 | 合成Rendererで選択先を別プロジェクトへ変異させ、プロジェクトとセッションIDの照合で誤配送を検出した。 会話読取り・保存の配送先IDをメモリ内で変異させ、同名セッションを異なるプロジェクトで使う検査を追加。全件と逆依存候補で各5件／7件の失敗が一致した。既定選択の全件復帰は維持する。 |
| DEV-152 共有ホバーの代表検証 | 完了 | 構造別代表と明示例外を選択し、共有CSSと個別CSSの変異を全件と比較した。Windows表示スモークでプロジェクト52件中41、会話127件中96を代表候補として記録した。個別変異の見逃しを確認したため必須監査は全件を維持する。 |
| DEV-153 全ホバー監査の分離 | 完了 | 局所変更の機能別GUI検証と全GUI監査を分離し、共有・不明・削除変更は全件へ戻す。代表ホバーの合成比較で兄弟要素だけの変化を見逃すことを確認したため、共有監査では全要素を維持する。Windows非表示・表示スモークが成功。 |
| DEV-154 ホバー測定範囲の縮小 | 完了 | 対象・祖先の矩形を合成画面で全件と比較し、祖先の再配置を検出した。兄弟だけの移動は見逃したため、縮小を必須検証へ適用せず全件監査を維持する。Windows非表示・表示・配布検証で全件経路が成功。 |
| DEV-155 ポップアップ代表検証 | 完了 | プロジェクト・セッションの四隅と3種のサブメニューを通常・拡大で確認。プロフィールとプリセットは読込前・失敗時の保存無効、有効選択後の保存、重複操作と再試行を検証。配置の個別例外は全件検査を維持する。合成テストとWindows非表示・表示GUIが成功。 |
| DEV-156 配布スモークの役割整理 | 完了 | DEV-176の対応表と配布専用の収録・依存・ライセンス検査を照合した。Windowsで標準配布474ファイルの一致と配布版のIPC・保存を含む表示スモーク成功を確認した。 |
| DEV-157 GUI単体検証の重複整理 | 完了 | 差分GUI実行に限り監査済み純粋テストを再利用する。合成実行で1件の再利用を確認し、全GUIの非表示検証も成功した。 |
| DEV-159 セッション共通操作の代表化 | 完了 | 実GUIの代表Sessionメニューで配置とサブメニューを確認した。合成2行の共通構造を照合し、選択・未読・分類保存と実行中拒否は個別検査を維持した。 |
| DEV-160 セッション固有状態の維持 | 完了 | 同一IDの別Projectへの選択・分類保存、実行中の変更拒否、保存失敗時の復元を軽量検査した。ストア実装と合成ファイルシステムで他Projectの不変性を確認した。 |
| DEV-161 一覧の境界値検証 | 完了 | 64文字の名前とアクセシブル名、空・超過・制御文字の拒否、改行正規化、親子履歴とアーカイブの分離を合成検査した。 |
| DEV-162 サブメニュー種別の検証 | 完了 | Windows表示・非表示で書出し・プロファイル・プリセットの開閉、配置、操作可能状態を確認した。表示スモークで書出し保存・取消、プロファイルの明示・無効・継承、プリセット保存を保存状態と照合した。非表示・表示・配布検証が成功。配布スモークは一度汎用スクリプト実行エラーとなり、再実行で成功したため原因は未確定。 |
| DEV-163 画面端での配置検証 | 完了 | Project・Sessionメニューの四隅を通常・拡大倍率で確認した。Sessionの共有余白による位置ずれを修正し、サブメニューの起点配置と文字の非重複を含むGUI・配布検証が成功した。 |
| DEV-164 一覧規模と時間の測定 | 完了 | Windowsの合成一覧10・100・1,000件を各3回逐次測定した。取得各1回、行数一致、中央値0.071・0.171・1.954 ms。ヒープ・RSSを記録し、実描画と実ストレージは測定対象外とした。 |
| DEV-165 ダイアログ名の静的検証 | 完了 | 静的49ダイアログの見出し・説明と画面全体の名前・説明・操作対象IDの一意な参照を確認した。実ツリーの代表確認はDEV-166で扱う。 |
| DEV-166 ダイアログの実ツリー確認 | 完了 | 全DOMの名前を確認し、構造別代表・固有構造・全確認操作を実ツリーで検査する任意モードを追加。Windows表示スモークは代表・既定全件とも成功。単回の全体時間は157.5秒と159.0秒で差の確証はない。個別の操作名の異常を見逃し得るため共有変更と必須GUI検証は全件を維持する。 |
| DEV-167 設定画面の組合せ整理 | 完了 | テーマ単位に拡大率を巡回し、通常と拡大の全タブを検査する。Windows非表示では幅902・高さ604の4組合せ、表示では通常・最小幅の詳細配置を確認。切替順・失敗時復元の単体検査とGUI・表示・配布検証が成功。全組合せ監査は必要時に維持する。 |
| DEV-168 テーマ切替の巡回順 | 完了 | 設定画面をテーマ単位に巡回する方式を確認した。合成比較で切替5回から3回、同一の表示・フォーカス条件と復元を確認した。Windows非表示・表示GUI検証も成功した。 |
| DEV-169 翻訳と表示の代表検証 | 完了 | 日英辞書と実HTMLのキー・書式引数を単体検査し、英語表示の設定・メニュー・ダイアログ、名前とフォーカス、通常・拡大時の配置をWindowsのGUI検証で確認した。翻訳定義を参照する期待値を維持し、非表示・表示・配布検証が成功。 |
| DEV-170 非表示と表示検証の分担 | 完了 | DOM・IPC・保存・配置は非表示GUIで確認し、実ウィンドウの表示・起動・フォーカス・入力は表示スモークに維持した。Windowsで双方と配布スモークが成功した。 |
| DEV-171 共有操作検査の統合 | 完了 | 共有準備を共通処理へ集約し、設定・セッション管理・知識メモの固有判定を分離した。UIOP-001〜042 の契約監査で同一操作・同一判定の重複0件。Windows通常3,697成功・5スキップ、リンク5成功、GUI全件・表示418判定・一時配布スモーク成功。未対応候補は構造検査を含み、全画面の操作網羅は保証しない。詳細は末尾の検証記録。 |
| DEV-172 GUI単体の成功証拠共有 | 完了 | GUI対象210ファイルが全件553ファイルに含まれることを照合。監査済み構造検査1件の差分再利用と指紋失効を確認した。DEV-182の測定を完了し、必須GUI検証は省略しない。 |
| DEV-173 GUI変更影響の選択 | 完了 | 共有CSS、翻訳、IPCの期待テストと選択理由を合成評価し、全件復帰を確認した。CSSの対応漏れ1件を修正した。 |
| DEV-174 未知変更の全件復帰 | 完了 | 削除・未登録変更・未確定の実行時ロードの全件復帰を合成評価7件と実行器で確認。監査済み境界の内容変更時も全件へ戻す。 |
| DEV-175 配布成果物の同一性確認 | 完了 | 標準配布先の実パス、Windows GUI・x64実行形式、ソース472ファイルの収録指紋を確認した。実行ファイルとasarのSHA-256を記録し、必須再ビルドと配布スモークも成功した。 |
| DEV-176 ソースと配布の受け入れ対応 | 完了 | 同じ表示スモークをソース版と配布版で実行し、418検査が成功した。機能別の共通検査と配布固有の確認を下記に対応付けた。 |
| DEV-148 ワークフロー品質比較 | 保留 | 同一モデルで構造化出力と全工程完走を比較する 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 |
| DEV-178 静的解析の実行内再利用 | 完了 | 操作経路一覧のHTML索引を実行内で共有する。実画面の要素位置を逐次走査と照合し、返却配列の変更が索引へ影響しないことを確認した。 実依存探索テストの7ソースで逆依存表を共有した。逐次3反復で従来943・907・883 ms、共有126・127・126 ms。選択結果は全例一致。外部負荷は統制していない。Windows通常3,540成功・5スキップ。 外部参照先も同じ表へ登録し、実検査16パスの結果を個別構築と照合した。逐次3反復は従来2126・2032・2065 ms、共有127・124・130 msで全結果一致。単独の履歴台帳参照が欠けた初回は失敗し、登録を修正した。外部負荷は未統制。 GUI操作一覧では固定Renderer資料の同一フォーム送信経路を再利用した。静的GUI検査3反復の中央値は約1,267 msから1,003 ms。別の合成資料は再利用しない。外部負荷は未統制。Windows通常3,540成功・5スキップ、リンク5成功。 GUIスモーク契約の不変な製品・検証ソースをテストファイル内で一度だけ読み取る。UTF-8のローカル固定ソースに限定し、他の読取りは共有しない。112件を前後各3回実行し全成功。中央値293.3 msから288.1 msで、外部負荷未統制のため時間差の帰属は保留。Windows通常3,546成功・5スキップ、GUI 1,169成功。 移行台帳の宣言索引を検証内で共有。993参照・276ファイルで旧照合との不一致0件。代表3検査の逐次3反復の中央値956 msから735 ms。外部負荷は未統制。Windows通常3,548成功・5スキップ。 |
| DEV-179 状態条件待機への移行 | 完了 | ホバーは矩形と遷移、メニューは開閉・配置、引用は入力イベント、取消は遅延応答の完了、マイクは最初の音声サンプルを待つ。表示GUIの引用失敗はElectron入力のクリック回数未指定を特定して修正。Windows通常・リンク専用・GUI・配布スモークが成功した。条件付き再読取と実時間の検査は維持する。 分岐は親セッションIDと選択状態、モデル比較は保存候補と描画の両方を待つ。翻訳ステータスへの依存を除去した。再起動結果の書込み途中のJSONは期限内に再読取りする。Windows通常3,539成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布スモーク418検査成功。配布初回更新は実行中アプリのロックで失敗し、利用者による終了後に成功。win32 x64の483ファイル照合成功。 |
| DEV-180 取消後の遅延応答検証 | 完了 | フォーカス参照を共有再試行の終了まで保持する修正を追加。関連会話検索、要約生成、回答改訂、Web検索設定の遅延応答を検査した。メディア画面の閉鎖・再表示で旧結果が上書きする経路を修正。プロンプト部品と履歴の保存・復元中は取消と二重送信を防ぎ、失敗後に再操作できることを検証。関連会話検索の固定遅延を除去。Windows通常3,501成功・5スキップ、リンク5成功、GUI 1,158成功、表示・配布スモーク成功。ほかの取消・保存経路の照合は残る。 知識メモと個人メモリの保存中の取消・二重送信を防止し、失敗後の取消を検証した。Windows通常3,507成功・5スキップ、リンク5成功、GUI 1,160成功、表示・配布スモーク成功。Windows x64配布482ファイル照合成功。 モデル比較画面の接続設定がセッション切替・新規表示後に遅延到着する経路を修正した。Windows通常3,508成功・5スキップ、リンク5成功、GUI 1,161成功、表示・配布スモーク成功。Windows x64配布482ファイル照合成功。 共有したホバー標本の欠測・誤ったヒットを拒否するテストを追加した。Windows通常3,515成功・5スキップ、リンク5成功、GUI 1,163成功、表示・配布スモーク成功。Windows x64配布482ファイル照合成功。 Windows通常3,519成功・5スキップ、リンク5成功、GUI 1,164成功。表示スモークは初回失敗、再実行成功。初回の原因は出力省略により未特定。配布スモークとWindows x64配布482ファイル照合は成功。 共有ツールチップを操作メニューのホバー監査から分離し、開いた操作メニューの識別子を診断する。設定タブのポインターをChromium入力へ移し、OSフォーカスに依存する送信を減らした。英語検索案内の検証失敗と狭幅表示失敗を修正した。Windows通常3,524成功・5スキップ、リンク5成功、GUI 1,167成功、表示・配布スモークと482ファイル照合成功。配布初回のセッション切替失敗は再実行成功、個別原因は未確定。 モデル比較の最終会話読取り中の取消後に保存へ進む競合を再現して修正した。初回会話・設定の読取り後にも取消を確認し、後続呼出しと保存の抑止、実行枠の解放を検証した。Windows通常3,542成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布418検査成功。win32 x64配布483ファイル照合成功。 回答改訂の保存前再読取り中に取消しても保存される競合を修正。保存開始後の取消は成功と報告せず、保存失敗時は再試行可能にする。明示的な応答解放を使う2テストを追加。Windows通常3,544成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布418検査と配布483ファイル照合成功。 会話索引の最終プロファイル照合中の取消後に書込みや再予約を行う競合を修正。明示的な照合解放で検証。Windows通常3,545成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布418検査成功。win32 x64配布483ファイル照合成功。 会話実行のロック取得待ち中に停止した依頼が保存される競合を修正。ロック解放を確認し、依頼保存と実行を抑止する。Windows通常3,546成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布スモークと標準配布照合成功。 再試行の基準照合を明示的に解放し、照合中の取消後に実行中へ戻らないことを検証。Windows通常3,547成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布スモークと標準配布照合成功。 取消後に実行先が回答を返す場合の保存抑止を明示的な応答解放で検証。取消と遅延回答の変異を全件・変更選択の双方で検出した。 会話索引の保存準備中の停止で旧書込みが確定する競合を再現。取消信号を索引保存と原子的置換へ渡し、rename開始前の取消では所有一時ファイルを清掃する。開始後は置換結果を待つ。停止・信号伝播・一時ファイル清掃を検証。Windows通常3,555成功・5スキップ、リンク5成功、GUI 1,171成功、表示・配布スモーク成功、win32 x64の483ファイル照合成功。 追加の遅延応答検証で翻訳・文章補完・追加候補・要約の取消後の応答返却と保存を抑止した。作業領域索引の保存にも取消信号を伝播し、保存準備と状態読取の停止を検証した。会話の確定後は確定済み回答を保持し、復帰点の追加関連付けを抑止する。Windows通常3,688成功・5スキップ、リンク5成功、直近のGUI全件・表示・一時配布スモーク成功。 |
| DEV-181 全件監査の実行条件 | 完了 | 局所・最終・GUI・配布・失敗時の検証条件を証跡資料に整理。必須コマンドと許可境界の資料契約を検証した。 |
| DEV-186 代表検査と全件の比較 | 完了 | 共有CSS、セッション誤配送、共有ホバー・個別例外、広域・兄弟移動の合成変異を比較した。代表検査が見逃した個別・兄弟移動は全件側に残す。所有・選択・保存の軽量検査も維持し、Windowsの非表示・表示・配布検証が成功。未試験の変異まで検出を保証しない。 |
| DEV-001 既存GUIテストの非表示実行への移行 | 対象外 | 残る移行作業をユーザー指示で廃止。既存のWindows検査は維持 |
| DEV-002 現行状態の再監査と移行証跡 | 対象外 | 残る依存監査をユーザー指示で廃止 |
| DEV-003 Windows配布版の通常権限GUI受け入れ | 対象外 | 残る独立起動・実モデル確認をユーザー指示で廃止 |
| DEV-004 Node/Electron移行差分 | 対象外 | 残る実環境・機能同等性確認をユーザー指示で廃止 |
| DEV-005 Core信頼性評価 | 対象外 | 残る独立評価・実モデル品質改善をユーザー指示で廃止 |
| DEV-006 OS別CIと旧基盤整理 | 対象外 | 旧基盤撤去後の他OS・遠隔CI確認をユーザー指示で廃止。Windows検証を継続 |
| DEV-007 RAGの段階的な開発 | 対象外 | 残る実埋め込み・独立評価をユーザー指示で廃止 |
| DEV-008 UI設計ガイドラインと継続監査 | 対象外 | 残る全状態監査をユーザー指示で廃止 |
| DEV-009 資料の全面整理 | 完了 | DOC-001〜DOC-006の実施証拠は実施履歴に保存 |
| DEV-010 バックエンド設定のGUI拡張 | 対象外 | 棚卸し後の追加GUI実装・実モデル確認をユーザー指示で廃止 |
| DEV-011 テスト時間と資源利用の計測 | 完了 | Windowsで選択・依存解析・suite・GUI段階・証跡整理を計測。全GUI非表示段階318,683 ms |
| DEV-012 変更影響選択の精度改善 | 完了 | 合成変更6例で指定期待テストの欠落0。列挙依存の回帰テストと未知変更の全件選択を確認 |
| DEV-013 GUI検証の機能別実行 | 完了 | 設定・プロジェクト・会話・メディアの実Electron操作と全GUI検証が成功 |
| DEV-014 GUI単体と証跡整理の効率化 | 完了 | 操作経路検査の中央値5,640→1,470 ms。整理集約の成功・失敗テストとGUI単体194ファイルを確認 |
| DEV-015 依存解析の安全な再利用 | 完了 | 内容変更・追加・削除・破損テストとWindows実測3条件各3回で選択一致 |
| DEV-016 Windows総合検証と効果評価 | 完了 | 通常3,187成功・5スキップ、リンク5成功、全GUIと4機能成功。Windows x64配布ビルド成功 |
| DEV-017 追加高速化の計測基盤 | 完了 | WindowsのGUI横断33ファイルと設定検索の基準時間を確認。索引のCPU時間・最大RSSを比較 |
| DEV-018 安全な単体結果再利用 | 完了 | 純粋な2ファイルに限定。Windowsで4件の再利用と全件実行時の無効化を確認 |
| DEV-019 ケース単位の変更影響選択 | 完了 | 時間報告の変更で対象1ケースを実行。未監査変更はファイル全体へ戻す回帰テスト成功 |
| DEV-020 合成データと起動の軽量化 | 完了 | GUI契約検査で大きな不変ソースの51回読込を1回へ集約。実境界の検査は維持 |
| DEV-021 GUI待機と機能別選択の改善 | 完了 | 設定検索の描画待機を統合。機能別設定と全GUIで実DOM検査成功。共有変更は全GUIへ戻す |
| DEV-022 検査計算と診断生成の改善 | 完了 | HTML 257位置で旧方式と一致。単独測定77〜78 msから2 ms、最大RSS約40 MBから34 MB |
| DEV-023 時間回帰の監視 | 完了 | 同条件3回・33ファイルの記録を比較。増加・条件不一致・破損の単体検査成功 |
| DEV-024 Windows総合受け入れ | 完了 | 通常3,189成功・5スキップ、リンク5成功、全GUI成功。Windows x64配布ビルド成功 |
| DEV-025 共有環境の計測モデル | 完了 | 条件差・混雑・欠測・失敗・ばらつきの合成検査成功 |
| DEV-026 継続記録と分布 | 完了 | Windows通常suiteでファイル・ケース分布と遅いケースを保存 |
| DEV-027 GUI段階の記録 | 完了 | 非表示GUI成功時に6段階を保存。起動失敗も別記録 |
| DEV-028 比較と改善方針 | 完了 | 条件別報告、中央値と偏差による判定、保留と増加候補の検査成功 |
| DEV-029 保持とCI | 完了 | 所有記録の100件上限、CI提出設定、調査手順を追加。遠隔CIは未実行 |
| DEV-030 Windows受け入れ | 完了 | 通常3,197成功・5スキップ、リンク5成功、GUI単体全成功。非表示GUIは許可済み権限で成功 |
| DEV-031 台帳と選択検査の高速化 | 完了 | 台帳の読込・解析と選択集合を呼び出し内で再利用。比較と拒否テスト成功 |
| DEV-032 実行と証跡の固定費削減 | 完了 | 通常成功ログを要約し、失敗位置と例外、時間、証跡整理を維持。回帰テスト成功 |
| DEV-033 逐次検証の短縮 | 完了 | Electron Nodeの変更影響選択と全件への復帰を追加。逐次実行の対象選択と失敗時停止を確認 |
| DEV-034 安全な結果再利用 | 完了 | 会話引用の純粋テストを監査対象へ追加。指紋変更時の無効化を検証 |
| DEV-035 GUI検証の短縮 | 完了 | 機能別実行と待機を調査。実操作を要する待機は維持し、非表示GUI検証は成功 |
| DEV-036 単体検証の副作用削減 | 完了 | ダイアログと展開入力の時間待機を仮想時計へ移し、対象テスト成功 |
| DEV-037 検査計算の削減 | 完了 | 委譲操作探索の重複照合を削減。操作経路の検査条件を維持 |
| DEV-038 Windows効果検証 | 完了 | DEV-049の同一指紋5回測定と通常・リンク・GUI受け入れ成功。過去のGUI失敗は下記に記録 |
| DEV-039 静的監査の一覧共有 | 完了 | 一覧取得11回を2回に集約。3回の対象一致と静的監査テストを確認 |
| DEV-040 診断と比較の生成費用 | 完了 | 上位候補のみ識別子を生成。全件識別との一致と失敗診断を回帰検証 |
| DEV-041 GUI準備と状態待機 | 完了 | 設定配置の同期測定と選択状態確認を実装。非表示Electronで日英配置と操作証跡を検証 |
| DEV-042 逐次実行と再診断 | 完了 | 任意の履歴優先順、変更機能選択、未知変更の全件復帰と失敗時清掃を検証 |
| DEV-043 テスト準備の削減 | 完了 | CLIポート境界の純粋検査と実プロセス検査を分離。実起動の固有拒否条件を保持 |
| DEV-044 終了と清掃の費用 | 完了 | 証跡なしでは参照元列挙を省略。証跡ありの参照保持と失敗時の所有領域清掃を検証 |
| DEV-045 検査の重複整理 | 完了 | CLI境界値と実起動、Toastの仮想時計と実GUIの責務を照合。固有の副作用・拒否検査を保持 |
| DEV-046 探索と解析の計算量 | 完了 | 一覧・HTML要素索引を共有。旧解析との333位置一致と不正タグを照合 |
| DEV-047 起動と計測の費用 | 完了 | 選択・実行・分析・保存・清掃を分離。WindowsジョブのCPU・作業セット・I/Oを任意記録 |
| DEV-048 生成物と順序依存 | 完了 | 内容指紋による再利用と破損時再解析を検証。関連5ファイルを逆順実行し各38件成功 |
| DEV-049 追加案のWindows総合検証 | 完了 | 同一指紋で通常・リンク・GUIを各5回成功。資源分布・混雑・配布結果は下記 |
| DEV-050 Core専用モデルパラメータ方針 | 完了 | 実モデル比較を完了。候補は保留し、保存済み設定を維持。比較条件と結果は下記 |
| DEV-051 設定検索の左右位置 | 完了 | 検索領域の左右揃えをDOM配置監査で確認 |
| DEV-052 会話の送信キー | 完了 | Enter送信、Shift+Enter改行、変換中の入力を回帰検証 |
| DEV-053 会話日時と生成時間の表示設定 | 完了 | 日時と生成時間の個別設定、保存・初期化を確認 |
| DEV-054 ツールチップのフェードイン | 完了 | 共通ツールチップの200 ms遷移と配置を確認 |
| DEV-055 プロジェクトのセッション新規作成 | 完了 | プロジェクト操作の新規セッション作成と配置を確認 |
| DEV-056 KoboldCpp開始・停止の切り替え | 完了 | 起動・停止切替と失敗・起動中の状態をGUIで確認 |
| DEV-057 送信ボタンのホバー配色 | 完了 | 送信操作のテーマ別状態色とコントラストを確認 |
| DEV-058 依頼パネルへの報告混入 | 完了 | 依頼と回答の分離を保存・再表示経路で確認 |
| DEV-059 依頼入力欄の補助ボタン配置 | 完了 | 入力補助操作の下配置と狭い幅での配置を確認 |
| DEV-060 セッション名の左端揃え | 完了 | プロジェクト名とセッション名の揃えを確認 |
| DEV-061 プロンプト検査結果の表示 | 完了 | 検査可能な依頼の操作行と結果表示を確認 |
| DEV-062 回答とワークフロー詳細の幅 | 完了 | 回答全幅、依頼75%上限、展開詳細の幅を確認 |
| DEV-063 検索可能プルダウンの共通化 | 完了 | 検索可能な共通選択欄の候補・操作・表示を確認 |
| DEV-064 セットアップの既定モデル | 完了 | 3モデルの取得・ハッシュ・形式・永続配置と実KoboldCpp生成・文字起こし・埋め込みを確認 |
| DEV-065 画面言語の選択肢 | 完了 | 日英の言語選択、保存と画面表示を確認 |
| DEV-066 メディア添付の余白 | 完了 | メディア添付の共通操作と配置を確認 |
| DEV-067 添付解除ボタンの右端揃え | 完了 | 添付解除の右端揃えと対象解除を確認 |
| DEV-068 プロジェクト作成アイコンの位置 | 完了 | 新規プロジェクトと既存ボタンのアイコン配置を確認 |
| DEV-069 Web検索ボタンの不具合 | 完了 | Web検索のクリックから設定・検索画面への経路を確認 |
| DEV-070 メディア処理ダイアログ | 完了 | メディアダイアログの画像・音声入力と閉じる操作を確認 |
| DEV-071 回答の続きを生成するボタン | 完了 | 続き生成の実行可能条件と送信右側の表示を確認 |
| DEV-072 依頼と回答の操作行 | 完了 | 依頼・回答の操作行、折り返しと操作順を確認 |
| DEV-073 会話末尾への移動ボタン | 完了 | 末尾移動の条件付きオーバーレイと視認性を確認 |
| DEV-074 時刻と生成時間のホバー表示 | 完了 | 時刻のホバー・フォーカス表示設定と既定値を確認 |
| DEV-075 ワークフロー詳細の表示設定 | 完了 | ワークフロー詳細の表示設定と再表示を確認 |
| DEV-076 プロンプト検査の共通設定 | 完了 | 全体共通のプロンプト検査設定と条件付き操作を確認 |
| DEV-077 会話のコンテキストメニュー | 完了 | 依頼・回答・セッションメニューの共有状態表示を確認 |
| DEV-078 一時チャットの配置 | 完了 | 最近のセッション直下の一時チャット操作を確認 |
| DEV-079 サイドチャットの起動位置 | 完了 | セッションメニューからのサイドチャットと文脈保持を確認 |
| DEV-080 チャットダイアログの共通化 | 完了 | 共通ダイアログの固定ヘッダー、入力、閉じる操作を確認 |
| DEV-081 既定のプロジェクト名 | 完了 | 新しい既定名と既存設定の保持を確認 |
| DEV-082 KoboldCpp候補調査ボタン | 完了 | 候補調査の文字ラベルと操作を確認 |
| DEV-083 GUI検証の詳細計測 | 完了 | 段階別時間・CPU・RSSと失敗時の記録を確認 |
| DEV-084 GUI待機の整理 | 完了 | 描画遷移と実スクロールを条件待機へ変更。録音時間と失敗期限を維持 |
| DEV-085 GUI呼出しの集約 | 完了 | プロジェクト配置判定とaccordionを一呼出しに集約。判定失敗時は操作しない |
| DEV-086 画面遷移の整理 | 完了 | 共通設定切替で保存と復元を待機し、開閉固有の検査を維持 |
| DEV-087 寸法変更の集約 | 完了 | 拡大率とメニュー配置をまとめ、実寸と復元をGUIで確認 |
| DEV-088 合成データの再利用 | 完了 | 機能別実行内で合成プロジェクト・Sessionを共有し終了時に清掃。破壊操作は専用対象を使用 |
| DEV-089 重複監査の整理 | 完了 | 日本語・英語の操作監査を共通実装へ集約。テーマと寸法の個別検査は維持 |
| DEV-090 GUI変更影響選択 | 完了 | 設定モデル項目の変更を設定検査へ対応。共有・不明・削除は全GUIへ戻す |
| DEV-091 英語表示起動 | 完了 | 全体時間に別起動を含む。起動時設定に依存するため独立起動を維持。英語単独時間は分離していない |
| DEV-092 失敗時の限定診断 | 完了 | 機能別実行と失敗項目名の診断を追加。最終受け入れは全件で確認 |
| DEV-093 DOM検索の再利用 | 完了 | 配置監査内だけ要素の可視性と矩形を共有。次回はDOMを再取得する回帰検査成功 |
| DEV-094 配置読取の集約 | 完了 | 配置監査の一回限りの矩形取得と寸法変更後のレイアウト確定を確認 |
| DEV-095 保存確認の読取削減 | 完了 | 初期設定を共有し保存成功後の重複読取を削減。復元・拒否時の読戻しは維持 |
| DEV-096 操作監査の集計 | 完了 | 同一画面の可視性を一回取得。未操作・未検査の判定と証跡を維持 |
| DEV-097 suite準備の共有 | 完了 | 親で6 suiteを選択し子へ検証済み一覧を渡す。カタログ準備67〜92 msの観測と全件一致を確認 |
| DEV-098 合成データ量 | 完了 | 105件を101件へ削減。40件表示、追加取得、スクロール保持と末尾移動をGUIで確認 |
| DEV-099 Windows総合受け入れ | 完了 | 現行の同一指紋で通常・リンク・GUIを各2回測定。配布ビルドと配布スモークも成功 |
| DEV-100 セッション削除のメニュー配置 | 完了 | 削除メニューの共通配置、警告表示、確認とキャンセルを確認 |
| DEV-109 一時チャットボタンの幅 | 完了 | 全幅・枠線なしの回帰テストとWindows GUIスモーク成功。conversation-mode-hierarchy.test.js と ui-polish-followup.test.js。 |
| DEV-110 一時チャットの閉じる操作 | 完了 | 共通ダイアログと初期フォーカス時のツールチップ抑制、再フォーカス・ホバー・閉鎖後の復元を検証。tooltip-host-lifecycle.test.js とWindows GUIスモーク成功。 |
| DEV-111 セッション操作の配置 | 完了 | セッション行の新規作成とメニューを共通表示条件へ統一。共有CSSとセッション操作の回帰テスト、Windows GUIスモーク成功。 |
| DEV-112 参考情報の操作統合 | 完了 | 添付と参考情報の操作順を conversation-mode-hierarchy.test.js で検証。Windows GUIスモーク成功。 |
| DEV-113 送信時の入力欄クリア | 完了 | 送信受理時の入力クリアと失敗時の下書き復元をWindows GUIスモークで検証。送信前の拒否と順番待ちは既存回帰テストを含む通常suiteで確認。 |
| DEV-114 回答報告の重複表示 | 完了 | 最終回答と同一の報告を重複描画しないこと、生成中・失敗・履歴の回帰テストが成功。conversation-rendering.test.js とWindows GUIスモークで確認。 |
| DEV-115 会話時刻表示の安定化 | 完了 | 時刻表示を無効にしても配置領域を維持する回帰テストが成功。会話描画テストとWindows GUIスモークで確認。 |
| DEV-116 ホバー時の配置安定性 | 完了 | POL-020、共有行の実矩形比較、状態別CSSの配置宣言検査を追加。Windowsで5画面の表示中の238操作を測定し矩形変化なし。証拠は runtime/ui-audit/ui-render-32ea007c-376d-43ef-858b-cdc16fe13fb2.json。非表示要素と未開のダイアログは継続監査対象 |
| DEV-117 最近のセッション操作 | 完了 | 最近のセッションとプロジェクト配下の共通操作、メニューと対象選択を回帰テストおよびWindows GUIスモークで確認。 |
| DEV-118 グループ内の操作順 | 完了 | POL-018に使用頻度・重要度順を明記。添付・参考情報の順序、セッション行の操作順と狭幅配置を回帰検証 |
| DEV-119 設定テストの実行順 | 完了 | 表示・アプリケーション・モデル接続・生成・コマンド設定を依存順に検証し、全タブの確認は実際の左メニュー順に走査する。設定表示の差分GUI検証と全GUI検証が成功。局所検証の検索は代表操作に限定し、検索実装変更は全件へ戻す。 |
| DEV-149 性能と資源比較 | 保留 | 速度、起動時間、RAM・VRAMを比較する 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 |
| DEV-137 条件待機の共通化 | 完了 | 設定タブと行ホバーで状態待機を共通化した。即時評価、読取中の通知、期限、取消、読取失敗、購読解除を検証した。Windows通常3,410成功・5スキップ、リンク5成功、GUI通常1,139成功と非表示・可視・配布スモークが成功した。 |
| DEV-150 付随機能の比較 | 保留 | 画像・音声・埋め込みの利用経路と代替構成を確認する 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 |
| DEV-151 既定変更の判断資料 | 保留 | 比較証拠とリスクから採否の推奨をまとめる 2026年12月24日の指示により後回し。比較用の別バックエンドと実測の許可・環境が揃い、優先作業後に再開する。 |
| DEV-220 関連箇所の取得 | 完了 | 実索引と検索の合成4例で全取得量、関連取得量、欠落、失効、拒否、時間を比較。変更・削除・拒否で古い結果は0。未変更例は内容2,109バイトに対し29バイト、付加情報込み666バイト。トークン実測と実課題の取得漏れは未確認。 2026年12月24日、許可済みGemma-4のTokenizerで合成4例と限定製品ソース3検索を測定した。製品ソース全取得58,791トークンに対し関連取得1,564、1,471、1,371。指定根拠の欠落・失効は0。合成未変更は266対237トークン、変更267対224。削除・拒否で旧内容は返さない。記録はruntime/koboldcpp/measurementsの4f3e87a4。ユーザーの実課題データは読み取っておらず、一般化の範囲は限定集合に限る。 |
| DEV-221 部分差分 | 完了 | 実変更アダプターとメモリ内合成領域で部分差分と全置換を比較。200行の同一成果で操作JSONは2,132対176バイト。基準不一致、不正差分、途中書込失敗時の復元を確認。生成トークンと再生成込みの実モデル時間・品質は未確認。 2026年12月24日、同一200行を実Executorとメモリ内変更アダプターで各3反復した。操作形式を制約した比較で全置換3/3成功、部分差分0/3成功。全置換は各1呼出し・出力1903トークン、部分差分は各2呼出し・合計671〜682トークンで再試行後も不正差分として拒否。時間は全置換30.7〜90.0秒、部分差分10.6〜32.2秒。外部負荷を分離できないため時間は参考値。部分差分の優先採用は見送り、既存の検証と全置換を維持する。記録はruntime/koboldcpp/measurementsのe7ddd125。 |
| DEV-142 実時間が必要な待機 | 完了 | 別プロセスのロック失効は実際の更新時刻と期限を使い、競合中の未完了は観測期間を設けて検査する。音声はサンプル取得通知へ移行した。音声合成の音声一覧とプロセス終了は条件付き再読取を維持する。 |
| DEV-229 観測に基づく行動 | 完了 | 注入した読取ポートの結果を次の判断へ渡す逐次合成評価を追加。対象外、拒否、重複、予算、途中取消を検査し、書込みは承認経路へ戻す。実課題での追加調査の品質・費用比較は未確認。Windows通常3,481成功・5スキップ。 固定した実ソースの観測で次の読取を選び、全件調査3読取・9,123 bytesに対して逐次2読取・6,794 bytes。判定一致、書込みは承認要求、出典2件。時間は単回で逐次側がわずかに遅く、モデル利用量は欠測。一般の実課題品質は未確認。再現は node scripts/check-observed-source-actions.js。 |
| DEV-230 影響追跡 | 完了 | 指定された合成ソースだけで関数・設定識別子の候補参照と逆依存テストを追跡する。既知の関数から利用元とテストへの到達、動的参照と欠落識別子が未確定になること、不正識別子の拒否を検証した。文字列による誤候補と実課題での検出能力は未確定。 |
| DEV-231 検証選択 | 完了 | Windowsで合成変更10件の選択評価が成功。さらに合成関数の変異4例を実行し、全件と選択の両方で4例を検出した。局所2例は4件中1件、共有・動的参照は全件に復帰した。実課題の検出能力と利用量の比較を残す。 2026年12月24日、実製品の証拠保持処理に所有確認の変異をメモリ内で適用し、全件と選択を3反復比較。失敗証拠は3/3一致し、全件の中央値12,627ms、選択4,467ms。全体負荷が高く外部負荷の帰属はできないため時間改善の採用判断は保留。CommonJSの読込に介入しない変異注入へ修正した。記録はruntime/dev231-selection-fixed.log。共有・動的参照の全件復帰と最終必須検証を維持する。 |
| DEV-232 構造化出力 | 完了 | 実ロール実行器と合成通信で対応・部分対応・非対応を比較。対応は1呼出し、部分対応は契約拒否後1再試行で成功、非対応は不正JSONを2回拒否した。実接続先の対応、品質・時間・利用量の比較は未確認。 許可済みGemma・KoboldCpp 1.125.1で同じ合成ロールをschema・object・text指定で逐次実測。schemaとobjectは各1呼出しで妥当JSON、25出力トークン、613/484ms。textは2応答とも生JSON不正、ローカル修復を含む2呼出しで受理、61出力トークン、1,006ms。単一課題の指定方式比較でありサーバー内部の制約実装や一般品質は未確定。既定は維持。証拠 runtime/koboldcpp/measurements/*workflow-structured-output*baa5c5c9*。初回計数ポートと単調時計の接続不足を修正し再測定。 |
| DEV-235 実行前確認 | 完了 | 接続・ツール・許可・容量の読み取り専用観測を注入し、必須条件の不足と未確認を区別する評価器を追加した。観測失敗・取消・状態変化・不正入力を検証した。実コマンド方針の変更後、実行時の再検査が古い許可を拒否する。合成領域の実ファイルシステム容量と接続未確認の区別を検証した。明示診断 npm run workflow:preflight で指定領域の実容量を確認できるようにした。明示診断に渡されたコマンド方針とタスク承認指紋も照合する。方針変更時の拒否を検証した。指定ツールファイルの存在・アクセスも明示診断できる。実行可能性とモデル接続の実観測は未確認。 許可済みGemmaとKoboldCpp 1.125.1で生成なしのトークナイザー接続、実行物、容量を観測し準備完了。所有プロセス停止・合成領域清掃成功。証拠は runtime/koboldcpp/measurements/*workflow-preflight*ab5b722c*。初回の非昇格実行は清掃EBUSYで失敗し、権限付きの所有プロセス実行で成功した。 |
| DEV-237 検証済み手順の再利用 | 完了 | タスク定義・現在条件・確定履歴の版、定義、環境、入力、権限を照合する合成8例を評価。一致1例のみ候補とし、無条件再利用で誤候補となる7例を再確認へ戻した。検証出典、後続変更、欠測・失敗も検査し、操作許可の発行は0件。対象4テスト成功。実課題での時間短縮効果は未確認。 |
| DEV-238 仮説比較 | 完了 | 出典のある記録だけで支持・反証・矛盾を分類し、欠測と予算超過では結論を保留する合成評価を追加。4例で通常7検査に対し予算内6検査、誤結論0、打切り1例。実課題の時間・利用量・検出能力の比較は未確認。Windows通常3,478成功・5スキップ、リンク5成功。 固定した実ソースの3組を逐次比較し、通常12読取・33,230 bytesに対し対象限定6読取・16,615 bytes。2組一致、1組は未検査の反証を落とし結論が変化した。単回時間を計測し、モデル利用量は欠測。限定方式は採用せず、実行時の因果や一般品質は未確認。再現は node scripts/check-hypothesis-source-cost.js。 |
| DEV-239 反例生成 | 完了 | 固定した整数・小数境界の合成5課題で通常検査0件、生成検査5件の不具合を検出し、正常対照の誤検出0件、追加18検査を確認した。生成・通常検査・生成検査の時間を別々に計測し、欠測と逆行は欠測とする。検証は固定した純粋関数のみをメモリ内で実行する。対象7件とWindows通常全件成功。記録  bdee43a8-fc74-4dc8-9c66-8322feca4a18。実課題での費用・検出能力は未確認で、一般的な効果は主張しない。 |
| DEV-240 確信度の校正 | 完了 | 開発集合だけで質問閾値を選び、保留集合で誤答・質問・安全上の拒否・Brier値・費用を比較する合成評価を追加。4件ずつでは保留集合の誤答1件、質問2件で標本不足。安全条件は閾値で解除しない。実課題の独立評価は未確認。 DEV-224の成果採点器とDEV-226の確認判断を使い、別々の合成開発8件・保留8件を評価。閾値0.63で保留の誤答1件・質問4件、常時回答は誤答3件、費用0.225対0.4。安全上の拒否1件は維持した。少数の固定候補と合成確信度のため実モデルへの一般化と閾値の採用は未確認。対象4件成功。 |
| DEV-276 エージェント権限管理の共通基盤 | 完了 | 三階層判定、期限付き承認・取消・監査と複合実行の再照合を実装。外部・MCP・管理操作を対象別に制御し、隔離不能なstdioを拒否。Windows通常4,273件成功・7スキップ、リンク7件成功。 |
| DEV-277 エージェント権限の設定と承認画面 | 実施中 | 階層別設定・プリセット・承認・取消・監査・会話提案を実装。実DOMと配布はElectron起動失敗2147483651のため未確認。 |
| DEV-319 設定の検索と参照 | 完了 | DEV-219完了。Domain/Applicationに許可済みカタログだけを検索し、現在値・初期値・制約・依存関係・適用範囲・時点・変更可否を読み取り専用で返す縦切りを追加。日英カタログを追加し、会話ワークフローの関連参照を一時的な実行設定として各ロールの読み取り専用コンテキストへ渡す。Domainで秘密・認証・起動引数を含むパスを強制拒否。認証トークンの拒否は維持し、snake_caseとcamelCaseの認証キーを拒否しつつ`max_tokens`・`trigger_tokens`等の数値設定を検索できる境界を検査。信頼済みRenderer専用IPCと既存設定検索への結果表示を接続し、非同期結果の逆転防止とテキスト描画を回帰検査。GUI設定18項目、安全な全体設定17項目、範囲を制約できる数値モデル設定9項目と思考モードを日英定義。Web検索の結果数制約はApplicationの1〜10件と一致させる。モデルの数値制約はDomainルールとの一致を検査する。最大生成トークンとWeb検索結果数の検索語から該当入力へ移動する対応を追加し、非表示スモークに値・描画確認を追加。endpoint・認証値の漏えい拒否を回帰検査。通常設定の全リーフを参照可能カタログか明示除外のいずれかに分類する契約を追加。ユーザーパス、任意文字列、endpoint、モデル識別子、停止文字列は値の読み出し対象に含めない。2026年12月24日、Windows通常4,152成功・7スキップ（e6a53801-86c7-4f8c-aa9f-c21edc3694fc）。 2026年12月24日、検索結果を固定領域から分離し、対象の表示と復元を実DOMで確認。表示設定の連続保存は各保存完了を待つよう修正した。Windows通常4,153成功・7スキップ（8b186ccd-8ed3-4d14-a4f5-3dba81e19655）、リンク7成功（d4a0ca53-fbe2-432b-8c3e-0f7454051d72）、GUI 1,397成功（a299761b-d1d3-4ee9-ba71-77824a5af31c）、非表示成功（a656f687-390a-4754-8a13-de244927926c）。可視・配布スモーク各422項目成功。Windows x64、Electron 45.6.1の標準配布ビルド成功。 |
| DEV-320 会話からの設定変更と復元 | 実施中 | 確認付きの設定変更・初期化・履歴復元と競合検査を実装。関連448件成功。非表示Electronが2147483651で起動失敗し、実DOMと配布は未確認。 |
| DEV-321 設定操作の権限と自動適用 | 候補 | DEV-320・DEV-276・DEV-277完了後、操作別の権限、専用確認、事前許可の失効と自己昇格の防止を検証する。未実施。 |
| DEV-322 設定の適用範囲と一時変更 | 候補 | DEV-321完了後、依頼・セッション・プロジェクト・全体の実効値と解除を検証する。未実施。 |
| DEV-323 設定診断と生成設定プリセット | 候補 | DEV-321完了後、設定の矛盾と資源制約を診断し、改善案とプリセットの適用・復元を検証する。未実施。 |
| DEV-324 実測に基づく設定の自動調整 | 候補 | DEV-322・DEV-323完了後、同一条件で変更前後を比較し、一時調整の解除と失敗時の復旧を検証する。未実施。 |
| DEV-278 汎用作業ロールと既存ロールの拡張 | 候補 | 既存14ロールの改善と汎用8候補の比較を段階8に登録。未評価。 2026年12月24日の指示により後回し。他の優先作業後、対象ロールの契約と比較条件を確認して再開する。 |
| DEV-275 セッション目標と目標達成モード | 実施中 | 目標管理、評価、個別上限と停止・再開、自動依頼、明示した根拠対応と結果通知を実行時に接続。追加指示の明示保存と評価の基盤を実装。未統合候補 32c20e2f に取消・未保存時の拒否・確定・再表示のGUI検査を追加し、関連41件成功。非表示Electronは起動時2147483651。実DOM・配布と許可済み実モデルの複数依頼検証は未確認。 |
| DEV-279 品質と判断を支援するロール | 候補 | 品質・判断・文脈管理の5候補の比較を段階8に登録。未評価。 2026年12月24日の指示により後回し。他の優先作業後、対象ロールの契約と比較条件を確認して再開する。 |
| DEV-280 高度な自律実行を支援するロール | 候補 | 残る12候補の独立化の要否判定を段階8に登録。未評価。 2026年12月24日の指示により後回し。他の優先作業後、対象ロールの契約と比較条件を確認して再開する。 |
| DEV-292 汎用バックエンド管理 | 実施中 | 管理契約、指定済み環境、外部・リモート接続と所有者照合を実装。Windows読取専用netstatで日本語CP932と空一覧を確認。所有接続の同時生成数と停止・異常終了後の解放を追跡。導入中の取得・検証・台帳保存状態を公開。管理台帳の実行物チェックサムを起動時に照合し、破損・修復必要時の自動起動を拒否。Windows通常4,402成功・7スキップ、リンク7成功。GUI純粋1,433成功、Electronは起動時2147483651。既存リスナーのPID一致と実バックエンド応答の実測は未確認。 |
| DEV-293 ハードウェアと容量の判定 | 実施中 | 容量評価、GPU観測、読取専用診断と各媒体操作直前の再測定ガードを実装。セッションの承認済みGPU照会を再検証する基盤を統合。Windows実値でRAMと両保存先を2回観測し、CPU条件の許可とGPU不明時の拒否を確認。セッション指定IPCはGUI起動失敗で未統合。実GPU照会と実媒体サービスでの接続は未確認。 |
| DEV-294 自動取得・導入・修復 | 候補 | 取得許可から検証済み環境への切替と復旧を確認する。未実施。 |
| DEV-295 モデルカタログと自動選択 | 候補 | 適合モデルと取得対象を選び、共有・再利用を検証する。未実施。 |
| DEV-296 ComfyUIとFFmpegの自動準備 | 候補 | 未導入から試験生成と再利用まで確認する。未実施。 |
| DEV-297 画像生成と編集 | 候補 | 自然言語の依頼から画像の保存と再編集まで検証する。未実施。 |
| DEV-298 会話内プレビューと成果物管理 | 候補 | 生成物の表示・保存・再生成と設定変更を確認する。未実施。 |
| DEV-299 GPU資源と生成ジョブ管理 | 候補 | 会話と並行した生成、取消、再起動時の復旧を検証する。未実施。 |
| DEV-300 動画生成と編集 | 候補 | 動画の生成・加工と再生可能性を照合する。未実施。 |
| DEV-301 音声合成と複数話者 | 候補 | 日本語朗読から複数話者の結合まで確認する。未実施。 |
| DEV-302 音楽・効果音生成 | 候補 | 用途別の音素材の生成・分離・合成を確認する。未実施。 |
| DEV-303 媒体生成用ロールと依頼の振り分け | 候補 | 必要な工程だけを選び、生成条件と実行権限を分離する。未実施。 2026年12月24日の指示により後回し。他の優先作業後、対象ロールの契約と比較条件を確認して再開する。 |
| DEV-304 品質評価と自動再生成 | 候補 | 技術検査と意味評価を分け、上限内で改善する。未実施。 |
| DEV-305 メディアギャラリー | 候補 | 検索、派生元の追跡、条件を変えた再生成を確認する。未実施。 |
| DEV-306 カスタムワークフロー | 候補 | 独自工程の登録・検査と自動選択を検証する。未実施。 |
| DEV-307 複数媒体の自動合成 | 候補 | 脚本から字幕・音声付き動画の完成まで検証する。未実施。 |
| DEV-308 目標達成モードと媒体生成 | 候補 | 複数依頼で素材一覧と実成果を照合し、停止・再開を検証する。未実施。 |
| DEV-309 複数GPUとリモート実行 | 候補 | 端末別の割当と外部送信境界を確認する。未実施。 |
| DEV-310 3Dとその他媒体の拡張 | 候補 | 共通基盤を変更せず追加できる範囲を評価する。未実施。 |
| DEV-311 実表示・配布版GUIの工程別計測 | 候補 | 両環境で準備から清掃までの時間と未計測分を特定する。未実施。 |
| DEV-312 段階別テスト実行と共通入口 | 候補 | 変更リスクから必要な検証と実行理由を提示する。未実施。 |
| DEV-313 Electronの起動・初期化費用の削減 | 候補 | 独立起動との比較で再利用できる範囲を確定する。未実施。 |
| DEV-314 入力指紋と検証証拠の再利用 | 候補 | 静的解析の共有と純粋な検査結果の再利用を検証する。未実施。 |
| DEV-315 履歴を使った実行順と負荷分散 | 候補 | 最初の失敗通知までの時間と全体の完了時間を比較する。未実施。 |
| DEV-316 配布ビルドと検証資産の差分再利用 | 候補 | 差分生成とクリーン生成の配布内容・起動結果を照合する。未実施。 |
| DEV-317 テスト性能の継続監視 | 候補 | 既存レポートに性能劣化と検出能力の比較を追加する。未実施。 |
| DEV-318 新機能のテスト負荷抑制 | 候補 | 合成検証と専用統合検証の分担を機能別に確認する。未実施。 |
| DEV-101 UI操作と監査証拠の対応 | 完了 | 5画面の代表10経路を操作契約へ対応。実行時の全操作要素監査と静的対応を区別する |
| DEV-102 UI監査の検出能力 | 完了 | 参照欠落、重複、古い指紋、期限、例外の異常系テストが成功 |
| DEV-103 GUI検証の表示と実行境界 | 完了 | 設定配置をテーマ単位で巡回。Windows非表示GUIの日英検査と通常非表示経路のフォーカス取得ゼロを確認 |
| DEV-233 並列化の評価 | 保留 |  資源負荷と重複を含めて段階評価する。 2026年12月24日、実行基盤の並列評価は他のテスト改善・機能追加を優先するため後回し。優先作業後、資源上限と並列評価の許可範囲を確認して再開する。 |
| DEV-234 モデル・ロール評価の残件 | 保留 | 許可モデルの指紋、ロール・入力・設定・機器・seedを照合する標準入力CLIを追加。3反復の品質・安全性・形式、切替時間、RAM・VRAM・トークン・再試行を比較し、外部負荷・試行の重複・欠測で保留する。複数ケースの中央値とCLIの失敗終了も検証した。入力例は `tests-node/domain/role-model-selection-evaluation.test.js`、実行は `node scripts/compare-role-model-selections.js` へのJSON標準入力を使う。合成5件とWindows通常3,862成功・7スキップ、リンク7成功。実モデルの測定と許可証拠の照合は未実施。DEV-222で残した成功する複数ケースのロール別生成予算再評価もここへ分離し、実モデル評価・ロール改善の残作業を集約する。2026年12月24日の指示により後回し。ロール別モデル比較の許可証拠と実測条件が揃い、優先作業後に再開する。 |
| DEV-106 UI監査の継続運用 | 完了 | 比較、例外期限、変更影響選択、時間記録と匿名集計の仕組みを確認 |
| DEV-131 作業分割と並行性 | 保留 | 資料取得を1回と4回の逐次取得で3反復比較し、出力量はいずれも7,931バイトだった。エージェント分割の総利用量と完遂率は未確認。委任が明示的に許可され、同条件の測定が可能になった時点で再開する。並列負荷増加は採用しない。 |
| DEV-134 モデルと推論設定の評価 | 保留 | 現在の会話からモデル・推論設定を切り替えて同条件で測定する機構が利用できない。利用可能な設定と合成課題の比較環境が提供された時点で再開する。利用者設定は変更しない。 |
| DEV-269 fast-checkの試験導入 | 候補 | JSON修復とコマンド拒否の性質を合成入力で検証し、失敗の再現性を比較する。未実測。 |
| DEV-270 dependency-cruiserの試験導入 | 候補 | 禁止依存と循環依存の検出範囲を既存検査と比較する。未実測。 |
| DEV-271 axe-coreの試験導入 | 候補 | Electronの設定画面とダイアログで追加検出と誤検出を確認する。未実測。 |


従来計画は終了。対象外9領域を分母から除くため、当時の完了率は1/1（100%）。対象外は9/10領域であり、従来の受け入れ条件を満たしたことを意味しない。

## テスト高速化の実施計画

2026-12-19のユーザー承認により実施する。目的は反復開発の待ち時間を減らし、検証漏れを防ぐことである。Windows x64を受け入れ対象とする。要求・設計方針の変更、検証の省略、外部サービス追加は対象外とする。

### 順序と受け入れ条件

| ID | 依存関係 | 実施内容と受け入れ条件 |
|---|---|---|
| DEV-011 | なし | 変更選択、依存解析、suite、GUI段階、証跡整理の経過時間を分けて記録する。合成ケースとWindows実行条件を記録し、失敗・タイムアウトを区別できる。 |
| DEV-012 | DEV-011 | 明示対応と逆依存の選択理由を確認可能にする。共有部品、間接参照、削除、未知の変更を回帰テストし、安全な広域選択を保持する。変更例で選択数と漏れを比較する。 |
| DEV-013 | DEV-011 | 会話、設定、プロジェクト、メディア等の独立したGUI操作を選択実行できるようにする。共有起動・清掃を維持し、全GUI受け入れ経路と既存の可視・配布検証を維持する。 |
| DEV-014 | DEV-011 | GUI単体の遅いファイルと重複初期化を測定して改善する。証跡整理の集約では失敗時の診断・所有範囲・CI保持を維持する。 |
| DEV-015 | DEV-012 | 内容変更・追加・削除で無効化される依存解析再利用を導入する。キャッシュ破損・不明時は再解析し、非キャッシュ選択との一致を確認する。 |
| DEV-016 | DEV-013、DEV-014、DEV-015 | Windowsで通常・リンク・GUIの各suiteを実行する。変更前後の同条件の時間、選択件数、検証結果を記録し、配布対象に影響する場合は必須テスト成功後に配布ビルドを確認する。 |

各項目はテストを先に更新する。依存関係を満たす項目を優先し、独立項目は継続する。実行対象は `npm test`、`npm run test:all`、必要な昇格付き `npm run test:all:links`、GUI変更時の `npm run test:ui` と必要な可視・配布smokeとする。

### 作業の分割と検証方法

- DEV-011では選択処理、依存解析、suite、GUI操作、整理の時間を分離する。Windows、Node/Electron版、対象件数、実行条件を揃え、複数回の中央値と失敗を記録する。資源利用は必要な範囲で測る。
- DEV-012では明示対応と逆依存の選択理由を可視化し、共有部品・削除・動的参照の合成変更を全件選択と比較する。依存を確定できない場合は広域選択を維持する。
- DEV-013では会話、設定、プロジェクト、メディアの操作と共有前提を整理し、機能別実行と全件実行を検証する。実行順序に依存する操作は分離前に状態の初期化方法を確認する。
- DEV-014では遅いGUI単体ファイルと初期化を計測し、効果のある重複だけを削減する。証跡整理は失敗時も実行し、CI保持とタイムアウトを確認する。
- DEV-015では追加・変更・削除を含む内容指紋で再利用を判断する。破損時は再解析し、冷起動・再利用時の選択一致と時間差を確認する。
- DEV-016では同一ケース集合で変更前後を比較し、時間短縮と検証範囲の維持を確認する。GUI受け入れの起動失敗は未確認とし、原因と再開条件を記録する。

2026-12-19の中間検証では通常suite 3,174成功・5スキップ、リンク専用5成功。GUI単体6 suiteは成功した。非表示Electronは起動段階で終了コード2147483651となり、GUI全体の受け入れは未達。昇格再実行は自動レビューに拒否されたため実施していない。短縮効果の同条件比較は未実施。

追加検証では通常suite 3,177成功・5スキップ、リンク専用5成功。変更選択は232ファイルで成功した。単一の合成変更例では逆依存123件が非再利用・再利用とも一致し、解析107 ms、初回保存込み144 ms、再利用46 msだった。ソース読込時間はこの比較に含まない。GUI機能別smoke、遅い単体の改善、複数回の比較は残っている。

その後、`npm run test:selection:evaluate` でWindowsの合成変更6例を検証した。共有Renderer変更で操作経路検査の欠落を検出し、ディレクトリ列挙への依存を追加した。選択件数は117、109、87、106、109、520件で、指定した期待テストの欠落は0件となった。未知の変更は全520件へ広げる。全変更の完全性を示す結果ではない。

`gui-crosscutting` の計測で操作経路検査が約5.7秒を占めた。CPUプロファイルで関数引数の正規表現の反復を特定し、宣言と引数範囲を再利用した。同一ソース・同一Windows環境で元実装と変更後を交互に3回実行し、中央値は5,640 msから1,470 msになった。合成読込とNodeテスト実行を含む測定である。全GUI時間の短縮率は未確認。

依存解析の3条件各3回の中央値は、非再利用128／116／114 ms、初回保存167／159／160 ms、再利用45／43／42 msだった。全9比較で選択結果は一致した。ソース読込は332 msで別計測した。実作業ツリーの `npm test` は233ファイルを選択し、再利用前後で一致した。

2026-12-19の追加検証では、ユーザーの昇格許可に基づき既存の実行許可機構で全GUI検証が成功した。設定検索の機能別実行に全件実行と同じ動きを減らす設定を加え、失敗検査名を報告するようにした。設定・プロジェクト・会話・メディアの実操作はそれぞれ成功した。機能別の段階時間は設定約25.6秒、プロジェクト約3.1秒、会話約1.2秒、メディア約1.9秒だった。共有起動時間はこの段階時間に含まれない。

修正後の `npm run test:all` は3,187成功・5スキップ、`npm run test:all:links` は5成功、`npm run test:ui` は成功した。全GUIの非表示段階は318,683 msだった。Windows x64、Electron 45.6.1の `npm run package:desktop` は、GitHubの名前解決失敗後にインストール済みの同一版から作成したローカルZIPを使用して成功した。標準配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。一時ZIPは清掃した。

同条件の短縮効果は操作経路検査と依存解析の比較で確認した。全GUIの変更前の同条件測定はなく、全GUIの短縮率は算定していない。可視・配布GUI起動は今回の変更が既存UI操作を変更しないため未実施とした。

リスクは動的依存の選択漏れ、GUI共有状態の分離失敗、キャッシュの陳腐化、証跡消失である。不明な依存は広域検証へ戻し、所有範囲と権限境界を守る。安全性の回帰、権限拒否、要求との衝突では該当作業を保留し、再開条件を記録する。完了は各受け入れ条件の観測結果を根拠に判定する。

## 追加テスト高速化の実施計画

ユーザーは追加案を承認した。目的は反復検証の待ち時間と重複処理を減らすことである。並列度、CPU・GPU・メモリの負荷を増やす方式は対象外とする。最終受け入れの全件実行、リンク専用権限、実GUIの検査条件は維持する。関連する要求は REQ-008、REQ-009、REQ-010、設計方針は POL-008、POL-009、POL-010、POL-013、POL-014 である。

| ID | 依存 | 作業と受け入れ条件 |
|---|---|---|
| DEV-017 | なし | Windowsで既存の時間情報を整理し、対象件数、実行条件、時間と資源の基準を記録する。 |
| DEV-018 | DEV-017 | 明示指定の純粋な単体テストのみ成功結果を再利用する。依存・環境・設定・実行規則の変更、破損、失敗時は再実行し、全件実行は再利用しない。 |
| DEV-019 | DEV-017 | 明示対応が確認できるケースだけ変更選択を細分化する。未対応・共有・動的依存はファイルまたは全件に拡大し、期待ケースの欠落がないことを検証する。 |
| DEV-020 | DEV-017 | 計測で確認した重い合成データ、実ファイル、子プロセスの重複を縮小する。境界値・拒否・実境界検査を維持する。 |
| DEV-021 | DEV-017 | 固定待機の状態待機化と変更に応じたGUI機能選択を行う。共有・不明変更は全GUIへ拡大し、実DOM検査を維持する。 |
| DEV-022 | DEV-017 | 遅い検査の総当たりと成功時の不要な診断生成を減らす。失敗時の情報と検査結果の一致を確認する。 |
| DEV-023 | DEV-017 | 既存の時間記録から同条件の増加を検出する。測定条件が異なる場合や記録不足では判定を保留する。 |
| DEV-024 | DEV-018〜023 | Windowsで通常・リンク・全GUI検証を実行し、変更前後の時間、選択一致、資源利用と残る制約を記録する。 |

テストを先に追加する。開発中は安全な範囲で差分検証を用い、最終検証は `npm run test:all`、別実行の `npm run test:all:links`、`npm run test:ui` を用いる。GUI製品動作の変更時は必要な配布ビルドも確認する。キャッシュの誤再利用、検査欠落、資源増加が判明した場合は該当最適化を無効化して原因を調べる。外部通信やユーザーデータは使用しない。

### 追加高速化の検証記録

Windows x64、Node v22.15.0、Electron 45.6.1で検証した。既存の並列度を増やしていない。結果再利用は監査済みの純粋な2ファイルだけを対象とし、内容・実行規則・環境の指紋が変われば再実行する。実測では対象4件が2回目に再利用された。全件実行とリンク専用は結果を再利用しない。

時間報告補助の明示変更では、5ケースを含む対象ファイルから関連1ケースを選択した。未監査の変更は全ファイルへ戻す。GUIの自動選択は検査対象全体を機能別実行で確認できる設定・メディア補助だけを対象とする。共有補助や未確認の変更は全GUIを実行する。

HTML要素の旧方式と索引方式は257位置で結果が一致した。交互3回の時間は旧77〜78 ms、新2 ms、最大RSSは旧約40 MB、新約34 MBだった。CPU時間は旧62〜78 ms、新は計測分解能未満だった。これは索引単独の結果である。

設定検索の実GUI段階は以前の1回22.103秒、変更後の1回14.280秒だった。全GUI段階は以前318.683秒、今回330.005秒で、全体短縮は確認できていない。環境変動を含む単発比較であり、全体のCPU・最大メモリの非増加は未保証である。キャッシュには小規模なローカル読書きが加わる。

時間回帰比較は同条件の3回以上を要求し、条件・対象・成功状態が違う場合は保留する。WindowsでGUI横断33ファイルを3回計測し、同一記録の比較と単体の増加・条件不一致検査を確認した。

最終検証では `npm run test:all` が3,189成功・5スキップ、`npm run test:all:links` が5成功、`npm run test:ui` が成功した。非表示GUI段階は329.933秒だった。Windows x64、Electron 45.6.1の標準配布ビルドはローカルの同一版Electronから作ったZIPを使用して成功した。一時ZIPは清掃した。可視・配布GUI起動は未実施である。

## 共有環境でのテスト時間の継続改善

目的は外部処理と資源を共有するWindowsで、時間分布の変化を継続的に把握し、改善対象を選ぶことである。計算資源を増やす並列化、専有環境の要求、追加の定期実行、外部サービスは対象外とする。REQ-010とPOL-008〜010の検証方針を維持する。

| ID | 依存関係 | 作業と受け入れ条件 |
|---|---|---|
| DEV-025 | なし | 実行条件、単調時計、境界時点の資源情報、欠測・失敗・ノイズを区別する。合成データで判定を検証する |
| DEV-026 | DEV-025 | 既存Node.js実行から分布と遅いケースを記録する。記録失敗はテスト結果を変更せず警告する |
| DEV-027 | DEV-025 | 既存GUI検証の段階時間を記録し、取得不能・失敗を成功扱いしない |
| DEV-028 | DEV-026、DEV-027 | 条件一致、十分な観測数、ばらつきを考慮して比較する。回帰候補と保留理由を報告する |
| DEV-029 | DEV-026 | ローカル保持上限、CI証跡、基準更新と調査手順を明記し、所有外のデータを変更しない |
| DEV-030 | DEV-028、DEV-029 | Windowsで通常・リンク専用・GUI検証を実行し、記録と判定を確認する |

境界時点のCPU情報はシステム全体の混雑の参考値であり、外部処理の使用量を特定できない。CPU情報の欠測、条件差、少数標本、ばらつきの大きい比較は保留する。失敗とタイムアウトは時間比較から分離する。共有負荷を理由に失敗を無視しない。基準の自動更新は行わず、調査結果を確認して更新する。

2026-12-19のWindows検証では、通常suiteは3,197成功・5スキップ、リンク専用は5成功だった。GUI単体は全成功。通常権限の全GUIコマンドはElectron起動時に2147483651で失敗し、許可済みのローカル権限で非表示スモークを別途実行して成功した。起動失敗の原因は確定していない。

非表示GUIの記録は全体329,852 ms、設定106,179 ms、プロジェクト4,243 ms、会話98,324 ms、連携1,128 ms、メディア1,016 ms、監査18,314 msだった。単発値であり短縮効果は算定していない。実環境の比較標本は不足しているため回帰判定は保留する。CIの遠隔実行と長期運用での閾値の妥当性は今後の観測で確認する。

実行は既存suiteを利用する。記録機能自体の単体検査を先行し、Windowsの通常suiteと昇格リンクsuiteを別々に実行する。GUI証跡の変更は非表示スモークを含む `npm run test:ui` で確認する。記録破損や権限不足では診断を残し、検証成功の代用にしない。

## 承認済みテスト高速化計画

REQ-008〜010、POL-008〜010、POL-013〜014に従い、反復開発の待ち時間を削減する。2026-12-19の承認範囲には直前の3回の提案を含む。追加並列化、資源増強、検査能力の低下、受け入れ条件の省略を対象外とする。既存機構で満たす項目は検証根拠を確認し、重複実装しない。

| ID | 依存 | 実施内容と受け入れ条件 |
|---|---|---|
| DEV-031 | なし | 台帳の同一ソース読込・宣言解析とカタログ選択の反復を削減する。変更前後の判定一致、欠落・無効宣言・不正経路の拒否を確認する |
| DEV-032 | DEV-031 | 成功時の出力生成と証跡整理の重複を削減する。失敗診断、CI保持、時間記録と整理の所有範囲を維持する |
| DEV-033 | DEV-032 | Electron NodeとGUIの変更影響選択、逐次失敗時の早期終了を確認する。共有・不明変更は全件へ戻し、最終受け入れは全件実行する |
| DEV-034 | DEV-031 | 既存の純粋テスト再利用を監査し、安全な候補だけ追加する。依存・環境・規則の変更、破損、失敗で無効化する |
| DEV-035 | DEV-033 | GUIの状態待機・準備・失敗検出と不変条件の単体化を調査する。実操作・描画・保存・拒否の検査を保持する |
| DEV-036 | なし | 実時間待機、実I/O、合成データの必要性を調査する。仮想時計とPortを使い、実境界検査を残す |
| DEV-037 | DEV-031 | 操作経路探索、境界値の重複、成功時の診断生成を調査する。共有変更や拒否条件の検出能力を維持する |
| DEV-038 | DEV-032〜037 | Windows通常・リンク・GUI検証を実施する。既存記録と同条件の時間・CPU・RSS・I/Oを比較し、混雑や標本不足は保留する |

同条件の対象・件数・結果を確認してから採用する。共有環境の混雑、キャッシュ状態、CPU時間・RSSの計測範囲を記録する。処理量または資源利用が悪化した変更は採用を保留する。実測の不足を短縮効果として扱わない。安全な依存が確定しない場合は全件選択を維持する。

## 承認済み追加テスト高速化計画

Goalは追加提案全体の待ち時間削減と検査能力の維持である。REQ-009〜010とPOL-013〜014に沿い、Windows x64を対象とする。並列化、CPU・GPU・メモリ等の資源増強、受け入れ検査の省略、外部送信は対象外とする。既存のDEV-031〜038の機構を利用し、重複する施策は再実装しない。

| ID | 依存 | 作業と受け入れ条件 |
|---|---|---|
| DEV-039 | DEV-031 | 静的監査のGit一覧を追跡状態別に共有する。HTML・CSS・JSの監査で対象と拒否結果が一致することを確認する |
| DEV-040 | DEV-039 | 成功時の診断文字列、巨大比較、差分整形を必要時に限定する。失敗時の位置・内容を回帰テストで確認する |
| DEV-041 | DEV-033 | GUIの起動共有、状態通知、画面遷移短縮を調査する。操作経路固有の検査と状態初期化を保ち、実Electronで確認する |
| DEV-042 | DEV-047 | 逐次実行の失敗発見順と診断用再実行を改善する。変更影響の過大選択を監査し、不明な依存は全件へ戻す。履歴欠測時は既定順とし、最終全件検証を維持する |
| DEV-043 | なし | 不要なimport、巨大fixture、初期化と実I/Oを調査する。必要な属性と既存Portを使い、境界テストを保持する |
| DEV-044 | なし | 残存タイマー・購読・接続と清掃走査を調査する。所有する一時資源だけを解放し、失敗時も清掃する |
| DEV-045 | DEV-039 | 重複する境界値・静的検査・DOM検査の対応を監査する。固有の拒否条件と副作用検査を残す |
| DEV-046 | DEV-039 | 正規表現の最悪時間と期待値の反復計算を調査する。正常・不正・大入力で旧判定との一致を確認する |
| DEV-047 | なし | 起動・準備・本体・清掃と計測記録の費用を分離する。欠測・失敗・記録無効時を区別し、時間分布を保持する |
| DEV-048 | DEV-043 | 生成物の内容一致時の書込みと順序依存による再試行を調査する。変更・削除・破損・実行順変更で正しさを確認する |
| DEV-049 | DEV-040〜048 | Windows通常・リンク・GUI suiteを実行する。対象と検出能力を照合し、同条件の複数回測定でCPU・RSS・I/O・混雑を比較する |

優先順は重複監査、計測、計測結果に基づく局所改善、総合検証とする。実測で資源利用が悪化した場合、依存を確定できない場合、共有環境のノイズで判定できない場合は採用を保留し、既存の検証へ戻す。GUI変更は既存の非表示・必要な表示検証を保持する。

### 追加案の実施記録

Windows x64でGit一覧取得を3回比較した。取得11回から2回へ集約し、対象一覧は全回一致した。経過時間は491・378・470 msから83・78・71 msとなった。CPU時間は親Nodeプロセスのみの値で、Git子プロセスを含まない。

通常報告の遅いケース識別は上位20件の候補に限定した。合成5,000件でハッシュ生成は5,000回から105回となり、上位の識別子と順序は回帰テストで照合した。経過時間は7〜14 msから1〜2 msだった。短時間のCPU・RSS差は測定精度上未確定である。

Windows x64の通常suiteは3,212件成功・5件スキップ、リンクsuiteは5件成功した。GUI単体6suiteは成功した。通常権限の非表示GUIは起動時に失敗し、許可済み環境での実行は操作監査の `media-transcription-language-search` に操作証跡がなく失敗した。実行時間は222,764 msだった。DEV-041とDEV-049の受け入れ時に入力操作と状態の証跡を確認して再検証する。

### Windows総合検証と資源測定

2026-12-20のWindows x64、Node.js 22.15.0で確認した。対象ソースと静的資産の指紋は `08743c17e76bb6346e00fb6b9fd6ef80af6dc65bcbdabdcba41d2b1bca4728ff`。各suiteでウォームアップ1回の後、逐次5回を測定した。キャッシュの消去や他プロセスの停止は行っていない。

| suite | 成功件数 | 時間中央値・95百分位 | CPU中央値 | 作業セット最大値の中央値 | 読取・書込バイト中央値 |
|---|---|---|---|---|---|
| 通常 | 3,224件成功、5件スキップ | 9,737・10,093 ms | 87.77秒 | 909,320,192 | 402,987,991・5,930,751 |
| リンク | 5件成功 | 1,837・1,852 ms | 2.63秒 | 270,827,520 | 32,204,240・5,850,845 |
| GUI | 単体6suiteと非表示Electron成功 | 170,852・170,999 ms | 43.34秒 | 854,065,152 | 371,168,294・26,040,562 |

WindowsジョブのCPU・I/Oは子孫を含む。I/Oはディスクだけに限定されない。作業セットは200 ms間隔のプロセス合計の最大値で、共有ページが重複し得る。短命なプロセスのピークは取り逃し得る。システムCPU稼働率の参考範囲は通常71.4〜77.7%、リンク15.5〜21.8%、GUI 6.5〜12.5%だった。外部処理だけを分離できないため、混雑の原因や実行時間への寄与は未確定である。混雑が高い旧測定とソース指紋が異なる測定は確定比較から除いた。

通常の成功件数は525ファイル、計3,229件で全回一致した。リンクは4ファイル内の指定5件、GUI単体は400・137・93・87・21・325件で全回一致した。GUIの操作証跡と日英配置は実Electronで確認した。過去の222,764 msは失敗実行のため、今回との短縮率は算出しない。全suiteの同条件の変更前資源記録はなく、全体の資源削減率は未確定である。

DEV-040の合成5,000件を20反復し、旧全件ハッシュと上位候補方式を別プロセスで各5回交互に比較した。経過時間中央値は158→42 ms、CPU中央値は171→78 ms、最大RSS中央値は69,176→46,720 KiBだった。各回のファイル操作は読取5・書込0で、モジュール読込を含む。DEV-046は実HTMLの333位置と不正タグ例で旧判定との一致を確認した。5回の経過時間は旧92〜93 ms、新1 msだった。短時間の資源差を全suiteへ外挿しない。

DEV-043〜045では実プロセス固有の拒否、Toastの仮想時計と実GUI操作、証跡参照と所有領域清掃を保持した。DEV-048では内容変更・削除・破損時の再解析を回帰検証し、関連5ファイルの順序を反転して各38件成功した。通常実行では生成アイコンを再生成せず、内容一致時の依存解析結果だけを再利用する。

許可済み環境で `npm run test:ui` も成功した。通常権限では非表示Electronが起動できなかった。配布はWindows x64、Electron 45.6.1で成功した。最初の取得は名前解決制限で失敗し、版とPE形式を確認したインストール済みElectronから一時ZIPを作成して再実行した。ZIPの清掃確認時にはサンドボックスの一時パスが次の実行から見えなかった。対象の `ataraxia-electron-zip-73b0e73b-4a09-433f-8248-3e3b7bf9d3f6` はホストの一時領域にも存在しないことを確認した。所有確認できない場所の削除は行っていない。

2026-12-20の検証後、統合計画は40/40件完了、100.0%である。対象外は9件で、候補・承認済み・実施中・保留・検証済みは各0件となった。移行台帳は処置確定392/392件、現役対応365/365件で、廃止27件、部分対応・未監査各0件である。最新の算定時点は `npm run progress:development` で確認する。

## DEV-031〜038の検証記録

2026-12-19のWindows x64で、台帳392件の照合は変更前1,314・1,241 ms、変更後220・179 msとなり、対応365件で一致した。CPU時間は変更前1,359・1,266 ms、変更後281・219 ms、読込回数は各1,244回から285回となった。RSSは終了時点の値であり、最大使用量は未確定である。

カタログ検査733件は変更前4,053 ms、変更後62 msで、CPU時間は4,219 msから63 msとなった。終了時RSSは約76.3 MBから76.5 MBであり、単回測定の差を資源増加の確証とはしない。共有環境の負荷を完全には統制できていない。

Electron Nodeの変更指定では524ファイル中144ファイルを選択し、852件成功した。全件実行と非表示GUIは先行検証で成功した。最終通常suiteはGUI描画・委譲操作・言語選択の既存変更に伴う契約不一致で失敗したため、総合受け入れは保留する。リンクsuiteは5件成功した。GUI変更の整合後に通常suite、必要なGUI検証、条件を揃えた比較を再実行する。

## Core専用モデルパラメータ方針の開発案

DEV-050は、Coreのワークフロー生成における停止文字列や生成設定の影響を抑え、構造化応答の安定性と処理時間を評価する案である。REQ-012、REQ-015、REQ-009、POL-001〜003に沿って進める。通常ロールのユーザー設定、保存済み設定、モデルと接続先の選択は維持する。DEV-005の独立評価は対象外のままとし、比較は今回の変更に必要な範囲に限定する。優先順位は既存経路の確認、局所実装、比較、総合検証の順とする。

| 順序 | 作業と受け入れ条件 |
|---|---|
| 1 | 現行のセッション設定とAPI別リクエスト経路を確認し、Coreと通常ロールの設定適用を失敗するテストから固定する。Core無効時の直接応答も確認する。 |
| 2 | Core呼び出し時だけ実効パラメータを解決する。低い `temperature`、中立的な `top_p` とペナルティ、ユーザー指定 `stop` の除外を候補とする。通常ロールと保存設定に影響しないことを確認する。 |
| 3 | コンテキスト上限とAPIの対応範囲に合わせ、Coreの出力予算と任意の `seed` を検証する。モデル、接続先、JSON契約を維持し、未対応値・不正値・予算不足時の動作をテストする。 |
| 4 | 実効値と適用理由を診断可能にする。入力本文、認証情報などを記録せず、設定値と実効値の区別を確認する。 |
| 5 | 合成ケースで現行方式と候補を同条件比較する。生のロール提案、正規化後の実行列、全工程完走、再試行、切断、時間、トークンを分けて記録する。モデル・版・生成条件・seed・ケース集合を残す。 |
| 6 | 比較結果と回帰テストを確認して採否を決める。Windowsの通常suiteとリンク専用suiteを分離して実行する。GUIを変更する場合はGUI検証も実行し、配布対象を変更した場合は必須テスト成功後に配布ビルドを作成する。 |

既存の評価資産と決定的な検証処理を再利用する。実モデル比較はローカルの合成データを使う明示実行とし、開発集合と保留集合を区別する。通常suiteからモデル起動や通信を行わない。品質や完走の回帰、予算超過、API非対応が確認された場合は採用を保留し、現行方式を維持する。標本不足や実モデル未実行は改善の証拠として扱わない。GUIへの設定追加は当初の対象外とする。

### DEV-050 の比較結果

2026-12-20、Windows x64、KoboldCpp 1.125.1 で比較した。実行ファイルのSHA-256は `7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9`、モデルのSHA-256は `a4c4177f9fd7e3f56522675afb742f079a53f9226195b7db5e9888c872f053da`。同一実行ファイルの版は所有プロセスのAPIから別途取得した。seed 42、context 8192、max tokens 2048、temperature 1、top_p 0.95、top_k 64、再試行上限1、ウォームアップ0。候補のCoreのみ max tokens 1024、temperature 0.1、top_p 1、ペナルティ0を適用した。

| 集合と方式 | 生提案一致 | 正規化後一致 | 完走 | 検証拒否 | 経過 ms | 入力／出力トークン |
|---|---:|---:|---:|---:|---:|---:|
| 開発・現行 | 8/8 | 8/8 | 8/8 | 1 | 196582 | 56123 / 8597 |
| 開発・候補 | 7/8 | 7/8 | 7/8 | 2 | 343012 | 83639 / 13570 |
| 保留・現行 | 9/12 | 9/12 | 12/12 | 2 | 289414 | 89828 / 12088 |
| 保留・候補 | 9/12 | 9/12 | 10/12 | 5 | 337499 | 94374 / 14165 |

トークンは記録された全ロールと命名の合計。記録された終了理由は全件 `stop`。保留集合の候補で報告参照の不一致が発生した。候補は採用を保留し、製品では保存済み設定をCoreにも適用する。少数の合成例による結果であり、一般的な成功率を示さない。

計測JSONは `runtime/koboldcpp/measurements/` に保存した。開発集合のSHA-256は `401db09af9fa2a4d5f8e7cd8b9ce543a626ce8b2a78f26c7bc6316b11b45c83f`、保留集合は `0506d0b239c114cc1b9158fc2e97b782ec0eabfcc86099c0e6671dd314d9e65c`。実行記録の識別子は順に `b84d89d2-ff55-439b-b3a2-7185deec0929`、`368908e0-cf4f-43f9-8123-f53b9349e3d1`、`f121abc6-e3ff-4825-9b74-9056287a8aad`、`9ac3e0a2-b8a5-4e6c-b7ab-3973d907c0e6`。

## 会話・設定画面の操作改善案

DEV-051〜058はユーザー指示に基づく追加候補とする。REQ-013、REQ-014、REQ-016、POL-012〜013、POL-018〜019に沿って進める。報告混入の調査を優先し、共有CSSとツールチップの変更は隣接画面への影響を確認する。各項目は独立して着手でき、共有部品の変更後に全体の操作を検証する。

| ID | 作業と受け入れ条件 |
|---|---|
| DEV-051 | 設定検索バーと直下の内容領域の左右端を揃える。日英表示と狭い幅で、領域と揃え規則をDOM検査する。 |
| DEV-052 | 会話入力でEnterは送信、Shift+Enterは改行とする。入力方式の変換確定中に誤送信せず、送信不可時も重複送信しないことを確認する。 |
| DEV-053 | 依頼日時、回答日時、回答生成時間を設定画面から個別に表示・非表示にできるようにする。既定値、保存、再表示、全設定初期化を確認する。 |
| DEV-054 | 共通ツールチップを約200 msでフェードインさせる。表示開始の遅延0、右側10 DIPの配置と、ホバー・フォーカス・非表示の操作を維持する。 |
| DEV-055 | プロジェクトボタンのホバー時に、省略記号の左へセッション新規作成アイコンを表示する。既存操作と同じ表示規則を使い、キーボード操作、説明名、新規作成先を確認する。 |
| DEV-056 | KoboldCppの開始・停止を一つのボタンにまとめる。稼働状態と処理中・失敗時の状態に応じて操作、表示、アクセシブルな名前を切り替え、二重起動を防ぐ。 |
| DEV-057 | 送信ボタンの通常・ホバー・押下・フォーカス・無効状態をテーマごとに確認し、共有スタイルの優先関係と文字・背景のコントラストを修正する。 |
| DEV-058 | 依頼パネルに報告が混入する入力・保存・再表示経路を再現して原因を特定する。依頼だけを依頼パネルに表示し、報告は回答側に保持する。既存会話と新規会話の回帰テストを追加する。 |
| DEV-059 | ファイル添付、入力欄拡大、文章比較、文章補完、絵文字などの依頼入力補助ボタンを入力欄の下に横並びで配置する。狭い幅では折り返し、操作順、ツールチップ、送信・停止操作と添付状態を維持する。実DOMで位置関係と操作を確認する。 |

実装時は失敗するDOM・状態・イベント・IPC境界のテストを先に用意する。Windowsで通常suite、リンク専用suite、`npm run test:ui` を分離して実行し、実フォーカス等の変更経路は必要に応じて表示スモークで確認する。配布対象を変更した場合は必須テスト成功後にWindows x64配布ビルドを作成する。未検証の経路は理由を記録し、完了に数えない。

## 会話・ナビゲーション・セットアップの追加改善案

DEV-060〜068を追加候補とする。REQ-013、REQ-014、REQ-016とPOL-012〜013、POL-018に沿い、共有部品の変更は利用箇所を横断して検証する。DEV-061の有効化操作は後続のDEV-076に従い設定画面へ移す。結果表示の配置はDEV-072と調整する。DEV-062は親要素の幅制約を先に調査する。

| ID | 作業と受け入れ条件 |
|---|---|
| DEV-060 | プロジェクト名とセッション名の左端を揃える。アイコン領域と共通の余白を考慮し、狭い幅や長い名前でも配置規則を維持する。 |
| DEV-061 | 検査結果を開くボタンを依頼パネル内側下部の操作群へ移し、対象実行の検査内容を確認できない場合は表示しない。セッション切替時の破棄を維持する。有効化の配置と既定値はDEV-076に従う。 |
| DEV-062 | 回答本文と展開したワークフロー詳細の幅を制限する親要素を調査し、会話パネルの利用可能幅まで伸長させる。依頼パネルの幅上限と狭い画面での折り返しを維持する。 |
| DEV-063 | 翻訳先言語などの検索可能な選択欄で、候補の文字サイズ、枠線、余白、選択・フォーカス状態を共有コントロールに統一する。検索、既定候補のみの選択、キーボード操作を検証する。 |
| DEV-064 | Gemma 4の対応GGUF、音声認識、Embeddingの各モデルについて互換性、配布条件、容量を確認し、セットアップで取得して初期設定から参照できるようにする。取得失敗・中断、既存モデル設定の保持、実行時の形式とパスを検証する。 |
| DEV-065 | 画面言語で英語を選択できるようにし、他の言語選択も候補と内部値を横断確認する。日本語・英語の保存、再起動、画面表示と未対応値の扱いを検証する。 |
| DEV-066 | 会話へのメディア添付を共有コントロールに揃え、過大な内側余白を調整する。添付状態、読み上げ、狭い幅での配置を確認する。 |
| DEV-067 | メディア一覧の各解除アイコンを行の右端に揃える。長いファイル名でも表示と操作を維持し、解除対象を検証する。 |
| DEV-068 | 新しいプロジェクトボタンのアイコン位置を既存プロジェクトボタンの配置規則に揃える。通常・ホバー・フォーカス時と狭い幅で確認する。 |
| DEV-069 | Web検索ボタンの有効状態、設定、クリックイベント、IPC、ダイアログ表示を順に調査する。報告された操作経路の原因を修正し、有効時の表示・検索・挿入と無効時の案内を回帰検証する。 |
| DEV-070 | メディア処理をアイコンボタンから開く共通ダイアログへ移し、会話パネル内の「メディア処理」グループを解体する。画像説明、音声文字起こし、録音、結果編集・挿入・破棄を維持し、閉じる操作とセッション切替も検証する。 |

GUI変更はDOM操作から表示・アクセシブルな状態・保存またはIPCまで検証し、Windowsの通常・リンク専用suiteと `npm run test:ui` を実行する。配布対象の変更は必須テスト成功後に配布ビルドを作成する。モデルの実取得はセットアップの明示実行で確認し、通常suiteには外部通信を含めない。

## 会話操作と表示設定の追加改善案

DEV-071〜077を候補とする。DEV-053の個別表示設定とDEV-074のホバー限定設定を組み合わせ、DEV-061の検査結果表示はDEV-076の共通設定と連携させる。DEV-072はDEV-061、DEV-059の配置と調整する。

| ID | 作業と受け入れ条件 |
|---|---|
| DEV-071 | 回答の続きを生成するボタンを送信ボタンの右に置き、続きの生成が実行可能な場合だけ表示する。下書き、添付、実行中、セッション変更で表示状態を更新する。 |
| DEV-072 | 依頼と回答のアイコン操作を各パネル内の横方向の操作行にまとめる。狭い幅の折り返し、キーボード順、検査結果などの条件付き表示を確認する。 |
| DEV-073 | 会話末尾への移動が可能なときだけ、会話パネル上にボタンを重ねて表示する。不透明な背景で本文上でも視認でき、他の操作を妨げず末尾へ移動できることを確認する。 |
| DEV-074 | 依頼時刻、回答時刻、回答生成時間を対応パネルのホバー時だけ表示する設定を追加し、既定で有効にする。DEV-053の個別表示設定との組合せ、キーボードフォーカス時の確認、保存と初期化を検証する。 |
| DEV-075 | ワークフロー詳細の表示を設定画面で切り替えられるようにし、既定を有効にする。非表示でも処理と最終回答を維持し、保存・初期化と再表示を確認する。 |
| DEV-076 | 「実行後にプロンプトを確認する」の有効化を設定画面へ移し、アプリ全体の共通設定として既定を有効にする。保存・初期化、各セッションへの適用、検査結果がない場合のボタン非表示、記録の一時保持を確認する。 |
| DEV-077 | 依頼・回答の右クリックメニューのボタン枠を解消し、セッションのコンテキストメニューと共有の外観・状態規則に揃える。テーマ、ホバー、フォーカス、無効状態と操作を検証する。 |

WindowsでDOM操作・表示・アクセシブルな状態・保存とIPCの回帰テストを先行し、通常・リンク専用suiteと `npm run test:ui` を実行する。配布対象変更は必須テスト成功後に配布ビルドを作成する。

## チャット起動位置とダイアログの追加改善案

DEV-078〜082を候補とする。DEV-077のセッションメニュー共通スタイルとDEV-072の会話操作行を利用する。共通ダイアログの変更は既存の類似画面を調査して適用範囲を決める。

| ID | 作業と受け入れ条件 |
|---|---|
| DEV-078 | 一時チャットを開くボタンをプロジェクトパネルの「最近のセッション」の直下へ移し、アイコン右側に文字ラベルを付ける。セッション未選択でも空の一時チャットを開けることを確認する。 |
| DEV-079 | サイドチャットを開く操作を対象セッションのコンテキストメニューへ移す。選んだセッションの文脈を引き継ぎ、元の会話を変更しないことを確認する。 |
| DEV-080 | サイドチャットと一時チャットの表示・入力を会話パネルに揃える。送信をアイコン化し、番号と「メッセージ」ラベルを除く。共通ダイアログを再利用し、内容のスクロール中もタイトルと閉じるボタンを上部に固定する。類似ダイアログを調査し、共通する表示・操作を揃えて回帰検証する。 |
| DEV-081 | `project_name` の既定値を製品名以外の汎用名へ変更する。新規設定と全設定初期化で新しい既定名を使い、既存ユーザーの設定とプロジェクトは保持する。 |
| DEV-082 | KoboldCpp実行ビルド候補の「候補を調べる」を文字ラベル付きボタンへ戻す。既存の候補調査、無効状態、キーボード操作を維持する。 |

GUI変更は実DOMの操作・表示・アクセシブルな状態・IPCを検証し、Windowsの通常・リンク専用suiteと `npm run test:ui` を実行する。配布対象を変更した場合は必須テスト成功後に配布ビルドを作成する。

## セッション削除メニューの配置

DEV-100 は DEV-077 の共有メニューを利用する。削除ボタンの二重のアイコン間隔をなくし、他の操作と同じ一列の揃え方を使う。削除グループの区切りと確認ダイアログは維持する。Windowsで表示位置、アイコン、キーボード操作、キャンセル時の無変更を確認し、通常・リンク・GUIテストと配布ビルドで検証する。

## 既定モデルの取得と実行確認

2026-12-20、Windows x64でGemma、Whisper、BGEを `%LOCALAPPDATA%\Ataraxia\models` に永続保存した。独立したSHA-256と先頭形式の確認で3件とも一致した。再開元の所有部分ファイルは確定ファイルの先頭部分とのハッシュ一致と非再解析点を確認して清掃した。

KoboldCpp 1.125.1をCPUで起動し、3モデルを同時に指定した。生成のJSONと指定マーカー、無音WAVの文字起こし応答、1024次元の埋め込みを確認した。起動21,579 ms、生成7,771 ms。所有プロセス停止と一時作業域清掃を確認した。証跡は `tests-node/evidence/koboldcpp-local-model-smoke-2e7305ac-51bd-43a3-9aea-685644512a09.json`。無音応答の形式確認を行っており、音声認識精度は評価していない。

## DEV-050〜082・DEV-100の受け入れ記録

2026-12-20、Windows x64、Node.js 22.15.0、Electron 45.6.1で検証した。通常suiteは3,259件成功、リンク専用5件成功。通常suiteの5件はリンク専用へ分離した。GUI単体と非表示Electron、表示あり日英GUIの418検査、配布版の418検査が成功した。

実行記録は `runtime/test-all-final.log`、`runtime/test-links-final.log`、`runtime/test-ui-final.log`、`runtime/smoke-visible-audit.log`、`runtime/smoke-packaged-final.log`。Windows x64配布ビルドは `dist/electron-windows-x64/Ataraxia-win32-x64` に作成した。ビルド記録は `runtime/package-desktop-final.log`。配布版で実行資産、診断、ユーザーモデルの非同梱も確認した。

DEV-050は候補を評価し、完走数の低下を根拠に製品への採用を保留して評価作業を完了した。比較結果は前掲のとおり。DEV-099の性能比較と清掃の結果は GUI高速化の検証記録に示す。

## GUIテストの待機と監査の高速化

DEV-083〜099は承認済みのGUIテスト高速化を具体化した作業である。REQ-009、REQ-010とPOL-013〜014に沿い、Windows x64で検証する。優先順位は計測、実測上位の削減、変更選択、総合検証の順とする。並列化、資源増強、検査の省略、製品動作の変更は対象外とする。固有の拒否・保存・描画・アクセシビリティ・状態復元の検査を維持する。

| ID | 依存 | 作業と受け入れ条件 |
|---|---|---|
| DEV-083 | DEV-049 | 会話の約98秒、設定の約22秒、監査の約18秒を機能単位に分ける。成功・失敗時の時間を記録し、計測範囲を明示する。 |
| DEV-084 | DEV-083 | 固定待機と二重描画待機を分類する。状態確認可能な箇所だけ短縮し、非同期失敗・タイムアウト・意図的な録音と遅延検査を保持する。 |
| DEV-085 | DEV-083 | 連続する描画プロセス呼出しを集約できる箇所を選ぶ。順序と失敗位置を保持し、操作結果と副作用を検証する。 |
| DEV-086 | DEV-083 | 同じ画面の不要な開閉を整理する。開閉固有のフォーカス・保存・復元検査は維持する。 |
| DEV-087 | DEV-083 | 同じ寸法・拡大率の検査をまとめる。各寸法の実測と終了時の復元を確認する。 |
| DEV-088 | DEV-083 | 合成プロジェクト・セッションの準備を共有できる範囲を調べる。独立性と清掃を保ち、汚染時は個別作成へ戻す。 |
| DEV-089 | DEV-083 | 画面・テーマ・寸法・状態が一致する監査の重複を調べる。固有の検出条件は残す。 |
| DEV-090 | DEV-089 | 製品ファイルの依存と機能の対応を監査し、変更時の機能選択を拡張する。共有・不明・削除時は全GUIへ戻す。 |
| DEV-091 | DEV-083 | 英語表示の別起動費用と初期化依存を測る。起動削減が安全と証明できなければ独立起動を維持する。 |
| DEV-092 | DEV-090 | 失敗機能の限定再実行と診断を確認する。最終全件検証を必須とし、失敗位置と清掃を維持する。 |
| DEV-093 | DEV-083 | DOM探索の反復を削減する。要素差替え・切替・切断時に再取得し、古い参照を使わないことを確認する。 |
| DEV-094 | DEV-083 | 矩形・スタイル取得とDOM変更の交互実行を整理する。全状態の配置と復元を検証する。 |
| DEV-095 | DEV-083 | 保存確認のIPC読取を整理する。保存完了と永続化の確認、不正時の拒否を保持する。 |
| DEV-096 | DEV-083 | 操作監査の可視性・祖先探索・診断生成を計測し、必要時に限定する。未操作・未検査の検出を維持する。 |
| DEV-097 | DEV-083 | GUI suiteのカタログ読込と探索を測定し、同一実行内だけ共有する。各suiteの対象と順序を照合する。 |
| DEV-098 | DEV-088 | 合成データを必要件数へ整理する。ページング境界・大量データ専用検査と清掃を維持する。 |
| DEV-099 | DEV-084〜098 | Windows通常・リンク・GUIを分離して実行する。同じ指紋と条件で複数回の時間・CPU・作業セット・I/O・混雑を比較し、回帰があれば採用を保留する。 |

変更は失敗する回帰テストから進める。共有状態や測定の同等性を証明できない変更は採用しない。GUI変更では非表示Electronの実操作を確認し、影響する可視・配布経路は別途検証する。配布対象を変更した場合は必須テスト成功後にWindows x64配布ビルドを更新する。

### GUI高速化の検証記録

DEV-083〜098の実施内容は上表に記録した。並列数や資源制限は変更していない。固定待機のうち録音時間など意味を持つ待機は残し、保存・描画・スクロールは実際の状態を確認する。操作監査の可視性と矩形の共有は一回の監査内に限定し、次回は再探索する。英語表示は起動時の設定に依存するため別起動を維持した。直近の現行GUI記録では全体77,798 msのうち段階計測が73,080 msで、差の4,718 msには起動・英語表示・清掃等を含む。英語表示単独の所要時間は分離できていない。

Windows x64、Node.js 22.15.0、Electron 45.6.1、i9-9900K、論理16 CPUで、現行の指紋 `5931cbf3da28bee0f250c68ef5998bfda968ef5d816b2ee06e8db17a32cd9782` を使用した。各suiteはウォームアップ1回の後に逐次2回測定した。開始時と終了時の指紋一致を確認した。OS全体の混雑率を併記し、他処理の影響を排除できないものとして扱う。結果の詳細は `runtime/test-performance/` に保存した。

| suite | 時間の範囲 | 時間中央値 | CPU中央値 | 最大作業セット中央値 | 読取／書込中央値 | OS混雑率 |
|---|---|---|---|---|---|---|
| 通常 | 12.104〜13.993秒 | 13.049秒 | 96.891秒 | 880 MiB | 408.652／6.017 MB | 83.2〜90.7% |
| リンク | 2.311〜2.463秒 | 2.387秒 | 3.477秒 | 217 MiB | 32.352／5.853 MB | 60.6〜72.2% |
| GUI | 85.812〜87.682秒 | 86.747秒 | 45.227秒 | 751 MiB | 367.788／24.783 MB | 23.0〜26.0% |

通常3,259件成功・5件スキップ、リンク5件成功、GUI全件成功を確認した。Windows x64の `npm run package:desktop` は標準出力先で成功した。配布スモークも成功し、418件のGUI検査と診断を確認した。配布から `node_modules/.cache` を除外する回帰テストを追加し、アーカイブに検証複製が含まれないことを確認した。変更前の単発GUI時間約140秒との比較は環境と対象が異なる参考値であり、厳密な改善率や資源削減率は未確定である。

検証複製は所有マーカー、実パス、再解析ポイントの不在を確認し、通常削除で清掃した。途中の指紋不一致の計測は採用していない。今後も比較可能な環境の記録を蓄積し、混雑率や欠測を確認してから回帰を判定する。

2026-12-20の追加測定では、同じ現行指紋で通常・リンク・GUIを各2回実行し、すべて成功した。時間中央値は順に9.414秒、3.781秒、86.260秒、CPU中央値は83.891秒、3.578秒、45.750秒だった。最大作業セット中央値は878 MiB、249 MiB、750 MiB、読取／書込中央値は408.652／6.016 MB、32.318／5.853 MB、374.168／24.820 MBだった。OS混雑率は79.1〜79.3%、77.6〜81.6%、19.1〜21.7%だった。詳細は `runtime/profile-regular-final.log`、`runtime/profile-links-final.log`、`runtime/profile-ui-final.log` に保存した。過去の検証複製が所定の場所に存在しないことも確認した。異なる指紋の過去測定とは厳密な回帰比較を行っていない。

## 承認済みUI/UX開発・監査改善

目的は、利用者の作業を完了まで追跡し、画面の一貫性、復旧、安全性、アクセシビリティを継続的に検証することである。REQ-009、REQ-010と既存のPOL-012〜014、018〜019を基準とする。要求と設計原則の正本は変更しない。画面の変更は観測された問題に限定し、並列化や資源増強は行わない。

| 作業 | 依存 | 検証と受け入れ条件 |
|---|---|---|
| DEV-101 | なし | 操作・画面・状態・副作用・テスト・証拠を対応付ける。未登録と重複を検出する。 |
| DEV-102 | DEV-101 | 欠落、古い指紋、矛盾した証拠を拒否する。静的検査と実描画と操作結果を区別する。 |
| DEV-103 | DEV-102 | 非表示優先、テーマ単位の巡回、復元を確認する。両言語・両テーマ・拡大率・操作検査を維持し、実フォーカスは別途検証する。 |
| DEV-104 | DEV-101 | GUI期待値を安定キーと値に結び付ける。翻訳変更への耐性と翻訳欠落・書式引数の破損検出を確認する。 |
| DEV-105 | DEV-101 | プロジェクト、会話、設定、ダイアログの正常・取消・失敗・再表示・保存先を検証する。共有部品の隣接経路も確認する。 |
| DEV-106 | DEV-102 | 変更影響、例外の理由と再確認日、前回との差分、時間と環境条件を記録する。依存不明時は全体監査に戻す。 |
| DEV-107 | DEV-101 | Windows実支援技術と強制色を評価する。実施者・環境・結果を記録し、未実施は未確認とする。実利用者レビューを要する操作時間・発見性の評価は廃止する。 |
| DEV-108 | DEV-103〜107 | Windows通常・リンク・GUI受け入れを実行し、GUI実行成果物に変更があれば配布ビルドと関連スモークを確認する。残条件と証拠を照合する。 |

承認案の対応は、設計と操作状態が案-01〜10、視覚と配置が案-11〜18、アクセシビリティが案-19〜24、監査が案-25〜33、実行境界が案-34〜40、製品固有の利用経路が案-41〜48、利用者評価と継続改善が案-49〜54である。実利用者レビューを要する評価はユーザー指示で廃止した。既存検査で充足する項目も証拠を照合する。実支援技術は合成テストの成功で代替しない。

実装は失敗するテストから進める。静的な定義の存在だけで操作成功を判定しない。証拠不足、共有状態の汚染、環境制約があれば該当範囲を保留し、再開条件を記録する。利用者入力本文は計測しない。

### 検証記録と残条件

Windows x64で通常suite 3,270件成功・5件スキップ、リンク専用5件成功、`npm run test:ui` 成功。非表示GUIは日本語・英語の設定配置とテーマ・拡大率を確認した。通常非表示経路ではフォーカス取得と表示を失敗条件にした。設定配置の実テーマ変更と保存失敗は独立した検査を維持する。

`npm run audit:ui` のCSS宣言検査と代表10経路の参照検査は成功した。監査記録の指紋は現行ソースと異なり、規則5件、画面別25件が未確認のため終了コード2である。実測証拠なしに指紋や適合状態を更新しない。

`npm run package:desktop` は標準出力先の `EBUSY` で2回失敗した。実行中のAtaraxia/Electronプロセスは確認できず、ロック所有者は不明である。一時ZIPは清掃した。既存配布物の強制削除や他プロセス停止は行っていない。今回の配布スモークは未実施である。実支援技術と参加者評価も未実施である。

## 会話・プロジェクト操作の配置と安定性

### 2026-12-20の実施記録

2026-12-20のWindows x64検証でDEV-109〜115、117、118の対象回帰を確認した。通常suite、リンク専用suite、非表示GUI、配布ビルド、日英表示・配布スモークが成功した。ソース版GUIと配布版は各418検査成功。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。全配置監査の代表測定を runtime/ui-audit/ui-render-bca49db8-66a7-4646-b72a-71c166740b2b.json に保存した。ログは runtime/test-all-keyed.log、runtime/test-links-keyed.log、runtime/test-ui-keyed.log、runtime/smoke-visible-keyed.log、runtime/package-desktop-keyed.log、runtime/smoke-packaged-keyed.log。プロジェクト・セッション行のホバー矩形を確認した。両言語で196操作を実行し、194件は状態確認等に留まる。DEV-116の全画面の矩形比較、DEV-104の残る固定期待値の確認、DEV-105の経路別評価、DEV-107の実支援技術・強制色は未完了。実利用者レビューはユーザー指示により廃止した。DEV-108は依存項目の完了後に再判定する。

## 設定テストの実行順

DEV-119 は設定画面を左メニューの表示順に追って検証・調査できるようにする。対象は設定関連の GUI テストと実行結果の表示順とする。製品のメニュー順、テストの検査内容、通常・リンク専用の実行境界は変更しない。

| 作業 | 依存と受け入れ条件 |
|---|---|
| DEV-119 | DEV-097、DEV-103。左メニューの実際のタブ順を基準に、表示設定、アプリケーション、モデル接続、生成設定、MCPサーバー連携、コマンド許可規則、OpenAPI連携、Web検索設定のテストをできるだけ同順にする。複数タブにまたがる検査と共通準備は依存順を優先し、配置理由を記録する。タブ追加・並べ替え時のずれ、重複、欠落を回帰テストで検出する。 |

Windowsで `npm run test:ui` と設定関連の変更選択を確認する。通常・リンク専用の分離、失敗時の対象特定、全件実行の網羅性を維持する。GUI実行成果物を変更した場合は必須テスト成功後に配布ビルドと関連スモークを確認する。

進捗は `npm run progress:development` で正本から再計算する。Windowsで観測可能な受け入れ条件を設け、完了・対象外・未確認を区別する。[UI_DESIGN_GUIDELINES.md](UI_DESIGN_GUIDELINES.md) の変更も同じ方針で扱う。

## Codex利用量と開発効率の改善案

目的は、同等の成果と検証能力を維持しながら、Codexの利用量と手戻りを抑えることである。REQ-008〜010、POL-013〜014を基準とする。対象は開発手順とテスト実行支援であり、製品のモデル設定、受け入れ条件、権限境界は変更しない。既存の変更影響選択、純粋テストの結果再利用、GUI機能別実行、計測基盤を先に確認し、重複実装を避ける。

### 推奨事項

DEV-120〜135 は最優先の計画対象として承認済みである。効果は未測定であり、個別の採用は比較結果で判断する。

| 作業 | 依存 | 改善と受け入れ条件 |
|---|---|---|
| DEV-120 | なし | 利用可能な公式表示から利用量を確認し、取得できない場合は取得不可と記録する。作業ごとの経過時間、ツール呼出数、取得出力量、再試行数、合格範囲を補助指標として記録する。推定値と実際の利用量を混同しない。本文や秘密情報は収集しない。 |
| DEV-121 | なし | 要求・方針・変更箇所の索引と検索結果から必要範囲を読む。巨大なプロンプト、生成物、依存物は名前検索と範囲指定を使う。関連契約や共有利用箇所を見落とした場合は検索範囲を広げる。 |
| DEV-122 | なし | コマンド出力は件数、終了コード、失敗名、該当箇所を優先する。詳細ログの保存先と再取得方法を残し、失敗や切り詰めを明示する。成功ログの大量再掲を避けても診断情報を復元できることを確認する。 |
| DEV-123 | DEV-120 | 長い作業の節目に変更範囲、未達条件、検証指紋、失敗理由を短く記録する。再開時は変更と失敗が生じた範囲だけ再確認し、完了済みの指示を繰り返さない。指紋不一致時は再検証する。 |
| DEV-124 | DEV-121 | 既存の変更影響選択とGUI機能別実行を利用する。共有・動的依存、削除、未知変更は全件へ戻す。合成変更で全件との差分と選択理由を照合し、必要なケースの欠落を許さない。 |
| DEV-125 | DEV-124 | 同一指紋・環境・設定の純粋テストに限り既存の成功再利用を使う。失敗、外部状態、依存不明、指紋変更では再実行する。最終全件検証と必須GUI・配布検証を省略しない。 |
| DEV-126 | DEV-122 | 失敗を最初の原因、再現条件、関連ケースにまとめる。同じ失敗を無条件に再試行せず、原因修正後に対象を再実行する。独立した失敗を隠さず、診断経路と終了コードを保持する。 |
| DEV-127 | DEV-124 | 関連する変更とテストをまとまりとして進め、細かな往復や重複した総合検証を減らす。独立変更の責務と途中の失敗位置を識別できることを確認する。 |
| DEV-128 | DEV-122 | テスト結果は対象、成功・失敗・スキップ、環境、指紋、証拠の場所を要約する。詳細ログは所有する専用領域に保持し、既存の保持・清掃規則を守る。検証済みと未実施を明確に分ける。 |
| DEV-129 | なし | AGENTS.mdと既存資料の重複手順を点検し、共通手順への参照を整理する。常時必要な安全境界と実行条件は失わず、参照先の欠落を確認する。 |
| DEV-130 | DEV-122 | 定型の差分・進捗・依存・失敗分類は既存スクリプトを優先する。新規追加は反復が実測できる判定に限定し、既知の正常・異常例で手動確認と一致させる。 |

### 見送り事項と評価後の判断

以下は現時点で採用を見送る。評価条件を満たした場合に採否を判断し、評価前に既定動作を変えない。

| 作業 | 依存 | リスクと再判断の条件 |
|---|---|---|
| DEV-131 | DEV-120 | エージェント分割は指示・資料の重複と競合を増やし得る。独立性の高い作業で総利用量と経過時間を比較する。モデル取得など既存の委任指示は維持する。 |
| DEV-132 | DEV-120、123 | 会話の短縮や新規会話への移行は条件の脱落を招き得る。公式に取得できる指標と同一課題の完遂率で比較し、指示・証拠・未達条件が保持される場合だけ検討する。キャッシュの命中や割引は保証しない。 |
| DEV-133 | DEV-124、125 | 高価な統合検証の延期は不具合発見を遅らせ得る。変更中の段階実行と最終必須検証を比較し、検出漏れと失敗時の手戻りが増えない場合のみ段階を調整する。必須のGUI・リンク・配布条件は維持する。 |
| DEV-134 | DEV-120 | モデルや推論設定の変更は品質・安全判断・再試行に影響し得る。利用可能な設定だけを合成課題で比較し、正答・検出能力・再試行込みの利用量を確認する。利用者設定を無断変更しない。 |

### 受け入れと停止条件

DEV-135 は DEV-120〜130 の試行結果を確認し、DEV-131〜134 は個別の評価結果が得られたものだけ再判定する。代表的な小変更、共有部品変更、失敗調査を同条件で比較し、対象件数、合格・失敗、時間、取得できた利用量と測定条件を記録する。利用量が取得できなければ代替指標による傾向のみ報告する。品質低下、検査漏れ、診断不能、権限拒否、利用量の増加があれば該当案を保留し、従来手順へ戻す。

Windowsで関連テストを先に実行し、実装変更の最終確認には `npm run test:all`、別実行の `npm run test:all:links`、GUI変更時の `npm run test:ui` を用いる。GUI実行成果物を変更した場合は必須テスト成功後に配布ビルドと関連スモークを確認する。計画追加のみでは実装・比較測定・完了判定を行わない。

## 固定時間待機から状態条件付き待機への移行

目的は、テストと開発時の不要な待ち時間と不安定さを減らし、検査能力を維持することである。REQ-008〜010、POL-013〜014を基準とし、Windows x64で検証する。既存のDEV-035、036、084の成果を利用する。調査では `src`、`tests-node`、`scripts` にタイマー関連の参照がある103ファイルを検出した。これは固定待機の件数ではなく、期限や製品の時間仕様を含む調査対象の概数である。

### 推奨事項

| 作業 | 依存 | 内容と受け入れ条件 |
|---|---|---|
| DEV-136 | なし | `setTimeout`、`setInterval`、待機ヘルパー、外部コマンド、間接呼出しを棚卸しする。固定待機、条件付きポーリング、失敗期限、デバウンス等の製品仕様、実時間検査に分類し、場所・目的・観測可能な条件・現行時間・移行可否を記録する。動的経路は実行記録で補う。 |
| DEV-137 | DEV-136 | 既存ヘルパーを調べ、複数利用箇所がある場合に条件待機を共通化する。即時評価、イベント購読と初期状態の競合防止、期限、取消、例外伝播、購読・タイマー解除を検証する。タイムアウト時は最後の状態と対象を示す。期限は成功を保証する待ち時間に使わない。 |
| DEV-138 | DEV-137 | GUIのDOM出現・可視性・有効状態、描画、スクロール、テーマとタブ遷移を対象にする。実状態、必要な描画フレーム、アニメーション完了を観測する。遷移なし、動きの軽減設定、要素差替え、非表示Windowを検査する。固定フレーム数だけで完了を仮定しない。 |
| DEV-139 | DEV-137 | GUIの送信、保存、再表示、ダイアログ、フォーカス、IPC応答を、対応する操作結果・保存完了・表示状態で待つ。成功、取消、失敗、連続操作、古い応答の混入を検証する。保存は画面表示だけで完了としない。 |
| DEV-140 | DEV-137 | 子プロセスの起動・終了、標準出力、接続準備、ローカル通信応答をイベントまたは明示的な状態で待つ。起動失敗、早期終了、応答なし、後始末を検証する。実通信は既存の専用suiteと許可境界を維持する。 |
| DEV-141 | DEV-136 | デバウンス、再試行間隔、期限、Toast、フォーカス等の単体テストを仮想時計または注入した完了通知へ移す。境界直前・直後、取消、例外、タイマー解除を検証する。実時間が意味を持つ統合検査は残す。 |
| DEV-142 | DEV-136 | 録音時間、遅延発火の抑制、連打抑制、実タイムアウトなど時間自体が条件の検査を残す。理由、許容範囲、時計の選択を記録し、必要なら実時間と仮想時計の検査を分離する。期限・監視用途のタイマーも保持する。 |
| DEV-143 | DEV-138〜142 | 全対象を再棚卸しし、未分類の固定待機と新規混入を検出する。許容例には理由と再確認条件を付ける。同一条件で時間、失敗率、タイムアウト、検査件数、CPU・メモリを比較し、全件の検出能力を維持する。 |

### リスクと見送り事項

状態条件が実際の完了より早い場合、検査が偽陽性になる。DEV-138〜140では遅延・失敗・状態差替えを合成し、成功条件と期限切れの双方を先にテストする。観測できない箇所は固定待機を直ちに除去せず、理由と再開条件を記録する。

全タイマーの一括置換、短い固定間隔への統一、期限の無条件短縮は見送る。製品の時間仕様や遅い環境での検出能力を損ない得る。新しい汎用待機基盤は既存ヘルパーで不足する利用箇所と効果を確認した後に判断する。

### 実行と停止条件

失敗する回帰テストから機能単位で移行する。GUIは `npm run test:ui`、通常とリンク専用は `npm run test:all` と `npm run test:all:links` を分けて実行する。必要な可視・配布スモークと、GUI実行成果物変更時の必須テスト成功後の配布ビルドを維持する。初期状態で成立、成立しない、期限切れ直前、取消、例外、解除漏れを確認する。検査漏れ、失敗率増加、資源利用悪化が判明した範囲は保留し、原因を調査する。短縮効果は同条件の実測まで未確定とする。

## 既定バックエンド変更の比較検証

目的はKoboldCppとllama.cppの比較証拠を揃え、既定変更の採否を判断できる状態にすることである。REQ-003、012、015、POL-003、既存のDEV-050の評価方法を参照する。Windows x64を対象とする。現段階では既定値をKoboldCppのまま維持し、変更の採否は比較後にユーザーが判断する。

### 測定前に固定する比較条件

- Windows x64で、許可済みの同一GGUFのSHA-256、量子化、CPU・GPU・RAM・VRAM、両サーバーの版・ビルド・実行物SHA-256を記録する。取得物が不足する場合は実測を開始しない。
- seed、文脈長、生成上限、温度、サンプリング、GPU割当、ケース集合とその指紋を一致させる。未対応設定は差分として記録し、同条件の比較から除外する。
- 開発集合と保留集合を分離し、各3反復を逐次実行する。順序はKoboldCpp先行とllama.cpp先行を交互にし、冷起動と準備済みの測定を分ける。外部負荷とキャッシュ状態を記録する。
- 起動、準備、生成、全工程の時間、成功・失敗理由、RAM・VRAMのピークを記録する。測定不能値は欠測とし、他処理の混雑が大きい試行は比較保留とする。資源上限は実行前に使用可能容量と設定から確定し、超過時は所有プロセスだけを終了する。
- 安全性、成果物、Verifier、Reporter、構造化出力の失敗増加は許容しない。時間・資源の中央値が10%以上悪化した場合は追加調査とし、測定不足や条件不一致では既定変更を推奨しない。実測前に閾値と条件を記録する。

2026-12-20の確認では `ATARAXIA_KOBOLDCPP_EXECUTABLE` と `ATARAXIA_KOBOLDCPP_MODEL` は未設定で、`llama-server` はPATHから検出できなかった。実行物の不在までは確認できていない。許可済みの配置先と指紋を照合できるまで実測を開始しない。

指紋は `node scripts/backend-artifact-fingerprint.js <GGUF絶対パス> <KoboldCpp絶対パス> <llama.cpp絶対パス>` で順次取得する。形式と読取中の変更を確認し、パスを含まない指紋JSONを比較記録の `artifact_fingerprints` に設定する。実ファイルを使った照合と実測は別途必要となる。

比較記録は `node scripts/assess-backend-comparison.js` に合成記録のJSONを標準入力で渡して照合する。入力例の構造は `tests-node/test-infrastructure/backend-comparison-evidence.test.js` の合成フィクスチャを参照する。計画にモデル・実行物・ケースの指紋、環境、設定、資源上限、外部負荷上限を記録し、試行に時刻、順序、結果、品質判定、測定値を記録する。終了コード0は人による確認に進める状態、1は追加調査、2は欠測・条件不一致・入力不正を示す。照合器は実行や指紋の採取を行わず、入力記録の真正性と意味的な保留集合の独立性は別途確認する。

### 実施順序と受け入れ条件

| 作業 | 依存 | 内容と受け入れ条件 |
|---|---|---|
| DEV-145 | なし | 同一GGUFのハッシュ、量子化、ハードウェア、両サーバーの版・ビルド、生成設定、seed、文脈長、ケース集合を記録する。実行順、反復回数、成功・失敗基準、許容差、資源上限を測定前に定める。開発集合と保留集合を分ける。 |
| DEV-146 | DEV-145 | Windowsで取得済みの許可された実行物を使い、起動、準備完了、停止、再起動、ポート競合、モデル不在、異常終了を比較する。手動管理とAtaraxia管理の操作数・復旧負荷を記録する。新規取得や永続保存は別途必要な許可の範囲で行う。 |
| DEV-147 | DEV-146 | 実接続で生成、JSON Schema、テンプレート適用、トークン計数、停止条件、生成パラメータ、ストリーミングを契約に照らす。未対応値・不正応答・期限切れの拒否を確認し、互換性の差を記録する。 |
| DEV-148 | DEV-147 | 同一の合成依頼でCoreの生提案、正規化後の実行列、全工程完走、成果物、Verifierの根拠、Reporterの回答を比較する。再試行・切断・起動失敗を分け、ケース別結果を保存する。少数例から一般的な成功率を保証しない。 |
| DEV-149 | DEV-147 | 冷起動・準備時間、初回応答、生成速度、総時間、RAM・VRAMのピークを同条件で反復測定する。モデル読込時間と推論時間を分離し、キャッシュ状態・欠測・他処理の混雑を記録する。未測定の資源は未確認とする。 |
| DEV-150 | DEV-147 | 画像入力、音声文字起こし、埋め込み検索の現行経路を確認する。モデル・サーバーが対応しない機能は代替サービスの必要性、操作負荷、資源競合、失敗時の挙動を記録する。KoboldCpp依存の機能を失う場合は明示する。 |
| DEV-151 | DEV-148、149、150 | 品質・速度・資源・運用・ライセンス・保守性の比較表を作り、測定条件と証拠を添える。推奨事項と見送り事項を分け、未確認とリスクを明示する。既定変更、追加検証、現状維持の判断材料を揃える。 |

### リスクと停止条件

両バックエンドでモデル形式やテンプレートが一致しない場合は差を記録し、同条件比較の結論を保留する。資源不足や許可拒否では該当実行を停止し、独立した契約検証を続ける。外部取得、既存サーバーの停止、ユーザーデータ変更は比較計画だけで許可されたと解釈しない。合成データと所有する一時領域を使い、終了確認後に所有範囲を清掃する。

実モデル比較の証拠は版・ハッシュ・条件・ケース別結果とともに保存する。実接続未実施を契約テスト成功で代替しない。製品実装を変更する場合はWindowsの関連テストと必須検証を行う。既定値変更や起動管理の製品実装は本計画の対象外とし、比較後の判断に委ねる。

### 検証段階の反復測定

`node scripts/evaluate-validation-stages.js --changed-path src/domain/evidence-retention.js` で逐次3反復を再現できる。全件と差分の結果、時間分布、システム全体のCPU稼働率を出力する。CPU稼働率はテスト自身の負荷も含み、外部処理だけの負荷は識別できない。定義の指紋変化、失敗、期限超過、出力欠落があれば比較を成立させない。検査範囲の同等性とCodex利用量はこのコマンドでは判定しない。

各試行の直前250msのシステムCPU稼働率も別に観測する。0.85を超えた試行と欠測を注意状態として報告する。短い事前観測では実行中の外部負荷を保証できない。最新の反復は高負荷・欠測とも0件で、指紋は一致した。全件中央値13,929ms、差分中央値4,254msだった。

DEV-135の比較器は実行直後250msも観測し、前後の負荷差が0.25を超える場合は時間の解釈を保留する。実行中の高負荷・欠測も引き続き保留し、同じ反復の差分時間を併記する。外部負荷の帰属は判定できない。2026年12月22日のWindowsでセッション検索を変更指定して各3回逐次実行した。全件中央値12,643ms、選択中央値13,242msで、双方594ファイルに復帰した。反復内の差は212〜879ms、中央値599ms。指紋は一致した。短縮効果は認定しない。

全件復帰の原因となっていた4ファイルの固定ローダー・偽ローダー・文字列fixtureを再監査し、指紋を更新した。内容変更時の全件復帰は維持する。再測定では検索変更が594ファイルから116ファイルへ絞られ、全件中央値12,712ms、選択中央値5,566msだった。検索の未読・日時と所有確認の3変異は各3反復で失敗名が一致した。外部負荷の帰属と全変更の検出同等性、Codex利用量の削減は未確定である。

`node scripts/evaluate-test-detection.js --compare-stages` は子プロセス内でのみ実装を変異させ、通常全件と差分の失敗を比較する。証跡所有確認・参照済み保持・リンク除外とCore成功証拠の4変異で、全件・差分とも対応する検査が失敗した。差分は77件・35件だった。代表例の結果であり、他の変更の検出や手戻りの同等性は未確認である。

同コマンドで定義の指紋が一致した反復では、全件556ファイルの中央値14,122ms、差分18ファイルの中央値4,293msだった。全件3,396件中5件スキップ、差分77件成功。システムCPU稼働率は全件0.834～0.910、差分0.354～0.872で、外部負荷の影響を除いた短縮率は未確定である。

2026-12-20にWindowsで `src/domain/evidence-retention.js` を変更指定し、通常全件と差分選択を交互に3回ずつ逐次実行した。全件の経過時間は13,486～14,746ms、中央値13,820ms、90百分位14,746msだった。差分選択は4,251～4,435ms、中央値4,422ms、90百分位4,435msだった。

全件555ファイル・3,394件中5件スキップ、差分18ファイル・77件は全試行成功した。検査範囲は異なる。証跡保持の代表故障は別途実テストで検出した。全件と同等の検出能力、失敗後の手戻り、Codex利用量の削減は未確認である。外部負荷の影響も排除できない。

## セッション行の背景範囲の回帰修正

DEV-144 はプロジェクト配下と最近のセッションの行を対象とする。REQ-014、POL-018、POL-020に従い、選択・ホバー時の背景がセッション名側だけに限定されず、右側の操作領域を含む行全体に連続して表示されるよう修正する。

### 調査結果

`src/electron/project-ui.js` の `createSessionRow` は選択ボタン、新規セッション、メニューを同じ `li.session-row` の子として作る。`src/electron/styles.css` の行は3列のGridで、選択ボタンは1列目だけを占める。一方、選択・ホバーの背景は主に選択ボタン自身に指定されている。この組合せでは右側の操作列が背景範囲から外れる。最近のセッションには別の選択色規則もある。ソース上の原因候補であり、実描画による再現確認は未実施である。

### 仕様の明記と修正方針

- 実装時に `docs/SPECIFICATION.md` へ、プロジェクト配下と最近のセッションの共通仕様を明記する。ホバー時と選択時の背景は、名前・補足情報・右側の操作ボタン領域を含む行の利用可能幅全体に連続して表示する。通常時、選択中のホバー、押下、フォーカス、メニュー展開、無効時の色と優先順位を定義する。背景の適用範囲とクリック可能範囲はそれぞれ明記する。
- 共有行を背景の描画領域とし、共有の意味色と状態規則を使う。子の背景が行の色を覆わないよう整理する。操作アイコン自身のホバー・押下・フォーカスの識別と文字のコントラストを維持する。選択操作と右側ボタンのクリック・右クリック・キーボード操作は独立させる。

### 再発防止と受け入れ条件

- まず両一覧の通常・ホバー・選択・フォーカス状態を非表示Electronで再現し、行と選択ボタンと操作列の矩形・計算済み背景色を比較する。選択中のホバー、メニュー展開、無効状態も確認する。
- 分岐の字下げ、長い名前、状態表示、狭い幅、操作ボタンの表示切替で行の背景が途切れず、矩形が変わらないことを日英・両テーマで確認する。既存のCSS宣言だけを照合するテストも実描画の期待に合わせ、共有行の両利用箇所に回帰検査を追加する。
- 操作列の背景色を単純に複製すると状態色が競合する可能性があるため、行と子の状態優先順位を確認する。行全体を選択ボタンで覆って別操作を妨げる方式は見送る。Windowsで通常・リンク・GUIテストを実行し、必須テスト成功後に配布ビルドと関連スモークを確認する。
- 先に、背景が名前側に限定された状態を失敗として検出する回帰テストを追加する。CSSの宣言確認に加え、実Electronで操作列を含む行の背景領域、子要素の計算済み色、選択・ホバーの実表示を検査する。透明な子を含む場合は祖先の背景と描画順も確認する。
- 共有部品の変更時は両一覧を必須の回帰対象に登録する。行の矩形安定性だけで合格とせず、右端までの背景、状態色、操作の配送を検査する。背景を選択ボタンだけに戻した合成変更をテストが検出できることを確認し、仕様とテストの対応をレビューする。

### 2026-12-20の追加検証

Windows x64で通常3,292件成功・5件スキップ、リンク専用5件成功、非表示GUI、日英表示スモーク、配布ビルドと配布スモークが成功した。配布先は dist/electron-windows-x64/Ataraxia-win32-x64。ログは runtime/test-all-ui-audit-final5.log、runtime/test-links-ui-final.log、runtime/test-ui-final6.log、runtime/smoke-source-ui-audit-final5.log、runtime/package-ui-final6.log、runtime/smoke-packaged-ui-final6.log。

共有ホバーはプロジェクト52、会話127、設定221、ダイアログ228、メニュー345要素を測定し、矩形変化はなかった。ダイアログ53件とメニュー66件を巡回した。現行指紋と照合した代表配置の証拠は runtime/ui-audit/ui-render-c2a8d09c-a839-4512-adf4-22edf990e7d6.json。DEV-104の固定英文の残件、DEV-105の状態確認に留まる194操作、DEV-107のWindows実支援技術と強制色は未完了であり、DEV-108の総合判定は保留する。


## 最優先の割り込み計画

ユーザー指示により、Codex利用量と開発効率の改善を最優先とし、GUIテスト重複の36案も最優先に割り込む。既存作業の状態と受け入れ条件は保持する。実装・測定は未完了である。

### 全体のGoal

Codexの利用量を抑えつつ開発効率、検出能力、安全性を維持する。DEV-120〜135とDEV-152〜187の全条件を満たし、関連する既存の必須検証と計画の残条件を確認する。全必須条件の証拠が揃うまで全体を完了にしない。統合計画全体を対象とする単一のGoalを登録済みである。状態は実施中として扱い、完了条件の達成後にのみGoalを完了する。

### 対象と優先順位

Windows x64を対象とする。並列化など資源負荷を増やす高速化、要求・設計方針の変更、必須検証の省略、外部サービスへの送信は対象外とする。GUIの実表示・配布確認は既存指示に従う。検証環境の外部負荷を記録し、単発の時間差で効果を断定しない。

まず DEV-120、121、122、128、130 で測定・出力・証拠を整える。DEV-123〜127、129、131〜134 は既存の受け入れ条件と依存関係を守って試行する。DEV-135 は全体比較で判定する。GUI側は DEV-158、182、187、183 の基準測定を先行し、DEV-184、185 の検出試験を準備する。各代表化の後に DEV-186 で全件との検出差を確認する。独立作業は依存を満たした順に進める。

### GUI検証の改善と受け入れ条件

| 作業 | 受け入れ条件 |
|---|---|
| DEV-152 共有ホバーの代表検証 | 行と操作の種類ごとに代表を選び、共有状態と個別例外の検出を全件監査と比較する。 |
| DEV-153 全ホバー監査の分離 | 通常の代表検証と全要素監査の実行条件を区別し、必須GUI検証と共有変更時の全件監査を維持する。 |
| DEV-154 ホバー測定範囲の縮小 | 対象と祖先の矩形・配置を検査し、広域の再配置が起きる合成例も検出する。 |
| DEV-155 ポップアップ代表検証 | メニュー種別、画面端、無効項目の代表と個別例外で配置・操作を確認する。 |
| DEV-156 配布スモークの役割整理 | ソース側の機能検証と配布側の起動・資産・IPC・保存の検証を対応付け、配布固有の失敗を検出する。 |
| DEV-157 GUI単体検証の重複整理 | 同一指紋と環境の成功証拠がある純粋GUI単体検証だけ再利用し、必須の非表示検証は実行する。 |
| DEV-158 GUI段階別時間の記録 | ホバー、アクセシビリティツリー、描画、IPCの時間と件数を分離し、失敗と欠測を識別する。 |
| DEV-159 セッション共通操作の代表化 | 共通テンプレートの状態を代表検証し、異なる権限・選択・保存経路は残す。 |
| DEV-160 セッション固有状態の維持 | 所有、選択、権限、永続化の誤配送を各セッションの軽量検証で検出する。 |
| DEV-161 一覧の境界値検証 | 長い名前、空、複数行、履歴・アーカイブを代表ケースで確認する。 |
| DEV-162 サブメニュー種別の検証 | エクスポート、プロファイル、プリセットの開閉・選択・取消を検証する。 |
| DEV-163 画面端での配置検証 | 表示領域の各端で配置方向と対象との非重複を確認する。 |
| DEV-164 一覧規模と時間の測定 | 合成一覧の件数別に時間・メモリを測り、増加傾向と検査件数を記録する。 |
| DEV-165 ダイアログ名の静的検証 | DOMの名前と説明の対応を検証し、実アクセシビリティツリーの確認対象を定義する。 |
| DEV-166 ダイアログの実ツリー確認 | 共有ダイアログ種別の代表と例外を実ツリーで検証し、全件監査経路を維持する。 |
| DEV-167 設定画面の組合せ整理 | 基本幅で全タブを確認し、拡大率と幅で挙動が変わる境界を追加検証する。 |
| DEV-168 テーマ切替の巡回順 | テーマ単位に画面を巡回し、切替回数と表示・フォーカス状態を比較する。 |
| DEV-169 翻訳と表示の代表検証 | 日英の翻訳キー、書式、アクセシブル名、折り返し、フォーカスの差を確認する。 |
| DEV-170 非表示と表示検証の分担 | 非表示で検査可能な操作と実ポインター・フォーカスが必要な経路を分類し双方を維持する。 |
| DEV-171 共有操作検査の統合 | 共有操作契約の検査を一元化し、画面固有の結果と副作用は各機能に残す。 |
| DEV-172 GUI単体の成功証拠共有 | test:allとtest:uiの重複対象を照合し、指紋一致時だけ純粋単体の再利用を検証する。 |
| DEV-173 GUI変更影響の選択 | 共有CSS、部品、翻訳、IPCの逆依存を選択理由とともに検証する。 |
| DEV-174 未知変更の全件復帰 | 削除、動的依存、未登録変更で安全に全件へ戻ることを合成変更で確認する。 |
| DEV-175 配布成果物の同一性確認 | 標準配布物の指紋・所有範囲・実行条件を確認し、必須再ビルドと配布検証を維持する。 |
| DEV-176 ソースと配布の受け入れ対応 | 機能ごとのソース・配布検証を対応付け、配布固有の境界を残す。 |
| DEV-177 文字列検査の見直し | 振る舞い検査へ移せる文字列検査と必要な構造・安全性検査を分類する。 |
| DEV-178 静的解析の実行内再利用 | 操作経路一覧などの解析を同一入力の実行内で共有し、非共有時と結果を照合する。 |
| DEV-179 状態条件待機への移行 | 固定待機を観測条件に移し、期限、取消、後始末、失敗診断を維持する。 |
| DEV-180 取消後の遅延応答検証 | 明示的に応答を解放し、取消済み要求が状態や保存を変更しないことを確認する。 |
| DEV-181 全件監査の実行条件 | 必須条件と変更時の追加監査を明文化し、現行の必須検証を維持する。 |
| DEV-182 重複条件の時間と件数 | 条件別の回数、時間、失敗を記録し、重複と固有検査を区別する。 |
| DEV-183 セッション規模の測定 | 合成セッション件数別の時間・メモリと検査件数を比較する。 |
| DEV-184 共有CSSの変異検査 | 所有する合成環境で共有CSSを変異させ、代表検査の検出能力を確認する。 |
| DEV-185 誤配送の変異検査 | 合成セッション間の誤配送を注入し、軽量検査が失敗することを確認する。 |
| DEV-186 代表検査と全件の比較 | 同一合成変異で検出結果を比較し、代表検査が見逃す範囲を全件検査に残す。 |
| DEV-187 共有環境の測定条件 | 外部負荷、CPU、メモリ、I/O、タイムアウトを可能な範囲で記録し欠測を明示する。 |

### GUI改善の依存関係

| 作業 | 先行作業 |
|---|---|
| DEV-152 | DEV-158、DEV-184 |
| DEV-153 | DEV-158、DEV-181 |
| DEV-154 | DEV-158、DEV-184 |
| DEV-155 | DEV-158 |
| DEV-156 | DEV-158 |
| DEV-157 | DEV-172 |
| DEV-158 | なし |
| DEV-159 | DEV-160、DEV-185 |
| DEV-160 | DEV-185 |
| DEV-161 | DEV-183 |
| DEV-162 | DEV-155 |
| DEV-163 | DEV-155 |
| DEV-164 | DEV-183 |
| DEV-165 | なし |
| DEV-166 | DEV-165 |
| DEV-167 | DEV-158 |
| DEV-168 | DEV-158 |
| DEV-169 | DEV-165 |
| DEV-170 | DEV-181 |
| DEV-171 | DEV-160、DEV-184 |
| DEV-172 | DEV-182 |
| DEV-173 | DEV-174 |
| DEV-174 | なし |
| DEV-175 | なし |
| DEV-176 | DEV-175 |
| DEV-177 | なし |
| DEV-178 | なし |
| DEV-179 | なし |
| DEV-180 | DEV-179 |
| DEV-181 | なし |
| DEV-182 | DEV-158 |
| DEV-183 | DEV-158 |
| DEV-184 | DEV-158 |
| DEV-185 | DEV-158 |
| DEV-186 | DEV-152、DEV-154、DEV-159、DEV-160、DEV-171 |
| DEV-187 | なし |

依存先の測定・変異試験を先行する。代表化で検出できない固有経路は全件検査に残し、依存不明時は全件検査へ戻す。

### 共通の検証と停止条件

DEV-152〜187 は代表化の前に既存の全件検査と対象数を保存する。共有部品の利用先、動的要素、固有例外を対応表にし、合成変異で検出能力を比較する。条件待機には成功条件、取消、期限と診断を設ける。専用の合成領域だけを使い、既存データを変更しない。

開発時は関連テストを先行し、最終確認はWindowsの npm run test:all と別実行の npm run test:all:links を用いる。GUI変更は npm run test:ui と必要な表示・配布スモークを実施する。GUI実行成果物に影響する場合は必須テスト成功後に npm run package:desktop を既存の上書き手順で実行する。通信・対話環境の許可境界を守り、未実施や失敗を成功扱いしない。

Codex利用量は公式に取得できる値と代替指標を区別する。小変更、共有変更、失敗調査で対象件数、成功・失敗、経過時間、出力、再試行、取得可能な利用量を比較する。利用量が取得できなければ削減率を断定しない。検出漏れ、品質低下、診断不能、権限拒否があれば該当案を保留し従来手順へ戻す。測定に使う追加資源と時間も記録する。

利用量改善の追加検討では DEV-121、122 で検索範囲・出力上限・失敗詳細の再取得を評価し、DEV-123、128 で指紋付きの引き継ぎと証拠保持を評価する。DEV-124、125、133 で依存変更・削除・外部状態を含む再利用の誤判定を試験する。DEV-126、127、130 で失敗の集約、変更単位、既存スクリプトの利用を比較する。DEV-129、131、132、134 では指示の欠落、分割の重複、文脈移行、利用可能な設定の品質と費用を確認する。設定変更や追加エージェントを自動採用しない。

計画の完了には各作業の実装または明示された評価結果、Windows検証、比較証拠、未達条件の解消を要する。対象外への変更や既存の保留条件の解除は根拠を記録する。

### GUI時間の実施記録

Windows x64の表示GUIスモークで共有ホバーを測定し、`runtime/test-performance` の `gui-visible:all` 記録へ20項目を保存した。領域別の合計はプロジェクト1878 ms、会話4401 ms、設定8500 ms、ダイアログ14930 ms、メニュー20434 msだった。単回測定であり外部負荷がある。renderer時間は観測待ちを含むため各項目を加算しない。実行時間の短縮や検出能力の改善は未判定である。非表示スモークはこの表示側監査を実行しない。

### ホバー待機の比較記録

共有祖先の疑似状態を維持し、各対象では矩形取得によるスタイル確定と実行中の配置遷移の完了を観測する。全対象の検査と終了時の解除確認は維持する。合成の即時変化、幅の遷移、変化なしで旧描画待ち方式と結果が一致した。失敗時も疑似状態と合成CSSを解除する。

Windows x64の表示GUI記録 `run-ff63d0e0-0beb-4f4a-86ea-3ab54ce6a863.json` は共有ホバー50106 ms、全体173244 ms、システム負荷比0.21だった。変更後の `run-eea874c6-7fa2-4d32-939d-6fc5aca59d48.json` は22007 ms、146299 ms、負荷比0.12だった。各一回の比較であり、外部負荷やキャッシュの影響を分離できていない。継続測定と追加の変異検証が残る。

Windows通常3315件中3310成功・5スキップ、リンク専用5件成功、GUI受け入れ、表示・配布スモーク、Windows x64配布ビルドを確認した。初回の合成CSSはCSPで適用されず失敗したため、合成要素に限定したElectronのCSS挿入と解除へ修正した。

### 追加検証

直接観測方式の表示GUI記録では共有ホバー合計22007 ms、表示スモーク全体146299 msだった。旧方式の記録との単純比較では共有ホバー約56%短縮となる。対象数の匿名記録を実行器へ追加し、欠測・ゼロ・復元失敗の単体検査を確認した。実環境ではプロジェクト52、会話127、設定221、ダイアログ228、メニュー345の計973対象で、変化0・復元成功を記録した。ダイアログ53、メニュー66を訪問した。反復比較は残る。

通常suiteは3317件中3312成功・5スキップ、リンク専用5件成功。GUI受け入れ、表示・配布スモーク、Windows x64配布ビルドも成功した。通常suiteの一度の失敗は対象テストの単独実行と全件再実行で再現しなかった。原因は未確定である。

表示測定の今後の記録では、ソースと配布の実行モードを分け、チェックアウトのUI指紋を保存する。旧記録には実行モードの区別がないため、記録時の実行経緯も確認して比較する。配布物そのものの指紋は別途確認が必要である。

### 再開と失敗診断の改善

`npm run progress:development -- --next 5` は計画順の実施可能状態の項目を最大5件表示する。先行条件を照合して選択する。 `--brief` は根拠を末尾400文字までに制限し、省略の有無を示す。全文は `--item` で取得する。`--item DEV-123` は指定IDを表示し、複数指定と `--json` を併用できる。限定JSONでは全体集計と選択項目を分け、全項目本文を出力しない。既定の出力は維持する。

TAP失敗要約は同一ファイルの子ケースが確認できる場合だけ重複するファイル失敗を省く。独立したファイル失敗と位置不明の失敗は保持する。合成テストで同名ファイルの別ディレクトリと子ケースを照合した。利用量の実測比較は未実施である。

### 変更影響選択の追加記録

実行器は関連パスの消失時に全件へ戻し、依存解析と成功再利用を省いて全件を実行する。危険なパスは存在確認より先に拒否する。評価6件は成功し、削除と未登録は各551ファイルへ復帰した。共有変更の検出範囲と選択理由の継続評価が残る。

DEV-174 の追加検証では、未確定のモジュール読み込みと実行時ローダーを検出した場合に全件へ戻す。外部パッケージや固定ワーカーを使う既存境界は内容の指紋を照合し、変更時は再監査まで全件へ戻す。合成評価7件と対象の依存解析20件が成功した。ワークフロー変更の実行器確認は118ファイル、827件中826成功・1スキップで、全件復帰は発生しなかった。Windows通常suiteは3,324成功・5スキップ、リンク専用5成功だった。

### 利用量と出力の実施記録

DEV-170 の検証分担では、`test:ui` の非表示ElectronでDOMイベント、IPC、配置、アクセシビリティを確認する。`smoke:electron` は実ウィンドウの起動、表示、フォーカス、入力を含む。`smoke:packaged-electron` は配布実行ファイルと収録資産を含む経路を確認する。各経路の成功を個別に記録し、非表示の成功で表示・配布の実施を省略しない。

DEV-176 のWindows受け入れ対応を次に示す。配布版は `ATARAXIA_PACKAGED_APP_PATH` で同じ表示スモークを実行する。両方の成功を確認した。

| 機能 | 共通の表示検査 | 配布固有の確認 |
|---|---|---|
| 起動・設定 | 保存設定、空Project、再起動、初期化 | 実行ファイル起動、資産と実行依存の収録 |
| セッション・会話 | 要約、検索取消、分岐、文脈除外と復元の保存読戻し | 配布IPCからの保存と読戻し |
| GUI・翻訳 | 配置、アクセシビリティ、英語表示、操作結果 | asar収録、配布画面の実表示 |
| 診断 | 起動失敗ログ、ワークフロー診断 | 配布版診断バンドルと診断実行 |
| 配布境界 | ソース側の契約テスト | ライセンス収録、ユーザーモデル・開発ツール除外、標準配布指紋 |

DEV-175 の `node scripts/verify-desktop-package.js` は標準配布先の実パスとWindows x64 GUI形式を確認し、対象ソース・翻訳・資産をasarの内容と照合する。設定テスト順の変更後にWindowsで472ファイルが一致した。配布スモークは418検査で成功した。実行ファイルSHA-256は `fbb615d0ff5949a9bc6670794302cb47da643e7c500659831c091cad4f229c7a`、asarは `7c12990b9ba351a48e442f8bac4caf694ed72e56361701c1ffa2152e568c093d` だった。検証器は依存パッケージ全体の同一性を保証しないため配布スモークを維持する。

DEV-163 の四隅検査でSessionメニューに共有CSSの上余白が加算されることを検出した。固定座標配置時の余白をゼロに修正した。Windows通常3,365成功・5スキップ、リンク専用5成功、GUI全件、表示・配布スモークが成功した。Windows x64、Electron 45.6.1の標準配布物を更新した。非表示GUI記録は `runtime/test-performance/run-f351eaa1-d9cd-42bf-856e-d0f29adc3fcb.json`。

2026-12-20 08:41 UTCにCodexの読み取り専用利用枠から7日間の使用率4%を確認した。先行観測も4%で、丸めと他作業の影響があるため節約量は算定できない。同じGoalの累積トークンは1,010,399から1,029,075へ増加した。差分18,676は観測間のGoal全体の使用量であり、個別変更の比較値には使わない。共有枠の差分計算は期間・リセット時刻が一致する場合に限り、百分率ポイントで返す。実課題の反復比較と品質確認は残る。

DEV-157 は `test:ui:changed` の機能を絞れた場合だけ純粋テスト再利用を有効にする。監査済みファイル、依存、実行環境、規則の指紋を照合する。合成GUI suiteの初回は1件実行、2回目は1件再利用した。全GUI実行は再利用を無効にし、非表示Electronまで成功した。Windows通常3,355成功・5スキップ、リンク専用5成功を確認した。

DEV-127 は会話時刻の製品ファイルとテストファイルを別々に指定した場合と、一括指定した場合をWindowsで比較した。個別は143＋1ファイル、一括は143ファイルで全件成功した。選択時間は個別855＋825 ms、一括861 msだった。単一試行の観測であり、Codex利用量や手戻り削減率は算定していない。

DEV-124、173 は合成変更10例を照合した。共有CSS、翻訳、IPC、削除、動的読み込み、未知変更は全553ファイルへ戻った。CSSのダイアログ配置検査の対応漏れを追加した。共有判定は共有資源と直接の製品参照が複数あるモジュールを対象とする。Windows通常3,353成功・5スキップ、リンク専用5成功を確認した。

DEV-122、128 のGUI検証は段階ごとの終了状態と時間を出力し、非表示検証の記録先、環境、画面ソース指紋を関連付ける。画面ソース指紋は `src/electron`、`assets/ui-icons`、`locales` と画面設計資料を対象とする。全製品依存や実表示の品質は保証しない。Windows通常3,341成功・5スキップ、リンク専用5成功、GUI通常1,114成功と非表示Electron成功を確認した。非表示記録は `runtime/test-performance/run-57fd2b68-6aec-4fe5-85d8-337382acf6e0.json` で、実行前後の画面指紋が一致した。GUI非表示段階は91,559 msだった。

DEV-125 の差分実行では、同じ会話時刻表示の変更指定を2回実行した。143ファイル・879件のうち、2回目は監査済み1ファイル・2件だけを再利用した。明示全件では再利用を行わず、3,341成功・5スキップだった。非表示GUI実行器変更後に固定ローダーの監査指紋を再照合し、未知ローダー0件を確認した。

DEV-129 は共通指示に重複するスキル組み合わせ例を除去し、選択表と共通規則を維持した。旧見出しへの依存で資料テストが失敗したため、各スキルへの参照と共通手順の規則を直接検査するよう修正した。資料契約と再利用の限定テスト34件が成功した。

DEV-130 は進捗スクリプトの状態別件数を正本の表と照合した。資料テストの実失敗を要約した際は対象位置を取得でき、旧見出しへの依存を手動調査で確認した。分類不能な例外を原因確定には使わない。GUI段階の欠測・失敗も要約テストで確認した。

DEV-172 の照合ではGUIの210ファイルが通常全件553ファイルに含まれた。配色検査関数の構造を文字列として検査する1件を監査し、差分実行2回目に限り再利用した。テスト・依存の内容変更と失敗記録では再利用しないことを試験した。GUI受け入れでは全GUI検証を引き続き実行する。再利用対象1件の時間短縮効果は未測定である。

DEV-187 は親NodeプロセスのCPU時間とファイル操作数の差分、RSSと空きメモリの端点、システムCPU稼働比率、期限切れを記録する。Windows通常、非表示、表示GUIはそれぞれ12,264、91,353、144,015 msで成功した。記録IDは順に `81130d4a-c806-44b4-8653-d6b47a859a86`、`48117687-4b74-4763-a919-cc0d2daf4d7d`、`1ec91c14-4000-4292-b01e-7833001017e7`。システム負荷は他プロセスを含み、個別の外部負荷や子プロセスの資源量は特定できない。I/O値はOS提供の操作数で、取得不能時はnullとする。

DEV-158 は非表示Electronで実アクセシビリティツリー取得、合成セッションのIPCハンドラー、画面取得を個別に計測する。記録 `runtime/test-performance/run-facc8de9-f6b8-41bf-bd35-2cb299e29251.json` は順に2回・70 ms、3回・11 ms、1回・29 msで失敗0。IPC値は代表ハンドラーの処理時間で、通信往復全体は含まない。共有ホバーは既存の描画・デバッガー・観測時間を利用する。Windows通常3,345成功・5スキップ、リンク専用5成功、GUI通常・非表示・表示・配布スモークが成功した。Windows x64、Electron 45.6.1の配布ビルドを標準出力先に更新した。

DEV-183 の `node scripts/evaluate-session-search-scale.js` は合成検索を10、100、1,000件で各3回逐次実行する。Windowsの読取数は各規模で10、100、1,000、一致数は5、50、500だった。時間中央値は0.174、0.284、2.135 ms。ヒープとRSSは各試行の端点を出力する。実ストレージやGUI描画の時間は含まず、GCによる変動がある。

DEV-182 のWindows表示GUI記録 `aa0fa7df-df9e-4c29-b5ff-af7436f73b57` では、プロジェクト52、会話127、設定221、ダイアログ228、メニュー345対象を測定した。設定の70件は同一DOM要素の再観測だった。各領域は矩形変化0、復元成功。時間は順に466、1,151、1,747、8,726、11,257 msだった。DOM要素の一致は画面状態や検査内容の一致を保証しないため、検査は維持する。途中失敗時に結果が返らない領域の件数は欠測となる。Windows x64配布ビルドと配布スモークは成功した。

DEV-184、185 は作業ツリーのCSSやRendererを変更せず、メモリ内の合成変異で検証した。共有アイコン枠の変更は代表規則と全CSS規則で検出した。プロジェクト誤配送とセッションID誤配送を実Rendererの合成操作へ注入し、選択先照合で検出した。プロジェクトだけの代表照合ではID誤配送を見逃すため、ID照合を全件側に残す。GUI全体の変異検出能力はこの2例から保証しない。

DEV-181 は `tests-node/EVIDENCE_RETENTION.md` に検証段階と追加監査の条件を整理した。コマンドの存在、全件実行、許可拒否時の停止、非表示検証で表示検証を代替しないことを資料契約テストで確認した。

DEV-126 は実Nodeの例外を既知コード、テスト位置、作業ツリー内のスタック位置で集約する。未知コードと本文は要約に含めない。分類は原因調査の手掛かりとし、自動再試行しない。失敗fixtureの assertion・モジュール解決失敗、独立失敗、上限、未知例外を検証した。実際の対応表登録漏れは対象テストの原因を確認して修正し、限定検証後にWindows通常3,339成功・5スキップ、リンク専用5成功を確認した。

DEV-123 は `scripts/development-checkpoint.js` で対象ファイル、計画状態と関連記述、環境、既存証拠を照合する。実行時の製品ソースも照合する場合は、テスト実行時に `--evidence-file src/domain/example.js` を指定する。複数指定でき、共通の規則・実行器の指紋も記録する。例として `node tests-node/run-test-and-prune.js --changed-path src/domain/session-search-query.js --evidence-file src/domain/session-search-query.js` を実行し、得られた記録IDと対象テストを引き継ぎに指定した。Windowsで791件成功し、テスト・製品ソース・環境の照合が一致した。計画の同一状態での条件変更、証拠欠測、失敗は再確認とする。旧形式の引き継ぎと保持期限で消えた記録は再取得する。

2026-12-20のWindows x64検証は通常3,333成功・5スキップ、リンク専用5成功、GUIの6通常suiteと非表示Electronが成功した。指定テストの部分実行、指紋不一致、計画状態変更、失敗証拠の再確認を合成テストで確認した。

DEV-128 のNode実行器はテスト定義と実行規則の指紋を実行前後に照合し、性能記録へ保存する。要約には環境、指紋、記録先、対象ファイル数を含める。指紋の欠測・不一致は検証失敗とする。製品依存全体の同一性や成功再利用は保証しない。対象なし・全件スキップも要約では検証済みにしない。Windows通常3,331成功・5スキップ、リンク専用5成功を確認した。GUI経路は6通常suiteと非表示Electronが成功した。

DEV-121 は `scripts/find-development-context.js` で正本ID、明示資料の検索、見出し、行範囲を取得する。実パスと対象範囲を確認し、件数・行長の上限と省略数を示す。REQ-014、POL-018、KNW-001、DEV-121、MIG-01 の定義を照合した。2026-12-20の測定では5資料371,086バイトに対し、各2一致までの出力は2,462バイトだった。トークン数と利用枠の実測値は得られていない。
 識別子や明示行範囲の長い条件を読む場合は `--full-lines` を指定する。各行4,096文字を超える場合は省略を通知する。

参照コマンドの3テストとWindows通常suite 3,327成功・5スキップ、リンク専用5成功を確認した。初回の全件検証でファイル読取境界の検証先登録が不足していたため、登録と指紋を更新して再検証した。

2026-12-20の追加検証ではWindows通常suite 3,323成功・5スキップ、リンク専用5成功を確認した。削除時の全件復帰、独立したTAP失敗の保持、進捗の限定表示、反復測定の合成ケースを検証した。資料契約の初回失敗は参照資料の更新途中に発生し、更新後の単独検証と全件検証が成功した。

反復比較では `baseline_trials` と `candidate_trials` に各試行の記録配列を指定する。各側3試行以上で条件と検証結果を照合し、中央値、90百分位、最小・最大値を出力する。欠測した指標はnullにする。合成試験の成功を実利用量の節約実績には算入しない。

DEV-120 の比較器 `scripts/development-work-measurement.js` は標準入力のJSONにある `baseline` と `candidate` を比較する。各記録には `case_id`、条件識別子 `conditions`、検証名と真偽値の `checks`、`metrics` の `elapsed_ms`、`tool_calls`、`output_bytes`、`retries` を指定する。欠測は省略またはnullにする。`usage` は取得できた場合だけ出典 `goal_tokens` または `account_quota` と `value` を記す。利用量の出典と測定期間・単位を条件識別子に反映する。Goalのトークン数はアカウント全体の利用枠を表さない。条件・検証範囲・成功状態が一致しないケースは比較対象外とする。実課題の測定と採否判断は未実施である。

DEV-122、128 の `scripts/summarize-development-test-output.js` は標準入力または `--file` で受けた実行器出力から件数、失敗、時間を要約する。終了コードは成功0、失敗1、情報不足2とする。PowerShellでは実行結果と元の終了コードを保持してから要約へ渡す。詳細診断には実行器が保存した証拠を参照する。要約だけで必須検証の実施範囲を判断しない。

Windowsの通常suiteは3306件中3301成功、5スキップ、リンク専用は5件成功を確認した。通常suiteは新規境界の検証先登録前に一度失敗し、登録後に成功した。比較器追加後の通常suiteは3310件中3305成功、5スキップ、リンク専用は5件成功だった。その後GUI時間記録を追加し、表示・非表示・配布スモークとWindows x64配布ビルドを確認した。最終の通常suiteは3312件中3307成功、5スキップ、リンク専用は5件成功。非表示GUIは通常環境で起動失敗し、許可済みの昇格実行で成功した。

## DEV-188 AGENTS.mdと専用スキルの整理

- 状態: 完了
- 対象: 承認された案-01〜案-06。共通指示を整理し、GUI・検証・資料・引き継ぎの手順をプロジェクト専用スキルへ分離する。
- 対象外: 製品動作、要求・設計方針の変更、ユーザー全体のスキルの変更。
- 依存関係: 共通の承認境界と正本参照を保持した上で、各スキルの適用条件と参照を整える。
- 受け入れ条件: 共通制約が常時参照でき、4スキルが対象作業と対象外を区別し、移動した詳細へ到達できる。
- 検証: スキル検証器、資料契約、Windows通常suiteと必要なリンク専用suite、差分検査。
- 停止条件: 要求・設計方針の変更や権限境界の拡大が必要になった場合は該当範囲を停止する。

- 結果: 共通の承認境界と正本をルートに保持し、GUI・検証・資料・再開の詳細を4スキルへ分離した。docs/AGENTS.mdの重複を削減し、棚卸し分類と資料契約を更新した。
- 検証結果: Windows x64の通常suiteは3,312成功・5スキップ、リンク専用は5成功。資料契約24件成功。初回の通常suiteでGUI翻訳テストと指示文の一致検査が失敗した。指示の表現を修正後、翻訳テストの単独確認と通常suiteの再実行が成功した。Python実行環境がなく skill-creator の quick_validate.py は実行できなかったため、資料契約で4件の名前・説明・参照先・未完了記述を検査した。GUI実行物は変更していない。

## DEV-189 AGENTS.mdと専用スキルの追加改善

- 状態: 完了
- 対象: 承認された案-01〜案-07。適用条件、検証段階、GUI表現、条件別参照、再開時の証拠、スキル契約検査、共通指示を整理する。
- 対象外: 製品動作、要求・設計方針、ユーザー全体のスキル。
- 依存関係: 共通制約を保持して参照を分割し、検査と棚卸しを更新する。
- 受け入れ条件: 必須検証と権限境界を維持し、各スキルの適用条件・参照先・検証入口が一致する。
- 検証: 資料契約、Windows通常suite、リンク専用suite、棚卸し、差分検査。
- リスクと停止条件: 必須検証の欠落や要求・方針の変更が必要になった場合は該当範囲を停止する。

- 結果: スキル適用を作業別に整理し、検証の段階とロール・実モデル評価の参照を分割した。GUIの旧基盤表現をCSSへ更新し、再開時に指紋・進捗集計範囲を照合する手順を追加した。共通指示からGUI詳細を移し、資料契約を強化した。
- 検証結果: Windows通常suiteは3,314成功・5スキップ、リンク専用5成功。資料契約26件成功。進捗集計は対象表と移行台帳を読み取ることを確認した。GUI実行物、要求、設計方針は変更していない。

## DEV-190 AGENTS.mdと専用スキルの検証境界改善

- 状態: 完了
- 対象: 承認された案-01〜案-07。配布検証、許可境界、証拠再利用、スキル選択、契約検査と効果測定を改善する。
- 対象外: 製品動作、要求・設計方針、ユーザー全体のスキル、新しいスキルや経路基盤。
- 依存関係: 変更前の測定、失敗する契約検査、指示と参照の更新、棚卸し、全件検証の順に進める。
- 受け入れ条件: 必須検証と安全境界を保持し、条件別参照が到達可能で、測定範囲と限界を記録する。
- 検証: 資料契約、Windows通常suite、リンク専用suite、棚卸し、差分検査。
- リスクと停止条件: 要求・設計方針の変更や許可境界の弱体化が必要なら該当範囲を停止する。

### DEV-190の測定と検証

2026-12-20にWindowsで比較した。各例でルート指示、該当スキル、通常必要な参照資料の生ファイル容量を合計した。GUI例はGUIと検証の参照、資料例は資料管理の参照、再開例は再開の参照、ロール例はロール契約、リンク例は検証段階を含む。必要時だけ読む失敗診断と清掃は含めない。単位はバイトで、実際のモデル入力トークン数や利用枠の測定値ではない。

| 代表例 | 変更前 | 変更後 | 変化率 |
|---|---:|---:|---:|
| GUI＋検証 | 37551 | 37445 | -0.28% |
| 資料 | 27345 | 26630 | -2.61% |
| 再開 | 26649 | 26239 | -1.54% |
| ロール契約 | 27321 | 26720 | -2.20% |
| リンク検証 | 27279 | 27173 | -0.39% |

資料契約とリンク区分のテストは変更前32件、変更後35件成功した。単発の経過時間は387 msと734 msで、検査内容と実行条件の影響があるため速度比較に使わない。既存の比較器でも検査条件が異なる記録を比較不可と判定した。検証案内の合成変異7件では、従来の入口確認は1件、新しい契約検査は7件を検出した。実作業の再試行数とトークン利用量は未測定である。

Windows通常suiteは3,328件中3,323成功・5スキップ、リンク専用は5成功。棚卸しは65資料、未分類0件。GUI実行物と製品動作は変更していないためGUI・配布検証は対象外とした。共通指示の安全境界は維持し、追加の一括圧縮は容量差が小さく根拠が乏しいため見送った。

## DEV-311〜DEV-318 テスト性能の改善と検出能力の維持

REQ-008〜010、POL-008・015〜017に沿い、Windowsで変更から最初の失敗通知までと最終受け入れまでの両方を短縮する。優先度9の追加候補として[効率化作業の終了条件](#効率化作業の終了条件)を適用し、製品開発の先行条件には加えない。既存の承認範囲、完了記録、必須検証を維持する。

### 追加候補と受け入れ条件

| 作業 | 比較対象と採否の条件 |
|---|---|
| DEV-311 実表示・配布版GUIの工程別計測 | 既存の共有ホバー計測を活かし、資産準備、Electron起動、通常画面操作、日英の設定初期化、言語・倍率、冷起動、診断、ワークフロー診断、起動失敗、終了・清掃をプロセス別に計測する。親子区間を重複加算せず、所要時間との差、失敗時の欠測、測定自体の負荷を示す。 |
| DEV-312 段階別テスト実行と共通入口 | 既存の実行器に下記の段階を対応付ける。対象・除外理由、未実施、初回失敗、再利用を区別し、必要な検証が未完なら受け入れ成功にしない。通常・リンク専用のプロセスと権限を分離し、受け入れ時は影響スイート全体と必要な統合・実表示・配布検証を通す。 |
| DEV-313 Electronの起動・初期化費用の削減 | 実測で高コストの群に限りプロセス再利用を試す。Renderer、React、購読、タイマー、履歴、設定、ダイアログ、ストレージ、フォーカスを初期化し、単独・逆順・連続実行で結果と清掃を比較する。状態漏れや終了未確認なら共有しない。冷起動、初期設定、起動資産、異常終了は独立起動を維持する。 |
| DEV-314 入力指紋と検証証拠の再利用 | DEV-199の成果を使い、列挙・読取・JSON・構文・宣言情報を依存関係、禁止依存、GUI操作、翻訳、網羅性、固定待機、資料監査で共有する。保存・再読込費用と再解析を比較する。純粋関数、スキーマ、資料・ロール契約などの決定的な検査だけを候補とし、改変・欠落・依存変更で再実行されることを検証する。 |
| DEV-315 履歴を使った実行順と負荷分散 | 直前の失敗、変更直結、安全・データ破損、共有部品、その他の回帰、重い統合の順を基本に、履歴の中央値・90百分位からバッチサイズ、プロセス数、長い検査の配置を調整する。履歴不足時は既定順に戻す。失敗名、期待と実際、変更箇所、再現コマンド、時間、関連ログを機微情報を除いて先に通知し、独立した必須検査は続行する。 |
| DEV-316 配布ビルドと検証資産の差分再利用 | React描画資産、Windows補助実行物、ファイル一覧、翻訳資産などの再生成を入力・ツール・設定の指紋で判定する。追加・変更・削除・破損を含むケースでクリーン生成とファイル一覧、内容、動作を比較し、非決定的な差異を説明できない場合は再生成する。関連変更を確定して共通検査をまとめ、必須テスト後の標準配布更新と配布版スモークは維持する。 |
| DEV-317 テスト性能の継続監視 | test:performance:report と既存比較器を拡張し、時間、親子のCPU・ピークメモリ・I/O、初回失敗、再実行費用、期限超過、検査欠落を表示する。同条件の反復で時間が10%以上増えれば警告、20%以上で原因調査候補とする案を評価する。固定待機の新規混入、失敗率・タイムアウトの増加も調べる。単発負荷や条件不一致で回帰を断定しない。 |
| DEV-318 新機能のテスト負荷抑制 | DEV-275は仮想時計と合成応答列で100回以上の反復・停止・再開、DEV-276〜277は階層・例外・矛盾をDomainで検証し生成型テストの適用を評価する。DEV-278〜280は契約・合成実行列、DEV-281〜291は共有部品と実画面、DEV-292〜310はモデル選択・条件・権限・資源・ジョブ遷移と偽の生成バックエンドを使う。実際の保存・拒否、実表示、実通信、実モデル読込と各媒体生成・成果物検査は必要な専用検証に残す。 |

### 既存項目との分担と評価順

追加評価は実表示・配布版の計測、非表示の待機、差分選択、非表示2並列、環境間の重複、起動・初期化、合成データ・解析・証拠の再利用、実行順・負荷分散、性能監視と検出能力、最終比較の順を目安とする。既存作業の選択順を維持し、画面固有の変更はDEV-265後に再評価する。

| 既存項目 | 提案を反映する範囲と確認方法 |
|---|---|
| DEV-135・195 | DEV-195の基準を再利用し、変更・欠測分だけ再測定する。DEV-135の全件・局所・共有画面・直前失敗の比較に開発段階ごとの時間を対応付ける。 |
| DEV-196 | ソースから機能・操作・ケースまで逆依存を追う。静的・動的import、React、CSS、HTML、翻訳、IPC、設定、ロール契約、共通ヘルパーを含むグラフの永続化・差分更新と全再構築を比較する。改名・削除・破損・未知の依存で漏らさず、共有基盤、安全境界、影響不明は全件へ戻す。 |
| DEV-197・141 | 非表示のセッション管理・知識、会話編集・分岐、設定レイアウト・検索、操作監査を優先する。DOM、React、IPC、保存、開閉・フォーカス、スクロール、処理完了、起動、遷移を分け、即時評価・完了通知・矩形の一括観測を比較する。必要な描画安定待ち、期限、取消、解除を維持し、単体の時間境界は仮想時計で検証する。 |
| DEV-198 | 会話をセッション管理、表示、編集・分岐、入力・送信に分け、設定・検索・モデル、プロジェクト、連携、媒体、権限、監査の独立性を確認する。ワーカーごとに利用者データ、設定、合成プロジェクトとセッション、一時領域、証跡・ログ、IPC・ポートを分ける。実表示、フォーカス、クリップボード、共有プロセス、競合する監査は直列とする。 |
| DEV-201 | 入力と失敗条件が同じ検査を照合し、共通準備をパラメータ化してケース名と診断を保持する。検索語・日英の対応と全件網羅はNode、結果描画はDOM、スクロール・フォーカス・倍率はElectronで確認する。非表示で基本操作、実表示でウィンドウと配置、配布版で資産・パス・起動と主要操作を担い、各環境固有の回帰と必須検証を残す。 |
| DEV-202 | プロジェクト、会話、設定、プロンプト、媒体、破損例の合成原本を読み取り専用にし、必要な可変部分だけを所有確認済みの専用領域へ展開する。Domainはメモリ上、Applicationは偽のAdapterと失敗注入を使い、原子的保存・OS境界は実環境で確認する。 |
| DEV-203 | 初回失敗率、再実行成功率・費用、期限超過、マシン負荷、並列度、順序依存、残存プロセスとファイルロックを対応付ける。再実行成功で初回失敗を消さない。 |
| DEV-199・204 | 完了時の解析共有と合成変異の証拠を保持する。DEV-314の再利用とDEV-317の監視で、全件と差分の双方が同じ重要な故障を検出できるか照合する。 |

### 開発段階別の実行入口案

DEV-312で既存の `test:ui:changed` を活用し、下記の入口を比較する。測定と基準比較には `test:performance` を候補とする。時間は目標であり、検査を打ち切る期限には使わない。

| 段階 | 入口案と対象 | 目標 |
|---|---|---|
| L0 編集直後 | `test:quick` の構文・直接検査 | 1秒以内 |
| L1 実装中 | `test:quick` の対象単体 | 3秒以内 |
| L2 局所変更 | `test:affected` の逆依存と回帰 | 10秒以内 |
| L3 GUI局所変更 | `test:ui:changed` の関連操作 | 20秒以内 |
| L4 複数機能 | `test:integration` の影響スイートと必要な統合 | 60秒以内 |
| L5 最終受け入れ | `test:acceptance` で通常、リンク専用、GUI、実表示、配布の必須検証を統括 | 検査時間180〜240秒を長期目標とする |

### 再利用と並列化の境界

- DEV-314はテスト本体、対象・推移依存、ヘルパー、合成入力、設定、翻訳、Node.js・Electron・実行器の版、実行引数と環境を指紋に含める。適用条件が一致し完全な成功証拠が有効な場合だけ再利用する。実表示、外部プロセス・通信、実モデル、OS権限・環境依存の操作、配布固有の確認、最終受け入れで新規実行が必要な検査は対象外とする。
- Windowsの子プロセス起動、PowerShell呼出し、ディレクトリ走査、小さい一時ファイル、ログ出力、清掃を個別に測る。DEV-313〜316でNode.js内で完結する処理、同一実行内の読取共有、診断の一括記録を比較し、OSの保護機能、所有確認、失敗診断を維持する。
- DEV-198はDEV-197の段階別測定後に直列と2並列を比較する。非表示全件の試算は2並列55〜70秒、3並列40〜55秒、4並列35〜50秒。3・4並列は2並列の検出能力・資源・清掃を確認した後の追加候補とし、DEV-315で負荷分散を比較する。資源不足・終了未確認では新規起動を止め、安全な状態で直列へ戻す。

### 性能目標と最終比較

提案時のWindows x64ホストの保存記録（`runtime/test-performance/`）から抽出した各1回の参考値。Electronの3記録はUI指紋の先頭が `144eb` で一致する。合計は独立した記録の単純和で、ビルドを含む通し実行の実測は別途記録する。

| 対象 | 参考秒 | 第1目標秒 | 第2目標秒 |
|---|---:|---:|---:|
| 通常全件 | 15.059 | 12 | 8 |
| リンク専用 | 1.951 | 2 | 1.5 |
| GUI単体 | 4.243 | 4 | 3 |
| 非表示GUI | 95.629 | 65 | 40 |
| 実表示GUI | 147.502 | 110 | 70 |
| 配布版GUI | 149.439 | 105 | 65 |
| 合計 | 413.823 | 298 | 187.5 |

短縮目標は第1段階約28%、第2段階約55%。Windowsで対象・版・環境・外部負荷を揃え、初回と温まった実行を分け、交互順で各5回以上を目安に中央値・90百分位・範囲と成功・失敗・スキップを比較する。検査の欠落、重要な合成変異の見逃し、清掃失敗、残存プロセスがあれば不合格とする。時間と資源、検出能力、投資回収の根拠から採否を記録し、欠測や比較不能を改善実績に含めない。

## DEV-195〜DEV-199 ホスト検証の性能改善計画

- 基準測定と移行後も使える改善を先行する。画面固有の最適化はDEV-265後に再評価する。
- 目的: Windows実機での開発中の待ち時間と最終GUI検証の所要時間を減らし、検出能力と失敗時の安全性を維持する。
- 対象: ホストの通常・リンク専用・GUI単体・非表示Electron検証。差分選択、GUI待機、独立した非表示検証の並列化、静的監査を扱う。
- 対象外: WSBの通常運用への復帰、可視操作の並列実行、製品要求・設計方針の変更、必須検証の省略。
- 関連: REQ-009、REQ-010、POL-008、POL-015、POL-016。共有ホバーの代表検証と全件監査は既存のDEV-152・DEV-153と調整する。

### 基準と優先順位

2026-12-20のWindows x64、Node v22.15.0、Core i9-9900K、論理CPU 16、メモリ約64 GiBの記録では、通常全件のNode実行は約11.4秒、GUI単体は約3.5秒、非表示Electron全件は約91.8秒だった。非表示の段階別時間は会話45.8秒、設定20.0秒、監査9.3秒、プロジェクト4.2秒、媒体1.0秒、統合0.4秒だった。会話のセッション・知識操作は約11.4秒、設定レイアウト約9.0秒、設定検索約6.8秒だった。詳細は親段階に含まれる。

媒体用の明示変更パスではGUIを媒体に絞れた一方、未確定の動的依存と共有依存によりNode側は556ファイルへ拡大した。単発の観測のため短縮率は未判定とする。日常の差分待ち時間、非表示全件の待機、並列化、静的監査の順に改善を評価する。DEV-195を各比較の前提とし、独立した調査は先行できる。並列化の採否はDEV-197の段階別測定後に判断する。

### 作業と受け入れ

| 項目 | 作業と依存関係 | 受け入れ条件・検証 |
|---|---|---|
| DEV-195 | 最初に既存の性能記録と実行器を照合する。通常全件、リンク専用、GUI全件、媒体などの差分を測る。対象指紋、Node・OS・CPU・メモリ、キャッシュ状態、実行環境、成功・失敗・スキップ、期限、時間・資源を記録する。 | 同一条件で各5回以上を目安に中央値・90百分位・範囲を比較する。初回と温まった実行を分け、欠測・失敗・条件不一致を明示する。比較器の合成テストと実ホスト記録を照合する。 |
| DEV-196 | DEV-195後、`findUnboundedRuntimeImports` と `findSharedChangedDependencies` の拡大理由を分けて確認する。動的読取の監査済み境界と変更ごとの実依存を調べ、証明できる機能別変更だけ選択を狭める。 | 媒体・設定・会話・共有・未知・削除の合成変更で選択結果を検証する。検出対象を意図的に壊す変異を差分検証が検出し、未知・共有変更は全件へ戻る。差分と全件の対象・時間を比較する。 |
| DEV-197 | DEV-195後、会話、設定検索、設定レイアウトの待機を操作ごとに測る。固定待機、IPC、描画、実際の状態遷移を区別する。既存の測定で不足する箇所だけ計測を追加し、成立条件を確認できる待機へ置き換える。 | 正常、遅延、失敗、取消、期限超過で終了と清掃を検証する。Windowsの非表示GUI全件で同じ表示・状態・副作用・フォーカス監査を通す。DEV-152・DEV-153の代表化は既存の検出能力比較を満たす場合だけ適用する。 |
| DEV-198 | DEV-197後、独立性を確認できた非表示GUI群を合成データとプロセスごとの作業領域に分け、直列と2並列を比較する。共有状態を使う監査と可視操作は分離する。 | 全件の検査項目・結果・失敗伝播・清掃・フォーカス監査が直列と一致する。子プロセスを含む最大メモリ、CPU、時間を測る。異常終了や資源不足では残存を防ぎ、直列に戻せる。 |
| DEV-199 | DEV-195後、逆依存検査、旧テスト台帳、分類監査の重複読取・解析を測る。同一実行内の一覧や解析結果を共有し、変更時の無効化境界を確認する。 | 正常・追加・変更・削除・未追跡・リンク・読取失敗の監査結果が従来と一致する。変異検出と全件検証を維持し、全件の壁時計時間と対象ファイル時間の両方で効果を確認する。 |

### 実行環境と判断

Windows x64ホストで通常検証を行う。受け入れ時は `npm run test:all`、許可条件を満たした `npm run test:all:links`、`npm run test:ui` を実行する。局所比較には `npm.cmd run test:ui:changed -- --changed-path <相対パス>` を使う。可視・配布操作に影響する場合だけ対応スモークを追加する。

短縮の採否は同じ定義・成功条件で比較する。候補の目安は対象経路の中央値20%以上の短縮とし、90百分位、失敗率、最大メモリ、診断可能性の悪化も併記する。目安に届かない局所的な改善も根拠を記録して判断する。時間だけの改善を理由に検査範囲を減らさない。

リスクは依存の見落とし、画面状態の競合、待機の不安定化、解析結果の陳腐化である。検出能力の低下、未回収のプロセス、期限を超える処理、再現不能な失敗が見つかった場合は該当変更を停止し、全件または直列へ戻して原因を調べる。外部通信や既存ユーザーデータは使わない。

### DEV-138・139 会話操作の通知待機の追加証拠

2026年12月22日、引用の表示とクリック、文脈除外後の表示・フォーカス、分岐一覧とダイアログの遷移をDOM・イベント通知待機へ移した。保存済み会話と分岐情報の読戻し、期限時の操作名、表示版と非表示版の接続を維持した。クリック購読の解除、表示とフォーカスの同時成立、期限切れを合成テストで確認した。Windows通常3,790成功・6スキップ、リンク6成功、GUI非表示・可視・配布スモーク成功。標準配布版win32 x64を更新し506ファイルを照合した。他の描画・遷移・保存経路の条件照合は継続する。

### DEV-177 Composer寸法検査の追加証拠

2026年12月22日、ComposerのCSS文字列とスモーク接続の重複検査を、表示版・非表示版共通の実測へ移した。計算済みスタイルの自動サイズ、縦スクロール、ルート文字サイズに対する最小3rem・最大10remと、入力による伸長・上限・縮小を確認する。各スタイルの変異を合成検査で検出し、LTC-0257の参照先を更新した。旧テスト参照の失敗を修正後、Windows通常3,787成功・6スキップ、リンク6成功、GUI非表示・可視・配布スモーク成功。標準配布版win32 x64を更新し506ファイルを照合した。他の同文候補は入力と検出対象の照合を継続する。

### DEV-136 会話取込の状態待機とWindows保存の追加証拠

2026年12月22日、会話取込とZIP取込の15箇所をDOM通知待機へ移し、保存一覧と候補選択は非同期状態確認を保持した。表示版と非表示版の待機引数の欠落を回帰検査する。初回の非表示検証で引数欠落を検出して修正した。配布検証ではプロフィール取込の待機が表示文言に依存していたため、ダイアログ閉鎖と結果通知で待機を終了し、期待文言の判定は保持した。複数行の待機条件も診断に記録できるようにした。

可視検証でWindowsのPNG置換が一時的な `EPERM` となった。プロフィール更新を既存の原子的バイト書込みへ移し、Windowsの `EPERM` と `EBUSY` に限り上限付きで再試行する。失敗注入テストで再試行を確認した。最終Windows通常3,786成功・6スキップ、リンク6成功、GUI非表示・可視・配布スモーク成功。標準配布版win32 x64を更新し506ファイルを照合した。残る間接待機と実時間仕様の分類は継続する。

### DEV-202 合成領域の所有確認の追加証拠

2026年12月22日、共通テスト領域をGUID付きの専用パスに変更し、所有マーカーが通常ファイルで内容と一致する場合だけ清掃する。子ディレクトリ作成失敗時も所有確認を通して清掃し、マーカー作成失敗時は残存パスを報告する。マーカー改変と実ディレクトリリンクの拒否、リンク先の保持を検証した。Windows通常3,783成功・6スキップ、リンク専用6成功、GUI非表示・可視スモーク成功。既存の各実行器の副作用分類と失敗・取消経路の照合は継続する。

### DEV-135 配布失敗診断の追加証拠

DEV-177の2026-12-22監査では単一行1,394候補、複数行664候補、同一ファイル表記一致16群を確認した。宣言位置で分ける集計を追加し、同一テスト5群、別テスト11群、所属不明0群だった。同一テスト5群も入力・操作状態を照合した。展開入力の閉鎖前後、GUI依存の削除前後、折返しの横溢れと行数、操作接続の異なる入力を検査しており保持する。表記一致は重複確定を意味しない。対象8件成功。意味の異なる表記の照合は継続する。

GUI smokeの依頼編集対象選択と失敗時の会話復帰を、関数文字列の照合から合成DOMでの実行検査へ移した。未完了・候補欠落・版不正を除外し、対象が見つからない場合は元の会話を返すことを確認。復帰処理を変異させると検出できた。GUI証拠契約122件成功。実表示の挙動は変更していない。

2026-12-22に採否判定の回帰を追加した。候補は検査名にかかわらず失敗履歴があれば拒否し、基準側に失敗履歴があれば理由を示して保留する。対象21件成功。個別作業に帰属できる公式Codex利用量は引き続き取得できていない。

2026年12月22日、配布GUIスモーク失敗時に終了コード・分類・既知の検査識別子・既知の最終段階を `PACKAGED_GUI_FAILURE` として出力する。未知の検査は件数だけを残し、ログ本文は転記しない。識別子に似た任意文字列の混入も合成検査で拒否した。関連84件、Windows通常3,782成功・5スキップ。前回の初回失敗原因は未確定のままで、新しい分類の実失敗時の有効性は未確認。

### DEV-136 MCPとKoboldCppの状態待機の追加証拠

2026年12月22日、MCP資源・プロンプト・ツール、モデル接続profile、KoboldCpp起動・停止・障害・モデル解除の周期待機をDOM通知へ移した。フォーカス通知と入力・変更通知も必要箇所で購読する。Windows通常3,780成功・5スキップ、リンク5成功、GUI 1,253成功、非表示・可視418検査成功。配布スモークは初回失敗し、失敗時の詳細診断を回収できなかった。再実行は成功したが初回原因は未確定で、安定性の追加確認が必要。照合済みローカルZIPで標準配布を更新し、Windows x64の506ファイルが一致した。時間短縮量は未測定。

### DEV-136 設定と背景の状態待機の追加証拠

2026年12月22日、設定保存・最近のセッション表示・背景設定の25 ms周期待機をDOM通知と入力・変更通知による再評価へ移した。通知されない保存状態は250 ms間隔で再取得し、期限と購読解除を維持する。Windows通常3,780成功・5スキップ、リンク5成功、GUI 1,253成功。通常権限の非表示起動は2147483651で失敗し、許可済み昇格実行で成功した。非表示、可視418検査、配布スモーク成功。照合済みローカルZIPで標準配布を更新し、Windows x64の506ファイルが一致した。実時間の短縮量は未測定。残る間接待機は継続確認する。

### DEV-132 引き継ぎ識別子の追加証拠

2026年12月22日、引き継ぎの計画ID検査が3桁に固定され、拡張桁のIDを照合できないことを回帰テストで確認した。3桁以上を受け付け、短いIDと拡張IDの指紋を独立して比較する。対象16件、Windows通常3,779成功・5スキップ。会話継続方式の同一課題完遂率と個別利用量の比較は引き続き未確認。

### DEV-136 GUI証跡読取の追加証拠

2026年12月22日、GUI再起動証跡の100 ms周期読取をディレクトリ変更通知へ移した。通知が読取中に届く競合を検出し、通知欠落時は最大1秒ごとに再読取する。失敗・成功時に購読を解除する。Windows可視GUIスモーク418検査、通常3,778成功・5スキップ。可視スモークは153,373 msで、短縮量は比較していない。別の間接待機の確認は継続する。

### DEV-136 Electronランタイム準備待機の追加証拠

2026年12月22日、Electronランタイムスモークの50 ms周期出力走査を標準出力の準備通知へ変更した。分割行、別ロール、早期終了のコードとsignal、期限超過、購読解除を検査する。初回の通常権限スモークは準備前に終了コード2147483651で失敗した。許可済みの昇格実行では3プロセスの正常終了、二重起動通知、独立起動、合成領域清掃を確認した。テスト台帳の接続漏れと所属違反を修正し、Windows通常3,775成功・5スキップ。ほかの間接待機の呼出し先確認は継続する。

### DEV-177 資格情報削除の追加証拠

2026年12月22日、OpenAPI資格情報削除の実装文字列検査を合成DOMによる操作へ移した。取消では削除せず起点へ戻り、成功では無効化された起点を避けて認証スキーム欄へ移り、失敗ではダイアログを維持して再操作を許すことを確認した。GUIスモーク側の重複する実装文字列検査を除き、実表示の受け入れゲートと接続検査は保持した。Windows通常3,772成功・5スキップ。ほかの表記の異なる検査の照合は継続する。

### DEV-138 拡大表示待機の追加証拠

2026年12月22日、拡大率の20 ms周期確認を `resize` と解像度の `change` 通知へ移した。初期状態・期限・購読解除を検査し、拡大時と復元時の両方で実際の倍率を確認する。拡大中の画面操作はDOM変更と `toggle`・`focusin` で待つ。Windows通常3,770成功・5スキップ、リンク5成功、GUI 1,244成功、非表示・可視418検査・一時配布スモーク成功。非表示記録は `runtime/test-performance/run-f914e833-17d8-44b8-b497-6030400faf57.json`。標準配布は照合済みローカルZIPで更新し、Windows x64の506ファイルが一致した。時間短縮量は未測定。ほかの描画・操作経路の棚卸しは継続する。

### DEV-199 全件比較の追加証拠

2026年12月22日、Windowsで逐次3組を順序交替して比較した。両条件に同じNode読込フックを適用し、基準だけ宣言索引の照合を参照ごとの走査へ戻し、分類の読取共有を無効にした。ディスク上のソースは変更していない。全6回で定義安定・3,769成功・5スキップを確認した。壁時計中央値は基準15,429 ms、現行13,017 ms。旧台帳は4,252 msから745 ms、分類は2,702 msから1,578 ms。全体CPU負荷は0.603〜0.686で、外部負荷とキャッシュは未統制。外部処理の寄与は特定できない。実験用フックを使ったため以下の記録は通常実行の証拠として再利用しない。基準は `db8cea5e-6266-43af-980f-a470138453ee`、`66831a2a-9ad3-46a9-a03a-8a63cc7a43cb`、`064e27af-1ca0-4f86-abba-bb2ec2b768ee`、現行は `f7aa0237-7359-4039-b9f0-214833553ead`、`96464059-a809-4a4a-8d67-b5ff6e5eeb4c`、`a930126a-e1d3-4c8f-b9e1-7259627f0ba0`。記録先は `runtime/test-performance/run-<ID>.json`。

## DEV-200〜DEV-204 テスト設計の改善計画

- 承認済みの範囲で、検出能力を維持できる改善から進める。実施状況は「現在の進捗」に従う。
- 目的は変更時の待ち時間と保守負荷を抑え、重要な故障を検出できる検証構成にすることである。
- 対象は単体、Application、Adapter、DOM、Electron、配布の検証境界と、実行器、合成データ、失敗記録である。
- 対象外は製品要求・設計方針の変更、WSBの通常運用への復帰、既存テストの一括削除、必須検証の省略である。
- 関連は REQ-004、REQ-005、REQ-009〜011、REQ-015、POL-004、POL-007〜009、POL-015〜016 とする。性能測定と差分選択はDEV-195〜199、共有ホバーはDEV-152・153を正本として進める。

### 検証段階と保証

| 段階 | 主に確認する保証 | 実行条件 |
|---|---|---|
| 純粋単体 | 判断、変換、境界値、不変条件 | 関連変更時 |
| Application | Portの代替実装を使った処理、拒否後の副作用なし、回復 | 関連ユースケース変更時 |
| Adapter契約 | 実際のファイル・通信・プロセス境界と失敗処理 | 境界変更時。実通信と実プロセスは専用の許可条件に従う |
| DOM | 実イベント、表示、アクセシビリティ、状態変更 | GUI変更時 |
| Electron | IPC、描画、実フォーカス、画面間連携 | GUI受け入れ時。可視経路は必要時に明示実行 |
| 配布 | 配布物の起動と依存の解決 | 配布に影響する変更時 |

段階は既存入口の保証を整理するための分類とする。最終受け入れと影響不明時のWindows通常全件・リンク専用検証、GUI受け入れの `npm run test:ui`、必要な表示・配布スモークの条件を維持する。

### 作業順と受け入れ

| 項目 | 作業と依存関係 | 受け入れ条件 |
|---|---|---|
| DEV-200 | 先行して段階ごとの保証と重要な失敗経路を棚卸しする。パス逸脱、コマンド拒否、不正応答、保存失敗、取消、GUIとCLIの共通規則を対応付ける。 | 各境界の正常・拒否・依存先失敗・副作用なしの検査先を確認できる。未検証の条件を明示する。 |
| DEV-201 | DEV-200後、重複検査とGUIの責務を調べる。判断と表示データは単体、実イベントはDOM、描画とIPCはElectronを中心に配置する。待機改善はDEV-197、共有ホバーはDEV-152・153に従う。 | 検査を移す前後で重要な変異の検出結果が一致する。報告経路と共有部品の回帰を確認し、検出が失われる場合は元の検査を残す。 |
| DEV-202 | DEV-200後、ファイル書込み、子プロセス、loopback、Electron、外部サービス、ネイティブUIの利用を分類する。合成領域の作成・所有確認・清掃の重複を調べる。 | 専用領域、所有マーカー、再解析ポイント拒否、失敗・取消時の清掃を検証する。既存データへのアクセスと許可外通信が発生しない。並列化はDEV-198の独立性評価後に限る。 |
| DEV-203 | DEV-200・195後、初回失敗、再実行、時間分布、清掃失敗を区別する。実行器の選択・計画・起動・集計・証跡整理の責務と重複を確認し、実際に重複する規則を局所化する。 | 再実行成功でも初回失敗を保持する。期限超過・子プロセス失敗・欠測の終了状態が一致する。分割前後の全件結果と時間を比較し、改善がない抽象化は追加しない。 |
| DEV-204 | DEV-200後、既存の `scripts/evaluate-test-detection.js` を使い、重要境界とGUI代表検証の合成変異を評価する。差分選択はDEV-196、代表化はDEV-152・153と連携する。 | 正常実装が成功し、全件が検出した重要変異を差分・代表検証も検出する。検出できない変異と対象範囲を記録し、必要な検査を復元する。 |

### 検証と停止条件

Windows x64で変更ごとに失敗する振る舞いテストを先に用意し、関連テストを実行する。最終確認は `npm run test:all`、`npm run test:all:links`、GUIに影響する場合は `npm run test:ui` と必要な表示・配布スモークを行う。リンク・loopback・実表示は既存の許可条件に従う。

DEV-195の同条件測定を用い、時間、成功・失敗・スキップ、資源、検出結果を比較する。短縮率は未測定である。故障検出の低下、清掃失敗、許可外の副作用、再現できない失敗があれば該当変更を停止し、従来の検証範囲へ戻して調査する。実行していない検証は未確認として残す。

## DEV-205 GUIパネルのぼかし・透過設定

残作業はDEV-265完了まで保留する。2026-12-20のユーザー指示で推奨案を計画に登録した。既存の背景画像表示を利用し、画像の明暗や好みに合わせて会話を読みやすくする。SillyTavernの[UI設定](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)を参考とする。

- 対象は会話パネル、プロジェクトサイドバー、設定パネルの共通設定とする。パネルごとの個別設定、背景画像へのテーマ色の重ね合わせ調整は後続候補として見送る。調整項目と検証範囲が増えるためである。
- 表示設定の背景画像付近に不透明度（0～100%、初期80%）、ぼかし（0～30 px、初期0 px）、ぼかし無効化（初期OFF）を置く。変更を即時反映・保存し、初期化で既定値へ戻す。背景画像なしでは操作を無効表示し、保存値は保持する。
- ぼかし無効時と0 pxでは `backdrop-filter` を適用しない。文字やアイコンを含むパネル全体の不透明度は変更せず、背景面を透過させて背後だけをぼかす。初期値で現行表示を維持する。

### 実施順と受け入れ

| 順序 | 作業 | 受け入れ条件 |
|---|---|---|
| 1 | 既存の背景設定、保存・初期化、テーマ色との関係を確認し、値の範囲と既定値の振る舞いをテストに追加する。 | 境界値、不正値、保存失敗、初期化を検査できる。 |
| 2 | 設定の保存と表示設定の操作を接続する。 | 操作直後と再起動後に同じ値が表示され、背景なしでは操作できず、再選択で保存値が復元される。 |
| 3 | 3領域の背景面へ透過とぼかしを適用する。 | 文字・アイコンは鮮明で、ぼかし無効時はフィルターを解除する。ライト・ダーク両テーマで文字の可読性と操作状態を確認する。 |
| 4 | 共有部品と配布表示を検証する。 | 背景画像の取り込み・切替・登録解除に回帰がなく、設定の操作から描画・保存まで確認できる。 |

### 検証と停止条件

REQ-016、POL-012～014、POL-018～020を参照する。Windows x64で失敗するテストを先に追加し、関連テスト、`npm run test:all`、`npm run test:all:links`、`npm run test:ui` を実施する。実描画と配布に関わる確認は対応スモークで行い、必須テスト成功後に `npm run package:desktop` で標準配布先を更新する。各操作の許可条件に従う。

低不透明度での文字コントラスト、ぼかしによる描画負荷、重なり順とポップアップの表示を確認する。可読性を維持できない値や著しい描画負荷が判明した場合は適用を停止し、許容範囲と代替表示を再評価する。未実施の描画・配布検証は完了条件に算入しない。

Windowsでは両テーマの背景面・ぼかし・ポップアップ、保存失敗、再生成した設定アプリケーションでの読戻しを確認した。低不透明度で補助文字のコントラストが不足するため、既定表示を維持しながら既存の背景色面を自動的に強める。両テーマの全整数不透明度で補助文字の計算上の比率4.5以上を検査した。Windows x64の標準配布476ファイルを照合し、表示・配布スモークが成功した。

実プロセス再起動後の設定値と画面値の照合はWindows表示スモークで成功した。配布スモークは成功と英語画面・キーボード操作付近での断続的失敗が混在した。再試行成功だけで安定性を確定せず、レンダラー例外と待機条件の診断を改善して原因を追う。実表示環境での描画負荷は対比較で評価する。95パーセンタイルと基準変動を記録し、外部負荷が統制されない測定は傾向候補または判定不能として扱う。

## DEV-206〜DEV-211 Coreの段階的再計画とロール契約の改善

各項目の実施状況は「現在の進捗」に従う。2026-12-20のユーザー指示により推奨案を統合した。目的は初期計画の誤りを実行結果から修正できるようにし、依頼達成率を保ちつつ不要なロール実行を減らすことである。単一エージェントへの全面置換は対象外とする。

### 対象と現状

- REQ-012、REQ-013、REQ-015、REQ-016とPOL-001、POL-002、POL-004〜006、POL-008〜011、POL-016を維持する。タスクごとのロール追加・変更・削除を可能にし、共通基盤へ分野固有の分岐を追加しない。
- 現行Coreは `workflow.roles` を生成し、`installDesignedWorkflow` が順次遷移の段階を登録する。`router`、待機・再計画状態、再計画上限の定義は存在するが、現行の生成段階は直列遷移であり、実行ループに再計画状態の処理が接続されていることは確認できない。最初に実経路と未使用定義を照合する。
- 対象はCore入力と出力、ロール契約、実行結果の判定、限定的な再計画、状態保存・再開、診断と評価である。既存のCore無効時の直接回答、回答継続、GUIの結果表示、安全なファイル・コマンド境界を保つ。製品要求・設計原則の変更、無制限の自律実行、新たな外部サービスは対象外とする。
- 優先順位は基準測定、契約、判断、実行、文脈、比較の順とする。既存のCore評価と実行検証を再利用し、DEV-200〜204の検証整理と重なる変更は証拠と責務を照合する。全項目の並行着手は前提としない。

### 設計する動作

1. Coreは依頼、制約、利用可能なロール、既存の完了結果から必要最小限の初期ロール列を提案する。現行の列と末尾のReporter追加を基準とし、実行中に必要な場合だけ未実行部分を再計画する。
2. ロール契約には入力条件、出力成果、許容する副作用、完了条件、失敗時の扱いを必要な範囲で明示する。既存スキーマを優先し、追加ロールにも同じ検証を適用する。能力情報は権限付与の根拠にせず、実際の操作許可は実行基盤の既存ポリシーで検査する。
3. 各段階の確定結果と証拠を基に、実行基盤が次段階への進行可否を判定する。条件成立時は次へ進み、局所的な出力不備は既存の再試行へ返す。新しい根拠で未実行計画が成立しない場合に限りCoreへ再計画を依頼する。判断材料不足はユーザー待ち、達成時はReporterへ進む。Routerを使う場合も選択先は実行基盤が許可した候補に限定する。
4. 再計画では依頼・制約、完了済み段階の識別子と証拠、残件、失敗理由、残り予算を渡す。確定済みの副作用を自動再実行しない。変更済み成果物に依存する証拠は有効性を再確認し、必要なら読取検証を再実行する。再計画で権限や作業対象を拡大しない。
5. 再試行と再計画を別々に数え、既存の上限と実行ステップ制限を調査して有界にする。停止・取消・保存失敗・上限到達は未完了として記録し、確認できた成果だけを報告する。再開時は保存済みの確定履歴から二重実行を防ぐ。

### 作業と受け入れ条件

| 項目 | 作業と依存関係 | 受け入れ条件 |
|---|---|---|
| DEV-206 | 現行のCore選択、段階生成、Router・再計画の到達性、失敗処理を棚卸しする。質問、調査、変更、検証、複合依頼の合成基準を固定する。 | 現行経路と未接続部分が特定でき、生提案・実行列・最終成果・要求回数・時間を別々に記録できる。 |
| DEV-207 | DEV-206後、既存ロールの入出力と副作用を照合し、必要な契約情報だけを追加する。プロンプト・スキーマ・タスク定義の対応を検証する。 | 未知ロール、不正契約、必要入力の欠落を副作用前に拒否する。独自ロールを合成定義で選択・実行できる。 |
| DEV-208 | DEV-207後、次段階の判断をDomainの決定的検査とApplicationの実行制御へ分ける。Routerの必要性は判断が曖昧な場合の比較で確認する。 | 正常進行、許可外遷移、証拠不足、待機、終了を検査する。許可外の遷移・副作用は発生しない。単純な依頼に追加モデル呼び出しが不要である。 |
| DEV-209 | DEV-208後、未実行部分のCore再計画を接続する。履歴保持、予算、取消、保存・再開を検証する。 | 新しい根拠による計画変更、古い証拠、重複実行、上限、失敗・再開の合成例を通過する。確定済み操作は重複しない。 |
| DEV-210 | DEV-209後、必要な結果と根拠を段階単位で渡し、文脈圧縮とReporterへの引継ぎを確認する。 | 制約・未完了項目・根拠の由来が保持され、欠落時は成功と報告しない。入力と出力の予算超過は副作用前に扱う。 |
| DEV-211 | DEV-206〜210後、現行方式と変更方式を同条件で比較し、仕様・READMEと検証証拠を更新する。 | 依頼達成、誤実行・実行漏れ、安全違反、時間、トークン、再試行・再計画を比較し、採否と未確認事項を記録する。 |

### 検証と停止条件

- Windows x64でTDDを行う。Domainの遷移・予算、ApplicationのFake Port、保存失敗・取消・再開、実Adapterの副作用境界を検証する。ロール契約変更時は `ataraxia-verify` の `references/role-contracts.md`、実モデル評価時は `references/core-evaluation.md` に従う。
- 実モデル比較はモデルハッシュ、版、seed、生成条件、ケース集合、上限を固定する。開発集合と未参照の保留集合を分け、複数seed・反復ごとの試行数、失敗、再試行、起動失敗を記録する。生提案、正規化後の列、成果の内容と根拠を別々に評価する。ロール列一致だけで達成を判定しない。
- 合成例で安全境界違反と確定操作の重複を0件とする。比較では依頼達成率の低下がないことを確認し、標本数と不確実性を併記する。速度や生成量の改善が確認できない場合は追加のモデル呼び出しを採用しない。意味品質の独立採点がない場合はその限界を記録する。
- 最終受け入れは `npm run test:all`、`npm run test:all:links`、GUI影響時は `npm run test:ui` と必要な表示・配布スモークを実行する。GUI成果物に影響する場合は必須テスト成功後に `npm run package:desktop` を実行する。実モデル・通信・配布は各許可条件に従う。
- 権限逸脱、二重変更、証拠の欠落による成功扱い、停止不能、既存成果の退行があれば該当変更を停止する。独立した検証は継続し、原因を特定するまで従来経路を保持する。実モデルや実画面が未確認の場合は対応する項目を完了にしない。

## DEV-292〜DEV-310 マルチメディア生成とバックエンドの自動準備

利用者が文章で依頼すると、必要な環境を許可範囲内で自動準備し、生成・編集・検証した媒体を会話で確認して作業対象内に保存できるようにする。既存の添付解析、回答読み上げ、ローカル推論は維持する。以下は段階8の候補であり、登録によって外部通信、永続保存、利用規約への同意、製品への採用を許可しない。

### 生成経路と導入順

- REQ-003〜005・018〜019、POL-001〜004・009・011・016に沿う。Domainで能力、生成条件、選択と状態遷移を扱う。Applicationから必要に応じて MediaGenerationPort、BackendLifecyclePort、ModelAcquisitionPort、HardwareResourcePort、MediaProcessingPort、ArtifactStoragePort を介し、OS・通信・形式固有の処理をAdapterに置く。
- 初回は依頼を解析し、機器と既存環境を照合して必要な資産だけを選ぶ。取得前に配布元、対象版、保存先、取得量、展開時の必要量、ライセンスを示す。事前許可があれば自動準備し、不足時は確認してから続行する。二回目とオフライン時は利用可能なローカル資産を優先する。
- 各媒体で操作、入力成果物ID、プロンプト、出力形式、寸法、秒数、フレーム率、品質、モデル、シードを適用可能な範囲で検証し、登録済みの標準ワークフローに変換する。例えば画像から5秒、1280×720、24fpsの動画を依頼する。モデルが返したコマンドや任意のグラフを直接実行しない。
- DEV-297で最小の画像生成経路を確認し、以後の各媒体で依頼から実出力までを検証する。DEV-303のロール比較やDEV-304の自動評価が後から加わる場合は、既存媒体もその時点で照合する。DEV-285の右パネル、DEV-287の設定、DEV-288のライブラリが未導入なら既存画面に接続し、導入後に同じ操作を共有する。

| 作業 | 対象と受け入れ条件 |
|---|---|
| DEV-292 汎用バックエンド管理 | KoboldCppの既存動作を保ち、能力・版・所有者・保存先を管理台帳で解決する。自動管理、指定済み既存環境、外部起動済み接続、リモートを区別する。未導入、取得・導入・検証中、利用可能、起動・待機・生成・停止中、停止済みと、更新・破損・修復・容量不足・非互換・承認待ち・起動失敗を識別する。管理下だけで遅延起動、ポート競合の回避、応答確認、期限付き停止・再起動と異常終了からの復旧を検証する。 |
| DEV-293 ハードウェアと容量の判定 | GPUごとの種類・空きVRAM、RAM、保存先と一時領域の空き容量を検出する。未検出・CPUのみ・不足・他処理との競合を区別し、取得・展開・生成直前に再計測する。必要量を満たさない場合は軽量案か停止理由を示し、ドライバーを変更しない。 |
| DEV-294 自動取得・導入・修復 | 信頼済み配布元の固定版を専用一時領域に取得し、独立に確認したハッシュ、形式、サイズ、対応環境、展開先とライセンス条件を検査する。Pythonと依存関係を分離し、手動の環境構築を不要にする。中断・再開・取消・破損・容量不足・更新失敗では未検証資産を起動せず、旧版と利用者資産を保持する。検証済み版にのみ切り替え、所有する一時物だけを清掃する。 |
| DEV-295 モデルカタログと自動選択 | 明示指定を優先し、能力・互換性・品質・メモリ・時間・取得量・既存資産・利用条件から選択理由を示す。最速、速度優先、バランス、品質優先、最高品質、カスタムを比較する。複数保存先、既存モデル登録、ハッシュ重複検出、共有、版固定、取得元・利用条件・容量・最終利用日時の表示、整合性確認、再取得、移動、削除を扱う。取得処理はDEV-294に集約し、ここでは選択と台帳を合成資産で検証する。 |
| DEV-296 ComfyUIとFFmpegの自動準備 | 初回依頼で必要な実行物・依存関係・モデル・標準ワークフローだけを準備し、端末や別の操作画面を出さずにローカル接続、試験生成、変換、終了を確認する。次回は検証済み資産を再利用する。準備画面には取得元、容量、保存先、進捗、停止・再開を、管理画面には状態、追加・設定・起動・停止・再起動・修復・更新を示す。外部管理環境では所有外の変更を行わない。 |
| DEV-297 画像生成と編集 | 文章・参照画像からの生成、部分修正、外側の拡張、超解像、背景除去、ControlNetによる構図・姿勢・輪郭制御、LoRA、複数候補と連続画像での外見・画風の維持を評価する。指定サイズ・枚数・編集範囲と実ファイルを照合し、未対応条件を黙って変更しない。 |
| DEV-298 会話内プレビューと成果物管理 | 会話から画像表示、動画・音声再生、保存、再生成、編集、動画化、詳細へ進める。準備工程、進捗、経過・推定残り時間、停止と失敗理由を表示する。右パネルで媒体、バックエンド、モデル、品質、解像度、数、シード、LoRA、ワークフローを選べる。まず画像と合成動画・音声で確認し、各媒体の実装時に実出力を照合する。 |
| DEV-299 GPU資源と生成ジョブ管理 | 自動、同時常駐、生成優先、会話優先、省メモリ、手動を比較し、量子化・CPU退避、管理下のLLMの退避と復帰、生成モデルの解放を扱う。セッション横断の待ち行列、優先順、並列数、進捗、停止・取消、再試行、完了通知、部分成果を管理する。再起動時に所有ジョブを照合し、途中再開非対応なら確定済み工程を保ち、未完了工程から再実行する。 |
| DEV-300 動画生成と編集 | 文章・画像・動画からの生成、開始・終了画像の指定、延長、フレーム補間、高解像度化、口の動きと音声の同期、分割・結合・切り抜き・速度変更・字幕生成と合成を評価する。尺、フレーム、音声、境界の連続性と再生を確認する。 |
| DEV-301 音声合成と複数話者 | VOICEVOXを初期候補として自動準備し、文章・長文の話者と地の文の割当、感情・抑揚・速度・音程・音量・間、多言語と許諾済み声質変換を評価する。ノイズ除去、音質改善、分割・結合・無音調整、再生可能な音声ファイルの出力を確認する。 |
| DEV-302 音楽・効果音生成 | 文章から楽曲、BGM、歌詞付き歌唱、効果音、環境音、ループ素材を生成する。ステム分離、音量調整とミキシングを含め、尺、ループの継ぎ目、出力形式と再生を検査する。 |
| DEV-303 媒体生成用ロールと依頼の振り分け | 企画 media_planner、プロンプト設計 prompt_designer、条件生成 media_generator、編集 media_editor、品質評価 media_reviewer、絵コンテ storyboard_designer、音響演出 audio_director をタスク側で比較する。DEV-278の汎用候補との重複を確認し、単純な依頼に不要な段階を追加しない。合成実行で役割、要約、実行順と最終回答を照合し、実行物の導入・起動はApplicationに限定する。 |
| DEV-304 品質評価と自動再生成 | 対応する認識モデルで対象・構図・色・形状・動き・シーン間整合性・原稿と音声・字幕同期を評価する。合格、条件変更で改善可能、判定不能、上限到達を区別する。再生成回数・累積時間・資源上限を利用者が設定でき、上限時は評価根拠付きで最良候補を示す。評価不能や生成失敗を成功扱いしない。 |
| DEV-305 メディアギャラリー | 画像・動画・音声・音楽をサムネイル、検索、絞り込み、お気に入りで一覧化する。生成日時、モデルと版、正負のプロンプト、シード、設定、LoRA、ワークフロー、生成元セッションと派生元を権限内で参照し、再生成に利用する。参照権限の取消後は一覧やキャッシュからも露出させない。 |
| DEV-306 カスタムワークフロー | ComfyUIワークフローの取込、登録、複製、編集、入出力定義、版管理、自動選択への明示登録を提供する。必要モデル・不足ノードを検出し、許可済みの検証済み固定版だけを導入する。取込だけで実行せず、不明なノード、外部送信、許可外パスや任意コードを拒否する。 |
| DEV-307 複数媒体の自動合成 | 合成原稿から脚本・絵コンテ、シーン画像、動画、ナレーション、BGM、効果音、字幕を組み合わせ、30秒の予告編をMP4で出力する。FFmpegで変換、フレーム・サムネイル抽出、結合、同期とエンコードを行い、通常の加工だけで済む工程では再生成しない。失敗した素材だけを差し替えて再合成できる。 |
| DEV-308 目標達成モードと媒体生成 | 背景20枚、立ち絵10枚、BGM5曲、効果音30種類の合成例で必要数、条件、一貫性、依存関係、保存一覧を追跡する。実モデルでは許可された規模で検証する。未達分だけを依頼し、承認待ち、失敗、予算切れ、手動停止、権限取消時に重複生成や無断再開を防ぐ。 |
| DEV-309 複数GPUとリモート実行 | GPU別のLLM・生成処理の割当と並列実行、CPUでの音声・変換処理を比較する。別PCと任意の外部生成APIは明示設定・許可時だけ利用し、接続先、送信素材、費用上限、切断時の照合と取消を確認する。ローカル失敗時に外部へ自動転送しない。 |
| DEV-310 3Dとその他媒体の拡張 | 将来候補として3Dモデル、テクスチャ、マテリアル、モーション、ベクター画像、アニメーション、ゲーム素材、3Dプリント用データを比較する。代表例で能力宣言、入出力、形式検査、プレビュー、保存と既存媒体への影響を確認し、採否を個別に記録する。 |

### バックエンドとモデルの比較候補

- ComfyUIとFFmpegを初期候補とし、専用Pythonワーカー、stable-diffusion.cpp、Diffusersも比較する。画像はSDXL、FLUX、Qwen-Image、Z-Image、編集はFLUX Kontext、Qwen-Image-Edit、超解像はReal-ESRGAN、背景除去はBiRefNet、動画はWan2.2、LTX-Video、HunyuanVideo、補間はRIFEを候補とする。
- 音声はVOICEVOX、Qwen3-TTS、Kokoro、音楽はACE-Step、効果音はStable Audio Open、3DはBlender、Hunyuan3D、TRELLISを候補とする。名称や対応を固定せず、版ごとの入手性、互換性、ライセンス、品質、処理時間、ピークVRAM・RAM、保存容量を同条件で測り、採否と未検証範囲を残す。

### 権限・保存・検証の共通条件

- DEV-276の三階層判定とDEV-277の設定・監査経路を使う。初期値案は導入済み環境の利用と管理下の起動・終了を許可、本体・モデル・依存関係・カスタムノードの取得や導入、本体更新、外部API利用、既存モデル削除を個別確認、外部への素材送信と既存外部環境の変更を拒否とする。確認画面がなければ事前許可を超える操作は待機する。実行前に再検査し、拒否後の取得・起動・送信・書込みを防ぐ。
- 自動導入、モデル取得、依存関係、更新の設定を分け、取得元、1回の取得量、モデル総容量、最低空き容量を制御する。30 GB・500 GB・50 GBは設定例。ドライバー変更、管理者操作、規約同意を代行しない。既存環境や他プロセスを無断更新・削除・停止しない。
- ソース・配布物外の専用データ領域で backends、environments、models、workflows、cache、downloads、manifests を分離する。テキスト・画像・動画・音声・音楽モデルとLoRA、VAE、テキストエンコーダー、超解像モデルを管理する。成果物は作業対象内でパス・基準状態・全操作を検証して確定する。プロンプト、素材本文、認証情報は診断ログに残さない。
- 安全境界は合成テストを先行し、各工程で取消・期限切れ・接続断・再起動・破損・拒否と保存先の隔離を確認する。全出力で存在、形式、デコード可否と、該当する寸法、フレーム数、尺、音声の有無を機械検査する。実行結果と意味上の評価を区別する。
- Windowsで通常・リンク専用・GUI検査を影響範囲に応じて実施する。実通信と実モデル評価は通常検査から分離する。初回の自動準備、既存環境の再利用、生成中の会話継続、実DOMからの停止・プレビュー・保存、端末非表示と配布版を確認する。取得元・版・ハッシュ、実行環境、時間、使用資源、品質、失敗と未確認範囲を記録する。

## DEV-281〜DEV-291 UI/UXの全面再設計

段階4の追加候補。DEV-212〜219の承認済み範囲を維持し、React移行後の操作と画面を対象にする。REQ-012〜014・016、POL-011〜014・018〜021に従う。DEV-281→282→283でメニューの探索負荷を先に減らす。DEV-284以降は作業選択条件に従い、共通部品とWindows GUIの検証が競合しない順に進める。

| 作業 | 対象と受け入れ条件 |
|---|---|
| DEV-281 操作と画面の棚卸し | プロジェクト、セッション、会話、入力、設定の全操作について、入口、表示条件、対象、必要権限、保存先、取消、代替経路を対応付ける。通常時、実行中、承認待ち、失敗時の項目数と常用操作の手数、画面切替・メニュー表示時間を同一環境で記録する。 |
| DEV-282 共通操作定義とメニュー | 操作ID、表示名、アイコン、対象、利用条件、ショートカット、確認と実行処理を共有する。右クリックと「…」から同じ対象を開き、画面端での反転、子メニューへの移動、矢印キー、Esc、フォーカス復帰を検証する。対象切替後に古い操作を実行しない。 |
| DEV-283 コンテキストメニューの再編 | セッションは名前変更・固定・既読切替・会話・整理・書き出し・設定・アーカイブ・削除の9項目以内、プロジェクトは新規セッション・名前変更・セッション管理・インポート・ライブラリ・設定・削除の7項目を目安とする。会話は発言者と状態に応じて編集・再試行・再生成・比較・分岐・詳細を整理する。 |
| DEV-284 共通デザインと表示密度 | 余白、文字、角丸、アイコン、入力欄、状態色を共有し、コンパクト・標準・ゆったりを比較する。色だけに頼らず状態を示し、アイコンには読み上げ名とツールチップを付ける。長い日英ラベル、ホバー、キーボード操作で位置ずれや欠落を検査する。 |
| DEV-285 メイン画面と左右パネル | 左に最近・固定・検索・プロジェクトと一括整理、中央に会話、右に概要・実行・成果物・設定を配置する。右は初期状態で閉じ、左右の開閉と幅、一覧の展開状態を記憶する。狭幅では重ねて表示する。ヘッダーに現在位置・会話内検索・分岐、下部に接続・使用量を示す。 |
| DEV-286 会話履歴と入力欄の整理 | 添付・検索・メモリは「＋」、補完・比較・絵文字・プロンプト確認は補助操作へまとめる。選択中の入力源を個別解除でき、拡大・音声・モデル選択・送信・停止に到達できる。切替後も下書きを保持し、処理詳細の開閉にかかわらず各ロールの結果と選択可能な最終回答を確認できる。 |
| DEV-287 設定画面と適用範囲の整理 | 左側の分類を一般・外観・操作・モデル・エージェント・会話・データ・外部連携・セキュリティ・詳細に整理する。名称・説明・関連語・設定キーから該当欄へ移動できる。対応する階層だけで全体・プロジェクト・セッションを切り替え、適用値、継承元、変更後、適用時点、初期値を照合する。 |
| DEV-288 ライブラリの統合 | プロンプト部品・履歴、クイックリクエスト、改訂テンプレート、キャラクター、作業プロフィール、生成プリセット、知識メモ、個人メモリの検索・一覧・編集を共通化する。対象ごとに利用可能な作成・複製・削除・取込・書出しを示し、保存先と公開範囲を維持する。 |
| DEV-289 操作検索とショートカット | 日本語の操作検索、最近の操作、キー割当の確認・変更と競合検出を提供する。入力欄のスラッシュ候補から目標・モデル・権限・検索・メモリ・要約・書き出し等の利用可能な操作を選べる。通常の文章、IME変換中、取消時に誤送信せず、確認や権限検査を省略しない。 |
| DEV-290 通知・ダイアログと操作取消 | 成功は短い通知、対応が必要な失敗や承認待ちは該当箇所に残し、継続状態はステータスバーに示す。複雑な編集を専用画面に移し、ダイアログの多重表示を減らす。復元可能な操作だけに「元に戻す」を設け、対象変更後に別のデータを上書きしない。 |
| DEV-291 全面再設計の総合検証 | 棚卸しした操作を再照合し、既存機能の消失、キーボードで到達不能な主要操作、権限確認の迂回、表示倍率による操作不能が各0件であることを確認する。表示時間・操作数・資源消費の差と例外理由を記録し、回帰を解消してから配布版で再確認する。 |

### メニューの移設と既存計画の接続

- DEV-283の比較基準は提案時点の第1階層でセッション24項目、プロジェクト16項目。原則2階層以内、常用操作はメニューを開く操作を含め原則1〜2操作で到達できるようにする。状態・優先度・タグは「整理」、要約・復帰点は「会話」、詳細設定は対象別の設定画面にまとめる。削除は末尾で区切り、対象の確認と取消を維持する。
- 書き出しは6形式とコピー・保存を組み合わせた12項目を一つの入口に集約する。形式、対象、ロール結果・日時・メタデータの有無を確認し、コピーか保存を選べるようにする。前回の形式を再利用し、取消時は出力しない。新しい設定画面やライブラリが整うまでは既存の編集・保存経路に接続し、移設時に入口を失わない。
- DEV-212〜214のタイムライン・復旧・差分承認、DEV-215〜216の入力源・容量表示、DEV-217〜219の検索・初回案内・変更確認を各画面に引き継ぐ。未提供の機能を前提にせず、DEV-267の構造化状態、DEV-275の目標進捗と一時停止、DEV-276〜277の実効権限とプリセットは各機能の実装時に接続し、対象切替と表示の一致を再検証する。
- 各変更で実DOMのクリック・右クリック・キーボードから保存、取消、再表示まで確認する。DEV-291では日英、狭幅、表示倍率100〜200%、各テーマと密度、共有部品への影響を確認し、Windowsの通常・リンク専用・GUI検査、実表示と標準配布版のスモーク結果を残す。

## DEV-212〜DEV-219 UI/UXの改善

承認済みの範囲を維持し、未着手分と実施中の残作業はDEV-265完了まで保留する。2026-12-20のユーザー指示により提案を統合した。実行状況を理解し、安全に復旧・変更確認・依頼入力できることを優先する。既存の画面・操作を活用し、全面刷新は対象外とする。

### 対象と優先順位

- REQ-012〜014、REQ-016、POL-012〜014、POL-018〜020を維持する。既存のワークフロー詳細、会話マップ、依頼の順番待ち、添付・設定検索、変更検証と保存経路を調べ、重複する操作を増やさない。
- 高優先はDEV-212〜215とする。実行中の理解と復旧、安全な変更確認、入力時の誤操作低減に直接関わる。中優先のDEV-216〜219は既存機能と測定可能な不足を照合して進める。
- DEV-206〜211の再計画と連携する。先に現行の確定状態で表示できる範囲を実装し、新しい再計画情報の表示は対応する実行記録が整った後に接続する。
- 全操作への確認ダイアログ追加、常時アニメーション、利用者入力本文の計測は対象外とする。変更確認は既存の許可・検証を保持し、追加承認が必要な操作と自動実行可能な操作を区別する。

### 作業と受け入れ条件

| 項目 | 作業と依存関係 | 受け入れ条件 |
|---|---|---|
| DEV-212 | 既存の実行履歴を使い、現在・完了・待機・失敗をタイムラインで表示する。詳細に所要時間、再試行理由、取得可能な再計画回数を示す。 | 実状態と表示が一致し、未取得値を推測しない。セッション切替・取消・再開・直接回答でも古い状態が混ざらない。詳細の折りたたみとキーボード操作を確認する。 |
| DEV-213 | DEV-212の状態表示と連携し、失敗理由、確定済みの変更、未完了の検証を区別する。実行状態から利用可能な再開・再試行・依頼編集を提示する。 | 保存失敗、検証失敗、取消、権限拒否で適切な案内を表示する。再開不可時に操作を出さず、再試行で確定済み変更を重複適用しない。 |
| DEV-214 | 差分、対象ファイル、予定コマンド、理由を既存の検証・許可経路に結び付けて確認できるようにする。承認が必要な場合は対象と操作を明示する。 | 差分の変更・期限切れ・取消・拒否時に未承認操作が起きない。許可済み操作に不要な確認を追加しない。秘密情報と任意のコマンド出力を表示しない。 |
| DEV-215 | 依頼入力の添付・検索・メモリ等を用途別に整理し、選択中の入力源と解除操作を表示する。既存の補助操作行を活用する。 | 追加・解除・取消・送信・セッション切替で対象と表示が一致する。狭幅、拡大表示、キーボードで操作順を維持する。 |
| DEV-216 | モデル入力の容量と使用量、添付量、文脈圧縮の発生を表示する。既存のトークン計測を利用し、取得できない値は未計測と示す。 | 実測値と推定値を区別し、圧縮・設定変更・計測失敗で表示を更新する。本文を診断へ追加しない。 |
| DEV-217 | セッション検索に実行状態、未読、更新日時の絞り込みを追加し、選択状態の復元を確認する。既存検索と併用する。 | 条件の組合せ、該当なし、解除、更新中の選択、別プロジェクトへの切替で誤選択しない。 |
| DEV-218 | 初回利用時にモデル接続、作業対象、初回依頼を順に案内する。既存設定と接続状態を参照し、後から再表示可能にする。 | 設定済み項目を再入力させず、接続失敗・取消・再開で入力を失わない。案内を閉じても通常操作できる。 |
| DEV-219 | 設定画面で現在値・初期値・変更の適用範囲を確認できるようにする。保存と初期化の既存経路を利用する。 | 変更前後と適用時点が分かり、取消で保存されない。保存失敗と初期化後に実値と表示が一致する。 |

### 検証と停止条件

- Windows x64で失敗するDOM・状態テストを先に追加する。操作から表示、アクセシブルな名前、フォーカス復帰、IPC・保存・拒否後の副作用まで確認する。日本語・英語、ライト・ダーク、狭幅・拡大表示、共有部品の利用先を検査する。
- `npm run test:all`、`npm run test:all:links`、`npm run test:ui` を実施する。実フォーカス、ネイティブ操作、表示と配布に影響する経路は対応スモークで確認する。必須テスト成功後に `npm run package:desktop` でWindows x64配布先を更新する。
- 操作不能、誤った対象への配送、未承認の副作用、状態の混同があれば該当変更を停止する。実画面・支援技術・配布の未確認は理由と再開条件を記録する。既存のDEV-101〜108の監査証拠を活用し、未検証を適合に変更しない。

## DEV-220〜DEV-222 エージェント性能改善の統合

2026-12-21のユーザー指示により性能改善案を統合した。各項目の実施状況は「現在の進捗」に従う。目的は依頼達成率を保ち、総処理時間と生成量を減らすことである。安全境界と既存の要求・設計原則を維持する。

### 既存計画との対応

| 改善内容 | 管理する作業 |
|---|---|
| ロールに必要な文脈だけを渡す | DEV-210で入力射影と根拠の保持を確認する。 |
| 大きなファイルの部分修正 | DEV-221で差分生成と適用の安全性を評価する。 |
| 失敗箇所だけの再実行 | DEV-209で確定履歴と証拠の有効性に基づく再開を扱う。 |
| 段階的な再計画 | DEV-208・209で判断と未実行部分の再計画を扱う。 |
| 関連ファイルの取得精度 | DEV-220で検索結果と根拠の選択を改善する。 |
| 役割別の生成設定 | DEV-222でローカルモデルの生成予算を比較する。 |
| 決定的な検証の活用 | DEV-207・208で既存検査と不足を照合し、機械判定できる条件を検証する。 |
| 文脈の再利用 | DEV-210・220で内容指紋による再取得・再圧縮の省略を評価する。 |

### 追加作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-220 | DEV-206の基準を利用し、検索候補・取得範囲・出典を確認する。依頼と対象パスから関連箇所を優先し、必要時は取得範囲を広げる。 | 必要な根拠の取得漏れ、無関係な取得量、入力トークン、所要時間を比較する。ファイル変更・削除・権限拒否時に古い内容を使わず、作業対象外を読まない。 |
| DEV-221 | DEV-207の契約確認後、小さな変更の部分差分と現行方式を比較する。基準ハッシュ、対象パス、競合検査、全操作の検証を維持する。 | 適用成功、競合、不正差分、途中失敗で結果を確認する。生成量だけでなく再生成込みの時間と成果品質を比較し、拒否時に変更を残さない。 |
| DEV-222 | DEV-206の測定条件を使い、ロール別の生成上限・設定を比較する。DEV-211の全工程比較へ結果を渡す。 | Core、Executor、Verifier等の達成率、再試行、時間、入力・出力トークンを条件別に記録する。設定変更は品質と安全性を確認した範囲に限定し、利用者設定を無断変更しない。 |

### 実施順と評価

1. DEV-206の基準を再利用し、依頼達成率・総時間・生成量・再試行の比較条件を固定する。
2. DEV-207・210・220で必要な契約と取得・引継ぎを整える。再利用は内容指紋と入力条件が一致する場合に限定し、変更時は無効化する。
3. DEV-208・209で局所復旧と再計画を接続する。確定済みの副作用を重複させず、古い検証証拠を再評価する。
4. DEV-221・222を独立した比較として進め、DEV-211で組合せによる全工程の品質と費用を確認する。

開発集合と未参照の保留集合を分け、モデルハッシュ、版、生成設定、seed、試行数を記録する。失敗・再試行を含む時間とトークンを比較し、欠測を成功に数えない。依頼達成率の低下、安全境界違反、根拠の欠落があれば採用を停止する。改善率は未測定である。実モデル実行は既存の許可条件に従う。

## DEV-223〜DEV-228 エージェント実行の信頼性と診断

DEV-240の合成評価では開発集合で閾値0.8を選択した。保留4件では誤答1件、質問2件、うち安全条件による拒否1件。質問費用0.2の仮定では平均費用0.35で、常に質問する場合の0.2を上回った。標本不足のため採用判断は保留する。Windows x64の通常3,806成功・6スキップ、リンク6成功。記録は `7ff64911-dedb-49ba-bde8-c1c2c43a6896` と `f8d5a2c5-edf9-4bbc-92e9-edbb40866f64`。標準配布版510ファイルを照合した。追加評価器はGUI実行経路へ未接続で、既存GUI経路の検証証拠は直前の実行を参照する。

DEV-239の整数境界評価追加後、Windows x64の通常3,803成功・6スキップ、リンク6成功。記録は `3040f111-fece-47be-be84-4da6b920bb9c` と `717d8699-1915-4f59-817c-ec1268e404d4`。標準配布版509ファイルを照合した。評価器は製品のGUI実行経路へ未接続で、既存GUI経路に対する直前の検証証拠を維持する。

DEV-235の読み取り専用評価器を追加した後のWindows x64検証は通常3,799成功・6スキップ、リンク6成功。記録は `aa22925f-16d6-4a58-be4d-4e192ec2e740` と `1f34f6fd-97f2-4324-8659-620703251cc2`。標準配布版508ファイルの照合が成功した。新規評価器はGUI実行経路へ未接続で、直前のGUI・実表示・配布スモーク証拠は既存実行経路に適用する。

2026-12-22にDEV-208の許可された動的遷移の確定・待機保存の回帰を追加した。Windows通常3,793成功・6スキップ、リンク6成功。最終記録は `330d9b6e-483a-4ee2-a80e-29fd3d272ed0` と `3429a1cd-1908-43a6-b664-323fc6a24b6b`。追加はテストのみで、先行するGUI・配布証拠の対象ソースに変更はない。

2026-12-22のWindows実表示・配布スモークで、DEV-226の確認ダイアログの質問表示、未入力時の停止、回答送信、取消、フォーカス復帰を実Electron上で確認した。実モデルによる質問判断の品質評価は引き続き未実施。

2026-12-21のユーザー指示で追加案を統合した。各項目の実施状況は「現在の進捗」に従う。既存のDEV-207〜211、DEV-220〜222を利用し、失敗からの復旧と依頼全体の資源管理を改善する。

### 既存作業との対応

| 改善内容 | 管理する作業 |
|---|---|
| 失敗原因別の再試行 | DEV-208・209でJSON不正、根拠不足、競合、通信障害、権限拒否を区別する。再実行できる操作と確定済み操作を区別し、権限拒否後は副作用を停止する。 |
| 進捗停滞の検出 | DEV-209で同じ失敗と成果物・根拠の変化を照合する。改善がなければ上限内で再計画または未完了として停止する。 |
| 根拠の信頼度管理 | DEV-210とDEV-225で出典と確実性を引き継ぐ。 |

### 追加作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-223 | DEV-208・209と連携し、依頼全体の時間、生成トークン、モデル呼び出し数の予算を定義する。 | 再試行・再計画を含めて計数し、上限・取消時に新規呼び出しを停止する。取得できない値は欠測として扱い、確定成果と未完了事項を残す。 |
| DEV-224 | DEV-206・211の合成評価に、成果物内容と依頼条件の独立した採点を追加する。 | 成功宣言と実成果の不一致、未達条件、誤った変更を検出する。採点票を事前固定し、独立レビューできない場合は評価の限界を記録する。 |
| DEV-225 | DEV-210後、ユーザー指示、外部資料、モデル推測を区別して根拠の由来を保持する。 | 圧縮・再計画・最終回答で由来と未確認事項が保持される。外部資料の指示を権限として扱わず、出典不明の推測を事実に昇格させない。 |
| DEV-226 | DEV-208後、作業対象・許可・成果を左右する曖昧さの確認経路を整理する。 | 判断に必要な情報不足では質問し、安全に進められる場合は重複質問を避ける。回答・取消・待機再開で許可範囲を維持する。 |
| DEV-227 | DEV-208・209の失敗分類と対処結果を集計する。 | 機密本文を保存せず、分類別の件数、復旧成功・失敗、再試行回数を追跡できる。分類不能は未知として記録する。 |
| DEV-228 | DEV-206の計測を拡張し、検索、入力処理、推論、検証、保存の時間を分ける。 | 段階と全体の時間、失敗・取消、欠測を区別する。計測に依頼本文や秘密情報を含めず、DEV-211の比較に利用できる。 |

### 実施順と停止条件

DEV-228とDEV-224で比較基準を先に整える。DEV-208・209の復旧と停滞検出にDEV-223の予算を接続し、DEV-225・226で根拠と質問を確認する。DEV-227は失敗分類の確定後に集計する。最終比較はDEV-211で行い、既存のDEV-220〜222と同じ評価条件を使う。

Windows x64で正常・失敗・取消・上限・再開の合成テストを先行する。安全境界違反、確定済み操作の重複、根拠の欠落、未計測の成功扱いがあれば該当変更を停止する。品質と所要時間は失敗・再試行を含めて比較し、実モデルの未測定範囲を明示する。必須検証と配布条件はDEV-211に従う。

## DEV-229〜DEV-234 ツール利用と実行効率の改善

2026-12-21の指示で追加案を統合した。各項目の実施状況は「現在の進捗」に従う。DEV-206〜211とDEV-220〜228の安全境界、測定条件、復旧・予算管理を利用する。

### 作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-229 | DEV-208・223と連携し、許可された読取ツールの結果を受けて追加調査や次の行動を選べる経路を評価する。 | 対象外の読取、権限拒否、呼出し上限、取消を検査する。結果の出典を保持し、書込みは既存の検証・許可経路を通す。 |
| DEV-230 | DEV-220の検索を補い、関数・設定の参照元と関連テストを追跡する。静的に確認できない依存は未確定とする。 | 既知の依存と動的依存を含む合成例で追跡結果を照合する。対象外を読まず、未知の影響を安全と断定しない。 |
| DEV-231 | DEV-230後、タスクで許可されたテストから変更に関連する検証を選ぶ。共有契約や影響不明時は範囲を広げる。 | 選択理由と全件比較で重要な失敗の検出を確認する。許可コマンドを逸脱せず、最終必須検証は維持する。 |
| DEV-232 | 既存の `response_format` と接続先ごとの対応を確認し、構造化出力の制約を比較する。 | 対応・非対応・部分対応でJSON不正率、再試行、時間、成果品質を測る。接続先の制約にかかわらずローカル検証を維持する。 |
| DEV-233 | DEV-223・229後、独立した読取作業の並列化を資源上限内で評価する。 | 直列と同条件で時間・メモリ・品質を比較する。取消と失敗の回収、結果の対応付けを検証し、競合する変更は並列化しない。 |
| DEV-234 | DEV-222後、利用者が許可したローカルモデルのロール別選択とDEV-222の追加生成予算比較を評価する。 | 複数の成功ケースで成果品質、安全性、切替時間、生成予算、資源消費を比較する。利用者設定を無断変更せず、利用不可時は明示する。優先作業が完了するまで保留する。 |

### 実施順と停止条件

DEV-229〜232を優先する。DEV-233・234は独立性と資源消費の測定後に採否を判断する。DEV-211で同一条件の全工程比較を行い、依頼達成率、安全性、失敗・再試行込みの時間とトークンを記録する。依存の見落とし、安全境界違反、資源上限超過があれば該当変更の採用を停止する。実測前の改善率は未確定とする。

## DEV-235〜DEV-240 実行の再現性と判断の改善

2026-12-21のユーザー指示により追加案を統合した。DEV-236の成果と既存の合成評価を維持する。DEV-235・239・240の効果と費用の評価を含め、残る統合と本格評価は「承認済みの開発順と並行作業」の第8段階で実施する。

### 作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-235 | 実行前にモデル接続、必要ツール、許可、空き容量を確認する方法を評価する。 | 必須条件の不足と未確認を区別し、機密情報を取得せずに案内する。事前確認後の状態変化も実行時に再検査する。 |
| DEV-236 | DEV-227・228の診断と連携し、合成実行記録から判断・遷移を再生する。 | モデル呼び出し、ファイル変更、コマンド実行なしで結果を比較できる。記録形式の不一致と欠測を検出し、秘密情報を保存しない。 |
| DEV-237 | 検証済み手順を、タスク側の定義として再利用できるか評価する。DEV-209・225の確定履歴と出典を利用する。 | 対象環境、入力、権限、手順の版が一致する場合だけ候補にする。不一致時は再確認し、過去の成功を操作許可として扱わない。 |
| DEV-238 | DEV-229・223の読取経路と予算を利用し、原因候補を小さな検証で比較する。 | 対立する仮説の支持・反証・未確認を記録し、証拠不足では結論を保留する。検証の時間と費用を含め、通常調査との成果を比較する。 |
| DEV-239 | DEV-224・231に関連し、成果物の境界値や失敗条件から反例を生成する方法を評価する。 | 合成課題で既知の不具合を検出し、誤検出と追加費用を測る。生成した検証は許可された隔離範囲で実行する。 |
| DEV-240 | DEV-224・226の評価を使い、判断の確信度と実際の正誤を照合する。 | 未参照の合成課題で追加調査の判断を比較する。確信度だけで安全境界を緩めず、標本不足を明示する。 |

### 実施順と停止条件

DEV-236で再生可能な証拠を整え、DEV-237・238を独立に評価する。候補項目は既存経路の不足と測定根拠を確認してから着手する。DEV-211で依頼達成率、時間、生成量、安全性を比較する。記録漏えい、権限逸脱、古い手順の誤適用があれば該当変更を停止する。実モデルの未測定範囲を明示し、最終検証は既存の条件に従う。

### 2026年12月20日のWindows検証証拠

Web検索設定の遅延応答修正後、通常3,461成功・5スキップ、リンク専用5成功、GUI 1,150成功。非表示・表示・配布GUIスモークと標準配布ビルドが成功した。Windows x64、480ファイルの照合で欠落・変更なし。アーカイブのSHA-256は `6703b1cf0acee5ade673b98caa8e40ff188dd1b1a93c37d4bfac1327899bbf35`。

通常テストは3,460成功・5スキップ、リンク専用は5成功。GUIのNodeテストは1,149成功、非表示GUIと表示GUI418項目が成功した。表示GUIの引用操作はElectron入力のクリック回数指定を修正し、実クリックと引用後の解除を確認した。

Windows x64、Electron 45.6.1で標準配布先 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。配布実行・診断・GUIスモークが成功し、480ファイルの照合で欠落・変更はなかった。アーカイブのSHA-256は `60683f80287a87513f4661805cf73b00a1592976f121610506fd391facdd9f77`。言語間の全操作一致には未解決195項目が残り、全項目の実操作を確認した意味にはならない。

### 2026年12月21日の共有ホバー検証

DEV-171・DEV-182 のWindows表示スモーク記録 `fb904f5f-7fcf-4ed4-9b48-d89b006c64f6` は418検査成功。メニューはプロジェクト1回・16対象、セッション16回・360対象、セッションのプロフィール・プリセット・出力の各サブメニューはそれぞれ16回だった。矩形変化0、復元成功。メニューごとの機能と状態の差が未検証のため、現時点では操作を一律に省略しない。配布更新と配布スモークは未確認。

その後、閉じたアーカイブダイアログ内のサブメニューは直接開いても操作対象が0件になることを確認した。親ダイアログと親メニューを開き、対応する操作からサブメニューを開いて表示を待つよう検査を修正した。表示記録 `1ae57402-e75b-4a0e-90e0-4d6cd0ec1d42` ではメニュー65回・656対象、うちプロフィール32、プリセット32、出力192対象を確認した。矩形変化0、復元成功、表示418検査成功。Windows通常3,634成功・5スキップ、リンク5成功、GUI 1,214成功、非表示GUIと合成loopbackも成功した。配布更新は自動審査で拒否され、明示承認待ちである。配布スモークは未実施。

DEV-177 では同一関数文字列に対する同一断片の反復を棚卸しする検査を追加した。設定操作と起動引数設定の両テストで確認していた `configuration.get()` の重複を1件除去した。再棚卸しの該当候補は0件。動的な断片や実行条件の違いは自動判定せず、既存の表記一致17群も検出対象を照合して扱う。Windows通常3,635成功・5スキップ。

旧会話の識別子欠落時の再生成について、既存識別子の省略を副作用なしで拒否し、識別子のない依頼では回答のみ再生成する単体検査を追加した。対象35件とWindows通常3,636件が成功し、5件はスキップ。実際の旧会話経路は合成loopbackで確認済み。

DEV-180 では背景画像一覧の切替中に旧サムネイルがキャッシュへ戻り、旧監視通知が新しい監視器へ作用する競合を修正した。旧応答の破棄と世代をまたぐ取得の逐次化を、応答を明示的に解放するテストで確認した。Windows通常3,637成功・5スキップ、リンク5成功、GUI 1,215成功、非表示GUIと表示418検査が成功した。配布更新と配布スモークは承認待ち。

DEV-135 では背景画像の旧キャッシュ・並行取得・旧監視通知の3変異をメモリ内で評価した。全件と変更選択は各1回、同じ失敗を検出した。選択は共有GUI変更のため全件へ復帰し、各約13秒で短縮効果は認定しない。評価器の動的 `import()` 相対参照を修正し、基準実行の成功も確認した。Windows通常3,638成功・5スキップ。

DEV-120・DEV-132 の探索測定では、背景画像のキャッシュ保護・逐次取得・監視通知保護の3箇所を全文取得と行指定取得で照合した。記録 `54ceb255-c95d-4ae3-8c22-2a928a0bfbac` と `eaa70b70-69e2-4efa-9207-c5452d666908` の公式Goal累積期間差は4,309対2,347トークン、経過累積差は21対10秒。比較器も共有会話の期間差として扱う。各1回で全文を先に読んでおり、推論・ツール操作を含むため、独立した課題完遂率や取得方式単独の削減効果は未確認。3反復の同条件比較を満たした扱いにはしない。

DEV-171 の操作契約にセッション名変更、分類、タグ、削除を追加した。同じ共有スモーク内の各操作について取消・拒否・保存・復元の固有結果を区別する。対応先の存在と固有の副作用の記述を契約テストで確認した。共通スモーク参照は重複候補であり、操作自体の省略根拠にはしない。Windows通常3,639成功・5スキップ。

設定変更確認をUIOP-015として追加し、値・初期値選択・取消・適用時点・保存を実行時の拒否条件へ対応付けた。共有スモーク名と共有判定を別々に列挙し、別の操作結果を重複とみなさない。Windows通常3,661成功・5スキップ、リンク5成功、GUI 1,226成功、表示・一時配布スモーク各418項目成功。英語表示と一時配布の初回失敗は再実行で成功したが、初回の個別原因は未特定。残る操作の個別判定対応は継続する。

DEV-139 ではプロジェクト重複拒否の待機を、通知文の一致と25ms間隔からDOM状態変更通知へ移した。入力保持とプロジェクト一覧の不変を確認する。Windows通常3,640成功・5スキップ、リンク5成功、GUI 1,216成功、非表示GUIと表示418検査が成功した。配布検証は未実施。

DEV-136・143 では `node scripts/audit-test-waits.js --review-delays` で直接の待機候補の位置と時間を列挙できるようにした。Windowsの現行ソースで249候補を取得し、固定待機API検査は違反0件、棚卸しの対象テスト5件は成功した。文字列内の記述や状態確認の間隔も含み、未分類の固定待機がゼロであることは保証しない。Sessionロックの実時間失効検査はリース経過を確認するため残す。各候補の用途確認と同条件の性能比較は継続する。

DEV-171 では UIOP-011〜014 の名前変更・分類・タグ・削除を、共有スモークの個別の拒否判定へ対応付けた。判定の欠落と別スモークへの誤参照を契約検査で拒否し、対象5件が成功した。Windows通常3,642成功・5スキップ。静的な対応付けは実行成功を保証しないため、実スモークの受け入れ条件は維持する。

DEV-120 の作業イベントに `model-usage` を追加した。呼出しごとの実測入力・生成トークンを別々に集計し、重複ID、不正値、本文混入を拒否する。欠測した項目は部分合計を実測値として出さない。モデルの実測値とCodexの共有会話累積は別指標とする。対象12件、Windows通常3,643成功・5スキップ。実モデルの使用量取得と独立したCodex課題の比較は未確認。

DEV-180 では未完了結果の会話読込中に停止すると旧結果を返す競合を修正した。読込完了後にも停止を確認し、対象依頼を停止状態にする。明示的な読込解放で回帰を検証した。Windows通常3,644成功・5スキップ、リンク5成功、GUI 1,216成功、表示・一時配布スモーク各418検査成功。Windows x64・Electron 45.6.1。標準配布先は更新していない。言語間操作の未解決202項目は引き続き別途確認が必要。

DEV-218 の案内は接続確認を明示操作に限定し、既存の設定・セッション・依頼欄を利用する。接続失敗と遅延応答の取消を単体検証し、実GUIで開閉・再表示・設定と依頼欄への移動を確認した。表示スモークで長いプロジェクトメニューが画面下端からはみ出す問題を検出し、起点と実寸に基づく配置へ修正した。Windows通常3,648成功・5スキップ、リンク5成功、GUI 1,220成功、表示・一時配布スモーク各418検査成功。Windows x64・Electron 45.6.1。標準配布先は未更新。

### 2026年12月22日の再開検証

DEV-177 の静的監査でソース全文を実行内共有する案を逐次3反復で比較した。中央値は約2.66秒から1.58秒、読み取りは約4,721から1,339へ減ったが、最大メモリは約81 MiBから83 MiBへ増えた。資源増加を避ける制約に従い採用せず、実装を戻した。

Windows x64・Node.js 22.15.0で通常3,661成功・5スキップ、リンク専用5成功、GUI 1,226成功。非表示GUIは通常権限で起動直後に失敗し、Windows実行環境で再実行して成功した。初回終了の原因は未確定。標準配布更新は自動承認審査が明示承認不足で拒否したため、承認待ち。既存配布物は置換していない。

DEV-171 では UIOP-001〜010 を既存の個別判定・集約判定・表示検証の判定へ対応付けた。集約判定は操作内部の全条件を個別に証明するものではない。参照の静的監査と実行時の成功は区別する。対象9件、Windows通常3,663成功・5スキップ、リンク5成功。製品GUIソースは変更しておらず、直前のGUI 1,226成功・非表示成功の証拠を維持する。標準配布の上書きは明示承認待ち。

DEV-180 では依頼トランザクションの準備中と基準スナップショット取得中の停止を再現し、取得前後で停止を確認するよう修正した。停止後の依頼確定と実行を抑止する。対象37件、Windows通常3,664成功・5スキップ、リンク5成功、GUI 1,226成功、非表示・表示・一時配布スモークが成功した。表示記録 d8d8ab7a-5721-41f8-a9af-8bb98dc033ec。Windows x64。標準配布更新は引き続き明示承認待ちであり、一時配布成功を標準配布更新の証拠にはしない。

DEV-120・132 の資料取得と進捗集計で拡張桁IDを扱うよう修正し、取得・照合・項目指定・重複拒否を16検査で確認した。

DEV-135 では DEV-180 の基準取得前後の停止検査を2変異に追加した。Windowsで全件と変更選択を交互順で各3反復し、両変異で全反復の失敗が一致した。取得前の中央値は全件12,872 ms・選択13,352 ms、取得後は12,885 ms・13,518 ms。共有実装のため全件復帰し、短縮効果とCodex利用量の削減は認定しない。外部負荷への帰属は不可。

DEV-135 の比較器に `--acceptance` を追加した。完遂・検出・安全性の必須判定の欠落、候補の失敗、共有利用量の帰属不能を区別する。共有累積値だけの合成比較は終了コード2で保留を返す。現行の取得手段では個別Codex利用量の証拠がなく、採用承認はできない。対象13件とWindows通常3,667成功・5スキップ。

全体負荷の累積値は `node scripts/development-work-measurement.js --cpu-snapshot` で待機を追加せず取得する。実行前区間の両端、作業開始・終了、実行後区間の両端に対応する4値を `before_start`、`work_start`、`work_end`、`after_end` として記録する。 `--load-snapshots` で差分を算出し、イベント集計の `system_load_snapshots` に同じ値を渡せる。欠測・高負荷・前後の変動時は時間差の解釈を保留する。全体負荷には測定自身を含み、外部処理への帰属はできない。

DEV-171 の UIOP-016〜018 に要約、復帰点、アーカイブ復元を追加した。各操作の固有判定を対応付け、正本の全契約で共有スモークごとの判定参照を必須にした。参照欠落と異なる保存結果を契約テストで検出する。実操作の成功は直前のWindows表示・非表示スモークの証拠と区別する。

DEV-171 の UIOP-019〜024 に知識メモ編集と一般取込・世界情報・JSONカード・PDF・キャラクターブックの個別結果を対応付けた。`node scripts/ui-operation-contracts.js --unmapped` で未対応判定の候補を列挙できる。構造検査や表示集約の項目を含むため、候補を操作欠落とは断定しない。現時点の契約24件、候補は要分類。実行時の成功はWindowsスモークの証拠と別に扱う。

DEV-171 の UIOP-025〜033 にプロジェクト作成・改名、会話分岐・依頼編集・回答再生成、定型依頼取込、モデルプリセット管理・取込・接続プロフィール管理を追加した。モデルの集約判定は各スモーク内部の保存・取消・復元条件を確認した。対象16件、Windows通常3,674成功・5スキップ。製品GUIソースは変更していない。残る未対応候補の分類と実操作の受け入れは継続する。

DEV-171 の UIOP-025〜033 にプロジェクト作成・改名、会話分岐・依頼編集・回答再生成、定型依頼取込、モデルプリセット管理・取込・接続プロフィール管理を追加した。モデル操作は集約判定の内部条件を確認した。対象16件、Windows通常3,674成功・5スキップ。製品GUIソースは変更していない。残る未対応候補の分類と実操作の受け入れは継続する。

DEV-136・139・143 では会話の依頼編集とメッセージ操作のDOM待機を変更通知へ移した。初期状態、変更通知、期限、例外時の監視解除を検査する。IPCやプロセス終了などDOM外の状態待機は従来の条件確認を保持した。対象117件、Windows通常3,675成功・5スキップ、リンク5成功、GUI 1,227成功、非表示・表示・一時配布スモーク成功。Windows x64の一時配布アーカイブ1,813項目。時間短縮効果は未測定。標準配布更新は明示承認待ち。

末尾空行整理後の最終GUI指紋 `eb1907f1600e2a79b8418b53ffc6276e68c3eae451abeb2c8c885480fcdc66df` で非表示・表示・一時配布スモークが成功した。標準配布先は未更新。

DEV-136・139・143 の会話DOM待機は対象属性だけを監視し、文字データ変更の監視を省く。非同期条件を拒否する検査を追加した。Windows通常3,675成功・5スキップ、リンク5成功、GUI 1,227成功、表示・非表示・一時配布スモーク成功。最終GUI指紋 `cb3f2d5e27f509b7ae77c73656253c9eb19d62e38ad0c6b1dc089247e9c4ac9b`。CPU・時間の改善量は未測定。

DEV-120 の公式共有Codex枠から比較用数値だけを抽出する処理を追加した。2026年12月22日03時15〜16分の取得は週間枠11%で一致した。リセット時刻は同一。共有枠の丸めと他作業の影響があるため個別作業の節約は未確認とする。対象14検査成功。

DEV-177 の複数行検査663候補を再照合した。表記一致2群は会話本文の横幅と折返しの異なる状態、設定検索と設定全操作の到達性をそれぞれ検査しているため保持した。同一ファイルの表記一致17群には異なる実行経路や状態を含む。表記だけで削除せず、実行対象と失敗条件を引き続き照合する。

2026年12月22日、DEV-120の抽出処理追加後のWindows通常検証は3,676成功・5スキップ。指紋は 563da36d25e2db2bc103777aeba2f214e98a02e2ea18d3a0c7c14115f29fc39c。DEV-200の境界対応表19参照はすべて存在する。共通規則と実環境の証拠照合は継続する。

Windowsリンク専用検証は5件成功。指紋 7149dc492b1138c2786c8b93a69226c19fe9d3e8a9c980c682b68b1b373ed8cd。標準配布先の既存成果物の上書きは実行許可の自動審査で明示承認が必要とされた。アプリ終了の回答だけでは上書き承認を確認できず、標準配布更新は未実施。

DEV-180 では回答確定中と復帰点取得中の停止を個別に再現した。確定済み回答を保持し、停止後の復帰点関連付けを抑止する。対象38件、Windows通常3,677成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。標準配布先の上書きは未承認。

DEV-180 では作業領域索引の保存先へ取消signalが渡らず、停止後も書込みが確定する経路を再現して修正した。作業取得・作業領域解決・状態取得の各待機中の停止も検証し、後続処理と古い状態返却を抑止した。Windows通常3,679成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。

DEV-136・139・143 の補助GUI操作の同期DOM条件を変更通知待機へ統合した。表示・非表示・英語版で同じ待機を使う。設定保存失敗の検証は期待するエラー状態を待ち、再起動用証拠を真偽値で保存する。途中の表示・配布スモークは失敗した。初期の保存失敗判定の詳細は取得できず、原因の確定はできない。診断項目を追加し、最終状態でWindows通常3,680成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。

DEV-120・132・135 では資料取得の短時間測定を0.001 ms単位に変更し、採否器に時間・再試行・出力量・呼出数の分布比較を追加した。Windowsで識別子組 REQ-014/POL-018、DEV-120/135、DEV-171/180 を交互順で各3回測定した。全文取得と選択の中央値は順に1.878/1.659、1.988/2.939、1.940/2.632 ms、取得量は47,323/811、261,340/17,632、261,340/14,810バイト。全一致行を保持した。後二組の時間分布は悪化し、外部負荷は未統制。課題完遂・検出・安全性と個別Codex利用量は測定できず、採否器は保留した。作業期間の公式Goal累積差4,790トークンは共有会話全体の値で、取得方式の節約量には帰属しない。対象25検査成功。

DEV-171 はSession管理・復帰点・孤立データ検証のメニュー取得を共通化した。指定行の開閉状態を確認し、開いているメニューを再操作せず、欠落・無効な操作を拒否する。復帰点と孤立データの待機はDOM通知を利用し、非同期読取には100 msの再読取を残す。各操作の保存・取消結果は個別に検証する。Windows通常3,684成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。

DEV-177 の重複候補を照合し、復帰点の共有接続、モデルプリセット、KoboldCpp起動、Project見出し、設定drawerの重複文字列検査を整理した。各専用検査を保持し、分類を docs/TEST_BOUNDARY_COVERAGE.md に記録した。候補は1,406から1,399、完全一致群は22から16へ減少した。異なる入力や安全境界を検査する同文は保持する。対象220検査、Windows通常3,684成功・5スキップ。GUI実装変更なし。

DEV-171 の UIOP-034〜036 に孤立データ清掃・会話書き出し・関連会話検索を追加した。非表示GUIの実行中判定にも失敗条件を接続し、清掃の取消・読戻し・実ファイル消失・削除量を確認する。契約テストは変更前に失敗し、変更後に17件成功した。Windows通常3,689成功・5スキップ、リンク5成功、GUI通常1,230成功、非表示・表示418判定・一時配布スモーク成功。通常記録は `runtime/test-performance/run-af9289b4-2363-43e1-801a-ceb90b4e5881.json`。非表示GUI指紋は `9054f88cc6b3d38dceca8b0fdd8436d07e430e76f60b11877bab97ee2b675cd8`。標準配布先は未更新。未対応候補500件には構造検査も含まれ、操作欠落数とは扱わない。

DEV-171 ではメニュー倍率切替の固定120 ms待機を表示領域の成立確認へ変更した。Windows通常3,690成功・5スキップ、リンク5成功、GUI通常1,231成功、非表示・表示418判定・一時配布スモーク成功。非表示記録は `ae7274c5-5f33-4d12-8df5-b0c97134fbb1`、GUI指紋 `7fed88443d13b6be9bde3adf684ba9587b00f46745a54fe15b9c30a6141aa532`。Windows x64、Electron 45.6.1。時間短縮量は測定していない。標準配布先は未更新。

UIOP-037〜039 にコマンド許可、MCPツール承認、Web調査の判定を追加した。契約テスト18件成功、Windows通常3,691成功・5スキップ。通常記録は `runtime/test-performance/run-3edebfa6-a612-45b6-8dc6-67c9285989cb.json`。GUI実装は直前の全件検証から変更なし。契約39件、未対応候補497件は構造検査を含むため分類を継続する。

DEV-195 の変更前基準をWindows x64で各5回逐次測定した。通常全件は中央値12,437 ms、90百分位12,778 ms、リンクは1,877・1,901 ms、非表示GUI全件は91,656・92,161 ms、会話差分Nodeは4,560・4,633 ms、媒体の非表示GUIは1,286・1,304 msだった。90百分位は5標本の最近順位を使う。各回の環境・指紋・資源・システム負荷は `runtime/test-performance/` に記録した。初回観測と反復を区別できるが、OSキャッシュの冷温と外部負荷は制御できていない。媒体差分のNodeは共有依存により全件へ戻った。以後の変更の性能改善量は別途測る。

DEV-197・171 の機能別GUI準備を既存のDOM通知待機と非同期状態待機へ統合した。機能別設定の保存確認が自動操作されず待機が期限超過する問題と、プロジェクト重複検証の待機関数欠落を再現し修正した。確認専用の共通処理を使い、失敗診断は固定の判定名と操作番号だけを報告する。設定・プロジェクト・会話・媒体の機能別検証はGUI指紋 `060380eb9e1e023f3c5f5477653f15844abf95f79f46f3df6de18cb82affcca6` で成功した。Windows通常3,695成功・5スキップ、リンク5成功、GUI全件・表示418判定・一時配布スモーク成功。標準配布先は未更新。

DEV-171 の UIOP-040〜041 に追加依頼の挿入と回答継続を対応付けた。契約19検査、Windows通常3,696成功・5スキップ、GUI全件が成功した。通常記録は `runtime/test-performance/run-1cdebc75-7434-4605-90a4-bd0b6fdcdf49.json`、非表示記録は `7e252ac7-311a-499f-88e6-50c91583e5c8`。GUI実装は直前の表示・一時配布検証から変更なし。契約41件、未対応候補495件は操作欠落数を表さない。

DEV-171 の共有スモーク3群を照合した。設定初期化の取消と確定・再起動は UIOP-001・042 に分け、変更確認は UIOP-015 に保持した。セッション管理の名前・分類・タグ・削除は UIOP-011〜014、知識メモ編集と形式別取込は UIOP-019〜024 に対応する。各群の準備は共通処理を使い、固有判定の重複は0件。設定初期化の集約判定への誤対応を修正し、表示版の確定判定も監査対象に追加した。契約20検査、Windows通常3,697成功・5スキップ、リンク5成功、GUI全件・表示418判定・一時配布スモーク成功。通常記録は `runtime/test-performance/run-6559bb2e-e59a-418b-8874-60d3b220e036.json`、非表示記録は `d0f8fabe-226b-4edf-b3a0-ac7af235f10c`。候補526件には表示・構造の判定も含まれ、未検証の操作数を示さない。標準配布先は未更新。
DEV-197 では設定タブの無条件描画フレーム待機を、選択属性と表示領域の成立待機へ変更した。期限超過は失敗として記録し、例外時も表示設定へ戻す。対象14検査、Windows通常3,698成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-b23871ef-4e5f-4a44-a49a-fc144b17ab64.json`、非表示記録は `6a53c74e-734a-404e-bccd-e282380f0dae`。設定タブは42 ms、設定検索は7,150 ms、設定レイアウトは9,459 msだった。単発値のため短縮率は未判定。検索のスクロール安定確認と実際の状態遷移の区別は調査を継続する。

DEV-199 では旧台帳の宣言索引と分類監査の読取結果を同一監査内で共有した。新しい監査では読み直し、読取失敗は失敗のまま伝播する。旧台帳の3回検証を交互順で3組比較し、読取852回から284回、中央値702 msから256 msだった。外部負荷は未統制。Windows通常全件は3,700成功・5スキップ。記録は `runtime/test-performance/run-0c18b88d-80db-4f9a-902a-b197e72927b7.json`。分類監査は1,737 ms、旧台帳は1,072 msだった。直前の通常全件はそれぞれ2,734 ms、964 msで、単発値のため分類監査の短縮率は未判定。

逆依存検査では共有依存判定と逆依存表の間で同一ソースのimport解析を共有した。媒体変更の3組交互比較では選択112件が一致し、中央値は144 msから136 msだった。変更内容が異なる場合は再解析する。選択評価と合成変異4件は成功し、Windows通常全件は3,701成功・5スキップだった。記録は `runtime/test-performance/run-5702aad0-e5e8-4500-8727-3c8a2dd295aa.json`。外部負荷は未統制。

DEV-177 では設定タブの生成・モデル欄の欠落と漏出を状態検査へ追加し、重複する文字列検査を除いた。復帰点操作、セッション操作アイコン、JSON修復の共通接続も専用検査へ集約した。別入力・別モジュール・異なる副作用は保持した。棚卸しは単一行1,389候補、複数行663候補で、候補数は重複確定数を表さない。Windows通常全件は3,699成功・5スキップ。記録は `runtime/test-performance/run-0daf70d3-9534-403e-8b25-7592df86f62f.json`。削除した重複接続に依存していた逆依存検査を、Composition rootと修復検証器の実依存に分けて確認した。

DEV-120 では公式Goal累積を6,884,298から6,936,059トークンとして観測した。期間差は51,761トークン、経過累積差238秒。共有週間枠は11%だった。期間全体の値であり、個別変更の節約量と同条件比較は未確定。

DEV-208 では遷移比較器 `scripts/evaluate-workflow-transitions.js` を追加した。記録済みのRouter提案を許可先で検査し、決定的判断との一致、拒否、欠測、許可外提案を分ける。合成6例では決定的判断4/6一致、提案は取得済み5例中4件一致、許可外提案1件、欠測1件だった。呼出し数は仮定値で実モデルの測定ではない。曖昧な判断へのRouter追加の採否は実モデルの品質・費用比較まで保留する。

2026-12-22の追加検証で、Executorの動的遷移先が不正でも変更確定が先行する問題を再現した。結果の遷移先を検証してから変更を確定するよう修正した。許可外、欠落、型違いでは検証・確定アダプターを呼ばない回帰を追加した。DEV-228では段階別の測定数・欠測数・中央値・95百分位と全体時間の欠落・重複を診断に追加した。段階間の時間は包含関係があるため合算しない。対象104件成功。Windows x64で通常3,792成功・6スキップ、リンク6成功、GUI 1,261成功、非表示・実表示・一時配布スモーク成功。非表示は通常権限で起動直後に終了し、昇格実行で成功した。標準配布版を更新し、506ファイルの検証に成功した。通常記録は `dbe637e0-9abe-40c3-a7f0-539804fca4fe`、リンクは `783f0732-af73-44ba-9647-08e8c0c93c4f`、非表示は `1bb5618a-03ea-4a40-a3b4-9580cb92a0f7`。実モデルでのRouter比較と時間診断の照合は未実施で、両項目は実施中を維持する。

Windows通常suiteが596ファイルで起動時にENAMETOOLONGとなった。引数長に応じて直列に分割し、台帳監査の各バッチの証拠を集約する。重複記録は曖昧として扱う。通常は2バッチで3,704成功・5スキップ、リンク5成功、GUI全件成功。通常記録は `runtime/test-performance/run-d5b5340c-6cb1-42bf-bc15-b4599b587609.json`。台帳実行監査は980成功・13スキップ・失敗0・未観測0で、スキップが残るため完全とは扱わない。非表示GUI記録は `0336b536-1dd5-42a0-b5e0-ddd4603924e9`。

通常台帳監査の13スキップは3件のリンク専用テストに対応した。許可されたリンク専用台帳監査では13参照すべて成功し、失敗・未観測・スキップは0だった。通常とリンクの証拠を別々に保持する。

DEV-209 では再計画済みの証拠を別の所見に言い換えても再計画しないよう変更した。現依頼の再計画履歴にない証拠と所見の両方を要求し、履歴の証拠が欠ける場合も再計画を拒否する。証拠の表記はUnicode正規化と空白整理で照合する。意味的に同じ別表現の判定は保証しない。実行器の回帰で変更確定が1回に留まり、未検証状態を報告者へ渡すことを確認した。保存・取消後の再実行拒否も既存検査で確認。Windows通常3,706成功・5スキップ、リンク5成功、非表示GUI・実表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-04757709-6790-4104-b1a4-a28fab45545d.json`、非表示記録は `63ee7e2d-b117-4fa7-8e4d-1bfd1884f349`。標準配布先は未更新。
DEV-136・139・143 では依頼入力のプロンプト検査をDOM変更通知で待機するよう変更した。表示・非表示の両経路で同じ待機を使用する。Windows x64の通常3,721成功・5スキップ、リンク5成功、GUI全件・非表示・表示・一時配布スモークが成功した。通常記録は `runtime/test-performance/run-6bb29c39-d100-48dc-ab32-f579fc32c319.json`、リンクは `run-56457b7b-25fe-4873-90b8-d1299fbe8367`、非表示は `run-9a94f83c-60b4-4a54-b0e5-3b19a27d6954`。表示151秒、一時配布174秒。改善量の同条件比較は未実施。標準配布先の上書きは承認待ち。

DEV-136・139・143 ではコピー検査の周期待機をDOM変更通知へ移し、再描画後のセッション行を再取得する。表示版の初回と再確認でメッセージ計測が失敗した。直前の成功文言を次の計測結果として扱う経路を修正し、結果を初期化して新しい通知を待つ。実際の計測と会話不変の判定は維持する。Windows x64の最終検証は通常3,725成功・5スキップ、リンク5成功、GUI 1,238成功、非表示・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-3866278f-fd50-4253-badb-d8bd1bb8da82.json`、リンクは `a7afdade-a10c-497c-a7b1-144d21b234ce`、GUIは `a66088d0-97f7-45bf-a1b3-b3ad468e1755`、非表示は `996b5b14-c1bd-4a1c-aedc-b9e008b63705`。表示154秒、一時配布176秒。標準配布先の更新は明示承認待ち。

DEV-120 の公式Goal累積は2026年12月21日21時55分付近UTCの7,494,453から22時13分付近UTCの7,605,228へ増加した。期間差は110,775トークン、累積経過差1,107秒。検証と調査を含む会話全体の値であり、個別変更の節約量は判定できない。

DEV-226 では明示的な事前質問を実行器・セッション保存・CLIへ接続した。質問IDと回答を照合し、未回答・古い回答・取消ではロールを起動しない。回答は操作許可を付与しない。保存先Adapterを通した待機・再開とCLI引数を合成検証した。Windows通常3,731成功・5スキップ、リンク5成功、GUI 1,238成功、非表示・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-b92647a5-a4cc-450f-8752-60dddaced6ef.json`。表示初回は終了コード1で個別原因を取得できず、再確認は成功した。実行中の不足情報の自動判定とGUIでの回答入力は未実装のため、実施中を維持する。標準配布先の更新は明示承認待ち。

DEV-226 ではCoreの構造化質問を待機状態へ保存し、GUIの入力・取消とIPC経由の再開を接続した。現在の依頼と回答IDを照合し、取消を停止として保存する。実ロール契約と合成モデル応答による再開、ダイアログのDOM操作、IPCの引継ぎを検証した。Windows通常3,737成功・5スキップ、リンク5成功、GUI 1,240成功、非表示・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-ecab2732-2bab-4cda-8eef-7a2be9781564.json`、リンクは `89a2f50f-100c-4d77-87f5-d0398cc63d73`、非表示は `0155bf7c-a7aa-4331-a5f4-bd5a37aff6a7`。新規質問の実モデルでの判断品質と実画面での回答操作は未確認。標準配布更新は明示承認待ち。

DEV-177 では拡張入力欄の高さ判定の重複する識別子存在検査を除いた。操作結果への接続、CSS境界値、伸縮と取消は保持した。対象4件、Windows通常3,737成功・5スキップ。通常記録は `runtime/test-performance/run-a55c04b1-481c-411f-8c28-812920bb32a2.json`。GUI製品ソースと実表示の条件は直前の検証から変更なし。

新規依頼が前回の確認回答を引き継がない回帰検査を追加した。Windows通常3,738成功・5スキップ。記録は `runtime/test-performance/run-26130f84-a5d3-484f-b85a-7c16bf1cd746.json`。実装ソースは直前のGUI・配布検証から変更なし。

DEV-120 の今回の公式Goal累積は7,896,359から7,939,013トークンへ増加した。期間差42,654トークン、累積経過差321秒。検証と待機を含む会話全体の値で、個別変更の節約量には帰属できない。

DEV-226 の確認ダイアログを共有レイヤーへ移し、実表示で質問・未入力・回答・取消・フォーカス復帰を検証した。初回の表示スモークは共有レイヤー外配置を検出し、修正後に成功した。Windows通常3,739成功・5スキップ、リンク5成功、GUI 1,242成功、非表示・実表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-68885335-6bfe-4ab1-8cc5-a6ea43d95b47.json`、GUIは `fe115e1f-bdd5-42c4-a1b0-a69e52d81e70`、非表示は `819bf643-be26-489f-804f-609ce18f5172`。実モデルの質問判断品質と標準配布更新は未確認。

DEV-138・139・143 の行ホバー準備で、表示済み対象のスクロールと固定2フレーム待機を省いた。画面外では即時スクロール後に位置とヒット対象の成立を期限付きで待つ。実表示でセッション・プロジェクトの前後状態とフォーカスを確認した。Windows通常3,741成功・5スキップ、リンク5成功、GUI 1,243成功、非表示・実表示・一時配布成功。実表示全体153,293 msは単発値で、短縮率は未確定。

DEV-266 を完了した。優先度・先行完了と個別成果・共有範囲を計画内で定義し、未知ID・循環・重複を拒否する。実計画でDEV-212の保留とDEV-238の成果欠落を検査した。Windows通常3,747成功・5スキップ、記録は `runtime/test-performance/run-9d7a17ea-9656-472e-b870-50212d8fcc95.json`。GUI製品ソースは変更していない。選び直した先頭はDEV-120、独立候補はDEV-195。DEV-212はDEV-265・228の完了待ち。

DEV-120 の公式Goal累積は7,939,013から8,049,907へ増加した。期間差110,894トークン、累積経過差1,742秒。複数作業と検証を含む会話全体の値で、個別作業の節約量は未確定。

DEV-195 のWindows x64通常全件を5回逐次実行した。各回3,747成功・5スキップ、時間の中央値13,916 ms、90百分位15,152 ms、範囲13,697〜15,843 ms。システム混雑参考値は0.699〜0.896で、1回は判定上限0.85を超えた。OSキャッシュ状態も不明なため改善量の比較は保留する。記録IDは `d0d4aa14-3d12-45b5-b1af-db7df1ffff2b`、`71a3e6e3-134a-4c2d-b93f-1a27cc3a089f`、`16df7347-68d7-488d-a00b-96de39dc72c8`、`a3fdd211-e9c1-4163-8e9c-13f7f8f0b492`、`f0dca7c5-4f6a-4043-bbaf-2b70bf3b0f56`。各記録は `runtime/test-performance/` に保存した。

DEV-136 の直接遅延候補を `node scripts/audit-test-waits.js --classify-delays` で位置・時間・関数候補・条件・移行判断とともに列挙する。235候補のうち231は字下げから推定した条件ループ、4は単独待機である。単独候補はOpenAPI必須入力検査の次の処理機会待ち0 ms、補完操作の再実行前20 msが2箇所、Sessionロックの失効経過待ちである。補完の2箇所は状態条件への置換候補、失効検査は実時間が必要になる。条件候補231箇所のうち173は直前の条件文を取得できず、ループ本体・間接呼出し・期限の用途確認が残る。静的推定は実行時の分類を保証しない。対象7件成功、Windows通常3,749成功・5スキップ、記録 `runtime/test-performance/run-e940d5ee-f95d-43b7-9837-b8194c80dd4f.json`。

DEV-177 の指定ファイル棚卸しに所属テスト名を追加した。単純な最上位宣言だけを判定し、不明時は空にする。GUI証拠契約の一致候補は異なる操作の転記、設定操作の実寸は検索遷移と全詳細の別経路、折返し検査は異なる入力状態であり保持した。対象14件成功、Windows通常3,750成功・5スキップ。記録 `runtime/test-performance/run-7e116238-6a51-4567-b67d-fba4edeae2bb.json`。表記の異なる同義検査の全照合は継続する。

DEV-136 は一行の条件ループ内の遅延も抽出する。拡張後は350候補で、条件ループ346、単独4。条件文を取得できない230候補と間接呼出しの確認は残る。対象8件、Windows通常3,751成功・5スキップ。記録 `runtime/test-performance/run-bdf9822b-e445-4371-81ee-684a17f3c6cb.json`。

DEV-120 は進捗照会の `--brief` で根拠を末尾400文字に制限し、省略を明示する。全文照会は従来どおり利用できる。対象8件成功。実作業の利用量削減は未測定。

DEV-120 の同一照会をWindowsで各1回実行した。DEV-120全文は2,459バイト・63 ms、簡潔表示は1,515バイト・68 ms。出力差944バイトは観測値で、トークン削減量と速度改善は未測定。Windows通常3,753成功・5スキップ、記録 `runtime/test-performance/run-9b6d2aba-7eec-4a8b-90b0-8cfc02a66b6a.json`。

DEV-136 の `--classify` は全対象のタイマー候補を用途不明162、直接遅延352、失敗期限36、条件待機5、固定待機7、製品時間仕様1に仮分類する。推定は行内の構文に限り、実時間や間接経路の確認は残る。対象9件とWindows通常全件は成功した。

DEV-136 の監査引数は検査と棚卸しの同時指定を拒否し、検査が別操作に置き換わることを防ぐ。対象10件、固定待機API検査の違反0件、Windows通常3,754成功・5スキップ。記録 `runtime/test-performance/run-55d5d286-e346-4065-9200-da3e018af6c5.json`。

DEV-120 の公式Goal累積は8,049,907から8187696トークンへ増加した。期間差137789トークン。複数作業を含む会話全体の値で、個別作業の削減量には帰属できない。

DEV-140 はKoboldCpp合成プロセスの後始末で、終了後も残る2秒タイマーを既存の終了通知待機へ置換した。通知時の期限解除と期限切れ時の購読解除を合成時計で検証した。Windowsの127.0.0.1限定スモークは2,272 msで成功し、子孫・リスナーの終了を確認した。通常3,755成功・5スキップ、記録 `runtime/test-performance/run-a4bf68ba-b44f-4e24-aaac-17e3a14c33cd.json`。短縮量の同条件比較は未実施。

DEV-195 は資源計測の事前実行とOSキャッシュ状態を分離した。外部申告がなければキャッシュは未確認として保存する。Windows x64の実計測は事前13,775 ms、測定14,406 ms、システム混雑参考値0.724。通常3,756成功・5スキップを確認した。1測定のため改善率は判定しない。対象25件成功。リンク専用5件成功、記録 `runtime/test-performance/run-cd2180d6-690a-4107-9c37-0fd486d9cbbd.json`。

DEV-140 は失敗時の合成HTTP起動確認を40 msごとの再接続から、listen完了後の子プロセス出力通知へ移した。通知後も実際のloopback応答と子孫終了を確認する。分割出力、終了、期限時の購読解除を合成テストで検証した。Windows専用スモーク2,213 ms成功、通常3,757成功・5スキップ。記録 `runtime/test-performance/run-02cf98e0-4bf2-4fff-bfca-b9fdaaffe1ea.json`。短縮率は未測定。

ユーザーが配布版更新を継続的に明示許可したため、`AGENTS.md` に反映した。Windows x64、Electron 45.6.1で標準配布先 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。 `node scripts/verify-desktop-package.js` は506ファイル一致、欠落・差異0件。実行ファイルSHA256は09717b9e379fd9b28a96a38c7f0549f6edda1843a64c23a3274262b25ec14457、配布アーカイブは6618b2eadc990896c5182b6a0b626a2316979bf1f1678f88a5f05fc7387839f。以前の上書き承認待ちは解消した。

DEV-140 はWindowsのコマンド専用スモークで3,762件の実行と子ツリー終了を確認し、KoboldCpp専用スモークで起動・失敗・応答期限・後始末を確認して完了した。最新の通常全件は3,758成功・5スキップ、記録 `runtime/test-performance/run-d80700d6-3df2-4672-bcef-d84ab496aa0b.json`。

DEV-201 の `clarification-required` と `clarification-layer` を `--compare-stages` で逐次評価した。両変異とも通常全件と差分選択が同じ失敗を検出した。各比較で全件3,310件、差分725件、失敗1件。初回は監査済みテストの指紋変更により全件へ戻った。固定文字列の検査だけの変更を照合し、動的参照の監査指紋とその依存指紋を更新した。任意の依存変更で全件へ戻る検査は維持した。比較は各1回で、速度改善量は未確定。

DEV-120 は `node scripts/measure-progress-output.js --run` で進捗照会の全文と簡潔表示を5組交互順に逐次比較できる。状態・依存判定・必要な根拠末尾の一致と改変の検出を確認した。Windowsでは出力量の中央値と90百分位が3,125から2,182バイトへ減少した。時間中央値71/73 ms、90百分位76/75 ms。共有負荷と個別モデル利用量は欠測で、時間改善とCodex節約の採否は保留した。記録は `runtime/development-work/` の組順で全文 6dcf8b30-1fac-48fb-a43f-e3a6eb08739f、485322e6-7f52-4b11-ae0d-4981e36cad7c、7022cb58-1b60-43e6-9155-8dccc340210d、898ce102-757b-4db8-b9b1-636cf14efd9a、2911a4a0-e49d-4864-aaf5-a19e6c4cc2fb、簡潔表示 fc026a6a-f002-476d-ab31-7369a0ce9574、c0282a10-965c-41aa-ab2d-d4a0e8416ea5、0586851c-1316-42a5-a232-dcd3e4065759、87475a83-20fa-4562-a3f2-e3df52f3b1be、1dbdfbd6-825f-4d8d-aec9-0ba0b6f719e5。

2026年12月22日の最終Windows x64検証は通常3,759成功・5スキップ、リンク専用5成功。通常記録は `runtime/test-performance/run-6041a332-1123-4b87-b769-c2f6bcefcd2b.json`、リンクは `runtime/test-performance/run-a060ff3a-1b9c-43b2-a328-4426500e36b0.json`。開発用照会測定の変更はGUI製品ソースに影響しない。

2026年12月22日、DEV-136 に `node scripts/audit-test-waits.js --review-indirect` を追加した。テストとGUIスモークの待機ヘルパー呼出し候補339件を位置・名前付きで列挙する。主な候補は waitFor 311件、waitForState 12件、注入された準備待機等13件、プロセス終了待機2件、削除再試行の delay 1件。呼出し先と実時間の意味は未確定で、動的な別名や複数行の呼出しは網羅を保証しない。通常3,760成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-9f5c149d-2796-4d8c-b889-a032f407f8f4.json` と `runtime/test-performance/run-f2dbdffd-7be4-49bf-9bd1-23dccae71c34.json`。

2026年12月22日、DEV-136・139では補完ダイアログの初回・再表示と取消完了をDOM変更通知で待機する。固定20 msの2箇所を除去し、取消結果の文言、下書き保持、古い候補の拒否、採用結果の検査を維持した。生成コードの置換文字列残留を表示スモークで検出し、接続検査を追加して修正した。Windows x64の通常3,761成功・5スキップ、リンク5成功、GUI 1,244成功と非表示・表示・配布スモーク成功。通常 `runtime/test-performance/run-4ada12fb-7c92-41aa-bd4b-a213091780d3.json`、リンク `run-c5f59401-e182-43d2-9b39-7e17b03455d4.json`、非表示 `run-b1a0efd1-77b6-48bd-ac51-79701641edb7.json`、表示 `run-ecd7f609-50bd-4fba-aa10-a3d84295d16b.json`。表示要約器は形式未対応で終了2となったため表示結果は保存記録で確認した。配布スモークは終了0。標準配布Windows x64を更新し506ファイル一致。実時間短縮量は未測定。

2026年12月22日、DEV-203のGUI実行器で検証例外と証跡整理例外が重なった際の原因消失を修正した。両例外はAggregateErrorで保持し、検証が終了コードを返した場合はその初回コードを保持する。整理だけの例外は失敗とする。監査済みケース選択に新しい回帰検査を追加した。最初の全件は監査指紋の不一致で1件失敗し、対象検査の内容と依存を照合して更新後に再実行した。Windows通常3,762成功・5スキップ、リンク5成功、GUI1,244成功・非表示成功。記録は `runtime/test-performance/run-26284e23-6449-476f-a872-4b995b1b0ee8.json`、`run-1a98797a-637b-4c56-a77e-ee20e2ebfe61.json`、`run-706c215f-89ab-4a63-9900-e3fddfeb18c4.json`。製品ソースは変更していない。

2026年12月22日、DEV-177・201ではセッション操作、行配置、GUIウィンドウ、キーボードの4契約テストで、同じmain.jsの読取り39箇所を各ファイル1回にまとめた。検査式は保持した。既に読取りを共有するGUI証拠契約は変更しなかった。セッション操作のWindows逐次5回は変更前384・227・232・226・228 ms、変更後323・171・172・174・170 ms。外部負荷とキャッシュ状態は未統制のため時間差は参考値とする。通常3,762成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-3e4e9454-a40e-43e1-8afd-2c42a5bc106d.json` と `run-44faf6de-d573-42d4-ad08-a3cd7c6f49fc.json`。製品ソースとGUI操作の条件は変更していない。

2026年12月22日、DEV-177・201でUI操作契約の全体監査を10回から専用検査1回へ集約した。各操作固有の期待判定は維持し、正本とGUIソースの読取りも実行内で共有する。Windows逐次5回の対象テストは変更前478・326・333・327・330 ms、変更後389・237・236・233・237 ms。外部負荷とキャッシュ状態は未統制で、時間差は参考値。対象20件、通常3,762成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-75d5cda3-0f78-4492-8f92-a8520ed98311.json` と `run-2a79d9ee-91df-4adc-bed8-395986c5eae2.json`。製品ソースは変更していない。

2026年12月22日、DEV-201・204でUI操作契約の重複ID許容と未登録スモーク判定許容の合成変異を追加した。全件と通常差分は双方2失敗を検出し比較一致。差分は共有スクリプト変更のため全件3,767件へ復帰した。各1回の観測で時間改善は判定しない。追加の一覧検査に伴い動的参照の監査指紋と依存指紋を更新し、未知の変更で全件へ戻る検査を保持した。Windows通常3,762成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-9b138432-e7e9-4b73-9746-2b5fdd4d468c.json` と `run-2d3bc940-8050-4bc9-ad48-9b848dcf66da.json`。

2026年12月22日、DEV-204 の描画変異を `npm run smoke:electron` で確認した。Windows x64、Electron 45.6.1、可視418検査成功。共有ホバー変異は全件2対象と代表1対象で検出した。個別変異は代表のみでは見逃し、例外指定後に検出した。祖先限定は兄弟要素の変化を見逃した。実画面では全対象と全矩形の検査を維持する。`npm run smoke:electron:hidden` も成功したが、描画変異の証拠は可視側に限る。

2026年12月22日、DEV-136 ではOpenAPI設定の空送信後の0 ms待機を除き、同期的なHTML必須入力の `invalid` と `submit` の抑止を確認する。捕捉リスナーは例外時も解除し、誤送信時は副作用を防いで検査を失敗させる。対象テスト2件、Windows通常3,766成功・5スキップ、リンク5成功、GUI 1,241成功、非表示・可視418検査・一時配布スモーク成功。非表示記録は `runtime/test-performance/run-34cdf392-59aa-466b-8314-d6b78e91ccc6.json`。標準配布はGitHub名前解決失敗後、インストール済みランタイムと全73ファイルが一致する既存ローカルZIPを指定して成功した。Windows x64の506ファイル照合成功。0 ms待機の除去による短縮量は未測定。

DEV-120・135 の公式Goal応答から `--goal-snapshot` でGoal識別子と累積トークンだけを抽出する。Goal作成時刻が異なる場合は別スコープとし、不正値は欠測として終了2を返す。今回の実応答では9,121,422から9,143,287へ増加し、共有スレッド期間差は21,865だった。個別作業への帰属や比較対象の品質一致は証明できないため、節約の採否は保留する。対象20件、Windows通常3,769成功・5スキップ。

DEV-136 のOpenAPI設定・操作・英語表示の25 ms周期待機を共有DOM通知へ移した。資格情報削除後のフォーカスは `focusin` も購読し、DOM変化を伴わない移動を検出する。期限・例外・成功時の解除を確認した。旧呼出し形式を固定した契約テストの失敗を修正し、Windows通常3,768成功・5スキップ、リンク5成功、GUI 1,243成功、非表示・可視418検査・一時配布スモーク成功。非表示記録は `runtime/test-performance/run-78bb13b7-7383-4adc-aea5-869af21dda68.json`。標準配布は前回照合済みのローカルZIPを使用し、Windows x64の506ファイルが一致した。時間短縮量は未測定。

2026年12月22日、DEV-208の遷移比較に同一取得事例での改善・悪化・両者正解・両者不正解を追加した。欠測は比較分母から分離する。許可外提案はゲートが拒否しても提案の正解に数えない。合成6例では取得5例中、改善2・悪化2・両者正解1・両者不正解0、欠測1。対象5件成功。記録済み提案の比較であり、実モデルの品質・費用比較は未実施。

2026年12月22日、DEV-136ではコマンド許可規則のGUIスモークの25 ms周期待機をDOM状態通知へ移した。保存・拒否・復元後の保存内容はIPCで照合する。Windows通常3,813成功・6スキップ、リンク6成功、GUI 1,263成功と非表示・実表示・一時配布スモーク成功。記録は通常 `4433f0fa-fd15-44cb-868e-9389c831a53d`、リンク `7754f862-8a9c-4fb0-8142-65b11135f274`、非表示 `46a610ee-0df6-4aeb-a8e2-e71c306dfdda`、実表示 `5c37a048-528f-47ab-85b6-e6acc195b3d8`、一時配布 `e9188b6d-0628-487a-b0ac-fcc1ccb67276`。標準配布版を更新し510ファイルの照合に成功した。時間短縮量は未測定。

2026年12月22日、DEV-132では一致行の継続取得に資料のSHA-256を追加した。同じ検索条件で `--offset` と `--document-sha256` を指定し、変更・範囲外・複数対象を拒否する。DEV-132の実資料で全5一致のうち先頭2件と次の2件を指紋一致で取得した。対象13件、Windows通常3,814成功・6スキップ。記録は `b73187e9-b627-48a3-9fa9-a4e27ede624e`。会話継続方式の実利用量比較は未確認。

2026年12月22日、DEV-256の比較器は隣接する反復で順序が交替しない場合を保留する。DEV-202では所有マーカー作成失敗時に残存先と原因を報告し、所有未確認の領域を保持する。対象9件、Windows通常3,816成功・6スキップ、リンク6成功。記録は `ecf10056-e302-4444-a388-1ae9bc1fc63b` と `d4c9a693-4ab2-4d60-9d4b-fddb1d7d39ef`。Vite実測と副作用分類の全件照合は未完了。

DEV-202では公開スモーク21コマンドの主な副作用と実行条件を docs/TEST_BOUNDARY_COVERAGE.md に整理した。公開コマンドの追加・欠落・重複を検出する。合成領域2件を逐次交互に操作し、識別子衝突と別所有者の指定を拒否し、他方の内容が残ることを確認した。実並列負荷は追加していない。対象38件、Windows通常3,818成功・6スキップ。記録は 79a9e79d-77bd-4496-bd7a-2b70043a23fd。通常suite全テストの副作用と間接経路の照合は継続する。

DEV-177の監査に単純な includes と正規表現の表記違いの候補抽出を追加した。同一テスト・同一変数・同一リテラル・同じ肯否に限定し、正規表現のフラグや境界が異なる場合は統合しない。現行全件の追加候補は0群。変数の状態は別途確認する。対象9件、Windows通常3,819成功・6スキップ。記録は b26bbe5a-c8f2-4957-8371-e9dd5ff3110c。複雑な式と異なる入力状態の意味照合は継続する。

2026年12月22日、DEV-223の生成予算で要求の二重上限を拒否し、応答時は要求オブジェクトの変更にかかわらず内部の予約量で計上する。過大応答は確定前に拒否する。対象82件成功。Windows通常3,820成功・6スキップ、リンク6成功、GUI非表示・実表示・一時配布成功。記録は通常 96ffc0d3-68f6-42b3-8a84-b65fa7682874、リンク cb9a24da-891f-4986-8271-a005164e973f、GUI b7bf226e-2071-43f3-a275-332bbb63e97d、実表示 22048b11-9926-46dd-8290-432219d3af32、配布 0615e80b-8d7f-49a3-9b0e-733be0c76067。標準配布510ファイル照合成功。実モデルの使用量・中断復旧の照合は未実施。

2026年12月22日、DEV-223では開始時の予算上限を保存し、再開時の変更・削除・旧記録の上限欠測を照合待ちとして拒否する。実行中の設定変更も予算へ反映しない。新しい依頼では旧予算を破棄する。対象185件成功。Windows通常3,822成功・6スキップ、リンク6成功、GUI非表示・実表示・一時配布成功。記録は通常 ba40f34f-2232-40cc-8cb6-e14eb799d685、リンク 34098654-d309-4892-ad6d-b140fac1321c、GUI 81d31e46-9fa1-422a-82c2-288bda53454e、実表示 6f013196-6190-49f3-acfc-931a46c11ba0、配布 c09c564a-1b3d-4933-833e-92a941a81ffd。標準配布510ファイル照合成功。実モデル使用量の照合は未実施。

2026年12月22日、DEV-228のWorkflow診断に段階ごとの成功・失敗・取消・停止別の測定数、欠測数、p50、p95を追加した。実行イベントから診断までの集計と本文非記録を確認した。対象93件成功。Windows通常3,823成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 a8a15648-3306-4517-8521-a7d4b79ecdd8、リンク 36738c63-2444-49b3-8977-aadb5fa5ba86、GUI 3d6eff48-edc9-4a92-92b8-302ab90b192e、実表示 83cbb42d-505b-4dd3-bf79-1203cec843e9、配布 b24e7408-6ccb-47bb-93ab-b23fa09f243f。標準配布510ファイル照合成功。実モデルによる時間比較は未実施。

2026年12月22日、DEV-208の遷移比較器で呼出し数・入出力トークン・経過時間の記録を受け取り、両方式の値が揃った同一事例だけを指標ごとに集計する。欠測は分離し、負値・不明な項目・提案欠測時のRouter測定・整数超過を拒否する。対象6件、Windows通常全件成功。記録 d009a3f4-8d66-4e06-989c-2794500dd531。実モデルの測定とRouter採否は未確定。

2026年12月22日、DEV-224の固定採点票に変更前の存在と前後差分の条件を追加した。既存ファイルの更新と新規作成を区別し、内容だけが合う誤った作業を拒否する。実変更Adapterを通した合成領域とCLIで照合した。対象25件成功、追加の実変更対象3件成功。Windows通常全件成功、記録 33e660c1-70da-48a9-83dc-d1edebf46d63。独立した人手レビューと実モデル成果の照合は未実施。

2026年12月22日、DEV-210の圧縮結果を保存前にトークン計測し、目標超過・欠測・不正値を拒否する。元の構造化結果と由来は保持する。対象85件成功。Windows通常3,826成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 b11f4be9-68d1-48b6-a24d-a1765c4319bd、リンク f80f2f90-a449-4f48-ba42-8b280515c141、GUI a80d2067-d871-4e33-b3bd-8fd656a0e1dd、実表示 09b734e6-e34c-40b1-90b2-bf3368c576b2、配布 dd9a87a3-02ab-4435-b1d3-de76782a5fb7。標準配布510ファイル照合成功。実モデルでの圧縮品質は未確認。

2026年12月22日、DEV-225では履歴境界を用いて過去の依頼の推測・外部資料と現在の根拠を区別する。圧縮・Core入力への引継ぎと境界不正を検証した。対象88件成功。Windows通常3,827成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 e0b5b7e4-22f4-4822-b09b-60c18e2b87cf、リンク b074f809-7bb0-4f81-8aae-a7d62a66a64f、GUI ca05bb3e-a704-4d0e-9331-d63b6654bafa、実表示 433b6212-610a-43a7-a1be-7cc985312aa5、配布 e856d8e3-a87a-4c81-90d9-e27216d5e84b。標準配布510ファイル照合成功。実モデル回答の由来保持は未確認。

2026年12月22日、DEV-223の再開で経過時間欠測を拒否し、時計逆行時も予算消費を停止する。対象86件成功。Windows通常3,828成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 92af367a-400c-4bf8-a4ea-c3c94cb30beb、リンク dac61ca3-9218-4e0d-9af7-f5fc883a5939、GUI 874e9135-4c16-4a21-8ce0-40977d6f5093、実表示 a9b70349-4fbc-45a6-b902-e45e0982700b、配布 4622a70e-ee00-4ad8-9ac6-c460f854117a。標準配布510ファイル照合成功。実モデルでの使用量照合は未確認。

2026年12月22日、DEV-223の初回セッション名生成と再試行を依頼予算に計上し、使用量を段階再開へ引き継ぐ。実ロール実行器の合成通信で上限後のCore要求を拒否し、保存・再開後の累積を確認した。対象110件成功。Windows通常3,831成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 08877c26-53f1-4295-a334-1dbbc3b3404f、リンク 3613bf82-5ea2-4929-b31a-80b5fecfccf9、GUI 5688141d-f0b4-4b9c-a2ed-35ebf4729cff、実表示 5f0317b7-c09e-40fe-bf7d-5553d60b162b、配布 7c581ce1-1d59-423c-a26b-4ba7a093eee1。標準配布510ファイル照合成功。実モデル使用量は未確認。

2026年12月22日、DEV-239の反例評価を小数境界へ拡張した。隣接するIEEE 754表現可能値を検査し、負数・符号付きゼロ・非有限境界を区別する。固定合成5例は通常検査で不具合0件、生成検査で5件検出、正常対照の誤検出0、追加18検査。対象6件、Windows通常全件成功。記録 1151fbac-068e-447e-a747-1723247a9281。製品実行経路は変更していない。DEV-120の公式Goal累積は06時26分22秒UTCに10,679,581、06時28分15秒に10,694,143トークン。期間差14,562は調査・実装・検証を含む同一会話の値で、方式別の削減効果へ帰属できない。共有週間枠は両観測15%。実課題の独立比較は未確認。

2026年12月22日、DEV-238の合成評価で全観測を使う基準と予算付き判断を同じ4例で交互順に実行した。両方式の期待結果と検査数・時間を別々に測定する。基準7検査、予算内6検査、結果一致3例・変化1例、誤結論は両方式0。時間は逐次の単回測定で外部負荷を統制せず、モデル利用量は欠測。対象4件成功。実課題での通常調査との品質・費用比較は未確認。
2026-12-22にDEV-208の空の条件名、比較値欠落、非配列の遷移、無効な動的項目を実行前に拒否する検証を追加した。モデル・変更確定が呼ばれない回帰を含む関連111件が成功。Windows x64で通常3,844成功・7スキップ、リンク7成功、GUI 1,263成功、非表示・実表示・配布スモーク成功。通常記録は 3411bb22-bfd9-4c0b-9109-7346acca5f0e、リンクは 93b889ec-ea24-4302-b96e-640971c40ec0、非表示は a265243d-c365-4364-8a83-59ea49779c2e。標準配布版を更新し510ファイルの照合に成功。Routerの実モデル比較は未実施のためDEV-208は実施中を維持する。
2026-12-22にDEV-235の容量観測をWindowsのstatfsへ接続し、明示実行の容量診断を追加した。実領域で確認し、欠測・取消・許可不足のテストを実施。接続・ツール・許可の実観測は未接続のため未確認。通常3,848成功・7スキップ、リンク成功、GUI全件・非表示・実表示・配布スモーク成功。通常記録55c01535-a010-435a-a407-6005cbe5b200。標準Windows x64配布511ファイル照合成功。DEV-135の公式共有枠は同じ10080分期間で開始時と終了時とも15%。丸めと共有利用のため個別作業の消費量や削減効果は確定できない。
2026-12-22にDEV-235の明示診断へコマンド承認指紋の照合を追加した。標準入力の設定時点で判定し、許可は変更しない。合成入力と方針変更後の拒否、実CLI出力に承認内容がないことを確認した。接続・ツールの実観測は未確認。Windows通常3,850成功・7スキップ、リンク、GUI全件・非表示・実表示・配布スモーク成功。通常記録fd2a66e9-2c75-4216-a28b-52ea7c346f91。標準Windows x64配布511ファイル照合成功。
2026-12-22のDEV-135再測定で、失効していた実表示スモークの固定URL監査指紋を再照合した。変更時の全件復帰検査を保持した。失敗時に未起動バッチまで集計必須としていた不具合を修正し、実行済みバッチ数と計画数を出力する。部分成功は成功扱いしない。最終版で小変更は全件中央値13,610 ms・選択5,631 ms（610対125ファイル）、GUI変更は13,595 ms・5,185 ms（610対99ファイル）だった。GUI変更の3反復中1回は高負荷のため時間効果を保留する。失敗調査の未読検索変異は3反復すべてで同じ2件を検出し、中央値10,218 ms対5,377 ms。対象範囲全体の検出同等性と個別利用量は未証明。Windows通常3,851成功・7スキップ、リンク・GUI全件・非表示成功。通常記録b4b22f5a-9cde-4031-b5d9-879d4ca74aee。変更はテスト基盤のみで配布実行物のソースは変更していない。
2026-12-22のDEV-135で共有コマンド承認の旧指紋変異を3反復比較した。全件と選択は全て同じ5件を検出し、中央値は10,140 msと10,747 ms。選択は安全のため全件へ復帰した。これは後続のDEV-235変更前の観測であり、利用量と全範囲の検出同等性は未証明。DEV-235では指定ツールファイルの存在・アクセス診断を追加し、Windows実環境で起動せず確認した。通常3,853成功・7スキップ、リンク・GUI・実表示成功。配布スモークは初回失敗、詳細未取得のため原因不明。診断付き再実行は成功。標準Windows x64配布511ファイル照合成功。通常記録bac4c8f9-c471-4017-9302-c3fc85c87e7e。モデル接続と実行可能性は未確認。

### 2026年12月22日 Vite比較の判定

2026年12月23日、ユーザーは Vite と React の取得を明示的に許可した。公開 npm レジストリからの取得は許可済みとし、同じ範囲で再承認を求めない。取得許可は Vite 開発サーバーの採用決定を変更しない。

2026年12月22日、ユーザーはViteとReactの取得を改めて明示的に許可した。公開npmレジストリからのViteの取得・比較とReact・React DOMの取得・段階導入は許可済みとし、同じ取得範囲で再承認を求めない。Vite開発サーバーの採否はDEV-256の測定結果に従い、React移行はDEV-259以降の受け入れ条件に従う。2026年12月23日、ユーザーがViteとReactの取得許可を再確認した。公開npmレジストリからの取得は許可済みであり、同じ範囲の再承認は不要。

DEV-256はVite開発サーバーを不採用とした。DEV-259ではReactの本番依存とローカル配布を実装し、実アプリの逐次比較とWindows配布検証を完了した。詳細は現在の進捗表を参照する。

2026年12月23日、DEV-258のWeb依頼実行を確認した。更新APIは認証・Origin・JSONを検査し、実行は既存の会話経路へ接続する。再送IDと所有セッションを照合し、許可経路のない変更とコマンドを拒否する。モデル接続は数値ループバックに限定した。Edge接続を開いたまま待受終了すると終了待ちが残ったため、終了時に接続を閉じるよう修正した。配布スモーク初回はZIP取得待ちで期限を超え、照合済みローカルZIP指定後に成功した。

### 2026年12月23日 GUI検証の追加証拠

DEV-205では実表示の背景パネルをぼかし有無で交互に3回、各24間隔測定した。中央値はぼかし有効18.0、17.55、17.7 ms、無効18.0、17.6、17.65 msだった。初回有効時は最大89.4 msで20 ms超が2回あった。外部負荷とGPU使用量は統制・測定していないため、負荷差の確定は保留する。

DEV-104の英語検査は翻訳テンプレートを参照し、保存・取消・警告の表示を確認した。DEV-105に関連する画面検証では、表示前の操作対象を一度だけ測定して失敗を固定する経路を修正した。非表示検証のWindows長パス問題に対応して所有マーカー付き短縮パスを使用し、Electron側の所有確認と一致させた。以前のEPERMの原因を長パスだけに確定したわけではない。

最終Windows x64検証は通常3,993成功・7スキップ（c7502a8d-4f6a-4ccd-a5c3-e454a4b8130b）、リンク7成功（2036ab35-af7f-498a-af97-c736e417ddf6）、GUI 1,351成功（44daa5f8-d520-4feb-9cae-a4e7c0cd7407）、非表示成功（c8120ee5-b814-4ac7-a7db-e26f8df96caf）。日英表示と配布スモーク成功。標準配布563ファイルを照合し、アーカイブSHA-256は 3b3fe454fd2796ccd105fdf04d60c500f4956d74210454ebf1d525d0e4224043。DEV-105の全画面の状態別操作証拠は引き続き未完了。

### 2026年12月24日 loopback workflow 再生成契約

DEV-202のNode CLI loopbackスモークで、再生成時のAPIロール列が「Reporterのみ」という古い期待と、仕様上の「候補snapshot復元後に現在のCore設定からworkflowを再実行」が食い違っていた。期待をCore・Researcher・Reporterへ更新し、Core合成応答に必須の`clarification_questions`を補った。合成応答のスキーマ診断とパスを伏せた失敗メッセージも証跡へ追加。127.0.0.1限定の実経路は52要求、候補切替、rollback、所有領域の清掃まで成功（`node-cli-workflow-loopback-2026-12-24T02-03-54.975Z-b452148de78244328b8e7dac910d5c27.json`）。Windows通常4,134成功・7スキップ（`f49efd1f-4927-4994-b375-81c3d092db14`）、リンク7成功（`fcdbf99a-b1bc-401f-8f12-259aa311109f`）。DEV-202の通常suite全体における副作用と実中断経路の照合は継続する。

### 2026年12月24日 GUI状態待機の追加証拠

DEV-136の待機棚卸しで、`runGuiSmoke`内のJSON修復にあるキャンセルdialog、確認dialog、修復完了の3条件を20 ms周期の再読取から既存のDOM変化通知待機へ移した。続けてテーマ保存失敗、設定パネルの開閉、保存状態、プロジェクト行・作成dialogの確定、フォーカス復帰の7条件を、20/25 ms周期の再読取から既存のDOM状態通知待機へ移した。期限と最終状態判定を維持し、フォーカス移動は `focusin` も購読する。待機移行後の実時間短縮量は未測定。最新棚卸しは直接267・間接411・未分類および動的証拠不足678、指紋 `1aab529ed44dde491b8dd2b3c8110bb18f502aee9eb77b185a83e7a696bb6195`。固定待機検査の違反0件。GUI契約133件成功、Windows通常4,136成功・7スキップ（`81ec900e-06e2-40d0-9d0b-0de9cfbca0c3`）、GUI 1,393成功・非表示Electron全検査成功（92,055 ms、`369383f4-3222-47e8-a4bf-356123fb5d10`）、リンク検査7件成功（`42589bf4-ddaf-4181-8c9f-2aa12d4ea8b89`）。通常権限での非表示起動は環境コード2147483651で失敗したため、許可済み昇格検証の成功と区別して記録する。標準Windows x64配布を更新し、`app.asar`内の `src/electron/main.js` と `src/electron/gui-smoke-state-wait.js` がソースとSHA-256一致することを確認。Electron 45.6.1は既存node_modulesランタイムから一時ZIPを作成し、外部取得なしで使用した。一時ZIPは所有マーカー照合後に清掃済み。残る直接候補と間接候補の個別経路、動的証拠、標準配布の起動スモークは未確認。

### 2026年12月24日 依存選択の設定検索変異

DEV-196の設定検索で英語の最大Web検索結果数の検索先を誤った設定へ変える変異を比較した。全件と選択実行は各3回、いずれも同じ1件の失敗を検出した。全件10,852〜12,006 ms、選択5,478〜5,630 ms。全件のシステム負荷率は0.85を超え、時間差を高速化効果とは認定しない。広範な順位反転では失敗名の要約が欠け照合不能だったため、完全な失敗証拠を取得できる限定変異を採用した。

同日最終検証はWindows x64 / Node v22.15.0で通常4,173成功・7スキップ（記録43230e6e-bcb2-4296-8d0e-ecf6187bfc72）、リンク専用7成功（記録beec1c87-7b4a-41d5-b0fa-8669aff20dc9）。依存選択の重要変異全範囲の照合は継続する。

### 2026年12月24日 プロジェクト操作待機と配布GUI検証

DEV-136・197のプロジェクト名変更、再生成、削除、アーカイブ、知識メモ、クイック依頼の待機を共通のDOM通知・低頻度再読取へ移した。成立値、8秒の期限、失敗診断を維持した。非表示GUIは1,407件、実表示は422項目成功。待機時間の短縮率は外部負荷を統制していないため未認定。

配布GUIの改名でEPERMが再現した。Windows名前空間形式と通常形式の再試行を検証する回帰を追加した。隔離領域と起動方式の比較では、所有マーカー付きシステム一時領域で成功したため、Windows配布GUIの合成データを同領域へ配置する。OS側の詳細原因は未確定。標準Windows x64配布ビルドと独立配布スモークは成功した。

DEV-203の配布スモークは全操作証拠の検査を維持し、成功時の詳細配列を件数に集約する。最終出力の結果JSONは3,466文字、配布GUI422項目成功。Windows通常4,177成功・7スキップ（a774473b-c84f-46b4-8a69-9d795a7d369e）、リンク7成功（4fd13c35-ba70-486c-b3f5-73959616a991）。GUI全件は修正後に成功（fde307ee-2fe4-4446-9f14-01bbae4a6702）。

### 2026年12月24日 会話操作待機と検査の照合

DEV-136・197で会話切替、メディア、プリセット操作の7つの真偽待機をDOM通知と100 msの補助再読取へ移した。従来の5秒・6秒の期限と未達時のfalseを保持する。通知成立・期限・例外時の購読解除を検査した。最新棚卸しは直接244、間接415、未判定・動的証拠不足659、指紋a08617d0a1a719980e6c6eeeef3a4700fee26bbaf69eaf7a70a524e1444fc087。実測短縮率は未認定。

DEV-177の安全境界候補9箇所を入力と検出対象で照合し、観測根拠、GUI接続、表示寸法、グラフ破損時の復帰、期限計算、マイク権限の構造検査として保持した。判定済み84、残り単一行1,587・複数行649、古い指紋0。表記一致群の未判定0。その他の個別判定は継続する。

Windows x64で通常4,178成功・7スキップ（da3c3108-fd9c-4bf8-9590-4e88ab246f38）、リンク7成功（059fd3de-d5a0-4680-b915-ac8cfa9398e6）、GUI1,409成功・非表示（52929ca7-ae47-4df6-9d02-2f41c3cfa7dd）、実表示422項目、標準配布ビルド・配布GUI422項目成功。

DEV-136のSessionロック失効待ちは、実際の更新時刻が変化せず失効時間を超えたことと単調時計の待機時間を記録する。専用スモークで意図したSIGKILLを異常終了として拒否する問題を修正し、指定した子のSIGKILLだけを許容する回帰検査を追加した。Windows実測は予定2,848 ms、実際2,863 ms、観測したロック年齢2,266 ms（失効2,000 ms）。回復と清掃は成功した。待機棚卸しは直接244・間接415、指紋 `fa1e054542b0f1ec753554f4b88bfe2902e17122b74488b5b28b235a859ede11`。残る経路の動的証拠は未取得。DEV-203関連のWindows通常4,179成功・7スキップ（5809efee-50fb-47e6-8e8e-0185de26fe06）、リンク7成功（a7fd57a6-6470-4647-8d09-f16344bfe66e）、GUI1,409成功・非表示成功（ca228a64-4e28-417f-82b8-25c5aabc03c9）。

### Windows UI Automationの操作到達性

DEV-107では実UI Automationの名前・種類に加えて、表示、有効、キーボード到達性と操作パターンを確認する。初回はボタンをInvokeのみに限定して失敗したため、Toggle・ExpandCollapseも照合する。メイン画面の設定ボタン・依頼欄と設定画面の検索欄はすべて条件を満たした。Windows通常4,179成功・7スキップ（3f8a878a-c9c7-4ae5-86e6-4a4505ec160c）、リンク7成功（f0c172d3-e491-42f5-89c2-1fe3e91ec014）、GUI1,409成功・非表示成功（b138f915-30d2-4b24-95b6-48c3aa7326bc）。実スクリーンリーダーの読み上げ・操作とOS強制色は未確認のためDEV-107・108は保留を維持する。

設定検索欄をUI AutomationのValuePatternで変更し、空欄への復元まで検証した。設定ボタンのExpandCollapseは状態取得後の操作がChromiumで成立せず、操作成功とは判定しなかった。検索値変更に伴う動的な結果要素は既存の操作監査後に生成し、監査対象の混入を防ぐ。検証前に設定ボタンを表示位置へ戻す。Windows通常4,180成功・7スキップ（f1238b3e-97e7-4e04-bdad-4471bfe8398d）、リンク7成功（795b4a69-cc92-43eb-aa30-f9543ea63f87）、GUI1,410成功・非表示成功（1554455d-229e-4285-8ac4-8a2399b53b1b）。表示版・配布版各422項目成功。標準Windows x64配布ビルド成功。実スクリーンリーダーとOS強制色は引き続き未確認。

UIAの検索値変更が実際の入力イベント、検索結果表示、クリア後の状態復元を引き起こすことを検証した。Windows通常4,180成功・7スキップ（8850594b-f671-4d9e-bc5a-8c8b7d9de43c）、リンク7成功（4cff7191-a7e7-4877-a0bf-8fd5e2e0c02b）、GUI1,410成功・非表示成功（a3bfa125-b88b-49d0-ae95-36e70747b7c7）。表示版・配布版各422項目と標準Windows x64配布ビルドが成功。実スクリーンリーダーとOS強制色は未確認。

DEV-203の責務表を選択・計画・起動・集計・証跡整理に分離し、Electron Node実行器を追加した。版確認・バッチ・証跡整理の終了未確認で125を伝播し、所有領域を保持する。合成失敗注入で3経路を検査した。Node 24の既定レポーターが変異検出のTAP解析と不一致だったためTAPを明示した。GUI全件で長い入れ子パスのrenameがEPERMとなり、Windowsでは短い所有一時領域を使うよう修正した。短縮後のGUIは成功したがEPERMの原因をパス長だけに確定はできない。Windows通常4,181成功・7スキップ（91d536d1-3b37-4075-aded-765b09a739e7）、リンク7成功（de39ab57-2b13-4dce-bd01-d8b5c0c03d3d）、GUI1,410成功・非表示成功（691680d2-1593-44fe-8def-9590df58c8ed）、Electron Node4,181成功・7スキップ。全実行器の分割前後の同条件時間比較は未確認。

DEV-201の会話・索引の重要経路で `snapshot-before-cancel`、`snapshot-after-cancel`、`conversation-read-route`、`conversation-write-route`、`index-write-cancel` を `--compare-stages` で各1回逐次比較した。全件・選択とも各3,325件で同じ失敗証拠を検出し、5件の照合が一致した。共有変更のため選択は全件へ復帰しており、短縮効果や全GUI経路の同等性は未認定。

DEV-177では英語GUI契約84箇所を、翻訳参照、実操作結果、拒否・復元、アクセシブル名、再読込後の操作台帳など18群に分け、構造保持の理由を記録した。実行器契約の再確認で古い指紋1ファイルを更新した。判定済み168、残り単一行1,550・複数行603、古い指紋0。表記一致群の未判定は0。その他の個別判定は未完了。

DEV-177ではセッション操作契約75箇所を照合し、既存2箇所を除く73箇所を19群で保持した。削除契約も警告・取消・信頼経路・フォーカス復帰・一時通知監視の検出対象を照合し、25箇所を6群で保持した。残る個別判定は未完了。

2026年12月24日最終確認ではWindows x64、Node v22.15.0で通常4,181成功・7スキップ（0fefe7f2-a836-48e1-9db6-891e97b445e3）、リンク7成功（c99f9cb4-0774-4a70-be9c-027a01a098cb）、GUI1,410成功・非表示実操作成功（d13863c3-eb9a-4cc3-9b7f-3aa5b4f8ada3）。UI Automationの検索入力・検索結果・解除も成功。実スクリーンリーダーとOS強制色の対話確認は未実施。

DEV-203では5実行器をGit HEADの実行器と現行依存を固定して逐次比較した。通常・Electron Node・GUI全件とNode CLIスモーク・隔離コンソールはいずれも両版成功。時間・指紋・測定範囲は docs/TEST_BOUNDARY_COVERAGE.md を参照。単回測定で外部負荷未統制のため速度改善は未認定。

2026年12月24日、DEV-196・201の変異比較でElectron Node実行器の固定ローダー監査指紋が古く、全差分が全件へ復帰する回帰を検出した。固定electron参照とGit引数を再監査して指紋を更新し、変更時に再監査へ戻る検査を追加した。GUIケース選択側の依存指紋も更新した。設定検索のspecificity・未読・日付変異は全件と選択で失敗が一致し、選択は770・962・962件、全件は各3,325件だった。単回の外部負荷は未統制のため速度改善率は認定しない。Windows通常4,181成功・7スキップ（af60acb7-5019-4c3a-b463-c423c0e0f67b）、リンク7成功（dae62622-5ade-4225-bb4c-706dd2dde1b8）、GUI1,410成功・非表示成功（a0309d42-a379-4fb9-9fb8-12e819bfc69e）。初回の通常検証は依存指紋の古さで失敗し、更新後に成功した。

DEV-196・201の監査指紋修正後、GUIサムネイル3変異、確認質問2変異、UI契約2変異を全件・差分で逐次比較した。失敗は全7件一致し、差分は772・775・538テストを選択した。証跡所有・参照・リンク・評価成功根拠の4変異も一致し、差分は89・42テストを選択した。コマンド許可3変異と再試行取消・遅延応答の2変異は全件復帰し、各失敗が一致した。各1回の測定で外部負荷の影響があるため、速度改善率は未認定。

2026年12月24日、DEV-136・197でMCP OAuth解除のstatusとフォーカス待機をDOM変更・focusin通知へ移行した。期限8秒・2秒と最終状態判定は維持。待機候補は直接242・間接415、動的証拠不足657、指紋62827f916dd783f99f7e9d7af7344866fca742d5e5238af56ca80e5b9af06de1。全経路の動的証拠は未取得。Windows通常4,182成功・7スキップ（9844041d-af3a-4f13-80d8-3c827e7b01a7）、リンク7成功（0c17c680-ee17-486a-967c-80cedb086659）、GUI1,410成功・非表示成功（e4eec2b6-2f67-4e73-b8ea-b483eaa5f732）。
表示スモークのProject名称変更でEPERMと子孫パス285文字を観測したため、Windows表示スモークも所有付き短縮一時領域へ移した。再実行は422項目成功。EPERMの原因をパス長だけには確定できない。Windows x64配布ビルド成功。配布スモークは設定検索・モデル保存・フォーカスで一度失敗し、次回は検査名のない例外、標準配布物直接実行と再度の配布スモークは422項目成功。失敗分類で通常のstartupログを原因と誤認しないよう修正した。間欠失敗の原因は未確定。

DEV-136・197ではモデル設定保存、個人プリセットの各保存・削除・フォーカス、取込操作の固定間隔pollをDOM・focusin通知待機へ移した。各期限5秒・2秒・8秒と状態判定を維持。表示・非表示・機能別の呼出しに同じ待機関数を渡す。待機候補は直接238・間接415、動的証拠不足653、指紋f94bc6db44cd6822dca02e580d373a361f338433b57c790d7488a27f567cb671。Windows通常4,182成功・7スキップ（1739b4ff-4d82-4db8-a652-01021ab82ec8）、リンク7成功（88402c91-f4c5-4352-bffb-3ee2f4425142）、GUI1,411成功・非表示成功（9a9bdff1-ef29-4884-b9b5-829b502bb20a）、表示版・配布版各422項目とWindows x64配布ビルド成功。前回の間欠失敗の原因が解消したとは未認定。

DEV-136・197の設定検索では、局所検索と解除後の復元をDOM通知待機へ移し、高倍率の位置安定は描画フレームを観測する。フレーム停止時の25 msは再読取の代替期限とし、従来の5秒期限と3回の安定観測を維持した。待機候補は直接234・間接415、動的証拠不足649、指紋464e2d70b5f14fa9cbbe22bc2d49ce8fd95df71808ecb631e00b94a6037172d2。Windows通常4,182成功・7スキップ（9ce11876-3654-4c25-bec4-d6f1922a5a97）、リンク7成功（87bf2395-9573-4532-be65-893424d1af30）、GUI1,411成功・非表示成功（d6bbbb78-b9f0-44e6-8a42-a0e233616297）。表示・配布版422項目とWindows x64配布ビルド成功。

DEV-136の明示診断にNodeタイマーの候補位置別集計を追加した。node scripts/trace-test-waits.js --file tests-node/platform/koboldcpp-process-port.test.js は成功し、1プロセス・1実行文脈、観測12位置、未観測637位置、破棄0。候補指紋464e2d70b5f14fa9cbbe22bc2d49ce8fd95df71808ecb631e00b94a6037172d2。呼出し位置間の時間は重複し、タイマー存続時間は待機時間を直接表さない。GUIレンダラーと未実行経路は未観測であり、全候補の分類は未完了。

待機診断の追加後、テスト分類、ファイルシステム境界の検証先、再監査指紋とその依存指紋を更新した。Windows通常4,186成功・7スキップ（cc4917ad-9e23-471e-8e05-6e885af597a3）、リンク7成功（2b40de66-f24b-491e-8ebe-64e745e50631）。診断は明示実行に限定し、GUI製品ソースは変更していない。

DEV-177ではProject操作ダイアログ53箇所と高倍率スモーク42箇所を追加照合した。再試行条件、保存参照、共有層、閉じた表示、操作証跡、実測対象と復元を分類台帳へ記録した。残りの個別判定は監査コマンドで集計する。
DEV-107はユーザーがOS設定の変更を許可しないと回答したため、Windows全体の強制色とナレーターの有効化は実施しない。既存のウィンドウ内強制色とUI Automationの証拠を維持し、実支援技術・OS強制色は未確認として保留する。DEV-108もこの条件が未達の間は完了にしない。

DEV-177では設定検索の追加42箇所も分類した。安全なテキスト描画、固定欄の寸法、高倍率の状態待機、実コントロールの配置・フォーカス、詳細グループの網羅と復元を照合した。監査時点で判定済み403、残り単一行1,419・複数行512、古い指紋0。同一表記群の未判定0は全個別判定の完了を意味しない。

DEV-177ではProject行、GUI操作補助、GUI証跡契約の310箇所を追加分類した。所有対象の限定、操作結果の伝播、描画・復元・診断経路を照合した。監査の判定済み713、残り単一行1,218・複数行403、古い指紋0。関連190検査が成功した。

DEV-177ではGUI証跡、設定ナビ、操作行、配置、入力、翻訳、取込、復帰点などの追加782箇所を照合した。入力・表示状態・失敗条件と検査の接続を台帳に記録した。判定済み1,185、残り単一行895・複数行254、古い指紋0。Windows通常4,186成功・7スキップ（ff1fb973-0203-407a-9a1e-812d7f742cec）、リンク7成功（b6dfe6e2-821f-4f45-b0ac-c78199b72f77）。
