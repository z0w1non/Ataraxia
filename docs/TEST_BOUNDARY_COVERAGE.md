# 重要な検証境界の対応

DEV-200 の検証段階を選ぶための対応表である。各ファイルの検査は実行結果と別に扱う。全体の実施状態は `DEVELOPMENT_PLAN.md` で管理する。

| 境界 | 単体・Application の検査 | 操作・実行環境の検査 | 確認する失敗と副作用 |
|---|---|---|---|
| パスとプロジェクト | `tests-node/projects/project-store.test.js` | `tests-node/application/application-path-boundary.test.js` | 不正名、解決先の逸脱、排他拒否で保存しない。実際のリンクはリンク専用suiteで確認する。 |
| コマンド許可 | `tests-node/domain/command-policy.test.js`、`tests-node/application/command-policy-application.test.js` | `tests-node/application/cli-commands.test.js` | 不正・古い承認と許可規則の不正を拒否する。保存失敗時に有効な規則を変えない。実プロセスの検証は専用実行とする。 |
| 会話実行と継続 | `tests-node/application/conversation-workflow-application.test.js` | `tests-node/electron/conversation-export-cancel-gui-smoke-contract.test.js` | 継続条件を満たさない場合は会話を追加しない。必須スナップショット取得失敗時は実行しない。GUIの保存取消は対象内容を保持する。 |
| セッション実行 | `tests-node/application/session-workflow-application.test.js`、`tests-node/projects/session-store.test.js` | `tests-node/electron/session-action-operation-smoke-contract.test.js` | 完了済みロールを再実行せず、競合する変更を拒否する。画面の接続検査と実GUIの結果は区別する。 |
| 保存中の取消 | `tests-node/electron/prompt-component-save-cancellation.test.js`、`tests-node/electron/catalog-save-cancellation.test.js` | `npm run test:ui` | 保存中の二重操作と取消を防ぎ、失敗後に再操作できる。描画と入力の確認はGUI検証で行う。 |
| CLIの入力 | `tests-node/application/cli-commands.test.js` | `tests-node/platform/node-cli-workflow-loopback-smoke-contract.test.js` | 不正なコマンド、引数不足、重複指定、プロジェクト未設定で副作用を起こさない。実通信は専用スモークの許可条件に従う。 |
| 外部応答と通信 | `tests-node/platform/openapi-http-port.test.js`、`tests-node/platform/mcp-http-fetch-port.test.js` | `tests-node/platform/koboldcpp-process-port.test.js` | 不正入力と中止済み要求は送信前に拒否する。起動待ちの取消は進行中の要求を中止する。実プロセスの確認は専用実行とする。 |
| 取得の取消と清掃 | `tests-node/platform/koboldcpp-release-http-port.test.js`、`tests-node/application/text-model-acquisition.test.js` | 実通信を伴う取得は専用スモークの対象 | 不正応答と取消時の保持・清掃を確認する。対象外の移行検証は現行の対応テストを特定してから登録する。 |

表のGUI・通信関連ファイルには接続契約の検査が含まれる。実描画、IPC、実通信、配布環境の成功は対応する専用検証の証拠で確認する。未対応の境界は検査名だけで充足と判断せず、計画に残す。

## DEV-201のGUI責務と検証先

| 対象経路 | 判断・データ | 操作・描画 |
|---|---|---|
| セッション検索 | `tests-node/electron/session-search-input.test.js`、`session-search-results-state.test.js` | `session-search-query-gui-smoke-contract.test.js` は接続契約を確認し、Electronスモークで実入力、結果、ツールチップ配置を確認する。 |
| 設定検索 | `tests-node/electron/settings-search.test.js` | Electronスモークで検索入力、移動先の可視性、スクロール復元、日英の配置を確認する。 |
| セッションホバー | `tests-node/electron/session-hover-preview.test.js`、`gui-hover-state-wait.test.js` | `session-hover-preview-gui-smoke-contract.test.js` は接続を確認する。実際のメニューと子メニューの配置は表示スモークを維持する。 |
| 保存と取消 | `tests-node/electron/prompt-component-save-cancellation.test.js`、`catalog-save-cancellation.test.js` | 保存中の操作と復元をGUI検証に残す。共有ダイアログと確認応答の変異比較は開発計画の記録を参照する。 |

同じ入力の判断を複数環境で再実装しない。接続契約の成功だけでは実描画や配布環境の成功を示さない。非表示・表示・配布の実行結果は計画の証拠で確認する。

## 個別の検査先

次の表は代表的な失敗経路と実行可能な検査名の対応を示す。GUI・CLIのコマンド許可規則は共通のDomain検査に接続し、各入口の実行確認は別に行う。

| 境界と条件 | 検査ファイル | 検査名 |
|---|---|---|
| 正常な会話実行 | `tests-node/application/conversation-workflow-application.test.js` | `records a request, executes the workflow, and persists the Reporter answer in order` |
| パス逸脱の拒否 | `tests-node/projects/project-store.test.js` | `rejects an adapter-resolved path outside the root before filesystem effects` |
| コマンド拒否と副作用 | `tests-node/domain/command-policy.test.js` | `rejects invalid or stale approvals without saving a candidate task` |
| GUI・CLI共通の許可規則 | `tests-node/domain/command-policy.test.js` | `validates allowlist structure and rejects duplicate IDs, unanchored patterns, and invalid timeouts` |
| 不正応答の拒否 | `tests-node/platform/koboldcpp-release-http-port.test.js` | `rejects redirect, non-success, wrong MIME, malformed manifest, and oversized release response` |
| 保存失敗時の規則保持 | `tests-node/application/command-policy-application.test.js` | `keeps the active policy unchanged when atomic persistence fails` |
| 保存失敗時の排他解放 | `tests-node/projects/project-store.test.js` | `Project設定の排他拒否では保存せず、保存失敗後も解放する` |
| 取消後の要求中止 | `tests-node/platform/koboldcpp-release-http-port.test.js` | `aborts a pending release request when the caller cancels runtime acquisition` |
| 取消後の回答確定防止 | `tests-node/application/conversation-workflow-application.test.js` | `実行先が停止後に回答を返しても会話へ確定しない` |
| 取消後の復帰点関連付け防止 | `tests-node/application/conversation-workflow-application.test.js` | `回答確定後の停止は遅延した復帰点を関連付けず確定済み回答を保持する` |
| CLI入力拒否 | `tests-node/application/cli-commands.test.js` | `Node CLI rejects unsupported command, missing option value, and duplicate options` |

## 性能レポート

`npm run test:performance:report` は保存済み記録を条件別に集計し、時間分布に加えて成功・失敗・スキップ件数、失敗率、期限超過、資源値と欠測数を表示する。失敗率の分母は実行結果の成功と失敗の合計とし、スキップは別に示す。件数が不整合な記録は失敗率へ加算しない。
CPU時間と終了時RSSは親プロセスの値であり、子プロセスのピークメモリは示さない。システム負荷は測定自身を含む参考値として扱う。条件や標本数が不足する場合は回帰判定を保留する。

## 待機診断の実行

`node scripts/trace-test-waits.js --file tests-node/platform/koboldcpp-process-port.test.js` は指定した通常テストを逐次実行し、静的候補位置で作成された Node タイマーを JSON で報告する。通常のテスト実行では計測を有効にしない。スタック本文は保存せず、候補集合に一致する相対位置だけを集計する。

発火・取消・終了時未完了と初回発火までの時間を区別する。複数の候補位置が同じ呼出しに含まれる場合は時間が重複する。タイマーの存続時間はテストの待ち時間を直接表さない。GUI レンダラーや実行されなかった経路は未観測として扱い、計測による実行時間の変化を性能改善の証拠には使わない。候補集合の指紋、観測数、欠測と破棄数を確認してから移行可否を判断する。

診断結果は `node scripts/trace-test-waits.js --file tests-node/platform/koboldcpp-process-port.test.js | node scripts/trace-test-waits.js --summary-stdin` で集計できる。複数記録は JSON 配列で渡す。同一テストの重複、失敗、破棄、候補位置や候補ファイル・計測器・実行テストの指紋の不一致は拒否する。依存先全体の同一性は保証しない。観測位置の集合を数え、時間を位置間で合算しない。

集計の `review` は静的判定と実測の両方がある位置を数える。観測だけで移行可能とは判定せず、GUIレンダラーの未観測も残す。

`node scripts/audit-test-waits.js --review-gui` は GUI スモークの `waitForState` 呼出しを用途・条件・期限・移行判断と照合する。台帳のファイル指紋が変わった場合と候補が増えた場合は再判定が必要になる。描画専用の同名関数と共通の状態通知待機は呼出し先を確認して区別する。静的判定だけでは実行時の観測を代替しない。

`node scripts/audit-test-waits.js --review-process` はプロセス準備・終了の呼出しを照合する。製品APIの期限、注入時計による検査、実プロセスの終了確認を区別する。台帳の移行判断は検査の削除許可を意味しない。

`node scripts/audit-test-waits.js --review-status` は台帳の指紋を照合し、静的判定済み件数と未判定の直接・間接候補を集計する。`--details` で残る候補を取得できる。同一行に複数の間接候補がある場合は位置だけで判定できない。実測記録はこのコマンドへ入力していないため、動的証拠不足は全件として報告する。実測の観測位置は診断の集計コマンドで別途確認する。

## 文字列検査の分類

DEV-177 の照合では、同じ式でも入力状態や実行対象が異なる場合は保持する。自動棚卸しの候補数は重複の確定数を表さない。

2026年12月24日の表記一致候補は同一ファイル20群、異なるファイル間8群、複数行2群を照合した。
判定台帳は対象ファイルの指紋が一致する間だけ有効とし、候補群の全行が判定済みかを集計する。
2026年12月24日の再照合で単一行1,676箇所、複数行658箇所を判定した。最新の台帳は `tests-node/test-infrastructure/assertion-review-decisions.json` に置く。古い指紋と未判定は各0件だった。対象ファイルまたは検出規則の変更時は再照合する。表記一致だけで削除を判断しない。

| 対象 | 分類 | 判断 |
|---|---|---|
| Session復帰点の共有呼出し | 構造 | `session-snapshot-management-gui-smoke-contract.test.js` が表示・非表示の接続を検査する。会話側の同じ接続検査を除き、保存・取消結果の検査は保持する。 |
| モデルプリセットとKoboldCpp起動 | 構造 | `model-parameter-editor-state.test.js` と `koboldcpp-failure-message-platform-neutral.test.js` に各入口の接続検査を残し、総合スモーク契約の同じ検査を除く。 |
| Project見出し | 構造 | `ui-hierarchy-contract.test.js` に見出しと読み上げ名の検査を残す。削除メニューの位置検査は `sidebar-settings-presentation.test.js` に保持する。 |
| 設定drawer | 構造 | `settings-navigation-redesign.test.js` に共有接続を残し、`settings-search.test.js` は実表示領域の条件を検査する。 |
| パス・コマンドのプラットフォーム依存 | 安全性 | 同じ禁止文字列でも対象モジュールごとに依存方向が異なるため保持する。 |
| 会話本文の横幅と折返し | 振る舞い | 同じ失敗文言でも横溢れと行数の異なる状態を作るため保持する。 |
| 設定タブの表示 | 振る舞い | 生成欄の欠落、モデル接続欄の欠落と生成画面への漏出を状態検査で検出する。重複する関数文字列の検査を除いた。 |
| 設定検索の起動接続 | 構造 | 総合GUI証跡検査に実行入口の照合を残し、検索とセッション操作側の重複照合を除いた。 |
| 復帰点操作 | 構造 | 専用検査で作成・取消・復元・削除の結果と表示・非表示の接続を照合する。セッション操作側の同じ照合を除いた。 |
| セッション操作アイコン | 構造 | セッション配置検査にアイコン・説明・文字非表示の照合を残した。画面改善検査の同じ照合を除いた。 |
| 同じ失敗文言 | 振る舞い | 画面横溢れと行数、遅延応答と生成前取消、分岐元の保持と失敗後の清掃は異なる入力と副作用を検査するため保持する。 |
| 共有ホバーと操作接続 | 安全性 | 要素の存在とイベント接続、コメント・文字列・同名変数による誤接続は異なる誤判定を検査するため保持する。 |
| JSON修復のComposition root | 構造 | Application側の契約検査に生成・注入を残す。文書とレコードの各検査は検証器内部への引継ぎを確認し、同じimport照合を除いた。 |
| 拡張入力欄の高さ | 構造 | 操作結果への高さ判定の接続を検査する式が同じ識別子の存在も確認するため、単独の存在検査を除いた。CSSの境界値と実際の伸縮・取消は保持する。 |

## スモークの副作用台帳

公開コマンドの主な実行境界を示す。合成ファイルは所有領域に限定し、終了後に所有確認して清掃する。loopbackは待受けと接続を `127.0.0.1` に限定する。外部サービスへの接続は許可しない。拒否先を示す試験用URLは接続許可を意味しない。子プロセスは各検証が作成したものに限定する。

| コマンド | 主な副作用 | 実行条件 |
|---|---|---|
| `smoke:electron-safe-storage` | 合成ファイル・子プロセス・Electron・OS資格情報 | OS暗号化機能と合成資格情報を使用する。 |
| `smoke:command` | 合成ファイル・子プロセス | 許可された合成コマンドと子プロセスの終了を確認する。 |
| `smoke:node-cli` | 合成ファイル・子プロセス | 専用プロジェクトとCLIを使用する。 |
| `smoke:session-lock` | 合成ファイル・子プロセス | 専用ロックと所有プロセスを使用する。 |
| `smoke:node-cli-workflow-loopback` | 合成ファイル・子プロセス・loopback | 合成応答の待受けだけを許可する。 |
| `smoke:executor-process` | 合成ファイル・子プロセス | 検証が起動した合成プロセスだけを対象にする。 |
| `smoke:workspace-embedding-loopback` | 合成ファイル・loopback | 合成埋め込み応答に限定する。 |
| `smoke:mcp-stdio` | 合成ファイル・子プロセス | 合成MCPプロセスと標準入出力を使用する。 |
| `smoke:mcp-http-loopback` | 合成ファイル・loopback | 合成MCP待受けに限定する。 |
| `smoke:mcp-oauth-loopback` | 合成ファイル・loopback | OAuthコールバックを合成待受けに限定する。 |
| `smoke:web-research-loopback` | 合成ファイル・loopback | 合成検索応答と外部宛先の拒否を確認する。 |
| `smoke:audio-transcription-loopback` | 合成ファイル・loopback | 合成音声と応答を使用し、外部への転送を拒否する。 |
| `smoke:prompt-autocomplete-loopback` | 合成ファイル・loopback | 合成補完応答を使用する。 |
| `smoke:electron-runtime` | 合成ファイル・子プロセス・Electron | 専用領域でElectronを起動する。 |
| `smoke:electron` | 合成ファイル・子プロセス・Electron・実表示 | 対話デスクトップの許可条件を確認する。 |
| `smoke:electron:hidden` | 合成ファイル・子プロセス・Electron | 非表示の専用領域で検証する。 |
| `smoke:packaged-electron` | 合成ファイル・子プロセス・Electron・実表示 | 所有確認付き一時配布物を使用する。 |
| `smoke:koboldcpp-completion-loopback` | 合成ファイル・loopback | 合成補完サーバーを使用する。 |
| `smoke:model-comparison-loopback` | 合成ファイル・loopback | 合成モデル応答を使用する。 |
| `smoke:koboldcpp-process` | 合成ファイル・子プロセス・loopback | 合成プロセスを起動し、所有プロセスだけを終了する。 |

## 実行器の副作用と隔離

以下はコマンドの起動境界の分類である。通常テスト内の依存先や動的呼び出しまで無副作用と保証するものではない。実通信、実プロセス、実表示は専用実行の対象とし、許可条件を実行前に確認する。

機械処理用の正本は [実行境界契約](../tests-node/contracts/test-execution-boundaries.json) に置く。表は `node scripts/render-test-execution-boundaries.js --write` で更新し、`--check` で一致を確認する。

| コマンド | 副作用の境界 | 実行条件と清掃 |
|---|---|---|
| `test:all` | 子プロセス、合成ファイル | 通常権限。隔離したホームとアプリデータを使用し、所有マーカーを確認して終了時に清掃する。 |
| `test:all:links` | 実リンク、合成ファイル | 所有領域内だけにリンクを作る。専用実行で必要な権限を確保し、リンク先を保持して清掃する。 |
| `test:ui`、`test:ui:changed` | 子プロセス、非表示Electron、合成データ | 共有の隔離領域を使う。影響不明時は全GUIを実行し、終了時に所有領域を清掃する。 |
| `smoke:electron`、`smoke:electron:hidden`、`smoke:packaged-electron` | Electron、表示または非表示、配布物 | 表示操作は対話環境の許可を確認する。専用の合成データと一時配布物を清掃する。 |
| `smoke:electron-runtime`、`smoke:electron-safe-storage` | Electron、OSの保存機能 | 実行環境固有の起動・保存境界を確認する。合成資格情報だけを使用し、所有領域を清掃する。 |
| `smoke:command`、`smoke:node-cli`、`smoke:session-lock`、`smoke:executor-process`、`smoke:mcp-stdio` | 子プロセス、合成ファイル、排他 | 許可された合成プロセスだけを起動する。異常終了時も所有範囲とプロセス終了を確認して清掃する。 |
| `smoke:node-cli-workflow-loopback`、`smoke:workspace-embedding-loopback`、`smoke:mcp-http-loopback`、`smoke:mcp-oauth-loopback` | loopback通信、子プロセス | 待受先・接続先を確認し、許可されたloopbackだけを使用する。リスナーを閉じて所有領域を清掃する。 |
| `smoke:web-research-loopback`、`smoke:audio-transcription-loopback`、`smoke:prompt-autocomplete-loopback`、`smoke:model-comparison-loopback`、`smoke:koboldcpp-completion-loopback` | 合成HTTP応答、loopback通信 | 接続先と待受先を検査する。外部サービスへの接続は許可に含めず、終了時にリスナーを閉じる。 |
| `smoke:koboldcpp-process`、`integration:koboldcpp-local-model`、`integration:koboldcpp-workflow-e2e` | プロセス、loopback、実モデルを使う経路 | 合成実行と実モデル実行を区別する。実モデル・外部資源の許可と対象を確認し、所有プロセス・領域だけを清掃する。 |
| `integration:native-picker`、`integration:native-confirmation` | ネイティブUI、子プロセス | 対話操作の許可を確認する。隔離環境を子へ渡し、終了時に所有領域を清掃する。 |
| `integration:windows-hidden-console`、`integration:posix-background-terminal` | OSの端末・子プロセス | 対応OSで専用実行する。生成したプロセスの終了と所有領域の清掃を確認する。 |
| `integration:backend-lifecycle-process` | 合成子プロセス、IPC | 固定の合成プロセスだけを起動し、準備と停止の期限および所有プロセスの終了を確認する。通信は行わない。 |
| `integration:whisper-local` | OS音声合成、ローカル音声認識、プロセス | 合成音声を使い、実行対象と接続先を確認する。外部送信は別途許可を要する。 |
| `integration:local-web` | Windows Edge・Electron、IPv4ループバック、合成ファイル | 所有マーカー付き領域だけを使用し、127.0.0.1限定の待受と認証拒否を確認する。ブラウザを順に実行し、終了確認後に所有領域を清掃する。 |
| `integration:lan-web-loopback` | Windows PowerShellのメモリ内証明書、IPv4ループバックHTTPS | 127.0.0.1のみで要求処理を実測する。証明書ストアとLAN設定は変更せず、所有listenerを終了する。 |

隔離領域の共通処理は `tests-node/test-infrastructure/test-user-data-environment.js`、実行入口は `tests-node/run-test-and-prune.js`、`tests-node/run-ui-tests.js`、`tests-node/run-smoke-and-prune.js`、`tests-node/run-isolated-integration.js` にある。所有マーカー不一致やリンクがある場合は削除を拒否する。失敗時の清掃失敗も終了コードへ反映する。コマンド分類の照合は実通信や実表示の成功を証明しない。

## 実行器の責務照合

DEV-203では選択・計画・起動・集計・証跡整理を分けて照合する。以下は担当箇所と検査先であり、実際の停止不能を再現した証拠ではない。

| 実行器 | 選択 | 計画 | 起動 | 集計 | 証跡整理 |
|---|---|---|---|---|---|
| `run-test-and-prune.js` | `node-test-suite-selection.js` の依存選択 | `node-test-execution-partitions.js` とバッチ分割 | `smoke-child-runner.js` | `tap-failure-summary.js` と `test-performance-observation.js` | `prune-evidence.js` と所有領域の清掃 |
| `run-ui-tests.js` | `gui-test-runner.js` の変更判定 | GUI suite・非表示スモークのコマンド構成 | `runGuiTestCommands` の逐次起動 | 段階通知と初回失敗 | `prune-evidence.js` と所有領域の清掃 |
| `run-electron-node-suite.js` | `electron-node-test-selection.js` の変更判定 | 40ファイル単位と全体期限 | `smoke-child-runner.js` | TAP集計と不正・欠測の拒否 | `runEvidencePrune` と所有領域の清掃。終了未確認は125で伝播 |
| `run-smoke-and-prune.js` | 許可スクリプト | スクリプト別の期限 | `smoke-child-runner.js` | 実行結果と段階時間 | `runEvidencePrune` と所有領域の清掃 |
| `run-isolated-integration.js` | 許可スクリプト | 固定引数と隔離環境 | `spawnSync` | 子の終了状態 | 所有領域の清掃。証跡削除は行わない |

選択・計画は `node-test-suite-selection.test.js`、`node-test-execution-partitions.test.js`、`gui-test-runner.test.js`、起動と清掃は `smoke-child-runner.test.js`、`owned-smoke-environment.test.js`、`node-user-data-path.test.js`、集計は `tap-failure-summary.test.js` と `test-performance-observation.test.js` で確認する。各ファイルは `tests-node/` 配下にある。証跡整理の終了未確認はコード125で伝播する。実子プロセスに停止失敗を注入し、125の伝播と子の終了確認を検査する。Git HEAD基準版との比較結果は末尾に記録する。

Electron Node実行器の版確認・バッチ・証跡整理に終了未確認を注入する検査は `platform/test-runner-failure-report-contract.test.js` にある。版確認・バッチで未確認なら証跡を保存せず、整理時の未確認でも所有領域を残す。いずれも125を返す。Node 24の既定レポーターで変異検出が失敗したため、評価用子プロセスのTAP出力を明示し、Electron Node全件で再検証した。

### 台帳参照の実行照合

Windowsで `node tests-node/run-test-and-prune.js --suite all --crosswalk-audit` と
`node tests-node/run-test-and-prune.js --suite all --partition links --crosswalk-audit` を別々に実行する。
リンク専用実行には専用の権限を使う。通常実行のスキップはリンク専用の参照とファイル・タイトルが一致する場合だけ許し、専用実行でも成功を確認する。
同じテストを複数の台帳項目が参照できるため、参照数はテスト件数と異なる。

2026年12月24日の実行では392項目の993参照のうち、通常980参照が成功し、残り13参照はリンク専用で成功した。
通常の証拠は `569e282e-a992-4383-a0a2-763e28020384`、リンク専用は `00c83f20-dc8b-4a6a-bf5a-7d641189e750`。
監査は通常の全件成功記録として再利用しない。通常全件の別実行は4,157成功・7スキップで、記録は `461e5ee3-b3fb-4a7d-a5c5-b0557732d3b6`。


### 実行器基準版との逐次比較

2026年12月24日、Windows x64でGit HEADの実行器をメモリ上で読み込み、依存モジュール・テスト・設定は現行に固定して現行実行器と各1回比較した。相対参照と元ファイルURLを保持し、作業ツリーの基準版への書き戻しは行っていない。外部負荷は統制しておらず、速度差の因果は未確定である。

| 実行器 | HEAD基準 | 現行 | 結果 |
|---|---:|---:|---|
| 通常全件 | 15,653 ms | 14,228 ms | 両方4,181成功、7スキップ |
| Electron Node全件 | 24,951 ms | 24,313 ms | 両方4,181成功、7スキップ |
| GUI全件 | 106,373 ms | 108,278 ms | 両方1,410成功、非表示GUI成功 |
| Node CLIスモーク | 1,932 ms | 2,006 ms | 両方成功 |
| 隔離実行のWindows非表示コンソール | 856 ms | 788 ms | 両方成功 |

通常全件のみ内部のスイート時間、その他は親からの経過時間を記載した。実行器のSHA-256は通常HEADが 52b8dec378ca196fbe89c2ee02646d48cb30eb8e1fc69c847f4188eca581bc8b、現行が 842efa0d3e9d04acf1b7480b773e82e79f397d92cc06e733df6813443ead6aad。GUIは de31fd44d349ff93af758d075cd2a529729a7fc0775cac1a54c80d8dc088d35f と abf92960ff8a4a7acf2453b18ceeac5b92b2538bc0a05898bdb07cf6949481fd。Electron Nodeは 142a4bb52bb5a06ac78ec0f270672112e95496eb9264c5059f61c05bb7bd4014 と cb678e523d206fb4f87e192403a5d0f8afe6c374390e2dbd163f9bf8b5295826。スモークは 83b15ae9472d167dae5befc1d2454df67b6f2ba3fc06f6c967a80c6ffee3b003 と d453735a9006a281c4ca831d9ee2a105e85f2007b7def9e49156dde0dbf76301。隔離実行は e179fab88a5206eba1cee483ecbe7d7f8cc8b0dfe6b996c6c2c6c5ebfe2ffbb2 と 1b0271a4b02fde45d54924bce38aa1a3276caad8bf2d3a4340edd48907dcbf6a。
