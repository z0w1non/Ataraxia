# SillyTavern以外のローカルAI対話製品調査と機能導入計画

機能適合性と実装順序は2026-12-05時点の調査判断である。現在の残作業と実施順は [開発計画](DEVELOPMENT_PLAN.md) を参照する。

> 本書の `IMP` は対話製品調査の改善候補を指す。再設計・GUI改善履歴の同番号とは別項目である。資料をまたぐ参照には資料名を添え、過去の番号は保持する。

> 本書は調査時点の判断と実装記録を保持する。現在の未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理し、本書の候補や順序を再開する際は現行の実装・テストと照合する。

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

## 詳細記録

調査時点の判断と実施証拠は[対話フロントエンド調査の詳細記録](LOCAL_AGENT_FRONTEND_HISTORY.md)に保管する。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。
