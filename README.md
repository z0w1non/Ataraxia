> **⚠️ 開発中です。現時点では実用に耐える品質・安定性に達していません。日常業務や重要なデータを扱う用途での使用は推奨しません。**

![Ataraxiaのキーヴィジュアル](assets/branding/ataraxia-greek-key-visual.png)

[資料案内](docs/README.md) | [旧WPF版の案内](docs/LEGACY_WPF_GUIDE.md)

# Ataraxia

セッションメニューからSillyTavernのV1/V2/V3キャラクターカードをJSONまたはPNGで作業プロフィールへ取り込めます。対応する人格・シナリオ・プロンプト・例示対話は保存前に確認・編集でき、挨拶、作者メタデータ、PNG画像などは作業指示に混入しません。ChatGPT公式データ書き出しZIPはディスクへ展開せず、含まれる`conversations.json`から会話を選んで取り込めます。Open WebUI Skill JSONは`SKILL.md`の指示だけを作業プロファイルへ取り込み、補助ファイルや権限・ツールは移しません。Lorebookはカード埋め込み形式と独立World Info JSONの両方をプロジェクトメニューから知識メモとして取り込み、内容を確認・編集してから保存できます。Open WebUIのPrompt JSONはプロジェクト用クイックリクエストとして、Workspace Model JSONとLM Studioの`.preset.json`は互換性のある生成パラメーターのローカルpresetとして、確認・編集後に取り込めます。system prompt、接続先、model load設定、toolsは移しません。

既存のエージェントプロファイルをプロジェクトメニューから割り当てると、未上書きのセッションへ共通の作業指示として適用されます。セッションごとの指定はプロジェクト設定より優先され、プロジェクトやセッションで選択した指示内容は履歴復元用snapshotに保持されます。

セッションメニューから端末内の個人メモリを管理し、必要な一件だけを出典付きでComposerへ挿入できます。自動的に会話やタスクへ追加されることはありません。会話はAtaraxiaの監査・再取込向けJSONLに加え、選択中の応答だけを含むユーザー／アシスタント対の学習用JSONLとしても書き出せます。

Reporterはタスクの`constraints`を受け取り、最終回答に明示された言語、範囲、形式、受け入れ条件を反映します。最終回答のMarkdownでインラインコードとコードフェンスが閉じていることを決定的に検証し、不完全な記法は再生成を要求します。

プロジェクトごとのQuick Requestは`/`キーから選択して入力欄へ挿入できます。変数入力後も送信は行わず、内容を確認してから利用者が送信します。

プロジェクト／セッションのコンテキストメニューから共通プロンプトとロール別プロンプト部品の名前付き履歴を管理できます。「+版名」で現在の内容を保存し、既存の版名を選んで確認すると復元します。履歴は対象スコープ内に保存され、復元時にタスク本文など他のメタデータを変更しません。

ワークフローの実行中に追加した依頼は、セッションに束縛したQueueへ順番に登録できます。前の依頼が成功した後に別ターンとして送信し、実行中の連続入力、添付、編集、取消を扱います。Queueはメモリ内だけに保持し、アプリ終了時には未送信依頼を破棄する確認を表示します。

完了済みの最新依頼は会話メニューから複数のローカル接続プロファイルへ同じ依頼を送り、回答候補を比較できます。利用者が2〜4件のモデルを選び、成功した回答だけを応答候補として保存します。候補には各プロファイルのモデル識別子と経過時間を記録し、保存済みの複数候補は2列で並べて確認できます。選択した回答だけを既存のスナップショットから後続会話へ戻します。比較はCoreや作業ロールを再実行せず、選択中回答と依頼文を明示的に選んだループバック接続先へ送ります。

最新の完了済み依頼では、選択中の回答へ改訂指示を与えてローカルモデルから新しい回答候補を作れます。改訂指示の入力後に生成し、内容を確認・編集して確定するまで会話データを変更しません。確定時も元候補を保持し、追加候補として保存して切り替えられます。Coreや作業ロールは再実行しません。

応答候補の会話メニューから「役に立った／改善が必要」を手動で記録し、後から解除できます。評価は選んだ回答候補と共にローカルの会話データへ保存し、別候補への評価と混ざりません。外部サービスへの送信やモデル学習には使いません。

応答候補を会話メニューからお気に入りへ追加・解除できます。状態は選択した候補に結び付き、ローカルの会話データだけに保存されます。

会話のMarkdown表示はChromium DOMとSVG/MathMLで描画し選択・コピー可能で、見出しやコードに加えて表、打消し線、読み取り専用チェックリスト、制限したMermaidフローチャート、シーケンス図、クラス図、LaTeXとAsciiMath数式（矩形行列を含む）を表示します。対応外の図表・数式構文はコードとして残します。HTML、スクリプト、リンク先は実行しません。 回答のコンテキストメニューから完全なコードブロックだけをまとめてコピーできます。前後の文章やfenceは含めず、コードの実行は行いません。会話に表示されたユーザー依頼、ロール結果、最終回答は、個別にMarkdownファイルへ書き出せます。

ユーザークエリに明示的な改行がある場合は入力欄を拡大して編集できます。編集は入力欄へ同期され、閉じても送信前の下書きとして残ります。

Composerの「文章を補完」は明示操作時だけ選択中のローカルモデルへ現在の下書きを送り、返った続きの文章を確認・編集する欄に表示します。確定した候補だけを元の下書き末尾へ追加します。入力中の自動生成、会話履歴の送信、直接送信はしません。

セッションメニューから分類タグを編集できます。プロジェクトドロワーの検索はタグも対象にし、タグまたはタイトルが一致したセッションでは会話本文を読み込まずに結果を返します。

Electronのプロジェクト一覧では各セッション行から固定・未読・アーカイブを切り替えられます。固定と未読は行の状態表示とアクセシブル名に反映し、開いた未読セッションは既読へ戻ります。アーカイブ済みセッションはプロジェクトごとの専用一覧に移動し、そこから復元できます。これらの状態変更は`updated_at`を変更しません。「最近のセッション」全体一覧は固定・未読の優先順位、最終依頼時刻、未固定既読件数の上限を反映します。

プロジェクトドロワーの検索欄は入力欄内に案内を表示し、同じ案内のラベルを重ねません。添付操作は単一のアイコンボタンで、添付がないときは追加、添付中は選択中のファイルを外す操作へ切り替わります。ドロワーには周囲の余白と丸角を設けています。

設定画面の検索欄は検索アイコン付きの単一行で、日本語・英語の設定語から該当グループへ移動します。モデルパラメータは設定領域の横幅に合わせて一列または二列に並び、スライダーの長さを抑えます。

`configs/config.json` の `interface_language` は `Japanese` または `English` を指定します。Electronは対応するlocale辞書をSession内のロール表示名、初期HTML、Rendererの固定文言、MCP・OpenAPI設定の状態表示へ適用します。辞書未収載の文言と補間を含む一部の動的Renderer文言は移行中です。

設定画面で新しい回答への自動スクロールを停止できます。停止中も「会話の末尾へ移動」ボタンから最新位置へ移れます。

GUIのメニューやポップアップはAtaraxia共通の描画テンプレートを使います。ツールチップは対象の横に間隔を空けて即時表示し、対象領域に重ねません。

セッションメニューからローカル埋め込みモデルを使って会話内の関連する依頼・最終回答を検索できます。ユーザー依頼またはReporter回答のコンテキストメニューから本文を指定言語へローカル翻訳できます。Reporterの最終回答は端末で利用可能な音声で手動読み上げでき、いつでも停止できます。これらは会話本文やエージェント入力を変更せず、読み上げ音声は保存しません。音声合成の可否は実行OS・Chromium環境に依存します。意味検索には接続プロファイルの埋め込みモデル設定が必要です。

会話のユーザー依頼、ロール結果、最終回答では、本文の選択範囲をコンテキストメニューから引用として入力欄へ挿入できます。複数行はMarkdown引用に整形され、既存の下書きとカーソル位置を保ちます。1500文字を超える範囲は選択できず、引用の自動送信や会話履歴への自動保存はしません。セッションメニューから過去会話全体を出典付きの参照テキストとしてComposerへ挿入できます。選択中の応答候補とワークフロー結果を含み、32 KiBを超える内容は切り詰めず拒否します。挿入後に内容を確認・編集してから送信できます。

インポート会話を除くユーザー依頼は、会話項目の右クリックまたはキーボードコンテキストメニューから編集し、モーダルで確認して保存できます。対象の依頼本文だけを更新し、既存の回答履歴は変更・再生成しません。

最新の完了済み依頼は、会話項目のコンテキストメニューから再生成できます。依頼IDと添付・文書ハッシュを保ち、新しい回答候補を追加します。再生成の開始前に直前の回答snapshotを検証し、失敗または未完了時は会話と作業状態を直前の回答へ戻します。

最新の完了済み依頼では、会話メニューから選択中のローカルモデルに追跡質問候補を生成させられます。候補を選ぶとComposerへ挿入され、送信前に編集できます。生成は明示操作時だけ行い、候補を選ばない限り保存や送信はしません。

最新の完了済み依頼では、選択中の回答候補に対応するスナップショットから追加・変更ファイルを読み取り専用でプレビューできます。HTML、SVG、スクリプトを含むテキストはソース文字列として表示し、実行しません。サイズ、形式、UTF-8、内容ハッシュを検証し、対応外の内容は開きません。

会話本文、各ロール結果、Reporter最終回答のコンテキストメニューから「本文のトークン数を計測」を選べます。選択中のローカルTokenizerを非同期で使い、対象メッセージを過去の会話履歴から分離して計測します。Tokenizer形式によってroleやテンプレート分が含まれる場合があり、全会話プロンプトの合計ではありません。計測要求はモデル生成や会話保存へ使いません。

プロジェクトの知識メモカタログでは`scan_depth`（1〜8、既定1）を指定し、現在の依頼と直近の可視ユーザー依頼からキーワードを検索できます。各メモは任意の`scan_depth`（0〜8）で上書きでき、省略時はカタログ設定を継承します。二次キーワードにAND/NOT条件を付け、必要なキーワードには単語境界一致を指定して誤採用を抑えられます。除外済み依頼とassistant応答は対象外です。再帰検索は`recursive_scan_enabled`で明示的に有効化し、最大4段に制限できます。Open WebUI Notesの`.md`／`.txt`とテキスト層を持つ`.pdf`、Knowledge Baseの`.txt`を含む`.zip`を書き出しから取り込み、ファイル名を既定の起動語として確認・編集後に保存できます。PDFは既存PdfPig Adapterで最大4 MiBから16 KiBまでテキストを抽出し、ページ見出しを保持します。スキャンPDFのOCRとPDF画像の取込みは行いません。Knowledge Base ZIPの`.pdf`項目は引き続き対象外です。

GUIから実行完了後に工程・ロール別の入力、実際のCompletion要求と生成条件、Tokenizer要求とその実測トークン数を読取専用で検査できます。検証拒否は段階と再試行番号だけを記録し、拒否feedback本文を捕捉しません。4 MiBの捕捉上限で欠落したイベント数も表示します。検査内容はセッションへ保存せず、実行中だけ一時出力ファイルで受け渡します。

画像・音声を添付する場合は、選択中のローカル接続プロファイルに対応能力を`image,audio`形式で明示してください。未宣言の種類はモデル要求を送る前に拒否されます。

会話入力欄の「workspace音声を文字起こし」から現在のSession workspace内のWAV、MP3、FLACを選び、ローカルKoboldCppのWhisper対応モデルで文字起こしできます。マイク録音はChromiumのaudio-only許可を使い、最大60秒の16 kHz mono WAVをメモリ内で作成します。どちらも結果を編集・破棄でき、明示操作で依頼欄の選択位置へ挿入します。自動送信やブラウザー音声認識は行いません。音声ファイルは最大10 MiBで、KoboldCppの`/v1/audio/transcriptions`へloopback送信します。

「workspace画像をcaption」から現在のSession workspace内のPNG、JPEG、WebPを選択できます。画像入力対応を宣言した選択中のOpenAI互換loopbackモデルで説明し、生成文は編集・破棄後に明示操作で依頼欄へ挿入します。自動送信はしません。別のcaptioningモデルや接続先は追加せず、通常の画像入力と同じローカルモデルを使います。


Reporterによる完了済み回答には「回答の続きを生成」を使えます。これは前段の作業ロールやコマンドを再実行せず、記録済みの結果からReporterだけを再実行します。選択中の会話履歴を一度だけ渡し、今回の継続依頼はモデルへ送る最後のメッセージにします。実行に失敗した場合は作業状態を送信前へ戻し、依頼文を残して再送できるようにします。最新依頼の再生成、応答候補の切替、会話メッセージの次回文脈への包含切替、分岐、SillyTavern会話のインポート・エクスポートと、ChatGPT `conversations.json`のアクティブ枝およびClaude `conversations.json`のテキスト履歴、ChatbotUI v1のテキスト履歴とLibreChat会話JSONの末尾枝とOpen WebUI JSONのアクティブ枝と対応するタグ・固定・アーカイブ状態を選択して取り込む機能も利用できます。長い履歴は最新40項目から表示し、操作で20項目ずつ遡って追加できます。これは表示だけのページングで、保存・検索・モデル入力の履歴を変えません。会話データは整数の`schema_version=1`を使い、版のない旧データは読み込み時に内容を保持して読み取り専用で移行します。未知の版、不正な`entries`形式、候補参照の不整合、必須entry値の型不正、重複または不正なentry ID、前方または存在しないentryへの親参照は読み込みを拒否します。新しい依頼は直前entryの安定UUIDを親として保持し、分岐には配列位置と分岐元entry UUIDを記録します。JSONLエクスポートと再インポートもentryの親参照を維持します。各応答候補には、利用したローカルプロトコル、APIモデルIDまたはモデルファイル名、接続プロファイル、生成プリセット、生成パラメーターと思考モードを結び付けて保存し、JSONLの書き出し・再取込でも引き継ぎます。認証情報や任意の設定項目は記録しません。entryのkindは拡張可能で、未知の追加プロパティも保持します。

セッションメニューから会話をMarkdown、CSV、JSON、JSONL、またはテキストとしてクリップボードへコピーするか、同じ形式のファイルへ保存できます。Markdownとテキストには選択中の応答候補とワークフロー結果を含め、JSON／JSONLには保存済みの候補データを含めます。

Coreは明確な依頼に加え、期限内の段取り、具体的な変更の波及整理、案内文の解釈齟齬、端末に残ったアカウント状態などを機械的に分類し、必要な作業ロールを入力制約として渡します。規則に一致しない依頼はCoreが選びます。機械分類は決定的な補助であり、意味の正しさを保証しません。評価状況と未検証範囲は[Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md)に記録しています。

KoboldCppの接続表示は定期確認で切り替えず、GUI起動・接続切替・取得処理完了・エージェント処理完了時の最新確認結果を保持します。接続確認の診断にはAPIごとの経路、応答時間、HTTP状態、失敗理由を記録し、応答本文は記録しません。

モデル応答の診断には完了理由とAPIが提供するトークン数を記録し、検証拒否は固定カテゴリで集計します。ユーザー入力、応答本文、検証エラー自由文は診断へ記録しません。実モデルの複合ワークフロー検証では、構造検証を通過したロール出力が最終回答として適切かも別に確認し、失敗例を信頼性検証計画へ記録します。

選択中の会話から、直近の可視完了ターンを初期文脈に使う保存されないサイドチャットを開始できます。元の会話とエージェントのワークフローは変更されません。

SillyTavernの機能をローカル作業エージェント向けに適合させる調査・実装計画は[対話フロントエンド計画](docs/LOCAL_AGENT_FRONTEND_RESEARCH.md)を参照してください。プロジェクト名またはセッションメニューからSillyTavern Prompt Manager presetを読み込み、互換なcustom system promptだけを既存部品と統合して確認・編集後に保存できます。予約プロンプト、marker、他role、未対応macroは取り込みません。対応する{{project}}、{{session}}、{{request}}、{{date}}、{{time}}は展開用に保持します。プロジェクトとセッションの共通プロンプトに加え、実行ロールを指定した再利用プロンプト部品をプロジェクト名またはセッション行のメニューから編集できます。セッションメニューから作業プロフィールを選択でき、ローカル利用者データ内のJSONカタログを編集できます。プロジェクトメニューから知識メモを編集でき、明示キーワードで検索した一致理由と出典付き本文を対象ロールへ参考コンテキストとして渡します。選択した知識根拠はターンスナップショットと分岐に保持されます。プロフィール指示はセッションへ本文スナップショットとして保存し、各作業ロールの共通指示後に適用します。順序・対象・サイズは保存時とモデル呼出し前に検証し、分岐とチェックポイントにも保存します。セッションメニューから会話を含む作業状態の名前付きチェックポイントを保存・復元できます。不要なチェックポイントは対象と取り消し不可を確認して削除でき、他の保存点が参照するblobは保持されます。 セッションメニューから総容量と参照中・未参照の内訳も確認できます。会話メニューから最新依頼の再生成、完了済み応答候補の切替、過去依頼時点の作業状態を複製する分岐セッション作成を利用できます。会話entryは安定UUIDを持ち、編集・分岐・JSONL再取込で維持します。プロジェクトドロワーのセッションメニューからJSON・JSONL・テキスト形式の会話をコピー、または指定フォルダーへ保存できます。再生成前と完了後のスナップショットはファイル内容をSHA-256で共有保存し、復元・分岐時に整合性を検証します。 新規Blobの保存前に空き容量を確認し、Blobサイズと16 MiB予備領域が足りない場合は書込を拒否し、GUIにローカライズ済みの案内と診断ログ位置を示します。保持期限や総容量に応じた自動削除は行いません。プロジェクト内セッション一覧は分岐の親子関係をインデントで示し、各Sessionの状態と優先度を行内の選択欄から変更できます。状態・優先度の変更では活動日時を更新しません。ドロワーの検索欄ではセッション名、依頼、応答候補、ロール結果をローカル検索できます。JSON/JSONLのSillyTavernおよびAtaraxia会話を選択中プロジェクトへ取り込み、履歴を次のエージェント要求の文脈として引き継げます。インポートした応答候補も会話本文を切り替えられます。Blobの保持・容量管理とその他の計画機能は未実装です。

同一依頼を再試行する際、作り直した`base`スナップショットと同じ依頼位置にある旧`base`だけを検証後に整理し、最新の復帰点を残します。完了回答候補や名前付きチェックポイントを含む一般的な保持期限・容量上限ポリシーは未実装です。

セッションメニューからローカルモデルで会話要約を明示生成し、表示された結果を確認・編集して保存できます。要約の履歴から直前の版へ一段階戻せます。メモは`summary.json`に保存され、エージェントの入力やCoreワークフローへ自動追加されません。自動更新は行いません。

Security Reviewerが参加した回答では、Reporterのリスク水準の言語、Reviewer記録への帰属、尤度表現の根拠を検証します。回答言語はタスク内の明示指定を設定より優先します。再試行後も適合しない場合は、確認済みの実行記録から範囲を限定した回答を組み立てます。 Verifierも先行ロールの記録を事実確認と区別し、明示成果物をローカル構造だけ検査した場合は、その要約を確認済み範囲へ限定します。

Reviewerの所見を受けたImproverが修正案を返す場合、Improverの要約を決定的に「未適用」と整形し、適用済みと誤報しないようにします。Executorの構造化応答は、作業対象へ適用する前に同じ差分・ハッシュ・パス検査で副作用なしに検証します。 明示パス1件を新規作成する依頼では、見出し別の`artifact_sections`本文も受け付け、同じ作業対象のcreate差分へ変換してから適用します。不正な差分はこの検証段階で拒否してExecutorの応答再試行へ戻し、規定回数を超えた場合も拒否後にファイルを変更しません。タスクがテスト未実行の開示を求めている場合、ReporterはExecutorのコマンド実行記録を確認し、未実行を明記します。Verifierによるソース検査だけでテストや実行時動作を成功扱いしません。

既存ファイルを全面置換する差分は、現在のファイルSHA-256を基準にした単一の `replace` 操作で表現できます。部分編集では従来どおり `retain` / `delete` / `insert` を使い、元ファイルの全行を一度ずつ消費します。どちらも適用前に検証し、拒否時はファイルへ書き込みません。

## 必要な環境

- 製品のElectron GUIとstandalone CLI: ソースcheckoutにはNode.js 22以降とnpmが必要です。継続CIではNode.js 22.x/24.xをWindows/macOS/Linuxで反復します。依存関係を `npm ci` で準備した開発checkoutから `npm start` でGUIを起動します。Windowsではinstall後にElectron runtimeのAppContainer読取権を設定し、Windows smokeは所有する一時領域にも実行時ACLを付けてChromium sandboxを有効にしたまま起動します
- 旧PowerShell移行suite: Windows上でPowerShell 7 (`pwsh`) を使います。これは移行前の契約を参照するテスト用で、製品GUIや配布物の起動には使いません
- ローカルのGGUFモデルを使うKoboldCpp

Node.js/Electron経路のモデル設定には、配置済みGGUF・音声認識・Embeddingモデル一覧の手動更新と選択、KoboldCpp公式最新版の取得・検証・配置があります。GUI起動時にKoboldCpp実行ファイルがなければ公式最新版を検証して配置し、設定済みモデルで起動します。既に導入済みの場合もGUI起動時に起動します。モデル自体は自動取得しません。起動はモデルのロード完了をローカルAPIで確認し、失敗・終了状態を `%LOCALAPPDATA%/Ataraxia/logs` 相当のアプリログへ記録します。Executorのworkspace差分とcommand allowlist検査はRole生成の再試行境界に含め、拒否理由を修正要求へ返してから、承認された候補だけをcommit直前に再検証します。実KoboldCppを使う起動検証、Windows以外の実行、配布物の動作は未確認です。Windows上の合成Process Tree smokeでは、timeout時に許可コマンドの親子プロセスをともに終了することを確認します。PowerShell/WPF経路を含む残機能・検証状況・撤去条件は[移行台帳](docs/NODEJS_MIGRATION_TRACEABILITY.md)と[再設計計画](docs/ARCHITECTURE_REDESIGN.md)に記録しています。

ユーザーデータ、起動失敗ログ、Workflowログ、診断bundleの保存先とProcess Runner／Process Treeの作業directory・終了tool pathは共有Node Path Adapterで解決し、Windows/macOS/Linuxごとのpath規則を同じAdapterから使います。

## 初期設定

Electron版の既定設定はWindowsでは`%LOCALAPPDATA%\Ataraxia\config.json`、他OSではElectron user data配下の`config.json`です。`configs/config.defaults.json`を設定初期値の正本として使います。設定画面から`config.json`の全項目を意味別に編集でき、「アプリケーション」タブの「全設定を初期化」でCoreワークフローを含む全項目を初期値へ戻せます。操作後はアプリを再起動します。`gui`には表示設定、`integrations`にはWeb検索・MCP・OpenAPI接続設定、`koboldcpp`にはKoboldCppの接続・モデル・起動引数・生成パラメータをまとめます。旧形式のGUI・連携キーは起動時に新しい階層へ移されます。旧版の`koboldcpp_settings_path`と`koboldcpp-settings.json`がある場合、起動時に値を一度だけ統合し、既定のユーザーデータ領域にある旧ファイルを移行後に削除します。別設定を使う場合は`Ataraxia.exe --config <path>`、開発起動では`npm start -- --config <path>`を指定します。同じ設定pathは一つのinstanceに集約され、異なる設定pathは別Windowで同時起動できます。既定のプロジェクト名は`Ataraxia`です。必要に応じて言語と書式設定を変更します。`role_contracts_path`、`workflow_settings_path`、`agent_harness_path`の相対pathは選択した設定ファイルのディレクトリ基準です。ロール契約ファイルの変更は再起動後に反映され、指定先が見つからない場合だけ同梱の既定ファイルへ戻ります。`connection_profiles`に複数のループバック接続先を定義すると、GUIの「接続プロファイル」からプロトコルとOpenAI Chat Completions互換APIのホスト・ポート・生成パス・任意のモデルID・Tokenizer要求契約を切り替えられます。トークン計測は既定でKoboldCppの`/api/extra/tokencount`を使います。LM StudioではToken計測形式に`lmstudio-sdk`を指定すると、選択したモデルのチャットテンプレート適用後に公式Node SDKで数えます。SDKはソースツリー外へ`npm install --prefix "$env:APPDATA/Ataraxia/lmstudio-sdk" @lmstudio/sdk`で導入し、`ATARAXIA_LMSTUDIO_SDK_ROOT`を同prefixの`node_modules`へ設定してください。`active_connection_profile_id` は選択中のプロファイルIDです。接続プロファイルの切替はモデルファイル選択を変更しません。設定画面からループバック接続先を追加・編集・削除できます。接続テストは`GET /v1/models`を使い、選択モデルの応答有無を生成要求なしで確認します。新規追加した接続先は検証後に選択され、削除時は明示的な確認を行い、最後の接続先は削除できません。

KoboldCpp設定では、インストール先directoryと実行ファイルpathを設定できます。相対pathは選択した`config.json`のdirectoryから解決します。追加起動引数は「JSON配列」で編集し、保存時にflag名・重複・値の型を検証します。詳細設定の変更はアプリ再起動後に反映されます。KoboldCpp取得時は検証したrelease tagとSHA-256を`config.json`へ記録します。

プロジェクトごとに定型依頼を登録でき、入力欄の定型依頼一覧から選ぶと、`{{project}}`、`{{session}}`、`{{request}}`、`{{date}}`、`{{time}}`、`{{CURRENT_DATE}}`、`{{CURRENT_TIME}}`や小文字snake_caseの変数を展開して、現在のキャレット位置へ依頼文を挿入します。`select`、`number`、`checkbox`などの型宣言と値制約を利用できます。ユーザー変数は共有入力ダイアログで入力し、値はテンプレートへ保存しません。未対応macroは説明付きで拒否します。挿入後に内容を編集してから送信できます。

Msty Prompt Libraryのprompt folderから`system.md`をプロジェクトの再利用プロンプト部品へ、`user.md`を定型依頼へ、`refinement.md`を名前付き回答改訂テンプレートへ取り込めます。既存項目と合わせて確認・編集してから保存し、未対応ファイルは理由を表示します。

回答改訂テンプレートはプロジェクトの操作メニューから管理でき、回答改訂画面で選択・編集できます。
プロンプト部品はプロジェクトまたはセッションの操作メニューから直接編集できます。

セッションと会話の検索では、複数語の全語一致、`OR`による代替、引用句、語末`*`の前方一致、`case:`による本文の大文字小文字を区別した検索を使えます。`tag:`、`project:`、`pinned:`、`archived:`の各メタデータfilterを検索語と組み合わせられます。検索欄のtooltipに入力例を表示します。

ワークスペース文書検索の結果数、文脈byte数、chunk長と埋め込み類似度しきい値は`configs/agent-harness.json`で調整できます。類似度しきい値は`reference_min_similarity`（0〜1、既定0.15）で、ローカル埋め込み検索のみに作用し、BM25検索は変更しません。

入力欄の絵文字ボタンから顔・動作・状態・自然・食べ物・道具のカテゴリを開き、選んだ絵文字をキャレット位置へ挿入できます。選択範囲がある場合はその範囲を置き換え、送信は行いません。

GUIでは入力欄の「ファイルを添付」から現在の作業対象内にある画像・音声、UTF-8テキスト文書、ePUB文書、テキスト層を持つPDFを選び、送信前に一覧から外せます。文書添付はサイズ・パス・コンテキスト予算を検査し、信頼されない参考資料として出典パスとSHA-256を付けてロールへ渡します。ePUBは目次の読み順にXHTML本文を抽出し、章内パスを出典に示します。PDFはApache-2.0のPdfPig 0.1.16をNuGetグローバルキャッシュから読み、ページごとにテキストを抽出してページ番号を出典に示します。PdfPigが標準キャッシュにない場合は、`ATARAXIA_PDF_PARSER_DIRECTORY`に外部の`net6.0`アセンブリ格納先を指定できます。画像だけのスキャンPDFはOCRを行わず、添付時に理由を示して拒否します。選択内容はターンと会話履歴に保存され、再生成時にも再利用します。PNG/JPEG添付は会話内に最大4件まで縮小プレビューし、会話を再読み込みした際も作業対象内の同じ添付を再検証します。音声・文書・未対応画像形式は従来どおりパス名で表示します。タスクJSONの `request_media_paths` と `request_reference_paths` による直接指定も可能です。メディア選択の空配列はメディアを送らない指定で、フィールドを省略した既存タスクでは従来どおりサイズ制限内の作業対象メディアを収集します。

画像・音声を通常会話へ添付した場合は、各Workflow roleのモデル要求へマルチモーダルpayloadとして渡します。実行時にWorkspace内のファイルを再検証し、選択中モデル接続が必要な入力能力を持たない場合は送信前に失敗します。添付は最大16件、1件262,144 byte、合計524,288 byteまでです。

設定したKoboldCpp実行ファイルが見つからない場合、GUIは別の初期化スクリプトをバックグラウンドで起動します。KoboldCppだけをダウンロードします。モデルのダウンロードは行いません。取得済み実行ファイルがある場合はGUI起動時にサーバーを起動し、実行ファイルの取得後も自動で起動します。手動で取得するには次を実行します。

```powershell
pwsh -File .\scripts\Initialize-KoboldCpp.ps1
```

初期化スクリプトの既定値 `-Build auto` は、WindowsがNVIDIAディスプレイアダプターを報告した場合はCUDA版、それ以外では `nocuda` 版を選びます。必要なら `-Build cuda`、`-Build nocuda`、`-Build oldpc` を指定します。ダウンロード後にKoboldCppを起動するには `-Launch` を追加します。

モデルは利用者が選び、`models/` 以下へ配置して `paths.model_file` に設定します。Ataraxiaはモデルをダウンロード・推奨しません。モデル設定では任意の音声文字起こしモデル（`.bin`または`.gguf`）と埋め込みモデル（`.gguf`）も選べます。補助モデルは主モデルと同じ配置先に限定し、主モデルdirectory変更時に既存ファイルの有無を検査してから設定します。選択したモデルはモデル配置先内の相対パスで保存し、KoboldCpp起動時に`--transcribemodel`と`--embeddingsmodel`として渡します。空欄なら対応機能は無効です。埋め込みを接続プロファイルで使うには、`embedding_model_id`へロード済みモデルIDを設定します。Ataraxiaはモデルをダウンロード・推奨しません。設定画面では生成parameterの数値欄と停止文字列を個別に編集でき、入力値域はDomainで共有する検証規則に従います。主要モデル群向けの生成プリセットはGitで管理されます。利用者による変更、選択、追加プリセットは `%LOCALAPPDATA%\Ataraxia\model-parameter-presets.json` に保存され、すべてのプロジェクトとモデルで共有されます。セッションメニューから個別の生成プリセットも選べます。選択値はセッション内にsnapshot保存され、共有設定や他セッションには影響しません。`@default`で共有プリセットへ戻せます。モデルファイルと同名のJSONは読み込みません。

## GUI

表示設定では背景画像をインポートし、画像フォルダを追加して背景を切り替えられます。詳細は[仕様書](docs/SPECIFICATION.md)を参照してください。

Electronは起動時に生成画面を表示し、左側でプロジェクトとセッション、右側で会話を扱います。生成画面の「設定を開く」ボタンから設定画面へ移動するとプロジェクト欄と会話欄を隠し、画面右上の閉じるアイコンで生成画面へ戻ります。設定画面では表示、モデル接続、生成、MCP、コマンド許可規則、OpenAPI、Web検索を同列のナビゲーションから切り替えます。設定検索と全体のCoreワークフロー設定は画面上部に残ります。ウィンドウのHelpメニューからキーボードショートカットをモーダルで確認できます。新規プロジェクトは作成アイコンから名前を入力して作成し、名前変更や新しいSessionなどの操作はプロジェクトの右クリックメニューから選びます。

会話メニューの「Webを検索」からSearXNG互換検索を明示的に実行できます。検索前にクエリを編集でき、結果は選択したものだけを未検証の参考情報として入力欄へ追加します。1件の検索結果を選ぶと、その公開HTTPSページを明示的に読み、本文プレビューで確認してから入力欄へ追加できます。ページ本文は未検証の参考データとして扱い、HTMLを実行せず、通常の会話送信ではWeb通信を行いません。利用するには設定画面のモデル設定でWeb検索を有効にし、SearXNGのURLを指定してください。エンドポイントはHTTPS、またはループバック上のHTTPに限ります。SearXNG側でJSON形式を有効にしてください。

MCP連携のNode.js/Electron移行は進行中です。stdioとStreamable HTTPでサーバー設定、明示的なtools/list取得、サーバー・ツール・全引数を確認するtools/callの個別承認、未検証結果の別表示に対応します。HTTPはloopbackまたはHTTPSに制限し、redirect、過大応答、非対応protocolを拒否します。stdioはコマンド許可ID・引数規則を検証し、shellなしで起動して環境変数をcurateします。resources一覧・template・読取とprompts一覧・schema検証付き取得を明示操作で行い、読み取り専用previewから利用者が選んだ場合だけComposerへ挿入します。Windows上の127.0.0.1実サーバーとのtools/resources/prompts HTTP統合smokeとWindowsデスクトップGUIでのprompt表示・明示挿入smokeは通過済みです。OAuth、外部MCP server、macOS/Linuxは未確認です。

同じ「ツール」タブからOpenAPI 3.0／3.1 JSON仕様を登録し、宣言されたHTTP操作を手動で実行できます。仕様と操作先は登録URLと同一originに制限し、各要求の送信前にmethod、URL、headers、bodyを個別確認します。入力Schemaでは`allOf`、`anyOf`、`oneOf`、`not`を含むJSON Schemaを検証します。応答は未検証データとして表示し、明示操作を選ぶまで会話へ挿入しません。Bearer認証とheader API keyはスキーム名ごとにWindows資格情報保管庫へ保存し、確認画面では値を伏せます。query／cookie API key、OAuth、複数schemeを同時要求する認証、YAML仕様、外部`$ref`、未対応schemaやparameter serializationは拒否します。HTTP redirectは追跡せず、仕様・要求・応答サイズと通信時間に上限を設けます。通常の会話やモデルからOpenAPI操作を自動実行しません。

会話領域の「一時会話」ボタンは、セッション履歴やワークスペースを作らず、選択中のローカルモデルと短い揮発会話を行います。会話本文はアプリのメモリ内だけにあり、Coreワークフロー、ツール、ファイル添付へ渡しません。ダイアログを閉じると会話を破棄します。

ダイアログ、確認、テキスト入力、ファイル・フォルダー選択にはAtaraxia独自のSVGベース画面を使います。確認操作は実行内容をボタン名に示し、キャンセルに初期フォーカスを置きます。削除などの破壊的操作は警告色で区別し、対象と取り消せないことを確認文に示します。基盤に依存しない入力・結果の契約は `configs/gui-dialog-contracts.json` にあり、`scripts/GuiDialogs.ps1` がローカライズ済みUIを構成します。捕捉した例外はログへ記録し、例外情報とログ保存先を右下のステータス欄に表示してコピーできるようにします。未処理例外でウィンドウが終了する場合も、終了前に例外情報をログへ記録します。モーダルなエラーダイアログは表示しません。ログは `%LOCALAPPDATA%\Ataraxia\logs`（使用できない場合は `%TEMP%\Ataraxia\logs`）へ保存します。

画面下部右側のステータス欄は利用可能な横幅まで伸び、テキスト末尾を右揃えで表示します。長いメッセージは左側が見切れます。右隣の正方形アイコンを押すと、表示中のステータス全文をコピーできます。

ユーザークエリの入力欄は3行分から始まり、入力に応じて最大10行分まで伸長し、それを超える内容は欄内でスクロールします。TextBox全般の共通既定も同じ3〜10行で、単一行など用途が異なる欄だけ個別に上書きします。空欄には入力対象のアクセシブルな名前を案内として表示し、入力すると隠します。

入力欄ではCtrl+B、Ctrl+I、Ctrl+Kで選択した文章を太字、斜体、インラインコードとして囲めます。同じ操作で囲み記号を外せます。Ctrl+Kは入力欄ではインラインコード、その他の画面ではセッション検索に使います。下線は標準Markdownで表せないため、専用記法は挿入しません。

会話の依頼、ロール結果、最終回答ではMarkdownの見出し、段落、リスト、引用、コードを選択・コピー可能な表示へ変換します。HTMLやリンク先を実行せず、リンクはラベルと宛先を文字として表示します。

完了した応答候補には、GUIが起動したエージェント処理の経過時間を記録し、選択中の応答に対応する時間を依頼の下へ表示します。再生成候補はそれぞれ個別の時間を保持します。

会話の依頼、ロール結果、最終回答には保存時刻をローカルタイムゾーンで表示します。保存データはUTCのまま保持し、旧履歴の日時が解釈できない場合は表示を省略します。

開発環境ではリポジトリ直下で `npm start` を実行します。現時点の利用者向けWindows x64版は `dist/electron-windows-x64/Ataraxia-win32-x64/Ataraxia.exe` です。macOS/Linux用の起動bundleは全機能の移行と各OSでの受け入れ確認後に用意します。

起動スプラッシュを省略する場合は `Ataraxia.exe --no-splash`、開発環境では `npm start -- --no-splash` を使用します。

現行Electron版では、統合JSONLに記録した直近Workflowの開始・完了Roleと失敗コードを、依頼本文や例外メッセージを出力せず診断できます。配布版はレポートJSONを作成してExplorerに表示し、ソース環境ではJSONを標準出力します。

```powershell
Ataraxia.exe --diagnose-workflow
npm run workflow:diagnose
```

Electronの起動、実行、ワークフロー、起動失敗の診断記録は `%LOCALAPPDATA%\Ataraxia\logs\ataraxia-startup.jsonl` に統合されます。`npm run workflow:diagnose` はこのファイルを読みます。診断ログZIPも同ファイルだけを収録します。

Electron版の起動失敗・未処理例外はダイアログを表示せず診断ログへ記録します。Windowsでは `%LOCALAPPDATA%\Ataraxia\logs\ataraxia-startup.jsonl`、macOS/LinuxではElectronのuserData配下です。配布版は `Ataraxia.exe --collect-diagnostics` で起動ログを含むZIPを作成してExplorerに表示できます。ソース作業環境では `npm run diagnostics:collect` を使えます。回収内容に設定・プロジェクトデータは含まず、自動送信もしません。共有前にZIPの内容を確認してください。旧PowerShell/WPFの記述と移行状況は[移行台帳](docs/NODEJS_MIGRATION_TRACEABILITY.md)を参照してください。

## アーキテクチャと開発

実装・レビューで共通に使う設計方針は[設計原則と実装方針](docs/DESIGN_PRINCIPLES.md)に集約しています。製品要求は[要求一覧](docs/REQUIREMENTS.md)、観測可能な現在の機能仕様は[技術仕様書](docs/SPECIFICATION.md)を参照してください。

Electron/Node.js側のヘッドレスsuiteは `npm test` でGit上の変更pathに影響するtest fileだけをstandalone Nodeで実行し、全件確認は通常権限の`npm run test:all`と、hardlink／symlink操作を含む5ケースだけの`npm run test:all:links`に分けます。Windowsでは後者だけ昇格実行権限を要求します。`npm run test:node-suite -- gui-foundation`のように`tests-node/test-suites.json`で定めた責務単位を選択できます。GUI suiteは基盤、プロジェクト・セッション、連携、会話、Workflow表示、横断契約、Electron runtimeに分かれます。全test fileのsuite割当漏れ・重複と、Domain/Application/Platformのmodule対応およびGUI source mappingはsuite catalog testで検査します。`npm run test:electron-node`でElectron同梱Node runtimeでも全test fileを反復します。実プロセス・loopback・Electron画面を使う`npm run smoke:*`は単体suiteと分離しています。現在の利用者向けbundleはWindows x64の`Ataraxia.exe`だけで、`npm run package:desktop`はWindows x64以外のtargetを拒否し、`dist/electron-windows-x64/Ataraxia-win32-x64/Ataraxia.exe`へ生成します。macOS/Linux用bundleは全機能移行後に用意し、CIのmacOS/Linux packaged smokeは一時生成・起動・削除する検証物です。実際のbundle起動とGUI操作を含む継続smokeは `npm run smoke:packaged-electron` です。`tests-node/evidence/`はcheckoutに保持せず、ローカル実行後に一時出力と空ディレクトリを削除します。pushとpull requestで反復するCI suiteとrunごとのArtifactを、継続動作を確認する根拠として提出します。Artifactは14日間保存し、CI runが未実行のOSは継続確認済みと扱いません。単発実行を継続保証とは扱いません。KoboldCppプロセス境界の明示統合確認は `npm run smoke:koboldcpp-process` です。これは合成Node子プロセスを使い、KoboldCpp本体の動作を保証しません。

Node CLIは `npm run cli -- new "セッション名" --project ProjectName` でSessionを作成し、`history <session-id>` で保存済みConversationを読み取り専用JSONとして取得できます。`export <session-id> markdown` は既存のConversation Export Applicationで形式別に出力し、JSON結果を標準出力へ返します（形式: `json`、`jsonl`、`training_jsonl`、`text`、`markdown`、`csv`）。`import <file.json|file.jsonl|chatgpt.zip>` は指定Projectに会話を新しいSessionとして追加します。ファイルに複数会話がある場合は `--conversation <id>` で対象を選びます。復帰点は `checkpoints <session-id>` で列挙し、`checkpoint-create <session-id> "名前"` で作成します。復元と削除は `checkpoint-restore <session-id> "名前" --confirm`、`checkpoint-delete <session-id> "名前" --confirm` のように明示確認を付けます。`run <session-id> "依頼" --steps 1` で段階数を制限してWorkflowを開始でき、続きは `resume` または `step` で進めます。`run`、`resume`、`step`には`--capture-prompt-inspection`を指定でき、上限付きで検査イベントを収集してJSON結果へ含めます。完了済みWorkflowのReporterだけを再実行する場合は `run <session-id> "回答への追加指示" --continue-reporter` を使います。この操作は保存済みの元依頼と先行Role結果を維持します。各コマンドはJSONを標準出力へ返し、Workflowのtask/stateはNode Storeへ保存します。CLIとElectronは共有のAgent Workflow RuntimeとSnapshot Management Applicationを使います。Conversationの編集・分岐などCLI固有操作の同等性は移行中です。

Conversation importのDomainはNode暗号APIと`Buffer`に依存しません。Open WebUI安定ID用SHA-256はCompositionから`hashText` Portとして注入し、JSON/JSONLのbyte上限はWeb `TextEncoder`で計算します。ElectronとNode CLIは同じNode SHA-256 Adapterを利用します。

MCP OAuth PKCEの乱数生成、S256 challenge、callback stateの定時間比較はNode Platform Adapter経由でApplicationへ注入します。PKCE DomainとOAuth transaction ApplicationはNode暗号APIと`Buffer`に依存せず、token応答の64 KiB上限はWeb `TextEncoder`で数えます。

共通化したDomain文字列byte上限はUTF-8 byte length helperでWeb `TextEncoder`を使って計算します。ZIPの構造読取は`DataView`、media signatureとBase64は`Uint8Array`およびWeb binary APIで扱い、DomainからNode `Buffer`を除去しました。

Electronのpackage entryは`src/electron/bootstrap.js`です。Main依存の評価前に起動診断ログを準備し、Main module import失敗・未処理例外・Promise拒否をWindowsでは`%LOCALAPPDATA%\Ataraxia\logs\ataraxia-startup.jsonl`へ、他OSではElectron userData配下へ記録します。起動例外のdialog表示は行いません。Windows実Runtimeおよび可視GUI smokeを反復テストへ含めています。

GUI Windowの通常位置・大きさと最大化状態は、設定ファイルごとに識別したuser-data内のUI状態ファイルへ保存し、次回起動時に復元します。接続中displayの作業領域から外れた位置や操作できないサイズは補正し、状態ファイルが無効でも既定位置から起動します。設定値は`config.json`に混在させません。

成果物プレビュー、外部モデルparameter preset、Msty/SillyTavern prompt、Agent profile、Knowledge import、複数モデル比較、JSON repairのDomain/ApplicationはSHA-256計算を実行基盤へ委譲し、Node.jsの暗号APIを直接参照しません。Electron Main CompositionがNode SHA-256 Adapterを注入します。JSON repairは元・backup・staged・final bytesの同一性を同じbyte hash Portで検証し、候補JSONは共通Web `TextEncoder`で符号化します。SillyTavern PNG profile importは`Uint8Array`とWeb binary APIsを使います。stable ID、review fingerprint、比較prompt hash、JSON repairの原本検証を維持します。

Knowledge Base ZIPのDomainはraw-deflate展開を上限付きPortへ委譲し、Node Platform Adapterが`node:zlib`を使って16,385 byte以下で展開します。Domainで16 KiBのentry上限、長さ、CRCを検証し、Node圧縮APIをDomainへ持ち込みません。

Node版のworkspace snapshotはリンクを除外し、directory entryを最大100,000件まで走査します。超過時はhash・本文読込前に失敗し、巨大な作業対象による無制限な一覧作成を防ぎます。ターンmanifestの依頼hashはStoreから注入するSHA-256 Portで計算し、DomainはNode cryptoへ依存しません。

旧タスク実行基盤の一部は移行比較用に残っていますが、Electronの現行実行経路はNode.js ApplicationとPlatform Adapterを使います。Sessionのtask file名と保存先の検証、Node test evidenceのファイル名判定は注入されたNode Path APIの`basename`・解決・包含判定を使い、機能層がOS別の区切り文字を独自解釈しません。旧Projectデータ移行CLIのplan fingerprintもApplicationから注入するSHA-256 Portで計算し、DomainはNode暗号APIへ直接依存しません。作業対象の安全性とコマンド許可はworkspace change adapterとcommand policyで検証します。大きなMarkdown、テキスト、JSONなどはローカルBM25で該当段落を検索して各ロールへ参考資料として渡します。相対パス、行範囲、SHA-256を記録し、本文は信頼されていないデータとして扱います。走査量、抜粋数、コンテキスト量には`configs/agent-harness.json`の上限を適用し、同じ実行中は対象ファイルの内容hashと依頼文が変わらない検索結果をメモリ内で再利用します。既定では埋め込み計算も通信も行いません。接続プロファイルにローカル埋め込みモデルIDを明示した場合だけ、同じループバック接続先の`/v1/embeddings`を使って意味検索します。GUI設定画面からグローバル許可規則と現在のタスクに対するコマンド承認を編集でき、承認は許可規則のfingerprintに結び付きます。モデル出力は許可設定を変更できません。

Application層はNode組込みmoduleや`Buffer`を直接参照せず、暗号hash・識別子生成・UTF-8 byte長などをComposition rootからPortとして受け取ります。JSON schema内の値比較はApplication内のJSON規則で行い、Node固有APIの比較実装に依存しません。境界回帰testでApplication全体のNode組込みimportと`Buffer`参照を検査します。

ElectronのAgent profile／Knowledge／Msty file import Adapterは、filesystemからのbinary読込にWeb標準`Uint8Array`と`TextDecoder`を使います。Conversation exportは`TextEncoder`でUTF-8 bytesを作り、filesystem portへ`Uint8Array`を渡します。Node `Buffer`の具象型に依存せず、実際のbyte長照合と不正UTF-8拒否を維持します。

マイク診断のWAV base64はWeb `atob`と`DataView`で検証し、base64の正規padding bitとRIFF/PCM headerを確認します。

## エージェントの処理と表示

会話の各ターンでは、過去のユーザー発話と報告者回答をChat APIの `messages` 履歴として渡し、今回のユーザークエリや作業データを構造化入力に含めます。ロール数上限は `configs/workflow-settings.json` で設定し、Core出力の検証ごとに再読込します。 明確に認識できる意図には `required_workflow_roles` として機械推定した必要ロール列をCore入力へ渡し、Coreプロンプトにも同じ順序を明示します。推定できない依頼では空配列を渡し、Core自身が設計します。Coreは毎回 `workflow` と1件以上の `roles` を返し、単純な依頼でも最適な作業ロールを選びます。利用者が求める成果が一つなら通常一つの専門ロールを選び、複数の内部手順や受け入れ条件だけでは `planner` を加えません。`planner` は計画自体が依頼された場合に使います。明示語がなくても、具体的な波及・影響先の評価は `impact_reviewer`、攻撃経路・悪用可能な弱点・情報露出の分析は `security_reviewer`、結果と受け入れ条件の比較は `verifier` を使います。作業や外部操作を求めない直接質問では、単一の適切な作業ロールだけを選びます。質問・手順説明・要約・翻訳・分析には `researcher`、計画のみには `planner`、レビューのみには `reviewer`、セキュリティ監査には `security_reviewer`、検証のみには `verifier` を優先します。How-to質問をファイル変更依頼と誤認しないよう検証し、単純なファイル変更依頼は `executor` だけに制約し、明示された追加条件がある場合にのみ他ロールを加えます。計画・実装・レビュー・検証が組み合わさる場合は依頼された段階だけを必要な順序で選びます。明確な依頼ではCoreのロール数とIDを生成スキーマとローカル検証で制約し、応答が期待列に合わなければロール契約に沿って補正してから登録します。ファイル変更の検証に `verifier` を使うときは同じ目的の未依頼レビューを重ねません。既知意図に対するCore出力が期待列と異なる場合はロール契約に沿って正規化し、それ以外の不正な出力は検証理由を添えて再生成します。`workflow.roles` に報告者を含まない作業ロールの順序と文脈に合わせた表示名を返します。各要素は `role` と `display_name` のみで、段階IDや実行順序などの重複情報を含みません。スクリプトはJSON・スキーマ・ワークフロー検証に失敗した出力を `json_retry_limit` の回数まで再試行し、有効な出力の後ろにロール定義の表示名を持つ報告者段階を追加します。配列順に順次実行し、内部段階IDはスクリプトが生成します。すべてのロールは共通の `result` と空でない `role_text` を含む構造化出力を返します。JSON・スキーマ検証の再試行を使い切ったときは、最後に返されたJSONをステータス欄に表示し、既存のコピーアイコンで全文をコピーできます。要約が欠落または空の場合は設定回数まで再試行し、有効にならなければそのロールを失敗させます。各ロールの開始時に名前付きの折りたたみ結果を追加し、完了後に出力の `role_text` を表示します。`executor` の生成スキーマは現在の作業対象に存在するファイルハッシュと空ファイルの基準ハッシュだけを許可し、許可コマンドIDがなければコマンド配列を空に制限します。依頼に成果物パスが明示されている場合、Executorへ `required_artifact_paths` を渡して対象パスごとに差分を1件だけ要求し、適用前に不足・重複を拒否します。Verifierは成果物が現在のワークスペースに存在し読み取り可能なことを確認し、成果物ごとの要求パスと明示見出しを証拠に示さなければ通りません。報告者は工程の説明だけで済ませず、`response_text` でユーザークエリへ直接回答します。作業依頼では確認済みの具体的な値や成果物の内容と確認状況を述べ、成果物自体の形式制約と最終回答の言語・形式は区別します。Security Reviewerが実行された場合、Reporterの最終回答にはReviewerの記録したリスク水準と、根拠・所見・未確認条件の要点を含めます。欠落時は対象を示して再試行し、上限後も欠ける場合はReviewer記録だけを属性付きで報告し、Verifier未実行なら検証済みと主張しません。日本語回答のフォールバックでは、既知の共有キオスクセッション所見とログアウト・タイムアウト等の対応を日本語で要約し、証拠引用は原文で保持します。この限定的な変換は未知の表現を網羅しません。根拠不足の点は未解決として明示します。報告者の結果を開くと、要約に続けて `response_text` も表示します。さらに同じ最終回答を、独立した選択可能なテキストとして表示します。詳細は[技術仕様書](docs/SPECIFICATION.md)と[宣言的要求](docs/REQUIREMENTS.md)を参照してください。

Executorの差分では `operations[].lines` の各要素を論理1行として扱います。末尾に付いた単一のCRLF/LF/CRは適用前に除去し、要素内に残る改行は拒否して再試行します。上限検証と適用は同じ正規化後の差分を使います。

成果物に最大行数や各見出しの箇条書き数などの形式制約が明示されている場合、Executorには抽出した `required_artifact_max_lines` などの構造化条件も渡します。依頼文が箇条書きに特定ラベルを付けるよう明示した場合は、Executor出力とVerifierの双方でその接頭辞を検査します。差分を適用する前にスクリプトが同じ条件を検査し、違反した差分は適用せず再試行します。Verifierが成功を返す場合も、現在のファイル内容に明示見出しが順序どおり存在し、箇条書き数と行数上限が指定条件を満たすことを再確認します。モデルが見出しごとの証拠を省いた場合は、現行ファイルを検査して、確認できた見出し位置を回答言語に合わせたローカル証拠として補います。根拠不足を明示する依頼では、提案と確認済み事実を区別し、成果物自身の記述を事実根拠の代わりにしないようVerifierが確認します。Reporterが検証範囲を越える包括的な完了表現を出すと、対象条件ごとの確認結果だけを回答するよう修正指示付きで再試行します。上限後も拒否される場合は成功Verifierの証拠と成果物の現在状態に基づく限定回答へ切り替えます。この検査は既知の完了表現を対象とし、回答全体の意味的正確さは保証しません。Security Reviewerの構造化リスク水準が高または重大の場合は、利用者向け要約がその重大度を否定していないことも検査します。

Coreは同じ責務を重複ロールで表現せず、利用者が別々の作業パスを明示した場合にだけ同じロールを再度選びます。計画内容を設計するPlanner結果と、依頼された計画書ファイルなどの成果物を作成するExecutorの仕事も区別します。ファイル成果物が明示された依頼には、Plannerを使う場合もExecutorを含めます。変更後の成果物をレビュー・監査・検証するロールはExecutorの後に実行し、作成前の影響評価はExecutorの前に実行します。

プロジェクトはテスト駆動で開発します。Node.jsのヘッドレスsuiteは、既定ではGit上の変更pathに対応するsuiteだけを選択します。通常権限の全suiteは`npm run test:all`を使い、リンク境界を検査する5ケースは`npm run test:all:links`で別途実行します。Windowsではリンクsuiteだけに必要な承認を求めます。

```powershell
npm test
```

Electron同梱Node.js runtimeで同じsuiteを実行するには次を使います。CIではWindows・macOS・Linuxのmatrix各jobで両suiteを反復します。

```powershell
npm run test:electron-node
```

実KoboldCppと既存GGUFを使う任意のローカル統合テストは、環境変数`ATARAXIA_KOBOLDCPP_EXECUTABLE`と`ATARAXIA_KOBOLDCPP_MODEL`に絶対pathを設定して`npm run integration:koboldcpp-local-model`を明示実行します。ファイルを変更・取得せず、GUID所有一時working directoryから実プロセスとCompletionを確認します。実バイナリ・モデルを持たない通常suiteやCIでは実行しません。

PowerShellで記された以下の実モデルE2EとWPF検証手順は、移行中の旧基盤との比較資料です。現行Electron/Node.jsの受け入れsuiteは変更範囲に応じた`npm test`、全件実行の`npm run test:all`、`npm run test:electron-node`と明示実行する`npm run smoke:*`です。

直接質問の最小E2EはフラグなしでCoreからResearcher、Reporterまで実行し、日本語の最終回答に計算結果が含まれることを確認します。モデル回答の意味評価を広く代替するものではありません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -Seed 42 -Temperature 0.2 -StartupThreads 4
```

含みのある情報要求を実機で確かめるには `-ImplicitInformationTask` を指定します。暗黙的な質問の `researcher` 選択、日本語回答、要求された結果と説明語句を機械検査します。Researcherは最大8件の異なる所見を返し、所見が依頼要約だけの場合は再試行します。Reporterは空回答を拒否し、実回答の後ろに付く既知の不要な役割説明だけを除去します。2026-12-02の修正後、同じ合成算術ケースはseed 42と123でKoboldCpp実機E2Eを完了しました。以前の修正段階では再試行後も失敗した例があり、今回の2 seedだけでは意味的な適切さ全般や一般化を証明しません。詳細は[Core信頼性計画](docs/CORE_RELIABILITY_PLAN.md)を参照してください。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ImplicitInformationTask -Seed 42 -Temperature 0.2 -StartupThreads 4
```

複雑なワークフローをローカルKoboldCppで実際に実行する合成E2E検証は、明示して次を実行します。`-ModelFile` を指定すると、`models/` にある別のモデルで同じシナリオを実行できます。`-StartupThreads` はこの隔離実行だけで `threads` を上書きし、既定値 `-1` では共有設定をそのまま使います。0はKoboldCppの自動選択です。

間接的な説明要求をCore、Researcher、Reporterで通す検証には`-ImplicitInformationTask`を指定します。既定は算術説明で、間接的な科学質問の実回答を確認するには`-InformationScenario material_perception`を追加します。後者は金属と木の熱伝導の違いを最終回答で確認します。これは固定合成例1件のE2Eで、Core自由判断の正答率や汎用性を表しません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ImplicitInformationTask -InformationScenario material_perception -ModelFile Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf -Seed 42 -Temperature 0.2
```

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ComplexTask
```

別分野の複合依頼シナリオ（CSVからJSON Lines形式へのデータ取込計画）を実行するには `-ComplexScenario data_import` を追加します。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ComplexTask -ComplexScenario data_import
```

Verifierが成果物を確認できなかった場合の失敗時回答だけを許容して実機経路を確認するには、`-AllowIncomplete` を追加します。このモードも全ロールの実行を要求し、最終回答が成果物名を含む未完了回答であることを検査します。成功扱いの完了条件を緩和するオプションではありません。

KoboldCppの起動時スレッド選択を比較する場合は、例えば次のように指定します。値は実行ログへ記録され、共有設定ファイルには保存されません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ComplexTask -StartupThreads 4 -Seed 7
```

既存資料の読み取り専用レビューをCoreからReporter回答まで検証するには `-ReviewTask` を指定します。合成チェックリストへの根拠付き指摘、ファイルが変更されていないこと、最終回答を検査します。読み取り専用レビューでExecutorが実行されない場合、Reviewer所見がユーザー指定言語ならその所見をReporter回答に使い、そうでなければReporter回答の最初の段落を使います。括弧内の補足を除き、確認可能な対象パスと無変更状態を付加します。この整形は追加の説明を抑えますが、残った文章の意味上の正しさを保証しません。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -ReviewTask -StartupThreads 4 -Seed 123
```

Security Reviewer単独の実モデル評価には `-SecurityTask -SecurityBenchmarkCase <ケースID>` を指定します。評価ケースは `tests/data/security-review-benchmark-2026-12.json` にあり、2026-12時点で開発用ケース5件（英語3件、日本語2件）の肯定対照・否定対照を含みます。所見は `observed` / `conditional`、逐語の `evidence_quote`、前提を示す `condition` などを持つ構造化項目です。`required_actions` も `verify`（条件を確かめる）と`mitigate`（観測済みリスクを是正する）を区別します。実行時検証は引用元一致、入力上の省略付き引用の順序・出典・長さを保った逐語化、未確認事項を観測所見にしないこと、根拠のない尤度や条件付き所見だけによるmedium以上の水準を拒否します。条件付き所見の明白な日英極性矛盾やリスクでない保護効果のみの記述は除外し、除外件数を記録します。これらは限定的な文言パターンであり、意味上の正しさ全般を保証しません。成功した測定JSONにはケースID、採点票のSHA-256と許容リスク水準、モデル識別情報、生成設定、各ロール結果、所要時間を保存します。E2Eはロール選択、実行順、出力契約、構造化リスク水準の範囲に加え、ケース別に定義した最終回答の必須・禁止パターンも照合します。これは限定的な機械採点であり、所見・回答の意味上の正しさを独立採点するものではありません。日本語Reporterの既知フォールバックは、共用キオスクのセッション所見とシェル注入の所見・対処を限定パターンで日本語化し、根拠引用を原文で保持します。未知の表現への一般翻訳は保証しません。この集合は開発用・独立レビュー前です。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -SecurityTask -SecurityBenchmarkCase sec-en-positive-path-traversal -StartupThreads 4 -Seed 42 -Temperature 0.2
```

肯定対照は観測所見の件数だけでなく、ケース固有の攻撃経路を所見文で検出できたことも必要です。Security Reviewerの生成出力は最大5所見・5行動とし、各文字列長もスキーマで制限します。要求由来のファイルパス結合後に同じ対象を読むコードと、観測済みパストラバーサル所見を検出した場合は、承認済みルートへの包含確認を `mitigate` 行動として補います。モデルがコード変更を `verify` と誤分類した場合も、この既知パターンでは `mitigate` へ再分類し、Reviewerの要約に機械補正を明記します。E2E記録のロール別計測には、実際に送信した `max_tokens` と `temperature`、再試行・所要時間を保存します。これらの採点は固定開発ケースの機械判定であり、所見の意味的な正確さは独立レビューされていません。

Coreの実モデル選択を、バージョン管理された二言語86件のベンチマーク（機械ヒントなし10件、うち9件は保留集合）で測る場合は `-IntentMatrix` を指定します。生のモデル提案と補正後の実行列を分け、開発・保留集合、言語、意図、ヒント有無別の一致率、モデルSHA-256、seed、生成設定、経過時間を出力します。無ヒントケースはCoreの実モデル判断を評価し、機械ヒント生成の精度とは分けて集計します。すべての不一致を記録して残りも測る場合は `-ContinueOnIntentMismatch` を追加します。測定用ユーザープリセットはE2Eセッション内に隔離し、KoboldCpp設定の実効seedが指定値と一致しなければ開始しません。seedは `-Seed` で指定でき、既定値は42です。

Coreの実モデル選択は、二言語86件のベンチマークで`-IntentMatrix`を指定して測定します。機械ヒントなし10件（うち9件は初回保留測定後の開発データ）を含み、生提案と正規化後の実行列を分け、分割・言語・意図・ヒント有無別に記録します。seedは`-Seed`で指定し、実効seedが要求値と一致しなければ測定を開始しません。
別の評価JSONは`-IntentBenchmarkFile`に`tests/data/`直下のファイル名を指定します。パス要素は受け付けません。英日24件の開発集合の例は次のとおりです。現行の前処理は全24件で機械ヒントを導出し、Coreの生提案と制約適用後の実行列を別々に採点します。この集合は同じ作業者が作成・採点した開発データで、独立レビュー済みの評価集合ではありません。
加えて、以前の集合と完全一致しない自由判断開発集合16件（英語8件、日本語8件）を全件空ヒントで測定しました。Huihui Gemma 4 12Bはseed42・123の両方で6/16（37.5%）完全一致し、15/16件で生提案列がseed間一致しました。レビュー・セキュリティ・検証・実装の10ケースでは同じ誤選択が再現しました。ラベルは単独作成者の暫定値であり、独立評価や信頼性推定ではありません。同じ16入力への別seed結果は合算しません。自由判断の全工程測定では、Coreが`researcher`を余分に加えながら最終回答自体は成立したケースを確認しました。その後、提供資料のメモと読者の迷いを組み合わせた明確なレビュー要求に機械ヒントを拡張し、通常経路のKoboldCpp E2Eでは`reviewer`単独を選び、証拠所見・日本語最終回答・元資料の非変更まで確認しました。この固定合成ケースは分類・実行の回帰確認であり、自由判断全般の成功率や汎用性を示しません。再現時は`-IntentHintMode unhinted -IntentBenchmarkFile core-workflow-free-judgment-generalization-challenge-2026-12.json -ContinueOnIntentMismatch`を指定します。

後続の分類器拡張後、同じ16件の開発集合をヒント付き10件と無ヒント6件に分けてseed42・123で実測し、Huihui Gemma 4 12Bでは両seedともそれぞれ10/10、6/6が一致しました。別GGUFでは変更前に生提案9/16、無ヒント0/6でした。明示的な準備順・グループ影響の機械判定を追加した後は、ヒント付き14件の生提案13/14、正規化14/14、無ヒント観察2件は0/2でした。対象条件が変わったため、変更前後の割合を性能改善として比較しません。Huihuiの全ケース生提案列はseed間で同一でしたが、同一入力の反復なので独立ケース数は16件のままです。ヒント付き結果は自由判断性能を示さず、無ヒント2件を全件無ヒントの評価へ外挿しません。条件・artifact・限界は [Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md) に記録しています。条件が変わる測定値は過去値と合算しません。

日本語文書レビューの全工程ケースをKoboldCppで再実行するには、次を使います。

```powershell
pwsh -NoProfile -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -DocumentReviewTask -ModelFile Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf -Seed 42 -Temperature 0.2
```

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentBenchmarkFile 'core-workflow-challenge-2026-12.json' -ContinueOnIntentMismatch -Seed 123
```

`core-workflow-initial-holdout-2026-12.json` は、初回保留測定8/24（33.3%、ヒント有3/10、無ヒント5/14）の後、開発用チャレンジと意味カテゴリが重なることが分かったため、現在は初回測定済み開発データとして扱います。独立レビュー済みの最終評価集合ではありません。初回結果は履歴値として保持し、変更後の性能主張には使いません。次の保留評価には独立レビュー済みの新しいクエリを用意してください。手順・限界・測定条件は [Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md) を参照してください。

ユーザーが明示したセキュリティ監査については、ReporterがSecurity Reviewerのリスク水準と根拠付き要点も回答に含め、data_import E2Eがこれを照合します。Security Reviewerは証拠にない制御を「存在しない」と断定せず、裏付けなしに条件付き懸念の尤度を付けないよう定義しています。高・重大の構造化リスク水準は要約欄にも決定的に反映し、明示的矛盾は拒否します。検証結果は実際に確認した基準の範囲で報告し、構造検査を意味的正しさの保証として扱いません。成功したIntentMatrix測定は、モデルハッシュ・生成設定・集計・ケース単位の期待列、機械ヒント、生提案、実行列、正誤、時間を持つJSONを `runtime/koboldcpp/measurements/` に原子的に保存します。その他の成功した実モデルE2Eも、選択・実行ロール、各ロール結果、Verifier状態、Reporter回答、合成作業域内の生成ファイル本文とSHA-256を同じ場所へ保存します。結果JSONスキーマv6はロール別のモデル要求回数、出力拒否数、要求・文脈適合時間、token-count APIの呼出・完了・失敗数、合計時間、成功時token数、フォールバック結果に加え、Security Reviewer測定時は採点票ID・ハッシュ・許容リスク水準と、観測所見数・verify/mitigate要件・Reporter最終回答の必須／禁止パターン判定も保存します。これは限定的な機械判定であり独立意味採点ではありません。生成ファイル名は実行ごとに異なります。機械ヒント生成器だけをヘッドレス評価するには `npm run benchmark:core` を実行します。`-- --json` を付けるとケース単位結果をJSONで出力し、`--minimum-accuracy-percent 100` で最低一致率を指定できます。`-- --benchmark-file core-workflow-challenge-2026-12.json` は `tests/data/` 直下の別JSONを選択します。benchmark名はファイル名だけに制限され、親・子ディレクトリへのパス指定は拒否されます。このCLIは決定的なヒント契約評価用であり、実モデルE2E測定は行いません。この結果は登録済みヒント契約との一致を測るもので、Coreの実モデル精度ではありません。`hint_roles` が空のケースはCore判断へ委譲する対象として別掲します。

Security Reviewerは条件付き所見の前提と、認証・経路公開・権限など影響を左右する入力上の未確定事項について、具体的な`verify`アクションを返す必要があります。実モデルでのケース別結果と制約は [Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md) に記録しています。

サンプリング温度を比較するには `-Temperature` を0〜2で指定します。既定値は共有設定の1です。複雑タスクE2Eでは専用の0.2設定を使います。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -Seed 42
```

機械ヒントなし、またはヒント付きの部分集合だけを同じ条件で再測定するには `-IntentHintMode unhinted` または `-IntentHintMode hinted` を指定します。既定の `all` は全件です。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentHintMode unhinted -ContinueOnIntentMismatch -Seed 123
```

同じ合成クエリを同一KoboldCppプロセス内で繰り返す場合は `-IntentCase` にケースIDまたは完全一致するクエリを指定し、`-IntentRepetitions` を1〜10で設定します。反復別の生提案と一致率を出力します。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentCase hold-021 -IntentRepetitions 5 -Seed 123
```

同じケースの前に別ベンチマーククエリを同一KoboldCppプロセスへ送るには `-IntentWarmupCount` を0〜85で指定します。ウォームアップは一致率の分母に含めず、使用したケースIDを出力します。反復指定と同様に、`-IntentMatrix` と単一の `-IntentCase` が必要です。

```powershell
pwsh -File .\tests\run_koboldcpp_workflow_e2e.ps1 -RepositoryRoot . -IntentMatrix -IntentCase hold-021 -IntentWarmupCount 20 -IntentRepetitions 5 -Seed 123
```

このシナリオの受け入れ条件と実機で確認した結果は[複雑依頼の検証計画](docs/CORE_COMPLEX_QUERY_PLAN.md)に記録しています。

Electron画面、配布exe、実プロセスなどを使う統合smokeは通常suiteから分離し、必要な確認だけを明示実行します。

```powershell
npm run smoke:electron
npm run smoke:packaged-electron
```

実KoboldCppとGGUFモデルを使うCore Workflow E2Eは、`ATARAXIA_KOBOLDCPP_EXECUTABLE`と`ATARAXIA_KOBOLDCPP_MODEL`を絶対パスで設定し、`npm run integration:koboldcpp-workflow-e2e -- --case <case-id>`のように明示実行します。全benchmarkの実行は`--all`を指定します。結果は`runtime/koboldcpp/measurements/`へモデル・設定・seed・生提案・正規化列・実行Role・回答・検証根拠・合成workspace生成物とhashを含むJSONとして保存します。実モデル未実行の契約testやGUI smokeを、モデルE2E成功の代用にはしません。詳細は[テスト案内](tests/README.md)を参照してください。

loopback、外部process、GUI、配布物の各smokeと実行境界は[テスト案内](tests/README.md)に記録しています。

詳細は[技術仕様書](docs/SPECIFICATION.md)、[開発要件](docs/REQUIREMENTS.md)、[アーキテクチャ再設計資料](docs/ARCHITECTURE_REDESIGN.md)を参照してください。

## 依存関係とライセンス

| コンポーネント | ライセンス・用途 |
|---|---|
| KoboldCpp | GPL-3.0。ローカル推論サーバーとして利用。モデルは別途入手。 |
| Newtonsoft.Json | MIT。旧PowerShell/WPF経路のJSON処理に使用。 |
| Node.js、Electron、Chromiumおよびnpm依存 | 各上流ライセンスに従う。版、用途、通知の収録先は[第三者ライセンス通知](docs/THIRD_PARTY_NOTICES.md)を参照。 |
| Ataraxia | MIT。 |

## 作業ロールの選択

Coreは依頼に応じて、情報調査、計画、実装、レビュー、改善計画、検証、セキュリティ監査、影響評価の8種類の作業ロールから必要なものを選びます。 特定資料の分かりにくさ・不完全さの指摘は明示的な「レビュー」という語がなくても `reviewer` を選びます。具体的な変更案を評価しない一般的な選択肢比較では `impact_reviewer` を追加せず、情報ロールで扱います。`impact_reviewer` は成果物ファイルのレビューではなく、提案された変更の影響を事前評価します。そのため計画書ファイルの作成も依頼された場合は、Planner、Impact Reviewer、Executorの順に進み、生成物への監査・検証はExecutorの後に行います。変更とその対象へのセキュリティ監査を同時に依頼された場合も、`security_reviewer` はExecutorの後で適用済み変更を監査します。変更前の提案監査が明示された場合だけExecutorより前に実行します。`improver` はレビュー所見から修正計画を作り、修正適用は依頼された場合に `executor` が行います。詳しい選択条件は[技術仕様書](docs/SPECIFICATION.md)を参照してください。

Security Reviewerは提示された実装証拠から所見を構成します。明示された実装前レビューでコードがなく、再試行後も裏付けのない攻撃面を挙げる場合は、脆弱性なしとは判定せず、所見を保留して必要証拠を確認事項として返します。この静的パターンによる措置は意味的な脆弱性の網羅を保証しません。

### 実モデルによるCore選択の評価状況

現行Coreの機械ヒントを含む自由判断開発集合16件では、KoboldCpp上のGemma 4 E4B Q8 seed42、Huihui Gemma 4 12B Q4 seed42・123がそれぞれ16/16のロール列一致でした。このうち実行時にヒントなしだったのは英日各1件で、残る14件は機械ヒント付きです。別の自由複合意図開発集合8件ではE4B seed42が8/8一致しましたが、全件機械ヒント付きです。これらはCoreの選択列だけを測る限定された開発集合の結果で、最終回答の全工程品質、一般的な成功率、独立評価による保証を示しません。artifact・実行条件・限界は[Core信頼性検証計画](docs/CORE_RELIABILITY_PLAN.md)を参照してください。

完全無ヒントの情報要求開発集合8件（英日各4件）では、Gemma 4 E4B Q8とHuihui Gemma 4 12B Q4がそれぞれ2 seedで8/8一致しました。別のGemma 4 12B Q4 variantは0/8であり、モデルによる差が見られます。この集合は `researcher` 単独の選択だけを測るため、ほかのロールや最終回答の正確さを保証しません。

共有キオスクの前利用者セッションに関するSecurity Reviewer全工程ケースでは、Huihui Gemma 4 12B Q4が「低」と判定してE2Eを通過した一方、Gemma 4 E4B Q8はseed42・123の両方で「高」と判定して期待重大度ゲートを通過しませんでした。重大度rubricは未独立レビューのため、この差は未解決の品質問題として扱い、失敗したE2Eを成功率へ含めません。

別の読取専用文書レビューケースでは、Gemma 4 E4B Q8がseed42・123の両方で `core -> reviewer -> reporter` を完走しました。Reporterは二つの解釈と未確定の意味を説明し、元文書不変更も確認されました。これは一つの合成ケースでの全工程再現であり、一般のReviewer品質を保証しません。


## Composer文章の比較

Composerの「文章を比較」から現在の文章と変更案を2列で確認できます。差分を見てから明示的に変更案を入力欄へ適用します。比較・適用だけでは文章を送信、保存、エージェント実行しません。

Node CLIの`rollback <session-id>`は、指定Sessionに残るworkspace変更journalを検証して未完了ファイル変更を元に戻します。journalがなければ何も変更せず、Session stateは最後に原子的保存された値を維持します。

## 会話分岐マップ

同じ分岐群に複数セッションがある場合、会話ヘッダーの「会話マップ」から親子関係を確認できます。切り替える分岐を選び、「選択した分岐を開く」を押すとそのセッションを表示します。

セッション行にマウスを置くと、保存済みの直近2ターンからユーザー依頼と選択中の応答を最大960文字でプレビューします。Tooltipを開いた時だけ読み込み、会話や作業状態は変更しません。

文章の補完候補は選択中のローカルモデルへ下書きだけを送り、候補を編集・破棄・追加してから通常の送信操作を行えます。実モデルでの品質・通信とmacOS/Linuxでの画面動作は移行台帳に記録した未確認範囲です。

KoboldCppのモデルファイル選択・起動計画もPlatform AdapterからOS別path規則を受け取ります。Domain規則はhost既定のpath解釈に依存しません。

旧PowerShell版のProject dataを移すCLIは明示されたsource/destinationだけを走査します。dry-runで衝突・除外・content hashを確認し、plan hashが一致する承認済みcopy-only移行だけを適用します。移行rootの正規化と包含判定は実行OSのpath Adapter規則を使います。

破損した利用者JSONの修復では、設定テンプレートとファイル位置の解決をElectron/Node.js側で行い、原本hashを注入byte Portで照合します。Domainの既定データ生成とJSON修復規則はファイルシステム・Node暗号API・Bufferに依存しません。

コマンドallowlistの引数正規表現評価はNode Platform Adapter内のworkerで行い、1秒の期限を超えた場合はコマンドを拒否します。Domainの許可判定は実行threadの仕組みに直接依存しません。

ChromiumのNarrationはシステム音声一覧が非同期で届く環境を考慮し、最大2秒だけ音声通知を待ちます。待機中に停止した場合は、遅れて届いたvoice通知から読み上げを開始しません。

Nodeのパス抽象化はファイル選択・文書添付にも適用され、OS別のpath同一性で添付と自動検索結果を重複排除します。POSIXでは大文字小文字の違うファイル名を別として扱います。

Electron起動時の設定と起動前診断は共通Node Path Adapterでパスを解決します。Windows source GUI smokeは最新変更後に85,525 msで成功し、表示・有効な31操作をすべて実行しました。



PlannerとVerifierを含む実行では、最新のPlanner成功基準をID付きでVerifierに渡します。各IDに対応する証拠が一つずつない場合、成功判定を拒否します。この検査は証拠の意味的正確さを保証しません。

AtaraxiaのJSONとJSONLによる会話の書き出しと取込では、既存のentry UUID、親参照、分岐ID、分岐元のIDと位置を保持します。取込時にIDの重複、存在しない親、分岐元との不一致を拒否します。外部形式の会話には取込時にUUIDを発行します。

会話の自動検索は保存後にバックグラウンドで索引を更新します。索引はセッション直下の `conversation-reference-index.json` に保存され、セッションのRAG設定から状態確認と再計算ができます。対象範囲と安全境界は [仕様書](docs/SPECIFICATION.md) を参照してください。

セッションのRAG設定では資料索引の再構築とキーワード検索の根拠確認もできます。合成資料の検索評価は `npm run evaluate:rag` で実行できます。
