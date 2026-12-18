# SillyTavern以外のローカルAI対話製品調査と機能導入計画

> 本書は調査時点の判断と実装記録を保持する。現在の未完了作業は[統合開発計画](DEVELOPMENT_PLAN.md)で管理し、本書の候補や順序を再開する際は現行の実装・テストと照合する。

## 目的と判断基準

2026-12-05時点のOpen WebUI、LibreChat、Jan、AnythingLLMの公式資料を調査し、Ataraxiaにある機能と不足を照合した。これは調査・実装計画であり、[`REQUIREMENTS.md`](REQUIREMENTS.md)へ新しい要求を追加しない。調査結果は各製品の公開文書に基づき、Ataraxia側の搭載状況はこのリポジトリのREADME、技術仕様、コード、テストを照合した時点の判定である。

機能を導入する基準は、(1)複数のローカルAI製品で実利用される能力、(2)ローカル単独利用とタスク／プロジェクト境界に適合すること、(3)既存機能と二重化せず、既存の安全・明示的操作境界を保てること、(4)利用者が結果を確認し、取消・選択できること、(5)ヘッドレスな操作経路テストで正否を検証できること、とする。各機能の移植は元製品のUI、保存形式、実装方式を複製せず、同じ利用者価値をAtaraxiaの構造へ写像する。

### 調査結果と採否の記録方針

類似製品を調査した作業では、確認した機能と出典、Ataraxiaの現状、採用・保留・不採用の判断、判断理由、安全・製品方針との適合、検証結果と未確認事項を本資料へ記録する。採用しない機能も、単なる除外一覧にせず、根拠資料に確認できた事実とAtaraxia側の判断を区別して記す。公式資料で確認できない場合は、その不確実性も明示する。資料に採否理由がない機能は、調査・判断が完了したものとして扱わない。

## 調査対象と一次資料

| 製品 | 主な特徴 | 公式資料 |
|---|---|---|
| Open WebUI | 複数モデル比較、会話キュー、追跡質問、モデル／Prompt／Knowledge／Tools／SkillsのWorkspace、記憶、音声、RAG、MCP、OpenAPI | [機能一覧](https://docs.openwebui.com/features/)、[会話機能](https://docs.openwebui.com/features/chat-conversations/)、[チャット操作](https://docs.openwebui.com/features/chat-conversations/chat-features/)、[履歴検索とピン留め](https://docs.openwebui.com/features/chat-conversations/chat-features/history-search/)、[複数モデル会話](https://docs.openwebui.com/features/chat-conversations/chat-features/multi-model-chats/)、[メッセージキュー](https://docs.openwebui.com/features/chat-conversations/chat-features/message-queue/)、[追跡質問](https://docs.openwebui.com/features/chat-conversations/chat-features/follow-up-prompts/)、[Workspace](https://docs.openwebui.com/features/workspace/)、[Workspace Prompt JSONの入出力](https://docs.openwebui.com/features/workspace/prompts/)、[Workspace Model JSONの入出力](https://docs.openwebui.com/features/workspace/models/)、[Workspace Skillsの入出力](https://docs.openwebui.com/features/workspace/skills/)、[記憶](https://docs.openwebui.com/features/chat-conversations/memory/)、[OpenAPI Tool Servers](https://docs.openwebui.com/features/extensibility/plugin/tools/openapi-servers/) |
| LibreChat | Agent、MCP、Skills、成果物プレビュー、プロジェクト、会話分岐、応答継続、仮会話、ファイル／会話の入出力 | [機能一覧](https://www.librechat.ai/docs/features)、[Sidebar and Navigation](https://www.librechat.ai/docs/features/navigation)、[メッセージ操作](https://www.librechat.ai/docs/features/message_actions)、[Projects](https://www.librechat.ai/docs/features/projects)、[仮会話](https://www.librechat.ai/docs/features/temporary_chat)、[再接続可能な応答](https://www.librechat.ai/docs/features/resumable_streams)、[Artifacts](https://www.librechat.ai/docs/features/artifacts)、[会話の入出力](https://www.librechat.ai/docs/features/import_convos)、[Composer](https://www.librechat.ai/docs/features/composer) |
| Jan | ローカルモデル、Projects、Assistant、MCP接続、Web検索、モデル配布・選択 | [Desktop概要](https://docs.jan.ai/desktop/quickstart)、[Projects](https://docs.jan.ai/desktop/projects)、[Assistants](https://docs.jan.ai/desktop/assistants)、[Web検索](https://docs.jan.ai/desktop/web-search)、[MCP](https://docs.jan.ai/desktop/mcp) |
| AnythingLLM | Workspaceごとの会話・文書、RAGと全文添付の選択、Agent Skills、ツール、Web閲覧 | [機能一覧](https://docs.anythingllm.com/features/all-features)、[Chat Modes](https://docs.anythingllm.com/features/chat-modes)、[文書利用](https://docs.anythingllm.com/chatting-with-documents/introduction)、[Agent](https://docs.anythingllm.com/features/ai-agents)、[Agent Skillsの設定](https://docs.anythingllm.com/agent/setup)、[Desktopの適用範囲](https://docs.anythingllm.com/installation-desktop/overview) |
| LM Studio | ローカルモデル会話、セッション別設定プリセット、トークン計測、分割表示、ローカルAPI | [プリセット](https://lmstudio.ai/docs/app/presets)、[チャット管理](https://lmstudio.ai/docs/app/basics/chat)、[プリセットの入出力](https://lmstudio.ai/docs/app/presets/import)、[0.3.3リリースノート](https://lmstudio.ai/blog/lmstudio-v0.3.3) |
| Msty | Knowledge Stackによる端末内RAG、分割と検索設定、Prompt Library、会話の高度検索と書出し | [Knowledge Stack](https://docs.msty.app/features/knowledge-stack/basics)、[Prompt Library](https://docs.msty.app/features/prompts-library)、[Advanced Search](https://docs.msty.app/features/advanced-search)、[書出し](https://docs.msty.app/features/export-chat)、[添付](https://docs.msty.app/features/chat-attachments)、[Changelog](https://docs.msty.app/getting-started/changelog) |
| GPT4All | 端末内LocalDocs、埋め込み索引、検索断片の上限・サイズ設定と出典表示 | [LocalDocs](https://docs.gpt4all.io/gpt4all_desktop/localdocs.html)、[設定](https://docs.gpt4all.io/gpt4all_desktop/settings.html) |
| ChatGPTデータ書き出し | 利用者が会話データを書き出し、`conversations.json`を含むアーカイブを取得できる。LibreChatもChatGPT会話のインポートを案内している。 | [OpenAI書き出し手順](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data)、[LibreChat会話インポート](https://www.librechat.ai/docs/features/import_convos) |
| Claudeデータ書き出し | 個人利用者がWebまたはDesktopのPrivacy設定から会話を含むアーカイブを要求できる。LibreChatはClaude書き出しの`conversations.json`取込みをサポートし、thinking blockも取り込むと説明している。AnthropicはJSONのconversation schemaを公開していないため、Ataraxiaの読取は観測形式に限定する。 | [Anthropic書き出し手順](https://support.claude.com/en/articles/9450526-export-your-claude-data)、[LibreChat会話インポート](https://www.librechat.ai/docs/features/import_convos) |
| ChatbotUI v1会話書き出し | LibreChatはChatbotUI v1が出力したJSONをそのまま会話インポートできると案内する。公開案内はschema詳細を示さないため、Ataraxiaは既知の`version: 4`、`history[]`、各項目の`id`・`name`・`messages[]`という形を限定的に扱い、未知形は拒否する。 | [LibreChat会話インポート](https://www.librechat.ai/docs/features/import_convos)、[ChatbotUI v1](https://github.com/mckaywrigley/chatbot-ui) |
| LibreChat会話JSON書き出し | LibreChat公式実装は`conversationId`を持ち、`messages`または`messagesTree`を含むJSONを判別する。逐次配列では`messageId`／`parentMessageId`を検証して親子関係を復元する。複数枝を単一会話へ誤結合しないよう、Ataraxiaは末尾順の終端枝を1本だけ取り込む。 | [LibreChat公式importer](https://github.com/LibreChat-AI/LibreChat/blob/main/api/server/utils/import/importers.js)、[LibreChat入出力仕様](https://www.librechat.ai/docs/features/import_convos) |
| Open WebUI会話書き出し | 標準JSON配列の`chat.history.messages` mapと`currentId`でアクティブ枝を表現する。公式資料は標準形式とlegacy形式を定め、user／assistant本文、message ID、親子ID、timestampを記載している。 | [Open WebUI公式Import & Export](https://docs.openwebui.com/features/chat-conversations/data-controls/import-export/) |

## Ataraxiaに既にある機能

| 機能領域 | 現状の対応 |
|---|---|
| プロジェクト／作業領域 | プロジェクト別セッション、共通プロンプト、作業プロフィール、知識メモ、文書参照、作業対象とデータ境界を実装済み。 |
| Assistant／Prompt／Skills相当 | 作業プロフィール、ロール別プロンプト部品、共通プロンプト変数、再利用依頼（Open WebUIの単純・型付き変数を含む）、空のComposerで`/`からQuick Requestを選ぶ操作、許可済みSillyTavern presetの取込みを実装済み。保存可能な指示をタスク契約から分離している。 |
| 会話管理 | セッション名、全文・意味検索（全語、OR、引用句、語頭wildcard）、タグ、ピン留め、ブランチ、名前付きCheckpoint、候補切替、再生成、Reporter継続、停止、JSON／JSONL／Markdown／CSV／テキスト出力、外部形式の取込みを実装済み。 |
| Knowledge／RAG | ローカル埋め込みまたは決定的語句検索、出典付きプロジェクト知識・ワークスペース文書参照、明示添付を実装済み。ファイル・件数・byte・chunk上限に加えて、埋め込み検索の最小類似度をハーネス設定で調整できる。文脈への注入は既存の選択境界に従う。 |
| 会話表示・メディア | Markdown、制限付きMermaid・数式、画像・音声入力、画像説明、音声認識、読み上げ、翻訳、Tokenizer計測、Prompt Inspector、入力文のローカル補完を実装済み。 |
| エージェント実行 | ロール列・進捗・結果の表示、許可リスト制約付きコマンドHarness、失敗後の復元、成果物検証、Core有効／無効の切替を実装済み。Coreワークフロー改善は凍結中である。 |
| 生成設定 | 共有モデルパラメータプリセットに加え、セッション固有の選択・snapshot・ターン復元・分岐を実装済み。Open WebUI Workspace Model JSONとLM Studio `.preset.json`から互換性のある生成値をレビュー付きで取り込める。プロンプト優先順位、接続先、モデル選択は既存の独立設定を使う。 |
| プロンプトライブラリ | Open WebUI Prompt JSONの取込みと、Msty prompt folderからのsystem/user/refinement prompt取込みを実装済み。 |

同等機能を重ねて実装しない。以下の不足判定は、既存ソース・仕様・テストに機能契約を見つけられなかった領域を「未実装」としている。部分対応は不足する意味だけを追加する。

## 機能適合性と不足

| 調査した機能 | 現状 | Ataraxiaへの判断と安全境界 | 優先度 |
|---|---|---|---|
| メッセージを実行中に入力し、順番に送るQueue | 実装済み | 揮発FIFOとして依頼を個別に保ち、対象セッション・添付・参照ファイルのhashを束縛する。未送信項目の編集・取消、失敗・停止時の保持、セッション切替時の自動送信抑止、終了時の破棄確認を備える。 | 高 |
| 複数モデルへ同じ依頼を送り、並べて選択 | 実装済み | 既存の接続プロファイルと応答候補を用い、利用者が複数モデルを明示選択する。各候補にモデル識別子・設定・生成結果を結び付け、2列の読取専用比較ビューで選んでから後続ターンへ渡せる。比較は既存回答を複製せず、確定前の取消で会話状態を変えない。Coreのロール選択・実行は変更しない。 | 高 |
| 追跡質問の提案 | 実装済み（明示操作） | Open WebUIは回答後に候補を自動生成でき、設定により候補クリックから入力挿入または即時送信を選べる。Ataraxiaはローカル計算の追加負荷と自動実行を避け、最新完了ターンのメニューから必要時だけ生成し、選択候補はComposerへ挿入する。編集・送信前の候補は保存せず、選択中回答と同じローカルプロファイルに限定する。 | 中 |
| 入力中の文章補完 | 実装済み（明示操作） | Open WebUIは入力停止後にTask Modelへ補完要求を送り、Tabで採用する。常時debounce要求は遅延とGPU／CPU負荷が生じるためAtaraxiaでは採用しない。専用ボタンを押したときだけ選択済みloopbackモデルへ現在の下書きだけを送り、編集可能な候補を確認後に末尾へ追加する。生成中に下書きが変わった場合や取消時は結果を破棄する。 | 中 |
| 成果物の専用プレビュー | 実装済み | 完了ターンのスナップショットから検証済み成果物を読取専用の別領域で表示する。HTML、SVG、スクリプトは実行せず、安全なテキスト／既存Markdown描画のみとする。保存元ハッシュと候補IDを照合し、最新状態とのずれや別候補への誤結合を拒否する。 | 中 |
| 回答内コードブロックの一括コピー | 実装済み | Open WebUIのCommunity pluginは回答のfenced code blocksを抽出し、言語から拡張子を選んでファイルにダウンロードできる。Ataraxiaでは回答コンテキストメニューから完結したfenced blockだけを上限付きでまとめてクリップボードへコピーする。自動ファイル生成は追加せず、コピー可能な対象を回答のみにする。 | 低 |
| Web検索・出典閲覧 | 実装済み（明示操作） | 設定済みSearXNGへ明示検索し、選択した結果のURL・スニペットまたは単一ページ本文を確認してComposerへ追加できる。本文取得は公開HTTPS、選択URLの固定、DNS解決先検査、リダイレクト禁止、応答量制限に従う。検索結果とページ本文は未検証データであり、自動検索や通常会話からの通信は行わない。 | 中 |
| MCP／外部Tool連携 | 一部実装 | Streamable HTTPとstdio、入力スキーマ検証、毎回の個別承認、制限付き通信、結果の個別挿入を導入した。stdioはHarness許可コマンドID・引数正規表現の一致後にだけ開始し、探索・実行ごとにプロセスを停止する。設定には環境変数名だけを記録し、明示名の値だけを該当stdio子プロセスへ渡す。Bearer認証情報はURLに束縛してWindows Credential Managerへ保存し、認証ヘッダーへだけ渡す。OAuthは利用者が設定UIからPKCE認可を開始し、loopback callback後に資格情報を保存する。サーバー設定に保持する公開client IDに応じてMCP実行時にOAuth transportを選び、tokenを更新する。MCP resources/list・resources/readの読取専用閲覧に加え、prompts/list・prompts/getで引数付きプロンプトを一覧・取得する。プロンプトはロール付きテキストだけを表示し、明示挿入までcomposerやagentへ渡さず、system role・画像・埋込みresourceは拒否する。いずれもモデルから自動起動しない。OAuth実providerとWindows資格情報保管庫への実書込みは未確認。任意シェル、未承認プロセス、外部サーバーへの暗黙接続は認めない。 | 中 |
| OpenAPI Tool Server | 実装済み（限定仕様） | Open WebUIのOpenAPI v3.x連携を調査。宣言済みHTTP操作を手動確認付きToolとして採用した。JSON仕様のparameter正規化、same-origin、schema検査、承認拒否時の無通信、上限、redirect拒否、非表示STAでの全操作を確認する。Bearerとheader API keyはscheme名ごとにWindows資格情報保管庫へ保存し、確認表示の値を伏せる。loopbackでは本番transportの仕様取得・GET・POST・Bearer認証header・redirect・応答上限をloopback限定で確認する。query／cookie keyはURL・cookieへの秘密露出、OAuth2／OpenID Connectは独立したredirect・PKCE・refresh・revoke lifecycle、Basic／Digestは現在の認証契約外、複数scheme同時要求は合成credential管理が未実装のため採用しない。TRACEは不要な副作用面を増やすため、YAML・外部`$ref`は限定parserの範囲を広げるため、自動呼出しは明示承認を失わせCore凍結にも反するため導入しない。| 中 |
| 一時会話（履歴に保存しない） | 実装済み | 導入する。通常セッションや作業領域を作らず、会話状態をプロセスメモリだけに保持する。選択中のローカルプロファイルを使い、アプリ終了・ダイアログ終了で状態を破棄する。会話をファイルへ書かないこと、失敗時に部分ターンを確定しないこと、終了時に進行中通信を取消すことをFake通信と非表示WPF操作で検証する。 | 中 |
| 以前の会話から引用して新規依頼へ追加 | 実装済み | ユーザー依頼、ロール結果、独立表示された最終回答の選択範囲を明示操作でComposerへ引用挿入する。複数行をMarkdown引用にし、下書きの前後を維持する。空選択と1500文字超過は拒否し、送信・保存・エージェント実行はしない。 | 低 |
| プロンプト／Skillの履歴と復元 | 実装済み | 編集前後を確認し、名前付き版を明示保存・復元する。プロジェクト・セッションに版を束縛し、自動でプロンプトへ混ぜず、秘密情報・会話本文を版履歴へ複製しない。 | 低 |
| セッションのアーカイブ | 実装済み | 通常一覧から隠し、専用一覧と検索から参照できる。復元しても会話や作業データを削除せず、利用活動時刻も変更しない。 | 中 |
| セッションを未読に戻す | 実装済み | Open WebUIの会話メニューにある未読状態を参考に、セッション単位で手動設定し、開いたセッションだけ既読へ戻す。未読を固定・通常の最近項目より上位に表示し、活動時刻は変更しない。ユーザーが後で確認する対象を明示できる。 | 低 |
| セッションの状態と優先度 | 実装済み（固定選択肢） | Open WebUI Folder PageはBacklog、To do、In progress、Waiting、Done等の状態とUrgent、High、Medium、Lowの優先度で会話を管理できる。Ataraxiaはセッション右クリックメニューから選び、一覧行とUI Automation名に表示する。未設定へ戻せる。モデル入力とCoreには渡さない。 | 中 |
| セッションのピン留め | 実装済み | LibreChatのPinned sectionとOpen WebUIのPinned & recent一覧を参考に、固定セッションを最近一覧の件数上限とは独立して先頭に表示する。固定操作は活動日時を更新しない。 | 低 |
| 回答候補のお気に入り | 実装済み | Open WebUIのFavorite Responsesを参考に、候補ごとのお気に入り状態をローカル保存し、会話メニューから追加・解除する。生成、通信、学習には使用しない。 | 低 |
| 回答中の自動スクロール切替 | 実装済み | Open WebUIの表示設定を参考にし、新しい内容への自動追従を任意で停止できるようにする。停止時は読書位置を保持し、既存の末尾移動ボタンは残す。回答生成や保存には影響させない。 | 低 |
| セッション行のホバープレビュー | 実装済み | Open WebUIは履歴行のhoverで直近メッセージを小さく表示し、会話全体を開かず識別できる。Ataraxiaにも、一覧を走査して先読みせず、hover時のみ選択中候補を含む最大2ターン・960文字を読取専用表示する。ユーザー依頼や応答本文をログや一覧データへ複製しない。 | 中 |
| 手動返信評価 | 実装済み | LibreChatの回答下の賛否評価を参考にする。Ataraxiaでは各応答候補へ明示的な賛否をローカル保存し、解除できるようにする。外部分析、学習、暗黙の品質判定へ転用しない。 | 低 |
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
| IMP-011 | 明示起動のWeb検索とページ読込 | Fake通信で検索URL・結果件数・本文文字数・HTML除去・DNS/IP境界・HTML以外・リダイレクト・失敗を検証する。非表示STAで検索、結果選択、1件選択時のページ読込、本文確認、明示挿入、キャンセルを操作する。実ネットワーク試験は別レーンにする。 | 実装済み |
| IMP-012 | MCP Tool接続 | 非表示STAから認証情報画面を操作し、Fake資格情報保管庫で不正入力拒否・保存・削除確認・入力消去を確認する。資格情報はWindows Credential Managerへ保存し、IDと正規化URLで保管先を分離する。Fake transportで認証ヘッダー、URL変更による分離、スキーマ拒否、承認拒否・承認済み実行、停止、結果挿入を確認する。リダイレクト・サイズ・scheme制約も維持する。stdioはIMP-030でHarness許可コマンドID経由に限定して扱う。毎回の個別確認は維持し、包括的な永続許可は追加しない。実Windows保管庫の読み書きは実行ホストでWin32 error 5（アクセス拒否）となり未確認。OAuthの接続・失効UIと資格情報境界はIMP-020で扱う。 | 一部実装 |
| IMP-032 | OpenAPI Tool Server | 明示登録したOpenAPI 3.0/3.1 JSONから操作を取得し、利用者が選んだ操作だけを実行する。HTTP Bearer／header API keyのscheme別資格情報保存と認証header伏字、未登録credential拒否、schema検証、毎回の個別承認、承認拒否時の無通信、URL・サイズ・redirect制約をFakeで確認する。非表示STAでcredential保存・確認付き削除・秘密入力消去、操作一覧・入力・確認・結果表示・挿入を操作する。独立loopback試験で仕様取得・GET・POST・Bearer認証・redirect拒否・サイズ上限を確認する。 | 実装済み（限定仕様） |
| IMP-033 | MCP Prompt templates | `prompts/list`のページング・重複・schema境界と`prompts/get`の引数検証・返却role/contentをFake transportで確認する。`user`／`assistant`のテキストのみ許可し、`system` role、画像、resource埋込み、過大応答は拒否する。非表示STAで発見・選択・JSON引数検証・読取専用プレビュー・明示挿入・終了時取消を操作する。JanとMCP公式資料を参考にし、promptを手動利用できる能力を採用した。自動実行、モデルへの自動注入、system prompt採用、非テキストcontentは安全境界と未検証内容の明示確認を損なうため採用しない。stdio／Streamable HTTPの実サーバー接続は未確認。 | 実装済み（テキスト限定） |
| IMP-034 | 回答コードブロックのコピー | 回答内の完全なfenced blockのみを元の順序で抽出し、前後の文章を含めずクリップボードへ送る。空・未完了fence・本文上限・ブロック数上限・出力上限を通常テストで検証し、非表示STAの共有コンテキストメニューに言語別操作が現れることを確認する。Open WebUI Community pluginは各blockを拡張子付きファイルとしてダウンロードする。Ataraxiaは個別ファイル作成を行わず一括コピーへ写像する。 | 実装済み |
| IMP-013 | 一時会話 | 実セッションや一時作業域を作らず、メモリ上の状態だけで複数ターンを往復する。依存性注入した完了応答・失敗応答、送信先ループバック検証、非表示WPFでの送信・応答表示・失敗後の下書き保持・終了時取消を確認する。 | 実装済み |
| IMP-014 | メッセージ引用挿入 | ユーザー依頼・ロール結果・最終回答における選択抜粋のイベント配送、複数行整形、下書き選択置換・前後保持、空／過大選択の拒否、操作前の非変更、選択変更時の最新値を非表示STAとFake挿入ロジックで検証する。 | 実装済み |
| IMP-015 | プロンプト版管理 | 版の作成・閲覧・名前付き復元・破損データ拒否を保存層とGUI操作から検証し、対象プロジェクト／セッションから外れないことを確認する。 | 実装済み |
| IMP-016 | 手動応答評価 | 賛否を選択中の候補IDへローカル保存・解除し、別候補へ混入せず、破損値や不明候補を拒否する保存テストと非表示WPFイベントを通す。 | 実装済み |
| IMP-017 | お気に入り応答 | 選択中の回答候補単位でお気に入りを追加・解除し、別候補への混入、古い会話本文、存在しない候補を拒否する。ローカライズ、再読込後の表示、非表示WPFコンテキストメニューイベントを検証する。 | 実装済み |
| IMP-018 | セッションのピン留め | セッションメニューから固定・解除し、固定状態をJSON booleanで保存する。固定済み会話は最近の件数上限とは独立して先頭へ並び、固定操作で最終利用時刻を変えないことをFake Storeと非表示WPFイベントで確認する。 | 実装済み |
| IMP-019 | セッションのアーカイブ | 通常一覧・最近一覧から除外し、専用一覧へ表示してメニューで復元する。保存値と一覧分離、検索経由、プロジェクトとセッションの保持、非表示WPFメニュー操作を確認する。 | 実装済み |
| IMP-020 | MCP HTTP OAuth 2.1 認可 | Protected Resource MetadataとAuthorization Server Metadata/OIDC discovery、登録済みclient ID、Authorization Code＋PKCE S256、stateと認可サーバーissuer検証、Resource Indicator、短命loopback callback、認可コード交換、アクセストークン更新・失効を実装する。秘密・トークンは接続先URLとclient identityに束縛したWindows Credential Managerへ保存し、MCP要求のAuthorizationヘッダーだけに渡す。メタデータ、token exchange、期限切れ、issuer/state不一致、redirect、サイズ超過をFake通信で検証し、認可・取消・再接続を非表示WPFイベントで確認する。実OAuth provider接続は別レーンとする。 | 実装済み（製品設定UIからOAuth接続・失効を開始する。失効はrefresh/access token双方の成功後だけローカル資格情報と公開client ID設定を削除し、失敗時は保持する。Fake依存と非表示STAで開始・poll・完了・キャンセル・設定解除を確認。loopback統合でmetadata取得とtoken交換を確認。実provider・Windows資格情報保管庫への書込みは未確認） |
| IMP-021 | ChatGPT会話書き出しの取込み | `conversations.json`単体または公式書き出しZIPから会話を選択し、`current_node`の親経路だけを通常履歴へ変換する。ZIPは展開せず、唯一の`conversations.json`を上限付きで読み込む。兄弟分岐、tool出力、画像等の非テキスト内容、外部指示・実行状態を採用しない。選択前に形式・サイズ・ID・枝の連鎖を検証し、新規セッションへの保存失敗時は新規空セッションだけを除去する。Fake入力と非表示WPF選択操作で確認する。 | 実装済み（合成JSONとZIP fixtureでアクティブ枝・複数会話選択・循環拒否・保存経路・重複entry拒否を確認。実データ互換性は未確認） |
| IMP-022 | Claude会話書き出しの取込み | Claudeの`conversations.json`から複数会話のうち1件を選び、`chat_messages`の順序で`sender`・時刻・テキストを通常履歴へ変換する。content内のtext blockのみ採用し、thinking/tool/file/attachmentデータは保存会話本文やモデル文脈へ混ぜない。形式が非公開であることを前提に、型・サイズ・ID・message上限を検証する。合成fixtureと非表示WPF選択操作で回帰確認する。 | 実装済み（LibreChatが取込可能としている観測形式に対するベストエフォート。実データによる形式互換性は未確認） |
| IMP-023 | ChatbotUI v1会話書き出しの取込み | LibreChatがインポート対象としているChatbotUI v1 JSONから履歴を選択し、user／assistant／systemの文字列本文だけを通常履歴へ変換する。tool等の不明roleは除外し、model設定・folder・promptは取り込まない。型・ID・重複・件数・本文上限を検証してから新規セッションへ保存する。合成fixtureと保存ユースケースで確認する。 | 実装済み（公開案内は正確なschemaを記載しないため既知形への限定対応。実データの互換性は未確認） |
| IMP-024 | LibreChat会話JSONの取込み | LibreChatの逐次または再帰JSONを読み込み、message IDと親参照を検証して末尾順の終端枝を1本だけ通常履歴へ変換する。全メッセージグラフの重複ID、欠落親、循環、型、件数を確認し、本文以外のendpoint、model、attachment、実行状態を採用しない。省いた枝数をmetadataに残す。合成逐次・再帰fixtureと保存ユースケースで確認する。 | 実装済み（公式形式の観測schema対応。複数枝は末尾終端枝以外を省略する） |
| IMP-025 | Open WebUI会話JSONの取込み | 標準形式とlegacy形式の会話配列を読み込み、message ID・map key・parentId・childrenIdsの整合性と循環を全体検証してから`currentId`の親経路だけを通常履歴へ変換する。chat options、models、folder、files、contextは本文へ混ぜず、標準exportの`meta.tags`とbooleanの`pinned`・`archived`を既存セッション属性へ写す。複数会話の選択・timestamp・破損map拒否・保存経路を合成fixtureで確認する。 | 実装済み（公式の期待schemaに基づく。実利用者の全書き出し版は未確認） |
| IMP-026 | Open WebUI Workspace Promptの取込み | 単体Prompt／一覧JSONからcommand・name・contentだけをクイックリクエストへ写す。サイズ・件数・型・名前・command・本文を検証し、重複command拒否、既存値保持、全件レビュー、キャンセル時非保存、明示選択による下書き挿入をFake依存と非表示WPFメニュー操作で確認する。単純テキスト変数の入力・展開はIMP-043で扱う。 | 実装済み |
| IMP-027 | Open WebUI Workspace Modelの生成パラメーター取込み | 単体モデル／一覧JSONから共通のsampling parameterだけを既存のプリセット検証に通す。接続先・モデルID・system prompt・tools・Knowledge・権限を除外し、件数・byte数・型・範囲、重複ID、レビュー後の改変、取消時非保存、既存プリセットと有効値の不変をFake依存と非表示WPF操作で確認する。 | 実装済み |
| IMP-028 | Open WebUI Workspace Skillの取込み | 単体／一覧Skill JSONから`SKILL.md`の指示だけを作業プロフィールへ変換する。旧`content`形、型・UTF-8・件数・サイズ・重複ID・指示上限を検証し、補助ファイル・metadata・access grants・active状態の非混入、全件レビュー、取消時非保存、保存後の明示選択、セッションメニュー配送をFake依存と非表示WPFで確認する。 | 実装済み |
| IMP-030 | MCP stdio transport | MCP設定で`transport=stdio`、Harness許可コマンドID、文字列引数配列、値を含まない`environment_variable_names`を指定する。既存Harnessポリシーで引数を再検証し、親環境から固定allowlist以外を継承せず、宣言した環境名だけを該当子プロセスへ渡す。JSONL、initialize、通知、request ID、サイズ・時間上限、環境名と値の境界、ツール一覧・呼出しをFake Process Portで確認する。拒否時にプロセスを起動しないこと、探索・呼出し・停止の全経路でプロセスを解放することを非表示GUI workerテストで確認する。 | 実装済み |
| IMP-031 | MCP text resourceの閲覧 | `resources/list`をページングし、選択したresourceだけを`resources/read`で読む。テキストを読み取り専用で表示し、明示挿入時にサーバー・名前・URIを含む未検証データとしてComposerへ渡す。MCP Appsの任意HTML／JavaScript描画、blob、外部URL起動は採用しない。Fake契約、非表示STAイベント、loopback TCP fixtureによる本番HTTP transportで確認する。 | 実装済み |
| IMP-035 | MCP resource template | URI templateを解析し、単一path segmentに値を展開する。サーバー固有schema推測、複数segment展開、blob／image／任意HTML表示をしない。 | 実装済み |
| IMP-036 | Composer文章比較 | 依頼原文と編集案の機械的な行差分を表示し、明示操作で下書きへ反映する。LLM比較や自動送信をしない。 | 実装済み |
| IMP-037 | 会話分岐マップ | 親子セッションのツリーと現在セッションを表示し、別枝への切替を確認操作で行う。 | 実装済み |
| IMP-038 | セッション行のホバープレビュー | hover時のみ直近2ターンを読み取り専用で表示し、履歴を変更しない。 | 実装済み |
| IMP-039 | 複数行下書きの拡大編集 | 明示改行のある下書きを共有ダイアログで拡大し、編集を同期する。 | 実装済み |
| IMP-040 | 会話のMarkdown書き出し | 選択中候補とロール結果をMarkdownへ出し、共有リンクや画面画像の生成はしない。 | 実装済み |
| IMP-041 | 会話のCSV書き出し | 問い、全応答候補、ロール結果を固定列のCSVとして出し、数式セルを安全化する。 | 実装済み |
| IMP-042 | 過去会話の参照挿入 | セッションメニューから保存済み会話を出典付き32 KiB上限のテキストとしてComposerへ挿入する。過大入力は副作用なしで拒否し、明示送信前に利用者が確認・編集できる。 | 実装済み |
| IMP-043 | Open WebUI Promptの変数入力 | 最大32件の小文字変数を型宣言付きフォームで入力する。selectとcheckboxは専用WPFコントロール、その他の型は値形式を検証し、下書きにだけ展開する。取消・不正値では挿入しない。clipboard／user／geolocation等は拒否する。 | 実装済み（日時等は検証付きテキスト入力） |
| IMP-044 | Open WebUI入力文補完 | 明示操作時だけ現在の下書きを選択済みloopbackモデルへ送り、生成した末尾補完を編集可能な確認欄で提示する。確定前は下書きを変えず、下書きが変化したら破棄する。loopback通信、応答上限・finish_reason検証、1秒の要求timeout、HTTP要求取消とworker停止、鮮度状態、hidden STAのボタン配送をFake／loopbackで確認する。実デスクトップ上で閉じる操作を手動確認する統合試験は未実施。 | 実装済み（明示操作） |
| IMP-045 | セッションの未読管理 | 未読状態を永続化し、メニュー操作で切替、セッションを開いたとき既読へ戻す。未読優先順、未読表示、アクセッシブル名、活動時刻不変を確認する。 | 実装済み |
| IMP-046 | 会話の自動スクロール設定 | 自動追従を設定画面から切替・保存し、無効時は再描画後も読書位置を保つ。手動の末尾移動、設定の旧データ既定値・不正値拒否・保存失敗を検証する。 | 実装済み |
| IMP-047 | 添付文書の全文／関連箇所選択の重複評価 | Open WebUIとAnythingLLMの添付方式を調べ、明示添付が既に全文を含み、未選択資料の検索が関連箇所を返すことを確認する。実装は重複するため追加しない。 | 不採用（既存機能で充足） |
| IMP-048 | セッションのタグ完全一致検索 | `tag:<name>`で指定タグに完全一致するセッションだけを返し、`tag:none`でタグなしだけを返す。本文ファイルを読まず、モデル要求を発生させない。 | 実装済み |
| IMP-049 | セッションの状態と優先度 | セッション単位の状態・優先度をメニューから選び、一覧行とアクセッシブル名へ表示する。値を列挙値に限定し、活動時刻を変えず保存する。 | 実装済み（固定選択肢） |
| IMP-050 | 生成Artifactの対話的レンダリング | Open WebUIのHTML・SVG・JavaScript Artifact表示を調査する。生成物を実行・対話表示する機能は、既存の不活性なテキスト／成果物プレビューと安全境界を比較して採否を決める。 | 不採用（実行可能コンテンツを安全に隔離する描画基盤がない） |
| IMP-051 | 会話からの一時サイドチャット | Open WebUIの会話横断的な「side chat」を参考に、選択セッションの可視完了ターンを初期文脈とする保存されない別チャットを提供する。 | 採用（最近の文脈を保ちながら元会話を分岐・変更せず質問できる） |
| IMP-052 | プロジェクト共通エージェントプロファイル | Jan ProjectsとAssistantsのプロジェクト単位Assistant割当てを調査し、既存プロファイルのプロジェクト既定値、セッション上書き、当時の指示snapshotを実装する。 | 採用（同じプロジェクトの会話へ共通指示を再利用し、個別セッションでは上書きできる） |
| IMP-053 | セッション別生成パラメータプリセット | LM Studioのチャット別presetを参考に、既存の共有生成プリセットをセッション単位で選択・snapshot保存する。ロール要求、ターン復元、分岐、生成条件metadataまで同じ値を確認する。 | 実装済み（prompt・モデル・接続設定を重複させず、選択した生成値をセッション内で固定できる） |
| IMP-054 | Msty Prompt Libraryフォルダー取込み | 公式形式の`system.md`を全workflow role向けprompt component、`user.md`をquick requestへ変換し、既存カタログと併せて確認・編集してから一度に保存する。`refinement.md`を名前付き回答改訂テンプレートへ変換し、未対応ファイルは理由付きで報告する。Fake filesystem境界、サイズ・パス・reparse検査、取消・確定・カタログ検証、非表示STAのプロジェクトメニュー操作を確認する。 | 実装済み（文書記載のsystem/user再利用価値を既存の明示的なprompt／request層に写像。Mstyは`refinement.md`を生成済み出力の修正指示として分類するが、Ataraxiaのquick requestは新しいユーザー依頼へ挿入する機能であり、同じ意味ではない。汎用の明示回答改訂機能はIMP-064で実装したが、回答改訂カタログへ`refinement.md`を取り込み、選択・編集できる。統合検証では全389件が合格し、Msty取込み3件と非表示STA選択・編集・取消操作も通過した） |
| IMP-055 | ローカル知識検索の類似度しきい値 | Msty Knowledge Stackの類似度と取得chunk数の利用者調整、GPT4All LocalDocsのsnippet制限を調査する。Ataraxiaに既にある件数・byte・chunk上限を維持し、意味検索しきい値だけ設定可能にする。埋め込み候補の閾値前後、BM25不変、範囲外拒否、設定変更時のキャッシュ無効化をFake埋め込みで検証する。 | 実装済み（既定値0.15を保って既存検索結果を維持し、範囲0〜1で意味検索の精度・再現率と文脈量を調整できる。外部rerankerは採用しない） |
| IMP-056 | Msty Advanced Search形式の会話検索 | 全語一致を既定とし、大文字小文字を問わない独立token`OR`、引用句、語末`*`による語頭一致、`case:`の本文case-sensitive検索を追加する。上限・不正構文を拒否し、無効queryでは会話本文を読まない。従来のtitle優先、tag filter、結果順、snippet、非生成を維持するFake会話readerテストで検証する。 | 実装済み（単純部分一致から検索範囲を広げつつ、fuzzy title検索や再索引はノイズ・重複索引を避けるため追加しない） |
| IMP-058 | Open WebUI検索メタデータfilter | `tag:`、`tag:none`、プロジェクトに対応する`project:`、`pinned:`、`archived:`を全文queryと組み合わせ、メタデータで先に対象を絞る。UIを開かずFake readerでfilter一致・不一致、本文読み込みの対象、無効値拒否を確認する。 | 実装済み（フォルダー階層や共有状態は持ち込まず、Ataraxiaのプロジェクト・ローカルセッション属性へ対応付ける） |
| IMP-059 | Open WebUIの複数モデル回答比較表示 | 保存済み候補を同時に読める2列表示、応答本文の選択、確定前取消を導入する。非表示STAで本文選択・候補ID配送・未確定状態維持を検証する。 | 実装済み（追加の生成要求なしに既存候補を比較でき、次の会話へ使う一候補だけを明示選択できる） |
| IMP-064 | Mstyの回答改訂 | 最新完了依頼の選択回答と利用者が入力した改訂指示を、選択中のloopback接続へ送り、編集可能な確認後に元回答を保持した新候補として保存する。失敗応答、切詰め、不正UTF-8、上限、他接続先拒否、選択・セッション変更時の古い結果拒否、非表示STAのメニュー操作を検証する。Mstyの回答改訂とrevision切替を参考にし、作業ロール・Coreを再実行しない。 | 実装済み（回答を壊さず候補として比較・切替できる。Mstyの`refinement.md`はQuick Requestと分けた改訂用カタログに取り込み、名前付きで選択・編集できる） |

IMP-021の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` は347件合格、0件失敗。`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` は選択なし、選択後のボタン有効化、選択した安定IDの返却を非表示状態で確認した。テストカタログは352ケースを10スイートに分類した。実利用者の書き出しデータ、可視GUI表示、KoboldCppは使用していない。

IMP-022の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Claude export import selects one chat'`と全347件の`pwsh -NoProfile -File .\tests\run_tests.ps1`が合格した。全テストの終端で非表示STA WPF操作試験も合格し、選択したClaude会話IDが新規セッション作成前の検証へ届くことを確認した。

IMP-022の取込範囲はAnthropicの公開schemaではなく、LibreChatの公式なClaude取込説明とコミュニティの観測形式から限定した。Anthropic自身がexportに会話データを含み、元のアップロードファイルは含まないと案内している。[Anthropicのデータ書き出し](https://support.claude.com/en/articles/9450526-export-your-claude-data) と[LibreChatの会話入出力](https://www.librechat.ai/docs/features/import_convos)を参照。Ataraxiaは`uuid`、`name`、`chat_messages[]`、`sender`、`created_at`および`content[]`のtext blockだけを利用し、thinking/tool blocksを表示会話・LLM文脈へ複製しない。非公開形式の互換性は実データを使った検査が必要であり、合成fixture合格を実アーカイブ互換性の証明とは扱わない。

IMP-023の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` は350件合格、0件失敗。カタログは10スイート・355ケースを分類した。ChatbotUI形式認識、本文・順序、tool/model情報の非混入、不正本文拒否、選択IDを含む保存境界を合成fixtureで確認した。終端の非表示STA WPF操作も合格。KoboldCpp、外部プロセス、表示GUIは起動していない。

IMP-023の形式根拠: LibreChatはChatGPT、Claude、ChatbotUI v1およびLibreChat JSONのインポートを案内し、ChatbotUI v1のexport JSONをそのまま選択できると説明するが、ページにはJSON field schemaがない。[LibreChatの会話入出力](https://www.librechat.ai/docs/features/import_convos)を参照。Ataraxiaで用いる`version: 4`と`history[]`構造は観測形式への限定対応であり、公開仕様や実ファイル互換性を主張しない。

## IMP-064 Mstyの回答改訂

Mstyの[公式Prompt Library](https://docs.msty.app/features/prompts-library)は`refinement.md`を有効なprompt folderファイル名に含める。公式[Changelog](https://docs.msty.app/getting-started/changelog)は、事前定義promptによるAI出力のワンクリック変更と、改訂revisionの切替機能を案内する。確認できた価値は、生成後の回答をカスタム指示で改訂し、元版と改訂版を選べることである。

Ataraxiaでは、最新完了依頼の選択中回答に利用者が明示入力した指示を適用する。loopback接続だけへ送り、元回答と依頼を参照データとして区切る。改訂結果は編集可能な確認画面に置き、確定した場合だけ既存snapshotに新しい候補を保存して選択する。Coreや作業ロールを再実行しない。取消、session/turn/candidateの変更、切詰め、無効な応答では保存しない。

不採用範囲: Msty `refinement.md`をQuick Requestへ変換する方法は採らない。Quick Requestは新しい依頼本文をComposerへ入れる機能であり、選択回答を改訂する指示とは処理対象も保存結果も異なる。Mstyの`refinement.md`は独立した回答改訂カタログへ取り込み、名前付きテンプレートとして選択・編集できる。Quick Requestとの混同を避け、プロジェクト単位で保存する。

検証: 依存性注入で改訂プロンプト・選択回答・model IDがcompletionに届くこと、非loopback拒否、空／不正・過大・切詰め結果と不正UTF-8の拒否を確認する。以前の候補、非選択候補、未完了turn、新しい依頼追加後の古い結果を機械的に拒否する。非表示STAのコンテキストメニュー操作で最新完了turnだけに出現し、クリック時にentry indexと本文が保持される。`pwsh -NoProfile -File .\tests\run_tests.ps1`は386ケース合格、0件失敗。完了時に含まれる非表示STA WPF操作テストも合格し、画面とKoboldCppは起動していない。テストスイート分類検査も386ケースを10スイートに分類して合格した。

IMP-024の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` は350件合格、0件失敗。テストカタログは10スイート・355ケースを分類した。逐次形式、再帰tree、末尾終端枝の選択、添付・model・endpoint情報の非混入、循環と親欠落拒否、選択IDを含む保存境界を合成fixtureで確認した。非表示STA WPF操作も合格。KoboldCpp、外部プロセス、表示GUIは起動していない。

IMP-024の形式根拠: LibreChat公式importerは`conversationId`と`messagesTree`／`messages`から形式を識別し、再帰形式の`children`を平坦化し、逐次形式を親参照で復元する。[LibreChat公式importer](https://github.com/LibreChat-AI/LibreChat/blob/main/api/server/utils/import/importers.js)と[入出力仕様](https://www.librechat.ai/docs/features/import_convos)を参照。Ataraxiaは分岐を単一会話に順番混在させないよう、入力順で最後に現れる終端枝を選ぶ。これはLibreChatのactive-branch定義ではなく、Ataraxia側の決定的な縮約規則であり、省略枝数を記録する。

IMP-025はOpen WebUIの標準・legacy import形式を読む。`chat` wrapperがない場合はrecord自体をchat dataとして扱い、`history.currentId`から`parentId`を逆向きにたどった枝だけを採用する。元資料の標準schemaは`childrenIds`の相互参照、role、string content、Unix秒timestampを定めている。[Open WebUI公式Import & Export](https://docs.openwebui.com/features/chat-conversations/data-controls/import-export/)を参照。branch以外のchat設定やファイルIDは移さない。タグ・固定・アーカイブ状態は既存セッション属性へ写し、合成fixtureで型と上限を確認する。実データで形式差を確認していない点を残す。

IMP-025の検証証拠: `pwsh -File .\tests\run_tests.ps1` は354件合格、0件失敗。カタログは10スイート・359ケースを分類した。標準／legacy形式、currentIdの枝選択、timestamp、対応タグ・pin・archiveの分離保存、タグ形式と状態型の拒否、session metadataの保存失敗後に新規sessionだけを除去すること、chat設定・添付・inactive branchの本文への非混入、親子不整合の拒否を合成fixtureで確認した。非表示STA WPF操作も合格。KoboldCpp、外部プロセス、表示GUIは起動していない。

IMP-026の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` は350件合格、0件失敗し、内部の非表示STA操作も合格した。`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` でプロジェクトメニュー項目と操作ポート登録を確認した。単一Prompt／配列、任意の`/`、外部metadata無視、重複command・空本文拒否、上限、既存commandの保持、確認キャンセル時の無保存、レビュー後保存をFakeデータで検証した。Open WebUI公式資料が定めるexport/import fieldは`command`、`name`、`content`である。[Open WebUI Workspace Prompts](https://docs.openwebui.com/features/workspace/prompts/) を参照。実利用者のexport JSONや表示GUI、KoboldCppは使用していない。

IMP-027の形式調査は[Open WebUI Workspace Models](https://docs.openwebui.com/features/workspace/models/)および公式の[model schema](https://github.com/open-webui/open-webui/blob/main/backend/open_webui/models/models.py)を参照した。Ataraxiaが移すのは`temperature`、`top_p`、`top_k`、`max_tokens`、`seed`、`stop`、`presence_penalty`、`frequency_penalty`に限る。接続情報・役割指示・ツール・知識・権限は異なる実行意味を持つため互換presetへ合成しない。

IMP-027の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` は351件合格、0件失敗。カタログは10スイート・356ケースを分類し、非表示STA WPF操作も合格した。合成モデルJSONで互換sampling値、system prompt・model ID・tools等の除外、取消時非保存、保存後の有効preset不変、GUI actionと共有SVGボタンのイベント配送を確認した。異常範囲・不正レビュー値も既存モデルパラメーター検証経路で拒否する。実モデル設定、表示GUI、KoboldCppは使用していない。

IMP-028はOpen WebUIのWorkspace Skills export/importを調査した。同製品はSkill JSON、ZIP、`.skill`、Markdown、フォルダーを扱い、Skill本体にMarkdownの`SKILL.md`と補助ファイルを持てる。Ataraxiaの作業プロフィールに移すのは本文指示と名前・説明だけとし、コード・参照資料・画像、実行能力、権限、active状態、共有設定、オンデマンド読み込み機能は移植しない。[Open WebUI Skills](https://docs.openwebui.com/features/workspace/skills/)と[公式Skill export／import実装](https://github.com/open-webui/open-webui/blob/main/backend/open_webui/routers/skills.py)、[Skill package parser](https://github.com/open-webui/open-webui/blob/main/backend/open_webui/utils/skill_files.py)を参照。

IMP-028の検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` は352件合格、0件失敗。カタログは10スイート・357ケースを分類し、非表示STA WPF操作も合格した。合成JSONで複数Skill、旧`content`、YAML frontmatter、補助ファイル・metadata・権限の除外、重複ID、SKILL.md欠落・バイナリ、unsafe file path、指示上限、レビュー取消、保存、レビューID差替え拒否、active default維持を確認した。セッションメニューから対象セッションを保つ操作配送も確認した。実Skill、表示GUI、KoboldCppは使用していない。

IMP-011以降は各先行機能と独立して安全な最小構成を再評価する。既存実装との重複が判明した場合は追加実装を中止し、現行機能が要件相当の利用者操作を満たす証拠をこの表に記録する。Coreワークフロー凍結を変更する設計、保存形式、プロンプト契約には手を加えない。

IMP-011はSearXNGの公式JSON検索APIに合わせた。SearXNGは`/search`へ`q`と`format=json`を渡すAPIを提供するが、JSON形式はサーバー設定で無効にできるため、利用者がJSONを有効にした自身のインスタンスを登録する。[SearXNG Search API](https://docs.searxng.org/dev/search_api.html)を参照。検索は外部HTTPSまたはループバックHTTPだけを許可し、検索要求のリダイレクトを拒否する。ページ本文を読む操作は検索結果を1件だけ選んだ場合に明示でき、公開HTTPS URL以外を拒否する。接続先DNSの全アドレスを公開範囲と確認してから同じ解決済みIPへ接続し、リダイレクトなし、12秒、1 MiBの応答上限を適用する。HTMLの実行可能要素等を除去して最大20,000文字の本文へ変換し、出典URLと未検証の注意を付けた読取専用プレビューを表示する。利用者が追加を選んだ後だけComposerへ挿入し、モデルへ自動送信・検証済み引用表示・通常会話での通信は行わない。

IMP-012の実Windows Credential Manager試験は通常のMock試験から分離し、`pwsh -NoProfile -File .\tests\run_windows_credential_vault_integration.ps1`で明示実行する。GUID付きの専用targetを使い、既存値がないことを先に読み取り確認してから試験用値を書き、読戻し、削除、削除後の不存在を検証する。失敗時も同一targetだけを後始末し、後始末不能ならtarget hashを報告する。現在の制限ホストでは試験前の読取と`CredEnumerate`がWin32 error 5（アクセス拒否）になったため、明示試験は書込み前に停止した。別途行った初回の一時ラウンドトリップでは削除もアクセス拒否となり、試験値が保存されたか、削除できたかを確認できていない。実保管庫の動作は未検証として扱う。

IMP-020はMCPのHTTP認可仕様に従い、Protected Resource Metadataから認可サーバーを発見し、OAuth 2.1に適合した認可要求でPKCEとstateを使う。[MCP Authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) は、Protected Resource Metadataと認可サーバーメタデータ発見、loopback redirect、S256 PKCE、Resource Indicators、issuer/state関連の検査を定める。RFC 8414はissuerのpathを含むwell-known URL生成とmetadata issuerの完全一致を規定する。[RFC 8414](https://datatracker.ietf.org/doc/html/rfc8414) を参照する。token失効は[RFC 7009](https://www.rfc-editor.org/rfc/rfc7009.html)に従い、公開client IDとform bodyを使ってrefresh/access tokenをrevokeする。LibreChatのMCP機能も利用者が明示的にOAuth接続し、接続先ごとに認証状態を管理する。[LibreChat MCP](https://www.librechat.ai/docs/features/mcp) を機能比較の参照にする。OAuth認可画面を開く操作は利用者が明示して開始し、MCPツールの個別実行承認を置き換えない。stdio transportは別の資格情報境界と外部プロセス管理を要するため、この縦切りへ含めない。

実装済みのOAuth処理はURL／メタデータ検証、Authorization Code／refresh token交換、認可ライフサイクル制御、実loopback listenerでのcallback受理、client ID・endpoint別の資格情報保管と期限前更新、refresh/access token失効、MCP Authorizationヘッダー供給までを含む。設定画面から公開client IDと任意scopeを指定して認可を明示開始し、metadata discoveryとブラウザー起動は別Runspace、loopback callbackはDispatcherTimerで待つ。キャンセル時は生成直後の操作ハンドルからlistenerを停止する。成功後は公開client IDをサーバー設定へ保存し、MCP実行WorkerがBearerまたはOAuth transportを選ぶ。Credential Managerへ保存するrecordはASCII base64url envelopeで4 KiB以内に制限し、復号時にclientとendpointの完全一致を確認する。token交換時刻は呼出し単位で注入し、更新後にrefresh tokenが省略された場合は既存値を維持する。Authorization Server MetadataとOIDC discoveryをissuer起点で取得し、issuer完全一致、Authorization Code対応、PKCE S256対応、安全なendpoint、応答サイズとredirect拒否を検証する。認可URLにはclient ID、state、PKCE、Resource Indicator、loopback callbackを束縛する。実HTTP adapterはapplication/x-www-form-urlencodedとJSON応答だけを扱い、HTTPS（HTTPはloopbackだけ）、redirect無効、既定credentialなし、要求・応答64 KiB上限と全体timeoutを適用する。token bodyはログへ出さず、transport経由のaccess tokenはMCP Authorizationヘッダーだけへ渡す。失効はdiscoveryで検証済みのendpointへRFC 7009 formを送り、refresh tokenとaccess token双方のHTTP 200を確認した後にだけローカル資格情報を削除する。認可トランザクションは短命・単回使用で、callback成功・拒否・期限切れのいずれでもlistenerを閉じ、PKCE verifierを完了後に破棄する。専用の`pwsh -NoProfile -File .\tests\run_mcp_oauth_loopback_integration.ps1`は127.0.0.1の一時socketのみで実行し、callbackの不正path・Host・HTTP method・過大header・遅延header拒否、metadata GET、PKCE form token交換を確認する。この統合テストは通常テストから分離し、外部provider・ブラウザー・表示GUI・KoboldCppは起動しない。実provider認可とWindows Credential Manager実書込みは未確認。

IMP-007は、実行中に送信した依頼をセッション単位の揮発FIFO Queueへ追加し、各依頼を結合せず順番に処理する。依頼追加時に対象セッション、添付、参照ファイルのSHA256を固定し、編集・削除は選択した未送信項目だけへ適用する。通常の依頼トランザクションが保存された時点でQueue項目を確認応答し、失敗時は未送信依頼を保持する。前項の成功時だけ次項目を自動送信し、セッション切替、編集中の下書き、保留ダイアログ、失敗・停止では自動送信しない。終了時は未送信件数を示して破棄確認する。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` が345件合格し、内部でSTAの非表示WPF入力イベントを実行した。`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` は350件を10スイートへ分類した。`pwsh -NoProfile -File .\tests\run_launcher_smoke.ps1` はGUIウィンドウとKoboldCppを起動せず初期化経路を確認する。実モデルを使う性能・生成試験はこのQueueの状態管理を検証する条件ではないため未実施。

IMP-020の検証証拠: `pwsh -File .\tests\run_tests.ps1 -NamePattern 'MCP'` は16件合格し、認可・資格情報・token更新・設定保持・OAuth transport選択・解除用client ID消去をFake依存で確認した。`pwsh -STA -File .\tests\run_wpf_control_tests.ps1` は非表示WPFで接続開始、待機、callback完了、取消、保存済みgrantの解除確認・成功・拒否・資格情報なし時の非表示を確認した。通常テスト一式は354件合格、失敗0件で、テストカタログは388ケースを10スイートへ分類した。専用loopback統合試験はcallback検査、実HTTP metadata GET、PKCE token交換を合格した。実OAuth providerとWindows Credential Manager書込みは未確認。

IMP-008は最新完了依頼のコンテキストメニューから開始し、利用者が選んだ2〜4件のローカル接続プロファイルへ同一プロンプトを並列送信する。成功した完全な回答は、候補固有のReporter状態を持つ改ざん検査付きターンスナップショットへ保存する。候補作成中はライブ作業状態を変更せず、作成後に元候補を再選択する。次ターンへ渡す回答・状態は利用者が候補を切り替えた場合のみ更新される。Coreと作業ロールは再実行しない。比較処理は実際のモデル要求に依存しないFake Runner契約テスト、Profile選択と最新依頼メニューの非表示STAイベントテスト、候補保存・選択復元テストで検証する。

## IMP-059 Open WebUI複数モデル回答の並列表示

[Open WebUIの複数モデル会話](https://docs.openwebui.com/features/chat-conversations/chat-features/multi-model-chats/)は、複数モデルの応答を並列列で表示し、次の会話には利用者が選択した1応答だけを渡す。Ataraxiaは比較回答を候補として安全に保存し切替できたが、画面上では一度に1候補しか表示せず、モデル間の直接比較には候補を往復する必要があった。

採用: 既存候補を読み取り専用の2列カードに表示し、モデル名・応答時間・選択可能な回答本文を同時に確認できるようにした。選択中候補を初期選択し、確定操作の前は会話と作業状態を変更しない。確定後の候補選択は既存のsnapshot復元経路に通す。最新完了ターンとインポート済み応答候補のメニューから明示的に開く。表示用にモデル要求・Core・作業ロールを再実行しない。

不採用・範囲: Open WebUIのMoA応答統合は、複数回答を別のLLMへ渡して新しい回答へ書き換えるため、単なる表示・選択と異なる意味変換と追加生成コストを伴う。今回の縦切りには含めず、利用者が統合内容を確認する明示操作、根拠の追跡、統合失敗時の保持を含めて独立に評価する。表示では内容を要約・評価・順位付けしない。

検証: Open WebUI公式資料の並列表示と単一回答選択を照合した。非表示STAで候補カード、選択可能な読み取り専用テキスト、初期候補、別候補選択、確定後の候補ID、キャンセル時の選択破棄、メニューからの項目ID・本文配送を確認した。通常suiteでは表示actionのローカライズ接続も確認し、KoboldCpp・表示GUIは起動しない。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` が315件合格、`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` が非表示WPFで合格、`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` が320ケースを10スイートに分類、`pwsh -NoProfile -File .\tests\run_launcher_smoke.ps1` がウィンドウとKoboldCppを起動せず合格した。実ローカルモデル比較の生成品質・所要時間は未確認であり、この結果から一般的な生成品質を主張しない。

IMP-009はOpen WebUIの追跡質問候補に相当する操作を移植する。Open WebUIは回答後に候補を生成し、候補をクリックした際に入力欄へ挿入する方法と即時送信する方法を設定できる。Ataraxiaは回答に付随する「明示操作のみ」の候補生成を採り、選択テキストをComposerへ入れるまで送信しない。参考文脈は選択中のローカルモデルに送る最新依頼と選択済み回答に限る。未採用候補を会話、タスク状態、ワークフローへ保存しない。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1` が317件合格、`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` が候補選択・明示挿入・最新依頼メニューのクリックを非表示WPFで合格、`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` が322ケースを10スイートに分類した。`pwsh -NoProfile -File .\tests\run_launcher_smoke.ps1` もウィンドウとKoboldCppを起動せず合格した。GUI統合テストと実ローカルモデルによる候補品質・所要時間は未確認である。調査元: [Open WebUI Follow-Up Prompts](https://docs.openwebui.com/features/chat-conversations/chat-features/follow-up-prompts/)。

IMP-014はLibreChatの「Add to chat」を参考に、ユーザー依頼、ロール結果、Reporter最終回答から選択した抜粋をComposerへ引用として追加する。各行にMarkdown引用記号を付け、挿入先の選択範囲だけを置き換えて前後の下書きを保持する。1回1500文字までとし、空選択・上限超過時は操作を無効にする。メニューを選択しただけでは何も起きず、挿入後も送信・会話保存・実行を行わない。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Conversation quote insertion preserves draft text'` が複数行整形、下書き前後・選択範囲の保持、空・過大入力の拒否をFake値で確認した。`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` はGUIウィンドウを表示せず、ユーザー依頼、ロール結果、独立最終回答から選択文字列を配送し、選択解除・上限超過・選択変更・未実行状態を検証した。モデル呼び出しは行わない。調査元: [LibreChat Message Actions — Quote excerpts](https://www.librechat.ai/docs/features/message_actions)。

IMP-015はLibreChatの保存Prompt履歴とOpen WebUI Workspace Promptの変更履歴を参考に、プロジェクト／セッション共通プロンプトとロール別部品の名前付きスナップショットを追加した。各スコープで名前を一意にし、最大50版、1版あたり64部品に制限する。メニューで`+版名`を入力すると現状を保存し、既存名を入力すると確認後に復元する。復元対象は共通プロンプトと部品だけで、会話本文やタスク成果物を複製しない。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Named prompt versions are scoped'` が実ファイルの保存・変更後復元、無関係メタデータの維持、重複名拒否、別スコープを偽装した破損データ拒否を確認した。`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1` はメニュー要素と操作ルートを非表示WPFで確認する。モデルやKoboldCppは使用しない。調査元: [LibreChat Prompts](https://www.librechat.ai/docs/features/prompts)、[Open WebUI Workspace Prompts](https://docs.openwebui.com/features/workspace/prompts/)。

LibreChatは応答下の賛否評価を提供し、設定で表示を制御できる。Ataraxiaは評価を外部分析へ送らず、選択中の応答候補にローカル保存する。候補IDを保存対象に含めるため、同じ依頼の比較回答ごとに独立した評価となる。評価操作と保存形式はFake Store・非表示STAイベントで確認し、実モデルは呼び出さない。調査元: [LibreChat interface feedback](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/interface)、[LibreChat message feedback scores](https://www.librechat.ai/docs/configuration/langfuse)。

IMP-013はLibreChatの一時会話を参考に、セッション・タスク・ワークスペースを作らないメモリ専用会話として実装した。選択中のローカルモデルへ非同期HTTPを送り、リダイレクトを禁止し、ループバック以外の送信先を計画段階で拒否する。Core、ツール、添付、通常会話保存は通らない。回答は選択可能な読取専用テキストで表示し、失敗時は依頼を下書きへ戻す。終了時は通信を取消して画面と状態を消す。

検証証拠: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Temporary chat'` がFake完了応答・失敗・非ループバック拒否・文脈上限・GUI接続契約を2件合格した。`pwsh -NoProfile -STA -File .\tests\run_wpf_control_tests.ps1` は非表示STAで送信、重複送信防止、回答の読取専用選択表示、失敗時の下書き保持、閉じる時の取消とメモリ状態破棄を合格した。`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1` は335件を10スイートに分類した。会話スイートは一時会話を含む96件が合格したが、既存の「Workspace artifact preview reads exact content from the completed session snapshot」1件が一時パスのアクセス拒否で失敗した。GUIウィンドウ、KoboldCpp、外部プロセスは起動していない。

## IMP-029 Open WebUI Notesの知識メモ取込み

Open WebUIのNotesは`.txt`／`.md`／`.pdf`へ書き出せ、Markdownはページ見出しを保持し、PDFには画像も含められる。Knowledge Baseは管理者が`.txt`化したファイルを含むZIPで書き出せる。Ataraxiaは単一のMarkdown／text／PDF Notesを、既存のPdfPig抽出Adapterを介してプロジェクト知識メモへ確認・編集後に取り込む。PDF原本は4 MiB、抽出文は16 KiB、ページ数は512までとし、ページ順・番号を本文へ保持する。テキスト層のないPDFは拒否する。ZIP内ではOpen WebUIのエクスポート形式に合わせて`.txt`だけを受け付け、PDF項目は一覧に示して無視する。圧縮ファイル16 MiB、ZIP項目128、テキストメモ64件、各16 KiB、合計256 KiBの上限とUTF-8検査を設け、ZIPは展開せず処理する。取消時は保存せず、重複IDは拒否する。PDF内画像、OCR、非テキスト添付、Notesのページ構造以外のメタデータ、共有・タグ・添付情報は取り込まない。根拠: [Open WebUI Notes](https://docs.openwebui.com/features/notes/) と [Knowledge Bases and Document Chat](https://docs.openwebui.com/features/workspace/knowledge/)。

`pwsh -File .\tests\run_tests.ps1 -NamePattern 'Open WebUI exported notes'` でMarkdown・テキスト・複数ページPDF・Knowledge ZIP、ページ番号、PDF抽出Adapterへのサイズ上限、破損ヘッダー・テキストのないPDF・抽出超過・入力超過の拒否、非対応項目表示、既定起動語、レビュー後保存、取消、重複拒否、プロジェクトメニューとローカライズを確認する。PDF抽出動作は注入Adapterで決定的に検証し、共通のPdfPig抽出処理は別のPDFテキスト抽出テストでも検証する。データは合成ファイルのみ。可視GUI、KoboldCpp、外部モデルは使用しない。

検証証拠: `Open WebUI exported notes`はFake抽出Adapterを使う正常・拒否経路と、PdfPigでメモリ内生成した実PDFの取込み・ページ番号を確認した。`pwsh -File .\tests\run_tests.ps1`は354件合格・失敗0件で、非表示STA操作試験も合格した。単独実行の`pwsh -STA -File .\tests\run_wpf_control_tests.ps1`もウィンドウを表示せず合格した。全テストでKoboldCpp・実外部モデルは起動していない。

## IMP-030 MCP stdio transport

Janは`STDIO`／HTTP／SSEのtransportを設定し、LibreChatはstdio serverへ`command`、`args`、`env`を渡せる。一方Open WebUIのnative MCPはStreamable HTTPに限り、stdioは別proxyへ任せる。ローカルデスクトップではstdioの利用価値がある一方、許可されたMCP serverはローカルコマンドを実行できる。Ataraxiaは利用者がMCP設定で任意コマンド名を登録できる方式を採らず、既存Harnessに登録されたcommand IDと、その引数正規表現を参照する。子プロセスにはPATH、PATHEXT、SYSTEMROOT、WINDIR、一時フォルダー、ユーザーprofile等の固定allowlistだけを渡し、親プロセスにある未指定のtoken・API keyなどを継承しない。MCP C# SDKの資料は、全面継承で親側のcloud credentialを子へ漏らす危険を示し、継承の無効化と限定環境を勧める。[公式SDK transport資料](https://csharp.sdk.modelcontextprotocol.io/v1/concepts/transports/transports.html)

採用: `environment_variable_names`へ最大16個の環境名だけを指定し、値はAtaraxia起動時の環境から取得する。予約済み起動名、未設定名、重複名、1値4 KiBまたは合計16 KiBを超える値はプロセス開始前に拒否する。値を設定ファイル、ログ、監査情報へ書かない。拒否: MCP設定JSONへの直接の`env: {name: value}`保存は秘密値が平文設定へ混ざるため行わず、`.env`等の自動読取は許可していない作業ファイルへの追加アクセスを生むため行わない。選択した名前の値は該当stdio processから読めるため、利用者がそのserverを信頼する場合だけ明示する。ツール呼出しは引き続き毎回確認し、プロセスは操作単位で起動・停止する。

JSONLのbounded reader、request ID、initialize negotiation、notification、tools/list・tools/call、期限超過、JSON不正、process終了を通常テストのFake Process Portで検証する。非同期GUI workerは操作終了・失敗・取消時にdisposeする。実プロセス境界は分離した明示統合試験に限定し、repository内のテスト専用stdio serverだけを起動する。調査元: [Jan MCP Servers](https://docs.jan.ai/desktop/integrations/mcp-servers)、[LibreChat MCP server configuration](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/mcp_servers)、[Open WebUI MCP transports](https://docs.openwebui.com/features/extensibility/mcp/)、[MCP C# SDK stdio環境継承](https://csharp.sdk.modelcontextprotocol.io/v1/concepts/transports/transports.html)。SDK資料は環境変数の全面継承でAWS・GitHub・OpenAI等の秘密が子プロセスへ漏れるリスクを明記し、継承無効とcurated allowlistを推奨する。

検証証拠: MCP契約テストでHarness許可コマンドの再検証、拒否時に起動しないこと、JSONL handshake・通知・request ID・探索・呼出し・不正応答・Fake process取消を確認した。ProcessStartInfoの環境構築テストでは、合成秘密変数を排除することを確認した。`pwsh -File .\tests\run_mcp_stdio_process_integration.ps1`は明示した合成秘密変数だけをテスト子プロセスへ渡し、別の未指定合成秘密変数を除外すること、`initialize`・`tools/list`・`tools/call`と非同期取消後の子プロセス終了を確認した。`pwsh -NoProfile -File .\tests\run_tests.ps1`は389件合格・0件失敗、`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1`は389ケースを10スイートへ分類して合格した。KoboldCpp、GUIウィンドウ、実MCPサーバー、ネットワークは使用していない。

## IMP-031 MCP resources/list・resources/read

Open WebUIの公式MCP資料は、MCP Apps内でサーバーのresourcesを一覧・閲覧できると説明する。一般チャットから使える独立resource browserがあるとは確認できていない。MCP Appsはsandbox iframeでHTML/JavaScriptを実行する仕組みであり、明示的な確認と別の描画環境を持つ。Ataraxiaでは任意のHTML/JavaScript描画を共通WPF templateへ取り込まず、resourceをテキストとして明示的に読む機能を移植する。GUIはサーバーを選択し、リソース一覧を取得し、選択した本文を読み取り専用で表示する。明示挿入時にだけ未検証の外部データとしてcomposerへ渡す。ページング、URI重複拒否、応答URI一致、テキストサイズ上限を持つ。resource template、blob/image resource、任意Webリンクを開く操作は未採用または未実装である。任意のresource URIへ直接アクセスせず、選択済みサーバーのMCP `resources/read`だけを呼び出す。

検証: MCP契約テストでresource一覧のページング、重複URI・空名の拒否、要求URIと応答URIの照合、本文上限、非同期workerの破棄をFake transportで確認した。非表示STA WPFテストで発見・選択・読込・読み取り専用プレビュー・明示挿入をエミュレーションした。`pwsh -NoProfile -File .\tests\run_mcp_resources_loopback_integration.ps1`は本番Streamable HTTP transportから分離TCP listenerへ実際にloopback接続し、`resources/list`と`resources/read`のHTTP・JSON-RPC交換を確認する。いずれもKoboldCppや画面表示を使わない。類似製品の出典: [Open WebUI MCP documentation](https://docs.openwebui.com/features/extensibility/mcp/)。Open WebUIの該当箇所が説明するのはMCP Apps内のresource閲覧であり、一般MCP UIの挙動とは区別する。

## IMP-033 MCP Prompt templates

JanはMCPのtools、resources、promptsを異なる能力として紹介し、MCP server設定資料ではstdio・HTTP・SSEと利用者管理の接続設定を説明する。MCP promptsは名前と引数を使って取得する人間向けmessage templateとして扱う。これらは他製品・プロトコルの事実であり、Ataraxiaでも同じUIや保存方式が必要という意味ではない。出典: [Jan MCP](https://docs.jan.ai/desktop/mcp)、[Jan MCP server設定](https://docs.jan.ai/desktop/integrations/mcp-servers)、[MCP TypeScript SDK prompts](https://ts.sdk.modelcontextprotocol.io/v2/servers/prompts)。

採用した機能は、MCP serverからprompt catalogを取得し、JSON引数schemaを表示・検証し、選択したpromptを取得して確認することである。結果は読み取り専用で表示し、「未検証の外部データ」としてComposerへ挿入する操作を利用者に要求する。出力は`user`または`assistant` roleのtext contentに限定し、`system` role、画像、埋込みresource、過大・不正な応答、未宣言引数を拒否する。取得したtemplateを会話system promptへ昇格させたり、モデル応答から自動実行したりしない。

不採用理由: system roleの自動受入れはモデル指示境界へ外部入力を暗黙に混ぜる。画像やresource埋込みはこの画面で安全にプレビュー・確認する型がなく、テキスト限定契約を越える。server・prompt単位の永続信頼や自動実行は毎回の利用者選択を失わせる。MCP serverのenv/OAuth設定拡張はこの機能に必須でなく、継承環境や資格情報の追加露出を生みうるため今回導入しない。

検証: `run_tests.ps1`のFake transportで`prompts/list`・ページング・`prompts/get`・引数・拒否形を確認し、`run_wpf_control_tests.ps1`で非表示STA上のボタンイベント、必須引数エラー、読取専用表示、明示挿入、終了時cancelを確認する。KoboldCppは起動しない。loopbackまたは実MCP serverとの通信は未確認。

## IMP-034 回答コードブロックのコピー

Open WebUIのCommunity pluginsには、回答からfenced code blockを抽出し、対応言語の拡張子を付けてblockごとにダウンロードする機能がある。これは独立pluginの機能であり、すべてのOpen WebUI導入環境に含まれる標準操作とは限らない。出典: [Open WebUI Community Plugins](https://docs.openwebui.com/features/extensibility/community/)。

Ataraxiaでは回答（作業ロール結果、報告者要約、最終回答）のコンテキストメニューから「コードブロックをコピー」を提供する。3つのbacktickで囲まれた完全なfenceを最大64件、最大1 Mi文字の回答本文から抽出し、合計256 Ki文字以内でクリップボードへ元順序のまま連結する。前後の文章、fence記号、言語タグは含めない。未完了fenceを部分コピーしない。コピーはデータを実行・保存・送信せず、コード識別子や拡張子を推測しない。

不採用理由: 拡張子付きファイルの自動生成は、出力先・同名衝突・既存ファイル上書きの追加判断を必要とする。今回の需要はコードを持ち出す操作で満たせるため、明示的な保存先選択UIを持たない自動ファイル生成は採用しない。安全なコピー上限を超える回答ではメニュー項目を表示せず、本文全体のコピーは既存操作を維持する。

検証: `run_tests.ps1`のFake clipboard契約テストで抽出順序、余分な文章の除外、未完了fenceの拒否、件数・長さ上限を確認する。通常のGUIコントロールテストで質問・回答メニューの名前スコープと共有Adapter経由の操作を維持する。実クリップボード、GUI表示、KoboldCppは使わない。

## IMP-035 MCP resource template

MCPの公式SDKは、固定URIの`resources/list`とは別に、URI変数を持つ`resources/templates/list`を提供する。テンプレート一覧はページング可能で、変数値はクライアントから渡される。MCPサーバー側は変数をファイルパス等へ使う場合に境界検証する必要がある。出典: [MCP TypeScript SDK Resources](https://ts.sdk.modelcontextprotocol.io/v2/servers/resources)、[MCP Python SDK Resources](https://py.sdk.modelcontextprotocol.io/servers/resources/)。

Ataraxiaではテンプレート一覧取得、ページング、重複検出、最大8個の単純な`{name}`変数の解析、個別URI path segmentとしての値展開を実装した。空値、区切り文字、制御文字、過大値、不正・重複変数、URI template演算子は拒否する。展開結果は既存の選択済みMCP serverへの`resources/read`に渡せるURI descriptorとなる。

不採用理由: MCP templateのschemaは`resources/templates/list`で規定されないため、server固有のschemaを推測して入力検証を加えることはしない。変数名から文字列欄を作り、共通のURI境界規則で検査する。RFC 6570の予約文字展開や複数セグメント展開は、利用者が意図しないURI範囲への読取につながるため未対応とする。blob/imageは共通WPF templateで安全に確認できず、HTML/JavaScriptや任意外部URIの起動は表示・実行境界を増やすため対象外。

検証: 単体契約テストでテンプレート解析、Unicode/予約文字のpath segment encoding、区切り文字拒否、不正形式拒否、cursor paginationをFake transportで確認する。非表示STAテストで、テンプレート発見、変数入力、具体URIのレビュー、読取、明示挿入を確認する。serverがmethod not foundで応答した場合は固定resourceの利用を維持する。`pwsh -NoProfile -File .\tests\run_mcp_resources_loopback_integration.ps1`は本番Streamable HTTP transportを通るため明示実行に分離する。

状態: 機能実装済み、loopback transportの安定性は未確認。loopback許可を対象`pwsh`起動時から指定した複数の単独実行で合格と失敗の両方を観測した。失敗時はfixtureが完全な要求本文を受信し応答byteを書き送った記録を残す一方、製品HTTP応答streamの読み取りが接続resetで失敗した。fixtureの個別ポート探査と再bindをなくし、response送信後に相手の正常closeを待つ診断を追加した後も失敗が再発したため、fixtureのポート競合だけでは説明できない。OS error codeやsocket拒否文は取得できておらず、製品transportと実行環境のどちらが根因か未確定である。単独成功を安定性の証拠とせず、loopback接続を含む機能の受入れは保留する。通常の`run_tests.ps1`は389件合格・失敗0件で、loopback統合テストは含まない。KoboldCpp、外部接続、実MCP server、GUI表示は使っていない。

## IMP-036 Composer文章比較

Open WebUI公式のChat Featuresは、Composerの現在文と「Proposed revision」を左右に表示し、差分を比較してから案を入力欄に戻す「Compare Text」を提供する。比較はチャット入力、Skill・Prompt編集、モデルのsystem prompt編集から開けると記載される。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaでは、Composerの現在文と利用者が入力した変更案を行単位で比較し、削除行に`−`、追加行に`+`を付け、2列で表示する。比較後に案を編集したら古い比較結果を破棄し、再比較まで入力欄への適用を無効にする。明示適用後も送信・保存・エージェント実行はしない。差分計算は通信を使わず、各入力65,536文字・512行、表示2,048行に制限する。

不採用理由: Open WebUIのSkill、Prompt、モデル設定にまたがる編集入口はAtaraxiaでは同一の編集状態や保存責任を持たないため、今回はComposerだけに提供する。比較にLLMを使うと入力を送信し、追加計算と意味解釈を発生させるため、機械的な行差分に限定する。自動適用や即時送信は利用者のレビュー段階を飛ばすため行わない。

検証: 差分モデルの通常テストで同一行・追加・削除・入力上限を確認する。非表示STA WPFテストで左右の編集欄、2列差分、削除・追加マーカー、比較後編集時の適用無効化、明示適用を確認する。KoboldCpp・ネットワーク・表示GUIは使わない。

## IMP-037 会話分岐マップ

Open WebUIのChat Overviewは会話の各メッセージをカードにし、再生成や編集による枝を線で結び、カード選択でその枝へ切り替える。拡大縮小、全体表示、縦横配置、現在枝固定、応答のお気に入りも提供すると公式資料に記載される。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaは会話分岐を複製したセッションとして保存し、セッションメタデータの`parent_session_id`で親子関係を示す。既存の分岐ナビゲーションは一覧から切替できるが、複数の子孫・兄弟を一度に見渡す表示はなかった。親子関係のある同一分岐群を階層ツリーで表示し、現在のセッションを識別して別セッションへ明示切替できる「会話マップ」を採用した。ツリーはセッション索引の親子関係だけを使い、本文を再読込しない。

不採用理由: Open WebUIのメッセージカード、線分、ズーム、レイアウト切替、現在枝固定は、メッセージごとに分岐が保持される単一会話グラフ向けのUIである。Ataraxiaでは分岐を独立セッションとしてファイルと作業状態ごと複製するため、同じ表示をそのまま導入すると別セッションの作業状態とメッセージ枝を混同させる。応答のお気に入りはAtaraxiaで既に候補単位に保存・検索できるため、別のマップ内状態として複製しない。現時点ではセッション分岐ツリーを提供し、メッセージ単位の全枝グラフはデータ表現の意味が一致しないため採用しない。

検証: 分岐モデルのテストで親・兄弟・子孫・現在セッションの階層を確認し、無関係なセッションと循環関係を除外する。非表示STA WPFテストで階層ツリー、現在セッションの切替禁止、別枝選択による明示遷移を確認する。KoboldCppと表示GUIは起動しない。

## IMP-038 セッション行のホバープレビュー

Open WebUIのChat Featuresにある「Sidebar Hover Previews」は、sidebarの会話行にカーソルを置くと直近メッセージの小さなプレビューを開き、ヘッダーにturn数を表示すると説明している。タッチ画面ではpointerがないため表示しない。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaのプロジェクト、最近、検索、アーカイブ各セッション行にhover previewを追加する。Tooltipを開いた時だけ注入済みの会話Readerを通してconversation JSONを読み、直近2ターンからクエリ本文と選択中応答候補を最大960文字で表示する。抽出関数は純粋で、呼出し、保存、履歴更新、ログ記録をしない。共通Tooltipの右側配置を使い、表示対象の行と重ならない。読み込み失敗・本文なしはローカライズ済みの簡潔な状態を示す。

不採用理由: プレビューから送信、編集、候補変更、作業状態の復元は行わない。会話行をhoverしただけで履歴を変更する動作は暗黙の副作用になるため追加しない。自動生成要約や追加AI呼出しも、遅延・資源消費・意味的な情報変形を生むため不要とした。Tooltip内容の本文を保持するキャッシュは設けず、次のhoverでは最新の保存内容を読み直す。

検証: 純粋モデルテストで最新ターン、選択中応答候補、不正入力、文字数上限を確認する。非表示STAテストでセッションTooltipを実体化し、注入Reader、右側配置、描画内容、Window非表示を確認する。KoboldCpp、モデル、ネットワークは使わない。

## IMP-039 複数行下書きの拡大編集

Open WebUIのChat Featuresは、入力欄に明示的な2行目ができたときに拡大ボタンを出し、全高エディターを開く「Expand the Message Box」を記載する。単一の長い行が折り返されただけではボタンを表示しない。開いた編集内容は入力欄へ入力中に同期され、閉じても下書きに残る。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaは通常の入力欄の複数行自動拡張を維持したまま、明示的な改行がある場合に拡大編集ボタンを表示する。操作するとプロジェクト共通のダイアログテンプレート内に複数行エディターを開き、編集のたびに現在の入力欄へ反映する。閉じる・Escape・ダイアログ外の閉じる操作は送信や保存をせず、下書きを保持する。改行の有無は純粋な判定関数で決め、文章の意味判定をモデルへ委ねない。

不採用理由: 入力欄の通常表示を常時全画面化する方式は、会話を読みながら短い依頼を入力する通常フローに必要ない。自動送信、別下書きの作成、閉じるときの破棄確認、ドラフトのファイル保存は、参照機能に含まれないか既存の操作より状態を増やすため採用しない。独自のダイアログ外観も共通テンプレート方針に反するため使わない。

検証: 純粋関数テストで空行を含む改行、単一行、折返し相当の長文を判別する。非表示STA WPFテストで複数行入力のコールバック反映、共有ダイアログ、アクセシブルな名前、閉じる操作を確認する。KoboldCpp・外部プロセス・表示GUIは使わない。
## IMP-040 会話のMarkdown書き出し

LibreChat公式資料は、会話1件ずつをMarkdown、text、JSON、CSV、PNG画像へ書き出せると説明し、Markdownを標準の読みやすい記録形式として挙げている。JSONとCSVは全分岐を出力できるが、Markdown・text・画像は現在表示中の枝だけを対象とする。出典: [LibreChat Import and Export Conversations](https://www.librechat.ai/docs/features/import_convos)。

AtaraxiaにはJSON、JSONL、プレーンテキストのクリップボード／ファイル出力がある。Markdown形式を追加し、選択中の応答候補だけを読みやすい会話として出力する。ワークフロー結果は独立した節に残し、非選択候補は含めない。セッション名とロール名を見出し用にエスケープし、本文は利用者が編集・加工できるMarkdownテキストとしてそのまま扱う。ファイル名の`.md`拡張子、同名上書き確認、原子的な書込みは既存の出力境界を共用する。

不採用理由: Markdownは通常の会話記録に必要な構造を表現できるが、画像化は可視GUI・描画環境に依存し、単体ヘッドレス環境での安定した出力証拠がない。CSVはIMP-041で候補単位の明示行スキーマを定義して追加した。外部リンク付き共有はローカル単独利用のデータ境界を越える。どの形式もネットワーク送信や自動共有を行わない。

検証: 合成会話で見出し、利用者依頼、選択中応答だけの出力、非選択候補の除外、ワークフロー結果を確認する。Fake path・write依存とGUID付き一時ディレクトリで`.md`の選択と安全な書込みを確認し、非表示STAテストでローカライズ済みセッションメニューのコピー／保存項目を操作する。KoboldCpp・ネットワーク・表示GUIは使わない。
## IMP-041 会話のCSV書き出し

LibreChatの公式資料は会話をCSVへ書き出せ、1メッセージを1行として扱うと説明する。JSONとCSVは全メッセージ分岐を書き出せる一方、Markdown・テキストは表示中の枝に限るとしている。出典: [LibreChat Import and Export Conversations](https://www.librechat.ai/docs/features/import_convos)。

AtaraxiaのCSVは機械取込みの正本にせず、表計算や集計に使う派生形式とする。固定列にセッションID・タイトル、レコード種別とID、会話entry位置と親ID、role、応答候補ID・選択状態、段階・状態・時刻、本文を記録する。ユーザー依頼、全応答候補、取り込み参照文脈、assistant entry、ロール結果をそれぞれ独立した行にする。応答候補ごとの行は選択中フラグを持ち、JSON／JSONLは既存どおり保存全データのラウンドトリップ用途に使う。CSVのファイル名には`.csv`を用い、既存の上書き確認と原子的な書込みを共用する。

不採用理由・範囲: LibreChatのように別セッションへ保存された全分岐を1回の書き出しで束ねることはしない。Ataraxiaではそれぞれ独立した作業状態・スナップショットとして保存するため、単一セッションCSVへ暗黙に結合すると実行履歴と成果物の由来を誤認させる。1回の書き出しは選択中セッションに限り、そのセッション内の全応答候補は行として含める。CSVは再インポート用正本ではなく、完全な復元が必要な場合はJSON／JSONLを使う。画像化と公開共有リンクは画面描画・ネットワークを要しローカル境界とヘッドレス検証に合わないため採用しない。

安全境界: `=`, `+`, `-`, `@`または先頭制御文字等から始まるセル値には先頭のアポストロフィを付け、表計算ソフトが数式として実行する可能性を抑える。この加工はCSV書き出しだけに適用し、会話原本やJSON／JSONLを変更しない。CSVパーサー自身による引用符・カンマ・複数行セルの処理を使う。

検証: 合成データでUTF-8 `.csv`保存、1行1レコード、候補IDと選択状態、ロール結果・改行本文、引用符、数式安全化を通常テストで確認し、非表示STA WPFでコピー／保存メニューを操作する。LibreChatのbranch形式をそのまま移植したとの主張や実LibreChat互換性はしない。KoboldCpp・ネットワーク・表示GUIは使わない。

## IMP-042 過去会話の参照挿入

Open WebUIの公式Chat Featuresは、Reference Chatsとして別の会話を現在の会話へ添付し、モデルが参照できる機能を案内する。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。Ataraxiaには関連会話検索と本文抜粋の引用挿入があるが、会話単位を選んで参照する操作はなかった。

Ataraxiaではプロジェクトまたは最近・アーカイブ一覧の会話メニューから過去会話を選び、保存済み会話のMarkdown投影を出典付きでComposerへ挿入する。投影は利用者の依頼、各ロール結果、選択中応答候補を含み、非選択候補は除く。添付や独立した作業状態は本文へ複製しない。UTF-8で32 KiBを上限とし、超過時は切り詰めず拒否する。挿入後の文章は通常の下書きとして利用者が確認・編集し、明示送信する。挿入自体では保存、通信、エージェント実行を行わない。

不採用・範囲: Open WebUIのような隠れた会話添付は、現在の依頼だけを示すComposer表示と実際のモデル入力を分離し、文脈の由来や長さを確認しにくくする。Ataraxiaでは表示と送信内容が一致するよう、参照本文を編集可能な下書きへ明示展開する。完全な保存状態、非選択候補、添付ファイル、他セッションの作業状態は混ぜない。上限を超える参照を自動要約・切詰めすると意味の欠落を隠すため、その場合は拒否して利用者に対象を選び直してもらう。

検証: 純粋な変換と依存性注入ユースケースのテストで、選択候補のみの本文、出典ID、byte上限、読み込み失敗、過大入力後に挿入が起きないことを確認する。非表示STAの会話メニューイベントで選択したセッションがaction portへ渡ることを検証する。KoboldCpp、ネットワーク、表示GUIは使わない。

## IMP-043 Open WebUI Promptのユーザー変数

Open WebUIの公式Prompt資料は、`{{name}}`形式の単純なtext input、型付き入力、date/timeなどのsystem variableを記載する。Promptをslash commandとして選ぶと、変数に応じたformを表示してから本文を挿入する。出典: [Open WebUI Workspace Prompts](https://docs.openwebui.com/features/workspace/prompts/)。Open WebUI Promptの取込み自体は既にあり、内容を保存した後の実行時変数フォームが不足していた。

Ataraxiaは小文字snake_case変数を最大32個解析し、共通WPFダイアログへ表示する。Open WebUIの`text`、`textarea`、`select`、`number`、`range`、`checkbox`、`date`、`datetime-local`、`time`、`month`、`email`、`tel`、`url`、`color`を受け付ける。`select`は候補付きComboBox、`checkbox`はCheckBox、それ以外は入力欄を使い、数値範囲・選択肢・日付形式・メール／URL等の値を確定時に検証する。各値8192文字、展開後16 KiB以内に制限する。定型依頼が使える既存の`{{project}}`等と`{{CURRENT_DATE}}`／`{{CURRENT_TIME}}`を同時に一回だけ展開する。適用操作でのみ既存の下書きのキャレット位置へ挿入し、取消や不正値では下書きに手を加えない。入力値はテンプレートやセッションに保存しない。

不採用・範囲: `map`は位置情報を扱い外部許可・環境依存を伴うため未対応とする。`CLIPBOARD`は利用者が依頼しないクリップボード内容を読めてしまい、`USER_*`や位置情報も環境依存の個人属性を暗黙に取得するため自動取得しない。date/time等は専用pickerではなくテキスト入力として受け、ISO形式などを確定時に検証する。未知のtyped/system variableは空文字に置換せずエラーとし、誤った依頼を送信しない。

検証: 純粋モデルテストで変数の重複宣言、既存context macroとの併用、Unicode・複数行、型宣言・不正識別子・必須値・選択肢・数値境界を確認する。非表示STAテストで共通ダイアログの型別コントロール、アクセシビリティ名、値の確定、不正値の可視エラー、取消による破棄を確認する。選択後の送信は行わない。KoboldCpp、クリップボード、位置情報、外部通信、表示GUIは使わない。

## IMP-044 Open WebUI入力文補完

Open WebUIの公式Chat Features資料は、入力を一時停止すると軽量Task Modelへ文章を送り、ghost textを表示しTabで受け入れるPrompt Autocompleteを説明する。同資料は小型・低遅延モデルを推奨し、入力停止のたびに要求するためローカルCPU／GPU資源を消費すると注意している。出典: [Open WebUI Autocomplete](https://docs.openwebui.com/features/chat-conversations/chat-features/autocomplete/)、[Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaは入力停止ごとの自動生成を採用せず、利用者が「文章を補完」を明示したときに現在の下書きだけを選択済みloopbackモデルへ送る。最大12000文字の下書きと256 token以下の生成を使い、応答は最大64 KiB、補完本文は最大2048文字とする。生成中に下書きが変わった場合は候補を捨てる。利用者は共有の複数行ダイアログで候補を確認・編集し、確定した場合だけ元の下書き末尾へ追加する。キャンセル、モデル失敗、応答上限超過では下書きを変更しない。会話履歴、添付、プロジェクト文脈、作業ロール、Coreには接続しない。

不採用・範囲: 1文字入力ごとの自動debounceは、生成要求数とローカル推論資源の消費を増やし、実際の要望なしにユーザー入力を繰り返し外部送信する設定も持ち込むため不採用とする。Ataraxiaの既定接続先はloopback HTTPに限定し、非loopbackやHTTPSのリモート接続をこの機能から使わない。モデル出力を黙って入力欄へ書くと内容の取り違えや送信誤りを起こすため、明示レビュー後の確定を必須にする。

検証: Fake生成器でsystem/user message境界、選択中モデルID、生成上限、unfinished応答、非loopback拒否、確定・取消・古い下書きの純粋状態遷移を確認する。非表示STAではアクセシブルなボタンとview portへの操作配送を確認する。loopback listenerで成功要求、1秒timeout後のworker解放、HTTP要求中断後5秒以内のrunspace解放を確認する。アプリ終了経路から停止関数が呼ばれる配線はソーステストで確認し、実ウィンドウ終了イベントの統合試験は未実施。KoboldCpp、リモート通信、会話保存、表示GUIは使わない。

## IMP-045 Open WebUIの未読セッション管理

[Open WebUIの履歴検索資料](https://docs.openwebui.com/features/chat-conversations/chat-features/history-search/)は、会話メニューから未読にし、未読会話を一覧で識別・優先表示し、開くと既読へ戻す動作を説明している。Ataraxiaはこの利用者価値を`session.json`のboolean `unread`として取り入れた。メニューから明示的に未読・既読を切り替え、未読行に印と読み上げ用名称を表示する。未読セッションは固定状態ごとの一覧群内で先に並び、通常の未読セッションは最近一覧の件数上限で切り捨てない。選択して開いたセッションだけを既読へ戻す。未読の切替・既読化は`updated_at`を更新しない。

導入範囲は単独利用者のローカル保存に限定する。新着メッセージを自動で未読化する動作、共有利用者間の既読同期、既読者一覧・開封レシートは採用しない。Ataraxiaには複数利用者の同期境界がなく、会話活動時刻を未読管理のために変える必要もない。手動設定なら「後で確認する」という意図を直接表せ、暗黙の通知判定を加えない。

検証対象は旧メタデータの既定値、不正型の拒否、永続化、固定状態と未読状態の優先順、件数上限、開いたセッションの既読化、活動時刻の不変、一覧表示とメニュー操作である。Fake依存の対象単体テストは合格し、非表示STA操作テストも全項目合格した。標準全体テストは362件合格・1件失敗で、残った失敗は通常テスト実行内でWPFアセンブリがロードされる既存隔離検査であり、本機能のテストは通過した。loopback補完テストはsandbox実行時には接続拒否となり、許可済みloopback接続を有効にした再実行では合格した。KoboldCppは起動していない。

## IMP-046 回答中の自動スクロール設定

[Open WebUIのChat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)は、長い回答を生成中も前の部分を読むためResponse Auto-Scrollを無効化できると説明する。Ataraxiaは同じ表示上の選択肢をgui_auto_scrollとして追加し、既定は既存の動作を保つ`true`とする。無効時は会話の再描画後に末尾へ強制移動せず、既存の「会話の末尾へ移動」操作は常に利用できる。設定は文字サイズ、表示幅、動き低減と独立して保存し、生成要求や会話履歴には含めない。

不採用・範囲: 回答を逐語的にfade-inする演出は、現在の会話表示が完成した項目の再描画を中心としており、逐次トークン表示と同じ体験にならないためこの機能に含めない。自動追従を初期状態で無効にすると既存利用者の表示挙動を変えるため、既定値は有効のままにする。

検証: 設定モデルで既定値、不正型、独立設定の保持、保存失敗をFakeで検証する。設定画面のcheckboxと値反映を非表示STAで操作する。実モデル生成とKoboldCppは使わない。

検証結果: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern '^Conversation auto-scroll'`は2件合格、`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1`は合格した。既存の表示幅・動き低減テスト3件、類似製品調査方針とテスト分類も合格した。可視ウィンドウを起動するGUI統合スモークは、GUIを表示しないという作業条件に従って実施していない。KoboldCppは起動していない。

## IMP-047 添付文書の全文／関連箇所選択の重複評価

Open WebUIは添付時の既定方式として、文書を分割して関連箇所を検索する方式と全文を会話へ含める方式を提示し、添付後に個別ファイルの全文設定を切り替えられると説明する。[Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)を参照。AnythingLLMのChat／Query／Agent modeは文書利用と応答の仕方を分け、文書をchunk単位で処理する説明があるが、同ページはOpen WebUI同様の添付ごとの全文／関連箇所切替を裏付けない。[AnythingLLM Chat Modes](https://docs.anythingllm.com/features/chat-modes)を参照。

現行Ataraxiaでは、利用者が選択した文書添付は`Get-AtaraxiaExplicitWorkspaceAttachments`でファイル全体を読み、文字列化後のサイズ、選択時SHA-256、最大ファイル数、総量、文脈量を検査してから明示添付としてロール文脈へ渡す。一方、未選択のワークスペース文書は`Get-AtaraxiaWorkspaceReferences`が検索し、予算内の関連抜粋だけを返す。どちらも出典位置とhashを保持し、選択添付以外の本文を明示添付として混入しない。

不採用理由: 類似製品の全文／関連箇所モード選択は、Ataraxiaでは既に「利用者が選んだ添付は全文」「検索対象資料は関連箇所」という明示的な操作境界に対応する。同じモード切替を追加すると、既存の添付挙動と二重化し、全文を送る操作が選択・添付表示から判別しにくくなる。現在のファイル上限・文脈上限・hash照合を越えて全文を暗黙に追加する価値はない。今後、添付単位でRAGの関連箇所だけを明示的に送る需要が確認された場合は、選択状態と送信文脈の対応を保てる操作として別途評価する。

検証: `Explicit document attachments are bounded workspace references with provenance`で、選択ファイルの先頭・末尾を含む全文保持、出典、未選択文書の非混入、変更済みファイル・非対応形式・作業域外・予算超過の拒否を確認する。`Workspace reference retrieval ranks bounded excerpts with verifiable provenance`で、未選択文書の関連箇所検索を別経路として確認する。KoboldCppと表示GUIは起動しない。

## IMP-048 セッションのタグ完全一致検索

Open WebUIのFolder Pageは、`tag:<name>`でタグ別に会話を検索し、`tag:none`でタグを持たない会話を絞り込む方法を案内している。[Open WebUI Folders & Projects](https://docs.openwebui.com/features/chat-conversations/chat-features/conversation-organization/)を参照。Ataraxiaにはセッションタグの編集と、セッション名・本文・タグの部分一致検索が既にあるため、同じ検索欄にタグ専用の完全一致構文を追加する。

`tag:<name>`は大文字小文字を区別せずタグ名全体を比較する。`tag:none`はタグ配列が空のセッションだけを返す。タグ指定検索では会話本文・状態ファイルを読み込まず、タイトルや本文との部分一致にも拡張しない。従来の通常検索は従来どおりタグを含む部分一致と会話本文検索を行う。

不採用・範囲: タスクモデルによる自動タグ付けは暗黙のモデル要求と分類判断を追加するため採用しない。タグ色、複数フィルター、状態・優先度・更新日によるボード表示は、現在の単独ローカルプロジェクト一覧に別の管理体系を持ち込むためこの縦切りに含めず、必要性を別途評価する。

検証: `Session search supports exact tag filters including untagged sessions`で大文字小文字を区別しない完全一致、未タグ検索、未一致タグ、本文読込が起きないことをFake readerで確認する。通常セッション検索と検索欄のイベント経路も回帰確認する。KoboldCppと表示GUIは起動しない。

検証結果: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Session search|Session tags|tag filters'`は4件合格、0件失敗。`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1`は366ケースを10スイートへ分類した。非表示WPF・可視GUI・KoboldCppは今回の変更で起動していない。

## IMP-049 セッションの状態と優先度

Open WebUIのFolder Pageは、会話にBacklog、To do、In progress、Waiting、Doneなどの状態とUrgent、High、Medium、Lowの優先度を付け、一覧・ボードでグループ化できると説明する。[Open WebUI Folders & Projects](https://docs.openwebui.com/features/chat-conversations/chat-features/conversation-organization/)を参照。Ataraxiaはセッションのローカルな整理情報として、状態`backlog`・`todo`・`in_progress`・`waiting`・`done`と、優先度`urgent`・`high`・`medium`・`low`を`session.json`に保存する。セッション行に日本語化した状態と優先度を表示し、UI Automation名にも含める。右クリックの共有ContextMenuから値を選択または解除する。

選択は固定された列挙値のみを受け付ける。未設定値は空文字列として扱い、旧セッションのフィールド欠落も未設定とする。不正値を持つセッションメタデータは一覧に出さない。値の変更は`updated_at`を変えず、会話本文、モデル要求、作業ロール、Coreのworkflowへ渡さない。

不採用・範囲: Open WebUIのカスタム状態定義、色・絵文字の編集、ボード、ドラッグによる変更、複数条件グループ化は追加しない。これらはプロジェクトの可視領域を作業管理ボードへ拡張し、状態設定以上の画面・設定体系を導入する。現行の一覧では値を表示し、明示メニューで編集するところまでを移植する。自動状態変更は会話内容からの暗黙分類となるため採用しない。

検証: Fake Storeで許可値の保存、未知値の拒否、既存メタデータ保持、活動時刻の不変を確認する。非表示STAでは状態・優先度の選択肢、選択中状態、メニュークリック、画面表示とアクセッシブル名を検証する。KoboldCpp、外部プロセス、表示GUIは起動しない。

検証結果: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Session status and priority|Session tags|Session search'`は6件合格、0件失敗。`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1`は画面を表示せず、WPFの状態・優先度メニュー、選択、クリック経路、通常・最近・アーカイブ行の表示を確認して合格した。旧形式セッションの一覧登録で欠落した`status`・`priority`プロパティを追加せず例外を握りつぶしていた不具合を回帰テストで再現し、欠落値を未設定として追加する修正を行った。分岐関連3件と状態・優先度2件、loopbackを含むprompt autocomplete 1件の計6件は承認付きloopback実行で合格した。通常権限の全体実行は367件合格・1件失敗で、loopback接続がサンドボックスに拒否された。loopbackテストを許可して行った全体実行では367件合格・1件失敗となり、「Default unit suite does not load WPF assemblies」だけが失敗した。同検査は通常権限で単独実行すると合格し、loopbackテストを除くその他の全体ケースも合格している。特権実行時におけるアセンブリ分離検査の差異は未解決として扱う。テストカタログは368ケースを10スイートに分類する。KoboldCppと表示GUIは起動していない。

## IMP-050 生成Artifactの対話的レンダリング

Open WebUIはHTML、SVG、JavaScriptを含む生成Artifactを会話とは別のビューで表示し、版の切替・コピー・ダウンロードを提供する。[Open WebUI Artifacts](https://docs.openwebui.com/features/chat-conversations/chat-features/code-execution/artifacts/)を参照。同資料はHTMLをiframe内で扱い、same-originを有効にするとpreview内スクリプトがアプリのセッションへ到達し得るとして、無効のままにするよう説明している。

不採用理由: Ataraxiaには任意HTML／JavaScriptを隔離して実行する描画基盤がない。WPFのWebBrowserやWebViewへ未検証のモデル出力を渡すと、タスク成果物や利用者データに対する境界を増やす。生成されたSVGも外部参照やスクリプトを含み得るため、形式名だけで安全と判断しない。Ataraxiaは現在の読み取り専用Artifact previewでスナップショット由来の成果物を不活性テキストとして確認でき、会話本文は既存のMarkdown表示で扱える。任意コードのpreviewを追加する価値が、専用sandbox依存・通信制限・保守負担を上回る根拠が得られるまでは採用しない。

代替と検証: 現行の成果物previewが選択中snapshotの本文に拘束され、HTML・Markdown内のリンクやHTML要素を実行しないことを、既存の`Workspace artifact preview`テスト群で確認する。新しい実行previewは追加しないため、KoboldCpp、表示GUI、生成コード実行はいずれも行わない。

## IMP-051 会話からの一時サイドチャット

[Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)は、現在の会話を起点に横の会話を始め、元のチャットへ質問を追加せず別の質問を行える機能を説明する。Ataraxiaでは、選択中セッションの会話ヘッダーに「会話から分岐」アイコンを置き、選択中のローカルモデルで新しい一時チャットを開く。初期文脈には表示対象の完了済みユーザー依頼と選択済み回答だけをコピーする。コピーはメモリ内で行い、ソース会話、状態、セッションファイルに書き込まない。Coreワークフロー、作業ロール、ツール、添付は使わない。会話が空か、有効な選択回答を持つ完了ターンがない場合は開始せず、案内を表示する。

取り込まないデータ: `included_in_context=false`の依頼、未完了・失敗ターン、存在しないか不正な選択IDの応答候補、内部ロール結果、ファイル添付、非選択候補はコピーしない。応答候補配列がある場合は`active_candidate_id`に一致する候補だけを使い、選択が欠落または古い場合に別候補へフォールバックしない。選択済み候補がない場合に限り、互換な旧会話の完了した可視`assistant_report`本文を回答として利用する。入力会話の各要素と一時チャットの既存上限を検査し、直近の完全ターンから上限内へ収める。

採用理由: 一時会話は既に保存・ワークフローから独立しており、Open WebUIの横質問の価値をこの境界へ実装できる。通常の永続分岐セッションは過去時点の作業状態も複製するため、短い補助質問には重い。元会話を編集したり、新規セッションを暗黙作成したりせずに文脈を引き継ぐことを優先した。

不採用・制約: サイドチャットの返答を元会話へ取り込む操作、独立保存、異なるモデルの選択、添付・ワークフロー文脈の複製は含めない。Open WebUIの実装・保存形式・画面配置を再現するのではなく、利用者価値のみを採用する。回答を元会話へ反映したい場合は通常の会話分岐や明示的な参照挿入を使う。

検証: `Temporary side chat copies only selected complete visible turns into volatile context`で選択候補、非表示・未完了ターン、内部結果、添付の除外とソース不変を確認する。`Temporary side chat is a session-scoped local context fork with no saved effects`でGUIルートと永続・Core経路からの分離を確認する。非表示STAテストではボタンの初期状態と、シード文脈が読み取り可能なテキストとして表示モデルに展開されることを検証する。KoboldCppと表示GUIは起動しない。

検証結果: 一時サイドチャット関連4件は合格。非表示STA WPF操作テストとテスト分類カタログ（370ケース、10スイート）も合格した。全370ケースの通常実行は369件合格、1件失敗で、失敗は別機能のloopback listener接続がサンドボックスに拒否されたものだった。許可済みのローカルloopback実行でそのケースを単独再試行し合格した。KoboldCppと表示GUIは起動していない。

## IMP-052 プロジェクト共通エージェントプロファイル

[Jan Projects](https://docs.jan.ai/desktop/projects)はプロジェクトにAssistantを割り当て、[Jan Assistants](https://docs.jan.ai/desktop/assistants)で定義した指示をそのプロジェクトの会話に共有する機能を説明する。Ataraxiaには再利用プロファイルとセッション単位の選択があるが、同じプロジェクトのセッションごとに同じ選択を繰り返す必要があった。この調査から採用する価値はプロジェクト単位の既定値であり、Janのデータ形式や画面構成を移植することではない。

プロジェクトメニューから既存のローカルエージェントプロファイルを割り当てる。割当ては`project.json`の`default_agent_profile_id`と選択時点の`default_agent_profile_snapshot`へ保存し、未上書きセッションのロール指示へ追加する。適用順位はセッション明示設定、プロジェクト既定、利用者既定である。セッションの明示的な空IDはプロジェクト設定を含む全既定を無効化する。`@default`でプロジェクト割当てを解除すると利用者既定へ戻る。過去のターンを復元または分岐した場合は、そのターンが使ったプロジェクト指示をセッションsnapshotとして固定し、後のプロジェクト設定変更で過去文脈が変わらないようにする。

不採用・制約: プロジェクト独自プロファイルの作成・編集UI、複数プロファイルの合成、プロジェクトからプロファイル本文の直接編集、タスクロールの自動生成は追加しない。プロファイル管理と検証済み形式は既存のユーザーライブラリへ集約し、プロジェクトは選択とsnapshotだけを保持する。Coreの役割連鎖や実行順、共通のワークフロー規則は変更しない。

検証: プロジェクト割当て優先順位、セッション上書き・明示無効、プロジェクト設定後の不変snapshot、解除時のメタデータ保持はKoboldCppを使わないfocused testで合格した。全371件の通常suiteは370件合格、1件失敗で、失敗は全体実行時にWPF assembliesが現在のPowerShell processへロード済みだったことを検出した回帰防止チェックである。同テスト単独は合格する。許可されたloopback listener接続は権限付き全体実行で通過した。今回の非表示STA WPFコントロール操作テストは合格し、表示GUI・KoboldCpp・外部プロセスを起動していない。

## IMP-053 LM Studioのセッション別生成プリセット

LM Studioの公式資料は、プリセットがsystem promptと生成パラメータをまとめること、チャットごとにプリセットを関連付けられることを説明する。[プリセット管理](https://lmstudio.ai/docs/app/presets)、[LM Studio 0.3.3のリリースノート](https://lmstudio.ai/blog/lmstudio-v0.3.3)、[プリセットのインポート](https://lmstudio.ai/docs/app/presets/import)を参照。Ataraxiaには生成パラメータの共有プリセットがある一方、あるセッションだけ別の生成値を使う設定がなかったため、セッションメニューに選択機能を追加した。

セッション選択は`session.json`にプリセットID・名前・パラメータ値のsnapshotを保存し、そのセッションのロール要求へ適用する。`@default`は設定画面の共有選択を継承する。プリセットを後から編集・削除しても過去のセッション条件を保つため、snapshotはコピーとして保持し、ターン履歴の復元と分岐にも含める。グローバル設定は変更しない。

インポート採用: LM StudioはpresetをJSONファイルとして共有できると説明するが、公式資料はJSON schemaを規定していない。[公式preset資料](https://lmstudio.ai/docs/app/presets)と[公式ファイル取込み資料](https://lmstudio.ai/docs/app/presets/import)を参照。公開されたLM Studio preset例には`name`と`operation.fields[]`、fieldの`key`／`value`、`checked`／`value`形式が観測される。[LM Studio bug trackerのpreset例](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/1105)はschema保証ではないため、Ataraxiaは観測した`.preset.json`形状と明示したfield keyだけを限定的に受け付ける。`temperature`、`topPSampling`、`topKSampling`、`maxPredictedTokens`、`seed`、および明示したllama penalty fieldを既存値検証へ写像する。`checked=false`は適用せず、重複keyや不正なenable envelopeはファイル全体を拒否する。未対応field名はreviewに示す。IDはidentifierまたはnameから決定的に作り、既存preset名と衝突するときは既存登録と同じ確認処理で連番名へ調整する。

不採用理由・範囲: LM Studioのプリセットにはsystem promptも束ねられるが、Ataraxiaでは共通prompt、プロファイル、ロールpromptに既存の優先順位とsnapshot規則があるため、promptを生成パラメータプリセットへ重複保存しない。load設定、model ID、tools、pluginや拡張値は別の実行契約を要求するため取り込まない。LM Studio公式資料は旧0.2系のlegacy presetを現行アプリが読み取れるとするが、そのschemaを今回の根拠資料から確定できないため未対応とする。Hubへの公開・URL取得・更新同期は、外部ネットワーク送信や公開共有をこのローカル設定機能へ追加しないため採用しない。チャット履歴の複製もこの機能には含めない。

検証: 合成LM Studio JSONでfield写像、checked=true／false、不明fieldの表示、system prompt・tool・load設定の除外、重複field拒否、不正envelope拒否を確認する。共有presetを切り替えず、レビューを経由した後だけ既存catalogへ追加するFake Store契約も確認する。画面表示やLM Studio実行は使わない。

検証: 選択値の不変snapshot化、共有設定の非変更、解除による共有値への復帰、不正ID／不一致snapshotの拒否を単体テストする。ターン復元と分岐で同じsnapshotが残ること、セッションメニューから対象セッションがGUI action portへ渡ることを検査する。KoboldCpp、表示GUI、外部ネットワークは使わない。

検証結果: セッション設定、生成metadata、ターン復元・分岐のfocused testは合格。非表示STAでセッションメニューの表示とaction portへの配送を確認した。権限付き標準suiteは373件中372件合格し、唯一の失敗は同じPowerShellプロセスに先行テストがWPF assembliesを読み込んだ後で「単体suiteはWPFをロードしない」ことを検査する隔離チェックだった。同チェック単独では合格し、隠しSTA操作suiteも合格した。loopback listenerテストは権限付き個別実行で合格した。KoboldCpp、表示GUI、外部通信は使用していない。

## IMP-055 Msty Knowledge Stackの検索調整

[Msty Knowledge Stack Basics](https://docs.msty.app/features/knowledge-stack/basics)は、複数のstackを同時に使い、similarityと取得chunk数を調整する利用方法を説明する。同ページはembedding modelとchunk設定もstack設定に含める。現行Studio 3.xの[stack概要](https://docs.msty.ai/studio/v3/knowledge-stacks/overview)、[source管理](https://docs.msty.ai/studio/v3/knowledge-stacks/sources)、[project共有](https://docs.msty.ai/studio/v3/workspaces)、[移動・複製・archive・package import/export](https://docs.msty.ai/studio/v3/knowledge-stacks/manage-and-migrate)も確認する。Mstyはfile、folder、note、link、conversation等をstackへ組み合わせ、compose後に会話・project・personaで選択できる。Ataraxiaはworkspace内文書のhash付き取得、project knowledge noteの選択的検索と手動importを持つが、独立した複数stackの保存・索引・選択状態は持たない。[GPT4All LocalDocs](https://docs.gpt4all.io/gpt4all_desktop/localdocs.html)は、ローカル文書から埋め込み付きsnippetを検索し、回答元を出典として表示する。[GPT4Allの設定](https://docs.gpt4all.io/gpt4all_desktop/settings.html)にはsnippetサイズと1回の要求で使うsnippet件数の上限がある。

Ataraxiaは既に文書走査のファイル数・容量、chunk文字数、検索結果数、文脈byte数、埋め込み候補数を`configs/agent-harness.json`から調整でき、検索結果には相対パス・行範囲・hashが付く。固定されていたのは埋め込み検索の最小類似度だけだったため、`reference_min_similarity`を追加し、既定値0.15と従来結果を保ったまま有限値0〜1で調整できるようにした。設定値は検索キャッシュ署名に含まれ、変更後に古い抽出・順位結果を流用しない。BM25ではこの設定を使わない。

採用: 類似度しきい値は、ノイズを減らす精度と関連箇所を拾う再現率をデータごとに調整するのに有効で、現在のループバック埋め込み契約へ追加できる。上限付きの既存件数・chunk・byte設定もそのまま使う。

不採用・保留: Jina AIのrerankingは外部サービスを介すとローカル文書本文を端末外へ送るため採用しない。新しいembedding model設定は接続プロファイルにあるため重複させない。複数stack管理と進行中の部分index利用は別の保存・再構築・可視性状態を作り、現行の作業対象範囲・hash検証付き読み取りと重なるため今回は追加しない。YouTube文字起こし取得は利用者が選んだローカル文書を読む経路と異なり、外部取得と別の権利・失敗条件が必要なため採用しない。これらの利用者需要と安全なローカル契約が確認されるまで保留する。

検証: 既定0.15、指定しきい値前後のFake埋め込み、範囲外値の拒否、BM25結果の不変、設定変更によるキャッシュsignature変更をfocused testで確認した。検索・ハーネス・パス境界など6件合格。通常suiteは376件中375件合格で、失敗は別機能のloopback listener接続がsandboxに拒否されたケースであり、許可済みloopback単独実行では合格した。KoboldCpp、表示GUI、外部embeddingサービス、rerankerは起動していない。

## IMP-056 Msty Advanced Searchの会話検索

[Msty Advanced Search](https://docs.msty.app/features/advanced-search)はタイトル検索と会話本文検索を分け、fuzzy title、case-sensitive body、全語一致、OR、部分語`*`、引用句、再索引を案内している。Ataraxiaは会話タイトル・tag・本文・応答候補・role結果を既にローカル検索するが、入力文字列全体の部分一致だけで、複数語条件や句検索ができなかった。

採用: 全語一致を既定とし、独立トークンの`OR`で代替条件、引用符で連続句、語末の`*`でUnicode文字の語頭一致を使えるようにした。検索構文は最大256文字、16語、8グループに制限し、閉じていない引用符、片側のないOR、語末以外のwildcard、不正な引用位置を結果なしとして扱う。構文不正・過大queryでは会話本文を読まず、検索時にLLM・外部通信・保存更新は行わない。従来どおりtitle/tag一致があれば本文を読み込まず、選択候補を含む検索結果の順序とsnippetを維持する。検索欄のtooltipに日本語・英語で演算子を案内する。

採用: Mstyのcase-sensitive body検索は、識別子・大文字小文字に意味がある語句を既定検索と分けて探せるよう、`case:`接頭辞で導入した。このmodeではtitleとtagsを対象外とし、会話本文、応答候補、role結果を大文字小文字そのままで比較する。通常の全語・OR・phrase・wildcard構文と組み合わせられる。

不採用: Mstyのfuzzy titleは曖昧一致によるノイズと、距離閾値の追加設定を要するため移植しない。Mstyのre-indexは保存済み全文索引を前提にするが、Ataraxiaは保存会話をその時点で直接検索し、索引再構築の状態を持たないため不要である。

検証: Fake readerで全語一致、OR、句、prefix wildcard、既存tag filter、従来検索、壊れた引用・OR・wildcard、長さ上限、不正query時に本文readerを呼ばないことを確認する。表示GUIとKoboldCppは使わない。

検証結果: 検索・case-sensitive mode・ローカライズ接続・従来のtag/title検索・PowerShell構文のfocused test 7件が合格した。非表示STA WPF操作suiteも合格した。全379件中378件合格で、失敗1件は別機能のloopback listener接続がsandboxに拒否されたケースであり、許可済みloopback単独実行では合格した。KoboldCppと表示GUIは起動していない。

## IMP-057 Msty個別メッセージ書出しの評価

[Mstyの会話書出し](https://docs.msty.app/features/export-chat)は、会話branch全体のMarkdown書出しに加え、選択した個々のメッセージを個別に書き出すCherry-Pickを案内している。Ataraxiaには会話全体のMarkdown等はあるが、表示中の一件だけを個別ファイルへ保存する操作はなかった。

採用: ユーザー依頼、ワークフローのロール結果、Reporterの最終回答それぞれのコンテキストメニューから、選択した一件だけをMarkdownファイルとして書き出せるようにした。保存先フォルダーとファイル名を明示し、既存ファイルの上書きには確認を求める。出力にはセッションとメッセージの識別情報、見出し、時刻、候補識別子および表示本文を含め、会話を変更しない。LLMやネットワークを使わず、既存の安全な書き出し経路を再利用する。

不採用: 複数メッセージの一括選択、JSON形式の単一メッセージ書き出し、画像化は輸入しない。公式資料は個別書き出し機能の存在を示すが、これらの追加形式や一括操作までは根拠がなく、現行の会話全体書き出しと対象が重なるためである。採否理由のある不採用項目も機能一覧と資料に残し、後から再評価できるようにする。

検証: 注入したwriterを使う高速テストで出力が選択した一件に限られること、キャンセル時にwriterを呼ばないことを確認する。非表示STA WPFテストでユーザー依頼、ロール結果、最終回答のメニュー表示とクリック時の本文・識別情報を確認する。GUIとKoboldCppは起動しない。
## IMP-058 Open WebUIの検索メタデータfilter

[Open WebUIの履歴検索](https://docs.openwebui.com/features/chat-conversations/chat-features/history-search/)は、検索語と`tag:`、`folder:`、`pinned:`、`archived:`などのfilter prefixを組み合わせられると説明する。Ataraxiaにはタグ完全一致・タグなし検索と複数語の会話全文検索があったが、タグ単独以外のメタデータfilter、およびそれらと全文語句の組合せがなかった。

採用: `tag:<name>`、`tag:none`、`project:<name>`、`pinned:true|false`、`archived:true|false`を検索語と併用可能にした。`project:`はOpen WebUIのfolder filterに相当するローカル対応で、空白は`_`に置き換える。フィルター不一致のセッションは会話本文readerを呼ぶ前に除外する。filterのみの検索も可能とし、不正な真偽値や重複filterは無効queryとして本文を読まない。タイトル・タグ一致時の従来最適化、case mode、OR・句・wildcard検索を維持する。

不採用・範囲: フォルダー階層、共有者・共有会話、ノート、チャネル、共有リンク状態はAtaraxiaに対応する保存モデルや所有権がないため追加しない。Open WebUIのfilter suggestion UIも、現在の検索欄では専用候補状態を持たず、ローカル検索の上限内でprefixを案内すれば足りるため導入しない。検索は利用者が明示的に実行し、LLMや外部通信を使わない。

検証: Open WebUIの検索仕様とAtaraxiaの`project_name`・tag・pin・archive状態の対応を照合した。Fake readerを使うfocused suite 7件で、複合filter、本文検索、filter不一致によるreader呼出し抑止、invalid boolean、既存のOR・句・wildcard・case検索、tooltipの日本語・英語表示を確認した。通常suiteは380件中379件合格し、失敗した既存loopback autocomplete接続テストはsandboxのソケット制限によるものだったため、許可済みloopbackの個別実行で合格を確認した。非表示STA WPF操作suiteは合格した。KoboldCppと表示GUIは起動していない。

## IMP-060 ChatGPT公式書き出しZIPからの会話取込み

[OpenAIのデータ書き出し手順](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data)は、ダウンロードZIPに会話を含むデータファイルがあると説明し、[LibreChatの取込案内](https://www.librechat.ai/docs/features/import_convos)はChatGPT ZIP内の`conversations.json`を使う手順を示す。Ataraxia既存のChatGPT importerはJSON単体を受け取る契約だった。利用者がZIPを手作業で展開する段階をなくすため、既存importerのファイル読取境界で公式アーカイブ形式を受け付ける。

採用: `.zip`を読み取り専用で開き、アーカイブ中の一意な`conversations.json`だけをメモリへ読み込む。ZIP全体は256 MiB、展開後JSONは既存上限の16 MiB、アーカイブ項目は4096件を上限とし、JSONは従来どおり会話枝・メッセージ型・識別子を検証する。ZIP全体と会話JSONに別の上限を設け、添付等の他データで会話JSONの既定上限を変えない。ディスクへ展開せず、アーカイブ内の他ファイルは読まない。複数の`conversations.json`、上限超過、破損ZIP、無効UTF-8は拒否する。GUIからはJSON、JSONLと同じ明示的なファイル選択経路で選べる。

範囲と不採用: アカウント書き出しZIP内の添付ファイルやプロフィール、設定を取り込まない。ClaudeアーカイブのZIP構造は公式資料で標準の内部パスを確認できないため、この契約で推測対応しない。既存のJSON形式検証や会話選択・保存経路は共有し、ZIPのために別の会話変換形式を作らない。

検証: テスト所有一時領域に合成ZIPを作成し、ChatGPT形式の会話選択へつながるJSON読取、入力・展開サイズ上限、重複候補ファイル拒否、ディレクトリ拒否、GUI picker filterを確認する。KoboldCppと表示GUIは起動しない。

検証結果: ZIP読取境界、展開後サイズ上限、重複・破損アーカイブ拒否、ファイル選択フィルター接続を確認する対象テスト2件、全ヘッドレステスト381件、非表示STA WPF操作テストが合格した。最初の通常suiteでは既存loopback autocompleteがsandboxに拒否されたが、許可済みloopbackで単独実行すると合格し、同suiteをloopback許可下で再実行した結果は381件合格だった。KoboldCppと表示GUIは起動していない。

## IMP-061 Open WebUIの個人・話題別メモリ

[Open WebUI Memory & Personalization](https://docs.openwebui.com/features/chat-conversations/memory/)は、全会話へ渡す`user`記憶と関連時に渡す`context`記憶を分け、任意のpath分類、手動追加・編集・削除、埋め込みによる関連記憶検索を説明する。また、Native Tool Callingによるモデルの自律的な追加・更新・削除と、会話を定期的にレビューするbackground reviewを説明している。Ataraxiaには再利用Agent profile、プロジェクト知識メモ、会話検索はあるが、ロール・知識検索とは独立した個人記憶カタログがない。

採用: `user`／`context`種別、path分類、安定IDを持つ端末内カタログのデータ契約と決定的な文字検索を追加した。セッションメニューから共有JSON編集ダイアログで管理し、選択した一件だけを出典ラベル付きでComposerへ挿入できる。既存のprofileやproject noteへ自動混入させず、プロジェクト・会話・作業状態と独立した保存先を使う。

不採用・制約: Native Memory Tools、自律的な記憶追加・訂正・削除、background review、意味検索、全会話への暗黙のsystem context注入は採用しない。モデルによる永続記憶の判断を追加すると、Core凍結中のロール契約変更が必要になる。意味検索には埋め込みモデル・索引・再構築状態が必要で、既存の知識メモ検索と重なる。全会話への暗黙注入は利用者が内容を確認しないままタスクやプロジェクトの情報境界を越えうるため、明示挿入だけに制限する。自動的に保存された個人情報を削除する保証や上限超過の静かな切り詰めも持ち込まない。

検証: `PersonalMemories.ps1`のテストで、カタログ形式・ID一意性・種別・path・UTF-8本文上限、type/text検索、更新・削除・保存Port、管理キャンセル時の非保存、選択キャンセル時の非挿入と一件の出典ラベル付き挿入を確認する。Focused testとPowerShell parser testが合格した。非表示STA WPFテストでセッションメニューの管理・挿入項目、ローカライズとイベント配送が合格した。KoboldCpp、モデル、ネットワーク、表示GUIは使わない。

## IMP-062 AnythingLLMの学習用会話書き出し

[AnythingLLM Chat Logs](https://docs.anythingllm.com/features/chat-logs)は、会話ログをCSV、JSON、Alpaca JSON、OpenAI fine-tune形式のJSONLで書き出せると説明する。Ataraxiaには会話・候補・ロール結果を保持するJSONL監査形式があるが、学習データとして直接使えるmessages形式はなかった。

採用: セッションの書き出しメニューへ学習用JSONLを追加し、完了したユーザー依頼ごとに`messages`配列のuser/assistant対を1レコードとして出力する。アシスタント側は選択中の応答候補のみを使う。未回答依頼、欠落・空の選択候補、非ユーザー会話項目はスキップする。内部ロール結果、未選択候補、履歴状態、添付の隠れたデータを含めない。既存の監査用JSONLとはメニュー表示名と形式識別子を分け、ファイル拡張子は`.jsonl`とする。

不採用: AnythingLLMの管理者向け複数ユーザー・ワークスペース横断ログ表と権限モデルはAtaraxiaに該当するマルチユーザー基盤がないため移植しない。Alpaca形式は単一instruction/response形式で、複数ターン会話としての利用情報を落とすため追加しない。OpenAI専用の学習サービス連携や自動送信は、ローカル会話データを外部へ送らず、学習用途を利用者が選ぶ境界を維持するため追加しない。

検証: 合成会話でJSONL各行がmessages配列として解析でき、選択中回答だけを含み、別候補・内部ロール結果を含めず、未完了ターンを出力しないことを確認する。形式ID、保存拡張子、ローカライズ、WPFメニュー操作経路も確認する。KoboldCpp、ネットワーク、表示GUIは起動しない。

## IMP-063 Composerからの保存済みPrompt呼出し

[LibreChat Composer](https://www.librechat.ai/docs/features/composer)と[Open WebUI Prompts](https://docs.openwebui.com/features/workspace/prompts/)は`/`から保存済みPromptを選んで挿入する導線を提供する。AtaraxiaはQuick Requestの保存、変数入力、挿入を既に備えるが、Composerから開くキーボード導線がなかった。

採用: Quick Requestが存在しComposerが空のときの未修飾`/`を専用操作として捕捉し、既存Quick Request一覧を開く。選択時は既存の変数フォームと挿入経路を使い、送信・保存・実行は行わない。既存文章の途中や、Quick Requestがない場合は文字入力へ干渉しない。新しいPrompt保存形式や第2のカタログは作らない。

不採用・範囲: AnythingLLMのアプリ内slash commandは、文書にある`/reset`など状態操作やAgentモード切替を含む。Ataraxiaへそのまま輸入すると下書き編集と破壊的な会話状態操作が同じ構文になり、タスク状態も変わりうるため採用しない。ここでは既存Quick Requestの表示・挿入だけを扱い、画像生成等の製品固有command、即時送信、`@agent`自動起動は追加しない。

検証: 純粋なキー判定でスラッシュキー以外、修飾キー付き、下書きあり、候補なしを確認し、fake WPF eventでイベント配送と文字挿入抑止を検証する。STAの非表示WPFコントロール試験でQuick Request dropdownの状態値と型境界を確認する。通常suite、KoboldCpp、表示GUI、ネットワークを使わない。

検証結果: キー境界・fake WPF event・既存のローカライズ回帰を含むfocused test 3件が合格した。全ヘッドレスsuiteは384件合格、0件失敗し、非表示STA WPF操作試験も合格した。KoboldCpp、表示GUI、ネットワークは起動していない。
