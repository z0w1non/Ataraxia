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

## 実施履歴

過去の実施・検証結果は [Electron GUI改善の実施履歴](ELECTRON_GUI_IMPROVEMENT_HISTORY.md) に保管する。
