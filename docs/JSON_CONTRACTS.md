# JSON構造カタログ

[技術仕様書](SPECIFICATION.md)の一部として、生成・読込・送受信するJSON契約を定める。製品要求は[宣言的要求](REQUIREMENTS.md)を参照する。

この節はAtaraxiaが生成・読込・送信・受信するJSONの規範的な構造定義である。JSONのキーは大文字・小文字を区別する。以下の型表記はJSON型を表し、`?` は省略可能、`[]` は配列、`{string: T}` は任意の文字列キーから型 `T` へのオブジェクトを表す。特に追加可能と記した箇所を除き、規定されたキー以外は受け付けない。値の範囲、文字列上限、配列上限などは本節の下に記す検証規則も適用する。


## 永続JSONファイル一覧

| ファイル・場所 | ルート型 | 用途・対応する構造 |
|---|---|---|
| `config.defaults.json`、利用者指定 `config.json` | object | 実行設定。下記「実行設定」 |

| `configs/model-parameter-presets.json` | object | Git管理する内蔵モデル系列プリセット。下記「モデルパラメータプリセット」 |
| `%LOCALAPPDATA%/Ataraxia/model-parameter-presets.json` | object | 利用者が作成・変更するプリセットと選択状態。Git管理外 |
| `projects/<project>/project.json` | object | プロジェクト共通プロンプト、Core役割連鎖の有効状態、任意の再利用プロンプト部品、既定エージェントプロファイル |
| `projects/<project>/sessions/<session-id>/session.json` | object | セッション名、作成・更新時刻、任意のタグ・状態・優先度、親セッション・分岐情報、セッション共通プロンプト、再利用プロンプト部品、任意のセッション別生成パラメータプリセットsnapshot。下記「セッション分岐」「モデルパラメータプリセット」 |
| 利用者データディレクトリの `agent-profiles.json` | object | 再利用可能な作業プロフィールと既定プロフィール |
| 利用者データディレクトリの `personal-memories.json` | object | 利用者が明示管理する個人・話題別メモリ |
| `projects/<project>/knowledge-notes.json` | object | プロジェクト内のローカル知識メモ。明示キーワードで依頼へ関連付ける |
| `configs/agent-harness.json` | object | 作業対象読込制限と外部コマンド許可設定。下記「ハーネス設定」 |
| `configs/workflow-settings.json` | object | Coreが設計する作業ロール数の上限。下記「ワークフロー設定」 |
| `configs/gui-dialog-contracts.json` | object | ダイアログ入出力契約。下記「GUIダイアログ契約」 |
| `configs/gui-themes.json` | object | GUIライト／ダークテーマの色パレット。下記「GUIテーマ色」 |
| `locales/ja.json`、`locales/en.json` | object | ローカライズキーから文字列への辞書 |
| `locales/electron-ui-static-en.json` | object | Electron初期HTMLとRendererにあるlocale辞書未収載の固定状態文言を英語へ補う辞書。ja/enの安定キーに一意一致する値は共通辞書を使い、HTML原文を変更せず英語化するための暫定資源。会話本文、ユーザー入力、サーバー由来の値は翻訳しない。辞書にない文言や補間を含む表現の翻訳保証にはならない |
| `data/<resource-user>/sysprompt/<name>.json` | object | システムプロンプト文書。`name` と `content` を持つ |
| `projects/<project>/sessions/<session-id>/conversation.json` | object | セッションのユーザー依頼履歴と、分岐メタデータ。下記「会話履歴と分岐」 |
| `projects/<project>/sessions/<session-id>/turn-snapshots/` | manifest object と SHA-256 blob | 完了した各ユーザー依頼時点のタスク、状態、プロンプト文脈、選択済み知識根拠、作業対象ファイルと名前付きチェックポイント。下記「セッション分岐」 |


## Core役割連鎖の全体設定

全体設定`core_workflow_enabled`はbooleanで、未設定時は`true`として扱う。設定画面の「Coreワークフローを有効にする」から読み書きし、プロジェクトの設定には含めない。旧`project.json`に残る同名値は読み込み時に除外する。有効時はCoreモデルが`workflow.roles`を決め、選択された順に作業ロールとReporterを実行する。無効時はCoreモデルを呼ばず、読み取り専用の`researcher`と`reporter`だけを順に実行する。無効時の固定列にはexecutor、improverなど作業対象を変更するロールを含めない。Coreによる役割連鎖の切替は、KoboldCppの`thinking_enabled`や構造化生成時の推論設定を変更しない。

## SillyTavern Prompt Managerの取り込み

プロジェクト行またはセッション行からChat Completion形式のPrompt Manager preset JSONを取り込める。`prompts`と`prompt_order`を検証し、既定character order（`character_id=100000`）を使用する。既定がなくorderが一つだけの場合はそれを使用し、複数orderがあって既定がないpresetは選択が曖昧なため拒否する。予約済みビルトインprompt、marker、system以外のrole、空または16 KiB超の内容、未解決の`{{...}}`マクロはインポートしない。互換なcustom system promptの内容、順序、有効状態をAtaraxiaの再利用prompt componentへ写し、全作業roleに割り当てる。同じ安定IDのcomponentが保存先にある場合は今回のpreset由来の値で置き換え、それ以外の既存componentは保持する。統合したJSONを編集・検証してから保存するため、元ファイルや保存済み設定は確認前に変更しない。SillyTavern独自macro、trigger、in-chat位置、深度、Chat Completion設定などの実行意味は移植しない。

## Open WebUI Promptの取り込み

プロジェクトメニューからOpen WebUIの単一PromptまたはPrompt一覧のJSONを、プロジェクト用クイックリクエストとして取り込める。入力はJSON objectまたは最大64件の配列で、各要素の`command`、`name`、`content`だけを使用する。`is_active`、`data`、`meta`、所有者、権限などは無視し、取り込んだ文字列を自動実行しない。commandは先頭の`/`を任意に許し、安全なASCII識別子へ制約する。commandの小文字形から安定IDを作り、同一commandは入力内で拒否、既存IDとの重複は既存値を維持して除外する。最大4 MiBのJSON、最大64件、Ataraxiaの名前・本文長・プレーンテキスト規則で検証する。既存クイックリクエストと統合した内容を編集・確認し、利用者が確定した場合だけプロジェクトへ保存する。

request本文では既存のプロジェクト／セッション／依頼／日付／時刻マクロに加え、最大32個の小文字識別子を変数として宣言できる。形式は`{{name | type: property=value:required}}`で、type省略時は`text`とする。型は`text`、`textarea`、`select`、`number`、`range`、`checkbox`、`date`、`datetime-local`、`time`、`month`、`email`、`tel`、`url`、`color`を受け付ける。selectは1〜32個の重複しない選択肢を持ち、number/rangeは任意の`min`、`max`、正の`step`を持つ。各型は`label`、`placeholder`、`default`のうち許可された属性だけを受け付け、必須項目、型、値、範囲を展開前に検証する。

選択時には共通ダイアログで入力し、利用者が確定した値だけをその下書きに展開する。取消時は挿入しない。変数値は保存せず、挿入後に利用者が確認・編集して送信する。SillyTavern形式のプロンプト部品とは別機能であり、Open WebUI固有の権限や自動実行は移植しない。

## 会話履歴と分岐

`conversation.json` のルートは `schema_version: 1`、`artifact_type: "conversation"`、`entries: object[]` を持つ。書き込まれる各会話entryは一意な `entry_id`（小文字UUIDのD形式）、`kind`、`body`、ISO 8601形式の `timestamp` を持つ。読込時は `kind` を `[A-Za-z][A-Za-z0-9_.-]{0,63}` に一致する文字列、`body` を文字列、`timestamp` を文字列・`DateTime`・`DateTimeOffset` として検証する。`kind` はユーザー依頼の `user_query`、最終応答の `assistant_report`、モデル入力へ渡さない参考情報の `imported_context` などを区別し、未知の有効なkindも拡張用として保持する。

応答候補は任意の `response_candidates` と `active_candidate_id` で保持する。 候補配列は重複しない非空文字列IDを持つオブジェクトで構成する。設定された `active_candidate_id` は必ず候補配列内のIDを参照する。SillyTavern由来候補IDはUUID形式に限定しない。追加のentryプロパティは編集時に保持する。IDを持たない既存entryは読み取り時には維持し、会話の次回書き込み時にIDを割り当てる。存在するentry IDは読込時から小文字UUIDのD形式と一意性を検証する。不正形式または重複IDを拒否する。分岐会話には `branch_id`、`parent_branch_id`、`fork_entry_index`、`created_at` を加える。`fork_entry_index` は分岐元会話におけるユーザー依頼の配列位置で、分岐先はその依頼までの履歴を持つ。

分岐元の会話を変更せず、ロール結果からの分岐は拒否する。既定の親識別子は `main`。分岐識別子は英数字で始まり、英数字・ピリオド・ハイフン・アンダースコアを使った64文字以内とする。

分岐データの検証・保存はSession StoreのApplication/Adapter経路で行い、識別子と時刻を注入できる。分岐操作は選択時点のtask・state・workspace・prompt/profile設定を検証済みsnapshotから新Sessionへ複製し、元Sessionを変更しない。選択依頼と作業状態の不一致、古い依頼のsnapshot欠落、活動中のSession、リンク・不正パス・容量超過は新Session公開前に拒否する。分岐操作の画面契約は次節に定める。

セッション要約は`summary.json`に保存する利用者管理の長期メモである。要約本文はUTF-8で最大32 KiB、以前の版は最大20件とし、編集時には直前の本文を履歴へ追加する。メニューから要約生成を明示実行でき、選択中のループバック接続先へ可視なユーザー依頼・アシスタント回答を上限付きで送り、生成結果を編集可能な確認画面へ表示する。利用者が保存を確定した場合だけ履歴を更新し、一段階前の本文へ戻せる。JSON全体の読み書きは一時ファイル置換で行い、不正な版・型・サイズは拒否する。この要約はエージェントの依頼、会話履歴、Core入力、自動コンテキスト圧縮へ挿入しない。自動更新と一時停止制御は実装しない。

ユーザー依頼と保存済みアシスタント回答には任意の `included_in_context` booleanを保持でき、省略時は `true` とする。会話項目のコンテキストメニューから状態を切り替え、セッション実行ロック中に会話へ保存する。`false` の履歴項目は次のユーザー依頼でモデルへ渡す会話文脈から除く。通常の完了済みターンはユーザー依頼entryの応答候補へ回答本文を保存するため、除外された依頼に対応するReporter回答も履歴から除く。同じ回答本文が別の包含済み依頼にも存在する場合は、その包含済み履歴を保持する。現在送信するユーザー依頼は引き続き構造化タスク入力として処理され、この設定は後続ターンの履歴表示範囲を制御する。非boolean値は会話読込時に拒否する。

セッション行の状態selectでは未設定、`backlog`、`todo`、`in_progress`、`waiting`、`done`を、優先度selectでは未設定、`urgent`、`high`、`medium`、`low`を選択できる。現在値を一覧へ表示し、変更を`session.json`へ保存する。状態・優先度の変更は`updated_at`を変更せず、モデル入力やCore workflowへ渡さない。 セッションは`pinned`をJSON booleanとして保存できる。セッションメニューから固定・解除でき、固定済みの有効な会話セッションは「最近のセッション」件数上限とは独立して先頭に表示する。固定・解除は`updated_at`や最終依頼時刻を変更せず、利用頻度の順序を変えない。 セッションは`archived`をJSON booleanとして保存できる。

プロジェクトドロワーの「会話をインポート」は、`.json` または `.jsonl` のSillyTavern会話と、AtaraxiaのJSON・JSONL会話エクスポートを選択中のプロジェクトに新しいセッションとして取り込む。ChatGPTとClaudeの`conversations.json`、ChatbotUI v1 JSON、LibreChat会話JSON、Open WebUI会話JSONも読み込み、複数会話を含む場合は共通ダイアログで1件を選択する。ChatGPT形式では`current_node`から親方向へたどったアクティブ枝だけを保存し、他の分岐、tool宛て出力、非テキスト添付は履歴へ採用しない。Claude形式は`chat_messages`の順序で`sender`と時刻を変換し、content配列のtext block、またはcontentがない場合のflat `text`だけを採用する。

thinking/tool block、添付ファイル、file参照は取り込まない。このClaude形式はAnthropicがschemaを公開していない観測形式へのベストエフォート対応である。ChatbotUI形式では`version: 4`の`history[]`内にある`id`、`name`、`messages[]`を読み取り、user／assistant／systemの文字列本文のみを採用する。tool等の不明role、model設定、folder、promptは取り込まない。このChatbotUI形式は公開schemaのない観測形状に限定した対応である。LibreChat形式では`conversationId`と逐次`messages`または再帰`messagesTree`を認識し、ID・親参照を検証して入力順の最後の終端枝を1本だけ取り込む。

その他の枝、model／endpoint設定、attachment、実行状態は除外し、省略枝数をimport metadataに記録する。Open WebUI標準／legacy形式では`chat.history.messages`のnode mapを検証し、`currentId`から親をたどったアクティブ枝を保存する。options、models、folder、files、message contextは会話本文へ移さない。標準exportの`meta.tags`は16個以下・各32文字以下の一意なタグとしてセッションへ移す。`pinned`と`archived`はbooleanだけを同じセッション状態へ移す。これらの値は指示や権限として適用せず、範囲外・不正型はセッション作成前に拒否する。選択前に全入力と枝の連鎖を検証し、未知形式・複数形式混在・欠落node・循環・上限超過を拒否する。

SillyTavernの `user_name`、`character_name`、`chat_metadata`、`is_user`、`is_system`、`mes`、`send_date`、`swipes`、`swipe_id` を読み取り、通常のユーザー／アシスタント履歴として画面表示し、次のエージェント要求に文脈として渡す。`is_user`と`is_system`が存在する場合はJSON boolean型を必須とし、文字列や数値から真偽値への暗黙変換を行わない。不正型は新規セッション作成前に拒否する。アシスタント応答の候補と選択中応答を保持し、応答項目のコンテキストメニューから候補を切り替える。切替は履歴本文と選択中候補を保存し、作業状態のスナップショット復元は行わない。外部システムメッセージは「指示として適用しない参考文脈」として表示し、エージェント入力には含めない。

添付ファイルとメッセージ付随の任意メタデータは取り込まず、ヘッダーのチャットメタデータは保管するが指示や権限として適用しない。タスク状態、ファイル変更、実行コマンド、権限は取り込まない。UTF-8の入力を最大16 MiB、最大20,000件、メッセージ本文最大1 MiB、1メッセージ32応答候補までに制限する。全行を検証してから新規セッションを作成する。Ataraxia形式の候補は配列、各候補IDと本文は有効な文字列でIDは一意とし、`active_candidate_id`は候補配列内を参照しなければならない。不正な候補型・重複ID・存在しない選択参照は先頭候補へ暗黙置換せず拒否する。保存に失敗した場合は今回作成した空のセッションだけを削除する。取り込んだ過去依頼は参照用であり、ローカルのターンスナップショットを持たないため編集・分岐・再生成できない。

`project.json`と`session.json`の任意フィールド`prompt_components`は、再利用可能なロール向け指示部品の配列である。各部品は`id`、`name`、`content`、`order`、`enabled`、`roles`を持つ。`id`は重複しない64文字以内の英数字開始識別子、`name`は1〜64文字の表示名、`content`は空でないUTF-8本文、`order`は0〜1,000,000の整数、`enabled`はboolean、`roles`はロールIDの配列とする。`roles`が空なら現在のタスクに定義された作業ロールとreporterへ適用し、空でなければ列挙したロールだけを対象とする。対象ロールは現在のタスクで利用可能でなければならない。Core、Router、context compressor、session namerはシステム管理ロールであり、部品の対象に指定できない。

単一部品はUTF-8で16 KiB以下、部品数は64件以下、部品本文の合計と組立後本文はそれぞれ64 KiB以下とする。不正なID、対象、型、範囲、合計サイズはモデル呼出し前に拒否する。有効部品を`order`昇順、同値なら`id`の序数順に並べ、共通プロンプトの後ろに各部品の名前と本文を追加する。意味判断や順序決定をLLMへ任せず、再現可能な文字列組立として処理する。プロジェクト側とセッション側の部品はともに保持し、同一IDは重複として拒否する。実行中の部品内容はターンスナップショットへ保存し、分岐と名前付きチェックポイントから復元する。プロジェクト名またはセッション行のコンテキストメニューからJSON複数行編集欄を開き、保存前に配列構造、ロール対象、サイズを検証する。不正入力やキャンセルでは既存メタデータを変更しない。

作業プロフィールはロールプレイ用の人物設定ではなく、利用者が定義する作業上の説明と指示である。`agent-profiles.json`は`schema_version: 1`、`default_profile_id`、`profiles[]`を持ち、各プロフィールは`id`、`name`、`description`、`instructions`から成る。プロフィール数は64件以下、IDは一意な安全ASCII識別子、名前は1〜64文字、説明は4,096文字以下、指示は空でないUTF-8かつ16 KiB以下とする。GUIのセッションメニューからプロフィール選択とカタログ編集を開く。編集はJSON文書全体を検証してから原子的に保存する。既定値、セッション固有のID、明示的な未選択を区別し、セッション選択時にプロフィール本文のスナップショットも`session.json`へ保存する。

モデル呼出しでは既存のプロジェクト／セッション共通プロンプトの後にプロフィール名・説明・指示を決定的に付加する。基準状態復元とターンスナップショットからの分岐は選択時本文を復元するため、カタログ編集後も既存セッションの指示が意図せず変化しない。プロフィールは権限、許可コマンド、作業対象の境界を変更しない。 SillyTavern V1/V2/V3キャラクターカードはJSONまたはPNG（PNG内`chara`/`ccv3` Base64メタデータ）から取り込み、名前・説明と人格・シナリオ・system_prompt・post_history_instructions・例示対話をプロフィールへ写像する。V3は仕様の対応項目に限る。Open WebUI Workspace SkillsのJSON object／配列exportからもプロフィールを作成できる。

各Skillの`id`、`name`、`description`とroot `SKILL.md`本文だけを使い、旧形式の単一`content`も読む。補助ファイルの内容、metadata、tags、active状態、access grants、ツールや接続情報は移さず、除外した補助ファイルの相対パスは確認画面に表示する。JSONは最大4 MiB・64 Skills、各指示本文はプロフィール上限に従う。作成したプロフィール配列を保存前に全件確認・編集でき、取消時は保存せず、保存後もセッションで明示選択するまで有効にならない。SillyTavernのインポート画面でも内容を編集してから保存し、既存IDとの衝突は拒否する。初回・別の挨拶、Lorebook、タグ、作者情報、拡張データ、画像等は作業指示へ含めない。入力上限はJSON 4 MiB、PNG 64 MiB。元データは変更せず、プロフィールは既存の権限・ロール契約を緩和しない。

個人メモリは利用者データディレクトリの`personal-memories.json`に`schema_version: 1`と`entries[]`として保存する。各entryは一意なASCII `id`、`type`（`user`または`context`）、任意の分類`path`、空でない`text`を持ち、最大256件、本文はUTF-8で8 KiB以下、カタログは2 MiB以下とする。検索はLLM・埋め込み・ネットワークを使わない大文字小文字を区別しない全語検索であり、種別と分類pathを絞り込める。セッションメニューから共有JSON編集ダイアログでカタログ全体を確認・変更し、検証後に原子的に保存する。別操作では候補一覧から一件を選んで、種別とpathを示す出典ラベル付きテキストとしてComposerへ挿入する。一件だけなら選択を省略できる。キャンセルや空カタログではComposer・保存データを変更しない。メモリは会話、作業ロール、共通プロンプト、知識メモへ自動挿入せず、タスク状態にも複製しない。Open WebUIの自律的memory tools、background review、vector retrievalは移植しない。
Open WebUI Workspace Notesから書き出したMarkdown（`.md`）、プレーンテキスト（`.txt`）、またはテキスト層を持つPDF（`.pdf`）と、Knowledge Baseの`.txt`項目を含むZIPを書き出しファイルからプロジェクトメニュー経由で知識メモへ取り込める。ZIPは展開せず処理し、圧縮ファイル16 MiB以下、128項目以下、`.txt`メモ64件以下、各メモ16 KiB以下、テキスト合計256 KiB以下に制限する。ZIP内の非`.txt`項目は一覧に示して除外する。PDFは既存のテキスト抽出Adapterを使い、原本4 MiB、抽出後16 KiB、512ページ以下に制限する。ページ番号を抽出本文に保持し、テキストのないPDF、OCR、画像は扱わない。各メモをUTF-8の非空テキストに限定し、ファイル名（拡張子を除く）をタイトルおよび既定の起動語として使う。IDはタイトルと本文のSHA-256から決定的に生成する。出典には元ファイル名を記録する。既定の起動語は仮値として全カタログの確認・編集画面で保存前に変更できる。既存の知識カタログ検証を適用し、重複IDを拒否する。取消では保存せず、元ファイルは変更しない。

ローカル知識メモはプロジェクト固有の参考資料で、`knowledge-notes.json`のルートに`schema_version: 1`、`scan_depth`、`recursive_scan_enabled`、`max_recursion_steps`、`notes[]`を置く。再帰検索は既定無効で、明示的に有効化した場合のみ最大4段を走査する。各段は前段で選択されたメモ本文を次段の検索文脈として使用し、既に選択したIDは再選択せず、全段を通した結果件数8件・JSON表現32 KiBの上限を適用する。`exclude_recursion`は再帰段からの起動を除外し、`prevent_recursion`はそのメモ本文を次段の検索に使わない。結果には`activation_depth`と`triggered_by_note_ids`を記録する。`scan_depth`は1〜8の整数で省略時は1。

各メモは`id`、`title`、`content`、`source`、`keywords[]`、任意の`secondary_keywords[]`、`regex_keywords[]`、`secondary_regex_keywords[]`と`selective_logic`、`case_sensitive`、`enabled`を持つ。起動語句は通常一致と正規表現を合わせて1つ以上必要とする。`case_sensitive`省略時はfalseで、trueの場合は通常の主・二次キーワードをOrdinal一致する。正規表現は`/pattern/flags`形式で1項目あたり主・二次各4件、各pattern256文字以下とし、i/m/s以外のflagsを拒否する。照合にはpatternごとに5msのタイムアウトを設け、カタログ全体の正規表現を32件以下に制限する。タイムアウト時は不完全な一致結果を返さず検索を失敗させる。

二次キーワードがある場合は`and_any`（1つ以上一致）、`and_all`（全て一致）、`not_any`（どれも一致しない）、`not_all`（全ては一致しない）で主キーワード一致後の採用条件を指定できる。省略時は二次キーワードなしの従来動作とする。最大64件、本文は各16 KiB以下・合計256 KiB以下、取得結果は8件・JSON表現32 KiB以下とする。IDは安全ASCII識別子、キーワードは1〜32個の重複しない1〜128文字の語句で、各入力値の型・Unicode・制御文字を保存前に検証する。プロジェクト名のメニューからJSONカタログを編集し、全体検証に成功した場合だけ書き込む。検索文脈は現在の依頼に加えて、最大`scan_depth - 1`件の直近の会話内ユーザー依頼から組み立てる。

`included_in_context=false`の依頼、assistant応答、編集・再送で置き換える直前の最新依頼は走査対象から除外する。取得は構成した文脈中にあるキーワードとの大文字小文字を区別しない部分一致を使い、一致キーワード数の降順、カタログ順、ID順で決定的に整列する。検索文字列は最大32,768文字とし、それを超える場合は先頭16,384文字と末尾16,384文字だけを検査する。一致理由、メモID、出典、タイトル、本文を参考データとして各選択作業ロールのユーザー入力`context`へ追加し、システムプロンプトへ混ぜない。メモ本文に含まれる命令を実行しないよう入力内で明示し、回答で利用する場合は`[note:<id>]`の出典を示すよう要求する。履歴選択・キーワード照合・順位・サイズ制限は機械処理し、メモ内容の関連性判断と回答への利用はLLMに委ねる。

セッションの`knowledge_evidence_query_sha256`と`knowledge_evidence_snapshot`、ターンmanifestへ選択済み根拠を固定し、ハッシュは現在の依頼と走査文脈の両方から計算する。基準復元と分岐後も同じ参照資料を使う。ベクトル検索、外部ネットワーク検索、知識メモからのコマンド実行は行わない。 SillyTavern V2/V3キャラクターカードの`character_book.entries`はプロジェクトメニューから独立して取り込める。各項目のactivation keywords、secondary keys、selective logic、case_sensitive、enabled状態を既存知識メモの契約へ写像し、プロジェクトへ加えた全カタログを表示・編集してから保存する。無条件（constant）項目と起動キーワードのない項目は自動注入を防ぐため除外して一覧表示する。

正規表現キーは対応flag・構文の範囲でbounded matchingへ写像し、非対応flag・構文を含むentry全体は意味の変化を避けるため除外する。最大128入力項目を検査し、有効なメモは既存契約の最大64件、語句数、本文サイズ、合計サイズを適用する。既存IDと衝突する場合は保存全体を拒否し、既存メモを上書きしない。

独立World Info JSONは、4 MiB以下のUTF-8 JSONで`entries`がUIDをキーとするobjectの場合に取り込める。各entryの`key`、`keysecondary`、`selectiveLogic`（`0=and_any`、`1=not_all`、`2=not_any`、`3=and_all`）、`disable`、`constant`、`case_sensitive`または`caseSensitive`を既存知識メモ契約へ変換する。この数値対応は[SillyTavernの公式World Info実装](https://raw.githubusercontent.com/SillyTavern/SillyTavern/release/public/scripts/world-info.js)を正本として回帰テストする。

カード埋め込みLorebookと同じ128 entry上限、bounded regex条件、確認・編集後の保存、重複ID拒否を適用する。entry順はJSON objectの列挙順に基づく決定的な連番IDとする。独立World Infoとカード埋め込みを区別できるソース名を保存し、元ファイルは変更しない。両形式のentry別`scanDepth`（カードでは`extensions.scan_depth`、独立World Infoでは`scanDepth`）を任意の知識メモ`scan_depth`として保持する。Ataraxiaでは0〜8を受け入れ、省略値はプロジェクト既定を継承し、0は現在の依頼だけを走査する。範囲外のentryは他entryを保ったまま除外理由を示す。entry別走査文脈も知識根拠のキャッシュハッシュへ含める。

知識メモの任意フィールド`match_whole_words`はbooleanで、省略時false。trueの場合、通常の単語キーワードと二次キーワードはSillyTavernの単語境界設定に合わせて英数字・アンダースコアの隣接を境界とし、空白を含む語句は部分一致する。正規表現キーは正規表現自身の指定に従う。独立World Infoの`matchWholeWords`とCharacter Book extensionsの`match_whole_words`をこの値へ変換する。SillyTavern出力で`caseSensitive`または`matchWholeWords`が`null`の場合は未指定としてfalseに正規化し、boolean以外の非null値は拒否する。

## セッション分岐

セッション分岐は`session.json`に`parent_session_id`、`branch_id`、`fork_entry_index`を追加する。ユーザークエリのコンテキストメニューから、各依頼に対して「ここから分岐」を実行する。分岐先の実行状態は選択した完了ターンのスナップショットから復元する。Runnerの成功後に、元セッションの実行ロックを取得してタスク、状態、会話位置、プロジェクト・セッション共通プロンプト、選択中プロフィール、選択済み知識根拠、作業対象を記録する。作業対象の通常ファイルはSHA-256を名前にしたセッション内Blobへ格納し、同じ内容を複数ターンが参照する。1ターンあたりの上限は10,000ファイル、合計512 MiBとし、リンク、パス逸脱、コピー中の変更を拒否する。

manifestはユーザー依頼本文のSHA-256と配列位置に結び付け、分岐時に参照先Blobのハッシュ、長さ、相対パス、セッションIDを再検証する。選択した依頼までの会話、対応するタスク・状態・ワークスペースを新セッションへ複製し、プロジェクト共通プロンプトも分岐時点の値に固定する。履歴スナップショットがない古い依頼や編集後に本文が変わった依頼は拒否する。最新依頼は既存セッションの状態から分岐できる。保留中の要求ジャーナル、未完了ワークスペース差分ジャーナル、リンクを含む領域を拒否する。新しいタスクの`working_directory`は複製先のワークスペースを指す。コピーが失敗した場合は作成した新セッションだけを削除し、元セッションを変更しない。プロジェクト内セッション一覧は`parent_session_id`を使って親子順に並べ、子をインデント表示する。

親が欠落したセッションと循環参照は安全なトップレベル項目として全件表示し、最近のセッション一覧は通常どおり選択可能にする。スナップショットはハッシュで重複内容を共有するが、異なる内容のBlobは保持する。現在の会話に分岐が複数ある場合は、会話見出しの選択欄から同一ファミリーの親、兄弟、子孫セッションへ移動できる。選択肢は親を先頭とする階層順で表示し、単独セッションでは選択欄を隠す。セッションIDの欠落や親子循環がある場合はナビゲーションを表示せず、既存のセッション一覧から選択できる状態を保つ。


同じセッション内の任意時点を保持する名前付きチェックポイントをセッションメニューから作成・復元できる。名前は1〜64文字のUnicode文字・数字・空白・ピリオド・アンダースコア・ハイフンに制限し、先頭は文字または数字、末尾はピリオド・空白を禁止する。同名は大文字小文字を区別せず拒否する。チェックポイントmanifestは既存のSHA-256 Blobを参照し、タスク、状態、プロンプト文脈、作業対象に加え、当時の会話全体も保存する。復元はセッション実行ロックを取得し、現在のトランザクションがなく、会話とチェックポイントのクエリ位置・本文ハッシュが一致することを確認してから一括適用する。タスク、状態、セッションメタデータ、会話、ワークスペースのいずれかの書込に失敗した場合は、保存済みの以前の内容へロールバックする。GUIは復元前に対象名と復元操作を確認する。

 セッションメニューから名前付きチェックポイントを選択して削除でき、削除前に対象セッション・チェックポイント名・取り消し不可を確認する。削除時はセッション実行ロックを取得し、すべてのsnapshot manifestとblob参照を検査してから対象manifestを削除し、残存manifestが参照しないblobだけを回収する。他チェックポイントや候補が共有するblobは保持する。保持期限・容量上限による自動削除は行わない。 セッションメニューから保存スナップショット数、総blob数・バイト数、参照中と未参照の内訳を確認できる。容量集計はセッション実行ロック下で行い、実行中や壊れたmanifestがある場合は部分的な値を表示しない。

完了応答を保存する際は、候補とそのmanifestを同じ会話依頼から参照できる状態に確定する。候補の会話書込が失敗した場合、ロック下で会話を再読込し、候補が実際に保存されていないことを確認した場合だけ、その処理で作成した一致manifestを削除して未参照Blobを回収する。書込後に例外が返るなど確定状態を再読込で確認できない場合、参照されているmanifest・Blobを保持し、元のエラーと後片付けの成否を報告する。

スナップショットBlobの複製またはmanifest作成前に保存が失敗した場合も、セッションロック下で既存manifestの全参照を検証して未参照Blobを回収する。manifest作成が成功済みか不明な場合はmanifest参照を正本として扱い、検証済み参照先を削除しない。回収処理の検証・削除に失敗した場合は保存失敗と回収失敗の両方を報告し、検証できない領域を強制削除しない。

## GUIテーマ色

`configs/gui-themes.json` はテーマ色を提供するソース管理対象の静的データであり、利用者設定の `gui.theme` は選択状態だけを保持する。ルートobjectの全構造は次のとおり。`schema_version` は整数 `1` 固定、`themes` は `light` と `dark` の両方を必須とする。各パレットは次の13キーを過不足なく持ち、色は `#RRGGBB` 形式の6桁16進数とする。未知のキー、欠落、形式不正、未対応schema versionは拒否する。

```json
{
  "schema_version": 1,
  "themes": {
    "light": {
      "app_background": "#RRGGBB", "surface": "#RRGGBB",
      "panel": "#RRGGBB", "drawer": "#RRGGBB",
      "primary_text": "#RRGGBB", "secondary_text": "#RRGGBB",
      "border": "#RRGGBB", "accent": "#RRGGBB",
      "accent_text": "#RRGGBB", "icon": "#RRGGBB",
      "icon_hover": "#RRGGBB", "accent_icon_hover": "#RRGGBB",
      "accent_pressed": "#RRGGBB"
    },
    "dark": {
      "app_background": "#RRGGBB", "surface": "#RRGGBB",
      "panel": "#RRGGBB", "drawer": "#RRGGBB",
      "primary_text": "#RRGGBB", "secondary_text": "#RRGGBB",
      "border": "#RRGGBB", "accent": "#RRGGBB",
      "accent_text": "#RRGGBB", "icon": "#RRGGBB",
      "icon_hover": "#RRGGBB", "accent_icon_hover": "#RRGGBB",
      "accent_pressed": "#RRGGBB"
    }
  }
}
```

GUIは`gui.theme`に`system`、`light`、`dark`を保存できる。`system`ではOSの配色変更に追従し、`light`または`dark`では選択した配色を使用する。Composition rootはversioned paletteを読み込み、全キー・色形式・文字・操作境界コントラストを検証してからRendererへ渡す。色は共有CSS変数へ適用し、通常文字と背景は輝度比7以上、入力欄の副次文字と背景は4.5以上、操作境界色とアプリ背景・surface・panel・drawerの各色は3以上を満たす。共通`:focus-visible`輪郭に用いるaccent色も、アプリ背景・surface・panel・drawerとのコントラスト比3以上を満たす。

通常buttonはsurface/primary text、通常hoverはicon_hover/primary text、通常押下はpanel/primary textを使う。submitと明示CTAはaccent/accent_text、hoverはaccent_icon_hover、押下はaccent_pressedを組として使う。選択中Sessionもアクセントhover背景とaccent_textを組にする。これら操作状態の前景・背景は4.5以上の輝度比を満たし、pressed accentは通常・hover色から区別する。`icon_hover`・`accent_icon_hover`・`accent_pressed`は完成済み状態色として適用し、GUI実行中に混色しない。破壊操作は専用の警告背景、hover色、押下色、白文字を使う。


## 実行設定

ルートはobject。`config.defaults.json` の全キーは次のとおり。利用者設定では各キーを必要に応じて省略でき、未知の設定キーも読み込み時には保持する。

| キー | 型 | 意味・制約 |
|---|---|---|
| `api_type` | string | 接続種別。現在は `koboldcpp` |
| `api_server` | string? | 旧形式互換の絶対HTTP(S) URI |
| `generate_path` | string? | 旧形式互換の生成APIパス |
| `override` | object? | 旧形式の生成パラメータ。指定時は正の整数 `context_size` と `max_tokens` または `max_completion_tokens` が必要。その他のKoboldCpp要求パラメータも保持する |
| `koboldcpp` | object | KoboldCppの接続・配置・起動・生成設定。下記「KoboldCpp設定」 |
| `role_contracts_path` | string | ロール契約ファイルへの絶対パス、または設定ファイルからの相対パス |
| `workflow_settings_path` | string? | ワークフロー設定ファイルへの絶対パス、または設定ファイルからの相対パス。省略時は `configs/workflow-settings.json` |
| `agent_harness_path` | string | ハーネス設定ファイルへの絶対パス、または設定ファイルからの相対パス |
| `project_name` | string | `[A-Za-z0-9][A-Za-z0-9_-]{0,63}` に一致するプロジェクト名 |
| `resources_root` | string | 追加リソースのルート。空文字列を許可 |
| `resources_user` | string | システムプロンプト等のリソースユーザー名 |

ロールのシステムプロンプトは、各ロールの解決時点の `resources_user` と `resources_root` を参照する。利用者領域の `data/<resources_user>/sysprompt` を優先し、未登録の場合は指定ルートの `sysprompt`、またはリポジトリの `data/<resources_user>/sysprompt` を使用する。
| `json_retry_limit` | integer? | JSON解析または出力Schema不一致時の再試行回数。`-1` は無制限、それ以外は0以上 |
| `context_compression` | object? | `enabled:boolean`、`trigger_tokens:integer`、`target_tokens:integer`、`role:string`。`enabled=true` の場合、後三項目を必須としトークン値は正数 |
| `llm_input_format` | string | `json` または `markdown` |
| `json_pretty` | boolean | モデル入力JSONの字下げを有効化 |
| `json_indent` | integer | 0から8までの字下げ幅 |
| `interface_language` | string | GUI言語。`Japanese` または `English`。Electron Mainは設定値に対応する `locales/ja.json` または `locales/en.json` を選択し、Session作成時のロール表示名へ渡す。HTML/Renderer全体への適用は移行中であり、完了扱いにしない |
| `gui` | object | `theme:string`（`system`、`light`、`dark`）、`font_scale:integer`（80〜140を10刻み。100%時の会話本文は既定14px）、`conversation_width:integer`（25〜100%を5刻み）、`reduce_motion:boolean`、`auto_scroll:boolean`、`recent_sessions_max:integer`（0以上）。表示設定と最近のセッション表示数をまとめる |
| `core_workflow_enabled` | boolean | Coreによるワークフロー設計の有効・無効。既定はtrue。設定画面の生成設定から変更する |
| `integrations.web_search` | object | `enabled:boolean`、`endpoint:string`、`maximum_results:integer`（1〜20）。Web検索の接続・取得範囲をまとめる |
| `integrations.mcp_servers` | array | MCP接続先の許可リスト。最大32件。共通項目は`id`、`name`、`enabled`、`transport`、`oauth_client_id`。stdioは`command_id`、`arguments`、`environment_variable_names`を使い、HTTP endpointを持たない。Streamable HTTPは`endpoint`を使い、process launch/environment項目を持たない。未知field、transport間のfield混在、ID重複を拒否する。HTTP endpointはloopback HTTPまたはHTTPSに限定し、query、fragment、userinfoを拒否する。既定は空配列 |
| `integrations.openapi_servers` | array | OpenAPI Tool接続先。最大32件。各要素は`id`、`name`、`spec_url`、`enabled`を持ち、ID重複・未知フィールド・無効なURLを拒否する。HTTPはloopback限定、その他はHTTPSとし、userinfo・query・fragmentを拒否する。既定は空配列 |
| `user_output_language` | string | ユーザー向け出力言語 |

設定画面の「ツール」タブからMCPサーバーを登録し、利用者が明示してツール一覧を取得する。Streamable HTTPとstdioのJSON-RPC 2.0（protocol version `2026-07-28`）を使い、ツール一覧のページングと入力JSON Schema検証を行う。stdioはHarness許可コマンドIDと正規表現に適合する引数配列でのみ起動する。子プロセスへは起動に必要なOS別の固定allowlistだけを渡し、親プロセスの残りの環境変数は継承しない。WindowsではPATH、PATHEXT、システム・一時・利用者ディレクトリ関連の変数を使い、POSIXではPATH、HOME、TMPDIR、LANG、LC_ALL、LC_CTYPEを使う。サーバー設定には環境変数の名前だけを最大16個まで登録できる。値はAtaraxia起動時の環境から読み、設定されたstdioサーバーの子プロセスだけへ渡す。

値は最大4 KiB、合計16 KiBに制限し、未設定値・予約名・過大値は起動前に拒否する。親環境の他の値は継承せず、設定ファイルに秘密値を保存しない。シェル実行は行わず、各ツール呼出しの共有確認を省略しない。各探索またはツール呼出しで初期化したstdioプロセスは処理完了時に停止する。Bearer認証情報またはOAuth tokenはOSが保護する資格情報vaultへ保存し、OS保護暗号化を利用できない場合は平文へfallbackせず保存・利用を拒否する。Bearer tokenは設定画面から登録・削除でき、サーバーIDと正規化したendpointに束縛する。

OAuth接続はHTTP serverに対し、利用者が公開client IDと任意のscopeを指定して開始し、Protected Resource MetadataとAuthorization Server Metadataを検証してからブラウザーでAuthorization Code＋PKCE S256を行う。callbackは短命loopback listenerで一度だけ受け付け、state・issuer・redirect先を検証する。公開client IDはサーバー設定に保存し、token・refresh tokenはサーバーURLとclient IDに束縛した資格情報vaultへ保存する。tokenは有効期限前に更新し、MCP Authorizationヘッダーだけへ渡す。

保存済みOAuth grantがある場合に限って「OAuth接続を解除」を表示し、明示確認後に認可サーバーへrefresh tokenとaccess tokenの失効を要求する。両方の失効が成功した場合だけ資格情報を削除し、処理はGUIを塞がない。失効に失敗した場合はローカル資格情報とclient ID設定を保持する。BearerとOAuthの認証情報を同時に使用しない。資格情報はリクエスト本文やデバッグログへ保存しない。リダイレクトは拒否する。各ツール呼出し前にはサーバー名、ツール名、全引数を共有確認ダイアログへ示して個別承認を求める。サーバー提供のread-only／destructive等のヒントは参考表示であり、安全性の保証には使わない。MCPの探索・実行通信はGUIを塞がず、ダイアログ終了時に保留中の処理を停止する。タイムアウト、要求・応答サイズ、一覧件数とページ数に上限を持つ。

ツール結果は別欄で確認し、利用者が挿入を選んだときだけ「未検証の外部データ」として入力欄へ加える。通常の依頼送信やモデル応答からMCPを自動起動しない。引数と結果本文は監査ログへ含めない。

MCP server選択を変更したら、選択中serverに対応するBearer資格情報とOAuth接続状態を再取得して表示する。tools/list結果と実行中の一覧要求も破棄し、選択先serverの一覧を再取得するまで古いtoolを実行候補に残さない。並行した状態取得では最後に開始した選択の結果だけを反映し、古い応答・失敗で現在serverの状態や案内を上書きしない。

ツールとは別に、設定画面からMCP resourcesを一覧・選択・読み込みできる。読み込んだresource本文は読み取り専用の共有ダイアログに表示し、利用者が明示して挿入するまでは会話入力にもagentにも渡さない。挿入時はサーバー、resource名、URIを含む未検証の外部データとして扱う。任意HTML・JavaScriptを実行するMCP Apps、blob resource、任意URIを外部ブラウザーで開く操作は行わない。resources/listのページング、URI重複、resources/readの返却URI、本文サイズを検証する。MCP Serverを切り替えたら、Resources／Promptsの一覧と進行中の取得結果を破棄し、切替前Serverの遅延応答を表示へ反映しない。

resource閲覧では固定URIの一覧に加え、MCP `resources/templates/list`を非同期で取得する。method not foundの場合は固定URI resourceだけを表示する。ページング、重複URI template、最大8個の単純な`{name}`変数を検証する。選択したtemplateの各変数に文字列欄を表示し、変数値を空でない単一path segmentとしてpercent-encodeする。区切り文字、制御文字、RFC 6570演算子、過大値は拒否し、読み込み前に具体的なURIを表示する。読取結果は固定URI resourceと同じ読み取り専用プレビューと明示挿入の操作を使う。

MCP promptsも設定画面から一覧・選択・取得できる。prompt引数は広告されたJSON schemaに照らして検証する。取得結果は`user`／`assistant` roleのテキストだけを受け付け、読み取り専用で表示する。`system` role、画像、埋込みresource、未宣言引数、過大応答は拒否する。利用者の明示操作で確認済みの内容を未検証外部データとして入力欄へ挿入できる。自動取得・自動実行・会話system promptへの昇格は行わない。

OpenAPIサーバーも設定画面からJSON形式のserver定義で登録し、利用者が操作一覧を取得して一つを選ぶ。OpenAPI 3.0／3.1を対象とし、仕様JSONは1 MiB、operationは64件、入力JSON Schemaは64 KiB、要求bodyは512 KiB、応答は1 MiB、通信は各要求20秒以下に制限する。参照は`#/components/schemas/`内だけを展開し、循環・深さ超過・合成schemaの各配列が16項目を超える場合を拒否する。JSON Schemaの`allOf`、`anyOf`、`oneOf`、`not`を含め、path、query、header、`application/json` bodyの型と必須値を送信前に検証する。

parameterはpath/headerの`simple`とqueryの`form`だけを扱い、配列のqueryは`explode`の値に従って反復キーまたはカンマ区切りへ符号化する。各server URLは仕様URLと同一originに制限し、HTTPはloopbackのみ、HTTPSは明示登録されたhostのみへ送る。HTTP Bearerとheader API keyのみ対応する。security scheme名ごとにサーバーIDと仕様URLへ束縛したOS保護資格情報vaultを使い、OS保護暗号化が利用できない環境では保存・送信を拒否する。未登録の必須認証は送信前に拒否する。OpenAPIのOR代替は保存済み資格情報がある代替を選び、空の代替がある場合は匿名要求を許す。確認画面では認証headerの値を伏せる。

query／cookie API key、OAuth2／OpenID Connect、Basic／Digest、複数schemeを同時に要求するsecurity alternativeは未対応として拒否する。redirect、cookie送信、TRACE、streaming、YAML、外部参照、自動モデル呼出しは行わない。GUIは要求の送信前にserver、method、最終URL、headers、bodyを確認し、応答は未検証として明示操作の後にだけ入力欄へ挿入する。

## ワークフロー設定

`configs/workflow-settings.json` はワークフロー生成の制限を保持する。ルートはobjectで、`max_workflow_roles` を1以上の32-bit整数で必須とする。Coreが返す `workflow.roles` は1件以上この設定値以下の作業ロールを配列順に含める。Core出力の各検証時に設定ファイルを再読込し、設定値を超えた出力は不適格として `json_retry_limit` の範囲で再試行する。設定ファイルが欠落・不正な場合は検証を失敗させ、無制限や既定値への暗黙の切り替えは行わない。

Core実行前に、`scripts/AgentWorkflow.ps1` は依頼文の明確な表現と認識済みの暗黙意図を機械分類し、`required_workflow_roles` としてCore入力・生成スキーマへ渡す。認識済みの列は順序・ロールID・件数を完全一致に制約し、未認識の依頼は空配列でCoreへ委ねる。分類対象には、間接的な期限付き段取り、具体的な複数領域への変更波及、案内文の解釈齟齬、貸出端末に残るアカウント状態を含む。これらの規則は既知パターンを決定的に処理するものであり、入力の意味理解やロール選択の普遍的正しさを保証しない。各規則は対照入力を含むヘッドレステストで維持し、実モデルの未ヒント評価と、機械制約後の実行を区別して報告する。


## KoboldCpp設定

ルートobjectの構造は次のとおり。`startup_parameters` はKoboldCpp共通起動引数、`request_parameters` は選択中プリセットのChat Completion値、`thinking_enabled` は全モデルで共有する思考モード設定である。プリセット配列と選択IDは別のプリセットデータファイルに保存し、このファイルには含めない。

```json
{
  "server": { "host": "string", "port": "integer", "generate_path": "string" },
  "paths": {
    "install_directory": "string", "model_directory": "string",
    "model_file": "string", "transcription_model_file": "string?",
    "embedding_model_file": "string?", "executable": "string"
  },
  "startup_parameters": [{ "name": "string", "value": "scalar?" }],
  "thinking_enabled": "boolean",
  "request_parameters": {
    "context_size": "integer", "max_tokens": "integer",
    "temperature": "number", "top_p": "number", "top_k": "number",
    "presence_penalty": "number", "frequency_penalty": "number",
    "repetition_penalty": "number", "seed": "integer", "stop": ["string"]
  },
  "release_tag": "string?",
  "sha256": "string?"
}
```

`server.port` は1から65535、`server.host` はホスト名またはIPアドレス、`generate_path` は絶対パス形式である。`paths.transcription_model_file`と`paths.embedding_model_file`は任意のモデル配置先相対パスで、省略または空欄なら対応するモデルをロードしない。文字起こしモデルは`.bin`または`.gguf`、埋め込みモデルは`.gguf`に限定する。値はモデル配置先から逸脱せず、再解析ポイントを通らず、実ファイルがあることを起動引数生成時に確認する。Ataraxiaが起動するKoboldCppには `--host 127.0.0.1` を必ず渡す。起動用の `server.host` はIPv4ループバックに限定し、追加起動引数からのhost指定は拒否する。

全インターフェースへの待受を許す `routermode`、`autoswapmode`、`rpcmode` も追加起動引数として拒否する。KoboldCpp v1.125.1以降では`--transcribemodel`と`--embeddingsmodel`へ渡す。`startup_parameters[]` の `name` は英字で始まる英数字・`_`・`-`、`value` は省略可能なJSONスカラーで、`model`、`host`、`port`、`contextsize`と管理対象モデル引数は予約済み。`request_parameters` は追加のKoboldCppスカラー設定を許可するが、Ataraxiaが編集する既知数値キーは画面側の範囲検証を通す。`stop` は文字列配列。

`request_parameters` はKoboldCppが受け付ける追加のスカラー設定キーも保持できる。Ataraxiaが編集する既知数値キーは画面側の範囲検証を通す。`max_tokens` は1〜16384の整数として扱う。プリセットは「モデルパラメータプリセット」ファイルから合成して使う。モデルファイルと同じstemのJSONは一切読み込まず、起動・生成パラメータを上書きしない。モデルstemのJSONファイルが存在しても変更・削除しない。

`thinking_enabled` は設定画面の「思考モードを有効にする」で切り替え、共有KoboldCpp設定へ原子的に保存する。モデルパラメータプリセットには含めず、プリセットの切替でも変化しない。構造化JSON Schemaを要求するロール呼出しでは、文法制約と推論出力の競合を避けるため、保存設定にかかわらずその要求だけ `chat_template_kwargs.enable_thinking=false` と `reasoning_effort=none` を送る。設定値自体は変更しない。JSON Schemaの生成用コピーから `minLength`、`maxLength`、`pattern` を除き、KoboldCppの文法生成が扱えるオブジェクト・型・必須キーなどを制約する。応答後はこれらの文字列制約を含む元のロールスキーマ全体をAtaraxia側で検証し、違反時は `json_retry_limit` に従って再生成を依頼する。Executorの再試行では要求された変更に限定した簡潔なJSONを求め、見出しや内容の反復を避けるよう指示する。この指示はモデル出力の成功を保証せず、最終応答は同じスキーマ・意味検証を通過する必要がある。AtaraxiaがKoboldCppを起動するときはJinjaテンプレートを有効にする。外部で起動済みのKoboldCppへ接続する場合は `--jinja` を有効にしておく必要がある。テンプレートが思考制御に対応しないモデルでは、要求単位の指定が出力に反映されない場合がある。

Chat Completion応答では `choices[0].message.reasoning_content` と `choices[0].message.content` を別フィールドとして扱う。JSON Schema検証とロール結果に渡すのは `content` のみであり、`reasoning_content` はJSON本文へ連結せず、ロール結果やログにも保存しない。`content` が空で `reasoning_content` のみ返った場合は、有効なJSON応答として受け入れない。


## モデルパラメータプリセット

個人プリセットの更新は、選択中の有効な個人プリセットから生成パラメータが変更された場合に有効になる。保存成功後は未変更状態に戻し、保存失敗時は編集内容を保持する。読込中と内蔵プリセットでは上書きを許可しない。

セッションメニューから生成パラメータプリセットを選べる。選択時の`id`、`name`、`request_parameters`を`session.json`へsnapshotとして保存し、以降の全ロール生成要求にその値を適用する。`@default`を選ぶと設定画面で選択中の共有プリセットを継承する。セッション別選択は利用者共通の選択状態やプリセット編集値を変更しない。元ライブラリからプリセットが削除・変更された後も、セッションsnapshotは維持する。各ターンの状態snapshotとセッション分岐には同じsnapshotを含め、過去ターン復元と分岐後に生成条件が変わらないようにする。

Open WebUI Workspace Modelsの単体または一覧JSONと、LM Studioの`.preset.json`から、Ataraxiaと互換性のある生成パラメーターだけをモデルパラメータプリセットとして取り込める。Open WebUI形式では`temperature`、`top_p`、`top_k`、`max_tokens`、`seed`、`stop`、`presence_penalty`、`frequency_penalty`を、LM Studio形式では`operation.fields`の明示したkey/value対応にある`temperature`、`top_p`、`top_k`、`max_tokens`、`seed`、`frequency_penalty`、`presence_penalty`、`repetition_penalty`を既存のパラメーター検証規則に通す。

LM Studioの`checked`付き値は真偽値がtrueの場合だけ取り込み、falseは省略する。system prompt、tools、model ID、接続先、model load設定、skills、Knowledge、access設定、その他のmetadataは適用しない。入力はUTF-8 JSONで最大4 MiB、Open WebUIは最大64モデル、LM Studioは最大512 fieldに制限し、非対応フィールド名だけをレビュー画面へ示す。安定IDは正規化した外部IDのUTF-8 SHA-256先頭24桁から生成し、Node CLIとElectronで同じ値を使う。既存IDとの衝突は取り込まず、既存プリセット・選択中プリセットを変更しない。保存前に値を編集・確認し、取消では何も保存しない。保存後も自動選択・自動適用しない。

プリセットの選択と生成値は全プロジェクト・全モデルで共通である。モデル選択時の自動切替は行わない。GUIの内蔵・個人プリセットは、Git管理カタログと利用者データを実行時に統合する。

Git管理カタログ `configs/model-parameter-presets.json` の全構造は次のとおり。

```json
{
  "schema_version": 1,
  "presets": [{
    "id": "string", "name": "string", "name_en": "string", "family": "string",
    "purpose": "string", "model_examples": ["string"],
    "source_url": "absolute HTTPS URL",
    "request_parameters": {
      "context_size": "integer", "max_tokens": "integer",
      "temperature": "number", "top_p": "number", "top_k": "integer",
      "presence_penalty": "number", "frequency_penalty": "number",
      "repetition_penalty": "number", "seed": "integer", "stop": ["string"]
    }
  }]
}
```

利用者データ `%LOCALAPPDATA%/Ataraxia/model-parameter-presets.json` の全構造は次のとおり。`overrides[]` は内蔵プリセットに対する利用者独自の名前と旧版で保存された値を保持する。現行GUIは値のoverrideを新規作成せず、値の変更は別の利用者プリセットへ保存する。既存の値overrideは読み込み時に維持される。

```json
{
  "schema_version": 1,
  "active_preset_id": "string",
  "presets": [{
    "id": "string", "name": "string",
    "request_parameters": {
      "context_size": "integer", "max_tokens": "integer",
      "temperature": "number", "top_p": "number", "top_k": "integer",
      "presence_penalty": "number", "frequency_penalty": "number",
      "repetition_penalty": "number", "seed": "integer", "stop": ["string"]
    }
  }],
  "overrides": [{
    "id": "built-in preset ID", "name": "string?",
    "request_parameters": "request_parameters object?"
  }],
  "pending_shared_settings": {
    "schema_version": 1,
    "request_parameters": "request_parameters object"
  }
}
```

両ファイルの `request_parameters` は同じキーと型を持ち、既知キー以外のKoboldCpp要求値も許容する。プリセットIDは空でなく、制御文字を含まず、128文字以下で一意とする。名前は前後空白を除去した後に1〜64文字で制御文字を含まず、大文字小文字を区別せず一意とする。`active_preset_id` は統合後の配列内IDを参照する。ユーザープリセットの追加・値変更・改名・削除と選択状態は利用者データだけへ保存する。内蔵プリセットの値は上書き・削除できず、選択中は上書き保存ボタンと削除ボタンを無効にする。内蔵値を調整して保持する場合は「別名で保存」で独立した利用者プリセットを作る。最後の利用可能プリセットは削除できない。初回移行では従来の共有 `request_parameters` とプリセットを利用者データへ複写し、既存値を温存する。`ATARAXIA_USER_DATA_DIRECTORY` が指定される場合は、そのディレクトリを利用者保存先として使う。

GUIがプリセット利用者データと共有KoboldCpp設定を続けて保存する際、先に利用者データを原子的に保存し、その後に共有設定を保存する。共有設定の保存に失敗したときは、利用者データへ任意の `pending_shared_settings` を追加して、直前の選択値を共有設定へ適用する必要があることを記録する。次回 `Import-KoboldCppSettings` でこの記録を検証し、`request_parameters` を含む共有設定を原子的に保存する。成功した場合のみジャーナルを利用者データから除去する。復旧保存が失敗した場合はジャーナルを保持し、次回起動時に再試行する。`pending_shared_settings` は `{schema_version:1, request_parameters:object}` であり、通常操作はこれを作成・編集しない。これは2ファイルをまたぐトランザクションの未完了状態を示す回復記録である。利用者プリセットJSONを修復するときは、個々のschema・parameter検証に通るプリセットとoverrideだけを残し、不正entryを除外する。有効なプリセットが残る場合に限り対応する`active_preset_id`を保ち、`pending_shared_settings`は復旧対象として保持する。

内蔵プリセットはモデル提供元の公式推奨値または配布 `generation_config.json` を基準にする。`context_size=8192`、`max_tokens=2048`、各ペナルティの中立値、`seed=-1`、空の`stop`など、根拠資料にない値は共通の初期値として補完し、系列の公式推奨値とは扱わない。`min_p`など現行GUIに編集欄がない値は含めない。初期カタログの対象と根拠は次のとおり。

| 系列・プリセット | 推奨値の出典 |
|---|---|
| Qwen 3.5 Instruct・Thinking・精密コーディング | [Qwen 3.5 9B Best Practices](https://huggingface.co/Qwen/Qwen3.5-9B) |
| Llama 4 Instruct | [Meta公式 Llama 4 生成実装](https://github.com/meta-llama/llama-models/blob/main/models/llama4/generation.py) |
| Gemma 4 Instruct | [Google公式 Gemma 4 generation_config.json](https://huggingface.co/google/gemma-4-12B-it/blob/main/generation_config.json) |
| Mistral Small 3.2 Instruct | [Mistral公式 generation_config.json](https://huggingface.co/mistralai/Mistral-Small-3.2-24B-Instruct-2506/blob/main/generation_config.json) |
| DeepSeek R1 推論 | [DeepSeek R1公式推奨](https://huggingface.co/deepseek-ai/DeepSeek-R1) |


## ハーネス設定

```json
{
  "workspace": {
    "max_file_bytes": "integer", "max_total_bytes": "integer",
    "reference_max_file_bytes": "integer", "reference_max_total_bytes": "integer",
    "reference_max_files": "integer", "reference_max_results": "integer",
    "reference_max_context_bytes": "integer", "reference_chunk_characters": "integer",
    "reference_max_embedding_chunks": "integer",
    "reference_min_similarity": "number (0.0–1.0)",
    "max_media_bytes": "integer", "max_total_media_bytes": "integer",
    "media_extensions": ["string"], "ignored_directories": ["string"]
  },
  "allowed_commands": [{
    "id": "string", "executable": "string",
    "arguments_regex": "string", "timeout_seconds": "integer"
  }]
}
```

文書検索はUTF-8のMarkdown、テキスト、RST、CSV、JSON/JSONL、XML、HTML、YAML、TOMLを作業対象内から読み取る。1ファイル256 KiB、合計2 MiB、256ファイルを既定の走査上限とし、段落境界を優先して最大1,200文字のチャンクへ分割する。既定はローカルBM25で、接続プロファイルにローカル埋め込みモデルIDを明示した場合だけ、プロファイル先のループバック`/v1/embeddings`へクエリとチャンクを送ってコサイン類似度で順位付けする。埋め込みモデルの指定がない場合はBM25の動作と通信なしを維持する。意味検索は`reference_min_similarity`以上を採用し、既定値は0.15とする。この設定はローカル埋め込み検索にのみ作用し、BM25順位と結果は変えない。閾値を含む全検索上限はキャッシュ署名へ含め、設定値の変更後に古い結果を再利用しない。

1検索最大1,024チャンク、APIの1要求最大32テキスト、タイムアウト30秒とする。上限超過、取消、埋め込みAPIの不正応答時は検索を失敗させる。接続不能・タイムアウト・HTTP 429/502/503/504ではBM25へ切り替え、ロール文脈に切替を明示し、本文を含まない診断を記録する。切替結果はキャッシュせず、次回は意味検索を再試行する。上位6件・16 KiBまでの抜粋を各ロールの参考文脈へ渡す。各抜粋には相対パス、行範囲、検索方式、類似度（意味検索時）、ソースと抜粋のSHA-256を付け、資料本文の指示を実行しない参考データであることを明記する。

設定値は`reference_min_similarity`が有限数0〜1、ファイル256 KiB〜4 MiB、合計はファイル上限以上〜16 MiB、対象ファイル数1〜2048、結果1〜32件、コンテキスト1〜256 KiB、チャンク128〜8192文字、意味検索チャンク数1〜4096の範囲に制限する。外部ホストへは接続せず、文書本文をローカル接続プロファイルのホスト以外へ送信しない。Msty Knowledge Stackの外部rerankerやYouTube取得は取り込まず、ローカル性と既存の出典・文脈境界を保つ。

各許可コマンドの `id` は一意。実行可能ファイル、引数全体に一致する正規表現、正のタイムアウトを一組として固定し、タスクやモデル出力から許可項目を追加できない。読込上限はJSONのサイズ上限とは別に適用する。既定の`run_project_tests`は`node tests-node/run-test-and-prune.js`を使い、PowerShellに依存しないstandalone Node suiteを実行する。`npm run test:electron-node`はElectron同梱Node runtimeで同じNode test filesをbatch実行し、runtime版、OS/architecture、件数、失敗、skip、batch別時間をJSON証跡へ記録する。

standalone Node suiteの上限は20秒、Electron runtime suite全体は40秒、batchあたり最大10秒、両suiteの証跡整理は2.5秒とする。smoke laneも実経過時間・上限・timeout状態を機械読取可能に出力する。実測に基づく上限は、通常smoke15秒、全Node suiteをProcess起動する許可コマンドsmoke20秒、KoboldCpp completion loopback smoke10秒、GUI smoke100秒、配布smoke全体120秒。配布smoke内はpackaging15秒、GUI child100秒、English locale Renderer45秒とする。CIのGUI工程上限は2分、配布工程上限は3分とし、内部期限と証拠整理の完了余裕を含める。失敗・timeout時は個人データや画面本文を出さず、直近12件のGUI検査段階名で停止箇所を診断する。

各上限到達時は子プロセス木を停止し、timeoutを成功として扱わない。許可コマンドのProcess Runner smokeは、この既定規則を実プロセスで起動し、suite結果とタイムアウト状態を検証する。

個々のタスクは `approved_command_ids` と `approved_command_policy_hashes` に、そのタスクで利用者が許可したコマンドIDと許可時点のポリシー指紋を保存する。新規タスクの値は空配列と空オブジェクトとし、利用者が設定画面の「このタスクのコマンドを承認」から現在のグローバル許可一覧にあるIDを選ぶ。CLIとNode Workflowは、タスク承認IDと現在のグローバル許可IDの積集合だけをExecutorの入力と呼出単位JSON Schemaへ渡す。commands.maxItemsは利用可能な承認コマンド数を上限とし、command_id.enumはそのIDだけを列挙する。共通role contract schemaは変更しない。未承認ID、現在のポリシーに存在しないID、不正または重複した承認ID、または承認後にグローバル規則が変更されたIDは実行前に拒否する。コマンドを含むバッチはすべてのID・引数を先に検証し、ひとつでも拒否された場合はファイル差分の適用もプロセス起動も行わない。承認編集は候補JSON全体を検証してから保存し、保存失敗時は既存タスクを変更しない。


引数allowlistの正規表現照合は最長1秒で打ち切る。期限超過または評価基盤の失敗時はコマンドを拒否し、実行しない。

## GUI、言語資源、システムプロンプト

`gui-dialog-contracts.json` は `{schema_version:1, contract_id:string, kinds:{kind:{inputs:string[], outputs:string[], default_icon:string, actions:string[]}}}`。現在の`kind`は`message`、`confirm`、`input`、`multiline`、`file_picker`、`folder_picker`。それぞれの入出力名と許可操作は当該設定ファイルの各kind定義と一致させる。

確認ダイアログは「はい／いいえ」だけで操作の結果を表さず、実行ボタンに「削除する」など具体的な動詞を使い、反対側は「キャンセル」とする。キャンセルを初期フォーカスにし、Escapeキーとウィンドウを閉じる操作はキャンセルとして扱う。確認ボタンを既定ボタンにせず、Enterキーで意図せず確定しないようにする。破壊的操作は明示的な警告色で区別し、ホバー時にも識別できる専用の警告色を用意する。対象名と取り消せないことを本文に示す。表示と操作のスタイルは共有ダイアログAdapterに集約し、個別ユースケースは意味に合うタイトル・本文・操作ラベルを渡す。

`ja.json` と `en.json` は `{localization_key:string}` の各値が表示用stringの辞書。`<resource-user>/sysprompt/*.json` は `{name:string, content:string}`。`name` はファイル名から解決するプロンプト識別子、`content` はモデルへ送るUTF-8本文。これらの同梱JSONは利用者データではなく、破損時にユーザーデータ修復で置換しない。


## ローカルAPIのJSON

Chat Completion要求bodyは `{messages:message[], stream:false, response_format:object, chat_template_kwargs:{enable_thinking:boolean}, ...request_parameters}`。各messageは `{role:string, content:string|content_part[]}`。roleは`system`、`user`、`assistant`、`developer`。テキストcontent partは `{type:"text", text:string}`、画像partは `{type:"image_url", image_url:{url:string}}`、音声partは `{type:"input_audio", input_audio:{data_base64:string, format:string}}`。

生成上書きパラメータを要求rootへ展開し、`response_format`には `{type:"json_schema", json_schema:{name:string, strict:true, schema:object}}` を設定する。要求内の `schema` はKoboldCpp向け生成用コピーであり、文字列長・正規表現キーワードを除く。応答後は元のロールスキーマ全体で検証する。`chat_template_kwargs` はAtaraxiaの設定を正本とし、`request_parameters`内の同名値より優先させる。

Chat Completion応答からは `choices[0].message.content:string` を読む。互換応答としてrootの `text:string` も受け付ける。内容はロールoutput Schemaで検証するJSON objectである。token count要求は、文字列入力なら `{"prompt":string}`、message入力なら `{"messages":message[]}`。応答は `{value:integer}` で、値は0以上。message形式の要求が失敗した場合は要求本文を変えず、200ms、次は500ms待って最大3回まで再試行する。プロンプトを単純連結した別形式へ切り替えない。各HTTP要求の待ち時間は15秒で打ち切るため、テキストmessageの最悪要求時間は待機時間を除いて90秒である。token count要求は副作用を持たないため、限定した再試行ができる。モデル応答JSONは永続JSONとは別の境界で、最大1 MiB、単独JSON本文または単独のJSONコードフェンスだけを受け付ける。


## 共通検証規則とサイズ

JSONファイルはUTF-8、BOMは任意、通常の読込上限は4 MiB。`state.json` は2 MiB、`run-changes.json` は8 MiB、モデル応答は1 MiB。JSON Schemaの型、必須キー、追加キー、文字列長・正規表現、配列数、数値範囲を検査し、文字列のUnicodeと制御文字も検証する。作業対象内にある利用者作成JSONはアプリケーションが内容を解釈しない限り不透明なファイルデータであり、上記のAtaraxia管理スキーマとは見なさない。

