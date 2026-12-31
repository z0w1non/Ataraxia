# GUI操作可能性の検証記録

操作経路を検査する機械処理用の契約は[テスト資産](../tests-node/contracts/ui-operation-contracts.json)に置く。以下の検証結果は記録時点の環境と対象範囲に対応する。

冒頭の2026-12-06時点の棚卸しとWPF関連記録は旧基盤の履歴である。現行Electronの検証は [Electron移行中の操作確認](#electron移行中の操作確認) と [操作契約](../tests-node/contracts/ui-operation-contracts.json) を参照する。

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
| 設定・表示 | テーマ、会話文字サイズ・幅、動きを減らす、自動追従、設定検索による表示・モデル・接続プロファイル・MCP・コマンド許可・OpenAPI・Web検索sectionの展開 | 選択値が保存・再読込され、会話DOMの描画、動き、追従へ反映される。reduce motion有効時は設定検索によるグループ移動も即時である | Windows可視Electron smokeで表示設定4値のUI操作・永続化・19.2px描画・動き設定・MCPへの設定検索を確認。（当時の実行証拠ファイルはローカル削除済み）。その後のWindows可視Electron smokeでOpenAPI／Web検索／コマンド／接続プロファイルの検索section展開とreduce motion連動を再確認。OpenAPI保存は実button clickでrequired空入力拒否と有効JSON保存後statusまで確認。最新254検査成功、通常/最小/English 200%実DOM配置audit有効。macOS/Linux画面は未確認 |
| 作業入力 | 依頼入力、複数行下書きの拡大編集、Ctrl+Enter、書式ショートカット、入力補完、添付、文章比較 | 拡大dialogが複数行でのみ現れ、編集同期し、Escape/閉じる後も未送信下書きを保持する。入力拡大・補完・絵文字の補助操作は名前付きの折り返しツールバー内にまとめ、依頼欄との順序と非重複を実配置で確認する | 操作契約3件、Windows可視Electron smokeでdialog初期値・focus・ARIA label・theme・編集・未送信・Escape/閉じfocus復帰を確認。（当時の実行証拠ファイルはローカル削除済み）。補助操作を共有groupへまとめ、レイアウト判定に矩形・順序・重なりを追加。今回のElectron再起動ではhost runtime異常終了のため可視再確認は未実施。macOS/Linux画面は未確認 |
| キーボード操作 | Ctrl+N/K/L/カンマ、ComposerのCtrl+Enter/B/I/K | 設定・会話ビューとfocus先、Markdown選択・caret、送信イベント、新規Sessionの確認取消・作成後状態を確認する | 2026-12-07のWindows可視Electron GUI smokeと実配布exe smokeで全項目成功。Node Domain契約testを含む`npm test`は731件中730成功・0失敗・1 skip。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。macOS/Linux実画面とCI反復は未確認 |
| 絵文字Picker | Composerの絵文字アイコンから分類dialogを開き、絵文字buttonを選ぶ | 6分類・50項目、選択文字だけの置換、Composerへのfocus復帰とcaret位置、送信・会話履歴不変を確認する | 2026-12-07のWindows可視Electron GUI smokeと実配布exe smokeで全項目成功。Node suiteは731件中730成功・0失敗・1 skip。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。macOS/Linux実画面とCI反復は未確認 |
| 追加質問候補 | 最新完了turnの選択中回答から候補を生成し、1件を選択後に挿入する | 古いturn・非選択回答を拒否し、loopback要求だけを送り、1〜5件の単一行候補、取消・明示挿入・履歴不変・未送信を確認する | Node Domain/Application/IPC契約テスト40件成功。Windows可視Electron smokeと実配布exe smokeで候補生成・選択・Composer挿入・会話履歴不変・未送信を確認。`npm test`は737件中736成功・0失敗・1 skip。Electron 45.6.1、Node.js 24.23.0、Chromium 156.0.8078.129。macOS/Linux画面とCI反復は未確認 |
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
- 可視GUI統合テストは通常の `Ataraxia.exe -NoSplash -ConfigPath ...` 起動を行う。設定の基礎はルートの `config.json` とし、合成の一時設定を作成する。API endpoint、MCP/OpenAPI接続先、ユーザープロジェクトは持ち込まず、KoboldCpp実行ファイルとモデル配置先をテスト用に置き換える。これにより実際のWindows Window、UI Automation、通常起動時の画面初期化を確認しつつ、外部サービスやユーザーデータへの副作用を避ける。
- GUI統合は起動後のエラーログも検査する。Windowが一時的に見えただけでは合格にせず、通常初期化の例外ログがあれば失敗する。テスト一時領域はGUID所有マーカー、TEMP直下の実パス、子プロセス終了、再解析ポイントなしを確認してから削除する。
- この確認は利用者の設定ファイル全項目、実際のKoboldCpp・モデル、既存ユーザーデータを使う起動そのものではない。モデル実行は明示E2Eレーンで別に検証する。今回のテスト結果だけから、利用者環境のクラッシュ原因までは特定できていない。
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


## Electron移行中の操作確認

この節は現行WPF棚卸しとは別に、Electronへ移した操作と証拠を記録する。未記載の既存操作は移行済みとみなさない。

| 操作 | Electron側の確認済み状態 | 残る確認 |
|---|---|---|
| セッションquery検索・タグ・状態・優先度 | 語句・OR・引用句・Unicode wildcard・metadata filter・case modeをDomain/Application testsで確認。連続入力は140msの静止後に最新queryだけを検索し、古い結果をrevisionで破棄。入力消去は即時に反映する。検索構文ヘルプは入力直下に常時表示し、`aria-describedby`で関連付け、長文のOS標準title tooltipへ隠さない。Windows可視Electron smokeで句、OR、前方一致、`case:<term>`一致/不一致、project/tag/pinned/archived・複合条件、tag:none、不正条件の12入力を実行し、対象Sessionの表示・非表示とstatusを確認。タグ編集は行内dialogから保存し、session.json読戻しを確認。状態・優先度は行内selectから変更し、許可値、永続化、updated_at不変、再選択後の表示を確認。Session行の実高さを2列Grid変更後に通常/最小Windowで測り、閉状態195.6 DIP、操作4件、展開状態606 DIP/14件、行内非重複を確認。狭幅480 CSS pxではヘルプの実矩形・2行以上の折返し・横overflowなしを配置smokeの合否項目として回収 | macOS/Linuxの実画面、現在のElectron runtimeでの再実行 |
| モデル設定 | loopback profile選択、追加・編集・削除、thinking mode、接続診断ButtonのFake Port実行、主モデル・音声認識・Embedding一覧の表示・選択・解除・再選択、Tokenizerと任意EmbeddingのFake API契約をApplication/API testsと可視Windows smokeで確認。生成parameterはcontext sizeからseedまでの9数値欄と8 slider、seed自動値ボタン、複数行stop欄に分け、全値域・stepをDomain規則で検証。日本語/Englishの可視Electron smokeで全数値欄・slider・停止文字列を操作し、入力イベントからJSON mirror、設定保存後の全値読戻しまで確認。Windows配布`Ataraxia.exe` smoke 372項目成功、現行未確認control 0、日英の未操作stable control 0、GUI 82.3秒 | native file picker、実loopback・実Tokenizer/embedding・LM Studio SDK runtime、macOS/Linux |
| Ataraxiaログ | KoboldCpp起動・停止失敗時にログディレクトリの案内を表示し、設定画面の「Ataraxiaログディレクトリを開く」buttonからMain user-data logs directoryだけを開く。Renderer path受渡しなし、信頼済みIPC、Win32/POSIX grammar、directory未作成時の作成とOS opener呼出し順をNode testsで確認。Windows source GUI smokeで実button clickとMain handler到達、配布`Ataraxia.exe` smokeでGUI起動・startup failure logを確認 | Windows ExplorerとmacOS/Linux既定file managerを実際に開く確認、起動前障害後のGUIからの参照 |
| GUIテーマと操作階層 | palette schema、色形式、文字・操作境界・通常/主/破壊button各状態、無効コントロールの色コントラストをNode testsで確認。通常操作と主操作を分け、disabledでは全体透明度を下げずpanel/secondary text・点線境界を使用。checkbox無効accentもtheme secondary textへ接続。ライト/ダーク押下色をDomainとWPF theme Adapterへ接続し、フォーカス輪郭色が各画面面と3:1以上のコントラストを持つことをDomain testで契約化。非表示STAテストでresource反映を確認。Windows/Electron可視smokeはTheme選択・表示・永続化を確認 | disabled・hover・pressed複合状態の全描画、OS配色変更イベント、macOS/Linux実画面、支援技術による境界知覚 |
| 表示言語 | `interface_language`から日本語/English辞書を選び、初期HTMLの日本語UI文字断片258件すべてが対応する英語へ翻訳されることを実データ辞書で照合。動的UIの`project-ui.js`、`mcp-ui.js`、`openapi-ui.js`は状態文言・書式引数・入力データ非翻訳をNode testsで確認し、Windows可視English smokeで画面遷移・Session操作名・検索状態・削除dialog/statusを確認 | 動的Rendererの全状態を網羅する可視English操作、native dialogの各OS表示、macOS/Linux、実スクリーンリーダー |
| レスポンシブ実配置 | 実Electron Windowの通常/最小Window、会話/設定、折り畳み/展開/Session操作、dialog 8+2状態をDOM矩形とscroll寸法で監査。通常viewport1266×790 DIP、sidebar368 DIP、主領域830 DIP、gap20 DIP。最小viewport886×538 DIP、sidebar368 DIP、主領域450 DIP、gap20 DIP。document横overflowは両方0。通常sidebar scroll client/content 758/2207 DIP、最小506/2207 DIP。English 200%はviewport443×269 CSS px、stacked、sidebar395×107.6 px、scroll client/content108/2904 px、Project list345.3 px、展開export menu277.3 px、document435/435 px、Composer/submit間隔12 pxで非重複。閉Session行195.6 DIP、展開606 DIP | Windows可視smokeは合成ユーザーデータ。macOS/Linux、スクリーンリーダー実機、利用者調査、強制色は未確認。画像でなくDOM領域・矩形・scroll寸法を受入れ根拠とする |
| Project Quick Request | catalog保存、Open WebUI取込previewの取消、slash picker、型付き変数dialogの取消、値の下書き挿入と未送信、project rename後の保存状態をDomain/Application/Store/IPC testsと可視Windows smokeで確認。Msty取込後に同じ画面のproject別picker cacheへQuick Requestを即時反映し、取り込んだIDをComposer下書きへ挿入して会話未送信を検査するsmoke gateを追加。保存成功後の即時cache更新と保存失敗時のcache不変をRenderer handler契約testで確認。今回の全Node suiteは1,101件成功・失敗0・skip 0 | 今回追加したMsty取込からPickerまでの実Electron smokeはruntime起動前失敗で未実行。macOS/Linux |
| Project知識メモ編集・取込 | Knowledge note catalogをProjectから編集し、確認・編集・取消・明示保存を行う。Open WebUI `.md`/`.txt`/Knowledge ZIP/PDF、SillyTavern World Info JSON、Character Card PNG/JSON埋込Lorebookを同じreview/save画面へ候補追加する。ZIPは展開せず読み、World Info/Lorebookは候補と除外項目、PDFはページ根拠を表示する。 | Node全件テスト1,367/1,367（失敗0、skip 0）。Windows可視Electron smokeで合成Markdown・World Info・PDF・Character Card PNG Lorebookを確認・編集・保存・再読込。PNGからCRC検証済み`chara`/`ccv3`を実解析し、JSONカードを含むLorebook変換をDomain/Application/file adapter testsで確認。Windows source GUIと配布smokeで合成JSONカードの候補表示、取消後不変、review編集・保存・再読込を確認。native file dialog実クリック、実ユーザーデータ、macOS/Linuxは未確認 |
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

2026-12-07の操作stress状態では通常Window 1280×852 DIP／viewport 1266×788、最小指定900×600 DIP／実Window 900×602 DIP／viewport 886×538を取得した。どちらも横overflow、文書外配置、主要領域の順序逆転、Composerと送信buttonの重なりは検出されなかった。文書高は4089 DIP、Project一覧高は約1671 DIP、会話領域は文書y=2726 DIPから始まり、Composerはy=3055 DIPにあった。この値はsmokeでSessionや各種詳細操作を展開したstress状態の実測であり、初期・折り畳み状態や典型的なユーザーデータの配置を代表するとは限らない。通常状態・部分展開状態の縦移動量と画面優先順位は追加確認が必要である。回収したPNGとJSON証跡は確認後に整理した。macOS/LinuxのWindow寸法・実描画と支援技術での検証は未確認。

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
同日追記：ネストtemplate監査で固定UI片を含む選択中model、PID、参考文書数、Session tag、個人メモリ件数、Web検索件数をlocale書式tagへ接続した。値は差込み後にのみ結合し、会話本文、メモリ値、URL、ページ本文など外部/ユーザーデータは翻訳しない。Project UIで`.textContent`へtemplate literalを設定する箇所がすべて書式tagを経由することを回帰testへ追加した。複雑にネストした表示templateと可視英語画面は引き続き未確認。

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

## 実施履歴

過去の実施・検証結果は [GUI操作検証の実施履歴](GUI_OPERATION_VERIFICATION_HISTORY.md) に保管する。


## DEV-281 操作と画面の棚卸し

[操作契約](../tests-node/contracts/ui-operation-contracts.json) を入口別に整理した。画面名と確認操作は契約に基づく。保存先は論理的な対象を示す。実行権限の強制箇所、動的メニューの全操作、代替入口の未確認箇所は実装と実表示で照合する。

| 操作 | 入口分類 | 対象 | 保存先 | 確認・取消 | 代替入口候補 |
|---|---|---|---|---|---|
| UIOP-001 設定初期化を取り消す | settings | 設定 | 設定 | 取消で保持 | 設定画面 |
| UIOP-002 設定を検索して移動する | settings | 設定項目 | なし | 検索解除 | 設定画面 |
| UIOP-003 画面テーマと配置を確認する | settings | 表示設定 | 設定 | 保存失敗時に復元 | 設定画面 |
| UIOP-004 プロジェクトを複製する | projects | プロジェクト | 新規プロジェクト | 重複名を拒否 | 未確認 |
| UIOP-005 プロジェクトを削除する | projects | プロジェクト | プロジェクト | 削除を確認 | 未確認 |
| UIOP-006 セッションを切り替える | conversation | セッション | なし | 切替先を照合 | 一覧 |
| UIOP-007 依頼と回答を確認する | conversation | 選択セッション | 会話 | 送信時に実行 | 入力欄 |
| UIOP-008 実行中の依頼を順番待ちに追加する | conversation | 選択セッション | 依頼キュー | 先行処理の対象を保持 | 入力欄 |
| UIOP-009 確認ダイアログを取り消す | dialogs | 確認ダイアログ | なし | Escapeで取消 | 取消ボタン |
| UIOP-010 行のメニューを操作する | menus | 対象行 | なし | 閉じるだけで無変更 | 行メニュー |
| UIOP-011 セッション名を変更する | menus | セッション | セッション | 取消・名前検証 | 行メニュー |
| UIOP-012 セッションの分類を変更する | menus | セッション | セッション | 対象の分類を復元 | 行メニュー |
| UIOP-013 セッションのタグを編集する | menus | セッション | セッション | 取消・上限検査 | 行メニュー |
| UIOP-014 セッションを削除する | menus | セッション | セッション | 削除確認 | 行メニュー |
| UIOP-015 設定の変更を確認して保存または取消する | settings | 設定項目 | 設定 | 保存確認・取消 | 設定画面 |
| UIOP-016 セッション要約を確認して保存または復元する | menus | セッション要約 | セッション | 明示保存・前版復元 | 行メニュー |
| UIOP-017 セッションの復帰点を作成して復元または削除する | menus | セッション復帰点 | 復帰点と会話 | 復元確認・取消 | 行メニュー |
| UIOP-018 セッションをアーカイブから復元する | menus | セッション | アーカイブ状態 | 復元を明示 | アーカイブ一覧 |
| UIOP-019 知識メモを編集する | projects | 知識メモ | プロジェクト | 取消で保持 | 未確認 |
| UIOP-020 知識メモの取込を確認する | projects | 知識メモ | プロジェクト | 不正候補を拒否 | 未確認 |
| UIOP-021 世界情報を取り込む | projects | 世界情報 | プロジェクト | 候補確認 | 未確認 |
| UIOP-022 JSONキャラクターカードを取り込む | projects | キャラクターカード | プロジェクト | 候補確認・取消 | 未確認 |
| UIOP-023 PDFの知識メモを取り込む | projects | PDF知識メモ | プロジェクト | 候補確認 | 未確認 |
| UIOP-024 キャラクターブックを取り込む | projects | キャラクターブック | プロジェクト | 候補確認 | 未確認 |
| UIOP-025 不正なプロジェクト作成を拒否する | projects | プロジェクト | なし | 不正名を拒否 | 未確認 |
| UIOP-026 プロジェクト名を変更して元へ戻す | projects | プロジェクト | プロジェクト | 取消・名前復元 | 未確認 |
| UIOP-027 会話を分岐する | conversation | 会話の発言 | 新規セッション | 分岐確認 | 未確認 |
| UIOP-028 依頼を編集して復元する | conversation | 依頼 | 会話 | 明示保存・復元 | 未確認 |
| UIOP-029 回答を再生成する | conversation | 回答候補 | 会話 | 復帰点と候補を照合 | 未確認 |
| UIOP-030 定型依頼を取り込む | projects | 定型依頼 | 対象の依頼設定 | 候補確認・取消 | 未確認 |
| UIOP-031 モデル設定プリセットを管理する | settings | 個人プリセット | 共有プリセット | 削除取消 | 設定画面 |
| UIOP-032 モデル設定プリセットを取り込む | settings | 個人プリセット | 共有プリセット | 取込取消 | 設定画面 |
| UIOP-033 モデル接続プロフィールを管理する | settings | モデル接続プロフィール | 設定 | 削除取消 | 設定画面 |
| UIOP-034 孤立データの削除を確認する | conversation | 孤立データ | 対象データ | 削除確認 | 未確認 |
| UIOP-035 会話を書き出す | conversation | 会話 | 指定ファイル | 保存取消 | 未確認 |
| UIOP-036 関連会話を検索する | conversation | 関連会話 | なし | 検索取消 | 未確認 |
| UIOP-037 コマンド許可規則を編集する | settings | コマンド許可規則 | 設定 | 不正規則を拒否 | 設定画面 |
| UIOP-038 MCPツールの実行を承認する | settings | MCPツール | 承認状態 | 承認・拒否 | 承認画面 |
| UIOP-039 Web調査の結果を確認する | conversation | Web調査結果 | 対象会話 | 明示追加 | 未確認 |
| UIOP-040 追加依頼の候補を入力する | conversation | 追加依頼候補 | 下書き | 選択時に挿入 | 入力欄 |
| UIOP-041 回答の続きを依頼する | conversation | 回答の続き | 対象会話 | 入力後に実行 | 入力欄 |
| UIOP-042 設定初期化を確定して再起動する | settings | 設定 | 設定 | 初期化確認 | 設定画面 |

通常・実行中・承認待ち・失敗時のメニュー項目数、常用操作の手数、画面切替とメニュー表示時間は同一環境での実測が残る。画面の動的操作と権限判定の対応を確認してから完了とする。
