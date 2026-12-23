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
| 取得の取消と清掃 | `tests-node/platform/koboldcpp-release-http-port.test.js`、`tests-node/platform/legacy-project-scanner.test.js` | 実通信を伴う取得と移行は専用スモークの対象 | 不正応答を拒否し、取消時に所有する一時データを清掃する。移行開始前の取消では保存先を作らない。 |

表のGUI・通信関連ファイルには接続契約の検査が含まれる。実描画、IPC、実通信、配布環境の成功は対応する専用検証の証拠で確認する。未対応の境界は検査名だけで充足と判断せず、計画に残す。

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

## 文字列検査の分類

DEV-177 の照合では、同じ式でも入力状態や実行対象が異なる場合は保持する。自動棚卸しの候補数は重複の確定数を表さない。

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
| `smoke:legacy-project-migration` | 合成ファイル・子プロセス | 合成旧形式の領域だけを移行する。 |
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

| コマンド | 副作用の境界 | 実行条件と清掃 |
|---|---|---|
| `test:all` | 子プロセス、合成ファイル | 通常権限。隔離したホームとアプリデータを使用し、所有マーカーを確認して終了時に清掃する。 |
| `test:all:links` | 実リンク、合成ファイル | 所有領域内だけにリンクを作る。専用実行で必要な権限を確保し、リンク先を保持して清掃する。 |
| `test:ui`、`test:ui:changed` | 子プロセス、非表示Electron、合成データ | 共有の隔離領域を使う。影響不明時は全GUIを実行し、終了時に所有領域を清掃する。 |
| `smoke:electron`、`smoke:electron:hidden`、`smoke:packaged-electron` | Electron、表示または非表示、配布物 | 表示操作は対話環境の許可を確認する。専用の合成データと一時配布物を清掃する。 |
| `smoke:electron-runtime`、`smoke:electron-safe-storage` | Electron、OSの保存機能 | 実行環境固有の起動・保存境界を確認する。合成資格情報だけを使用し、所有領域を清掃する。 |
| `smoke:command`、`smoke:node-cli`、`smoke:session-lock`、`smoke:executor-process`、`smoke:mcp-stdio` | 子プロセス、合成ファイル、排他 | 許可された合成プロセスだけを起動する。異常終了時も所有範囲とプロセス終了を確認して清掃する。 |
| `smoke:legacy-project-migration` | 合成ファイルの移行・保存 | 合成移行元と専用保存先を使い、既存の利用者データを移行対象にしない。 |
| `smoke:node-cli-workflow-loopback`、`smoke:workspace-embedding-loopback`、`smoke:mcp-http-loopback`、`smoke:mcp-oauth-loopback` | loopback通信、子プロセス | 待受先・接続先を確認し、許可されたloopbackだけを使用する。リスナーを閉じて所有領域を清掃する。 |
| `smoke:web-research-loopback`、`smoke:audio-transcription-loopback`、`smoke:prompt-autocomplete-loopback`、`smoke:model-comparison-loopback`、`smoke:koboldcpp-completion-loopback` | 合成HTTP応答、loopback通信 | 接続先と待受先を検査する。外部サービスへの接続は許可に含めず、終了時にリスナーを閉じる。 |
| `smoke:koboldcpp-process`、`integration:koboldcpp-local-model`、`integration:koboldcpp-workflow-e2e` | プロセス、loopback、実モデルを使う経路 | 合成実行と実モデル実行を区別する。実モデル・外部資源の許可と対象を確認し、所有プロセス・領域だけを清掃する。 |
| `integration:native-picker`、`integration:native-confirmation` | ネイティブUI、子プロセス | 対話操作の許可を確認する。隔離環境を子へ渡し、終了時に所有領域を清掃する。 |
| `integration:windows-hidden-console`、`integration:posix-background-terminal` | OSの端末・子プロセス | 対応OSで専用実行する。生成したプロセスの終了と所有領域の清掃を確認する。 |
| `integration:whisper-local` | OS音声合成、ローカル音声認識、プロセス | 合成音声を使い、実行対象と接続先を確認する。外部送信は別途許可を要する。 |
| `integration:local-web` | Windows Edge・Electron、IPv4ループバック、合成ファイル | 所有マーカー付き領域だけを使用し、127.0.0.1限定の待受と認証拒否を確認する。ブラウザを順に実行し、終了確認後に所有領域を清掃する。 |

隔離領域の共通処理は `tests-node/test-infrastructure/test-user-data-environment.js`、実行入口は `tests-node/run-test-and-prune.js`、`tests-node/run-ui-tests.js`、`tests-node/run-smoke-and-prune.js`、`tests-node/run-isolated-integration.js` にある。所有マーカー不一致やリンクがある場合は削除を拒否する。失敗時の清掃失敗も終了コードへ反映する。コマンド分類の照合は実通信や実表示の成功を証明しない。
