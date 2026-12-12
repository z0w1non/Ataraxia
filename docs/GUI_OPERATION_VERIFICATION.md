# GUI操作可能性の検証記録

本書のWPF/XAML/STAコントロール名は旧画面の検証履歴であり、移行先の必須実装技術ではない。操作領域、入力、状態遷移、最終表示、アクセシビリティ、副作用をElectron/Chromium側へ引き継ぐ対応は [`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) で追跡する。

## 対象と判定方法

2026-12-06 時点で、Ataraxia の実装済みGUI機能へ到達できることを、画面定義、操作経路、実コントロールテスト、Windows統合確認から確認した。要求の正本は変更していない。

確認に使った基準は次のとおり。

- XAMLの名前付き操作コントロールを抽出し、非表示STAテストでWPFの正しい名前スコープから取得できる。
- クリック、入力、選択、展開、キー、スクロール等のイベントを実コントロールで発火し、画面状態またはFake Portへ届く値を確認する。
- 動的に生成するメニュー、行、ダイアログも生成元Adapter経由で操作する。
- OS上のWindow表示・UI Automationが必要な範囲は明示的なGUI統合テストで確認する。

ソース文字列の存在確認だけは、操作可能性の証拠として扱わない。

## 操作対象の棚卸し

| 対象 | 棚卸し結果 | 検証根拠 |
|---|---:|---|
| `AtaraxiaWindow.xaml` の名前付き要素 | 214 | XAMLから機械的に列挙 |
| 名前付き操作コントロール | 84 | `Button`、`ComboBox`、`TextBox`、`CheckBox`、`RadioButton`、`Slider`、`TabItem`、`ListBox`、`Expander`、`MenuItem`、`TreeView`等 |
| 非表示WPFテストが実名で取得する操作コントロール | 84 / 84 | `Every named XAML interaction control is included in hidden WPF coverage` と `tests/run_wpf_control_tests.ps1` |
| `Wpf*Adapter.ps1` | 32 / 32 | 全ファイルをSTAテストから読込 |
| `New-AtaraxiaWpf*` ファクトリ | 27 | STAテストから直接、またはプロジェクトドロワー等の合成経路から実体化 |

`tests/run_tests.ps1` にファクトリ数と全ファクトリのSTAテスト対応を照合する監査テストを加えた。合成経路で使うセッションメニューとプレビューは、ドロワー操作テストがメニュー操作と `ToolTipOpening` 発火まで検査することをゲートに含めた。

テキスト比較ダイアログは以前、実コントロール操作テストがなかった。今回、比較結果の表示、比較後の入力変更による結果無効化、明示適用時の正確な本文配送、キャンセル時に適用されないことを非表示STAテストへ追加した。

## GUIから実行する代表経路

| 機能領域 | GUIの入口・操作 | 操作後に確認する結果 | テスト証拠 |
|---|---|---|---|
| 起動・Window | `Ataraxia.exe` 起動、同じ設定での二重起動 | 初期化完了、主Window生成、同一設定の単一起動 | `tests/run_launcher_smoke.ps1`、GUI統合の「repeated launch」 |
| 設定・表示 | テーマ、会話文字サイズ・幅、動きを減らす、自動追従、設定検索による表示・モデル・接続profile・MCP・コマンド許可・OpenAPI・Web検索sectionの展開 | 選択値が保存・再読込され、会話DOMの描画、動き、追従へ反映される。reduce motion有効時は設定検索によるグループ移動も即時である | Windows可視Electron smokeで表示設定4値のUI操作・永続化・19.2px描画・動き設定・MCPへの設定検索を確認。（当時の実行証拠ファイルはローカル削除済み）。その後のWindows可視Electron smokeでOpenAPI／Web検索／コマンド／接続profileの検索section展開とreduce motion連動を再確認。OpenAPI保存は実button clickでrequired空入力拒否と有効JSON保存後statusまで確認。最新254検査成功、通常/最小/English 200%実DOM配置audit有効。macOS/Linux画面は未確認 |
| 作業入力 | 依頼入力、複数行下書きの拡大編集、Ctrl+Enter、書式ショートカット、入力補完、添付、文章比較 | 拡大dialogが複数行でのみ現れ、編集同期し、Escape/閉じる後も未送信下書きを保持する。入力拡大・補完・絵文字の補助操作は名前付きの折り返しツールバー内にまとめ、依頼欄との順序と非重複を実配置で確認する | 操作契約3件、Windows可視Electron smokeでdialog初期値・focus・ARIA label・theme・編集・未送信・Escape/閉じfocus復帰を確認。（当時の実行証拠ファイルはローカル削除済み）。補助操作を共有groupへまとめ、レイアウト判定に矩形・順序・重なりを追加。今回のElectron再起動ではhost runtime異常終了のため可視再確認は未実施。macOS/Linux画面は未確認 |
| キーボード操作 | Ctrl+N/K/L/カンマ、ComposerのCtrl+Enter/B/I/K | 設定・会話ビューとfocus先、Markdown選択・caret、送信イベント、新規Sessionの確認取消・作成後状態を確認する | 2026-12-07のWindows可視Electron GUI smokeと実配布exe smokeで全項目成功。Node Domain契約testを含む`npm test`は731件中730成功・0失敗・1 skip。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。macOS/Linux実画面とCI反復は未確認 |
| 絵文字Picker | Composerの絵文字アイコンから分類dialogを開き、絵文字buttonを選ぶ | 6分類・50項目、選択文字だけの置換、Composerへのfocus復帰とcaret位置、送信・会話履歴不変を確認する | 2026-12-07のWindows可視Electron GUI smokeと実配布exe smokeで全項目成功。Node suiteは731件中730成功・0失敗・1 skip。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。macOS/Linux実画面とCI反復は未確認 |
| 追加質問候補 | 最新完了turnの選択中回答から候補を生成し、1件を選択後に挿入する | 古いturn・非選択回答を拒否し、loopback要求だけを送り、1〜5件の単一行候補、取消・明示挿入・履歴不変・未送信を確認する | Node Domain/Application/IPC契約テスト40件成功。Windows可視Electron smokeと実配布exe smokeで候補生成・選択・Composer挿入・会話履歴不変・未送信を確認。`npm test`は737件中736成功・0失敗・1 skip。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。macOS/Linux画面とCI反復は未確認 |
| プロジェクト・セッション | ドロワー、セッション行、検索、状態・優先度・pinned/archived/unread、タグ、アーカイブ一覧、最近一覧 | 対象IDと操作がFake Portへ渡り、行・メニュー・プレビューが対象セッションに結び付く | 旧WPF操作は従来のSTA gateで確認。ElectronではNode testsで最近一覧の順位・上限、archive除外、最新user query時刻を確認。Windows可視Electron smokeで会話分岐・複数候補取込・最近一覧の順序・選択、Project rename後のSession読み戻しを確認。固定・未読・既読化・archive移動・検索・復元・`updated_at`不変も可視GUI／配布exe smokeで確認済み。全操作棚卸しは未完了 |
| 共通プロンプト履歴 | Project／Sessionの履歴ボタン、版名入力、保存、対象選択、上書き確認、復元 | 最大50件の名前付きsnapshotを対象metadataへ原子的に保存し、復元は共通プロンプトと部品だけを置換する。Session実行中は変更を拒否する | Windows可視smokeでSession履歴の保存・選択・復元とsession.json読戻しに加え、Project一覧から履歴を開き、対象表示・版保存・選択・上書き確認・復元・Project設定の永続化を確認済み。旧記録の「Project scopeは可視操作未確認」はsmoke実装と結果集計に反するため訂正。macOS/Linux実画面と現在環境での再実行は未確認 |
| 作業プロフィール | カタログ編集、利用者既定、プロジェクト既定、セッション選択・継承・明示解除、SillyTavernカード／Open WebUI Skills取込 | 取消時は未保存、確認した内容だけ保存、除外field/fileを提示し、明示解除は既定を抑止、継承はProject既定へ戻る。実workflowへ選択指示を渡す | 過去のローカル実行証拠は削除済み。可視Renderer操作、Domain/Application/Store/IPCテスト。macOS/Linuxは別途検証 |
| JSON修復 | 利用者JSONを読み込む画面で破損を検知し、修復確認を承認または取消 | 問題分類、保持・既定補完field、バックアップ先、情報喪失の可能性を確認できる。取消では原本不変、承認では原本バックアップと検証済みJSONへの置換、完了状態を確認する | Windows可視Electron smokeで合成profile JSONを使い、Renderer dialogの初期フォーカス、取消後の原本保持、再提示・承認、バックアップ一致、修復後再読込・完了通知を確認。（当時の実行証拠ファイルはローカル削除済み）。起動前Windowなしのnative dialog fallback、macOS/Linuxは未確認 |
| 会話・結果 | クエリ編集、回答候補、お気に入り、回答改訂、モデル比較、分岐、役割結果、最終回答、引用、フィードバック、読み上げ、ローカル翻訳、一時チャット、サイドチャット | 改訂は最新完了turnの選択中候補だけに表示し、確定後は元候補とReporter結果を残して改訂候補・metadata・snapshotを保存する。モデル比較は最新完了turnから2〜4 loopback profileを選び、比較中断とprofile別失敗を扱う。成功候補は個別snapshotを持ち、候補を切り替えた場合だけ回答と状態を復元する。読み上げは手動開始・停止と終了時キャンセルを行う。翻訳は読み取り専用表示で、閉じる・セッション切替・終了時に中断する。一時チャットは揮発状態、サイドチャットは可視完了turnと選択応答だけを使う | Windows可視Electron smokeでモデル比較dialogの取消無変更、2合成profileの候補・snapshot保存、元選択維持、比較候補への切替と元候補への復帰を確認。（当時の実行証拠ファイルはローカル削除済み）。同smokeで翻訳、読み上げ、一時チャット、サイドチャットも確認。実local model、macOS/Linuxは別途検証 |
| モデル・生成 | モデル選択、数値入力・スピナー、共有／session別プリセット、思考設定、KoboldCpp操作 | 値検査、設定保存・選択、session snapshotの全Role適用、branch継承、共有設定の不変、ボタン状態を確認 | Windows可視Electron smokeで共有preset CRUD・外部JSON取込に加え、Sessionメニューからpresetを選択・保存し、session.json読戻し、Core/Researcher/Reporter全Roleの適用、共有active設定不変、turn snapshot経由のbranch継承を確認。合成releaseを使うKoboldCpp UIではauto／CUDA／CUDAなし／旧世代PC向けの選択と最終資産名表示、合成processの開始・停止状態も確認。実releaseの取得・配置、実process起動、実モデル通信、macOS/Linuxは未確認 |
| Web・MCP・OpenAPI | 検索・ページ確認、MCP tool/resource/prompt、資格情報、OAuth、OpenAPI操作 | 明示選択・確認後にFake依存へ配送し、結果を表示してから挿入 | MCP promptはWindows可視Electron smokeで一覧・読み取り専用preview・明示挿入・会話未送信を確認。（当時の実行証拠ファイルはローカル削除済み）。OAuthは合成metadata・callback・tokenによる接続、保存、切断確認、取消後の接続維持、refresh/access双方の失効要求と成功後の削除を確認。OpenAPIはWindows可視Electron smokeで合成仕様の設定・操作一覧、実保存buttonによる必須空入力拒否・有効設定保存、safeStorage暗号化資格情報の保存・要求送信・削除、要求結果の明示的なComposer挿入、会話未送信、削除確認の初期フォーカスと取消を確認。（当時の実行証拠ファイルはローカル削除済み）。Web検索・ページ読取はWindows可視Electron smokeで合成結果の検索、ページpreview、選択後の明示挿入、会話未送信を確認。別laneのloopback smokeで実Node HTTP listenerへの要求、redirect非追跡、資格情報headerなしも確認。（当時の実行証拠ファイルはローカル削除済み）。実SearXNG／インターネット通信、実認可サーバー、外部MCP、実OpenAPI、macOS/Linuxは未確認。 |
| その他の編集・確認 | インポート、拡張入力、応答改訂、比較、会話一時表示、成果物プレビュー | 対象値、確定・キャンセル、読み取り専用表示、永続化の有無を確認 | 各ダイアログAdapterの非表示STAテストとFake Portテスト |

2026-12-11追記：KoboldCppが起動readinessを待っている間に停止ボタンを押し、HTTP待機の中断、子プロセス停止、停止表示、開始ボタン再有効化まで実Electron画面で確認する。Windows x64配布exeでも同じGUI smokeの全373検査が成功した。実KoboldCpp・実モデル・macOS/Linuxは未確認。

2026-12-11追記、会話本文の限定MarkdownをChromium DOMへ描画する縦切りを追加した。Windows source GUI smokeで見出し・table・readonly task list・SVG図・MathML数式と代替説明、script要素・anchorを生成しないこと、HTML風入力と危険scheme URLを不活性なテキストにすること、描画probe中に会話Storeが不変であることを実DOMで確認した。引用選択、翻訳原文、復帰点からの再表示も同じsmoke内で確認する。Windows x64 `Ataraxia.exe` smokeも384 checksで成功し、現行未確認要素0。任意Markdown互換性、旧PowerShell parserとの全境界一致、macOS/Linux実GUIは未確認。

## Electronの静的操作要素棚卸し

`src/electron/index.html`からID付きの`button`、`select`、`input`、`textarea`、`summary`を209件抽出した（button 127、select 22、input 32、textarea 23、summary 5）。199件はRenderer内のID selector参照、5件は所有formのsubmit listener、5件は`details`配下のnative disclosureとして分類した。この接続分類は`tests-node/electron/html-operation-routing-inventory.test.js`で維持し、新しい操作要素がRenderer・form・native disclosureのどれにも接続されない場合に失敗する。

この静的検査はlistenerやDOM参照の接続だけを確認し、利用者が実際に操作した結果、画面遷移、保存状態、副作用を証明しない。実操作は各行の契約testとWindows Electron GUI smokeで個別に確認する。最新smokeは317検査成功だが、全209要素の個別操作を網羅したとは扱わず、未照合経路の追跡を継続する。

2026-12-09実行追記：操作経路棚卸しtestを含むNode suiteは1,019件中1,018成功・失敗0・skip 1。skipは診断bundleがリンク先外のsymlink fixtureを作ろうとして実行環境に`EPERM`で拒否されたため。前回のWindows Electron GUI smokeは315検査すべて成功し、KoboldCpp build選択ごとの合成資産名、実際の画面配置、キーボードfocus、アクセシビリティ名、操作標的寸法、contrastを確認した。

2026-12-09実行追記：個人メモリ管理dialogの取消buttonを実clickし、空カタログへ加えた未保存項目が破棄され、保存catalogとfingerprintが不変、完了statusが表示され、管理buttonへfocusが戻ることを確認。初回smokeはfocus復帰だけ失敗し、原因はdialog終了時にdisabledのままtriggerへfocusしてからfinallyで再有効化していた順序だった。再有効化後にfocusを戻す製品修正を行い、修正後Windows Electron GUI smokeは317検査成功・失敗0。dialogを再表示し、通常保存経路まで成功した。

## 実行結果

| 確認 | 結果 |
|---|---|
| 起動前の再現 | `-StartupCheckFull` が `BranchOverview` の未束縛で失敗。その後の初期化では入力補完のViewPort登録漏れと、セッションプレビュー依存の誤った関数スコープ配置も再現した。 |
| 起動修正後の非表示完全初期化 | 成功。`ATX_STARTUP_CHECK_FULL_PASS controls=16 initialized=true visible=false` |
| Ataraxia.exe 経由の起動スモーク | 成功。PowerShell、GUI設定、セッション状態、必須コントロールを初期化し、Windowを表示せずKoboldCppを起動せず終了。 |
| `tests/run_tests.ps1 -Suite presentation` | 97 成功、0 失敗。非表示STAテストも自動実行され成功。 |
| `tests/run_wpf_control_tests.ps1` | 成功。Window非表示、外部プロセスなし。 |
| `tests/run_tests.ps1 -GuiIntegration -NamePattern 'Optional GUI integration'` | 5 成功、0 失敗。Window再利用、入力表示、テーマ、ダイアログ取消、数値スピナーを確認。可視起動はruntime設定の安全な射影を使い、エラーログと一時領域所有条件も検査。 |
| GUI統合を含む全件実行 | 394 成功、0 失敗。単体・統合・非表示STA・可視Windows GUIの各レーンを含む。 |

## 実環境とテストの起動条件差

- `tests/run_launcher_smoke.ps1` は `Ataraxia.exe --startup-check-full` を実行する。`scripts/Start-AtaraxiaGui.ps1` はGUI初期化後に成功を出力して終了し、通常起動で続くKoboldCpp取得確認と `$window.ShowDialog()` には進まない。このスモーク成功は通常起動や主画面表示の成功を示さない。
- 可視GUI統合テストは通常の `Ataraxia.exe -NoSplash -ConfigPath ...` 起動を行う。設定の基礎は `configs/config.defaults.json` とし、`configs/config.json` から言語、GUI表示、JSON再試行など起動時に参照する項目を取り込む。API endpoint、MCP/OpenAPI接続先、ユーザープロジェクトは持ち込まず、KoboldCpp実行ファイルとモデル配置先をテスト用に置き換える。これにより実際のWindows Window、UI Automation、通常起動時の画面初期化を確認しつつ、外部サービスやユーザーデータへの副作用を避ける。
- GUI統合は起動後のエラーログも検査する。Windowが一時的に見えただけでは合格にせず、通常初期化の例外ログがあれば失敗する。テスト一時領域はGUID所有マーカー、TEMP直下の実パス、子プロセス終了、再解析ポイントなしを確認してから削除する。
- この確認は利用者の `configs/config.json` 全項目、実際のKoboldCpp・モデル、既存ユーザーデータを使う起動そのものではない。モデル実行は明示E2Eレーンで別に検証する。今回のテスト結果だけから、利用者環境のクラッシュ原因までは特定できていない。
- この実行環境ではユーザーセッションの永続的な `%LOCALAPPDATA%`・`%TEMP%` と実プロセス情報にアクセスできず、ユーザー環境で記録されたクラッシュログとの対応付けは未確認である。

## 修正内容

- `scripts/Start-AtaraxiaGui.ps1` のXAML参照登録へ `BranchOverview`、`TemporaryChat`、`CompareText`、`ExpandComposer` を追加した。
- 入力補完イベント名 `prompt_autocomplete` を、`SuggestPromptCompletion` 実コントロールへ結び付けた。
- セッションプレビュー処理を、実際に利用する `Refresh-ProjectSessionTree` のスコープへ移した。
- GUI統合スピナーテストの初期化に `GuiNavigationState.ps1` を追加した。これは実行時不具合ではなく、テスト単独実行時の依存読込漏れだった。
- `tests/run_wpf_control_tests.ps1` に文章比較ダイアログの実操作確認を追加した。

## 残る検証範囲

- Windows GUI統合で合成設定による可視Window上の操作を直接確認したのは5経路である。他のGUI機能は、実WPFコントロールを非表示STAでイベント発火するテストと、Fake PortによるUse Caseテストで確認している。
- GUI表示が必要な全機能を人が画面上で一つずつ操作する実利用E2Eは実施していない。そのため、全ての環境・表示条件における視覚的な操作可能性までは保証しない。
- 全件テストのMCP OAuth transport factory失敗は単独実行で再現しなかったが、全件実行時の原因特定は未完了である。

以上の証拠により、現在のXAML操作コントロールの棚卸し、WPF Adapter経路、主要GUI統合経路と起動初期化は確認済みである。全機能の可視Window上E2Eを実施したという意味での「全操作実証」は未完了として扱う。

## Electron移行中の操作確認

この節は現行WPF棚卸しとは別に、Electronへ移した操作と証拠を記録する。未記載の既存操作は移行済みとみなさない。

| 操作 | Electron側の確認済み状態 | 残る確認 |
|---|---|---|
| セッションquery検索・タグ・状態・優先度 | 語句・OR・引用句・Unicode wildcard・metadata filter・case modeをDomain/Application testsで確認。連続入力は140msの静止後に最新queryだけを検索し、古い結果をrevisionで破棄。入力消去は即時に反映する。検索構文ヘルプは入力直下に常時表示し、`aria-describedby`で関連付け、長文のOS標準title tooltipへ隠さない。Windows可視Electron smokeで句、OR、前方一致、`case:<term>`一致/不一致、project/tag/pinned/archived・複合条件、tag:none、不正条件の12入力を実行し、対象Sessionの表示・非表示とstatusを確認。タグ編集は行内dialogから保存し、session.json読戻しを確認。状態・優先度は行内selectから変更し、許可値、永続化、updated_at不変、再選択後の表示を確認。Session行の実高さを2列Grid変更後に通常/最小Windowで測り、閉状態195.6 DIP、操作4件、展開状態606 DIP/14件、行内非重複を確認。狭幅480 CSS pxではヘルプの実矩形・2行以上の折返し・横overflowなしを配置smokeの合否項目として回収 | macOS/Linuxの実画面、現在のElectron runtimeでの再実行 |
| モデル設定 | loopback profile選択、追加・編集・削除、thinking mode、接続診断ButtonのFake Port実行、主モデル・音声認識・Embedding一覧の表示・選択・解除・再選択、Tokenizerと任意EmbeddingのFake API契約をApplication/API testsと可視Windows smokeで確認。生成parameterはcontext sizeからseedまでの9数値欄と8 slider、seed自動値ボタン、複数行stop欄に分け、全値域・stepをDomain規則で検証。日本語/Englishの可視Electron smokeで全数値欄・slider・停止文字列を操作し、入力イベントからJSON mirror、設定保存後の全値読戻しまで確認。Windows配布`Ataraxia.exe` smoke 372項目成功、現行未確認control 0、日英の未操作stable control 0、GUI 82.3秒 | native file picker、実loopback・実Tokenizer/embedding・LM Studio SDK runtime、macOS/Linux |
| Ataraxiaログ | KoboldCpp起動・停止失敗時にログfolderの案内を表示し、設定画面の「Ataraxiaログフォルダを開く」buttonからMain user-data logs directoryだけを開く。Renderer path受渡しなし、信頼済みIPC、Win32/POSIX grammar、directory未作成時の作成とOS opener呼出し順をNode testsで確認。Windows source GUI smokeで実button clickとMain handler到達、配布`Ataraxia.exe` smokeでGUI起動・startup failure logを確認 | Windows ExplorerとmacOS/Linux既定file managerを実際に開く確認、起動前障害後のGUIからの参照 |
| GUIテーマと操作階層 | palette schema、色形式、文字・操作境界・通常/主/破壊button各状態、無効コントロールの色コントラストをNode testsで確認。通常操作と主操作を分け、disabledでは全体透明度を下げずpanel/secondary text・点線境界を使用。checkbox無効accentもtheme secondary textへ接続。ライト/ダーク押下色をDomainとWPF theme Adapterへ接続し、フォーカス輪郭色が各画面面と3:1以上のコントラストを持つことをDomain testで契約化。非表示STAテストでresource反映を確認。Windows/Electron可視smokeはTheme選択・表示・永続化を確認 | disabled・hover・pressed複合状態の全描画、OS配色変更イベント、macOS/Linux実画面、支援技術による境界知覚 |
| 表示言語 | `interface_language`から日本語/English辞書を選び、初期HTMLの日本語UI文字断片258件すべてが対応する英語へ翻訳されることを実データ辞書で照合。動的UIの`project-ui.js`、`mcp-ui.js`、`openapi-ui.js`は状態文言・書式引数・入力データ非翻訳をNode testsで確認し、Windows可視English smokeで画面遷移・Session操作名・検索状態・削除dialog/statusを確認 | 動的Rendererの全状態を網羅する可視English操作、native dialogの各OS表示、macOS/Linux、実スクリーンリーダー |
| レスポンシブ実配置 | 実Electron Windowの通常/最小Window、会話/設定、折り畳み/展開/Session操作、dialog 8+2状態をDOM矩形とscroll寸法で監査。通常viewport1266×790 DIP、sidebar368 DIP、主領域830 DIP、gap20 DIP。最小viewport886×538 DIP、sidebar368 DIP、主領域450 DIP、gap20 DIP。document横overflowは両方0。通常sidebar scroll client/content 758/2207 DIP、最小506/2207 DIP。English 200%はviewport443×269 CSS px、stacked、sidebar395×107.6 px、scroll client/content108/2904 px、Project list345.3 px、展開export menu277.3 px、document435/435 px、Composer/submit間隔12 pxで非重複。閉Session行195.6 DIP、展開606 DIP | Windows可視smokeは合成ユーザーデータ。macOS/Linux、スクリーンリーダー実機、利用者調査、強制色は未確認。画像でなくDOM領域・矩形・scroll寸法を受入れ根拠とする |
| Project Quick Request | catalog保存、Open WebUI取込previewの取消、slash picker、型付き変数dialogの取消、値の下書き挿入と未送信、project rename後の保存状態をDomain/Application/Store/IPC testsと可視Windows smokeで確認。Msty取込後に同じ画面のproject別picker cacheへQuick Requestを即時反映し、取り込んだIDをComposer下書きへ挿入して会話未送信を検査するsmoke gateを追加。保存成功後の即時cache更新と保存失敗時のcache不変をRenderer handler契約testで確認。今回の全Node suiteは1,101件成功・失敗0・skip 0 | 今回追加したMsty取込からPickerまでの実Electron smokeはruntime起動前失敗で未実行。macOS/Linux |
| Project知識メモ編集・取込 | Knowledge note catalogをProjectから編集し、確認・編集・取消・明示保存を行う。Open WebUI `.md`/`.txt`/Knowledge ZIP/PDF、SillyTavern World Info JSON、Character Card PNG/JSON埋込Lorebookを同じreview/save画面へ候補追加する。ZIPは展開せず読み、World Info/Lorebookは候補と除外項目、PDFはページ根拠を表示する。 | Node全件テスト1,367/1,367（失敗0、skip 0）。Windows可視Electron smokeで合成Markdown・World Info・PDF・Character Card PNG Lorebookを確認・編集・保存・再読込。PNGからCRC検証済み`chara`/`ccv3`を実解析し、JSONカードを含むLorebook変換をDomain/Application/file adapter testsで確認。Windows source GUIと配布smokeで合成JSONカードの候補表示、取消後不変、review編集・保存・再読込を確認。native file dialog実クリック、実利用者データ、macOS/Linuxは未確認 |
| Project削除 | Rendererのプロジェクト操作 disclosure から対象名を含む確認dialogを開き、明示的な「プロジェクトを削除する」で実行。配下のリンク・特殊ファイル・稼働/復旧中Sessionを拒否し、workflow実行との競合を抑止する。 | Node契約suiteでStore、Filesystem、Application、信頼済みIPC/Preload、安全境界、確認UI、focus/取消/一覧更新を確認。Windows可視Electron smokeと実配布`Ataraxia.exe` smokeで取消/再表示/確定、target-only削除、Session解除、成功status、実ディレクトリ消失を確認。dialog実寸576×235.6 CSS px、viewport886×538内、Cancel/確定buttonは44 px高で非重複。各285 smoke検査成功。macOS/Linuxは未確認 |
| 回答改訂 | 可視Windows smokeで最新active candidateの操作、dialog初期focus、取消後の候補数不変とfocus復帰、Fake local completion、編集済み本文の保存、元Reporter回答保持、candidate metadataとcompleted snapshot参照をrename後再読込で確認 | 実local model品質・通信、snapshot failure画面、macOS/Linux |
| ローカルモデル比較 | 可視Windows smokeで最新完了回答から2 profileを選択、比較前cancelで保存状態不変、合成Completion2件の候補・個別snapshot保存、元active回答維持、比較候補へ切替後のsnapshot復元、元候補への復帰、Project rename後の永続化を確認。IPC/Application testsはprofileごとの失敗分離、中断、候補追記の信頼境界を確認 | 実KoboldCpp/実local model通信、profile timeout中の画面操作、実環境でのcancelとsnapshot保存失敗、macOS/Linux |
| 会話export | 可視Windows smokeと実配布`Ataraxia.exe` smokeでSession行から6形式を選びclipboardへコピーし、各形式を実際に保存してファイルを読戻す。JSONのsession ID、JSONLのquery本文、Training JSONLのmessage本文、Text/Markdown/CSVの会話本文が対象Sessionと一致することを確認。保存取消では既存Markdown内容が取消前後で一致し、取消statusを確認。保存先選択はsmoke専用一時領域を使用 | 利用者native file picker、既存ファイル上書き確認の対話、旧形式を含む会話import、macOS/Linux |
| 回答コードコピー | Windows可視Electron smokeでReporter回答のコードコピー操作を実クリックし、完全なfenceの本文だけがMain Process clipboardへ渡ることを確認 | macOS/Linux |
| 会話import | Windows可視Electron smokeと実配布`Ataraxia.exe` smokeで、Open WebUI JSONとChatGPT ZIPの複数会話選択を確認。ZIPの選択dialogを取消した際にSession一覧が不変であること、再度dialogを開いて指定した会話だけを新Sessionへ保存し、本文と`chatgpt_export_json` metadataを読戻すこと、別候補を作成しないことを確認。各形式とZIP展開のDomain/Adapter契約もNode testsで確認 | 利用者が選ぶnative file picker、実利用者のZIP archive、JSONLとAtaraxia/SillyTavern形式の実画面操作、LibreChatの実画面操作、macOS/Linux |
| Session固定・未読・アーカイブ | 固定と未読の行表示・アクセシブル名、Sessionを開いたときの既読化、アーカイブ欄への移動、検索結果への表示、復元後のactive欄、`updated_at`維持と既存status/priority/tag保持をWindows可視Electron GUI smokeと実配布exe smokeで確認。Domain/Store/Application/IPC/PreloadはNode suiteで検証。最近Session一覧は分類順・未固定既読の件数上限・Project/Session識別を検査し、選択項目の`aria-pressed`とテーマ描画を追加した | macOS/Linuxの実画面、現在のElectron runtimeで選択表示を再実行 |
| Session復帰点管理 | Windows可視Electron smokeと配布`Ataraxia.exe` smokeで、選択Sessionの復帰点作成・表示、復元確認の初期focusと取消後の会話不変、復元の確定、保存された会話entryと画面表示の本文一致、dialogを開き直してからの確認削除を実操作。今回の合成Sessionは10件のentryを復元。orphan blobが0件のcleanup無効・容量一致、合成orphan 1件の確認文・取消後保持・確定削除・0件への容量再読込・実ファイル消失を確認 | 実利用者Session、macOS/Linux、remote CI反復 |
| workspace文書の明示添付 | Windows可視Electron smokeでnative pickerから選択、相対path表示、送信後消去、会話依頼へのpath/hash保存、Fake Roleへの参照配送を確認。Node testsはworkspace境界・symlink・stale hash拒否、内部Role除外、IPC/Preload経路を確認 | 実利用者workspace、実モデル、macOS/Linuxのnative picker・画面 |
| Project/Session・会話・Workflow・コマンド承認 | 可視Windows smokeで作成、選択、依頼、Fake Role実行、Reporter表示、承認保存・失効・再承認、branch作成と保存を確認 | 旧GUI操作一覧全項目との照合、macOS/Linux |
| 実行中の依頼順番待ち | Node Domain/ApplicationをComposerの実行中Session Queue UIへ接続。Session別FIFO、追加・編集・取消・削除、完了後の成功/選択Session/下書き/Project dialog判定付き自動dispatchを実装。Windows可視Electron smokeで追加・編集保存・取消・削除、Workflow中のSession切替、成功後に次依頼が保存・完了してQueueが空になる経路を実操作。2026-12-11のGUI smokeは合格し、操作要素331件の現行未確認0、表示・有効31/31操作を確認。 | macOS/Linuxの実画面、Queue中の実添付bytes利用、CI反復結果 |

最新のElectron可視確認は機能対応台帳の証拠リンクを参照する。Node suiteの成功はここに列挙した可視操作以外の実画面受入れを意味しない。

### Electron実配置の回収

Windows可視Electron smokeでは、画面操作後の実Windowを通常寸法と最小対応寸法へ変更し、viewport・device scale factor・document client/scroll寸法、`main`・Project領域・会話領域・履歴・Composer・送信buttonのDOM矩形と可視状態を記録する。document座標はscroll offsetを加えて復元し、viewport内座標も併記する。内側スクロール領域についてもclient/scroll寸法とscroll位置を回収する。これによりスクロール中の座標を文書内配置と誤認せず、横overflow、文書外への配置、領域順序、Composerと送信操作の重なり、見切れ領域のスクロール経路を判定する。設定画面も別状態として通常・最小Windowで実測し、検索、表示設定、モデル設定、生成parameter JSONの可視矩形・横幅・縦順・モデル設定領域内への収まりを検査する。必要な場合はElectron `webContents.capturePage()`で同じ実寸法の描画も一時回収する。

さらに、smokeが開いた全`details`を一時的に閉じた実画面を通常・最小寸法で計測し、初期折り畳み状態と操作stress状態の配置を分離する。折り畳みサンプルでは全開示領域が閉じていることを判定し、展開状態ではどの`summary`が開いていたか、Project sidebarのscroll位置も記録する。`styles.css`のmedia queryに従い、CSS viewport幅55rem以上ではProject sidebarと作業領域を左右に配置し、それ未満では縦配置とする。実測矩形からモードごとの隣接、読み順、スクロール経路を判定する。設定の展開領域とJSON parameter入力は同じ設定領域内に保ち、実測幅が利用可能幅に対して極端に狭い場合も不備とする。各寸法で実測するため、ソース上の想定だけでレイアウト妥当性を判断しない。

2026-12-07、旧実測で通常幅でもProject一覧が文書上部を大きく占め、会話欄が一列の後方に置かれていたため、Electron実装を左右ペインへ変更した。広いWindowはProject sidebarと会話/設定を同時表示し、狭いWindowは縦配置へ戻す。sidebarは画面高を上限に独立スクロールする。DOM読み順はProject、主作業領域を維持する。Node配置test 7件と全Node suite 765件中764件成功・0失敗・1 skipを確認したが、変更後のWindow実座標・capturePage画像はElectron runtimeがWindow生成前に終了したため未取得である。よってこの変更の画面受け入れは保留し、初期・折り畳み・部分展開・stressの4状態および最小幅を可視Electron smokeで再計測する。

2026-12-07の操作stress状態では通常Window 1280×852 DIP／viewport 1266×788、最小指定900×600 DIP／実Window 900×602 DIP／viewport 886×538を取得した。どちらも横overflow、文書外配置、主要領域の順序逆転、Composerと送信buttonの重なりは検出されなかった。文書高は4089 DIP、Project一覧高は約1671 DIP、会話領域は文書y=2726 DIPから始まり、Composerはy=3055 DIPにあった。この値はsmokeでSessionや各種詳細操作を展開したstress状態の実測であり、初期・折り畳み状態や典型的な利用者データの配置を代表するとは限らない。通常状態・部分展開状態の縦移動量と画面優先順位は追加確認が必要である。回収したPNGとJSON証跡は確認後に整理した。macOS/LinuxのWindow寸法・実描画と支援技術での検証は未確認。

2026-12-07追記：文章補完は選択中のloopback modelへ現在の下書きのみを送信する。Windows可視Electron smokeで候補dialogの表示・編集、破棄後の下書き保持、下書き変更時のstale候補破棄、確定後の下書き追加、会話の未送信、依頼本文のみの合成要求を確認した。（当時の実行証拠ファイルはローカル削除済み）。実モデル通信・品質、macOS/Linux画面は未確認。
補完のloopback実HTTP統合smokeではIPv4 127.0.0.1のNode listenerへcompletion Adapterから1要求を送り、下書き限定・資格情報headerなし・stream無効・候補読戻しを確認した。（当時の実行証拠ファイルはローカル削除済み）。Node 22.15.0。外部通信は行っていない。
Session行の配置監査追記（2026-12-07）：Project/Session一覧は先頭Session行全体と、行内の表示中button・select・summary各操作のDOM矩形を実Windowから回収する。行内包含、値の欠落、操作同士の重なりを検証する。layout auditは10件。Electron runtimeがWindow生成前に異常終了するため実矩形採取は未確認であり、実画面による行高・折返し・操作密度の評価はsmoke再開後に行う。

同日追記：Session行の初期表示を圧迫していた管理操作を標準`details`の「その他の操作」へ集約し、会話選択・状態・優先度を行の主操作として残した。GUI smokeは初期折り畳みとsummaryによる展開、操作表示を受け入れ項目に含めた。今回のElectron runtimeはWindow生成前に異常終了するため、行高短縮と実操作は未確認。

Electron実配置の切り分け追記：Electron実行ファイルと最小合成App root（ソース・設定・locale・画像資産・既定promptを含む）をCドライブの専用GUID領域へ複製して同じsmoke経路を試したが、Window生成前に終了コード2147483651となった。Fドライブ配置は単独原因ではない。所有marker、専用領域、reparse point不在、process終了を確認して合成rootを削除した。実Windowの寸法・配置・画像は依然未回収。

Session行のcompact実配置追記：通常・最小Windowそれぞれで、行の管理操作を閉じた状態と開いた状態を別サンプルとしてDOMから測る。閉じた行は会話選択・状態・優先度・開示summaryの4操作だけを表示し、行高が展開時より25%以上小さいこと、展開時に操作矩形が増え、各矩形が行内で重ならないことをlayout auditで判定する。これにより「コンパクトにした」というソース上の構造ではなく、実行時に得られる行高差と操作配置を受け入れ条件にする。`npm test` 787件中786成功・0失敗・1 skip、layout audit 11件成功。更新後のElectron GUI smokeはWindow生成前に終了コード2147483651となり、実寸計測と画面描画は未確認。


2026-12-07 ダイアログ配置追記：拡大Composer以外のHTML dialogにviewport幅・高さ上限と内部scrollを設け、長い内容から確定・取消操作へ到達できる設計とした。CSS契約testは2件成功。通常・最小Windowで開いたdialog本体と主要操作のDOM矩形、scroll寸法による実測が必要だが、Electron runtime異常終了により未回収。CSS契約testの成功を実画面の適合とは扱わない。


同日追記：HTML dialogの実配置監査をsmokeへ追加した。Sessionタグ編集dialogを通常・最小Windowで開き、実矩形、client/scroll高さ、取消と保存の個別到達性を回収してauditする。正常・viewport外・サンプル欠落の合成audit 3件は成功。Electron runtime異常終了のため、この実配置サンプルはまだ取得されていない。


2026-12-07 GUI言語棚卸し：仕様は interface_language にJapanese/Englishを定義し、両locale辞書を提供する一方、Electronの固定 ja.json 利用と日本語直書きのRenderer/HTMLにより英語設定が画面全体へ反映されない。Session role表示名のlocale選択は修正済み（domain 2件）。GUI全体の文言、動的操作、英語表示の実画面検証は未完了のため、言語対応の受入れは停止中。
同日追記：Rendererは信頼済みIPCからinterface_languageに対応したlocale辞書を取得し、初期HTML text nodeとplaceholder/title/aria-labelのうちlocale辞書に一意一致する文言を翻訳する。HTML lang属性と絵文字分類名もlocaleに従う。英語補完辞書を初期HTMLとOpenAPI設定UIの固定状態表示にも渡し、件数表示を含め英語化する。ユーザー入力・会話本文・サーバー由来の値は翻訳しない。一時棚卸しでは静的HTMLの日本語断片288件中66件のみ既存en辞書と一意に対応した。残るHTML・その他の動的Renderer文言および英語実画面は未確認。
英語UI追記：主要な初期画面・修復/破棄確認・検索・Composerの未収載文言を補完locale辞書で翻訳する。単純なタグ除去によるHTML text fragment走査では、重複除去後253件すべてがja/en共通辞書または補完辞書で解決する。属性のうちplaceholder/title/aria-labelも日本語値を棚卸しし、対応辞書を追加した。これはHTML構造・DOM・描画を実体化した確認ではなく、動的に生成される文言や可視英語画面の確認は未完了。

同日追記：MCP設定のBearer/OAuth状態、tools/resources/promptsの取得・実行結果とOpenAPI設定の資格情報・操作結果に選択localeの翻訳関数を接続した。固定件数表示も書式化し、ツール結果JSON、サーバー/操作名、説明、ユーザー入力はそのまま表示する。Project/Session画面などの単純な固定 `textContent` 代入にも選択localeの翻訳関数を接続した。辞書解決testはMCP/OpenAPIで通過し、Project画面は翻訳関数の接続までを静的照合した。Project画面の辞書未収載文言と補間付き動的文言、HTML全体の網羅、英語実画面と実配置は未確認。Electron GUI smokeはWindow生成前に2147483651で終了するため受け入れ確認を停止している。
同日追記：主要会話操作（依頼から分岐、追加質問候補、回答改訂、読み上げ、お気に入り、回答選択）とローカル翻訳の状態表示に英語補完を追加し、辞書解決testを追加した。Project/Sessionの固定文言は翻訳関数を通し、補間付き表示の書式化tagも追加した。英語実画面と配置描画は引き続き未確認。
同日追記：Quick Request管理・保存・取込確認、モデル比較の選択/中止/実行、回答改訂の保存結果を英語補完辞書へ追加し、選択localeで解決される回帰確認を追加した。モデル設定、profile管理、インポート、音声/Web操作の固定表示と主要な補間付き状態表示も辞書へ接続した。未収載の動的表現がないことは未証明であり、今後も翻訳呼出しと補間templateを監査する。
同日追記：表示/テーマ設定、Session・Project操作、補完候補、Quick Request、会話の一時/side chat、文書取込、モデル接続・KoboldCpp・プリセット、profile選択、会話取込、音声文字起こし、Web検索・ページ表示に関する固定状態文言を英語補完辞書へ追加した。辞書検査ではProject UIの252個の固定翻訳呼出しが全て英語文言へ解決し、単純抽出できたHTML text fragment 253件とplaceholder/title/aria-labelも全て解決する。補間付き文言は値を翻訳から分離する書式tagを導入し、主要状態表示を辞書化した。ネストしたTemplate全件の独立検査と英語実画面は未確認。
同日追記：ネストtemplate監査で固定UI片を含む選択中model、PID、参考文書数、Session tag、個人メモリ件数、Web検索件数をlocale書式tagへ接続した。値は差込み後にのみ結合し、会話本文、メモリ値、URL、ページ本文など外部/利用者データは翻訳しない。Project UIで`.textContent`へtemplate literalを設定する箇所がすべて書式tagを経由することを回帰testへ追加した。複雑にネストした表示templateと可視英語画面は引き続き未確認。

同日追記：設定検索の「該当する設定を表示しました／ありません」通知も選択localeの翻訳関数を通すようにし、見つかった場合・見つからない場合の表示値を操作契約testで確認した。静的監査で発見した動的表示の追加漏れを修正したが、Electron実画面・実配置の受け入れはruntime起動失敗により未完了。

同日検証：設定検索test 6件成功、`npm test` 806件中805成功・0失敗・1 skip。`npm run smoke:electron` はWindow生成前に終了コード2147483651で失敗し、今回の更新後も実DOM矩形・スクリーンショットを取得できなかった。実配置の妥当性判定は保留。

2026-12-07 テスト失敗の原因調査と実配置再確認：Renderer初期化がIPCから返らない`localeData.translate`関数を参照していた。locale辞書からstatic document localizerが返す翻訳関数を受け取り直し、翻訳ボタンのDOM要素と関数の名前衝突も解消した。回帰testは修正前に失敗することを確認してから通過させた。標準sandboxではElectronがWindow作成前に`2147483651`で停止したが、許可済みのWindows GUI smoke実行環境では同じsmokeが完走し、環境境界の失敗と製品側Renderer契約違反を切り分けられた。

同じ調査で、Session管理操作の`details`は閉じた状態でもCSSの`display:flex`がブラウザー既定の非表示を上書きし、子操作が描画されていた。閉状態の主・入れ子detailsを明示的に隠し、テストで実コントロール矩形を検証する。スモーク検証側では設定画面にComposerの可視性を誤要求する条件、巨大なJSON出力で先頭を切り落とす上限、通常画面と設定画面の領域順序混同、内側スクロール可能なProject一覧を文書外要素と誤判定するaudit条件も修正した。

最新の実Electron計測では通常Window（1280×852、viewport 1266×788、split）と最小Window（900×602、viewport 886×538、stacked）の会話・設定8状態、Sessionタグdialog 2状態の実DOM矩形を採取し、layout auditとdialog auditは全て有効だった。document横幅は通常1251/1251 DIP、最小871/871 DIPで横overflowなし。通常のProject一覧は内側scroll領域（clientHeight 756、scrollHeight 2612）に収まり、最小Windowは縦積みで文書スクロールを使う。Session行は操作を閉じた状態で通常約297 DIP／最小約151 DIP、展開時に通常約707 DIP／最小約297 DIP。2つのdialogはいずれも内容scrollなしで取消・確定操作へ到達可能だった。当時の採取データと画面画像は確認完了後にローカルから削除し、現在の反復結果はCI Artifactで管理する。画像は破損設定の修復通知を含むsmoke途中の状態であり、初期画面の視覚デザインを評価する基準画像とは区別する。

同日最終検証：`npm test`は811件中810成功・0失敗・1 skip。Electron可視GUI smokeは全操作と実配置auditを通過。変更したJavaScriptの`node --check`と`git diff --check`も成功。標準sandbox内でのElectron起動自体はホスト制約により未確認のままであり、GUI smokeの実測は許可されたWindows実行環境で得た。

2026-12-07 UX・遷移・実配置追記：GUI設計資料は要求ではなく、HCI/Norman/Nielsen/Gestalt/入力到達性/適応配置の評価観点として適用した。合成Windows smokeで、最小Windowの縦積みProject欄が約1,580 DIP、会話領域開始が約1,967 DIPとなり、通常Windowでは送信buttonが入力欄より約824 DIP下にある問題を回収した。Project欄を40vh上限の内部scroll領域にし、keyboard helpを折りたたみ、入力欄と実行buttonを一つの二列Composerへまとめた。修正後の最小WindowではProject欄約215 DIP、会話領域開始約469 DIP、通常Windowでは入力欄y≈543～655 DIP・送信button y≈611 DIPで隣接。JSON修復完了statusから絶対パスを除き、Session選択後は初期案内を隠す遷移を実画面smokeで確認した。layout auditはviewport高制約、scroll枠を含む領域順、送信操作との近接を要求する。

実画面の検査は合成データを使った専門家レビューであり、利用者参加のユーザビリティ調査ではない。スクリーンリーダー実機、200% zoom/強制色、英語実描画、macOS/Linuxは未確認。最新の通常・最小Window 8状態とタグdialog 2状態の証跡をevidence retention manifestへ登録する。

同日確認：`npm test`は818件中817成功・0失敗・1 skip。`pwsh -STA -File .\tests\run_tests.ps1 -Suite presentation`とその非表示STA WPF操作確認は98件成功・0失敗。GUI smokeは全操作・会話/設定8状態・dialog 2状態の配置auditが有効。最終smoke JSONには両auditの合否を保存し、8画像とowner markerをCIのrun単位Artifactで反復結果を確認する。JavaScript構文、JSON構文、`git diff --check`も成功。

狭幅配置の追加実測：split breakpointを70remから55remへ変更。最小Window 900×602のviewport 886×538 DIPで、実DOMのProject欄368 DIP、主領域450 DIP、会話Panel x=404 DIPを確認し、8状態すべてのlayout auditが有効だった。document幅がviewportを越えず、Composerと送信buttonの矩形が隣接・非重複であることを算出検証した。Stacked高さ制限の負例は860px viewport fixtureに分離し、狭幅split化後も回帰検査を維持。最小幅の画面画像は視覚的な崩れ有無の補助確認にのみ使った。最新証跡JSONと8画像/owner markerは作業後に削除。フルNode suiteとpresentation/STA suiteはこの追記後に再実行する。

Session検索のlocale回帰追記：検索完了件数と一致なしの状態を日本語で直書きしていた。英語fallback辞書に `{0}`・`{1}` 件数templateと0件文言を追加し、Rendererを書式化translatorへ接続。ja/en辞書と実Renderer呼出しを照合するlocale testは修正前に失敗し、修正後に成功した。実Electronの英語localeでこの検索経路を描画するsmokeはまだ追加しておらず、動的英語画面の実描画全体は未確認。

MCP/OpenAPI server選択肢のlocale確認：無効serverへ付けるUIラベルだけを翻訳し、server名を保持する契約を回帰testで確認。英語ラベルと両Renderer接続を調べるtestは修正前に失敗し、修正後に成功した。英語localeでの実Window選択肢表示は未確認。

Session flag locale確認：固定/解除、既読/未読、アーカイブ/復元の各操作名と保存後statusを英語辞書へ追加し、実Rendererの選択・成功通知がlocale経由であることを確認した。全6操作ラベルと6通知を扱うtestは修正前に未訳項目で失敗し、修正後成功。実Electron smokeでのSession flag操作は日本語環境では以前から確認済みだが、今回の英語locale描画は未確認。

MCP確認dialog/Resource URIのlocale確認：日本語固定だった確認項目見出しとresource URI見出しをformatUiへ接続し、server/tool名・説明・URIは値のまま保持するテストを追加した。外部値に波括弧を含む場合もtemplate formatterの値として保持される契約を確認。英語locale実画面は未確認。

同追記後の検証：locale regression test 15件、フルNode suite 824件中823成功・0失敗・1 skip。Electron可視GUI smokeはSession検索・MCP/OpenAPI設定・Session管理を含め完走。Presentation/非表示STA suite 98件成功・0失敗。

英語locale可視smokeを追加：既存の日本語全操作smoke完了後、合成user-dataのinterface_languageだけEnglishへ切り替え、別Electron Windowを最小900×600で起動する。DOM上のHTML language、設定ボタン、Session検索の一致/0件、Session flag操作名、実矩形と文書横幅を確認する。最初の実測で検索結果は「61 projects and 5 sessions」だったが、Project list直属行は1件。子孫要素をProject rowとして数える探索を直し、UI smokeで件数1と実Session件数5が一致することを確認した。検索結果の単複表現は専用testで4通りを検証する。配置値はviewport 886×538 DIP、Project欄368 DIP、主領域450 DIP、領域境界x=384～404 DIP、document横幅871/871 DIPでsplit表示。Session flag保存後の英語statusはtranslator経路testで検証する。英語localeの他の動的UI・MCP/OpenAPI disabled optionの実画面状態は未検証。

## 2026-12-08 英語locale・実配置の再確認

英語localeを使うElectron可視smokeを再実行し、成功証跡 `当時の一時smoke JSON` を登録した。検索状態は `1 project and 5 sessions match.` で、直属Project行1件・そのSession5件と表示値が一致する。配置はviewport 886×538 DIP、Project欄368 DIP、主領域450 DIP、領域間隔20 DIP、document幅871/871 DIP。layout/dialog auditはともに有効で、通常・最小Windowの8状態とタグ編集dialog 2状態を実DOM矩形・scroll寸法で確認した。画面画像は確認完了後に削除し、受入れ判断は領域寸法、順序、重なり、到達性およびscroll関係による。`npm test`は828件中827成功・0失敗・1 skip。Presentation/非表示STAは98件成功・0失敗。

## 2026-12-08 動的アクセシブル名の英語表示

ソース棚卸しで、Project/Session行、会話の分岐・お気に入り・改訂・コードコピー、参考文書操作などの動的 `aria-label` が日本語固定になっていた。操作表示テキストが英語でも支援技術へ渡す名前が日本語のままになるため、状態語とUI説明だけをlocale辞書経由にし、Session名・Project名・本文断片・ファイルパスは利用者データとして保持する。欠落辞書を検出する回帰testを先行させて失敗させ、辞書追加と実Renderer配線後に通過させた。

English localeの実Electron smokeで生成済みARIA属性も確認した。Session名 `New session`、`New session status`、Project workflow名 `Enable the Core workflow for Smoke-e535e409-Renamed` を回収し、UI由来の日本語が残らないことをassertする。smoke証跡 `当時の一時smoke JSON` のlayout/dialog auditは両方有効、画像8枚とowner markerを作業後に削除した。`npm test`は829件中828成功・0失敗・1 skip、Presentation/非表示STAは98件成功・0失敗。

Session分類メニューの英語描画確認：状態・優先度optionが日本語直書きだったため、locale適用前の状態optionを検出するtestを先に失敗させた。ja/en辞書の正準語（未着手/待機中など）を使い、未設定は補完辞書へ `Not set` を追加した。Session metadata value自体は不変。更新後のEnglish Electron smokeで全optionを実DOMから回収し、状態6項目（Not set、Backlog、To do、In progress、Waiting、Done）と優先度5項目（Not set、Urgent、High、Medium、Low）を確認した。同じ実行でARIA名3種・検索件数1/5・layout/dialog auditを確認。証跡 `当時の一時smoke JSON` と8画像/owner markerを作業後に削除。全Node suiteは830件中829成功・0失敗・1 skip、Presentation/非表示STAは98件成功・0失敗。

200%表示倍率のレスポンシブ確認：実Electronの最小Windowを200%へ拡大し、viewport 443×269 CSS pxに縮小した条件をDOMから計測した。Gridはsplitからstackedへ切り替わり、sidebar幅395px、main幅395px、領域間隔20px、文書横幅435/435px。sidebar下端からprimary上端へ20px空き、Composer textareaから送信buttonへ12px空き、両操作矩形は非重複。縦方向は1917/269pxの文書scrollを必要とするが、document内で移動できる。`layoutMode`・scroll・包含・矩形演算を合格基準とし、画像を判定根拠にしない。証跡 `当時の一時smoke JSON` と8画像/owner markerは作業後に削除。

書き出しメニューのlocale・200%配置追記：Session行で書き出し詳細を開くと、200%表示のviewport 443pxで文書幅が838pxへ広がる不具合を実Electronから検出した。Project一覧、行、Session領域、書き出しdetailsのmin-content幅が親領域を押し広げていた。各Grid/Flex領域へ`min-width:0`を設定し、書き出しmenuを親幅内で縮小可能にした。200%再測定ではdocument 435/435px、sidebar 395px、Project list/行345px、書き出しmenu277pxで親領域内に収まり、行はscroll領域内にある。Composerと送信操作は12px隔たり、非重複。これにより閉状態だけでなくEnglish export menu展開状態のoverflowも受入れ対象になった。

同smokeのEnglish export optionはJSON、JSONL (Ataraxia)、Training JSONL、Text、Markdown、CSVの6件で、形式IDを変えずUI名をlocale化した。状態/優先度選択肢11件、動的ARIA名3種、検索件数1 project/5 sessions、通常・最小8状態layout audit、dialog 2状態auditも成功。証跡 `当時の一時smoke JSON` と8画像/owner markerは作業後に削除。

## 2026-12-08 MCP/OpenAPI dialog・focus再検証

通常Window viewport 1266×788 DIPでMCP OAuth解除dialogを計測。共有幅規則適用前は幅1108 DIPだったが、適用後は幅576 DIP、dialog矩形x=337.3–913.3、y=265.2–522.8へ縮小。MCP tool確認dialogも幅576 DIPとなり、取消/確定各button高44 DIPとdialog内の包含を実DOMから確認した。

最小Window viewport 886×538 DIPではOAuth解除dialogが576×209.8 DIP、OpenAPI資格情報削除dialogが576×182.6 DIP。両方の取消/確定button矩形を回収し、viewport・dialogの境界内にあることを数値で検査。取消時はOAuth接続またはOpenAPI資格情報が保持され、成功時には無効になる起点buttonへ戻らず、OAuthはServer選択、OpenAPIは認証scheme欄へfocusする。OpenAPI削除後focusとMCP OAuth解除後focusは実Electron GUI smokeの受入れ条件になっている。

同smokeのmedia操作前提に対象Session選択完了の待機が不足していたため、対象ボタンの `aria-pressed=true` とComposer有効状態を確認してから実行する。修正後はimage caption、音声文字起こし、明示的挿入を含むGUI smokeが通過。現在のNode suiteは839件中838成功・0失敗・1 skip。実MCP/OpenAPI endpoint、macOS/Linux、スクリーンリーダーと利用者参加評価は未確認。

MCP tool/OAuth解除/OpenAPI削除のdialogに見出しと説明文を関連付ける `aria-describedby` を加え、MCP tool引数JSONの名前も補った。DOM smokeは実際に開いたdialogの参照属性を確認する。英語localeの静的UI検査で引数ラベルの補訳漏れが一度検出され、`electron-ui-static-en.json`へ文言を追加して全suiteを通過した。参照関係のDOM確認は支援技術の実読み上げ試験を代替しない。

最終個人Parameter presetの削除後は、起点の削除buttonが無効化されるため、削除成功後に有効なpreset選択へfocusを移す。実GUI smokeは削除後の`activeElement`と選択欄の有効状態を検査し、内蔵presetへの自動fallbackも既存条件で継続確認する。

## 2026-12-08 実寸監査の可読性とSession行密度

最新のWindows/Electron smoke結果は250のGUI状態検査に失敗なし、通常/最小Windowのlayout auditとdialog audit成功。通常viewport 1266×790 DIP、最小viewport 886×538 DIPでdocument横overflowは0。Session行の選択buttonを全幅、状態/優先度を2列、追加操作summaryを全幅とする領域Gridを適用し、閉状態の行高は通常/最小とも296.9 DIPから195.6 DIPへ縮小した。閉状態の操作は4つ、詳細操作を開いた場合は14個で、矩形の包含・相互非重複を確認した。レイアウトテストは閉状態240 DIP上限も検査する。

200% zoom smokeの実測JSON未転送を回帰testで検出し、English locale smoke結果からviewport 443×269 CSS pxでの数値を本結果へ伝搬させる。sidebarは395×107.6 pxで、内部scroll client 108 px/content 2904 px、`overflow-y:auto`。Project list幅345.3 px、展開export menu幅277.3 px、document client/content幅435/435 px。Composerとsubmitは上下に12 pxの間隔があり重ならない。従来はこの状態も合否判定だけで詳細座標を取得しにくかったため、以降の実配置レビューではこの数値reportを参照する。

成功時smoke出力を短くして、操作チェック数・失敗名、領域矩形、内部scroll、dialogボタン矩形を表示する。200%測定は合否だけでなく一時evidenceにも保存する。今回の`npm test`は842件中841成功・失敗0・skip 1、変更後の可視Electron GUI smokeは成功。画像caption経路で1回結果未表示を観測後、失敗時のRenderer status診断を加え、同一GUI smokeは以降複数回成功した。原因はまだ再現できていないため、確定した修正済み不具合として扱わない。測定証跡と合成データはsmoke runnerが所有規則に従って整理した。

200%表示で展開したSession行も実ElectronのDOM矩形から監査する。viewport 443×269 CSS pxで行311.3×1008.9 px、操作要素26件を回収し、Session行への包含と操作矩形の相互非重複を確認。行の縦方向はsidebar内部scrollで到達し、scroll containerのclient/content寸法は別途監査する。画像比較ではなく、包含・重なり・領域幅・scroll関係を合否根拠にする。最新Node suiteは843件中842成功・0失敗・1 skip。Electron GUI smokeは成功。PowerShell suiteに残っていた診断テストの移行漏れを更新し、旧PowerShell実装参照からElectron/Node経路・機微情報除外契約を確認するテストへ移行。PowerShell全suiteは392成功・0失敗。

sidebar内の操作がscrollによって画面上へ到達できる条件も測るよう変更した。200%表示のviewport443×269 CSS px、sidebar scrollportは387×108 px、scroll rangeは0～2796 px。26操作すべてについて、矩形高さがscrollport内へ収まることと、実在scroll範囲に操作全体を含める位置があることを計算で確認する。実DOMでは先頭操作がscrollTop1141.7でy=234 px、末尾操作が2080.7でy=233.9 pxとなり、scrollport内へ全体が入った。操作のbaseline座標とscrollTop差分から期待yを再計算し、scroll後の実測矩形との一致も検査する。画面画像を到達性の根拠に使わない。更新後Electron GUI smokeは250項目成功、配置・dialog audit有効。

最近Session一覧の操作経路も実DOMで再確認した。smokeが閉じた`details`内の子buttonを直接`.click()`していたため、summaryを利用者が見つけて一覧を開けるか、対象Sessionを選べるかは確認できていなかった。summaryをsidebar scrollport内へ実際にスクロールし、クリック時の矩形とscrollTopを記録してから展開する。今回のviewportは1266×790 DIP、sidebar scrollportは353×758 DIP。summaryはクリック直前にx=37～348.3、y=0.4～37.7 DIP、scrollTop=720.7で領域内に収まった。展開後の選択buttonはx=37～348.3、y=0.4～44.4 DIP、高さ44 DIPで、Project名とSession IDの一致、および選択後のactive状態も確認した。smoke reportへsummaryのクリック時実矩形・到達判定を追加し、到達できない状態は合格にしない。変更後のWindows Electron GUI smokeは250検査成功、配置・dialog監査成功。`npm test`は844件中843成功・0失敗・1 skip。実支援技術読み上げ、macOS/Linux、利用者参加評価は未確認。

会話export結果statusのlocale漏れを修正した。ファイル保存成功・取消は日本語直書きで、失敗だけが英語辞書にある状態だった。修正前に書式付き成功通知と取消通知のlocale testが失敗することを確認し、両文言を英語補完辞書へ追加、Rendererの成功を`formatUi`、取消を`translate`へ接続した。Session名とファイル名は利用者データとして補間値のまま保持する。更新後`npm test`は845件中844成功・0失敗・1 skip。Windows Electron GUI smokeは250検査成功で配置・dialog監査有効。別WindowのEnglish locale smokeでもSession行からJSON保存を操作し、保存後statusが`Saved the conversation “New session” to New session.json.`となることを確認した。保存取消の実画面操作は未確認。

保存取消もSession行から検証するよう拡張した。smoke専用の保存先選択をMarkdown形式でcancelさせ、Rendererのボタン操作後に取消statusが表示され、buttonが再有効化し、取消前に保存済みの形式別Markdownファイル内容が保持されることを確認した。English locale smokeでも取消statusと取消前後の対象内容保持を確認した。取消を表す`null` destinationのadapter testは修正前に`path.dirname(null)`例外となり、修正後はpath検査・書込みなしで正常に取消を返す。Windows/Electron smokeは251検査成功、配置・dialog監査成功。更新後`npm test`は847件中846成功・0失敗・1 skip。これはnative save dialogの実機表示・キーボード取消の検証ではなく、OS境界Adapterの返却状態からUIへの伝搬確認である。

2026-12-08 OpenAPI設定保存の受入れ経路を補強。従来のsmokeはsubmitイベントを手動発火し、保存buttonと必須入力検証を迂回していたため、実button clickに変更。空のrequired textareaを送った直後にstatusが保持されること、JSONを入力した実click後に保存statusと永続設定を確認する。修正前に契約testが失敗、修正後に成功。可視Electron smokeは254検査成功。通常/最小Window・English 200%のDOM実配置、領域関係、内部scroll、dialogの矩形監査はvalid、横overflowなし。Node suiteは852件中851成功、失敗0、skip 1。実endpoint・native picker対話・他OS・実支援技術は未確認。

2026-12-08 OpenAPI操作実行・Web検索設定保存・Web検索のsmokeも、submitイベント手動発火を実button clickへ変更。契約testは修正前失敗、修正後成功。続く可視smoke初回では画像captionが未表示となった（画像操作status空、音声・マイク成功）。Session行の選択反映後も`#media-tools`とcaption buttonが無効な間にsmokeがclick可能だった競合を原因として特定し、双方の有効化を待つように修正。修正後Windows可視Electron smokeは254検査成功。通常/最小/English 200%実DOM配置、scroll、dialog監査はvalid。実OpenAPI endpoint・native picker対話・他OS・実支援技術は未確認。

2026-12-08 Quick Request管理フォームの保存smokeも、手動submitイベントを動的に生成された実保存buttonのclickへ変更。required JSON配列を通したRenderer statusとIPC保存後の永続状態を確認する。変更前契約testは失敗し、変更後成功。可視Electron smokeは254項目成功、配置・scroll・dialog監査はvalid。

2026-12-08 Temporary chatとside chatの送信smokeを、`requestSubmit()`によるform送信から実際の送信button clickへ統一した。入力・送信・返信表示と保存会話不変を可視smokeで確認。契約testは修正前失敗、修正後成功。Windows GUI smokeは254項目成功し、通常/最小/English 200%のDOM配置・scroll・dialog auditもvalid。

2026-12-08 主画面と設定画面へ実際に遷移し、表示中の操作要素のaccessible nameが空でないことをDOMから監査するsmokeを追加。主画面69要素、設定画面143要素、無名要素0。設定画面を閉じて主画面へ戻ることも確認する。実Electron smokeは255検査成功。DOM監査は実スクリーンリーダー読み上げの代替ではなく、支援技術実機・macOS/Linux・利用者参加評価は未確認。

同監査をDOMに生成済みの閉じたdetails/dialog内操作へ拡張。可視の主画面69件・設定画面143件に加えDOM内全445操作要素で名前欠落なし。表示中とDOM内全体の母数を分けてsmoke報告する。

## 2026-12-08 計算済み配置規則・テーマ色の追跡

配置の証拠は画面画像より実Electron Window/viewport、DOM矩形、scroll寸法、CSSOMの計算値を優先する。通常/最小WindowのsampleにworkspaceとComposerの計算済み`display`・`grid-template-columns`を含め、split/stacked breakpointおよび狭幅Composerの列数規則と照合する。CSS Grid列数が実配置モードと異なるfixtureを監査が拒否すること、Electron実測コードが規則値を収集することをNode testで確認した。layout audit 21件は成功。今回のElectron runtime起動失敗により、更新後の実Window値は未回収のため、今回変更後の描画受入れは未確認である。

ライト・ダーク両テーマの可視control/placeholderに加え、本文・見出し・説明・label等の可視text nodeを監査する。通常文字は4.5:1、大文字は3:1とし、診断にテキスト本文は含めない。lightを明示適用して主画面と設定画面を測り、次にdarkを適用し、終了後に初期の選択・解決テーマ・主要palette tokenを復元する契約へ変更した。テスト契約を修正前に失敗させ、更新後Node suiteは861件中860成功・失敗0・skip 1。暗色選択後もroot palette tokenがdarkである一方、以前のsmokeは一部control背景をlight drawer相当として報告している。失敗診断には要素/祖先の計算背景色、drawer token、`color-scheme`、背景画像を含める。本ターンのElectron GUI smokeと最小runtime smokeはいずれも終了コード`2147483651`で起動trace/可視Window前に停止した。GUI側のstdout/stderr、Chromiumログ、アプリ起動ログは空だった。したがってdarkの背景不一致原因・light/darkの実Renderer色・全文字監査件数は未確定で、GUI受入れは未完了。実支援技術と利用者参加評価も未確認である。

危険操作の通常・hover・押下色についてはCSSの実宣言からRGB値を読み、WCAG比を計算するNode regressionを追加した。白文字/背景比は通常7.93:1、hover6.22:1、押下10.07:1で全状態4.5:1を満たす。Node suite 862件中861成功・失敗0・skip 1。これは固定危険buttonのCSS契約であり、実Rendererの描画確認を代替しない。

動きを減らす設定を有効にしたときのスクロール移動経路も確認した。smoothを使う製品処理は設定検索と新規応答後の会話自動追従だけで、双方ともreduce-motion時はinstantへ切り替える。自動追従側に回帰testが無かったため操作契約を追加し、UI階層test 5件、Node suite 863件中862成功・失敗0・skip 1。実Windowでのアニメーション知覚はElectron runtime起動不能により未確認。

Session状態smokeの`openSessionActions`が`details.open = true`で管理操作を直接表示していた。アーカイブ復元でも、閉じたアーカイブ一覧の中に隠れたSession操作を直接探してclickしており、利用者が押す開示summaryを通らないことを契約testで修正前に再現した。別経路のEnglish locale smokeにもSession管理とexport menuの`open = true`が残っていたため、summary経由を強制する契約testを追加し、修正前に失敗させた。両経路でSession summary、アーカイブsummary、export summaryを実際にclickする。

追加のaccessible name監査で、「その他の操作」summaryが行をまたいでも同名になる問題と、アーカイブ一覧summaryが閉状態を前提に「開く」と命名される問題を確認した。Session名を含む操作名、Project名を含み状態依存の命令形を使わない一覧名へ変更し、English locale smokeの実DOMで値を照合する。旧locale entryは削除した。実Electron smokeは256検査成功、全Node suiteは866件中865成功・失敗0・skip 1。実支援技術と参加者の評価は未確認。

Project既定プロフィールsmokeが閉じたdetails内のselectと保存buttonを直接操作していた。契約testで実summary操作、select/saveのscrollport到達性、実DOM配置を修正前に失敗させて検出した。修正後、Projectプロフィール操作3件をsidebar内へscrollして実測し、sidebar 353×756 CSS px・文書高1613 px、全操作が到達可能、select/saveはdetails内包含・非重複となった。保存後scrollTop 748を復元。選択・保存と永続化も同じ可視GUI経路で確認し、全Node suiteは868件中867成功・失敗0・skip 1、Windows可視Electron smokeは258検査成功。全操作棚卸しは継続中。

全Node suiteは866件中865成功・失敗0・skip 1。低整合性ホストからのElectron起動は2147483651で即時終了したが、中整合性の明示実行では可視GUI smokeが256項目成功。通常/最小Window、設定画面、dialog、English 200%のlayout auditはvalid。200% viewport 443×269 CSS px、Session行311.3×1008.9 px、操作要素26件、sidebar scrollport387×108 pxをDOMから計測し、全操作が領域内に収まりscroll範囲内で到達可能、水平overflow 0を確認した。smoke runnerの所有規則で合成証跡を整理し、最後のElectron子プロセスは終了済み。全Session操作の網羅棚卸しと、スクリーンリーダー実機・参加者評価は未完了。

生成パラメータの設定領域は、数値項目ごとの入力欄や停止文字列の独立テキスト欄ではなく、最大16 KiBのJSON textareaを全幅で編集する構成であることをHTML・CSS・設定操作経路から確認した。したがって数値欄の折返しや停止文字列欄の高さ分離というWPF側の配置条件は、このElectron画面の現行UIには該当しない。CSSではモデル設定formが領域順のGridで、JSON editorは`width: 100%`、`box-sizing: border-box`としている。配置判断はDOM構造とGrid/寸法規則に基づき、スクリーンショットからの座標推定は行わない。Electron起動不能のため実Windowでの最終寸法・折返しは未回収であり、設定form全体の実表示受入れは未確認。

2026-12-08追記：Windows/Electron 45.6.1の可視smokeを256検査まで実行し、ライト/ダーク両テーマの主画面・設定画面における操作control 54/121件と可視テキスト89/191件のコントラスト失敗がすべて0であることを確認した。動き低減設定のtransition時間を0秒にし、テーマ変更後の古い色値露出を解消した。設定画面ではComposerが非表示である実測に合わせてGrid監査を調整した。通常/最小Window、設定表示を含む8配置サンプルとdialog 2件がvalid、横overflowなし。English 200%表示も実DOMから監査し、viewport443×269 CSS pxでSession操作26件を計測した。scroll領域は先頭・末尾の操作を完全表示位置へ移動でき、両方の矩形がsidebar内に収まる。これらの配置根拠は画面画像の見た目推定ではなく、viewport/文書寸法、Grid規則、DOM矩形、scroll領域と実移動後座標である。Node suiteは864件中863成功・失敗0・skip 1、PowerShell suiteは392成功・失敗0。macOS/Linuxの実画面、支援技術実機、利用者参加評価は未確認。

2026-12-08 Sessionプロフィールsmokeでは、親「その他の操作」と子プロフィールのsummaryを実clickし、明示選択・`@none`・`@inherit`の各select/saveをsidebar scrollportへ順に移動して操作するよう修正。修正前失敗する契約testでこの利用者経路の欠落を検出した。実Windowのsidebarは353×756 CSS px、scrollHeight 2133 px。親子summary・3組のselect/save、計8操作がsidebar内へ到達し、scrollTop 857.3～1376.7（maxScrollTop 857～1377）で矩形を回収。親details内包含とselect/save非重複を確認し、操作後scrollTop 748へ復帰した。プロフィール選択の永続化も可視GUIで確認。Node suiteは869件中868成功・失敗0・skip 1、Windows可視Electron smokeは260検査成功。全操作棚卸し、他OS、実スクリーンリーダー、利用者参加評価は未完了。

2026-12-08 コマンド・モデル・MCP・接続profile・OpenAPI設定の可視smokeが`details.open = true`で領域を展開していた問題を検出。直接展開拒否とsummary clickの契約testを追加し、修正前失敗を確認後、5経路をsummary clickへ変更。変更後の実Electron smokeは260検査成功で、各設定の保存・検索・profile CRUDが通過。Node suiteは870件中869成功・失敗0・skip 1。layout auditはvalidだが、設定detailsの個別scroll到達位置計測と全操作棚卸しは継続課題。

2026-12-08 設定検索後のMCP/OpenAPI/Web検索/コマンド許可/接続profile管理summaryについて、実DOM矩形、viewport、document scrollTop/maxScrollTopをsmokeで採取する。初回にMCPとOpenAPIの上端-0.26 CSS pxを検出。既存layout auditと同じ1 CSS px境界許容で評価し、5遷移先すべてがviewport内に収まることを可視Electron smokeで確認した。通常viewportは1266×788 CSS px、summaryは幅788.7・高さ21.3 CSS px。途中のJavaScript構文エラーと過度に厳しい境界判定をそれぞれ修正し、最終smokeは261検査成功、layout audit valid。全Node suiteは872件中871成功・0失敗・1 skip。実利用者/支援技術評価と他OSは未確認。

2026-12-08追記：DOM属性から推定する操作名監査に加え、Chromium DevTools Protocolの`Accessibility.getFullAXTree`で主画面・設定画面の実公開role/nameを個別取得する検査を追加。開発版・実配布版ElectronのGUI smokeはともに285検査成功。Accessibility Tree上の操作候補は主画面110件・設定画面137件、無名0件。全Node suiteは881件中880成功・失敗0・skip 1。これはChromiumの公開tree確認であり、実スクリーンリーダー検証ではない。macOS/Linux、実支援技術、参加者評価、全GUI操作の棚卸しは未確認。

2026-12-08追記：設定画面の7 details内にあるsummary/button/input/select/textareaを通常Windowと最小Windowで全件`scrollIntoView`し、各矩形がviewportとSettings panel内に収まること、document scrollの実測位置で到達することを確認する監査を追加。開発版・実配布版Electronの両方でGUI smoke 286検査成功。通常1266×788 CSS px、最小886×538 CSS pxそれぞれで88/88操作対象が到達可能（表示5、モデル25、profile manager 19、MCP18、コマンド3、OpenAPI13、Web検索5）。監査後の全details開閉状態、document scroll、Window寸法も復元した。GUI全操作、他OS、実支援技術と利用者評価は未完了。

最終Node suiteは884件中883成功・失敗0・skip 1。開発版・実配布版の両smoke終了後にElectron/Nodeプロセス残存なし。

2026-12-08追記：OAuthを開始し、合成callbackの待機中に画面の「OAuth認証をキャンセル」buttonを実clickするsmokeを追加。キャンセル後も「資格情報は保存されていません。」を含むstatusが状態再読込後に維持され、client ID設定・暗号化credentialが保存されないことを確認する。成功後の通常OAuth認可・暗号化保存・disconnectも同じ回帰smoke内で確認。開発版・配布版GUI smoke各287検査成功、cancelledWithoutCredential=true。全Node suite 886件中885成功・失敗0・skip 1。実IDP・macOS/Linux・実スクリーンリーダー・参加者評価・全GUI操作棚卸しは未完了。

2026-12-08再検証：`npm test`は886件中885成功・失敗0・skip 1。可視GUI smokeと最小Electron runtime smokeはともにWindow生成前に2147483651（`STATUS_BREAKPOINT`相当）で即時終了した。Node応答とElectron package 45.6.1の存在は確認したが、今回の実行環境でGUIの応答・配置・操作を確認できなかった。Electron/Nodeプロセス残存なし。GUI操作と実測配置の今回の受入れは未確認で、以前の成功smokeを代用しない。

Project削除の確認smokeが準備用Projectを作成するとき、画面上の作成buttonではなく`requestSubmit()`を呼び、buttonのdisabled状態を迂回していた。操作契約を修正前に失敗させ、通常・English削除smoke両方を作成button clickへ変更した。Project一覧への追加、表示localeの成功status、buttonと入力欄の再有効化を完了条件に含める。契約testは成功したが、現環境のElectronはWindow生成前に終了したため実操作と実配置は未確認。

通常/最小Windowの実配置sampleとSessionタグdialog測定では、Session管理・設定details・dialog親detailsを`.open = true`で展開していた。可視smokeが実際に使う`summary`をclickしてから配置を回収し、操作後の開閉状態もsummaryで戻す。関連操作契約8件と最終Node suite 887件中886成功・失敗0・skip 1。今回のElectron runtimeはWindow生成前に終了するため、変更後の矩形・最終描画は未確認。

配布応答の再確認では、新規bundleの作成がGitHub上のElectron取得でDNS `ENOTFOUND`となった。既存`dist/electron/Ataraxia-win32-x64/Ataraxia.exe`を明示したGUI smokeもWindow生成前に2147483651で終了。したがって配布形態でも今回の環境は応答を確認できず、現行ソースの検証結果には数えない。既存配布物は変更せず、package smokeの一時出力・子プロセス残留なし。
2026-12-08追記：Composer下書きがSession間で共有され、別会話へ誤送信される可能性を確認。Project・Session単位で揮発保持し、Session切替時に保存・復元、Project削除時に対象下書きを破棄するよう修正。store単体、Renderer配線、実選択button clickで2つのimport Session間を切り替えるGUI smoke契約、レポート集約の計13関連testは通過。全Node suiteは892件中891成功・失敗0・skip 1。Electron応答確認は約4秒でWindow生成前に2147483651（`STATUS_BREAKPOINT`相当）となったため、GUI操作結果とDOM配置は未確認。Node/Electronの残存プロセスなし。アプリ再起動をまたぐ下書き永続化は仕様対象外。

Session選択の複数非同期処理は開始順に完了する保証がないため、古い選択の会話またはコマンド許可状態が最後に描画される競合を追加で調査した。世代管理を導入し、会話取得、既読更新、Session一覧更新、最近一覧更新、コマンド許可読込の各待機後に最新選択を照合する。Project削除・renameは保留中の選択を無効化する。修正前に失敗する選択競合契約testを追加し、最終Node suiteは893件中892成功・失敗0・skip 1。現行GUI smokeはElectron Window生成前に2147483651で終了し、遅延応答を伴う競合経路と最終描画は実GUIで未確認。残作業は、Electronが起動できる環境で複数Sessionを連続選択し、会話内容・選択状態・コマンド許可が最後の選択と一致することを実測すること。

Disclosure `summary`の一部が文字行高と小さいpaddingのみで、開閉標的が44 CSS pxに届かない可能性を発見した。共有CSSで全summaryの最小高を44 CSS pxにし、GUI smokeが主画面と設定画面に現在表示中の各summary矩形高を個別に測って不足数を合否判定・レポートする。修正前に失敗する契約testを追加し、CSS・実矩形計測・合否配線を確認するtestは通過。Electron GUI smokeが起動段階で停止する実行環境では実測値が得られないため、今回の表示サイズ受入れは未確認。

Workflow実行中でもSession選択buttonは利用できるが、完了処理の描画・Composer clear・添付clear・focus復帰が現在選択中の別Sessionへ作用する恐れがあった。開始Session IDを固定し、実行Session別にbusy状態を保持する。別Sessionの操作は維持し、busy SessionだけComposer関連操作を無効にする。完了・失敗後に別Sessionを表示している場合は、現在表示中の会話と下書きを変更しない。修正前に失敗する契約testを追加。UI smokeのFake Roleは即時応答のため、遅延中切替、busy Sessionへ戻ったときの無効状態、完了後の再読込は実Electronで未確認。Electron起動可能環境で実測が必要。

2026-12-09追記：会話Composerが無効化される一方、実行中を示す専用の会話statusがなく、完了/失敗を共有Project statusへ出すため別Sessionへ移動後の誤通知も起こり得た。Session選択に連動する `role=status` / `aria-live=polite` と `aria-busy` を追加し、別Sessionでは状態を消し、結果通知は開始元Session表示中に限定する。遅延Workflow GUI smokeは実行中・別Session・完了後のstatus分離に加え、実Windowでstatus/Composer/会話領域/viewportの矩形を回収し、表示の包含・上下順序を判定する。関連4件成功。Electron Window生成前のruntime終了が続くため、可視操作と矩形値は未確認であり、実配置受入れは保留。

同変更後の全Node suiteは900件中899成功・失敗0・skip 1。GUI可視smokeと最小runtime smokeはいずれもWindow生成前に終了コード2147483651。Node応答とコマンド終了、Electron/Nodeプロセス残存なしを確認。statusの画面表示、矩形値、会話遷移smokeはこの環境では未確認。

2026-12-09追記：遅延Workflow smokeが完了後に送信元Sessionへ戻ると完了statusが遡及表示されることを誤って要求していたため、仕様に合わせて空statusを期待し、会話履歴上の完了結果と回答保存を別に確認する。修正後のNode suiteは901件中900成功・失敗0・skip 1。最新GUI smokeもWindow生成前に2147483651で終了し、可視実画面は未確認。

Ctrl+Nを設定画面から実行し、未送信下書きの破棄確認を取り消すと、確認前に会話画面へ切り替わり設定から離れる遷移不整合を確認した。失敗する契約testを追加し、確認承認後にだけ会話画面へ移る順序へ修正。可視GUI smokeは設定画面からCtrl+N→取消の操作で画面、下書き、focusが維持され、その後の手動切替とComposer focusも成立することを検査する。Electronの起動段階障害が続くため、実Window経路は未確認。

変更後の`npm test`は902件中901成功・失敗0・skip 1。GUI smokeはWindow生成前に2147483651で終了した。Electron/Nodeプロセス残留なし。GUI操作結果と実配置矩形は未回収。

全Node suiteは896件中895成功・失敗0・skip 1。GUI smokeはWindow生成前に終了コード2147483651となり、上記競合操作を実Windowで確認できなかった。Nodeは応答し、終了時にElectron/Nodeプロセスは残っていない。

Session下書き隔離smokeの切替先指定が「ZIP取込候補」の表示名に依存しており、選択後にSession化されない候補をボタンとして探す欠陥を発見。実際に別Sessionへ切替できるよう、smoke専用のWorkflow switch Session IDを使う。Fake Roleを一時停止し、Rendererの表示Session buttonを押して実行中移動・busy復帰・別Session draft保持・実行後の元Session再読込と下書き非復元を検査するgate付き可視smokeを追加した。失敗時にだけ開始元Sessionへ送信本文を再試行下書きとして復元する。関連契約test・構文検査は成功。実Window起動失敗によりこの実操作・矩形は未確認。

変更後の全Node suiteは895件中894成功・失敗0・skip 1。Electron GUI smokeはWindow生成前に2147483651で終了し、Disclosure実DOMの最小高は未計測。Node応答あり、終了時Electron/Nodeプロセス残存なし。


2026-12-09更新：Web検索dialogの要求世代による古い結果破棄は契約testとNode suiteで確認。遅延要求をEscapeで閉じて再表示する実Window操作と実矩形はElectronがWindow生成前に終了するため未確認。


2026-12-09追記：Electron 45.6.1の最小HTML Windowと--versionを起動し、両方が2147483651で終了。GPU・sandbox・JITを個別に無効化しても同じで、標準出力（改行のみ）・標準エラー・Chromiumログに診断内容なし。Ataraxia Rendererへ到達する前の実行層失敗。Nodeは応答し、子プロセス残存なし。実画面操作・配置矩形によるGUI受入れは不可視環境のため未確認。


2026-12-09追記：dialog配置auditの検査漏れを修正。実測操作矩形がviewport内でもdialogの上端／下端外にあるケースを回帰testで拒否し、専用test4件とNode suite 904件（903成功、0失敗、skip 1）で確認した。


2026-12-09追記：dialog操作buttonの実測高さが44 CSS px未満のケースを不適合とするauditを追加した。これは共有button Styleの2.75rem最低高との整合確認であり、Fitts法則の普遍適用を主張しない。dialog専用5件・Node suite 905件（904成功、0失敗、skip 1）で確認。


2026-12-09追記：GUI smokeの操作ターゲット寸法検査をsummaryだけから、各表示画面の全可視buttonへ拡張。主画面・設定画面それぞれで矩形高44 CSS px未満を受入れ失敗とし、寸法統計を結果JSONへ含める。Node suiteは906件（905成功、0失敗、skip 1）。変更後Electron GUI smokeはWindow生成前に2147483651で終了し、実画面の値は未確認。


2026-12-09追記：Session切替をまたぐ非同期メディア処理の結果混入を修正。仕様に開始Sessionとの対応、遅延結果の破棄、切替先の操作状態再計算を追記。GUI smokeはFake文字起こしをgateし、実Rendererで録音・文字起こし開始後にSession切替、遅延完了時の結果/status非更新、操作復帰、元Session再選択を確認する。Electron起動障害のため現環境では追加した可視経路は未実行。


追加したメディアSession切替race契約を含む全Node suiteは909件中908成功・失敗0・skip 1。可視GUI smokeはWindow生成前に2147483651で終了し、遅延マイク結果の実画面確認は未確認。起動コマンドと子プロセスは終了済み。


2026-12-09追記：フォローアップ候補の非モーダル生成中にSessionを切り替えるGUI競合を修正し、仕様と実操作smokeを追加。可視smokeは遅延Fake応答を切替完了後に解放し、旧dialog/statusが現れず、元Sessionで再試行可能なことを受入れgateへ接続した。


フォローアップ候補のSession切替race契約を含む全Node suiteは911件中910成功・失敗0・skip 1。可視GUI smokeはWindow生成前に2147483651で終了し、追加した遅延応答経路は実Window未確認。プロセス残留なし。

2026-12-09追記：個人Parameter presetとOpenAPI資格情報の削除dialogで、失敗通知が背後へ隠れる不具合を修正。両dialogの読み上げ可能な内部statusへ処理中・失敗状態を表示し、処理中のEscapeと取消を抑止する契約testを追加。実Electronでの表示・フォーカス・矩形確認はWindow起動障害により未確認。

2026-12-09追記：接続profile削除の確認後、IPC応答前にEscapeでdialogだけ閉じて削除が続く画面遷移を修正。削除button実行直後の取消無効とcancelイベント拒否を実Renderer smoke gateへ追加。実Electron起動障害により可視確認は未達。

2026-12-09追記：MCP OAuth解除dialogへ内部ライブstatusを追加し、失敗通知の到達性と処理中Escape抑止を実装。実Renderer smokeにcancelイベントのpreventDefault、cancel button無効状態、ARIA説明接続を追加。可視画面の配置とOAuth遷移はElectron起動問題が解消してから確認する。

2026-12-09追記：モデルprofile／個人プリセット削除確認dialogを共有 `.confirmation-dialog` 外観へ統一し、smokeから実矩形を記録する。viewport・dialog幅・操作buttonの包含・44 CSS px高を個別に合否判定し、要約レポートへ追加。現在のElectron runtime障害で実寸値は未確認。

2026-12-09追記：接続profile削除の進行中・失敗statusを確認dialog内へ表示し、失敗後もdialogを維持して取消可能にする。実Renderer smokeではbusy状態表示・cancel無効・Escape抑止を一連の操作直後に検査する。

2026-12-09追記：確認dialog内側余白を共通Styleに明示し、OS／Chromiumの既定外観へ依存しないようにした。共有規則の契約testは追加済み。実配置数値の取得はElectron起動が必要。

2026-12-09追記：最近セッション一覧の非同期更新は、要求世代で最新要求だけをDOMへ反映する。Fake DOM上の実Renderer関数を使い、古い成功応答と古い失敗応答の双方が新しい一覧を上書きしないことを確認する回帰testを追加。Electron smokeでは実一覧遷移を確認するが、現環境ではWindow起動前に終了するため未実行。

2026-12-09追記：Project内Session一覧にも同種の競合を確認。Fake DOM上で実Renderer関数へ遅延応答を与え、古い成功で新一覧が巻き戻ること、古い失敗が呼出元へ漏れることを修正前に再現。リスト別の要求世代で古い成功・失敗を無効化する回帰を追加。Electron実画面はWindow起動障害のため未確認。

2026-12-09追記：MCP設定のServer選択変更時にBearer状態だけ再取得し、OAuth状態表示が前のServerのまま残る経路と、古いcredential/OAuth状態取得の失敗が切替先へ表示される競合を検出。実Renderer関数を遅延応答で動かすtestで両方の失敗を修正前に確認し、選択変更時に両状態を再取得、要求世代とServer IDで古い成功・失敗を無効化する。実ElectronのMCP画面遷移はWindow起動障害により未確認。

2026-12-09追記：同じServer切替中にtools/listの応答が返ると、要求元IDではなく応答時の選択Server IDへ一覧を誤って関連付けていた。既存一覧も画面に残るため、新Serverの一覧と誤認し再選択操作を誘発し得る。実Rendererの要求handlerを遅延応答で実行するtestを追加し、修正前の誤紐付けを再現。Server変更時に選択肢・結果を消し、実行中要求を無効化し、要求元Server IDがまだ選択中の場合だけ応答を表示する。

2026-12-09追記：Resources／Promptsの取得待ちにMCP Serverを切り替えたとき、旧応答で一覧を描画し得る問題を確認。実Rendererの一覧handlerを遅延応答で実行するtestを追加し、修正前の表示を再現。要求元Server IDと現在選択、operation ID、dialog表示を応答時に照合し、Server切替時は該当一覧操作を取消して表示と候補を破棄する。取消後に旧要求のfinallyが再有効化処理を行わないよう所有operation IDも確認する。

2026-12-09追記：Session選択中のsidebar一覧再取得が失敗すると、未捕捉例外で会話履歴読込・選択状態・操作活性更新まで中断していた。実Rendererの選択関数をFake Portと遅延一覧応答で実行するtestを追加し、修正前の会話未表示を再現。sidebar更新エラーを独立statusに分離し、現在の選択revisionを確認してから会話読込を続ける。古い選択要求の一覧失敗が新Sessionへ表示されないことも確認する。

2026-12-09追記：状態色規則のレビューで、選択中Session行は`.project-sessions button[aria-pressed="true"]`の詳細度により共通`button:active`の押下色へ変わらず、pointer押下の視覚feedbackがなかった。修正前に共有stylesheet testを失敗させ、選択Sessionのactive色を`accent-pressed`へ割り当てた。disabled状態の共有selectorが後段で無効色を維持することも同じtestで確認する。

2026-12-09追記：Session作成後の一覧更新失敗をSession保存失敗と誤表示し、実作成済みSessionを選択しない問題を実Renderer関数の契約testで修正前に再現。Session選択側の一覧更新を1回だけ使い、作成成功に付随する選択警告を成功statusへ併記する。Session作成失敗と選択失敗の戻り値/statusを区別し、ボタンを復帰させる。

2026-12-09追記：Electron GUI smoke実行環境の応答を確認。通常sandboxではElectron Window生成前に終了コード2147483651となる一方、承認済み実行経路ではWindowが起動し、修正後の`npm run smoke:electron`は成功した。実viewportは1266×788 CSS px、設定検索5箇所は高さ44 pxでスクロール到達可能、Main／Settings両画面のライト・ダーク文字コントラスト監査は失敗0件。

2026-12-09追記：フォローアップ候補生成の明示キャンセルはdialogだけを閉じ、operationを無効化しなかったため、遅延応答がdialogを再表示して後続Composerへモーダルフォーカスを残す問題を可視smokeで再現。cancel／Escapeを共有取消処理へ接続し、遅延応答後もdialogが閉じたままであることを実測する。Session分岐は対象本文の行を選び、対象request index 2、branch履歴3件、fork index 2とparameter preset継承を保存値で確認する。

2026-12-09追記：主画面と設定画面の200%表示も通常GUI smokeの実測配置監査へ追加。viewport 443×269 CSS pxの設定画面で生成パラメータ欄がモデル設定カードから右へ約33 pxはみ出す問題を検出し、モデル設定Gridの最小幅制約を修正。Windows Electron GUI smokeで修正後の両画面配置auditがvalid、横overflowなし。実行時に発見したWindows sandbox ACL runnerの`spawnSync`未importも修正し、関連契約testを追加。

2026-12-09追記：前回のGUI smoke summaryだけが`responseRefinementSnapshotReferencePersisted`をfalseと報告していた。保存済みsnapshotは受入側で本文一致のrequestから確認済みなのに、返却summaryは最初のuser_queryを検索していた。修正前にsummary契約testが失敗することを確認し、対象本文を特定した同一requestの候補、manifest、revisionを使うよう変更。修正後GUI smokeは299項目すべて成功し、snapshot参照も成功。Node suiteは963件中962成功・失敗0・skip 1。

2026-12-09追記：Web検索の処理中にdialogを閉じると、検索buttonのdisabled状態を古い要求のfinallyだけが復帰する設計だったため、結果を破棄する世代管理は正しくても再表示後に検索を再実行できなかった。実Rendererの非同期handlerを遅延応答で動かすtestで修正前にEscapeと閉じるbutton双方の失敗を再現。共通取消関数が要求世代を進めて検索・選択操作状態を復帰する。実Electron smokeでWeb検索dialogの閉鎖、再表示、再試行と古い結果の不表示を確認し、299項目すべて成功。全Node suiteは966件中965成功・失敗0・skip 1。skip 1は診断bundleのsymlink合成が環境からEPERMとなるケースで、次回からskip表示へcodeを含める。

## 2026-12-09 200%拡大Composerのdialog配置

`.review-dialog`に`box-sizing:border-box`がなく、拡大Composerはviewport幅から余白を引いたCSS幅に左右paddingとborderが加算される構造だった。通常・最小Windowの合否だけではこの200%表示のはみ出しを捕捉できなかったため、実際のComposerを複数行下書きで開く操作から矩形、内部scroll、閉じる操作、focusとdraft復帰を測る。

修正後の実CSS viewportは443×269px。拡大Composer dialogはx=12.2〜423.2、y=24.2〜244.8、411×220.6pxでviewport内に収まる。dialog scroll client/contentは219/230px、閉じる操作は361.3×44pxで表示可能。close後は起点へfocusが戻り、計測前の下書きが復元される。開発版smokeは301検査成功。全Node suiteは977件中976成功・0失敗・1 skip。通常sandboxでのElectron起動は2147483651となるため、この実配置値は承認済みWindows Electron実行で採取した。配布版での今回差分確認、macOS/LinuxのWindow、実スクリーンリーダー、参加者評価は未確認。

2026-12-09追記：全画面dialogの実表示監査を追加し、隠れたDisclosure／画面の内側にありDOM上の操作と可視描画が食い違っていたMCP resource／prompt、Web検索dialogをbody直下の共有dialog layerへ移動。実Electronで47回・25種のdialog矩形、内部scroll範囲、操作標的を採取し、viewport内包含と44 CSS px以上のbutton標的を確認した。MCP promptの長文表示はviewport内dialog＋内部scroll、狭幅200% Composerは411×220.6pxで443×269px viewport内。Windows配布版smokeも成功。全Node suiteは982件中981成功・失敗0・skip 1。skipはsymlink fixture作成に対する環境の`EPERM`。macOS/Linux、実スクリーンリーダー、参加者評価は引き続き未確認。

2026-12-09追記：dialog開閉の計測タイミングを実際の操作順に合わせて修正。HTMLにある30種類すべてを実Electron smokeで開くことを受入れgateにし、showModal直後と次frameの矩形を記録する。開く→同一renderer task内で閉じるため前回観測できなかった6種類を含め、Windows実行で30/30種類・111標本を採取、dialog配置gate valid。配布版も301検査成功。全Node suiteは984件中983成功・0失敗・1 skip。

2026-12-09追記：全dialog操作要素の矩形から各overflow-y scroll祖先をたどり、client／content高とscrollTopに基づく操作到達可能範囲を幾何計算する。実Electronの全30種・111標本で横はみ出し、scroll不可、dialog外操作は0件。Node suite 985件（984成功・0失敗・1環境skip）、配布版GUI smoke成功。

2026-12-09追記：狭幅・200%拡大の全dialog検査を追加した。実ElectronのCSS viewport 443×269pxで30/30種類を開き、64標本を採取して配置・操作到達性のgateが成功。監査時に長文textareaの一部が見える状態を到達不能と誤判定する式を修正し、最低44pxの操作領域がscroll経路上に露出できるかで確認する。Model比較dialogでは長い選択肢によってcheckboxが0px幅へ縮む実不具合を修正し、checkboxを固定寸法に、ラベルを折返し可能にした。Windows配布版smokeも終了コード0・301検査成功。全Node suiteは990件中989成功・失敗0・環境skip 1（symlink fixtureの`EPERM`）。残確認は配布版の全dialog高倍率個別実測、macOS/Linux、実スクリーンリーダー、参加者評価。

2026-12-09追記：配布版GUI検証の再監査で、実矩形を検査していてもsummaryから主要領域寸法と各dialog内操作矩形・scroll経路が失われる欠落を修正。開発版・配布版共通summaryが通常/最小/Settings/200%を含む14 layout標本と、通常30/30・高倍率30/30 dialogの実矩形を含むことを契約化。dialogごとに操作要素の矩形とscroll祖先幾何（client/content/scrollTop）を出し、UIラベル・入力値は出さない。関連32テスト成功。全Node suite 996件中995成功・0失敗・1環境skip。Windows配布版smoke終了コード0、GUI操作301件成功、全30種を443×269 CSS pxで実測、Model比較dialogの操作矩形6件を確認、layout標本14件、archive 1,058項目。

2026-12-09追記：最大会話文字サイズを設定画面からnative Endキーで選び、実Electronで200% zoom・443×269 CSS px viewportにおけるcomputed font-sizeと配置を監査した。上限140%は22.4 CSS pxとして取得され、開発版・配布版smokeとも301検査成功、配置標本15件、横overflow 0で終了コード0。全Node suiteは997件中996成功・0失敗・1 skip（diagnostic bundleのsymlink fixture作成が環境から`EPERM`）。テスト後にnpm／Node／Electron実行プロセスおよび配布用一時directoryは残っていない。OS間の表示、実スクリーンリーダー、参加者評価は未確認。

2026-12-09追記：長文・長い未分割tokenの読み取り配置を、通常の会話`p`要素に適用されるCSSを使って実Electronで測る。Window 200%・443×269 CSS px・文字scale 140%では792文字が35行、会話本文幅238.75 CSS px、clientWidth/scrollWidthとも239 CSS px、document横overflow 0。開発版とWindows配布版の301操作検査・配置auditが成功し、配布結果へプローブgeometryが保持される。スモークで発見した利用者cancel起因のfollow-up `AbortError`ログを通常`cancelled` IPC結果へ変更し、再実行では同handler error 0。Session分類smokeは選択操作の完全描画前にaria-pressedだけで進行するraceを修正し、配布版で分類・flag操作を含む301検査が成功。全Node suite 1,002件中1,001成功・0失敗・1 skip（symlink fixtureの環境`EPERM`）。


## 2026-12-09 English localeのSession分類

状態・優先度保存の成功statusと実行中／保存失敗メッセージを翻訳経由に統一した。実ElectronのEnglish locale smokeで状態と優先度を操作し、`Session state saved.` と `Session priority saved.` の描画を確認する。GUI smokeは301検査成功、配置・dialog audit成功。全Node suiteは1,004件中1,003成功、失敗0、skip 1。skip対象は診断bundleのsymlink拒否テストであり、実行環境がsymlink fixtureの作成を`EPERM`で拒否したため条件付きskipになる。Windows配布版は今回、GitHubの名前解決失敗（`ENOTFOUND`）で配布Electronを取得できず未確認。


## 2026-12-09 English localeのSessionタグ編集

Sessionタグdialogの入力拒否と保存失敗statusを英語化し、タグ数超過では保存せずdialogを開いたまま入力を保つこと、修正入力ではdialogを閉じて成功statusを表示することを実Electronで検査する。English smokeは17タグの拒否後に有効なタグへ修正し、`Could not save the tags. Check the number of tags, character limits, and input format.`、dialog維持、`Session tags saved.`を確認した。タグ保存によるSession行再描画後も同じSession IDで現行DOMを再取得し、Workflow・Session操作・アーカイブ一覧のアクセシブル名を検証する。実Electron GUI smokeは301項目成功、English分類とタグ状態が合格、配置・操作標的・contrast・dialog監査も有効。全Node suiteは1,006件中1,005成功・失敗0・skip 1（symlink fixtureの作成が環境`EPERM`）。Windows配布smokeは未実行。
2026-12-09追記：Rendererの動的status辞書検査を追加し、検出された39件の日本語固定表示と7件の書式付き表示を英語辞書へ接続した。通常テスト実行で既存の英語化検査が、Renderer文言と辞書キーの不一致を検出したため修正した。最終Node suiteは1,007件中1,006成功・0失敗・1環境skip（symlink fixture作成時のEPERM）。Windows Electron GUI smokeは301件成功。Main/Settingsの実コントロール配置と操作標的、英語Session分類・タグ操作、アクセシビリティ名、light/dark contrast、狭幅・200%表示の配置監査が成功し、443×269px viewportの横overflowは0。終了時に起動したnode／Electronプロセスは残っていない。今回の辞書対象各機能の英語画面操作および配布版での今回差分は未実施。

2026-12-09追記：English localeの実画面で接続profile管理を開き、profileを追加・編集して、`Connection profile added. You can enable it from the selection list.`／`Connection profile saved.`のstatusと選択一覧への追加・更新を検証した。GUI smoke 301項目成功、配置・通常dialog・高倍率dialog監査成功。全Node suiteは1,008件中1,007成功・失敗0・skip 1（診断bundle用symlink fixtureの環境`EPERM`）。実行終了後にNode／Electron残留プロセスなし。辞書に接続した39件の各個別操作、Windows配布版での今回差分、macOS/Linux、実スクリーンリーダー・参加者評価は未確認。

2026-12-09追記：Windows配布`Ataraxia.exe`でも同じEnglish locale profile追加／編集経路とSession分類・タグ操作を確認。Windows x64、GUI 301検査成功、通常／高倍率layout・dialog audit成功、archive 1,058項目、third-party notices同梱、開発用tools除外。package smokeが所有markerを照合して一時bundleを削除し、Node／Electron残留なし。その他39表示経路の個別操作、他OS、実スクリーンリーダーと参加者評価は未確認。

2026-12-09追記：開発版／Windows配布版のEnglish locale操作で、接続profileへ許可されない`example.com`を入力して保存拒否、英語の理由表示、入力保持、永続host不変、`127.0.0.3`へ訂正後の再保存を確認。両smokeは301項目成功し、接続profile validation拒否と永続値不変が合格。通常／高倍率配置・dialog gateも成功。Node suiteは1,008件中1,007成功・失敗0・skip 1（診断symlink fixtureの環境`EPERM`）。配布ASAR 1,058項目、所有marker付き一時package削除、Node／Electron残留なし。

2026-12-09追記：English locale profile importの操作を実Electronで検証。preview読込完了前の保存raceと固定fixture IDの既存catalog衝突を解消し、catalog再描画後も成功statusを維持する。IPC拒否codeは構造化結果でRendererへ伝え、重複拒否status・dialog維持・重複候補除去後の空取込status・catalog不変を確認。配置smokeは実操作でエクスポートメニューを開いてから200%幾何を計測する。GUI smoke 301件成功、通常／高倍率配置と30種dialog監査が有効。Node suiteは1,009件中1,008成功、失敗0、環境skip 1（symlink fixtureの環境EPERM）。

2026-12-09追記：English localeのSession行から固定／解除、未読／既読、アーカイブ／復元をそれぞれ実clickし、英語status・保存済みflag・active/archive一覧の移動を照合する。追加時の実Electron操作でWindows `session.json`への既存ファイルrenameが短時間`EPERM`となる失敗を2回観測したため、対象ファイルと元データを保ったまま、Windows JSON原子的置換の`EPERM`だけ最大3回・短い間隔で再試行する。失敗する回帰testを先に追加し、復旧後の実smokeは6遷移すべて合格。Rendererで再描画されたSession行を各操作前に取り直す待機も加え、古いボタン参照を操作しない。英語Session flag操作はreport化し、配布版smokeの必須gateへ加えた。

2026-12-09検証追記：英語Session flagの6遷移受入れを配布版へ接続し、Windows x64 `Ataraxia.exe`でSession pin/unpin、unread/read、archive/restoreのstatusと永続値がすべて一致。配布smoke終了コード0、GUI操作301件成功、通常・200%配置/dialog監査成功、ASAR 1,058項目。全Node suite 1,010件中1,009成功・失敗0・skip 1。テスト後にElectron／Nodeと配布一時directoryの残留なし。

2026-12-09追記：English localeのMCP resource／prompt dialogを実操作し、英語の説明・ボタン・status、Server提供の日本語resource名／prompt名の保持、URIラベル、schemaの読み取り専用表示、取得内容の確認後挿入、cancel初期focus、閉じた後のtrigger focus復帰を確認した。prompt schemaの説明は非フォーム要素`p`から`pre[aria-labelledby]`へ関連付ける。GUI smokeの待機条件は操作ごとに個別12秒期限とし、失敗時に未達predicateを記録する。連続Session flag操作では期待する英語ラベルを確認し、前操作の完了後に次へ進む。media GUI smokeは選択中Session名の表示が対象Sessionと一致してから開始する。

パッケージ検証で所有marker作成時の`writeFile` import欠落を発見し、回帰test先行で修正した。開発版GUI smokeは301項目成功、英語Session flag 6状態・MCP resource/prompt全条件成功、layout/dialog audit有効。Windows x64配布smokeは終了コード0。全Node suiteは1,014件中1,013成功・失敗0・skip 1。skipは診断bundleのsymlink生成テストで、実行環境がfixture作成を`EPERM`で拒否するため。通常権限ではElectronが起動直後に`2147483651`で終了する場合があり、承認済みGUI統合実行では開発版・配布版が動作した。GUI表示確認にはcomputer-use skillもWindows UI自動操作も使っていない。

2026-12-09追記：グローバル最近Session一覧のRenderer契約を追加検証した。実Renderer関数へ固定未読・固定既読・未固定未読・未固定既読5件の順序済み合成データを渡し、DOM順、各状態の表示名とARIA名、クリック時のProject名／Session IDの配送先を確認する。Domainの既存testが順位決定と未固定既読の上限を検証し、既存Windows Electron smokeは実画面で一覧位置・展開・選択遷移を測る。Renderer契約testと全Node suiteが成功（1,015件中1,014成功、失敗0、環境skip 1）。skipは診断bundle testがsymlink fixtureを作れずEPERMでskipするもの。macOS/Linux、実スクリーンリーダー、参加者評価は未確認。

2026-12-09実行追記：現行Windows Electron GUI smokeを再実行。通常sandboxではWindow生成前に終了コード2147483651となったが、承認付きGUI実行ではruntimeが応答し、GUI 301検査・配置audit・dialog auditが成功。主画面75／設定画面149の可視操作要素と、Chromium accessibility treeの各125／151操作要素で無名0。ボタン／disclosureの44 CSS px未満は0。実行後smoke証跡はrunnerが削除。

2026-12-09追記：モデル接続profile作成時にCompletion API path、Tokenizer API path、Embedding Model ID、Embedding API pathを画面から非既定値で設定し、保存後のApplication読戻し値と各入力表示を照合するsmoke gateを追加。4欄はフォームGridのDOM一列順配置・幅100%規則であり、通常／最小／高倍率の実配置監査に含まれる。GUI smoke 318検査成功・失敗0。先行実行では画像caption結果が未表示で1検査失敗し、同一環境での次回は全件成功したため、間欠的caption失敗は継続調査対象。全Node suiteは1,021件中1,020成功・失敗0・環境skip 1（symlink fixtureのEPERM）。

2026-12-09追記：接続profileのendpoint欄で実DOM矩形を採取。viewport 1266×788 CSS pxに対しフォーム領域はx=425～1213.7（幅788.7）。Completion／Tokenizer／Embedding ID／Embedding pathの4入力は同じ左右端、各44px高。対応labelは各入力直上、行間隔は正、重なり・フォーム外配置なし。設定の縦スクロール領域を通じた到達を含めてlayout判定validとなり、矩形をsmoke summaryへ出力する。caption実操作が間欠的に未達となったため、選択Sessionの表示名・aria-pressed・Composer/media操作可能状態を25ms間隔で4回連続確認後に開始するようsmoke同期を強化。修正後Windows Electron smokeは配置実測を含む319検査成功・失敗0。全Node suiteは1,022件中1,021成功・失敗0・環境skip 1（診断bundle testのsymlink fixtureがEPERMで作成不可）。

2026-12-09追記：emoji pickerの明示「閉じる」buttonを操作し、dialogが閉じ、未送信Composerの本文・caret・focusと会話履歴が維持され、submitされないことをGUI smokeで確認する。取消後にpickerを再openして選択も行う。workspace画像caption指示に合成文を設定し、Completion request本文へ届くこと、音声言語を日本語（`ja`）に選び、transcription adapterへ届くことを確認する。結果は編集可能な画面へ表示し、利用者が明示挿入した場合だけComposerへ入り、会話送信はしない。両操作のGUI gateへ配送結果を含め、Windows Electron smokeは終了コード0で完走。Node suiteは次の全suite実行値を追記する。

2026-12-09追記：OpenAPI serverを2件登録し、UIのserver selectを切替。旧server由来のoperation一覧・schema・response・実行可否・挿入可否が残らないことを検査する。credential statusはalternate側で未登録、元serverへ戻すと暗号化保存済みとなり、operation再取得後は要求実行に復帰する。Windows Electron GUI smoke終了コード0。configへ2 serverが保存された状態も確認対象に含める。全Node suiteの最新値は後続実行を追記する。

2026-12-09追記：個人メモリ検索の種類・分類path・複合条件をGUI smokeの未操作要素照合で発見し、実画面経路へ追加。user候補のみ、path一致contextのみ、検索語＋種類＋pathの一致、および不一致0件時の候補消去・挿入button無効を検査する。初回smokeでpersonalMemoryPathFilterApplied=falseを再現。原因は0件で空になった`required候補selectがフォーム送信制約を無効化し、条件変更後の再検索を阻止することだった。結果selectの`requiredを外し、挿入可能状態は既存Rendererが結果statusに応じて制御する。失敗するHTML/GUI smoke契約を先行追加し、修正後test成功。Windows Electron smokeは305検査・失敗0、全Node suiteは1,016件中1,015成功・失敗0・環境skip 1（symlink fixture作成のEPERM）。通常/最小/高倍率配置・dialog audit、Accessibility Tree無名要素、44 CSS px未満標的の各gateも成功。smoke所有証跡はrunnerが削除。
2026-12-09追記：操作要素照合でKoboldCpp候補selectの自動・明示選択（CUDA／CUDAなし／旧世代PC向け）がGUI smoke未操作と分かった。実UIで自動判定→各明示値→自動判定復帰を選び、候補statusと全候補合格をGateへ伝える。smokeの合成GPU／release／process portを使い、実ファイル取得や実KoboldCpp起動はしない。初回実行で埋め込みJavaScriptの括弧不足を検出したため、そのコード断片自体を`new Function`で構文解析する契約testも加えた。修正後Windows GUI smokeは311検査成功、通常／最小／高倍率配置、dialog、Accessibility Tree、44 CSS px標的監査も合格。全Node suiteは1,017件中1,016成功・失敗0・skip 1（診断bundle用symlink fixture作成が環境`EPERM`）。

2026-12-09追記：Windows Electron実行環境確認で、KoboldCpp GUI smokeの資産status照合が全角括弧の表示と半角括弧の期待値で一致せず、各操作を5秒待った後に失敗することを再現。モデル設定smokeは初期読込deadlineを保存phaseへ流用し、後続操作が期限切れになる欠陥もあった。回帰契約testを先に追加し、実画面の全角括弧資産名との照合、および読込・保存期限の独立化を実施。Windows実Electron GUI smokeは315検査成功・失敗0。CUDA／CUDAなし／旧世代PC向け選択がそれぞれ対応する合成資産名をstatus表示した。既存の通常・最小・高倍率配置、画面遷移、破壊確認dialog、キーボードfocus、Chromium Accessibility Tree、操作標的44 CSS px、light/dark contrast検査も通過。Node suiteは1,018件中1,017成功・失敗0・skip 1（診断bundle用symlink fixture作成が環境`EPERM`）。smoke所有evidenceはrunnerが削除し、診断ログも削除。終了時に本作業起動のNode／Electron子プロセスなし。常駐NodeはCodex／ComfyUIの実行パスとcommand lineを確認し、本作業起動でないため終了していない。

2026-12-09追記：接続profileのCompletion、Tokenizer、Embedding ID/pathを実画面で非既定値に設定し、保存後にApplicationから読戻して画面値と照合。実DOM矩形ではフォームx=425～1213.7、4入力は左右揃い・44 CSS px高・縦重なりなし。viewport 1266×788で縦スクロールから到達でき、配置判定valid。矩形をsmoke summaryへ記録する。

2026-12-09追記：emoji picker「閉じる」を実操作し、dialog閉鎖後もComposer draft・caret・focus・会話履歴を維持し、submitしないことを検査。再open後のemoji選択も維持する。画像caption指示と文字起こし言語を実画面から設定し、それぞれCompletion request本文とtranscription adapterへ配送、編集後の明示挿入、会話へ未送信を確認。Windows Electron GUI smoke終了コード0。

2026-12-09追記：OpenAPI serverを2件登録して選択を切替。前serverのoperation一覧・schema・response・実行／挿入button状態が消去され、資格情報statusが選択server単位で変化することを確認。元serverへ戻すと保存済みcredentialが復帰し、operation再取得後に実行へ戻れる。Windows Electron GUI smoke終了コード0。追加後の全Node suiteは1,025件中1,024成功・失敗0・環境skip 1（diagnostic bundleのsymlink fixture作成が`EPERM`）。

2026-12-09追記：MCPツールを実行して合成応答を表示した後、実画面のserver選択を変更する経路を追加。切替直後に旧ツール応答・status・一覧・選択肢が消え、切替先のtools/listを再取得したことを確認。切替前の未検証結果が別serverの結果に見える問題を防ぐ。Windows Electron GUI smokeは326検査成功・終了コード0。全Node suiteは1,026件中1,025成功・失敗0・環境skip 1（diagnostic bundle testのsymlink fixture作成が環境`EPERM`）。

2026-12-09追記：MCPツールの成功後に同じserverで再実行し、合成transportを2回目だけ失敗させる実GUI経路を追加。新しい要求の確認後に前回応答を消去し、失敗statusのみを表示することを確認。Windows Electron GUI smokeは327検査成功・終了コード0。全Node suiteは1,027件中1,026成功・失敗0・環境skip 1（diagnostic bundle testのsymlink fixture作成が環境`EPERM`）。

2026-12-09追記：Quick Request変数dialogを開くと最初の変数欄にfocusし、取消時は下書きを変えずComposerへfocusを戻し、再openして入力・下書き挿入後も送信しないことを実Electronで確認した。Windows GUI smokeは331検査成功・終了コード0。全Node suiteは1,028件中1,027成功・失敗0・環境skip 1（diagnostic bundle testのsymlink fixture作成が環境`EPERM`）。

2026-12-09追記：Quick Request「下書きへ挿入する」操作は実GUI smokeで成功・未送信を確認済みだが、汎用submit selectorで実buttonを取得していた。ID操作台帳で追跡できるよう、名前付きbutton `#quick-request-variables-apply`を取得してclickする操作契約testとGUI smokeに変更した。変更後のsmokeは331検査成功、全Node suiteは1,028件中1,027成功・失敗0・環境skip 1。

2026-12-09追記：Quick Request変数dialogの必須`topic`を空で適用し、dialogを維持、入力欄へfocus、Composer・会話履歴を不変に保つ拒否状態を実Electronで確認した。その後、値を補ってnamed apply buttonから下書きへ挿入し、送信なしで回復する。GUI smokeは332検査成功・失敗0、全Node suiteは1,028件中1,027成功・失敗0・環境skip 1（診断用symlink fixtureの環境`EPERM`）。

2026-12-09追記：Quick Requestのvariables/list相当取得が遅延している間に別Sessionを選ぶと、古いSessionのtemplateでdialogを開く競合を回帰testで再現・修正した。変数あり／なし双方の取得待ち、template展開待ちの各経路で古い結果を破棄し、別SessionのComposerを変更しない。通常のGUI smokeはQuick Request入力・拒否・挿入、Session選択を含む332検査成功・終了コード0。全Node suiteは1,031件中1,030成功・失敗0・環境skip 1（診断用symlink fixtureの環境`EPERM`）。

2026-12-09追記：全dialogの実操作矩形に、scrollportでclipした上で独立control間の重なり面積を検査する配置監査を追加。親checkbox/radio labelと内部inputはDOM計測indexによる包含関係を記録して、親labelと子操作を重複判定しない。実Electron GUI smokeは332件成功・失敗0で全dialog gate合格。Node suiteは1,032件中1,031成功・失敗0・環境skip 1（診断用symlink fixtureの`EPERM`）。

2026-12-09追記：重なり監査の境界testとして、独立要素間の矩形重複は拒否、DOM包含関係を持つ親checkbox/radio label＋子inputは許容するcaseを追加。dialog配置test 43件成功、全Node suiteは1,033件中1,032成功・失敗0・環境skip 1。
2026-12-09追記：静的HTMLに定義された30 dialog全件で、アクセシブル名が同一dialog内の見出しへ結線され、説明文参照も同dialog内のIDへ解決することを契約testで確認した。既存のMCP/OAuth/OpenAPI確認dialogの具体的説明検査に加えた。全Node suiteは1,034件中1,033成功・失敗0・skip 1。

2026-12-09追記：Electron GUI smokeで静的dialog全件を順に実表示し、Chromium Accessibility Treeのdialog role/nameと内部操作要素の名前を検査する。レイアウトゲートでWeb検索結果のチェック項目が通常幅で21.33 CSS px高と判明。検索結果ラベルをGrid配置、44 CSS px以上の高さ、折返し可能な説明列へ変更し、狭幅・通常幅の実配置検査を通過。GUI smokeは332検査成功・失敗0、Chromiumの主画面・設定画面操作要素は無名0、30 dialogの実表示AX検査も成功。全Node suiteは1,036件中1,035成功・失敗0・環境skip 1（symlink fixture作成のEPERM）。

2026-12-09追記：dialogを開いたときのChromium Accessibility Treeに含まれる各interactive/focusable要素も監査対象へ追加し、dialog自身の名前だけで通過しないようにした。各画面から30 dialogを順次表示する実Electron smokeは332検査成功・失敗0。全Node suiteは1,036件中1,035成功・失敗0・skip 1（symlink fixture作成が実行環境の`EPERM`で拒否）。

2026-12-09追記：Session検索ヘルプについて従来の内容・`aria-describedby`確認に加え、viewport 480 CSS pxでの実DOM矩形、Project sidebar内包含、文字のRange描画行数、clientWidth/scrollWidthをGUI smokeから回収して配置gateへ接続。1行しか描画されない、横overflowする、sidebar外へ出る、または寸法を取得できない場合は失敗する。Windows Electron smokeは332検査成功・失敗0。全Node suiteは1,037件中1,036成功・失敗0・skip 1（symlink fixture作成が実行環境の`EPERM`で拒否）。

2026-12-09追記：最新Rendererを含む実配布bundleのWindows x64 GUI smokeも実行し、332操作検査・失敗0。通常版と同じ実配置・30 dialog・AX gateを通過。archive 1,058 entry、第三者通知有り、利用者モデル・開発ツール無しを確認した。GUID所有一時bundleはスモーク後にクリーンアップ済み。

2026-12-09：Electronの全30静的dialogを実表示してChromium Accessibility Treeを監査。確認dialogは初期focusがCancelで、合成Escape後に閉鎖することを確認dialogごとに検査する。実smokeは332検査成功。全Node suiteは1,037件中1,036件成功・失敗0・skip 1（診断bundleのsymlink除外testが環境`EPERM`でfixtureを作れないため）。

2026-12-09：dialog監査の開発・配布summaryへ期待IDと各dialogのAX件数、confirmationの初期focus/Escape結果を残し、配布側でIDの完全一致と一意性を判定する契約を追加。動的な画面本文・アクセシブル名・DOM node IDは出力しない。関連32 testとNode suite 1,039件（成功1,038、失敗0、環境skip 1）が成功。変更後の今回実行ではElectron最小runtimeおよびGUI smokeがともに`2147483651`でWindow生成前終了し、GUI操作受入れは未確認。前回成功の値を今回の検証結果とはしない。

2026-12-09：Project一覧と最近Session一覧を非同期検索中に`aria-busy`で示し、最新検索の完了・失敗後に解除する。検索構文12件のGUI smoke、English locale検索、配布summaryがbusy開始・結果確定後idle・query消去後idleを確認する。Node suiteは1,043件中1,042成功・失敗0・環境skip 1。変更後GUI smokeはElectron `2147483651`でWindow生成前終了したため、実DOMのbusy遷移は未確認。

2026-12-09：設定検索が「新しい応答へ自動追従」を検索語彙から漏らしていた問題を修正。「自動追従」「追従」「auto-scroll」「auto scroll」「scroll」「follow」を一般設定へ対応付ける。可視smokeには`auto-scroll`検索・表示設定の展開・実summary矩形のviewport内到達を追加し、6検索先の実寸を記録する。設定検索7件と全Node suite 1,045件は成功・失敗0・skip 0。変更後の可視Electron smokeはWindow前に`2147483651`で終了したため、実画面上の遷移・配置は未確認。

2026-12-09追記：表示設定に続き、model sectionの画像・音声・音声認識・Embedding・GGUF・ビルド語をsettings searchで解決可能にする。可視smokeは`embedding`検索でもmodel summaryを展開し、矩形を測定する。設定検索の実配置検査は7遷移先となる。全Node suite 1,046件成功・失敗0・skip 0。変更後GUI smokeはWindow前に終了コード`2147483651`となり、実画面の遷移・配置は未確認。

2026-12-09追記：実HTMLから設定panelの7つの`details`見出しを抽出し、それぞれ一般、モデル、接続profile、MCP、コマンド、OpenAPI、Web検索グループへ解決されるtestを追加。最近Sessionとキーボードヘルプは設定検索対象外として除外する。209個のID付き操作要素を文字列参照で補助照合した結果は、Renderer199、Main smoke204、testファイル47だったが、文字列参照は実操作・最終状態の証拠として使わない。Node suiteは1,047件成功・失敗0・skip 0。GUIの全操作単位の対応と実画面確認は継続中。

2026-12-09追記：静的操作接続監査のnative `summary`判定を強化。`details`の子孫にあるだけの要素を有効なDisclosure扱いにせず、直属の最初の`summary`だけを認める。`div`に入れたsummaryと二つ目のsummaryが旧判定をすり抜ける回帰例を追加し、先に失敗を確認してからHTML要素stackによる親子判定へ変更。全Node suiteは1,048件成功・失敗0・skip 0。これは操作台帳の分類検査を改善し、実Electron画面操作は追加確認していない。

2026-12-09追記：Sessionを切り替えるとコマンド承認欄が旧Sessionのcheckboxを読込待ち中も有効にし、誤った承認保存を許す遷移を確認。切替直後に一覧を空にして操作不能・`aria-busy=true`・読み込みstatusとし、最新の取得成功後だけ選択肢を有効化。取得失敗なら空の一覧と保存不能を維持する。同Sessionに対する取得競合では後発応答だけ反映し、古いSessionの保存完了は現在のstatusや操作可能状態を変えない。遅延Portを用いた実Renderer契約test 6件と全Node suite 1,052件は成功・失敗0・skip 0。変更後のElectron smokeはWindow前に終了コード`2147483651`となり、可視UIでの状態・配置は未確認。

2026-12-09追記：グローバルのCtrl+N/K/L/, がプロジェクト名、検索語、設定入力などの編集中にも割り込み、入力欄から意図しない画面遷移・Session作成へ進む経路を確認。Composerでは既存のMarkdown/送信規則を維持し、Composer以外のINPUT/TEXTAREA/SELECT/contenteditable上ではウィンドウショートカットを抑止する。キーボード案内へCtrl+KのComposer内例外とフォーム編集中の抑止を日本語・英語で説明。Domain判定とRenderer接続・文言の回帰testを追加し、全Node suite 1,055件成功・失敗0・skip 0。実Electron GUI smokeと最小runtime smokeを再実行したが、いずれもWindow生成前に`2147483651 (0x80000003)`で終了し、表示依存の実操作・矩形は今回未確認。Nodeテストrunnerは完走し、終了後にNode/Electronプロセスは残っていない。

2026-12-09追記：設定検索の解除時に検索前の文書scroll位置を復元しない欠落を修正。7つの検索先の実寸・viewport内到達性に加え、開始`scrollTop`と解除後の復元成功をElectron GUI smokeで判定し、summaryへ値を残す。ヘッドレスのRenderer振る舞いtest、GUI smoke契約、報告summary testを含む全Node suiteは1,057件成功・失敗0・skip 0。Electron表示runtimeはWindow生成前`2147483651 (0x80000003)`で停止するため、今回の実DOM scroll復元・配置結果は未確認。

2026-12-09追記：静的操作台帳のsubmit接続判定に、別のform・別スコープにあるlistenerを誤って受け入れる偽陽性があった。合成反例で検出できるようにし、各submit操作が所有formの同じ参照変数に登録したlistenerへ結び付くことを照合する。現index.htmlのsubmit操作は全て対応listenerを持つ。テストは静的な結線分類であり、個々のsubmitイベント発火・表示結果までの受入れ証拠として扱わない。

2026-12-09追記：全Node suiteは1,061件成功・失敗0・skip 0。Electron最小runtimeは終了コード`2147483651 (0x80000003)`で可視Window作成前に終了した。実行runnerは子終了を受け取り、所有一時領域の削除にも成功したが、ホストのプロセス一覧照会は権限エラーで使えなかった。標準エラー・Chromium起動ログが空で、今回のGUI操作・実配置は未確認。前回のGUI smoke成功値は今回の変更後の証拠に流用しない。

2026-12-09追記：OpenAPI・Web検索の設定smokeが`details.open = true`で折りたたみ状態を直接変更し、利用者と同じsummary操作を通らない欠落を発見。静的契約testを修正前に失敗させ、両経路が閉じている時は直属summaryをクリックするよう修正した。関連12件、全Node suite 1,061件が成功。現在のElectron runtimeはWindow生成前に終了するため、この差分の実画面遷移と配置は未確認。

2026-12-09追記：Session検索と設定検索を共有の先頭アイコン付きGrid入力へ統一。GUI smokeは通常幅・最小幅・設定表示・200%拡大の6標本について、実DOM矩形のviewport包含、アイコンと入力の順序・非重複、入力高44 CSS px以上、表示条件を証拠へ記録し、開発版と配布版で判定する。合成配置評価を含む関連98件、全Node suite 1,064件が成功（失敗0・skip 0）。実ElectronがWindow生成前に`2147483651 (0x80000003)`で終了したため、今回の実配置と可視画面は未確認。

2026-12-09追記：検索入力の実矩形判定に縦方向の包含と親枠に対する中央揃えを追加した。修正前のはみ出し標本を失敗させた後、入力欄とiconが枠内にあること、正の寸法、上下中心の差が1 CSS px以内であることを確認する。関連79件、`npm test`は1,064件成功・失敗0・skip 0。Electron Window生成前のruntime異常終了により、現在の画面矩形は未取得。

2026-12-09追記：設定画面のfont scale・conversation width rangeに共通の計算スタイルを適用。trackとthumbをtheme tokenで描画し、通常・hover・押下・無効状態を定義、44 CSS px操作高とlight/dark図形コントラストを契約testで検査する。GUI smokeはruntime制限のため未実行。`npm test`は1,066件成功・失敗0・skip 0。

2026-12-09追記：Disclosure summaryからブラウザー既定markerを除き、`chevron-right.svg`を使う共有marker、開閉方向、hover・押下色、OS reduce-motion時の遷移抑止を定義した。アーカイブ見出し色をテーマsecondary-textへ揃えた。関連17件と全Node suite 1,067件が成功（失敗0・skip 0）。実Electron描画はruntime異常終了のため未確認。

2026-12-09追記：Checkboxの未選択／選択状態に共有SVGを適用し、通常・hover・押下・無効の図形コントラストを両テーマで計算確認。forced-colors時はすべての状態selectorで標準checkbox描画へ戻す。入力意味とキーボード操作は維持し、既存のGUI smokeでlabel全体の44 CSS px標的寸法を検査する。モデル比較欄の個別寸法testを共有Style契約へ修正後、全Node suite 1,069件成功・失敗0・skip 0。実Renderer描画はruntime制約で未確認。

## 2026-12-09 ダイアログ共通外観の受入れ

HTMLのnative dialog 30件に共有surface・枠線・余白・文字・scrimを適用し、画面ごとの規則は必要な寸法と内容scrollへ限定した。CSS契約testは全30件の共通外観と、画面幅・高さ制限を確認する。配置検証では実DOM矩形、viewport境界、内部scroll、操作標的の到達性を別途収集する。今回の全Node suiteは1,070件成功、失敗0、skip 0。変更後Electron GUI smokeはWindow作成前に`2147483651 (0x80000003)`で失敗したため、実画面の配置・描画は受け入れ未確認。runner終了後のNode／Electron残留processは検出されなかった。

## 2026-12-09 ダイアログcomputed style計測

実配置監査の開いている各dialog標本へcomputed surface色、枠線、角丸、寸法モデル、4辺余白、backdrop色を加えた。全標本の共通外観が欠ける場合、透明色、border-box以外、dialog間の相違を配置監査が拒否し、配布smoke結果まで計測値を引き継ぐ。関連85件、全Node suite 1,073件成功・失敗0・skip 0。現ホストでは開発版Windowが生成前に異常終了し、配布版はGitHub DNS失敗で起動前に停止したため、最新の実computed値は未確認。

## 2026-12-09 ダイアログ初期フォーカス包含

全dialogの `showModal()` 直後のactiveElementを取得し、dialog自身または配下にfocusが置かれていることを通常・200%表示smokeの受け入れ条件へ追加した。測定した状態はプライバシー情報を含めず、配置監査・JSON・配布summaryへ伝播する。関連88件と全Node suite 1,076件が成功（失敗0・skip 0）。現在のホストでは実Electronが起動前に失敗するため、実際のフォーカス移動は未確認。

## 2026-12-09 Electron実行環境の切分け

開発版・配布版GUI smokeはいずれもWindow作成前に終了。追加でElectron本体を `--version` だけで直接起動しても、stdout／stderrなし、signalなし、終了コード `2147483651 (0x80000003)`だった。したがって現時点ではアプリの画面コード実行前のruntime entry失敗と確認できる。Node suiteは別途成功している。実行環境原因の詳細は未特定であり、最新の実DOM・Style・focus・配置確認は未取得。起動した子processは終了し、残留Node／Electronは0件。

## 2026-12-09 会話／設定切替のアクセシビリティ関係

切替buttonに `aria-controls="settings-panel"` を追加。HTML受入れは起動時の`aria-expanded=false`とpanelの`hidden`を照合する。Electron GUI smokeは実操作で初期・設定表示・会話復帰の各状態について、参照先がsettings-panelであることと、expanded値がpanel表示状態に一致することを独立した合否項目・計測結果として記録する。関連25件と全Node suite 1,077件成功（失敗0・skip 0）。Electron runtime entry停止が続いているため、実DOM遷移は未確認。

## 2026-12-09 会話取込radioの描画・操作契約

会話取込の選択肢は実radioとlabel全体を操作対象にする。通常・選択・hover・押下・無効状態は共有SVGとtheme tokenで描画し、Windows forced-colorsではnative描画へ戻す。選択肢labelの最低高は44 CSS pxとし、実矩形はdialog layout smokeの対象に含める。GUI smokeは実radioで別候補を選んでから目的候補へ切り替え、排他的な単一選択状態を確認する。関連17件、全Node suite 1,081件が成功（失敗0・skip 0）。現在のElectronはWindow前に異常終了するため、実際の描画矩形と操作結果は未確認。

## 2026-12-09 ダイアログ操作標的の横方向scroll到達性

開いたdialogの各操作要素について、祖先のX/Y overflow、clipportのborder内原点、client/content寸法、scrollLeft/Topを採取する。監査は各軸で操作標的の44 CSS px以上が現在または利用者が到達できるscroll範囲に含まれるか計算し、hidden/clipで隠される標的を拒否する。横clipの合成反例で旧監査の見逃しを再現し、関連78件、全Node suite 1,083件成功（失敗0・skip 0）。変更後Electron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実画面のscrollport計測は未確認。

## 2026-12-09 Tokenizer設定の検索遷移

「Tokenizer API path」を設定検索すると接続profile管理の内側へ移動し、model親領域と目的のnested sectionを開く。GUI smokeはその見出しのDOM矩形・viewport到達性を8つ目の検索標本として採取し、親子の展開状態も確認する。旧辞書は`tokenizer`をmodel一般へ誤分類した。辞書契約と同じ検索経路のsmoke条件を修正し、関連37件、全Node suite 1,085件成功（失敗0・skip 0）。更新後Electron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了したため、表示遷移と矩形は未確認。

## 2026-12-09 入れ子scroll領域の到達可能性

dialog配置監査が各scroll ancestorを独立に評価しており、内側のscrollを動かせば外側clip内へ表示できる操作標的を誤って拒否していた。操作標的矩形、各scrollportのborder内client領域、各軸の現在位置と最大scroll範囲から累積移動区間を求め、すべての祖先で44 CSS px以上を表示できる区間が共通に存在するか判定する。横・縦nested scrollの到達可能標本と、外側clipとの共通区間がない到達不能標本を合成配置testで確認。関連layout audit 52件、全Node suite 1,088件成功（失敗0・skip 0）。更新後Electron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実Windowのnested scroll標本は未計測。

## 2026-12-09 clip軸に基づく重なり判定

dialogの操作標的矩形をscroll ancestorで交差させる際、実際にclipされる軸だけをclient領域へ制限する。横だけをclipする祖先の`overflow-y: visible`範囲、縦だけをclipする祖先の`overflow-x: visible`範囲で操作標的が重なる合成反例を追加し、旧判定の見逃しを再現して修正する。到達可能性のnested scroll計算と合わせた配置監査54件、全Node suite 1,090件成功（失敗0・skip 0）。変更後の実ElectronはWindow生成前に`2147483651 (0x80000003)`で終了したため、実DOMのclip矩形と操作重なりは未確認。

## 2026-12-09 scroll余地がない祖先のclip計測

ダイアログ内操作要素のscroll ancestor収集で、`overflow: auto|scroll|overlay`かつscroll範囲0の祖先を除外しない。scroll可能量が0でもoverflow clip境界は有効で、配置された子要素を隠す場合がある。旧収集条件を拒否する契約testを先行して失敗させ、computed overflowのclip有無だけで祖先を計測する条件へ修正。dialog layout・契約test 61件、全Node suite 1,091件が成功（失敗0・skip 0）。ElectronはWindow生成前のruntime失敗が続くため、該当する実DOM祖先・rect値は未取得。

## 2026-12-09 最近Sessionの選択状態

最近Session一覧のボタンはProject名・Session IDを含むアクセシブル名を持つが、選択中項目を示す`aria-pressed`と視覚状態がなかった。またSession選択後に一覧を再描画すると起点buttonが破棄され、focusが失われていた。選択中の項目へ`aria-pressed`とtheme stateを付けて再描画時も復元する。再描画後も項目が残る場合は同じ最近Session buttonへfocusを戻し、既読化後に件数上限外へ移動した場合はProject内の同Session buttonへ戻す。Project内Session一覧からの選択でも同じ項目へ戻す。起点が別操作で破棄された場合は会話Composerへfocusを移す。復帰は会話描画直後に行い、コマンド承認一覧を待っている間に利用者が移したfocusを後から奪わない。修正前の選択表示・focus・非同期focus奪取を再現する回帰testを追加し、GUI smokeへProject内選択buttonの状態・focus復帰と証跡保存を要求する。全Node suiteは1,097件成功・失敗0・skip 0。修正後のElectron runtime実再起動は未確認。

## 2026-12-09 最小Electron runtimeの応答確認

最小の可視Window smokeを標準sandbox/GPU/JIT条件で再実行した。Nodeは応答し、Electron 45.6.1はWindow生成前に終了コード`2147483651 (0x80000003)`で終了した。stdout/stderrとChromiumログは空、smoke一時領域cleanupは成功し、Node/Electron残留processはなかった。今回のGUI変更後の実描画、実操作、実DOM矩形は未確認。全Node suiteは1,097件成功・失敗0・skip 0であり、これを実GUI受入れと混同しない。

2026-12-09追記：Msty取込後に実Quick Request pickerから同一SessionのComposerへ挿入するGUI smoke経路を追加して可視Electron smokeを実行したが、ElectronはWindow生成前に終了コード`2147483651`で停止した。子stdoutには改行以外の起動証拠がなく、smoke runnerは合成証跡を整理した。全Node suiteは1,100件成功・失敗0・skip 0、変更後の実UI操作は未確認。

2026-12-09追記：Msty確認用JSONを編集してQuick Request名に前後空白や未定義フィールドを加えた場合も、Applicationが検証・正規化後のQuick Request一覧をRendererへ返し、同画面のpicker cacheと永続化内容が一致する契約を追加した。Application/Renderer対象testと全Node suite 1,101件成功・失敗0・skip 0。`npm run smoke:electron`は3.6秒でWindow生成前に`2147483651 (0x80000003)`終了、実矩形・描画・操作は未確認。smoke runnerは所有証跡を削除した。

2026-12-09追記：split workspaceのGrid列数だけでなく、computed column/row gap、track幅、main領域とsidebar/primaryViewの実矩形を相互照合し、CSSの18–23rem sidebarとbreakpointから得られる最小主領域幅を検査する。sidebar幅700pxの不均衡配置、computed trackと実矩形が食い違う配置をlayout auditが拒否する。layout audit 55件、全Node suite 1,102件成功・失敗0・skip 0。`npm run smoke:electron`はWindow生成前に`2147483651 (0x80000003)`で終了し、実computed gap・track値と実配置は未取得。

2026-12-09追記：layout監査のrem寸法を現在のCSS breakpoint・main余白・sidebar track・Grid gapに対応付けた。最小主領域幅444 CSS pxが`(55 - 3 - 23 - 1.25)rem`相当から算出されることをテストで確認する。関連layout/documentation tests 57件、全Node suite 1,103件成功・失敗0・skip 0。Electronの実Windowとcomputed track値は未取得。

2026-12-09追記：Project一覧のscroll path監査を、スクロール可能量の有無だけでなく、実際のはみ出し量まで到達できるか確認するよう拡張した。`scrollHeight - clientHeight`が`projectList.bottom - projectSidebar.bottom`を満たさない反例を、修正前testで再現。scrollport/fixture寸法も実座標と一致させた。関連layout/documentation tests 59件、全Node suite 1,105件成功・失敗0・skip 0。ElectronがWindow生成前に`2147483651 (0x80000003)`で終了するため、最新の実画面矩形とProject一覧scroll実測は未確認。

2026-12-09追記：`npm run smoke:electron`の再実行でNode runnerは応答したが、ElectronはWindow生成前に`2147483651 (0x80000003)`で停止。runnerはGUID所有smoke証跡を削除し、実画面の表示・遷移・配置は今回未確認。原因は未確定。

2026-12-09追記：209件のHTML操作要素route検査に、所有form変数と同名のfunction/arrow parameterが別formを参照する誤接続を拒否する条件を追加した。旧判定が誤って受け入れる反例を先に失敗させた後、function declarationとblock/expression arrowのparameter shadowをlistener位置で判定する。Node suiteは1,105件成功・失敗0・skip 0。この静的検査は実操作の完了状態を証明せず、個別経路の実状態確認は継続する。

2026-12-09追記：複数語設定検索で`MCP token`がモデル設定へ誤誘導される競合を修正し、一致語をsection単位で合算する。`MCP token`→MCP、`model token`→modelを回帰testで確認。可視Electron smokeにもこの入力遷移、MCP sectionのみの展開、検索見出しの実rectとviewport到達を追加し、証跡JSONに結果を残す。関連51件、全Node suite 1,106件成功・失敗0・skip 0。今回のElectron GUI smokeは未実行であり、別途直近実行はWindow生成前`2147483651`で終了。Windowsイベントログは実行host権限で読めず、アプリ実行環境に見える仮想化LocalAppDataにはElectron名のWER/CrashDumps記録がないため、起動原因は未特定。

設定検索変更後の可視smokeも再実行し、ElectronはWindow生成前に`2147483651 (0x80000003)`で停止した。runnerは所有証跡を削除し、残留processなし。MCP tokenの実操作・画面遷移・表示配置は未確認。

2026-12-09追記：`token`単独検索でscoreが同率になるモデル/MCP設定を両方展開し、該当が複数あることをstatusへ伝える。自動scrollは先頭候補だけに限定し、複数smooth scrollが競合しないようにする。smokeは両sectionの開状態と先頭候補の実矩形/viewport到達を判定し、検索解除後の状態復元を続けて確認する。`MCP token`/`model token`はそれぞれ単一sectionへ絞る。設定検索・smoke証拠test 52件、全Node suite 1,107件成功・失敗0・skip 0。実Electron遷移と矩形はruntime起動障害により未確認。

2026-12-09追記：`connection profile`検索の誤誘導を修正し、model-profile sectionと親model sectionを開く実遷移・配置計測をsmokeの必須条件にした。更新後の全Node suiteは1,107件成功・失敗0・skip 0。GUI smokeはElectronのWindow生成前終了`2147483651 (0x80000003)`で失敗。GUID所有証跡はrunnerが削除し、残留processなし。最新UIの可視表示・rectは未確認。

2026-12-09追記：設定の実ラベル8種から検索し、model-profile/OpenAPIの正しいsection開閉、誤った競合sectionの閉状態、遷移後summaryの実矩形とviewport到達性をsmoke gateに追加。`表示名`、Model ID、Completion/Embedding API path、接続テスト、OpenAPI server/credentialを照合する。全Node suite 1,108件成功・失敗0・skip 0。変更後GUI smokeはWindow生成前`2147483651 (0x80000003)`で停止し、追加経路の実画面・rectは未確認。証跡は削除済み。

2026-12-09追記：active profile selectorはmodelへ、profile managerの画像/音声能力はmodelとmodel-profile双方へ誘導するラベル区分を追加。smokeは3語の展開先、競合区分状態、summaryの実rect/viewport到達を追加測定する。全Node suite 1,108件成功・失敗0・skip 0。更新後smokeもElectronがWindow生成前に`2147483651 (0x80000003)`で終了し、実測未確認。GUID所有証跡は削除済み。

## 2026-12-09 設定検索から実コントロールへの到達

「表示名」「Model ID」「Completion/Tokenizer/Embedding API path」「接続をテスト」「操作するサーバー」「Bearer tokenまたはheader API key」は、見出しではなく対応する入力・選択・ボタンを検索移動先とする。検索で必要な親Disclosureを展開し、次の描画frameで対象へ移動する。GUI smokeは対象コントロール自体の矩形をviewportと照合する。ヘッドレス設定検索test 19件成功、全Node suite 1,110件成功・失敗0・skip 0。Electron smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実UIの移動・矩形は未確認。

## 2026-12-09 設定検索のキーボード確定操作

一意の検索先を表示した状態でEnterを押すと、該当入力欄またはsection summaryへfocusし、statusから操作方法を読み上げる。無効な対象はsummaryへ移り、複数候補ではfocusを維持して利用者が選ぶ。設定検索test 20件、全Node suite 1,111件成功（失敗0・skip 0）。GUI smokeには対象と曖昧検索のfocus検証を追加したが、Electron CLIは`--version`も標準出力なしで終了コード1、GUI smokeはWindow生成前に`2147483651`で停止したため、実キーボード描画・focus表示は未確認。残留Node／Electron processなし。

## 2026-12-09 Session分類2列Gridの実測整合

実DOMからSession行の計算済みGrid track、column gap、border/padding控除後content幅・開始位置を取得し、状態/優先度controlが別々の等幅trackを満たすか検査する。式は`track₁ + gap + track₂ = content幅`、`status.left = content.left`、`priority.left = status.right + gap`、`priority.right = content.right`を1 CSS px許容で照合する。異常なtrack比率の合成配置を拒否し、layout audit 58件・全Node suite 1,112件成功（失敗0・skip 0）。Electron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了したため、実算値によるUI受入れは未確認。

## 2026-12-09 English localeの設定検索

English localeの可視ラベル「Display name」「Test connection」「Server to operate on」「Bearer token or header API key」を検索し、それぞれmodel-profileまたはOpenAPIの正しいsectionと実controlへ到達する語彙・target対応を追加。GUI smokeは4英語経路のsection状態、実control矩形、Enter後focusを測る。設定検索test 21件、全Node suite 1,113件成功（失敗0・skip 0）。Electron smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実英語UIでの結果は未確認。

## 2026-12-09 全設定ラベルの検索対応

設定panel内のlabelをEnglish localeへ解決し、期待する設定sectionへ対応付ける。画像・音声能力はmodelとmodel-profile双方が対象となるため、両sectionを提示する。Conversation表示設定・モデルのbuild/profile選択・profile接続情報・MCP prompt/resource・command policy・OpenAPI認証/入力JSONを検索移動先へ登録。MCPのprompt/resource結果labelは閉じたdialog内のcontrolへscrollせず、対応するdialogを開くbuttonへ移動する。GUI smokeは39個の検索移動先についてsection、競合section、実control矩形とEnter後focusを確認する。設定検索test 22件、全Node suite 1,114件成功（失敗0・skip 0）。Electron smokeはWindow生成前`2147483651 (0x80000003)`で終了し、実画面での受入れは未確認。

## 2026-12-09 操作接続棚卸しの偽陽性修正

操作可能要素の棚卸しで、Renderer内に同じIDが現れるだけの通常buttonを「接続済み」と数えないよう修正。buttonは直接click listenerまたは共有Expanded Composer adapterへの実際のbindingを要求する。フォーム値を送信時に読む入力要素は既存のform経路で判定し、すべての要素が個別イベントを持つかのような主張はしない。専用test 4件、全Node suite 1,115件成功（失敗0・skip 0）。

## 2026-12-09 Project／Session navigation landmark

Project選択・Session移動・管理操作をまとめる主要sidebarは補足領域`aside`として公開されていたため、名前付き`nav` landmarkへ変更する。`#project-sidebar`はCSSとスクロール領域の安定した識別子として維持し、既存レイアウト・到達性検査66件を通過。`aside`で誤った役割を得る状態を先に失敗するテストで固定し、全Node suite 1,117件成功（失敗0・skip 0）。Electron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、今回の表示Accessibility Tree・実画面は未確認。失敗証跡はwrapperの修正により確認でき、終了コード以外のstdout/stderr/startup/Chromiumログは空、一時データcleanup成功、残留プロセスなし。

## 2026-12-09 操作接続監査のblock shadowing

操作要素を取得した変数名を内側blockで再利用し、その別変数へlistenerを付けた場合に、DOM操作が接続済みと誤判定する反例を追加。旧監査で誤合格することを確認してから、listener位置を含むblockの同名宣言を検査する。コメント・文字列内の同名宣言は除外し、通常の直接listenerと共有adapter接続は引き続き認める。操作棚卸しtest 4件成功、全Node suite 1,117件成功（失敗0・skip 0）。

## 2026-12-09 navigation landmarkの実AX確認

Project／Session sidebarを`nav`へ変えた後も、HTML構造だけの検査ではChromiumが実際にnavigation roleと名前を公開するか証明できない不足を補う。Main/Settings表示中のChromium Accessibility Treeを集計し、navigation landmarkが各viewでちょうど1件、無名0件であることをGUI smokeの合否条件にする。診断summaryは個別labelを出さず件数だけを記録する。日本語／Englishの名前辞書も検査する。関連30件、全Node suite 1,118件成功（失敗0・skip 0）。変更後GUI smokeはWindow生成前に`2147483651 (0x80000003)`で失敗したため、実Chromium role/nameの値は未確認。

## 2026-12-09 English navigation nameの翻訳

Project／Session navigation landmarkの英訳辞書だけでなく、静的DOMの`aria-label`翻訳処理へ値を通すtestを追加。日本語名から`Projects and sessions`へ変換し、`documentElement.lang`も`en`になることを確認する。対象test 3件、全Node suite 1,119件成功（失敗0・skip 0）。

## 2026-12-09 主作業領域へ移動するskip link

Tab順の先頭に`主作業領域へ移動`を置き、Enterで現在のprimary viewへ移動する。リンクはfocus-visible時だけ表示し、表示時の高さ44 CSS px、主作業領域は名前付き`region`・tabindex -1で公開する。日本語／Englishのリンク名と領域名を実DOM localizerへ通して確認。GUI smokeは実Electron Tab/Enter入力、先頭focus、focus-visible、activation、遷移先focus、viewport実測rectを合否判定する。関連30件成功、全Node suite 1,121件成功（失敗0・skip 0）。GUI smokeはWindow生成前`2147483651 (0x80000003)`で終了し、実操作・矩形は未確認。

## 2026-12-09 skip link追加後の現状確認

全Node suiteは1,121件成功・失敗0・skip 0。最新の`npm run smoke:electron`はWindow生成前の`2147483651 (0x80000003)`で終了し、skip linkの実Tab/Enter、focus移動、実矩形はこの実行環境では再確認できなかった。子出力は改行のみ、stderr/Chromiumログは空。smokeの一時証跡は所有規則でcleanupされ、Node／Electron残留processはない。DOM/ヘッドレス契約と実Windowの受け入れを区別し、実操作・配置は未確認として扱う。

## 2026-12-09 HTML操作経路棚卸しの判定強化

操作要素のID参照だけではイベント接続を証明できないため、入力系要素の棚卸しを修正した。所有formのsubmit、対象イベント、共有Adapterの呼出し、操作処理が読む`.value`、`readonly`表示専用の分類を照合する。参照だけ・コメントだけ・文字列だけの反例は不合格、静的HTML操作要素は現行0件未分類。専用testは4件成功し、全Node suiteは1,121件成功・失敗0・skip 0。コード棚卸しは操作後の状態や副作用の実証ではなく、Electron実Windowによる再確認は起動障害のため未確認。

## 2026-12-09 動的操作要素の棚卸し範囲

Rendererソース上の動的button生成点を37箇所確認した。静的HTMLの操作route testはこれらを一括では照合しないため、生成元・イベント/委譲先・GUI smoke操作・最終状態検査を次の棚卸しで対応付ける必要がある。この数はテスト欠落件数を意味しない。動的buttonの実DOM操作・支援技術での最終状態は、Electron runtime障害のため今回実測していない。

## 2026-12-09 動的button委譲経路

会話・Composer操作9種、コードコピー、参考文書解除の11種類について、生成時の`data-*`とclick委譲元の実selectorを対応付ける契約testを追加した。別親へのlistenerとselector不一致を拒否し、現在のRenderer実装は全件対応した。既存GUI smokeには各操作の実clickと結果確認があるが、変更後の実Electron画面はruntime起動障害により未確認。
2026-12-09追記：Rendererが生成する動的button全37箇所について、DOM挿入前に`button`または`submit`を明示する契約を追加。未指定buttonおよび挿入後に型を指定する反例を専用testが検出し、現行Rendererに違反なし。Node suite 1,123件成功・失敗0・skip 0。テスト実行は約9秒で完了し、実行環境が応答することを確認。ElectronはWindow生成前に異常終了する既知制約があるため、実画面での配置・遷移確認は未確認。

## 2026-12-09 最新GUI smoke

`npm run smoke:electron`を再実行した。4.1秒でElectronがWindow生成前にexit `2147483651 (0x80000003)`となり、stdoutは改行のみ、stderr・startup log・Chromium logは空だった。失敗時の生JSONは終了後に整理され、smoke所有一時データのcleanup成功、終了後Node／Electron processなし。今回も配置矩形・画面遷移の実測は得られず、Node suiteの成功をGUI受入れの代用とはしない。

## 2026-12-09 高ズームdialog測定の対応付け

200%表示probeは全dialogを開くが、配置audit側で共有された全open履歴から狭いviewportの記録を抽出すると、各記録が当該高ズームprobeで得られたsampleかを厳密に対応付けられない条件があった。probeが各dialogのopen前後で増えた観測だけを収集し、同一dialog IDと200%用viewportを持つ実矩形・scroll・操作標的sampleを要求するよう変更。配置runnerもprobeが返すsample集合に限定して監査する。先行追加した契約testは旧配線で失敗後、修正で成功。全Node suite 1,124件成功・失敗0・skip 0、main/runner構文検査成功。変更後`npm run smoke:electron`は4秒でWindow生成前にexit `2147483651 (0x80000003)`となり、stdoutは改行のみ、stderr・起動ログは空。失敗時の生JSONは終了後に整理済み。今回の実配置・遷移は未確認。

## 2026-12-09 表示切替時のfocus遷移

設定/会話切替操作でpanel可視状態と`aria-expanded`は更新されていたが、切替ボタンからフォーカスが表示先の主要操作へ移らなかった。回帰testは修正前に失敗。共有遷移関数から設定検索入力へfocusし、会話復帰時は依頼欄が利用可能ならそこへ、利用不可ならProject/Session検索へ移すよう修正した。`primary-view-accessibility` test 5件成功、全Node suite 1,125件成功・失敗0・skip 0。WPF版の常時表示ナビゲーション＋主領域という関係、WPFの3タブからElectronの検索可能な開示リストへの変更もレビュー対象として照合した。変更後`npm run smoke:electron`はWindow生成前にexit `2147483651 (0x80000003)`となり、実focus、画面遷移、viewport別の実DOM矩形を確認できなかった。Electron起動可能な実行環境での可視確認が残る。

後続レビューで、既存の可視GUI smokeが画面切替のARIA/hidden一致だけを受け入れ、実focus先を検査していないことを確認。修正前に失敗するsmoke契約testを追加し、設定検索欄・Composer（disabled時はSession検索欄）を期待先として実切替後の`document.activeElement`を回収、各focus判定をsmoke合否へ接続した。期待ID/実ID/一致値はlabelや入力本文を含めず結果要約へ残す。要約契約testを含む対象30件成功、全Node suite 1,126件成功・失敗0・skip 0。PowerShell suiteは392件成功・失敗0。更新後`npm run smoke:electron`はWindow生成前にexit `2147483651 (0x80000003)`となり、実focusと表示矩形は未回収。Node/Electron残留processなし。

## 2026-12-09 最新全件suiteと実行環境応答

- Electron GUI関連を含むNode suiteは1,126件中1,126成功、失敗0、skip 0（約5秒）。PowerShell suiteは392件中392成功、失敗0（約50秒）。現時点の通常テスト失敗は0/1,518件。
- Electron可視smokeは3.8秒でWindow生成前に終了コード2147483651（0x80000003）。実Window回収0/1、矩形・overflow・画面遷移の今回の実測0件。終了後のNode/Electron残留processは0件。テストsuite成功をGUI実描画受け入れの代替にはしない。
- 作業環境の応答確認としてNode/PowerShell suiteとGUI smokeが応答・終了し、実行中コマンドは0件。GUI起動失敗原因の特定とWindow実測が残る。

## 2026-12-09 プルダウン状態描画とsuite再確認

CSS棚卸しでselect本体とoptionのhover状態が未定義であることを特定。共通GUI指示にあるプルダウン本体・選択肢のテーマhover、選択状態の前景／背景コントラスト、無効選択肢の判別状態を満たしていなかった。先にCSS契約testを追加し、修正前は15件中1件失敗（select:hoverの背景規則が空）となることを確認。その後、native selectの操作・キーボード・アクセシビリティ意味を維持したままテーマ色を使うselect hover/activeとoption通常/hover/checked/disabled色を追加。対象test 15/15、Node全suite 1,127/1,127、PowerShell全suite（hidden STA含む）392/392、失敗0。通常suite合計1,519/1,519成功。

同変更後のElectron可視smokeはWindow生成前3.6秒で2147483651（0x80000003）となり、実DOM computed styleのoption hover確認0/1、実Window配置0/1。終了後Node/Electron process 0件。GUI表示でoption状態を確認できないため、CSS契約passを実描画受入れへ繰り上げない。

追記のLight/Dark contrast gateは3状態×2テーマの6組中6組が4.5:1以上。最低値は無効状態のlight optionで6.58:1だった。検査はテーマJSONの実色から計算する。

## 2026-12-09 Chromium標準selectの共有テーマ描画

Electron同梱Chromium 156でサポートされる`appearance: base-select`を単一選択dropdownへ限定適用し、popup領域・選択肢・選択矢印をCSSと既存SVG資産で共有描画するよう変更。size属性を持つlistboxは除外。option行は44 CSS px以上、長い候補群は60vh/32rem以内でscrollし、矢印の開閉表示は200ms（reduce-motion時0ms）。forced-colorsではnative appearanceとOSシステム色へ復帰する。Chromium資料ではHTML selectの標準値・JavaScript interface・focus/アクセシビリティ管理が保たれるが、実Electron GUIはWindow生成前終了のため、キーボード・選択後の値・popup矩形・狭小viewportでのpopup実描画は未確認。Node 1,127/1,127、PowerShell 392/392、対象CSS契約15/15。computer-useやWindows UI自動操作は使用していない。

## 2026-12-09 設定Disclosure hoverの視認性

WPF TabItem hoverを想起できるよう、Electronの設定Disclosure summaryで背景・文字色を200ms ease遷移させ、`prefers-reduced-motion`時は0msにする。hover/active/openの完成色および矢印の共有SVG描画は維持。修正前test failure 1/1を確認し、適用後関連test 18/18成功。Node suite 1,127/1,127、PowerShell suite 392/392（hidden STA含む）。可視smokeはWindow生成前0x80000003となり、Disclosureの実hover/frame状態の計測0件。

## 2026-12-09 テキスト入力の操作状態

text/search/number/password inputおよびtextareaのhover・focus境界がなかったため、共有accent境界を設定。検索icon付きfieldは内側inputのhover時にもwrapper枠を更新し、focus-withinは既存のキーボードoutlineと境界を併用。contrast testはlight/dark 2/2テーマで3:1以上。修正前の関連契約失敗1/1、修正後関連style suite 16/16、Node全件1,128/1,128、PowerShell全件392/392（hidden STA含む）。可視GUI smokeはWindow生成前の同じ0x80000003で失敗し、hover/focusの実表示と配置の確認0件。

## 2026-12-09 会話の読み幅と専門機能の段階的表示

会話本文は主文字色、中央配置、最大72chとし、利用者の幅設定値に比例する上限を計算する。GUIレイアウト採取では最大文字サイズ・200%表示の実DOMからフォント、設定幅、max-width、親領域、描画幅を回収し、幾何条件の両上限を超えた場合に失敗する。低頻度の画像・音声・録音操作を初期閉の「メディア処理」Disclosureへまとめ、GUI smokeでも操作前に開く。Composer・添付・Web検索・メモリ操作のアクセス経路は維持。

修正前配置契約の失敗1/1を確認後、対象レイアウト/会話/メディア契約65/65成功。英語辞書漏れ修正後はNode全件1133/1133、PowerShell全件392/392（hidden STA含む）。`git diff --check`とMain/Renderer構文検査も成功。Electron smokeはWindow生成前の2147483651で終了し、実GUI配置・画面遷移の実測0/1。終了後Electron/Node残留process 0件。GUIの視覚受入れはWindow起動可能環境で必要。

## 2026-12-09 参考情報のDisclosure

Web検索・個人メモリ挿入の2操作を初期閉「参考情報」Disclosureへまとめ、開いた後の配置は幅に応じて折り返す。workspace文書添付とComposerは直接アクセスを維持。GUI smokeは2操作とも先にDisclosureを開いてから実操作する。HTML構造・Grid配置・smoke経路の関連test 5/5、Node全件1134/1134、PowerShell全件392/392（hidden STA含む）。GUI smokeはWindow前に2147483651で終了し、実画面のDisclosure描画・遷移の実測0/1。終了後Electron/Node残留process 0件。

## 2026-12-09 Sidebarプロフィール管理の段階表示

作業プロフィール管理・SillyTavern card取込・Open WebUI Skills取込の3操作を、初期閉の「作業プロフィール」Disclosureへ移した。sidebarの作成・検索・最近Session・Project一覧は従来の順で常時見える領域に残す。Nodeの構造/順序/smoke契約9/9、Node全件1135/1135、PowerShell全件392/392（hidden STA含む）。Electron smokeはWindow生成前の2147483651で終了し、実際のDisclosure状態・sidebar測定・profile遷移は0/1。終了後Electron/Node残留processなし。

## 2026-12-09 Side chatの補助ナビゲーション

一時チャットの直接操作を維持し、選択中会話の文脈を使うside chatを初期閉「追加の会話」Disclosureへ移した。英語静的辞書と実GUI smokeのsummary clickを更新。関連構造/操作/locale契約3/3、Node全1137/1137（通常filesystem権限で実行）、PowerShell/STA392/392。sandboxでNode suiteを実行した際はsnapshot blob作成のhardlink 2件がEPERMだったが、専用テストは通常権限で成功し、Node全件も1137/1137成功した。コード変更なし。可視Electron smokeはWindow生成前2147483651で終了し、実画面のDisclosure操作とrect計測0/1。

## 2026-12-09 画面テーマとsettings navigation

「画面テーマ」select/statusをProject/Session sidebarから「表示設定」Disclosureへ配置変更し、全体設定とProject navigationの役割を一致させた。settings searchに「画面テーマ」「Appearance」から当該selectを開きfocusする経路を追加。GUI smokeは設定viewを切替え、実summary操作で表示設定を開いてテーマ/表示値を更新・永続化し、会話viewへ戻ってProject作成する順にする。無設定時のTab遷移はkeyboard shortcutsからProject名入力へ進む。関連操作契約33/33、Node 1136/1136、PowerShell/STA 392/392。GUI smokeはWindow前に2147483651となり、表示状態・実focus・テーマ描画・配置測定は0/1。

## 2026-12-09 Session検索補助の段階表示

常時の検索説明を短いヒントにし、OR・引用phrase・wildcard・tag/project/pinned/archived/case filterの構文を初期閉「検索構文」へ集約。入力の`aria-describedby`は常時可視の短いヒントへ関連付ける。480 CSS px測定時はsmokeがDisclosureを実summaryから開き、short-helpの描画行と詳細文の実行矩形・折返し・横overflowを採取して監査する。関連契約63/63、Node1136/1136、PowerShell/STA392/392。GUI smokeはWindow生成前2147483651で終了し、実画面寸法・展開文の折返し・検索操作結果は0/1。

追加修正: placeholderに残っていた`OR`/`tag:`を除き、「セッション名・本文を検索」へ統一して英語訳も追加。アクセシビリティ・検索smoke契約4/4、Node全件1137/1137、PowerShell/STA392/392。sandbox下ではsnapshot hardlinkの`EPERM`2件とNode/smoke並行実行時のevidence-prune競合が起きたが、通常filesystem権限で逐次実行したNode suiteは1137/1137・exit 0。可視Electron smokeはWindow生成前2147483651で、画面上のplaceholderと検索結果は未測定0/1。

## 2026-12-09 Session分類の段階表示

Session行では頻繁な選択だけを常時操作として残し、状態・優先度selectを既存の初期閉「その他の操作」Disclosureへ配置した。非表示の分類要素は実DOM構築契約で検査し、GUI smokeはDisclosureを開いた後の表示矩形を条件に保存操作を行う。英語locale smokeもDisclosure子孫からselectを取得する。

修正前failure 1件、修正後関連契約17/17、Node全件1,138/1,138、PowerShell/hidden STA 392/392。sandbox下Node初回の2 failureは専用一時ディレクトリへのhardlinkが`EPERM`となった環境制約で、通常filesystem権限の再実行は全件成功。Electron smokeはWindow生成前終了コード2147483651（0x80000003）。実Session行・Disclosure表示矩形・画面遷移の今回計測は0/1。

## 2026-12-09 実Electron配置・操作の受入確認

Electronを実Windowで起動し、日本語/英語locale、Tab・Shift+Tab、skip navigation、Session検索、通常/最小/200%表示、Dialog表示を含むGUI smoke 1/1が成功した。レイアウトはスクリーンショットの目視採寸ではなく、DOMの実矩形、スクロール経路、計算済みFlex/Grid、viewport、操作状態から判定する。

再現・修正したsmoke/監査不具合は次の9種類。

1. Session選択直後のfocusをDisclosure展開後に測る計測順誤り。
2. 200% Session行に4操作常時表示を要求する旧基準と、選択+Disclosureの段階表示設計の不一致。
3. Session分類の旧Grid/常時表示前提と、Disclosure内Flex領域の現行配置の不一致。
4. Light/Dark色およびWindows表示倍率由来のborder幅差を共有Dialog形状差と誤認する比較条件。
5. Prompt履歴Dialogのcheckboxラベルが24px高で、44px標的条件を満たさない実UI。
6. Session検索後にdetached DOMを表示中と判定するGUI smokeの参照更新漏れ。
7. Tabイベント欠落時に診断処理が先に例外終了するsmokeの耐障害性不足。
8. Tab送信前にWindow/WebContentsの入力focusが安定せず、skip-navigationの先頭focusが2回連続で失われるsmokeタイミング競合。実focusを戻し2描画frame待ってから入力する。
9. Chromiumの`checkVisibility()`は閉じた`dialog`内のDOM要素を可視と報告し、操作到達分母へ混ぜていた。閉じた`dialog`と`details`子孫を除外する。

さらに、Electron GUI smokeの結果JSONが旧1 MiB stdout上限を超えて切断されるため上限を16 MiBへ変更した。HTMLのID付き静的操作要素は210/210がRenderer/native disclosure/所有formへ接続される契約で検査し、動的委譲button経路は11/11の生成属性・親selector対応を検査する。実操作イベント証跡では全DOM操作標的380件中302件に少なくとも一つのイベントが到達。smoke時点で表示・有効な要素は29/29に到達し、未到達0件。非表示・未接続相当346/380、可視無効5件を操作可能要素の合格率へ混ぜない。Node全件1,145/1,145、PowerShell全件392/392（hidden STA含む）。全件失敗0件。外部モデル呼出しなしでGUI smoke 1/1完走し、Electron統合smoke後の残留プロセス0件。

WPF版XAMLとの原則照合では、領域分割、共有palette/視覚状態、標準操作意味とkeyboard/accessibility、頻出操作と低頻度操作の階層の4/4をElectron実画面で確認した。WPF版の固定Window/設定Tabをそのまま写すのではなく、Electron版のresponsive領域、検索可能な設定、段階表示へ置き換えている。実DOM操作対象380件中302件でイベント到達。smoke時点で表示・有効な操作要素は29/29到達、未到達0/29。非表示・未接続相当346/380、可視無効5件はこの分母に含めない。skip-navigationの実Tab先頭、focus-visible、Enter、主領域focus到達がすべて成立した。GUI smoke 1/1、GUI個別check 341/341、直近の該当契約44/44成功。過去の180秒timeoutは再現しなかったが、その単発timeout自体の根本原因は未確定。利用者参加型比較評価は0/1で未実施のため、学習時間や作業効率の改善は実証済みと扱わない。

2026-12-10追記：smoke内で編集可能なフォームへ値を直接代入していた経路をbubbleする`input`/`change`イベントに変更した。English locale専用Rendererは再読込でmain smokeのtest helperが消えるため、locale smoke開始時にも同じ操作helperを定義する。操作対象は実Electronで382件中364件到達、未到達18件、表示・有効29件は29/29到達、GUI個別checkは342件成功。Node suiteは1,188/1,188成功、失敗0、skip 0。未到達18件の内訳は非表示・未mount要素、無効button、read-only preview、別Renderer内でのみ操作するfield、未操作の代替cancel/close経路を含み、未操作一覧を証拠JSONへ保存して検査する。全操作契約の完了を意味せず、残る18要素の意味・別Renderer台帳統合・macOS/Linux・配布版は確認継続。

同日後続実行では、MCP resource/promptの閉じる操作後にダイアログが閉じComposer下書きが保持される一方、起動buttonへfocusが戻らない不具合を実Windowで再現した。resource側の`activeElement`はdocument body、prompt側は`conversation-request`であり、close event後と次frame後の復帰も試したが、GUI smokeのfocus条件は未達（`npm run smoke:electron` exit 1）。失敗時にMCP cancel後のdialog状態・下書き・activeElementを診断出力する。関連MCP race/GUI契約testは28/28成功。通常のNode全suiteはsandboxの一時領域hardlink制約を回避した通常Windows権限の実行で1,194/1,194成功、失敗0、skip 0。GUI smokeは受け入れ不合格のため、GUI全操作の成功や継続動作を主張しない。失敗証拠はrunnerがpruneし、`tests-node/evidence/`をcheckoutへ残さない。

上記のfocus失敗は、smokeが`#settings-panel`を非表示にした状態で、その子孫のMCP操作buttonを直接`.click()`していたためだった。MCP操作前に設定切替buttonとMCP disclosure summaryを実際に操作して可視にし、起動buttonのfocus可能状態も確認する手順へ修正した。MCPのdialog closeは既存の`connectDialogFocusReturn`共有Adapterへ接続し、取消後のnative focus復帰と他要素へ移った際にfocusを奪わない契約を再利用。MCP操作後は会話へ戻って後続Project操作を行う。修正後の可視Electron smokeは成功、Electron 45.6.1／Node 24.23.0／Chromium 156.0.8078.129、GUI check全件成功、382要素中370要素がclick/input/change到達、可視・有効29/29操作済み、未操作12要素（すべて実行時は非表示または未mount）、起動失敗ログ=true・終了code=1。Node全suite 1,194/1,194成功、失敗0、skip 0。関連dialog focus/MCP race/GUI契約test 31/31成功。ローカル証拠はrunner終了後にpruneし、`tests-node/evidence/`は存在しない。未操作の非表示12要素、別Rendererの操作台帳統合、macOS/Linux、実配布物と実モデル、remote CI反復は未確認のままである。

同日のMCP修正後Windows x64配布smokeも`npm run smoke:packaged-electron`がexit 0。Electron 45.6.1の生成`Ataraxia.exe`起動・GUI操作・終了を確認し、GUI判定346件成功、dialog accessibility 30/30、確認dialog 6/6の初期focus/Escape条件、英語locale合格、レスポンシブ配置15状態、search配置15標本、通常/200% dialog各30種類の測定を通過。ASAR 1,066項目、third-party notices同梱、ユーザーモデルと開発ツールの除外を確認し、GUID所有一時bundleをcleanupした。runnerが子GUIの大量stdout/stderrを端末へ複製していた問題も修正し、証拠を完全計測のまま保持して、通常出力を3,193文字の要約へ縮小した。package runner契約testとsummary testは23/23成功。配布Windows smokeはこの環境での単発受入結果であり、macOS/LinuxとCI反復は未確認。

2026-12-10追記：英語localeの独立Renderer操作台帳をGUI受入れに追加し、実Window smokeでfocus復帰とSession依存操作を再監査した。プロフィール管理・取込dialog取消、一時チャット・Side chatの開始元focus復帰、Side chat用Session選択後のDOM再描画、emoji pickerの選択置換・caret復帰、空Composer送信拒否を実操作して確認する。日本語rendererの可視・有効要素は未操作0。英語rendererは493要素中71要素に実操作eventがあり、実行時表示・有効20要素は20/20操作、未操作0。絵文字の入力範囲終端を誤った失敗と、Session再描画後の古いDOM参照・閉じたdisclosureを使う失敗をsmokeが検出し、修正後にGUI 346検査が成功。全Node suite 1,200/1,200、失敗0、skip 0。起動失敗ログ=true、失敗process終了code=1。これはWindowsの単発source GUI実行であり、実配布GUI、macOS/Linux、remote CI反復、非表示状態全件の操作受け入れは未確認。

2026-12-10追記：Session切替中の非同期会話読込とSide chat起動の競合をWindows英語locale GUI smokeで再現した。Session行は選択状態になっていたが、会話読込完了前にSide chatが有効化され、初期文脈の準備に失敗した。回帰testでconversation readを保留し、読込中はSide chatがdisabled、正常描画後だけenabledとなることを先に失敗・修正後通過で確認した。Rendererは会話読込失敗時もSide chatを無効のまま保ち、英語locale smokeはボタン有効化を待つ。修正後のWindows可視`npm run smoke:electron`は成功し、Electron 45.6.1／Node 24.23.0／Chromium 156.0.8078.129、Main Rendererの表示・有効操作29/29を確認した。意図した起動失敗processのログ記録=true・終了code=1も確認した。全Node suiteは1,213/1,213成功、失敗0、skip 0。runner後に`tests-node/evidence/`は存在しない。これはWindowsの今回の実行であり、macOS/Linux CI反復、実データの旧path移行、英語以外の全locale/状態は引き続き未確認。

同日の変更後、Node 22.15.0から`npm run smoke:packaged-electron`を実行し、Windows x64向けに生成した実`Ataraxia.exe`を起動した。終了code 0、Electron 45.6.1、GUI check 346件、dialog accessibility 30/30、確認dialogの初期focus/Escape契約6/6、英語locale、responsive layout 15状態、検索layout 15標本、通常/200%表示それぞれ30種類のdialog測定を確認した。起動失敗ログtrue・失敗process終了code 1、diagnostic bundleとWorkflow diagnosisも確認。ASAR 1,067項目にthird-party noticesがあり、ユーザーモデルと開発ツールが含まれない。`tests-node/evidence/`とGUID所有のpackaged smoke bundleは終了後に残らない。これは今回のWindows x64配布物の証拠であり、macOS/Linux配布・CI反復、実モデル、実ユーザーデータ移行の完了を示さない。

2026-12-10追記：MIG-10会話分岐マップのWindows可視操作を再検証した。子Sessionを選択してマップを開き、現在Session識別、取消後の選択・focus保持、親Sessionの明示選択後の切替まで行う。最初のGUI実行ではsmokeが子Sessionを選択しておらず、再実行ではdialog close/focus復帰前に再度開く競合を検出した。選択順、再描画後のlive DOM読取、cancel focus完了待ちを修正し、source GUI smoke成功。snapshot名とprofile import review JSONは入力helperを通して`input`を発火させた。修正後のsource GUIは401要素中390要素に実操作を記録し、表示・有効29/29要素へ到達した。未操作11件はreadonly preview 2、孤立blobがなく無効な整理button 1、再描画でdetachedになった動的要素8であり、これら全状態の操作までは確認していない。Node全suiteは1,278/1,278成功、失敗0、skip 0。変更後のWindows x64配布`Ataraxia.exe` smokeも終了code 0、GUI 348 checks、dialog accessibility 34/34、確認操作7/7、ASAR 1,076 entries、notice同梱、モデル/開発ツール除外で成功した。source/package両runnerは所有evidenceと一時bundleを削除した。macOS/Linux、remote CI反復、実モデルと実利用者データは未確認。

同日のGUI未操作要素の追試では、summaryへread-only状態と値を持たない`data-*`属性名を加え、閉じたMCP preview 2件、disabled snapshot cleanup 1件、DOM再描画後の古いinstance 8件を分類した。古いinstanceはSession select、変数入力、response candidate favorite/refine/model comparison、recent Session select、Project rename input/buttonの各属性名を保持する。Windows source GUIは終了code 0、GUI判定348/348、表示・有効29/29、操作event到達390/401。関連契約51/51、Node全suite 1,278/1,278（失敗0、skip 0）。`tests-node/evidence/`は削除済み。この結果はsource GUIの今回のWindows実行であり、配布exeの同版追試、macOS/Linux、remote CI反復は別途確認する。

追試後の同一変更を含むWindows x64 package smokeはexit 0。生成した`Ataraxia.exe`の起動・GUI smoke・診断bundle・Workflow diagnosisを確認し、GUI 348 checks、accessibility dialog 34/34、confirmation 7/7、responsive layout 15状態、search layout 15標本、通常/200% dialog各34種類を測定した。ASAR 1,076項目、third-party notices同梱、ユーザーモデル・開発ツール除外を確認し、GUID所有一時bundleとGUI evidenceは削除済み。他OSの配布・実画面は未確認。

2026-12-10追記：Projectの会話import画面からSillyTavern JSONLを選び、合成Sessionの作成、source format、user/assistant本文、応答候補2件、active swipe、画面statusと永続Store読戻しをWindows可視Electron GUI smokeで確認した。初回smokeは検証側が候補の`response`を参照し、さらにactive候補IDのmessage indexを1つずらしていた。Domainの保存形式（`response_text`、`import-00001-01`）に合わせてGUI gateを修正し、修正後source smokeはexit 0、可視・有効29/29、現行操作未検証0。Node全suiteは一度sandboxの一時hardlink制約で1,384/1,387となったが、ユーザー許可済みWindows filesystem実行権限で1,387/1,387成功（失敗0、skip 0）。Windows x64 `Ataraxia.exe`のpackage smokeもexit 0、GUI 362 checks、dialog 36/36、確認dialog 7/7、診断bundleとWorkflow diagnosisを確認した。runnerがevidenceとGUID所有bundleを削除し、`tests-node/evidence/`は残らない。native file picker、実利用者のJSONL、macOS/Linux、remote CI反復は未確認。

同日、Projectの会話import画面からAtaraxia JSONL exportも合成fixtureで取り込み、`ataraxia_jsonl` metadata、user queryとReporter回答の本文、2 entryのStore読戻しをsourceおよび配布exeのWindows GUI smokeで確認した。fixtureに不正な非UUID entry IDを置いた初回実行はDomain validationで拒否され、export形式と同じUUIDへ修正後に通過した。role_resultの非Reporter値は会話entryとして復元されないことも照合する。Node全suiteは1,388/1,388成功、source GUI smokeは29/29可視有効操作、配布`Ataraxia.exe` smokeは363 checksで成功。`tests-node/evidence/`、GUID所有package bundle、ZIP cacheは残らない。native file pickerと実利用者データ、macOS/Linux、remote CI反復は未確認。

2026-12-10追記：同じProject import画面経路にLibreChat再帰JSONの合成caseを追加した。実importボタンから親質問と選択したassistant leafを取り込み、非選択branchの除外数1、`librechat_json` source metadata、本文2件を永続Storeから読戻す。GUI結果JSONと配布smoke parserはOpen WebUI JSON、SillyTavern JSONL、Ataraxia JSONL、LibreChat JSON、ChatGPT ZIP、およびZIP取消後のSession不変を個別gateとして必須にする。Windows source GUI smokeは6 gateすべて成功、29/29可視有効操作・現行未検証0。Windows x64 `Ataraxia.exe` package smokeは364 checks成功し、同じ6 gate、起動失敗ログ、診断bundle、Workflow diagnosisを確認。Node全suiteは1,391/1,391成功（失敗0、skip 0）。GUID所有一時ZIP cacheとpackage領域は削除し、`tests-node/evidence/`は存在しない。native pickerによる実ファイル選択、実利用者データ、macOS/Linux、remote CI反復は未確認。

2026-12-11追記：GUIテーマのsystem選択ではElectron NativeThemeの`updated`購読をMainで受け、信頼済みIPCを通じ解決済み外観をRendererへ反映する。可視smokeは注入した合成system外観を切り替え、適用後の基準色へ戻ることを確認した。source GUI 81.397秒／上限100秒、配布`Ataraxia.exe` GUI 82.350秒を含むlane 87.914秒／上限105秒で成功。操作棚卸し331件、現行未確認control 0、dialog 40/40、確認操作7/7。macOS/Linux実画面とremote CI反復は未確認。詳細は`NODEJS_MIGRATION_TRACEABILITY.md`を参照。

2026-12-12追記：継続検証を再実行した。sandbox既定条件ではsnapshot blob公開のhardlink作成がEPERMとなり、CLI/session snapshot/filesystem adapterの計4テストが失敗した。明示許可済みのテスト専用一時hardlink条件でNode全suiteを再実行し、1,705/1,705成功、失敗0、skip 0、6.843秒／上限20秒、evidence prune 259 ms／上限2.5秒を確認した。Windows Electron source GUI smokeは98.620秒／上限110秒で成功し、332要素の操作棚卸し、現行未確認0、可視有効31/31操作、Chromium Markdown描画、読み上げ、Session snapshot管理を確認した。生成evidenceはrunnerが回収し、`tests-node/evidence/`に残存ファイルはない。今回のsource GUI単発結果は配布物、他OS実GUI、remote CIの反復結果を代替しない。

同日追試：user-data、起動失敗ログ、診断ログ、Workflowログのpath組立を共有Node Path Adapterへ統一した変更を含め、Node 22.15.0全suite 1,705/1,705成功（7.067秒／上限20秒）、Electron同梱Node 24.23.0全suiteも1,705/1,705成功（11.992秒／上限40秒）。Windows source GUI smokeは98.639秒／110秒で成功し、起動失敗ログ出力path・操作棚卸し332件・未確認0・可視有効31/31を確認。配布`Ataraxia.exe` smokeは386 checks、lane 106.173秒／150秒で成功し、起動失敗ログ、診断bundle、Workflow diagnosis、dialog 40/40、confirmation 7/7を確認した。source/package evidenceはrunnerがpruneし、テスト後の`tests-node/evidence/`は空または不在。実macOS/Linux実GUIとremote CIは未確認。

2026-12-12追試：sandbox既定条件のsource GUI smokeは起動直後に`2147483651 (0x80000003)`で終了し、内部timeoutには達しなかった。同一hostの許可された統合実行条件ではsource smokeが98.460秒／110秒でPASSし、Electron 45.6.1／Node 24.23.0／Chromium 156.0.8078.129、操作要素332件、現行未確認0、表示・有効31/31操作済み、Markdown実DOM gate trueを確認。続けてGUID所有一時bundleから生成したWindows x64 `Ataraxia.exe`も起動・操作・終了までPASSした。386 checks、配布lane 106.161秒／150秒（packaging 5.991秒、GUI 99.939秒、English locale 22.531秒）、操作未確認0、dialog accessibility 40/40、confirmation 7/7で初期focus・Escape成立、layout 15状態の横overflow 0を確認。ASAR 1,181項目、第三者notice同梱、利用者modelと開発tool除外。意図的な起動失敗ログ、診断bundle、Workflow diagnosis、会話contextの保存状態不変も成功。GUI/source/package evidence、GUID所有一時bundle、対象プロセスは終了後に回収・不在を確認した。このWindows単回受入結果はmacOS/Linux実画面、remote CI反復、全OS配布を代替しない。

同日追試：source GUI smokeの完全summaryに操作履歴・配置配列が大量に含まれ端末出力を約1.5 MBまで増やしていたため、通常実行は件数・失敗数・可視操作数・Markdown gateの要約だけを出すよう変更した。配布smokeが必要とする完全summaryは明示trace実行時だけ出力し、証拠JSONと配布runnerのparser契約は維持する。Node 22全suite 1,710/1,710（6.950秒／上限20秒）、Electron同梱Node 24 suite 1,710/1,710（365 files・10 batches、11.994秒／上限40秒）。変更後のsource GUI smokeは98.757秒／110秒でPASS、386 checks、操作要素332件、未確認0、可視・有効31/31操作済み、Markdown gate true。端末には小さいPASS要約とevidence pathだけが出力され、詳細evidenceはrunnerで回収された。配布実GUIの変更後追試とmacOS/Linux/remote CIは未確認。

同日追試：compact runner変更後のWindows x64 `Ataraxia.exe`配布GUI smokeも成功した。lane 106.070秒／上限150秒、GUI 99.698秒、386 checks、操作未確認0、dialog accessibility 40/40、confirmation 7/7、15 layout状態で横overflow 0。source runnerが通常要約を出し、package runnerが明示traceの完全summaryを解析できることを実起動で確認した。今回のGUID所有bundleとevidenceはrunnerが削除し、今回のbundle path、evidence directory、Ataraxia processはいずれも不在。macOS/Linux実GUIとremote CI反復は未確認。

