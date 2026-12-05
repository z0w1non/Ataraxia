# SillyTavern以外のローカルAI対話製品調査と機能導入計画

## 目的と判断基準

2026-12-05時点のOpen WebUI、LibreChat、Jan、AnythingLLMの公式資料を調査し、Ataraxiaにある機能と不足を照合した。これは調査・実装計画であり、[`REQUIREMENTS.md`](REQUIREMENTS.md)へ新しい要求を追加しない。調査結果は各製品の公開文書に基づき、Ataraxia側の搭載状況はこのリポジトリのREADME、技術仕様、コード、テストを照合した時点の判定である。

機能を導入する基準は、(1)複数のローカルAI製品で実利用される能力、(2)ローカル単独利用とタスク／プロジェクト境界に適合すること、(3)既存機能と二重化せず、既存の安全・明示的操作境界を保てること、(4)利用者が結果を確認し、取消・選択できること、(5)ヘッドレスな操作経路テストで正否を検証できること、とする。各機能の移植は元製品のUI、保存形式、実装方式を複製せず、同じ利用者価値をAtaraxiaの構造へ写像する。

## 調査対象と一次資料

| 製品 | 主な特徴 | 公式資料 |
|---|---|---|
| Open WebUI | 複数モデル比較、会話キュー、追跡質問、モデル／Prompt／Knowledge／ToolsのWorkspace、記憶、音声、RAG、MCP、OpenAPI | [機能一覧](https://docs.openwebui.com/features/)、[会話機能](https://docs.openwebui.com/features/chat-conversations/)、[チャット操作](https://docs.openwebui.com/features/chat-conversations/chat-features/)、[複数モデル会話](https://docs.openwebui.com/features/chat-conversations/chat-features/multi-model-chats/)、[メッセージキュー](https://docs.openwebui.com/features/chat-conversations/chat-features/message-queue/)、[追跡質問](https://docs.openwebui.com/features/chat-conversations/chat-features/follow-up-prompts/)、[Workspace](https://docs.openwebui.com/features/workspace/)、[記憶](https://docs.openwebui.com/features/chat-conversations/memory/) |
| LibreChat | Agent、MCP、Skills、成果物プレビュー、プロジェクト、会話分岐、応答継続、仮会話、ファイル／会話の入出力 | [機能一覧](https://www.librechat.ai/docs/features)、[メッセージ操作](https://www.librechat.ai/docs/features/message_actions)、[Projects](https://www.librechat.ai/docs/features/projects)、[仮会話](https://www.librechat.ai/docs/features/temporary_chat)、[再接続可能な応答](https://www.librechat.ai/docs/features/resumable_streams)、[Artifacts](https://www.librechat.ai/docs/features/artifacts)、[会話の入出力](https://www.librechat.ai/docs/features/import_convos)、[Composer](https://www.librechat.ai/docs/features/composer) |
| Jan | ローカルモデル、Projects、Assistant、MCP接続、Web検索、モデル配布・選択 | [Desktop概要](https://docs.jan.ai/desktop/quickstart)、[Projects](https://docs.jan.ai/desktop/projects)、[Assistants](https://docs.jan.ai/desktop/assistants)、[Web検索](https://docs.jan.ai/desktop/web-search)、[MCP](https://docs.jan.ai/desktop/mcp) |
| AnythingLLM | Workspaceごとの会話・文書、RAGと全文添付の選択、Agent Skills、ツール、Web閲覧 | [機能一覧](https://docs.anythingllm.com/features/all-features)、[Chat Modes](https://docs.anythingllm.com/features/chat-modes)、[文書利用](https://docs.anythingllm.com/chatting-with-documents/introduction)、[Agent](https://docs.anythingllm.com/features/ai-agents)、[Agent Skillsの設定](https://docs.anythingllm.com/agent/setup)、[Desktopの適用範囲](https://docs.anythingllm.com/installation-desktop/overview) |

## Ataraxiaに既にある機能

| 機能領域 | 現状の対応 |
|---|---|
| プロジェクト／作業領域 | プロジェクト別セッション、共通プロンプト、作業プロフィール、知識メモ、文書参照、作業対象とデータ境界を実装済み。 |
| Assistant／Prompt／Skills相当 | 作業プロフィール、ロール別プロンプト部品、共通プロンプト変数、再利用依頼、許可済みSillyTavern presetの取込みを実装済み。保存可能な指示をタスク契約から分離している。 |
| 会話管理 | セッション名、全文・意味検索、タグ、ブランチ、名前付きCheckpoint、候補切替、再生成、Reporter継続、停止、JSON／JSONL／テキスト出力、外部形式の取込みを実装済み。 |
| Knowledge／RAG | ローカル埋め込みまたは決定的語句検索、出典付きプロジェクト知識・ワークスペース文書参照、明示添付を実装済み。文脈への注入は既存の選択境界に従う。 |
| 会話表示・メディア | Markdown、制限付きMermaid・数式、画像・音声入力、画像説明、音声認識、読み上げ、翻訳、Tokenizer計測、Prompt Inspectorを実装済み。 |
| エージェント実行 | ロール列・進捗・結果の表示、許可リスト制約付きコマンドHarness、失敗後の復元、成果物検証、Core有効／無効の切替を実装済み。Coreワークフロー改善は凍結中である。 |

同等機能を重ねて実装しない。以下の不足判定は、既存ソース・仕様・テストに機能契約を見つけられなかった領域を「未実装」としている。部分対応は不足する意味だけを追加する。

## 機能適合性と不足

| 調査した機能 | 現状 | Ataraxiaへの判断と安全境界 | 優先度 |
|---|---|---|---|
| メッセージを実行中に入力し、順番に送るQueue | 未実装 | 導入する。各依頼を別々のターンとしてFIFOで保ち、勝手に連結・送信・上書きしない。キュー内項目の編集・取消、対象セッションとの束縛、添付・プロファイルの再検証を行う。初期導入では未送信データをメモリ内に限り、アプリ終了時に失われることを表示する。 | 高 |
| 複数モデルへ同じ依頼を送り、並べて選択 | 部分対応 | 導入する。既存の接続プロファイルと応答候補を用い、利用者が複数モデルを明示選択する比較モードを追加する。各候補にモデル識別子・設定・生成結果を結び付け、後続ターンへ渡す回答は利用者が選択した一つだけとする。Coreのロール選択・実行は変更しない。 | 高 |
| 追跡質問の提案 | 実装済み（明示操作） | Open WebUIは回答後に候補を自動生成でき、設定により候補クリックから入力挿入または即時送信を選べる。Ataraxiaはローカル計算の追加負荷と自動実行を避け、最新完了ターンのメニューから必要時だけ生成し、選択候補はComposerへ挿入する。編集・送信前の候補は保存せず、選択中回答と同じローカルプロファイルに限定する。 | 中 |
| 成果物の専用プレビュー | 部分対応 | 導入する。ワークスペースに実在し、検証済みの成果物だけを読取専用の別領域で表示する。HTML、SVG、スクリプトは実行せず、安全なテキスト／既存Markdown描画のみとする。保存元ハッシュを表示して最新状態とのずれを検出する。 | 中 |
| Web検索・出典閲覧 | 部分対応 | 検索先をユーザー設定したSearXNG互換APIへ明示操作で照会する。通常の会話送信では通信しない。選択結果だけを未検証の参考情報として下書きへ挿入する。ページ本文の取得・検証済み引用は未対応であり、結果スニペットを出典本文や事実確認済み情報と扱わない。 | 中 |
| MCP／外部Tool連携 | 未実装 | 条件付きで導入する。サーバー・ツールごとの登録、入力スキーマ、読み取り／変更の効果表示、実行前確認、実行ログ、タイムアウト・出力量上限、接続先境界、明示的な許可リストを必須とする。任意シェル、未承認プロセス、外部サーバーへの暗黙接続を認めない。 | 中（安全設計後） |
| 一時会話（履歴に保存しない） | 未実装 | 条件付きで導入する。Ataraxiaの会話・タスク状態・ワークスペースがファイル保存されるため、プロセス終了、異常終了、子プロセス残存を含む削除責任の実証後にのみ「保存しない」と表示する。削除対象は作成したGUID付き一時作業域と所有マーカーに限定する。 | 中（ライフサイクル検証後） |
| 以前の会話から引用して新規依頼へ追加 | 部分対応 | 導入する。選択したテキストだけを明示的にComposerへ引用挿入し、送信・文脈変更は行わない。既存のコピー、分岐、会話添付を損なわない。 | 低 |
| プロンプト／Skillの履歴と復元 | 部分対応 | 編集前後をユーザーが確認し、名前付き版を明示保存・復元する履歴を導入する。自動でプロンプトへ混ぜず、秘密情報・会話本文を版履歴へ複製しない。 | 低 |
| 手動返信評価 | 未実装 | 現在の目標に直接結び付くか、候補比較・ローカル評価に利用できる保存契約を確認してから判断する。多ユーザー分析や外部送信は対象外。 | 低・要評価 |
| 個人Memoryの自動抽出・全会話への注入 | 部分対応 | 自動移植しない。Open WebUI自身の資料もモデル性能により抽出・想起品質が変わると説明している。Ataraxiaではユーザーが管理する共通プロンプト、プロフィール、プロジェクト知識を維持し、非明示の個人情報推測やプロジェクト横断注入を避ける。 | 対象外 |
| 複数ユーザー、公開共有、リアクション付き共同Channel | 未対応 | 単一端末・単一操作者のローカル作業エージェントと異なる管理・認証・同期・共有データ境界を導入するため、現在は対象外。 | 対象外 |
| 自動スケジュール、通知、無人Agent実行 | 未対応 | 実行予定の権限・承認・中止・監査要件がない状態で無人実行を追加しない。ユーザーの明示的な要求がある場合に独立評価する。 | 対象外 |
| 無制限のCode Interpreter、画面操作、Webページ内スクリプト | 未対応 | 既存のタスク境界・コマンド許可・確認済み操作を迂回する能力としては移植しない。必要な限定機能は登録済みAdapterと明示的な権限契約を通す。 | 対象外 |

## 実装順序と受け入れ証拠

以下を独立した縦切りとして実装する。各項目のテストが、保存・入力経路から最終表示までを通して検証できるまで完了扱いにしない。

| ID | 実装単位 | 主な受け入れ証拠 | 状態 |
|---|---|---|---|
| IMP-007 | 会話中の依頼Queue | 実行中の送信操作、対象セッションと添付の固定、FIFO実行、編集・取消、失敗・停止後の挙動、アプリ終了時の未送信警告をFake Processと非表示WPFイベントで検証する。 | 実装済み |
| IMP-008 | 複数ローカルモデル比較 | 複数のFake Completionを並行実行し、部分失敗・停止・候補切替・保存再読込を検証する。Reporter／作業ロールへは選択候補だけが継続文脈へ入ること、Core境界に変更がないことを確認する。 | 実装済み |
| IMP-009 | 任意の追跡質問候補 | 生成器のFake、候補の文字数・件数検査、入力欄挿入、明示送信前に生成が起きないこと、会話保存やワークフロー状態へ未採用案が混ざらないことを検証する。 | 実装済み |
| IMP-010 | 検証済み成果物プレビュー | 最新完了ターンの開始前／完了スナップショット差分から新規・変更ファイルを出し、要求・候補の同一性、相対パス、Blob長・SHA-256を検証する。対応するUTF-8テキストのみ1 MiBまで共通ダイアログの読取専用欄へ表示する。形式外、過大、ハッシュ変化、無効UTF-8、バイナリ制御文字、外部パス、重複パスを通常テストで拒否し、非表示STAでメニュー配送・候補ID・選択・非対応形式を操作する。 | 実装済み |
| IMP-011 | 明示起動のWeb検索 | Mock検索AdapterによるURL検証・上限・結果選択・未検証表示・取得失敗テスト、機微入力を含むクエリを確認してから送る操作、通常送信で通信しないことを純粋処理と非表示STAのイベント配送で確認する。ネットワーク試験は別レーンにする。 | 実装済み |
| IMP-012 | MCP Tool接続 | MCP構成とツール契約の検証、未知のサーバー・ツール・権限・危険な引数・タイムアウト・過大応答を拒否するFake Serverテスト、認証・接続先を含む安全レビューを完了する。 | 未着手 |
| IMP-013 | 一時会話 | 正常・失敗・強制終了後の所有マーカー、プロセス終了、GUIDパス、再解析ポイント不在を確認し、作業域のみ削除され、通常データが残ることを実証する。 | 未着手 |
| IMP-014 | メッセージ引用挿入 | 選択範囲、複数行、空選択、取消、対象変更時のヘッドレス操作を検証する。 | 未着手 |
| IMP-015 | プロンプト版管理 | 版の作成・閲覧・名前付き復元・破損データ拒否をFake Storeで検証し、対象プロジェクト／セッションから外れないことを確認する。 | 未着手 |

IMP-011以降は各先行機能と独立して安全な最小構成を再評価する。既存実装との重複が判明した場合は追加実装を中止し、現行機能が要件相当の利用者操作を満たす証拠をこの表に記録する。Coreワークフロー凍結を変更する設計、保存形式、プロンプト契約には手を加えない。

IMP-011はSearXNGの公式JSON検索APIに合わせた。SearXNGは`/search`へ`q`と`format=json`を渡すAPIを提供するが、JSON形式はサーバー設定で無効にできるため、利用者がJSONを有効にした自身のインスタンスを登録する。[SearXNG Search API](https://docs.searxng.org/dev/search_api.html)を参照。外部HTTPSまたはループバックHTTPだけを許可し、URLリダイレクト、ページの自動取得、検索結果の自動送信は行わない。UIでクエリを確認して「検索」を押した場合だけ通信し、さらに選択した結果だけをComposerへ追加する。結果は未検証の外部データとして扱う。

IMP-007は、実行中に送信した依頼をセッション単位の揮発FIFO Queueへ追加し、各依頼を結合せず順番に処理する。依頼追加時に対象セッション、添付、参照ファイルのSHA256を固定し、編集・削除は選択した未送信項目だけへ適用する。通常の依頼トランザクションが保存された時点でQueue項目を確認応答し、失敗時は未送信依頼を保持する。前項の成功時だけ次項目を自動送信し、セッション切替、編集中の下書き、保留ダイアログ、失敗・停止では自動送信しない。終了時は未送信件数を示して破棄確認する。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` が312件合格し、内部でSTAの非表示WPF入力イベントを実行した。`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` は317件を10スイートへ分類した。`pwsh -NoProfile -File .\tests\run_launcher_smoke.ps1` はGUIウィンドウとKoboldCppを起動せず初期化経路を確認する。実モデルを使う性能・生成試験はこのQueueの状態管理を検証する条件ではないため未実施。

IMP-008は最新完了依頼のコンテキストメニューから開始し、利用者が選んだ2〜4件のローカル接続プロファイルへ同一プロンプトを並列送信する。成功した完全な回答は、候補固有のReporter状態を持つ改ざん検査付きターンスナップショットへ保存する。候補作成中はライブ作業状態を変更せず、作成後に元候補を再選択する。次ターンへ渡す回答・状態は利用者が候補を切り替えた場合のみ更新される。Coreと作業ロールは再実行しない。比較処理は実際のモデル要求に依存しないFake Runner契約テスト、Profile選択と最新依頼メニューの非表示STAイベントテスト、候補保存・選択復元テストで検証する。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` が315件合格、`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` が非表示WPFで合格、`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` が320ケースを10スイートに分類、`pwsh -NoProfile -File .\tests\run_launcher_smoke.ps1` がウィンドウとKoboldCppを起動せず合格した。実ローカルモデル比較の生成品質・所要時間は未確認であり、この結果から一般的な生成品質を主張しない。

IMP-009はOpen WebUIの追跡質問候補に相当する操作を移植する。Open WebUIは回答後に候補を生成し、候補をクリックした際に入力欄へ挿入する方法と即時送信する方法を設定できる。Ataraxiaは回答に付随する「明示操作のみ」の候補生成を採り、選択テキストをComposerへ入れるまで送信しない。参考文脈は選択中のローカルモデルに送る最新依頼と選択済み回答に限る。未採用候補を会話、タスク状態、ワークフローへ保存しない。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` が317件合格、`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` が候補選択・明示挿入・最新依頼メニューのクリックを非表示WPFで合格、`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` が322ケースを10スイートに分類した。`pwsh -NoProfile -File .\tests\run_launcher_smoke.ps1` もウィンドウとKoboldCppを起動せず合格した。GUI統合テストと実ローカルモデルによる候補品質・所要時間は未確認である。調査元: [Open WebUI Follow-Up Prompts](https://docs.openwebui.com/features/chat-conversations/chat-features/follow-up-prompts/)。
