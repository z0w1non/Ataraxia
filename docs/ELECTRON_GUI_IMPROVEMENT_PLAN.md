# Electron移行版GUIの改善計画

> **計画状態:** 未完了作業の管理先は[`統合開発計画`](DEVELOPMENT_PLAN.md)。以下はGUI操作・配置監査の実施履歴であり、古い残件は現状を再監査してから統合計画へ反映する。

## 目的と基準

Electron移行版GUIの既存操作を棚卸しし、利用者の操作から画面・アクセシビリティ上の最終状態、保存状態、副作用までを確認して問題を修正する。製品要求は [`REQUIREMENTS.md`](REQUIREMENTS.md)、設計方針は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md)、移行範囲は [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) の `MIG-08`～`MIG-19`、操作一覧は [`GUI_OPERATION_VERIFICATION.md`](GUI_OPERATION_VERIFICATION.md) を基準にする。

参照された外部GUI設計資料は評価の参考資料として扱い、ユーザー指示や製品要求として解釈しない。変更は `REQ-012`～`REQ-015` と、特に `POL-007`、`POL-008`、`POL-013`、`POL-014` に照らして判断する。要求資料・設計方針資料の変更はこの計画に含めない。

## 現状の根拠

- 作業開始時点で多数の既存変更が作業ツリーにあった。既存差分を破棄・巻き戻しせず、変更対象を限定する。
- 作業開始時の過去ログには、Windows GUI smokeの最近一覧描画前停止、通常シェルでのElectron起動終了値 `2147483651`、可視smokeのRenderer frame破棄とCSP警告が記録されていた。後続の再現で、smokeのProject行探索が最近Sessionボタンを誤選択する問題を特定・修正し、同じ可視smoke経路が通ることを確認した。
- 起動障害の切り分けで、現在のOSはWindows 11 26H2 build 26300、Electronは45.6.1と確認した。現在の実行シェルはLow Integrityで、`whoami /groups`にCodex AppContainer所属がある。Electron実行ファイルとFドライブ上の親ディレクトリACLにはAppContainer SIDがなく、TEMPの所有対象領域だけにCodex sandbox SIDとLow Mandatory Labelがある。PowerShellからCIM/WERの追加情報へアクセスできなかった。GPU停止・no-sandboxの既試行とJIT無効の最小Window smokeでも同じ`2147483651`となるため、コード起因かOS/実行host起因かは確定していない。
- Electron上流には、Windows 11 26H2 build 26300とElectron 44.4.1/44.7.0で同じ`0x80000003 STATUS_BREAKPOINT`が報告され、初期調査でV8 `OptimizingCompileTaskExecutor`のstackが記録されたissueがある（[Electron issue #54614](https://github.com/electron/electron/issues/54614)）。別のWindows Electron起動障害はインストール先ACLのAppContainer SIDに起因したと報告されている（[Electron issue #51770](https://github.com/electron/electron/issues/51770)）。現環境で観測したFドライブのACLはその既知例と一致せず、上流issueもElectron 45.6.1の本件原因を証明しない。原因未確定のままsandbox無効化やACL変更を製品・環境へ適用しない。
- 2026-12-09時点でElectron公式の45.6.2が公開されているが、公開変更はWindows detached子consoleのCtrl+CとV8 code cache読込速度の修正であり、今回のWindow前`STATUS_BREAKPOINT`を解消する記載はない（[Electron v45.6.2 release notes](https://github.com/electron/electron/releases/tag/v45.6.2)）。issue #54614も44系の報告で再現test待ちのままのため、45.6.2への更新だけを今回の起動障害修正と見なす根拠は得られていない。Electron更新後の別途回帰確認は必要だが、現時点では依存version変更を原因修正として行わない。
- GUI改善作業では `computer-use` skill とWindowsアプリUI自動操作を使わない。可視確認は既存のGUI smoke経路とその診断出力で行う。

## 順序付き作業

1. 台帳とElectron実装・テストを照合し、移行済み・未移行・未検証・失敗を操作単位で分類する。重複機能と旧WPFの操作契約を見落とさない。
2. GUI smokeの失敗を同じ合成ユーザーデータ・操作経路で再現し、Renderer終了、CSP警告、開始ステージ、子プロセス状態、起動ログを対応付ける。失敗を再現する回帰検査を先に用意する。
3. 特定した原因を小さい縦切りで修正し、会話・分岐・取込、最近一覧の順位・上限・選択、保存後の再読込まで受け入れ確認する。
4. GUI操作台帳の残項目を画面構造、キーボード・focus、アクセシビリティ、状態色・コントラスト、ダイアログ取消、狭い画面での配置、エラー復旧、非同期待機に分けてレビューし、観測できる問題からテスト先行で直す。レイアウトはソースCSSだけから推定せず、実際のElectron Windowを通常寸法と最小対応寸法へ変更して、viewportと文書寸法、主要要素のDOM矩形・可視状態・順序・重なり・横方向overflowを回収し、配置の妥当性を判定する。必要に応じてElectronの`webContents.capturePage()`による画面画像も一時証拠として取得する。
5. OS・Electron境界の操作（native picker、テーマ、音声・マイク、ウィンドウ、配布起動）をAdapter契約と各OSの明示smokeに分け、実施できない環境は未確認のまま記録する。
6. 変更後に関連するNode suite、Electron GUI smoke、必要な配布smokeを実行し、操作一覧・移行台帳・仕様資料の記録を実際に確認できた状態へ更新する。GUI変更の未検証経路が残る場合、その理由・影響・残作業を記録する。

2026-12-08追記：Sessionを切り替えると共通Composerに残った未送信文が別Sessionへ持ち越され得ることを操作状態の調査で特定した。Project・SessionをキーとするRendererメモリー内下書きStoreを導入し、切替時に保存・復元、Project削除時に該当分だけ破棄する。修正前に下書きStore・Renderer契約testを失敗させてから実装し、実際のSession選択button clickとComposer inputイベントでZIP import Session間を往復し、未送信・隔離・復元・元Sessionの空状態を確認するGUI smokeを追加した。GUI smoke契約とレポートへ合否を伝播し、仕様資料も更新した。全Node suiteは892件中891成功・失敗0・skip 1。今回のElectron GUI smokeはWindow生成前に2147483651で終了し、可視UI操作と実配置は未確認。下書きsmokeは実Electron再実行可能な環境で受入れを要する。

同じSession切替経路で、非同期会話読込とコマンド許可読込が応答順により古い選択状態を上書きし得る問題も確認。修正前に世代追跡・最新応答だけを反映する契約testを失敗させ、Session選択の各非同期境界で最新世代を確認するよう修正した。遅れて完了した会話・コマンド許可の結果を無視し、Project削除・renameでも保留中の選択を無効化する。全Node suiteは893件中892成功・失敗0・skip 1。Electron GUI smokeは再びWindow生成前に2147483651で終了し、競合の実Window再現と実配置は未確認。既存の可視Session切替smokeへ競合再現を組み込む検証が残る。

主画面・設定画面の`details summary`は一部で最小標的寸法が指定されず、本文行高と小さなpaddingだけで開閉操作を受け付けていた。全summaryへ共有の`min-height: 2.75rem`と`box-sizing: border-box`を設定し、GUI smokeでは可視summaryの矩形高を両画面で個別集計して44 CSS px未満を失敗とする。レポートには対象件数・最小高・不足数だけを記録し、ラベル文字は出力しない。修正前失敗testと修正後のCSS/実DOM計測・合否伝播契約は通過。実Window起動失敗が続いているため、実測最小高は未回収でありElectron可視smokeを再実行する。

Workflow実行中にSession一覧から別Sessionへ移動できる一方、完了時Rendererは固定した送信元IDを使わず、完了会話を無条件描画しComposerを無条件消去していた。送信元Sessionの入力がまだ画面選択中かを検査し、完了・失敗会話、下書き消去、添付解除、focus復帰をそのSessionが表示中の場合だけに限定する。Session単位の実行中集合を導入し、移動先のComposerを利用可能にしながら実行Sessionへ戻ったときは終了まで編集・再送信を無効化する。修正前失敗の操作契約testを追加し、仕様も明記した。Electron可視smokeで遅延Workflow中のSession切替は未再現で、実GUI受入れを残す。

Workflow中に別Sessionへ移ると、選択切替の既存処理が送信中の本文を未送信draftとして保存する問題も検出。開始元Sessionがbusy中は切替時にその本文をdraft cacheへ移さず、成功時もcacheを空にし、失敗時だけ再試行本文を復元する。さらに可視GUI smokeへFake Roleの明示gateを追加し、画面から送信→別Sessionを実click選択→alternate Composer入力→実行元へ戻ってbusyを確認→alternateへ戻ってdraft復元→gate解除→実行結果のSession保存と別Session非変更を検査する。テストfixtureはZIPの未選択候補「Other ZIP smoke」をSessionとして誤認していたので、smokeが実際に作成する固有SessionのIDを操作・照合に用いる。gate付きsmokeと全結果の実行はElectron起動可能環境で未確認。

実装後に見つかったUI階層契約testの固定的な隣接行想定を、busy判定と下書き復元の実行順を確認する契約へ修正した。最終`npm test`は896件中895成功・失敗0・skip 1、`node --check src/electron/project-ui.js`と`git diff --check`は成功。GUI smokeはWindow生成前に2147483651で終了し、Electron/Nodeプロセス残留なし。遅延Workflowを伴う画面操作は未確認。

この変更後の`npm test`は895件中894成功・失敗0・skip 1、対象CSS/Renderer/MainのNode構文検査と`git diff --check`は成功。`npm run smoke:electron`は約4秒でElectron子プロセスがWindow生成前に2147483651で終了し、GUI矩形値は取得できなかった。Electron/Node残存プロセスはない。

## 受け入れ確認

- 名前付きRenderer操作は、実DOM要素の操作、期待する表示・ARIA・focus状態、Fake Portへの配送または保存結果が対応するテストで確認できる。
- 配置の受け入れでは、実画面サイズごとのDOM矩形とviewport/文書寸法を証拠として回収する。主要操作領域が水平にはみ出さず、見出し・一覧・会話・Composerの領域順と入力/実行操作の位置関係を保ち、想定しない重なりや切れがないことを確認する。確認不能な画面サイズは未確認として記録する。
- 最近一覧を含む主要経路は、同じ可視Electron smokeで入力から最終表示と永続状態まで完走する。起動不能・ホスト制約・製品失敗を別々に報告する。
- 拒否・取消・失敗時に保存、送信、ファイル変更など禁止された副作用がない。
- Windows、macOS、Linuxそれぞれの確認結果を区別し、未実行を成功扱いしない。
- `docs/GUI_OPERATION_VERIFICATION.md` と `docs/NODEJS_MIGRATION_TRACEABILITY.md` の残項目が実証拠と一致する。

## リスクと境界

- Electron起動が通常シェルで阻害される環境では、GUI操作の受け入れを完了扱いしない。
- スモークの合成データだけで実モデル通信品質、native dialog、全OS表示を保証しない。
- 画面全体の一括書き換えは避け、修正ごとに既存操作・隣接操作の回帰範囲を広げる。
- 診断出力は合成データだけに限定し、依頼本文、資格情報、利用者プロジェクトの内容を収集しない。

## 2026-12-08 の進捗

- 追試ではNode suiteは861件中860成功・失敗0・skip 1。Electron GUI smokeは子プロセス終了コード`2147483651`で停止した。起動trace、stdout/stderr、Chromium起動ログ、アプリ起動ログを回収したが、今回の実行ではすべて空で、Electron Main/Rendererより前のnative起動段階かホスト境界かを区別するstack/イベント情報は得られなかった。原因は未確定であり、製品設定・sandbox・ACLを変更していない。証拠JSONは一時保持して調べた後、所有範囲確認済みのpruneで削除した。
- Electron GUI smoke失敗時に、終了後のクリーンアップで回収するアプリ起動ログを最終エラーへ含めず、失敗証拠JSONにしか残さない欠陥を特定した。起動ログ添付を要求するtestを先に失敗させ、runnerの最終例外へChromiumログ・アプリ起動ログを加える修正後に診断test 6件が成功した。
- 実配置監査は実Window/viewport、DOM矩形、overflow、順序、包含、重なりを測定していたが、split/stacked判定はCSS breakpointとの一致だけで、実効CSS Grid列規則そのものを証拠化していなかった。実DOMの`grid-template-columns`計算値とdisplayをsampleへ追加し、viewport幅によるworkspace列数とComposer列数の規則に照合する。規則不一致を拒否する回帰testを含めlayout audit 20件が成功した。実Windowデータ取得はElectron起動失敗のため未確認であり、合成fixtureの成功を実描画受入れとみなさない。
- dark themeの計算色監査では、rootのpalette tokenがdarkへ切り替わる一方、一部control/placeholderの背景がlight drawer相当と報告された。対象要素、祖先ごとの計算背景、継承drawer token、`color-scheme`、背景画像を失敗証拠へ含める契約testを先に失敗させ、実装後に成功した。Electronを起動できていない現時点では原因特定と再測定ができていないため、darkテーマの修正・合格判定は未完了。
- 監査が操作controlだけで本文・見出し・説明・label等の可視テキストを測っていない不足を追加発見した。Rendererの全可視text nodeを範囲計測し、通常文字4.5:1・大文字3:1で判定する。診断には本文を含めず要素/色/比率のみを残す。lightを明示選択後にmain/settingsを測り、darkへ切替えて再計測し、終了時は選択状態・解決palette・主要tokenを開始時と比較して復元を確認するよう改めた。失敗契約を修正前に発生させたNode suite 861件中860成功・失敗0・skip 1、対象構文検査成功。変更後の`npm run smoke:electron`も同じ終了値`2147483651`で子プロセスが起動前に停止し、実Renderer色・text node数は未測定。GUI側の色受入れは未完了。
- GUI固有テストの前段を確認するため最小Windowだけの`npm run smoke:electron-runtime`も再実行したが、こちらも終了値`2147483651`で可視Window到達前に停止した。GUI機能操作や新しいコントラスト監査に入る前のruntime/host境界障害が続いている。ただし本実行単独ではWindows OS側の例外原因を証明しない。
- 固定の破壊button色は通常・hover・押下すべて白文字4.5:1以上を満たすか計算する回帰testを追加した。実値は7.93:1、6.22:1、10.07:1。導入時にtest用CSS抽出器が`color`を`border-color`へ誤一致し、3桁hexも扱わず誤失敗したため、プロパティ境界・短縮hex処理を修正し対象test 6件成功。Node suiteは862件中861成功・失敗0・skip 1。
- smooth scrollの製品経路を全検索し、設定検索と会話自動追従の両方がreduce-motion選択を尊重していたことを確認した。既存テストは設定検索だけで、自動追従を未検査だったため、reduce motion時の`instant`切替契約を追加。UI階層test 5件、Node suite 863件中862成功・失敗0・skip 1。

- 会話exportのGUI受入れ不足を移行台帳で確認した。Session行の実Renderer操作から6形式を連続保存する実Electron smokeを追加し、JSON構造・Session ID、各JSONLのrecord/message、テキスト系本文を実ファイルから読戻して合成Sessionとの一致を検証する。JSONL 2形式はsmoke内で別名を用い上書きを避ける。
- 保存後の連続操作でsave buttonが再有効化する状態を待つ。保存取消時は既存Markdownの内容を前後比較する。先行実装では取消後の「ファイルなし」を誤って期待していたため、既に保存したMarkdownを消さず内容不変を受入れ条件に修正した。English locale smokeでも成功・取消statusと内容保持を確認する。
- adapterが取消結果 `null` を受けた後に `path.dirname(null)` を評価していた問題は、取消を早期返却する契約testと実装で修正した。関連契約test 6件と `node --check src/electron/main.js` が成功。
- 2026-12-08の可視Windows Electron smokeは252検査成功。通常/最小WindowとEnglish 200%条件の実DOM矩形、領域包含、scroll到達性、dialog境界監査はvalidで、横overflowなし。配置判定に画像を使わずDOM実測を使う。
- 当時の確認では`npm test`: 848件中847成功、失敗0、skip 1。`pwsh -File .\tests\run_tests.ps1`: 392成功、失敗0。native file pickerの実利用者操作、既存ファイル上書き確認dialog、macOS/Linux、実スクリーンリーダー、利用者参加評価は未確認であり、全体GUI受入れは継続中。
- 同じ会話export・取消・配置smokeを実配布`Ataraxia.exe` bundleからも実行し、Windows x64/Electron 45.6.1で252検査成功、package起動・GUI smoke成功を確認。GUID所有の`dist/.packaged-smoke-*`は子プロセス終了後にrunnerが削除し、合成証跡JSONも標準pruneで整理した。
- セッション検索の案内に`case:Token`例がある一方、Domain parserは空白のある`case: Token`しかケース区別指定として認識せず、前者を不正条件として扱う問題を特定した。修正前にDomain回帰testが失敗することを確認し、`case:<term>`とOR代替を解析するよう修正。実Rendererへ12種類の検索入力を送り、対象Session行の表示・非表示と状態statusを確認する可視smokeへ拡張した。Windows Electron smokeは253検査成功、12ケース全て期待一致。更新後の`npm test`は851件中850成功・失敗0・skip 1。更新後の実配布bundle smokeも253検査成功、package起動とGUI smoke成功。通常/最小/English 200%配置auditは有効。

## 2026-12-07 の進捗

- Project一覧の非同期再描画は、更新要求の開始時点で世代を採番し、最新要求の完成済み一覧だけを一括反映するよう変更した。古い非同期読込が後から一覧を上書きせず、途中構築中の行も表示しない。検索条件は一覧反映後に再適用する。
- GUI smokeのProject行探索が文書全体の`data-project-name`を対象にしていたため、同じ属性を持つ最近セッションのボタンを誤選択できた。Project一覧直下の行に探索を限定し、行が一つだけ表示される条件を受け入れ確認へ追加した。
- 修正後はWindows可視Electron smokeが全項目成功し、Project作成・Session操作・会話分岐・複数会話取込・最近一覧の順序と選択・Project rename後のSession読戻しを確認した。`npm test`は758件中757成功、0失敗、1 skip。skipはWindows sandboxがsymlink fixture作成を拒否したため。
- 追跡smokeをもう一度実行し、全GUI smoke項目が成功した。Electronは45.6.1、Node.jsは24.23.0、Chromiumは156.0.8078.129。子Rendererの標準エラーにはsmokeの進捗ログだけがあり、過去に記録されたCSP警告やRenderer破棄エラーは再現しなかった。smokeはProject/Session、検索・最近一覧、分岐・取込、設定、各種確認dialog、Workflow結果表示を含む合成操作を通過した。
- `index.html` の全25フォームに対応するRenderer submit listenerまたは明示的なsubmit抑止があり、全 `input`・`textarea`・`select` に関連labelまたはaccessible nameがあることを静的照合した。アイコンだけで名前のないbuttonも見つからなかった。これは実DOM操作契約の代わりではなく、今後の網羅棚卸しの初期確認である。
- 可視GUI smokeへ、通常Windowと最小対応Windowで実測したviewport・文書寸法・主要DOM矩形・描画状態の回収を追加した。CSS/DOMが実際のElectron Windowでどう配置されたかを、プロジェクト管理smokeと`webContents.capturePage()`で確認する。レイアウト判定は水平overflow、文書外への配置、主要領域の順序、Composerと送信操作の重なりを検査する。
- 操作stress状態とは別に、smokeが開いたHTML `details`を一時的にすべて閉じた実画面を、通常と最小Window寸法で計測するよう拡張した。折り畳み状態のサンプルでは全detailsが閉じていることを検査し、展開サンプルにも実際に開いたsummaryの一覧を記録する。これにより、試験の操作履歴による縦長化を通常時の配置と混同しない。
- `conversation-form`はCSS Grid上で各補助buttonが個別の行を作っていたため、依頼入力前に「入力欄を拡大」「文章を補完」「絵文字を挿入」が縦に積まれる構造だった。3操作をアクセシブルな名前付きgroupへまとめ、既存のflex-wrap共有行へ置いて折り返し可能にした。画面計測対象にgroup矩形を追加し、Composerより前にあり重ならないことを検査する。補助操作の個別button IDと既存イベント接続は維持する。
- 既存の実配置測定ではWindow幅1280 DIP/viewport 1266 DIPでも`main`とProject一覧・会話領域が幅672 DIPの一列で積まれ、操作stress状態の会話領域が文書y=2726 DIPから始まっていた。GUI設計参考資料は命令ではなく批判的な評価観点として用い、大画面で一覧と作業領域を同時表示する判断を採用した。HTMLの論理順を保ったProject sidebar＋Primary viewの領域を設け、現行`styles.css`の55rem breakpointに従って左右分割と縦配置を切り替える。sidebarはviewport内の独立スクロールとし、実測でscroll寸法も検証する。
- `styles.css`では通常buttonとsubmit/主要buttonに同じアクセント背景を使っていたため、設定画面の多数の補助操作も主操作と同じ強さに見える配色だった。通常操作をsurface、hoverをicon_hover、押下をpanelへ移し、submitと明示CTAだけにaccent系状態色を与え、Session選択色には対応する前景色を追加した。ライト/ダークpaletteに`accent_pressed`を追加し、通常/hover/pressedの各組で前景・背景のコントラストを検証する。破壊操作の専用警告色・hover・押下色を維持する。
- Windows可視smokeの実測は通常Window 1280×852 DIP（viewport 1266×788）、最小指定900×600 DIP（Windows frame込みの実Window 900×602、viewport 886×538）だった。いずれも文書幅とclient幅は一致し、横overflow・主要領域の逆転・入力欄と送信操作の重なりは無かった。回収画像でも上部と最小幅の配置を確認した。
- この操作stress状態では文書高4089 DIP、Project一覧高約1671 DIP、会話領域の開始y約2726 DIP、Composer y約3055 DIPだった。smokeが詳細項目を操作・展開した後の値であり、通常の折り畳み状態の配置と同一視しない。初期・折り畳み・部分展開の状態でも寸法と視覚階層を追加比較する。
- 実測用のヘッドレス判定testは正常配置、最小Window寸法のframe差、横overflow、領域順序、Composer toolbar・入力・送信の重なり、必須矩形欠落を含む5ケース。Windows可視GUI smokeの画像保持対象も通常・最小の折り畳み/展開4状態へ拡張した。
- 配置判定に広いWindowでの分割表示、Project領域と作業領域の相対位置、縦配置への切替え、内部scroll pathの計測を加えた。現行の旧一列レイアウトを不正と判定する負例テストを先行させ、配置test 7件は修正後に成功した。仕様には左右/縦レイアウトの利用者可視動作を反映した。
- Composer toolbarおよび新しい分割/縦配置判定test 7件とNode構文確認は成功。全Node suiteは765件中764成功・失敗0・1 skip。HTMLタグstackの検査もmismatch/unclosedなし。Windows可視GUI smokeは更新後もWindow生成前に終了コード2147483651で異常終了し、新しい分割表示、scroll領域、toolbar、折り畳み/展開4状態の実配置は未確認。evidenceは保持規則に従い整理し、`tests-node/evidence/`は存在しない。Windows Application event logは実行環境からの権限拒否で読めず、runtime側の追加原因は特定できなかった。
- 今回の折り畳み状態追加後は、`layout-audit.test.js`の3件は成功し、`node --check src/electron/main.js`も成功した。一方、今回のGUI smoke再実行はGUI結果を出力する前にElectron子プロセスが終了コード2147483651で異常終了したため、新しい4サンプル計測は実環境で未確認である。既存の過去成功計測を今回の変更確認に流用せず、Electron起動失敗を解消してから再取得する。
- 追加診断では製品GUIを使わない最小Electron Window smokeも同じ終了コード2147483651で、stdoutは改行のみ、stderrとChromium起動ログは空だった。GPUとsandboxを無効にする既定の診断引数でも終了値は変わらず、GUI smoke固有の操作より前段のElectron起動/runtime境界で失敗している証拠が得られた。原因を判定できるログ・stack traceはOS/runtimeから出力されず、今回の実行環境では可視GUI再確認は未実施扱いとする。保持した診断JSONは確認後にevidence pruneで削除した。
- 最新smoke証跡は `tests-node/evidence/` の保持規則に従い、標準のevidence pruneで削除した。`node --check`と対象差分の`git diff --check`も成功した。
- ライト・ダーク両themeの入力・panel境界色が背景に対して薄かった。Domainのpalette validatorへ `border` と `app_background`・`surface`・`panel`・`drawer` の各組で輝度比3以上を要求し、両paletteのborderを `#808080` に変更した。失敗する境界色を先に追加したtheme testが修正前に失敗し、修正後はtheme tests 3件、全Node suite 758件中757成功・0失敗・1 skip、Windows可視Electron GUI smoke全項目が成功した。
- GUI全面監査は継続中。操作棚卸し全件、native picker、macOS/Linux実画面、remote CI反復は未確認であり、Electron移行全体の完了を意味しない。
- 通常buttonが主操作と同じaccent背景で画面内の操作階層を弱めていたため、通常・主・破壊操作の色を分け、押下時accent色と文字コントラストをpalette契約へ追加した。WPFが共有するテーマpalette読込とbrush Adapterにも新しい`accent_pressed`を接続し、既存GUI基盤の設定読込を維持した。
- ボタン色のDomain/Application/Renderer Node tests 10件は成功し、`npm test`は771件中770成功・失敗0・1 skip。WPF非表示STA操作テストとGUIテーマ契約のPowerShell単独ケースも成功。PowerShell全体は390成功・2失敗で、既存の仕様/README文言チェック不一致と、作業開始前から削除状態だったワークフロー診断scriptの参照が原因。今回のWindows可視Electron smokeはWindow作成前に終了コード2147483651で異常終了した。したがって、追加した押下状態の実描画と左右2ペイン配置の現物は未確認である。
- セッション検索の長文構文説明がOS標準`title` tooltipにだけ置かれていた。失敗するHTMLアクセシビリティ契約testを先行追加し、説明を入力直下の可視文へ移し`aria-describedby`で検索入力と結んだ。検索構文を結果や入力へ重ねるtooltipを避け、読み上げ順にも含める。更新後のNode suiteは770件中769成功・失敗0・1 skip。可視Windowでの折返しと読み上げ動作はruntime起動不可のため未確認である。
- Windows 11 26H2 build 26300でElectron 45.6.1の最小Windowが2147483651で終了する。最小smokeに診断時だけ利用できる`--js-flags=--jitless`指定を追加し、既定のsandbox/GPU状態は変えずフラグ組立を単体検証した。JIT無効でも同じ終了値のため、V8 JITだけの原因説は支持されない。現行シェルはLow Integrity/AppContainerで、Fドライブ側Electron ACLにAppContainer SIDは見えない。Electron 44系のWindows 26H2同様症状と、Windows ACLが原因の別事例を計画へリンクしたが、Electron 45.6.1での原因は未確定。TEMP領域のACL変更や製品sandbox無効化は行わない。
- 無効化中のbuttonとtextareaへ`opacity:0.55`を適用しており、文字色も背景へ合成されて読みにくくなっていた。disabled状態を全体不透明度に依存させず、入力・選択・複数行入力・buttonを`panel`/`secondary_text`の読みやすい組へ揃える。disabled buttonはhover/active/危険色/選択色に負けない点線境界を使い、checkboxの無効accentもsecondary textへ移す。Domainは両themeのdisabled文字コントラスト4.5:1以上を要求し、修正前に失敗する契約testを追加した。テーマ・button関連tests 9件と全Node suite 773件中772成功・失敗0・1 skip。GUIテーマPowerShell契約testも成功した。変更後Windows可視Electron smokeはWindow生成前に終了コード2147483651で異常終了し、無効・hover・pressed複合状態の実描画は未確認。

## 2026-12-07 実設定画面の配置監査追記

- 実配置の監査で、Electron smokeが会話画面しか採取せず設定画面の折返し・入力幅・縦順が未検証だったことを特定した。TDDで通常/最小Windowの設定サンプル欠落とモデル設定領域からのJSON入力はみ出しを検出するtestを先に失敗させた。設定検索・表示設定・モデル設定・parameter JSON入力のDOM矩形、可視性、横幅、縦順、包含を回収する`regular-settings`/`minimum-settings`を追加し、証跡保持時のcapturePage画像も6状態に拡張した。修正後のlayout audit 8件と対象JavaScript構文確認が成功した。Electron runtimeは依然Window生成前に終了するため、6状態の実測値・画像による配置受入れは未確認。仕様とGUI検証台帳にこの境界を記録した。

- 追記後の検証: `npm test` は774件中773成功・0失敗・1 skip。`layout-audit.test.js` 8件と`node --check`（変更したmain/smoke/audit JavaScript）は成功し、`git diff --check`も成功した。`npm run smoke:electron`は今回もElectron Window生成前の終了コード2147483651で停止し、新配置の会話・設定6状態は実測できていない。evidence prune後に`tests-node/evidence/`がないことを確認した。

## 2026-12-07 Session行の実配置監査

- Session一覧の各行は選択、状態、優先度、タグ、フラグ、profile、parameter preset、export等を含むため、行の一部だけを測る従来の配置監査では狭幅での操作密度を判断できなかった。実Windowから先頭Session行および表示中のbutton・select・summary全操作のDOM矩形を回収し、行内包含、矩形欠落、操作同士の重なりを判定するよう拡張した。行外配置testは成功し、新たに重なりを拒否するtestは実装前に失敗した。Electron Window生成前のruntime異常終了により実矩形の採取・見た目による行高や操作密度の評価は未確認であり、smoke修復後の再計測が必要。
- Session行に会話選択・状態・優先度以外の管理操作が常時並び、一覧の走査と行高を悪化させていた。既存操作を行単位の「その他の操作」`details`へまとめ、初期状態は閉じた。smokeは初期折り畳み、summaryクリック後の展開、各再描画後に対象行から操作を選ぶ経路を検査するよう更新した。`npm test`: 784件中783成功・0失敗・1 skip。配置audit 10件、対象JavaScript構文、`git diff --check`は成功。Electron GUI smokeはWindow生成前の終了コード2147483651で異常終了し、初期表示の実測行高と各操作の実GUI確認は保留。
- Electron runtimeの場所とアプリコードの配置を分離して起動障害を追加診断した。Electron 45.6.1の完全配布物をCドライブのGUID所有領域へ複製し、さらに`src`・`configs`・`locales`・`assets`・既定promptと最小runtime依存だけをCドライブの合成App rootへ置いて、そこからGUI smokeを起動したが、どちらもWindow生成前に2147483651で終了した。したがってFドライブの実行ファイルまたはアプリコードの配置だけでは説明できず、Low Integrity/AppContainerを含むElectron runtime/host境界が残る。差替えruntimeとApp rootをsmokeへ渡す環境変数を追加し、実験後はGUID owner marker、実パス、reparse pointなし、Electron process終了を確認して合成領域を削除した。製品sandboxやACLは変更していない。
- 配置比較後のNode全suiteは786件中785成功・0失敗・1 skip。smoke起動選択test 2件と変更ファイルの構文検査が成功し、既定checkout経路と配布app経路のruntime選択を保っている。可視Electron smokeはF/Cの配置比較の両方で2147483651となり、画面受入れは未確認。
- Session行のcompact表示を実配置から評価できていなかったため、通常/最小Windowそれぞれで折り畳みと管理操作展開を別々に実測する2状態を追加する。行の高さが展開時より25%以上減り、折り畳み時は選択・分類・開示summaryの4要素だけが表示され、展開後に操作矩形が増えることをlayout auditで要求した。行高が展開時と同じという反例testを先に失敗させ、監査11件が成功した。`npm test`: 787件中786成功・0失敗・1 skip。更新後のGUI smokeはWindow生成前に2147483651で失敗し、8状態の実Window値・capturePage画像による評価は未確認。

## 2026-12-07 キーボードフォーカス輪郭のテーマ契約

- 共通CSSの`:focus-visible`はaccent色を輪郭に使うが、palette validatorはその色と各画面面との区別を保証していなかった。ライトでdrawerと同じ明色、ダークでpanelと同じ暗色にした反例をtest先行で追加し、修正前に未検出（期待例外なし）となることを確認した。Domain validatorにaccent対`app_background`/`surface`/`panel`/`drawer`の3:1以上を追加し、両テーマの現行値を保持したまま反例を拒否するtestが成功した。WPFは同一palette catalogを使用するため、無効な共有paletteをDomain読込時に拒否する。

- フォーカス輪郭契約の検証結果: Domain/Renderer対象11件と`npm test` 776件中775成功・0失敗・1 skip。現行paletteの変更は不要だった。実Window上のキーボードfocus描画はElectron runtime起動失敗により未確認。

- Electron smokeをフォーカス輪郭契約追加後に再実行したが、Window生成前に2147483651で失敗。設定画面を含む6状態の実配置とfocus outline描画は未確認。runnerの所有合成証跡はprune済み。

## 2026-12-07 設定検索移動と動き抑制

- 設定検索は該当する`details`を開く一方、`scrollIntoView({ behavior: 'smooth' })`を常時指定していた。「動きを減らす」有効時にも滑らかな移動を強制するため、グループ移動時のscroll behaviorを遅延参照する回帰testを追加した。実装は有効時`instant`、通常時`smooth`を指定し、設定値変更後も最新値を読む。修正前はreduce motion設定時に`instant`が要求されずtestが失敗し、修正後は設定ON/OFF双方を確認して成功した。仕様と操作台帳を更新した。

- 設定検索と動き抑制の回帰修正後、`npm test`は777件中776成功・0失敗・1 skip。設定検索test 3件とRenderer構文確認は成功。`npm run smoke:electron`は今回もWindow生成前に2147483651で終了し、設定画面の移動アニメーションを実画面では確認できなかった。runnerは所有合成証跡をpruneし、`tests-node/evidence/`は存在しない。

## 2026-12-07 設定検索のsection対応監査

- 設定画面の実details見出しと検索辞書を照合したところ、既存検索は`display-settings-details`・`model-settings-details`・`mcp-settings-details`の3つだけを対象にし、コマンド許可、OpenAPI、Web検索、nested接続profileを開けなかった。項目名の`コマンド`はdisplay欄へ誤誘導され、`OpenAPI`と`Web検索`は「見つからない」と返る。実見出しの検索に失敗するtestを先に追加し、5 test中2件の失敗で再現した。
- 検索辞書を実DOMの各detailsへ対応させ、最長の一致語を優先し、genericな「設定/settings/config」はspecific hitが無い場合だけdisplay sectionへ送る。`接続profile`はnested sectionを開き、その親のmodel sectionも展開してから対象へscrollする。各sectionの空欄時閉鎖は維持する。可視Electron smokeもMCPに加えOpenAPI・Web検索・コマンド・接続profileを実DOMで検索する受入れへ拡張した。
- 修正後、Node検索testは5件成功し、Main/Renderer/search moduleの構文検査も成功。smokeの実DOM受入れは後続のruntime起動可否で判定し、結果を別途記録する。

- 設定検索語彙・section拡張後の`npm test`は779件中778成功・0失敗・1 skip。`npm run smoke:electron`はWindow生成前に2147483651で終了し、拡張した各設定sectionの実DOM操作は未実施。runnerは所有証跡をpruneし、`tests-node/evidence/`は存在しない。

## 2026-12-07 セッション検索の連続入力負荷

- `createSessionSearchApplication.search()`は各queryでProject一覧と全Sessionを順次走査し、該当しうる各会話本文も読む。RendererはinputイベントごとにIPC検索を発行していたため、連続入力で同じ全件走査を重複させていた。合成timer testを先に追加し、現状が入力のたびに直ちに検索するため失敗することを確認した。
- 140msの入力停止を待って最新queryのみを検索する専用Renderer input Adapterを追加した。input直後に検索revisionを更新して進行中の古い応答を破棄する。空欄クリアは即時で、Project一覧再描画からの再適用も待機中の古いtimerを取り消す。合成timer testで連続3入力が1回だけ実行されること、クリア即時、再描画による待機検索取消を確認した。

- 全Node検証は782件中781成功・0失敗・1 skip。Renderer検索input test 3件と`node --check`成功。`npm run smoke:electron`は今回もWindow生成前に2147483651で終了し、実画面での連続入力体感と検索中状態は未確認。runnerの所有証跡はprune済み。

- Electron GUI smokeの再実行はWindow生成前の終了コード2147483651で停止し、検索debounceの実UI応答は未確認。`npm test`は782件中781成功・0失敗・1 skip。構文検査と`git diff --check`成功。合成証拠はprune済み。

## 2026-12-07 ダイアログ実配置の適合条件

- `.review-dialog` が `max-height: none` を設定し、他のHTML dialogにも共通の高さ・幅上限がなかった。内容の長いdialogでWindowを越え、下部操作へ到達できなくなる懸念を特定した。修正前に失敗するCSS契約testを追加し、拡大Composerを除く全dialogにviewport基準の幅・高さ上限と内部scrollを設定した。review-dialogの上限解除も取り除いた。
- dialog受け入れでは、CSSの定義確認に留めず、実際に開いたdialogの矩形、最小・通常Windowのviewport境界、内容のscroll寸法、確定・取消操作への到達性を実DOMから回収する方針を仕様とGUI検証資料へ記録した。今回のruntimeはWindow生成前に終了するため、Electron再起動後に実測を取得するまではdialog配置を未確認とする。

- 続いて、タグ編集dialogを通常・最小Windowで開いて実DOM矩形を採取するsmokeを実装した。viewport、dialog矩形、dialogのclient/scroll寸法、取消・保存操作を個別にscrollIntoViewした後の矩形と到達可否を記録し、開いている実dialogの寸法条件から外れる場合やサンプルが欠ける場合はrunnerが失敗する。監査用の正常・画面外・サンプル欠落test 3件が成功し、既存CSS契約2件も成功。実Electronは引き続きWindow作成前に終了するため、新しい計測データ自体は未取得。

## 2026-12-07 テスト失敗の原因と修正

- locale IPCはJSON辞書を返す契約だが、Renderer初期化がその値に関数`translate`が含まれると誤認していた。static document localizerの戻り値から翻訳関数を取得するよう修正し、会話翻訳buttonとの名前衝突も解消した。回帰testを先に失敗させてから通過させた。
- Session操作detailsの子要素が、閉状態でもCSS `display:flex`により表示されたため、閉状態では主・入れ子detailsの操作群を明示的に非表示にした。DOM矩形を使う回帰testを追加した。
- GUI smoke/auditでは、設定画面で非表示のComposerを必須扱いする条件、JSON出力を末尾切詰めして結果markerを失うrunner、設定画面と会話画面を混ぜた領域順序判定、内側スクロールのProject一覧を誤って文書外とする判定を修正した。
- Windows可視GUI smokeは全操作と配置auditを通過した。通常Windowと最小Windowの8状態、Sessionタグdialog 2状態を実測し、横overflowはなく、Project一覧のscroll領域、Session管理操作の閉/開状態の行高、取消・確定buttonの到達性を確認した。証跡JSONと8枚のスクリーンショットをevidence retention manifestに登録。`npm test`は811件中810成功・0失敗・1 skip。標準sandboxでのElectron起動はホスト境界で異常終了するため、GUI確認は許可されたWindows実行環境で行った。
- GUI改善全体の監査は継続中であり、本検証を移行全体の完了とは扱わない。

## 2026-12-07 UX・画面遷移・情報設計のレビュー

添付されたGUI設計資料は、ユーザーの要求や製品規則ではなく評価観点として扱う。HCIの観点を、状態の可視性・Normanの実行/評価の隔たり、Nielsenのヒューリスティクス、Gestaltの近接・整列によるまとまり、タスク目的に対する選択肢密度、キーボード到達性・標的寸法、適応レイアウト、エラー回復に分ける。Fitts/Hick等の実験法則は条件依存の説明枠として使い、数値基準やユーザー実測に読み替えない。これらは専門家による画面検査であり、代表利用者による実利用調査や適合認証の代用ではない。

| ID | 観測した問題 | 変更・受入れ結果 |
|---|---|---|
| IMP-001 | 900×600 Windowでは縦積みProject/Session欄が約1,580 DIPの高さを取り、会話欄は文書位置約1,967 DIPから始まっていた。 | 縦積み時の欄をviewport高の40%（最大28rem）までに制限し、残りは測定可能な内部scrollへ移す。keyboard helpを閉じた補助開示へ移動。欄は実測約215 DIP、会話領域開始は約469 DIPへ移動し、最小Windowで会話カードの開始がviewport末尾までに現れることを確認。 |
| IMP-002 | 通常Windowでは依頼入力がy≈622 DIP、実行buttonがy≈1,559 DIPにあり、補助UIを越えてスクロールしないと主タスクを送れなかった。 | Composerを入力欄と実行buttonの二列領域に変更し、補助UIより前に主操作を置く。通常Window実測では入力y≈543～655 DIP、実行button y≈611 DIPで隣接・非重複。 |
| IMP-003 | JSON修復完了statusにTEMP配下の絶対バックアップパスを全文表示し、数行に折り返して主要情報を押し下げていた。 | 完了statusはバックアップ保存済みという状態のみ通知する。修復承認時には対象・保存先を引き続き明示。英語辞書とパス漏えいを拒否する回帰testを追加。 |
| IMP-004 | Session選択後も初回起動向けの案内が残り、現在状態と画面案内が矛盾していた。 | Project数に応じて案内を切り替え、Session選択後は案内を隠して選択中Sessionの状態表示へ移る。実Electron smokeで状態遷移後の案内非表示を確認。 |
| IMP-005 | 複数Session行の「その他の操作」summaryが同じaccessible nameとなり、対象を識別できなかった。アーカイブ一覧のsummaryは閉状態を前提に「開く」と命名され、展開状態と操作名が食い違う。 | Session名を含む「More actions for {Session}」として動的に命名する。アーカイブsummaryは状態依存の命令形をやめ、Project名付き一覧名を使う。日本語・English localeの実DOMで名前を確認する。 |
| IMP-006 | Project既定プロフィールのsmokeが閉じた`details`内部の`select`と保存buttonを直接操作し、summary開示・実表示・scroll到達性・配置関係を確認しなかった。 | summaryを実表示位置へscrollしてからclickする。selectと保存buttonも各々sidebar内へscrollし、実rect・scrollTop・maxScrollTopを採取する。details内への包含とselect/saveの非重複、Project既定値の永続化を可視Electron smokeで確認する。 |
| IMP-007 | Sessionプロフィールsmokeが親「その他の操作」と子プロフィールの開示経路を保証せず、select/saveの実配置・scroll到達性を検査しなかった。 | 親子summaryを実操作し、明示選択・none・inheritの各select/saveをsidebar scrollportへ順に収める。全8配置のDOM矩形、scrollTop/maxScrollTop、details包含、select/save非重複、永続化を可視Electron smokeで検証する。 |
| IMP-008 | コマンド・モデル・MCP・接続profile・OpenAPIの可視smokeが`details.open = true`で設定領域を直接展開し、利用者のsummary操作を迂回していた。 | 各領域のsummary clickへ変更し、状態変化後に保存・取得・接続profile操作まで実Electron smokeで再確認する。直接展開を拒否する回帰testを追加する。 |
| IMP-009 | 設定検索smokeはsection開閉だけを確認し、検索後の移動先がviewport内で読めて操作できるか測っていなかった。 | 5つの検索遷移先summaryのDOM矩形・viewport・scrollTop/maxScrollTopを回収する。実測配置を1 CSS px境界許容で評価し、5件全到達をsmoke gateにする。 |

画面遷移レビューでは、Settings切替のボタン名と`aria-expanded`が状態に一致し、ショートカットでSettings検索へ移動、会話へ戻る時は有効なComposerまたはSession検索へfocusを移すことをsmokeで確認した。Session作成/選択、検索、dialog取消・確定、未送信draft保護も操作系列で確認した。表示状態と計測矩形を、機能結果と別の評価対象にした。

レビュー限界：GUI smokeは合成アカウントと日本語localeでのWindows/Electron確認。利用者による認知的walkthrough、スクリーンリーダー実機、200% zoom/強制色、英語localeの実描画、macOS/Linuxは未確認であり、専門家ヒューリスティクスを一般利用者の有効性・効率・満足の証明とはしない。

最新の再検証では`npm test`818件中817成功・0失敗・1 skip、PowerShell `presentation` suiteとSTA GUI操作test 98件成功・0失敗、Electron GUI smoke全操作成功。通常・最小Windowの8状態とdialog 2状態の配置auditは有効で、両audit結果もsmoke証跡JSONへ保存するよう補った。実操作画像は合成データによる外観観察の証拠として保持し、未実施環境・参加者調査の代用にしない。

狭幅の配置規則を追加検証した。従来の70rem breakpointでは、900×600 Windowの886px CSS viewportでもsidebarと会話が縦積みとなる。規則を55remへ変更し、sidebarは`minmax(18rem, 23rem)`、主領域は残幅を受けるGrid列として扱う。実Electronの通常/最小8状態を再測定し、最小幅はviewport 886×538 DIP、sidebar 368 DIP、主領域450 DIPで横並び。会話領域はx=404 DIPから始まり、横文書幅はviewport内、Composer入力と送信操作は同じ行内で重ならない。Layout auditはCSS領域モード、実DOM矩形、document横幅、要素間距離・順序を検査し、全状態で有効だった。これは配置規則と計算上の関係を受入れ根拠にし、画面画像は外観の補助確認に限定した。旧stacked専用auditは860px fixtureへ分離し、狭幅split変更で積み上げ配置の高さ上限検査が形骸化しないようにした。

動的状態文言のlocale監査で、Session検索の完了件数と0件表示だけが日本語直書きで、英語設定でも訳されないことを特定した。失敗するlocale testを先に追加し、件数書式・0件表示・Renderer側の呼出しをまとめて確認する。両文言を英語fallback辞書へ追加し、検索結果件数は書式化template、0件はlocale translator経由に変更した。検索条件・検索結果・検索副作用は変更しない。

同じ監査から、MCP/OpenAPI server optionにUI由来の「（無効）」が直接付加され、English設定で混在表示になることも検出した。無効ラベルだけをlocale翻訳し、server名などの外部設定値は翻訳対象にしない。両Rendererへの配線と英語ラベル・server名保持を検証するtestを追加した。

Session行の固定/未読/アーカイブ切替を追加監査し、6種のボタン名と6種の保存結果が英語fallbackに未収載であると判明した。操作名と状態通知をlocale translatorへ接続し、状態ごとの文言解決と実コードの結線を先行testで確認した。Session flagの保存条件や値の遷移は変更しない。

MCP操作確認dialogとresource読込先URIの見出しも日本語固定だった。server名、tool名・説明、URI自体は外部データとしてそのまま残し、周囲の「Server」「Tool」「Resource URI」見出しだけをformatUiで翻訳する。補間値に`{0}`等を含む場合も値側は書式処理に再解釈されないことをtestする。

実Electronの英語locale起動をGUI smokeへ追加し、English設定の別Windowで設定ボタン、Session検索の一致/0件、Session flag操作名、最小Window矩形、文書横幅を検証する。ここで検索結果の表示が「61 projects and 5 sessions」となったが、直属Project行は1件だった。子孫要素もProject行として数えるSelectorが原因だったため、Project行の取得を`#project-list`の直属`li[data-project-name]`に統一し、検索・Session選択・新規作成・rename後focusも同じ行集合から取得する。英語検索結果表示は動詞・名詞の単複を数に合わせる。Session flag保存後の英語statusは辞書・Renderer経路のtestで確認し、英語smokeでは永続データを書き換えずに操作名のみ測る。

## 2026-12-07 Electron表示言語の不一致

- docs/SPECIFICATION.md は interface_language にJapanese/Englishを定め、locales/ja.json と locales/en.json に多数のGUI文字列を持つ。一方でElectronはSession taskの locale に ja.json を固定し、RendererのHTML/動的操作文言にも日本語を直書きしている。英語設定の利用者には日本語GUIが残る重大な移行差分である。
- TDDで言語名からlocale file名への解決（Japanese→ja、English→en）と未対応値の拒否を検証し、Mainが設定読込後に選択localeをSession Storeへ渡すよう修正した。domain test 2件成功。これはロール表示名経路の修正であり、HTML/Renderer全体の英語化・GUIからの言語切替は未実装で残課題とする。

- Rendererへ選択locale辞書を返す信頼済みIPC、初期静的HTMLの本文/placeholder/title/aria-labelを完全一致で翻訳するlocalizer、HTML lang設定を追加した。あいまいな翻訳や欠損は原文を保持し、ユーザー生成後の動的DOMは自動走査しない。emoji category名も選択localeを参照する。英語辞書とHTMLの一時照合では日本語テキスト断片288件のうち一意な辞書一致は66件で、静的UI全体・動的UIの翻訳は依然未完了。可視確認はElectron runtime障害で未実施。

- English static UI fallback dictionary locales/electron-ui-static-en.jsonを加え、JSON修復・未送信依頼破棄・Project検索・基本Composerの不足文言とアクセシブルな名前を補った。初期HTML上で日本語を含む一意断片は、既存辞書のみ66/288から追加辞書後90/253に増加した（簡易HTMLテキスト走査。属性・動的DOMや画面表示の証明ではない）。残る163断片と全動的Renderer文言は未翻訳である。

## 2026-12-08 検証更新

英語localeの可視smoke再実行に成功し、検索件数・英語単複・画面状態・実配置が合成Project/Session件数と一致した。viewport 886×538 DIPでsidebar 368 DIP、主領域450 DIP、領域間20 DIP、document横幅overflow 0 DIP。layout auditとdialog auditは有効。`npm test`828件中827成功・0失敗・1 skip、Presentation/非表示STA 98件成功・0失敗。詳細な機能・UX棚卸しと未確認プラットフォーム/アクセシビリティ経路は継続課題。

## 2026-12-08 支援技術向け動的ラベルのlocale監査

Project/Session、会話branch/favorite/refine/code-copy、参考文書、最近Sessionなどの動的 `aria-label` に日本語固定値が残っていた。表示テキストのlocale対応だけでは、スクリーンリーダーやアクセシビリティツリー上の操作名が利用者の設定言語とずれる。状態語と操作説明をfallback locale辞書へ加え、Session/Project名・会話抜粋・文書pathは補間値のまま保持する。回帰testは辞書追加前に未翻訳labelで失敗し、修正後成功した。English GUI smokeはSession select/statusとProject workflowの生成済みARIA名を実Rendererから検査し、すべて英語と利用者データを保持する期待値で通過した。通常/最小Windowのlayoutとdialog auditも継続して有効。


Session分類option監査で、表示言語がEnglishでも状態・優先度の選択肢のみ日本語になることを発見した。分類値に対応する表示ラベルをLocaleへ接続し、`未設定`もNot setへ翻訳する。実Electron English smokeでは状態6/6と優先度5/5の表示値、選択locale、ARIA名を回収。分類の保存値は変更しない。

## 2026-12-08 200%拡大レイアウト監査

GUI smokeを200%へ変更し、viewport・split/stacked規則・sidebar/main矩形・document scroll幅・Composer入力/送信矩形を取得する受け入れ条件を追加。viewport 443×269 CSS pxでstacked、左右の文書overflow 0、sidebarとmain間20px、Composer入力と送信button間12px、矩形重なりなしを実Electronから確認した。縦文書scrollはviewportより長いが内部で到達可能。配置判断は実測矩形と文書寸法の関係で行い、画面画像は補助記録に留める。

## 2026-12-08 書き出しメニューと拡大表示の境界

English export menuは画面上のSession操作が日本語のまま残っていた。format IDを維持し、Training JSONL/Textなど利用者向け形式名のみlocale化。実Electron smokesで全6 optionを回収する。

そのメニューを開いた状態で200% viewport 443pxを計測すると、Session row/contentのmin-content幅が838pxとなるhorizontal overflowを発見。Grid/FlexのProject list・row・session section/listからmin-widthの自動最小を解き、export menuを親幅へ制限する。修正後はdocument 435/435px、Project listとrow 345px、展開menu 277pxで親/sidebar内。上下のstacked配置、縦scroll、Composer/submit非重複も同じ実Windowで確認。

## 2026-12-08 検証結果とテスト監査

Sessionの状態/優先度option、export形式6項目、動的ARIA名の英語表示を実Electronで確認。exportメニューを開いた状態でも200% viewport内へ収まり、通常/最小のlayout 8状態、dialog 2状態のauditが有効。

全Node suiteで832/833 pass、0 fail、1 skip（Windows sandboxによるsymlink fixture制約）。`presentation`と非表示STAは98 pass、0 fail。追加前に既存locale監査testが言語中立のJSON形式名へも変更必須を要求して失敗したため、辞書で明示翻訳する語句と標準形式名を分けて検査するよう修正した。実GUI smokeは許可されたWindows実行で成功。標準sandbox単独のElectron起動失敗は残るが、Windows GUI smokeの判定を代替/無効化せず、各環境結果を分けて扱う。

## 2026-12-08 OpenAPI資格情報削除後のフォーカス遷移

OpenAPI資格情報削除の確認dialogを確定すると、削除後の状態再取得で起点の削除buttonが無効になり、native dialogの標準フォーカス復帰先が操作不能になる経路を特定。成功時のみ状態更新完了後に認証scheme入力欄へフォーカスを移す。失敗時はdialogを開いたままにし、再試行可能な流れを保つ。追加した回帰testは修正前にフォーカス復帰条件が欠けて失敗し、修正後に成功。

同時に200%表示smokeを再実行したところ、zoom直後のDOM実測がChromiumの再レイアウトより先行し、viewport 443pxに対して古いsidebar幅838pxを読む不安定性を確認。zoom操作後に2回の `requestAnimationFrame` を待ってから領域矩形とscroll幅を測るよう変更した。修正後の実Electron GUI smokeは成功し、通常/最小Window配置auditとdialog auditも有効。当時はOpenAPI削除後のfocusを状態契約testだけで確認していたが、2026-12-08節で実Electronの最小Window操作として再確認した。

更新後のNode suiteは834件中833成功・0失敗・1 skip。GUI smokeの再実行も成功。最初のGUI smoke失敗は機能上の配置崩れではなく、zoom/reflowの計測競合だったが、再現した寸法の不一致を受け入れず、計測順序を修正して再確認した。

## 2026-12-08 MCP/OpenAPI確認dialogの遷移と実配置

ユーザー提供の `gui-interface-design.md` はHCI・画面遷移・アクセシビリティ・評価方法の参照資料として扱い、製品要求の追加やプロジェクト方針の変更とは区別した。製品要求 `REQ-014` と設計方針 `POL-013`/`POL-014` に照らし、実操作、状態遷移、操作フォーカス、DOM実寸を同じElectron smokeで観測する。

実画面測定でMCP OAuth解除dialogは通常viewport 1266×788 DIPの幅1108 DIP（約87.5%）を占め、短い確認操作として横に広すぎた。MCP tool確認、OAuth解除、OpenAPI資格情報削除に共有 `.confirmation-dialog` 幅を適用し、OAuth dialogは最大576 DIPへ縮小した。MCP resourceとJSON修復も同じ幅・外観規則の共有群に残し、JSON修復の既定幅上書きは維持する。

OAuth解除とOpenAPI削除はWindowを900×600へ縮めて操作し、Chromium viewport 886×538 DIPで配置を回収した。OAuth dialogはx=147.3–723.3、y=164.1–373.9、576×209.8 DIP。取消buttonはx=403.9–506.4、y=313.3–357.3、確定buttonはx=518.4–706.7、y=313.3–357.3。OpenAPI dialogはx=147.3–723.3、y=177.7–360.3、576×182.6 DIP。取消buttonはx=164–266.5、y=299.6–343.6、削除buttonはx=270.9–445.5、y=299.6–343.6。どちらもdialogと操作矩形がviewportおよびdialog内にあり、操作高44 DIP。操作後に元Windowサイズへ戻す。

MCP tool確認dialogはviewport 1266×788 DIPで576×257.6 DIP、取消・確定buttonの高さ44 DIPを回収し、両矩形がdialog内にあることをassertする。取消ではtool呼出しが起きず、確定時だけ未検証結果が表示される。OAuth取消では接続状態を保ち、解除成功後は無効になる解除buttonへ戻さず、Server選択へfocusを移す。OpenAPI削除取消は資格情報を保持し、削除成功後は無効になる削除buttonではなく認証scheme欄へfocusを移す。実Electron smokeの必須gateに3 dialogの配置、OAuth/OpenAPIの成功後focus、OpenAPI取消維持を追加した。

別にGUI smokeのmedia caption検査が一度結果未表示となった。検査はComposer有効だけを待ち、対象Sessionの選択完了を確認していなかったため、対象行の `aria-pressed=true` も待つよう改めた。以後の実GUI smokeではmedia captionを含む全操作が成功した。これは検査同期条件の不足を修正した結果であり、実利用者に画像caption障害が発生したと断定する根拠にはしない。

最終確認はGUI smoke成功（MCP tool/OAuth/OpenAPI配置、OAuth解除focus、OpenAPI削除focus、Parameter preset削除focus、media操作、通常/最小画面layoutとdialog auditが全てtrue）、`npm test` 839件中838成功・失敗0・skip 1、差分空白検査成功。標準sandboxでのElectron起動は異常終了するため、可視統合確認は許可されたWindows実行で実施した。macOS/Linux、実MCP/OpenAPI endpoint、スクリーンリーダー、参加者評価は未確認。

同じ3種の確認dialogに `aria-describedby` を追加し、MCP toolの動的summaryと引数ラベル、OAuth解除のtoken失効説明、OpenAPI削除対象の説明を関連付けた。引数JSON表示には専用accessible nameを与える。実DOM smokeで各参照を確認し、静的HTML英語辞書監査で不足した「実行する引数（JSON）」の補訳も追加した。変更後GUI smokeは成功。Node suiteは838件中837成功・失敗0・skip 1。

追加の画面遷移監査で、最後の個人Parameter presetを削除すると選択が内蔵presetへ変わり、起点の削除buttonが無効になるのにfocus復帰がなかった。削除後は有効なpreset選択へfocusを移し、GUI smokeでactiveElementと選択欄の活性状態を確認した。最終Node suiteは839件中838成功・0失敗・1 skip。

## 2026-12-08 再受入確認

実Electron GUI smokeを再実行し、会話・検索・設定・JSON修復・キーボード操作、メディア操作、取消/確定を伴う状態遷移、通常/最小Windowのlayoutおよびdialog auditが成功した。配置は画面画像の印象ではなく、viewportとdocumentの寸法、要素のDOM矩形、scroll範囲、領域包含、操作間隔、重なりの数値で評価した。例として通常Windowのviewportは1266×790 DIP、最小Windowは886×538 DIP。Session分類dialogは通常560×344 DIP、最小Windowでも560×344 DIPで、取消・確定操作は高さ44 DIPかつdialog内に到達可能だった。今回のNode suiteは839件中838成功・失敗0・skip 1。

PowerShell suiteでは既存の文書契約テストがREADMEにおけるKoboldCpp接続状態・安全な接続診断の説明不足を検出した。仕様書で定義済みのイベント時更新と診断項目をREADMEへ追記し、該当テストを単独再実行して合格を確認した。全suiteは391成功・1失敗で、残る失敗は作業開始時点ですでに削除されていた `scripts/Get-AtaraxiaWorkflowDiagnosis.ps1` を必須とするテスト。既存ユーザー差分のため復元せず、欠落状態を残課題とする。Presentation suiteに含まれる非表示STA WPF操作テストは成功した。

今回取得した一時GUI smoke証跡と合成データはrunnerの所有管理により削除された。画面画像の見た目だけで配置合否を決めず、結果JSONの数値auditを受入れ根拠とした。Windows/Electron以外、実MCP/OpenAPI endpoint、スクリーンリーダー実機、利用者参加評価は未確認。

## 2026-12-08 Session一覧密度・測定結果の監査性

通常/最小WindowのSession行が閉状態でも高さ296.9 DIPで、40vh sidebarのスクロール量を増やしていた。`#project-list li` の既存display規則が新しい低specificity CSSを上書きしていたことを実Electron smokeが検出した。Session行だけを2列Gridにし、選択操作と追加操作は全幅、状態と優先度を各列へ配置する。閉状態のSession行は実測195.6 DIPへ34%縮小し、選択・状態・優先度・追加操作summaryの4要素を保つ。展開時の操作14件も行内にあり、配置auditが成功した。配置auditへ閉状態の高さ240 DIP上限を追加し、回帰条件とする。

smoke標準出力は250個のboolean検査について成功件数/失敗名をまとめ、通常・最小Windowのviewport、document、主要領域、sidebar内scroll、Session行、dialogと操作ボタンの実矩形を数値表示する。画面画像は補助情報であり配置判定の基礎に使わない。従来受入れに使っていた200% zoomの座標は合否判定へ使うものの、結果JSON/evidenceへ転送していなかった。TDDで欠落を検出し、English locale smokeのviewport 443×269 CSS px、sidebar 395×107.6 px、内部scroll領域 client 108/content 2904 px、Project一覧345.3 px、展開export menu277.3 px、document横overflow 0 px、Composer/submit間隔12 px・重なりなしをevidenceと標準出力へ接続した。sidebarの内容高がviewportを越えたとき`overflow-y:auto`で到達可能であることも受入条件にした。

新規・更新Node testsを含む全suiteは842件中841成功・失敗0・skip 1。変更後の実Electron GUI smokeは250検査すべて成功し、通常/最小8配置と2 dialog audit、200%配置auditも有効。画像caption smokeは今回の過程で1回結果が出ない失敗を観測し、失敗時Renderer statusを診断へ記録するようにした後、同じsmokeで複数回通過した。原因の再現は得られていないため障害解消とは断定せず、再発時のstatus/error観測を残す。PowerShell全suiteは391成功・1失敗で、残る1件は開始時点ですでに欠落していた `scripts/Get-AtaraxiaWorkflowDiagnosis.ps1` を参照するテストである。ユーザーの削除状態を維持する。

200%表示でSession行の実配置も監査するよう拡張した。実Electron smokeではviewport 443×269 CSS px、展開中のSession行311.3×1008.9 px、表示中の操作要素26件をDOMから回収。全操作矩形がSession行に含まれ、操作間の重なりなし、監査valid。行はsidebar内の内部scroll領域にあり、viewportに対する縦方向到達性はscroll規則で扱う。最新`npm test`は843件中842成功・失敗0・skip 1。PowerShell suiteでは移行後も削除済みPowerShell診断スクリプトを直接参照するテストが失敗していたため、Electron/Node診断経路・既存Node側の最新run選択・機微情報除外テストとの対応を確認する契約へ更新。PowerShell全suiteは392成功・失敗0となり、削除差分は復元していない。

追加監査で、従来の`visible`判定はCSS上の表示寸法だけを見ており、sidebarの現在viewportから外れた操作でも通ることが分かった。200% zoomのSession操作26件それぞれについて、scrollportの矩形・現在scrollTop・最大scrollTop・操作高から完全表示できるscroll区間を計算する。さらに先頭/末尾操作へsidebarのscrollTopを実際に設定し、2 frame後の操作矩形、scrollport矩形、scroll変位の整合を確認する。Windows Electron smokeは250状態検査すべて成功。viewport443×269 CSS px、sidebar scrollport387×108 px、scrollTop範囲0～2796 px。先頭操作はscrollTop1141.7でy=234 px、末尾操作はscrollTop2080.7でy=233.9 pxとなり、双方の44～45 px高操作がscrollport内に完全に収まった。合成ケースは欠落証拠、scroll範囲外、viewport外、座標変位不整合を拒否する。

## 2026-12-08 OpenAPI設定の実submit経路

OpenAPI設定GUI smokeがフォームの`submit`イベントを手動発火し、利用者の保存buttonとHTML標準`required`検証を通過していないことを発見した。実保存buttonをclickし、必須textareaを空にした場合に既存statusが変化しないこと、値を入れた場合は保存statusが表示され設定が永続化されることを一つのRenderer経路で確認する契約testを追加した。実装前の契約は手動submit経路のため失敗し、実button経路へ直した後は成功した。

Windows可視Electron smokeは254項目成功。通常/最小WindowとEnglish 200%の配置監査、scroll到達性、dialog境界監査はいずれもvalidで、横overflowなし。配置根拠はスクリーンショットではなく実Electron DOMのviewport/文書寸法、主要領域矩形、scroll寸法と実scroll後座標、button矩形である。`npm test`は852件中851成功・失敗0・skip 1。実OpenAPI endpoint、native file picker対話、macOS/Linux、スクリーンリーダー実機と利用者参加評価は未確認。

## 2026-12-08 submit操作とメディア準備状態の再監査

可視GUI smoke内のOpenAPI操作実行、Web検索設定保存、Web検索の3 formがsubmitイベントを手動発火していた。実button clickへ変更し、HTMLの制約検証と利用者操作経路を通す契約testを追加した。修正前test失敗、変更後2契約成功。変更後smokeの初回実行では画像captionのみ失敗し、診断値は操作status空・画像結果なし、音声/マイク成功だった。原因はSession選択時にComposerと行の`aria-pressed`だけを待ち、`#media-tools` fieldsetおよびcaption buttonが有効になる前でも操作へ進める競合だった。smokeを両コントロールの有効化まで待つようにし、修正後の同じ可視Windows/Electron smokeは254検査すべて成功した。GUI配置監査（通常/最小/English 200%）、scroll到達性、dialog境界もvalidで横overflowなし。実OpenAPI endpoint、native picker対話、他OS、実支援技術は未確認。

2026-12-08 Quick Request管理smokeの保存操作も、動的formのsubmitイベント手動発火から実際の「クイックリクエストを保存」button clickへ変更した。requiredなJSON配列入力と保存後status・IPC永続状態を確認する。契約testは変更前に失敗し、実button操作へ変更後に成功。Windows可視Electron smokeは254項目成功し、通常/最小/English 200%配置・scroll・dialog監査も成功。

2026-12-08 Temporary chatとside chatのsmoke送信も`requestSubmit()`から実際の共有送信button clickへ変更した。各フォームのrequired入力を通じ、送信完了表示と一時会話の揮発性・元会話不変を検査し、利用者の送信操作に揃える。修正前契約test失敗、修正後成功。更新後Windows可視Electron smokeは254検査成功、通常/最小/English 200%の実DOM配置、scroll到達性、dialog auditも成功。

## 2026-12-08 主画面・設定画面の操作名実DOM監査

GUI smokeで最終的に表示された主画面のbutton/input/select/textarea/summary/link/明示role要素と、設定画面へ実遷移した状態の同要素をDOMから列挙し、`aria-labelledby`/`aria-label`/label関連付け/要素内容/title fallbackによる名前が空でないかを監査する。今回は主画面69件、設定画面143件、無名0件。設定を開いて戻る遷移後に設定Panelが閉じていることも確認した。失敗診断には操作要素のtag/id/roleだけを出し、名前や利用者入力は出さない。このDOM由来名検査はChromium/UI Automationの完全な名前計算やスクリーンリーダー実読み上げの代わりではない。可視Electron smokeは255項目成功。実支援技術、他OS、利用者参加評価は未確認。

操作名監査をさらにDOM内に生成済みの閉じたdetails/dialogへ拡張した。主画面69件、設定画面143件の可視操作要素に加え、非表示を含むDOM内全操作要素445件を走査し、無名0件。UI表示stateを閉じたままDOM検査し、画面遷移を元に戻したことも確認する。これは実アクセシビリティtree・支援技術の読み上げを検査するものではない。

## 2026-12-08 Electron実行環境復旧後のテーマ監査

低整合性の実行環境ではElectronがWindow生成前に`0x80000003`で終了したが、明示実行したMedium整合性のGUI smokeではElectron 45.6.1が起動し、画面操作と配置監査まで完走した。Node全suiteは863件中862成功・失敗0・skip 1。実Rendererでは、ライト/ダーク切替時の一部フォーム背景・文字色が以前の選択色で残り、可視コントラスト監査が失敗することを確認した。GUIテーマ選択・起動選択をElectron `nativeTheme.themeSource`へ同期するApplication Portとテストを追加したが、これだけでは解消しなかった。選択中Sessionの補助文字が選択ボタン前景色を継承せずコントラストを落とす問題も、回帰テスト先行で修正した。実測不一致は、動き低減設定の`transition-duration: 0.01ms`が非ゼロ遷移を作り、テーマ変更・画面切替時の計算色監査を不安定にしていることと、設定画面で非表示のComposerに未解決Grid値を使ったlayout auditの誤判定に分離できた。次の追記で修正と最新受け入れ結果を記録する。実画面の利用者評価・支援技術実機・macOS/Linuxは未確認。

## 2026-12-08 テーマ色と設定画面レイアウト監査の修正

`prefers-reduced-motion`相当の設定時に全要素へ残していた`transition-duration: 0.01ms`を`0s`へ変更した。非表示から表示した要素で微小なCSS transitionが再生成され、テーマ変更後のcomputed colorを古い値として監査することが原因だった。Electron `nativeTheme.themeSource`への設定同期と、選択Sessionの補助文字を親foregroundから継承する修正も合わせた。ライト/ダークの実Renderer監査で各々main/settingsの4画面、control 54/121件、可視文字node 89/191件を確認し、全画面でcontrast failure 0となった。

設定画面時はComposerが実際に非表示で、Grid trackは`minmax(0px, 1fr) auto`の未解決値を返す。表示中viewportの規則を非表示Composerへ適用していた監査条件を修正し、設定画面ではComposer非表示、会話画面ではviewportに対応するtrack数を検査する。回帰testを修正前に失敗させ、layout audit、UI hierarchy、button style、theme、contrast smoke契約test 37件は全成功。実Electron smokeは256検査成功、通常/最小Windowと設定画面を含む8 layout sample、2 dialog sample、English 200%表示を確認。全配置で水平overflowなし。200%表示はviewport 443×269 CSS px、Session操作26件を実測し、sidebar内部scrollで先頭・末尾操作が操作可能領域へ到達することを確認した。

検証結果：`npm test`は864件中863成功・失敗0・skip 1。PowerShell全suiteは392成功・失敗0。`npm run smoke:electron`は256検査成功。最後に起動したテスト/GUI processはすべて終了した。クロスOSの実画面、支援技術実機、利用者参加評価は未確認であり、GUI改善計画の全項目完了とは扱わない。

## 2026-12-08 Session開示操作の経路修正

Session管理smokeの開閉を`details.open`直書きからsummaryのclickへ変更し、アーカイブ復元時も先にアーカイブ一覧のsummaryを開いてから行内操作summaryを開くようにした。English locale smokeに残っていたSession管理とexport menuの直接展開も同じ経路へ変更した。修正前は実利用者の操作経路を通らず、閉じた親detailsの中で見えない操作を実行していた。両経路の新規契約testを先行実行して失敗を再現し、修正後に成功させた。

全Node suiteは866件中865成功・失敗0・skip 1。低整合性ホストでのElectron即時起動失敗は、中整合性で再実行し256項目すべて成功した。200%表示の実測はviewport443×269 CSS px、sidebar scrollport387×108 px、Session行311.3×1008.9 px、操作26件であり、包含・内部scroll到達・水平overflow 0を確認した。子プロセスは終了済み。残りの全操作棚卸し、クロスOS実画面、支援技術実機と参加者評価は未完了。

さらにaccessible name監査から、複数行の「その他の操作」が同じ名前を持ち対象Sessionを識別できない問題と、開いた後もアーカイブsummaryが「開く」と命名される問題を特定した。失敗するlocale契約を先に追加し、Session名付きsummaryとProject名付きアーカイブ一覧名へ変更。使われなくなった「一覧を開く」翻訳キーを削除した。Windows Electron English locale smokeは新しい両accessible nameを実Rendererで確認し、GUI全256検査成功。全Node suiteは866件中865成功・失敗0・skip 1。専門的ヒューリスティック検査の改善であり、実スクリーンリーダーまたは参加者評価を実施した意味ではない。

追加の操作経路棚卸しで、Project既定プロフィール選択smokeが閉じたdetails配下のselect/buttonを直接操作していた。summaryをsidebar内へscrollしてからclickし、selectと保存buttonも別々にscrollしてrectとscrollTop/maxScrollTopを実測する契約を修正前に失敗させた。修正後、3操作すべてsidebar内へ到達可能、select/save矩形はdetails内に含まれ相互重複なし。実Windowでsidebarは353×756 CSS px、文書高1613 px、保存後にscrollTop 748へ復帰。Project設定の永続値まで確認した。`npm test`は868件中867成功・失敗0・skip 1、Windows可視Electron smokeは258項目成功。全Project/Session操作棚卸しは未完了。

## 2026-12-08 Sessionプロフィールの実操作・実配置確認

親「その他の操作」と子プロフィールdetailsのsummaryを順に操作し、明示プロフィール、`@none`、`@inherit`の各保存前にselect/saveをsidebar scrollportへ移動する。summaryを含む8操作の配置を回収し、到達性、親detailsへの包含、select/save非重複、設定の永続化を一体で判定する。実Windowのsidebarは353×756 CSS px、内容高2133 px。8操作すべてscrollTop 857.3～1376.7で到達し、最大scrollTop857～1377内に収まった。親子summary、各選択/保存rectはsidebar内、profile details内でselect/saveの重複なし。操作後に元scrollTop 748へ復帰した。

契約testは実summary経路と各操作のscroll配置を検査し、レポート/evidence JSONへ矩形・scroll情報を伝搬する。Node suiteは869件中868成功・失敗0・skip 1、Windows可視Electron smokeは260検査成功。全Session操作の棚卸し、他OS、実スクリーンリーダー、利用者参加評価は未完了。

## 2026-12-08 設定detailsの利用者開示経路

コマンド許可、モデル、MCP、接続profile管理、OpenAPI設定のsmokeは`details.open = true`で領域を直接展開していた。回帰testを先に追加して修正前に失敗させ、5経路をそれぞれsummary clickへ変更した。Node suiteは870件中869成功・失敗0・skip 1。変更後の可視Electron smokeは260検査すべて成功し、コマンド規則保存、モデル設定・合成inventory操作、MCP設定保存/検索、接続profile CRUD、OpenAPI設定保存とcredential操作を再確認した。既存のlayout auditはvalidで横overflowなし。設定detailsごとの独立scroll到達位置はまだ個別収集していないため、操作棚卸しを継続する。

## 2026-12-08 設定検索の遷移先実配置

設定検索smokeは展開状態を確認していたが、検索語に対応するsummaryが実際のviewport内へ移動したかは検査していなかった。MCP、OpenAPI、Web検索、コマンド許可、接続profile管理の各検索後に2 frame待ち、summaryの矩形、viewport、document scrollTop/maxScrollTopを回収する。初回実測ではMCP/OpenAPIの上端が-0.26 CSS pxとなり、他3件はviewport内だった。これは既存layout auditの1 CSS px境界許容より小さい小数座標差だったため、同じ許容規則を適用し、1 pxを超える画面外配置は失敗のままとした。5遷移の実Electron smoke gateが成功し、layout全体もvalid、横overflowなし。Node suiteは872件中871成功・失敗0・skip 1。設定表示の通常/最小Window geometryはlayout auditに含むが、各検索遷移先は通常Window 1266×788 CSS pxで測定した。実利用者評価と支援技術実機は未確認。
## 2026-12-08 再検証と実行環境の応答

作業中にNode.jsの即時応答を確認し、`v22.15.0`が1秒以内に返った。`npm test`は872件中871成功、失敗0、skip 1で約7秒で終了した。Windows Electron GUI smokeは261検査すべて成功し、通常/最小Window・画面遷移・200%表示を含む配置auditがvalid、横overflow 0、control名欠落0、ライト/ダークのcontrast failure 0だった。表示画像ではなく、実WindowのDOM矩形、scrollport、実操作遷移から判定した。コマンド終了後のelectron/nodeプロセスは残っていない。`git diff --check`も成功し、既存の行末変換警告のみだった。

この再検証では新しい製品コード変更はしていない。仕様にあるプロジェクト削除操作がElectron操作一覧に見当たらない疑いを台帳全体で追跡する必要があるため、操作棚卸しは継続する。Windows以外の実画面、実スクリーンリーダーと参加者評価も未確認で、全体完了とは扱わない。

## 2026-12-08 Project削除操作と今回の実行状態

仕様に記載されたProject削除経路の欠落を埋めた。プロジェクト操作の開示メニューから確認dialogへ進み、対象名・不可逆性を表示し、取消を初期focusにする。Escape/閉じるは取消として扱い、選択中Projectを削除した後はSession選択とComposer状態を解除する。Mainの信頼済みIPCからProject Application/Storeを通り、Storeの直下Project限定削除とFileSystem Adapterの安全検査へ配送する。リンク/特殊ファイル、実行中workflow、復旧用markerを拒否し、削除中は同Projectの新規workflowを拒否する。

修正前にProject Store/Applicationの不足APIで失敗するtestを確認し、削除後はadapter/storeの境界・ディレクトリ検査、Application委譲、workflow競合、IPC信頼境界、Preload/UI契約を追加した。今回の`npm test`は878件中877成功、失敗0、skip 1。IPCと削除契約の対象testは36件成功。Project IPCのdispose処理に重複したhandler解除があったため1回へ整理した。

English smokeのProject削除前Session選択待機は、対象行が見つからない場合の`undefined`を`null`と比較していたため待機を飛ばす条件になっていた。行が存在しない状態または選択未完了状態を一貫して待つ契約を先に追加し、修正前のtest失敗後に条件を直した。追加契約testと全Node suiteは再度成功した。

この後、Electronの可視起動を認可された実行経路で行い、English locale smokeまで実操作した結果、Project削除対象名を未定義の`projectName`から作っていたためReferenceErrorになることを発見した。smoke契約に合成GUI実行IDからRename後Project名を導出する条件を追加し、修正前に失敗することを確認後に定義を追加した。修正後のWindows可視Electron smokeは285検査成功、続く全Node suiteは878件中877成功・失敗0・skip 1。

可視smokeから通常/最小Window、設定画面の8配置sampleを採取し、layout auditは全件valid・失敗0。Project削除dialogはviewport 886×538 CSS pxで矩形576×235.6、Cancelは(164,326.1)・88.1×44、削除buttonは(260.1,326.1)・140.7×44。viewport内に収まりbutton同士の重なりなし、dialog内部scrollHeight 234 / clientHeight 234。取消時のProject/Session保持・focus復帰、再確認の取消focus、対象のみ削除・行/ディレクトリ消失、Session選択解除とComposer状態、成功statusをRendererと実ファイル状態から照合した。主画面/設定画面の可視操作要素は71/145件、DOMに生成された全体449件でアクセシブルネーム欠落0。ライト/ダーク各画面の操作コントラスト失敗0、文字コントラスト失敗0。Electron 45.6.1 / Node 24.23.0 / Chromium 156.0.8078.129。実行後にElectron/Nodeプロセスが残っていないことを確認した。

この証拠で今回追加したProject削除経路はWindowsで受入れ確認できたが、全GUI操作の棚卸し、各経路の実配置、全OS、実スクリーンリーダーと参加者評価は完了していない。GUI改善全体は引き続き未完了とする。

## 2026-12-08 Chromium Accessibility Treeによる公開名監査

DOM属性から算出する名前監査だけではChromiumが支援技術へ公開するrole/nameの実値を直接検証できなかった。Chromium DevTools Protocolの`Accessibility.getFullAXTree`をGUI smokeから呼び、画面を主画面・設定画面へ実遷移させてそれぞれの操作roleと公開名を集計する。無名の操作要素はroleとbackend DOM node IDのみを診断へ記録し、画面文言・入力値は出力しない。既存debugger接続があれば維持し、smokeが新規接続した場合だけ切断する。

監査helper、実GUI経路への接続、結果summaryについて先行testを失敗させてから実装し、局所9件成功。全Node suiteは881件中880成功・失敗0・skip 1。開発版Electronと実配布版Electronの双方でGUI smoke 285検査成功、Chromium treeは主画面110件・設定画面137件の操作候補を調べ、両画面とも無名0件。設定への遷移・主画面への復帰、既存DOM名監査、ライト/ダークコントラスト監査、通常/最小Windowと200%表示の実DOM配置監査もvalid。実行後のElectron/Node残存なし。

これはブラウザーが公開するAccessibility Treeの自動監査であり、実スクリーンリーダーでの読み上げ・操作確認やmacOS/Linux実画面の確認には代わらない。GUI操作全経路の棚卸しと参加者評価を含む改善全体は未完了。

## 2026-12-08 設定details内の全操作到達性

設定検索で見つけたsummaryの位置だけでなく、開いたsection内のsummary・button・input・select・textareaを全件順に`scrollIntoView`し、実viewportとsettings panelの境界内に収まることを検査する。対象は7つのdetails（model settings内の接続profile managerを含む）。各操作対象の矩形とscrollTopを証跡に保存し、レポートにはsectionごとの件数、先頭/末尾要素、到達失敗IDだけを残して入力値やラベル文言を出さない。監査前のdetails開閉状態、document scroll位置、Window寸法を検査後に復元する。

設定操作契約・レポートtestを先に追加し、不足状態で失敗することを確認した。1回目の実smokeでは監査結果は通過したものの、既存画像caption smokeが結果の値だけを待ち、挿入button有効化・完了statusを待たない競合を検出した。画像・音声の表示結果と挿入可能状態が揃うまで待つよう修正し、失敗診断にも安全なmedia状態を加えた。通常/最小Window計測を追加した初回には、後続コードが初期化前の`originalWindowBounds`を参照する誤りを実行ログから特定。監査ローカルでboundsを保存・finally復元する契約testを追加して直した。

変更後は開発版・実配布版それぞれでGUI smoke 286検査成功。通常viewport 1266×788 CSS px、最小viewport 886×538 CSS pxの双方で88/88操作対象が到達可能。内訳は表示5、モデル25、接続profile manager 19、MCP 18、コマンド許可3、OpenAPI 13、Web検索5。両測定で全7 disclosureの開閉状態とdocument scrollを復元し、layout監査とProject削除経路も成功。実スクリーンリーダー、他OS、利用者参加評価、全GUI操作棚卸しは未完了。

最終Node suiteは884件中883成功・失敗0・skip 1。`git diff --check`成功（既存ファイルのCRLF変換警告のみ）。今回起動したElectron/Nodeプロセスと配布smoke一時bundleは残っていない。当時は過去証跡を保持していたが、2026-12-09にユーザー指示で`tests-node/evidence/`を削除し、現在は存在しない。

## 2026-12-08 MCP OAuth認証中のキャンセル経路

OAuthの開始・成功認可・disconnect dialog取消は既存の可視GUI smokeで行っていたが、認証callbackを待っている状態から利用者がCancelを押す経路が未検査だった。合成listenerのcallbackを保留したままRendererから開始・Cancelを実クリックし、認証待ち解除、最終status、client ID設定未保存、safeStorage credential record不在を確認する。取消後は同じsmokeで通常認可とdisconnectも継続する。

画面実操作の契約を修正前に失敗させ、実装で`cancelled` statusを表示した後に`refreshOAuthStatus()`が「未接続」へ上書きする不具合も確認した。最終操作結果を保持し、状態再読込後に利用者へ表示する。通常認可の失敗statusも同じ経路で保持する。診断・レポートへ資格情報内容やUI本文を含めず、キャンセル成立のbooleanだけを公開する。

開発版・実配布版ElectronのGUI smokeは各287検査成功、`oauthCancellation.cancelledWithoutCredential`はtrue。通常認可・暗号化token・disconnect revocationの回帰、設定の通常/最小Window各88操作到達性も両方valid。Node suiteは886件中885成功・失敗0・skip 1。実IDP、macOS/Linux、実スクリーンリーダー、参加者評価とGUI全操作棚卸しは未確認。

配置規則の現行資料をCSS・layout auditと照合し、`styles.css`は55rem、監査fixtureは既定16px root fontで880 CSS pxをsplit境界に使うのに、GUI操作検証記録が1120 CSS pxと記述していた不一致を見つけた。資料の境界を55remへ直し、CSS値と記録がずれたら失敗する文書整合性testを修正前に追加・失敗させてから修正した。全Node suiteは879件中878成功・失敗0・skip 1。旧1120値は初期実装時の移行履歴だけに残し、現行規則と区別する。

English表示の現行根拠を再集計し、初期HTMLの日本語UI fragment 258件すべてが`ja.json`/`en.json`と英語補完辞書の選択経路で変換されることを実測した。従来の163未訳という記録は補完辞書更新前の数値で、現行状態と混同しないよう移行記録へ履歴として限定した。動的Rendererの辞書契約testとEnglish可視smokeも存在するが、全動的画面状態を網羅する可視操作、他OS/スクリーンリーダーは未確認である。

開発版で成功したProject削除を実配布版でも確認するため、`npm run smoke:packaged-electron`を実行した。実配布`Ataraxia.exe`でGUI 285検査が成功し、通常/最小Window・Settingsのlayout audit、English 200%配置、削除dialog、target-only削除と永続状態を再確認した。パッケージ全体も成功し、ASAR 1,053項目、third-party notices同梱、利用者モデルと開発ツールの除外を確認した。合成bundleとGUI子プロセス終了後に所有済み一時出力を削除し、Electron/Node残存プロセスなし。`dist/electron`に先行して存在した配布物は維持した。macOS/Linuxは未確認。

2026-12-08の再確認では`npm test`が886件中885成功・0失敗・1 skip。`npm run smoke:electron`は約4秒で子Electronが2147483651（`STATUS_BREAKPOINT`相当）によりWindow生成前に終了し、stdout/stderr/Chromium起動ログ/Application起動ログは空だった。最小構成の`npm run smoke:electron-runtime`も同じ終了コードで可視Windowへ到達しなかった。Nodeは応答し、Electron/Node残存プロセスはなく、smoke所有の一時データはrunnerが整理した。よって現時点でNodeテスト失敗は再現せず、可視GUI起動不成立はアプリ画面より前のElectron実行環境制約として切り分ける。直近の実Electron成功記録を今回の画面受入れに流用せず、GUI描画・配置・操作は未確認のまま保留する。

同じ操作経路監査で、Project削除smokeの準備用Project作成2箇所が実作成buttonを押さず`form.requestSubmit()`を呼ぶことを検出した。失敗する契約testを先行追加し、対象button clickへ修正。新しい確認条件では、一覧への行追加、表示localeに応じた成功status、日本語・英語双方で入力欄と作成buttonの再有効化を待つ。契約test、Node全suite（887件中886成功・0失敗・1 skip）、JavaScript構文と差分検査は通過。Electron可視smokeは今回もWindow生成前に2147483651で終了したため、変更後のProject削除操作・実配置は未確認でありGUI受入れ保留を継続する。

実配置sampleのSession行・設定details・タグdialog親detailsも、以前は`.open = true`で状態を直接作っていた。利用者が実際に押す`summary` clickで開いてから通常/最小Windowの矩形を計測し、dialog操作後や画面状態復元では必要に応じsummary clickで閉じるよう変更した。TDDで直接展開とsummary未使用を拒否する契約を追加し、session操作契約8件成功、Main構文検査成功。最終Node suiteは887件中886成功・0失敗・1 skip。実Electron可視smokeは変更後もWindow生成前に2147483651で停止しており、今回変更のDOM矩形と描画は未採取。

同日の配布応答切分けでは`npm run smoke:packaged-electron`が可視GUIを始める前のElectron取得で失敗した。PackagerがGitHubからElectron artifactを取得しようとして`getaddrinfo ENOTFOUND github.com`となり、ネットワーク制約を確認した。既存の配布`Ataraxia.exe`を指定したGUI smokeもWindow生成前に同じ2147483651で終了した。よって失敗はFドライブの開発版配置や再パッケージだけでは説明できず、この実行環境から現行開発版・既存配布版とも実描画できない。Node v22.15.0は応答し、Electron/Node残存なし、既存`dist/electron`は変更なし。

Nodeは`node-responsive`を即時出力し、Electron packageは45.6.1を返した。今回の可視Electron smokeは起動直後に子プロセスが終了コード2147483651（Windows `STATUS_BREAKPOINT`相当）となり、stdout/stderr、Chromium起動ログ、Application起動ログを残さなかった。残存Electron/Nodeプロセスはなかった。よって削除操作の実Window経路と今回変更後の配置値は未確認であり、契約testをGUI受入れの代替とは扱わない。先行する記録にある別実行の261検査成功は今回の変更を検証していない。低整合性ホストで起動trace/Window表示前に異常終了した既往があるため、実行環境での可視統合確認を残作業とする。

## 2026-12-09 Workflow中Session切替の回帰確認

Workflow開始本文がSession切替時に未送信draftとして復活するケースを検出した契約testの期待値を、実装規則（実行中本文はdraftへ保存しない）に合わせて明示した。Session draft、Workflow切替、可視smoke契約の4件は成功。`npm test`は898件中897成功・失敗0・skip 1。Electron可視smokeは再実行したが、Window生成前に2147483651で終了し、可視操作と実配置は未確認。今回起動したElectron/Nodeプロセスの残存はない。Nodeテスト環境は応答している一方、Electron GUI実行環境の障害は未解決である。

Workflow中の操作フィードバックを監査し、Composerが無効でも会話領域に実行中statusがないこと、完了/失敗のProject共通statusが表示中の別Sessionへ紛れ得ることを発見。修正前に失敗する契約testを追加し、選択Sessionに結び付く `aria-busy` とライブstatus、送信元Sessionだけに出す完了/失敗status、英語localeを実装した。遅延Workflow可視smokeには別Sessionへの移動中のstatus非表示、実行元へ戻ったときの実行表示、完了後にAlternateへ誤通知しないことを追加。さらに実Windowのstatus/Composer/会話panel/viewport矩形を回収し、statusがviewport内・Composerより上へ収まることをgateする。関連Node test 4件、JavaScript構文、locale JSON、`git diff --check`成功。Electron最小runtimeもWindow生成前に2147483651で終了したため、このGUI操作と配置実測は未確認。

状態表示変更後、`ui-hierarchy-contract.test.js`が選択代入と案内更新間の最大240文字を前提にしてsuiteが1件失敗した。失敗は機能順序ではなく固定文字数の仮定だったため、実関数内で選択代入・busy状態・Session下書き復元が案内更新より前に並ぶことを直接検証する契約へ変更。`npm test`は900件中899成功・失敗0・skip 1。変更後の`npm run smoke:electron`は引き続きWindow生成前に2147483651で終了。`npm run smoke:electron-runtime`も同終了値でWindow到達不可、Node suiteは応答し、残留Electron/Nodeプロセスなし。実GUIとstatus矩形の取得はホスト起動障害で未確認。

遅延Workflow smokeの完了後検査も再監査した。開始Sessionを表示していない間に完了した結果は会話に保存済みだが、statusを後から表示しないという仕様に対し、smokeだけが送信元へ戻った後の完了statusを要求していた。先行testで矛盾を再現してから、移動先で無通知、送信元へ戻った後も空status、完了会話/回答の保存を検査する形へ修正。全Node suiteは901件中900成功・失敗0・skip 1。更新後GUI smokeはWindow生成前に2147483651で終了し、追加した可視確認と矩形計測は未実施。残留Electron/Nodeなし。

Ctrl+Nの画面遷移を確認し、設定画面から未送信下書きを持って新Session作成を開始すると、確認dialogを出す前に会話画面へ切り替わり、取消しても元の設定画面へ戻らない不整合を発見。修正前に失敗するRenderer契約testを追加し、下書き破棄を承認した後に会話画面へ移るよう順序変更。可視smokeへ設定画面からの取消、元画面・下書き・focus維持、手動の会話画面復帰を追加し、最終GUI受入れgate・レポートへ接続した。関連契約testとNode構文検査成功。仕様・操作台帳も更新。Electron可視smokeで実画面確認が必要だが、現環境はWindow生成前に2147483651で終了するため未確認。

変更後の全Node suiteは902件中901成功・失敗0・skip 1。最新`npm run smoke:electron`もWindow生成前に2147483651で終了。Nodeは応答し、smoke終了後にElectron/Nodeの残留プロセスはない。設定からの取消画面維持と追加GUI配置確認は未確認のまま残す。


2026-12-09追記：Web検索dialogのEscape・閉じる・挿入後に遅れて完了する検索／ページ読取結果が、新しい画面状態を上書きする競合を確認。要求世代とdialog表示を照合して古い描画・status更新・ボタン復帰を抑止し、Escapeと表示開始時に世代を進める契約testを追加。Node suiteは903件中902成功・失敗0・skip 1。実Electron smokeと配置矩形は別途未確認。


2026-12-09追記：Electron最小アプリとelectron.exe --versionの両方がWindow／バージョン出力前に2147483651で終了。stdoutは空行、stderr・Chromiumログなし。GPU、sandbox、JITを個別に無効にする診断でも変化なし。Nodeは応答し、診断smokeのcleanup成功、Electron/Nodeプロセス残留なし。AtaraxiaのGUI固有故障より前のElectron実行層で停止していることを確認したが、実行環境と配布バイナリのどちらかは特定できていない。可視GUI・実測配置は保留。


2026-12-09追記：dialog実配置auditが取消／確定buttonの横境界はdialog内で検査する一方、縦境界はviewport内だけで許容していた。viewport内でもdialog上端・下端の外に出たbutton矩形を拒否するtestを先行追加し、修正前に失敗することを確認。auditをdialog上下端との包含判定へ拡張し、専用test4件成功、全Node suite 904件中903成功・失敗0・skip 1。可視Electron runtimeは起動不能のため実矩形収集は保留。


2026-12-09追記：共有button CSSの最低高2.75rem（標準16px root時44 CSS px）に対し、dialog配置auditの合成button矩形が高さ36pxでも合格する穴を確認。実測高さ44px未満を拒否する境界testを先行追加し、修正前に失敗。auditへ高さ判定を追加し、dialog専用5件成功、全Node suite 905件中904成功・失敗0・skip 1。Fitts法則を無条件の一般則として適用したものではなく、既存の共有control寸法契約を配置gateで検査する変更。可視Electronでは未実測。


2026-12-09追記：主画面／設定画面のsummaryだけを監査していた44 CSS px操作高gateを、全可視buttonの実DOM矩形にも拡張した。各viewの件数・44px未満数・最小高だけを結果へ記録し、ラベルや操作内容は追加出力しない。計測は表示状態を切り替えた実Rendererで行い、GUI smoke checkと機密を含まない要約レポートへ接続。契約・レポート関連13件成功、Node全suite906件中905成功・失敗0・skip 1。Electron smokeはWindow生成前に2147483651で終了し、今回の実矩形値は未取得。


2026-12-09追記：Session切替後に完了するマイク文字起こしが共有Media結果欄・statusへ古いSessionの結果を書き込む競合、およびWorkspace処理のfinallyが切替先状態を上書きする競合を確認。Session選択世代で結果、status、button復帰、録音開始許可待ちを無効化し、新Session選択時にWorkspace操作buttonのdisabled状態を再計算する。失敗契約testを追加して修正前に再現し、可視GUI smokeにFake文字起こしgate・実マイクUI操作・Session切替・遅延応答・元Session復帰を追加。関連testと構文確認成功。


全Node suiteは909件中908成功・失敗0・skip 1。追加した実マイク経路のGUI smokeはElectronがWindow生成前に2147483651で終了したため未実行。テスト起動終了後にElectron/Node残留プロセスはなし。


2026-12-09追記：非モーダルのフォローアップ候補生成中にSessionを切り替えると、旧要求を取消さずIDを保持し、切替先に古い候補破棄statusを表示して新Sessionの候補操作まで処理中扱いになるraceを確認。Session遷移開始時にoperation IDを無効化し、取消IPCを完了してから最新の選択要求だけが切替を続ける。進行中statusを消し、旧dialog／候補状態を破棄する。反例契約testを追加、可視smokeではFake候補生成を停止し実操作で切替・遅延完了・元Session復帰後の再試行を検査する。


全Node suiteは911件中910成功・失敗0・skip 1。可視Electron smokeはWindow生成前に2147483651で終了し、遅延候補生成の実GUI遷移は未実行。Electron/Nodeプロセス残留なし。

## 2026-12-09 削除確認dialogの失敗通知

ダイアログ操作の棚卸しで、個人パラメータプリセット削除は失敗statusをdialogの背後に書き、OpenAPI資格情報削除も同じ状態に加えて取消不能な処理中にEscapeで閉じられる問題を確認した。失敗契約testを先に追加し、修正前にdialog内statusとEscape抑止の不足で失敗することを確認。両dialogへ読み上げ可能なstatus領域を追加し、削除処理中表示、失敗通知、取消／Escape抑止を実装した。成功時は既存の結果遷移を保つ。可視GUI smokeはElectron Window起動障害のため未確認であり、DOM矩形・フォーカス遷移の実測は残る。

2026-12-09追記：接続profile削除でも、処理中に取消buttonを無効化し、dialogのcancelイベント（Escapeを含む）を抑止する。実操作smokeでは削除buttonを押した直後のdialog open、cancel無効状態、cancelイベントのpreventDefaultを確認するgateを追加。Electron実Windowが起動できない場合は未確認として扱う。

2026-12-09追記：削除dialog横断棚卸しでMCP OAuth解除に残っていた失敗通知の背面化とEscapeによる処理中dismissを修正。共有statusをdialog内に追加し、失敗を読み上げ対象にし、処理中cancelイベントを抑止する。Renderer smokeは既存OAuth解除操作の直後にcancelイベントの既定動作阻止・cancel無効化を実測し、ARIA説明参照も照合する。関連契約test 4件成功。実矩形・実OAuth遷移はElectron起動不能のため未確認。

2026-12-09追記：モデルprofile／個人Parameter preset削除dialogの個別CSSを廃し、`.confirmation-dialog`の共通寸法・backdrop規則と対象説明を使うよう統一。可視smokeで両dialogのviewport内矩形、共有幅上限、cancel/confirmのdialog内包含および最低高を測り、結果geometryを機密なしレポートへ追加。レポート契約test 17件成功。実Electronの矩形値はruntime起動障害で未取得。

2026-12-09追記：接続profile削除も処理開始後のstatusをdialog内に表示し、失敗時はdialogを閉じず読み上げ可能な失敗通知と取消操作を保つ。smokeのEscape抑止判定はcancel無効に加え、進行中statusの表示も確かめる。

2026-12-09追記：共有 `.confirmation-dialog` の共通寸法規則に `padding: 1.25rem` を明示し、Chromiumのdialog既定余白への依存を除いた。回帰testは共有CSSブロック内にpadding宣言があることを検証し、実矩形は引き続き可視smokeで測定する。

2026-12-09追記：最近Session一覧を並行更新すると、開始順と応答順が異なる場合に古い一覧が後からDOMを上書きし、古い失敗で最新一覧を消すraceを確認。実Renderer関数をFake DOMで実行する遅延応答testを追加し、修正前に両経路を再現。要求世代を追加し、最新応答だけが一覧、空状態、エラーstatusを更新する。実Electronの可視一覧再実行はWindow起動障害により未確認。

2026-12-09追記：Project内Session一覧にも同じ非同期更新競合を確認。実Renderer関数をFake DOMで動かす遅延応答testを追加し、修正前に古い成功結果による行の巻き戻りと古い失敗の呼出元への伝播を再現。リスト要素ごとの要求世代を使い、最新要求のみDOMを更新し、古い失敗を無視する。実Electron画面の再確認はWindow起動障害により未確認。

2026-12-09追記：MCP設定のServer選択変更時にOAuth状態を再取得していなかった問題と、古いServerのBearer/OAuth状態取得失敗が切替先のstatus・接続状態を上書きする競合を修正。実Renderer関数を抽出した遅延応答testで修正前の状態上書きと変更handler欠落を再現し、Server切替時に両状態を再取得し、要求世代と選択Server IDで古い成功・失敗を無効化する。実画面操作はElectron Window起動障害により未確認。

2026-12-09追記：MCP tools/list要求中にServerを切り替えると、古い応答を応答時点の新Serverへ結び付けて表示する欠陥を修正。現表示のtool catalogもServer変更時に破棄し、tool選択肢・結果を消し、要求revisionを進めて遅延成功／失敗を無視する。応答元Server IDが引き続き選択中のときだけ一覧を反映する。実Renderer要求handlerを遅延応答させ、修正前は誤ったServer IDを持つ一覧を表示することを再現。GUIの実画面遷移はElectron起動障害により未確認。

2026-12-09追記：Resources／Promptsの一覧取得中にServerを切り替えた後、旧要求応答が現在のdialogへ表示される問題を修正。要求元Server IDと選択先を応答時に照合し、Server変更時は取得operationを取消、一覧を破棄する。operation IDを所有する要求だけがfinallyで操作状態を復帰し、dialog再表示後の操作状態を旧要求が変更しない。実Renderer handlerの遅延testで両一覧の誤表示を修正前に再現。可視Electron画面遷移はWindow起動障害により未確認。

2026-12-09追記：Project／Session選択後のsidebar再取得が失敗すると、選択遷移全体が中断され会話履歴が表示されない問題を修正。実Rendererの選択関数をFake DOM／Portで実行し、修正前に拒否を確認する回帰testを追加。sidebar一覧の失敗は別statusにして会話読込を継続し、選択revisionが古ければ失敗通知も破棄する。選択経路の実GUI再確認はElectron起動障害により未確認。

2026-12-09追記：Session行の状態色を監査し、選択状態の高詳細度selectorが共通active色を抑止して押下feedbackを失わせる問題を修正。選択されたSession buttonのactive状態をテーマ`accent-pressed`／`accent-text`へ結び、disabled共有selectorを優先させる。CSS契約testは修正前に失敗し、修正後に成功。実描画の再確認はElectron起動障害により未確認。

2026-12-09追記：Session保存に成功した後のsidebar一覧再取得が失敗すると、成功済み作成を失敗と表示し、作成済みSessionを選ばない不具合を修正。実Rendererの作成handlerに失敗する一覧Portを与え、修正前に`false`と作成失敗statusになることを再現。選択handlerへ一覧更新を一本化し、作成後の選択警告は作成成功と併記する。作成failureと選択failureを別locale表示へ分離。実Electron遷移はWindow起動障害により未確認。

## 2026-12-09 回帰確認と実行環境

- 全Node suiteで、OpenAPI削除dialogのARIA説明参照を属性文字列の完全一致で比較し、動的status IDの併存を誤って拒否するtestを検出した。実DOM smokeと同じくID token単位で説明文参照を確認する条件へ修正。
- Session切替中にWorkflowが完了した後の復帰検査が、選択Session読み込み時に一時statusを消す画面状態と矛盾して完了statusを要求していた。画面遷移の実装契約に合わせて復帰後はstatusが空であることを待ち、遡及通知をしない条件へ揃えた。
- 変更後のNode suiteは943件中942成功・失敗0・skip 1。PowerShell suiteは392成功・失敗0。WPF非表示STA操作も同suiteで成功。対象JavaScript構文検査と`git diff --check`は成功。
- Node.js 22.15.0/npm 10.9.2は応答し、テストsuiteは完走した。Electron GUI smokeと最小runtime smokeはそれぞれ3.5秒以内にWindow生成前終了コード`2147483651`となり、Renderer操作・実DOM矩形・画面遷移の更新後測定は未取得。専用runnerは生成証跡を所有範囲確認後にpruneし、`Get-Process`でElectron/Node残留なしを確認した。

2026-12-09追記：pwsh -File .\tests\run_tests.ps1 -GuiIntegrationで検出したWPF theme統合test失敗を修正。ライト／ダークで同じborder色を不正に差分比較し、SolidColorBrush.Color.ToString()のARGB表記をpaletteのRGB表記と直接比べていた。各themeの実際の入力background／foreground／border、共有resourceの色、DynamicResource参照同一性を検証するよう変更。修正後GUI統合suiteは397成功・失敗0。	ests/run_gui_integration_tests.ps1のUTF-8 BOMを確認。

## 2026-12-09 Electron実行確認と遅延候補キャンセル

- 通常sandboxではElectronのWindow生成前に終了コード2147483651となるが、承認済みのGUI smoke実行ではElectron runtimeが起動し、ユーザー操作を通したGUI統合確認が可能と確認した。今回のElectron GUI smokeは修正後に終了コード0。
- smokeの実状態から、明示キャンセル直後にフォローアップ候補生成が継続し、遅れて返った候補が閉じたdialogを再度開いてフォーカスを奪う競合を特定した。修正前の実行ではexpanded composer、prompt autocomplete、workflow後のcomposer focusがすべて失敗した。明示キャンセルをSession遷移と同じoperation無効化・取消経路へ接続し、取消後の遅延結果でdialogが再表示されない条件を追加した。
- smokeのSession分岐確認を先頭buttonではなく本文が「Synthetic GUI conversation request」の実際の行へ結び付けた。既存履歴のため対象request indexは2であり、分岐履歴の長さ3・fork index 2・Session parameter preset継承を実保存値で確認するようにした。
- Session一覧にWorkflow実行中状態を表示し、選択を切り替えても元Session行の`aria-busy`と補助説明が継続する。expanded composer／autocompleteのdialog close後はフォーカス移動を完了後に行い、ユーザーが別要素へ移動した場合は遅延処理でフォーカスを奪わない。
- GUI実測：Window viewportは1266×788 CSS px。設定内検索入力5箇所はそれぞれ高さ44 pxで、スクロールによる到達性を全件確認した。ライト／ダークのMain／Settings表示で文字コントラスト監査の失敗は0件。主要dialog、Session切替中のWorkflow進行表示、メディア、Web research、Project削除を含む全Electron GUI smokeが成功した。
- Node suiteは954成功・失敗0・skip 1。PowerShell suiteは392成功・失敗0（非表示STA WPF操作を含む）。Electron smokeとテストは終了し、残留Electron／Nodeプロセスなし。
- 残る作業：全画面・全操作コントロールの台帳に対して、まだ実行されていない境界経路と複数viewport／高DPI・狭幅の配置規則を棚卸しする。今回の受入結果は現行smokeの範囲であり、GUI全操作の網羅完了とは扱わない。

2026-12-09追記：実測配置監査を通常／最小Windowに加えて主画面・設定画面の200% zoomでも必須化した。viewport 443×269 CSS pxでは、設定画面の生成パラメータ欄がモデル設定カード右端を約33 px越えていた。モデル設定formのGrid列を`minmax(0, 1fr)`にし、長い操作ラベルを持つモデル選択fieldsetの最小幅を解除して修正。修正後のWindows Electron GUI smokeは終了コード0、299項目のGUI操作検査を完了し、200%主画面／設定画面を含む全layout auditがvalid。GUI smoke起動前にsandbox ACL付与adapterの`spawnSync`未importも実行時に検出し、契約testとimportを追加。summaryが別request行を検索してsnapshot判定だけをfalse表示していたため、対象本文を特定したrequest候補とmanifest/revisionを再利用するよう修正。修正後smokeは299項目中失敗0。Node suiteは963件中962成功・失敗0・skip 1。



2026-12-09追記：Web検索中にdialogをEscapeまたは閉じるbuttonで閉じると、古い要求のfinallyは世代不一致で検索buttonを復帰しない。再表示後に検索buttonがdisabledのままになる欠陥を、実Renderer handlerをVMで遅延応答実行するtestで再現した。取消時に要求revisionを進め、検索buttonと結果操作状態を即時復帰する共通経路を追加。Escape／button closeで閉じた後の再表示・再試行、古い検索結果/status破棄、ページ読込中断後の古い本文破棄を確認。可視Electron smokeにも実Web検索画面での遅延応答・閉鎖・再表示・再試行を追加し、受入gateへ接続。修正後smokeは299項目成功、配置audit valid。全Node suiteは966件中965成功・失敗0・skip 1。skipはdiagnostic-bundleのsymlink生成がEPERMになる環境制約である。

2026-12-09追記：操作標的の実矩形監査をボタンとDisclosureに加えてcheckbox/radioのlabel全体へ拡張。実Electronで設定画面の「動きを減らす」「自動追従」「思考モード」「Web検索を有効にする」が文字高のまま21.3〜42.7 CSS pxとなり、44 CSS pxの操作高に届かない問題を再現した。設定画面内のcheckbox labelへ共通44px最小高とpointerカーソルを適用。修正後のWindows Electron smokeは300項目成功。Main 1件・Settings 10件の操作標的が全件44px以上で、Settingsの最小幅は64.6px。可視コントロール名、ライト／ダーク文字コントラスト、レイアウト監査も成功。通常sandboxではElectron起動が終了コード2147483651で拒否されたが、承認済み実行条件でスモークを完走した。全Node suiteは967件中966成功・失敗0・skip 1（symlink生成がEPERM）。プロセス残留なし。

2026-12-09追記：44px操作標的監査の対象漏れを調べ、button・summary・checkbox/radio labelに加え、通常入力・select・textareaの実矩形をMain／Settings各画面で測定するよう拡張。幅または高さ44px未満をGUI smoke gateで失敗させ、レポートには件数・最小寸法と不足時のID・寸法のみを出す。実ElectronでMain 22件、Settings 57件のフォーム操作要素を測定し、全件合格（両画面最小高44px、最小幅はMain 109.3px・Settings 83px）。GUI smokeは301検査成功。回帰・レポートtest 17件、全Node suite 968件中967成功・失敗0・skip 1。Windows通常実行権限では起動不可だが、承認済み実行で完走し残留プロセスなし。

2026-12-09追記：同じ301検査のGUI受入れをWindows実配布パッケージでも実行。配布`Ataraxia.exe`起動、フォーム操作・アクセシビリティ・レイアウト・テーマ監査が成功し、Main 22件・Settings 57件のフォーム標的寸法は開発版と同値で全件44px以上。配布smoke終了コード0、アーカイブ1058項目・third-party notices同梱・利用者モデルと開発ツール除外も通過。smoke用の一時パッケージはrunnerが所有証跡を確認して削除。後続のprocess照合時には該当Node PIDは既に終了していた。

2026-12-09追記：実Electronのnative Tab操作を追加検証した際、Tabごとに`executeJavaScript`で状態を問い合わせる検査手順では、Shift+Tabで戻ったsummaryの`:focus-visible`が消えてGUI smoke gateが失敗した。入力状態を途中で照会しないよう、Tab→Tab→Shift+Tabを連続送信し、`focusin`時点でフォーカス可視状態とviewport相対矩形を同期記録する方式へ変更。修正前は`nativeKeyboardFocusWorks`のみ失敗、修正後は3遷移すべてfocus-visibleとviewport到達性が有効でGUI smoke 301件成功。Node suiteは971件中970成功・失敗0・skip 1。skipはdiagnostic-bundleのsymlink生成がEPERMになる実行環境制約。smokeとsuite終了後に残留Electron／Nodeプロセスなし。

2026-12-09追記：配置監査の幅サンプルが代表値のみで、workspaceの880pxとComposerの480px CSS切替境界を跨いでいないことを確認。境界ぴったりの実CSS viewport 879/880/480/481pxへElectron zoomを数値校正し、計算済みGrid列、全主要領域矩形、文書横overflow、実測viewportをsmoke summaryへ保存する。実測は879pxでworkspace stacked・単列、880pxでsplit・2列、480pxでComposer単列、481pxで2列。各幅で文書横overflow 0、配置audit成功。GUI smokeは301項目成功。境界サンプル欠落・誤列数を失敗させるNode testとsummary出力testを追加。全Node suiteは後続実行で更新する。

2026-12-09追記：境界サンプルのsummary出力を含む全Node suiteは973件中972成功・失敗0・skip 1。配布smokeは既定取得先がネットワーク制限で使えなかったが、既存のElectron 45.6.1 zipキャッシュを読み取り指定してWindows x64パッケージを作成。実配布exeから同じElectron GUI smoke 301件、アクセシビリティ・コントロール寸法・テーマ・responsive境界配置検査が通過し、診断bundleとworkflow診断、third-party notices、モデル/開発ツール除外も成功。アーカイブは1,058項目。所有marker付き一時bundleはsmoke runnerが削除し、Electron/Node残留プロセスなし。

2026-12-09追記：responsive境界の実測をGrid列だけでなく表示中操作標的へ拡張。879/880/480/481 CSS pxでbutton 40件・summary 12件・checkbox/radio label 1件・form control 22件を走査し、各groupの最小実幅・高さと不足件数を集計。全4幅で不足0。丸め誤差の最小高43.994〜43.997pxは44px判定の0.5px許容内。layout auditは欠落計測または44px未満を拒否し、報告はlabel/利用者データを出さない。既存の境界受入れは開発版・Windows配布版双方301操作検査で通過。

2026-12-09追記：操作標的集計を含む最新Windows配布smokeも成功。実配布`Ataraxia.exe`から301検査、responsive境界の列数・横overflow・標的寸法、キーボードフォーカス、アクセシビリティ名、ライト/ダークcontrast、診断bundleおよびworkflow診断を再確認。アーカイブ1,058項目、third-party notices同梱、ユーザーモデル/開発ツール除外。GUID/所有marker付き一時packageとGUI evidenceは各専用runnerが削除し、子プロセス終了後の残留Electron/Nodeなし。

2026-12-09追記：不可逆なProject削除確認dialogの200% zoom操作を追加監査。最小900×600 Windowを200%にして実CSS viewport 443×269pxで開き、dialog実矩形はx20.2〜415.2/y24.2〜244.8px、scroll client/content 219/269px、scrollTop31px。取消button 103.2×44px・確定button 180×44pxが同一表示位置でdialog内に収まり、重なりなし。取消へ初期focus、native Escapeで削除を実行せず閉じる、元の削除triggerへfocus復帰し、その後同じ対象を明示確定して削除まで完了することを実Electron smokeで確認。layout summaryへ倍率・実矩形・内部scroll・Escape・focus証拠を保存し、欠落/範囲外/重なり/44px未満をauditで拒否する。全Node suiteは976件中975成功・失敗0・skip 1。1件の失敗はdialog auditへ追加した必須200% fixtureが旧layout-audit test dataに反映されていなかったもので、fixtureを追従後に通過。開発版とWindows配布版smoke各301検査成功、配布版archive 1,058項目。smoke所有一時bundleをrunnerが削除。

2026-12-09追記：拡大Composer dialogだけは共通`dialog:not(#expanded-composer-dialog)`の`box-sizing:border-box`適用外で、`.review-dialog`にもbox-sizing指定がなかった。CSS寸法式では200%表示時の指定幅411pxへ左右padding 40pxとborder 2pxが加算され、viewport幅443pxを10pxずつ越える。先行testで欠落を失敗させた後、共有`.review-dialog`をborder-boxへ変更し、200%の実Electron smokeからdialog・close操作の矩形、scroll寸法、close後focus、下書き復元を採取する。実測はviewport 443×269px、dialog x12.2〜423.2/y24.2〜244.8、411×220.6px、scroll client/content 219/230px、close領域361.3×44pxでviewport/dialog内へ到達可能。close操作後に起点focusと元下書きの復帰も確認。初回追加smokeでは配列宣言前参照の`ReferenceError`が発生したため、実行traceに沿って宣言を計測前へ移し、同じ可視経路で修正を確認した。最終GUI smokeは301検査成功、全Node suiteは977件中976成功・失敗0・skip 1、`node --check`と`git diff --check`成功。通常隔離環境のElectron起動は2147483651で拒否されるため、可視測定は承認済みWindows Electron実行条件で行った。skipはsymlink fixture作成のEPERM環境制約。

同差分を含むWindows x64配布smokeも成功。配布`Ataraxia.exe`起動、GUI smoke・diagnostics bundle・workflow diagnosisが全てtrue、archive 1,058項目、third-party notices同梱、ユーザーモデルと開発ツールの除外を確認した。専用runnerがGUID所有の一時packageとevidenceを削除し、smoke後に実行中の子processはない。

2026-12-09追記：dialogを開く操作台帳と実表示を突合したところ、MCP resource／prompt dialogが閉じた`details`内、Web検索dialogが非表示のSettings外に置かれ、DOM操作できても可視実矩形を得られない構造だった。body直下に共有`#dialog-layer`を追加し、全static dialogを画面・Disclosureに依存しない配置へ移動。GUI smoke専用preload計測で表示中dialogのID・viewport・矩形・scroll寸法・操作要素の矩形を記録し、root layer所属、viewport内包含、操作要素寸法、最低10種のdialogを受入れ条件に追加した。実Electronは47回・25種のdialog表示を計測しvalid。MCP resource dialogは576×645 CSS pxで790px高viewport内、MCP prompt dialogは1051.5×647.8pxで内部scroll 784/642px、200% Composer dialogは411×220.6pxで443×269px viewport内。開発版smokeは301検査成功、配布版Windows x64 smokeも終了コード0。全Node suiteは982件中981成功・失敗0・skip 1。suiteでpreload test用VMに`process.argv`がなく発生した実失敗を、Electronの空argvを渡すtest環境修正で解消した。通常suiteは再実行済み。skipはsymlink fixture作成が`EPERM`となる環境制約。終了時にsmokeは完了し、Electron／Node残留プロセスと一時packageは見つからなかった。

2026-12-09追記：HTMLには30種類のdialogがあり、操作smokeも30種を開いていたが、showModal後のrequestAnimationFrame計測より前に閉じる6種（下書き破棄、JSON修復、絵文字picker、OAuth切断、モデルプリセット削除、OpenAPI資格情報削除）が測定から落ちていた。showModal直後に強制layoutを含む実矩形を同期取得し、次frameでも開いているdialogは安定標本を追加する。HTMLの全dialog IDを期待集合としてsmokeに渡し、いずれかの未観測をfailさせる。修正前に観測タイミングと期待ID gateの契約testを失敗させ、修正後の関連55 testは成功。実Windows Electronは期待30・観測30、開表示111標本、layout gate validで終了コード0。Windows x64配布版も301検査成功・終了コード0。全Node suiteは984件中983成功・失敗0・skip 1。NodeとElectronはsmoke終了後に残留なし。

2026-12-09追記：dialog配置監査がviewport包含とscroll寸法だけでは、ダイアログ内button／inputがスクロール範囲に存在するか証明できない点を強化。実DOMで操作要素の矩形と全overflow-y scroll祖先矩形・clientHeight・scrollHeight・scrollTopを回収し、`contentTop = controlTop - scrollportTop + scrollTop`、最大scroll量、標的高から到達可能scroll区間が空でないことを計算する。横方向のdialog境界越え、縦方向にscroll祖先を持たないdialog外操作も不合格にする。異常配置を模した到達不能／scroll経路なしtestを修正前に失敗させ、関連test 56件成功。実Windows ElectronではHTML dialog 30/30種・111標本を監査し、到達不能・はみ出しなし。Node suiteは985件中984成功・失敗0・skip 1。配布版GUI smokeも終了コード0。通常表示の実矩形・scroll数学が証明する範囲であり、各dialogを200%表示した操作受入れや他OSのnative描画は別途未確認。

2026-12-09追記：200%拡大・最小Window相当のCSS viewport 443×269pxで、全30種類のdialogを個別に開き、矩形・内部scroll・操作標的の到達可能性を実測する受入れ検査を追加。初回の実測で、長いtextarea全体がscrollportより高い場合に監査式が誤って到達不能と判定する問題と、Model比較dialogの長い選択肢ラベルによりcheckbox幅が0へ縮む実UI不具合を発見。監査は操作標的の最低44px領域がscroll範囲内に存在するか判定する式へ修正し、Model比較選択肢は固定幅checkboxと折返し可能なGrid列へ変更した。修正後の実Electronは通常30/30、高倍率30/30を採取し、200%の標本64件、301検査成功。全Node suiteは990件中989成功・失敗0・1 skip。Windows配布版smokeは終了コード0、301検査成功。skipはsymlink fixture作成時の環境`EPERM`。Windows配布版でも同じrunnerが全dialog高倍率gateを実行し、後続の配布smokeで30/30個別採取を確認済み。macOS/Linux、実スクリーンリーダー、参加者評価は未確認。


2026-12-09追記：Windows配布版smokeがGUI結果を内部で検査しながら、最終summaryには配置値やdialog coverageを出さず、計測根拠をレビューしにくかった。GUI結果のJSONを子processから回収し、通常/最小Window・Settings・200%表示の配置14標本（viewport、Grid列、領域矩形、文書横overflow）と、通常および200%のdialog全標本を配布smoke結果へ含める。各dialog内の操作要素も矩形・型・disabled状態・全scroll祖先のclient/content/scrollTopを含め、ラベルや入力値は出さない。要約層testを先に失敗させ、geometry欠落、dialog coverage不足、操作矩形欠落を拒否する契約を追加。関連32件成功、全Node suiteは996件中995成功・失敗0・環境skip 1。実Windows配布版は301検査成功、通常30/30・200%30/30 dialog、viewport 443×269px、Model比較dialogの6操作矩形、14 layout標本、archive 1,058項目で終了コード0。配布runner終了後Electron/Node残留なし、所有marker付き一時packageなし。

2026-12-09追記：最大会話文字サイズ140%を設定画面の実操作で選び、Window 200%表示（443×269 CSS px）の主画面配置標本を追加。native Endキー操作後に設定値140%、computed font-size 22.4 CSS px、実レイアウトと水平overflowを記録し、終了時は元の設定へ戻す。配置auditと配布版summaryが最大文字サイズ標本を必須にする回帰テストを追加。期待値メッセージの不一致で関連testが1件失敗したため修正し、関連71件・全Node suite 997件（996成功、0失敗、1環境skip）が成功。開発版・Windows配布版Electron GUI smokeはともに終了コード0、各301 GUI検査成功、配布archive 1,058項目。smoke後にnpm／Node／Electronプロセスと一時配布ディレクトリの残留なし。

2026-12-09追記：200%拡大・最大会話文字サイズでの配置受入れに、792文字の連続URL本文プローブを追加した。実会話一覧へ一時`li > p`を加え、Rangeの行矩形数・本文幅・scrollWidthを計測してから必ずDOM要素を除去する。Windows Electronで22.4 CSS px、実本文幅238.75 CSS px、client/scroll幅239px、35行、文書横overflow 0を確認。GUI summaryと配布summaryの欠落・overflow・1行判定を拒否する回帰testを追加した。追加計測時に空会話を前提にした初回案は実smokeで失敗したため、空でも安全な一時要素方式へ修正。キャンセル操作がIPCの`AbortError`としてerrorログ化される問題も実測し、信号による中断のみ`{status:'cancelled'}`へ正規化した。更に配布smokeでSession分類・flags 3検査が失敗したため、選択完了を`aria-pressed`だけで判定せず、選択statusと分類controlの実在まで待機する。開発版smokeは301検査成功、キャンセルIPC error 0、最大文字配置audit valid。Windows配布版smokeは301検査成功、layout標本15件、最大文字size probe同値、archive 1,058項目で終了コード0。全Node suiteは1,002件中1,001成功・失敗0・1環境skip（symlink fixture作成が`EPERM`）。


2026-12-09追記：English localeでSession状態・優先度変更後の成功文言が翻訳されない経路を修正し、実RendererのEnglish smokeで両変更と表示statusを確認する。実Electron smokeは301検査成功、layout/dialog auditも有効。全Node suiteは1,004件中1,003成功・失敗0・skip 1。Windows配布smokeはGitHub名前解決（ENOTFOUND）によりElectron取得前に停止し、配布版は未確認。


2026-12-09追記：Sessionタグ保存の実行中拒否・入力検証失敗statusが英語localeを通らず、日本語になる不具合を修正。2文言を翻訳経路へ統一し、英語辞書へ追加した。English GUI smokeで17件タグの拒否、dialogと入力の維持、修正入力の保存成功statusを実操作で確認する。保存後のSession一覧再描画でsmokeが古いSession DOM参照を使い続け、Workflowのアクセシブル名を取得できず受入れに失敗したため、同じSession IDで現行DOMを取り直す。保存状態のGUI smokeは、保存中の繰返し一覧pollをやめ、完了status・select再有効化の後に一度だけ永続値を読む。smoke helperのスコープ漏れも修正した。関連38 test成功。実Electron GUI smokeは301検査成功、Englishの状態・優先度・タグ拒否・タグ保存が合格。通常/最小/200%配置、操作標的、Accessibility Tree、contrast、dialog auditも有効。全Node suiteは1,006件中1,005成功・失敗0・skip 1（診断bundle symlink fixtureの環境EPERM）。実配布版smokeは別途未確認。
2026-12-09追記：Rendererの動的状態・エラー表示を再走査し、JSON修復、prompt履歴、回答改訂、コピー／読み上げ、command approval、model選択・preset、接続profile、prompt/Msty/memory/profile取込、SillyTavern/Open WebUI、画像・音声処理の日本語固定status 39件と書式付き表示7件をlocale対応した。英語辞書の「確認中にカタログが変更されました」キーが実Rendererの「取込をやり直してください」と不一致だった既存検査の失敗も修正し、新しいRenderer status辞書テストで翻訳経路と書式引数を検証する。通常Node suiteは1,007件中1,006成功・失敗0・skip 1（診断fixture用symlink作成の環境EPERM）。Windows Electron smokeは301検査成功、Main/Settingsの操作標的、アクセシビリティ名、light/dark contrast、狭幅・200%表示、英語Session分類・タグ操作を確認。実測viewport 443×269pxでは主要領域の横overflow 0。GUI起動は完了しNode/Electron残留プロセスなし。未確認：今回の英語化対象それぞれを英語localeで個別操作する画面経路、Windows配布版での今回差分、macOS/Linux、実スクリーンリーダーと参加者評価。

2026-12-09追記：English locale smokeに設定画面の接続profile追加・編集を追加し、画面上の英語statusとprofile選択一覧への反映を同一操作経路で確認する。表示・保存の辞書契約、smoke結果とWindows配布smoke gateを回帰testで接続する。Windows Electron GUI smokeは301項目成功、英語localeのSession状態・優先度・タグ検証／保存に加えてprofile追加・保存statusも成功。通常Node suiteは1,008件中1,007成功・失敗0・skip 1（診断fixture symlink作成の環境EPERM）。配置・dialog・高倍率監査も有効。個々の全39表示経路のEnglish操作、配布版の今回差分、macOS/Linux、スクリーンリーダー・参加者評価は未確認。

2026-12-09追記：上記profile英語操作をWindows x64配布版で再実行。Electron 45.6.1 zip cacheを指定して作った`Ataraxia.exe`が起動し、GUI 301検査、Session状態／優先度／タグ編集、接続profile追加／編集の英語最終status、通常／高倍率配置とdialog auditが成功。ASARは1,058項目で、third-party notices同梱・開発ツール除外もpass。所有marker付き一時packageはrunnerが削除し、終了時にNode／Electronプロセスとsmoke一時directoryの残留なし。全39表示経路の個別英語操作、macOS/Linux、実スクリーンリーダー、参加者評価は未確認。

2026-12-09追記：English localeのprofile編集でloopback外hostを入力して保存すると、拒否理由を表示しながら入力欄の値を保つ。保存済みprofileのhostが変化しないことを読み戻し、loopback hostへ訂正して再保存できることを実操作gateへ追加。初回smokeでは辞書の実際の英訳と期待文字列が食い違う検査誤りを検出し、実辞書表示に合わせた後に開発版・Windows x64配布版双方の301項目GUI smokeが成功。双方でvalidation拒否・保存値不変がpass、配置・dialog・高倍率監査もvalid。全Node suiteは1,008件中1,007成功・失敗0・skip 1（symlink fixture作成の環境`EPERM`）。配布ASAR 1,058項目、third-party notices同梱、開発tools除外、smoke所有一時package削除、Node／Electron残留なし。

2026-12-09追記：English localeのprofile importを実画面で検証し、dialog open後に非同期previewが完了する前に保存していたsmoke race、固定合成IDの反復実行衝突、一覧再描画が成功statusを消すUI不具合、IPCで拒否codeがRendererへ伝わらない欠陥を検出・修正。実Electronで初回取込、重複拒否とdialog維持、重複候補を除いた後の空取込statusとcatalog不変を確認。200%配置検査も計測前にエクスポートメニューを開くよう修正。Windows Electron GUI smoke 301検査成功、通常／高倍率配置・dialog監査成功。Node suite 1,009件中1,008件成功、失敗0、環境skip 1（診断symlink fixture作成がEPERM）。他OS、スクリーンリーダー、参加者評価は未確認。

2026-12-09追記：English localeのSession行から固定／解除、未読／既読、アーカイブ／復元をそれぞれ実clickし、英語status・保存済みflag・active/archive一覧の移動を照合する。追加時の実Electron操作でWindows `session.json`への既存ファイルrenameが短時間`EPERM`となる失敗を2回観測したため、対象ファイルと元データを保ったまま、Windows JSON原子的置換の`EPERM`だけ最大3回・短い間隔で再試行する。失敗する回帰testを先に追加し、復旧後の実smokeは6遷移すべて合格。Rendererで再描画されたSession行を各操作前に取り直す待機も加え、古いボタン参照を操作しない。英語Session flag操作はreport化し、配布版smokeの必須gateへ加えた。

2026-12-09検証追記：英語Session flagの6遷移受入れを配布版へ接続し、Windows x64 `Ataraxia.exe`でSession pin/unpin、unread/read、archive/restoreのstatusと永続値がすべて一致。配布smoke終了コード0、GUI操作301件成功、通常・200%配置/dialog監査成功、ASAR 1,058項目。全Node suite 1,010件中1,009成功・失敗0・skip 1。テスト後にElectron／Nodeと配布一時directoryの残留なし。

2026-12-09追記：英語locale GUI経路へMCP resource／promptの一覧取得・読取・外部名保持・読み取り専用preview・cancel focus・focus復帰を追加し、prompt schemaの`pre`へ`aria-labelledby`で説明文を結んだ。実Electronではresourceとprompt両方の全9条件が成功。追加した非同期確認でEnglish smokeの待機期限が全遷移共有の12秒になり、後半の検索遷移が期限切れになる欠陥を特定。期限を条件ごとに開始し、待機失敗では未達predicateを記録する。Session flagsの連続操作は状態値・statusだけで次へ進まず、英語操作ラベル一致と前操作完了を待つ。media smokeは`aria-pressed`だけでなく現在の選択Session titleが表示されるまで待機する。

診断で`package-electron.js`が所有marker生成に使う`writeFile`をimportしていない欠陥も特定し、失敗する契約testを追加して修正した。修正後Windows x64配布smokeは終了コード0。開発版GUI smokeは301検査成功、layout/dialog audit有効。全Node suiteは1,014件中1,013成功、失敗0、skip 1（symlink fixture作成が環境`EPERM`）。最新確認後もElectron配布版の通常権限起動は`2147483651`で即時終了する場合があるが、承認済みGUI統合実行では完走し、Electron runtimeが応答することを確認した。computer-use／Windows UI自動操作は使用していない。

残作業：GUI操作台帳の全操作を現行画面構造・画面遷移・入力支援・キーボード・アクセシビリティ状態へ照合する。2026-12-09の構造棚卸しではindex.htmlのID付き操作要素209件（button 127、select 22、input 32、textarea 23、summary 5）を抽出した。199件はRendererのID selector参照、5件は所有formのsubmit listener、5件はnative details summaryとして分類した。この分類を保つ静的棚卸しテストを`tests-node/electron/html-operation-routing-inventory.test.js`へ追加した。ただしID参照やlistenerの存在は実操作・最終状態の証拠ではないため、209件の操作契約と実smoke結果を対応付ける照合作業は継続する。今回の英語locale操作範囲はMCP resource／promptとSession flagsを追加したが、他の英語化した全表示経路を個別に操作したものではない。macOS/Linuxの実画面、実スクリーンリーダー、利用者参加評価も未確認。

2026-12-09追記：Renderer最近Session一覧の分類順・状態名・ARIA名・クリック先を実Renderer契約testで確認し、Domain testで担保する順位と未固定既読5件上限、実Electron smokeの一覧展開・選択・配置確認との対応を記録した。全Node suiteは1,015件中1,014成功・0失敗・1 skip（診断bundle testのsymlink fixture作成が環境EPERM）。通常sandbox内のGUI smokeはElectron Window生成前に2147483651で終了したが、承認付きWindows GUI実行ではElectron 45.6.1／Node 24.23.0／Chromium 156.0.8078.129が起動し、301検査成功。実Accessibility Treeは主画面／設定画面とも無名操作要素0、操作ボタン・disclosureは44 CSS px未満0、配置・dialog auditは有効。smoke runnerは所有証跡を削除した。macOS/Linux、実スクリーンリーダー、参加者評価、全GUI経路の実利用者評価は残る。

2026-12-09追記：個人メモリ検索の種類・分類path・複合条件をGUI smokeの未操作要素照合で発見し、実画面経路へ追加。user候補のみ、path一致contextのみ、検索語＋種類＋pathの一致、および不一致0件時の候補消去・挿入button無効を検査する。初回smokeでpersonalMemoryPathFilterApplied=falseを再現。原因は0件で空になった`required候補selectがフォーム送信制約を無効化し、条件変更後の再検索を阻止することだった。結果selectの`requiredを外し、挿入可能状態は既存Rendererが結果statusに応じて制御する。失敗するHTML/GUI smoke契約を先行追加し、修正後test成功。Windows Electron smokeは305検査・失敗0、全Node suiteは1,016件中1,015成功・失敗0・環境skip 1（symlink fixture作成のEPERM）。通常/最小/高倍率配置・dialog audit、Accessibility Tree無名要素、44 CSS px未満標的の各gateも成功。smoke所有証跡はrunnerが削除。
2026-12-09追記：操作要素照合でKoboldCpp候補selectの自動・明示選択（CUDA／CUDAなし／旧世代PC向け）がGUI smoke未操作と分かった。実UIで自動判定→各明示値→自動判定復帰を選び、候補statusと全候補合格をGateへ伝える。smokeの合成GPU／release／process portを使い、実ファイル取得や実KoboldCpp起動はしない。初回実行で埋め込みJavaScriptの括弧不足を検出したため、そのコード断片自体を`new Function`で構文解析する契約testも加えた。修正後Windows GUI smokeは311検査成功、通常／最小／高倍率配置、dialog、Accessibility Tree、44 CSS px標的監査も合格。全Node suiteは1,017件中1,016成功・失敗0・skip 1（診断bundle用symlink fixture作成が環境`EPERM`）。

2026-12-09追記：KoboldCpp GUI smokeへビルド選択ごとの実インストールstatus／公式資産名の照合を追加したところ、成功文の資産名を半角括弧で探していたため、画面が表示する全角括弧文言と不一致になり各5秒の待機後に失敗していた。さらにモデル設定の初期読込期限を後段保存でも再利用していたため期限切れ後のプリセット読戻しが欠落する。失敗する契約testを先に追加し、画面文言に合う全角括弧照合と読込・保存それぞれの期限分離を修正。GUI smokeは315検査成功し、CUDA／CUDAなし／旧世代PC向けの各選択で`koboldcpp.exe`／`koboldcpp-nocuda.exe`／`koboldcpp-oldpc.exe`を合成表示から確認した。配置・dialog・Keyboard focus・Accessibility Tree・44 CSS px標的・contrast gateも成功。Node suiteは1,018件中1,017成功、失敗0、環境skip 1（symlink fixtureのEPERM）。終了後にsmokeのNode／Electron子プロセスなし。Codex/ComfyUIの常駐Nodeは実行パスとコマンドラインから本作業起動ではないと確認し、終了対象にしなかった。

2026-12-09追記：静的操作要素とRenderer接続の棚卸しtestを追加。index.html上の209要素をRendererのID参照202件、所有formのsubmit listener 1件、native details summary 5件へ分類し、未接続の要素が混入したら検出する。これは接続分類の静的検査であり実操作証拠ではないと明記。追加後の全Node suiteは1,019件中1,018成功・失敗0・skip 1、KoboldCpp期限／資産照合testと棚卸しtestも成功。直近のWindows Electron GUI smokeは315検査成功。skipは診断bundle testで、実行環境がsymlink fixture作成を`EPERM`で拒否したもの。

2026-12-09追記：操作棚卸しで見つけた個人メモリ管理dialogの取消button未操作をsmokeへ追加。前後のカタログfingerprint／内容不変、取消status、dialog閉鎖、trigger focus復帰を確認する。実Electronでは追加後にfocusだけがfalseとなり、取消handler共通終了処理が無効化中の起点buttonへfocusを戻していた。smokeで古いProject row参照を使っていた問題も現行DOMからbuttonを取り直す形へ直し、製品側は再有効化してからfocusを復帰する。失敗するsmoke契約を先に追加した後、修正後のWindows Electron smokeは317検査成功・失敗0。空カタログへの取消fixture追加と、取消後に通常の保存経路が続くことも確認した。

2026-12-09追記：操作棚卸しで未操作だった接続profileのCompletion path、Tokenizer path、Embedding Model ID、Embedding pathを実GUI smokeへ追加。合成profileへ非既定値を入力し、作成後にApplication経由で再読込した4値と画面表示値が一致することをCRUD gateへ接続した。profile editorはフォーム全体を単一Grid領域に置き、各label/inputをDOM順に一列配置、入力欄は親幅100%とするCSSを確認。実Electronでの追加・保存・再読込を確認し、通常・最小・高倍率の配置監査も通過。Windows GUI smokeは318検査成功、失敗0。最初の実行ではcaption結果待ちだけが失敗し、次の同条件実行は成功したため、caption経路には間欠的失敗の調査を残す。全Node suiteは1,021件中1,020成功、失敗0、skip 1（symlink fixture作成が環境EPERM）。このskipと間欠的caption失敗は合格扱いしない。

2026-12-09追記：profile endpoint4欄の値round-tripと実矩形を追加監査。Windows Electron smokeでフォームx=425～1213.7（幅788.7）、viewport 1266×788 CSS px、4 inputは同じ左右端に揃い各高さ44px、各labelは対応inputの直上、次rowとの縦間隔は正で重なり0。4欄は設定の縦スクロール領域で到達できる。測定値をGUI smoke summaryに保持し、319検査成功で終了した。caption操作の間欠失敗を調査し、対象Session名・aria-pressed・Composer／media有効状態を25ms間隔で4回連続確認してから実行する安定待ちを追加。修正後smokeでcaption・明示挿入・送信なしを含む全検査が成功。最終Node suiteは1,022件中1,021成功、失敗0、skip 1（診断bundle testのsymlink fixtureが環境EPERMで作成不可）。

2026-12-09追記：操作要素照合で未操作だったemoji pickerの「閉じる」を実button clickし、dialog閉鎖、Composer draft・caret・focus・会話履歴の維持、送信なしを確認後、再openして絵文字選択経路も確認する。workspace mediaの画像caption指示と音声言語も実GUIで非既定値にし、caption ApplicationのCompletion requestと文字起こしadapterへの配送値を記録する。captionの実結果・明示挿入・非送信、文字起こしの実結果・明示挿入・非送信を各操作gateへ接続した。Windows Electron GUI smokeは終了コード0で完走し、profile endpointの実測配置もvalid。Node suite最終値は本追記後の全suite再実行で記録する。

2026-12-09追記：OpenAPI設定を2 serverにし、実GUIのselectを変更してoperation option/schema、応答本文、実行button、結果挿入buttonが即時消去・無効化されることを確認。保存credentialは選択中serverに紐付き、alternate serverでは未登録、元server復帰で保存済みとなるstatusを待つ。元serverでoperationを再取得して後続の要求確認・実行・結果挿入へ戻る。server切替用のGUI smoke gate追加後、Windows Electron GUI smokeは終了コード0。全Node suiteは1,025件中1,024成功・失敗0・skip 1（symlink fixtureの環境EPERM）。GUI操作台帳の残操作照合は継続する。

2026-12-09追記：MCPツール実行後にserverを切替えると、前serverの未検証応答とstatusが残り、表示上の選択serverと結果の由来が一致しなくなる問題を確認。切替handlerで応答・statusを消去し、実GUI smokeで実行結果表示→server選択変更→旧結果/status/一覧の消去→切替先tools/list再取得を検証するgateを追加。失敗するGUI受入れ契約を先行させ、実Electron smokeは326検査・失敗0、終了コード0。全Node suiteは1,026件中1,025成功・失敗0・skip 1（diagnostic bundle用symlink fixtureの作成が環境`EPERM`）。

2026-12-09追記：MCPツールの2回目の要求が通信例外で失敗した際、1回目の未検証応答が画面に残る不具合を合成adapterの連続成功→失敗操作で再現。検出漏れはsmokeが成功応答とserver切替だけを実行し、同じserverでの失敗再試行を通していなかったこと。確認dialogで実行を確定した時点で旧結果欄を消し、実Electron smokeで失敗statusと空の結果欄を確認する受入れgateを追加。smokeは327検査・失敗0、終了コード0。全Node suiteは1,027件中1,026成功・失敗0・skip 1（diagnostic bundleのsymlink fixture作成が環境`EPERM`）。

2026-12-09追記：Quick Request変数入力dialogは入力完了が目的だが、静的`autofocus`がキャンセルbuttonへ置かれ、変数入力前に不要なフォーカス移動が必要だった。dialog表示後に最初の動的変数欄へfocusし、cancel buttonのautofocusを外す。実Electron smokeで初期focus、取消後のComposer focus・draft不変、再open後の変数入力・下書き挿入・未送信を確認するgateを追加。smokeは331検査・失敗0、終了コード0。全Node suiteは1,028件中1,027成功・失敗0・skip 1（diagnostic bundleのsymlink fixture作成が環境`EPERM`）。

2026-12-09追記：HTML操作要素209件とGUI smokeのID指定を照合した際、Quick Request「下書きへ挿入する」は実際のbutton clickと最終状態gateがあったが、汎用form selectorを使っていたため台帳からID単位で追えなかった。`#quick-request-variables-apply`を実コントロールとして取得・clickするsmokeへ変更し、ID単位の操作契約testを追加。実Electron smokeは331検査成功・失敗0、全Node suiteは1,028件中1,027成功・失敗0・skip 1（diagnostic bundle symlink fixtureの環境`EPERM`）。

2026-12-09追記：Quick Request変数dialogで必須`topic`を空のまま「下書きへ挿入する」を押す操作を追加。native required検証がdialogを開いたままにし、入力欄へfocusを置き、Composer本文・会話履歴を変えないことを確認後、有効入力で挿入できることを検査する。smoke gateは失敗0で実Electron 332検査成功。全Node suiteは1,028件中1,027成功・失敗0・skip 1（診断用symlink fixtureの環境`EPERM`）。

2026-12-09追記：Quick Requestの変数定義取得中にSessionが変わると、旧Sessionのtemplateで変数dialogを開ける競合を遅延Promise testで再現。Session selection revisionとIDを非同期完了後に照合し、変数dialog・変数不要の即時展開を旧選択へ適用しない。template展開自体が遅延しSessionが変わった場合も、新SessionのComposer本文・input event・focusを変更しない。旧Selectionに対する失敗statusも表示しない。修正後の競合test 3件と既存Quick Request focus／必須入力gateが成功。Windows Electron smokeは332検査成功・終了コード0、全Node suiteは1,031件中1,030成功・失敗0・skip 1（診断用symlink fixtureの環境`EPERM`）。

2026-12-09追記：dialog実測監査はviewport内包含、scroll到達性、操作標的寸法まで検査していたが、独立した操作要素同士の矩形重なりを検査していなかった。可視rectをscroll ancestorでclipし、各要素対の共通面積を算出して重なりを拒否する。checkbox/radioの親labelと子inputはDOM内の操作要素indexで包含関係を測り、二重計測の誤検知を避ける。最初の実Electron実行でIDを持たない動的radio inputを含む親labelを重なり誤検知し、配列indexへ関係表現を変更した。修正後は実Electron smoke 332検査成功・失敗0、Node suite 1,032件中1,031成功・失敗0・skip 1（symlink fixture作成の環境`EPERM`）。

2026-12-09追記：操作要素のDOM包含indexによって親checkbox/radio labelと内部inputを許容する配置testも追加。独立した要素の重複を拒否し、親label＋子inputの同領域を受け入れる双方を検証する。最新の全Node suiteは1,033件中1,032成功・失敗0・環境skip 1（diagnostic symlink fixture作成が`EPERM`）。
2026-12-09追記：既存の確認dialog限定testでは、他の静的dialogのアクセシブル名・説明参照の欠落を検出できなかった。`index.html`の30 dialog全件について、`aria-labelledby`が同一dialog内の見出しを指し、`aria-describedby`が同一dialog内の実在IDへ解決する契約testを追加。全Node suiteは1,034件中1,033成功・失敗0・skip 1（diagnostic symlink fixture作成の環境`EPERM`）。

2026-12-09追記：実表示中のdialogにも検査を広げ、静的dialog全件を順番に開いてChromium Accessibility Tree上のdialog role/nameと操作要素名を確認する。実測の狭幅レイアウト検査は通常幅でWeb検索結果のcheckboxラベルが21.33 CSS pxしかない問題を検出したため、検索結果をGrid化し、ラベルの最小高44 CSS px、折返し、checkbox列を定義。Electron GUI smokeは332検査成功・失敗0。全Node suiteは1,036件中1,035成功・失敗0・環境skip 1（symlink fixture作成のEPERM）。

2026-12-09追記：dialog AX監査の初版はdialog自身の名前だけを確認し、内側のbutton/input名を受入れgateへ結び付けていなかった。各dialogを開いた実Chromium treeについて、ちょうど1件の名前付きdialog roleと、無名interactive/focusable要素0件を要求するよう拡張。実Electron GUI smokeは332検査成功・失敗0、Node suiteは1,036件中1,035成功・失敗0・環境skip 1（symbolic link fixture作成のEPERM）。

2026-12-09追記：GUI台帳の残件だったSession検索ヘルプの狭幅配置を数式推定で済ませず、viewport 480 CSS pxでDOM矩形、sidebar包含、Range描画行数、scrollWidth/clientWidthを採取・判定する。最低2行の実折返しと横overflowなしを受入条件化し、未計測・領域外・1行化・overflowを検出するlayout-audit testを追加。実Electron GUI smokeは332検査成功・失敗0、全Node suiteは1,037件中1,036成功・失敗0・環境skip 1（symlink fixture作成のEPERM）。

2026-12-09追記：通常開発版だけでなく、今回の変更を含むWindows x64 Electron 45.6.1配布bundleを一時作成して`Ataraxia.exe` GUI smokeを実行。332操作検査成功・失敗0、レイアウト・dialog・アクセシビリティgate合格。archive 1,058 entry、第三者通知同梱、利用者モデルと開発用ツールの除外を確認し、GUID所有一時bundleをsmoke後に削除した。

2026-12-09追記：全静的dialogのChromium Accessibility Tree監査に、confirmation-dialogごとの初期フォーカス実測とElectron合成Escape入力後の閉鎖を追加。全確認dialogでCancelが初期focusとなり、Escapeで閉じることを実GUI smokeのgateへ接続。初回sandbox実行はElectron起動時に終了コード`2147483651`となったが、プロセス残留なしを確認後、同じsmokeを直接実行してElectron 45.6.1／Node 24.23.0／Chromium 156.0.8078.129で332検査成功・失敗0。Node suiteは1,037件中1,036成功・失敗0・skip 1。skipは診断bundleのsymlink除外testで、環境がsymlink fixture作成を`EPERM`で拒否したため。実Electronプロセスはsmoke終了後に残っていない。

2026-12-09追記：全dialog監査は受入れ条件に結び付いていたが、開発・配布smoke summaryに個別の実測が残らず、後からID単位で追跡できない不足を検出。ユーザー本文やアクセシブル名・DOM node IDを含めず、期待ID、観測ID、dialog role/name数、無名操作数、confirmationの初期Cancel focusとEscape閉鎖を出力する。配布summaryは期待ID集合との完全一致・一意性・全dialogの名前・無名操作0・confirmation全件合格を検査する。summary契約32件成功、全Node suiteは1,039件中1,038成功・失敗0・skip 1（診断用symlink fixture作成が`EPERM`）。この変更後のElectron GUI/runtime smokeは現在の制限実行ホストで両方終了コード`2147483651`、可視Window未到達。過去のWindows実GUI成功を今回差分の実行証拠として流用せず、今回のsummary実データ反映は未確認とする。失敗時のstdout/stderr/Chromium logは空で、実行後のElectron/Nodeプロセス残留なし。ホスト起動障害の切り分けは別途継続する。

2026-12-09追記：検索開始時には「検索中…」を通知するが、更新対象のProject／最近Session一覧にbusy状態がなく、支援技術から古い一覧が操作可能に見える不足を追加。入力直後と検索処理中に両ULへ`aria-busy=true`、最新revisionの成功・失敗終了時にfalseを設定する。可視GUI smokeは構文別の全検索で開始時busyと完了時idleを照合し、空query後もbusy解除まで待つ。English locale smokeと配布summaryにも検索中・無結果・解除・空query完了を要求し、表示statusだけで非同期終了を早合点しない。関連42件成功、全Node suiteは1,043件中1,042成功・失敗0・skip 1（symlink fixture作成が環境`EPERM`）。変更後GUI smokeは再試行したが、現ホストでWindow生成前に`2147483651`終了、実表示のbusy反映は未確認。Node/Electronプロセス残留なし。

2026-12-09追記：全Node suiteに残っていたskipを調査。診断bundleのsymlink除外testは実リンクの作成権限がないとskipしたが、実装が依存するのは`readdir(..., {withFileTypes:true})`のDirent分類であり、実リンク作成は不要。列挙関数を呼出し単位で注入し、synthetic Direntの`isSymbolicLink()`がtrueならbundleから除外される実処理を確認する形へ変更。診断test用一時ディレクトリもGUID owner marker、実path、reparse不在を検証してから削除する。`npm test`は1,043件全成功・失敗0・skip 0。Electron起動制限によりGUI統合smokeは別途未確認のまま。

2026-12-09追記：設定検索の状態遷移を確認。検索は該当detailsへ一時的に絞るが、検索解除で全detailsを閉じるため、検索前に開いていた利用者の閲覧コンテキストが失われる。検索開始時のdetails開閉状態を保存し、空queryでその状態へ復元する契約へ変更。既存のGUI smokeは検索結果見出しの実測矩形がviewport内に到達することを確認し、検索解除後に初期開閉状態へ戻ることも検査する。専用testは旧動作で失敗することを確認してから修正し、設定検索test 6件成功、全Node suite 1,043件成功・失敗0・skip 0。今回変更後のElectron smokeは終了コード`2147483651`でWindow前に失敗し、実GUIの状態復元と配置結果は未確認。プロセス一覧のCIM照会はホスト制約で利用できなかったため、PowerShellのローカルプロセス照会で残留を別途確認する。

2026-12-09追記：設定検索の実GUI smoke契約にも、検索開始時のdetails開閉状態と解除後の各状態一致を加えた。テスト変更を先行し、実装に合わない最初の正規表現は失敗したため、実際の`Object.entries(groups).every(...)`契約へ修正。関連18件、全Node suite 1,044件が成功し、失敗0・skip 0。Electron smokeはホスト制約で未確認。

2026-12-09追記：設定検索の語彙を実際の表示設定項目と照合し、「新しい応答へ自動追従」が検索語彙から漏れていたため、「自動追従」「追従」「auto-scroll」「auto scroll」「scroll」「follow」を一般設定へ結び付ける。失敗する語彙testを先行追加し、旧実装で`自動追従 → null`を再現してから修正。実Electron smokeに`auto-scroll`操作を追加し、設定summaryへ移動することと実測矩形のviewport内到達性を他の5検索先と併せて必須gateにした。全Node suiteは1,045件成功・失敗0・skip 0、構文検査成功。変更後Electron smokeはWindow表示前に`2147483651`で失敗し、検索遷移と実矩形は未確認。PowerShellのプロセス照会ではNode／Electron残留なし。

2026-12-09追記：表示設定に続けてmodel sectionの実ラベルも検索語彙と照合し、画像・音声・音声認識・Embedding・GGUF・ビルドを検索できない不足を追加検出。該当語testを先行して失敗させてからmodel sectionへ対応付ける。実Electron smokeでは`embedding`語でもmodel summaryを展開し実矩形を回収するよう広げ、設定検索の実配置gateを6箇所から7箇所へ拡張した。関連20件成功、全Node suite 1,046件成功・失敗0・skip 0。変更後GUI smokeはWindow表示前に終了コード`2147483651`、実遷移・矩形は未確認。終了後Node／Electron残留なし。

2026-12-09追記：7つの実設定`details > summary`見出しと検索グループの対応を、実`index.html`から見出しを抽出するtestで固定。抽出時に最近SessionとキーボードヘルプのDisclosureも見つかったが、設定検索の対象外であることを確認し、実設定の7領域だけを照合する。補助的な静的ID照合では209操作要素中199にRenderer側ID参照、204にMain smoke側ID文字列、47 IDにテストファイル内文字列があった。ただし文字列の存在数は操作実行・期待状態確認の証拠ではないため、実行契約の完成数としては数えず、未照合経路の操作別レビューを継続する。全Node suite 1,047件成功・失敗0・skip 0。

2026-12-09追記：HTML操作台帳のnative disclosure判定が`summary`を`details`の子孫であれば合格にしており、`div`内のsummaryや2個目のsummaryも有効と誤認することを再現。失敗testで直属・先頭summaryだけが開閉操作として認められることを固定し、HTML要素stackを追跡して親子関係と前方の内容を検査する。現index.htmlの操作接続分類は維持し、テスト用の不正配置2種は拒否。全Node suite 1,048件成功・失敗0・skip 0。これは静的分類の精度を上げる変更で、個々のGUI操作の完走証拠を増やしたものではない。

2026-12-09追記：Session切替中のコマンド承認UIを追跡し、切替先の読込完了前に旧Sessionのcheckboxが有効なままで保存できること、旧Session向けの遅延保存結果が新Sessionのstatus・disabled状態を書き換えること、取得失敗時に旧一覧が残り得ることを特定。選択Sessionを切り替えた直後に承認一覧を空にしてdisabled/`aria-busy=true`・読み込みstatusを示し、最新の取得だけを反映、失敗時は空のまま編集・保存を無効にする。保存開始時にSession IDと選択revisionを捕捉し、古い成功・失敗は現選択へ通知せずUI状態も変更しない。読み込み・保存の成功、失敗、古い順序の逆転を実Renderer関数から遅延Portで検証し、関連12件、全Node suite 1,052件成功・失敗0・skip 0。今回のRenderer変更を含むElectron GUI smokeはWindow表示前に`2147483651`で終了し、実画面のbusy表示とSession切替配置は未確認。残留Node／Electron processは確認されなかった。

2026-12-09追記：設定検索の検索先へ移動した後、queryを消しても開閉状態だけ戻り、検索前の文書scroll位置は残る欠落を特定。初回の非空query時に`document.scrollingElement.scrollTop`を保存し、複数検索語の切替後も同じ開始値を保持、解除時に開閉状態と文書位置を復元する。実scrollportをRendererから渡し、GUI smokeは7遷移先の矩形回収に加えて開始scroll値・復元成功を判定して監査JSONへ記録する。旧実装で失敗するscroll回帰を確認してから修正し、関連46件、全Node suite 1,057件成功・失敗0・skip 0。Electron smokeは最小runtimeと同様にWindow生成前`2147483651`で停止し、実画面のscroll復元と配置は未確認。

2026-12-09追記：静的操作台帳がsubmitボタンを、所有form IDがどこかにあり、同じRendererファイルの別位置にsubmit listener文字列があれば接続済みと誤判定する弱点を発見。form変数の宣言・対象ID・自身のsubmit listenerを近接して照合する。別formのlistener、および別スコープで同名変数へ付けたlistenerの合成反例を追加し、旧判定で後者を誤認することを失敗testで確認してから判定を修正。現HTMLのsubmit操作に欠落は見つからず、これは静的経路分類の精度改善であり実操作テスト全件の証明とはしない。関連3件成功、全Node suiteは次の実行で確認する。

2026-12-09追記：`npm test`を再実行し、Node suite 1,061件成功・失敗0・skip 0を確認。Electron最小runtime smokeはWindowsで終了コード`2147483651 (0x80000003)`となり、可視Windowを作成できなかった。合成アプリの証拠ではsandbox override、GPU無効、JIT無効はいずれも未使用で、標準エラーとChromium起動ログは空、一時データcleanupは成功している。以前にsandbox ACL修正後の起動成功を記録しているが、今回の再発原因はこの証拠から特定できない。Electron GUI操作・最新変更後の実DOM配置受入れは未確認のまま維持する。

2026-12-09追記：設定操作smokeをレビューすると、OpenAPIとWeb検索の`details.open = true`がsummary操作を迂回し、利用者のDisclosure遷移を再現していなかった。selector直接代入を拒否し、両方のsmokeで対象`summary.click()`を要求する契約を追加。旧コードで先に失敗することを確認後、折りたたまれている時だけ実summaryをクリックするよう修正した。関連12件成功、全Node suite 1,061件成功・失敗0・skip 0、変更JSの構文確認と`git diff --check`成功。Electron起動は別途最小runtimeで失敗しているため、今回差分の可視GUI再実行は未確認。

2026-12-09追記：Session検索と設定検索に共有の先頭アイコン付きGridテンプレートを適用し、入力欄の実測矩形がviewport内に収まり、アイコンと重ならず、44 CSS px以上であることを通常幅・最小幅・設定表示・200%拡大の6標本で評価するGUI smoke gateを追加。開発版の実DOM標本と配布版証拠の両方で判定する。配置評価の合成標本test、検索アクセシビリティ、GUI証拠要約など98件成功。`npm test`は1,064件成功・失敗0・skip 0。構文検査と`git diff --check`成功。現在の最小Electron runtimeはWindow生成前に`2147483651 (0x80000003)`で終了するため、実画面矩形の最新実測は得られておらず、GUI受け入れは未確認。

2026-12-09追記：検索欄レイアウト監査が親枠と子要素の横方向だけを包含判定し、入力欄・iconの縦はみ出しと上下中央揃えの崩れを受け入れる欠落を検出。実測合成矩形の縦はみ出しを拒否するテストが修正前に失敗することを確認し、親枠内包含・正寸・中央揃え（1 CSS px許容）を監査へ追加。関連79件、全Node suite 1,064件成功・失敗0・skip 0。実ElectronがWindow前に`2147483651 (0x80000003)`で停止する制約は継続しており、実画面標本の確認は未実施。

2026-12-09追記：表示設定の範囲入力2件がChromium標準のtrack/thumb外観に依存していることを確認。ネイティブrange操作を保ちつつ、共有theme tokenによるtrack、thumb、hover、押下、無効状態を定義し、44 CSS pxの入力高とlight/darkテーマで3対1以上の図形コントラストを検証する。先行追加したStyle契約testは旧CSSで失敗し、修正後は関連9件、全Node suite 1,066件成功・失敗0・skip 0。可視ElectronはWindow前で異常終了するため、実Rendererの計算Styleと描画は未確認。

2026-12-09追記：`details/summary`の開閉表示9経路がChromium標準markerのままで、見た目とtheme stateを共有していないことを確認。ネイティブDisclosureを維持し、共有`chevron-right.svg`、open時の回転、テーマhover／押下色、OS reduce-motion応答を定義。アーカイブsummaryの固定薄灰色もsecondary-text tokenへ統一した。旧CSSで先行契約testが失敗した後、関連17件、全Node suite 1,067件成功・失敗0・skip 0。実Rendererの計算StyleはElectron Window前異常終了のため未確認。

2026-12-09追記：checkboxのOS／Chromium既定形を共有`checkbox-unchecked.svg`／`checkbox-checked.svg`の描画へ置換し、通常・選択・hover・押下・無効状態へtheme tokenを割当て。各状態の図形コントラストをlight/darkとも3対1以上に固定し、Windows forced-colors時は全状態でネイティブ意味描画とHighlight accentへ戻す。label全体の操作領域44 CSS pxを既存GUI geometry smokeで計測し、チェック状態の意味・Space操作はHTML inputのまま保つ。旧動作テストではCSS個別ルールを要求するテストが1件失敗したため共有規則を検証する契約へ更新。全Node suiteは1,069件成功・失敗0・skip 0。GUI runtimeを立ち上げられず、Renderer計算Styleの実測は未確認。

2026-12-09追記：HTMLのnative dialog 30件を確認し、surface、枠線、角丸、余白、文字色、影、scrimが共通基底Styleを継承するよう統一した。個別規則は幅・高さ・内部スクロールなどの配置に限定し、重複backdropと共通外観指定を整理。旧30件の共通外観契約を失敗させてから回帰testを加え、ダイアログ関連4件・全Node suite 1,070件が成功（失敗0・skip 0）。配置受入れはCSS規則だけでなく実dialog矩形・操作到達性も対象とする。今回のElectron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了したため、最新差分の実DOM矩形・描画は未確認。smoke runnerは終了し、Node／Electron残留processはなかった。

2026-12-09追記：dialog矩形・scroll・操作到達性の実測だけでは、共通CSSが実際のsurfaceとして描画された証拠にならない不足を確認。表示中の各dialogからcomputed background／foreground、border、角丸、box-sizing、4辺のpadding、`::backdrop`色を追加採取し、全dialog間で共有外観が一致しない場合もsmokeを失敗させる。結果JSONとWindows配布summaryにも計測値を伝播する。旧監査が外観欠落・相違を受け入れることをtest失敗で再現後、関連85件、全Node suite 1,073件が成功（失敗0・skip 0）。今回の開発版smokeはWindow生成前`2147483651 (0x80000003)`、配布smokeはGitHubのDNS `ENOTFOUND`で停止し、新しい実computed値は未取得。

2026-12-09追記：開いたdialog全件について、実際の`showModal()`直後にfocusがmodal内へ移ったかを記録していない不足を検出。外部へfocusが残る合成標本を追加し、旧監査が通してしまうことをtest失敗で確認後、直後のactiveElementとdialog containmentを採取し、false／欠落をlayout auditが拒否する。通常・200%表示の証拠JSONと配布summaryへもfocus値を渡す。関連88件、全Node suite 1,076件成功・失敗0・skip 0。実Electronは前回の開発版Window生成前異常終了／配布版GitHub DNS制約が継続しており、実modal focus結果は未取得。

2026-12-09追記：Electronの失敗段階を追加切分け。アプリやBrowserWindowへ引数を渡す前に、インストール済み`electron.exe --version`単独を子processで起動したところ、stdout／stderrなし、signalなし、exit `2147483651 (0x80000003)`で終了した。開発版と配布版GUI smokeの同じコードも、window作成前に失敗しているため、今回の停止点はGUIコード実行より前のElectron runtime entryにある。Node／Electron残留processなし。sandbox等を無効化する変更は行わず、ホスト原因の確定は保留。ヘッドレス検証は継続する。

2026-12-09追記：会話／設定切替ボタンが`aria-expanded`で開閉状態を示す一方、制御対象`settings-panel`を`aria-controls`で関連付けていないため、支援技術からボタンと表示領域の対応が分からない欠落を確認。HTML契約testを先行失敗させて関連付けを追加し、実DOM GUI smokeでは初期・設定表示・会話復帰の3状態で制御先IDと`aria-expanded`／`hidden`の一致を回収、独立した`viewControlRelationshipValid`合否としてsummaryに渡す。関連25件、全Node suite 1,077件成功・失敗0・skip 0。Electron runtime entryが`--version`単独でも停止する環境のため、この実遷移計測は次回の実行可能環境まで未確認。

2026-12-09追記：会話取込radioの見た目がChromium既定に依存し、選択肢のclick領域も44 CSS px未満だったため、共有unchecked/checked SVG、テーマごとの通常・選択・hover・押下・無効色、forced-colors時のnative描画、label全体の44 CSS px高を追加。さらに既存GUI smokeがradioの`checked`値を直接代入して選択操作を迂回し、初期選択済み候補へのclickだけでも選択遷移を十分に確かめられない可能性があった。実radioで代替候補をclickしてから目的候補へ戻し、単一選択状態になることを要求する契約testを先行追加して失敗を確認後、smoke操作と状態検査を修正した。関連17件、全Node suite 1,081件成功・失敗0・skip 0、`node --check src/electron/main.js`と`git diff --check`成功。Electron runtimeはWindow生成前に`2147483651 (0x80000003)`で終了する既知状態のため、今回のradio描画・実矩形・実操作はGUIで未確認。

2026-12-09追記：dialogの操作標的配置監査は縦scroll可能な祖先だけを計測し、横clipされた操作要素が隠れるケースを見逃した。合成rect反例を先に追加し旧監査が通すことを確認後、X/Y両軸のoverflow種別、client/content寸法、scroll位置、client原点をsmokeで採取し、clip範囲に対する可視・到達領域を軸ごとに算出する。実測値はレポートへ保持し、横clipで到達不能な標的を回帰testが拒否する。関連78件、全Node suite 1,083件成功・失敗0・skip 0、3 JavaScript構文検査と`git diff --check`成功。変更後GUI smokeはWindow生成前に終了コード`2147483651`で失敗したため、横scroll計測の実Electron標本は未確認。

2026-12-09追記：設定検索の語彙を実設定入力欄と照合し、モデルprofile管理内の`Tokenizer API path`を検索しても、model sectionだけが開いて目的の入力欄は隠れたままになる欠落を確認。`tokenizer`、`tokenizer API`、`tokenizer API path`をnested profile領域へ結び、既存の長い一致語優先規則で短い`token`より具体的な検索先を選ぶ。先行追加した検索testは旧辞書で`tokenizer → model`となり失敗。修正後は検索語契約、実ラベル照合、GUI smokeのtokenizer見出し矩形・親子section開閉・レポート合否を追加。関連37件、全Node suite 1,085件成功・失敗0・skip 0、Main/Renderer/レポート構文検査と`git diff --check`成功。更新後GUI smokeもWindow生成前に終了コード`2147483651 (0x80000003)`で停止し、Tokenizer検索の実遷移と実矩形は未確認。

2026-12-09追記：dialog配置監査は各scroll ancestor単体の現在矩形を独立に判定しており、内側scrollで標的を移動すれば外側clip内に表示できるnested layoutを誤って到達不能とした。横方向の到達可能／不可能反例を先に追加し、旧監査では到達可能な正常系だけが失敗することを再現。各軸についてscroll位置の調整量を内側から外側へ累積し、各scrollportの「44 CSS px以上を表示できる」調整区間との共通部分が空かで判定する。横／縦nested scrollの正常配置と、全条件を満たせない配置を確認し、関連layout audit 52件、全Node suite 1,088件成功・失敗0・skip 0、構文検査と`git diff --check`成功。変更後Electron GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、今回の実DOM nested scroll値は未取得。runnerは所有証拠JSONを削除し、Node／Electron残留processなし。

2026-12-09追記：dialog内の重なり計算は、操作要素のscroll ancestorについて`overflow-x`または`overflow-y`のどちらか一方しかclipしない場合にも両方向を矩形交差で切り詰め、clipされない側に実表示される重なりを見逃していた。横clip＋縦visibleと縦clip＋横visibleの対称反例を追加し、旧監査が両方とも重なりなしと誤判定することを確認。可視矩形は軸ごとのcomputed overflowがclipする場合だけclient領域で切り詰める。関連layout audit 54件、全Node suite 1,090件成功・失敗0・skip 0。実Electron smokeは前回同様Window生成前のruntime終了となり、今回差分を使う実DOM配置は未確認。Node／Electron残留processなし。

2026-12-09追記：dialog内の操作到達性を測るscroll ancestor収集が、`overflow: auto|scroll|overlay`でも現在のscroll範囲が0なら祖先を除外していた。位置指定された子要素などはscroll可能量がなくてもoverflow clip境界の外へ出ることがあり、実際には隠れている標的がscroll pathなしとして通る。旧コードで失敗する収集契約testを追加後、scroll余地ではなくcomputed overflowがclipする全祖先を収集するよう修正。関連dialog layout/契約61件、全Node suite 1,091件成功・失敗0・skip 0。実Electronの最新rect確認はruntime entry失敗により未確認。

2026-12-09追記：最近Session一覧からSessionを開いても、最近一覧側では選択状態をARIA・視覚の両方で示していなかった。Project内Session行との一貫性を持たせ、Project名とSession IDの両方が一致する最近一覧buttonへ`aria-pressed`を設定。選択時は既存一覧を即時更新し、非同期再描画でも状態を復元する。選択・押下色と補助文字色をtheme tokenへ接続し、GUI smokeは実click後の選択状態も判定する。旧状態で失敗するRenderer/style/smoke契約を追加後に修正した。関連27件、全Node suite 1,092件成功・失敗0・skip 0。実Electron再起動は未確認。

2026-12-09追記：Session選択でSidebarのSession一覧と最近Session一覧を再描画すると、focus中の起点buttonがDOMから破棄されていた。修正前に最近一覧からの選択後focus喪失と、最近一覧の上限外へ移動する場合のfocus喪失を実Renderer契約testで再現。切替元とProject/Session IDを保持し、更新後も同じ最近項目があればそこへ、なければProject内の同Session項目へfocusを戻す。Project内一覧から選んだ場合も同じ項目へ戻し、別の再描画で起点が失われた場合はComposerへfocusを移す。非同期のコマンド承認一覧読込中に利用者がfocusをComposerへ移した場合、Session選択完了処理がそれを奪わないことも遅延Portで検証する。復帰は会話描画直後とし、承認一覧読込前に行う。GUI smokeは実click後、Projectの選択buttonが選択状態でfocusを保持するまで待ち、その値を証跡へ記録する。選択・focus契約とsmoke証跡契約を追加し、全Node suite 1,097件成功・失敗0・skip 0。修正後Electron runtimeの実再起動は未確認。

2026-12-09追記：Msty Prompt Libraryの保存結果には`quick_requests`も含まれるが、Renderer内のProject別Quick Request picker cacheを保存後に更新していなかった。保存データは永続化されても、Project一覧を再描画するまで同じ画面の`/` pickerに新規項目が出ない欠陥を、実Msty import handler契約testで保存成功・保存失敗の両方から確認し、成功時だけ検証・正規化済みQuick Requestでcacheを更新する。確認用JSONに付加情報や前後空白がある場合も、保存結果とpicker cacheが一致することをApplication/Renderer testで検査する。GUI smokeには、合成`user.md`を確認・保存し、同じProjectの実Pickerから取り込んだ項目を選択、`{{project}}`展開後のComposer本文・focus・会話履歴不変を確認して証跡へ残す経路を追加。Rendererのcache success/failureと実GUI smoke gate契約が成功。全Node suiteは1,101件成功・失敗0・skip 0。更新後のGUI smokeも実行したが、ElectronはWindow生成前に終了コード`2147483651`で停止し、実UI操作は未確認。

2026-12-09追記：要求された実行環境の応答性を、製品画面に依存しない最小Electron Window smokeで再確認した。Electron 45.6.1は標準sandbox/GPU/JIT条件のまま起動し、Windowsでは終了コード`2147483651 (0x80000003)`で可視Window作成前に終了。stdout/stderrとChromium起動ログは空で、smokeのGUID所有一時領域はcleanup済み、Node/Electron残留なし。今回の結果も過去の別条件での成功を上書きせず、現環境におけるGUIの実再起動・実DOM配置・描画・操作を未確認とする。Node 1,097件の成功はGUI受入れの代用にしない。

2026-12-09追記：最小runtime smokeと全GUI smokeを同じ標準起動条件で再実行し、両方ともWindow生成前に`2147483651 (0x80000003)`で終了した。読み取り専用ACL棚卸しではElectron `dist`と実行ファイルにAppContainer RXがあるが、実行パス上位とTemp階層には同ACEが見えない。これだけでは拒否点や原因を確定できず、権限拡大・sandbox回避は行っていない。両smokeは所有証跡と一時領域をcleanupし、終了後のNode／Electron process残留はない。

2026-12-09追記：最小runtime smokeの`cwd`をcheckoutからAppContainer権限を付けたGUID付き合成rootへ変更した。変更前に失敗するrunner契約testを追加し、修正後は成功。Electron起動は同じ`2147483651 (0x80000003)`で失敗したため、checkout CWDだけが原因という仮説を除外した。full GUI smokeと実画面は引き続き未確認。

2026-12-09追記：split layout監査はGrid列数だけを見ており、computed track幅とProject/sidebarおよびprimaryViewのDOM矩形が一致しない配置、sidebarが700pxへ過大化して主作業領域を圧迫する配置を通していた。前者・後者の反例を先に追加し、旧監査が通すことを確認してから、実computed column/row gap、track幅、main幅、領域矩形、境界との関係を照合する。CSSの18–23rem sidebar、880px breakpointから導かれる最小主領域幅を検査し、fixtureも実CSSの列幅・領域配置と整合させた。layout audit 55件成功、全Node suite 1,102件成功・失敗0・skip 0、3 JavaScript構文検査と`git diff --check`成功。更新後GUI smokeはWindow生成前`2147483651 (0x80000003)`で終了し、実computed値と実DOM配置は未取得。

2026-12-09追記：幅計算の監査条件がCSSの変更で古くならないよう、配置監査の名前付きrem寸法をCSSのmain inline inset、split breakpoint、sidebar track範囲、workspace gapと突き合わせる回帰testを追加。最小主領域幅444 CSS pxは`(55rem - 3rem) - 23rem - 1.25rem`から導く。関連layout/documentation tests 57件成功、全Node suite 1,103件成功・失敗0・skip 0、3 JavaScript構文検査と`git diff --check`成功。前回のmain.js capture変更後のGUI smokeはWindow生成前`2147483651 (0x80000003)`で終了しており、実計測は未確認。

2026-12-09追記：Project一覧の到達性監査が`scrollHeight === clientHeight`（移動可能距離0）のSidebarを有効なscroll経路として受理する欠陥を、修正前に失敗する回帰testで再現した。共通判定を追加し、実スクロール範囲が正でscrollTopが有効範囲内であることを、文書外配置とSidebar内クリップの両方で検証する。配置fixtureも実際の超過量を反映するよう補正した。関連layout/documentation tests 58件成功、全Node suite 1,104件成功・失敗0・skip 0。GUI runtimeはWindow生成前に`2147483651 (0x80000003)`で終了する既知状態のため、最新の実Window矩形・Project一覧の実scroll寸法は未確認。

2026-12-09追記：Project一覧の最大scroll量がsidebarからのはみ出し量を下回っても到達可能と誤判定する欠陥を、新しい回帰testで修正前に再現した。監査では現在位置の妥当性に加え、`scrollHeight - clientHeight`が`projectList.bottom - projectSidebar.bottom`以上であることを確認する。既存fixtureのscrollport高さとcontent座標もsidebar実寸に整合させた。関連layout/documentation tests 59件成功、全Node suite 1,105件成功・失敗0・skip 0。実Electron Windowは依然起動前に終了し、現行GUIからの実rect取得は未確認。

2026-12-09追記：Node実行環境から`npm run smoke:electron`を再実行できたが、GUI smoke子プロセスはWindow生成前に`2147483651 (0x80000003)`で終了した。runnerはGUID付きsmoke証跡を所有規則に従って削除した。Electronの実画面・操作・rectは今回も未取得であり、起動原因は未確定。

2026-12-09追記：209件のHTML操作要素に対するroute棚卸しで、所有formへのsubmit listenerを検出する静的検査が、同名の関数parameterへ付けられた別listenerを誤って対象formの接続と認定する反例を発見した。修正前にfunction declaration、block/expression arrowのshadowingを回帰testで失敗させ、listenerがある字句位置でparameter shadowがない場合だけ接続と判定する。route testと全Node suiteは1,105件成功・失敗0・skip 0。静的route接続は実操作と最終状態の証明ではなく、個別操作契約とGUI smokeによる確認は引き続き必要。

2026-12-09追記：設定検索で`MCP token`が同じ`token`語の長さだけで競合解決され、MCPではなくモデル設定へ移動する不具合を修正前に失敗するtestで検出した。複数語の一致語長をsectionごとに集計し、`MCP token`はtools、`model token`はmodelへ解決する。Electron smokeでもMCP tokenを実入力してMCP詳細だけが開くこと、該当summary矩形のviewport到達性を成功条件・証跡に含める。関連検索/smoke証拠test 51件、全Node suite 1,106件成功・失敗0・skip 0。変更後の可視GUI操作はElectron起動障害のため未確認。

設定検索変更後の`npm run smoke:electron`もWindow生成前に`2147483651 (0x80000003)`で失敗した。smoke runnerはGUID所有証跡を削除し、Node/Electron残留processはない。MCP token検索の実画面遷移と配置は未検証。

2026-12-09追記：全設定検索語をsection別に照合し、`token`単独がモデル/MCP両方に一致しているのに先頭sectionだけへ誘導される曖昧さを確認した。最良scoreが同率のsectionをすべて展開し、日本語/英語statusで複数該当を通知する。`token`単独ではモデル・MCPを展開し、安定したスクロールを保つため先頭候補だけを自動表示する。`MCP token`/`model token`は一方へ絞る。smokeは曖昧検索の状態と先頭候補の実矩形を計測する。全Node suite 1,107件成功・失敗0・skip 0。Electron GUI smokeはWindow生成前のruntime終了が継続しており、実遷移/rectは未取得。

追加の英語複合語監査で`connection profile`も`connection`の長さによって一般model sectionへ誤誘導されることを、修正前のtestで確認した。`model-profile`の複合語一致を加え、表示先のネスト親・該当summary・viewport実測をGUI smokeと証跡に追加。全Node suiteは1,107件成功・失敗0・skip 0。最新GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、追加した実遷移・配置計測は未取得。

2026-12-09追記：実設定ラベルをさらに照合し、`表示名`、`Model ID`、Completion/Embedding API path、profile接続テスト、OpenAPI server/credentialの部分一致誤誘導を回帰testで検出。具体ラベルを正確に優先する語彙と、同じ語句の冗長な部分一致を大小文字を無視して除外するscoreを追加。GUI smokeは8ラベルそれぞれを入力し、正しいsectionと競合sectionの状態、viewport内の実summary矩形を検査する。全Node suite 1,108件成功・失敗0・skip 0。変更後GUI smokeはWindow生成前`2147483651 (0x80000003)`で終了し、実rectは未取得。

ラベル所属の追加照合により、モデル画面内のactive profile selectorとprofile manager内の画像/音声能力が、誤誘導または検索対象から抜けるケースを回帰testで確認した。active selector語はmodelへ単独誘導し、画像/音声能力語はmodelとmodel-profileを双方展開して複数該当を伝える。これら3ラベルの遷移・実rectもsmoke gateへ追加。全Node suite 1,108件成功・失敗0・skip 0。変更後smokeはWindow生成前の既知runtime終了となり、実画面遷移・rectは未取得。

2026-12-09追記：実ラベル検索が設定sectionのsummaryまでしか移動しないため、ラベルを見つけても入力欄までの探索が残る問題を確認。Model ID、Embedding ID/API path、Tokenizer API path、Completion API path、接続テスト、OpenAPI接続先・資格情報の検索先を実コントロールへ割り当てる。Disclosure展開後の描画frameで対象へscrollし、連続入力で古い遷移が勝たないようrevisionを検査する。ヘッドレス回帰で旧状態の失敗を確認し、smokeは該当コントロールの実rect・viewport内到達性を証拠化する。設定検索test 19件成功、全Node suite 1,110件成功・失敗0・skip 0。変更後smokeはWindow生成前に`2147483651 (0x80000003)`で終了。実矩形と可視状態は未確認で、終了後Node/Electron processは残っていない。

2026-12-09追記：検索後もfocusが入力欄に残り、キーボード操作ではスクロール先へ進めないため、Enterで一意の結果へfocusを移し、statusに操作方法を通知する。具体ラベルは該当コントロール、一般語はsection summaryへ移る。曖昧検索では一方へ決めつけずfocusを維持し、無効コントロールはsummaryへfallbackする。連続検索・ロケール・曖昧状態の振る舞いtestを追加し、可視smokeにも実focus状態を判定するgateを追加。設定検索test 20件成功、全Node suite 1,111件成功・失敗0・skip 0。GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実キーボード操作・描画は未確認。Electron CLIの`--version`も標準出力なし終了コード1で、終了後Node/Electronプロセスは残らない。

2026-12-09追記：Session行が状態・優先度の2列Gridを使うことをCSSは定義しているが、layout auditは行への包含と重なりしか検査せず、実計算trackと各controlの列位置を照合していない弱点を確認。Electron smokeから計算済みtrack幅・column gap・padding控除後content領域を回収し、2 trackの幅一致、track合計とcontent幅の整合、状態/優先度control端点との対応を1 CSS px許容で評価する。異なるtrack幅の反例を旧監査が見逃すtestを先に失敗させて修正。layout audit 58件、全Node suite 1,112件成功・失敗0・skip 0。変更後smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実Grid値・control矩形は未取得。

2026-12-09追記：English localeでは「Display name」「Test connection」「Server to operate on」「Bearer token or header API key」が表示されるが、検索辞書のsection語彙／個別control先に日本語だけの別名があり、英語ラベルからは誤sectionまたはsummary止まりになる欠落を回帰testで再現。実locale ja/enとstatic英訳を照合し、英語語彙をprofile/OpenAPIの正しいsection・入力controlへ結び付ける。GUI smokeには英語の実ラベル4ケース、実rectとEnter後focusを追加し、検索配置標本を26件に増やす。関連設定検索test 21件成功、全Node suite 1,113件成功・失敗0・skip 0。更新後smokeはWindow生成前`2147483651 (0x80000003)`で終了し、英語UIの実配置・遷移・focusは未確認。

2026-12-09追記：設定panelの実label全件をja/en辞書で照合し、Conversation text size/width、自動判定語、active profile、profile host/port/protocol、MCP prompt/resource、command allow rules、OpenAPI認証スキーム/入力JSONの13 route不足を検出。MCP prompt/resourceの結果labelは閉じたmodal内にあるため、非表示controlではなく各dialogを開くbuttonを検索・focus先にする。個別検索語と日英control対応、閉じたdialogを回避するroute testを追加し、Electron smokeの実rect/focus対象を全設定labelに拡大して39標本にする。設定検索test 22件、全Node suite 1,114件成功・失敗0・skip 0。更新後GUI smokeはWindow生成前に`2147483651 (0x80000003)`で終了し、実設定遷移・rect・focusは未確認。

2026-12-09追記：Electron runtimeがWindow生成前に異常終了した際、smoke wrapperが今回生成したJSON診断証跡まで成功時と同じprune対象にしていた。回帰testを先に失敗させ、smoke childが非0終了した場合は今回の新規証跡を明示retainするよう修正。修正後の最小runtime smokeも`2147483651 (0x80000003)`で失敗したが、証跡を保持でき、終了コード、Window未生成、stdout 2文字のみ、stderr/Chromium log 0文字、一時領域cleanup成功を確認。Node/Electron残留なし。ログが空のためクラッシュ原因までは特定できず、実GUIは未確認。

2026-12-09追記：Project/Sessionの主ナビゲーションが`aside` landmarkだったため、支援技術へ役割を正しく公開する名前付き`nav`へ変更。DOM構造契約は旧状態で失敗することを確認し、既存IDによるレイアウト・scroll計算は維持。全Node suite 1,117件成功・失敗0・skip 0。変更後GUI smokeはWindow生成前`2147483651`で終了し、実Accessibility Treeは未確認。また操作route棚卸しが内側blockの同名変数へ付いたclick listenerをDOM要素のlistenerと誤認する反例を追加し、コメント／文字列を除いたblock shadowing判定へ修正。専用棚卸しtest 4件・全Node suite 1,117件成功、失敗0・skip 0。Electron runtime障害のため実GUI受入れと全操作契約棚卸しは継続中。

2026-12-09追記：現行作業ツリーの`npm test`を再実行し、1,121件成功・失敗0・skip 0を確認した。`npm run smoke:electron`はWindow生成前に`2147483651 (0x80000003)`で失敗し、子標準出力は改行のみ、stderr/Chromium起動ログは空だった。Node／Electron残留processはない。起動失敗原因を新たに絞れる証拠は得られず、今回のGUI実画面・遷移・配置は未確認のまま。詳細は[`STARTUP_FAILURE_REPORT.md`](STARTUP_FAILURE_REPORT.md)を参照。

2026-12-09追記：HTML操作経路棚卸しが`input`／`select`／`textarea`のIDをどこかで参照するだけで接続済みと誤判定する弱点を確認。参照だけ、コメント中、文字列中の値使用を拒否するテストを先行して失敗させ、所有formのsubmit、直接イベント、検索/表示/Composerの共有Adapter、操作イベント内で実際に読む入力値、readonly表示欄を区別した。現行HTMLの未分類要素は0件。専用棚卸しtest 4件成功。静的照合は実WPF/DOM操作や最終状態の証明ではなく、実GUI smokeはElectron起動障害が解消するまで未確認。

2026-12-09追記：動的DOM操作の残りを確認するためRendererの`document.createElement('button')`生成点を棚卸しし、37箇所を確認した。現行のHTML操作経路テストは`index.html`のID付き操作要素を対象としており、この37生成点を一括対応照合していない。生成点数だけでは未テストの証明にならないため、次に生成元、イベント委譲/Adapter、GUI smokeでの実操作、最終状態テストを対応付けて未検証操作を特定する。今回の入力route callback反例追加後も`npm test`は1,121件成功・失敗0・skip 0、終了後node／Electron processなし。実Electron GUIはWindow生成前の起動障害で引き続き未確認。

2026-12-09追記：動的button生成点のうち、会話操作9種（翻訳、分岐、お気に入り、候補選択、追加質問、回答改訂、モデル比較、読み上げ、読み上げ停止）、コードコピー、参考文書解除の計11種は親要素click委譲を使う。生成時`data-*`と`conversationList`／`workspaceReferenceList`の実selectorを結び付ける回帰testを追加し、別親listenerと異なるselectorの反例を拒否する。既存GUI smokeにはこれら機能の実click経路を含むが、現行環境ではElectron起動前異常終了のため変更後画面は未確認。

2026-12-09追記：動的button全37生成点を型契約で照合する回帰を追加。HTML buttonの既定型が`submit`であるため、DOM挿入前に`button`／`submit`を明示しない生成点を拒否し、通常操作のform誤送信を防ぐ。型指定なしと挿入後指定の合成反例を検出し、Renderer全生成点に違反がないことを専用testで確認。全Node suiteは1,123件成功・失敗0・skip 0。Nodeによるテスト環境は応答し、終了後Node／Electron残留processなし。Electronの実GUI起動・配置計測は既知のruntime entry異常終了があるため未確認。

2026-12-09追記：可視Electron GUI smokeを再実行。4.1秒でWindow生成前にexit `2147483651 (0x80000003)`、stdoutは改行のみ、stderr・startup log・Chromium logは空。失敗JSON証跡の生ファイルは作業後に整理済みで、所有一時データcleanup成功、終了後node／electron processなし。新しい原因識別情報はなく、実GUI受入れは未確認。

2026-12-09追記：read-only host診断でElectron dist／実行ファイルには全AppContainer RX ACEがあるが、F:と親directoryにはない状態を再確認。Windows Application event log照会は実行hostから拒否され、ユーザーCrashDumps／WER領域にも一致するElectron記録なし。親ACLだけから原因を断定できず、権限変更を避けたままhost側の診断経路は限定されていることを記録。詳細は[`STARTUP_FAILURE_REPORT.md`](STARTUP_FAILURE_REPORT.md)を参照。

2026-12-09追記：高ズームdialog auditはviewport幅・高さだけで過去のdialog open履歴を抽出でき、DPI条件次第では200% probeと同一操作の測定sampleであることを識別できない経路があった。先行追加したrunner契約testは旧経路で失敗。各dialogを200%で開く直前の観測件数を基準に、同一ID・狭い実viewport・実rect/control/scrollを持つ新規sampleのみをprobe結果へ束ね、runnerはその集合だけを配置監査へ渡すよう変更。対象契約・構文検査成功、全Node suite 1,124件成功・失敗0・skip 0。変更後GUI smokeはWindow生成前のruntime異常終了で、実矩形は未取得。

2026-12-09 遷移・旧WPF設計継承レビュー：WPFの画面構造を確認し、Project/Sessionナビゲーションと主作業領域を同時に見せる関係はElectronでも維持され、狭幅時は領域を縦積みに変える設計であることを照合した。設定はWPFの3タブからElectronの検索可能な開示リストへ変わっており、段階的開示と検索で一覧の長さを扱う別設計として、表示先へ迷わず到達できるかを評価した。切替ボタン経由ではpanelのhidden/ARIAだけを変え、focusが非表示先へ移らない問題を確認。修正前に遷移契約testが失敗することを確認し、設定へ移ると検索入力、会話へ戻ると入力可能なら依頼欄、Workflow実行中など入力不可ならSession検索へfocusするよう変更した。回帰test 5件成功、全Node suite 1,125件成功・失敗0・skip 0。今回の可視Electron smokeは4秒未満でWindow生成前に`2147483651 (0x80000003)`となり、変更後の実画面遷移・DOM矩形は未取得。最新の画面結果を回収できていないため、領域比・実描画・英語表示・実操作の受入れは保留し、ヘッドレスtestをその代替とは扱わない。

同レビューで、先行修正を実GUIの操作経路で検査するsmokeが「設定/会話切替後のactiveElement」を合否化していない不足も確認。既存のARIA/visibility遷移smokeは実DOM操作だがfocus保証にはならず、修正前に失敗する契約testを追加した。smokeは切替buttonを実clickし、2 frame後の`document.activeElement`を設定検索欄・有効な会話Composer（無効時はSession検索欄）と照合する。各遷移の期待ID/実ID/一致値を診断JSONへ渡し、不一致ならGUI smoke全体を失敗させる。切替関数のヘッドレス動作枝は通常時2/2、Composer無効時1/1を確認し、GUI smoke要約にも一致値を渡す。Node suiteは1,126/1,126成功、PowerShell suiteは392/392成功、失敗0件。対象JavaScript構文検査と`git diff --check`も成功。更新後GUI smokeはWindow生成前`2147483651 (0x80000003)`で終了し、実focus値・矩形値は0件回収。終了後Node/Electronプロセスは残らない。

AppContainer起動仮説の読み取り専用調査ではACLを6パス確認し、`ALL APPLICATION PACKAGES`のRX ACEは1/6パス（Electron dist）、F:からcheckout rootまでの親3/3パスには0件だった。Local AppData親の2つのAppContainer SIDはpackage照合できず0/2識別、`Get-AppxPackage`照会は実行hostに1/1拒否されたため、ACL原因確定には至らない。外部比較では同一終了値のElectron上流issue 1件がOpen/blocked-needs-repro、45.6.2 release notesの修正記載は対象2件中0件だった。権限変更・sandbox無効化は行わず、詳細な観測数は[`STARTUP_FAILURE_REPORT.md`](STARTUP_FAILURE_REPORT.md)に記録する。

#### 2026-12-09 最新suite再確認

Node suiteは1,126/1,126成功、失敗0、skip 0。PowerShell suiteは392/392成功、失敗0。Electron可視smokeは3.8秒でWindow生成前に終了コード2147483651（0x80000003）となり、Window 0/1、今回のDOM配置測定0件。終了後Node/Electron残留process 0件。通常テスト失敗0/1,518だが、実配置・遷移のGUI受入れは未完了。

#### 2026-12-09 プルダウンテーマ状態

既存のElectron selectにテーマのhover・押下規則がなく、optionの通常・選択/hover・無効色も未定義だった。CSS契約testは修正前15件中1件失敗し、テーマ色で各状態を明示した後15/15成功。全suiteはNode 1,127/1,127、PowerShell 392/392（失敗0）。変更後smokeはWindow生成前の既知終了値となり、option状態の実描画確認0/1、DOM配置測定0件。可視受入れは保留。

### 2026-12-09 customizable selectの導入

単なる`option:hover`規則ではWindowsのOS描画pickerまで一貫制御できないため、Electron 45.6.1同梱Chromium 156で利用可能なCSS customizable selectを単一値dropdownへ適用した。名前付きの共有CSSがpopup、選択肢、矢印の描画を担当し、矢印は`assets/ui-icons/chevron-down.svg`を再利用する。候補は44 CSS px以上の領域と60vh/32rem上限付きscrollへ置き、開閉を200msで示す。動きを減らす設定時は即時にし、forced-colors時はOS既定外観とCanvas/Highlight系の意味色へ戻す。HTMLSelectElement、値、標準キーボード・アクセシビリティ契約は保持し、size=6の履歴listboxは対象外。これにより色だけでなくWPFの共有template相当の一貫性をElectronの標準selectで実現する。

採用根拠はChrome公式資料が`appearance: base-select`と`::picker(select)`のスタイル可能性を説明し、JavaScript interfaceを変えず、focus management・top-layer・accessibility bindingsをブラウザが管理するとしている点。Electron 45.6.1の同梱Chromiumは156.0.8078.129であり、Chrome 135でこの機能が公開された後の版。出典: [Chrome Developers: The select element can now be customized with CSS](https://developer.chrome.com/blog/a-customizable-select?hl=en)、[Chrome Developers: Branded Select Styling](https://developer.chrome.com/docs/modern-web-guidance/guides/forms/branded-select-styling)、[Electron 45.6.1 release](https://releases.electronjs.org/release/v45.6.1)。実Electronでの見た目と操作はruntime起動障害のため未確認であり、合格扱いにしない。

CSS契約testは、customizable popup・SVG矢印・option寸法/状態・200ms開閉・reduce-motion・forced-colorsを照合する。Light/Dark 3状態×2テーマの文字色contrast 6/6組は4.5:1以上（最低6.58:1）。対象test 15/15、Node suite 1,127/1,127、PowerShell suite 392/392（hidden STA含む）。実Window配置とpopup実測は0/1。

### 2026-12-09 設定Disclosureのhover遷移

WPF TabItemのhover feedbackをElectronへ移した設定Disclosureでは、hover背景・文字色が即時切替だった。既存の完成hover色は維持し、summaryの背景色・前景色へ200ms ease transitionを加え、OSの`prefers-reduced-motion: reduce`では0msへ戻す。テストは変更前に失敗し、適用後のDisclosure/スタイル対象18件は18/18成功。全Node suite 1,127/1,127、PowerShell suite 392/392（hidden STA含む）。`npm run smoke:electron`はWindow生成前0x80000003（GUI Window 0/1）のため、summaryの実描画・画面遷移確認は未実施。

### 2026-12-09 テキスト入力のhover/focus識別

フォーム棚卸しで、通常のtext/search/number/password inputとtextareaにはhover・pointer focusの境界状態がなく、アイコン付き検索欄は子inputにhoverしても外枠が変化しないことを確認した。失敗testを先行追加し、修正前に境界色の不足1/1を再現。非checkbox/radio/rangeかつ有効なtext inputとtextareaのhover/focusに共有accent境界を適用し、検索欄wrapperにもhover/focusを伝播、focus-within時は既存outlineに境界色を併用する。Light/Dark両テーマで境界とdrawerの識別コントラストを3:1以上にするtestも追加。関連style suite 16/16成功（button styles全件）、Node suite 1,128/1,128、PowerShell suite 392/392（hidden STA含む）。

変更後の可視Electron smokeはWindow生成前に0x80000003で終了し、hover/focusの実描画0/1、実画面測定0件。終了後Node/Electron process 0件。実画面での境界識別とフォーカス操作の受入れは未確認。

### 2026-12-09 会話本文の可読幅と低頻度メディア操作

会話本文が共通の低強調`p`色を継承していたため主文字色へ戻し、一覧幅を最大72chに制限して中央揃えとした。表示倍率と利用者の会話幅設定から幅を計算する純粋関数を追加。200%表示・最大文字サイズのレイアウト計測に、実DOMの本文font size、設定幅、max-width(ch)、親幅、描画幅を追加し、72ch上限と設定幅の双方に対する収まりを検査する。画像caption・音声文字起こし・録音は通常の依頼入力より頻度の低い専門機能として、初期閉状態の「メディア処理」Disclosureへ集約した。標準Composerと文書添付・Web検索・メモリ挿入は常時アクセスを保つ。GUI smokeはこのDisclosureを開いてから従来の実操作経路を続ける。添付のGUI設計資料は設計観点の参照として使用し、プロジェクトのユーザー管理要求や実装指示へ転記していない。

失敗を先に確認した配置テストを追加し、対象契約65/65成功。英語静的UI辞書のsummary登録漏れを修正後、Node全件1133/1133、PowerShell全件392/392（hidden STA含む）が成功。`git diff --check`と`node --check`（Main/Renderer）は成功。Electron smokeはWindow生成前に終了コード2147483651となり、実DOM配置・画面遷移の実測0/1。終了後Electron/Node残留process 0件。実画面の受入れはElectronがWindow生成可能な環境で継続する。

### 2026-12-09 参考情報操作の段階表示

Web検索と個人メモリ挿入を、workspace文書添付から分離して「参考情報」Disclosureへ移した。2操作とも初期閉で、開いた領域は`auto-fit/minmax` Gridにより狭い幅では1列、広い幅では最大12rem基準で複数列となる。summaryとMedia fieldsetは全幅を保つ。GUI smokeは各機能を実操作する直前にDisclosureを明示的に開く。通常のComposer・workspace文書添付は引き続き直接操作できる。

失敗を先に確認した配置契約を実装後5/5成功。Node全件1134/1134、PowerShell全件392/392（hidden STA含む）。Electron smokeはWindow生成前2147483651で失敗、Disclosure実表示と操作遷移の実測0/1。終了後process残留なし。OS上の実表示確認は未完了。

### 2026-12-09 Sidebarプロフィール管理の段階表示

Project作成・Session検索・最近Session・Project一覧より上に、プロフィール管理/2種importの3操作が常時並んでいた。3操作を初期閉「作業プロフィール」Disclosureへまとめ、sidebarの主要ナビゲーション要素を先に読むDOM順を保持した。Disclosureを開いた場合はsummaryの後に縦Gridで並び、長いラベルをsidebar内で折り返す。GUI smokeのprofile管理・import操作前に実Disclosureを開く手順を追加した。

変更前に失敗する構造/操作契約を追加し、関連9/9成功。Node全件1135/1135、PowerShell全件392/392（hidden STA含む）、JS構文・差分検査成功。Electron smokeはWindow生成前2147483651で終了し、Disclosure・Session遷移の実画面計測0/1。終了後Electron/Node残留process 0件。

### 2026-12-09 会話ヘッダーの補助モード

通常の一時チャットと、選択中の会話を文脈に使う補助的なside chatが同じ常時表示header rowに並んでいた。一時チャットは直接アクセスを保ち、side chatだけ「追加の会話」Disclosureへ移してヘッダーの優先度を整理。可視GUI smokeではsummaryを実clickしてからside chatを開く。

失敗を先行確認した構造・操作・英語locale契約は3/3成功。Node全件1137/1137、PowerShell/STA392/392。sandbox Node suiteではsnapshot blob用hardlink 2件が`EPERM`となったが、合成testは通常filesystem権限で成功し、全Node suite 1137/1137も同環境で成功。コードはhardlink/atomic snapshot契約を変更していない。Electron smokeはWindow生成前2147483651、side chat実操作・描画測定0/1。終了後プロセス残留なし。

### 2026-12-09 画面テーマの設定階層と検索遷移

画面テーマ選択がProject/Session sidebar内にあり、Project操作に無関係な全体設定として情報階層が不一致だったため、「表示設定」Disclosureへ移動。keyboard Tab smokeはテーマselectを直接次focusと想定しており、sidebarの新しい主操作であるProject名入力へTab移動する契約に更新。テーマを見つける操作はsettings searchの日本語「画面テーマ」と英語「Appearance」から実selectへEnter移動できるよう、general分類・target routing・GUI smokeの2言語経路を追加。起動smokeは設定切替→表示設定summary開閉→theme/display値変更と保存待ち→会話へ戻る→Project作成というユーザー経路を通す。

修正前testはテーマ配置1件と検索target1件で失敗。修正後関連契約33/33、Node全件1136/1136、PowerShell全件392/392（hidden STA含む）、構文/差分検査成功。GUI smokeはWindow前に2147483651で終了し、設定focus/表示設定遷移・テーマ描画・配置採取0/1。終了後Electron/Node残留process 0件。

### 2026-12-09 Session検索補助の段階表示

sidebarで長い検索構文（AND/OR・phrase・prefix wildcard・tag/project/pinned/archived/case filter）が常時表示され、Project/Session一覧の開始位置を押し下げていた。入力へは短い「語句を入力してセッションを検索します。」を`aria-describedby`で保ち、詳細構文は初期閉の検索構文Disclosureへ移した。480 CSS px breakpoint smokeでは実summaryからDisclosureを開き、実text Range行数、client/scroll幅、sidebar内rectを回収して短い常時説明と展開後の詳細文の双方を検証する。GUI smokeの実検索入力経路は維持した。

修正前に失敗する検索情報階層testを確認後、関連レイアウト・検索・locale契約63/63成功。Node全件1136/1136、PowerShell全件392/392（hidden STA含む）、JS構文/差分検査成功。Electron smokeは15.7秒でWindow生成前2147483651となり、実検索Disclosureと位置/折返し計測0/1。終了後Electron/Node残留process 0件。

### 2026-12-09 Session検索placeholderの階層整合

高度な検索構文を閉じたDisclosureへ移した後もplaceholderが`OR`・`tag:`を示し、通常の検索語より高度な演算子を先に案内していた。placeholderを「セッション名・本文を検索」に変更し、英語表示は“Search session names and messages”。演算子例は詳細検索Disclosure内に限定する。

修正前検索アクセシビリティtest 1件が失敗し、修正後関連4/4成功。Node全件1137/1137（通常filesystem権限・逐次実行）、PowerShell/STA392/392。並列Node/smoke実行では両runnerのevidence prunerが同一診断JSONを対象にした競合が発生したため、共有evidenceディレクトリを使うsuiteは逐次実行する。逐次Node再実行は1137/1137・exit 0。Electron可視smokeはWindow前2147483651で、placeholder実表示・検索結果のGUI測定0/1。

### 2026-12-09 Session一覧の分類操作を段階表示

Session一覧の各行で、頻繁なSession選択に加えて状態・優先度のselectが常時2つ表示され、一覧の走査量と縦の占有を増やしていた。状態・優先度を初期閉の既存「その他の操作」Disclosure内へ移し、Session選択buttonとDisclosureだけを行の常時操作にした。分類値の保存とアクセシブルな各select名は維持する。GUI smokeはDisclosureを実際に開いてから可視矩形を確認して分類値を変更し、英語locale smokeもSession行の子要素位置に依存せずDisclosure配下からselectを得る。

修正前の実DOM構築契約は1件失敗し、修正後のSession構造・CSS・smoke関連契約は17/17成功。Node全件は1,138/1,138（初回sandbox実行はhardlink `EPERM`で2件失敗、通常filesystem権限で再実行して全件成功）、PowerShell/STA全件は392/392。Electron smokeはWindow生成前に2147483651（0x80000003）で終了し、Session行の実GUI矩形・開示状態・操作遷移は0/1で未確認。

### 2026-12-09 GUI実配置・操作監査の受入修正

添付のGUI設計ガイドは参考資料として読み、採用する判断はプロジェクト要求・POL-013/014・既存UI契約へ照合した。Session分類の段階表示と実DOM計測を実画面で再検証し、次の監査欠陥と実UI不備を修正した。

- Session選択focusを分類Disclosure展開後に測っていたため、正しい選択focusを失敗扱いしていた。選択・描画待ち直後に測定する。
- 200%ズーム監査がSession行に4操作常時表示を要求していた。常時表示の選択ボタンとDisclosure入口の2操作を型付き矩形で測り、低頻度操作を隠す設計を保持する。
- 実配置監査は旧Grid行と常時表示selectを前提としていた。閉状態で分類selectが非表示であること、開状態で実測した折り返しFlex領域内に収まることを別条件にした。
- Dialog共通外観の比較でテーマ色と表示倍率由来の`0.667px`/`1px` border差を構造差と誤認していた。色を除き、border幅をCSS px単位に正規化した共通形状を比較する。Light/Darkのcontrast監査はそのまま残す。
- Prompt履歴Dialogのcheckbox行は実測`487×24 CSS px`だった。Dialog共通checkbox/radioラベルの最小高さを44 CSS pxにした。
- Session検索のsmokeは再描画前に取得したdetached DOMを検索結果として判定していた。各検索の完了後に現在のProject一覧から対象Sessionを引き直す。
- Tabフォーカス不足時にsmoke診断自体が`undefined.events`で終了していた。欠落イベントをnull許容の失敗証跡として保存する。
- GUI smoke標準出力の1 MiB上限が結果JSONを切断していたため、16 MiBへ拡張し全結果をparse可能にした。

失敗再現で上記条件を確認し、修正後は関連契約73/73、Node全件1,142/1,142、PowerShell/hidden STA 392/392、Electron GUI smoke 1/1成功。実Window上の日本語/英語locale、キーボード、Session検索、通常・最小・200%配置、開いたDialogの矩形・操作領域まで一連のsmokeを完走した。GUI smoke中の`layoutSamples`/Dialog個別実測値は診断JSONの後処理で削除されるため、レポートの分母は実行シナリオ1/1とし、個別コントロール件数への拡大解釈はしない。

WPF版の[`AtaraxiaWindow.xaml`](../scripts/presentation/AtaraxiaWindow.xaml)は固定の初期/最小Window寸法と設定Tabを持つ。Electron版は画素配置の一致を目標にせず、領域分割、共有palette・状態表現、標準操作意味とkeyboard/accessibility、頻出/稀少機能の情報階層という4観点を引き継ぎ、viewport幅に応じた左右分割/縦積み、検索可能な設定、閉じたDisclosureへ再構成した。今回の実画面ゲートでこの4観点は4/4確認。ヒューリスティック確認はユーザー参加型テストではないため、参加者を使った学習性・作業時間の比較評価は未実施0/1と記録する。

### 2026-12-09 実操作到達範囲・Tab再現性

実Electron WindowのDOMへcapture listenerを設け、smoke中に存在した各`button`/`input`/`select`/`textarea`/Disclosure等について`click`/`focusin`/`input`/`change`の到達を要素単位で集計する。smoke完走時はイベント到達あり296/380、未到達84/380。可視かつ有効な要素に分母を絞ると操作到達23/29、未到達6/29。非表示・未接続相当346/380を含む全DOM値だけから受入率を主張しない。可視・有効な29件も操作契約一覧と結び付けるまでは網羅完了ではなく、個別機能の受入ゲートは既存GUI/STAテストの契約単位で判断する。

再計測でskip-navigationの実Tab前にWebContentsの入力focusが安定せず、2回連続で最初のTab対象がnullとなった。smokeのWindow/WebContentsへfocusを戻してから2フレーム待つよう変更し、修正後の実Electron smokeでskip linkが最初のTab対象、`:focus-visible`、Enter操作、主領域focus到達を確認した。通常ゲートは1144/1144、GUI個別checkは341/341、Electron GUI smokeは1/1成功。ユーザー参加の比較評価は引き続き未実施0/1。

追加で可視要素の分母を精密化した。最終完走時の操作イベント到達は全DOM操作対象380件中302件。うち実行中に表示・有効と判定した29件は29件すべてにイベント到達し、未到達0件だった。非表示・未接続相当は346/380、無効の可視要素は5件。これらは全画面の操作契約網羅率と混同しない。最初の集計で未到達だったDisclosure 3件は`details.open`直書きをsummaryクリックに変え、メディアcaption/言語/result欄3件はinput/change・編集後挿入の実イベント経路を追加した。別実行でskip linkのTab後focus前にEnterを送る競合を見つけ、実focusと`:focus-visible`を確認してからEnterを送るよう修正した。修正後smoke 1/1、GUI個別check 341/341成功。過去の180秒timeoutは診断再実行で再現せず、timeout自体の原因は未確定として記録する。操作要素と画面遷移の契約をさらに棚卸しし、ユーザー参加の比較評価0/1は残す。

静的操作要素のsource-route契約210/210、動的委譲buttonの生成属性と親click selector契約11/11もNode全件に含まれ、最終Node suiteは1,145/1,145成功。これらはイベント配送のsource wiring確認であり、個別の利用者最終状態の証明には混同しない。実smokeの可視・有効操作要素29/29と、個別の画面結果/遷移/配置検査341/341を別の尺度で併記する。


2026-12-09追記：ローカルの失敗smoke証拠を恒久保持する旧整理規則を撤回した。終了コードと標準出力・標準エラーはテスト結果としてその場で報告し、ローカルの生成JSON・画像は成功／失敗を問わずowner検査後に整理する。継続する証拠はGitHub Actionsの反復runごとのArtifactに集約する。過去にパスを記録した一時証拠も、個別ファイル名への文書参照を外して作業後削除する。
