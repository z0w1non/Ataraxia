# ローカルエージェント対話フロントエンド調査と実装計画

> 本書は調査時点の判断と実装記録を保持する。現在の未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理し、本書の候補や順序を再開する際は現行の実装・テストと照合する。

「現在の不足」と「順序付き実装計画」は調査時点の判断を示す。採否や実施順の現行判断は開発計画を参照する。

## 目的

SillyTavernの対話・履歴・プロンプト・複数エージェント拡張の仕組みを調査し、Ataraxiaのローカル作業エージェントに適する機能へ翻訳する。ここでの項目は調査・実装計画であり、ユーザー管理の要求正本を変更しない。

## 調査した機能と適合判断

| SillyTavernの機能 | Ataraxiaでの適合 | 必要な製品機能 |
|---|---|---|
| 会話の編集、分岐、名前付きチェックポイント、インポート・エクスポート | 適合 | メッセージ単位の履歴、編集後の再実行、分岐元を保持する履歴、検索・読み戻し可能なJSON/JSONLとテキスト出力 |
| 長い履歴の段階表示 | 適合 | 最新40項目から会話を表示し、20項目ずつ前の履歴を読み込む。保存・検索・モデル文脈は全件のまま保ち、表示に必要なWPF項目数だけを制限する |
| メッセージの文脈への包含・除外 | 適合 | 個別のユーザー依頼と保存済み回答を将来のエージェント会話履歴から切替可能にし、表示・保存状態と実際のモデル入力を一致させる |
| 再生成、応答候補の切替、生成停止・継続、キーボード操作 | 部分適合 | 同じ入力からの再試行、候補履歴、実行停止を実装する。トークン断片の継続は構造化ロール出力を壊すため使わず、完了済み回答がある場合にReporterだけを再実行する回答継続として提供し、作業ロールを再実行しない |
| Markdownによる会話表示 | 適合 | SillyTavernは会話応答のMarkdown整形と描画拡張を提供する（[会話操作](https://docs.sillytavern.app/usage/chatting/)、[UIカスタマイズ](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)）。Ataraxiaではコード、見出し、リスト、表、読み取り専用チェックリスト、打消し線、対応範囲を限定したMermaid flowchart／sequenceDiagram／classDiagramとLaTeX数式を選択・コピー可能な安全なWPF表示へ変換し、任意HTML・外部メディア実行は許可しない |
| Markdown編集ショートカット | 適合 | SillyTavernのMarkdown入力ショートカット（[公式HotKeys](https://docs.sillytavern.app/usage/hotkeys/)）に着想を得て、依頼欄でCtrl+B/I/Kから選択文を装飾し、同じ操作で記号を解除する |
| Token Counter（Tokenizer計測） | 適合（実測値を検査画面へ統合） | ロール別に実行したローカルTokenizerの計測値を、明示的に有効化したPrompt Inspectorへ件数・所要時間・入力形式として表示する。文字数から推定せず、計測未実施なら数値を作らない。本文は結果イベントへ含めない |
| 会話要約の保存・復元（Summarize） | 条件付き適合 | SillyTavernのSummarizeは要約の表示・編集・一時停止・直前状態への復元を提供する（[公式Summarize拡張](https://docs.sillytavern.app/extensions/summarize/)）。ローカル会話の長期記憶として適合するが、現在の自動コンテキスト圧縮とは別の利用者管理データとして設計し、会話文脈への自動注入はCoreワークフロー凍結中の対象外とする |
| 会話履歴のベクトル検索（Chat Vectorization） | 条件付き適合 | SillyTavernのChat Vectorizationは関連する過去メッセージを検索して文脈へ戻す（[公式Chat Vectorization拡張](https://docs.sillytavern.app/extensions/chat-vectorization/)）。ローカル埋め込みを使い、セッションメニューから検索語に関連するユーザー依頼・最終回答を非同期検索して読み取り専用で示す。隠れたrole resultやimported contextは送らず、検索結果をエージェント入力へ注入しない。Coreワークフローが凍結中のため、自動文脈注入は対象外とする |
| Chat Translation（メッセージ翻訳） | 条件付き適合 | SillyTavernの拡張機能とメッセージ操作には会話翻訳がある（[公式拡張一覧](https://docs.sillytavern.app/extensions/)、[公式チャット操作](https://docs.sillytavern.app/usage/chatting/)）。選択したユーザー依頼またはReporter回答だけをループバック接続先へ送り、翻訳先言語を指定して翻訳を別画面に示す。原文、会話履歴、エージェント入力を変更しない |
| Text To Speech / TTS（読み上げ） | 条件付き適合 | SillyTavernは複数の音声提供元を持つ（[公式TTS資料](https://docs.sillytavern.app/extensions/tts/)）。AtaraxiaではReporter最終回答をWindows標準`System.Speech`で明示的に読み上げ・停止できるようにし、追加パッケージ、ネットワーク、保存音声、自動再生を避ける |
| キャラクター設定、ユーザーペルソナ | 部分適合 | キャラクター設定は作業プロフィールとして確認後に取り込む。SillyTavernの[ユーザーペルソナ](https://docs.sillytavern.app/usage/core-concepts/personas/)は表示名・画像・任意の自己紹介をチャット／キャラクターへ結び付け、自己紹介のprompt挿入位置を切り替える機能である。Ataraxiaは単一操作者向けの作業画面なので、表示名・画像・人物切替・自動bindingは持ち込まない。継続的な作業指示は既存のプロジェクト／セッション共通プロンプトと対象ロールを選べるプロンプト部品へ置く。これらは「利用者自身の文脈」と「エージェントへの作業指示」であり、キャラクターカード由来の作業プロフィールとも区別する |
| タグによる整理 | セッション管理へ適合（キャラクター用タグからの類推） | セッションごとに複数の分類タグを保持し、ドロワー検索からタグを引いて会話本文を開かずに絞り込む |
| グループ会話と応答順序 | 適合 | ロール列を動的に編成する複数エージェント実行、ロールごとの順序・分岐・結果の可視化。Coreが提案し、決定的検証が実行列を確定する既存境界を維持 |
| Quick Prompts / Quick Replies（定型依頼） | 適合 | プロジェクトごとに名前付き依頼文を保存し、選択時に`{{project}}`、`{{session}}`、`{{request}}`、`{{date}}`、`{{time}}`を一回だけ展開して入力欄へ挿入する。自動送信や任意スクリプト実行は行わない |
| プロンプトマネージャー、指示モデル形式、マクロ | 適合 | システム指示、作業指示、履歴、成果物文脈を明示的な部品として組み立て、順序・予算・適用範囲を検証可能にする。動的値は許可した識別子のみ機械置換し、未知のマクロと任意コードは拒否する |
| Prompt Inspector（送信プロンプト検査） | 適合（読取専用の監査として変換） | ロールごとの入力メッセージと応答形式に加え、実際のCompletion要求本文、対象エンドポイント、再試行番号、生成条件を確認できる。KoboldCppまたはLM Studio SDKへ渡すTokenizer要求と実測結果も表示する。完成済み要求をGUIで編集してスキーマ・権限境界を迂回させず、修正はプロンプト部品やプロファイルなど正規の入力元で行う。検査は明示的なGUI実行で有効化し、最大4 MiBのイベントを実行中だけ一時標準出力ファイルへ渡す。終了時にファイルを削除し、セッション・状態・診断ログへ複製しない。アプリやOSの異常終了時に一時ファイルが残る可能性はある |
| World Info / キーワード起動の文脈 | 条件付き適合 | ローカル知識メモを検索し、走査深度・二次キーワードの選択条件・採用理由・出典・コンテキスト上限を示して必要な場合だけ文脈へ含める。再帰走査は既定無効・最大4段の決定的検索として移植し、再帰除外／伝播停止フラグを保持する。無関係な語一致を実行指示として扱わない。Lorebook取込では5msで打ち切る限定的な正規表現（i/m/s）のみ対応する。SillyTavernのconstant entryはキーに関係なく常時挿入され、コンテキスト予算も消費する（[公式World Info資料](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)）。Ataraxiaは作業対象外の知識が毎タスクへ混ざることを避け、恒常的なプロジェクト指示は明示的な共通プロンプトへ置く。inclusion groupは同時に有効なentryを隠し、ランダム確率・時間効果は履歴と再現性を損なうため移植しない。証拠間の矛盾は自動選択で隠さず、複数の出典として検査へ渡す |
| 拡張機能、コマンド | 制限付き適合 | 明示的な権限と入力スキーマを持つ登録済みローカルアクション。任意コードのダウンロード実行や暗黙のシェル実行は許可しない |
| テーマ、アクセシビリティ、UI設定 | 適合 | キーボード操作、読み上げ名、テーマ、会話文字倍率と表示幅、低モーション、履歴表示設定を共有スタイルで管理 |
| 設定検索 | 適合 | 日本語・英語の設定語から対応グループへ移動する。設定タブが少数のため項目単位の一覧絞り込みは現段階では行わない |
| 画像・音声・Web検索・外部配布拡張 | 条件付き適合 | ローカル対応モデルと明示設定のある入力形式だけを扱う。ネットワーク機能や第三者拡張はローカル既定の境界を崩さない独立Adapterとして扱う |
| ローカルLLM API接続 | 適合 | ループバック限定の接続先に加え、プロトコル、モデル識別子、トークン予算計測の対応が確認されたAdapterを登録・選択する。OpenAI互換と称するだけで互換性を仮定しない |
| Live2D、キャラクター演出、ロールプレイ専用UI | 不適合 | 作業エージェントの要求達成・根拠確認に寄与せず、共通実行基盤を分野固有化するため対象外 |
| Data Bank / Vector Storage（ファイル文書のRAG） | 条件付き適合 | SillyTavern Data Bankの全体・キャラクター・チャット3スコープ（[公式Data Bank資料](https://docs.sillytavern.app/usage/core-concepts/data-bank/)）のうち、キャラクター相当を作業プロフィール／プロジェクト知識メモ、チャット相当を作業対象／明示添付へ対応させる。全体スコープに対応する全プロジェクト共通ストアは、依頼間の情報を暗黙共有しタスク境界を越えるため採用しない。プロジェクト内資料をチャンク化してローカル検索し、該当箇所・出典・更新元ハッシュをワークフローへ渡す。埋め込み計算はローカルAdapterだけを許可し、別途ローカルAdapterがない場合は決定的な語句検索に限定する。メッセージ単位添付ではワークスペース内の選択済みテキスト、ePUB、テキスト層PDFを明示的な信頼されない参考資料として同じ出典付き形式で送る。スキャンPDFのOCR、任意バイナリ文書の抽出は対象外 |

根拠資料はSillyTavern公式ドキュメントの[表示設定・チャット幅・文字倍率・低モーション](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)、[ユーザー設定](https://docs.sillytavern.app/usage/user-settings/)、[会話管理](https://docs.sillytavern.app/usage/core-concepts/chatfilemanagement/)、[チャット操作と回答継続](https://docs.sillytavern.app/usage/chatting/)、[グループ会話](https://docs.sillytavern.app/usage/core-concepts/groupchats/)、[キャラクター](https://docs.sillytavern.app/usage/characters/)、[Character Card V2仕様](https://github.com/malfoyslastname/character-card-spec-v2/blob/main/spec_v2.md)、[Character Card V3提案仕様](https://github.com/kwaroran/character-card-spec-v3/blob/main/SPEC_V3.md)、[ペルソナ](https://docs.sillytavern.app/usage/core-concepts/personas/)、[マクロ](https://docs.sillytavern.app/usage/core-concepts/macros/)、[プロンプト管理と送信プロンプトの閲覧方法](https://docs.sillytavern.app/usage/prompts/)、[Prompt Inspectorを含む拡張機能一覧](https://docs.sillytavern.app/extensions/)、[World Info](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)、[ホットキー](https://docs.sillytavern.app/usage/hotkeys/)、[Data Bank](https://docs.sillytavern.app/usage/core-concepts/data-bank/)、[Chat Vectorization](https://docs.sillytavern.app/extensions/chat-vectorization/)である。SillyTavernのPrompt Inspectorは送信前のプロンプト検査と編集を提供する。Ataraxiaは各ロールにスキーマと安全制約を適用するため、適合案では完成プロンプトの読取専用検査を採り、修正は検証済みのプロンプト入力元へ戻す。SillyTavernのContinueは最後のメッセージを延長する操作である。Ataraxiaはロール出力をJSONスキーマで確定するため、生の断片継ぎ足しを移植せず、完成済み結果を根拠としてReporterだけを再実行する。

## 公式機能一覧との適合性監査

SillyTavernの[公式ホーム](https://docs.sillytavern.app/)、[組込み・配布拡張一覧](https://docs.sillytavern.app/extensions/)、[会話操作](https://docs.sillytavern.app/usage/chatting/)、[プロンプト構成](https://docs.sillytavern.app/usage/prompts/)、[ペルソナ](https://docs.sillytavern.app/usage/core-concepts/personas/)を2026-12-05に照合した。以下は確認対象全体とAtaraxiaへの適合判断である。

同日の比較対象確認で、KoboldCppのリリースにも組み込みAgent、複数のツール、任意のMCP設定があることを確認した（[公式リリース](https://github.com/LostRuins/koboldcpp/releases/)）。Ataraxiaには既にタスク単位のロール連鎖と許可コマンドHarnessがあり、KoboldCpp Agentの追加は実行主体・作業対象・承認境界を二重化するため採用しない。これはSillyTavern機能の移植ではなく、既存ローカルモデル製品との責務重複を避ける判断である。

| SillyTavernの機能群 | 判定 | Ataraxiaでの扱い |
|---|---|---|
| 会話・Message actions（コピー、翻訳、読み上げ、Prompt Inspector、文脈包含、分岐、チェックポイント）、候補切替、再生成、継続、停止、時刻、検索、入出力、タグ | 適合 | 対話・履歴操作は実装・ヘッドレス契約検証済み。SillyTavernの[会話操作](https://docs.sillytavern.app/usage/chatting/)にあるmessage actionのうち、依頼コピー／編集、Reporter内容コピー／読み上げ、翻訳、Prompt Inspector、文脈包含切替、添付、分岐・チェックポイントを対応させる。作業ロールの結果と順序を壊す任意編集やメッセージ並べ替えは提供せず、破壊的な履歴削除の代わりに文脈除外と確認付きセッション削除を用いる。トークン途中の継続は構造化ロール出力を壊すため使わず、Reporter継続と保存済み応答候補を用いる |
| プロンプト部品、macro、生成条件、Prompt Manager、Prompt Inspector、tokenizer | 適合 | 互換可能なcustom prompt preset、許可macro、再利用部品、読み取り専用の実要求検査、選択ローカルTokenizerへ変換済み |
| World Info、Data Bank、Notebook、要約、履歴Vectorization | 適合または条件付き適合 | キーワード・限定正規表現知識メモ、出典付き文書検索、手動要約、ローカル意味検索を実装。自動注入はCoreワークフロー凍結のため行わない。Notebookは編集可能な知識メモで必要機能を満たす |
| Character card、人物プロファイル、Quick Persona、グループ会話 | 適合する部分を採用 | V1/V2/V3の対応フィールドを作業プロフィールへ確認後に取り込む。実行ロール列はタスク契約から選び、任意のキャラクター人格・自動発話順は持ち込まない |
| Quick Reply、Objective、タイムライン | 適合 | 定型依頼、プロジェクト目標、会話分岐・チェックポイント階層として対応。任意スクリプトやチャット状態に依存した遷移は実行しない |
| TTS / 読み上げ | 適合 | Reporter最終回答の手動読み上げと停止をWindows標準音声で実装。追加サービスや自動再生は使わない |
| 画像・音声の入力とImage Captioning | 条件付き適合 | 選択したローカル接続プロファイルが宣言した画像・音声入力だけを受け入れる。画像対応モデルには画像を直接渡す。選択画像の手動説明も同じローカルモデルで行い、編集確認後に依頼欄へ挿入する。captioning用の別モデル設定や自動送信は追加しない |
| Image Generation、Expression Images、Live2D、VRM、Prome Visual Novel Extension、EmulatorJS、Chess、D&D Dice、RVC、推薦・アイドル演出 | 不適合 | エージェントの根拠確認・作業成果の検証に寄与せず、別モデル・任意コード・常時自動実行を持ち込むため対象外 |
| Web Search、RSS、Weather、Push Notifications、Screen Share、外部クラウド音声 | 現在は不適合 | ローカル専用の既定境界とデータ送信の明示性を崩す。外部接続機能を追加する場合は別途ユーザー要求とネットワーク権限契約が必要 |
| STscript、Code Runner、拡張の動的インストール、変数編集 | 現状のままでは不適合 | 任意コードを実行せず、代替として許可リスト制約付きコマンドHarness、登録済みGUI操作、構造化されたタスク状態を使う |
| Speech Recognition | 条件付き適合 | [公式音声認識資料](https://docs.sillytavern.app/extensions/speech-recognition/)が示すブラウザー、外部API、Whisper/Vosk Extrasのうち、Ataraxiaではブラウザーや外部サービスを使わない。Windows標準WinMMのPush-to-Talk録音をメモリ内WAVへ変換し、既存のローカルKoboldCpp Whisper文字起こしへ渡す。最大60秒、明示操作、音声保存なしを適用し、認識結果は利用者が確認してから送信する |
| Mermaid flowchart／sequenceDiagram／classDiagram描画 | 条件付き適合 | SillyTavernの拡張は会話内のdiagram/flowchartを描画する（[公式拡張一覧](https://docs.sillytavern.app/extensions/)）。Ataraxiaは基本的な`flowchart`/`graph`、方向、矩形・丸形・判断形ノード、有向矢印と短いラベルのflowchart、宣言済み参加者間のsequenceDiagram、および宣言済みクラスのメンバー・関係からなるclassDiagramをローカルで解析し、制限超過・未対応構文は実行せずコード表示へ戻す |
| LaTeX / AsciiMath 数式 | 条件付き適合 | SillyTavernのLaTeX拡張は`latex`/`asciimath`コードフェンスをKaTeXで描画する（[公式UIカスタマイズ](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)）。Ataraxiaは数値・変数、上下付き、分数、平方根、明示したギリシャ文字と演算子を含む安全なLaTeX部分集合をWPFで描画する。AsciiMathは積分・無限大・平方根・上下付きなどの文書化された部分集合を同じASTへ変換する。matrix、bmatrix、pmatrixは最大8行×8列の矩形に制限してWPF Gridへ描画する。原式を選択可能なテキスト代替として残し、未知コマンドや上限超過式は実行せずコード表示へ戻す |
| Message Token Count | 適合 | [公式UIカスタマイズ](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)にあるメッセージ単位のトークン表示に対応し、会話本文・ロール結果・最終回答から明示操作で対象本文とroleを選択中のローカルTokenizerへ渡す。履歴を含まない個別計測だが、Tokenizer形式によってはroleやテンプレート分も含まれるため、全プロンプトの合計とは区別する。遅延計測とし、表示ページを開くだけではTokenizer要求を発生させない |
| Token Probabilities panel | 現時点では不採用 | [公式会話操作](https://docs.sillytavern.app/usage/chatting/)では候補トークンの確認・置換・そこからの再生成を扱い、KoboldCppも[直近生成専用のlogprobs API](https://github.com/LostRuins/koboldcpp.net/blob/main/src/content/docs/docs/api/endpoints.mdoc)を提供する。尤度は成果物の正確さ・根拠・検証状態を示さず、置換後の再生成はスキーマ検証済みロール出力と実行段階を壊し得る。KoboldCppのAPIも直近生成との対応に限られ、同じサーバーを使う別の実行主体と結果を安全に結び付ける契約が確認できない。実際に送信した要求、Tokenizer実測値、根拠とVerifier結果はPrompt Inspectorおよびロール結果で確認する |
| 絵文字picker | 適合 | 50種類以上をカテゴリ別メニューから選び、入力欄のキャレット位置へ挿入する。選択範囲があれば置換する。送信は行わず、対応文字の許可リストとFake選択イベントを非表示WPFテストで確認 |
| Chat Top Bar、Timelines | 適合、既存UIへ統合 | Chat Top Barのよく使う操作は会話ヘッダー、プロジェクト／セッションドロワー、Composerの操作ボタンとキーボードショートカットに配置する。Timelinesは会話の分岐ナビゲーションと名前付きチェックポイントに対応する。新しい重複ツールバーや物語専用の時間軸は追加しない |
| Quick Persona、Group Greetings、Group SendAs | 対応する作業機能へ変換 | Quick Personaの利用者自己紹介や自動挿入は採用しない。作業プロフィール、共通プロンプト、ロールを制限したPrompt Componentsでエージェントへの指示を管理する。Group Greetings／SendAsは自由発話を順送りする代わりに、Coreが選ぶロール列と明示された各段階の入力・出力契約を使う。システムはユーザー管理のロールと区別する |
| Duplicate Finder、Variable Viewer | 不適合または安全な既存機能で代替 | キャラクター一覧の重複クラスタは作業成果に寄与しない。任意のスクリプト変数を直接変更せず、構造化されたタスク状態、会話結果、読み取り専用Prompt Inspectorで実行内容を確認する |
| Blip、Dynamic Audio、Silence Player、HypeBot | 不適合 | 文字アニメーション、背景音、ブラウザー用無音再生、NovelAI契約に依存する推薦は、ローカル作業の根拠・成果物・検証に寄与しないか、画面演出や外部サービスを追加するため対象外 |
| Parameter Randomizer、Idle | 不適合 | 生成ごとに設定を無作為化すると再現条件と比較可能性を崩す。利用者の操作なしに生成を始めるidle promptingも、作業依頼やコマンド承認の境界に適合しない |
| Image Metadata Viewer | 現時点では不採用 | SillyTavernの[拡張](https://github.com/SillyTavern/Extension-ImageMetadataViewer)はチャットへ添付した拡大画像のEXIF／PNGテキスト等を表示する。Ataraxiaは安全な寸法制限付きプレビューとファイル名を示し、モデル対応が宣言された画像を直接入力できる。画像タスクに不要な撮影・作成者メタデータを会話へ露出しない |
| WebLLM | 現行デスクトップでは不採用 | [公式拡張](https://github.com/SillyTavern/Extension-WebLLM)はWebGPU対応ブラウザー内でモデルをロードし、生成・Tokenizer・埋め込みAPIを拡張へ提供する。AtaraxiaはWPFのデスクトップアプリで、推論とTokenizerを差し替えるローカル接続Adapterを持つ。Webランタイム、モデルの別管理経路、GPUメモリ競合を追加する効果は既存Adapterに対して実証されていないため、現状は採用しない |
| テーマ背景・CSS編集、画像ギャラリー | 一部不適合 | 安全なMarkdown表／チェックリスト／Mermaid flowchart／sequenceDiagram／classDiagram／LaTeX／AsciiMath表示と共有テーマを優先し、実行可能HTML/JS、任意CSS、画像中心のロールプレイ表示は持ち込まない |
| 会話ファイルのバックアップと保持期間 | 適合する範囲で実装 | 名前付き復帰点・分岐snapshotを保持し、孤立blobはユーザー確認で整理する。自動保持期限による削除は行わない |

公式一覧は変化し得るため、以上は2026-12-05に確認したSillyTavern公式の組込み・配布拡張カタログの調査範囲であり、任意の第三者拡張全てを網羅する意味ではない。WebLLMの生成／Tokenizer／Embedding能力は[公式拡張API](https://github.com/SillyTavern/Extension-WebLLM)で確認し、画像メタデータ表示の対象は[公式拡張README](https://github.com/SillyTavern/Extension-ImageMetadataViewer)で確認した。公式9組込み機能・35配布拡張の名称照合記録は`runtime/local-agent-frontend/catalog-audit-20261205-a91aecf55acc43908a58ee5269b631ad.json`。Ataraxiaの機能証拠は後続の「ヘッドレス受け入れ証拠」と現行回帰テストを正本とする。

## プロンプトマクロの適合実装

SillyTavernの[マクロ](https://docs.sillytavern.app/usage/core-concepts/macros/)は、プロンプトや定型依頼で会話ごとに変わる値を差し込む仕組みである。Ataraxiaではこの考え方を取り入れ、ローカル作業の再利用テンプレートで有用な`project`、`session`、`request`、`date`、`time`だけを扱う。対応値は機械的に一度だけ置換し、置換値の中に同じ記法があっても再評価しない。値のないセッション名は空文字列とし、日時は依頼実行開始時刻で固定する。未知・引数付き・旧形式のキャラクター置換やスクリプトマクロは実行せず、明示的に拒否する。SillyTavernプリセットの全マクロ互換性は主張せず、互換なsystem prompt中の対応変数のみを保持する。

SillyTavernの[API接続資料](https://docs.sillytavern.app/usage/api-connections/)はChat CompletionsとText Completions、各バックエンドで利用できる機能の違いを説明し、[プロバイダー統合資料](https://docs.sillytavern.app/for-contributors/provider-integrations/)はマルチモーダル能力を個別に記録する。Ataraxiaの画像・音声添付もモデルごとの対応差を自動推定せず、ローカル接続プロファイルに`input_media_types`を明示する。画像・音声を宣言していない旧プロファイルはテキスト専用として扱い、completion要求前に添付を拒否する。

## 要求との整合

現行のREQ-003はローカルKoboldCppを利用可能にする最低条件であり、接続プロファイルや他のローカルAdapterを追加することを禁じていない。REQ-012とREQ-013は複数ロールの実行と結果表示を求め、今回の拡張と整合する。したがって現時点で削除を要する製品要求は確認できない。既存の成果・制約を弱めず、機能範囲は本計画と個別実装で定める。

## 順序付き実装計画

| 順序 | 範囲 | 受け入れ証拠 | 状況 |
|---|---|---|---|
| 1 | メッセージ識別子、親子関係、状態、候補、時刻、生成条件を持つ会話データ契約とマイグレーション | 正常・欠落・未知版・不正参照を含む純粋な契約テスト。旧データの情報保持確認 | 一部完了。`entry_id`の採番、重複拒否、編集・分岐・JSONL往復の維持を実装。版のない会話は読み取り時だけv1へ複製正規化し拡張データを保持する。未知版、誤った版型、`entries`の非配列、重複・不正entry ID、候補ID重複、存在しない選択候補参照を読込時に拒否する。ID欠落の旧entryは読み取り可能で、次回書き込み時に補う。entryの`kind`は拡張可能な安全識別子、`body`は文字列、`timestamp`は文字列またはPowerShell再読込時の日時型として検証し、未知の追加プロパティと未知の有効kindを保持する契約テストを追加。`parent_entry_id`は既出entry UUIDに限定し、分岐元には`fork_entry_id`と位置の一致を必須にする。JSONL出力・再取込もentry ancestryを保持する。生成条件は完了候補ごとに許可リスト方式で記録し、APIキー等を除外してJSONL往復を検証する。新規依頼は`running`として保存し、完了・失敗・利用者停止の状態をentryへ記録して履歴ViewModelへ渡す。期待状態付き更新で古い終了イベントによる上書きを拒否する。セッション読込時に実行ロックを再確認し、ロック解放済みの`running`のみ`interrupted`へ確定する回復処理を追加 |
| 2 | 編集、再生成、継続、停止、候補選択、文脈包含切替、分岐、チェックポイント、検索、JSON/JSONL/TXT入出力 | FakeモデルとFakeストアによる送信から永続化・再読込までのヘッドレス統合テスト | 一部完了。編集、再生成、停止時の実行終了と状態復元、分岐、通常・インポート候補切替、名前付きチェックポイント、検索、JSON/JSONL/TXT入出力、メッセージの文脈包含切替、セッションタグ編集とタグによる会話本文を読まない検索を実装。会話見出しには分岐ファミリーを親・兄弟・子孫順に選べるナビゲーションを追加し、単一セッションや壊れた親子関係では隠す。新しい「回答の続きを生成」は完了済みReporter回答を必須とし、`Invoke-Agent.ps1 -ContinueReporter`でReporter段階だけを再開する。Fake API E2Eで前回回答を含む単一送信、Reporterだけの実行、最終回答の保存、拒否応答後のベース状態復元と依頼保持を成功・失敗の両モードで確認済み |
| 3 | エージェントプロファイル、ローカル接続プロファイル、生成プリセット、プロンプト部品の組み立て | 優先順位・設定境界・トークン予算・非対応設定の拒否を検証する契約テスト | 一部完了。KoboldCpp生成プリセット、共通プロンプト、部品のロール制限・順序・サイズ検査、分岐／チェックポイント保存を実装。ループバック接続プロファイルの選択・実効API設定反映とGUI上の新規作成・編集・削除を実装。`koboldcpp` / `openai-chat-completions`プロトコルを選択でき、後者では標準Chat Completions項目だけを送信し、Tokenizer要求は元の`messages`を維持する。作業プロフィールのカタログ検証、GUI選択・編集、セッション別固定スナップショット、ロール指示への注入、復元・分岐継承を実装 |
| 4 | ロールのグループ編成、承認可能なローカルアクション、知識メモの検索と根拠表示 | 実行順・権限拒否・文脈採用根拠・失敗後の副作用を検証するテスト | 一部完了。動的なワークフローロール編成と、明示キーワードでの決定的な知識メモ検索を実装。SillyTavern World Infoの走査深度に着想を得て、カタログの`scan_depth`（1〜8、既定1）に従い直近の可視ユーザー依頼を検索文脈へ追加する。assistant応答、文脈除外依頼、再送で置き換える最新依頼は除外する。さらに二次キーワードへ`and_any`、`and_all`、`not_any`、`not_all`の選択条件を指定できる。走査文脈を含むハッシュとカタログSHA-256で根拠キャッシュを無効化し、CLI・GUIで同じ関数を使う。出典ID・一致理由付き参考データをユーザー入力コンテキストへ渡し、選択根拠をターンスナップショットと分岐に固定。Lorebook取込はcase_sensitiveを保持し、5msで打ち切る限定正規表現（i/m/s）に対応する。再帰検索は既定無効で、最大4段の決定的な走査に限定し、各段の有効・サイズ上限を共有する。`exclude_recursion`と`prevent_recursion`をWorld Info/Lorebookから変換し、根拠に発火段とトリガーIDを記録する。ランダム発火・時間条件はローカル作業エージェントに不要なため実装しない。ローカルアクションは明示的な`configs/agent-harness.json`許可リスト、正規表現による引数制約、注入可能なプロセス実行器、全バッチ事前検証を実装済み。GUIから許可規則を編集でき、保存時に規則を検証し、失敗時は保存しない。タスクには承認するコマンドIDを保存し、実行時に現在の許可規則のSHA-256指紋と照合する。規則変更後は古い承認を拒否し、未承認またはバッチ内に不許可項目がある場合は副作用前に拒否する。GUI編集、Fake API実行、結果記録、RollbackまでをヘッドレスE2Eで確認済み |
| 5 | 添付入力、アクセシビリティ、ホットキー、表示設定、ローカルAdapter拡張 | 実装済み能力のマトリクス、非表示WPFコントロール実体化、外部サービスなしでのE2E証跡 | 一部完了。作業対象内の画像・音声をGUIから選択して送信前に外し、入力・会話履歴へ記録して再生成時に復元する経路を実装。会話の表示ページ内では最新側から最大4件のPNG/JPEGだけをワークスペースメディア検証器で読み直し、縮小・凍結したWPF BitmapSourceとして表示する。各画像2 MiB、合計最大8 MiB、最大辺640ピクセルに制限し、文書参照、音声、WebP、破損・巨大寸法・パス逸脱は描画しない。添付名は形式にかかわらず表示を維持する。非表示STAテストはFake PNGの描画接続、形式不一致、破損データ、参照文書の非描画、件数上限を確認する。タスクの `request_media_paths` による明示メディア限定とパス検証も追加。Markdown等のテキスト文書に加え、ePUB添付はOPF spine順にXHTML本文を抽出し、章パス、元アーカイブSHA-256、展開サイズ上限を保持する。PDFはPdfPig 0.1.16でテキスト層を抽出してページ番号と元SHA-256を示し、スキャンPDFのOCRは行わず拒否する。`Ctrl+Enter`送信、Enter／Shift+Enterによる複数行入力、`Ctrl+N`新規セッション、`Ctrl+K`検索フォーカス、`Ctrl+L`依頼欄フォーカス、`Ctrl+,`設定切替を実装。設定の選択欄へUI Automation名、ウィンドウへ読み上げ可能なキー操作説明を追加し、依頼欄と設定ボタンにキー表記を表示。ライト／ダークテーマ、会話文字倍率（80〜140%）・表示幅（25〜100%）・低モーション設定と非表示WPF検証を実装。有効・可視なTab対象Control全体をAutomationPeerで走査し、名前欠落なしを確認。共有Sliderテンプレートにキーボードフォーカス輪郭を追加し、ライト／ダーク両テーマで3:1以上のコントラストを確認。状態欄をPolite LiveRegionとし、状態文字列が変化した後にLiveRegionChangedを送る。接続プロファイルのGUIからOpenAI Chat Completions形式のモデルIDとTokenizer API契約を登録・編集できる。LM Studio用SDK Tokenizer Adapterの選択・テンプレート適用経路は実装済み。実スクリーンリーダー統合監査と実LM Studio接続は未確認 |
| 6 | 依頼欄のMarkdown編集ショートカット | 選択範囲・空選択・既存記号の解除・不正範囲を含む純粋関数テスト、日英ショートカット案内、非表示STAコントロール検証 | 実装済み。Ctrl+B/I/Kで選択範囲をMarkdown記号で囲み、同じショートカットで解除する。空選択時は記号を挿入してカーソルを内側に置く。入力欄のKeyDownで処理し、Ctrl+Kは検索ではなくインラインコードとして扱う。依頼本文や会話履歴、Core実行には影響させない |
| 7 | 会話Markdownの安全な表示と選択可能性 | ASTの決定的変換テスト、悪意あるHTML／リンク／コード入力の拒否・文字表示テスト、非表示STAでのWPF選択・コピー検証、GUI統合起動テスト | 実装済み。見出し、段落、リスト、引用、区切り線、コードフェンスと基本的なインライン装飾を不活性な`FlowDocument`へ変換する。`Markdown display parser preserves block structure and treats links and HTML as inert text`、`run_wpf_control_tests.ps1`、通常テスト一式は通過。現行の可視GUI統合スモークも通過した |
| 8 | 応答候補単位の処理時間表示 | 注入可能な時計または実プロセス時計で所要時間を測り、応答候補へ永続化し、候補切替・欠落・不正値を含むヘッドレスGUI検証 | 実装済み。SillyTavernのMessage Timerに着想を得て、GUIが起動したエージェント子プロセスの開始から終了までを候補ごとに記録し、現在選択中の候補時間を依頼表示へ示す。LLM要求・Coreロール列・自動コンテキストへは影響させない |
| 9 | 会話・ロール結果の時刻表示 | UTC保存値の維持、不正・欠落時刻、タイムゾーン変換、非表示WPF表示のテスト | 実装済み。SillyTavernの[Chat Timestamps](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)に着想を得て、会話とロール結果の時刻をローカルタイムゾーンで表示する。`Conversation timestamps display in the local timezone without changing saved UTC values`と非表示WPFテストで確認。本文・履歴順・モデル入力は変更しない |
| 10 | セッション要約の手動生成・編集・履歴・一段階復元 | Fake completion契約、ローカル接続先拒否、会話入力の選別・上限、キャンセル時の非保存、履歴復元を確認するヘッドレステストと非表示WPFメニュー検証 | 実装済み。SillyTavern Summarizeの手動生成・編集・直前状態への復元に着想を得て、可視なユーザー依頼とアシスタント回答だけを上限付きで選択中のループバックモデルへ送り、結果を確認・編集してから保存する。`summary.json`に本文と最大20件の履歴を保存。`Session summary generation uses a bounded local-only request and leaves persistence to the user`、`Session summaries are editable versioned user data and never enter workflow context`、非表示WPFメニュー検証で確認。会話履歴、Core入力、自動圧縮へ注入しない。自動更新・一時停止は行わない |
| 11 | セッション内の過去会話をローカル埋め込みで意味検索し、読み取り専用で表示 | 意味的に言い換えたクエリの順位、可視entry選別、埋め込み異常値、履歴・本文上限、別Runspace実行、メニュー配線、検索結果がCore入力に入らないことをヘッドレス検証 | 機能実装・ヘッドレス検証済み（実モデルとGUI統合スモークは未確認）。検索語と可視なユーザー依頼・最終回答だけを選択中接続プロファイルのループバック埋め込みモデルへ送り、最大5件をコサイン類似度順に表示する。最大128件・合計131,072文字に制限し、画面を止めない別Runspaceで実行する。`Read-only related conversation search ranks visible entries without mutating workflow input`、`Related-history search is localized and uses an asynchronous local-only display route`、非表示WPFメニュー検証で確認。検索結果は保存・Core入力へ挿入しない |
| 12 | 選択メッセージを指定言語へローカル翻訳し、原文と分離して表示 | 完了・空応答・過大入力・非ループバック拒否、翻訳先言語、非表示WPFでユーザー依頼／Reporter回答メニュー配線、翻訳が原文・会話・Core入力を変えないことをヘッドレス検証 | 機能実装・ヘッドレス検証済み（実モデルとGUI統合スモークは未確認）。メッセージ本文を上限12,000文字で選択したループバックChat Completions endpointへ送り、注入された指示を実行しないよう原文を信頼されないデータとして扱う。翻訳は別Runspaceで行い、原文と翻訳を読み取り専用画面に表示する。`Message translation uses a validated local completion and keeps translation separate from source text`、非表示WPFコントロール検証で確認 |

## 機械処理とモデル判断の境界

機械処理は、データスキーマと参照整合性、権限、パス、モデル・生成設定の検証、ロール列の重複除去と許可ロール照合、順序・上限、状態遷移、保存、分岐、候補・添付の同一性、実行キャンセル、時間・資源計測を担う。これらは再現性と安全性が必要なため、LLMへ委ねない。

LLMは依頼の意味理解、必要ロールの提案、曖昧さの整理、知識メモ候補の意味的関連付け、ロール間の要約と成果物内容の生成を担う。モデルの提案はスキーマ・権限・タスク境界に照らして検査し、決定的な検査結果とモデルの意味判断を別々に記録する。

## 現在の不足と次の縦切り

### 補助ローカルモデルの設定

KoboldCpp公式資料では、埋め込みモデルを`--embeddingsmodel`で読み込むと`/v1/embeddings`から利用でき、文字起こしモデルはv1.125.1で`--whispermodel`から`--transcribemodel`へ改名されている（[起動引数](https://github.com/LostRuins/koboldcpp/wiki/Home)、[v1.125.1リリース](https://github.com/LostRuins/koboldcpp/releases/)、[API一覧](https://github.com/LostRuins/koboldcpp.net/blob/main/src/content/docs/docs/api/endpoints.mdoc)）。対応する2種類の設定欄を追加し、文字起こしモデルはモデル配置先内の`.bin`／`.gguf`、埋め込みモデルは`.gguf`から選び、相対パスで保存する。起動時に実在・拡張子・配置先逸脱・再解析ポイントを検査して起動引数へ渡し、未選択時は引数を付けない。ループバック接続プロファイルの埋め込みID制約を外し、既定の`koboldcpp`プロトコルでも`/v1/embeddings`を診断できる。追加した4件のヘッドレス回帰、非表示WPFの選択・アクセシブル名検査、完全初期化スモーク、`Ataraxia.exe`起動スモークは通過した。現行`models/`にはチャットGGUFだけがあり、文字起こし・埋め込みモデル推論はまだ実測していない。モデルのダウンロードは行わない。


SillyTavernはChat Completionsに対応する任意のOpenAI互換endpointを使え、LM StudioやLocalAIなどを例示している（[公式API接続資料](https://docs.sillytavern.app/usage/api-connections/openai/)）。Ataraxiaの接続プロファイルGUIに`koboldcpp` / `openai-chat-completions`プロトコル選択、任意のモデルID、Tokenizer APIパス、入力形式（`messages`）、応答項目（`value` / `count` / `tokens`）を追加した。トークン計数には元の会話メッセージを渡すため、Tokenizer Adapter側でモデルのチャットテンプレートを適用できる。接続断時も要求本文を維持して最大3回だけ再試行する。文字列を単純連結する`prompt`形式は、テンプレートや特殊トークンを失うためプロファイルでは拒否する。KoboldCppは`/v1/models` GETでロード済みモデルを返し、LM Studioも同じOpenAI互換モデル一覧APIを提供するため、接続診断は生成なしでモデルIDまで照合できる（[KoboldCpp API一覧](https://github.com/LostRuins/koboldcpp.net/blob/main/src/content/docs/docs/api/endpoints.mdoc)、[LM Studio OpenAI互換API](https://lmstudio.ai/docs/developer/openai-compat)）。LM StudioはOpenAI互換Chat CompletionsにモデルIDを指定できる一方、公式トークン化手順はTypeScript SDKの`model.countTokens()` / `model.tokenize()`で示され、HTTP RESTのトークン計測APIは確認できなかった（[LM Studio公式Chat Completions資料](https://lmstudio.ai/docs/developer/openai-compat)、[公式Tokenization SDK資料](https://lmstudio.ai/docs/typescript/tokenization)）。LM Studioの標準RESTにはこの調査で利用可能なトークン計測経路が確認できなかったため、公式Node SDKの任意Adapterを追加した。SDKの公式手順に従い、`Chat.from()`で会話を構築し、モデルの`applyPromptTemplate()`後に`countTokens()`を呼ぶ。クライアントとモデルは同じロール実行中に再利用し、終了時にプロセスを破棄する。Node.jsと`@lmstudio/sdk`はソースツリー外で利用する（`README.md`にセットアップ手順）。この環境ではNode.js/npmはあるが、LM Studio、SDKパッケージ、`lms` CLIはなく、実モデルとのトークン一致は未確認。回帰テストはSDKメソッド契約、元メッセージの保持、モデルIDの選択、未対応プロトコル拒否をFake Adapterで確認する。HTTP `/v1/models`とTokenizer疎通確認は実LM Studioを使わずFakeで行う。ほかのOpenAI互換サーバーも、対応するローカルTokenizer APIが実証された場合だけ利用可能とする。未知のTokenizerを推測・概算せず、失敗時は要求を拒否する。

同一依頼を再試行して`base`復帰点を作り直したとき、同じ依頼位置の古い`base` manifestだけを自動整理し、最新のmanifestと復帰に必要なBlobを残す。整理前にセッション内manifestとBlob参照を全件検証し、破損時は削除しない。完了回答候補、別依頼の復帰点、名前付きチェックポイントには触れない。これは重複基準点の圧縮であり、保持期限・全体容量に基づく自動保持ポリシーではない。

現行の`ConversationStore.ps1`にはユーザー依頼の追加・最新依頼の置換・過去依頼の編集がある。新規会話、編集、分岐、候補変更時には各entryへUUIDの`entry_id`を付け、旧entryの欠落IDを次回書き込み時に補う。重複IDとUUID以外の形式は拒否し、JSONLにもIDを含める。会話メニューから分岐を実行し、親セッションを保持した独立セッションを作る。Runner成功後、実行ロック中に各完了ターンのタスク、状態、共通プロンプトと作業対象を記録する。ファイル内容はSHA-256のセッション内Blobに保存して同一内容を再利用し、manifestは依頼位置と本文ハッシュを参照する。分岐時はハッシュ、長さ、相対パス、セッションIDを検証してから、依頼と対応する実行状態を新しいセッションへ復元する。1ターン10,000ファイル・512 MiB、リンク拒否、コピー中変更拒否を適用する。ハッシュ不一致やコピー失敗では分岐を作らない。通常依頼の送信前に`base`状態を、Reporter完了後に応答候補状態を保存し、会話メニューから候補を切り替えると対応するタスク・状態・作業対象・プロンプトを復元する。再生成は最新依頼の`base`状態を復元してからトランザクション置換する。名前付きチェックポイントは会話、タスク、状態、プロンプト、作業対象をSHA-256 Blobで保存し、復元時にはセッションロック、クエリ同一性検査、書込失敗時のロールバックを使う。候補切替とベース復元はセッションロック中に実行する。セッションメニューから選んだ会話のJSON・JSONL・テキストをクリップボードへコピー、またはユーザー選択フォルダーへ保存できる。JSONLはセッション、entry ID、クエリ、応答候補、ロール結果を型付きレコードで保持する。保存時は出力形式と拡張子、ファイル名のパス境界、リンク先を検証してから上書き確認し、一時ファイルを置換する。セッション一覧は保存済みの親IDから分岐階層を復元し、子セッションをインデント表示する。親がない・欠落したデータはトップレベルへ移し、親子循環があっても全セッションを表示する。ドロワー検索欄からセッション名、クエリ、全応答候補、ロール要約・最終回答をローカルの大文字小文字を区別しない部分一致で検索し、所属プロジェクト、最初の一致抜粋、選択操作を表示できる。検索欄は入力後350msで評価し、空白だけならストアを読まない。会話インポートはSillyTavernのJSONL・JSON配列とAtaraxiaのJSON・JSONLに対応し、選択中プロジェクトに独立セッションとして作成する。ユーザーとアシスタントの履歴は次のエージェント要求に引き継ぎ、アシスタントのswipe候補と選択本文を保持する。取り込んだシステム文は参考表示に留め、モデル入力と権限・タスク状態には適用しない。ターンスナップショットのない過去依頼はコピーのみを許可し、編集・分岐・再生成メニューを表示しない。保持期間・容量上限の自動制御は未実装である。孤立Blobはセッションメニューから件数・容量を確認して明示的に回収でき、削除前に確認値をロック内で照合する。セッションメニューでは名前付きチェックポイント数、スナップショット数、容量、Blob数、参照済み・孤立Blobの内訳を確認できる。容量超過時の自動保持上限・期間制御や、ディスク障害後の完全な復旧動作は未実装である。孤立Blobの手動整理は明示確認付きで行い、確認時の件数・容量と削除直前の値が異なれば拒否する。セッション内スナップショット容量は参照Blobと孤立Blobを分けて集計し、全マニフェスト検証後に未参照Blobだけを回収する。名前付きチェックポイントは対象を明示確認してGUIから削除でき、ロック中に全参照を検証してmanifestを消した後、残るmanifestが参照しないBlobだけを回収する。共有Blobと他の復帰点は保持する。

## 詳細記録

調査時点の判断と実施証拠は[対話フロントエンド調査の詳細記録](LOCAL_AGENT_FRONTEND_HISTORY.md)に保管する。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。
