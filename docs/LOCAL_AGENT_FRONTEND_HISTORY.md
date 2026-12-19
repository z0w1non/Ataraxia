# 対話フロントエンド調査の詳細記録

調査時点の判断と実施証拠を保管する。現在の未完了作業は[統合開発計画](DEVELOPMENT_PLAN.md)を参照する。元の改善IDは各調査資料の番号を保持する。

## SillyTavern調査の実施証拠

出典は[LOCAL_AGENT_FRONTEND_RESEARCH.md](LOCAL_AGENT_FRONTEND_RESEARCH.md)。

### ヘッドレス受け入れ証拠

SillyTavern [Emoji Picker](https://github.com/SillyTavern/Extension-EmojiPicker)の会話入力用絵文字選択を採用した。`Emoji picker catalog inserts a single approved character at the composer selection`はカテゴリ数・絵文字数・重複排除・許可外文字拒否・キャレット挿入・選択範囲置換・日本語／英語表示・GUIイベント経路を確認する。`run_wpf_control_tests.ps1`はWindowを表示せず、実メニューの最初の項目をクリックイベントへ接続し、コールバックへの絵文字配送を検査する。

2026-12-04の実モデルFileTask再確認で、E2Eの`ServerPort`上書きが`server.port`だけを書き換え、再読込時に選択中接続プロファイルの旧ポートで上書きされる不具合を再現した。E2E側で選択中の接続プロファイルを同時更新し、設定再読込後の実効ポートとKoboldCpp起動引数が要求ポートに一致することを検査するよう修正した。通常テスト一式は261件成功、0件失敗。

修正後に`pwsh -NoProfile -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot (Get-Location).Path -FileTask -ServerPort 5101`を実行し、起動引数5101、KoboldCpp 1.125.1、モデルSHA-256 `049276F4885F23E5F69147D40E12F3DAE8EE7BB0E0AA88C421430443C0F2E882`を確認。seed 42、context 8192、max_tokens 2048、temperature 1.0、top_p 0.95、top_k 64、thinking無効の条件で約75秒で完走した。Coreの選択列は`executor -> verifier`、実行列は`core -> executor -> verifier -> reporter`。Verifierは`verified=true`を返し、E2Eの成果物証拠には`answer.txt`の本文`4`、長さ1、SHA-256 `4B227777D4DD1FC61C6F884F48641D02B4D121D3FD328CB08B5531FCACDABF8A`、最終回答本文が保存された。Reporterの構造化出力拒否が1回記録された後に完走している。この証拠は合成ファイル作成の1ケースに限られ、広範なモデル性能や成功率を示さない。証拠JSONは`runtime/koboldcpp/measurements/workflow-e2e-file-task-049276F4-seed42-20261204T063246Z-0b436ad2b6f64cb7b383615e65c60a94.json`。成功実行の診断ディレクトリと作成した合成プロジェクトは終了後に除去済み。

2026-12-05にも同じFileTaskを再実行し、実モデル生成から最終回答まで78.4秒で完走した。今回はCoreのロール列`executor -> verifier`、実行列`core -> executor -> verifier -> reporter`、Verifierの`verified=true`、最終回答本文を監査JSONへ保存した。成果物は`answer.txt`、本文`4`、長さ1、SHA-256 `4B227777D4DD1FC61C6F884F48641D02B4D121D3FD328CB08B5531FCACDABF8A`。KoboldCpp 1.125.1、モデル`gemma-4-12B-it-abliterated-uncensored.Q4_K_M`（SHA-256 `049276F4885F23E5F69147D40E12F3DAE8EE7BB0E0AA88C421430443C0F2E882`）、seed 42、context 8192、max_tokens 2048、temperature 1.0、top_p 0.95、top_k 64、thinking無効。証拠JSONは`runtime/koboldcpp/measurements/workflow-e2e-file-task-049276F4-seed42-20261204T175441Z-c0d799fc4d7c41c6aff89cbd21295ca3.json`。限定環境ではループバックSocketのAccessDeniedで準備が停止したため、ローカルKoboldCppへ接続する明示実行にはループバック権限が必要であることを確認し、E2Eランナーにはこの拒否を10分間再試行せず即時診断する回帰テストを加えた。この再実行は合成FileTaskの単一成功例であり、通常対話全般の品質・成功率を示さない。

Reporterへのタスク制約の受け渡しを追跡したところ、`agent_reporter_input`スキーマが`constraints`を許可せず、入力投影時に落としていた。Reporter契約へ制約配列を追加し、ResearcherとReporterのプロンプトに制約順守・因果関係維持の指示を追加した。回帰テストでResearcher/Reporterへの構造化制約の伝播と両プロンプトの指示を検査し、通常テスト一式は261 passed, 0 failed。

同一の合成質問「同じ室温の金属と木に触れたとき金属がより冷たく感じる理由」を、同じモデル、seed 42、context 8192、max_tokens 2048、temperature 0.2、top_p 0.95、top_k 64、thinking無効で再実行した。`core -> researcher -> reporter`は64.1秒で完走し、全ロール入力に`constraints`があることをdebug eventで確認した。しかしReporterは金属の熱伝導率が高く手から熱を奪うことは述べたものの、同じ温度である点と木への熱移動の比較を正しく説明せず、E2E意味検査に失敗した。したがって、制約のデータ伝播不具合は修正されたが、現在の実モデルで意味的順守は実証できていない。失敗診断は`runtime/koboldcpp/e2e-083a69b81c734542856f31eddb8046a4`に保持し、合成プロジェクトは削除した。これはプロンプト改善を成功と扱わず、モデル側の意味失敗を残す反証証拠である。

失敗原因の段階を識別できるよう、合成E2Eの失敗時にタスク本文を除外したロール構造化結果・最終回答・モデル条件をruntimeの測定JSONへ原子的に保存するようにした。`Failed live workflow E2E preserves synthetic role results for diagnosis`を追加し、実装前の欠落テスト失敗と実装後の成功を確認。通常テストは262 passed, 0 failed。再実行ではResearcherの所見自体が金属を「銅」と誤記し、意味の崩れた要約を返した。Reporterは所見の一部を引き継いだが、文の途中に語間空白や崩れた語を含む最終回答を出し、意味検査に失敗した。Core実行、Researcher、Reporterの完走は確認したが、回答品質は不合格である。この結果はResearcher出力で既に事実の取り違えが生じ、Reporterが回復できなかったことを示す。失敗証拠JSONは`runtime/koboldcpp/measurements/workflow-e2e-failure-implicit-information-material_perception-049276F4-seed42-20261204T070600Z-db3a665ee68e4ba3af438c59a7ef7018.json`（SHA-256 `08B59E9FFD06191F6D911F2A462809C41FE4D54E8E805C3C3C4E0C30034B683C`）。モデルはKoboldCpp 1.125.1、`gemma-4-12B-it-abliterated-uncensored.Q4_K_M`（SHA-256 `049276F4885F23E5F69147D40E12F3DAE8EE7BB0E0AA88C421430443C0F2E882`）、seed 42、temperature 0.2、context 8192、max_tokens 2048、top_p 0.95、top_k 64、thinking無効。Coreワークフローの動作改善は別途明示指示があるまで凍結し、この記録・診断追加以降にCoreの規則やプロンプトは変更していない。

2026-12-05の実モデル算術説明E2Eでは、Core → Researcher → Reporterが57.3秒で完走し、最終回答を`runtime/koboldcpp/measurements/workflow-e2e-implicit-information-049276F4-seed42-20261204T180602Z-215db1cf4948413e87e58653028ce8d0.json`へ保存した。seed 42、temperature 0.2、KoboldCpp 1.125.1と前記モデルSHA-256を使用。初回は「2つの個々の数量を統合した結果」という回答を説明要件の語彙チェックが見逃して不合格にしたため、同じseedでの再実行前に純粋な説明判定関数を抽出し、`統合`の同義表現を受理する回帰テストを追加した。テストは説明不足、処理の言い換えだけの回答、既知の誤説明を引き続き拒否し、修正後の同条件実行は終了コード0で通過した。初回の失敗記録`workflow-e2e-failure-implicit-information-049276F4-seed42-20261204T180307Z-eeb34ff15f85459e817f73962f64ec4c.json`も保持する。これは機械的な限定語彙検査の誤検知を修正した証拠であり、独立した専門家による意味評価や一般的な回答成功率を証明しない。

| 観測対象 | 証拠 | 結果 |
|---|---|---|
| SillyTavernのMessage Token Countとメッセージ単位のローカル計測 | [公式UIカスタマイズ](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)、`Message token count uses only an injected loopback tokenizer and preserves the source text`、`Message token count is explicitly available on bounded conversation bodies without calling a generator`、非表示WPFメニュー選択テスト | 実装・ヘッドレス検証済み。Fake Tokenizerへ本文とuser／assistant roleを渡し、空・65,537文字・不正件数・非ループバックを拒否する。過去会話を含まない個別計測で、Tokenizer形式によりroleやテンプレート分が含まれる場合がある。履歴、生成を変更しない。KoboldCpp/LM Studio実機Tokenize計測は未確認 |
| Reporter最終回答のローカル読み上げと停止 | `Final answer narration reads normalized local text and can be stopped`、非表示WPF検証の音声コンテキストメニュー、`System.Speech`のWaveStream合成 | 通過。見出し・Markdown装飾・リンク先URL・コードフェンスの正規化、32,768文字上限、空本文拒否、重複再生前の停止と明示停止を注入portで確認。Reporter回答だけに「読み上げ」「停止」を表示し、ユーザー依頼側には追加しない。Windows標準音声を非表示Windowのままメモリ内WAVへ合成し、実際の音声データ生成を確認。スピーカー出力、外部プロセス、ネットワーク、音声ファイル保存は使わない |
| Speech Recognitionのローカル利用 | SillyTavern [公式音声認識資料](https://docs.sillytavern.app/extensions/speech-recognition/)、[KoboldCpp文字起こしAPI](https://koboldcpp.net/docs/features/speech-to-text/)、`Local audio transcription accepts only bounded loopback audio and returns clean text`、`Audio transcription inserts into the selected request draft without sending it`、非表示WPFテスト、`run_koboldcpp_audio_transcription_e2e.ps1` | 適合機能を実装。添付済みWAV／MP3／FLACを最大10 MiBでKoboldCppのループバック`/v1/audio/transcriptions`へ非同期送信し、空でない有効な結果だけを依頼欄の選択位置へ挿入する。自動送信なし。境界・パス・MIME・base64長・言語・応答検証と拒否前の副作用なしを注入通信契約で確認。現ホストのSAPI認識エンジンは0件で、Whisper/Vosk CLIも未導入だったため、実Whisperモデルを使う分離済み遅い統合スクリプトを追加。Fake PCM PortによるPush-to-Talk録音、キャンセル、WAV化、非表示WPF操作経路も確認済み。実マイク録音と実Whisper推論は未実施。現ホストではKoboldCppプロセスとloopbackサービスが停止中のため実通信は未実行 |
| 会話データの版なし移行、拡張データ保持、未知版と不正entriesの拒否 | `Conversation contract migrates versionless data and rejects unknown versions or malformed entry collections` | 通過。読み取り時のみv1へ正規化し、元データや保存先を変更しない。v1は受理し、未知版・文字列版・entries非配列を拒否 |
| 設定検索の日本語・英語入力、タブ遷移、アクセシブル名、非表示WPF実体化 | `Settings search deterministically jumps to an applicable group`、`run_wpf_control_tests.ps1` | 通過。モデル語と一般設定語が各タブを選択し、空欄・未知語は選択状態を維持する。ウィンドウ非表示、外部プロセスなし |
| 保存済みentry IDの一意性・形式、ID欠落の旧会話読込 | `Conversation contract rejects duplicate or malformed persisted entry IDs and keeps missing legacy IDs readable` | 通過。存在するIDは一意な小文字UUID D形式に限定し、旧entryのID欠落は読み取り時に補完・保存しない |
| 会話応答候補の重複ID拒否と選択ID参照整合性 | `Conversation contract validates response candidate uniqueness and active candidate references`、SillyTavern JSONL/Ataraxia往復テスト | 通過。重複・未定義参照・非配列を拒否し、形式の異なるSillyTavern swipe IDと有効な選択IDを保持 |
| 会話entryの必須型と未知拡張の保持 | Conversation contract requires typed entry fields while retaining extensible kinds and properties | 通過。kind・body・timestampの型、無効entry拒否、未知kindと追加プロパティの保持を確認。PowerShell JSON再読込後のDateTime timestampも受理 |
| SillyTavern JSONLのユーザー／アシスタント／システム文、swipe選択 | `Conversation import converts SillyTavern chat JSONL into usable agent history` | 通過。選択本文が次要求の会話文脈となり、システム文がモデル会話から除外される |
| SillyTavern役割フラグの型検証 | SillyTavern import rejects non-boolean role flags before projecting message roles、Conversation import validates before creating and cleans up only its new empty session | 通過。文字列・数値フラグをセッション作成前に拒否し、ストレージ副作用がない |
| SillyTavern V1/V2/V3カードJSON・PNGから作業プロフィールへの変換 | `SillyTavern character card file import validates size and preserves source bytes`、`Agent profiles validate locally persist per session and preserve prompt snapshots`、非表示WPFコントロールテスト、`pwsh -File .\tests\run_tests.ps1 -GuiIntegration` | 通過。V1 JSON・V2 JSON・V3 `ccv3` PNGの対応項目を検証し、会話用項目や未知拡張を指示へ混入させず、サイズ上限・PNGチャンクCRC・元ファイル不変を確認。GUIメニューからファイル選択・内容編集・重複拒否・保存へ結線し、GUI統合スモークも通過。実ユーザー操作によるカード選択の目視確認は未実施 |
| SillyTavern character_bookと独立World Info JSONからプロジェクト知識メモへの移行 | `SillyTavern character lorebook maps to bounded project knowledge notes`、`Standalone SillyTavern World Info JSON maps keyed entries into project notes`、`SillyTavern lorebook review flow persists only reviewed project changes`、`Workflow request projection includes retrieved notes as reference data`、非表示WPFコントロールテスト、`pwsh -File .\tests\run_tests.ps1 -GuiIntegration` | 通過。カード埋め込みentry配列と独立World InfoのUID objectを同じ確認可能なプロジェクトノート契約へ変換する。語句型、二次キー、4種の数値selectiveLogic、case-sensitive、matchWholeWords、対応正規表現（i/m/s、patternごと5ms上限）、enabled/disable状態を保持し、constant／起動キーなし／非対応正規表現を除外。差し替え可能なレビューUIと実ファイルストアによるヘッドレス通しテストで、両入力形式の確認後保存、キャンセル時のファイル不変、重複時の拒否を検証。独立World Info JSONの直接ファイル選択は今回追加。GUI統合テスト270件成功。対話GUIから実ファイルを選ぶ手動確認は未実施 |
| SillyTavern JSON配列、Ataraxia JSON・JSONLの往復 | `Conversation import round-trips Ataraxia JSON and JSONL without duplicating reporter answers` | 通過。候補と選択IDを保持し、JSONLのReporter回答重複を防ぐ |
| 会話の包含設定と実際の次回モデル入力 | `Conversation context omits entries explicitly excluded from the agent history`、`Conversation context visibility is persisted under the session execution lock`、`Conversation view exposes the saved context inclusion state`、非表示WPFコントロールテスト | 通過。初期値true、除外状態の保存、ロック中の更新、画面状態とメニュー操作、除外依頼に対応する保存済み回答の入力除外を確認 |
| 会話の包含設定とCompletion要求メッセージ | `Conversation context filtering reaches the captured completion request` | 通過。外部接続を使わないFake Adapterで実際に組み立てた要求を捕捉し、除外済み依頼・回答の欠落、包含履歴の保持、最新依頼の重複防止を確認 |
| 長い会話の段階表示 | `Conversation display paging keeps the newest messages and preserves original indices`、非表示STA WPFコントロール検証 | 通過。合成105件から最新40件を表示し、古い20件の追加で元のentry indexと昇順を保ち、先頭・空会話で件数をクランプする。WPF操作テストはWindow非表示で実行 |
| Reporter継続の実CLI要求・成功・拒否回復 | `run_reporter_continuation_e2e.ps1` 成功／`-FailureMode`、`Reporter continuation request keeps selected context once and excludes hidden turns` | 通過。実CLI子プロセスがローカルFake APIへReporter要求を1回送り、成功時は前回答を含む文脈でReporter結果と最終回答を保存。拒否時はタスク・状態を送信前へ戻し、元の依頼3件・回答2件と失敗した継続依頼を保持。決定的Adapter回帰では除外質問・回答センチネルの不送信と、選択済み回答の一度だけの送信を確認 |
| 応答候補の生成条件・JSONL往復・復元中のディスク書込失敗 | `Conversation generation metadata is bounded typed and reproducible`、`Completed session turn snapshots restore historical task state and workspace when branching` | 通過。実行時の接続・モデル・プリセット・生成値・思考モードを保存し、APIキー等の未知キーを拒否。完了候補への結び付けとJSONL往復を合成セッションで確認。候補切替中に`state.json`書込がディスク満杯で失敗するケースも故障注入し、従来の候補・依頼・サイクル・作業ファイルへ戻り、復元用一時ディレクトリが残らないことを確認 |
| Ataraxiaインポート候補IDと選択参照の検証 | Conversation import round-trips Ataraxia JSON and JSONL without duplicating reporter answers | 通過。重複候補IDと候補配列にない選択IDを拒否し、有効なJSON/JSONLの複数候補を往復保持 |
| 読込サイズ・UTF-8・不正JSON・保存失敗 | `Conversation import validates before creating and cleans up only its new empty session`、`Conversation import file reader accepts bounded UTF-8 and rejects directories and oversized files` | 通過。検証前のセッション副作用を拒否し、保存失敗時に新規空セッションのみ補償削除 |
| インポート済みswipeの保存とGUI操作配線 | `Imported response candidates switch transcript text without requiring a turn snapshot`、非表示コントロールテスト | 通過。STAでWPFコントロールを実体化し候補IDと本文の選択操作を検証。Windowは表示せず、外部プロセスも起動しない |
| メッセージIDの採番・重複拒否・編集／分岐／JSONL往復 | `Conversation entries preserve stable ids and ancestry through edits branches and export round trips` | 通過。既存entryの補完後IDが編集・分岐・JSONL再取込で保持され、新規entryが一意なUUIDを得る |
| 名前付きチェックポイントの作成・復元・重複拒否・分岐書込失敗の清掃・GUI確認配線 | `Session branch copies the current agent snapshot without linking workspace writes`、`Named checkpoints are localized routed and confirmed before session restoration` | 通過。合成セッションの会話、タスク、状態、ワークスペースを復元し、重複名を拒否。分岐の最終session metadata書込でディスク満杯を注入し、既存セッションを保ち部分作成の枝だけを削除することも確認。GUI操作は非表示コントロールで確認 |
| プロンプト部品の適用順、ロール制限、サイズ拒否、分岐／チェックポイント保存 | `Reusable prompt components are ordered bounded and limited to workflow roles`、`Session branch copies the current agent snapshot without linking workspace writes` | 通過。Core等のシステム管理ロールや未定義ロールへの適用を拒否し、プロジェクト／セッション部品を分岐と復元で保持 |
| プロンプト部品JSON編集、保存前検証、プロジェクト／セッションメニュー配線 | Prompt component GUI editor validates JSON before writing metadata、非表示WPFコントロールテスト | 通過。中断や不正ロールでは保存せず、両スコープから編集操作を呼び出せることを非表示で確認 |
| SillyTavern Prompt Manager presetと対応マクロの変換・確認後保存 | `SillyTavern Prompt Manager presets map only compatible custom system prompts`、`Prompt macros expand only supported values in a single bounded pass`、`SillyTavern Prompt Manager import reviews merged components before persistence`、GUI統合スモーク、非表示WPFメニュー検証 | 通過。既定orderからcustom system promptの内容・順序・有効状態を移行し、対応macroを実行時展開できる状態で保持し、予約prompt、marker、他role、Ataraxia非対応macroを除外し、project/dateなど対応macroは保持する。重複・曖昧なデータを拒否する。依存注入の通しテストで既存部品との統合、レビュー後の保存、キャンセル時の書込ゼロ、不正roleのレビュー拒否を確認。プロジェクト／セッション両メニューのWPF実体と操作登録、GUI統合スモークも確認 |
| 添付ファイルGUIの非表示操作 | `Explicit request media paths reach Agent workspace context`、`Workspace media discovery enforces type size and ignored directory limits`、非表示WPFコントロール実体化 | 通過。作業対象内の画像・音声だけを選べ、会話行に添付名を表示し、Windowを表示しない。添付画像プレビューは最新のユーザー依頼から最大4件のPNG/JPEGだけを選び、参照文書・音声・ロール本文を除外して注入Workspace Readerへ渡す。Fake Readerで一括読込が失敗したとき、残存画像を個別に読み直す経路も非表示WPFテストで確認。WPFは検証済みPNG/JPEG署名、MIME、各2 MiB、最大辺640pxを検査して凍結ビットマップへ変換し、会話Imageへ接続する。選択済みmedia読込は親ディレクトリを直接確認し、同じ親の列挙を再利用。Fake Workspace Readerテストで同じ親の2画像が1回のディレクトリ列挙になることを確認 |
| ePUB/PDF添付と本文・ページ出典 | `EPUB reference extraction follows spine order and enforces expanded content limits`、`PDF reference extraction validates text pages and preserves page provenance`、`run_explicit_reference_attachment_e2e.ps1` | 合成ePUBではspine順、章パス、元ハッシュ、ZIP展開上限を確認。PdfPig 0.1.16で生成した実PDFを読み、ページ本文・ページ番号・ハッシュを検証。Fake API E2EではCLI子プロセスがテキスト、ePUB、PDFをResearcherへ送り、元ハッシュと章／ページ出典を確認し、Reporter回答を保存する。スキャンPDFはOCRせず拒否。 |
| グローバル操作キーと読み上げ案内 | `GUI window shortcuts map only explicit local key combinations`、`GUI window shortcut use case routes sessions and search without UI dependencies`、非表示WPFコントロールテスト | 通過。Ctrl+N/Ctrl+K/Ctrl+L/Ctrl+,だけを認識し、未送信依頼を破棄する前の確認、検索・依頼入力へのフォーカス、設定表示切替、誤操作キーの非捕捉を確認。ComboBoxのUI Automation名とWindowのHelpTextへローカライズされた説明を設定し、WPF実体化で値を確認 |
| 低モーション設定と進捗・展開表示 | `Reduced motion preference is boolean and independent from conversation layout`、`Reduced motion is localized persisted and connected to animated GUI elements`、非表示WPFコントロールテスト | 通過。設定を日英UIから保存・再読込し、実行中は不定進捗アニメーションを停止して状態欄を維持する。ロール展開は即時表示とし、設定解除時は進捗アニメーションを復帰。非表示WPFで進捗の可視性・IsIndeterminateと展開状態を確認 |
| 会話表示幅の設定と応答・領域リサイズ反映 | `Conversation width stays bounded and preserves font preferences`、`Conversation width reaches localized GUI and persisted configuration`、非表示WPFコントロールテスト | 通過。25〜100%を5%刻みで制約し、設定へ保存・再読込する。生成済みの会話カードへ幅を反映し、会話領域の縮小時に最大幅も縮小する。日本語・英語ラベル、UI Automation名、WPF Window非表示を確認 |
| 会話文字倍率の設定・表示・永続化 | `Conversation font scaling stays bounded and persists only accepted values`、`Conversation font scale is wired to localized GUI configuration persistence`、非表示WPFコントロールテスト | 通過。80〜140%を10%刻みで制約し、日本語・英語ラベルとUI Automation名、実行設定への保存・起動時読込、ユーザー依頼・ロール結果・最終回答へのフォント倍率反映を確認。保存失敗では状態を進めず、WPF Windowは非表示 |
| 画面内のキーボード対象と読み上げ名の全体検査 | 非表示WPFコントロールテストの画面走査、スライダーのキーボードフォーカス契約 | 通過。可視・有効・Tab対象Control全体をAutomationPeerで走査して名前欠落なし。初期会話画面と設定パネルを開いた場合の主要Tab順を論理ツリー上で固定検証し、折りたたまれた設定項目は対象外、会話一覧と進捗表示はフォーカス対象外にする。Sliderにフォーカス輪郭が実際に設定されるTriggerがあり、ライト／ダーク両テーマで輪郭と背景のコントラスト比3:1以上。ウィンドウ非表示、外部プロセスなし。OS上の実キーボード走査と実機スクリーンリーダー統合は未確認 |
| ワークフロー状態の動的な読み上げ通知 | 非表示WPFコントロール実体化、UI Automation LiveSetting値、状態更新時のLiveRegionChanged Adapter契約 | 実装・ヘッドレス検証済み。状態欄はPolite LiveRegionとして実体化され、変更時に通知し、同一文字列の再設定では通知しない。実機スクリーンリーダーからの発話確認は未実施 |
| LM Studio SDK Tokenizerブリッジ | `run_lmstudio_tokenizer_bridge_integration.ps1`、`LM Studio token counter adapter receives the selected model and original messages` | 2026-12-05に独立実行して通過。Fake SDKを一時配置する別Nodeプロセス統合で、Chat.from→applyPromptTemplate→countTokens、ロード済みモデル照合、文字列入力、同一クライアント再利用、要求捕捉、終了時破棄、GUID所有マーカー付き一時領域削除を確認。証拠は`runtime/local-agent-frontend/tokenizer-bridge-validation-20261205-30cdfe2df02b4381bc3c43b72fa050be.json`。実SDK／実LM StudioとのTokenizer一致は未確認 |
| 接続プロファイルのループバック診断・モデルID照合 | `Local connection diagnostics verify loopback models through the injected OpenAI models endpoint`、`Connection profile GUI supports localized validated create edit and delete flows`、非表示WPFコントロールテスト | 通過。GET `/v1/models`のURI・HTTP方式・上限10秒以下のタイムアウト、完全一致モデルID、Tokenizerの合成messages送信と計数値検証、応答形式不正、非ループバック拒否と拒否前にHTTPを呼ばない条件、GUIボタン名・配線をFake Adapter／非表示コントロールで確認 |
| OpenAI Chat Completionsのプロトコル分離 | `Local Chat Completions profiles send the selected model identifier`、`KoboldCpp connection profiles select a validated endpoint deterministically` | 通過。プロファイルのプロトコル選択を実効設定へ反映し、標準パラメータだけを送り、`top_k`、`repetition_penalty`、`chat_template_kwargs`、`reasoning_effort`を除外するFake Adapter要求を確認 |
| ローカル接続プロファイルのGUI CRUD | `Connection profile GUI supports localized validated create edit and delete flows`、`KoboldCpp connection profiles select a validated endpoint deterministically`、非表示WPFコントロールテスト | 通過。ループバック検証、追加時の選択、更新、アクティブ削除時のフォールバック、最終項目拒否、保存失敗時の未変更、ローカライズと破壊操作スタイルを確認 |
| 添付画像・音声とローカルモデル能力の整合 | `Local model media capabilities gate attached input deterministically`、`KoboldCpp connection profiles select a validated endpoint deterministically`、`Connection profile GUI supports localized validated create edit and delete flows`、`pwsh -File .\tests\run_tests.ps1 -GuiIntegration` | 通過。接続プロファイルの`input_media_types`へ`image`/`audio`を明示し、未宣言または未知種類の添付はcompletion送信前に拒否する。旧プロファイルは空配列へ正規化し、追加・編集画面の項目と日英ローカライズを確認 |
| Tokenizer接続障害時のテンプレート保持 | `KoboldCpp token counting retries the exact message payload without lossy prompt conversion` | 回帰で旧動作の失敗を確認後、同一messages本文のみを最大3回再試行。role/contentの単純連結promptへ変換せず、200/500msの限定バックオフと要求タイムアウトを検証 |
| OpenAI Chat CompletionsモデルIDとTokenizer契約 | `Local Chat Completions profiles send the selected model identifier`、`Local model tokenizer profiles select the configured request and response contract`、`KoboldCpp connection profiles select a validated endpoint deterministically` | 通過。completion本文へ選択モデルIDが渡ること、Tokenizer要求が元のmessagesを保つこと、数値応答とtokens配列、未対応のprompt契約拒否をFake Adapterで検証。モデルサーバー実機との接続・トークン一致は未確認 |
| 作業プロフィールの検証・ロール適用・セッション選択 | `Agent profiles validate, resolve, persist and inject into role prompts`、`Selected profile and knowledge evidence survive baseline restore and branch creation`、セッションメニュー配線テスト | 通過。サイズ・ID・既定値を拒否検査し、既定／セッション選択、明示無効化、カタログ編集後の不変スナップショット、基準状態復元と分岐継承、実際のロールプロンプト解決経路への注入を確認 |
| 回答継続の送信・成功保存・失敗回復 | `Reporter continuation resumes only from a completed final answer`、GUI起動要求・イベント配線・非表示WPFコントロールテスト、`pwsh -NoProfile -File .\tests\run_reporter_continuation_e2e.ps1 -RepositoryRoot (Get-Location).Path`、同コマンドに`-FailureMode`を追加した実行 | 通過。成功時は前回回答を含む単一completionをFake APIで受け、Reporter出力を検証して状態を`Complete`へ保存。拒否応答時はCLIを失敗させ、GUIで使う失敗回復ユースケースにRollback CLIと実セッションbaseスナップショット復元を接続。タスク・状態は送信前へ戻り、失敗した依頼は会話に残る。Rollback不成功の場合に復元を中断する契約テストも通過。GUID所有の合成プロジェクトは両経路とも削除し、ログだけruntimeの専用ディレクトリに保持。実モデルによる品質評価は別途必要 |
| 非Reporter失敗後の部分的な作業変更・状態・依頼の復元 | `Failed non-Reporter turn restores partial workspace changes and preserves the failed request`、`pwsh -NoProfile -File .\tests\run_non_reporter_failure_e2e.ps1 -RepositoryRoot (Get-Location).Path` | 通過。単体統合ケースに加え、実CLIを別プロセスで起動するFake API E2Eを実行。2件のcompletionでExecutorが既存ファイルを変更し新規ファイルを作成した後、Verifierへ不正応答を返して失敗を確認。CLI RollbackとGUI失敗回復ユースケースの後、タスク目標・段階状態・既存内容を送信前へ戻し、新規ファイルと差分ジャーナルを除去し、依頼を会話に保持。実行ログは`runtime/non-reporter-failure-e2e/`、GUID所有の合成プロジェクトは削除。実モデル品質や可視GUI統合は対象外 |
| ローカル知識メモのカタログ検証・検索・根拠コンテキスト化 | `Project knowledge notes retrieve deterministically and preserve evidence provenance`、`Workflow request projection includes retrieved notes as reference data`、`Selected profile and knowledge evidence survive baseline restore and branch creation`、非表示WPFコントロールテスト | 通過。キーワード一致数による決定的順位、無効メモと無関係語の除外、ID・サイズ拒否、出典と一致理由、元タスク非変更、プロジェクトメニュー編集配線、同じ依頼の復元・分岐で根拠スナップショットが保持されることを確認 |
| 許可コマンドの権限境界 | `Allowlisted command execution uses an injected process runner`、`Agent harness command policy rejects unsafe edits before persistence` | 通過。未許可IDはプロセス実行器へ届かず、許可規則は重複ID・空実行ファイル・アンカーなし／不正正規表現・範囲外タイムアウトを拒否。コマンド引数の実行制約は設定ファイルを唯一の権限正本として維持 |
| 許可コマンドGUI編集 | `Agent harness command policy rejects unsafe edits before persistence`、GUI設定編集の配線テスト、非表示WPFコントロールテスト | 通過。許可規則JSONを検証してから一度だけ保存し、無効JSONおよび保存失敗で既存設定を変更しない。設定ボタンのアクセシブル名と非表示Window上でのコントロール実体化を確認 |
| タスク単位のローカルコマンド承認・実CLI | `Local commands require task-scoped approval and reject a batch before side effects`、`pwsh -NoProfile -File .\tests\run_non_reporter_failure_e2e.ps1 -RepositoryRoot (Get-Location).Path` | 通過。既定拒否、承認IDと現在のポリシーハッシュの一致、古い承認の失効、バッチ全件検証後の副作用、承認後のFake API実行・結果記録・Rollbackを確認。ログは |
untime/non-reporter-failure-e2e/、合成プロジェクトは削除 |
| composerの送信キー | `Composer keyboard shortcut submits only on Ctrl Enter`、`Generic conversation GUI supports reports and editing the last request` | 通過。Ctrl+Enterだけを送信と判定し、Enter・Shift+Enter・Ctrl+Shift+Enterは複数行入力に渡す |
| 停止時の実行と作業状態復元 | `Stopped agent run restores workspace diffs and prior task state` | 通過。合成実行中の停止後に作業差分と直前状態を復元 |
| GUI入力欄レイアウト回帰 | `Generic conversation GUI supports reports and editing the last request` | 通過。添付行追加後の入力欄領域と共有3〜10行サイズ契約を検証 |
| スナップショット容量・孤立Blob回収 | `Session snapshot storage reports usage and collects only unreferenced blobs` | 通過。参照Blob保持、孤立Blob回収、破損マニフェスト時の回収拒否を確認 |
| 名前付きチェックポイントの削除 | `Named checkpoint deletion collects only unreferenced snapshot blobs`、非表示WPFコンテキストメニュー操作、確認文言契約 | 通過。共有Blobを保持し、削除対象だけのBlobを回収。削除後も残存チェックポイントの復元に成功。存在しない名前は状態を変更せず拒否。GUIは対象・取り消し不可を示し、利用者確認後だけ実行 |
| 同一依頼の再試行で生じる古いbaseスナップショット | `Repeated request base snapshots retain the newest recovery point and collect superseded blobs` | 通過。旧manifestだけを整理し、最新baseの復元内容を保持。別依頼位置のbaseも残り、manifest参照のないBlobだけを回収 |
| スナップショット使用量の確認 | `Session snapshot storage reports usage and collects only unreferenced blobs`、非表示WPFメニュー操作、`gui_snapshot_storage_message`の書式検証 | 通過。総容量、参照済み／未参照byte数と件数、保存snapshot数、名前付き復帰点数をローカライズ表示。実行中セッションではロックにより集計を拒否し、壊れたmanifest時は部分値を返さない。新しいメニュー操作は未参照Blobだけを明示確認後に回収し、確認時と削除時の件数・容量が変化していれば削除しない |
| Coreの役割連鎖とモデル思考モードの分離、プロジェクト単位の保存 | `Project Core workflow preference is project-scoped and preserves metadata`、`Generic conversation GUI supports reports and editing the last request`、`Disabling Core role chaining must bypass the Core model call and install the read-only researcher/reporter route`、`tests/run_core_chain_disabled_e2e.ps1` | 通過。未設定既定値、boolean型拒否、他のプロジェクトメタデータ保持、ローカライズされた別コントロールと保存配線、無効時の`researcher → reporter`列を確認。さらにプロジェクト設定をfalseにした合成セッションを実CLIへ渡し、ループバックFake APIで完了応答2件だけを捕捉。CLIの最終stateは`Complete`、実行履歴は`researcher → reporter`、Reporterの`response_text`は`6 × 7 = 42です。`として保存された。Core呼び出しを行わず、モデル思考モード設定も別値として維持される |
| 設定グループの左タブ | `Settings groups must be selectable from left-side tabs`、WPF非表示コントロール一式 | 通過。一般／モデルのグループ、左側タブ配置、初期選択とモデル設定への選択切替、日英見出しをWindow非表示で実体化して確認。選択中タブは非表示のWPFコントロールを`RenderTargetBitmap`へ描画し、四隅の透明画素と中央の不透明画素を検査して全角の角丸を確認した。実デスクトップでのDPI差とタブ間キーボード移動は未確認 |
| ロール要求・Completion本文・生成条件の一時捕捉 | `Prompt inspection observes the finalized completion and tokenizer request contracts`、`Prompt inspection events decode bounded transient role requests` | 通過。Core／作業ロール／Reporterの実送信直前に整形された要求本文、モデルID、応答形式、生成パラメーター、思考設定、再試行番号、エンドポイントを捕捉するAdapterコールバックを確認。情報を通常ログ・セッションへ保存しない |
| KoboldCpp Tokenizer実要求の捕捉 | `Prompt inspection observes the finalized completion and tokenizer request contracts` | 通過。Fake HTTP Adapterで、選択中のループバックURLと実際の`messages`要求本文を捕捉。元の会話メッセージを保つ既存契約も確認 |
| LM Studio SDK Tokenizerブリッジ要求の捕捉 | `run_lmstudio_tokenizer_bridge_integration.ps1` | 通過。Fake SDKを子Nodeプロセスで起動し、実ブリッジの`base_url`・`model_id`・`value`要求とイベントコールバックを照合。プロンプトテンプレート適用後の計数、クライアント破棄、所有マーカー付き一時領域削除も確認 |
| 読取専用検査画面とイベント境界 | `Prompt inspection events decode bounded transient role requests`、`Prompt inspection display groups requests and reports bounded capture omissions`、GUIプロセス出力解析、非表示WPFコントロール試験 | 通過。工程／ロール見出しの下に入力、Completion、Tokenizer要求と実測結果をイベント順で表示し、計測値には本文を含めない。4 MiBまでの捕捉後に発生した省略数を状態イベントとして表示し、他のステータス行と分離して復元する。HTTPヘッダー、認証、サーバー内部のテンプレート適用後本文は対象外 |
| セッションタグ管理と検索 | `Session tags normalize persist and participate in local search`、非表示WPFメニュー操作 | 実装。タグの最大数・文字数・制御文字・大文字小文字を区別しない重複を検査し、既存セッションメタデータを保って保存する。検索ではタグ一致を本文読み込みより優先し、会話ファイルを読まない |
| 知識メモ履歴走査深度 | `Project knowledge notes retrieve deterministically and preserve evidence provenance` | 通過。既定深度1、直近の可視ユーザー依頼のみを追加する深度3、最新依頼の置換、除外済み依頼とassistant応答の無視、範囲外深度の拒否、履歴変更時の証拠ハッシュ差を検証 |
| 知識メモ二次キーワード条件 | `Project knowledge notes retrieve deterministically and preserve evidence provenance` | 通過。主キーワード一致後に`and_any`、`and_all`、`not_any`、`not_all`の採用・拒否条件、未知条件・非文字列キーの拒否、従来カタログとの互換を確認 |
| 完了応答候補の保存失敗補償 | `Failed response candidate persistence removes only its uncommitted snapshot data` | 通過。会話の候補書込失敗では未確定manifestと孤立Blobを回収し、会話本文・既存候補を保持。書込後に例外が返る曖昧ケースでは会話を再読込し、候補が確定済みならmanifestとBlobを保護 |
| 再生成の同期保存失敗と既存完了候補の回復 | `Conversation regeneration is restricted to the latest query and uses transactional resend`、`Conversation regeneration validates the latest unchanged user query before sending` | 通過。`base`復元後の置換依頼保存が失敗するFault Adapterを注入し、以前に選択されていた回答状態を先に復元し、元の保存失敗を報告する順序を確認。回復側も失敗した場合に両方の原因をエラーへ残す。GUIの再生成イベントが保存済みactive candidateを回復ポートへ渡すことも確認。Fakeコールバック試験であり、実ディスク枯渇や可視GUI操作は対象外 |
| 候補切替中のスナップショット復元失敗 | `Completed session turn snapshots restore historical task state and workspace when branching` | 通過。`state.json`書込にディスク満杯を注入し、ロールバック後も直前の候補、依頼、状態、作業ファイルが保持され、一時復元ディレクトリが残らないことを確認 |
| 分岐作成中の最終メタデータ保存失敗 | `Session branch copies the current agent snapshot without linking workspace writes` | 通過。枝の最終session metadata書込を失敗させ、元セッションを維持して作成途中のセッションだけを除去することを確認 |
| スナップショット複製中の保存失敗補償 | `Failed snapshot blob copy collects only unreferenced partial data` | 通過。複数Blob中の2回目コピー失敗を注入し、manifest未作成の部分保存から未参照Blobだけを回収。ファイル複製は既存の注入可能なセッションStoreポートを利用 |
| 空き容量不足時のスナップショット拒否 | `Session snapshot storage capacity rejects before copying and preserves prior files` | 通過。利用可能容量を注入し、Blob本体と16 MiB予備領域に不足する場合にコピー前拒否、manifest・一時Blobなし、既存作業ファイル不変を確認。検査後に容量が変わる実機競合は故障補償で扱い、実ディスク枯渇は再現していない |
| 容量不足のGUIエラー表示 | `GUI errors are logged with source details without modal dialogs` | 通過。容量不足のみ日英ローカライズした短い案内と診断ログ位置を表示し、バイト数・スタック詳細はログへ残す。ログ書込自体の失敗も別文言で示す。実デスクトップ画面は未表示 |
| 初回GUI起動と空プロジェクト | `GUI startup refresh handles saved models and absent projects safely`、`pwsh -File .\tests\run_tests.ps1 -GuiIntegration` | 通過。モデル一覧を`ItemsSource`へ一括設定し、保存済みだが未検出のモデルも同じ配列へ含める。実在しないプロジェクトから定型依頼を読まず空一覧にする。実GUI起動でエラーなく設定を開き、モデルタブの入力欄を検出。同じ設定の二重起動では既存ウィンドウへ戻る |
| 実GUI統合スモーク | `pwsh -File .\tests\run_tests.ps1 -GuiIntegration` | 通過。起動・再起動、設定ボタンのUI Automation IDと日本語名、モデルタブ選択、モデル入力欄、入力欄の可視範囲、テーマ切替、プリセット入力ダイアログのキャンセル、数値スピナーを確認 |
| マイク録音と音声認識 | `Microphone PCM capture becomes a bounded WAV without touching disk`、`Push to talk microphone transcription is cancellable and uses the local audio route`、`Microphone capture runspace accepts a cancellable fake port and returns audio only in memory`、`Real Whisper E2E checks synthetic speech content without retaining the transcript` | Fake PCMをRunspaceへ注入し、WAV化、ループバック文字起こしAPI Port、依頼欄への挿入までをメモリ内で確認。Windows合成音声を使う遅い実Whisper経路は既知の「Turn left at the next street」を語句検査し、認識本文を出力・保存しない契約を追加。実マイク録音と実Whisperモデル推論は未実施。WinMM APIはコンパイルし、入力デバイス数5を照会 |
| 回帰一式 | `pwsh -NoProfile -File .\tests\run_tests.ps1` | 2026-12-05の最新再確認は302 passed, 0 failed。補助モデルの起動引数・接続プロファイル契約、設定タブの角丸・Coreワークフロー表示名、プロジェクト知識カタログの相互隔離を含む。実Whisper E2Eは通常テストから分離。Fake AdapterとFake APIのプロセス境界テストは通常レーン内で実モデル生成を行わず、名前正規表現で対象ケースを絞れる |
| GUI統合スモーク | `pwsh -NoProfile -File .\tests\run_tests.ps1 -GuiIntegration` | 2026-12-05に306 passed, 0 failed。同一設定の二重起動時の既存Window再利用、入力欄の可視範囲、テーマ変更、プリセット入力ダイアログのキャンセル、数値スピナーを確認 |
| 非表示WPFコントロール一式 | `pwsh -NoProfile -STA -File .\tests\run_wpf_control_tests.ps1` | 2026-12-05に通過（9.36秒）。Window非表示・外部プロセスなし。左タブのPresenterとTab対象名を検査し、選択タブをRenderTargetBitmapへ描画して四隅の透明画素と中央の不透明画素を確認。Reporterだけに読み上げ／停止項目があること、インストール済みWindows音声からメモリ内WaveStreamへ音声データを合成できることも確認 |
| 会話コンテキストメニューの再登録 | `pwsh -STA -File .\tests\run_wpf_control_tests.ps1`、ユーザー依頼／Reporter／response candidateの複数回登録 | 通過。登録済みAtaraxia操作だけを識別して差し替え、WPF標準のコピー・選択項目を保持する。再登録で同じ操作が重複せず、コンテキスト包含切替、翻訳、候補選択、読み上げの項目が最新状態に追従する |

2026-12-05の通常テストは`pwsh -NoProfile -File .\tests\run_tests.ps1`で302 passed, 0 failed。非表示WPFテストは`pwsh -NoProfile -STA -File .\tests\run_wpf_control_tests.ps1`で通過。Window表示、KoboldCpp、実モデル生成なしで実施した。通常テスト中に隔離Temp領域の古いKoboldCpp展開キャッシュを削除できない警告が一件あったが、対象テストは通過し、作業ツリー外のパスなので削除を試みていない。補助モデル設定の初回ランチャースモークはView Portの操作先登録漏れで失敗し、赤テスト追加後に登録を修正した。`Start-AtaraxiaGui.ps1 -StartupCheckFull`は`controls=12 initialized=true visible=false`を返し、`run_launcher_smoke.ps1`は`Ataraxia.exe`からPowerShellを起動して設定・セッション・必須Controlを構築後、Windowを表示せずKoboldCppも起動せず終了した。2026-12-05の許可時間内に現行コードで`pwsh -NoProfile -File .\tests\run_tests.ps1 -GuiIntegration`を実行し、306 passed, 0 failedを確認した。確認項目は同一設定の二重起動時の既存Window再利用、入力欄の可視範囲、テーマ変更後の色、プリセット名入力ダイアログのキャンセル、モデル数値スピナーである。Reporter読み上げ追加後の現行UIでもこれらは通過した。Core無効化、Reporter継続、非Reporter失敗後回復、明示文書添付の各Fake API別プロセスE2Eも順次再実行し、2件のcompletionと最終回答保存、部分変更の復元、文書出典とSHA-256の受け渡しを確認した。詳細と現行ソースSHA-256は`runtime/local-agent-frontend/current-validation-20261205-4e1d7f668f064fa0a5fb5c5ae6ff14a6.json`に記録した。初回の並列実行と一部の単独再試行でソケット拒否またはHTTP送信失敗が出たが、ループバック通信を許可して順次再実行した各E2Eは成功した。失敗試行の診断ログも各runtime専用ディレクトリに残し、プロジェクト本体は所有マーカーを照合して除去した。

これらはモック・合成データによる機能契約とFake APIを通したCLI実行経路の証拠であり、実際のモデルを使った実行成功率を証明しない。通常の単体・WPFテストはGUIウィンドウと外部プロセスを起動しない。GUI統合スモークは利用者が許可した場合にだけ明示実行し、その結果を通常のヘッドレス確認とは分けて記録する。Fake APIテストはAtaraxia GUIやKoboldCppを起動しない。

1. 左設定タブ、通常コントロール、動的スライダーを含むTab対象の読み上げ名監査を非表示WPFテストへ追加済み。対話可能デスクトップでの実機スクリーンリーダー発話確認は未実施。
2. Adapter登録UIを評価済み。既存のローカル接続プロファイルが追加・編集・検査・削除、プロトコル選択、モデル／Tokenizer／Embedding設定を提供する。任意アセンブリやネットワークAdapterの動的登録は、未検証コードのロードと非ループバック接続を新たな信頼経路にするため、ローカルエージェントの現行安全境界に適合せず対象外とした。新しいローカル互換APIが必要になった場合は、明示的なAdapter実装と契約テストを追加して接続プロファイルから選択可能にする。
3. ユーザーデータを自動削除しない原則を維持し、空き容量不足時のBlob書込拒否（サイズ＋16 MiB予備領域）と利用者向け案内を注入試験済み。失敗ターンのrollback失敗、スナップショット不在、復元成功に対応するローカライズ済み表示変換をApplication側で共通化し、GUIのステータス更新経路と故障注入回帰へ接続済み。実ディスク枯渇・実機の復元故障は合成Fault Adapterの範囲外。
4. 機能ごとの正常系・境界・拒否・依存先失敗をヘッドレスE2E証跡へ集約し、適合判断表を実装状態で更新する。



### 定型依頼の実装

SillyTavernの[Quick Replies](https://docs.sillytavern.app/usage/core-concepts/quick-replies/)と[Prompt Manager](https://docs.sillytavern.app/usage/prompts/prompt-manager/)を調査し、ローカル作業エージェントでも繰り返し使う依頼文の再利用は有効と判断した。Ataraxiaではプロジェクトメタデータの `quick_requests` 配列に `id`、`name`、`request` を保存し、GUIからJSONで編集する。選択時は対応する実行時情報を一度だけ展開し、依頼文を入力欄のキャレット位置へ挿入する。未対応マクロは送信せず、エラーを表示する。利用者は内容を確認・編集した後に送信する。ID重複、制御文字、サイズ超過、不正構造を決定的に拒否する。

この機能のヘッドレス証拠は `Project quick requests validate and persist as reusable user input` とWPF非表示コントロールによる挿入テストである。入力欄内の既存ドラフトを保持したままキャレット位置へ入ることを確認する。
### プロジェクト知識の分離証拠

プロジェクトスコープの分離は`Project knowledge catalogs never cross project boundaries`で確認する。合成プロジェクトA/Bと兄弟位置の疑似グローバルカタログを作り、各セッションが自分のプロジェクトカタログだけを読み、他方のプロジェクトや全体カタログを継承しないことを検査する。全302テスト合格の証拠は`runtime/local-agent-frontend/project-scope-validation-20261205-3444b2f9418d40a1913b80c19592a0f6.json`。

### Data Bank機能の適合判断

SillyTavernの[Data Bank](https://docs.sillytavern.app/usage/core-concepts/data-bank/)は文書を分割し、埋め込みの類似度で関連箇所を検索する仕組みで、Vector Storage拡張が具体例である。複数の埋め込み元には外部サービスが含まれるため、そのままの移植はローカル処理の前提に合わない。Chat Vectorizationは履歴の並び替えによりprompt cacheの再利用率が落ちる場合があることも公式資料が説明している（[Chat Vectorization](https://docs.sillytavern.app/extensions/chat-vectorization/)）。

現行Ataraxiaは、作業対象テキストを設定上限（ファイルごと8 KiB、合計16 KiB）まで各ロールのworkspace contextへ渡し、別にプロジェクト管理の知識メモを明示キーワードで検索する。加えて、読み取り可能範囲を広げるため、作業対象内の許可したテキスト形式をBM25でチャンク検索し、相対パス・行範囲・ソースSHA-256・抜粋SHA-256付きの少数の参照を各ロールへ渡す。ePUBはZIPメンバーをディスクへ展開せず、container.xmlとOPF spineを検証して読み順のXHTMLテキストを抽出し、元アーカイブのSHA-256と章パスを出典に含める。重複・逸脱メンバーパス、外部実体、破損XML、過大な展開サイズは拒否する。PDFはApache-2.0のPdfPig 0.1.16を標準のNuGetグローバルパッケージキャッシュから読み、テキスト層をページごとに抽出してページ範囲と元ファイルSHA-256を示す。スキャンPDFは空の抽出結果として拒否し、OCRしない。必要なアセンブリを別の外部フォルダーに置く場合は`ATARAXIA_PDF_PARSER_DIRECTORY`を明示する。内容は各実行要求で決定的に読み直し、同じ実行内の不変なファイル内容ハッシュと依頼文に対する検索結果だけをメモリ内キャッシュする。ディスク索引は持たない。既定のBM25は通信しない。接続プロファイルでローカル埋め込みモデルIDを指定した場合に限り、選択済みループバックAPIの`/v1/embeddings`で意味検索し、1回あたりのチャンク数・バッチ数・時間を制限する。外部ホストへは接続しない。通常検索、日本語検索、無関係資料、長い1行、出典、読込・サイズ上限、再実行時のキャッシュ再利用と内容変更時の無効化は`Workspace reference retrieval ranks bounded excerpts with verifiable provenance`および`Large workspace documents supply ranked local references without changing workspace snapshots`でヘッドレス検証する。更新・削除の検出は内容ハッシュで判定される。意味検索は注入Fakeベクトルで順位・境界を検証し、実LM Studioモデルでの品質、遅延・メモリ、永続索引の性能は未評価である。

メッセージ単位の選択文書については、`tests/run_explicit_reference_attachment_e2e.ps1`が合成プロジェクトとループバックFake APIを使い、CLI子プロセスが送るResearcher要求本文に選択文書、相対パス・行範囲またはPDFページ、ソースSHA-256、信頼されない参考資料の境界が含まれることを監査する。GUIのリクエストトランザクションは相対パスと選択時SHA-256を対応付けて会話とタスクへ保存する。実行時のファイルSHA-256が選択時と異なれば、completion APIを呼ぶ前に拒否する。再生成も保存済みハッシュを使うため、変更済みファイルを暗黙に差し替えない。後続Reporter要求へResearcher結果が引き継がれ、最終回答が状態へ保存されることも検査する。現在のE2Eでは通常テキスト、合成ePUB、PdfPig 0.1.16で生成した実PDFを添付し、各本文・章／ページ出典・原本ハッシュが実CLI経由でResearcherのFake API要求へ届くことも確認する。実行後に合成プロジェクトだけを所有マーカー・実パス・リンク検査付きで削除し、`runtime/explicit-reference-attachment-e2e/`へ送信要求と成功結果JSONを残す。2026-12-04の成功証拠は`runtime/explicit-reference-attachment-e2e/6b627686ec454074997119aa83705120-evidence.json`と対応する`-requests.json`で、Markdown・ePUB・PDFの各ハッシュ、Researcher入力、Reporterへの引継ぎ、具体的な最終回答の保存を記録する。実モデルによる引用の意味的正確さ、PDF OCR、画像を含むPDFの視覚的理解は証拠の対象外である。

### 定型依頼の実装証拠

`Project quick requests validate and persist as reusable user input`は通過。プロジェクト単位の保存・再読込、依頼本文保持、重複・危険ID・過大入力の拒否を確認した。非表示WPFテストで既存ドラフトをキャレット位置へ残した挿入も確認した。`Prompt macros expand only supported values in a single bounded pass`で固定時刻、識別子の大文字小文字、単一置換、未対応マクロ拒否、下書き依頼の展開を確認する。GUI選択経路は展開エラーをローカライズ表示し、定型依頼は選択だけでは送信しない。

### 会話本文のキーボード選択

ユーザー依頼、ロール本文、最終回答は選択可能な`FlowDocumentScrollViewer`で表示する。`GuiMarkdownModel.ps1`は安全な表示用ブロックへ変換し、HTMLやリンク先を実行しない。パイプ形式の表は列揃えとセル内装飾を保ってWPF `Table`にし、打消し線と読み取り専用チェックリストを表示する。対応範囲内のMermaid flowchart／sequenceDiagram／classDiagramは図形と選択可能な説明へ、LaTeXは分数・平方根・上下付き文字・最大8×8のmatrix/bmatrix/pmatrixをWPF数式と原式の選択可能な代替へ変換する。`run_wpf_control_tests.ps1`は非表示WPFツリーで表示本文、Tab Stop、選択可能性、最終回答のテキスト範囲、表セル、チェックマーカー、図形要素、数式UI要素を検査する。可視GUI統合スモークは未実施。

### 応答時間表示の実装証拠

SillyTavernはMessage Timerで応答ごとの生成時間を表示できる（[公式UIカスタマイズ](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)）。AtaraxiaではGUIが起動したエージェント子プロセスの経過時間を計測し、成功した応答候補の`generation_metadata.elapsed_ms`へ保存する。再生成候補は個別の時間を保持し、会話表示は現在選択中の候補に対応する時間だけをローカライズして示す。保存値は0〜7日相当の整数ミリ秒に制限し、負値や小数を拒否する。開始・終了計測はGUI子プロセス境界なので、内部のLLM呼出し時間やロール別時間とは同一とみなさない。`Response duration is bounded persisted and shown only for the active candidate`、非表示STAのWPFテスト、通常テスト一式で契約・表示を検証する。

### 会話時刻表示の実装証拠

SillyTavernはChat Timestampsを表示設定として提供する（[公式UIカスタマイズ](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)）。Ataraxiaでは既存のUTC時刻を`TimeZoneInfo.Local`へ変換して会話依頼、ロール結果、最終回答の下に示す。明示オフセットのない旧文字列はUTCとして扱い、解析不能・欠落値は空表示にする。時刻表示はViewModelだけで行い、保存データ、履歴順、モデル入力には反映しない。`Conversation timestamps display in the local timezone without changing saved UTC values`は+09:00の注入時刻帯を使い、変換、欠落・不正値、3種類の会話表示を検査する。非表示STAテストはユーザー時刻のTextBlock接続を確認する。GUI統合スモークは許可時間内に別途実施する。


### SillyTavernキャラクターカードの作業プロフィール取り込み

公式キャラクターカードの項目のうち、作業プロフィールに適する人格、シナリオ、system_prompt、post_history_instructions、例示対話を既存プロフィールへ写像する。JSONとPNG内のchara/ccv3メタデータを読み取る。V3は対応フィールド限定であり、提案仕様全体への完全対応を意味しない。PNG画像、挨拶、作者メタデータ、タグ、拡張フィールドは作業指示から除外する。Lorebookは別経路で既存のプロジェクト知識メモ契約へ写像し、activation keywords、secondary keys、selective条件、case-sensitive設定、enabled状態を既存知識メモ契約へ写像して保存前に確認・編集する。無条件entryやactivation keywordなしentryは自動注入対象外として記録する。正規表現キーは.NETの対応部分集合を5ms timeoutで評価し、i/m/s以外のflag・構文が含まれるentryは全体を除外して通知する。通常キーワードにcase_sensitiveを保存し、正規表現合計32件、1 entry 4+4件、pattern256文字で上限を固定する。重複IDは拒否する。JSON 4 MiB、PNG 64 MiBの上限、PNGメタデータCRC、Base64、UTF-8、チャンク境界を検証し、元ファイルを変更しない。インポート内容は既存のプロフィール注入経路に限定され、Coreのワークフロー判断や権限境界を変更しない。

独立LorebookはSillyTavern World Info形式のJSONファイル（`entries`がUIDキーのobject）を読み込み、`key` / `keysecondary`、数値`selectiveLogic`（`0=and_any`、`1=not_all`、`2=not_any`、`3=and_all`）、`disable`、`caseSensitive`、`matchWholeWords`を知識メモの起動語句・二次条件・有効状態へ変換する。数値enumと`matchWholeWords`は[SillyTavern公式実装](https://raw.githubusercontent.com/SillyTavern/SillyTavern/release/public/scripts/world-info.js)で照合し、4モードすべての負例・正例、単語境界の正例・負例をテストする。World Infoの未指定`null`はグローバル既定値（false）へ正規化する。既存のカード埋め込み形式と同じ確認・編集画面を通してから保存し、入力ソース形式をプレビューへ示す。形式違いのentry配列、型違いのフラグ、4 MiB超過は拒否し、entryの意味が変わる不完全変換を防ぐ。
World Infoのentry別`scanDepth`も互換対象とした。カード埋め込みは`extensions.scan_depth`、独立JSONは`scanDepth`を知識メモの`scan_depth`へ変換し、0〜8を保持する。省略時はプロジェクト既定を継承する。Ataraxiaにない再帰起動や作者ノート走査は行わず、深度0は現在の依頼だけに適用する。実行時はentryごとの履歴窓で照合し、その窓を根拠キャッシュキーに含める。

## その他の対話製品調査の詳細

出典は[LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md](LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md)。

### IMP-064 Mstyの回答改訂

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

### IMP-059 Open WebUI複数モデル回答の並列表示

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

### IMP-029 Open WebUI Notesの知識メモ取込み

Open WebUIのNotesは`.txt`／`.md`／`.pdf`へ書き出せ、Markdownはページ見出しを保持し、PDFには画像も含められる。Knowledge Baseは管理者が`.txt`化したファイルを含むZIPで書き出せる。Ataraxiaは単一のMarkdown／text／PDF Notesを、既存のPdfPig抽出Adapterを介してプロジェクト知識メモへ確認・編集後に取り込む。PDF原本は4 MiB、抽出文は16 KiB、ページ数は512までとし、ページ順・番号を本文へ保持する。テキスト層のないPDFは拒否する。ZIP内ではOpen WebUIのエクスポート形式に合わせて`.txt`だけを受け付け、PDF項目は一覧に示して無視する。圧縮ファイル16 MiB、ZIP項目128、テキストメモ64件、各16 KiB、合計256 KiBの上限とUTF-8検査を設け、ZIPは展開せず処理する。取消時は保存せず、重複IDは拒否する。PDF内画像、OCR、非テキスト添付、Notesのページ構造以外のメタデータ、共有・タグ・添付情報は取り込まない。根拠: [Open WebUI Notes](https://docs.openwebui.com/features/notes/) と [Knowledge Bases and Document Chat](https://docs.openwebui.com/features/workspace/knowledge/)。

`pwsh -File .\tests\run_tests.ps1 -NamePattern 'Open WebUI exported notes'` でMarkdown・テキスト・複数ページPDF・Knowledge ZIP、ページ番号、PDF抽出Adapterへのサイズ上限、破損ヘッダー・テキストのないPDF・抽出超過・入力超過の拒否、非対応項目表示、既定起動語、レビュー後保存、取消、重複拒否、プロジェクトメニューとローカライズを確認する。PDF抽出動作は注入Adapterで決定的に検証し、共通のPdfPig抽出処理は別のPDFテキスト抽出テストでも検証する。データは合成ファイルのみ。可視GUI、KoboldCpp、外部モデルは使用しない。

検証証拠: `Open WebUI exported notes`はFake抽出Adapterを使う正常・拒否経路と、PdfPigでメモリ内生成した実PDFの取込み・ページ番号を確認した。`pwsh -File .\tests\run_tests.ps1`は354件合格・失敗0件で、非表示STA操作試験も合格した。単独実行の`pwsh -STA -File .\tests\run_wpf_control_tests.ps1`もウィンドウを表示せず合格した。全テストでKoboldCpp・実外部モデルは起動していない。

### IMP-030 MCP stdio transport

Janは`STDIO`／HTTP／SSEのtransportを設定し、LibreChatはstdio serverへ`command`、`args`、`env`を渡せる。一方Open WebUIのnative MCPはStreamable HTTPに限り、stdioは別proxyへ任せる。ローカルデスクトップではstdioの利用価値がある一方、許可されたMCP serverはローカルコマンドを実行できる。Ataraxiaは利用者がMCP設定で任意コマンド名を登録できる方式を採らず、既存Harnessに登録されたcommand IDと、その引数正規表現を参照する。子プロセスにはPATH、PATHEXT、SYSTEMROOT、WINDIR、一時フォルダー、ユーザーprofile等の固定allowlistだけを渡し、親プロセスにある未指定のtoken・API keyなどを継承しない。MCP C# SDKの資料は、全面継承で親側のcloud credentialを子へ漏らす危険を示し、継承の無効化と限定環境を勧める。[公式SDK transport資料](https://csharp.sdk.modelcontextprotocol.io/v1/concepts/transports/transports.html)

採用: `environment_variable_names`へ最大16個の環境名だけを指定し、値はAtaraxia起動時の環境から取得する。予約済み起動名、未設定名、重複名、1値4 KiBまたは合計16 KiBを超える値はプロセス開始前に拒否する。値を設定ファイル、ログ、監査情報へ書かない。拒否: MCP設定JSONへの直接の`env: {name: value}`保存は秘密値が平文設定へ混ざるため行わず、`.env`等の自動読取は許可していない作業ファイルへの追加アクセスを生むため行わない。選択した名前の値は該当stdio processから読めるため、利用者がそのserverを信頼する場合だけ明示する。ツール呼出しは引き続き毎回確認し、プロセスは操作単位で起動・停止する。

JSONLのbounded reader、request ID、initialize negotiation、notification、tools/list・tools/call、期限超過、JSON不正、process終了を通常テストのFake Process Portで検証する。非同期GUI workerは操作終了・失敗・取消時にdisposeする。実プロセス境界は分離した明示統合試験に限定し、repository内のテスト専用stdio serverだけを起動する。調査元: [Jan MCP Servers](https://docs.jan.ai/desktop/integrations/mcp-servers)、[LibreChat MCP server configuration](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/mcp_servers)、[Open WebUI MCP transports](https://docs.openwebui.com/features/extensibility/mcp/)、[MCP C# SDK stdio環境継承](https://csharp.sdk.modelcontextprotocol.io/v1/concepts/transports/transports.html)。SDK資料は環境変数の全面継承でAWS・GitHub・OpenAI等の秘密が子プロセスへ漏れるリスクを明記し、継承無効とcurated allowlistを推奨する。

検証証拠: MCP契約テストでHarness許可コマンドの再検証、拒否時に起動しないこと、JSONL handshake・通知・request ID・探索・呼出し・不正応答・Fake process取消を確認した。ProcessStartInfoの環境構築テストでは、合成秘密変数を排除することを確認した。`pwsh -File .\tests\run_mcp_stdio_process_integration.ps1`は明示した合成秘密変数だけをテスト子プロセスへ渡し、別の未指定合成秘密変数を除外すること、`initialize`・`tools/list`・`tools/call`と非同期取消後の子プロセス終了を確認した。`pwsh -NoProfile -File .\tests\run_tests.ps1`は389件合格・0件失敗、`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1`は389ケースを10スイートへ分類して合格した。KoboldCpp、GUIウィンドウ、実MCPサーバー、ネットワークは使用していない。

### IMP-031 MCP resources/list・resources/read

Open WebUIの公式MCP資料は、MCP Apps内でサーバーのresourcesを一覧・閲覧できると説明する。一般チャットから使える独立resource browserがあるとは確認できていない。MCP Appsはsandbox iframeでHTML/JavaScriptを実行する仕組みであり、明示的な確認と別の描画環境を持つ。Ataraxiaでは任意のHTML/JavaScript描画を共通WPF templateへ取り込まず、resourceをテキストとして明示的に読む機能を移植する。GUIはサーバーを選択し、リソース一覧を取得し、選択した本文を読み取り専用で表示する。明示挿入時にだけ未検証の外部データとしてcomposerへ渡す。ページング、URI重複拒否、応答URI一致、テキストサイズ上限を持つ。resource template、blob/image resource、任意Webリンクを開く操作は未採用または未実装である。任意のresource URIへ直接アクセスせず、選択済みサーバーのMCP `resources/read`だけを呼び出す。

検証: MCP契約テストでresource一覧のページング、重複URI・空名の拒否、要求URIと応答URIの照合、本文上限、非同期workerの破棄をFake transportで確認した。非表示STA WPFテストで発見・選択・読込・読み取り専用プレビュー・明示挿入をエミュレーションした。`pwsh -NoProfile -File .\tests\run_mcp_resources_loopback_integration.ps1`は本番Streamable HTTP transportから分離TCP listenerへ実際にloopback接続し、`resources/list`と`resources/read`のHTTP・JSON-RPC交換を確認する。いずれもKoboldCppや画面表示を使わない。類似製品の出典: [Open WebUI MCP documentation](https://docs.openwebui.com/features/extensibility/mcp/)。Open WebUIの該当箇所が説明するのはMCP Apps内のresource閲覧であり、一般MCP UIの挙動とは区別する。

### IMP-033 MCP Prompt templates

JanはMCPのtools、resources、promptsを異なる能力として紹介し、MCP server設定資料ではstdio・HTTP・SSEと利用者管理の接続設定を説明する。MCP promptsは名前と引数を使って取得する人間向けmessage templateとして扱う。これらは他製品・プロトコルの事実であり、Ataraxiaでも同じUIや保存方式が必要という意味ではない。出典: [Jan MCP](https://docs.jan.ai/desktop/mcp)、[Jan MCP server設定](https://docs.jan.ai/desktop/integrations/mcp-servers)、[MCP TypeScript SDK prompts](https://ts.sdk.modelcontextprotocol.io/v2/servers/prompts)。

採用した機能は、MCP serverからprompt catalogを取得し、JSON引数schemaを表示・検証し、選択したpromptを取得して確認することである。結果は読み取り専用で表示し、「未検証の外部データ」としてComposerへ挿入する操作を利用者に要求する。出力は`user`または`assistant` roleのtext contentに限定し、`system` role、画像、埋込みresource、過大・不正な応答、未宣言引数を拒否する。取得したtemplateを会話system promptへ昇格させたり、モデル応答から自動実行したりしない。

不採用理由: system roleの自動受入れはモデル指示境界へ外部入力を暗黙に混ぜる。画像やresource埋込みはこの画面で安全にプレビュー・確認する型がなく、テキスト限定契約を越える。server・prompt単位の永続信頼や自動実行は毎回の利用者選択を失わせる。MCP serverのenv/OAuth設定拡張はこの機能に必須でなく、継承環境や資格情報の追加露出を生みうるため今回導入しない。

検証: `run_tests.ps1`のFake transportで`prompts/list`・ページング・`prompts/get`・引数・拒否形を確認し、`run_wpf_control_tests.ps1`で非表示STA上のボタンイベント、必須引数エラー、読取専用表示、明示挿入、終了時cancelを確認する。KoboldCppは起動しない。loopbackまたは実MCP serverとの通信は未確認。

### IMP-034 回答コードブロックのコピー

Open WebUIのCommunity pluginsには、回答からfenced code blockを抽出し、対応言語の拡張子を付けてblockごとにダウンロードする機能がある。これは独立pluginの機能であり、すべてのOpen WebUI導入環境に含まれる標準操作とは限らない。出典: [Open WebUI Community Plugins](https://docs.openwebui.com/features/extensibility/community/)。

Ataraxiaでは回答（作業ロール結果、報告者要約、最終回答）のコンテキストメニューから「コードブロックをコピー」を提供する。3つのbacktickで囲まれた完全なfenceを最大64件、最大1 Mi文字の回答本文から抽出し、合計256 Ki文字以内でクリップボードへ元順序のまま連結する。前後の文章、fence記号、言語タグは含めない。未完了fenceを部分コピーしない。コピーはデータを実行・保存・送信せず、コード識別子や拡張子を推測しない。

不採用理由: 拡張子付きファイルの自動生成は、出力先・同名衝突・既存ファイル上書きの追加判断を必要とする。今回の需要はコードを持ち出す操作で満たせるため、明示的な保存先選択UIを持たない自動ファイル生成は採用しない。安全なコピー上限を超える回答ではメニュー項目を表示せず、本文全体のコピーは既存操作を維持する。

検証: `run_tests.ps1`のFake clipboard契約テストで抽出順序、余分な文章の除外、未完了fenceの拒否、件数・長さ上限を確認する。通常のGUIコントロールテストで質問・回答メニューの名前スコープと共有Adapter経由の操作を維持する。実クリップボード、GUI表示、KoboldCppは使わない。

### IMP-035 MCP resource template

MCPの公式SDKは、固定URIの`resources/list`とは別に、URI変数を持つ`resources/templates/list`を提供する。テンプレート一覧はページング可能で、変数値はクライアントから渡される。MCPサーバー側は変数をファイルパス等へ使う場合に境界検証する必要がある。出典: [MCP TypeScript SDK Resources](https://ts.sdk.modelcontextprotocol.io/v2/servers/resources)、[MCP Python SDK Resources](https://py.sdk.modelcontextprotocol.io/servers/resources/)。

Ataraxiaではテンプレート一覧取得、ページング、重複検出、最大8個の単純な`{name}`変数の解析、個別URI path segmentとしての値展開を実装した。空値、区切り文字、制御文字、過大値、不正・重複変数、URI template演算子は拒否する。展開結果は既存の選択済みMCP serverへの`resources/read`に渡せるURI descriptorとなる。

不採用理由: MCP templateのschemaは`resources/templates/list`で規定されないため、server固有のschemaを推測して入力検証を加えることはしない。変数名から文字列欄を作り、共通のURI境界規則で検査する。RFC 6570の予約文字展開や複数セグメント展開は、利用者が意図しないURI範囲への読取につながるため未対応とする。blob/imageは共通WPF templateで安全に確認できず、HTML/JavaScriptや任意外部URIの起動は表示・実行境界を増やすため対象外。

検証: 単体契約テストでテンプレート解析、Unicode/予約文字のpath segment encoding、区切り文字拒否、不正形式拒否、cursor paginationをFake transportで確認する。非表示STAテストで、テンプレート発見、変数入力、具体URIのレビュー、読取、明示挿入を確認する。serverがmethod not foundで応答した場合は固定resourceの利用を維持する。`pwsh -NoProfile -File .\tests\run_mcp_resources_loopback_integration.ps1`は本番Streamable HTTP transportを通るため明示実行に分離する。

状態: 機能実装済み、loopback transportの安定性は未確認。loopback許可を対象`pwsh`起動時から指定した複数の単独実行で合格と失敗の両方を観測した。失敗時はfixtureが完全な要求本文を受信し応答byteを書き送った記録を残す一方、製品HTTP応答streamの読み取りが接続resetで失敗した。fixtureの個別ポート探査と再bindをなくし、response送信後に相手の正常closeを待つ診断を追加した後も失敗が再発したため、fixtureのポート競合だけでは説明できない。OS error codeやsocket拒否文は取得できておらず、製品transportと実行環境のどちらが根因か未確定である。単独成功を安定性の証拠とせず、loopback接続を含む機能の受入れは保留する。通常の`run_tests.ps1`は389件合格・失敗0件で、loopback統合テストは含まない。KoboldCpp、外部接続、実MCP server、GUI表示は使っていない。

### IMP-036 Composer文章比較

Open WebUI公式のChat Featuresは、Composerの現在文と「Proposed revision」を左右に表示し、差分を比較してから案を入力欄に戻す「Compare Text」を提供する。比較はチャット入力、Skill・Prompt編集、モデルのsystem prompt編集から開けると記載される。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaでは、Composerの現在文と利用者が入力した変更案を行単位で比較し、削除行に`−`、追加行に`+`を付け、2列で表示する。比較後に案を編集したら古い比較結果を破棄し、再比較まで入力欄への適用を無効にする。明示適用後も送信・保存・エージェント実行はしない。差分計算は通信を使わず、各入力65,536文字・512行、表示2,048行に制限する。

不採用理由: Open WebUIのSkill、Prompt、モデル設定にまたがる編集入口はAtaraxiaでは同一の編集状態や保存責任を持たないため、今回はComposerだけに提供する。比較にLLMを使うと入力を送信し、追加計算と意味解釈を発生させるため、機械的な行差分に限定する。自動適用や即時送信は利用者のレビュー段階を飛ばすため行わない。

検証: 差分モデルの通常テストで同一行・追加・削除・入力上限を確認する。非表示STA WPFテストで左右の編集欄、2列差分、削除・追加マーカー、比較後編集時の適用無効化、明示適用を確認する。KoboldCpp・ネットワーク・表示GUIは使わない。

### IMP-037 会話分岐マップ

Open WebUIのChat Overviewは会話の各メッセージをカードにし、再生成や編集による枝を線で結び、カード選択でその枝へ切り替える。拡大縮小、全体表示、縦横配置、現在枝固定、応答のお気に入りも提供すると公式資料に記載される。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaは会話分岐を複製したセッションとして保存し、セッションメタデータの`parent_session_id`で親子関係を示す。既存の分岐ナビゲーションは一覧から切替できるが、複数の子孫・兄弟を一度に見渡す表示はなかった。親子関係のある同一分岐群を階層ツリーで表示し、現在のセッションを識別して別セッションへ明示切替できる「会話マップ」を採用した。ツリーはセッション索引の親子関係だけを使い、本文を再読込しない。

不採用理由: Open WebUIのメッセージカード、線分、ズーム、レイアウト切替、現在枝固定は、メッセージごとに分岐が保持される単一会話グラフ向けのUIである。Ataraxiaでは分岐を独立セッションとしてファイルと作業状態ごと複製するため、同じ表示をそのまま導入すると別セッションの作業状態とメッセージ枝を混同させる。応答のお気に入りはAtaraxiaで既に候補単位に保存・検索できるため、別のマップ内状態として複製しない。現時点ではセッション分岐ツリーを提供し、メッセージ単位の全枝グラフはデータ表現の意味が一致しないため採用しない。

検証: 分岐モデルのテストで親・兄弟・子孫・現在セッションの階層を確認し、無関係なセッションと循環関係を除外する。非表示STA WPFテストで階層ツリー、現在セッションの切替禁止、別枝選択による明示遷移を確認する。KoboldCppと表示GUIは起動しない。

### IMP-038 セッション行のホバープレビュー

Open WebUIのChat Featuresにある「Sidebar Hover Previews」は、sidebarの会話行にカーソルを置くと直近メッセージの小さなプレビューを開き、ヘッダーにturn数を表示すると説明している。タッチ画面ではpointerがないため表示しない。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaのプロジェクト、最近、検索、アーカイブ各セッション行にhover previewを追加する。Tooltipを開いた時だけ注入済みの会話Readerを通してconversation JSONを読み、直近2ターンからクエリ本文と選択中応答候補を最大960文字で表示する。抽出関数は純粋で、呼出し、保存、履歴更新、ログ記録をしない。共通Tooltipの右側配置を使い、表示対象の行と重ならない。読み込み失敗・本文なしはローカライズ済みの簡潔な状態を示す。

不採用理由: プレビューから送信、編集、候補変更、作業状態の復元は行わない。会話行をhoverしただけで履歴を変更する動作は暗黙の副作用になるため追加しない。自動生成要約や追加AI呼出しも、遅延・資源消費・意味的な情報変形を生むため不要とした。Tooltip内容の本文を保持するキャッシュは設けず、次のhoverでは最新の保存内容を読み直す。

検証: 純粋モデルテストで最新ターン、選択中応答候補、不正入力、文字数上限を確認する。非表示STAテストでセッションTooltipを実体化し、注入Reader、右側配置、描画内容、Window非表示を確認する。KoboldCpp、モデル、ネットワークは使わない。

### IMP-039 複数行下書きの拡大編集

Open WebUIのChat Featuresは、入力欄に明示的な2行目ができたときに拡大ボタンを出し、全高エディターを開く「Expand the Message Box」を記載する。単一の長い行が折り返されただけではボタンを表示しない。開いた編集内容は入力欄へ入力中に同期され、閉じても下書きに残る。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaは通常の入力欄の複数行自動拡張を維持したまま、明示的な改行がある場合に拡大編集ボタンを表示する。操作するとプロジェクト共通のダイアログテンプレート内に複数行エディターを開き、編集のたびに現在の入力欄へ反映する。閉じる・Escape・ダイアログ外の閉じる操作は送信や保存をせず、下書きを保持する。改行の有無は純粋な判定関数で決め、文章の意味判定をモデルへ委ねない。

不採用理由: 入力欄の通常表示を常時全画面化する方式は、会話を読みながら短い依頼を入力する通常フローに必要ない。自動送信、別下書きの作成、閉じるときの破棄確認、ドラフトのファイル保存は、参照機能に含まれないか既存の操作より状態を増やすため採用しない。独自のダイアログ外観も共通テンプレート方針に反するため使わない。

検証: 純粋関数テストで空行を含む改行、単一行、折返し相当の長文を判別する。非表示STA WPFテストで複数行入力のコールバック反映、共有ダイアログ、アクセシブルな名前、閉じる操作を確認する。KoboldCpp・外部プロセス・表示GUIは使わない。
### IMP-040 会話のMarkdown書き出し

LibreChat公式資料は、会話1件ずつをMarkdown、text、JSON、CSV、PNG画像へ書き出せると説明し、Markdownを標準の読みやすい記録形式として挙げている。JSONとCSVは全分岐を出力できるが、Markdown・text・画像は現在表示中の枝だけを対象とする。出典: [LibreChat Import and Export Conversations](https://www.librechat.ai/docs/features/import_convos)。

AtaraxiaにはJSON、JSONL、プレーンテキストのクリップボード／ファイル出力がある。Markdown形式を追加し、選択中の応答候補だけを読みやすい会話として出力する。ワークフロー結果は独立した節に残し、非選択候補は含めない。セッション名とロール名を見出し用にエスケープし、本文は利用者が編集・加工できるMarkdownテキストとしてそのまま扱う。ファイル名の`.md`拡張子、同名上書き確認、原子的な書込みは既存の出力境界を共用する。

不採用理由: Markdownは通常の会話記録に必要な構造を表現できるが、画像化は可視GUI・描画環境に依存し、単体ヘッドレス環境での安定した出力証拠がない。CSVはIMP-041で候補単位の明示行スキーマを定義して追加した。外部リンク付き共有はローカル単独利用のデータ境界を越える。どの形式もネットワーク送信や自動共有を行わない。

検証: 合成会話で見出し、利用者依頼、選択中応答だけの出力、非選択候補の除外、ワークフロー結果を確認する。Fake path・write依存とGUID付き一時ディレクトリで`.md`の選択と安全な書込みを確認し、非表示STAテストでローカライズ済みセッションメニューのコピー／保存項目を操作する。KoboldCpp・ネットワーク・表示GUIは使わない。
### IMP-041 会話のCSV書き出し

LibreChatの公式資料は会話をCSVへ書き出せ、1メッセージを1行として扱うと説明する。JSONとCSVは全メッセージ分岐を書き出せる一方、Markdown・テキストは表示中の枝に限るとしている。出典: [LibreChat Import and Export Conversations](https://www.librechat.ai/docs/features/import_convos)。

AtaraxiaのCSVは機械取込みの正本にせず、表計算や集計に使う派生形式とする。固定列にセッションID・タイトル、レコード種別とID、会話entry位置と親ID、role、応答候補ID・選択状態、段階・状態・時刻、本文を記録する。ユーザー依頼、全応答候補、取り込み参照文脈、assistant entry、ロール結果をそれぞれ独立した行にする。応答候補ごとの行は選択中フラグを持ち、JSON／JSONLは既存どおり保存全データのラウンドトリップ用途に使う。CSVのファイル名には`.csv`を用い、既存の上書き確認と原子的な書込みを共用する。

不採用理由・範囲: LibreChatのように別セッションへ保存された全分岐を1回の書き出しで束ねることはしない。Ataraxiaではそれぞれ独立した作業状態・スナップショットとして保存するため、単一セッションCSVへ暗黙に結合すると実行履歴と成果物の由来を誤認させる。1回の書き出しは選択中セッションに限り、そのセッション内の全応答候補は行として含める。CSVは再インポート用正本ではなく、完全な復元が必要な場合はJSON／JSONLを使う。画像化と公開共有リンクは画面描画・ネットワークを要しローカル境界とヘッドレス検証に合わないため採用しない。

安全境界: `=`, `+`, `-`, `@`または先頭制御文字等から始まるセル値には先頭のアポストロフィを付け、表計算ソフトが数式として実行する可能性を抑える。この加工はCSV書き出しだけに適用し、会話原本やJSON／JSONLを変更しない。CSVパーサー自身による引用符・カンマ・複数行セルの処理を使う。

検証: 合成データでUTF-8 `.csv`保存、1行1レコード、候補IDと選択状態、ロール結果・改行本文、引用符、数式安全化を通常テストで確認し、非表示STA WPFでコピー／保存メニューを操作する。LibreChatのbranch形式をそのまま移植したとの主張や実LibreChat互換性はしない。KoboldCpp・ネットワーク・表示GUIは使わない。

### IMP-042 過去会話の参照挿入

Open WebUIの公式Chat Featuresは、Reference Chatsとして別の会話を現在の会話へ添付し、モデルが参照できる機能を案内する。出典: [Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。Ataraxiaには関連会話検索と本文抜粋の引用挿入があるが、会話単位を選んで参照する操作はなかった。

Ataraxiaではプロジェクトまたは最近・アーカイブ一覧の会話メニューから過去会話を選び、保存済み会話のMarkdown投影を出典付きでComposerへ挿入する。投影は利用者の依頼、各ロール結果、選択中応答候補を含み、非選択候補は除く。添付や独立した作業状態は本文へ複製しない。UTF-8で32 KiBを上限とし、超過時は切り詰めず拒否する。挿入後の文章は通常の下書きとして利用者が確認・編集し、明示送信する。挿入自体では保存、通信、エージェント実行を行わない。

不採用・範囲: Open WebUIのような隠れた会話添付は、現在の依頼だけを示すComposer表示と実際のモデル入力を分離し、文脈の由来や長さを確認しにくくする。Ataraxiaでは表示と送信内容が一致するよう、参照本文を編集可能な下書きへ明示展開する。完全な保存状態、非選択候補、添付ファイル、他セッションの作業状態は混ぜない。上限を超える参照を自動要約・切詰めすると意味の欠落を隠すため、その場合は拒否して利用者に対象を選び直してもらう。

検証: 純粋な変換と依存性注入ユースケースのテストで、選択候補のみの本文、出典ID、byte上限、読み込み失敗、過大入力後に挿入が起きないことを確認する。非表示STAの会話メニューイベントで選択したセッションがaction portへ渡ることを検証する。KoboldCpp、ネットワーク、表示GUIは使わない。

### IMP-043 Open WebUI Promptのユーザー変数

Open WebUIの公式Prompt資料は、`{{name}}`形式の単純なtext input、型付き入力、date/timeなどのsystem variableを記載する。Promptをslash commandとして選ぶと、変数に応じたformを表示してから本文を挿入する。出典: [Open WebUI Workspace Prompts](https://docs.openwebui.com/features/workspace/prompts/)。Open WebUI Promptの取込み自体は既にあり、内容を保存した後の実行時変数フォームが不足していた。

Ataraxiaは小文字snake_case変数を最大32個解析し、共通WPFダイアログへ表示する。Open WebUIの`text`、`textarea`、`select`、`number`、`range`、`checkbox`、`date`、`datetime-local`、`time`、`month`、`email`、`tel`、`url`、`color`を受け付ける。`select`は候補付きComboBox、`checkbox`はCheckBox、それ以外は入力欄を使い、数値範囲・選択肢・日付形式・メール／URL等の値を確定時に検証する。各値8192文字、展開後16 KiB以内に制限する。定型依頼が使える既存の`{{project}}`等と`{{CURRENT_DATE}}`／`{{CURRENT_TIME}}`を同時に一回だけ展開する。適用操作でのみ既存の下書きのキャレット位置へ挿入し、取消や不正値では下書きに手を加えない。入力値はテンプレートやセッションに保存しない。

不採用・範囲: `map`は位置情報を扱い外部許可・環境依存を伴うため未対応とする。`CLIPBOARD`は利用者が依頼しないクリップボード内容を読めてしまい、`USER_*`や位置情報も環境依存の個人属性を暗黙に取得するため自動取得しない。date/time等は専用pickerではなくテキスト入力として受け、ISO形式などを確定時に検証する。未知のtyped/system variableは空文字に置換せずエラーとし、誤った依頼を送信しない。

検証: 純粋モデルテストで変数の重複宣言、既存context macroとの併用、Unicode・複数行、型宣言・不正識別子・必須値・選択肢・数値境界を確認する。非表示STAテストで共通ダイアログの型別コントロール、アクセシビリティ名、値の確定、不正値の可視エラー、取消による破棄を確認する。選択後の送信は行わない。KoboldCpp、クリップボード、位置情報、外部通信、表示GUIは使わない。

### IMP-044 Open WebUI入力文補完

Open WebUIの公式Chat Features資料は、入力を一時停止すると軽量Task Modelへ文章を送り、ghost textを表示しTabで受け入れるPrompt Autocompleteを説明する。同資料は小型・低遅延モデルを推奨し、入力停止のたびに要求するためローカルCPU／GPU資源を消費すると注意している。出典: [Open WebUI Autocomplete](https://docs.openwebui.com/features/chat-conversations/chat-features/autocomplete/)、[Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)。

Ataraxiaは入力停止ごとの自動生成を採用せず、利用者が「文章を補完」を明示したときに現在の下書きだけを選択済みloopbackモデルへ送る。最大12000文字の下書きと256 token以下の生成を使い、応答は最大64 KiB、補完本文は最大2048文字とする。生成中に下書きが変わった場合は候補を捨てる。利用者は共有の複数行ダイアログで候補を確認・編集し、確定した場合だけ元の下書き末尾へ追加する。キャンセル、モデル失敗、応答上限超過では下書きを変更しない。会話履歴、添付、プロジェクト文脈、作業ロール、Coreには接続しない。

不採用・範囲: 1文字入力ごとの自動debounceは、生成要求数とローカル推論資源の消費を増やし、実際の要望なしにユーザー入力を繰り返し外部送信する設定も持ち込むため不採用とする。Ataraxiaの既定接続先はloopback HTTPに限定し、非loopbackやHTTPSのリモート接続をこの機能から使わない。モデル出力を黙って入力欄へ書くと内容の取り違えや送信誤りを起こすため、明示レビュー後の確定を必須にする。

検証: Fake生成器でsystem/user message境界、選択中モデルID、生成上限、unfinished応答、非loopback拒否、確定・取消・古い下書きの純粋状態遷移を確認する。非表示STAではアクセシブルなボタンとview portへの操作配送を確認する。loopback listenerで成功要求、1秒timeout後のworker解放、HTTP要求中断後5秒以内のrunspace解放を確認する。アプリ終了経路から停止関数が呼ばれる配線はソーステストで確認し、実ウィンドウ終了イベントの統合試験は未実施。KoboldCpp、リモート通信、会話保存、表示GUIは使わない。

### IMP-045 Open WebUIの未読セッション管理

[Open WebUIの履歴検索資料](https://docs.openwebui.com/features/chat-conversations/chat-features/history-search/)は、会話メニューから未読にし、未読会話を一覧で識別・優先表示し、開くと既読へ戻す動作を説明している。Ataraxiaはこの利用者価値を`session.json`のboolean `unread`として取り入れた。メニューから明示的に未読・既読を切り替え、未読行に印と読み上げ用名称を表示する。未読セッションは固定状態ごとの一覧群内で先に並び、通常の未読セッションは最近一覧の件数上限で切り捨てない。選択して開いたセッションだけを既読へ戻す。未読の切替・既読化は`updated_at`を更新しない。

導入範囲は単独利用者のローカル保存に限定する。新着メッセージを自動で未読化する動作、共有利用者間の既読同期、既読者一覧・開封レシートは採用しない。Ataraxiaには複数利用者の同期境界がなく、会話活動時刻を未読管理のために変える必要もない。手動設定なら「後で確認する」という意図を直接表せ、暗黙の通知判定を加えない。

検証対象は旧メタデータの既定値、不正型の拒否、永続化、固定状態と未読状態の優先順、件数上限、開いたセッションの既読化、活動時刻の不変、一覧表示とメニュー操作である。Fake依存の対象単体テストは合格し、非表示STA操作テストも全項目合格した。標準全体テストは362件合格・1件失敗で、残った失敗は通常テスト実行内でWPFアセンブリがロードされる既存隔離検査であり、本機能のテストは通過した。loopback補完テストはsandbox実行時には接続拒否となり、許可済みloopback接続を有効にした再実行では合格した。KoboldCppは起動していない。

### IMP-046 回答中の自動スクロール設定

[Open WebUIのChat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)は、長い回答を生成中も前の部分を読むためResponse Auto-Scrollを無効化できると説明する。Ataraxiaは同じ表示上の選択肢をgui_auto_scrollとして追加し、既定は既存の動作を保つ`true`とする。無効時は会話の再描画後に末尾へ強制移動せず、既存の「会話の末尾へ移動」操作は常に利用できる。設定は文字サイズ、表示幅、動き低減と独立して保存し、生成要求や会話履歴には含めない。

不採用・範囲: 回答を逐語的にfade-inする演出は、現在の会話表示が完成した項目の再描画を中心としており、逐次トークン表示と同じ体験にならないためこの機能に含めない。自動追従を初期状態で無効にすると既存利用者の表示挙動を変えるため、既定値は有効のままにする。

検証: 設定モデルで既定値、不正型、独立設定の保持、保存失敗をFakeで検証する。設定画面のcheckboxと値反映を非表示STAで操作する。実モデル生成とKoboldCppは使わない。

検証結果: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern '^Conversation auto-scroll'`は2件合格、`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1`は合格した。既存の表示幅・動き低減テスト3件、類似製品調査方針とテスト分類も合格した。可視ウィンドウを起動するGUI統合スモークは、GUIを表示しないという作業条件に従って実施していない。KoboldCppは起動していない。

### IMP-047 添付文書の全文／関連箇所選択の重複評価

Open WebUIは添付時の既定方式として、文書を分割して関連箇所を検索する方式と全文を会話へ含める方式を提示し、添付後に個別ファイルの全文設定を切り替えられると説明する。[Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)を参照。AnythingLLMのChat／Query／Agent modeは文書利用と応答の仕方を分け、文書をchunk単位で処理する説明があるが、同ページはOpen WebUI同様の添付ごとの全文／関連箇所切替を裏付けない。[AnythingLLM Chat Modes](https://docs.anythingllm.com/features/chat-modes)を参照。

現行Ataraxiaでは、利用者が選択した文書添付は`Get-AtaraxiaExplicitWorkspaceAttachments`でファイル全体を読み、文字列化後のサイズ、選択時SHA-256、最大ファイル数、総量、文脈量を検査してから明示添付としてロール文脈へ渡す。一方、未選択のワークスペース文書は`Get-AtaraxiaWorkspaceReferences`が検索し、予算内の関連抜粋だけを返す。どちらも出典位置とhashを保持し、選択添付以外の本文を明示添付として混入しない。

不採用理由: 類似製品の全文／関連箇所モード選択は、Ataraxiaでは既に「利用者が選んだ添付は全文」「検索対象資料は関連箇所」という明示的な操作境界に対応する。同じモード切替を追加すると、既存の添付挙動と二重化し、全文を送る操作が選択・添付表示から判別しにくくなる。現在のファイル上限・文脈上限・hash照合を越えて全文を暗黙に追加する価値はない。今後、添付単位でRAGの関連箇所だけを明示的に送る需要が確認された場合は、選択状態と送信文脈の対応を保てる操作として別途評価する。

検証: `Explicit document attachments are bounded workspace references with provenance`で、選択ファイルの先頭・末尾を含む全文保持、出典、未選択文書の非混入、変更済みファイル・非対応形式・作業域外・予算超過の拒否を確認する。`Workspace reference retrieval ranks bounded excerpts with verifiable provenance`で、未選択文書の関連箇所検索を別経路として確認する。KoboldCppと表示GUIは起動しない。

### IMP-048 セッションのタグ完全一致検索

Open WebUIのFolder Pageは、`tag:<name>`でタグ別に会話を検索し、`tag:none`でタグを持たない会話を絞り込む方法を案内している。[Open WebUI Folders & Projects](https://docs.openwebui.com/features/chat-conversations/chat-features/conversation-organization/)を参照。Ataraxiaにはセッションタグの編集と、セッション名・本文・タグの部分一致検索が既にあるため、同じ検索欄にタグ専用の完全一致構文を追加する。

`tag:<name>`は大文字小文字を区別せずタグ名全体を比較する。`tag:none`はタグ配列が空のセッションだけを返す。タグ指定検索では会話本文・状態ファイルを読み込まず、タイトルや本文との部分一致にも拡張しない。従来の通常検索は従来どおりタグを含む部分一致と会話本文検索を行う。

不採用・範囲: タスクモデルによる自動タグ付けは暗黙のモデル要求と分類判断を追加するため採用しない。タグ色、複数フィルター、状態・優先度・更新日によるボード表示は、現在の単独ローカルプロジェクト一覧に別の管理体系を持ち込むためこの縦切りに含めず、必要性を別途評価する。

検証: `Session search supports exact tag filters including untagged sessions`で大文字小文字を区別しない完全一致、未タグ検索、未一致タグ、本文読込が起きないことをFake readerで確認する。通常セッション検索と検索欄のイベント経路も回帰確認する。KoboldCppと表示GUIは起動しない。

検証結果: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Session search|Session tags|tag filters'`は4件合格、0件失敗。`pwsh -NoProfile -File .\tests\run_test_suite_catalog.ps1`は366ケースを10スイートへ分類した。非表示WPF・可視GUI・KoboldCppは今回の変更で起動していない。

### IMP-049 セッションの状態と優先度

Open WebUIのFolder Pageは、会話にBacklog、To do、In progress、Waiting、Doneなどの状態とUrgent、High、Medium、Lowの優先度を付け、一覧・ボードでグループ化できると説明する。[Open WebUI Folders & Projects](https://docs.openwebui.com/features/chat-conversations/chat-features/conversation-organization/)を参照。Ataraxiaはセッションのローカルな整理情報として、状態`backlog`・`todo`・`in_progress`・`waiting`・`done`と、優先度`urgent`・`high`・`medium`・`low`を`session.json`に保存する。セッション行に日本語化した状態と優先度を表示し、UI Automation名にも含める。右クリックの共有ContextMenuから値を選択または解除する。

選択は固定された列挙値のみを受け付ける。未設定値は空文字列として扱い、旧セッションのフィールド欠落も未設定とする。不正値を持つセッションメタデータは一覧に出さない。値の変更は`updated_at`を変えず、会話本文、モデル要求、作業ロール、Coreのworkflowへ渡さない。

不採用・範囲: Open WebUIのカスタム状態定義、色・絵文字の編集、ボード、ドラッグによる変更、複数条件グループ化は追加しない。これらはプロジェクトの可視領域を作業管理ボードへ拡張し、状態設定以上の画面・設定体系を導入する。現行の一覧では値を表示し、明示メニューで編集するところまでを移植する。自動状態変更は会話内容からの暗黙分類となるため採用しない。

検証: Fake Storeで許可値の保存、未知値の拒否、既存メタデータ保持、活動時刻の不変を確認する。非表示STAでは状態・優先度の選択肢、選択中状態、メニュークリック、画面表示とアクセッシブル名を検証する。KoboldCpp、外部プロセス、表示GUIは起動しない。

検証結果: `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Session status and priority|Session tags|Session search'`は6件合格、0件失敗。`pwsh -STA -NoProfile -File .\tests\run_wpf_control_tests.ps1`は画面を表示せず、WPFの状態・優先度メニュー、選択、クリック経路、通常・最近・アーカイブ行の表示を確認して合格した。旧形式セッションの一覧登録で欠落した`status`・`priority`プロパティを追加せず例外を握りつぶしていた不具合を回帰テストで再現し、欠落値を未設定として追加する修正を行った。分岐関連3件と状態・優先度2件、loopbackを含むprompt autocomplete 1件の計6件は承認付きloopback実行で合格した。通常権限の全体実行は367件合格・1件失敗で、loopback接続がサンドボックスに拒否された。loopbackテストを許可して行った全体実行では367件合格・1件失敗となり、「Default unit suite does not load WPF assemblies」だけが失敗した。同検査は通常権限で単独実行すると合格し、loopbackテストを除くその他の全体ケースも合格している。特権実行時におけるアセンブリ分離検査の差異は未解決として扱う。テストカタログは368ケースを10スイートに分類する。KoboldCppと表示GUIは起動していない。

### IMP-050 生成Artifactの対話的レンダリング

Open WebUIはHTML、SVG、JavaScriptを含む生成Artifactを会話とは別のビューで表示し、版の切替・コピー・ダウンロードを提供する。[Open WebUI Artifacts](https://docs.openwebui.com/features/chat-conversations/chat-features/code-execution/artifacts/)を参照。同資料はHTMLをiframe内で扱い、same-originを有効にするとpreview内スクリプトがアプリのセッションへ到達し得るとして、無効のままにするよう説明している。

不採用理由: Ataraxiaには任意HTML／JavaScriptを隔離して実行する描画基盤がない。WPFのWebBrowserやWebViewへ未検証のモデル出力を渡すと、タスク成果物や利用者データに対する境界を増やす。生成されたSVGも外部参照やスクリプトを含み得るため、形式名だけで安全と判断しない。Ataraxiaは現在の読み取り専用Artifact previewでスナップショット由来の成果物を不活性テキストとして確認でき、会話本文は既存のMarkdown表示で扱える。任意コードのpreviewを追加する価値が、専用sandbox依存・通信制限・保守負担を上回る根拠が得られるまでは採用しない。

代替と検証: 現行の成果物previewが選択中snapshotの本文に拘束され、HTML・Markdown内のリンクやHTML要素を実行しないことを、既存の`Workspace artifact preview`テスト群で確認する。新しい実行previewは追加しないため、KoboldCpp、表示GUI、生成コード実行はいずれも行わない。

### IMP-051 会話からの一時サイドチャット

[Open WebUI Chat Features](https://docs.openwebui.com/features/chat-conversations/chat-features/)は、現在の会話を起点に横の会話を始め、元のチャットへ質問を追加せず別の質問を行える機能を説明する。Ataraxiaでは、選択中セッションの会話ヘッダーに「会話から分岐」アイコンを置き、選択中のローカルモデルで新しい一時チャットを開く。初期文脈には表示対象の完了済みユーザー依頼と選択済み回答だけをコピーする。コピーはメモリ内で行い、ソース会話、状態、セッションファイルに書き込まない。Coreワークフロー、作業ロール、ツール、添付は使わない。会話が空か、有効な選択回答を持つ完了ターンがない場合は開始せず、案内を表示する。

取り込まないデータ: `included_in_context=false`の依頼、未完了・失敗ターン、存在しないか不正な選択IDの応答候補、内部ロール結果、ファイル添付、非選択候補はコピーしない。応答候補配列がある場合は`active_candidate_id`に一致する候補だけを使い、選択が欠落または古い場合に別候補へフォールバックしない。選択済み候補がない場合に限り、互換な旧会話の完了した可視`assistant_report`本文を回答として利用する。入力会話の各要素と一時チャットの既存上限を検査し、直近の完全ターンから上限内へ収める。

採用理由: 一時会話は既に保存・ワークフローから独立しており、Open WebUIの横質問の価値をこの境界へ実装できる。通常の永続分岐セッションは過去時点の作業状態も複製するため、短い補助質問には重い。元会話を編集したり、新規セッションを暗黙作成したりせずに文脈を引き継ぐことを優先した。

不採用・制約: サイドチャットの返答を元会話へ取り込む操作、独立保存、異なるモデルの選択、添付・ワークフロー文脈の複製は含めない。Open WebUIの実装・保存形式・画面配置を再現するのではなく、利用者価値のみを採用する。回答を元会話へ反映したい場合は通常の会話分岐や明示的な参照挿入を使う。

検証: `Temporary side chat copies only selected complete visible turns into volatile context`で選択候補、非表示・未完了ターン、内部結果、添付の除外とソース不変を確認する。`Temporary side chat is a session-scoped local context fork with no saved effects`でGUIルートと永続・Core経路からの分離を確認する。非表示STAテストではボタンの初期状態と、シード文脈が読み取り可能なテキストとして表示モデルに展開されることを検証する。KoboldCppと表示GUIは起動しない。

検証結果: 一時サイドチャット関連4件は合格。非表示STA WPF操作テストとテスト分類カタログ（370ケース、10スイート）も合格した。全370ケースの通常実行は369件合格、1件失敗で、失敗は別機能のloopback listener接続がサンドボックスに拒否されたものだった。許可済みのローカルloopback実行でそのケースを単独再試行し合格した。KoboldCppと表示GUIは起動していない。

### IMP-052 プロジェクト共通エージェントプロファイル

[Jan Projects](https://docs.jan.ai/desktop/projects)はプロジェクトにAssistantを割り当て、[Jan Assistants](https://docs.jan.ai/desktop/assistants)で定義した指示をそのプロジェクトの会話に共有する機能を説明する。Ataraxiaには再利用プロファイルとセッション単位の選択があるが、同じプロジェクトのセッションごとに同じ選択を繰り返す必要があった。この調査から採用する価値はプロジェクト単位の既定値であり、Janのデータ形式や画面構成を移植することではない。

プロジェクトメニューから既存のローカルエージェントプロファイルを割り当てる。割当ては`project.json`の`default_agent_profile_id`と選択時点の`default_agent_profile_snapshot`へ保存し、未上書きセッションのロール指示へ追加する。適用順位はセッション明示設定、プロジェクト既定、利用者既定である。セッションの明示的な空IDはプロジェクト設定を含む全既定を無効化する。`@default`でプロジェクト割当てを解除すると利用者既定へ戻る。過去のターンを復元または分岐した場合は、そのターンが使ったプロジェクト指示をセッションsnapshotとして固定し、後のプロジェクト設定変更で過去文脈が変わらないようにする。

不採用・制約: プロジェクト独自プロファイルの作成・編集UI、複数プロファイルの合成、プロジェクトからプロファイル本文の直接編集、タスクロールの自動生成は追加しない。プロファイル管理と検証済み形式は既存のユーザーライブラリへ集約し、プロジェクトは選択とsnapshotだけを保持する。Coreの役割連鎖や実行順、共通のワークフロー規則は変更しない。

検証: プロジェクト割当て優先順位、セッション上書き・明示無効、プロジェクト設定後の不変snapshot、解除時のメタデータ保持はKoboldCppを使わないfocused testで合格した。全371件の通常suiteは370件合格、1件失敗で、失敗は全体実行時にWPF assembliesが現在のPowerShell processへロード済みだったことを検出した回帰防止チェックである。同テスト単独は合格する。許可されたloopback listener接続は権限付き全体実行で通過した。今回の非表示STA WPFコントロール操作テストは合格し、表示GUI・KoboldCpp・外部プロセスを起動していない。

### IMP-053 LM Studioのセッション別生成プリセット

LM Studioの公式資料は、プリセットがsystem promptと生成パラメータをまとめること、チャットごとにプリセットを関連付けられることを説明する。[プリセット管理](https://lmstudio.ai/docs/app/presets)、[LM Studio 0.3.3のリリースノート](https://lmstudio.ai/blog/lmstudio-v0.3.3)、[プリセットのインポート](https://lmstudio.ai/docs/app/presets/import)を参照。Ataraxiaには生成パラメータの共有プリセットがある一方、あるセッションだけ別の生成値を使う設定がなかったため、セッションメニューに選択機能を追加した。

セッション選択は`session.json`にプリセットID・名前・パラメータ値のsnapshotを保存し、そのセッションのロール要求へ適用する。`@default`は設定画面の共有選択を継承する。プリセットを後から編集・削除しても過去のセッション条件を保つため、snapshotはコピーとして保持し、ターン履歴の復元と分岐にも含める。グローバル設定は変更しない。

インポート採用: LM StudioはpresetをJSONファイルとして共有できると説明するが、公式資料はJSON schemaを規定していない。[公式preset資料](https://lmstudio.ai/docs/app/presets)と[公式ファイル取込み資料](https://lmstudio.ai/docs/app/presets/import)を参照。公開されたLM Studio preset例には`name`と`operation.fields[]`、fieldの`key`／`value`、`checked`／`value`形式が観測される。[LM Studio bug trackerのpreset例](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/1105)はschema保証ではないため、Ataraxiaは観測した`.preset.json`形状と明示したfield keyだけを限定的に受け付ける。`temperature`、`topPSampling`、`topKSampling`、`maxPredictedTokens`、`seed`、および明示したllama penalty fieldを既存値検証へ写像する。`checked=false`は適用せず、重複keyや不正なenable envelopeはファイル全体を拒否する。未対応field名はreviewに示す。IDはidentifierまたはnameから決定的に作り、既存preset名と衝突するときは既存登録と同じ確認処理で連番名へ調整する。

不採用理由・範囲: LM Studioのプリセットにはsystem promptも束ねられるが、Ataraxiaでは共通prompt、プロファイル、ロールpromptに既存の優先順位とsnapshot規則があるため、promptを生成パラメータプリセットへ重複保存しない。load設定、model ID、tools、pluginや拡張値は別の実行契約を要求するため取り込まない。LM Studio公式資料は旧0.2系のlegacy presetを現行アプリが読み取れるとするが、そのschemaを今回の根拠資料から確定できないため未対応とする。Hubへの公開・URL取得・更新同期は、外部ネットワーク送信や公開共有をこのローカル設定機能へ追加しないため採用しない。チャット履歴の複製もこの機能には含めない。

検証: 合成LM Studio JSONでfield写像、checked=true／false、不明fieldの表示、system prompt・tool・load設定の除外、重複field拒否、不正envelope拒否を確認する。共有presetを切り替えず、レビューを経由した後だけ既存catalogへ追加するFake Store契約も確認する。画面表示やLM Studio実行は使わない。

検証: 選択値の不変snapshot化、共有設定の非変更、解除による共有値への復帰、不正ID／不一致snapshotの拒否を単体テストする。ターン復元と分岐で同じsnapshotが残ること、セッションメニューから対象セッションがGUI action portへ渡ることを検査する。KoboldCpp、表示GUI、外部ネットワークは使わない。

検証結果: セッション設定、生成metadata、ターン復元・分岐のfocused testは合格。非表示STAでセッションメニューの表示とaction portへの配送を確認した。権限付き標準suiteは373件中372件合格し、唯一の失敗は同じPowerShellプロセスに先行テストがWPF assembliesを読み込んだ後で「単体suiteはWPFをロードしない」ことを検査する隔離チェックだった。同チェック単独では合格し、隠しSTA操作suiteも合格した。loopback listenerテストは権限付き個別実行で合格した。KoboldCpp、表示GUI、外部通信は使用していない。

### IMP-055 Msty Knowledge Stackの検索調整

[Msty Knowledge Stack Basics](https://docs.msty.app/features/knowledge-stack/basics)は、複数のstackを同時に使い、similarityと取得chunk数を調整する利用方法を説明する。同ページはembedding modelとchunk設定もstack設定に含める。現行Studio 3.xの[stack概要](https://docs.msty.ai/studio/v3/knowledge-stacks/overview)、[source管理](https://docs.msty.ai/studio/v3/knowledge-stacks/sources)、[project共有](https://docs.msty.ai/studio/v3/workspaces)、[移動・複製・archive・package import/export](https://docs.msty.ai/studio/v3/knowledge-stacks/manage-and-migrate)も確認する。Mstyはfile、folder、note、link、conversation等をstackへ組み合わせ、compose後に会話・project・personaで選択できる。Ataraxiaはworkspace内文書のhash付き取得、project knowledge noteの選択的検索と手動importを持つが、独立した複数stackの保存・索引・選択状態は持たない。[GPT4All LocalDocs](https://docs.gpt4all.io/gpt4all_desktop/localdocs.html)は、ローカル文書から埋め込み付きsnippetを検索し、回答元を出典として表示する。[GPT4Allの設定](https://docs.gpt4all.io/gpt4all_desktop/settings.html)にはsnippetサイズと1回の要求で使うsnippet件数の上限がある。

Ataraxiaは既に文書走査のファイル数・容量、chunk文字数、検索結果数、文脈byte数、埋め込み候補数を`configs/agent-harness.json`から調整でき、検索結果には相対パス・行範囲・hashが付く。固定されていたのは埋め込み検索の最小類似度だけだったため、`reference_min_similarity`を追加し、既定値0.15と従来結果を保ったまま有限値0〜1で調整できるようにした。設定値は検索キャッシュ署名に含まれ、変更後に古い抽出・順位結果を流用しない。BM25ではこの設定を使わない。

採用: 類似度しきい値は、ノイズを減らす精度と関連箇所を拾う再現率をデータごとに調整するのに有効で、現在のループバック埋め込み契約へ追加できる。上限付きの既存件数・chunk・byte設定もそのまま使う。

不採用・保留: Jina AIのrerankingは外部サービスを介すとローカル文書本文を端末外へ送るため採用しない。新しいembedding model設定は接続プロファイルにあるため重複させない。複数stack管理と進行中の部分index利用は別の保存・再構築・可視性状態を作り、現行の作業対象範囲・hash検証付き読み取りと重なるため今回は追加しない。YouTube文字起こし取得は利用者が選んだローカル文書を読む経路と異なり、外部取得と別の権利・失敗条件が必要なため採用しない。これらの利用者需要と安全なローカル契約が確認されるまで保留する。

検証: 既定0.15、指定しきい値前後のFake埋め込み、範囲外値の拒否、BM25結果の不変、設定変更によるキャッシュsignature変更をfocused testで確認した。検索・ハーネス・パス境界など6件合格。通常suiteは376件中375件合格で、失敗は別機能のloopback listener接続がsandboxに拒否されたケースであり、許可済みloopback単独実行では合格した。KoboldCpp、表示GUI、外部embeddingサービス、rerankerは起動していない。

### IMP-056 Msty Advanced Searchの会話検索

[Msty Advanced Search](https://docs.msty.app/features/advanced-search)はタイトル検索と会話本文検索を分け、fuzzy title、case-sensitive body、全語一致、OR、部分語`*`、引用句、再索引を案内している。Ataraxiaは会話タイトル・tag・本文・応答候補・role結果を既にローカル検索するが、入力文字列全体の部分一致だけで、複数語条件や句検索ができなかった。

採用: 全語一致を既定とし、独立トークンの`OR`で代替条件、引用符で連続句、語末の`*`でUnicode文字の語頭一致を使えるようにした。検索構文は最大256文字、16語、8グループに制限し、閉じていない引用符、片側のないOR、語末以外のwildcard、不正な引用位置を結果なしとして扱う。構文不正・過大queryでは会話本文を読まず、検索時にLLM・外部通信・保存更新は行わない。従来どおりtitle/tag一致があれば本文を読み込まず、選択候補を含む検索結果の順序とsnippetを維持する。検索欄のtooltipに日本語・英語で演算子を案内する。

採用: Mstyのcase-sensitive body検索は、識別子・大文字小文字に意味がある語句を既定検索と分けて探せるよう、`case:`接頭辞で導入した。このmodeではtitleとtagsを対象外とし、会話本文、応答候補、role結果を大文字小文字そのままで比較する。通常の全語・OR・phrase・wildcard構文と組み合わせられる。

不採用: Mstyのfuzzy titleは曖昧一致によるノイズと、距離閾値の追加設定を要するため移植しない。Mstyのre-indexは保存済み全文索引を前提にするが、Ataraxiaは保存会話をその時点で直接検索し、索引再構築の状態を持たないため不要である。

検証: Fake readerで全語一致、OR、句、prefix wildcard、既存tag filter、従来検索、壊れた引用・OR・wildcard、長さ上限、不正query時に本文readerを呼ばないことを確認する。表示GUIとKoboldCppは使わない。

検証結果: 検索・case-sensitive mode・ローカライズ接続・従来のtag/title検索・PowerShell構文のfocused test 7件が合格した。非表示STA WPF操作suiteも合格した。全379件中378件合格で、失敗1件は別機能のloopback listener接続がsandboxに拒否されたケースであり、許可済みloopback単独実行では合格した。KoboldCppと表示GUIは起動していない。

### IMP-057 Msty個別メッセージ書出しの評価

[Mstyの会話書出し](https://docs.msty.app/features/export-chat)は、会話branch全体のMarkdown書出しに加え、選択した個々のメッセージを個別に書き出すCherry-Pickを案内している。Ataraxiaには会話全体のMarkdown等はあるが、表示中の一件だけを個別ファイルへ保存する操作はなかった。

採用: ユーザー依頼、ワークフローのロール結果、Reporterの最終回答それぞれのコンテキストメニューから、選択した一件だけをMarkdownファイルとして書き出せるようにした。保存先フォルダーとファイル名を明示し、既存ファイルの上書きには確認を求める。出力にはセッションとメッセージの識別情報、見出し、時刻、候補識別子および表示本文を含め、会話を変更しない。LLMやネットワークを使わず、既存の安全な書き出し経路を再利用する。

不採用: 複数メッセージの一括選択、JSON形式の単一メッセージ書き出し、画像化は輸入しない。公式資料は個別書き出し機能の存在を示すが、これらの追加形式や一括操作までは根拠がなく、現行の会話全体書き出しと対象が重なるためである。採否理由のある不採用項目も機能一覧と資料に残し、後から再評価できるようにする。

検証: 注入したwriterを使う高速テストで出力が選択した一件に限られること、キャンセル時にwriterを呼ばないことを確認する。非表示STA WPFテストでユーザー依頼、ロール結果、最終回答のメニュー表示とクリック時の本文・識別情報を確認する。GUIとKoboldCppは起動しない。
### IMP-058 Open WebUIの検索メタデータfilter

[Open WebUIの履歴検索](https://docs.openwebui.com/features/chat-conversations/chat-features/history-search/)は、検索語と`tag:`、`folder:`、`pinned:`、`archived:`などのfilter prefixを組み合わせられると説明する。Ataraxiaにはタグ完全一致・タグなし検索と複数語の会話全文検索があったが、タグ単独以外のメタデータfilter、およびそれらと全文語句の組合せがなかった。

採用: `tag:<name>`、`tag:none`、`project:<name>`、`pinned:true|false`、`archived:true|false`を検索語と併用可能にした。`project:`はOpen WebUIのfolder filterに相当するローカル対応で、空白は`_`に置き換える。フィルター不一致のセッションは会話本文readerを呼ぶ前に除外する。filterのみの検索も可能とし、不正な真偽値や重複filterは無効queryとして本文を読まない。タイトル・タグ一致時の従来最適化、case mode、OR・句・wildcard検索を維持する。

不採用・範囲: フォルダー階層、共有者・共有会話、ノート、チャネル、共有リンク状態はAtaraxiaに対応する保存モデルや所有権がないため追加しない。Open WebUIのfilter suggestion UIも、現在の検索欄では専用候補状態を持たず、ローカル検索の上限内でprefixを案内すれば足りるため導入しない。検索は利用者が明示的に実行し、LLMや外部通信を使わない。

検証: Open WebUIの検索仕様とAtaraxiaの`project_name`・tag・pin・archive状態の対応を照合した。Fake readerを使うfocused suite 7件で、複合filter、本文検索、filter不一致によるreader呼出し抑止、invalid boolean、既存のOR・句・wildcard・case検索、tooltipの日本語・英語表示を確認した。通常suiteは380件中379件合格し、失敗した既存loopback autocomplete接続テストはsandboxのソケット制限によるものだったため、許可済みloopbackの個別実行で合格を確認した。非表示STA WPF操作suiteは合格した。KoboldCppと表示GUIは起動していない。

### IMP-060 ChatGPT公式書き出しZIPからの会話取込み

[OpenAIのデータ書き出し手順](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data)は、ダウンロードZIPに会話を含むデータファイルがあると説明し、[LibreChatの取込案内](https://www.librechat.ai/docs/features/import_convos)はChatGPT ZIP内の`conversations.json`を使う手順を示す。Ataraxia既存のChatGPT importerはJSON単体を受け取る契約だった。利用者がZIPを手作業で展開する段階をなくすため、既存importerのファイル読取境界で公式アーカイブ形式を受け付ける。

採用: `.zip`を読み取り専用で開き、アーカイブ中の一意な`conversations.json`だけをメモリへ読み込む。ZIP全体は256 MiB、展開後JSONは既存上限の16 MiB、アーカイブ項目は4096件を上限とし、JSONは従来どおり会話枝・メッセージ型・識別子を検証する。ZIP全体と会話JSONに別の上限を設け、添付等の他データで会話JSONの既定上限を変えない。ディスクへ展開せず、アーカイブ内の他ファイルは読まない。複数の`conversations.json`、上限超過、破損ZIP、無効UTF-8は拒否する。GUIからはJSON、JSONLと同じ明示的なファイル選択経路で選べる。

範囲と不採用: アカウント書き出しZIP内の添付ファイルやプロフィール、設定を取り込まない。ClaudeアーカイブのZIP構造は公式資料で標準の内部パスを確認できないため、この契約で推測対応しない。既存のJSON形式検証や会話選択・保存経路は共有し、ZIPのために別の会話変換形式を作らない。

検証: テスト所有一時領域に合成ZIPを作成し、ChatGPT形式の会話選択へつながるJSON読取、入力・展開サイズ上限、重複候補ファイル拒否、ディレクトリ拒否、GUI picker filterを確認する。KoboldCppと表示GUIは起動しない。

検証結果: ZIP読取境界、展開後サイズ上限、重複・破損アーカイブ拒否、ファイル選択フィルター接続を確認する対象テスト2件、全ヘッドレステスト381件、非表示STA WPF操作テストが合格した。最初の通常suiteでは既存loopback autocompleteがsandboxに拒否されたが、許可済みloopbackで単独実行すると合格し、同suiteをloopback許可下で再実行した結果は381件合格だった。KoboldCppと表示GUIは起動していない。

### IMP-061 Open WebUIの個人・話題別メモリ

[Open WebUI Memory & Personalization](https://docs.openwebui.com/features/chat-conversations/memory/)は、全会話へ渡す`user`記憶と関連時に渡す`context`記憶を分け、任意のpath分類、手動追加・編集・削除、埋め込みによる関連記憶検索を説明する。また、Native Tool Callingによるモデルの自律的な追加・更新・削除と、会話を定期的にレビューするbackground reviewを説明している。Ataraxiaには再利用Agent profile、プロジェクト知識メモ、会話検索はあるが、ロール・知識検索とは独立した個人記憶カタログがない。

採用: `user`／`context`種別、path分類、安定IDを持つ端末内カタログのデータ契約と決定的な文字検索を追加した。セッションメニューから共有JSON編集ダイアログで管理し、選択した一件だけを出典ラベル付きでComposerへ挿入できる。既存のprofileやproject noteへ自動混入させず、プロジェクト・会話・作業状態と独立した保存先を使う。

不採用・制約: Native Memory Tools、自律的な記憶追加・訂正・削除、background review、意味検索、全会話への暗黙のsystem context注入は採用しない。モデルによる永続記憶の判断を追加すると、Core凍結中のロール契約変更が必要になる。意味検索には埋め込みモデル・索引・再構築状態が必要で、既存の知識メモ検索と重なる。全会話への暗黙注入は利用者が内容を確認しないままタスクやプロジェクトの情報境界を越えうるため、明示挿入だけに制限する。自動的に保存された個人情報を削除する保証や上限超過の静かな切り詰めも持ち込まない。

検証: `PersonalMemories.ps1`のテストで、カタログ形式・ID一意性・種別・path・UTF-8本文上限、type/text検索、更新・削除・保存Port、管理キャンセル時の非保存、選択キャンセル時の非挿入と一件の出典ラベル付き挿入を確認する。Focused testとPowerShell parser testが合格した。非表示STA WPFテストでセッションメニューの管理・挿入項目、ローカライズとイベント配送が合格した。KoboldCpp、モデル、ネットワーク、表示GUIは使わない。

### IMP-062 AnythingLLMの学習用会話書き出し

[AnythingLLM Chat Logs](https://docs.anythingllm.com/features/chat-logs)は、会話ログをCSV、JSON、Alpaca JSON、OpenAI fine-tune形式のJSONLで書き出せると説明する。Ataraxiaには会話・候補・ロール結果を保持するJSONL監査形式があるが、学習データとして直接使えるmessages形式はなかった。

採用: セッションの書き出しメニューへ学習用JSONLを追加し、完了したユーザー依頼ごとに`messages`配列のuser/assistant対を1レコードとして出力する。アシスタント側は選択中の応答候補のみを使う。未回答依頼、欠落・空の選択候補、非ユーザー会話項目はスキップする。内部ロール結果、未選択候補、履歴状態、添付の隠れたデータを含めない。既存の監査用JSONLとはメニュー表示名と形式識別子を分け、ファイル拡張子は`.jsonl`とする。

不採用: AnythingLLMの管理者向け複数ユーザー・ワークスペース横断ログ表と権限モデルはAtaraxiaに該当するマルチユーザー基盤がないため移植しない。Alpaca形式は単一instruction/response形式で、複数ターン会話としての利用情報を落とすため追加しない。OpenAI専用の学習サービス連携や自動送信は、ローカル会話データを外部へ送らず、学習用途を利用者が選ぶ境界を維持するため追加しない。

検証: 合成会話でJSONL各行がmessages配列として解析でき、選択中回答だけを含み、別候補・内部ロール結果を含めず、未完了ターンを出力しないことを確認する。形式ID、保存拡張子、ローカライズ、WPFメニュー操作経路も確認する。KoboldCpp、ネットワーク、表示GUIは起動しない。

### IMP-063 Composerからの保存済みPrompt呼出し

[LibreChat Composer](https://www.librechat.ai/docs/features/composer)と[Open WebUI Prompts](https://docs.openwebui.com/features/workspace/prompts/)は`/`から保存済みPromptを選んで挿入する導線を提供する。AtaraxiaはQuick Requestの保存、変数入力、挿入を既に備えるが、Composerから開くキーボード導線がなかった。

採用: Quick Requestが存在しComposerが空のときの未修飾`/`を専用操作として捕捉し、既存Quick Request一覧を開く。選択時は既存の変数フォームと挿入経路を使い、送信・保存・実行は行わない。既存文章の途中や、Quick Requestがない場合は文字入力へ干渉しない。新しいPrompt保存形式や第2のカタログは作らない。

不採用・範囲: AnythingLLMのアプリ内slash commandは、文書にある`/reset`など状態操作やAgentモード切替を含む。Ataraxiaへそのまま輸入すると下書き編集と破壊的な会話状態操作が同じ構文になり、タスク状態も変わりうるため採用しない。ここでは既存Quick Requestの表示・挿入だけを扱い、画像生成等の製品固有command、即時送信、`@agent`自動起動は追加しない。

検証: 純粋なキー判定でスラッシュキー以外、修飾キー付き、下書きあり、候補なしを確認し、fake WPF eventでイベント配送と文字挿入抑止を検証する。STAの非表示WPFコントロール試験でQuick Request dropdownの状態値と型境界を確認する。通常suite、KoboldCpp、表示GUI、ネットワークを使わない。

検証結果: キー境界・fake WPF event・既存のローカライズ回帰を含むfocused test 3件が合格した。全ヘッドレスsuiteは384件合格、0件失敗し、非表示STA WPF操作試験も合格した。KoboldCpp、表示GUI、ネットワークは起動していない。

