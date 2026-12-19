# 統合開発計画の実施履歴

旧統合開発計画の状態記録と日付付きの実施・検証記録を保管する。記録は当時の環境と判断を示す。現在の未完了作業、優先順位、受け入れ条件は [統合開発計画](DEVELOPMENT_PLAN.md) を参照する。

## 状態

優先項目1は基礎監査が検証済みだが、LTC-0001の非`src/`分類・実依存網羅が部分対応のため実施中とする。優先項目2は今回の配布版GUI smokeが0x80000003で終了し、現行成果物の実画面受け入れを確認できていないため実施中とする。優先項目3の移行差分は実施中である。優先項目4のCore信頼性評価は実モデル実行条件を待つ。優先項目5はローカル旧PowerShell suiteが392成功・0失敗まで通過したが、remote CIの現行ツリー再実行、他OS根拠、旧基盤の参照・削除候補監査が残る。

- 2026-12-15 継続検証: `matchesSessionTurnSnapshotReference`を追加し、再生成可否判定を`getTurnSnapshot()`の`manifest.snapshot_revision`と照合するようElectron/Node Composition rootを修正。通常suite 406 files / 2124 tests（2119成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功。Windows GUI smokeは397 check、失敗0。プロフィールdialog監査はhidden状態を一時解除し、200% geometry probe後に元へ戻すよう修正。英語localeのsession-profile保存検査はsubmenu内statusと開表示時点を確認する。`npm run package:desktop`はElectron 45.6.1 win32-x64を`dist/electron-windows-x64/Ataraxia-win32-x64`へ上書き成功。追加の`npm run smoke:packaged-electron`は実行後に`regular-settings`のlayout geometry evidence欠落で失敗し、テスト所有の一時出力は削除済み。標準配布フォルダーのパッケージ起動完了扱いにはせず、次はpackaged smokeが出力するlayout sample名と表示状態を比較して欠落の原因を解消する。旧PowerShell suiteは未解決の370成功/22失敗記録を維持し、再実行・分類が必要。
- 2026-12-15 packaged GUI受け入れ継続: packaged smokeが失敗していた3つの要約条件を修正した。設定画面はProject sidebarとSession検索を要求せず、Settings panelとSettings検索だけを測定する。必須画面のdialog IDを全て含む場合に追加計測dialogを許容する。通常suiteは406 files / 2128 tests（2123成功、5 skipped、0失敗）、packaged GUI smokeは397 checks / 0失敗で完走。English locale smoke、可視UI操作coverage、50 dialogのアクセシビリティ、高ズームを確認し、GUI用GUID一時配布物・合成証跡はcleanup済み。smoke wrapperは一時配布物を使用し、標準dist/配置の通常ユーザー起動受け入れや親ACL原因を再検証したものではないため優先項目2は実施中を維持する。cross-locale summaryではverified未確認0、実操作未実施はstable interactive 35件・unkeyed 9件と分けて記録された。pwsh -File .\tests\run_tests.ps1を再実行し370成功・22失敗。失敗群は廃止済みkoboldcpp-settings.jsonと旧設定キー、Electron移行済みlauncher/WPF起動資産、旧README分割・移行前config期待が主体だが、Core role-input契約のrequired_artifact_actions欠落エラーなど現行機能に影響し得る項目もあるため、残る失敗を現行suite/APIへ照合し、旧suiteのretire判定と現行回帰修正を分ける。
- 2026-12-15 packaged smoke・CI再監査: `tests-node/electron/packaged-gui-smoke-summary.js`の設定画面レイアウト検査を、Project sidebar／Session検索が非表示でSettings panel／検索が表示される契約へ修正。契約dialog ID全件を要求しつつ追加dialog観測を許容する。要約テスト28件、通常suite 406 files / 2128 tests（2123成功、5 skipped、0失敗）、Electron内蔵Node suite 406 files / 2128 tests（同数）、昇格実行のリンクsuite 4 files / 5 testsが成功。Electron 45.6.1 win32-x64 packaged GUI smokeは397 checks、失敗0、50必須dialog・追加6 dialog・高ズーム・設定表示・English locale操作まで完走し、一時GUID配布物と証跡はcleanup済み。cross-locale summaryはverified未確認0と実操作未実施35 stable interactive／9 unkeyedを区別する。GitHub Actions公開履歴はrun #1～#3（2026-12-09～10）で、最新[run #3](https://github.com/z0w1non/Ataraxia/actions/runs/48540840014)はcommit 8645036に対するUbuntu/macOS/Windowsの3 Node jobとPowerShell migration referenceがすべて失敗。ローカルHEAD 28469ca6とは一致せず、現行ツリーのremote受け入れを示さない。`pwsh -File .\tests\run_tests.ps1`は370成功・22失敗を再現。失敗には廃止設定・旧launcher/WPF資産期待のほか、旧PowerShell契約と現在のrole input schema不一致がある。本計画にremote sourceのrun URLを記録し、ローカル検証成功とremote未受け入れを混同しない。標準`dist/`実行ファイルを既定プロファイル・追加引数なしで起動し、ウィンドウハンドル／タイトルを確認後、CloseMainWindowでexit 0を確認した。packaged GUI smokeも同じ標準exeで397 checksを完走したため優先項目2は検証済みとする。利用者本人のExplorer操作による再現確認は別途未実施。

### 2026-12-15 追加検証: LTC-0194

- packaged GUI smokeの成功条件へ最新依頼の再生成を追加し、同一依頼IDと既存回答候補を保ったまま新候補が追加される画面操作結果を必須化した。Application／Storeのrollback testとRenderer操作契約に加え、実GUIでの保存読戻しまで要求する。
- packaged smokeはwin32-x64、Electron 45.6.1で397 checks成功。既存conversationを使った最新依頼のコンテキストメニュー操作、再生成中／完了状態、候補履歴の確認を含む。Project／Sessionプロフィール操作は全11条件成功。packaged smoke実行後のGUID一時配布物と合成証跡cleanupも成功した。
- 通常suiteは406 files / 2130 tests（2125成功、5 skipped、0失敗）。これによりLTC-0194をcoveredへ更新。crosswalkはcovered 272・partial 105・retired 15・unreviewed 0となり、優先項目2からLTC-0194を除外した。次に残る優先項目2ではLTC-0203の実GUI時刻表示とUTC値維持の確認を調査する。

### 2026-12-15 追加検証: LTC-0326

- 英語localeのProject/Session作業プロフィールメニュー操作について、GUI smoke要約に個別の表示・ローカライズ・選択保存・永続読戻し・既定状態への復元結果を出し、各結果が揃わなければpackaged smokeを失敗させるようにした。要約と必須判定の回帰テストを追加し、失敗を確認してから実装した。
- 通常suiteは406 files / 2129 tests（2124成功、5 skipped、0失敗）。packaged Electron GUI smokeはwin32-x64、Electron 45.6.1で397 checks成功。Project menuは5条件、Session menuは6条件すべてtrue、English locale全体もpass。GUI smokeは実パッケージUIを操作し保存APIから読戻しを検証した。GUID付き一時配布物は所有確認後に削除され、証跡pruneも成功した。
- これによりLTC-0326をcoveredへ更新し、crosswalkはcovered 271・partial 106・retired 15・unreviewed 0。優先項目2の割当一覧からLTC-0326を除外した。GitHub runtime取得を含む通常実行はDNS制限で失敗し、承認済み昇格実行で同じsmokeを完走した。

### 2026-12-15 旧PowerShell suite再監査

- `pwsh -File .\tests\run_tests.ps1`を再実行し、370成功・22失敗を再現した。失敗IDはLTC-0001、0023、0025、0026、0066、0123、0128、0162、0163、0177、0179、0181、0183、0184、0191、0242、0261、0345、0348、0375、0380、0381。
- 16件（LTC-0001、0023、0123、0128、0162、0163、0177、0179、0181、0183、0184、0191、0345、0375、0380、0381）は削除済み`koboldcpp-settings.json`またはElectron後の`config.json`階層・責務を旧PowerShell検査が前提にしている。5件（LTC-0025、0026、0242、0261、0348）は廃止済み独立GUI起動資産、PowerShell GUI entrypoint、旧診断配置、README分割構成を要求する。これらは現行製品欠陥と即断せず、Electron/Node側の置換testと旧CI参照を照合して個別にretireまたは現行参照へ更新する。
- LTC-0066の`required_artifact_actions`必須field欠落はPowerShell role-input経路から観測された。クロスウォークではNodeの契約testでcoveredだが、このPowerShell経路が今後もサポート対象か、旧CLI／Harnessとして削除対象かは未確定。関連するComposition root、CI lane、要求を照合するまで保留する。
- **受け入れ未達:** 旧PowerShell suiteは22失敗のままで、CI／旧entrypointの削除候補監査も未完了。失敗を無視する変更はせず、次は失敗IDごとに置換先test・実行経路・CI参照を表で対応づけ、LTC-0066の責務境界を判断する。

### 2026-12-15 LTC-0066旧suite fixture修正

- 旧suite失敗のLTC-0066を調査した結果、製品のrole入力射影ではなく、旧PowerShell契約testの`phaseInput` fixtureがExecutor schemaに追加された`required_artifact_actions`、`required_artifact_bullet_labels`、`required_artifact_bullet_count`、`required_artifact_bullets_per_heading`を省いていた。fixtureを現行schemaへ揃え、`required_artifact_actions`がExecutorへ正確に届く検査も追加した。
- `pwsh -File .\tests\run_tests.ps1 -NamePattern 'Role-specific inputs select only their contracted fields'`は1成功・0失敗・391 skip。更新した`tests/run_tests.ps1`はUTF-8 BOM付き。
- suite全体を再実行し371成功・21失敗を確認（前回370/22）。よってLTC-0066の失敗は解消したが、残る21件の旧設定・廃止GUI・資料期待は未解消。旧PowerShell suiteは引き続き失敗状態であり、優先項目5を完了扱いにしない。

### 2026-12-15 旧PowerShell/WPF suite再監査の続き

- `pwsh -File .\tests\run_tests.ps1`の全392 caseを再実行し、372成功・20失敗を確認した。失敗のうち、診断scriptへ廃止済み`--log-path`引数を要求する契約testを、統合JSONL resolverと追加引数拒否の現行仕様に合わせて更新した。また`Start-AtaraxiaGui.ps1`へWindows PowerShell互換のUTF-8 BOMを追加した。両方の専用testは個別に成功。
- 上記変更後に全suiteを再実行し、374成功・18失敗。残る18件は、旧`koboldcpp-settings.json`前提（7件、LTC-0023/0123/0128/0162/0163/0191/0345）、旧GUI/launcher資産・README配置（3件、LTC-0025/0261/0348）、Electron後の`gui`/`integrations`階層をルート直下に探す期待（8件、LTC-0177/0179/0181/0183/0184/0375/0380/0381）に分類した。ここでの分類は旧suite上の失敗件数であり、製品不具合・廃止の結論ではない。各test_refの現行置換test、対象コードが現行のサポート経路か、CI参照を確認してから個別に更新またはretireする。
- 変更後の完全な旧suiteは依然18件失敗しており、優先項目5の受け入れ未達。次は18件のタイトルとcrosswalkを対応づけ、現在も保守対象のPowerShell agent runtimeと、利用者指示で廃止された旧GUI/設定契約を分ける。remote runは現ワークツリーと同期しておらず再実行できていない。
- PowerShell suite編集後に`source_line`が後続caseとずれたため、392件のcase名を照合してcrosswalkの行番号を同期し直した。crosswalk Node test 7件が成功。`npm run test:all`は406 files / 2130 tests（2125成功、5 skipped、0失敗）で成功した。リンク専用suiteは本変更で対象fixture操作を変えていないため未実行。GUIソース・依存・アセットに変更がないため配布ビルドは不要。
- LTC-0109 Reporter Markdown完結性: 修正前はReporterが閉じていないinline codeとfenceを含む回答を返せることを回帰テストで確認した。共有Markdown parserにコード記法完結性の純粋検査を追加し、Reporter応答検証で不完全な記法を拒否して既存retry機構へ返し、完結例は受理する。代表的な未完了inline code・backtick fence・tilde fence、複数行inline code、閉じたfence内のbacktickを検証した。全通常suiteは407 files / 2133 tests（2128成功、5 skipped、0失敗）、crosswalk・資料関連suiteは13件成功。crosswalk LTC-0109をcoveredへ更新し、covered 273・partial 104となった。`npm run package:desktop`の初回取得はDNS制限で失敗したが、同じElectron 45.6.1の`node_modules/electron/dist`をローカルZIP cacheへ作成し、`ATARAXIA_ELECTRON_ZIP_DIRECTORY`と`ATARAXIA_PACKAGE_OVERWRITE=1`を指定して再実行し成功した。標準成果物`dist/electron-windows-x64/Ataraxia-win32-x64/Ataraxia.exe`と`resources/app.asar`を更新した（Electron 45.6.1、win32-x64）。配布版のGUI起動smokeはこの変更では実行していない。
- LTC-0109 Reporter Markdown完結性: 修正前はReporterが閉じていないinline codeとfenceを含む回答を返せることを回帰テストで確認した。共有Markdown parserにコード記法完結性の純粋検査を追加し、Reporter応答検証で不完全な記法を拒否して既存retry機構へ返し、完結例は受理する。代表的な未完了inline code・backtick fence・tilde fence、複数行inline code、閉じたfence内のbacktickを検証した。crosswalk LTC-0109をcoveredへ更新し、covered 273・partial 104となった。
- LTC-0001依存source監査: 追跡対象の261個の`src/**/*.js`を静的な相対import走査とsuite mappingで照合した。253件はtestから直接importされ、2件はtest依存を通じて参照される。直接test importが見つからないElectron／Composition入口6件も、いずれもcatalogの明示`source_tests` mappingと対応する構造・統合testを持ち、261件すべてが変更時suiteを選択する。静的走査は文字列で`readFile`する契約testや実行時に構築するimportを検出できないため、依存網羅完了の根拠にはせず、LTC-0001はpartialを維持する。
- LTC-0121検証拒否診断: 役割出力の検証段階（JSON応答、schema、role summary、Reporter回答／Markdown、role contract、workflow policy）とretry試行番号だけをPrompt Inspection eventへ記録し、error message・retry feedback・ユーザー本文をイベントへ含めない。Domain capture側でイベントkeyをallowlistし、未分類fieldを拒否する。Application、capture、formatter、domain validationを含む専用suite 5件成功。ReporterのSecurity Reviewer証拠不足と検証範囲超過を異なるcategoryに分ける分類は残るためLTC-0121はpartial。全通常suiteは407 files / 2135 tests（2130成功、5 skipped、0失敗）。READMEと`SPECIFICATION.md`を更新した。
- 配布確認: `npm run package:desktop`はローカルElectron 45.6.1 runtime ZIP cacheを使い、標準のwin32-x64出力先への上書きに成功した。`npm run smoke:packaged-electron`は一時パッケージ化まで成功したが、Electron GUI smokeは2147483651（0x80000003）で終了し、GUI表示受け入れは未確認。所有GUID一時配布物はcleanup済みで、`dist/electron-windows-x64/Ataraxia-win32-x64/Ataraxia.exe`と`resources/app.asar`は更新済み。
- 2026-12-15 LTC-0145関連検索取消の継続: ダイアログ送信ごとのUUIDをPreload/Main IPCへ渡し、信頼済みRendererの取消IPCがMainのAbortControllerを中断するようにした。Rendererのダイアログ`close`イベント（閉じるボタン・Escapeを含む）から取消し、Embedding Portは操作信号と30秒timeoutを合成し、取消済み要求の後続batch・結果順位付けを止める。Mainは成功・失敗・取消の各終了経路で操作IDをfinallyから解放し、Window dispose時も進行中要求を中断する。調査中にElectron Composition rootのラッパーが第3引数のsignalを落とす問題を発見し、optionsをEmbedding Portまで転送する回帰検査を追加した。Application、Transport、IPC、Preload、Composition root、Renderer close経路の関連63件が成功。通常suite全体は407 files / 2138 tests（2133成功、5 skipped、0失敗）。最終`npm run smoke:electron`は2147483651（0x80000003）で225 ms後に終了し、Renderer closeからEmbedding fetch abortまでの実GUI確認は未達。LTC-0145はpartialのままとし、再開条件は同じGUI smokeが対話可能なWindowsデスクトップで起動し、関連検索の途中取消と後続操作への復帰を確認すること。GUI受け入れsmokeが失敗したため、`package:desktop`による配布更新は実施していない。
- 2026-12-15 LTC-0201保存メタデータ契約: 修正前に、保存済み`response_refinement`と`model_comparison`の既知metadata項目のうち`elapsed_ms`以外は`validateConversation`で再検証されず、不正なprotocol、profile識別子、model ID、source candidate ID、prompt hashを読み戻せることを回帰テストで再現した。既知operationごとに全fieldの型・許容protocol・文字長・hash/ID形式・elapsed上限を検査し、作成時と保存済みデータ検証で共通の検査を使う。未知の拡張metadataは保持する。JSONとJSONL exportで両operationの全fieldが同一値で再現される回帰testを追加し、LTC-0201をcoveredへ更新した。crosswalkは392件中covered 274、partial 103、retired 15、unreviewed 0。関連test 51件、通常suite 407 files / 2140 tests（2135成功、5 skipped、0失敗）、旧PowerShell/WPF基準suite 392成功・0失敗。全必須test成功後、Electron 45.6.1 win32-x64を`ATARAXIA_PACKAGE_OVERWRITE=1`で標準`dist/electron-windows-x64/Ataraxia-win32-x64`へ再packageし、`Ataraxia.exe`と`resources/app.asar`の更新を確認した。GUI見た目・操作コードは今回変更していないため、GUI smokeは未実行。
- 2026-12-15 継続検証: `npm run test:all`は407 files / 2140 tests（2135成功、5 skipped、0失敗）、`pwsh -File .\tests\run_tests.ps1`は392成功・0失敗。`tests-node/electron/project-session-row-contract.test.js`は6件成功し、プロジェクトアコーディオン全体の枠線・影を通常、hover、active、focus、disabled状態で無効化する共有CSS規則が共通ボタン規則より後から適用される契約を確認した。全必須suite成功後、ローカルElectron 45.6.1 runtime ZIPを使い、標準出力先`dist/electron-windows-x64/Ataraxia-win32-x64`を上書きpackageした。`Ataraxia.exe`（250,806,784 bytes）と`resources/app.asar`（213,644,912 bytes）の更新を確認。Electron GUIの実起動・表示受け入れはこの検証では実施していないため、計画のGUI・移行・CI・実モデル評価項目は未完了のまま維持する。
- 2026-12-15 Security Reviewer要約整合性: 修正前は、`risk_level=critical`でも`role_text`と`result`が重大リスクを否定する出力をNode実行経路が受理した。Domainの純粋関数で日本語・英語の既知否定表現を拒否し、両要約に重大度ラベルがない場合は設定言語に合わせて`role_text`を補う。再試行前の拒否経路、変更しない入力、既存ラベル、lowの非対象をDomain/Role Execution両層で検証した。専用test 4件とApplication統合testを追加し、旧PowerShellのLTC-0094/0095をcoveredへ移し、crosswalkを392件中covered 276、partial 101、retired 15、unreviewed 0へ更新した。文字列規則は列挙した英日表現の矛盾検出に限り、一般の意味矛盾を保証しない。
- 2026-12-15 packaged GUI再受け入れ: `npm run smoke:packaged-electron`の初回実行はElectron Packagerが`github.com`を名前解決できず（`ENOTFOUND`）runtime ZIP取得で停止した。同じElectron 45.6.1のローカルruntime ZIPを指定して再実行すると、所有GUID付き一時配布物のpackageは成功したが、Electron GUIプロセスは2147483651（0x80000003）で8406 ms後に終了し、GUI smokeはexit 1となった。一時配布物は所有確認済みのcleanupで削除され、証跡pruneも成功した。したがって標準出力先へのビルド成功は確認済みだが、このホストでの現行GUI起動・表示受け入れは未達。再開には対話可能なWindowsデスクトップで同じ配布smokeを完走させる必要がある。
- 2026-12-15 LTC-0094/0095 Security Reviewer要約整合性: Role Executionで構造化`risk_level=high|critical`と`role_text`／`result`の既知英日否定表現を照合し、矛盾時は検証拒否から再試行へ戻す。両要約に重大度が現れない場合だけ、出力言語の重大度を`role_text`へ補うDomain処理を追加した。修正前の矛盾受理を統合testで再現し、Domain正常・境界条件testと合わせ36件、crosswalk整合性testを含む43件成功。通常suiteは408 files / 2144 tests（2139成功、5 skipped、0失敗）で成功。crosswalkを392件中covered 276、partial 101、retired 15、unreviewed 0へ更新。`git diff --check`と追加Domain/Applicationの`node --check`成功後、Electron 45.6.1 win32-x64を標準出力先へ上書きpackageし、`Ataraxia.exe`と`resources/app.asar`の更新を確認した。文字列規則は既知の表現に限るため意味的一般性は未達。GUI起動確認は本ホストでの再現済み0x80000003制約により未実施。
- 2026-12-15 LTC-0258 Composer Ctrl+Enter移行: 旧suiteは入力条件を判定するだけで、Electronのdocument keydownからフォーム送信までを検証していなかった。イベント処理を`src/electron/composer-keyboard-shortcut.js`へ切り出し、主要・拡大Composerの合成KeyboardEventを使うheadless操作testを追加。Ctrl+Enterだけを送信し、Shift/Alt/Meta併用・IME変換中は送信しないこと、拡大欄の本文を送信前に主要欄へ写すこと、実document listenerがadapterへイベントを渡すことを確認する。テストsuite catalogと仕様を更新し、LTC-0258へheadless testと`npm run smoke:electron`の既存`ctrlEnterKeyboardSubmit` gateを対応付けたが、実GUI gateはまだ通過していないためpartialを維持する。修正前testはadapter未実装で失敗。gui-conversation suite 11 files / 44 testsと通常suite 409 files / 2146 tests（2141成功、5 skipped、0失敗）が成功し、Electron 45.6.1を標準配布先へ上書きpackageした。現行`npm run smoke:electron`は222 msで2147483651（0x80000003）、標準出力なしで終了。Windows Application event logの読取は通常権限で`Unauthorized operation`となったため、現時点で製品クラッシュと実行ホスト制約を区別する根拠がない。 |
- 2026-12-15 LTC-0230監査更新: `Conversation regeneration validates the latest unchanged user query before sending`をDomain/UI文字列照合だけでなく、現行のApplication・Renderer操作testへ再対応した。Applicationは対象entryが最新のcompleted queryで、依頼IDと本文が保存状態に一致することを検証し、古いentry、本文変更、未完了entryを拒否する。拒否caseでは会話更新、snapshot restore、workflow送信が一度も呼ばれない。Renderer testはメニューを最新完了依頼と復元可能snapshotがある場合だけ表示し、依頼ID・expectedBodyをApplicationへ渡すことを検証する。このためLTC-0230をcoveredへ更新し、旧参照を置換。crosswalkは392件中covered 277、partial 100、retired 15、unreviewed 0。実GUIでのregenerationは別途既存`conversationQueryRegeneration` smoke gateに対応しており、全体GUI smokeがホスト制約で未完了の状態を継続する。
- 2026-12-15 LTC-0232とプロジェクトボタン枠線の確認: プロジェクト全幅アコーディオンボタンは共通button規則より後のCSSで通常・hover・active・focus・disabledすべての枠線と影を消しており、`project-session-row-contract.test.js`で状態と適用順を固定済み。対象testは6件成功。会話Rendererに履歴の各ユーザー依頼へ分岐アイコンを置き、ローカライズされたaccessible label／tooltipと正確なentry indexを持つことを確認するtestを追加した。新しいテストを含む`npm run test:all`は409 files / 2147 tests（2142成功、5 skipped、0失敗）。LTC-0232はStoreのsnapshot隔離、Rendererの分岐操作表示、branch map契約まで根拠を拡張したが、実画面でのクリックからIPC・新Session選択までとGUI smokeは未確認のためpartialを維持する。配布対象ソースの変更はなく、distは更新していない。
- LTC-0232の現行GUI smokeを精査し、合成履歴依頼の分岐buttonをクリックしてSession作成を待ち、永続化後に親Session ID・workspace/taskコピー・指定依頼までの会話切り詰めを照合する内容を確認した。これらの操作・保存ゲートを正本crosswalkから参照し、契約testで欠落を検知するようにした。専用test 2件が成功。実GUI smokeが現在のホストで失敗しているため実操作の証拠は未取得であり、LTC-0232はpartialのまま。
- 2026-12-15 LTC-0001依存監査: 静的依存監査を追加し、相対ESM import、literal dynamic import、CommonJS requireの依存先解決とNode test import graphからの到達を確認する。到達できないElectron entrypoint等はfocused test mappingの存在を要求する。`src/`の264 JavaScript moduleはすべてテスト到達または個別mappingに分類され、`src/`・`scripts/`側で未解決の相対依存は0件。fixtureのspecifier抽出、拡張子解決、孤立moduleを明示mappingなしで検出する3件が成功。変更path選択では監査自身のtest-infrastructure suiteだけを選び、通常suiteは409 files / 2150 tests（2145成功、5 skipped、0失敗）。
- 2026-12-15 LTC-0001動的loader監査: `src/`・`scripts/`内の`import()`と`require()`がliteral specifier以外を受け取る箇所を検出する検査を追加した。変数specifier、式で組み立てたspecifierを検出するfixture testを通し、現行sourceには該当loaderがないことを確認。crosswalkへ回帰testを対応付けた。通常suiteは409 files / 2151 tests（2146成功、5 skipped、0失敗）。HTML/CSS/JSON等の非JavaScript資産参照と旧基盤参照の網羅監査は未完了のためLTC-0001をpartialのまま維持する。
- 2026-12-15 LTC-0001追跡非JavaScript資産のsuite所有監査: 監査testが作業環境のignored `configs/config.json`まで候補に含めて失敗することを確認した。このファイルはGit追跡外であり内容を読まず、監査候補をGit追跡中の`assets/`・`configs/`・`data/`・`locales/`に限定した。既知の利用資産は消費側testへ対応し、製品入力ではない追跡資産はcatalogで明示除外されることを検査する。変更前に再現した個人設定混入による失敗を修正し、Node suite選択・crosswalk関連12件、`npm run test:all`（409 files / 2153 tests、2148成功、5 skipped、0失敗）、`pwsh -File .\tests\run_tests.ps1`（392成功、0失敗。hidden STA含む）が成功した。これは指定ディレクトリの追跡資産分類の根拠であり、LTC-0001のHTML/CSS/JSON参照網羅、旧基盤参照、実行時依存網羅を完了扱いにするものではない。
- 2026-12-15 LTC-0001 HTML/CSS参照監査: 追跡中のHTML `src`/`href`とCSS `url()`からローカル参照を抽出し、Git追跡ファイル内に参照先が存在することを検査する。HTTP/スキーム付き、フラグメント、data URIはローカルファイルとして解決しない。現行の全追跡HTML/CSSを走査し、src配下のHTML/CSS変更が製品契約suiteを選択することも確認する。JSON内の`*_path`ファイル参照もBOM対応で検査し、API pathやローカライズ文面を資産と誤認しない境界を追加した。実装後は関連15件と`npm run test:all`（409 files / 2157 tests、2152成功、5 skipped、0失敗）が成功した。JSONの非`*_path`参照、旧基盤参照、computed/runtime依存の網羅は未完了のためLTC-0001をpartial維持。
- 2026-12-15 REQ-016 role_contracts_path反映: Node runtimeがGUIで保存可能な`role_contracts_path`を無視して同梱role catalogを固定読込していた。設定fileディレクトリ基準で相対pathを解決し、設定先のENOENT時だけ同梱`configs/role-contracts.json`へfallbackするComposition Adapterを追加。EACCES等の他の失敗はそのまま拒否する。helperの指定path・missing fallback・権限拒否とNode runtimeからSession Storeへの受渡しをtestし、関連19件、application suite 76 files / 494 tests（491成功、3 skipped、0失敗）、通常suite 410 files / 2161 tests（2156成功、5 skipped、0失敗）が成功した。`README.md`と`SPECIFICATION.md`へ相対path、fallback、再起動適用を記載。必須suite後にElectron 45.6.1 win32-x64を標準`dist/electron-windows-x64/Ataraxia-win32-x64`へ上書きし、`Ataraxia.exe` 250,806,784 bytesと`resources/app.asar` 213,365,693 bytesを更新した。更新後の`npm run smoke:electron`は2147483651（0x80000003）、222 msで子stdoutなしのまま終了し、実画面・設定切替は未確認。REQ-016の残る設定項目全体の反映監査と現行GUI受け入れは未完了。
- 2026-12-15 REQ-016 KoboldCpp leaf監査: `application-config-ui-coverage.test.js`がKoboldCpp leafを網羅的に照合せず、`model-settings-form`の存在だけで全項目をcoveredへ追加することを確認した。GUI/runtime参照を検索し、`paths.install_directory`、`paths.executable`、`startup_parameters`、`release_tag`、`sha256`に専用の編集経路がなく、Electron runtimeのインストール先が`userData/runtime/koboldcpp`へ固定されていることを確認。これらの設定項目がGUI編集・保存・実動作に反映される縦切り実装とleaf別回帰testが残る。既存の弱いcoverage assertionはREQ-016の受け入れ証拠として数えない。
- 2026-12-15 REQ-016 KoboldCpp設定leaf接続: 失敗するleaf別GUI coverageと設定配列更新testを先に追加し、接続profile画面のない5項目へ専用編集欄を追加した。`startup_parameters`だけ汎用設定setで受け入れ、flag名・予約flag・重複・primitive値を検証し、他のJSON配列は従来どおり専用editorに限定。設定変更後に再起動を予約する。Compositionへ相対・絶対path解決と安全な既存実行ファイル選択を追加し、設定済みpathが欠落する場合だけbuild名へのfallbackを許し、検査permission errorは伝播させる。KoboldCpp install directoryをconfig設定から解決し、検証済みrelease tag/SHA-256をconfigへ保存する。active profileの選択・編集後に`server` fallback値を同期し、既定configの各leafに編集経路があることを明示mapで検査する。日本語・英語labelを検索可能にし、README/仕様へpath基準と適用時期を記述。回帰suiteと通常suite（411 files / 2168 tests、2163成功、5 skipped、失敗0）は成功。更新後Electron GUI smokeは0x80000003で216 ms後に終了し、設定画面からの実操作・保存後の再起動は未確認。配布buildはGUIゲート未達のため更新していない。残りは対話Windows desktopで設定編集・再起動・初期化を含むGUI受け入れ。
- 2026-12-15 legacy GUI integration再監査: `pwsh -File .\tests\run_tests.ps1 -GuiIntegration`は394成功・3失敗。失敗は旧WPF launcherの再起動試験が廃止済み`mcp_servers`階層を使う、旧launcher異常終了試験が削除済みルート`Ataraxia.exe`を起動しようとする、プリセット名入力のWPF dialog試験が`TimerObserved=True`となる3件。最初の2件は現行Electron UIの不具合を示さず、旧テスト資産の移行・廃止判断が必要。3件目は現行のWPF STA suiteでは再現せず、対話画面での追加調査が必要。Electron GUI smokeも0x80000003で失敗したため、現在変更したGUIの統合受け入れと標準配布物更新は保留。
- 2026-12-15 LTC-0001 JSON path分類の追補: 既存の分類回帰testを再実行した際、`koboldcpp.paths.model_directory`の拡張子なし値`models`もdirectory参照として抽出されることが判明した。これは同梱資産ではなく、`config.json`の位置を基準に解決するruntime user-data directoryである。期待値と分類説明を更新し、LTC-0001の拡張子なし参照、runtimeで組み立てるpath、旧基盤依存網羅は残す。
- 2026-12-15 LTC-0001 JSON path分類回帰: `locales/en.json`の`gui_working_directory`文言までdirectory pathと誤認する境界を特定した。`paths`配下の拡張子なしdirectory設定とslashを含む明示directoryだけを抽出し、画面文言は除外する。BOM JSON fixtureに`model_directory: models`と`gui_working_directory: Working directory`を加え、前者のみを検出することを固定。crosswalk/classification suite 15件成功、`npm run test:all`は411 files / 2168 tests（2163成功、5 skipped、失敗0）、`git diff --check`成功。LTC-0001のextensionless path/runtime構築・旧基盤依存の全域監査は未完了。
- 2026-12-15 GUI受け入れ再試行: 現行作業ツリーで`npm run smoke:electron`を実行したが、Electron childは2147483651（0x80000003）、218 ms、標準出力なしで終了した。smoke runnerのGUID付き合成証跡cleanupは成功。GUIゲートは未通過のため配布buildは実行しない。再開条件は対話可能なWindows desktopでの起動・可視画面確認。
- 2026-12-15 LTC-0334: turn snapshot復元で、capture時点のProject既定profile ID/snapshotを保存し、復元前にSessionとProject双方のprofileを変更しても当時のProject profileをSessionへ戻すことを専用回帰testで確認した。crosswalkをcoveredへ更新し、優先項目3のpartial一覧から除外した。最終確認は通常suite 411 files / 2168 tests（2163成功、5 skipped、失敗0）、リンクsuite 4 files / 5 tests成功、crosswalk 392件中covered 278・partial 99・retired 15・unreviewed 0。所有マーカー付きGUID一時fixture cleanup成功。
- 2026-12-15 旧PowerShell/WPF基準suite再検証: 現行ツリーで`pwsh -File .\tests\run_tests.ps1`を再実行し、392件成功・0失敗を確認した。hidden STA WPF interaction testsも画面を表示せず完走した。この結果は過去の370成功・22失敗記録を置き換える現状根拠である。旧suiteの受け入れはローカルWindowsのみであり、remote CI、macOS/Linux、通常権限GUIの受け入れは別途未完了。
- 2026-12-15 CI現状照合: GitHub Actions一覧で最新の公開runが依然#3（2026-12-10、commit 8645036）であることを確認した。同runではUbuntu/macOS/Windowsの`Run platform-independent contracts`とPowerShell migration laneの全4jobが失敗し、remote annotationsは旧actions v4を示す。現行local HEAD 28469ca6およびworkflowのv7 action参照とは異なるため、現行作業のCI受け入れ根拠にしない。現行workflowを公開remoteで再実行する操作は未実施。
- 2026-12-15 Electron Node suite再検証: `npm run test:electron-node`を現行作業ツリーで実行し、411 files / 2168 tests（2163成功、5 skipped、失敗0）を確認した。suite終了後、証跡prunerがGUID付き一時証跡を所有規則に従ってcleanupした。これはElectron同梱Node runtimeでのsuite根拠であり、Electron GUI smokeは別に0x80000003で起動前終了しているためGUI表示受け入れの代用にはしない。
- 2026-12-15 LTC-0001変更パス選択修正: `npm run smoke:command`の初回実行で、PowerShell側のsuiteへ割当済みの`scripts/Initialize-KoboldCpp.ps1`がNode変更選択器では未分類となる実障害を再現した。test-firstで任意root配下の拡張子付き非Node source ruleと、全136 PowerShell sourceが旧suiteに割当済みかつNode選択結果を持たないことを追加し、`tests-node/test-suites.json`で`scripts/**/*.ps1`を明示分類した。focused suite 21件成功後、再実行した`npm run smoke:command`はpassとなり、差分に応じたNode suite 1077 tests（1074成功、3 skipped、失敗0）を実行した。Node CLI、session lock、Executor process、legacy project migration smokeも成功し、各GUID証跡・合成領域のcleanupを確認。通常suiteとElectron Node suiteは各411 files / 2169 tests（2164成功、5 skipped、失敗0）。loopbackを使うsmokeは権限分離規則に従い未実行。
- 2026-12-15 優先項目5の実行境界監査: npm manifest、Electron bootstrap、製品JavaScript、Windows migration reference workflowを照合した。通常起動は`electron .`から`src/electron/bootstrap.js`へ入り、現行製品JavaScriptにPowerShell/WPFの実行参照はない。`pwsh`で旧suiteとWindows PowerShell 5.1互換suiteを起動する参照はWindows専用migration reference laneに限られ、過去の契約との比較に使われている。関連するpackage entrypoint/runtime boundary test 17件成功。これは製品runtimeの境界を示す証拠であり、`scripts/`配下の旧実装やWPF XAMLを機能別に削除可能と判定したものではない。CI lane、旧suiteのcase、現行Node/Electron置換先の突合と削除可否のレビューは残る。
- 2026-12-15 LTC-0145 GUI取消経路の受け入れgate: 既存smokeは関連会話検索が完了した後にdialogを閉じており、処理中のclose操作からRenderer・IPC・Embedding transportの取消までを検証していなかった。test-firstでgateを追加し、合成Embedding通信が開始した後にdialog closeボタンを押し、transportのAbortSignalが実際にabortされたことを必須化した。関連smoke/report/parser test 71件、通常suite 411 files / 2170 tests（2165成功、5 skipped、失敗0）、昇格実行のリンク専用suite 4 files / 5 tests成功。`npm run smoke:electron`は2147483651（0x80000003）、219 ms、子stdoutなしで失敗し、追加操作は未確認。GUI gate未達のため標準`dist/`への配布buildは実行していない。LTC-0145はpartialを維持し、対話可能Windows desktopでのsmoke成功を再開条件とする。
- 2026-12-15 LTC-0145 packaged GUI再試行: GitHub DNS制限でruntime ZIP取得に失敗した後、既存のElectron 45.6.1 ZIP cacheを指定し、一時GUID配布物の作成は成功した。packaged GUI childも2147483651（0x80000003）で終了し、追加のcancel gateを含む表示操作は未実行。テストrunnerは一時配布物・証跡を所有確認後に削除し、`dist/`には標準の`electron-windows-x64`だけが残ることを確認した。現GUI環境では受け入れ不能のため標準配布先を更新していない。

- 2026-12-15 LTC-0262旧基盤整理: Windows PowerShell 5.1互換wrapperは削除済みroot `Ataraxia.exe` と廃止済み設定を参照していた。ユーザー指定に従いwrapperと互換suiteを削除し、CIはPowerShell 7移行参照だけに変更した。削除ファイルが差分テスト選択を壊すことを `smoke:command` で再現し、廃止パスを明示分類して再実行に成功。旧PowerShell suiteは392/392成功。
- 2026-12-15 LTC-0093: Plannerの最新成功基準をVerifierへID付きで渡し、証拠の欠落・重複・未知IDを拒否する契約を追加。実ロール入力投影、プロンプト解決、DomainとApplicationの回帰を確認した。IDの対応は意味的正確さを証明せず、Plannerを使わない自由記述基準も残るためpartialを維持する。
- 2026-12-15 Windows GUI再検証: 許可済み対話デスクトップ環境で、固定Window寸法に依存した200% viewportが444×271となり、必要な443×269を満たさないことを再現した。実測に基づく校正を追加した。Session hoverは非同期取得後の座標が対象に当たらず失敗したため、Window復元後に再配置しhit testした座標を使用する。source GUI smokeは81,068 msで成功。LTC-0145の検索中取消gateを含む。
- 2026-12-15 配布と検証: 通常suiteとElectron同梱Node suiteは各413 files / 2178 tests（2173成功、5 skipped、失敗0）、リンク専用suiteは5成功。Windowsで9件の合成loopback smoke、command・CLI・session lock・Executor・旧移行・MCP stdio smoke、safeStorageとruntime smokeが成功。既存Electron 45.6.1からGUID付き一時ZIPを作成し、`ATARAXIA_PACKAGE_OVERWRITE=1` で標準 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。一時ZIPは所有確認後に削除。標準実行ファイルを指定したGUI smokeは81,834 msで成功した。Node 24、他OS、remote CI、実モデルとnative pickerの実操作は未確認。

- 2026-12-15追加検証: プロジェクトボタンの全状態で枠線・影を無効にし、行のホバー背景を維持した。Windows source・標準配布版GUI smokeは各402 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。旧PowerShellの検証基準入力を現行契約と揃え、旧保留集合の撤回を検査した。旧suite 392成功、Node通常suite 420 files / 2245 tests（2240成功、5 skipped）、リンク専用5件成功。独立保留評価、実モデル、通常ユーザーの独立起動とnative picker操作は引き続き未確認。各条件が整った際に対応する統合検証を再開する。

- 2026-12-15 LTC-0131: 会話を直近40件から20件ずつ表示する。105件の合成履歴で元インデックスと追加時のスクロール位置をWindows source・標準配布版の実GUIで確認し、coveredへ更新した。通常suite 420 files / 2247 tests（2242成功、5 skipped）、リンク専用5件、Electron Node suite同数が成功。Electron 45.6.1 win32-x64標準配布先を更新し、配布GUI smoke 402 checksが成功。

- 2026-12-15 LTC-0129: 保存されたタスクの段階表示名をロール履歴の見出しへ反映し、最後の完了結果を初期展開する。報告者の要約と最終回答を展開本文に含め、独立した回答本文とトークン計測対象も検証した。Windows source・標準配布版GUI smokeで保存内容とMarkdown描画後の本文・見出し・展開状態が一致したためcoveredへ更新した。通常suite 420 files / 2248 tests（2243成功、5 skipped）、リンク専用5件成功。Electron 45.6.1 win32-x64標準配布先を更新し、配布GUI smoke 402 checks成功。

- 2026-12-15 LTC-0140: 通常画面と英語画面で検索欄のポインター進入・退出を実行し、共有Tooltip全文が現在のlocale正本と一致すること、`aria-describedby`が元に戻ることを確認した。Windows source・標準配布版GUI smokeが成功したためcoveredへ更新した。通常suite 420 files / 2248 tests（2243成功、5 skipped）、リンク専用5件成功。Electron 45.6.1 win32-x64標準配布先を更新した。

### 2026-12-15 会話表示の移行検証

- LTC-0177/0179/0181/0183: Windows GUIで設定保存・復元後の合成会話本文の文字サイズと幅を実測した。設定タブの遷移時間と、実会話描画処理による自動追従のスクロール位置・動作種別を確認し、coveredへ更新した。
- LTC-0186/0193/0203: 数値入力9欄の上下限・step・復元、会話の右クリック編集・保存・復元と回答履歴保持、会話とロール結果の端末タイムゾーン表示とUTC保存値保持を確認し、coveredへ更新した。
- 通常suite 420 files / 2249 tests（2244成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64のsource・標準配布版GUI smokeが成功し、Electron 45.6.1 win32-x64標準配布先を更新した。crosswalkはcovered 299・partial 78・retired 15。実モデル、他OS、remote CIの条件は未達のまま。

### 2026-12-15 モデル設定編集状態の検証

- LTC-0188: モデルパラメータの読込・編集・保存中・保存失敗を共有状態で追跡する。内蔵プリセットと未変更状態では上書きを無効にし、保存中の追加編集を保持する。実GUIで個人プリセットの編集、更新、保存値、再無効化を確認してcoveredへ更新した。
- 通常suite 421 files / 2252 tests（2247成功、5 skipped、失敗0）、リンク専用5件成功。Windows source・標準配布版GUI smokeとElectron 45.6.1 win32-x64配布ビルドが成功した。crosswalkはcovered 300・partial 77・retired 15。

- 2026-12-15 LTC-0001追補。createRequireを使う3ファイルとeval workerの1ファイルを実ソースから検出して分類する回帰を追加した。LM Studio SDKの環境変数・外部パッケージ、Electron同梱資産、旧tokenizer bridge、正規表現workerの境界を確認した。一般の実行時ファイル・プロセス参照と旧基盤依存の全域監査は残るためpartialを維持する。通常suite 421 files / 2254 tests（2249成功、5 skipped、失敗0）、リンク専用5件成功。

### 2026-12-15 取り込み回答候補の検証

- LTC-0213・0214をcoveredへ更新した。取り込み回答の右クリックメニューから候補を選択し、会話本文と選択IDだけを保存する。古い本文を基準にした操作と実行中の変更を拒否し、保存失敗時もロックを解放する。通常のsnapshot付き回答だけがセッション全体を再読込する。
- Windows source・標準配布版GUI smokeで取り込み候補の往復切替、表示・保存値、セッション再読込なしを確認した。snapshot付き回答の復元も既存ゲートで成功した。通常suiteは421 files / 2263 tests（2258成功、5 skipped、失敗0）、リンク専用5件成功。Electron 45.6.1 win32-x64標準配布先を更新し、配布GUIの403 checksが成功した。

### 2026-12-15 一時チャットとサイドチャットの検証

- LTC-0211・0212をcoveredへ更新した。Windows GUIで一時チャットとサイドチャットを開き、入力・応答・終了を確認した。サイドチャットには選択中の会話文脈がローカルモデル境界へ届く。
- GUI smoke専用の読取経路で、合成セッションのメタデータ、タスク、状態、会話のファイルハッシュを各操作の前後で比較した。ワークフロー実行数も不変だった。通常起動ではこの経路を登録しない。
- 通常suiteは421 files / 2264 tests（2259成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは各405 checks成功。標準配布先を更新した。crosswalkはcovered 304・partial 73・retired 15。

### 2026-12-15 復帰点確認の英語表示

- LTC-0215をcoveredへ更新した。日本語GUIで復帰点の作成・復元確認と取消・復元・削除を検証し、英語GUIで対象セッション名と復帰点名を含む確認文、操作ラベル、取消時の会話保持、削除結果を確認した。
- 初回の英語検証では会話未作成のセッションを選び、snapshot読込が失敗した。保存済み会話を持つ合成セッションを選び、操作後のポップオーバーを閉じるよう検証経路を修正した。失敗時には未操作の可視コントロールも報告する。
- 通常suite 421 files / 2265 tests（2260成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは405 checks成功。標準配布先を更新した。crosswalkはcovered 305・partial 72・retired 15。

### 2026-12-15 会話取込とロール結果の表示

- LTC-0161: Windows GUIで合成会話をプロジェクトへ取り込み、生成されたセッションを選択して名前・本文・選択状態を確認した。英語画面ではプロジェクトメニューの取込項目の表示を確認した。
- LTC-0228: 複数回答で過去のロール結果が展開されたままになる問題を修正した。最新のロール結果だけを展開し、依頼の見出しを省く。複数回答の回帰と実GUIの継続回答後の表示を検証した。
- 両項目をcoveredへ更新した。通常suiteは421 files / 2267 tests（2262成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは405 checks成功。標準配布先を更新した。crosswalkはcovered 307・partial 70・retired 15。

### 2026-12-15 子プロセス境界とテーマ保存失敗

- LTC-0001: 製品と配布スクリプトの`child_process` import・require・再exportを監査し、KoboldCpp、MCP、許可コマンド、プロセス終了、配布、Windows ACLの6境界を担当テストへ対応付けた。新しい境界は明示分類が必要。任意に組み立てるファイルパスと旧基盤依存の全域照合は残るためpartialを維持する。
- LTC-0243: テーマ保存失敗をMainの診断ログへ記録し、選択を最後の確定値へ戻す。保存中の重複操作を防ぎ、失敗時に描画とOS設定を変更しない。保存失敗を実GUIで注入し、通知・選択・描画・診断を確認してcoveredへ更新した。
- 保存済みモデルと空プロジェクトの起動、および実再起動での設定path保持・単一Window・終了をWindows GUI smokeで確認した。再起動は所有プロセスの停止とruntime解放を待つ。
- 通常suite 423 files / 2287 tests（2282成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは各410 checks成功。標準配布先を更新した。crosswalkはcovered 311・partial 66・retired 15。
- LTC-0244: 実HTMLのテーマ選択肢を実locale辞書で翻訳し、IDと英語ラベルを確認した。英語GUI smokeでも同じ選択肢を検査し、coveredへ更新した。
- LTC-0249: 非Reporter失敗の実GUI経路で、Executorが作成・変更・削除した3ファイルをVerifier失敗前に観測し、失敗後の全内容・journal・タスク・状態の復元と同一依頼の再試行を検査する。
- 最終検証は通常suite 423 files / 2289 tests（2284成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは各410 checks成功。標準配布先を更新した。crosswalkはcovered 313・partial 64・retired 15。

### 2026-12-15 ファイルシステム・通信境界の監査

LTC-0001の製品・配布スクリプトについて、`fs` import・require・再exportの16ファイルと、HTTP・DNS・ソケット・`globalThis.fetch`の13ファイルを分類し、担当テストを照合した。DomainとApplicationに直接の境界が追加された場合は監査が失敗する。文字列による静的検査には別名や動的生成を完全には追跡できない制約がある。実行時に組み立てる参照と旧基盤の依存照合は残るためpartialを維持する。

通常suiteは423 files / 2295 tests（2290成功、5 skipped、失敗0）、リンク専用5件成功。今回はテスト基盤と資料のみの変更で、製品配布物の再作成は不要とした。

- 2026-12-15 LTC-0257: 会話入力欄を内容に応じて伸縮し、最小3rem・最大10remとした。長文は内部スクロールし、消去時は縮小する。実GUIで1行・4行・30行・消去後の高さとスクロールを検証する。Windows Electron 45.6.1のGUI smokeは410 checks、失敗0。台帳をcovered 314、partial 63、retired 15に更新した。

- 2026-12-15 LTC-0255: ショートカットの画面遷移・検索／依頼フォーカス・設定切替・新規セッションをUI非依存のApplication操作へ整理した。保留プロジェクト優先、下書き取消後の無副作用、依存先不足の拒否を単体検証した。Windows GUI smokeの410 checksで検索・フォーカス・設定・新規作成・取消を確認し、coveredへ更新した。台帳はcovered 315、partial 62、retired 15。前項LTC-0257の標準配布版もWindows x64でGUI smoke 410 checks成功。

- 2026-12-15 LTC-0258/0269: Ctrl+Enterの実DOM送信gateがWindows GUI smokeで通過したためLTC-0258をcoveredへ更新した。組み込み13ロールのSVGを会話見出しへ接続し、未知ロールはアイコンなしとした。全ロールの対応ファイル・描画規則を単体検査し、実GUIでは再描画後のDOMからCSS maskとSVG decodeを確認した。LTC-0269をcoveredへ更新。台帳はcovered 317、partial 60、retired 15。

- 2026-12-15 LTC-0307/0308: 現行GUI smokeの候補選択・下書き挿入・未送信、および補完取消・古い候補拒否・編集後の追記のgateがWindowsソース版と配布版で成功した。既存のApplication／Domain testと対応付けてcoveredへ更新した。台帳はcovered 319、partial 58、retired 15。最新のWindows x64標準配布版はGUI smoke 410 checks成功。

- 2026-12-15 LTC-0296: TokenizerのHTTP本文を実Adapterと検査で共通生成し、SDK入力は別形式で表示する。合成HTTP Adapterで送信されたCompletion全本文・endpointとTokenizer全本文を、再試行時の温度変更を含め捕捉・整形結果と照合した。Windows source／標準配布GUI smoke、通常2,299件、リンク5件が成功。LTC-0296をcoveredへ更新した。実モデルへの通信はこの検証に含まない。

- 2026-12-15 LTC-0312: 保存済み回答を比較するモーダルを追加し、取消時は選択を維持し、確定時は現在の依頼・候補・snapshotを再検証する。候補の対象判定と実GUIの比較・取消・確定・復元を検証し、coveredへ更新した。
- 2026-12-15 LTC-0271: 英語GUIで別プロジェクトのセッションを作成し、元プロジェクトへ切り替えた際の選択表示と両プロジェクトの保存済みセッション所属を確認した。既存の一覧・作成・名前変更テストと合わせてcoveredへ更新した。台帳はcovered 322・partial 55・retired 15。通常suite 2,308件（2,303成功、5 skipped）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各411 checks成功し、標準配布先を更新した。

- 2026-12-15 LTC-0251: KoboldCpp起動出力を最大4,096文字の一時バッファで分類し、終了コードと既知の失敗理由だけをログ・信頼済みIPC・GUIへ渡す。状態再取得で失敗表示を上書きしない。未知出力の本文は保持しないため部分対応を維持する。未知障害を安全に調査できる診断方法の設計と検証が残る。合成プロセスと127.0.0.1の起動・停止・失敗回収、通常suite 2,313件（2,308成功、5 skipped）、リンク5件、Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smoke各412 checksが成功。標準配布先を更新した。実KoboldCpp・実モデルは未確認。

- 2026-12-15 LTC-0237: Electron起動時のスプラッシュ表示・省略指定・1,100 ms最低表示と、補助ウィンドウを活性化しない規則を追加した。Windows GUI smokeで画像の読込・寸法、主画面表示、再起動を検証しcoveredへ更新した。通常2,327件（2,322成功、5スキップ）、リンク5件成功。ソース版と一時配布版のGUI smokeは413チェック成功。標準配布版初回は副画面上のホバー入力が成立せず失敗したため、Electronの主画面IDを既定位置計算へ渡す修正を追加した。修正後のWindows x64標準Ataraxia.exeで413チェック成功。複数画面上の保存済み有効位置は保持する。

- 2026-12-15 LTC-0315追補: 実Electronの非表示Windowで終了拒否後の取消・破棄を検証した。確認応答は注入Portで選び、実際のOSダイアログの文言・既定ボタンは日本語・英語の契約テストで確認した。実OSダイアログの表示と利用者操作は未確認のためpartialを維持する。再起動の取消後に再起動予約が残る問題を修正し、終了確定時にだけ予約する。取消時の予約解除と実再起動を検証した。通常2,330件（2,325成功、5スキップ）、リンク5件成功。Windows x64 / Electron 45.6.1のソース版・一時配布版・標準Ataraxia.exeのGUI smokeは各414チェック成功。標準配布先を更新した。

### 2026-12-15 旧スクリプト構文と表示文言の監査

- LTC-0026: 残存するPowerShell資産のUTF-8 BOM欠落2件を修正した。旧suiteの構文検査をscripts・tests・toolsの下位ディレクトリまで拡張し、Node通常suiteでも追跡対象と未追跡のスクリプトのBOMを検査する。159ファイルの構文解析は失敗0、旧suiteは392件成功。LTC-0026をcoveredへ更新した。
- LTC-0256: 実HTMLの静的ツールチップも英語翻訳照合の対象に追加した。HTML実体参照を復号して照合する。旧WPFの中立ラベル・ツールチップ86キーを現行翻訳経路で解決し、書式引数を保持することも検査した。各ラベル・選択値の現行画面への結線対応は未完成のためpartialを維持する。
- 通常suiteは2,334件（2,329成功、5スキップ、失敗0）、リンク専用5件成功。台帳はcovered 325・partial 52・retired 15・unreviewed 0。現行Electronの製品コード変更はなく、配布物の再作成は不要。

### 2026-12-15 明示成果物と範囲付き制約

- LTC-0118: 参照元を変更対象として誤抽出する経路と、否定された変更を要求と扱う経路を再現した。明示操作と直接結び付くパス、列挙された対象、禁止操作を区別し、禁止操作はworkspace準備前に拒否する。
- 見出し番号の範囲を指定した箇条書きラベルを適用前・Verifier再検証で検査し、節ごとの証拠を生成する。追加見出しを含む場合も節境界を確認する。旧ケースに混在するReporterの未完了表示と根拠範囲の全条件は未照合のためpartialを維持する。
- 通常suite 2,339件（2,334成功、5スキップ）、リンク専用5件、127.0.0.1のCLIワークフローsmokeが成功した。Windows x64 / Electron 45.6.1のsource GUI smoke 414チェックと配布版smokeが成功し、標準配布先を更新した。実モデルの生成精度はこの合成検証の対象外。

### 2026-12-16 プロジェクト一覧の分岐表示

- LTC-0235の一覧を親の直後に子孫が並ぶ順序と深さで表示する。孤立・循環とアーカイブの分離を検証した。旧GUIの作成・切替・名前変更の補償失敗を含む操作契約の照合は継続する。
- 通常suite 2,412件（2,407成功、5スキップ）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・配布版GUI smokeは414チェック成功。

### 2026-12-16 プロジェクト検索下の余白

- 一覧に表示対象がない場合の最近セッション見出しと余白を整理した。検索で全項目が非表示になった場合は空の最近一覧を表示しない。読み込みエラーは表示する。
- 通常suite 2,413件（2,408成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・配布版GUI smokeは414チェック成功。標準配布先を更新した。

### 2026-12-16 プロジェクト名変更の実行保護

- LTC-0235向けに、名前変更の移動元・移動先でワークフローの排他を取得する。未復旧ジャーナル、リンク、特殊ファイルを含む移動元と既存の移動先を拒否する。旧GUIの補償失敗を含む全操作契約の照合は継続する。
- ファイル検査と移動の間の別プロセスによる操作は原子的に排他できていない。プロセス間の競合保証は未確認として残す。
- 通常suite 2,415件（2,410成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・配布版GUI smokeは414チェック成功。標準配布先を更新した。

### 2026-12-16 ロール結果スキーマの生成前検査

- LTC-0029向けに、全ロールの出力が必須の文字列 `result` を宣言することをタスク生成前に検査する。欠落・任意・型不一致は拒否し、実際の契約カタログからの生成も確認した。モデルによる意味的な回答品質は未証明のため部分対応を維持する。
- 通常suite 2,417件（2,412成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・配布版GUI smokeは414チェック成功。標準配布先を更新した。

### 2026-12-16 設定タブの翻訳結線

- LTC-0256の現行8設定タブに翻訳キーを割り当てた。英語GUIスモークで各表示名・選択状態・対応ページの可視性を確認する。旧WPFの全ラベル・選択値と現行画面の対応は未完了のためpartialを維持する。
- 通常suite 440ファイル・2,408件（2,403成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。

### 2026-12-16 読取専用文書レビューの実モデル評価準備

- LTC-0340・0341向けに `tests/data/read-only-review-benchmark.json` を追加した。合成文書を作業領域に配置し、原本ハッシュとファイル一覧、Reviewer→Reporterの順序、回答にある文書名・30日・45日・矛盾の説明を照合する。初期・終了時の成果物と回答を計測記録へ残す。合成契約テストを実施した。
- 実モデル評価は `npm run integration:koboldcpp-workflow-e2e -- --benchmark-file read-only-review-benchmark.json --case read-only-document-review` で再開する。実行ファイルとGGUFの設定が必要であり、現環境では未実施。両項目はpartialを維持する。
- 専用シナリオの証拠欠落や回答判定との矛盾を計測記録の作成時に拒否する。通常suiteは440ファイル・2,406件（2,401成功、5スキップ、失敗0）、リンク専用5件成功。

### 2026-12-16 実モデル評価の作業領域保護

- LTC-0089の所有領域処理を分離した。GUIDと一致する実パス、所有マーカー、再解析ポイント不在、プロセス停止を確認してから削除する。合成領域で成功・失敗後の削除、停止未確認時の保持、所有不一致・別ルートの拒否を検証した。実モデルの成功・失敗時の終了経路は未確認のためpartialを維持する。
- 通常suite 439ファイル・2,403件（2,398成功、5スキップ、失敗0）、リンク専用5件が成功した。`ATARAXIA_KOBOLDCPP_EXECUTABLE` と `ATARAXIA_KOBOLDCPP_MODEL` は未設定。両方を指定できる環境で実モデルE2Eを再開する。

### 2026-12-16 ロール要約の設定言語

- LTC-0108をcoveredへ更新した。日本語・英語の表記体系をロール要約と最終回答で検査し、不一致時の実ロール再試行と数字だけの回答の許可を確認した。表記体系の検査は言語の意味的正確さを保証しない。
- 通常suiteは438ファイル・2,400件（2,395成功、5スキップ、失敗0）、リンク専用5件、127.0.0.1限定CLI統合が成功した。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。実モデルと他OSは未確認。

### 2026-12-16 成果物とセキュリティレビューの移行照合

- LTC-0118をcoveredへ更新した。明示成果物のパスがモデルの証拠にない場合は否定し、実ファイル・確定操作・見出し・行数・箇条書きを照合する。ローカル検査の範囲を要約し、否定された検証をReporterが完了として保存しない経路をテストした。
- LTC-0096とLTC-0103をcoveredへ更新した。Security Reviewerの所見・対処・要約にある未閉鎖コード記法を拒否して修正指示を返す。要求由来パスの直接読取が確認できる場合は、内包確認の対処を補足し、誤分類した実装指示の型を訂正したことを要約に明示する。未知のコードや意味的な脆弱性全般の検出は保証しない。
- 通常suiteは437ファイル・2,397件（2,392成功、5スキップ、失敗0）、リンク専用5件と127.0.0.1のCLIワークフローが成功した。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。実モデル・他OSの検証は引き続き未確認。

### 2026-12-15 セキュリティレビューの証拠検証

- LTC-0101・LTC-0102をcoveredへ更新した。入力に存在する引用と256文字以内の省略引用復元、英日語の条件矛盾除外と通知を検証する。LTC-0097は具体的なコード証拠に基づく所見必須化などの照合が残るためpartialを維持する。

- 検証結果は通常suite 429 files / 2346 tests（2341成功、5 skipped、失敗0）、リンク専用5件成功。127.0.0.1限定CLI統合は44要求で成功し、listener終了と一時領域清掃を確認した。Windows x64 / Electron 45.6.1のsource・配布GUIは各414 checks成功。標準配布先を更新した。台帳はcovered 327・partial 50・retired 15。

- 最終検証は通常suite 429 files / 2353 tests（2348成功、5 skipped、失敗0）、リンク専用5件成功。127.0.0.1限定CLI統合は44要求で成功し、listener終了と清掃を確認した。Windows x64 / Electron 45.6.1のsource・配布GUIは各414 checks成功。標準配布先を更新した。実モデルの品質評価は未実施。

### 2026-12-15 セキュリティ評価の固定ケース採点

- LTC-0098・0099・0100をcoveredへ更新した。Security Reviewerの構造化結果と最終回答の固定ケース採点を追加し、観測所見の種類、禁止主張、対処内容、リスク、欠落・重複・未知IDを検査する。パス逸脱の直接証拠に対する所見・対処不足と操作分類の再試行も検証する。標準入力を使う採点CLIを用意した。
- 現在の5ケースは開発集合であり、実モデルの独立評価は未実施。実測時はモデル・版・hash・seed・生成条件と生出力／正規化後の区別を別途記録する。台帳はcovered 331・partial 46・retired 15。

- 固定ケース採点と関連する画面修正の検証で通常suite 2,361件（2,356成功、5スキップ）、リンク専用5件が成功した。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smoke、127.0.0.1限定CLI統合が成功し、標準配布先を更新した。CLI統合では任意のcanvas依存の警告が出た。実モデル評価は未実施。

### 2026-12-15 Reporter実行証拠

- LTC-0107をcoveredへ更新した。現在のCore実行のExecutor記録から変更ファイル、コマンドID・実行内容・終了コード・タイムアウトを最終回答へ反映する。限定した成功出力のみを掲載し、不完全記録と別実行の記録を除外する。Domainと実ロール実行の回帰テストで確認した。
- 通常suite 431 files / 2,364 tests（2,359成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource GUI 414チェック、配布版smoke、127.0.0.1限定CLI統合が成功し、標準配布先を更新した。CLI統合には任意のcanvas依存の警告がある。台帳はcovered 332・partial 45・retired 15。

### 2026-12-15 Reporter回答の再試行

- LTC-0110をcoveredへ更新した。日本語・英語の回答状態、依頼要約、役割選択、既知の循環説明を拒否する。役割を尋ねる依頼は許可し、実ロール実行で具体的回答への再試行と診断分類を確認した。未知の言い換えや一般的な意味の正しさは未保証。
- 通常suite 431 files / 2,367 tests（2,362成功、5スキップ、失敗0）、リンク専用5件と127.0.0.1限定CLI統合が成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。台帳はcovered 333・partial 44・retired 15。

### 2026-12-15 改善案の未適用表示

- LTC-0111・0112をcoveredへ更新した。Improverの変更案を未適用として表示し、後続のExecutorや実行記録がない場合にReporterへ要約を引き継ぐ。変更案と次の計画を保持し、後続操作がある場合の上書き防止を検証した。
- 通常suite 432 files / 2,370 tests（2,365成功、5スキップ、失敗0）、リンク専用5件と127.0.0.1限定CLI統合が成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。台帳はcovered 335・partial 42・retired 15。

### 2026-12-15 Researcher所見の検証

- LTC-0113をcoveredへ更新した。重複・空所見・既知の依頼分類のみの所見を拒否し、実ロールの再試行で具体的な所見を取得する。役割を尋ねる依頼を許可し、Reporterの回答末尾に付いた不要な役割説明だけを除去する。未知の言い換えや実モデルの意味的正確さは未保証。
- 通常suite 433 files / 2,373 tests（2,368成功、5スキップ、失敗0）、リンク専用5件と127.0.0.1限定CLI統合が成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。台帳はcovered 336・partial 41・retired 15。

### 2026-12-15 Reporter検証範囲と数値

- LTC-0104・0105・0106をcoveredへ更新した。全件完了の断定、未実行テストの成功主張、明示された未実行説明の欠落を検査する。成功したコマンドの変更ファイルと検証済み数値を照合し、依頼にある通貨単位だけを補正する。実ロールの再試行も確認した。自由記述の意味的正確さは一般には保証しない。
- 通常suite 433 files / 2,376 tests（2,371成功、5スキップ、失敗0）、リンク専用5件、127.0.0.1限定CLI統合が成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。台帳はcovered 339・partial 38・retired 15。

### 2026-12-16 Reporterの監査証拠と限定回答

- LTC-0114・0115をcoveredへ更新した。旧文字列所見と所見なしの監査結果を検証し、証拠不足時のロール再試行と明示回答言語を照合した。
- LTC-0116・0117をcoveredへ更新した。証拠に関する拒否が複数回起きた場合だけ、同じCore実行のVerifier・Security Reviewer記録から限定回答を構成して再検証する。日本語の既知の所見・対処を整形し、引用原文を保持する。未知の記述は原文を残す。所見が多い場合も対処と確認事項を含める。合成テストで実ワークフローの保存まで確認した。実モデルの自由記述品質は未確認。
- 通常suite 434 files / 2,385 tests（2,380成功、5スキップ、失敗0）、リンク専用5件、127.0.0.1限定CLI統合が成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。台帳はcovered 343・partial 34・retired 15。

### 2026-12-16 読み取り専用レビュー報告

- LTC-0119をcoveredへ更新した。実行中の変更・コマンド記録がなく、レビュー所見と参照資料を特定できる場合、Reporterは所見を最大3件にまとめ、資料名と変更していない旨を示す。変更依頼、Executor実行、資料不明では補正しない。実ロールから保存まで合成検証した。
- 通常suite 435 files / 2,387 tests（2,382成功、5スキップ、失敗0）、リンク専用5件、127.0.0.1限定CLI統合が成功。Windows x64 / Electron 45.6.1のsource GUI 414チェックと配布版smokeが成功し、標準配布先を更新した。台帳はcovered 344・partial 33・retired 15。実モデルの意味的な正確さと他OSの受け入れは未確認。

### 2026-12-16 複合レビューと改善の評価

- LTC-0342・0343に専用の合成ケースを追加した。レビュー所見から未適用の改善案を保存する経路と、提供された所見から変更・検証・報告へ進む経路を分けた。役割順序、原本と変更後の内容・ハッシュ、回帰アサーション、検証証拠、未実行テストの表示を検査する。計測保存時に証拠から判定を再計算する。
- 実ロール実行処理に合成応答を渡し、所見と改善案が後続へ渡ることを確認した。変更・検証は合成作業領域のテストで確認した。実モデルの結果は未取得のため両IDをpartialに保つ。
- 通常suite 441 files / 2,426 tests（2,421成功、5スキップ、失敗0）、リンク専用5件成功。製品コードの変更はないため、この項目による配布再作成は不要。
- 再開条件は `ATARAXIA_KOBOLDCPP_EXECUTABLE` と `ATARAXIA_KOBOLDCPP_MODEL` に利用可能な絶対パスを指定し、ローカル実モデル実行の許可を得ること。許可後に `npm run integration:koboldcpp-workflow-e2e -- --benchmark-file review-improvement-benchmark.json --all` を実行し、測定JSONの役割列、成果物、検証証拠、回答を照合する。環境変数は今回いずれも未設定だった。
- 2026-12-16にローカル実行ファイルとE4Bモデルを指定して全2ケースを再評価した。PowerShellのnpm引数転送ではCLI引数が欠落したため、同じ専用runnerへ直接引数を渡して実行した。生提案・正規化・実行列・全工程は2/2、回答と成果物のシナリオ判定は0/2。`review-to-improve` は原本を保ち未適用案を回答したがシナリオ契約を満たさず、`review-to-apply` は2ファイルを生成したものの評価器の検証証拠・回答条件を満たさなかった。ランタイムエラーはなく、KoboldCpp停止と所有GUID一時作業域の削除も成功した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T23-40-02.807Z-44d427ff-fcb3-443a-b665-ee6c668d02d9.json`。LTC-0342・0343はpartialを維持する。
- 同条件で12Bモデルも実行した。生提案2/2一致だが正規化・実行列・完走は1/2、回答条件0/2。計画ケースでは回帰テストの提案が出ず、適用ケースは`VERIFIER_CRITERION_EVIDENCE_MISSING`でVerifier後に停止した。プロセス停止と所有GUID一時作業域削除は成功した。比較測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-15T23-45-37.423Z-a9bb6102-4075-4f81-8331-20c67b97b119.json`。
- LTC-0342・0343の評価器を理由ID付きの詳細判定へ変更し、測定artifact保存時に理由配列も再計算して一致を要求する。さらにVerifierの検証拒否診断へ限定した検証コード・criterion IDを渡し、runnerがケース別artifactへ本文なしで記録する。仕様書へ診断イベントの保存範囲を明記した。通常suite 450 files / 2,512 tests（2,507成功、5 skipped、失敗0）、リンク専用5件成功。E4Bは完走2/2・受入0/2で、計画ケースは`improvement.regression_test_proposal_missing`と`report.priority_order_missing`、適用ケースは`application.regression_assertion_invalid`。E4B診断証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T23-52-45.436Z-07370937-81a4-4c80-b201-db4dab77311f.json`。12B全2ケースは完走1/2・受入0/2で、計画ケースは回帰テスト案・優先順・テスト計画が不足し、適用ケースは`VERIFIER_CRITERION_EVIDENCE_MISSING`で停止した。12B全ケース証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-15T23-55-30.906Z-9c63e522-7e34-4646-81fd-671703fa7b4b.json`。失敗条件IDが実行時判定と保存時の再計算で一致し、Verifierの再試行依頼にcriterion IDが含まれることもテストで固定した。TDD・全通常suite・リンクsuiteを通過した。Windows x64 / Electron 45.6.1の標準配布先も上書き更新した。
- 12B適用ケースを診断付きで再実行し、Verifier拒否2回の各々に`request-criterion-1`と`invalid-evidence`、`VERIFIER_CRITERION_EVIDENCE_MISSING`を保存した。拒否後にworkflowが停止したこと、測定artifactの判定とロール履歴が一致すること、KoboldCpp停止・所有GUID作業域削除も確認した。Verifier拒否証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T00-06-17.401Z-dccc6356-f9c6-4a78-95f2-93c2408d0520.json`。`role-execution-application`とworkflowの合成テストで、required criteriaのID・説明入力、拒否後の再試行本文、修正後の成功条件、本文なしの検証拒否診断を照合した。次は実モデルが同じIDを再拒否する原因を、合成応答の再現と実行記録で調べ、Verifier入力契約・再試行回数・回復経路のどれを修正するか判断する。LTC-0342・0343はpartialのままとする。
- 実モデル適用ケースの記録に`ARTIFACT_CHANGE_COUNT_INVALID`があっても件数不足と重複パスを区別できなかったため、Domain検証で別コード化し、拒否診断には期待数・実数または重複数だけを渡すよう修正した。パス、応答本文、フィードバック本文は記録しない。回帰テストはDomain・Role診断で確認済み。`npm run test:all` は450ファイル・2,519件（2,514成功、5スキップ、失敗0）、`npm run test:all:links` は5/5成功。Windows x64 / Electron 45.6.1の標準配布先を上書き更新した。実モデル再測定は未実施のため、LTC-0343はpartialのまま。再開時は承認されたloopback限定の実行環境で `review-to-apply` を再測定し、拒否診断と全工程の結果を照合する。

### 2026-12-16 旧WPF操作要素の移行対応監査

- LTC-0352の旧XAMLにある名前付き操作要素84件を棚卸しした。現行画面の表示先候補71件、未照合13件を `tests-node/fixtures/legacy-wpf-named-controls.json` に記録した。候補は表示先の存在を示す。旧操作との同等性、名前スコープ、保存・取消の結果は引き続き照合する。
- LTC-0353のWPF生成27関数を `tests-node/fixtures/legacy-wpf-control-migration.json` に対応付けた。現行の担当とテスト名、Application・画面契約・GUI smoke契約の証拠種別を記録する。実操作の同等性が未確認のため両IDはpartialを維持する。
- 新規の監査テストをsuiteへ登録し、旧XAML変更時にも選択されるよう修正した。旧STAテストは非表示で成功。通常suiteは442ファイル・2,430件（2,425成功、5スキップ、失敗0）、リンク専用5件成功。旧PowerShell suiteは392件成功。
- 次は未照合13件と候補の操作経路を優先し、現行の利用者操作から保存・取消・最終表示までの証拠を対応付ける。旧専用機能は要求と現行入口を確認してから廃止理由を記録する。

### 2026-12-16 検索一覧と配布検証

- 検索件数が一覧より先に高さを取る構造を変更し、検索欄直下にプロジェクト一覧を配置した。未検索時・一致時の間隔4 DIP以下と、空結果の状態表示をGUI smokeで確認した。
- Windows x64 / Electron 45.6.1のソース版GUI smokeは414チェック成功。標準distを更新し、配布版GUI smokeも414チェック成功。通常権限の対話ユーザーによる独立操作はこのsmokeだけでは証明しない。

### 2026-12-16 CI再監査

- [GitHub Actions run 49224674832](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832) はcommit 856cf8aに対するWindows・macOS・LinuxのNode 22/24 jobと旧PowerShell jobが失敗。公開jobログの取得はHTTP 403で、個別原因は未確認。ローカルHEAD 28469caと未コミット差分を検証した結果とは区別する。
- CIのjob名にNode版を追加し、版別の結果を識別できるよう契約テストを追加した。ローカルWindows Node 22、Electron同梱Node 24で通常suiteを検証した。WSLはアクセス拒否、macOS実機なし。現行差分を承認済みcommitとして公開した後、CI全組の実行結果と失敗ログを確認するまで優先項目5は実施中。

### 2026-12-16 安全レビューの実モデル評価準備

- LTC-0346の固定陽性ケースを実モデル用ベンチマークへ追加した。入力と採点基準を原本と照合し、Coreの期待列、Security ReviewerとReporterの順序、所見の原文引用、必要な対処、回答、作業領域の初期・終了状態を検査する。保存時にも証拠から判定を再計算する。
- 合成テストで改変された引用、回答、作業領域、コマンド実行を拒否することを確認した。通常suiteは443ファイル・2,433件（2,428成功、5スキップ、失敗0）、リンク専用5件成功。実モデルでの完走は未確認のためLTC-0346はpartialを維持する。
- 再開条件は利用可能なKoboldCpp実行ファイルとGGUFモデルを環境変数 `ATARAXIA_KOBOLDCPP_EXECUTABLE`、`ATARAXIA_KOBOLDCPP_MODEL` に指定し、実モデル実行の許可を得ること。許可後に `npm run integration:koboldcpp-workflow-e2e -- --benchmark-file security-workflow-live-benchmark.json --case sec-en-positive-path-traversal` を実行し、保存した役割列・証拠・回答を照合する。

### 2026-12-16 コマンド実行の実モデル評価準備

- LTC-0344・0345向けに割引設定を修正し固定テストを実行するケースを追加した。専用の合成作業領域に限り、信頼済みテストの絶対パスを引数に持つ規則を作り、タスク単位で承認する。高優先度フラグと生成上限はこの評価だけに適用する。
- 実行結果のコマンド、終了コード、タイムアウト、標準出力、変更ファイル、Verifierの根拠、Reporter回答を保存時に再照合する。明示実行の `node tests-node/run-command-workflow-smoke.js` で未承認・許可外引数の拒否、修正前の失敗と修正後の成功を実プロセスで確認した。
- 通常suiteは444ファイル・2,437件（2,432成功、5スキップ、失敗0）、リンク専用5件成功。実モデルの起動とワークフロー完走は未確認のため両IDはpartialを維持する。
- 再開条件はKoboldCpp実行ファイルとGGUFモデルの環境変数設定および実モデル実行の許可。許可後に `npm run integration:koboldcpp-workflow-e2e -- --benchmark-file command-workflow-benchmark.json --case discount-command-regression` を実行し、保存した実行記録と回答を確認する。
- 再監査で計測設定が起動処理内の局所変数になり、終了後の結果保存から参照できない不具合を発見した。設定のスコープを修正し、結線の回帰テストを追加した。実モデルを通した保存結果は未確認。
- 修正後の通常suiteは444ファイル・2,438件（2,433成功、5スキップ、失敗0）、リンク専用5件成功。

### 2026-12-16 旧会話末尾操作の移行

- 旧WPFの `ScrollToLatest` に対応する独立操作を追加した。会話末尾が画面外にあるときだけ共有SVGアイコンを表示し、クリックで末尾へ移動する。動きの抑制設定と画面切替にも従う。
- 旧名前付き要素84件の表示先候補は72件、未照合は12件。LTC-0352は他の操作の同等性監査が残るためpartialを維持する。
- 通常suiteは445ファイル・2,440件（2,435成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版と標準配布版のGUI smokeが各414チェック成功。合成履歴で末尾操作の表示、クリック、移動後の非表示を確認し、標準distを上書き更新した。

### 2026-12-16 旧操作の移行とMCP資格情報の切替

- LTC-0352の状態コピー、回答展開、MCP資格情報を現行の操作先とテストに対応付けた。名前付き要素84件は表示先候補75件、未照合9件となった。表示先候補は全操作の同等性を証明しないため、LTC-0352はpartialを維持する。
- MCP資格情報の保存中にサーバーを切り替えると、新しい入力が旧処理の完了時に消える不具合を再現した。切替時に旧入力を消去し、保存・削除の結果は操作世代と選択先が一致するときだけ表示へ反映する。切替後の再選択、保存失敗、削除失敗も実Renderer初期化経路で検証した。
- 通常suiteは445ファイル・2,447件（2,442成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版と標準配布版GUI smokeは各414チェック成功。標準distを上書き更新した。
- 次は残る9要素の旧操作と現行入口を照合し、独立した操作の欠落と旧基盤固有の要素を区別する。実モデル評価、他OS、公開CIの未確認条件は引き続き各項目の再開条件に従う。

### 2026-12-16 KoboldCpp起動診断の保持

- LTC-0251で、分割された障害出力が後続出力に流されて分類を失う問題を再現した。標準出力と標準エラーを別々に逐次分類し、最初の既知分類だけを保持する。分類確定時と起動完了時には本文の一時保持を消去する。異なるストリームの断片を結合しないことも検査した。
- 127.0.0.1限定の合成プロセスで起動、応答、停止、子孫プロセスとlistenerの終了を確認した。未知の障害の説明方法と実KoboldCppの検証は残るためpartialを維持する。
- 通常suite 445ファイル・2,449件（2,444成功、5スキップ、失敗0）、リンク専用5件成功。旧PowerShell suite 392件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各414チェック成功し、標準distを更新した。
- [公開CI一覧](https://github.com/z0w1non/Ataraxia/actions)を再確認した。最新の[run #7](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832)は856cf8aで失敗し、6組のNode成果物名とPowerShell失敗注記を確認した。現作業ツリーは未公開であり、現行差分の他OS受け入れは未確認のまま。

### 2026-12-16 プロジェクト検索領域の下余白

- 検索結果が空の際に共有 `section` の下余白が残るため、プロジェクト欄の下余白を縮小した。検索欄と先頭行の間に空の領域がないことを確認し、44pxの操作領域を維持した。空検索結果のパネル末尾間隔をGUI smokeで検証する。
- 通常suiteは445ファイル・2,450件（2,445成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版と標準配布版GUI smokeは各414チェック成功し、標準distを更新した。

### 2026-12-16 セッション切替中の履歴表示

- LTC-0235の切替経路で、履歴取得待ちに旧会話が残り、新しいセッションへ送信できる状態を再現した。切替開始時に履歴を消し、読込中は送信を無効にする。遅延応答は選択世代で拒否し、削除時は読込を取消す。読込中のプロジェクト名変更では新しい名前で再取得する。
- GUI検査は履歴領域の `aria-busy` が解除されてから操作する。連続切替、取得失敗、取消しをテストした。旧GUIのプロジェクト自動作成と有効化補償の照合は継続するためLTC-0235はpartialを維持する。
- 通常suiteは446ファイル・2,456件（2,451成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各414チェック成功。標準distを上書き更新した。

### 2026-12-16 共通メニュー描画と旧操作の照合

- LTC-0268で会話メニューだけ異なる面・余白・操作状態を使用していたため、プロジェクト・セッションメニューと共有するCSS規則へ統合した。旧WPFの一覧・ツリー全経路の同等性照合は継続する。
- LTC-0352のメディア選択を現行の画像・音声別ファイル選択へ対応付け、取消と選択セッションの世代照合を確認した。旧開閉ボタン2件の所有テンプレートをXAMLから確認した。個別ツリー開閉の同等性は未確認として残す。表示先候補76件、未照合8件。
- 英語GUI検証で選択の途中状態を読んでいた競合を再現し、履歴の読込完了と現行の行を待って所有関係を検査する。通常suiteは446ファイル・2,460件（2,455成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各414チェック成功し、標準distを更新した。

### 2026-12-16 プロジェクト名変更後の一覧障害

- LTC-0235の名前変更後、一覧取得失敗が変更成功の表示で上書きされる問題を再現し修正した。保存済み変更と一覧更新の結果を分け、変更失敗時は選択とダイアログを保持する。実Rendererの操作ハンドラで成功・変更失敗・一覧取得失敗を検証した。旧GUIの有効化補償との照合は継続する。
- 通常suiteは446ファイル・2,463件（2,458成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各414チェック成功し、標準distを更新した。

### 2026-12-16 旧画面文言と英語表示の照合

- LTC-0256の旧中立ラベル・ツールチップ86キーを実翻訳経路と英語辞書の完全一致で検査する。Core設定の英語表記が辞書と異なったため補完辞書を統一し、英語GUI smokeのアクセシブル名も確認した。旧操作と現行全画面状態の対応は引き続き部分対応とする。
- 通常suiteは446ファイル・2,463件（2,458成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各414チェック成功し、標準distを上書き更新した。

### 2026-12-16 CI実行時のリンク操作分離

- Electron同梱Node suiteが親プロセスのリンク許可を継承し得るため、通常partitionを明示して全batchへ渡す。通常Node runnerと環境構築を共通化し、継承値の上書きと元環境の保持を検査する。
- Windows x64で通常suiteは446ファイル・2,465件（2,460成功、5スキップ、失敗0）、リンク専用5件成功。親環境を`links`にしたElectron Node suiteでも2,460成功・5スキップとなり、リンク操作は実行されなかった。
- 旧PowerShell参照suiteはWindows PowerShell 7で392成功・0失敗。WSLの既存ディストリビューション一覧は空で、ローカルLinux実行環境はない。
- [公開CI一覧](https://github.com/z0w1non/Ataraxia/actions)の最新はrun #7、commit 856cf8aの失敗で変化なし。[macOS](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832/job/151434113209)と[Ubuntu](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832/job/151434113066)の公開注記では通常suite工程が失敗。詳細ログはログインが必要。現行作業ツリーのOS別結果は未取得。公開操作は行っていない。

### 2026-12-16 Plannerと依頼の検証基準

- Plannerが依頼や明示制約を省略した場合、計画基準だけの証拠で検証が通る問題を再現した。計画基準に加えて依頼と明示制約の証拠IDを要求し、欠落時は作業領域の検査前に拒否する。LTC-0093は自由記述の条件分解と証拠の意味的正確さが未証明のため部分対応を維持する。
- 通常suiteは446ファイル・2,466件（2,461成功、5スキップ、失敗0）、リンク専用5件成功。loopback統合smokeは合成要求44件とロールバック・後片付けを確認した。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各414チェック成功し、標準distを更新した。

### 2026-12-16 CLIプロジェクト作成失敗時の補償

- LTC-0235の旧GUI作成補償と照合し、CLIで新規プロジェクト作成後にセッション作成が失敗すると空フォルダーが残る問題を修正した。新規作成した直接の実ディレクトリだけを非再帰削除し、既存プロジェクトや内容のあるディレクトリは保持する。補償失敗は専用コードで報告する。GUIの旧有効化処理との全経路照合は継続する。
- 通常suiteは446ファイル・2,469件（2,464成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・配布版GUI smokeは各414チェック成功し、標準distを更新した。配布版の英語表示と診断機能も成功した。

### 2026-12-16 Windows通常権限GUIの実プロセス検証

- GUI smokeの起動直後に、起動したPIDのWindowsトークンを読み取り、非昇格・中整合性（8192）・観測側と同じ対話セッションを検査する明示モードを追加した。トークン不明・不一致は失敗とし、配布smokeの最終結果にも証拠を引き継ぐ。
- `ATARAXIA_REQUIRE_STANDARD_USER_SMOKE=1` で標準dist実行ファイルを直接起動し、PID 31804、セッション1、非昇格・中整合性を確認した。GUI 414チェック成功。別途 `npm run smoke:packaged-electron` でもPID 33480で同条件と414チェック成功を確認した。ユーザー自身による独立した起動操作とネイティブ選択画面の操作は未確認。
- 通常suiteは446ファイル・2,472件（2,467成功、5スキップ、失敗0）、リンク専用5件成功。PowerShell補助のUTF-8 BOMと構文解析も確認した。

### 2026-12-16 全設定初期化の再起動検証

- REQ-016のGUI初期化を、所有マーカー付き合成設定で実行する。確認ダイアログの取消しで原本が変化しないことを確かめ、確定後は別PIDで再起動したプロセスが全既定値を保存していることと、Core設定・数値入力が既定値で表示されることを検査する。実プロセス終了を確認してから一時領域を破棄する。
- Windows x64 / Electron 45.6.1のソース版・配布版GUI smokeは各415チェック成功。配布版では非昇格・中整合性も確認し、標準distを更新した。通常suiteは446ファイル・2,473件（2,468成功、5スキップ、失敗0）、リンク専用5件成功。

### 2026-12-16 設定の同時保存

- 汎用設定の同時更新で先行変更が失われることを再現した。表示・モデル・連携・Core設定と初期化を共通の順序付き更新へ接続し、失敗後も次の保存を継続する。モデル設定保存時は専用の実行ファイル設定を保持する。
- GUI smokeで汎用設定とCore設定を並行保存し、両方の値、取消し時の保持、初期化後の別プロセスでの復元を確認した。通常suiteは446ファイル・2,475件（2,470成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・配布版GUI smokeは各415チェック成功。配布版の非昇格・中整合性を確認し、標準distを更新した。

### 2026-12-16 LTC-0001 変更パスの間接依存検査

- 変更パスによるテスト選択で、同名テストと明示対応だけでは共有モジュールの利用先が漏れることを確認した。相対import、再export、require、リテラルdynamic importの逆依存をたどり、別suiteのテストも追加する。循環と削除済みモジュールへの参照も検査する。動的に組み立てる参照には既存の明示対応を使用する。
- 追加監査としてDomain/Application全ソースのruntime-global参照を検査し、`process.env`・`process.argv`・`process.cwd`・`process.execPath`・OS照会・`globalThis.fetch`を検出する。fixtureで境界検出を確認し、現行Domain/Applicationに直接参照がないことを確認した。間接参照・別名・他のNode globalは対象外であり、LTC-0001はpartialを維持する。crosswalkへ検査を割り当てた。
- LTC-0001関連の通常suiteは450ファイル・2,516件（2,511成功、5スキップ、失敗0）。リンクsuiteは同じ検証期間に4ファイル・5件成功。
- `src/domain/verification-criteria.js` の変更指定でDomainとApplication等の7ファイルが選ばれ、通常partitionの102件中101成功・1スキップ。通常全suiteは448ファイル・2,491件（2,486成功、5スキップ、失敗0）、リンク専用5件成功。実行時ファイル・プロセス参照と旧基盤依存の全域照合は残るためLTC-0001は部分対応を維持する。

### 2026-12-16 LTC-0196 ネイティブ選択の統合確認

- Windows専用の `npm run integration:native-picker` を追加した。所有マーカー付き合成領域と専用Electronプロセスを使用し、可視のネイティブダイアログをPID・タイトル・ウィンドウクラスで限定する。合成ファイルを既定選択した状態の確定と取消、Mstyフォルダーの確定と取消を実際のダイアログへ送り、用途別readerの本文・相対パス・取消結果を確認した。
- Windows x64で成功し、専用プロセス終了後に所有マーカーと再解析ポイントを検査して合成領域を削除した。LTC-0196を対応済みに変更する。手動でのファイル名入力やOSごとの選択画面操作はこの検証の対象外である。
- 通常suiteは449ファイル・2,492件（2,487成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1の標準distを更新し、配布版GUI smokeは非昇格・中整合性で415チェック成功。ビルド初回のDNS制限は公式runtime取得を許可した再実行で解消した。

### 2026-12-16 LTC-0251 Windows起動失敗の分類

- [MicrosoftのNTSTATUS定義](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55)に基づき、DLL欠落と無効な実行イメージの終了コードを分類する。符号付き・符号なしを扱い、Windows以外や範囲外の値は分類しない。既知の出力分類を優先し、任意の標準出力は保存しない。
- DLL欠落の案内と終了コードを実GUIで確認する検査を追加した。通常suiteは449ファイル・2,494件（2,489成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64のソース版・配布版GUI smokeは各415チェック成功し、標準distを更新した。その他の未知の障害の安全な説明は未解決のためLTC-0251は部分対応を維持する。

### 2026-12-16 LTC-0251 準備待ち期限の区別

- 準備完了APIの待機期限を超えた場合に専用コードを返し、既知の起動障害があればそちらを優先する。GUIは待機期限を両言語で案内し、再実行可能な状態へ戻る。
- 通常suiteは449ファイル・2,495件（2,490成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・配布版GUI smokeは各415チェック成功。標準distを更新し、配布版の非昇格・中整合性を確認した。

### 2026-12-16 LTC-0235 KoboldCpp準備確認

- 旧GUIの準備確認と照合し、バージョン応答とロード済みモデル応答の両方を必要とした。モデル形式の応答だけを返すサービス、空のバージョン、`koboldcpp/protected-model` を準備完了にしない。[KoboldCpp API](https://koboldcpp.dev/api/kobold/)のバージョン経路を参照した。
- 通常suiteは449ファイル・2,496件（2,491成功、5スキップ、失敗0）、リンク専用5件成功。127.0.0.1限定のプロセスsmokeとE4Bの合成レビュー修正E2E 1/1が成功し、プロセスと作業域の終了を確認した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T22-44-31.523Z-537a098e-7800-4972-901e-a73b480f7418.json`。Windows x64のソース版・配布版GUI smokeは各415チェック成功し、標準distを更新した。旧GUIの有効化補償の全経路照合は継続する。

### 2026-12-16 LTC-0315 ネイティブ破棄確認

- `npm run integration:native-confirmation` で専用Electronプロセスが表示する順番待ち破棄確認を検証した。日本語・英語で取消、閉じる、Escape、既定Enter、破棄の計10操作を実OSダイアログで確認し、破棄だけがtrueを返した。操作対象は所有マーカー付き合成領域の子プロセス、可視ウィンドウ、指定タイトルに限定する。
- ファイル・フォルダー選択の専用検証も再実行して成功した。LTC-0315を対応済みに変更した。通常suiteは449ファイル・2,497件（2,492成功、5スキップ、失敗0）、リンク専用5件成功。今回の変更はテストと検証用コマンドに限定する。

### 2026-12-16 LTC-0093 証拠形式の検査

- 基準ID付きの証拠にIDのない文章や文字列以外の値が混在すると、未検査の主張が受理される問題を再現した。すべての証拠の形式を検査し、違反を既存のモデル再試行経路へ返す。意味的な正確さは引き続きモデルの検証対象であり、LTC-0093は部分対応を維持する。
- 通常suiteは449ファイル・2,498件（2,493成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版と標準配布版のGUI smokeは各415チェック成功。標準権限での配布版実行を確認した。通常権限の配布ビルドはGitHubのDNS制限で失敗し、公式runtime取得を許可した昇格実行で標準出力先の更新に成功した。

### 2026-12-16 LTC-0352 分岐開閉と旧入力の照合

- 会話分岐マップで親ごとに子を開閉できるようにした。選択状態と独立した開閉、44px以上の操作領域、実GUIでの非表示と再展開を検証した。
- 旧名前付き操作84件のうち76件は表示先候補、8件は置換先と検証根拠を記録した。起動時設定指定やセッション内作業領域など、旧操作と異なる範囲を明記した。名前スコープごとの操作同等性は引き続き未確認で、LTC-0352は部分対応を維持する。
- 通常suiteは450ファイル・2,501件（2,496成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各415チェック成功。標準distを更新した。

### 2026-12-16 LTC-0235 既定プロジェクト改名の失敗通知

- 設定保存とフォルダー名の復元が両方失敗する経路で、GUIが一般的な改名失敗だけを表示する問題を修正した。両失敗を識別し、利用者へ保存場所の確認を促す。回帰テストで選択とダイアログを維持することを確認した。
- 通常suiteは450ファイル・2,506件（2,501成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各416チェック成功し、配布プロセスの非昇格・中整合性を確認した。標準distを更新した。

### 2026-12-16 LTC-0235 既定プロジェクトの改名補償

- 既定プロジェクトを改名しても設定に旧名が残る経路を修正した。一致する参照だけを順序付き設定保存で更新し、失敗時はフォルダー名を戻す。補償失敗時は両方の原因を保持する。
- 設定変更との共存、無関係な設定の非保存、補償失敗をテストし、Windows GUIで改名後の設定ファイルを照合した。通常suiteは450ファイル・2,505件（2,500成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・標準配布版GUI smokeは各416チェック成功。標準distを更新した。

### 2026-12-16 LTC-0342・0343 12B実測のプロンプト経路と受入評価

- 実モデル測定artifactに、Improverへ送信したsystem promptのSHA-256・バイト長・回帰テスト指示の有無だけを追加した。prompt本文は記録しない。最初の実測では257 bytesで指示が不在だったため追跡し、E2Eランナーが `resources_root` を `data` にずらしていたことを特定した。既定の `data/default-user/sysprompt` 解決へ戻し、12Bの実測で1,951 bytes・指示ありを確認した。
- Reporterの改善計画回答は修正案と回帰テスト案を正しい順に列挙していたが、「まず」などの語を含まないため評価器が不合格にしていた。語句の有無ではなく修正案節での順序を検証するよう変更し、単体テストを追加した。12Bの `review-to-improve` は完走・受入1/1。証拠は成功測定 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T00-37-46.948Z-a487027a-cb88-46ac-b872-8103065b48e0.json`。
- `review-to-apply` は12Bで1回再実行したが、Executorの構造化出力契約拒否がattempt 0〜3で続き、全工程未完了。KoboldCpp停止と所有GUID作業域削除は成功した。これは不合格として記録し、LTC-0343はpartialを維持する。適用ケース診断 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T00-40-39.892Z-820ad92e-590a-4f3f-bf13-7821134d65b2.json`。実モデルでExecutor拒否の詳細を再現・診断することが再開条件。
- 検証段階と限定エラーコードを本文なしで記録するよう変更した。12B適用ケースを1024 tokenと4096 tokenで再診断したところ、`model_response`段階のJSON不正と`workflow_policy`段階の拒否が混在した。4096 token上限だけでは安定しなかった。新しい固定検証コード記録を有効にした実モデル再実行が必要。
- 固定コードの記録を有効にした4096 token・再試行3回の実行では、JSON不正3回、`ARTIFACT_CHANGE_COUNT_INVALID` 1回を観測した。拒否コードに合わせて必須artifact pathを一度ずつ返す再試行指示を追加したが、次の12B実行もJSON不正3回と変更数不一致1回で未完了だった。プロセス停止・所有GUID作業域削除は成功。単一の失敗測定から広く一般化せず、LTC-0343はpartialを維持する。再試行後の診断 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T01-13-30.277Z-ecf138a9-81bc-4b6f-b156-12c7629e1c25.json`。
- 通常suiteは450ファイル・2,515件（2,510成功、5スキップ、失敗0）、リンク専用suiteは4ファイル・5件成功。Windows x64 / Electron 45.6.1の標準出力先 `dist/electron-windows-x64/Ataraxia-win32-x64` を、公式runtime取得の許可後に上書き更新した。新しい配布階層は作成していない。
- Executor向け必須パス再試行指示とLTC-0001監査を含む最新suiteは、通常450ファイル・2,517件（2,512成功、5スキップ、失敗0）、リンク4ファイル・5件成功。Windows x64 / Electron 45.6.1の標準配布先のみを最新化した。
- 12B `review-to-improve` の成功実測（1/1）に基づき、LTC-0342をcoveredへ更新した。固定ケースの完走・原本保持・未適用計画の採点合格を示す単一runの証拠であり、他モデルや反復の成功率は示さない。LTC-0343は実モデル適用ケースが未完了のためpartialを維持する。
- 12B `review-to-apply` を同条件で再実行し、Core生提案・正規化列・実行列、全工程、回答、実ファイル・回帰アサーション、Verifier検査が各1/1受入合格した。再試行拒否は本文なしで `MODEL_RESPONSE_INVALID_JSON`、`WORKSPACE_PATCH_INVALID`、`VERIFIER_CRITERION_EVIDENCE_MISSING` と段階を記録し、KoboldCpp停止とGUID所有作業域削除も成功した。適用成功証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T01-37-41.760Z-f562b3a8-28ca-4297-9406-2eb7bf6d9b35.json`。固定した適用ケースの単一runとしてLTC-0343をcoveredへ更新した。一般的な成功率や他の依頼への汎化は主張しない。
- 同じ2ケースのE4B測定は当初0/2受入となった。artifact監査で、適用ケースの変数を使うPython `assert` と日本語受動態の変更報告を評価器が誤って拒否したと判明。再現テストを追加して評価器を修正し、保存済みartifactの再評価で適用ケースだけ合格することを確認した後、モデルを再測定した。最新runは生提案・正規化・実行列・全工程2/2、回答受入1/2。計画ケースは回帰テスト案不足で不合格、適用ケースは合格。KoboldCpp停止とGUID所有作業域削除も成功した。修正後E4B証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-16T01-51-09.564Z-f8f893f0-32e1-4041-826e-e40f674bc0fc.json`。別の依頼や一般的成功率への汎化は主張しない。
- 評価器修正後の通常suiteは450ファイル・2,521件（2,516成功、5スキップ、失敗0）、リンク専用suiteは4ファイル・5件成功。評価器・計測fixtureのみの変更のため、Electron配布物は変更していない。

### 2026-12-16 LTC-0001 時計依存の境界

- Applicationの単調時計の直接参照を監査対象に追加し、会話実行、モデル比較、追加候補、プロンプト検査の4経路で検出した。実行入口から時計を渡し、テストでは固定時計を使う。圧縮処理の時計未注入もテストで検出し、fixtureを修正した。
- 通常suiteは450ファイル・2,521件（2,516成功、5スキップ、失敗0）、リンク専用suiteは4ファイル・5件成功。Windows x64 / Electron 45.6.1の標準配布先を更新した。
- `npm run smoke:electron` は2147483651（0x80000003）で子出力なしのまま終了した。実画面の受け入れは未確認。対話可能なWindows環境で再検証する。LTC-0001の残る旧基盤参照と実行時依存の監査は継続する。
- 同コマンドを対話デスクトップを利用できる権限で再実行し、ソース版416チェック成功。`npm run smoke:packaged-electron` も416チェック成功。通常権限の失敗はホストの実行条件によるものとして記録し、配布版の対話実行の成功と区別する。
- Domainの現在時刻取得を監査対象に追加し、会話取込、修復用セッション、プロンプトマクロ・版管理、OAuthの日時を呼出し元から渡すよう変更した。Claudeの不正日時を選択一覧で補完する経路も固定時計で検証した。Application側の既定時計は引き続き監査する。
- 変更後の通常suiteは450ファイル・2,524件（2,519成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・配布版GUI smokeは各416チェック成功。標準distを更新した。
- Applicationの現在時刻取得も監査対象にし、会話取込・保存、セッション保存・復帰点、OAuth、回答改訂の時計をElectron・CLI・Node実行入口から渡す。CLIの未接続を全体テストで検出して修正した。再実行の通常suite 2,524件（2,519成功、5スキップ、失敗0）、リンク専用5件、ソース版・配布版GUI smoke各416チェック成功。標準distを更新した。LTC-0001の他の実行時依存と旧基盤参照は未完了。

### 2026-12-16 LTC-0268 モーダルのツールチップと選択肢

- モーダルの背後に隠れる共通ツールチップを、対象のダイアログまたは開いているメニューに配置して最上位レイヤーで表示するよう修正した。閉じる際は共有領域へ戻す。実GUIでモーダル内の表示と非表示を確認した。
- 回答改訂の選択肢を共通コントロール経由で生成し、実 GUI の選択操作で共有クラスを確認した。旧WPFの一覧・ツリーを含む描画契約全体の照合が残るためLTC-0268は部分対応を維持する。
- 通常suite 2,525件（2,520成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のソース版・配布版GUI smoke各416チェック成功。標準distを更新した。

- 追加の実GUI確認で、モーダル内のラジオ選択、分岐表示のGrid・選択状態・SVG、プロンプト版の選択肢、プロジェクトメニューの共有描画を検証した。配布版の再実行は Windows x64 / Electron 45.6.1、416チェック成功、終了コード0。

### 2026-12-16 LTC-0001 テスト割当の重複検査

- 同一suite内の重複source割当と割当先テストの重複が受理されることを再現し、カタログ検証時に拒否するよう変更した。実カタログも検証した。
- 通常suiteは450ファイル・2,526件（2,521成功、5スキップ、失敗0）、リンク専用5件成功。テスト基盤のみの変更で配布物への影響はない。LTC-0001の実行時依存と旧基盤参照の全域監査は継続する。

### 2026-12-16 LTC-0093 成果物のコード例と構造検査

- Markdownのコードフェンス内の見出し・箇条書きが成果物の構造として受理され、正規化でもコード例が変更される不具合を再現した。フェンスの種類と長さを追跡し、構造検査と正規化からコード例を除外した。
- 通常suiteは2,528件（2,523成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1の標準distを更新し、ソース版・配布版GUI smokeが成功した。自由記述の意味的な検証は未証明のためLTC-0093は部分対応を維持する。

### 2026-12-16 LTC-0001 Windows変更パスの選択

- ルートの大小文字が異なる絶対パスを拒否する問題を再現し、相対パスによる境界判定に変更した。両方の選択APIとリポジトリ外の拒否を検証した。
- 通常suiteは2,529件（2,524成功、5スキップ、失敗0）、リンク専用5件成功。テスト基盤のみの変更。実行時依存と旧基盤の全域監査は継続する。

### 2026-12-16 LTC-0001 プロジェクト保存テストの依存探索

- 相対importの変更影響を全テストと照合し、`tests-node/projects/` がユーザーデータと同名のため探索から除外されていたことを確認した。探索開始点は `src`、`scripts`、`tests-node` に限定されており、ルートのユーザー用 `projects/` は探索しない。
- プロジェクト・セッション保存の依存選択を失敗テストで再現して修正した。直接importの照合で未到達は0件となり、変更パス指定の実行も成功した。通常suite 2,535成功・5スキップ、リンク専用5成功。テスト基盤のみの変更であり、LTC-0001の他の実行時依存・旧基盤参照は継続する。

### 2026-12-17 LTC-0001 URL参照の変更影響

- `new URL('./module.js', import.meta.url)` 経由の契約検査が変更選択から漏れることを再現し、間接依存と削除済み参照を含めて選択する。全テストが依存探索対象に含まれることも検査する。通常suite 2,538成功・5スキップ、リンク専用5成功。

### 2026-12-17 CI統合スモークの再監査

- WindowsでCI相当のローカル統合を再実行した。KoboldCpp HTTP合成応答の `findings` 欠落、Executor合成実行のメディアPort未接続、変更パス選択のベンチマーク・旧GUIテスト分類漏れを検出し、修正した。
- コマンド、Node CLI、Sessionロック、Executor、旧プロジェクト移行、MCP stdio、8種類の127.0.0.1限定スモークが成功した。通常suite 2,539成功・5スキップ、リンク専用5成功。macOS/LinuxのCI実行は未確認。
- このホストでは `pwsh` が見つからず、PowerShell 7参照suiteは未確認。補助的なWindows PowerShell 5.1実行は343成功・50失敗で、`Convert.ToHexString`、`SHA256.HashData` 等の非対応と旧GUI契約の失敗を含んだ。PowerShell 7で再実行し、残る失敗を個別に判定するまで合格としない。

### 2026-12-16 公開CIの再確認

- [公開実行一覧](https://github.com/z0w1non/Ataraxia/actions)の最新は失敗したrun #7（`856cf8a`）だった。現作業ツリーのHEADは `28469ca6` で差分も存在する。現行差分のWindows・macOS・Linux結果は未取得とする。
- 再開条件は、ユーザーが公開を承認した変更をCIで実行し、各OS・Node版の結果を取得すること。公開やpushは実施していない。
- ローカルの `wsl.exe --list --verbose` は `WSL_E_DEFAULT_DISTRO_NOT_FOUND` を返した。Linuxディストリビューションは利用できず、macOS環境も未確認である。

### 2026-12-17 LTC-0251 Windows終了状態の追加分類

- [Microsoft NTSTATUS定義](https://learn.microsoft.com/openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55)に従い、アクセス違反、未対応命令、メモリ不足の終了状態を分類する。終了状態から故障箇所や原因までは断定しない。
- 終了コードの符号、未知の状態、起動失敗の伝達、両言語の案内と再操作可能状態を検査した。通常suite 2,535成功・5スキップ、リンク専用5成功、GUI非表示suite、Windows x64 / Electron 45.6.1のソース版・配布版表示スモーク各416検査、標準配布ビルドが成功した。ネイティブ選択・確認スモークも成功した。未知の終了状態の原因調査は引き続き部分対応とする。

### 2026-12-16 LTC-0093 成果物パスの照合

- 要求パスと大小文字だけ異なる成果物を受理する問題を再現し、要求との照合で大小文字を保持するよう変更した。禁止操作は大小文字を区別せず拒否する。
- 通常suiteは2,530件（2,525成功、5スキップ、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1の標準distを更新し、ソース版・配布版GUI smokeが成功した。

### 2026-12-16 LTC-0343 保存済み適用結果の再採点

- 元のPython関数は整数セントを返す契約を持つ。12BとE4Bの保存済み適用結果は真除算によりfloatを返していた。整数を要求する静的評価で両方を再採点し、`application.corrected_formula_missing` を確認した。旧測定結果の原本は保持する。
- LTC-0343を部分対応へ戻した。再開条件は、整数を返す修正と回帰テストを実モデルで生成し、更新後の評価を通過すること。

### 2026-12-17 PowerShell 7参照suiteの再検証

- 公式PowerShell 7.7.1 Windows x64 ZIPをSHA-256で照合し、所有GUID付き一時領域から参照suiteを実行した。392成功・0失敗。非表示STA WPF操作検査も成功した。実行後、一時領域を所有確認のうえ削除した。
- Windows PowerShell 5.1の補助実行で生じた失敗はPowerShell 7の結果と区別する。macOS/Linuxの実行証拠は引き続き未取得。

### 2026-12-17 実モデル再評価と環境の再開条件

- `review-to-apply` の最新保存済み結果では、整数セントの戻り値契約を満たさずLTC-0343は部分対応。再評価には実モデルの起動、127.0.0.1通信、所有一時作業域を使う。GPU・メモリを使用するため、実行許可の回答待ちとする。
- 許可後はモデルと実行ファイルを明示し、対象ケースの生成・正規化・全工程・回答・実成果物・Verifier証拠を再測定する。終了処理を確認し、失敗は部分対応のまま記録する。
- 現行差分のmacOS/Linuxおよび公開CIは未確認。公開は別途ユーザーの承認が必要。ローカルWSLにはディストリビューションがない。

### 2026-12-17 Core評価集合の横断検査

- 保留集合を別ファイルに置くと、単一ファイルの検査では既存開発集合との重複を検出できなかった。全Core集合を探索し、意味分類とUnicode正規化した入力を横断照合する。未分類、未レビュー、不正な分割、重複名を拒否する。
- 実モデル評価開始前と通常suiteで同じ検査を実施する。既存8集合は開発用として扱う。分類名が異なる意味的重複の発見や独立レビューの実施自体は人による確認が必要で、独立保留集合は未確立。
- 通常suite 2,541成功・5スキップ、リンク専用5成功。変更は評価用コードとテストに限定され、GUI配布物への変更はない。

### 2026-12-17 プロジェクト作成拒否の操作検証

- 既存名で作成を試み、拒否表示、入力保持、操作の再有効化、保存済み一覧の不変、取消を表示・非表示のElectronで確認した。
- 通常suite 2,542成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64 / Electron 45.6.1の標準配布ビルド、ソース版・配布版表示スモーク各416チェックが成功した。

### 2026-12-17 名前変更の拒否表示と削除後の操作状態

- プロジェクト名の衝突時に通知がモーダル背後へ出る問題を修正し、ダイアログ内の通知領域へ表示する。セッション名の空白入力も送信前に検出し、同じ画面で案内する。
- 表示スモークで削除後の確認ボタンが無効のまま残ることを検出した。プロジェクト・セッションとも成功・失敗時にボタンを再有効化する。Electron IPCでは例外コードの伝達を前提にせず、空白名はUIと保存側の双方で拒否する。
- 表示・非表示で拒否、入力保持、保存状態、取消を確認した。通常suite 2,542成功・5スキップ、リンク専用5成功。Windows x64 / Electron 45.6.1の標準配布ビルドとソース版・配布版の表示スモーク各416チェックが成功した。

### 2026-12-17 設定初期化の保存失敗

- 初期化の保存失敗がモーダル背後に通知される問題を、所有する合成設定の実Electronスモークで再現した。通知をダイアログ内に表示し、保存中の取消・Escapeを抑止する。失敗後は操作を再有効化する。
- 初期化専用スモークで保存失敗、設定不変、取消、再試行、再起動後の全既定値とCore設定の復元を検証する。失敗注入は所有確認済みの専用スモーク実行に限定する。
- 通常suite 2,542成功・5スキップ、リンク専用5成功、非表示GUI成功。Windows x64 / Electron 45.6.1の標準配布ビルドとソース版・配布版の表示スモーク各416チェックが成功した。

### 2026-12-17 KoboldCppの未知の起動失敗診断

- 未分類の終了時に、許可した終了シグナルと標準出力・標準エラーの有無だけを診断へ渡す。出力本文と未知のシグナルは表示・記録しない。既知の障害分類を優先する。
- アダプターとアプリケーションの拒否・機密値除外テスト、Electronでの診断表示を検証した。通常suite 2,544成功・5スキップ、リンク専用5成功、非表示GUI成功。Windows x64 / Electron 45.6.1の標準配布ビルドとソース版・配布版の表示スモーク各416チェックが成功した。
- GitHub DNS取得は失敗したため、同版のローカルruntimeから一時ZIPを作成してビルドした。所有確認後に一時cacheを削除した。未知の原因の特定には実環境での追加診断が必要で、LTC-0251の部分対応を維持する。

- 起動、停止、起動中取消、予期しない終了、既知・未知の起動失敗の操作検査を共通化し、非表示Electronでも表示スモークと同じ経路を確認した。分離に伴い静的検査の参照先とsuite割当を更新した。初回の通常suiteは旧参照で失敗し、修正後に2,544成功・5スキップ、リンク専用5成功。非表示UI、Windows x64標準配布ビルド、ソース版・配布版の表示スモークが成功した。

### 2026-12-17 配布GUI操作証跡の区別

- 操作イベント未到達と状態検査による確認を配布スモークの集計で区別する。未確認の操作数も別に報告する。
- Windows x64配布スモークでは、言語横断の操作イベント未到達の操作要素37件と識別子なし9件を記録した。状態検査で確認した安定キー付き41件、識別子なし9件、未確認の操作要素0件。状態検査は操作イベントの代替証拠として区別して扱う。
- 追加集計により、安定キー付き37件と識別子なし9件は非表示・無効・閉じた状態の観測だけであることを確認した。操作イベント到達や個別操作の成功はこれらの集計からは判断できない。表示可能な各経路の操作同等性は引き続き検証する。
- 通常suite 2,545成功・5スキップ、リンク専用5成功。ソース版・配布版の表示スモークは成功し、配布版で状態観測のみの件数を確認した。テスト集計のみの変更のため標準配布物の再ビルドは不要だった。
- 状態観測のみの安定キーを配布結果に出力した。セッション名変更は値の直接代入だけで入力イベントが届かなかったため、拒否・取消・保存の各入力でイベントを配送するよう修正した。非表示UIと表示スモークが同じ検査を実施する。最新の状態のみ件数の再集計は次回の配布スモークで確認する。
- 修正後の通常suite 2,546成功・5スキップ、リンク専用5成功、非表示UI、ソース版・配布版の表示スモーク、Windows x64標準配布ビルドが成功した。一時ZIPは所有確認後に削除した。

### 2026-12-17 設定値の実操作と保存検証

- アプリケーション・生成設定の11項目を表示・非表示GUIで共通操作し、変更イベント、保存読戻し、元の値への復元を確認した。隔離した合成設定の復元後に実際のJSONファイルと実行時設定を照合した。
- インデントの範囲外入力を拒否し、保存内容が変わらず通知が表示されることを検証した。初回のファイル確認でスコープ外のAdapterを参照した問題を修正し、再検証した。
- 通常suite 2,547成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準配布ビルド、ソース版・配布版の表示スモークが成功した。全設定項目の操作網羅は引き続き検証する。
- 検査を15項目に拡張し、コンテキスト圧縮ロール、ワークフロー定義・設定ファイル、コマンド許可規則の参照も変更・保存・復元した。不正なインデント値の拒否と通知、ファイル不変を確認した。最終検証も同じ件数で成功し、一時ZIPを所有確認後に削除した。

### 2026-12-17 最近のセッション表示数

- IPCが表示数を10に固定し、設定値を無視していた問題を修正した。検索アプリケーションは呼出し時の設定を参照し、保存後に一覧を再取得する。
- 0件でも固定済み・未読の有効な会話を表示する既存規則を維持した。単体テストで動的変更と固定・未読・アーカイブの境界を確認した。
- 非表示・表示GUIで合成会話の表示数変更、一覧の絞り込み、設定復元を検査した。通常suite 2,550成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準配布ビルド、ソース版・配布版の表示スモークが成功した。一時ZIPは所有確認後に削除した。
- 通常suite 2,545成功・5スキップ、リンク専用5成功。配布GUIスモーク成功。一時runtime ZIPは所有確認後に削除した。
- 表示数の既定値を従来の10件に統一し、保存済みの利用者設定は維持した。最終検証は通常suite 2,552成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準配布ビルド、ソース版・配布版の表示スモークが成功した。一時ZIPの削除を確認した。

### 2026-12-17 最近のセッション表示数の入力境界

- GUIの0〜100という入力範囲を保存側でも検証し、範囲外・非整数・型不一致を保存前に拒否する。既存の保存済み設定は自動変更しない。
- 0と100の保存、拒否時の書込みなしを単体テストで確認した。表示・非表示GUIでは101の入力拒否、通知、一覧と保存値の維持、元の値への復元を確認した。
- 通常suite 2,553成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1の標準配布ビルドとソース版・配布版の表示スモーク成功。一時ZIPは所有確認後に削除した。

### 2026-12-17 MCP stdio終了失敗の回復

- 終了処理が失敗すると破棄済み扱いになり、再試行できずストリームが残る問題を修正した。待機要求を取消し、並行終了は同じ処理を待ち、失敗後も終了を再試行できる。
- 停止失敗、ストリーム解放、待機取消、再試行、同時終了の単体テストと、合成MCPプロセスの一覧・呼出し・終了スモークが成功した。実プロセスの終了失敗自体は故障注入した単体テストで確認した。
- 通常suite 2,555成功・5スキップ、リンク専用5成功。Windows x64標準配布ビルドとソース版・配布版表示スモークが成功し、一時ZIPを所有確認後に削除した。

### 2026-12-17 MCP stdio全体期限

- 通知ごとの読取り期限の再設定で操作全体が長期化する経路を修正した。許可コマンドの期限を起動・初期化・要求応答で共有し、取消を書込みにも伝播する。
- 起動通知前の取消、遅延起動の停止、書込み待機の取消、通知後の期限切れと停止を故障注入で確認した。個別読取りは最大300秒、全体期限後の停止は既存のプロセス停止期限を使用する。
- 通常suite 2,558成功・5スキップ、リンク専用5成功、MCP実プロセススモーク成功。Windows x64標準配布ビルドとソース版・配布版表示スモークが成功した。一時ZIPを所有確認後に削除した。

### 2026-12-17 セッション復帰点のプロセス間排他

- 復帰点の一覧・容量取得・作成・復元・削除・孤立データ整理に既存のセッション実行ロックを適用した。他プロセスの実行中は変更を拒否する。
- 表示スモークで一覧と容量取得の同時実行が競合したため、同一プロセス内はセッション単位で直列化した。失敗後の後続処理とロック解放を単体テストで確認した。
- 実プロセスのロック保持中の拒否と解放後の取得を専用スモークで確認した。通常suite 2,561成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64配布ビルド、ソース版・配布版表示スモークが成功した。一時ZIPは所有確認後に削除した。

### 2026-12-17 セッション削除のプロセス間排他

- セッション削除時の活動記録確認と削除の間に別プロセスが起動できる競合を修正した。実行ロックを取得し、検証済みのセッションを同じ親ディレクトリ内へ原子的に退避してから削除する。
- 未復旧の操作記録や再解析ポイントは引き続き拒否する。退避後の削除失敗では退避先をエラーに残す。CLIの独立した組立箇所にもロックを接続した。
- ロック拒否・保持・解放の単体テスト、実ファイルの退避と削除の専用スモーク、通常suite 2,563成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準配布ビルド、ソース版・配布版表示スモークが成功した。一時ZIPは所有確認後に削除した。

### 2026-12-17 セッション情報更新のプロセス間排他

- 名前、分類、固定・アーカイブ状態、プロンプト履歴・構成、作業プロフィール、モデルプリセット、要約の利用者操作で実行ロックを取得する。実行中の別プロセスによるメタデータの上書きを拒否する。
- ロール実行中の自動命名と知識証拠保存は既存の実行側ロックを使う。利用者操作の拒否時に保存しないこと、保存失敗後にロックを解放して再実行できることを検証した。
- 通常suite 2,565成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準配布ビルド、ソース版・配布版表示スモークが成功した。一時ZIPは所有確認後に削除した。

### 2026-12-17 アーカイブ往復検査の共有

- 表示・非表示でアーカイブ、通常一覧からの除外、専用一覧と検索、復元、分類・更新日時の保持、ダイアログ終了を同じ操作で確認する。検索文字列も元に戻す。
- 合成DOMの単体テストで往復と分類変更の検出を確認した。通常suite 2,567成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査が成功した。
- 優先項目0は継続する。OSフォーカス・実ポインター・ネイティブ操作は表示側に残し、その他の個別経路も同等性を確認してから移行する。
- 優先項目5では設定検索とセッション分岐一覧の旧起動・検査参照、現行実装と検査、削除条件を[移行台帳](NODEJS_MIGRATION_TRACEABILITY.md)に記録した。旧参照が残るため削除していない。台帳の参照検査を含む最終通常suiteは2,568成功・5スキップ、リンク専用5成功。

### 2026-12-17 プロジェクト設定のプロセス間排他

- GUI・CLI・共有実行基盤が同じプロジェクトルートのロックを使用する。設定の読取りから保存、作成・改名・削除を直列化する。取得の有限再試行、拒否、保存失敗後の解放を検証した。
- 合成子プロセスがロック解放を待ち、先行設定を保持して保存することを確認した。実行中セッションや外部移行ツールの排他は対象外で、別途検証を要する。
- 通常suite 2,572成功・5スキップ、リンク専用5成功、専用排他スモーク、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査が成功した。一時ZIPは所有確認後に削除した。

### 2026-12-17 プロジェクト操作とセッション実行開始の競合防止

- 実行ロック取得とセッション作成・分岐をプロジェクト変更ロックと調整する。分岐元の実行ロックを保持し、安全な取得済みロックのみ許可する。未復旧の操作記録と不正な識別子は拒否する。
- 実プロセスで実行中の改名・削除拒否、プロジェクトロック解放までの実行ロック待機を確認した。初回非表示GUIで分岐が自身のロックを活動中と誤判定したため修正し、再検証した。
- 通常suite 2,580成功・5スキップ、リンク専用5成功、排他スモーク、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査が成功した。一時ZIPを所有確認後に削除した。

### 2026-12-17 LTC-0001 資産変更の逆依存

- `new URL(..., import.meta.url)` によるHTML・CSS・JSON参照を変更テスト選択へ含めた。リポジトリルートへの移動を静的に確認できる `path.join`・`path.resolve` のリテラル参照も追加した。実リポジトリの会話表示テストへの到達と、CSS変更指定による265テストの成功を確認した。
- 通常suite 2,582成功・5スキップ、リンク専用5成功。任意の実行時参照と旧基盤依存の全域照合は残るため、LTC-0001は部分対応を維持する。

### 2026-12-17 会話表示の共有検査

- 非表示・表示スモークで、送信した依頼の右端、回答の左端、依頼から回答への表示順序を実測する。過去の同文回答がある場合に別の依頼へ対応付ける失敗を再現し、対象依頼以降の回答だけを照合する回帰テストを追加した。
- 通常suite 2,583成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモークが成功した。配布版は416検査成功。一時ZIPは所有確認後に削除した。
- 優先項目0は継続する。実ポインター・OSフォーカス・ネイティブ操作の確認は表示側に維持し、その他の個別ダイアログと拒否経路の同等性を引き続き検証する。

### 2026-12-17 設定入力の拒否と再起動

- プロジェクト名とリソース利用者IDの不正パスを入力し、保存値が変わらず入力欄が復元されることを表示・非表示で検査する。KoboldCpp起動引数は不正JSONと予約引数を同様に拒否する。
- 有効な起動引数の保存はアプリ再起動を伴う。空のプロジェクト環境でGUIから合成引数を保存し、別プロセスで再起動した後の設定ファイルとGUI表示を照合する。再起動を伴う検査は明示表示スモークに置く。
- 通常suite 2,586成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモークが成功した。配布版416検査成功。一時ZIPは所有確認後に削除した。優先項目0の残る個別ダイアログの検証は継続する。

### 2026-12-17 LTC-0251 未知のKoboldCpp終了状態

- 未知のWindows終了状態を符号付き・符号なしの双方から正規化し、GUIに16進値と確認対象を表示する。診断値は終了コードとの一致を検証し、任意の出力本文は保存しない。
- 合成終了状態のGUI表示と不正な診断値の拒否を検証した。通常suite 2,587成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモークが成功した。一時ZIPは所有確認後に削除した。
- 実バイナリの未知障害を網羅できていないため、LTC-0251は部分対応を維持する。

### 2026-12-17 LTC-0093 成果物証拠のパス照合

- 証拠中の別ディレクトリ、親ディレクトリ、追加拡張子、子パスを要求ファイルの証拠として受理する不具合を修正した。相対パスの区切りと句読点を考慮し、要求パスの完全一致を確認する。
- 実ファイルが存在していても不一致の証拠を拒否する回帰テストを追加した。通常suite 2,588成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモークが成功した。一時ZIPは所有確認後に削除した。
- 証拠の自由記述が成果物の意味を正確に説明しているかは引き続きVerifierの判断と検証を要する。LTC-0093は部分対応を維持する。

### 2026-12-17 LTC-0001 表示資産の間接依存

- HTMLの参照先、CSSの `@import` と `url()` を逆依存グラフに含める。SVG変更からHTMLを参照するテストまで到達することを合成例と実リポジトリで確認した。
- 通常suite 2,589成功・5スキップ、リンク専用5成功。実アイコン指定の変更テスト選択は68ファイル・407成功。動的に生成する参照の全域監査は残るためLTC-0001は部分対応を維持する。製品GUIのソース・資産は変更していない。

### 2026-12-17 MCP stdio実プロセスの取消

- Nodeの明示実行スモークに、応答を保留する合成サーバーへの呼び出し取消を追加した。取消の拒否と、探索・呼び出し・取消で生成した全4プロセスの終了を確認する。
- Windows x64 / Nodeの `npm run smoke:mcp-stdio`、通常suite 2,589成功・5スキップ、リンク専用5成功。実MCPサーバーと外部通信は使用していない。

### 2026-12-17 旧プロジェクト移行の途中失敗

- 複数コピーの途中失敗時、完了済みの名前、失敗対象、確認済み計画ハッシュをCLIの標準エラーに出力する。後続コピーは開始せず、完了済みコピーと元データは保持する。残存物を確認して再計画する。
- 合成3件の2件目を失敗させる単体テスト、旧移行の実プロセススモーク、通常suite 2,590成功・5スキップ、リンク専用5成功。実データは使用していない。

### 2026-12-17 コマンド実行と変更テスト台帳

- コマンド実行スモークでCore評価用の共有fixtureが未分類のため、変更テスト選択が失敗した。台帳に対応テストを登録し、実リポジトリの選択回帰テストを追加した。
- Windows x64 / Node 22で `smoke:command` が成功した。許可済みコマンド、変更対象テスト2,017成功・5スキップ、タイムアウト後の親子プロセス終了を確認した。通常suite 2,591成功・5スキップ、リンク専用5成功。

### 2026-12-17 実プロセス失敗時の既存ファイル復元

- Executor統合スモークを拡張し、承認済みコマンドの開始直前に既存ファイルの変更を確認する。コマンド失敗後は新規ファイルの除去、既存ファイルのBOM・改行を含む元バイト列の復元、journalの解消を検査する。
- Windows x64 / Node 22で `smoke:executor-process` が成功した。PDF.jsの任意描画用canvas警告があるが、合成PDF/EPUBの本文抽出と出典照合は成功。通常suite 2,591成功・5スキップ、リンク専用5成功。

### 2026-12-17 Core実測の予定と欠測

- 起動前に生成条件を解決して保存用に保持する。起動後にしか条件が定まらない場合の空計測保存失敗を防ぎ、設定解決前の失敗は未解決として記録する。CLIの処理順契約も確認した。実プロセスの中断経路は未検証である。
- 最初の計測前に中断した場合も、初期化済みの実測では予定全件の欠測と失敗理由・後処理結果を成果物に保存する。予定のない空計測は拒否する。合成単体テストと構文検査、通常suite 2,601成功・5スキップ、リンク専用5成功。実モデル起動は未実施。

- 実測結果に選択ケースIDと予定反復数を保存し、欠測一覧を算出する。予定外のケース・反復を拒否し、欠測がある実行は失敗とする。中断後も未実行範囲を追跡できる。
- 合成計測の完走・欠測・予定外入力を単体テストした。通常suite 2,592成功・5スキップ、リンク専用5成功。実モデル再測定は実行許可待ちのため未実施。

### 2026-12-17 Core成果物証拠のバイト照合

- UTF-8復号でBOMが失われる問題を修正した。成果物をUTF-8またはBase64で保存し、保存前に復元バイト列のSHA-256と長さを照合する。
- BOM・CRLF・バイナリの往復と改変証拠の拒否を確認した。通常suite 2,593成功・5スキップ、リンク専用5成功。実モデルの再測定は未実施。

### 2026-12-17 Core完走とReporter回答の照合

- 完走フラグだけでは成功とせず、最終ロールと保存済みReporter結果に空でない回答があり、実際の回答と一致することを確認する。報告された完走と証拠付き完走を別項目で保持する。
- 回答欠落・結果欠落・回答不一致の回帰テストを追加した。通常suite 2,594成功・5スキップ、リンク専用5成功。実モデルの再測定は未実施。

### 2026-12-17 Node実行環境とCI証拠

- Windows x64で `test:electron-node` が451ファイル・2,594成功・5スキップを確認した。Node CLI実プロセスの作成・保存・履歴・書き出し・取り込みも成功した。
- GitHub Actionsのワークフロー画面と公開APIへの取得はアクセス不可だった。現行ツリーのremote CI実行結果は未確認とする。認証済みの実行履歴取得環境でWindows/macOS/Linux・Node 22/24の各laneを照合する必要がある。
- `review-to-apply` の実モデル再評価はGPU・メモリ・127.0.0.1通信の実行許可を依頼中。許可までは起動しない。

### 2026-12-17 旧テストの一時領域保護

- 旧PowerShellテストの共通一時領域にGUIDと所有マーカーを付け、削除前に直接の一時領域配下であること、再解析ポイントがないこと、所有権が一致することを検査する。例外時も環境変数を復元する。
- 所有権不一致と稼働プロセスを拒否する独立テストを追加した。392件の旧テスト対応表は元のID・名称を維持し、移動した行番号を更新した。
- Windows PowerShell 5.1で独立テストとカタログ選択テストが成功した。通常Node suiteとリンク専用5件も成功した。旧PowerShell suite全体は今回再実行していない。
- `npm run test:ui` のGUI各suiteとWindows Electron非表示検査も成功した。設定検索42配置・30ラベル経路、会話・プロジェクト・セッション操作を確認した。

### 2026-12-17 Core評価ケースIDの横断検査

- 別ファイルや同一ファイルでケースIDが重複すると、実測結果と入力の対応が曖昧になる。全評価集合の事前検査でUnicode正規化後の重複を拒否する。
- 重複を再現する失敗テストを追加し、修正後の成功と既存8集合186件の検査を確認した。通常Node suite 2,595成功・5スキップ、リンク専用5成功。実モデル測定は未実施。

### 2026-12-17 非表示セッションタグ操作

- タグ編集の取消、17件入力の拒否、重複除去を伴う保存を非表示GUIでも操作し、保存内容と一覧表示を照合する。ダイアログ終了イベントを待ってから再度開く。
- 初回の非表示検査は終了イベント待ち不足で失敗した。修正後、通常Node suite 2,596成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。
- Windows x64 / Electron 45.6.1の標準配布ビルド、ソース版・配布版の表示スモーク各416検査が成功した。英語表示の未操作・未分類項目の監査は継続する。

### 2026-12-17 非表示の復帰点往復

- 合成会話で復帰点を作り、後続依頼を追加する。復元取消で後続依頼が残り、確定復元で保存時の会話と画面表示に戻り、削除後は一覧・保存先から消えることを検査する。
- クエリ本文の改変は復帰点のハッシュ契約により拒否されたため、元の本文を維持した後続依頼で往復を検証した。ダイアログ終了イベントを待ち、再表示の競合を防ぐ。
- 依存カタログの所属を修正後、通常Node suite 2,597成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査が成功した。

### 2026-12-17 非表示セッション分類

- 合成セッションの状態、優先度、固定、未読を画面操作し、保存値と元の値への復元を検査する。
- 通常Node suite 2,598成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査も成功した。

### 2026-12-17 非表示セッション要約

- 合成会話の要約編集を取消し、生成候補が明示保存まで永続化されないことを確認した。生成結果と手動置換を保存し、前版への復元を保存値で確認する。
- 通常Node suite 2,599成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査も成功した。

### 2026-12-17 非表示の知識メモ操作

- 合成プロジェクトで不正JSONの拒否と取消後の保存値保持、合成Markdownの取込、編集後の保存を非表示GUIで照合した。実際のファイル選択やPDF・他形式の検査は表示・専用スモークに残す。
- 通常Node suite 2,600成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査が成功した。

### 2026-12-17 非表示のクイックリクエスト管理

- プロジェクトメニューから管理画面を開き、取込プレビューと取消で保存値が変わらないこと、保存後の再読込を表示・非表示で共有検査した。実際の送信ボタンを操作する。
- 通常Node suite 2,602成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布ビルド、ソース版・配布版表示スモーク各416検査が成功した。実ポインターとOSフォーカスの確認は表示側に維持する。

### 2026-12-17 LTC-0055 セキュリティ計測の条件別証拠

- 所見の原文引用、役割順、無変更、Reporter回答、リスク・所見・対処・回答の採点結果を計測成果物に保存する。保存時に原本とロール結果から再計算し、欠落・改変された採点結果を拒否する。
- 合成成功・不合格・採点改変の回帰テストを追加した。通常Node suite 2,603成功・5スキップ、リンク専用5成功。実モデルでの安全レビュー完走と証跡取得は未実施のためLTC-0055は部分対応を維持する。

### 2026-12-17 LTC-0011・LTC-0012 音声実測経路

- Windowsの英語音声合成をメモリ内WAVとして生成し、アプリの文字起こし経路と既知語の採点を使う明示実行laneを追加した。結果には文字起こし本文を含めない。
- `node tests-node/run-whisper-local-evaluation.js --check-synthesis` は通信なしの音声生成確認。実測はWhisperを読み込んだ既存KoboldCppのHTTPループバックURLを `ATARAXIA_WHISPER_API_SERVER` に明示し、接続許可を確保して `npm run integration:whisper-local` を実行する。タイムアウトは120秒。音声合成にはWindowsのen-US音声が必要。
- Windowsで合成WAV 106,504バイトを生成し、合成HTTP fixtureでアプリ経路と本文を含めない結果を確認した。実モデル応答およびKoboldCpp側ログは未確認。LTC-0011・LTC-0012は部分対応を維持する。

### 2026-12-17 LTC-0001 ルート参照の逆依存

- `path.join` の複数の固定要素と、リポジトリルートを基準にしたURL・ディレクトリ列挙を変更テスト選択へ追加した。動的な要素や外部URLは推測しない。
- 合成例と実リポジトリの設定・プロンプト参照を検査した。実際の変更パス指定で18件、通常suite 2,608成功・5スキップ、リンク専用5成功。任意の動的参照の監査は継続する。

### 2026-12-17 OS別CIの工程結果台帳

- 各OS・Node版の実行で、工程の成功・失敗・取消・スキップ・未報告をコミットとともにJSONへ記録する。旧PowerShell工程も別成果物として保存する。全対象工程が成功した場合だけ台帳を完了とする。
- Windows x64で通常Node suite 2,612成功・5スキップ、リンク専用5成功、Electron Node suite 2,612成功・5スキップを確認した。台帳のOS別選択と失敗・欠測の契約を単体検証した。
- [公開実行 #7](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832)は旧コミットの失敗である。現行差分のCI実行とmacOS/Linuxの結果は未確認。公開承認後に全matrix成果物を取得して照合する。

### 2026-12-17 旧WPFアダプターの削除境界

- 動的生成関数の台帳に含まれなかった8アダプターについて、機能別の現行担当・検証先・削除条件・復旧方法を補足した。起動スクリプトの参照と全アダプターの分類漏れをテストする。
- 現役の旧GUI起動・検査参照が残るため削除は保留する。各機能の全操作と旧suiteの依存を照合し、削除前の復旧点と回帰確認を用意してから個別に判断する。代表テストの存在だけでは置換完了としない。
- OS標準タイトルバー設定の契約テストも追加した。Windows x64の通常Node・Electron Node suiteは各2,614成功・5スキップ、リンク専用5成功。旧GUIの削除と他OS検証は未実施。

### 2026-12-17 拡大入力の高倍率検査を非表示へ移行

- 200%の拡大入力ダイアログで、閉じる操作の到達性・フォーカス復帰・下書き保持を表示版と非表示版の共通検査にした。実ポインターやOSフォーカスの検査は表示版に残す。
- 初回の非表示検査では操作開始時のフォーカス設定が不足していたため失敗した。開始時に展開ボタンへフォーカスしてから再検査し成功した。
- 表示スモークで失敗ターンの復帰点参照が保存に先行したため、送信可能状態と保存済み依頼を待つよう変更した。設定検索の配置検査も一度失敗し、再実行では成功した。再発時に失敗項目と配置を出力する診断を追加した。設定検索失敗の根本原因は未確定。
- Windows x64 / Electron 45.6.1で通常Node・Electron Node各2,616成功・5スキップ、リンク専用5成功、GUI suite・非表示・ソース表示・配布表示スモークが成功。標準Windows配布先を上書き更新した。

### 2026-12-17 OS別CIの独立工程と期限

- 先行テストが失敗すると後続の独立レーンが既定の成功条件でスキップされるため、依存導入成功後は取消を除いて各レーンを実行する。OS別条件と最終台帳の失敗判定は維持する。
- Windowsで全件Nodeは約12秒、Electron Nodeは約21秒、GUI表示スモークは約100秒を要した。全件NodeとElectron Nodeの内部期限を120秒、CI工程を5分に分離した。個別Node suiteの20秒期限は維持する。GUI表示は5分、非表示は3分、配布スモークは6分の工程上限とする。
- Windows x64で通常Node・Electron Node各2,627成功・5スキップ、リンク専用5成功。CI条件と期限の契約テストが成功した。[公開実行 #7](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832)は旧コミットの失敗で、ログ閲覧にはサインインが必要。現行差分のmacOS/Linuxおよび公開matrixは未確認。公開後に全レーンの台帳を照合する。
- CI台帳に実行IDと再実行回数を記録し、コミット・実行ID・Node版の識別情報が欠ける場合も未完了とする。識別情報欠落と工程失敗の双方を単体検証した。

### 2026-12-17 プロジェクト検索配置の非表示検査

- 検索前、合致時、該当なしの検索欄と一覧の間隔を非表示Electronで検査する。展開状態の切替、状態表示、最近のセッションの非表示、末尾余白の判定値を維持し、表示スモークの重複測定を除いた。実ポインターとOSフォーカスの検査は表示側に残す。
- Windows x64で通常Node 2,631成功・5スキップ、リンク専用5成功、GUI一式、非表示操作、Windows x64 / Electron 45.6.1標準配布ビルドと配布GUIスモークが成功した。
- コマンド実行スモークの旧PowerShellテスト分類と一時領域の除外を修正した。Executorの一時領域削除はWindowsの一時的な競合を再試行する。両スモークを再実行して成功した。
- 初回の削除失敗では `tests-node/.ataraxia-test-fixtures/executor-process-9cadba2c-f044-468d-a218-dc4e08044f1e` に残存物があり、所有マーカーが失われていたため追加削除を行わなかった。所有確認ができる環境で残存物を確認する必要がある。

### 2026-12-17 設定操作の拒否・取消

- 全設定初期化ダイアログを開き、キャンセルに初期フォーカスがあることと取消後の保存値不変を確認する。モデルAPI方式への不正値入力は元の値へ戻り、設定全体が変わらないことを確認する。表示・非表示の共通操作検査に接続した。
- Windows x64の通常Node 2,632成功・5スキップ、リンク専用5成功、GUI一式と非表示操作、Electron 45.6.1標準配布ビルド・配布GUIスモークが成功した。初期化確定と再起動後の復元は専用の隔離スモークに維持する。

### 2026-12-17 LTC-0001 動的な言語ファイル参照

- リポジトリルートが確定し、ファイル名のみを補間する参照について、同じディレクトリと拡張子の変更を逆依存に含める。未知のルートや別ディレクトリ・別拡張子は対象にしない。
- 合成例と実際の日本語・英語の変更パスからCLI統合テストへの到達を確認した。実行時に任意のパスを組み立てる参照の監査は継続する。通常Node 2,633成功・5スキップ、リンク専用5成功。

### 2026-12-17 LTC-0343 実モデル再評価

- ユーザーが並行利用の競合を了承し、12BモデルとKoboldCppの127.0.0.1:5001限定の再評価を許可した。ほかのプロセスは停止せず、資源制限も変更していない。
- 初回は全工程が完走したが、日本語の「ファイル名内の」を別パスと誤認して検証を拒否した。日本語の助詞を認識する境界検査と再試行時の証拠形式の指示を修正し、別パス・追加拡張子の拒否を含む回帰テストを追加した。
- 再測定は生提案・正規化・実行列・全工程・回答受入が各1/1成功。整数除算の修正と200/10の回帰アサーションの実体、Verifierの成功、Reporterの説明、外部コマンド未実行、プロセス終了・所有作業域削除を確認した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T00-07-43.822Z-e311cfb8-6e7e-4acb-ba48-682892bf485c.json`
- 12Bの単一開発ケースの結果であり、独立保留集合や他モデルへの一般化は未確認。通常Node 2,636成功・5スキップ、リンク専用5成功、GUI一式とWindows x64配布ビルド・配布GUIスモークが成功した。

### 2026-12-17 実測証跡による移行項目の再照合

- LTC-0057・0062・0090・0091をcoveredへ更新した。名前付きベンチマーク選択、モデルと実行ファイルのハッシュ、生成条件・seed・所要時間、Core提案と実行列、Verifier根拠、Reporter回答、成果物の内容とハッシュを実測結果 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T00-07-43.822Z-e311cfb8-6e7e-4acb-ba48-682892bf485c.json`と照合した。12Bのreview-to-apply 1件に限る。全ケースの成功率は未評価。

- LTC-0092をcoveredへ更新した。検証条件を満たさなかった実測結果 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-39-44.738Z-81d1ffc8-8a47-42f4-b342-1e004f255a55.json`で失敗状態、全ロール結果、Reporterの未完了回答、プロセス停止と作業域削除を確認した。

### 2026-12-17 日本語引継ぎレビューの検証準備

- LTC-0341の旧依頼を使う専用ベンチマークと、原本保持・Reviewer→Reporter順・二つの解釈と未確定性を検査する評価器を追加した。単体テストは成功。実モデル評価は別途許可待ちで、partialを維持する。
- 通常suite 2,638成功・5スキップ、リンク専用5成功。今回の変更はテスト・資料のみで、GUI配布物は変更していない。

- LTC-0060は算術の実モデル実測 `runtime/koboldcpp/measurements/workflow-e2e-implicit-information-049276F4-seed42-20261204T180602Z-215db1cf4948413e87e58653028ce8d0.json`でCore→Researcher→Reporterと日本語の加算理由を照合し、coveredへ更新した。

- LTC-0341は引継ぎレビュー実測 `runtime/koboldcpp/measurements/workflow-e2e-document-review-8CFE39C9-seed42-20261202T025834Z-6c25f7b33f04435d98689e4fb7eab361.json`を現行評価器で再照合した。原本内容とSHA256、Reviewer→Reporter、曖昧さと未確定性、無変更の回答が一致したためcoveredへ更新した。

- 再監査でLTC-0060・0341の実測は旧PowerShell経路と判明したためpartialに戻した。現行評価器による回答の再採点は成功。Node版runnerの実モデル完走を別途確認する。

- LTC-0092は採点失敗とワークフロー途中失敗を区別してpartialに戻した。途中失敗時の部分ロール保存は合成テスト済みで、実モデル経路は未確認。

- LTC-0060は旧依頼の専用ベンチマークを追加し、Researcher→Reporter、作業領域無変更、コマンド未実行、日本語の説明を検査する。実モデル評価は未実施のためpartialを維持する。
- 3シナリオの保存時再採点と改変拒否を検証した。通常suite 2,644成功・5スキップ、リンク専用5成功。GUI配布対象の変更はない。

### 2026-12-17 Node実モデル評価の照合

- LTC-0060は算術 `runtime/koboldcpp/measurements/intent-measurements-implicit-information-benchmark-8cfe39c9-2026-12-17T00-57-53.254Z-b2b3279d-f708-4df3-9c8d-16def8958d97.json`、LTC-0340は承認期限レビュー `runtime/koboldcpp/measurements/intent-measurements-read-only-review-benchmark-8cfe39c9-2026-12-17T00-59-06.307Z-3af31e5d-8161-4d51-a6a1-ae74ece492f3.json`、LTC-0341は引継ぎレビュー `runtime/koboldcpp/measurements/intent-measurements-handoff-review-benchmark-8cfe39c9-2026-12-17T00-56-51.443Z-c74d301d-6308-444c-a97d-adad255c8d28.json`でNode版の全工程と回答を確認した。
- LTC-0344・0345はコマンド評価 `runtime/koboldcpp/measurements/intent-measurements-command-workflow-benchmark-8cfe39c9-2026-12-17T00-43-34.150Z-01226799-23dc-4781-ab8d-3ad0e496cf6d.json`で許可コマンド、実行結果、成果物、Verifier、Reporter、高優先度設定を照合した。各評価は12B、seed 123、温度0.2の各1ケースで、プロセス終了と所有作業域の削除を確認した。
- レビュー所見の英語が日本語回答を上書きする経路と、自然な未定義・無変更表現を採点できない問題を修正した。LTC-0346は実測 `runtime/koboldcpp/measurements/intent-measurements-security-workflow-live-benchmark-8cfe39c9-2026-12-17T01-00-35.015Z-88e9fdd2-24d8-40cc-a80b-9447a22d82e1.json`で観測根拠の検証を通過できず、partialを維持する。再開時は拒否された所見の根拠・リスク水準・入力証拠を合成再現し、検証条件を維持して再測定する。
- LTC-0089はコマンド評価の成功時とセキュリティ評価の失敗時に、所有作業域の削除とプロセス終了を確認したためcoveredへ更新した。通常Node 2,648成功・5スキップ、リンク専用5成功、GUI非表示統合、Windows x64 / Electron 45.6.1標準配布更新、ソース版・配布版GUI各416チェックが成功した。
- LTC-0346は提示されたコードブロックも実装証拠として検査し、実在する引用による要求元の確認と自然な内包表現の採点を追加した。観測所見、リスク、対処、未確認事項、回答、無変更を再測定 `runtime/koboldcpp/measurements/intent-measurements-security-workflow-live-benchmark-8cfe39c9-2026-12-17T01-17-38.982Z-cb7c8249-66ca-4c37-b92a-2cdd1e7148b7.json`で確認し、coveredへ更新した。開発集合の陽性1件に限定する。
- LTC-0055は英日5対照の静的契約、全件を実行する行列、保存時の再採点を追加した。全件測定 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T01-30-53.547Z-8bb70d44-e206-4840-8785-b8b7aa70478d.json`は5件実行、2件合格、3件不合格。静的な対照と計測経路をcoveredとし、モデル品質の全件合格は未達とする。英語の証拠内の計画語による余分なPlanner、陽性の根拠検証、共用端末の所見不足を次の調査対象とする。
- 証拠内の「We plan to」を計画依頼と誤認する分類を修正した。再測定 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T01-38-15.068Z-05a12892-383d-4159-97c9-ec14cd9bbef7.json`は3/5合格。報告済み挙動の指示を追加した試行は2/5 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T01-44-40.165Z-dc01a762-78d1-4381-b343-92dc9548366c.json`となり、指示追加を取り消した。日本語の陽性例の根拠検証と共用端末の対処不足が残る。
- 最終検証で通常Node 2,651成功・5スキップ、リンク専用5成功、GUI非表示統合とWindows x64標準配布更新、ソース版・配布版GUI各416チェックが成功した。統合計画全体は未完了。

### 2026-12-17 セキュリティレビューの拒否理由の追跡

- レビューとReporterの拒否を、入力本文を含まない固定識別子で記録する。コード記法の検査は引用・所見・条件・要約・操作のどこで失敗したかを区別し、再試行時に該当箇所の修正指示を渡す。拒否条件は維持した。
- 5件の再測定 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T02-05-00.575Z-8616e16d-ade5-4f9f-9ab0-a5bb04437852.json`は3/5成功。日本語の正例は引用、共有端末の正例はReporterの所見記載で拒否された。
- 日本語の正例は引用と操作の書式に個別の修正指示を追加した後も再測定 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T02-18-34.661Z-4db8b1ce-038f-42a1-9a3c-f5a8103b3a7b.json`で引用と操作書式の拒否を交互に繰り返した。12B、seed 123、温度0.2。プロセス停止と所有作業域削除を確認した。検証条件を維持して原因を調査する。
- 通常Node 2,653成功・5スキップ、リンク専用5成功、GUI非表示統合が成功。Windows x64 / Electron 45.6.1の標準配布先を更新し、ソース版・配布版GUI各416チェックが成功した。実モデル品質と統合計画全体は未完了。

### 2026-12-17 レビュー証拠の原文参照と対処の具体化

- 提示資料の行から上限付きの原文候補を作り、レビューは候補IDを引用できる。保存前に同じ入力の原文へ解決し、未知IDと架空引用を拒否する。操作の単独識別子に付いた片側のバッククォートを除去し、未完のコードブロックは拒否する。
- 直接示されたコマンド処理と未確認の認可条件を区別する。報告済みの共有端末セッション残存には終了・再認証の対処を補い、直接パス読取には正規化と内包確認を明記する。代替回答は具体的な内包対処を優先する。
- 5件測定 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T02-48-18.854Z-c91a2c77-7433-4a67-a982-534f40e77fce.json`は2/5成功。日本語のコマンド処理は観測条件・未裏付け攻撃面の検証で失敗した。共有端末は必要所見の一部が不足した。全件成功は未達。
- 対処補足後のパス読取1件 `runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T03-04-30.327Z-10e83b6a-31d6-427d-ae2b-81b3198c4a10.json`は12B・seed 123・温度0.2で全工程と回答条件に合格した。プロセス停止と所有作業域削除を確認した。全件の再合格は未確認。
- 通常Node 2,660成功・5スキップ、リンク専用5成功、非表示GUI統合が成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版GUI各416チェックが成功した。

### 2026-12-17 KoboldCpp起動段階の診断

- LTC-0251の診断を拡張した。未知の失敗では出力本文を保持せず、最後に観測した起動段階を画面とログへ渡す。合成プロセスで分割出力、段階の初期化、非公開本文の非記録を検証した。
- 通常Nodeは2,663成功・5スキップ、リンク専用5成功。KoboldCpp合成プロセスのループバック統合、非表示GUI統合が成功した。Windows x64 / Electron 45.6.1の標準配布先を更新し、ソース版・配布版GUIは各416チェック成功。
- 実バイナリの未知の失敗原因は未確認のためLTC-0251は完了にしない。該当する失敗時に段階と固定識別子を収集し、再現条件と照合して再開する。

### 2026-12-17 生成パラメータの非表示検証

- 数値入力、範囲入力、シード自動選択、停止文字列、思考モードの入力イベントと内部JSONの同期を共有検査へ移した。非表示側では元の入力と内部JSONへの復元も必須とする。
- 初回の表示スモークで後続検査に残る変数参照の欠落を検出して修正した。Windows x64の通常Node 2,665成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモークが成功した。ソース版・配布版表示スモークは各416検査成功。Electron 45.6.1の標準配布先を更新した。
- 優先項目0の他の設定操作と拒否・取消経路の同等性確認は継続する。

### 2026-12-17 生成プリセットの非表示検証

- 共有プリセットの適用、個人プリセットの作成・更新・改名・削除と取消を表示版・非表示版の共通検査へ移した。保存読戻し、削除確認の初期フォーカス、取消後の保持、削除後の選択復帰を検査する。
- 通常Node 2,666成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモークは各416検査成功。
- プリセット取り込みの表示側検査は維持した。非表示側への移行は取り込みと取消の保存状態を照合してから判断する。

### 2026-12-17 プリセット取り込みの非表示検証

- 表示版と非表示版で取り込みダイアログの内容、取消時の設定保持、編集した名前での保存、選択中設定の維持を共有検査する。
- 通常Node 2,666成功・5スキップ、リンク専用5成功、GUI suite・非表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモークは各416検査成功。

### 2026-12-17 接続プロファイルの非表示検証

- 作成・選択切替・編集・接続確認・削除取消・削除中のEscape抑止・削除を表示版と非表示版の共通検査へ移した。初期件数を基準にし、削除後は元のプロファイル群の保存内容も照合する。
- 初回の非表示検査は固定件数の仮定で失敗した。開始時の件数を使う修正後、通常Node 2,667成功・5スキップ、リンク専用5成功、GUI suite・非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモークは各416検査成功。

### 2026-12-17 MCP資源・プロンプトの非表示検証

- 合成MCPの資源とプロンプトについて、一覧取得、読取専用プレビュー、取消時のフォーカスと下書き保持、未検証データの下書き挿入と未送信を表示版・非表示版で共有検査した。
- 表示側の結果変数の参照漏れを修正後、通常Node 2,668成功・5スキップ、リンク専用5成功、GUI suiteと非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモークは各416検査成功。

### 2026-12-17 MCPツール承認の非表示検証

- 合成MCPツールの設定保存、一覧、承認内容と配置、取消、成功、通信失敗後の旧結果消去、サーバー切替を表示版・非表示版の共有検査へ移した。
- 通常Node 2,669成功・5スキップ、リンク専用5成功、GUI suite・非表示検査が成功した。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモークは各416検査成功。認証情報の暗号化保存とOAuthの実環境境界は個別検証を維持する。

### 2026-12-17 MCP認証情報の非表示検証

- 合成Bearerの入力・保存・削除と、OS暗号化保存ファイルに平文が含まれないこと、削除後にファイルが消えることを表示版・非表示版の共通検査で確認した。平文保存の拒否を単体テストでも検証した。
- 通常Node 2,671成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。OAuthの実ブラウザー境界は表示側に維持する。優先項目0全体は継続中。

### 2026-12-17 OAuth操作の非表示検証

- OAuthの認証取消、PKCE認可URLとコールバック、暗号化資格情報の保存、切断取消・確定、失効2回、資格情報削除を非表示でも検証した。表示版は接続・取消を共有し、切断ダイアログの実寸法とフォーカス診断を維持する。実ブラウザーや外部認可サーバーは起動せず、合成境界を使用した。
- 通常Node 2,672成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。実ブラウザーの認可操作は引き続き実環境確認の対象とする。

### 2026-12-17 OpenAPI操作の非表示検証

- 設定の必須入力拒否・保存、資格情報のサーバー間分離、操作取得と切替時の旧結果消去、応答の明示挿入と会話不変、削除取消・確定・フォーカス復帰を表示版と非表示版で共通検査した。暗号化ファイルの識別子と平文不在、削除後の不在も確認した。
- 表示版では900×600のダイアログ実寸検査を維持する。通常Node 2,673成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。外部OpenAPIへの実通信はこの合成検査の対象外。

### 2026-12-17 Web検索操作の非表示検証

- 設定保存と正規化済みURLの永続化、検索中の閉鎖・再試行と旧結果の破棄、ページと検索参考情報の明示挿入、会話未送信を表示版・非表示版で共有検査した。合成検索先を使用した。
- 初回は保存確認がURL末尾の正規化を考慮せず失敗した。正規化した期待値へ修正後、通常Node 2,674成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。外部検索サービスとの実通信は未検証。

### 2026-12-17 メディア操作の非表示検証

- 対象セッションの選択完了、画像説明の編集、音声文字起こし、下書きへの明示挿入と未送信、結果破棄を表示版・非表示版で共有検査した。Chromiumの合成マイクを使い、実APIで取得したWAVの検査と入力指示・言語の配送も確認した。
- 通常Node 2,675成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。物理マイクの動作は未確認。

### 2026-12-17 ワークフロー途中失敗の実測証拠

- LTC-0092をcoveredへ更新した。会話復旧で実行状態が巻き戻るため、評価ランナーはモデル呼出し直前の状態を取得し、失敗時の証拠に使用する。通常の成功時は保存済み状態を使用する。
- 12B実測 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T05-03-11.831Z-e8a5c6f2-a607-406c-8ed6-c85357c0f31e.json`でVerifier直前に意図的な障害を注入し、Core・Improver・Executorの結果、作業成果物、未完了状態、プロセス停止、作業域削除を確認した。評価結果のfailは注入した障害による想定結果。自然発生するすべての障害経路の網羅を意味しない。
- 通常Node 2,679成功・5スキップ、リンク専用5成功。評価ランナー・テスト・資料の変更で、GUI配布対象の変更はない。

### 2026-12-17 複雑なワークフローの実モデル検証

- LTC-0088の旧移行計画・データ取込を現行ランナーの独立ケースへ移した。全ロール順、成果物構造、監査水準、回答、必須内容を検査し、保存時に再採点する。
- 移行計画 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T05-17-35.729Z-2855f7ad-5910-4f90-a92e-9314a9932151.json`とデータ取込 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T05-20-18.359Z-e097b73f-f7d5-4d13-9f7e-0d888d2f34b0.json`で全ロールと最終回答を確認した。移行計画は影響評価の記述不足、両ケースは実装資料不足の明示不足で採点不合格。partialを維持し、内容生成を改善して再評価する。
- 実測で発見した日本語の節ごとの箇条書き数、ファイル作成指示、節範囲の解析を修正した。証拠限定回答では検証済み見出し順を保持する。
- 通常Node 2,686成功・5スキップ、リンク専用5成功、GUI suite成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版スモーク各416検査成功。

### 2026-12-17 複数文の依頼条件の検証

- Executorの実プロンプトで要求内容と先行評価を各節に対応付け、資料不足を明示するよう指示を強化した。検証条件を日本語の文単位に分け、引用とコード内の句点は保持する。
- 12B再実測 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T05-40-06.399Z-e8a57dd8-16f0-4d6c-ab7a-c69216c8f2df.json`では全ロール完走後も移行計画の影響評価と資料不足の記載が不足した。Verifierの肯定は意味上の充足を保証しない。LTC-0088はpartialを維持する。
- 通常Node 2,689成功・5スキップ、リンク専用5成功、GUI suite成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版スモーク各416検査成功。

### 2026-12-17 複雑な実測の影響評価と未確認事項

- LTC-0088の評価器は影響評価が一項目だけでも合格可能だった。依頼ごとの影響評価対象と、成果物の最終節における実装資料不足の明示を別々に検査する回帰テストを追加した。
- 検査は日本語・英語の記述を対象とする。語句の存在だけでは評価の妥当性を保証できないため、成果物の意味上の未達は引き続き実測で確認する。LTC-0088はpartialを維持する。
- 通常Node 2,690成功・5スキップ、リンク専用5成功。保存済み移行計画の実測を再採点し、実装資料不足・未確認事項・移行内容の不足を検出した。新しい実モデル実行は行っていない。

### 2026-12-17 生成基準と構造化検証の実測

- Executorへ依頼・制約・計画の基準を個別に渡し、先行ロールの所見と成果物の各節を照合する指示を追加した。Verifierの応答スキーマは基準IDごとの根拠を要求し、既存の証拠一覧に変換する。根拠の内容検査は引き続き必要。
- 大きなtokenizer応答でコンテキスト判定前に失敗する経路に対し、応答上限を1 MiBへ変更した。明示上限の拒否も合成テストで確認した。実測の応答本文は保存していないため、上限超過の内訳は未確認。
- 12B再実測 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T06-14-28.102Z-a7613df8-0991-4036-b150-a166503608f7.json`では両ケースが全ロールを完走した。移行は影響内容・資料不足、取込は資料不足の明示が未達。移行のReporterは監査ラベルの再試行も失敗した。LTC-0088はpartialを維持する。
- 通常Node 2,694成功・5スキップ、リンク専用5成功、GUI suite成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク成功。

### 2026-12-17 モデル比較とプロンプト編集の非表示検証

- モデル比較の候補保存、取消時の状態保持とフォーカス復帰、候補と元回答の再選択を表示・非表示で共通検査した。取消後の再描画でフォーカス復帰先が失われる問題を修正した。
- プロジェクト・セッション双方のプロンプト編集で、不正入力の拒否、保存、元の内容への復元を共通検査した。新しい検査モジュールをテスト選択カタログへ登録した。
- 起動スモークが書き込み途中のJSONを読む競合を限定再試行で修正した。通常Node 2,696成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。
- 実ポインター、OSフォーカス、ネイティブ操作、配布物起動は表示側に維持する。その他の操作は表示側の検査と非表示側の対応を引き続き照合する。優先項目0全体は継続中。

### 2026-12-17 回答改訂の非表示検証

- 改訂テンプレートの保存、取消時のフォーカスと状態保持、テンプレート選択、生成プレビュー、編集した候補の保存、元回答の再選択を表示・非表示で共通検査した。
- 入力イベントの契約テストを共有モジュールに対応させた。通常Node 2,697成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。

### 2026-12-17 セッション検索構文の非表示検証

- 12構文の検索入力、両一覧の検索中・完了状態、対象セッションの一致・不一致を共有検査した。合成セッションのタグと固定状態は検査後に復元する。
- 通常Node 2,697成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0の残る実画面固有経路は継続監査する。

### 2026-12-17 会話書き出しの非表示検証

- JSON、JSONL、学習用JSONL、テキスト、Markdown、CSVのコピー・保存と保存取消を表示版・非表示版で共通操作した。コピー内容、各実ファイルと対象セッションの一致、取消後の既存ファイル保持を確認した。
- 通常Node 2,698成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。

### 2026-12-17 会話取り込みの非表示検証

- Open WebUIの選択とアーカイブ除外、SillyTavernの候補切替と保存、Ataraxia JSONLとLibreChatの保存内容・形式メタデータを表示版・非表示版で共通検査した。
- 再描画前のセッションボタンを参照した復帰待機が失敗したため、最新DOMから取得し直し、元の会話の描画まで待機する。ChatGPT ZIPの実ファイル・選択取消は引き続き表示スモークで確認する。
- 通常Node 2,699成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。

### 2026-12-17 ChatGPT ZIP取り込みの非表示検証

- 表示版と非表示版で同じ合成ZIPを使用し、実ファイル読取、候補選択、取消時の一覧保持、保存内容と形式メタデータを検査した。非表示側は元セッションへの復帰と会話描画も確認する。
- 実表示の共有化で欠落した取消表示フラグを復元した。通常Node 2,699成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。

### 2026-12-17 関連会話検索とセッション要約の非表示検証

- 関連検索の結果と履歴・入力の不変性、実行中の検索取消、要約候補の未保存・保存・置換・復元を表示版と非表示版で共通検査した。検索取消は合成通信の開始と中断も確認する。
- 表示版で検出したセッションIDと要約診断値の参照範囲を修正した。通常Node 2,700成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。
- 優先項目0は継続中。実ポインター、OSフォーカス、ネイティブ操作と配布起動の検査は表示側に残す。

### 2026-12-17 会話文脈操作の非表示検証

- 依頼と回答の文脈除外・復元を表示版と非表示版で共有し、保存値、件数、ボタン状態、フォーカス復帰を確認した。
- 合成右クリックにポインター押下がなく、以前のダイアログの遅延フォーカス復帰が競合していた。入力イベントを追加し、プロジェクト削除後の一覧再描画も待機する。
- 通常Node 2,701成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0は継続中。

### 2026-12-17 会話翻訳の非表示検証

- 依頼と回答の翻訳原文、結果表示、取消後の履歴不変を共有検査へ移した。読み上げの実音声出力と停止は表示側で確認を続ける。
- 通常Node 2,702成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0は継続中。

### 2026-12-17 Markdown描画の非表示検証

- 表示版と非表示版で同一のMarkdown入力とDOM判定を使用した。図表・数式の代替表現、番号付きリスト、危険なHTML・リンクの無効化、会話履歴の不変を確認した。
- 判定の異常値テストも追加した。通常Node 2,705成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0は継続中。

### 2026-12-17 分岐マップの非表示検証

- 分岐セッションを選択し、親子順と深さ、選択状態、展開・折りたたみ、取消後のフォーカス、親への明示切替を表示版・非表示版で共有検査した。
- 通常Node 2,703成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0は継続中。

### 2026-12-17 会話引用の非表示検証

- 本文選択、押下時の選択捕捉、下書きへの挿入、カーソル位置、履歴不変と元の下書き復元を表示版・非表示版で共有検査した。実ポインターの命中は表示側で確認する。
- 本文選択前の入力選択範囲を記録し、Chromiumが本文選択後に返す入力位置とのずれを修正した。通常Node 2,706成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0は継続中。

### 2026-12-17 一時・サイドチャットの非表示検証

- 一時チャットの空状態、サイドチャットへの既存文脈引継ぎ、合成応答、会話・セッションファイル・ワークフロー実行数の不変を表示版と非表示版で共有検査した。
- 非表示の合成プロジェクト名を境界検査に反映した。送信は実際のボタンを操作し、合成モデルへの文脈到達も必須とする。通常Node 2,707成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク各416検査成功。優先項目0は継続中。

### 2026-12-17 コード・通知コピーの非表示検証

- コードコピーと通知コピーの実操作を表示版・非表示版で共有し、合成クリップボードの内容を検査した。
- 引用時に本文選択が入力欄の選択範囲を変える競合を修正し、入力中の選択範囲を保持する。表示検査では入力欄へのフォーカスによるスクロールも防いだ。
- 通常Node 2,710成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク成功。優先項目0は継続中。

### 2026-12-17 孤立blob削除の非表示検証

- 合成blobの確認・取消・削除、容量表示と実ファイル消失を表示版・非表示版で共有検査した。非表示側は実行IDと所有マーカーを照合する。
- 復帰点ダイアログの終了イベントを待ってから次の操作を開始し、終了処理との競合を解消した。
- 通常Node 2,711成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク成功。優先項目0は継続中。

### 2026-12-17 コマンド許可規則の非表示検証

- 規則の変更保存、不正JSON拒否、保存値の保持と復元を表示版・非表示版で共有検査した。
- 通常Node 2,712成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク成功。優先項目0は継続中。

### 2026-12-17 LTC-0093 英語の依頼条件の分割

- 英語の文末と箇条書きを独立した検証条件へ分割する。引用、コード、略語、URL、折り返し行を保持する回帰検査を追加した。追加された条件の証拠がない場合は引き続き拒否する。
- 通常Node 2,714成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版表示スモーク成功。自由記述の意味的な正確さと実モデルの再評価は未確認で、部分対応を維持する。

### 2026-12-17 Windows旧参照suiteの実行条件

- Windowsの通常Node・Electron Nodeは各2,715成功・5スキップ、リンク専用5成功。公開CIページはこの環境から取得できず、現行差分のmacOS/Linux結果は未確認。
- `pwsh` は見つからなかった。診断目的のWindows PowerShell 5.1実行は344成功・50失敗で、.NET APIとWPF操作などに差があった。旧suiteとSTA入口にPowerShell 7.2以上の要件を明記し、5.1が実行前に拒否されることを確認した。PowerShell 7の旧suiteはこの環境では未確認。
- 7.2以上のWindows環境で旧suiteとSTA検査を再実行し、現行コミットの公開matrix台帳を照合する。旧基盤の削除判定は引き続き保留する。

### 2026-12-17 英語条件分割後の12B再測定

- 許可された同一のreview-to-apply 1件を127.0.0.1:5001で再測定した。12B・seed 123・温度0.2で、生提案・正規化・実行列・完走・回答条件は各1/1成功。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T10-07-25.475Z-e3aa5684-3129-4212-a0fd-59d13d3208d8.json`
- 修正ファイルと回帰テストの本文・SHA-256、Verifier根拠、Reporter回答、外部コマンド未実行、プロセス停止と所有領域削除を確認した。構造化根拠の重複IDを測定後に正規化し、矛盾するIDは拒否する回帰検査を追加した。
- 通常Node 2,716成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64標準配布物を更新し、ソース版・配布版表示スモーク成功。独立保留集合と他ケースの意味的品質は未確認。

### 2026-12-17 保留評価のレビュー証拠照合

- 保留ケースの読み込み時に独立レビュー索引を必須とし、作成者・レビュー者・ケースID・承認・日時・対象内容のSHA-256を照合する。記録の欠落、重複、改変を拒否する。形式は[Core検証資料](CORE_RELIABILITY_PLAN.md)に記載した。
- 読み込み経路の失敗と成功を合成テストで確認した。通常Node 2,718成功・5スキップ、リンク専用5成功。変更は評価用コードと資料に限定される。
- 実際の独立レビューと保留集合は未確立。別のレビュー者による意味分類・期待ロールの確認後に保留測定を再開する。記録の整合性だけではレビューの独立性を証明しない。

- 評価CLIも保留集合の証拠照合を経由する。差分テスト選択が読み込み補助とレビュー索引の変更時にCLI・集合契約の両方を選ぶよう修正した。通常Node 2,719成功・5スキップ、リンク専用5成功。

### 2026-12-17 操作対象寸法の非表示検証

- 表示版のボタン、開閉、チェック選択、フォームの実矩形監査を共有し、非表示版でも主画面と設定画面を検査する。共通ボタンのクラスを上書きしていた動的生成箇所を修正した。
- 通常Node 2,722成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布物を更新し、ソース版・配布版表示スモーク成功。実ポインターとOSフォーカスは引き続き表示版で検証する。

### 2026-12-17 実アクセシビリティツリーの非表示検証

- Chromiumの実ツリー取得を共有し、非表示版でも主画面・設定画面の操作名とナビゲーションを検査する。会話行のフォーカス可能な項目に名前がない問題を検出し、種別と順番をローカライズして付与した。
- 通常Node 2,725成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64標準配布物を更新し、ソース版・配布版表示スモーク成功。ダイアログ全件の実ツリーとOS支援技術による操作は表示側の確認を維持する。

### 2026-12-17 ダイアログの非表示アクセシビリティ検証

- 全ダイアログのChromium実ツリー、名前、確認時の初期フォーカスと取消イベントを非表示版でも検査する。表示版は実Escapeキー検査を維持する。ID重複・欠落も照合する。
- 任意のダイアログを閉じる際にアプリのハンドラーが動くため、非表示監査を他の操作検査の後へ配置した。成功時は件数に要約し、失敗時には詳細を出力する。
- 通常Node 2,726成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64標準配布物を更新し、ソース版・配布版表示スモーク成功。OS支援技術による操作は表示側の検証範囲として残す。

### 2026-12-17 LTC-0251 起動段階別の診断

- 設定読込時の欠落を実行ファイル欠落と誤分類していた。プロセス生成と準備待ちのエラーを段階に応じて分類し、実行形式エラーを既存の診断へ接続した。権限・欠落・準備待ちの境界と機微情報の非記録をテストした。
- 通常Node 2,729成功・5スキップ、リンク専用5成功、GUI suite・Windows x64標準配布ビルド・ソース版と配布版の表示スモーク成功。実KoboldCppの未知の起動障害は未再現のためLTC-0251は部分対応を維持する。

### 2026-12-17 LTC-0235 セッションプレビューの再配置

- 読込前の寸法で配置したプレビューが本文表示後に画面下端からはみ出すことを再現した。読込成功・空・失敗の各状態で内容更新後の寸法を使って再配置する。高さが変わる回帰テストを追加した。
- 通常Node 2,730成功・5スキップ、リンク専用5成功、GUI suiteとソース版・配布版の表示スモーク成功。Windows x64 / Electron 45.6.1の標準配布先を更新した。旧GUI操作契約の照合は継続する。

### 2026-12-17 高倍率レイアウトの非表示検証

- 200%時のプロジェクト行、セッション操作、スクロール到達性、会話入力の実矩形検査を共通化して非表示経路でも実行した。倍率は失敗時も復元する。表示版のOS入力検査は維持する。
- 通常Node 2,731成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布物を更新し、ソース版・配布版の表示スモーク成功。優先項目0は継続する。

### 2026-12-17 英語高倍率検査の非表示移行

- 英語の200%レイアウト実測を非表示の専用起動へ移し、表示スモークへ実測結果を渡す。合成プロジェクトは検査後に削除する。実ポインターとキーボードの検査は表示側に残す。
- 再読込時の起動イベント二重実行と、初期セッション読込時のメディア状態の未初期化を修正した。選択完了後に実測し、ホバー対象はスクロール後のヒットテストで確認する。
- 通常Node 2,733成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布物を更新し、ソース版・配布版の表示スモーク成功。優先項目0は継続する。

### 2026-12-17 非表示検査の重複解消と表示検証の安定化

- 設定検索の高倍率検査を非表示経路に集約し、表示側の重複実測を除いた。表示側には実ポインターとキーボード操作の検査を残した。
- セッション切替とモデル比較で対象の選択・描画完了を待ち、ZIP取り込みの保存内容と復帰状態を個別に診断する。証拠参照の走査を上限付き並列処理にし、清掃の時間超過を抑えた。
- 配布版スモークの再パッケージとGUIの期限を見直した。清掃時は生成物を先に削除し、所有マーカーを最後まで保持する。
- 通常Node 2,738成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。
- 失敗した旧清掃で所有マーカーが失われた `dist/.packaged-smoke-32e0c491eb8a42c7a1a95fef258c1976` は削除条件を満たさず残存する。プロセスと所有範囲を管理者が確認した後の整理対象とする。優先項目0の実入力・OS依存検査の照合は継続する。

### 2026-12-17 復帰点の表示・非表示検査の共有

- 表示版の復帰点操作を非表示版と共有した。作成完了、確認と取消、復元後の保存・描画、削除、容量の再読込を両経路の合格条件にした。復帰点作成後に合成依頼を追加し、復元で元の会話に戻ることも確認する。
- ダイアログの閉じるイベント完了を待ってから孤立blob検査へ進む。プロジェクト名変更検査は選択セッションを確立し、変更後の選択保持を待つ。
- 通常Node 2,740成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。実ポインター・OSフォーカス・ネイティブ操作は表示側の検査を維持する。

### 2026-12-17 知識ノートの全形式の非表示検証

- Open WebUI、World Info、Character Card JSON、PDF、Character Bookのプレビュー・保存・再読込と取消を共有検査にした。編集時の不正JSON拒否も非表示側で確認する。
- 設定検索などの失敗診断が出力されない条件を修正し、プリセット削除後はフォーカス遷移の完了を待つ。初回の表示スモークは失敗し、再実行で成功した。失敗原因の確定には再発時の診断が必要となる。
- 通常Node 2,741成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。優先項目0の残る実画面依存経路の照合を続ける。

### 2026-12-17 セッション要約操作の共有

- 関連会話の検査に埋め込まれていた要約操作を、表示版・非表示版共通の検査へ移した。取消時の保存値、生成候補の未保存、明示保存、差し替え後の復元と履歴を照合する。
- 通常Node 2,741成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。

### 2026-12-17 会話入力欄の寸法検査の共有

- 単行・複数行・高さ上限・空欄の検査を表示版と非表示版で共有し、入力値を復元する。実際のEscapeキー操作は表示版に残す。
- 通常Node 2,747成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。

### 2026-12-17 会話の追加読込検査の共有

- 105件の合成会話を使い、追加読込時のスクロール位置、項目番号、全件読込、末尾移動を表示版・非表示版で同じ検査にした。検査後は元のセッションへ戻し、合成セッションを削除する。
- 通常Node 2,748成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。

### 2026-12-17 明暗テーマのコントラスト検査の共有

- 文字、入力、選択指標の計算済み色を表示版・非表示版で共通検査する。表示設定タブを明示して選択指標を測定し、元のタブ・展開状態・テーマを復元する。
- 初回の非表示検査では別タブにより選択指標が0件だったため、測定対象を明示した。検査モジュールの変更時に関連suiteを選ぶカタログも修正した。
- 通常Node 2,750成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。

### 2026-12-17 Core保留レビュー証拠の対象拡張

- レビューのハッシュ対象に実行シナリオや採点条件を含むケース全体を追加した。キー順を正規化し、独立レビュー情報は索引との照合で確認する。承認後のシナリオ変更や入れ子の採点条件変更を拒否する回帰テストを追加した。
- 通常Node 2,751成功・5スキップ、リンク専用5成功。既存8集合は開発用のままとする。独立したレビュー者による意味分類・期待ロールの確認と実モデルでの保留測定は未実施で、優先項目4は継続中とする。

### 2026-12-17 LTC-0093 成果物操作の矛盾検出

- 同じパスに作成と削除を指定した場合、先頭操作だけが採用される問題を再現した。矛盾する操作は変更準備前に拒否し、同じ操作の重複指定は一つにまとめる。作業領域への副作用がないことを検査した。
- 通常Node 2,753成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。自由記述の意味検証は引き続き未証明とする。

### 2026-12-17 新規成果物の後続編集

- 新規作成後の編集は作成内容へまとめる。作成と削除などの矛盾は引き続き拒否する。
- 通常Node 2,754成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版表示スモークが成功した。Windows x64 / Electron 45.6.1標準配布物を更新した。

### 2026-12-17 LTC-0001 動的URLの逆依存

- 固定ディレクトリと補間されたファイル名からなる `new URL` を変更時の逆依存に含める。拡張子が固定なら同じ拡張子に限定し、未知のディレクトリや範囲外の参照は含めない。削除されたパスも照合する。
- 実際のDomain変更からIP判定とバイト長境界のテストが選択されることを確認した。通常Node 2,755成功・5スキップ、リンク専用5成功。任意の実行時パスの網羅は引き続き未確認。

### 2026-12-18 CI工程の期限と現行差分の確認

- [公開実行50058546825](https://github.com/z0w1non/Ataraxia/actions/runs/50058546825)はHEAD `c2c76e3` の失敗。ジョブ一覧ではWindows 22/24、macOS 24、Ubuntu 22/24、PowerShell参照が失敗し、macOS 22は中断された。現行の未コミット差分は含まれない。ジョブログ取得はHTTP 403で拒否され、各失敗の直接原因は未確認。
- クリーンなcheckoutでは許可コマンドのテストが全suiteを選ぶ。外側の20秒期限が内部の120秒期限より短かったため、command smokeを150秒、CI工程を4分に変更し、期限の関係を契約テストで検証した。公開CIの失敗原因がこの期限だったとは断定しない。
- Windows Node 22でcommand smokeと旧プロジェクト移行smokeが成功。通常suiteとElectron Node 24は各2,755成功・5スキップ、リンク専用5成功。PowerShell 7はこの環境に存在せず、現行旧suiteは未確認。対応環境で再実行する。
- 現行差分のmacOS/Linuxと公開matrixは未検証。公開には別途承認を要する。承認済み変更がCIへ反映された後、全laneと失敗ログ・成果物を照合する。旧基盤削除は機能別置換と復旧条件の確認まで保留する。

### 2026-12-18 LTC-0093 依頼条件の日本語句読点と画面翻訳の検査

- 「？」「！」で続く依頼を一つの条件にまとめていたため、引用外では独立した検証条件として分割する。条件ごとの証拠不足を拒否する回帰テストを追加した。
- LTC-0256の補助検査として、静的HTMLの日本語文言、操作属性、翻訳キーを英語辞書と照合する。動的表示の全状態の同等性は未確認で、部分対応を維持する。
- 通常Node 2,757成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布物を更新し、ソース版・配布版表示スモーク各416検査が成功した。自由記述の証拠の意味的正確さは引き続き未証明である。

### 2026-12-18 Core測定の条件別再集計

- 保存済みIntent測定のモデル・実行ファイル・ベンチマーク・生成設定・seed・分割・ヒント方式を分離する読取専用CLIを追加した。反復と固有ケース、未完走と不合格、未観測と成功を区別し、証拠不足の旧報告を除外する。
- 119報告中73報告は識別情報または計画が不足した。46報告・73試行を14条件群に整理した。全件開発集合で、独立保留評価は未実施。詳細は[Core評価資料](CORE_RELIABILITY_PLAN.md)に記録した。
- Windowsの通常Node・Electron Nodeは各2,762成功・5スキップ、リンク専用5成功。新しい集計CLIの入力・不正JSON・条件分離・未完走を回帰検査した。

### 2026-12-18 非表示GUI操作監査

- 表示版の操作台帳を共有モジュールへ分離し、非表示版にも接続した。現行の接続済み要素に未検証があれば非表示スモークを失敗させる。
- 非表示版で不足した9要素について、スキップ移動、最近のセッション開閉、絵文字ダイアログ、プロンプト検査切替、回答継続の有効状態、参考文書・画像・音声選択、個人メモリ取消を検証した。合成下書きと選択を復元する。
- Windows x64で通常suite 2,764成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク成功。ソース版・配布版の表示スモーク各416検査が成功した。Electron 45.6.1の標準配布先を更新した。英語画面との対応が不明な要素は引き続き個別照合する。
- Electron同梱Node 24でも2,764成功・5スキップ。公開CIはGitHub ActionsページとAPIの取得を試みたが、この実行環境からは取得できず、現行差分の他OS結果は未確認。

### 2026-12-18 LTC-0088 複合評価の再測定

- 12B、KoboldCpp、seed 123、temperature 0.2、1024トークンで移行計画とデータ取込を測定した。生提案・正規化は2/2、完走1/2、回答条件1/2成功。移行計画は実装資料なしの事前評価を観測済み所見として返し拒否された。
- 事前評価の拒否理由と再試行指示を具体化し、実装コードがない場合に限って既存の証拠限定回答へ切り替える。実装資料がないと明示された依頼の未確認節は不足する資料を示すことを検査する。影響評価プロンプトは依頼の指定領域を優先する。
- 再測定1回目は全工程完走したが成果物の実装資料不足と不確実性、影響領域の証拠が不足した。未確認を示す語句も必須にした再測定では再試行1回で完走できず、3回では全工程完走 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T16-12-31.218Z-0dec5b44-85b5-4f1a-94bd-3a0ff9647d3c.json`した。成果物は互換性・依存関係などの条件 `workspace.migration_details` に未達で、LTC-0088は部分対応を維持する。いずれもモデル停止と合成作業域の清掃を確認した。
- 実装資料の未提供と仕様の未確認を区別する例を検証エラーへ追加した。再試行3回でも完走後に `workspace.migration_details` が未達で、追加測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T16-12-31.218Z-0dec5b44-85b5-4f1a-94bd-3a0ff9647d3c.json`の成功判定は不合格。実装不足の記述だけで要求された影響領域を満たしたとは判定しない。
- 同条件でデータ取込を再測定し、生提案・正規化・実行列・完走・回答条件は各1/1成功した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T16-23-40.860Z-b6739414-b377-424a-86f9-392a7b740a39.json`に成果物ハッシュを保存し、プロセス停止と作業域清掃を確認した。移行計画との条件差があり、全体の成功率は推定しない。
- 通常suite 2,768成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク成功。Windows x64 / Electron 45.6.1のソース版・配布版表示スモーク各416検査が成功し、標準配布先を更新した。

### 2026-12-18 LTC-0001 文字列連結URLの逆依存

- 固定ディレクトリと変数を `new URL` 内で文字列連結する旧suite参照が変更テスト選択から漏れることを再現した。拡張子指定の有無に応じて同じディレクトリの候補を選び、削除パスも対象とする。外部URLと不明な接頭辞は対象外とする。
- 実リポジトリの `tests/run_tests.ps1` 変更で対応する契約テストが選ばれることを確認した。通常suite 2,769成功・5スキップ、リンク専用5成功。任意の実行時パスの網羅は未確認のためLTC-0001は部分対応を維持する。

### 2026-12-18 設定画面のタブと開閉の共通検査

- 8タブを順にクリックし、選択属性、表示ページの排他性、各ページのグループ開閉、元のタブと画面への復元を表示版・非表示版で検証した。
- 通常suite 2,770成功・5スキップ、リンク専用5成功、非表示GUI suite成功。Windows x64 / Electron 45.6.1標準配布物を更新し、ソース版・配布版の表示スモーク各416検査が成功した。英語画面を含む全操作のうち、配布版の状態確認のみの安定キー11件と識別子なし7件には実操作の追加照合が残る。優先項目0は継続する。

### 2026-12-18 LTC-0088 明示列挙の検証条件

- 日本語で同じ評価動詞に係る単純な列挙を個別の検証条件へ分け、Executorには各条件を成果物の見出しに対応付けるよう指示した。引用内の列挙は分割しない。
- 12Bの移行計画をseed 123で再測定した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T16-43-04.148Z-9313e392-db09-48ad-bfdc-a33a61aa50af.json`では全工程完走したが、成果物に一部の影響領域がなく `workspace.migration_details` は不合格。プロセス停止と合成作業域清掃を確認した。検証条件の分割だけでは内容の網羅を保証できず、LTC-0088は部分対応を維持する。
- 通常suite 2,771成功・5スキップ、リンク専用5成功、非表示GUI suite成功。Windows x64 / Electron 45.6.1標準配布物を更新し、配布版GUIスモーク416検査が成功した。

### 2026-12-18 LTC-0088 構造化成果物の正規化と項目別採点

- 見出し付き単一新規ファイルではExecutorに `artifact_sections` を必須とし、安全検証が変換した後は共通のExecutor出力契約で再検証する。変換前のスキーマを再適用して拒否する不具合の回帰テストを追加した。
- 12B・seed 123の再測定は全工程完走したが移行成果物は不合格。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T16-58-06.445Z-55e255de-bbee-4d2f-957f-44055625e1c9.json`で停止と清掃を確認した。評価器を項目別に強化して再採点すると、既存データ・依存関係・運用が不足した。未確認事項の列挙だけでは充足としない。旧採点との成功率比較は行わない。
- 項目削除と未確認節だけへの記載を拒否する合成テストが成功した。語句の存在検査は意味的正しさを保証しない。通常suite 2,773成功・5スキップ、リンク専用5成功、非表示GUI suite成功。Windows x64 / Electron 45.6.1標準配布物を更新した。LTC-0088は部分対応を維持する。

### 2026-12-18 非表示操作の追加と移行成果物の再採点

- モデル接続設定の4入力について、表示して入力・復元する検査を表示版と非表示版で共有した。保存ボタンとフォームの関連も確認する。非表示GUI suiteと表示スモークが成功した。状態確認のみの他の操作は継続して照合する。
- 明示評価対象の引用を別フィールドで生成する方式は12Bで繰り返し失敗したため撤回した。単一の見出し付き新規成果物の本文で対象名を検査し、未確認節・コード例だけの記載を拒否する。再試行では未確認根拠と対象名の両方を保持するよう案内する。語句検査で意味の正しさは保証しない。
- 12B移行測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T17-46-23.394Z-0226bd5c-6387-47a9-8b22-eb8ee7d1baf1.json`は当時の採点で完走・合格し、停止と清掃も成功した。しかし成果物は項目名の列挙を含み、具体的な評価が不足した。項目別の具体的記述を要求する採点を追加して保存内容を再採点し、互換性・依存関係・運用が不足した。以前の証拠は変更せず、新基準では不合格とする。LTC-0088は部分対応を維持し、新基準での実モデル完走と成果物の内容確認を続ける。
- 通常suite 2,775成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク成功。Windows x64 / Electron 45.6.1標準配布物を更新し、最終ソース版・配布版の表示スモークが成功した。

### 2026-12-18 設定保存・取消とショートカット操作の共有検査

- 全設定初期化の確認を開き、取消に初期フォーカスがあること、取消後に保存値が変わらないことを表示版・非表示版で検査する。実際の初期化は専用スモークで確認する。
- モデル接続の保存ボタンを操作し、送信イベント・成功表示・保存値の読戻しを照合する。ショートカットの閉じるボタンを操作し、回答改訂テンプレートの入力イベントと保存内容全体を検査する。
- 通常suite 2,776成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、Windows x64 / Electron 45.6.1のソース版・配布版表示スモークが成功した。標準配布物を更新した。残る状態確認のみの操作と実画面固有の検査は引き続き照合する。

### 2026-12-18 承認ダイアログと生成設定の操作確認

- 生成設定の開閉と復元を明示的に検査した。セッション承認は非表示のフォームを直接操作していたため、メニューからモーダルを開き、保存・規則変更後の再承認・閉じる操作を確認する経路へ修正した。
- 初回と再試行の表示スモークで承認ダイアログが開いていないことを検出した。修正後はWindows x64 / Electron 45.6.1のソース版・配布版表示スモークが成功した。
- 通常suite 2,777成功・5スキップ、リンク専用5成功、GUI suite・非表示スモークが成功した。標準配布物を更新した。優先項目0全体の受け入れは継続中。

### 2026-12-18 評価対象の列挙だけを拒否

- 成果物に対象名を並べただけでも通過する問題を再現した。明示評価対象の連続列挙を除いた本文で各対象名を確認し、個別の確認・影響・対応を記述するようExecutorへの指示を更新した。見出し・コード例・未確認節だけの記載も充足としない。
- 12B移行測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T18-19-27.190Z-35824ef2-6ef2-4860-990d-760a2073ced9.json`は4回のExecutor検証で評価項目不足となり未完走。プロセス停止と合成作業域清掃を確認した。語句検査は意味的正しさを保証しない。LTC-0088は部分対応を維持する。
- 通常suite 2,777成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、Windows x64 / Electron 45.6.1のソース版・配布版表示スモークが成功した。標準配布物を更新した。

### 2026-12-18 新規セッション操作中の下書き保護

- Ctrl+Nの作成待ち中に別セッションへ切り替わると、その入力欄を無条件に消す問題を再現した。確認時のセッションと下書きを保持し、作成先が選択され、保存された下書きが確認時と一致する場合だけ元の下書きを破棄する。作成先の入力は保持する。
- 切替、編集、選択失敗、正常作成、新しい入力の回帰テストを追加した。実GUIでは取消・作成後に元セッションへ戻って下書きの破棄を確認し、作成先へ戻す。通常suite 2,779成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、Windows x64 / Electron 45.6.1のソース版・配布版表示スモーク各416検査が成功した。標準配布物を更新した。LTC-0235の旧GUI全有効化経路の同等性は継続確認する。

### 2026-12-18 画面資産の変更依存追跡

- Electronの `main.js` が `document.baseURI` とプロパティを含む文字列連結で参照するロールアイコンを、変更テスト選択が見落としていた。実際の `loadFile` の文書を基準に追跡し、削除されたSVGも選択する。基準文書が特定できない他モジュール、別拡張子、下位ディレクトリは推測しない。
- 合成回帰テストと実リポジトリでのGUI契約テスト選択を確認した。通常suite 2,778成功・5スキップ、リンク専用5成功。テスト基盤の変更のみのため配布物の再作成は不要。任意の実行時参照を網羅した証拠はなく、LTC-0001は部分対応を維持する。

### 2026-12-18 リソース設定とロール解決の整合

- GUIで保存した `resources_root` と `resources_user` がロール解決に反映されず、起動時の値が残る問題を検出した。ElectronとNodeの共通Adapterで、各ロールの解決時に設定を参照する。利用者側の上書き優先と既定ルートへのフォールバックを維持する。
- 設定変更後の実プロンプト本文をFakeファイル境界で照合し、GUIではルート設定の保存・読戻し・復元を確認した。通常suite 2,780成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、Windows x64 / Electron 45.6.1のソース版・配布版表示スモーク各416検査が成功した。標準配布物を更新した。実モデルの品質評価とGUI全経路の同等性は未完了のまま維持する。

### 2026-12-18 会話パネルのアイコン優先方針

- POL-012とAGENTSに会話操作のアイコン優先、即時ツールチップ、アクセシブルな名前を明記した。入力補助・回答・添付操作を対象とし、確認操作などは文字ラベルを維持する。
- 通常suite 2,781成功・5スキップ、リンク専用5成功、GUI suite、Windows x64 / Electron 45.6.1のソース版・配布版GUIスモーク各416検査が成功した。標準配布物を更新した。
- 12B移行再測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T18-59-39.288Z-25946e2e-1095-48ae-a111-253350051067.json`は評価項目不足で未完走。プロセス停止と合成作業域清掃を確認した。LTC-0088は部分対応を維持する。

### 2026-12-18 LTC-0088 個別評価文の構造化

- 評価対象を未確認節へ集約する失敗を実測した。明示列挙された対象ごとに評価文と配置先を要求し、要求された節に組み込む。改行・未確認節への配置を拒否し、元の行数・箇条書き制約も検査する。
- 12B移行測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T19-23-42.588Z-25f5e5a5-375c-4d4c-8ce3-ffbb91ddd94a.json`は生提案・正規化・実行列一致と全ロール完走。依存関係と運用影響の具体性が成果物採点を満たさず、成功判定は不合格。モデル停止と作業域清掃を確認した。LTC-0088は部分対応を維持し、具体的な確認方法と対応を含む成果物の再測定を続ける。
- 12B取込測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T19-31-35.491Z-9f2ae498-54db-486b-9260-c3f78fbc74be.json`は旧採点では完走・合格だった。保存成果物の空行処理が不明確なため、項目別の具体的対応を採点に追加した。保存内容の再採点は `workspace.import_detail_empty_rows` で不合格。旧証拠は保持し、新基準の再測定を行う。
- 強化採点での再測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T19-36-31.773Z-505930df-866f-4c71-a6a2-be0e694abbc8.json`は完走したが空行処理が不足した。続く重複拒否後の測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T19-40-08.630Z-bf4364a0-e1c2-4b7c-97c1-d1222657652a.json`では重複評価と未確認事項の拒否が交互に発生した。再試行は複数の修正条件を保持するよう変更した。停止と合成作業域清掃を確認した。
- 通常suite 2,785成功・5スキップ、リンク専用5成功、GUI suiteとWindows x64のソース版・配布版GUIスモーク各416検査が成功した。標準配布物を更新した。通常権限の非表示Electronは `0x80000003` で終了し、許可済みWindows実行環境で再実行して成功した。
- 修正条件保持後の12B取込測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T19-44-40.051Z-91a17611-abbb-4971-bf59-d023906d743d.json`は全ロール完走。空行の具体的処理は未達で、成功判定は不合格。モデル停止と作業域清掃を確認した。依頼に対応した処理方法の記述と、他の複合ケースの再測定が残る。

### 2026-12-18 Windows Node 22・24のTAP集計

- Node 24のリンク専用suiteはテスト失敗0件でも既定レポーターの出力形式が変わり、集計が不明となった。全suiteの子プロセスにTAPレポーターを明示し、引数の回帰テストを追加した。
- Windows Node 22・Electron同梱Node 24で通常suiteは各2,788成功・5スキップ、リンク専用は各5成功。GUI suite、Windows x64 / Electron 45.6.1のソース版・配布版GUIスモーク各416検査が成功し、標準配布物を更新した。macOS/Linuxと公開CIの現行差分は未確認で、優先項目5は継続する。

### 2026-12-18 Windows CI統合経路のローカル照合

Windows上でCIの統合スモーク18経路を合成データとloopbackで実行し、全件終了コード0を確認した。実行記録 `runtime/ci-local-windows-f26a6ba01dde40be845e9e9b45a70849.json`にコマンドと所要時間を保存した。Node 22とElectron同梱Node 24の通常suiteは各2,798成功・5スキップ、リンク専用は各5成功。

この記録は変更のあるWindows作業ツリーのローカル実行であり、公開CIの現行差分、macOS/Linux、PowerShell 7、実Whisperモデルの成功を示さない。WSLの一覧取得はアクセス拒否、pwshは未検出。対応環境でのCI実行と実モデルの別途検証を再開条件とする。優先項目5は継続する。

### 2026-12-18 Core機械ヒント評価のロール集合

- 評価ケースの正解ラベルだけから利用可能ロールを作ると、ケースに現れないロールを誤選択する問題を検出できない。役割契約から作業ロール全体を読み込み、実行基盤と同じシステムロール除外規則を使って分類器へ渡す。未設定・重複・未知ラベルを分類前に拒否する。
- 回帰テストは修正前に失敗し、修正後成功した。機械ヒント86/86一致、Windows Node 22・Electron Node 24の通常suite各2,800成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64のソース版・標準配布版GUIスモークと標準配布ビルドが成功した。
- これは開発集合の決定的ヒント検査であり、実モデルの生提案や独立保留評価の成功を示さない。LTC-0088と優先項目4は継続する。

### 2026-12-18 Core全評価集合の集計

- `npm run benchmark:core -- --all` で登録済み全集合を同じロール契約で検査する。ファイル別件数、言語・意図別集計、不一致とCore委譲を保持し、`--json` で全ケースの出所を出力する。ヒント対象が0件なら一致率は未採点とし、CLIは受け入れ成功にしない。
- 現行8ファイル・186件のうち機械ヒント150/150一致、Core委譲36件。すべて開発集合であり、ファイル名にholdoutがあっても独立保留評価の根拠にはしない。実モデルの意味判断と全工程完走は別途検証する。
- 集計の単体・CLI回帰、Windows Node 22・Electron Node 24の通常suite各2,803成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64ソース版・標準配布版GUIスモークと標準ビルドが成功した。LTC-0088と優先項目4は継続する。


### 2026-12-18 外部データ警告の翻訳

- MCPのresource・promptとOpenAPI応答の未検証警告が英語UIで日本語のままになる経路を修正した。共通の翻訳テンプレートを使い、サーバー名、URI、操作名、本文は原文のまま保持する。
- 英語GUIでMCPプレビューの警告と本文保持、日本語GUIで挿入経路を確認した。OpenAPI警告の英語表示は単体テストで確認した。LTC-0256の全操作・状態の同等性は未確認のため部分対応を維持する。
- Windows Node 22・Electron Node 24の通常suite各2,804成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64ソース版・標準配布版GUIスモーク、標準ビルドが成功した。


### 2026-12-18 OpenAPI英語GUIの警告検証

- 英語GUIで合成OpenAPIサーバーの登録、資格情報保存、操作取得、応答実行、明示挿入を通し、警告・出典・本文と自動挿入されないことを確認する。資格情報と設定を後片付けする。
- 初回は合成仕様のオリジンと登録URLが異なり、保護規則が操作取得を拒否した。合成URLを既存仕様と同じオリジンへ修正し、ソース版・標準配布版で成功した。
- Windows Node 22・Electron Node 24の通常suite各2,805成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準ビルドが成功した。LTC-0256は全操作状態の照合が残るため部分対応を維持する。

### 2026-12-18 背景設定の共有GUI検査

- 背景画像の選択、保存値、CSS描画、元の選択への復元を表示版と非表示版の共通検査へ移した。ネイティブのファイル・フォルダ選択は実画面側の確認対象として残す。
- 初回の表示スモークは冷起動の再起動時に合成画像の排他的作成が失敗した。既存の合成画像を保持するよう修正し、失敗時の所有一時領域は関連プロセス終了・所有マーカー・再解析点なしを確認して削除した。
- Windows x64 / Electron 45.6.1で通常suite 2,813成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版の表示スモーク各416検査、標準配布ビルドが成功した。背景のネイティブ選択と追加フォルダの実操作同等性は未確認。優先項目0を継続する。
- 続いて合成選択結果を使う背景インポート、フォルダ登録、画像選択、登録解除を共有検査に追加した。保存値と解除後の一覧を表示版・非表示版で照合した。通常suite 2,813成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版各416検査と標準ビルドが再度成功した。OSのネイティブ選択そのものは未確認として残す。
- Electron 45.6.1同梱Node 24の通常suiteも2,813成功・5スキップを確認した。Windows Node 22と同梱Node 24の結果を照合した。

### 2026-12-18 背景画像のネイティブ選択検証

- 背景用のファイル・フォルダ選択を共有アダプターへ分離し、Windows専用のネイティブ選択スモークで実アダプターの選択・取消を確認した。所有マーカー付き合成fixtureを削除した。
- Windows Node 22・Electron Node 24の通常suiteは各2,814成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版の各416検査、標準配布ビルドが成功した。実ダイアログは専用プローブで確認し、GUI内の保存・描画は共有合成操作で確認した。優先項目0・2は他の操作経路の照合が残るため継続する。

### 2026-12-18 背景設定の英語表示検証

- 英語GUIでも背景設定のラベルとアクセシブルな名前を確認し、合成インポート、フォルダ登録・選択・解除、保存値と復元を実操作経路で検証した。
- Windows Node 22・Electron Node 24の通常suite各2,814成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版各416検査、標準ビルドが成功した。配布スモークの言語横断操作集計には未操作の対話要素が2件残り、全操作の言語横断同等性は未達とする。
- 背景フォルダ選択の変更イベントも共有検査から発火するよう修正した。表示版・配布版で言語横断の未操作対話要素は2件から1件になり、未検証対話要素は0件だった。残る`config-reset-confirm`は専用の再起動スモークで日本語・英語の確認操作と既定値復元を検証する経路にある。共通スモークでは重複実行していない。
- 修正後の通常suite 2,814成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版各416検査、Windows x64標準ビルドが成功した。言語横断で片側のみ操作する要素も残るため、優先項目0の全面同等性は未完了とする。

### 2026-12-18 行ホバーの描画検証

- プロジェクト行とセッションボタンへChromiumのマウス入力を送り、背景色の変化、操作アイコンの表示と離脱後の非表示、透過、フォーカス維持を検証する。結果不足はGUIスモークの失敗とする。
- Windows x64の通常suiteはNode 22・Electron Node 24とも2,876成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査、標準配布ビルドが成功した。
- 実ポインターとOS固有のフォーカス遷移は未確認。Chromium入力イベントの検査を実ポインター操作の証拠には含めない。優先項目0は引き続き実施する。

### 2026-12-18 設定画面遷移の非表示検証と並行監査

- 優先項目0では設定の開閉、`aria-controls` と `aria-expanded`、プロジェクト欄の非表示、入力フォーカスの復帰を共通検査へ移した。検査中に例外が発生しても設定を閉じる。非表示・表示スモークの双方に接続した。
- 優先項目3では明示的な評価列挙を証拠項目に分解し、原文の選択条件を保持する。LTC-0093の自由記述の意味的な正確さは未証明とする。
- 優先項目4では開発集合のない保留集合を拒否する。優先項目6ではRAG評価集合の正規化したクエリ・本文・IDの重複を監査する。独立レビューと実モデルの品質評価は未確認とする。
- 優先項目1では `createRequire` の別名呼出しと `require.resolve` を依存監査へ含める。任意の動的参照と旧基盤全域は未証明とする。
- 優先項目5ではCI台帳の指定Node版と実行版の不一致を拒否する。macOS/Linuxおよび現行差分のリモートCIは未確認とする。
- 優先項目3では未確認を明示する証拠の記述を拒否する。LTC-0093の自由記述の意味的真偽は未証明。LTC-0029とLTC-0235の既存契約は再照合し、実モデルの意味品質は未確認とする。
- 優先項目4ではレビュー候補の期待ロールを実際の作業ロール契約と照合し、未知・管理ロール・重複・空列を拒否する。12候補は未レビューのまま保持する。
- 優先項目6では会話検索中に原文や埋め込み設定が変わった場合に古い根拠を破棄して再計算し、待機中の検索上限変更を反映する。
- 優先項目7ではCSS宣言監査でコメント、別セレクター、同一セレクターの後続上書きを区別する。異なる詳細度や条件を含む実カスケードと全画面の描画は継続確認する。
- 統合後のWindows Node 22・Electron Node 24の通常suiteは各2,889成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64 / Electron 45.6.1のソース版・配布版各417検査、標準配布ビルドが成功した。独立レビュー、他OSのCI、実ポインター・OSフォーカスの検証は未完了。

### 2026-12-18 再生成操作と監査境界の検証

- 優先項目0の再生成プロジェクト操作を非表示側でも共有検査する。名前変更・クイック要求・プロフィールの取消、アーカイブ往復を検査し、表示固有の確認は維持する。
- 優先項目2の通常権限証拠にプロセス実行ファイルの一致を追加した。実OSトークン照会はホストのAuthorizationManagerに拒否され、通常権限の受け入れは未確認。対話デスクトップで指定実行ファイルのトークン照会が可能になった時点で再実行する。
- 優先項目3では理由付きの未検証記述を成功証拠から除外した。自由記述の意味的な正確さと旧GUI全条件は未証明。
- 優先項目7のCSS宣言監査は条件付き規則と文字列中の宣言を常時適用の根拠に含めない。全カスケードと実描画は引き続き別途確認する。
- Windows Node 22・Electron Node 24の通常suiteは各2,893成功・5スキップ、リンク専用5成功。非表示GUIとWindows x64 / Electron 45.6.1のソース版・配布版各417検査、標準配布ビルドが成功した。通常権限トークンの実照会はこの結果に含めない。

### 2026-12-18 台帳の起動経路とCI集約の照合

- 最近のセッション開閉を英語表示・非表示で共有し、項目の存在と元の開閉状態への復帰を確認する。
- 移行台帳はスモークのコマンドと検査対象の組み合わせを照合する。実行監査では通常partitionの960参照とリンク専用の13参照が成功した。参照先の成功は旧機能全体の意味的同等性を保証しない。
- OS・Nodeの6組とWindows旧基盤のCI結果を同一コミット・実行・試行として集約し、欠落・重複・失敗を拒否する。現行差分のリモート実行は未確認。
- RAG評価の時間・CPU・RSS測定を差し替え可能にし、合成検索で実測した。CPU・RSSはプロセス全体の値で並行負荷を含む。独立評価と実モデル品質は未確認。
- Windows Node 22・Electron Node 24の通常suiteは各2,898成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64ソース版・配布版各417検査、標準配布ビルドが成功した。

### 2026-12-18 描画状態・実行証拠・レビュー補助の追加検証

- 優先項目0ではプロジェクト作成の空名前拒否・取消とキーボード操作を表示・非表示で共有した。入力値と選択範囲を復元し、送信の横取りを確認する。実OSフォーカスと物理ポインターの確認は表示環境に残す。
- 優先項目3ではMCP stdioの取消後送信、HTTP初期化失敗後の再利用、資格情報取得中の取消後送信を回帰検査した。
- 優先項目4ではエラー付き測定を成功と数えず、集計時に役割列とReporter本文の証拠を再照合する。レビュー候補12件に開発186件との語彙類似候補を添付した。類似度は意味的独立性を証明しない。独立確認後に保留登録と実モデル測定を再開する。
- 優先項目5ではCI実行IDとNode版の不正な表記を拒否する。macOS/Linuxと現行差分のリモートCIは、対応環境で同一実行の証拠が得られるまで未確認とする。
- 優先項目6では正解なしの質問の誤取得を別指標で評価する。独立評価者による集合確認と実モデル品質は未確認。
- 優先項目7ではライト・ダークの設定タブの通常・選択・無効状態の計算済み描画値を照合した。非表示時のCSS遷移を描画フレームとアニメーション完了まで待つ。全画面の状態、実ポインターとOSフォーカスの監査は継続する。
- Windows Node 22・Electron Node 24の通常suiteは各2,914成功・5スキップ、リンク専用5成功。台帳参照は通常960成功・13スキップ、リンク専用13成功。非表示GUI、Windows x64ソース版・配布版各417検査、Electron 45.6.1標準配布ビルドが成功した。独立レビュー、通常権限トークンの実照会、他OS CI、旧機能の意味的同等性は完了扱いにしない。

### 2026-12-18 設定タブの入力状態と埋め込み評価レーン

- 設定タブの押下色を共有テーマで定義し、ライト・ダークの通常、Chromium入力によるホバー・押下を表示スモークで検査する。失敗時も元のテーマ・タブ・画面を復元する。物理ポインターとOSフォーカスは別途確認する。
- 非表示GUIの色測定でCSS遷移中の値を取得する失敗を再現した。描画完了を待ち、選択・無効状態が実際に変化するまで期限付きで確認する。
- KoboldCpp準備確認は接続前に127.0.0.1とポート範囲を検証する。旧GUIとの全経路同等性は未証明。
- `npm run evaluate:rag:embeddings` で合成開発・保留集合を指定ローカル埋め込みサービスへ照会できる。モデルID、運用者申告SHA-256、ポートを必須とし、集合ハッシュ、順位・引用品質、時間・CPU・RSSを記録する。未設定時は通信せず失敗する。対応モデルの稼働先と識別情報、独立評価者の集合確認が揃ってから実測を再開する。実モデル品質は未確認。
- Windows Node 22・Electron Node 24の通常suiteは各2,921成功・5スキップ、リンク専用5成功。台帳参照は通常960成功・13スキップ、リンク専用13成功。非表示GUI、Windows x64ソース版・配布版各417検査、Electron 45.6.1標準ビルドが成功した。実OSトークン照会、他OS CI、独立レビュー、旧機能の意味的同等性は未達のままとする。

### 2026-12-18 画面別監査と統合検索評価

- 優先0・7では絵文字選択50件を表示・非表示GUIで共通検査する。取消時の入力位置とフォーカス復元を修正し、Escapeと取消ボタンを個別に検査した。設定タブの入力解放後の復元競合とテーマ切替中の文字色補間を修正した。通常のホバー遷移は維持する。
- UI監査は5画面群と5規則の25組について、証拠・未確認理由・次の作業を要求する。ソース指紋と共有CSSの検査は成功した。代表操作の成功で画面全体の適合は認定せず、25組の画面別確認を継続する。実ポインターとOSフォーカスは対話環境で確認する。
- 優先4ではレビュー候補の機械ヒントについて型、ロール契約、重複を検査する。候補12件の独立した意味レビューは未実施とし、確認後に保留集合を確定する。
- 優先6では製品のBM25・埋め込み統合検索を `npm run evaluate:rag:embeddings -- --hybrid` から評価できるようにした。合成埋め込みによる語彙不一致検索、引用照合、サービス失敗を検証した。実モデルの接続先・識別情報と独立評価者による集合確認が揃ってから実測する。
- Windows x64のNode 22・Electron Node 24は通常2,936成功・5スキップ、リンク専用5成功。台帳実行照合は通常960成功・13スキップ、リンク専用13成功。非表示GUI、ソース版・標準配布版の表示スモーク、Electron 45.6.1標準ビルドが成功した。配布後にLTC-0093のApplication経路で未検証証拠を拒否するテストを追加し、拒否後の副作用がないことを確認した。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。他OSの現行差分CI、独立レビュー、旧機能の意味的同等性と実OSトークン照会は未達として継続する。

### 2026-12-18 設定値・一覧配置・監査証拠の追加検証

- モデル設定の既定値を使った汎用設定更新で、負のシードや小数のペナルティが拒否される問題を修正した。既存のモデル引数検証規則を使い、不正値では保存しないことを確認した。
- 長いプロジェクト名と操作アイコンの重なりを非表示GUIで再現した。名前と操作を別列に配置し、ソース版・配布版で非重複を検査した。全幅・拡大率での到達性とOSフォーカスは引き続き確認する。
- UI監査は画面・規則ごとに状態別証拠を要求する。25組は未確認のままとし、全画面の状態と実ポインターの検査を継続する。CI証拠の破損JSONと実行識別の不一致を個別に拒否する回帰検査を追加した。現行差分の他OS CIは未実行。
- 12B、seed 123、temperature 0.2、2048 tokens、retry 3の移行ケースは役割列一致・全工程完走。成果物の既存データと依存関係の具体性は再評価後も未達。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T06-37-24.987Z-0a0b2085-6e41-4771-83de-bba8214f20e4.json`。プロセス停止・合成領域削除を確認した。評価側に同義表現と具体的な対応の検査を追加した。語彙検査は意味的な正しさを保証しない。次回は成果物の基準別根拠とVerifierの判定を照合して再測定する。
- 保留候補の初版には日英対訳6組と開発集合との類似があった。改訂候補 `tests/data/core-review-candidates/revised-2026-12.json` は日英各6件、6ロール各2件で、開発186件との語彙照合を実施した。別エージェントによる読取レビューではロール・言語は妥当だったが、工程計画、影響評価、認証監査に構造的類似が残る。承認記録は未登録。類似の扱いを確認し、必要なら候補を差し替えてから登録する。
- 設定タブの非表示GUI検査に、表示パネル数、選択タブ数、ARIA関連付けの照合を追加した。設定画面全体の操作・取消・失敗の監査は未完了。
- Windows x64のNode 22・Electron Node 24は追加修正後に通常2,946成功・5スキップ、リンク専用5成功。台帳実行照合は通常960成功・13スキップ、リンク専用13成功。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。独立レビューの承認、実OSトークン照会、実埋め込み品質、旧機能の意味的同等性は未達を維持する。
- 追加調査でセッション要約の古い取得応答が別の対象を消去する競合を修正した。同IDの別プロジェクト、先行失敗・後続成功、閉鎖後の応答を回帰検査した。設定タブの描画反映は期限付きで待機する。遅延を合成して失敗から成功への変化を確認したが、先行GUI失敗の原因が描画遅延だったかは未確定。
- 埋め込み評価の既定設定にはモデルID・ファイルがなく、既存モデルの埋め込み適合性とサービス稼働も未確認。対応モデルの識別情報・ハッシュ、ループバック接続先、独立した集合確認が揃った時点で実測する。
- 改訂候補の読取照合では、工程計画 `ice-rink` と `holdout-003/004`、影響評価 `water-allocation` と `fg-en-03/fg-ja-03`、認証監査 `weather-station` と `challenge-011/012` に構造的な類似を認めた。意味カテゴリの重複を判定し、必要なら候補を差し替える。役割ごとの一般的な操作形式の類似と、同一意図の重複を区別して再確認する。
- 最終差分で非表示GUI、Windows x64ソース版・標準配布版の表示スモーク、Electron 45.6.1標準ビルドが成功。UI監査は指紋一致、共有CSS検査成功、画面別25組は未確認で終了コード2。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。

### 2026-12-18 復帰点・索引と公開CIの再確認

- 復帰点復元後の会話索引更新を接続した。復元失敗時は更新せず、成功時は復元内容から再計算する。埋め込みプロファイルの実効値変更後は旧計算を中断し、既知の索引を再キューする。保存失敗・無関係な設定変更・取消済み対象の再開防止を検証する。
- 優先4では、Verifierが明示的な不合格を証拠に記載しながら `verified=true` を返す経路を拒否する。自由記述の肯定的な根拠の真偽や具体性は、この検査だけでは保証しない。
- 優先5の公開GitHub Actions実行 `50058546825` は2026-12-17 13:14 UTC更新で失敗。HEAD `c2c76e329a2dc0d825651def171808c6b4725b5b` のWindows 22/24、Ubuntu 22/24、macOS 24、旧PowerShellジョブは失敗、macOS 22は取消。失敗ステップはGitHub APIで確認した。ログ取得はHTTP 403で詳細原因は未確認。作業ツリーには未コミット差分があり、この実行は現差分の成功証拠にならない。変更を含むコミットで全OSの実行と集約結果を確認するまで未達とする。
- 優先4の12B実モデル再測定は役割列一致・全工程完走が各1/1、回答の成果物検査は0/1だった。移行詳細データと依存関係の具体性が不足した。測定記録は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T07-40-54.355Z-b4049d0d-5f12-4df5-a3cd-ba7d09e2c547.json`。プロセス停止と合成領域の削除を確認した。成果物の基準別引用を検証する経路を追加した。品質改善は再測定と意味的な確認まで未達とする。
- 差替候補6件を開発186件と比較し、契約検査と別エージェントの読取レビューを行った。失効署名鍵と認証状態再利用などに意味的な類似が残る。独立した採否判断まで保留し、候補を評価集合に登録しない。
- 旧PowerShell suiteでExecutor入力の生成基準欠落、古いアイコン方針の検査、偽WPFコントロールによる型ロードを修正した。旧GUI統合の起動先と設定形式を現行に合わせ、通常393件とGUI統合込み398件が成功した。非表示STAも成功。公式PowerShell 7の一時配布物は所有・終了・再解析ポイント不在を確認して削除した。
- Windows Node 22通常suiteは2,963成功・5スキップ、リンク専用5成功。非表示GUIとソース版GUIスモークは成功し、ソース版は417検査。Electron同梱Nodeと配布版は最終検証結果を別途確認する。
- 既存セッションの初回検索は未作成・古い索引の再計算を待ち、取消・失敗・無効化時は根拠を返さない。IPC選択から先行索引要求までを回帰検査した。設定保存失敗後の旧値復帰・タブ再表示・永続値保持を日本語と英語のGUIスモークに追加した。
- Windows Node 22・Electron Node 24は通常2,976成功・5スキップ、リンク専用5成功。ソース版・標準配布版は各417検査成功。Electron 45.6.1の標準配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。UI監査は指紋一致で画面別25組の未確認を維持する。
- 今回の配布スモーク一時出力は清掃済み。以前から存在する `dist/.packaged-smoke-32e0c491eb8a42c7a1a95fef258c1976`、`dist/.packaged-smoke-7d2fa2523cee4be4b9566e4a768c72a4`、`dist/.packaged-smoke-d934f0340d974efbb3c4fee2d52d02e8`、`dist/.packaged-smoke-ebc4ae0f40664e42b38ecac5cc8c397f` は作成時の所有記録を確認できず未削除。所有記録を確認できた場合に限り清掃する。
- 並行テスト時に共有証跡ディレクトリが消えて保存が失敗した。共有ルートを削除せず、他のprunerが先に消した個別ファイルのENOENTだけを許容する。リンクと所有マーカーの検査は維持した。通常suiteとコマンドスモークの並行実行が成功した。
- Whisper実測は `ATARAXIA_WHISPER_API_SERVER` が未設定で、モデルのロード状態も未確認。loopbackの接続先拒否時に音声生成・転写を行わないことを検査した。許可されたローカルWhisper endpointとモデル識別が確認できた時点で専用評価を再開する。
- 証跡基盤の修正後、Windows Node 22・Electron Node 24は各2,978成功・5スキップ、リンク専用5成功。コマンドスモークとの並行実行も成功した。GUI製品ソースの最終変更後に作成した標準配布版の417検査は成功している。

### 2026-12-18 非待機検索と描画証拠の再検証

- 初回・旧索引では現行会話から語彙検索を行い、埋め込み計算を背景で続ける。送信や実行開始を索引完了待ちで止めず、旧ベクトルは使わない。
- 12B移行ケースの再測定は生提案・正規化一致、完走失敗。Executor入力の重複で8192トークン予算を超えた可能性を調査している。測定記録は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T08-27-41.245Z-397e9997-4120-42a8-87cb-c774ff3f4ebb.json`。プロセス停止と合成領域削除を確認した。
- UI描画スモークの保持報告を、実行前後と現行のソース指紋、配置・ダイアログの測定値で再検査するCLIを追加した。代表測定だけで画面全体を適合にしない。
- Windows x64のソース版GUIスモークから15配置・4ダイアログを再検査した。`npm run audit:ui:render -- <報告パス> --save` でログと一時パスを除いた測定を `runtime/ui-audit/ui-render-8b396268-dda3-4718-8f8e-229036037a32.json` に保存し、その保存物も再検査した。元の一時報告・画像は所有を確認して清掃した。画面別25組の全状態は未確認。

### 2026-12-18 実埋め込み評価と成果物検証

- 12B移行ケースは役割列一致・全工程完走に到達したが、成果物の既存データと依存関係の具体性は0/1だった。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T08-38-00.764Z-c5066d91-5d23-4196-8bf8-e618d868697c.json`。成果物の評価と結論を分けて要求し、根拠不足時は判定保留にする契約と回帰検査を追加した。改訂後の実モデル品質は再測定が必要。
- 多言語E5 small Q8 GGUF（SHA-256 `3a98dd889ee152d923991c60df2fad21e39f7441a5ee302a0a050d5137993b60`）をKoboldCppの127.0.0.1:5001で測定した。埋め込み・統合検索とも開発3件、保留4件で平均再現率・MRR・引用一致は1、回答なしの正解は各集合0/1だった。証拠は `runtime/rag-embeddings-e6755d3ef5a34d718aac4b81bf1e7aff.json` と `runtime/rag-hybrid-018b2dc556de4f30ac36088603188f89.json`。引用一致は関連性の証明にならない。
- 無回答の棄却閾値を校正する開発負例が不足する。独立した意味レビューも未実施で、保留集合を調整に使用しない。言語別の正例・負例を拡充してから再評価する。今回の一時モデルと所有引数で特定した残存子プロセスは清掃した。

### 2026-12-18 待受境界と埋め込み閾値の検証

- 実モデル評価でKoboldCppが全インターフェースに待受したため、当該プロセスを停止した。起動計画に `--host 127.0.0.1` を必須化し、追加引数による上書きを拒否した。再起動後のOS待受は127.0.0.1のみと確認した。
- 多言語E5 small Q8の開発13件を閾値診断した。0.15〜0.75は正例7件の誤棄却0、負例6件の誤取得6。0.85では両方0、0.95では誤棄却4。証拠は `runtime/rag-diagnostic-9270729254af483a90752285ebdb8feb.json`。モデル固有の開発測定であり、製品既定値は変更しない。独立レビューと別モデル評価が必要。
- 12B移行ケースの成果物契約改訂後の測定では、再試行時に8192トークンを超過した。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T09-04-20.006Z-8a5e2ba3-b084-422d-a1bb-5b3da38fee2f.json`。再試行時は入力JSONの空白を除いて再計数する。内容・添付・補正指示を保持し、なお超過する場合は拒否する。
- 診断用GGUFと所有プロセスの終了を確認して清掃した。

### 2026-12-18 成果物出力上限の再測定

- Executorの未確認事項を不足資料と未確認対象の別フィールドで検証し、構造化評価を本文へ重複記述させる指示を除いた。再試行では不足フィールドを案内する。
- 12B移行ケースは役割列一致後、最大2048トークンのExecutor出力が4試行とも途中で切れた。全工程完走・回答品質は未達。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T09-25-25.640Z-81b955c7-b10d-4378-b6b6-964b920a1d92.json`。プロセス停止と合成領域削除を確認した。追加測定は出力形式と生成予算を見直してから行う。
- Windows Node 22とElectron Node 24は各2,994成功・5スキップ、リンク専用5成功。非表示GUI検証は成功。標準配布版と表示スモークの最終検証は別途記録する。

### 2026-12-18 Core保留集合とGUI配布再検証

- 開発186件の意味カテゴリと、別コンテキストのCodexエージェントによる候補レビューを記録した。近接する地図課題を差し替え、12件を保留登録した。人間や別モデルによる独立評価は未実施。
- 初回機械ヒントは開発150/150、保留9/12。開発集合だけを参照して英日表現を一般化した後も保留9/12。初回と回帰の証拠、再開条件は [Core評価資料](CORE_RELIABILITY_PLAN.md) を参照する。実モデル保留12件は実行範囲の許可確認後に測定する。
- 12B移行ケースの終了メタデータはExecutorの4試行とも2048トークンで `length`、推論文字数0だった。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T09-41-19.527Z-6237bdd5-4078-4ed3-97bc-dd23682456c1.json`。生成形式と予算の再検討が必要。停止・合成領域削除を確認した。
- Windows x64 / Electron 45.6.1のソース版・配布版は各417検査成功。設定操作の証拠 `runtime/ui-audit/ui-render-fa8d7332-cd5c-49a1-ad84-d86d757db9e5.json` を再検査した。非表示GUIは期限停止後の単独再実行で成功した。画面別全状態の監査は継続する。
- 最終差分でWindows Node 22・Electron Node 24の通常suiteは各2,999成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64ソース版・標準配布版の各417検査、Electron 45.6.1の標準ビルドと配布診断が成功した。標準配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。実モデル保留評価、画面別全状態、通常権限の独立起動、他OSの現行差分CIは未確認。
### 2026-12-18 統合検索の無回答診断拡張

- 開発集合に語彙は重なるが資料に答えがない合成質問4件を追加した。キーワード検索は4件とも候補を返した。埋め込み閾値だけの変更では統合検索の無回答を保証できない。
- `npm run evaluate:rag:embeddings -- --diagnose-hybrid` は開発集合だけで実際の統合検索を閾値別に評価する。埋め込みは同じ質問で一度だけ取得し、順位・引用・無回答を比較する。製品設定は変更しない。
- 以前の13件の実モデル測定は旧集合の証拠として保持する。改訂17件の実モデル測定と独立した意味レビューは未実施。無回答の適切な制御と保留評価は引き続き未達とする。
- UI監査は全体判定と画面別判定の矛盾を拒否する。固定名の環境参照を依存監査に追加し、設定検査失敗時の画面・フォーカス復元を非表示テストで検証した。

### 2026-12-18 意味検索の必須化と最終検証

- RAG設定に `reference_semantic_required` を追加した。既定は無効。有効時は資料・会話の自動検索で類似度を満たす埋め込み候補だけを使用し、未設定・失敗時は結果を渡さない。設定切替中の索引不一致とキャッシュ分離を検証した。手動資料検索・明示添付・知識ノートは対象外。
- 改訂保留候補12件を別担当として読取照合した。判断と限界は [RAG検索レビュー](RAG_RETRIEVAL_REVIEW.md) に記録。BM25の開発17件は再現率1・無回答6/10、改訂保留は再現率0.9167・無回答2/6、両集合のMRR・引用一致は1。保留結果は確認済みで、閾値調整には用いない。改訂集合の実埋め込み評価と人間・別モデルの独立評価は未実施。
- 12B移行1ケースの再測定は生提案・正規化一致、Executorの4試行が2048トークンで切断され完走失敗。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T10-13-46.444Z-86de826d-2828-45f8-bb3d-950b1f6dac64.json`。プロセス停止・合成領域削除を確認。次回の切断時は本文を保存せず最上位JSON項目の長さと終端状態を記録する。生成予算と出力構造の検討後に再測定する。
- Windows Node 22・Electron Node 24の通常suiteは各3,011成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64ソース版・標準配布版各417検査、配布診断、Electron 45.6.1標準ビルドが成功。描画証拠 `runtime/ui-audit/ui-render-1d820aaf-3b55-4903-a6e5-a97dac18f741.json` を再検査した。UI監査は指紋一致・CSS検査成功、画面別25組は未確認で終了コード2。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。

### 2026-12-18 背景設定の初期化競合と実モデル再検証

- 非表示GUIで背景設定の初期取得中にインポート操作が無視される経路を検出した。初期化完了まで操作ボタンを無効化し、テストは有効化を待つ。非表示テストの実行期限を表示スモークと揃え、待機と期限の回帰テストを追加した。
- Windows x64の非表示GUI、ソース版・標準配布版の表示スモークが成功した。配布版の英語画面確認は初回失敗し、再実行で成功した。原因を特定できるよう内側の失敗理由を表示する診断を追加した。描画証拠 `runtime/ui-audit/ui-render-fbcaf304-0faf-411b-a29c-24cc0f4d63f6.json` の指紋と代表測定を再検査した。画面別25組は未確認を維持する。
- 12B移行ケースの再測定ではExecutorはすべて停止理由 `stop`、663〜900トークンだった。成果物評価の契約拒否3回、出力スキーマ拒否1回で完走は失敗。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T11-02-53.502Z-181a3f43-2466-4c03-a61c-19a721b98899.json`。プロセス停止・合成領域削除を確認した。見出し別評価の重複・不足を調査し、拒否時の件数を記録してから再測定する。

### 2026-12-18 最終差分の検証

- 分岐セッション一覧の描画前に非表示テストが操作する競合を再現し、描画待機と回帰テストを追加した。配布版の英語画面は初回失敗後の再実行で成功した。再発時の内側の原因を出力する診断も追加した。
- RAGの零・非有限・異次元ベクトルを拒否する検査を追加。成果物評価の重複時には件数を記録し、不足項目と見出しを再試行のみに通知する。合成テストは成功した。変更後の実モデル完走は未確認であり、再測定には同じ合成ケースの実行環境が必要。
- UI監査では設定操作の証拠が無効な場合も拒否する。画面別の確認手順を `UI_AUDIT_REVIEW_GUIDE.md` に整理した。最新の代表描画証拠 `runtime/ui-audit/ui-render-51275e71-721a-458c-956f-325bc34dfce0.json` を再検査した。指紋・CSS検査は成功、画面別25組は未確認で監査終了コード2。
- Windows Node 22・Electron Node 24の通常suiteは各3,021成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64ソース版・標準配布版の表示スモーク、Electron 45.6.1標準ビルドが成功した。標準配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。
- 実モデル保留評価、改訂RAG集合の実埋め込み評価、画面別全状態、独立した通常権限起動、現行差分の他OS CI、旧基盤の意味的同等性は引き続き未確認。各項目の再開条件は対応する優先項目に従う。

### 2026-12-18 受け入れ証拠の再照合

- 移行台帳LTC-0029で、存在する空プロンプトが役割説明に置き換わる問題を修正した。関連20テスト成功。実モデルの意味品質は未確認のため部分対応を維持する。
- Core測定評価器は実行ロールと完了結果の件数・順序・内容を照合する。欠落した合成fixtureも修正し、欠落や順序不一致を完走に数えないことを確認した。
- 操作対象寸法の実測値が欠落・矛盾する場合をUI監査で拒否する。OSと実ポインターの到達性は表示検査に残す。最新の代表描画証拠は `runtime/ui-audit/ui-render-948a6640-5207-410f-97f8-67666e9857c6.json`。画面別25組は未確認を維持する。
- Windows Node 22・Electron Node 24は各3,024成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64ソース版・標準配布版の表示スモーク、Electron 45.6.1標準ビルドが成功した。標準配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。

### 2026-12-18 操作記録と起動診断の再検証

- 優先0・2のGUI操作監査は、集計値に加えて個別要素の件数、状態、イベント、検査記録を照合する。記録欠落やフォーカスのみの操作を拒否し、日本語・英語と非表示経路で共有する。表示版417検査成功。描画証拠は `runtime/ui-audit/ui-render-df53770f-a7b4-4cc7-8a0d-a7d8daa555eb.json`。実OSフォーカスと全操作の意味的同等性は未確認。
- 優先3・5のKoboldCpp起動では、Windows非表示ランチャーの既知エラー番号を既存の診断分類へ接続した。分割された標準エラーと未知コードの回帰検査を追加した。実ランチャーと合成の不存在パスを使い、診断がPortまで届くことも確認した。実バイナリの未知の障害原因は引き続き未確認。
- Windows Node 22・Electron Node 24は各3,031成功・5スキップ、リンク専用5成功。GUI suite・非表示スモーク、ソース版・標準配布版の表示スモーク、Windows x64標準ビルドが成功した。画面別25組の全状態、他OSの現行差分CI、実モデル保留評価、旧機能の意味的同等性は未達を維持する。

### 2026-12-18 成果物評価形式と配布再検証

- 評価対象をキーにした個別評価、見出し別本文の省略、未確認事項の不足資料識別を追加した。未評価の見出しや不足した評価は引き続き拒否する。
- 12B移行ケースを段階的に再測定した。見出し別配列では評価の重複と不足が発生し、キー方式では見出し不足と出力切断が残った。最新測定でも生提案・正規化は1/1一致、Executorは4試行とも2048トークンで切断し、完走0/1だった。最新測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T12-58-53.022Z-9af7811b-aa87-42f7-ac77-105f852c2750.json`。プロセス停止と合成領域削除を確認した。
- 評価と独立した節を含む出力の生成予算と構造を再検討する。意味的な品質検査を維持し、開発ケースで完走と成果物を確認してから保留評価へ進む。
- Windows Node 22は3,035成功・5スキップ、リンク専用5成功、Electron Node 24 suiteとGUI suite・非表示スモークが成功した。Windows x64のソース版・配布版の表示スモークは各417検査成功。Electron 45.6.1の標準配布先 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。

### 2026-12-18 出力切断時の再試行とツールチップ

- 出力切断後も応答枠が増えない問題を修正した。切断時だけ最大4096トークンまで増量し、コンテキスト残量を超えない。セキュリティ監査と通常の検証失敗では増量しない。
- 評価から全節を構成できる場合は重複する節本文を要求しない。12B移行ケースでは見出し不足と出力切断が交互に発生し、完走は0/1だった。停止・清掃を確認した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T13-23-51.232Z-e1e53627-dd60-4006-b6ff-9d1c76d4550b.json`。不足見出しを含む出力の安定化と意味品質の検証が残る。
- 表示スモーク中にPopoverの表示再入エラーを観測した。共有ツールチップは再入を次の描画へ延期し、離脱後の表示を取り消す。先に失敗する回帰テストを追加した。初回の表示スモークは行ホバー検査で失敗し、再実行と修正後の表示スモークは成功した。初回ホバー失敗の直接原因は未特定。
- Windows Node 22は3,039成功・5スキップ、リンク専用5成功、Electron Node 24、GUI suite、非表示スモークが成功。通常suiteの初回は正規表現テスト1件が失敗し、単独と全体の再実行で成功した。初回原因は未特定。ソース版・配布版の表示スモークは各417検査成功。現行描画証拠は `runtime/ui-audit/ui-render-d03134f1-0f61-46ec-8098-4ed41b8690ea.json`。Windows x64標準配布先を更新した。画面別全状態は未確認を維持する。

### 2026-12-18 不足節の補完とコンテキスト予算

- Executorの評価が必須見出しを満たさない場合、元の評価を保持して不足節だけを補完する。単一節の平文応答を検証し、別見出しの混入を拒否する。初回もJSON整形空白を除いて予算を再計数する。
- 12B移行ケースは中間版で全ロール完走したが、補完節に他節の内容が混入し、既存データ・依存関係・運用影響の具体性が不足した。中間版の測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T14-09-01.018Z-9cf3f965-62fa-446f-9a0c-fb8faed6a676.json`。境界検査と具体的な対応の指示を追加した現行版は節補完の検証で拒否され、完走未達。現行版の測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T14-12-35.678Z-6cf61f3a-8147-48d5-9904-6e729118fb1c.json`。両方で所有プロセス停止と合成領域削除を確認した。
- 最終差分では節補完の拒否を空・長さ・他見出し・形式に分類し、本文を診断に残さない。混入時の再試行と分類を回帰テストした。実モデルの最新測定は分類追加前のため、拒否理由の内訳は未確認。次は節の意味と評価対象との対応を検証する。完走だけで品質を適合と判定しない。
- Windows Node 22は3,043成功・5スキップ、リンク専用5成功、Electron Node 24、GUI suite・非表示スモークが成功。Windows x64のソース版・標準配布版の表示スモークは各417検査成功。Electron 45.6.1標準配布先を更新した。

### 2026-12-18 節補完の境界と重複の検証

- 12B移行ケースでは別見出しの混入を確認した。独立した見出し行がある場合は対象節だけを抽出し、他節の評価文の重複と過長応答を拒否する。補完要求から既存草案を除き、対象見出しに沿う具体的な操作を求める。
- 草案除外後の実測 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T14-48-54.030Z-b71288d6-5b5f-4c01-bbfb-a17a0c80283d.json`は全ロール完走したが、既存データ・依存関係・運用の具体性が不足し、品質条件は未達だった。停止・合成領域清掃を確認した。過長応答の拒否は実測後に追加したため、その効果は未測定。
- Windows Node 22・Electron Node 24は各3,045成功・5スキップ、リンク専用5成功。GUI suite・非表示スモーク、ソース版・標準配布版の表示スモーク各417検査が成功。Electron 45.6.1のWindows x64標準配布先を更新した。

### 2026-12-18 復旧節の独立出力と評価内容の確認

- 復旧節を独立した出力として要求し、他の評価を流用した復旧節を拒否する。既存の節と評価を保持して不足節・復旧操作不足の節だけを再要求する。既存データ・依存関係・運用影響の明示評価には対象と確認操作を要求する。語句による検査は限定的で、意味の正確さ全般は保証しない。
- 最新12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T15-35-13.891Z-5f4ab49d-82f3-41be-9040-f4135346d481.json`は不足節と評価内容の拒否後、再生成が出力上限に達して未完走だった。プロセス停止と合成領域清掃を確認した。評価項目だけを保持・再要求する経路と意味品質の検証が残る。
- Windows Node 22・Electron Node 24は各3,050成功・5スキップ、リンク専用5成功。GUI suite・非表示スモーク、ソース版・標準配布版の表示スモークが成功。Electron 45.6.1のWindows x64標準配布先を更新した。

### 2026-12-18 評価項目単位の補完

- 具体性が不足した評価だけを専用スキーマで再要求し、他の評価と節を保持する。欠落節と復旧操作不足を同時に補完対象として返す。余分な評価キーの拒否と再試行を回帰検査した。
- 12B実測 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T15-50-33.534Z-62cf51eb-de31-4556-a956-f63ff2dc6b24.json`では評価項目単位の補完まで進んだが、復旧節の再補完が長さ制限で拒否され、全工程は未完走。停止・合成領域清掃を確認した。再試行上限内での複数不備の解消と意味品質の検証を継続する。
- Windows Node 22・Electron Node 24は各3,052成功・5スキップ、リンク専用5成功。GUI suite・非表示スモーク、ソース版・標準配布版の表示スモークが成功。Electron 45.6.1のWindows x64標準配布先を更新した。

### 2026-12-18 バックグラウンド起動の実経路検証

- 優先項目5のKoboldCppプロセス統合スモークをGUIと同じOS別起動Adapterへ接続した。Windowsでは非表示ランチャー解決を必須とし、他OSでは標準起動を使う。実行OSとランチャー解決の有無を証拠に記録する。
- Windows x64で合成モデルの準備・応答・停止、子孫停止、起動失敗時のリスナー閉鎖を確認した。通常suiteは3,052成功・5スキップ、リンク専用5成功。macOS/Linux実行と実端末の不可視性は別の検証が必要である。

### 2026-12-18 設定タブの拡大表示監査

- 8タブの開示内を含む操作要素を200%拡大で順に表示し、スクロール後の到達とタブ・開示・スクロールの復元を検査する。失敗時は対象要素を記録する。描画証拠の保存・再検査にも測定を追加した。
- Windows x64 / Electron 45.6.1で135要素を確認した。再検査可能な証拠 `runtime/ui-audit/ui-render-9f323d3f-232b-4636-8958-3053fa040b44.json`を保存した。通常suite 3,053成功・5スキップ、リンク専用5成功、GUI suite・非表示スモーク、ソース版・配布版の表示スモーク各417検査、標準配布ビルドが成功した。
- 隣接要素の重なりの全件監査は残る。監査対象全体の指紋は変更されており、他画面の証拠を再確認するまで監査全体の適合判定を更新しない。

### 2026-12-18 設定タブの英語拡大監査と入力欄の修正

- 英語の最小幅・200%拡大でMCPのJSON欄が画面下端を越えることを実測した。設定内の複数行入力の最大高を固定検索欄と画面高に応じて制限した。失敗時の矩形・重なり先を診断に残す。
- 両言語の測定証拠 `runtime/ui-audit/ui-render-1345a5f9-170f-43f0-a0fc-56ec12758a25.json`で各8タブ135要素の到達と復元を再検査した。通常suite 3,054成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64 / Electron 45.6.1の標準配布先を更新した。
- 隣接要素の重なりの全件監査と他画面の指紋再確認は残る。

### 2026-12-18 設定の文字と操作欄の重なり監査

- 設定の全タブで、表示中の文字の矩形と操作欄の交差を検査する。接続プロファイルのメディア選択がフォームの全幅指定を受け、チェックボックスとラベルが交差していたため、入力種別で幅指定を分けた。
- 両言語の再検査証拠 `runtime/ui-audit/ui-render-eb5907d3-e8e7-45e6-b086-ba49848b1ec7.json`で200%拡大の各8タブ135要素に交差なし。通常suite 3,056成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- 文字同士の交差、他画面、全幅・全状態の監査は継続する。

### 2026-12-18 設定の文字同士の交差監査

- 設定タブの表示テキストの矩形を比較し、文字同士の交差を検出する。入力欄との交差と併せて両言語の証拠に保存し、再検査時に交差があれば拒否する。
- 両言語の測定証拠 `runtime/ui-audit/ui-render-673b3031-56ce-4c76-8351-b037c531d6a3.json`で200%拡大の8タブに交差なし。通常suite 3,056成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- 他画面、全幅・全状態の監査は継続する。

### 2026-12-18 作業画面の文字交差監査

- プロジェクト欄と会話パネルの実テキスト矩形を通常・最小・200%拡大の代表状態で比較する。表示領域が欠ける場合や交差がある場合は検査を失敗させる。
- 測定証拠 `runtime/ui-audit/ui-render-f5e6ce0d-f003-40fc-b9bc-deec6e3f9763.json`を保存した。通常suite、リンク専用、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- 作業画面の文字と操作欄の交差、他画面と全幅・全状態の監査は残る。

### 2026-12-18 作業画面の文字と操作欄の交差監査

- プロジェクト欄と会話の文字と操作欄の交差を測定し、証拠の欠落と交差を回帰検査で拒否する。
- 測定証拠 `runtime/ui-audit/ui-render-49284c01-b2e0-4186-b689-d0e3973c203f.json`を保存した。通常suite 3,058成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- 他画面と全幅・全状態の監査は残る。

### 2026-12-18 OS移植時の端末非表示確認

- REQ-018のOS共通方針を確認した。バックグラウンド処理の標準入出力を隔離し、Windows固有の非表示コンソール継承は起動アダプターに限定する。
- Windows x64で `npm run integration:windows-hidden-console` が成功した。合成の子・孫プロセスでコンソールの存在と非表示、引数・出力・失敗診断を確認した。
- macOS・Linuxの実端末可視性と移植先のGUI起動全体はこのWindows環境では未確認。各OSの対話環境で開始・停止・失敗を確認するまで受け入れを保留する。

### 2026-12-18 移行ケースの節補完

- 12Bの合成移行ケースを再測定した。既知の余分な節を除外する正規化後は復旧操作の欠落を検出した。評価補完と復旧節の補完を同時に要求する回帰テストを追加した。
- 直近の測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T18-45-28.020Z-f5ae3802-bd8a-4ffa-bfb5-fc4a7600aaf4.json`は評価補完の応答が不正なJSONで失敗した。プロセス停止と合成作業域の清掃を確認した。複合ケースの完走は未達で、応答形式の原因分析と再評価を残す。

### 2026-12-18 ダイアログの文字配置監査

- 開いたダイアログの表示文字をスクロール領域で切り取り、文字同士と操作欄の交差を検査する。通常・200%拡大の全ダイアログの測定証拠を必須にした。
- 測定証拠 `runtime/ui-audit/ui-render-fffaed24-5c61-4183-a840-66d71e5209d2.json`を再検査した。通常suite 3,059成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- スクロール後の全状態とメニュー各階層の文字配置は未確認。

### 2026-12-18 メニュー端部とサブメニュー配置

- プロジェクトの右クリックメニューを固定寸法の推定から実測寸法による画面内配置へ変更した。プロジェクト・セッションの両端と3種類のサブメニューを通常・200%拡大で実操作し、配置と状態復元を検査する。
- 測定証拠 `runtime/ui-audit/ui-render-439623a1-2b7f-4fcc-a7ae-30b09fce9167.json`を保存した。通常suite 3,061成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- メニュー文字交差とダイアログのスクロール後の監査は残る。

### 2026-12-18 スクロール後とメニュー内部の文字配置

- 200%拡大で全ダイアログのスクロール領域を先頭から末尾まで測り、文字同士と操作欄との交差を検査する。52ダイアログ中43領域、135位置を測定した。メニューとサブメニューも文字交差を検査する。
- 測定証拠 `runtime/ui-audit/ui-render-b6281e70-cbdd-4cc2-b4d6-6882abdbbcad.json`を保存した。通常suite 3,062成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版表示スモークが成功。Windows x64標準配布先を更新した。
- 全幅・テーマ・言語と長い動的内容の組合せは未確認。

### 2026-12-18 セッション削除と配布検証

- Windowsの非表示GUI検証でセッション退避時の `EPERM` を確認した。Windowsの共有違反に限って退避を短時間再試行する。永続的な失敗はそのまま通知する。共有違反を発生させたプロセスは未特定。
- 通常suite 3,067成功・5スキップ、リンク専用5成功、GUI suiteと非表示検証、ソース版・配布版の表示スモーク各417検査が成功した。Windows x64の標準配布先を更新した。
- 描画証拠 `runtime/ui-audit/ui-render-e90ee2e6-1d45-4b51-99af-fef914383e4c.json`を保存した。同梱NodeのテストとWindows端末非表示の合成子プロセス検査も成功した。macOS・Linuxでの実端末確認は引き続き未実施。

### 2026-12-18 旧GUI名前付き操作の実測照合

- LTC-0352の84件について、表示先の実操作イベント68件、一覧の表示・完了確認1件、動的要素の対応する振る舞い確認7件、置換・テンプレート要素8件を区別した。操作イベントだけでは旧操作との意味的同等性を確定しない。
- 再検査可能な証拠 `runtime/legacy-control-audit/ad8b1155-e8af-405c-8c1f-8e42fbedcc84.json`を保存した。現行ソース指紋・台帳ハッシュ・操作記録からの再計算を `node scripts/audit-legacy-named-controls.js <証拠パス> --verify` で検査する。表示GUIスモークと通常suiteが成功した。
- LTC-0352は部分対応を維持する。旧名前スコープごとの保存・取消・表示結果と、置換8件の受け入れ根拠の照合を続ける。

- 置換8件の既存テスト参照をLTC-0352へ追加した。台帳実行監査は通常区分975参照成功、リンク専用13参照は専用区分で全件成功。失敗・未観測は双方0件。実行成功は旧操作の意味的同等性を保証しない。

### 2026-12-18 OS別バックグラウンド端末検査

- REQ-018に対応し、macOS・Linux向けに実プロセスの制御端末と標準入力を子・孫で調べる合成検査を追加した。Windowsは既存の非表示コンソール検査を使用する。
- OS別の検査結果をCIレーン台帳の必須項目とした。通常suite 3,077成功・5スキップ、リンク専用5成功。Windows上ではPOSIX実測を実行できていない。
- macOS・LinuxのCI実行結果と各OSの対話環境での配布GUI起動・端末可視性確認が残る。CI成功だけでは実画面の非表示を確定しない。

### 2026-12-18 設定画面のテーマ・拡大率別配置

- 設定8タブを日本語・英語、ライト・ダーク、100%・200%で実測する検査を追加した。200%で許可規則JSON欄の固定最小高さが表示領域を超えるため、画面高に応じた最小高さへ修正した。
- 再検査可能な描画証拠 `runtime/ui-audit/ui-render-90455093-3d68-4b7a-a191-cdc822676a64.json`を保存した。通常suite 3,078成功・5スキップ、リンク専用5成功、GUI suite・非表示検証、ソース版・配布版GUIスモーク各417検査成功。Windows x64標準配布先を更新した。
- UI監査は現行指紋と一致し、未確認のため終了コード2を維持する。他画面の全幅・状態と長い動的内容は引き続き検査する。

### 2026-12-18 長いプロジェクト名の配置と到達性

- 64文字の合成プロジェクト名で省略表示、全名ツールチップ、操作アイコンとの非重複を検証した。名前変更ダイアログの長いラベルが入力欄を横に押し出す問題を修正した。
- 言語別スモークの改名先を共通生成し、両言語で同一プロジェクトを参照する。通常suite 3,081成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版スモーク各417検査成功。Windows x64標準配布先を更新した。
- 描画証拠 `runtime/ui-audit/ui-render-08a752d1-104c-423e-b6ca-6e51c9128e02.json`を再検査した。全幅・拡大率と長いセッション名の組合せは引き続き未確認。

### 2026-12-18 長いセッション名の配置

- 64文字のセッション名を保存し、全文・アクセシブルな名前・行内の収まり・操作アイコンとの非重複を実操作で検査した。長い名前と補助情報を折り返す共有スタイルを追加した。
- 通常suite 3,083成功・5スキップ、リンク専用5成功、GUI suite・非表示、ソース版・配布版GUIスモーク各417検査成功。Windows x64標準配布先を更新した。
- 描画証拠 `runtime/ui-audit/ui-render-902ffdaa-ffd7-446a-a785-a5cb89cc26cc.json`を保存した。全幅・全状態での長い動的内容は引き続き未確認。

### 2026-12-18 設定配置の非表示検査への移行

- 日本語の設定8タブのライト・ダーク、100%・200%の配置検査を非表示GUIの必須検査に追加した。表示版の完全検査は `ATARAXIA_FULL_LAYOUT_AUDIT=1` で実行できる。英語の表示版検査とOS固有の可視性検査は維持した。
- 非表示検査中のみバックグラウンド制限を解除し、終了時に復元する。全操作を維持して非表示スモークの制限時間を240秒、外側を250秒、CIを5分に調整した。
- 通常suite 3,084成功・5スキップ、リンク専用5成功、GUI suite・非表示検証成功。完全表示のソース版・Windows x64配布版は各417検査成功。標準配布先を更新し、描画証拠 `runtime/ui-audit/ui-render-3ebc85f1-5cdb-4c41-942b-6cee45705785.json`を保存した。macOS・Linuxの実行と対話環境での確認は未実施。
### OS別MCP環境の移植性改善

- POSIXのMCP子プロセスへ `HOME`、`TMPDIR`、ロケールを渡す許可リストを追加した。Windowsの許可リストは維持し、明示指定していない秘密情報は継承しない。macOS・Linuxの注入テストで変更前の失敗と変更後の成功を確認した。
- 通常suite 3,086成功・5スキップ、リンク専用5成功、GUI suite・非表示検証成功。Windows x64配布ビルドと配布版GUIスモーク417検査が成功した。macOS・Linux実機での起動・端末可視性は未確認である。
- UI監査は現行指紋と一致し、未確認項目があるため終了コード2を維持する。
### 英語設定配置の非表示検査への移行

- 英語設定8タブのライト・ダーク、100%・200%の配置検査を既存の非表示ロケール起動へ移した。表示側は英語の実操作と単一拡大率の検査を維持する。非表示の結果を表示スモークの証拠へ引き継ぎ、欠落時は失敗させる。
- 設定配置検査の背景制限解除と復元を共有し、成功・失敗時の復元を単体テストした。完全表示監査の初回は190秒の外側期限に達し、次回は証拠集約の変数スコープで失敗した。期限と集約を修正後、完全監査は222秒で成功した。
- 通常suite 3,087成功・5スキップ、リンク専用5成功、GUI suite・非表示検証成功。Windows x64ソース版・配布版のGUIスモーク各417検査成功。標準配布先を更新した。描画証拠 `runtime/ui-audit/ui-render-d12c130e-c52c-4e2f-8ee8-62205dd35437.json`を保存した。実ポインター・OSフォーカス・ネイティブ操作の検査は表示側に残る。
### 両言語の非表示GUI検証を単独実行可能にした

- `test:ui` の非表示スモークが日本語全操作に続いて英語設定の全テーマ・拡大率を検査する。英語・非表示・ラベル・配置の証拠を共有判定で確認し、表示スモークを起動せずに検証できる。合成設定と作業領域は所有マーカー付き一時領域内で更新・清掃する。
- 追加工程を含む非表示スモークの外側期限を420秒、CIを8分に調整した。通常suite 3,088成功・5スキップ、リンク専用5成功、両言語の非表示GUI検証が成功した。
- Windows x64ソース版・配布版の表示スモーク各417検査成功。標準配布先を更新し、描画証拠 `runtime/ui-audit/ui-render-7e896d45-9477-4d85-ad71-053a1c0e4531.json`を保存した。UI監査は現行指紋と一致し、未確認項目を残す。

## 2026-12-16からの測定・実施記録

### 2026-12-16 ローカル実モデル評価

- Windows x64、KoboldCpp実行ファイルSHA-256 `7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9`。版文字列は取得できていない。seed 123、temperature 0.2、context 8192、max tokens 2048。通信は127.0.0.1の一時ポートに限定した。
- 12BモデルSHA-256 `8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b` の読み取り専用レビューは生提案・正規化ともreviewer、Core→Reviewer→Reporter完走、回答条件成功。初回は未作成の状態ファイルを要求して失敗し、評価ハーネスを修正した。成功証拠 `runtime/koboldcpp/measurements/intent-measurements-read-only-review-benchmark-8cfe39c9-2026-12-15T21-10-39.605Z-6d3946f2-3a68-4ddd-abfc-2c64468df69c.json`
- 同12Bの複合2件は生提案2/2一致、完走1/2、回答条件0/2。レビュー計画の回帰テスト提案が欠け、適用ケースでは成果物数検査が失敗した。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-15T21-12-53.994Z-373c602c-bffc-4ce9-b12d-a4c61b2bdd26.json`
- E4BモデルSHA-256 `a4c4177f9fd7e3f56522675afb742f079a53f9226195b7db5e9888c872f053da` でも複合2件の生提案は2/2一致、回答条件0/2。比較証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-20-41.849Z-c649c2c6-2f3e-40ad-b90f-671f4f79d42f.json`
- 現行版では修正・作成の操作判定、要求パスと基準ハッシュのスキーマ対応、全置換の再試行指示を追加した。E4Bの適用ケースはCore→Improver→Executor→Verifier→Reporterまで到達したが、回答条件は不合格。生成テストのimport先と実ファイル名の不一致があり、Verifierも必要な基準証拠を満たさず未完了とした。現行測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-39-44.738Z-81d1ffc8-8a47-42f4-b342-1e004f255a55.json`
- 測定プロセス停止と最終測定の一時領域削除を確認した。初期の2回の削除失敗は所有マーカーと再解析ポイントを検査して回収し、一時的な使用中エラーの限定再試行を追加した。少数の開発ケースから一般的な成功率は推定しない。独立保留集合、複合回答の品質、意味検証は未達とする。
- 最終検証は通常suite 447 files / 2485 tests（2480成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布GUI smokeは各415 checks成功。`ATARAXIA_PACKAGE_OVERWRITE=1 npm run package:desktop`で標準配布先を更新した。
- 合成Python fixtureのハイフン付きファイル名は通常のimportと整合しないため、`discount_pricing.py`へ変更し、回帰テストのimport先も検査するようにした。新しい集合でE4B適用ケースはロール列一致・全工程完走、回答条件不合格。Verifierの`request-criterion-1`証拠欠落を拒否した。新しい測定証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-48-09.317Z-210313c6-1906-4c48-b34b-85c29f1b6403.json`。旧集合の結果と混合しない。
- 合成評価の更新後、通常suite 2486件（2481成功、5 skipped、失敗0）とリンク専用5件が成功した。配布済み実行コードは変更していない。
- 12Bの開発用`free-007`を同一seedで2回測定した。生提案・正規化・実行列は2/2一致し、両方完走した。回答は熱伝導の説明を含むが、同じ温度という条件を明示せず回答gateは0/2。独立標本の成績として扱わない。反復測定証拠 `runtime/koboldcpp/measurements/intent-measurements-core-workflow-free-judgment-challenge-2026-12-8cfe39c9-2026-12-15T21-51-36.880Z-797a488e-87e3-4e8d-ad66-b9dacd6d89ba.json`
- Verifierが成功を主張して証拠IDを欠く場合、モデルへ不足IDを返して再試行するよう修正した。合成評価器は中間変数を使う計算・テストと未実行の受動表現を検査できるようにした。E4B、seed 123で修正ケースを再実行し、生提案・正規化・実行列・全工程・回答条件が各1/1成功。両ファイルの内容とハッシュ、Verifier証拠を保存し、テストコマンドは未実行。成功証拠 `runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-58-55.179Z-5d500f6a-131b-470e-b1b2-0e87bbcc60ff.json`。以前の不合格記録は変更していない。
- Verifier変更後の通常suite 447 files / 2488 tests（2483成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・配布GUI smoke各415 checks成功。標準distを上書き更新した。

### 2026-12-16 CI公開状態の再確認

- [GitHub Actionsの最新実行](https://github.com/z0w1non/Ataraxia/actions/runs/49224674832)は旧commit `856cf8a` の失敗。Windows・macOS・Ubuntuの反復テストとWindows旧PowerShell参照に失敗注記がある。ログ閲覧にはサインインが必要で、現行作業ツリーの結果は未確認。公開・pushは実施していない。現行変更が承認されCIで実行された後、6組の結果を再照合する。
- ローカルWSL一覧取得は`WSL/E_ACCESSDENIED`で失敗し、Linux実行環境は確認できなかった。

### 2026-12-15 再試行と配布検証

- LTC-0232: 分岐操作時の回答候補IDを取得し、履歴snapshotのtask・state・全作業ファイルのハッシュを分岐先と照合するGUI検査を追加した。合成分岐ファイルへの書込みが元ファイルを変えないことも確認し、coveredへ更新した。
- 更新後の通常suiteは422 files / 2273 tests（2268成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは各406 checks成功。標準配布先を更新した。crosswalkはcovered 309・partial 68・retired 15。

- LTC-0027: Electronで失敗後の再試行に必要な基準snapshot存在確認が未接続で、実GUIからの再試行が拒否されることを再現した。最新依頼のコンテキストメニューに再試行を追加し、識別子・本文・位置と復元基準を検証する。Windows GUI smokeでCore→Executor→Verifierの合成失敗、既存ファイル保持、部分変更とjournalの除去、task/state復元、同一依頼IDでの再試行成功を確認した。CLIの127.0.0.1 Fake API E2Eも成功。LTC-0027をcoveredへ更新した。
- 通常suite 422 files / 2272 tests（2267成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布版GUI smokeは各406 checks成功。標準配布先を更新した。CLI loopbackは44要求で終了し、listenerと一時領域の清掃を確認した。

- 失敗後の作業状態復元により、再開時に依頼とタスクの不一致が発生する経路を合成loopbackで再現した。失敗・停止・中断した依頼は、検証済み基準と現在のタスク・状態・作業ファイルが一致するときだけ同じ依頼IDで再実行する。変更されたファイルは上書きせず拒否する。基準比較と依頼状態遷移の回帰テストを追加した。
- 通常suiteは420 files / 2240 tests（2235成功、5 skipped、0失敗）、リンク専用5件成功。CLI loopbackは失敗時復元・設定変更後再試行を含め成功し、listener終了と一時領域の清掃を確認した。合成Security Reviewerの証拠を回答に含めるようsmoke fixtureも修正した。
- Windows x64 / Electron 45.6.1でsource GUIと配布GUIのsmokeは各402 checks成功。プロジェクトボタン全体の枠線なし規則を確認し、標準配布先を上書き更新した。実モデル・ネイティブ選択画面・他OS・remote CIの未確認状態は継続する。
- LTC-0235の分岐一覧を再照合した。旧GUIの分岐ナビゲーションは幅優先で、階層表示は親IDから組み立てる。深さ優先への変更は旧ナビゲーション契約と異なるため取り消し、兄弟と孫を含む幅優先順・深さの回帰テストを追加した。旧GUIモデルの残りの条件照合は継続する。
- LTC-0093のPlannerなし経路では、依頼と明示制約を検証基準として渡し、各IDの証拠不足・重複・未知IDを拒否する。プロンプト解決、実ワークフロー入力、Applicationの成功・拒否を検証した。依頼中の複数条件の分解と証拠の意味的正確さは未証明のためpartialを維持する。通常suite 420 files / 2244 tests（2239成功、5 skipped、0失敗）、リンク専用5件、CLI loopbackが成功。Windows source・配布GUI smokeは各402 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。
- Core評価集合を再監査し、dev-015とhold-014の設定タイムアウト変更、dev-019とhold-018の互換性評価後変更などの意味重複を確認した。旧保留41件を開発へ移し、元区分を保持した。現行86/86の機械ヒント一致は開発集合の結果である。今後の保留ケースには意味カテゴリ、作者と異なるレビュー担当、証拠参照を要求し、開発カテゴリや本文との重複を拒否する。カテゴリの意味とレビュー実在性は人による確認が必要であり、独立保留評価は未達とする。

### 2026-12-15 実行記録

- LTC-0093: 途中のReviewerによってExecutorの確定操作が失われる経路と、削除後の再作成を見逃す経路を再現した。同じCore実行の完了履歴から操作を集約してVerifierへ渡し、実パスをリンク・逸脱を拒否して確認する。履歴の持ち越し拒否、複数操作の相殺、再作成、パス検査をテストした。通常suite 420 files / 2236 tests（2231成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・配布版GUI smokeは各402 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。自由記述基準と証拠の意味的正確さは未証明のためpartialを維持する。

- LTC-0029: Coreプロンプトに選択可能な8ロールのID・同梱プロンプト参照・責務を明記した。実際のプロンプト解決経路で全ロールの参照と責務を照合し、Core・Planner・Impact Reviewerの責務分離も検査した。変更前にPlannerの参照欠落を再現。旧ケースの全意味契約の対応は継続するためpartialを維持する。通常suite 419 files / 2231 tests（2226成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・配布版GUI smokeは各402 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0196: Mstyフォルダー選択を所有ウィンドウに結び付け、取消時と通常ディレクトリでない選択先・実パスが異なる選択先では内容を読まないことを確認した。ネイティブ選択画面自体の操作は未確認のためpartialを維持する。通常suite 419 files / 2231 tests（2226成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・配布版GUI smokeは各402 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。
- プロジェクト行の操作ボタンはキーボードフォーカス時も外周線を表示せず、背景色で状態を示す。GUI smoke集計から関連検索取消・プロンプト編集・回答改訂の検証結果が欠落していた配線も修正し、配布版の集計ゲートを通過した。

- LTC-0347: GUI停止ボタンとCLIのCtrl+Cを実行信号へ接続した。モデル通信と承認済みコマンドへ信号を渡し、子ツリーの終了確認後に基準snapshotを復元する。終了未確認時は復元を開始せず失敗として保持する。Windows GUI smokeで合成ファイルの除去、直前task/stateの一致、依頼の停止状態を確認し、coveredへ更新した。通常suite 419 files / 2228 tests（2223成功、5 skipped、0失敗）、リンク専用5件成功。Windows source GUI smoke 399 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0235: KoboldCpp子プロセスが起動後に終了した場合、ApplicationからMain・Preloadを経由して画面へ通知し、未接続表示と起動・停止操作を更新する。旧プロセスの終了通知は新しいプロセスの状態を変更しない。合成終了をWindows source・配布版GUI smokeで確認した。セッションpath・分岐・一覧など旧GUIモデル全条件の照合は継続する。通常suite 418 files / 2218 tests（2213成功、5 skipped、0失敗）、リンク専用5件成功。GUI smokeは各398 checks成功、Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0280: 旧タスクでメディア選択フィールドが省略された場合のWorkspace再帰収集を追加した。除外ディレクトリ、リンク、拡張子、署名、単体・総byte上限、種類別件数を検査する。明示的な空選択は収集せず、再開時の依頼不一致は読込・保存前に拒否する。実ファイルのPNG/WAVと除外経路、ロールへのmetadata・payload配送を検証し、coveredへ更新した。通常suite 418 files / 2216 tests（2211成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・標準配布版GUI smokeは各397 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0218〜0220: GUIとCLIの会話送信を、タスク・セッション情報・会話のジャーナル付き保存へ接続した。実行ロック内で基準保存から応答保存までを行い、途中失敗は補償する。未完了ジャーナルは検証して復旧し、別変更との競合や不正な内容は保持して拒否する。保存順、補償失敗、競合拒否、基準保存失敗時のロック解放、次回送信時の復旧を回帰テストに追加した。Reporter継続では元の依頼目標を保持する。coveredへ更新した。通常suite 418 files / 2210 tests（2205成功、5 skipped）、リンク専用5件成功。Windows source・標準配布版GUI smokeは各397 checks成功。Electron 45.6.1 win32-x64配布先を更新した。

- LTC-0121: ReporterのSecurity Reviewer証拠不足と検証範囲を超える完了主張を別コードで拒否し、実ロール再試行とワークフロー診断の固定分類を検証した。診断イベントにはロール・分類・試行番号のみを渡す。Prompt Inspectionは従来どおり段階・試行番号のみを保持する。coveredへ更新した。通常suite 416 files / 2198 tests（2193成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・標準配布版GUI smokeは各397 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0029: 旧セッション実行前にCore開始段階と不足するシステムロール・表示名・既定値を補う移行を接続した。既存段階と設定の保持、重複実行の不変性、予約段階衝突時の拒否、実行保存と再読込を検証した。全ロールの実プロンプト解決に加え、Security Reviewerの証拠・条件・出力上限を照合した。旧ケースの残りの意味契約照合があるためpartialを維持する。通常suite 414 files / 2193 tests（2188成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・標準配布版GUI smokeは各397 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0335: Project／Sessionメニューからプロンプト部品JSONを直接編集できるようにした。無効なロールと保存競合を拒否し、GUIで両scopeの拒否・保存・読戻しを確認した。coveredへ更新した。関連検索の閉じる直後の再表示で旧closeイベントが新しい状態を破棄する問題も修正し、実GUIで取消を検証した。

- 2026-12-15検証: 通常suite 413 files / 2188 tests（2183成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・標準配布版GUI smokeは成功し、配布版397 checks。Electron 45.6.1 win32-x64標準出力を更新した。診断でSession hoverを遮ったdialogが関連検索であることを確認し、閉じる時点で検索を無効化する修正後に再表示・取消を検証した。

- LTC-0323: プロジェクト単位の回答改訂テンプレート管理・選択・保存を追加した。削除済みIDは生成前に拒否する。通常suite 413 files / 2186 tests（2181成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・標準配布版のGUI smokeで管理・選択・生成を確認し、coveredへ更新した。Electron 45.6.1 win32-x64標準配布先を更新し、配布版397 checks成功。

- プロジェクトボタン全体の枠線規則を単一の状態共通セレクターに整理した。行のホバー色を維持し、ボタン自身の枠線・影・背景を無効にする。専用回帰テストと実GUIの枠線検査を通過した。初期のGUI smoke 2回ではSession hover検査時に別dialogが重なり失敗した。その後のsource・配布版では成功したが、重なったdialogの種類は未特定。再発時は表示中dialogとfocusを採取して調査する。

- 検証結果: LTC-0206・0333更新後の通常suiteは413 files / 2182 tests（2177成功、5 skipped、0失敗）。リンク専用5件成功。Windows source・標準配布版のGUI smokeは397 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- LTC-0333: 実snapshot保存・復元テストで、後から変更されたプロフィールと知識証拠が取得時の値へ戻ることを確認した。分岐Sessionへのプロフィール・知識証拠の保存も検査し、リンク専用suiteで実ファイル経路を確認した。coveredへ更新した。

- LTC-0206: Ataraxiaの会話取込がentry IDを再発行し、分岐情報を失うことを確認した。JSONとJSONLで既存ID・親参照・分岐元を保持し、重複や不整合を拒否するよう変更した。編集後の会話と分岐の往復、無効な分岐情報の拒否を回帰テストに追加し、coveredへ更新した。外部形式は引き続き新しいUUIDを発行する。

- プロジェクトボタン全体の枠線: 共通ボタンの状態色が内側に現れないよう、プロジェクトボタンを全状態で透過に統一した。行とボタンの四辺の描画幅を実GUIで検査するゲートを追加。通常suite 413 files / 2179 tests（2174成功、5 skipped、0失敗）、リンク専用5件成功。Windows source・標準配布版のGUI smokeはいずれも397 checks成功。Electron 45.6.1 win32-x64標準配布先を更新した。

- 2026-12-15 PowerShell基準suite再検証: `pwsh -File .\tests\run_tests.ps1`は392成功・0失敗。変更済みPowerShell設定保存・KoboldCpp sidecar移行・旧ランチャー契約整理を含む現行ツリーで旧基準suiteが成功することを確認した。WPF非表示STA suiteは成功、Node suiteは407 files / 2131 tests（2126成功、5 skipped、0失敗）。crosswalkは392件中covered 272、partial 105、retired 15、unreviewed 0。PowerShell parser/BOM確認とCIの最新remote再実行は別途残る。
- 2026-12-15 LTC-0001 source所有監査: 追跡対象の実装・設定・UI資産候補937件をsuite選択器へ検査し、初回にNode suite未割当として見えたPowerShell・WPF専用経路を担当catalog間で分類した。`scripts/`配下の136 PowerShell source全てを旧suite catalogのsource path/rootへ割り当て、既存catalogから漏れていた25件に責務別suiteを追加した。role icon、WPF dialog契約、LM Studio旧bridge、WPF XAMLの5経路も旧suite ownerを明記し、Node catalogではlegacy sourceとして明示除外した。Nodeに属する非PowerShell候補801件中784件は担当suiteを選択し、残る17件はこの明示legacy除外に一致する。分類を監査する`legacy-source-classification.test.js`を追加し、未割当PowerShellまたはlegacy-only pathで失敗することを修正前に確認した。Node suite選択・分類test 12件、通常suite 407 files / 2131 tests（2126成功、5 skipped、0失敗）、旧PowerShell suite 392件、非表示WPF STA suite成功。LTC-0001は依存網羅性と旧sourceの削除・維持判断が残るためpartialのまま。
- ACL追跡: 配布フォルダーと子の`Ataraxia.exe`・`resources/app.asar`に`S-1-15-2-1`と`S-1-15-2-2`の継承RXがあることを`icacls`で確認した。通常sandboxはbootstrap開始前の0x80000003、診断sandboxはlock取得falseを再現。親の`F:\`から`dist/electron-windows-x64`にはAppContainer ACEがない。ユーザー許可済みの`F:\`へのXのみ付与を昇格実行で試したが、NTFSが`Access is denied`を返し、ACLは変更されなかった。親ACL修正はこの環境では実行できず、再開条件は`F:\` DACLの管理主体による通過ACE追加、または同じ制約のない対話Windows環境での通常ユーザー起動確認とする。
- 優先項目3/LTC-0093: Verifierのローカル構造検査結果へcriterion IDを付け、明示パス・見出し・見出し順・行数上限・箇条書きラベル/個数/節ごとの個数について、現在の成果物から得た証拠を1条件ずつ追加するようにした。Domainの1:1対応テストとApplicationの統合テストを追加し、通常suiteで検証した。crosswalkはcoveredにせずpartialを維持する。自由記述の意味基準をID付き証拠へ対応づける機械gateと、依頼操作(create/modify/delete)の適用結果をVerifierが独立に示す証拠は未実装である。
- 優先項目1/LTC-0001: 旧PowerShell caseの各`test_ref`をNode責務suiteへ結び付け、各参照が一つのsuiteに属すること、全`smoke_ref`と全カタログsource mappingが実際にsuiteを選ぶこと、`src/`全263ファイルの変更時にsuiteを選べることを回帰テストへ追加した。音声文字起こしloopback runnerの未分類を検出し、Platform suiteへ明示マッピングした。代表case LTC-0002のApplication/Platform割当ても固定した。Crosswalk検査7件とsuite selection検査11件が成功。LTC-0001は`src/`以外のsource分類と依存関係網羅性が残るためpartialを維持する。
- 2026-12-15 LTC-0001検証: 通常suite 405 files / 2097 tests（2092成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功、Electron Node suite 405 files / 2097 tests（2092成功、5 skipped、0失敗）。
- 優先項目2/LTC-0326: English locale GUI smokeへProject既定プロフィールdialogとSessionプロフィールsubmenuの選択・保存・読戻し・既定状態復元を追加し、両メニューの英語ラベルを検査する。契約testとcrosswalk参照を更新した。合成UI実操作は未確認であり、LTC-0326はpartialのまま。
- 2026-12-15 LTC-0326検証: 通常suite 405 files / 2098 tests（2093成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功。English locale smoke契約10件、Project/Session profile関連UI契約58件成功。`node --check src/electron/main.js`と埋込English操作scriptのparse検査も成功。Windows GUI smokeは2147483651（0x80000003）、215 ms後に起動直後終了し、実画面操作は未確認。必須GUI受け入れ未達のため標準配布物は更新していない。再開条件は対話可能なWindowsデスクトップで同じGUI smokeが起動し、Project/Session双方のmenu操作と保存読戻しが成功すること。
- プロジェクトボタン枠線: 共通`button.ui-button`の後段状態規則より詳細度を上げ、通常・hover・active・focusのすべてでプロジェクトアコーディオン全体の`border`と`box-shadow`を無効化した。回帰テストを先に失敗させてから実装し、専用テスト6件成功を確認した。
- 2026-12-15追加検証: 通常suite 405 files / 2096 tests（2091成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功。プロジェクトボタン枠線の専用回帰テスト6件成功。Electron GUI smokeはWindowsホストで2147483651（0x80000003）、217 ms後に終了し、実画面受け入れ未達。safeStorage smokeも同コードで終了し、Windows OS credential検証未達。GUI smoke未通過のため配布物は更新していない。次のGUI受け入れ再開条件は、対話可能なWindowsデスクトップ上で同じsuiteを再実行し、通常起動から可視画面・操作・cleanupまで成功すること。
- 2026-12-15検証ゲート: 通常suite 404 files / 2095 tests（2090成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功、Electron GUI smoke 395 checks成功・失敗0・表示操作27/27。依存変更後に標準出力先へElectron 45.6.1配布物を再作成した。パッケージ取得はGitHub DNS失敗のため、同版ローカルruntime ZIPを一時GUID付きcacheで使い、cacheは所有確認後に削除した。配布版起動はF:親階層ACLの制約により受け入れ未確認。
- 2026-12-15追加実装/LTC-0194・LTC-0203: Electron会話の最新完了依頼再生成にtransactional rollbackを実装し、保存済み添付・参照hashを引き継ぐ。失敗・不完全結果時はworkspace snapshotと会話・旧候補を復元する。会話時刻をlocaleと端末timezoneで表示し、`<time datetime>`とUTC保存値を維持する回帰テストを追加した。移行台帳のテスト参照と差分suite割当も更新。通常suiteは2026-12-15 03:17 JSTに406 files / 2119 tests（2114成功、5 skipped、0失敗）、リンク専用suiteは4 files / 5 testsで通過。Session切替契約の既存検査を、再生成時に現在の入力下書きを保持する条件へ更新した。GUI smokeは同日03:17 JSTにElectronがWindow生成前の2147483651（0x80000003）で216 ms後に終了し、実画面の再生成round-tripと時刻表示は未確認。したがってLTC-0194とLTC-0203はpartialを維持する。必須GUI gate未通過のため配布物は更新していない。再開条件は対話可能なWindowsデスクトップで同じGUI smokeを完走し、再生成の回答履歴・失敗時復元と時刻表示を実画面で確認すること。
- 2026-12-15 LTC-0203表示範囲補完: 仕様にあるロール結果個別の保存時刻がRendererで欠落していたため、展開したロール結果の`timestamp`も端末timezoneに変換し、元ISO値を`<time datetime>`に保持するよう修正した。追加テストは実装前に失敗し、修正後に会話Renderer 17件が成功。全Node通常suiteは406 files / 2120 tests（2115成功、5 skipped、0失敗）。GUI smokeはElectronがWindow生成前に2147483651（0x80000003）で220 ms後に終了し、時刻の画面表示と再生成操作は未確認。配布物は未更新であり、LTC-0203はpartialを維持する。
- 2026-12-15 旧PowerShell/WPF suite監査: `pwsh -File .\tests\run_tests.ps1`は370成功・22失敗で終了した。失敗には廃止済み`configs/koboldcpp-settings.json`、旧GUI資産・起動マニフェスト、`Start-AtaraxiaGui.ps1`のUTF-8 BOM、旧設定階層・role contract・README言語構成に対する期待が含まれる。これはNode通常suiteの合格で代替せず、優先項目5で各失敗を現行仕様と照合し、維持するWPF機能の修正と移行済み経路のretire分類を分けて解消する。現時点では旧suiteを受け入れ済みとしない。

- 2026-12-15 LTC-0093更新: commitが返した実変更パスと検証済みplanのbefore/after存在状態からファイル操作を導出し、Workflow履歴を通じてVerifierへ渡す。Verifierは依頼されたcreate/modify/deleteと一致する場合だけoperation evidenceを記録し、不一致・欠落ではverifiedをfalseにする。削除済みパスは現存成果物の検査対象から除外する。Application、Domain、Workflowの回帰テストを追加。意味基準とVerifier evidenceの1:1対応は未実装なのでpartialを維持する。
- 2026-12-15 LTC-0093検証: 通常suite 405 files / 2099 tests（2094成功、5 skipped、0失敗）、リンク専用suite 4 files / 5 tests成功。プロジェクトアコーディオンの枠線なし契約テストも6件成功。Electron GUI起動の受け入れは本変更では再実行しておらず、前記環境制約による未確認状態を維持する。
- 2026-12-15 LTC-0001継続: `configs/agent-harness.json`、`config.defaults.json`、`gui-themes.json`、`model-parameter-presets.json`、`workflow-settings.json`、UI icon群、アプリブランドiconの変更が関連するDomain/Application/Platform/GUI suiteを選ぶようcatalogと回帰テストを追加した。catalog testは追加前に未分類を再現し、修正後11件成功。localeとdefault prompt群の既存mappingも再利用する。LTC-0001はPowerShell資産・非実行データの分類と実依存関係網羅が残るためpartial。
- 2026-12-15 LTC-0178完了・検証: 幅の25/100境界を許可し、20/105を拒否するApplication回帰テストを追加。拒否時の保存未実行とフォント設定保持も確認した。実GUIの幅rangeが25～100、step 5であること、幅・文字サイズ設定が会話一覧に適用される既存テストと合わせてcrosswalkをcoveredへ更新した。通常suiteは405 files / 2101 tests（2096成功、5 skipped、0失敗）、リンク専用suiteは4 files / 5 tests成功。crosswalkは392件中covered 268、partial 109、retired 15、unreviewed 0。
- 2026-12-15 LTC-0180/0182: Display settings Applicationが単一項目更新で既存の文字サイズ・幅・他boolean値を保持せず既定値へ戻す不具合を、回帰テストで再現した。部分更新を現在値にmergeしてから検証・保存するよう修正し、boolean以外と明示nullを拒否し、無効値では保存・状態更新しないことを確認。これら2件をcoveredへ更新し、優先項目2の部分対応一覧から除いた。crosswalkは392件中covered 270、partial 107、retired 15、unreviewed 0。
- 2026-12-15 LTC-0180/0182検証: 通常suite 405 files / 2102 tests（2097成功、5 skipped、0失敗）、リンク専用suite 4 files / 5 tests成功。crosswalk集計と部分対応割当テストも通過した。
- 2026-12-15再確認: `npm run smoke:electron`は2147483651（0x80000003）、230 msでchild stdoutなしのまま終了した。GUI acceptanceは未達。LTC-0001 catalog追加後の`npm run test:all`は405 files / 2099 tests（2094成功、5 skipped、0失敗）、リンク専用suiteは4 files / 5 tests成功。
- 2026-12-15 LTC-0179/0181/0183継続: English locale GUI smokeに表示設定4項目のラベル確認、GUI操作、保存状態API読戻し、合成設定を元値へ復元する操作を加えた。会話rendererのDOMテストでは自動追従OFF、reduce motionのinstant、通常のsmooth、空会話のno-opを検査する。台帳参照と残るGUI実画面未確認を更新した。通常suiteは405 files / 2104 tests（2099成功、5 skipped、0失敗）、リンクsuiteは4 files / 5 tests成功。`node --check src/electron/main.js`成功。`npm run smoke:electron`は2147483651（0x80000003）で222 ms後に終了しchild stdoutなし。よってLTC-0179/0181/0183はpartialのまま、配布物も未更新。再開条件は対話可能なWindowsデスクトップ上でEnglish GUI smokeを起動し、表示設定操作・保存読戻し・描画状態を実画面で確認すること。
- 2026-12-15 LTC-0177/0186継続: English locale GUI smokeで文字サイズの英語label・GUI操作・API読戻し・復元を確認する契約をLTC-0177へ追加。LTC-0186では9個の数値欄を実HTML number inputとしてstepDown/stepUpし、最小・最大境界、1step移動、元値復元を記録して全欄成功をsmoke gateへ加えた。台帳にtest参照と未実行理由を追記し、partialを維持する。通常suiteは405 files / 2105 tests（2100成功、5 skipped、0失敗）、リンクsuiteは4 files / 5 tests成功。Electron GUI smokeは2147483651（0x80000003）、227 msでchild stdoutなしのまま起動直後に終了した。実コントロール操作未確認につき配布物は更新していない。再開条件は対話可能なWindowsデスクトップでsmokeを完走し、locale表示・保存・step境界を確認すること。
- 2026-12-15 LTC-0140継続: セッション検索欄のtooltip文字列がja locale正本と異なり、English localeでも日本語表示になる不整合を実HTML翻訳テストで再現した。HTMLを`locales/ja.json`の`gui_search_syntax`全文へ合わせ、英語GUI smokeで共有Tooltip本文に英語文があり日本語が残らないことをgateへ追加した。HTML中の山括弧はentity化し、検索構文を維持した。関連するTooltip・localization契約テストとcrosswalk参照を更新。通常suiteは405 files / 2105 tests（2100成功、5 skipped、0失敗）、リンクsuiteは4 files / 5 tests成功。`npm run smoke:electron`は2147483651（0x80000003）、220 msでchild stdoutなしのまま終了し実画面Tooltipは未確認。LTC-0140はpartialを維持し、対話可能なWindowsデスクトップでja/en Tooltip切替を確認するまで配布物を更新しない。
- 2026-12-14 17:38 UTC プロジェクト既定プロフィール表示: プロジェクト行から外したプロフィールdialogを、DOM追加前から`hidden`にし、プロジェクト操作メニュー経由で開くときだけ解除、closeイベントで再設定する。回帰テストを先に失敗させ、実装後に`project-context-menu-dialog` 12件成功。`npm run test:all`は405 files / 2105 tests（2100成功、5 skipped、0失敗）。`npm run smoke:electron`は2147483651（0x80000003）、216 msで子stdoutなしのまま終了し、GUI表示は未確認。GUI受け入れ未達のため配布ビルドは作成していない。再開条件は対話可能なWindowsデスクトップで同じ操作経路を実行し、初期非表示・メニューからの表示・閉じた後の非表示を確認すること。
- 2026-12-14 17:52 UTC 優先項目3/LTC-0193: 旧WPF版にあったユーザー依頼編集をElectronへ復元した。右クリック／キーボードコンテキストメニューからモーダルを開き、表示時本文との一致、`user_query`種別、非空・制御文字検証、Session実行lockを確認して保存する。Domain・Store・Application・信頼済みIPC・Preload bridgeを追加し、会話項目だけを書き換えて回答候補・Reporter回答・後続履歴を保持する。通常suite 405 files / 2109 tests（2104成功、5 skipped、0失敗）。編集・保存・元本文復元・Reporter履歴不変を操作する実GUI smokeも追加したが、`npm run smoke:electron`は2147483651（0x80000003）、227 msで子stdoutなしのまま終了し、実画面のround-tripは未確認。`legacy-test-crosswalk.json`へ操作・永続化・IPC・GUI smoke契約を割り当てたが、対話可能Windows GUIでの受け入れが残るためLTC-0193はpartialを維持する。GUI smoke未通過につき配布ビルドは作成していない。再開条件は対話可能なWindowsデスクトップで通常GUI smokeを完走し、変更後本文と復元後本文、回答履歴が一致すること。

- 優先項目1: 最新の通常suiteは410 files / 2161 tests（2156成功、5 skipped、0失敗）。crosswalkは392件中covered 277、partial 100、retired 15、unreviewed 0。PowerShell/WPF所有分類、相対JavaScript依存、HTML/CSS参照、JSON `*_path`分類を回帰testで確認した。JSONの他形式、旧基盤・実行時依存の監査は残る。
- 優先項目2: ソースGUI smoke 395 checks成功と過去の標準配布起動成功は履歴証跡。今回のソースsmokeは2147483651（0x80000003）、222 ms、子stdoutなしで失敗し、現行標準配布物の表示・操作は未確認。対話可能なWindowsデスクトップで通常ユーザー起動と主要画面経路を再確認する。
- 検証ゲート: `npm run test:all` 410 files / 2161 tests（2156成功、5 skipped、0失敗）とElectron 45.6.1 win32-x64標準配布更新は成功。今回のGUI smokeは失敗のため優先項目2を実施中に保つ。
- 追加調査: `node tests-node/run-electron-runtime-smoke.js --diagnostic-no-sandbox --diagnostic-disable-gpu`はElectron 45.6.1 / Node 24.23.0 / Windows x64で成功し、primary・secondary・別configの3プロセス、可視window、二重起動時の既存window活性化、終了、GUID一時領域cleanupを確認した。したがってsingle-instance実装の共通経路はruntime上で動く一方、配布版だけの失敗原因は未特定。GitHub Actions履歴は`gh` CLIが環境に存在せず、Web参照でも対象workflowのrun履歴を取得できなかったため、remote CI受け入れは未確認。
- 2026-12-15追加検証: single-instance診断ログを追加し、lock取得結果、lock先が通常directoryか、`app.getPath('userData')`とlock先が一致するかを記録する。回帰テスト15件成功。通常suite 404 files / 2094 tests（2089成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功、GUI smoke 395 checks / 0失敗 / 表示中操作27/27。Electron 45.6.1配布物は同版ローカルruntime ZIPを用いて標準出力先へ更新成功。配布版診断で`acquired:false`、`lock_path_is_directory:true`、`lock_path_matches_user_data:true`を記録し、Chromiumはlock file作成で`ERROR_PATH_NOT_FOUND`を出した。通常sandboxではその後も0x80000003で終了する。配布後のAppContainer ACLは標準出力フォルダーだけに再設定し、親階層は変更していない。次は対話ユーザー環境でlock取得を確認するか、native ProcessSingletonの実際のディレクトリ／Win32 API失敗原因を取得する。 |

| 領域 | 再監査が必要な候補 | 参照資料 |
|---|---|---|
| Electron移行 | 旧PowerShellテスト392件の対応表、通常権限Windows起動、OS別CI・GUI、実KoboldCpp確認、旧基盤の削除条件 | [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md)、[`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) |
| GUIの操作と表示 | 動的生成要素の操作契約、未確認の異常経路、実画面のテーマ・レイアウト・支援技術確認 | [`ELECTRON_GUI_IMPROVEMENT_PLAN.md`](ELECTRON_GUI_IMPROVEMENT_PLAN.md)、[`GUI_HEADLESS_VALIDATION_PLAN.md`](GUI_HEADLESS_VALIDATION_PLAN.md) |
| Coreの実モデル評価 | 独立ケースでの全工程・Reporter評価、モデル／環境制約下の未完了経路 | [`CORE_RELIABILITY_PLAN.md`](CORE_RELIABILITY_PLAN.md)、[`CORE_COMPLEX_QUERY_PLAN.md`](CORE_COMPLEX_QUERY_PLAN.md) |
| Markdown移行 | 旧PowerShell assertionとの全件照合、他OSの実GUI、remote CI反復 | [`NODEJS_MARKDOWN_MIGRATION_PLAN.md`](NODEJS_MARKDOWN_MIGRATION_PLAN.md) |

## 2026-12-19までの追加実施記録

### LTC-0093 英語の明示評価対象の検証

- 英語の明示評価列挙が成果物検査へ渡らない問題を修正した。曖昧な選択・引用は分解せず、個別記述、依存先の確認、対象を含む失敗時処理を検査する。日本語の既存契約も回帰確認した。
- 通常suite 3,091成功・5スキップ、台帳の通常978参照とリンク専用13参照が成功した。リンク専用テスト5件、GUI suite・非表示検証、Windows x64配布ビルド・配布版GUIスモーク417検査も成功した。
- 自由記述の意味的正確さと任意の条件分解は未証明のため、LTC-0093は部分対応を維持する。
### LTC-0235・0251 KoboldCpp準備診断の移行

- バージョン・モデルAPIの直近の試行について、経過時間、HTTP状態、固定分類を成功・失敗ログへ渡す。本文、モデル名、ホスト、例外本文は記録しない。子プロセスが準備中に終了した場合も直前の診断を保持する。
- 単体テストと127.0.0.1の合成子プロセス統合テストで成功・期限切れ・停止・診断の秘匿を確認した。通常suite 3,096成功・5スキップ、リンク専用5成功。台帳参照は通常980件、リンク専用13件成功。非表示GUI、Windows x64配布ビルド・配布版417検査も成功した。
- 実KoboldCppバイナリ・実モデルでの未知の失敗原因は未確認であり、旧GUI全操作の同等性も未証明のため、両項目は部分対応を維持する。

### REQ-018 端末非表示と会話索引の整合性

- OS共通の起動境界と標準入出力の分離を維持する。WindowsはGUIサブシステムの起動用実行ファイルを利用し、POSIXは独立セッションで制御端末を持たないことをCIで検査する。実画面の可視性は各OSの対話環境で別途確認する。
- 会話索引のベクトル次元混在を検索前に拒否して再計算する。保存済み索引が一致しても読み取り後の変更を再確認する。両方の回帰テストを修正前に失敗、修正後に成功させた。
- Windows x64で通常suite 3,101成功・5スキップ、リンク専用5成功、非表示GUI検証、配布ビルドと配布版GUIスモークが成功した。macOS/Linux実画面の端末非表示はこの環境では未確認である。
### 会話索引のモデル次元変更への復旧

- 同じプロファイルで次元が変わった場合、差分計算時に全件を再埋め込みする。検索で次元不一致を検出した場合も旧索引を返さず、重複を抑えて再構築する。両経路の失敗を修正前に再現し、修正後に成功した。
- Windows x64の通常suiteは3,104成功・5スキップ、リンク専用5成功。非表示GUI、標準配布ビルド、配布版GUIスモークが成功した。モデルが同一次元で実体を変更する場合の識別は未検証である。
### UI監査の適用範囲と描画証拠の再検証

- 全画面または全規則を対象外として完了する記録を拒否する。規則全体の対象外と画面別状態の矛盾も拒否する。
- `npm run audit:ui -- --render-evidence <証拠ファイル>` で現行ソース指紋と描画測定を再検証する。旧指紋の証拠は拒否し、代表測定の成功を全画面の適合に昇格させない。証拠検査スクリプトの変更もCI監査対象に加えた。
- 現行Windowsソース版の保持証拠を再検証し、代表測定成功と全画面未確認を確認した。通常suite 3,106成功・5スキップ、リンク専用5成功。全状態と実OSフォーカスの監査は継続する。
### LTC-0352 順番待ち操作の実証強化

- セッション切替だけで編集・削除を確認済みにしていた判定を修正した。実GUIで編集保存、取消時の内容保持、フォーカス復帰、削除を個別に確認する。
- Windows x64の全配置監査付きソース版スモークと保存証拠の再計算で、68操作・1表示・7振る舞いを確認した。8件は置換・テンプレート要素として残る。証拠 `runtime/legacy-control-audit/cac18129-23cb-4a6c-99ec-06d0f532342c.json` は現行ソース指紋と照合した。
- 通常suite 3,107成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準ビルド・配布版スモークが成功した。描画監査の全画面適合と旧操作との意味的同等性は未証明のため部分対応を維持する。
### RAG保留候補の独立レビュー準備

- 開発17件と保留候補12件の照合用資料を出力する。候補の正解を伏せ、確認者が各ケースの正解・無回答、開発全件との意味的重複、判断理由を申告できるようにした。
- 申告の両集合ハッシュ、全件網羅、正解一致、重複なし、候補作成者と確認者の申告名の相違を検査する。本人性と実際の独立性は未認証である。独立した確認者によるレビューと実埋め込みモデルの測定は未実施。
- 通常suite 3,108成功・5スキップ、リンク専用5成功。実候補の資料生成は未承認状態で成功した。
### Core移行ケースの評価不足診断と再測定

- Executorの評価具体性不足について、評価項目のスキーマ順の位置だけを診断・測定JSONへ記録する。対象本文は診断へ渡さない。既存データ・依存関係・運用影響の補完には確認方法を個別提示する。
- 12B、seed 123、temperature 0.2、2048 tokens、retry 3、127.0.0.1:5001の移行1ケースを再測定した。CPU 4スレッドはCore応答が通信期限を超えた。標準GPUでは不足位置1・2・4を確認したが、補完後の最終JSONが不正で完走しなかった。GPU測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-18T23-21-10.228Z-eb5351e3-45e7-46f7-a734-440f0541288b.json`。両回で所有プロセス停止と合成領域清掃を確認した。
- 通常suite 3,109成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64標準ビルド・配布版スモークが成功した。実モデルの成果物品質は未達を維持する。

### 2026-12-19 Core評価補完の再検証

- 12B移行ケースで評価補完のJSONフェンス不正を確認した。補完を番号付き行形式へ変更し、許可見出し番号を既存スキーマの見出しへ変換する。要求外の行は採用せず、重複・欠落とスキーマ違反を拒否する。
- 最新の完了した測定では補完の要求4行に対して番号行が7行あり、全工程は未完走だった。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-23-27.544Z-12932654-8215-4407-a36c-5af7d4c1ba1a.json`。所有プロセス停止と合成領域削除を確認した。行抽出変更後の実モデル受け入れは未確認とする。
- Windows x64の通常suite 3,111成功・5スキップ、リンク専用5成功、非表示GUI、標準配布ビルド・配布版スモークが成功した。次は同一条件の移行ケースで成果物・Verifier・Reporterを確認し、その後に独立評価を継続する。
- 行抽出変更後の12B再測定でも要求4行に対して番号行7行となり拒否された。再測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-36-27.870Z-6fca410d-786a-4622-8e65-7ae137fa7ed5.json`。所有プロセス停止・合成領域削除を確認した。番号の重複と順序の診断を追加し、項目ごとの補完へ分割する作業が残る。
- 番号で行を対応付け、順序の入れ替わりを許容し、重複数を診断に記録する。通常suite 3,111成功・5スキップ、リンク専用5成功、Windows x64標準ビルド成功。変更後の実モデル完走は未確認とする。
- 番号対応後も12B移行ケースは行数検証で失敗した。測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-40-02.139Z-0fd9b3b7-f57a-4b68-8a0c-3adb366f5819.json`と項目別補完の初回測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-42-46.567Z-dde5ebbe-0c55-434e-aa49-31d6d555b6bc.json`で所有プロセス停止・合成領域削除を確認した。
- 複数評価を個別の要求へ分割し、各応答を個別スキーマで検証してから統合する。単体テストで要求分離と統合を確認した。通常suite 3,112成功・5スキップ、リンク専用5成功、Windows x64標準ビルド成功。項目別指示の修正後の実モデル完走と配布版スモークは未確認。
- 項目別指示修正後の12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-45-51.148Z-ee87fbb1-4865-4240-ad8b-a066ddd21928.json`は未完走。要求外の失敗時対応欄をモデルが出力した場合、その欄を採用せず必要な欄だけ検証するよう修正した。通常suite 3,112成功・5スキップ、リンク専用5成功、Windows x64標準ビルド成功。修正後の実モデル測定と配布版スモークが残る。
- 配布版スモークは初回セッションホバー検査で失敗し、証拠保持付き再実行は417検査成功。ホバー失敗の再現条件は未確定。要求外欄の除外後の12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-54-23.062Z-2bb68fe3-46fa-404d-8bc4-5d118cf64927.json`は列挙値検証で未完走。見出し列挙値の拒否を識別する診断を追加し、通常suite 3,112成功・5スキップ、リンク専用5成功、標準ビルド成功。最新変更の実モデル完走は未確認。
- 診断付き12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T00-57-44.939Z-744fd808-4ba1-4ea3-a816-4fad444e8fae.json`で見出し拒否を確認した。無効な見出し提案には検証済み元見出しを維持し、修正後のスキーマ・評価条件を再検証する。回帰テスト、通常suite 3,112成功・5スキップ、リンク専用5成功、Windows x64標準ビルド成功。実モデル完走は未確認。
- 元見出し維持後の12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T01-01-10.358Z-851deb43-54c5-48dc-958d-fb0d0eb378f7.json`は文字列の最小長検証で未完走。項目別指示に必要な文字数と失敗時対応の条件を追加し、最小長拒否の診断を区別した。通常suite 3,112成功・5スキップ、リンク専用5成功、Windows x64標準ビルド・配布版スモーク417検査成功。実モデル再測定は未実施。
- 再測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T01-08-07.820Z-a86d03ab-7254-4d15-b067-534a8bfe5422.json`は最小長検証で未完走。短い補完欄は元の検証済み値を保持し、全体の評価条件を再検証する回帰テストを追加した。通常suite 3,112成功・5スキップ、リンク専用5成功、標準ビルド成功。最新実モデル完走は未確認。

- 12B再測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T01-12-39.259Z-1d7d2b82-192a-4c12-872b-99b5470837b8.json`は行形式で未完走。末尾の空の失敗時対応欄を省略した行を受理し、必要欄は引き続き検証する。通常suite 3,113成功・5スキップ、リンク専用5成功、Windows x64ビルド成功。最新実モデル完走は未確認。
- 区切り省略対応後の12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T01-15-49.315Z-57296468-fbc2-48c7-854c-ff59f1f83be6.json`は依然として必須行フィールド検査で未完走。期待数・実数を本文なしで診断へ渡すよう修正した。次は実測の構造を確認し、必要なら欄ごとの要求へ移行する。通常suite 3,113成功・5スキップ、リンク専用5成功、標準ビルド成功。

### LTC-0001 DomainとApplicationの外部依存監査

- 実行環境参照に加えて、DomainとApplicationのファイルシステム・子プロセス直接importを全対象ファイルで検査する。現行ソースの検査は成功した。動的依存や旧基盤全体の同等性は未証明のため部分対応を維持する。

### RAG埋め込み評価のモデル識別

- 評価CLIは `ATARAXIA_EMBEDDING_MODEL_FILE` が指定された場合、通信前にファイルのSHA-256を照合する。不一致は評価を開始しない。未指定時は申告識別を維持し、結果の `file_hash_verified` で区別する。
- ファイルの一致は接続先サーバーがそのモデルを使用している証拠にはならない。実埋め込み評価には、対象モデルを起動したループバック接続先の確認と独立した保留集合レビューが引き続き必要。識別照合の単体テストは成功した。

### 2026-12-19 評価補完の項目別検証

- 項目別JSON補完、復旧節の短文補完、検証済み項目の再利用を追加した。形式不正と具体性不足は該当項目だけを再試行する。通信失敗はモデル応答の検証失敗と区別する。
- 12B移行ケースの測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T01-51-00.755Z-47a1984c-6667-448b-a7b1-a1252f423f7e.json`は生提案・正規化・実行列が一致し全ロール完走したが、成果物のデータ・依存・運用の具体的記述と回答条件は不合格。生成結果の事実性も未証明。所有プロセス停止と合成領域清掃を確認した。
- 具体物と確認操作を同じ文に含める検査と項目別指示を追加した。通常suite 3,116成功・5スキップ、リンク専用5成功、Windows x64標準ビルド成功。配布版GUIスモーク417検査は直前のコードで成功した。12B再測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T01-56-43.970Z-66decd9e-9c9b-4ed3-9a16-86cb2092fe38.json`は項目具体性で未完走だった。
- 形式・具体性の不正時に検証済み項目を保持し、有限の補完再試行枠を使う。拒否項目の指摘を次の要求へ渡す。失敗時に他項目を再生成しないことを単体テストで確認した。
- 項目別再試行後の12B測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T02-00-01.572Z-cbc6c7f6-5779-4ded-aa77-cff820dc50f1.json`は再試行を実行したが具体性不足で未完走。所有プロセス停止・合成領域清掃を確認した。未確認という語だけで確認操作と判定しないよう検査を修正した。次は項目別の具体性拒否理由を調べ、全工程と成果物・回答を再測定する。
- 最終通常suiteはWindows Node 22とElectron同梱Node 24で各3,116成功・5スキップ。リンク専用5成功、Windows x64標準ビルド成功。配布版GUIスモーク417検査は直前のコードで成功した。macOS/Linuxと現行差分のremote CIは未確認。

### 2026-12-19 資料棚卸しと12B評価

- DOC-001のGit追跡・未追跡資料53件を分類した。更新時刻、ハッシュ、参照元、同一内容の候補を記録し、見出しと責務を照合した。動的参照と意味的重複は機械判定の対象外とする。
- 有効要求と仕様節の対応、見出し参照を検査した。JSON契約カタログから会話・セッションの操作説明を仕様書へ移し、旧WPF設定画面の記述を現行仕様から除いた。
- 12B移行ケースの測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T02-10-11.667Z-28adc8e8-5a00-4f54-9b9c-3a4f54403ff9.json` は生提案・正規化・実行列が一致し全ロール完走した。成果物の既存データ・依存関係の具体性と最終回答の受け入れは不合格。所有プロセス停止と合成領域清掃を確認した。実モデル保留評価は未実施。

### 2026-12-19 会話アイコンの背景と配布確認

- 会話パネルのアイコンボタンは通常時に背景を透過し、ホバー・押下と無効状態の識別を共有スタイルに委ねる。設計原則とGUI指針に記載し、CSSと資料契約の回帰テストを追加した。
- Windows x64でNode通常3,123成功・5スキップ、リンク専用5成功、Electron同梱Node 3,123成功・5スキップ、PowerShell 393成功。非表示GUI検査は成功し、標準配布版GUIスモークは417検査成功。Electron 45.6.1のWindows x64標準配布先を更新した。配布版スモークは権限昇格した実行であり、独立した通常権限起動は未確認。

### 2026-12-19 会話アイコンの実描画監査

- 会話アイコンの通常背景をCSS宣言とChromiumの計算済みスタイルで検査し、欠落・不透明背景・背景画像を拒否する回帰テストを追加した。Windows x64の非表示GUIとソース版417検査が成功した。
- 全テーマ・拡大率のソース版監査を実行し、現行指紋に一致する代表配置の証拠 runtime/ui-audit/ui-render-94741e2b-9068-40f5-bce9-00b7d3c6fe8d.json を保存した。監査の全画面適合は未確認。
- 配布版の英語検査が一度失敗し、原因メッセージが段階ログに埋もれることを確認した。失敗原因を優先表示する診断と回帰テストを追加し、再試行結果は本履歴の続きに記録する。

### 2026-12-19 配布GUI再検証とプリセット待機修正

- 配布版の英語検査失敗と、その後の設定検索・生成設定・プリセットフォーカス検査の失敗を記録した。段階ログに埋もれていた失敗項目と設定診断を優先表示するよう補強した。初回の英語検査失敗の直接原因は未特定。
- プリセット検査が複数の非同期保存操作に同じ期限を使っていたため、各操作で独立した完了待機を行うよう修正した。回帰テストは修正前に失敗し、修正後に成功した。
- Windows x64でNode通常3,127成功・5スキップ、リンク専用5成功、非表示GUI成功、ソース版・標準配布版の各417検査成功。標準配布ビルドを更新した。全テーマ・拡大率の現行証拠は runtime/ui-audit/ui-render-c18b63ff-5a5b-47d0-bf8f-fa892a0925ef.json。先行検査は runtime/ui-audit/ui-render-94741e2b-9068-40f5-bce9-00b7d3c6fe8d.json。
- 配布版は権限昇格した環境での成功であり、通常権限の独立起動は未確認。画面別の全状態監査も継続する。

### 2026-12-19 生成パラメータの不正入力

- 空欄が数値ゼロとしてプリセットに渡る問題を修正した。範囲と刻み幅もDomainの規則で検証し、不正入力中は内部値を保持してプリセット更新を無効にする。
- Windows x64の通常suite 3,127成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査と標準配布ビルドが成功した。配布版は一度失敗し、診断付きの再試行が成功した。失敗原因の確定には至っていない。
- 現行指紋の代表配置証拠は runtime/ui-audit/ui-render-5a9f4665-95d5-4b6d-a6d2-5de86dab50b4.json。全画面の監査と通常権限での独立起動は未確認。

- 台帳の改題参照1件を修正した。通常partitionの981参照とリンク専用partitionの13参照が成功し、失敗・未観測は0件。通常側の13件はリンク専用のためskip。UI監査は現行指紋と一致し、画面別未確認のため終了コード2を維持した。

**2026-12-19 背景ストアの移植性境界:** OSとパスAdapterを注入し、3種類のパス規則で識別子・合成画像の取り込み・読戻しを確認した。Windows通常suite 3,133成功・5スキップ、リンク専用5成功。GUI通常suiteは成功。非表示Electronは通常権限で起動時0x80000003、必要権限での再実行は全項目成功。Windows x64 / Electron 45.6.1標準配布ビルドが成功。Linux・macOSの実環境確認とUI監査証拠の指紋更新は未確認。

**2026-12-19 表示・配布再確認:** Windows x64のソース版表示スモークは417件成功。全配置監査の初回は設定タブのポインター状態を取得できず失敗し、再試行は成功した。代表描画証拠 runtime/ui-audit/ui-render-52976040-c113-4408-a87c-762e01852f88.json を再検査した。監査指紋は現行と一致するが、25組の全状態は未確認。標準配布版表示スモークは成功した。

**2026-12-19 KoboldCpp終了出力:** 終了後の出力収集と500ms上限を追加し、遅延イベントとApplication診断を単体テストした。Windowsの合成実プロセスでは既知の出力分類、ループバック応答、停止と子孫終了を確認した。初回の継承パイプ用合成子孫はWindowsジョブ終了時に停止されたため、実起動スモークは直接プロセスの出力を検査し、遅延順序は単体テストで固定した。通常3,138成功・5スキップ、リンク5成功。台帳参照は通常984成功・リンク13成功、失敗・未観測0。GUI通常suite、必要権限での非表示スモーク、Windows x64標準配布ビルドが成功した。実KoboldCppでの未知原因再現は未確認。

**2026-12-19 資料索引の検索停止:** セッション削除中の検索による索引書戻しを再現し、検索を停止対象に追加した。保存開始後の停止は保存完了を待ち、結果を返さない。対象10検査、通常3,142成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64 / Electron 45.6.1標準配布ビルドが成功した。実埋め込み評価と独立評価は未確認。

**2026-12-19 言語横断操作監査:** 操作イベント、状態のみ、検査のみ、未検証、欠落を区別する集計を追加した。Windows x64表示スモーク417検査成功。重複のない対話要素で両言語の操作イベント185件、操作証拠不足200件。状態確認だけでは操作同等性を認定しない。通常3,143成功・5スキップ。全操作の意味的同等性は未確認。

**2026-12-19 回答継続の非表示移行:** 表示版と非表示版を同じ操作・描画・保存検査へ接続した。Windows x64の通常3,145成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査、標準配布ビルドが成功。全配置監査の代表証拠は runtime/ui-audit/ui-render-518deada-6024-40a7-9ae8-f732f70cac47.json。監査は現行指紋と一致し、全25組の画面適合は未確認。

**2026-12-19 追加質問候補の非表示移行:** 候補選択と下書き挿入の表示・非表示検査を共通化し、会話保存と送信が発生しないことも検査した。Windows x64の通常3,146成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査と標準配布ビルドが成功した。現行の全配置監査の代表証拠は runtime/ui-audit/ui-render-37e89a9f-c95b-4029-a388-169adbc2cc2c.json。

**2026-12-19 プロンプト検査の非表示移行:** 表示版・非表示版で一回限りの検査有効化、読み取り専用本文とCompletion記録、閉じた後の破棄を共通検査した。Windows x64の通常3,147成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査、標準配布ビルドが成功した。全配置監査の代表証拠は runtime/ui-audit/ui-render-7f5b8efc-68b3-4585-a385-f685fbbbe184.json。

**2026-12-19 移行成果物の具体性検査:** 直接ファイル変更にも項目別の確認と未提供資料の断定防止を適用した。複数項目補完の短い行形式、単一項目番号の処理と、本文を保存しない補完形式診断を追加した。Windows x64の通常3,150成功・5スキップ、リンク専用5成功、非表示GUI、配布版417検査、標準配布ビルドが成功した。配布版スモークは最終の補完番号処理変更前の実行。最新の12B移行ケースは補完応答形式の不正で中断し、成果物の受け入れは未達。プロセス停止と合成作業域削除は成功した。証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T06-25-41.345Z-8a1f4a98-0313-4af5-b103-933685b2bda0.json`。失敗応答の形式診断は本文を含まないため、原因の詳細は未確定。

**2026-12-19 メニュー配置と補完再試行:** 表示・非表示GUIでメニュー配置を共通検査し、非表示時にセッションメニューの位置確定がフレーム待ちになる問題を修正した。Windows x64の通常3,154成功・5スキップ、リンク専用5成功、GUI非表示検査、標準配布ビルドが成功した。表示版・配布版は各417検査成功。全配置の代表証拠は `runtime/ui-audit/ui-render-4907a773-c15c-41fd-bb59-ecc2dd62e150.json`。全25組の適合とOS固有操作の全域は未確認。

12B移行ケースでは箇条書き応答を形式診断で識別し、対象項目の固定スキーマによる再試行を追加した。最新測定も2048トークンで切断され、全工程・成果物の受け入れは未達。証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T07-21-04.366Z-cc4ff073-6a4b-479a-b9b5-e8d5091798d1.json`。所有プロセス停止と合成作業域削除は成功した。独立した保留評価は未実施。

**2026-12-19 文章単位補完と12B移行ケース:** 構造化応答が切断された場合に評価・結論・失敗時処理を個別取得し、具体性検査を維持する。拒否欄と理由だけを記録し、運用影響の具体例を指針へ追加した。12Bの開発ケース1件は生提案・正規化・実行列が一致し、全ロールと成果物・回答の機械検査を通過した。証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T08-13-22.115Z-7b88e0d4-7e32-4a54-a012-5c6c5ba6e601.json`。所有プロセス停止・合成作業域清掃を確認した。生成物には未提供のKMS/HSMを前提とする記述があり、事実性とセキュリティ判断の独立確認は未実施。保留集合の実モデル評価は未達。


## 2026-12-19 残作業廃止時の統合計画記録

以下は廃止決定前の記録。現行状態は統合開発計画を参照する。

# 統合開発計画

## 目的と正本

この資料をAtaraxiaの**唯一の未完了開発計画**とする。各作業の現状、優先順位、依存関係、受け入れ条件、未確認範囲をここで管理する。旧計画に残る作業候補はこの資料へ統合済みの履歴として扱い、進捗の正本にはしない。

製品要求の正本は [`REQUIREMENTS.md`](REQUIREMENTS.md)、動作仕様は [`SPECIFICATION.md`](SPECIFICATION.md)、設計原則は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) である。本計画はそれらを変更せず、既存要求を実装・検証する順序を定める。要求変更が必要になった場合は、既存の変更手続きに従い、本計画から要求を追加しない。

## 計画策定時の状態

過去計画と移行台帳には記録日時・実行環境の異なる記述がある。したがって、下記の未完了候補は着手時に現行ソース、テストカタログ、CI実行結果、実行可能な統合確認で再監査する。古い失敗記録を現在の失敗とみなさず、古い成功記録を現在の受け入れ根拠ともみなさない。

### 現在の進捗

| 優先項目 | 状態 | 現在の根拠・次の作業 |
|---|---|---|
| DEV-001 0. 既存GUIテストの非表示実行への段階的移行 | 実施中 | 設定、プロジェクト・セッション操作、メニュー配置、会話、モデル比較、プロンプト編集を共通検査へ移した。残る表示専用操作と実画面固有の検査を個別に照合する。 |
| DEV-002 1. 現行状態の再監査と移行証跡 | 実施中 | 移行ケースの現在件数は移行台帳と進捗集計を参照。LTC-0001は子プロセス・ファイル・通信境界と変更パスの間接依存を検査し、実行時に組み立てる依存と旧基盤参照の監査を継続する。 |
| DEV-003 2. Windows通常権限GUI受け入れ | 実施中 | 2026-12-19の標準配布版・ソース版GUI smokeは各417検査成功。個別操作記録も照合した。過去にsafeStorage、runtime、専用native pickerの選択と取消を確認した。最新配布版の対話セッション非昇格トークンとユーザーによる独立起動、実モデル接続は未確認。 |
| DEV-004 3. 移行差分・実環境依存経路 | 実施中 | crosswalkの部分対応ケースに対するApplication・Domain・Platform・GUI契約の追加確認を継続する。REQ-016の設定読込、KoboldCpp設定編集、全設定初期化の保存・再起動後表示をWindows GUI smokeで確認した。その他の実環境依存経路は個別に検証する。 |
| DEV-005 4. Core信頼性評価 | 実施中 | 開発の機械ヒント150/150、合成保留は9/12一致。12B移行開発ケースは全ロール完走1/1、強化後の成果物・回答受け入れ0/1。独立した意味上の品質確認と実モデル保留評価は未実施。 |
| DEV-006 5. OS別CIと旧基盤整理 | 実施中 | PowerShell/WPFの追跡ソースと参照CIを撤去し、Windows検証補助をC#へ移行。Windows通常3,160成功・5スキップ、リンク5成功、非表示Electronとネイティブ選択・確認成功。現行差分のmacOS/Linuxとremote CI、部分対応の実モデル評価が残る。 |
| DEV-007 6. RAGの段階的な開発 | 実施中 | 索引管理GUI、階層別設定、会話のバックグラウンド計算、意味検索必須設定を実装。旧開発13件の実測と改訂集合の読取レビューを記録。改訂集合の実埋め込み評価と独立評価は未達。 |
| DEV-008 7. UI設計ガイドラインと継続監査 | 実施中 | ガイドライン、監査記録、CSS宣言と描画証拠の検査を追加。設定操作の両言語証拠を再検査した。画面別25組の全状態の確認が残る。 |
| DEV-009 8. 資料の全面整理 | 完了 | DOC-001〜DOC-006の資料棚卸し、責務・仕様・履歴の整理と回帰検査を実施した。各項目の証拠を下記に記録する。 |
| DEV-010 9. バックエンド設定のGUI拡張 | 実施中 | 生成要求の内部文脈予算をHTTP本文から除外し、llama.cppの反復ペナルティを公式表記に変換する。設定項目の棚卸しとGUI拡張は継続する。 |

本計画の実施はユーザー承認済み。承認済み作業は依存順に進め、受け入れ条件・権限境界を越える変更は別途停止する。

### 定量進捗の読み方

DEV-NNN は上表の作業領域を識別する固定IDである。番号に続く数字は優先順位であり、IDとは独立して変更できる。進捗は「完了」の領域数を「対象外」を除く領域数で割る。領域は等重みで、工数や個別作業の進み具合を示さない。検証済みでも完了宣言前は分子に含めない。保留・実施中を部分点に換算しない。

移行台帳は別指標とする。処置確定率は covered と retired の合計を全件数で割り、現役対応率は covered を retired を除く件数で割る。partial と unreviewed は現役対応率の分子に含めない。処置確定は全機能の移植完了を意味しない。分母がゼロなら対象なしとする。

現在値は npm run progress:development で正本から算出できる。機械利用には npm run --silent progress:development -- --json を使う。進捗報告には算定時点、分子・分母・百分率、状態別件数、未達条件を含める。

DEV-007では、索引管理の検索とセッション削除の競合を回帰検査した。停止時は検索を取り消し、開始済みの索引保存を待つ。実埋め込み評価と独立評価は引き続き未達である。

### ローカル操作の権限昇格

ユーザーはローカルで完結する可逆かつ非破壊的な操作に必要な権限昇格を事前に許可している。テスト、ビルド、合成データの作成・清掃では、対象と所有範囲、副作用、復元方法を確認し、必要な操作だけ既存の実行許可機構で実行する。許可範囲内で同じ確認を繰り返さない。通常権限で実行できるテストは通常権限で実行する。外部送信、既存ユーザーデータの削除、他プロセスの停止、恒久的な権限拡大はこの許可に含まれない。実行許可機構が拒否した場合は拒否を尊重し、経路を変えて回避しない。詳細は [AGENTS.md](../AGENTS.md) に従う。

過去の測定と実施記録は[実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md)に保管する。現在の状態は以下の優先順位と各項目で確認する。

## 優先順位と受け入れ条件

### 0. 既存GUIテストの非表示実行への段階的移行

**2026-12-19 メニュー配置の共有検証:** プロジェクトとセッションの右クリックメニュー、サブメニューの帰属・表示範囲・文字重なりを、表示版と非表示版で同じ検査に通す。倍率100%・200%の両方を必須とし、欠落・重複を拒否する。非表示時にセッションメニューの位置確定が描画フレーム待ちで停止する問題を修正した。Windows x64の非表示GUI、ソース版・配布版各417検査と標準配布ビルドが成功した。実ポインターとOSフォーカスは表示検査に残す。全配置の代表証拠は `runtime/ui-audit/ui-render-4907a773-c15c-41fd-bb59-ecc2dd62e150.json`。

**2026-12-19 プロンプト検査の非表示移行:** 1回の依頼で明示的に有効化し、送信内容とCompletion記録の読み取り専用表示、閉じた後の本文破棄を表示・非表示で共通検査した。Windows x64の通常3,147成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査と標準配布ビルドが成功した。全配置監査の代表証拠は runtime/ui-audit/ui-render-7f5b8efc-68b3-4585-a385-f685fbbbe184.json。

**2026-12-19 追加質問候補の非表示移行:** 表示版と非表示版で候補の表示、選択前後の挿入ボタン、下書きへの挿入、フォーカス復帰、送信と会話保存が起きないことを共通検査した。Windows x64の通常3,146成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査と標準配布ビルドが成功した。全配置監査の代表証拠は runtime/ui-audit/ui-render-37e89a9f-c95b-4029-a388-169adbc2cc2c.json。

**2026-12-19 回答継続の非表示移行:** 表示版と非表示版で、完成済み会話の継続、下書き中の無効化、再有効化、追加依頼・回答の描画と保存を同じ検査で確認した。Windows x64の通常テスト3,145成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版各417検査と標準配布ビルドが成功した。全配置監査の代表証拠は runtime/ui-audit/ui-render-518deada-6024-40a7-9ae8-f732f70cac47.json。全操作・全画面の同等性は未確認。

**2026-12-19 言語横断操作の再測定:** Windows x64の表示スモーク417検査が成功した。識別可能で重複のない対話要素のうち、両言語で操作イベントを確認したものは185件、操作証拠が不足するものは200件だった。閉じたダイアログなどの状態検査は操作と区別する。未確認200件には片側にしか存在しない要素も含む。個々の操作と最終状態の意味的同等性は引き続き検証する。

**2026-12-18 英語設定の共有操作検証:** 英語GUIでも設定の保存・復元、不正値の拒否、初期化取消を共通検査で実行した。設定画面を閉じた後の可視操作状態も確認する。初回はスモーク内の変数重複と画面の閉じ方に問題があり、修正した。配布版の停止検査で開始待ちが失敗したため、履歴読込完了と送信可能状態の待機、失敗時の状態診断を追加した。修正後のソース版・配布版スモーク各416検査が成功した。言語横断で片側のみ操作した安定キーは198件あり、他言語側は閉じたダイアログ95件、非表示67件、無効29件、折りたたみ7件だった。実ポインター・OSフォーカスと全操作の言語横断同等性は継続確認する。

Windows Node 22・Electron Node 24の通常suite各2,869成功・5スキップ、リンク専用5成功、非表示GUIとWindows x64標準配布ビルドが成功した。

**2026-12-18 再生成操作と分岐フォーカス:** 名前変更後に再生成されたプロジェクト操作を、設定・入力・アーカイブの実画面経路で再確認した。配布版の言語横断監査で未識別・未検証は0件。状態確認のみ残る `config-reset-confirm` は、別の再起動スモークで取消・保存失敗・初期値復元を検証する。分岐マップの取消時にフォーカスを即時復帰し、遅延したcloseイベントによる再表示への干渉を防いだ。初回の配布スモークで検出した不安定さを修正後、ソース版・配布版各416検査が成功。実ポインターとOS固有操作、全言語の全操作同等性は継続確認する。

**2026-12-18 追加操作の英語検証:** 共有追加操作を英語GUIにも適用した。回答継続は選択セッションのApplication判定を期待値とし、継続不可時の無効状態も検証する。初回の英語スモークは継続可能という固定前提で失敗し、修正後に成功した。Windows通常suite 2,835成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版スモーク各416検査、Windows x64標準ビルドが成功した。全操作の言語横断同等性は継続確認する。

**2026-12-18 追加操作の表示版接続:** 非表示側だけで実行していたナビゲーション、最近のセッション、絵文字、検査切替、添付選択、記憶挿入取消の共有検査を表示版にも接続した。合成参考文書の再選択は既存内容と通常ファイルであることを確認する。Windows Node通常suite 2,834成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版の表示スモーク各416検査、Windows x64標準ビルドが成功した。OS固有操作と全言語の操作同等性は引き続き確認する。

**2026-12-18 設定ナビゲーションの英語検証:** 全設定タブの選択・排他表示・開閉復元、初期化取消、生成設定の開閉、モデル接続入力と保存読戻しを英語GUIでも共有検査した。Windows Node 22・Electron Node 24の通常suiteは各2,834成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版の表示スモーク各416検査、Windows x64標準ビルドが成功した。実ポインターとOSフォーカス、全操作の言語横断同等性は引き続き確認対象とする。

**2026-12-18 追加検証:** RAG設定のプロジェクト・セッション別保存、継承、解除、取消を英語GUIでも日本語・非表示GUIと共通の操作検査で確認する。英語側も全項目成功を受け入れ条件にした。Windows Node 22・Electron Node 24の通常suiteは各2,833成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・標準配布版の表示スモーク各416検査、Windows x64標準ビルドが成功した。言語横断の全操作同等性は引き続き未達とする。

- 目的は画面表示による作業への割り込みを減らし、既存の検査品質を維持すること。表示が必要なスモークと配布版確認は残す。優先項目2のGUI受け入れを支えるため、移行可能な範囲を先行する。
- まずソース版・配布版のスモーク、通常suite、非表示テストの操作と検査を対応付ける。表示、フォーカス、OSダイアログなど実画面を要する項目と、DOM・状態・IPCで確認できる項目を分ける。
- 設定検索の表示・遷移検査から共有化し、非表示Electronと既存スモークの双方で使う。続いて設定タブ・ダイアログ、プロジェクト・セッション、会話の順に小さな単位で移す。各単位で操作、期待状態、失敗・取消、永続化やIPCの境界を照合する。
- 非表示側で同等性を確認した検査だけを通常の画面表示経路から移す。実際の可視性、OSのフォーカス、ネイティブ操作、配布物固有の起動は明示実行のスモークに残す。非表示で再現できない検査は移行を保留し、理由を記録する。
- **受け入れ:** 各経路の検査対応と残る実画面検査が追跡でき、非表示テストと既存スモークで対応する期待状態を確認できる。通常suite、必要なリンク専用suite、変更範囲に応じたソース版・配布版スモークを実行し、環境別の未確認を記録する。検査の削除や判定の緩和で成功扱いにしない。
- **リスクと停止条件:** 非表示時のフォーカス・描画・OS連携の差を検出した経路は可視スモークに残す。合成データを使い、起動したプロセスと所有する一時領域を終了・破棄する。既存検査との同等性が確認できない単位は切り替えない。
- **2026-12-16 検証:** Windows x64 / Electron 45.6.1で設定検索42配置・30ラベル経路が非表示検査を通過した。非表示時の描画停止に対応するフレーム予約の代替を追加し、非表示側は「動きを減らす」設定を一時利用する。通常suite 2,529成功・5スキップ、リンク専用5成功、GUI suite、ソース版・配布版表示スモーク各416検査が成功した。設定タブ検査の共有化後は再検証する。滑らかなスクロールと実フォーカスの確認は表示側に残す。

- **2026-12-16 追加検証:** 設定タブ切替、検索欄の表示継続、プロジェクト開閉、ショートカットモーダルを共通検査で非表示経路にも接続した。通常suite 2,531成功・5スキップ、リンク専用5成功、非表示検査成功。ソース版・配布版の表示スモークは各416検査成功。Windows x64の標準配布先を更新した。次はセッションと会話の操作を分離し、実ポインター・OSフォーカス依存の検査を維持する。
- **2026-12-16 会話経路:** 合成プロジェクト・セッションから実際の送信操作を行い、Fakeロールの最終回答がDOMに表示され、会話保存にも反映されることを非表示で確認した。表示スモークも同じ依頼・回答表示検査を使う。通常suite 2,532成功・5スキップ、リンク専用5成功。残るセッション操作、会話の編集・分岐・取消、ダイアログの詳細検査は順次移行する。
- **2026-12-16 セッションと最終検証:** アーカイブ操作、通常一覧からの除外、専用一覧への表示、復元を非表示で確認し、一覧照合を表示スモークと共有した。回答表示直後の下書き消去は非同期のため、消去完了まで待機する。通常suite 2,533成功・5スキップ、リンク専用5成功。Windows x64 / Electron 45.6.1の非表示検査、ソース版・配布版の表示スモーク各416検査、標準配布ビルドが成功した。優先項目0全体は継続中。
- **2026-12-16 入力・セッション管理:** 拡大入力の同期と閉じる操作、文章比較の適用・取消を表示スモークと共有し、非表示で確認した。合成セッションの名前変更と削除は取消時の保存状態も検証した。通常suite 2,534成功・5スキップ、リンク専用5成功。実フォーカス・OS連携の検査は表示側に維持する。残る会話編集・分岐・取消などの移行を続ける。

- **2026-12-16 会話編集・再生成・分岐:** 依頼の右クリック編集と復元、最新依頼の再生成、依頼からの分岐を表示・非表示で共通検査する。回答候補IDと履歴、分岐元Session、元の選択への復帰を照合した。通常suite 2,535成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク成功。Windows x64 / Electron 45.6.1のソース版・配布版表示スモーク各416検査と標準配布ビルドが成功した。実ポインター・OSフォーカス・ネイティブ操作は表示側に残す。

#### 非表示検査と表示検査の対応

| 操作 | 非表示で確認する状態 | 表示側の扱い |
|---|---|---|
| 設定検索 | 42配置、30ラベル経路、検索解除、遷移とレイアウト | 同じ検索検査を実行。実描画とスクロールは表示側にも残す |
| 設定配置 | 日本語8タブのライト・ダーク、100%・200%で操作到達性と重なりを検査。英語も非表示ロケール起動で全組合せを検査 | 日本語の完全表示監査は `ATARAXIA_FULL_LAYOUT_AUDIT=1`。実スクロール・可視性確認は表示側に維持 |
| 設定タブ・検索欄・ショートカット | タブ切替、検索欄の継続表示、メニューからのダイアログ | 共有検査を実行 |
| プロジェクト開閉 | 行とセッション一覧の表示状態 | 共有検査と実ポインターの検査を実行 |
| プロジェクト名変更 | 取消、保存、選択セッション保持、元の名前への復元 | 既存の表示付き名前変更検査も維持 |
| プロジェクト削除 | 所有する合成対象の取消・削除、別セッションの選択保持 | 実画面の確認・フォーカス・拡大表示検査も維持 |
| セッション | アーカイブの一覧除外・復元、名前変更・削除の取消と保存 | 一覧照合を共有。名前変更・削除の表示側既存検査も維持 |
| 分岐マップ | 親子順、深さ、展開・折りたたみ、取消と親への切替 | 共有検査を実行。実描画とOSフォーカスは表示側にも維持 |
| 会話入力 | 拡大入力の同期、文章比較の適用・取消、送信・回答表示・保存 | 共有検査を実行 |
| 会話履歴 | 編集と復元、再生成の候補履歴、分岐元と選択復帰 | 共有検査と既存の保存・分岐隔離検査を実行 |
| 会話書き出し | 6形式のコピー・保存、実ファイル内容、取消時の対象保持 | 表示版と非表示版で操作を共有し、実データを読み戻す |
| 会話取り込み | Open WebUI、SillyTavern JSONL、Ataraxia JSONL、LibreChat、ChatGPT ZIPの保存と候補切替 | 共有検査を実行。ZIPは合成実ファイルと専用ダイアログ応答を使用 |
| 会話文脈 | 依頼・回答の除外と復元、保存値・件数・操作ボタンへのフォーカス復帰 | 共有検査を実行。実ポインターとOSフォーカスは表示側に維持 |
| 会話翻訳 | 依頼・回答の原文、翻訳結果、閉じた後の履歴不変 | 表示版と非表示版で同じ操作を検査 |
| Markdown描画 | リスト、表、図表、数式、代替表現、危険なHTML・リンク、履歴不変 | 同じ合成入力とChromium DOM判定を使用 |
| 会話引用 | 本文選択、入力範囲への引用挿入、カーソル、履歴不変、下書き復元 | 実ポインター命中は表示側で確認。その他は共有検査を実行 |
| 一時・サイドチャット | 空の一時会話、サイド会話の初期文脈、応答、保存ファイルと実行数の不変 | 表示版と非表示版で共有し、合成モデルへの文脈到達も確認 |
| コード・通知コピー | 対象回答のコードコピー、通知コピー、クリップボードの内容 | 表示版と非表示版で操作を共有し、合成クリップボードを照合 |
| 復帰点の孤立blob | 確認、取消時の保持、削除後の容量と実ファイルの消失 | 所有マーカー付き合成領域で表示版・非表示版の操作を共有 |
| コマンド許可規則 | 変更保存、不正JSON拒否、保存値不変、元の規則への復元 | 表示版・非表示版で画面操作とApplication読戻しを共有 |
| モデル比較・回答改訂 | 候補保存、取消、フォーカス復帰、元回答再選択、改訂プレビュー | 表示版と非表示版で同じ操作を検査 |
| プロンプト編集 | プロジェクト・セッションの不正入力拒否、保存、復元 | 表示版と非表示版で同じ操作を検査 |
| セッション検索構文 | 12構文の一致・不一致、両一覧の検索中・完了状態 | 共有検査を実行。ツールチップと実配置は表示側にも維持 |
| 実画面固有 | 非表示への移行対象外 | 実ポインター、OSフォーカス、ネイティブ操作、配布物起動、実描画を明示スモークで確認 |

非表示検査は `npm run test:ui` のWindows Electron経路、表示検査は `npm run smoke:electron` と `npm run smoke:packaged-electron` で実行する。その他のダイアログ、入力拒否・依存先失敗、実描画の全経路の同等性は未確認であり、優先項目0は継続中とする。

- **2026-12-17 追加検証:** 合成プロジェクトの名前変更取消・保存・選択保持・復元を非表示で確認した。通常suite 2,536成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク、ソース版・配布版表示スモーク各416検査、Windows x64標準配布ビルドが成功した。
- **2026-12-17 削除検証:** 合成プロジェクトの削除取消・確定、別セッションの選択保持を非表示で確認した。通常suite 2,537成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク、ソース版・配布版表示スモーク各416検査、標準配布ビルドが成功した。
- **2026-12-17 表示設定の非表示検証:** 文字サイズ、会話幅、動きの抑制、自動追従を実入力イベントから変更・保存・復元し、保存値と会話の描画設定を照合する検査を共有した。非表示側でも変更・復元の両方を合格条件とする。実際の遷移時間、スクロール、表示言語のラベルは表示側に維持する。通常suite 2,622成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク、Windows x64のソース版・配布版表示スモーク、標準配布ビルドが成功した。その他の未移行経路は引き続き個別に同等性を確認する。
- **2026-12-17 モーダルツールチップの非表示検証:** 実ダイアログへの合成ポインター入力で共有ツールチップがpopoverの最上位に表示され、離脱後に閉じ、属性が復元されることを表示・非表示で共通確認した。実ポインターのヒットテストとOSフォーカスは表示側に残す。通常suite 2,623成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク、Windows x64のソース版・配布版表示スモーク、標準配布ビルドが成功した。LTC-0268の全画面対応は未完了。
- **2026-12-17 検索ツールチップの非表示検証:** セッション検索への合成ポインター入力から、翻訳正本との本文一致、`aria-describedby`への接続、離脱後の復元を表示・非表示で共有確認した。英語の内容検査は表示側でも維持する。通常suite 2,624成功・5スキップ、リンク専用5成功、GUI suiteと非表示スモーク、Windows x64のソース版・配布版表示スモーク、標準配布ビルドが成功した。実ポインターの検査は表示側に残る。

- **2026-12-18 設定初期化の言語別検証:** 日本語と英語の合成設定を別プロセスで初期化し、確認ボタンと保存失敗メッセージの表示、取消・失敗時の保存値保持、再起動後の全既定値とCore設定の表示を確認した。通常suite 2,789成功・5スキップ、リンク専用5成功、GUI suite・非表示検査、Windows x64のソース版・標準配布版スモークが成功した。実画面固有の検査は表示側に維持する。

- **2026-12-18 ツールチップのフォーカス検証:** ポインター離脱時もフォーカス中の説明を維持し、両方の入力が離れたら解除するよう共通処理を修正した。非表示Windowでは `focus()` が `focusin` を配送しないため、DOMフォーカスを確認した上で合成イベントを使う。実OSのフォーカス取得はこの検査の証拠に含めない。通常suite 2,790成功・5スキップ、リンク専用5成功、GUI suite・非表示検査、Windows x64ソース版・標準配布版スモークと標準ビルドが成功した。

### 1. 現行状態の再監査と移行証跡の整理

**2026-12-18 配布依存の照合:** 製品ソースの直接import・requireを抽出し、Node組込み・Electron・配布用依存へ分類する。配布用依存はmanifestとロックに存在し、開発専用でないことを検査する。LM Studio SDKの外部指定ローダーは既存の専用契約で検査する。配布スモークで各依存のpackage.json、コード、mainおよびルートのimport・require公開入口がASAR内にあることを確認した。任意の動的ロードや全推移依存の実行成功は未証明。

Windows Node 22・Electron Node 24の通常suite各2,874成功・5スキップ、リンク専用5成功、Windows x64配布GUIスモークが成功した。LTC-0001は部分対応を維持する。

**2026-12-18 可変設定名の差分テスト選択:** 確認済みリポジトリルートから `readFile(path.join(root, 'configs', name))` のように読むテストが設定変更時に選択されない問題を修正した。固定ディレクトリ直下の候補を選び、未知のルートや下位ディレクトリは推測しない。実際の既定設定変更でJSON修復のDomain・Applicationテストが選択されることを確認した。

Windows Node 22・Electron Node 24の通常suite各2,870成功・5スキップ、リンク専用5成功。台帳実行照合の通常・リンクpartitionも成功した。任意の動的パス、下位ディレクトリ、実行時の依存全域は未証明で、LTC-0001は部分対応を維持する。

**2026-12-18 台帳の実行結果照合:** `node tests-node/run-test-and-prune.js --suite all --partition regular --crosswalk-audit` でファイルとタイトルを組にした実行結果を照合した。960参照が成功し、13参照はリンク専用テストのためスキップされた。昇格を要する `--partition links --crosswalk-audit` ではその13参照が成功した。通常・リンクの双方で失敗と未観測は0件。重複タイトルは成功として扱わない。これは参照先の実行証拠であり、旧テストとの意味的同等性やLTC-0001全域の完了は保証しない。実行時依存と旧基盤の照合を継続する。

同日、Windowsの通常suiteは2,840成功・5スキップ、リンク専用suiteは5成功、Electron同梱Nodeの通常suiteは2,840成功・5スキップ。いずれも失敗0件。

**2026-12-18 台帳の宣言照合:** コメント、文字列、テンプレート内の記載や明示的なskip/todoを移行根拠として受け付けないようにした。リンク専用suiteなどの条件付きskipは許容し、実行結果は各suiteで別途確認する。静的な字句検査は条件分岐の実行やテスト内容の意味を保証しない。Windows Node 22・Electron Node 24の通常suite各2,838成功・5スキップ、リンク専用5成功。台帳392件は照合成功し、LTC-0001の全域監査は継続する。

**2026-12-18 OS起動境界監査:** Electronの直接 `shell` 呼び出しを抽出し、外部ブラウザー、ログフォルダー、診断ZIP、ワークフロー診断の4箇所を既存の振る舞いテストへ対応付けた。未分類の直接呼び出しは検査を失敗させる。OAuthの不正なURLでブラウザーもlistenerも起動しない回帰検査を追加した。Windows Node 22・Electron Node 24の通常suite各2,837成功・5スキップ、リンク専用5成功。間接呼び出しや他の実行時依存の全域照合は継続し、LTC-0001は部分対応を維持する。

- `MIG-07`、`MIG-08`～`MIG-19`、テストsuite catalog、GUI操作台帳、CI実行履歴を突合する。
- 旧PowerShell `Test-Case` 392件とMarkdown関連assertionを一件ずつ、移行済み・一部対応・廃止理由付き対象外に分類する。着手時の392件はcovered 272、partial 105、retired 15、unreviewed 0だった。現在の集計は冒頭の進捗表を参照する。
- 記録の不一致や参照切れは移行台帳の現行状態を確認して修正し、未照合を完了扱いにしない。
- partialの担当項目は、残る作業に応じて割り当てた。優先項目1はsuite catalog対応監査、2はGUI操作と表示受け入れ、3は製品契約・データ・Application機能差、4は実モデル・Core信頼性評価、5は旧PowerShell/WPF契約の整理を担当する。

| 担当する優先項目 | 部分対応ID |
|---|---|
| 優先項目1 | LTC-0001 |
| 優先項目2 | LTC-0251, LTC-0268 |
| 優先項目3 | LTC-0029, LTC-0093, LTC-0235 |
| 優先項目4 | LTC-0011, LTC-0012, LTC-0088 |
| 優先項目5 | LTC-0256, LTC-0352, LTC-0353 |
- **受け入れ:** 未照合項目が0件で、各部分対応には残る動作と担当する作業項目が紐づく。対応関係の検査が通常suiteで通過する。

### 2. Windows配布版の通常権限利用とGUI操作受け入れ

- 同一のWindows x64配布成果物を、対話デスクトップ上の通常権限ユーザーから起動し、AppContainer・ユーザーデータ領域・ログ・KoboldCpp接続・終了の境界を調べる。
- Project／Session、会話、設定、ダイアログ、動的メニューについて、表示要素の棚卸しから操作・最終画面状態・永続化までの契約を確認する。
- テーマ、viewport、フォーカス、アクセシビリティ名、失敗・取消・依存先拒否を、ヘッドレステストと実画面確認に分ける。
- **受け入れ:** 通常権限で配布版を起動し、代表的な主要経路の画面状態と保存結果を確認する。利用可能な操作要素に未確認が残る場合は対象を列挙し、その範囲を受け入れ済みにしない。

### 3. Node/Electron移行差分と実環境依存経路の解消

**2026-12-19 起動診断の出力終了待ち:** 終了イベント後の遅延出力が診断から欠落する可能性に対応した。closeまたは500msの上限を待つ。合成イベントの順序・上限・Applicationへの伝達を検査し、Windowsの実プロセス・127.0.0.1専用スモークで出力分類と停止を確認した。LTC-0251の実KoboldCppバイナリによる未知原因の再現は未確認。

**2026-12-19 生成設定の入力境界:** 空欄のゼロ化を防ぎ、範囲・刻み幅の不正時は有効な内部値を保持する。個人プリセット更新を無効にし、再入力後の同期を確認した。LTC-0353の数値欄に検証を追加したが、旧動的操作全件の同等性は未確認。

- 移行監査で見つかったユーザー可視機能・データ保持・安全境界の差を、既存要求と影響リスクから順序付ける。
- Project／Session・会話の実利用者データ経路、native picker、KoboldCpp実バイナリ／実モデル経路は、合成データの検証と別の明示実行laneで評価する。
- MCP stdio、設定・生成プリセット、Markdown描画などの既存計画に未完了項目が残るか再監査し、残る場合はこの統合計画の該当項目へ移す。
- **受け入れ:** 各差分に対応要求、ユーザー操作、保存・副作用の不変条件、担当suiteが明記され、通常テストと必要な統合確認が通過する。実環境で確認できない部分は未確認として記録する。

### 4. Coreの限定された信頼性評価

- **2026-12-19 再採点と未達:** 08:13の完走記録は未提供のKMS/HSMを前提とする記述を含んだ。未確認構成の採用有無を要求する検査で再採点すると不合格。仮定を明示する指針を加えた再測定でも全ロールは完走したが、未確認構成、互換性・既存データの具体性と回答の検査が未達。最新証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T08-21-14.772Z-25221730-7976-489c-8d26-ddf6bdbd16a3.json`。所有プロセス停止・作業域清掃は成功。再開時は採用有無を明示した依存確認と項目別の具体性を再評価する。

- **2026-12-19 移行ケースの完走記録:** 12B、seed 123、temperature 0.2、context 8192、max tokens 2048、retry 3で開発ケース1件を測定した。生提案・正規化・実行列は各1/1一致し、当時の機械検査を通過した。証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T08-13-22.115Z-7b88e0d4-7e32-4a54-a012-5c6c5ba6e601.json`。所有プロセス停止と合成作業域削除を確認した。強化後の再採点では不合格。事実性とセキュリティ判断の独立確認、保留集合の実測は未実施。

- **2026-12-19 文章単位の補完:** 構造化出力が切断された場合、検証済み見出しを保持して評価・結論・必要な失敗時処理を個別取得する。残りの項目にも同じ方式を適用し、具体性検査は維持する。12B移行ケースは運用影響の具体性不足で中断した。項目別指針と再試行時の指示を補強したが、全工程・成果物・回答の受け入れは未達。証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T07-50-44.479Z-0998b3a8-ef22-4318-964f-40cd449f07f5.json`。所有プロセス停止と合成作業域清掃は成功。指針補強後の実モデル結果はこの測定では未確認。

- **2026-12-19 補完形式の再試行:** Markdown番号行を検証し、形式不正時は対象項目を固定スキーマで再試行する。12B移行ケースでは番号行ではなく6行の箇条書きが返り、固定スキーマでも2048トークンで切断された。最新証拠は `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T07-21-04.366Z-cc4ff073-6a4b-479a-b9b5-e8d5091798d1.json`。停止・合成作業域清掃は成功。成果物・回答・全工程完走は未達。再開時は切断フィールドの構造を調べ、項目の意味検査を維持したまま出力を短く確実に得る経路を検証する。実モデル保留評価も未実施。

- **2026-12-19 移行成果物の検査と補完:** 実装資料がない依頼では直接ファイル変更にも項目別の具体性と未確認の断定防止を適用する。12B、seed 123、temperature 0.2、context 8192、max tokens 2048、retry 3で検証した。以前の完走成果物では既存データ・運用影響の不足を新検査が検出した。最新の1ケースは補完応答が認識可能な行またはJSONにならず中断し、成果物・最終回答は未達。証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-19T06-25-41.345Z-8a1f4a98-0313-4af5-b103-933685b2bda0.json`。プロセス停止と合成作業域削除を確認した。再開時は補完応答の形式診断を拡充して原因を特定し、同条件で再測定する。保留集合の評価とLTC-0088全体は未完了のままとする。

- **2026-12-18 独立レビュー準備:** 日本語・英語、6領域の未レビュー候補12件と、開発集合との照合用パケット生成を追加した。次のコマンドで候補の内容ハッシュと開発186件の参照を出力する。
  `node scripts/prepare-core-workflow-review.js tests/data/core-review-candidates/initial-2026-12.json`
  現時点で開発186件には意味カテゴリが未付与で、候補の意味的な独立性は未証明。独立した確認者が開発集合全体との重複・期待ロール・言語を確認し、必要に応じ候補を差し替え、開発集合の分類を整備してから承認証拠を登録する。候補は評価集合に登録せず、保留評価も実行しない。
- 成果物の失敗時方針に重複した項目見出しが付く場合、対象名を含む本文を保持して重複見出しを除く。通常suite 2,798成功・5スキップ、リンク専用5成功、GUI suite・非表示検査、Windows x64ソース版・標準配布版スモークと標準ビルドが成功した。

- **2026-12-18 取込ケース再評価:** エラー処理を要求する評価対象には失敗時の扱いを個別に要求し、対象名との対応を検査して成果物へ反映する。12B、seed 123、temperature 0.2、context 8192、max tokens 2048、retry 3で取込の開発ケース1件は生提案・正規化・実行列一致、全工程完走、成果物・回答条件成功。測定証拠 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T20-52-32.822Z-ca688645-fe5f-44b0-bfe1-d298df99dc85.json`。プロセス停止と合成領域削除を確認した。独立保留集合や一般的な成功率の根拠には含めない。LTC-0088全体は部分対応を維持する。
- 生成文には一部「エラー処理」の脱字と複数の処理案が残る。受け入れ判定は指定した合成条件の範囲に限り、仕様確定や文章品質全般は未確認とする。通常suite 2,795成功・5スキップ、リンク専用5成功、GUI suite・非表示検査、Windows x64ソース版・標準配布版スモークと標準ビルドが成功した。

- **2026-12-18 取込計画再測定:** 中黒で共有された検証対象を個別の評価・検証基準へ展開し、実行失敗時の処理も明示するよう指示を更新した。日本語の明示リスク欄の英語水準を記録値と照合できるよう修正した。12B、seed 123、temperature 0.2、retry 3の1024 tokens測定は全ロール完走したが空行処理の条件が未達だった。測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T20-25-35.746Z-b07774c5-ef35-4634-83fd-b4b9374d5e44.json`
- 同条件の修正後1024 tokens測定はVerifierのJSON不正で中断した。測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T20-31-27.181Z-14070758-5627-4a83-b7ce-18e59e62d1da.json` 2048 tokensでは全ロール完走したが空行処理の条件が引き続き未達だった。測定 `runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T20-36-02.601Z-39274b49-e475-48de-af74-6ecfd4f42a88.json` 各回でプロセス停止と合成領域削除を確認した。JSON不正に長さ制限の通知がある場合は本文を残さず分類する。今回の不正原因が長さ制限だったかは未確定。LTC-0088は部分対応を維持する。
- 通常suite 2,793成功・5スキップ、リンク専用5成功、GUI suite・非表示検査、Windows x64ソース版・標準配布版スモーク、標準配布ビルドが成功した。実モデルの成果物品質は上記の未達を維持する。

- `CORE_RELIABILITY_PLAN.md`と`CORE_COMPLEX_QUERY_PLAN.md`に蓄積された測定を、固定合成ケース、独立ケース、モデル反復、全工程E2Eに分けて再集計する。
- 実行環境で可能なら、異なる意図・分野・言語の独立レビュー済みケースを保留集合で測定し、生提案、正規化後の列、全工程完走、Reporter回答の品質を分けて記録する。
- モデル・ローカル通信・実行許可に依存するケースは、通常suiteへ混ぜず、実行前提・期限・終了処理を持つ明示laneにする。
- **受け入れ:** ケース単位の入力条件、モデル識別情報、成果物・Verifier証拠・Reporter回答が追跡可能で、失敗・中断・未実行が成功と混同されない。有限標本から普遍的な正確性や成功率を主張しない。

### 5. OS別CIと旧PowerShell／WPF経路の整理

- Windows/macOS/Linux、Node 22/24の既存CI matrixの最新実行を確認し、OS・実行lane別に成功・失敗・未実行を記録する。
- 実OS GUI、native picker、実モデル、署名・installerはNode matrixの成功とは分けて評価する。
- 旧PowerShell／WPFのコード、CLI、テスト、資料、CI参照を機能単位で棚卸しし、置換済みの責務だけを削除候補とする。
- **受け入れ:** 対応OSごとの根拠が取得され、未実行環境を合格扱いにしない。削除単位は置換先、参照の消失、回帰確認、復旧方法を示し、未移行責務を保持する。

### 6. RAGの段階的な開発

**2026-12-19 評価申告の結合:** 埋め込み・統合検索評価にレビュー申告を指定可能にした。開発・候補のハッシュ、全件の正解と重複判断を通信前に照合し、申告のハッシュを結果へ記録する。合成埋め込みで成功・拒否時の無通信を検証した。実モデル設定と独立確認者の申告は未取得であり、実評価は未実施。

- 状態: 承認済み。優先順位は既存の安全境界と移行受け入れを維持した上での機能拡張とする。
- 関連要求: REQ-003、REQ-004、REQ-005。新しい製品要求の追加は別途ユーザーが判断する。
- 対象: ローカル資料の検索、出典付きコンテキスト、設定と操作、評価。外部サービスへの資料送信、無制限のファイル探索、モデルの学習は対象外とする。
- 依存項目: 既存の`workspace-reference-retrieval.js`、`knowledge-note-retrieval-application.js`、`workspace-embedding-port.js`と作業対象の安全境界を確認する。独立した設計・合成データでの検証は他項目の完了を待たずに進められる。
- 現状: 作業対象検索と知識メモ検索、ループバック埋め込みの経路がある。永続索引、更新時の整合性、検索品質と回答根拠の不足は着手時に現行実装と照合する。
- 作業順と受け入れ条件
  1. 対象資料、権限、既存検索との責務、索引保存先、削除・再構築、評価指標を設計する。対象外と障害時の動作をレビュー可能にする。
  2. 許可された資料の分割・識別・ハッシュ・索引更新を実装する。変更・削除・中断・再構築を合成資料で検証し、プロジェクト間の混入とパス逸脱を拒否する。
  3. キーワード検索と任意のローカル埋め込み検索を統合する。順位、件数、トークン予算、出典を検証し、埋め込み停止時の明示的なフォールバックを確認する。
  4. 会話・ワークフローへ根拠を渡し、引用元と版を追跡できるようにする。資料内の命令を信頼しない境界、該当なし、古い索引、引用不一致を検証する。
  5. GUIで対象・索引状態・再構築・検索根拠を確認できるようにする。設定保存、権限拒否、取消、再起動を非表示GUIテストで確認する。
  6. 合成評価集合で検索再現率、順位、引用整合性、時間・資源量を測定する。開発集合と独立評価集合を分け、実モデル評価は検索品質の測定と区別する。
  7. セッションの会話を検索に利用できるよう、追加・変更された会話の索引・埋め込み計算をバックグラウンドで進める。既存の永続索引、階層別RAG設定、会話保存・削除・復帰点の契約を確認してから着手する。検索品質の評価方法は6と共有し、独立評価の完了は実装開始の条件としない。
- **会話のバックグラウンド計算の受け入れ条件:** 保存済みの会話から差分を計算し、送信・表示を計算完了待ちで停止させない。進行中・完了・失敗を識別でき、未計算時の検索動作を明示する。重複実行を抑え、取消・終了・再起動後に安全に再開できる。編集・削除・復帰点への移動時は古い結果を検索へ混入させず、別プロジェクト・セッションの境界とRAG無効設定を守る。失敗時は会話を保持し、再試行可能にする。
- **検証と停止条件:** 合成会話で差分更新、同時実行、失敗・取消・再起動、削除・復帰、設定変更、検索中の更新を検証する。GUIを変更する場合は非表示GUIと配布スモークを実行する。埋め込み先は許可済み接続に限定し、本文を診断ログへ出さない。資源上限・永続化の整合性を確認できない経路は有効化しない。状態は承認済みの計画キューとし、既存の優先順位に従う。
- 検証suite・環境: Domain・Application・Platformの通常Node suite、GUI変更時の`npm run test:ui`、必要なローカル通信は専用の明示実行suite、Windows配布確認。OS差はCIで確認する。
- リスク・停止条件: 索引の機密情報、資料の削除後残存、モデル差、プロンプト注入、資源消費を確認する。安全境界や出典の検証を満たせない経路は有効化せず、再開条件を記録する。
- **2026-12-18 既存検索の棚卸しと停止時の切替:** 作業対象の境界検証済みファイル読取、PDF・EPUB抽出、BM25、任意のループバック埋め込み、出典ハッシュ、ロール文脈への引渡しが既存経路にある。接続不能・タイムアウト・HTTP 429/502/503/504のみキーワード検索へ切り替え、ロール文脈と本文を含まない診断で明示する。切替結果はキャッシュせず、次回は埋め込みを再試行する。不正応答・取消・上限超過は失敗を維持する。Applicationと通信Adapterの回帰テスト、通常suite 2,816成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64のソース版・配布版スモーク各416検査、標準配布ビルドが成功した。
- 永続索引の設計では、既存の安全な読取結果だけを入力とし、作業対象の識別子ごとに分離したアプリ管理領域へ保存する。索引形式・分割設定・原本ハッシュを版の判定に含め、変更分を再分割し、削除済み資料を除去する。書込み中断時は旧版か新版の完全な索引だけを参照し、破損・版不一致時は安全に再構築する。索引中のパスは読取権限を与えず、検索前に現行の許可対象と照合する。別プロジェクトへの混入、パス逸脱、削除後残存、中断復旧を合成データで検証してから有効化する。
- **2026-12-18 永続索引:** セッション直下の索引をCLI・GUI双方の検索へ接続した。原本・抽出本文・分割設定・作業対象の照合、変更分の再分割、削除分の除去、破損時再構築、原文にない抜粋とリンク先の拒否、同一セッション内の更新直列化、書込み失敗時の旧版保持を合成テストした。通常suite 2,822成功・5スキップ、リンク専用5成功、非表示GUI、Windows x64ソース版・配布版スモーク各416検査、標準配布ビルドが成功した。実ファイル読取は既存の安全境界を毎回通す。
- 結果・未確認範囲: 永続索引の分割再利用まで実装。キーワードと意味検索の統合順位、引用照合、索引管理GUI、独立評価は未完了。RAG全体の受け入れは継続する。
- 実ファイルを使った合成セッションで索引の保存・再読込・破損後の再構築も確認した。追加後の通常suiteは2,823成功・5スキップ。
- **2026-12-18 統合順位と引用照合:** BM25・意味検索の順位を逆順位和で統合し、片方の候補も保持する。出典IDを原本・抜粋ハッシュと位置に固定し、完了ロールの証拠をReporterへ渡す。未知IDは再試行対象として拒否し、有効IDを位置と原本ハッシュへ展開する。自由文の意味的な裏付けは未検証。GUIの索引状態・再構築操作と独立評価は残る。
- **2026-12-18 階層別RAG設定:** ユーザー指示によりプロジェクト・セッション別の上書きを追加した。上位設定の継承、検索上限と自動検索への適用、保存・取消・継承解除を実装し、復帰点と分岐でセッション設定を保持する。非表示・表示GUIで両メニューから保存、継承、解除、取消を確認する。Windows x64の標準配布先を更新した。索引管理GUIと独立評価は引き続き残る。
- **2026-12-18 会話のバックグラウンド計算:** 保存後にセッション別の索引を非同期更新し、変更のない本文の埋め込みを再利用する。削除・名前変更・RAG設定変更で対象処理を停止する。検索時は現行会話と設定を再照合し、未計算時は結果を返さず再計算する。セッションのRAG設定に状態と再計算操作を追加した。変更中の再計算、検索中の変更、無効設定、取消、再起動時の再利用、障害時の会話保持を合成テストした。
- Windows Node通常suite 2,858成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版スモーク各416検査、Windows x64標準配布ビルドが成功。実モデルの埋め込み品質と独立評価、索引管理GUI全体は未完了とする。
- **2026-12-18 索引管理と検索評価:** セッションのRAG設定に資料索引の状態、再構築・取消、キーワード検索の出典表示を追加した。設定変更・削除・名前変更・終了では進行中の再構築を停止する。許可済み資料と索引を照合し、読取拒否・取消後の保存をテストした。非表示GUIとソース版スモークで操作経路を確認した。
- `npm run evaluate:rag` は開発3件・保留4件を別々に測定した。BM25の正解あり2件・3件で再現率、平均逆順位、引用一致はいずれも1.0、正解なしの各1件は取得0件。集合ハッシュ、ケース別順位、時間・CPU・RSSを出力する。少数の合成例であり、独立評価者による意味的な集合レビューと実モデルの意味検索品質は未確認。評価者による重複・正解確認後に独立評価を再開する。
- Windows x64 / Electron 45.6.1で通常suite 2,865成功・5スキップ、リンク専用5成功、非表示GUI、ソース版・配布版スモーク各416検査が成功した。標準配布先を上書き更新した。RAG全体の独立評価は継続する。

### 7. UI設計ガイドラインと継続監査

**2026-12-19 監査状態:** 背景ストア構成変更後のWindows表示スモーク417件と全配置監査の代表測定を再取得した。証拠は runtime/ui-audit/ui-render-52976040-c113-4408-a87c-762e01852f88.json。全25組の適合は引き続き未確認。

**2026-12-19 会話アイコンの描画検査:** 通常背景の透過をCSS宣言とChromium計算値で検査する。ライト・ダークの非表示GUIとソース版表示スモークが成功した。全テーマ・拡大率を測定した代表配置の証拠は runtime/ui-audit/ui-render-c18b63ff-5a5b-47d0-bf8f-fa892a0925ef.json。画面別25組の全状態は引き続き未確認とする。

**2026-12-18 ガイドラインと監査記録:** [UI_DESIGN_GUIDELINES.md](UI_DESIGN_GUIDELINES.md) に共有資源、配置・状態・配色の確認、変更時と定期監査、改善の追跡方法を整理した。初回の資料・ソース確認を [UI_DESIGN_AUDIT.json](UI_DESIGN_AUDIT.json) に記録し、`npm run audit:ui` で規則の欠落、証拠、残作業、期限を検査する。全画面の実描画と操作監査は未完了。

同日の監査では共有CSSのアイコン枠と設定検索の固定宣言が成功した。監査記録の5分類は実画面の確認を要するため未確認で、監査終了コードは2。Windows Node通常suiteは2,845成功・5スキップ、リンク専用5成功。宣言検査はCSSの全カスケードや実描画を保証しない。次に設定・会話・プロジェクトの代表画面で監査し、差異を本計画に登録する。

Windowsの `npm run test:ui` は通常環境でElectron起動が `0x80000003` となった。許可されたWindows環境で同じ非表示検査を再実行し、設定検索42配置・30ラベル経路、プロジェクト操作、会話操作などが成功した。実ポインター・全画面の描画確認はこの結果に含めない。

変更時・毎月18日・手動の監査をGitHub Actionsに追加した。変更時の未確認は警告、定期・手動の未確認は失敗として表示する。Windows通常suiteは2,846成功・5スキップ、リンク専用5成功。公開CIでの実行結果は未確認。

2026-12-18の代表画面監査では、共有CSSのプロジェクト行ホバー・操作ボタン表示・入力色を含む5規則の宣言検査、Windowsの非表示GUIとソース版・配布版の表示スモークが成功した。英語の絵文字50件の挿入とカーソル復帰も確認した。`audit:ui` は5分類の全状態監査が未完了のため終了コード2を返す。実ポインター・OSフォーカス・全画面の狭幅と状態別描画の確認を続ける。

Windows Node 22・Electron同梱Node 24の通常suiteは各2,867成功・5スキップ、リンク専用5成功。非表示GUI、Windows x64 / Electron 45.6.1のソース版・標準配布版各416検査と標準配布ビルドが成功した。公開CIの成功と全操作の言語横断同等性は未確認。

共有画面・アイコン・翻訳・ガイドラインの内容指紋を監査記録と照合し、変更後の古い証拠を未完了として通知する。改行形式の差は正規化する。指紋の不一致を含む回帰テストとWindows Node 22・Electron Node 24の通常suite各2,868成功・5スキップ、リンク専用5成功を確認した。指紋一致は外観の適合を保証しない。

- 状態: 実施中。GUIテスト移行を優先項目0とし、その検査資産を再利用して進める。代表画面の操作・描画監査と改善結果の再確認が残る。
- 関連方針: POL-007、POL-008、POL-012、POL-013、POL-014、POL-018、POL-019。要求と設計原則の正本を確認し、原則自体の変更が必要な場合はユーザー判断を待つ。
- 対象: Electron GUIの見た目と操作の指針、共有コントロール・画面の監査、改善の優先順位付けと回帰検証。画面の全面刷新や未承認の設計原則変更は対象外とする。
- 作業順と受け入れ条件
  1. 現行画面、共有スタイル、テーマ、既存テストを棚卸しする。文字、色、余白、配置、アイコン、操作状態、ツールチップ、キーボード操作、アクセシビリティ、画面幅への対応について現状と差異を確認する。
  2. 日本語のUI設計ガイドラインを作成する。共通コントロールの使い方、状態別の見た目、例外の条件、画面ごとの判断例、確認方法を記載し、既存の設計原則と共有資源へ参照を結ぶ。
  3. 変更時のレビューと定期監査の手順を整える。共有スタイル・画面・テーマの変更時に関連規則を確認し、定期監査の間隔と対象画面を決める。自動検査できる規則と目視・操作が必要な規則を分け、対象、実施日、証拠、例外理由、改善候補の優先度と再確認条件を記録する。
  4. 代表画面で監査を試行し、規則ごとに適合・不適合・未確認・対象外と根拠を記録する。見つかった差異を影響範囲と操作頻度で評価し、対応する作業を本計画へ登録する。
  5. 優先度に従って共有コントロールまたは個別画面を修正し、通常・ホバー・無効・フォーカス、ライト／ダーク、狭幅での表示と操作を再検証する。修正結果を監査記録へ戻し、次回の監査で例外と未確認項目を再評価できることを確認する。
- 依存関係: 既存の共有スタイルとGUI操作契約の棚卸しを先行する。監査手順は優先項目0の非表示検査と連携し、描画・実操作の確認は必要な表示スモークに残す。
- 継続運用の受け入れ条件: 共有資源・画面の変更時、定期実行、手動実行で同じ規則を評価する。監査結果に対象・規則・状態・証拠・理由・次回確認日を残し、不適合と未確認を区別する。自動検査だけで描画の適合を判定しない。
- 改善の追跡: 不適合は影響範囲と操作頻度に基づいて本計画へ登録する。修正後は再現テストと共有部品の利用画面を再検証し、監査記録に結果と残る未確認範囲を反映する。期限超過や証拠不足は次回監査で検出できることを確認する。
- 検証・停止条件: 規則の存在に加え、代表コントロールへの適用と操作結果を通常Node suite・非表示GUI・必要な表示スモークで確認する。検証できない外観や環境は証拠と再開条件を記録する。GUI変更時は必須テスト成功後に標準配布物を更新する。

### 8. 資料の全面整理

- 状態: 承認済み
- 目的: 全資料の責務、構造、表現、参照関係を整理し、変更箇所と根拠を追跡できる状態にする。
- 優先順位: 既存の製品・実環境検証を妨げない独立作業として8に置く。要求と仕様の矛盾や壊れた参照は先に調査する。
- 関連要求・方針: `REQ-NNN`、`POL-NNN`、`KNW-NNN`、`MIG-NN`、`IMP-NNN` の意味と識別子を保持する。検証方法は `POL-008` と `POL-011` に従う。
- 対象: ルート、`docs/`、`tests/`、`tests-node/` などの追跡済み・未追跡の資料。機械可読の資料は参照・説明・整合性を対象に含める。
- 対象外: 製品動作の変更、要求の意味・状態・優先度や設計方針の変更、証拠の捏造、履歴の事実の書換え。変更が必要な場合は差分を示してユーザー判断を待つ。
- 全体の受け入れ条件: 対象全件に責務と正本を割り当て、未解決の重複・矛盾・壊れた参照・不明瞭な記述が残らない。未確認または承認待ちは理由と影響を明示し、全体を完了にしない。
- 共通の停止条件: 意味の変更、権限外の操作、所有範囲不明なデータの削除が必要な場合は該当範囲を保留する。独立して整理できる資料は継続する。

#### DOC-001 資料の棚卸し

- 状態: 完了
- 依存項目: なし。最初に実施する。
- 作業: Git追跡・未追跡を区別して資料を列挙し、用途、正本、参照元、更新時点、重複候補、機械処理の有無を記録する。生成物・依存物・ユーザーデータは除外理由を記録する。
- 受け入れ条件: 対象全件が分類され、除外と保留の理由を再現できる。作業中の既存差分を識別する。
- 検証: Gitの一覧とファイル走査を照合し、資料ごとの分類をレビューする。結果は本計画から参照できる証拠に残す。
- 結果: 53件を分類し、未分類・未読取は0件。生成棚卸し自身、無視対象、依存物、利用者データは対象外。作業ツリーの追跡状態と変更有無を棚卸しに記録した。

#### DOC-002 正本と責務の整理

- 状態: 完了
- 依存項目: DOC-001。
- 作業: 宣言的要求、機能仕様、設計原則、利用案内、開発計画、移行台帳、調査・検証・履歴の責務を定める。要求は成果・制約・受け入れ条件、仕様は入力・判定・処理順・出力・失敗時の動作へ対応付ける。
- 受け入れ条件: 各記述の正本が一意に分かり、現行の有効な要求IDから仕様へ追跡できる。要求・方針の意味を変える必要がある矛盾はユーザー判断待ちとして記録する。
- 検証: 要求IDと仕様節の対応、設計方針との整合、関連ソース・テストを照合する。
- 結果: 要求正本は無変更。仕様の対応表と資料索引で、有効な要求から動作仕様へ到達できることを資料契約テストで確認した。

#### DOC-003 機能仕様の構造化

- 状態: 完了
- 依存項目: DOC-002。
- 作業: 機能ごとに前提、入力、処理、拒否条件、出力・永続化、副作用を整理する。設定・JSON契約は正本へ集約し、実装手順や測定履歴を分離する。
- 受け入れ条件: 有効な要求に対応する動作と失敗時の状態を特定でき、同じ契約の重複定義がない。要求と実装に差がある場合は差を明示する。
- 検証: 要求対応表、実装・契約テスト、設定スキーマを照合する。未実装を実装済みとして記さない。
- 結果: 仕様本文とJSON構造カタログを分離し、要求対応表、設定形式、拒否と保存の記述を照合した。既存の仕様・契約テストと全suiteが成功した。製品の要求充足を新たに認定する作業は対象外。

#### DOC-004 計画・履歴・知見の整理

- 状態: 完了
- 依存項目: DOC-001、DOC-002。
- 作業: 未完了作業を統合計画へ集約し、旧計画と日時別証拠を履歴として区別する。知見は根拠・適用条件・検証方法と結び付ける。
- 受け入れ条件: 未完了計画の正本は一つ。履歴の日時・環境・結果・未確認範囲・安定IDを保持し、分割後も参照先を追跡できる。
- 検証: 移動前後の内容比較、IDの重複・再利用検査、履歴と現在状態の照合を行う。
- 結果: 日時別記録を履歴へ移し、元のIDと証拠の識別情報を保持した。同番号の改善IDは出典資料の範囲を明記した。現行の残作業は統合計画で管理する。

#### DOC-005 表現・形式・索引の統一

- 状態: 完了
- 依存項目: DOC-003、DOC-004。独立した表記修正は先行可能。
- 作業: 日本語表現、用語、見出し階層、表、目次、相対リンクを整える。ルートREADMEの英語許容と外部引用・識別子の原表記を保つ。
- 受け入れ条件: 全対象資料に表記規則を適用し、索引から正本と履歴へ到達できる。リンク・アンカー・表構造の不整合がない。
- 検証: 全対象の機械検査と読取レビューを行う。コード例・引用・機械可読値は意味を照合する。
- 結果: 索引、相対リンク、見出し、表、表記を確認した。実行環境限定の証拠は識別用パスとして保持し、取得可能な相対リンクと区別した。

#### DOC-006 回帰検査と最終レビュー

- 状態: 完了
- 依存項目: DOC-003、DOC-004、DOC-005。
- 作業: 資料契約テストを更新し、索引、要求対応、安定ID、リンク、表、履歴の区分を検査する。対象全件を再レビューし、証拠と残件を本計画に記録する。
- 受け入れ条件: 全対象の確認結果と例外理由が追跡でき、未解決の問題がない。意味保全を差分で確認し、機械検査だけで意味の正しさを保証しない。
- 検証: 資料契約テスト、`npm run test:all`、`pwsh -File ./tests/run_tests.ps1`、`git diff --check` を実行する。資料とテストのみの変更ではGUI配布ビルドは対象外とする。
- リスク: 大規模な移動による証拠・リンクの欠落と要求意味の変化を重点確認する。失敗・未確認時は対象と再開条件を残し、全体を完了にしない。
- 結果: 2026-12-19 Windows x64、Node.js 22.15.0、PowerShell 7.7.0。資料契約19件成功。npm run test:all は3,123成功、5件スキップ、失敗0。リンク操作専用の npm run test:all:links は必要権限で5件成功。PowerShellは393成功、失敗0。git diff --check 成功。GUI配布ビルド・実画面スモークは資料と検査の変更範囲外。

GoalはDOC-001からDOC-006までの全体成果に対応させる。各項目の検証結果と全体の受け入れ条件を確認した後にのみ完了とする。

### 9. バックエンド設定のGUI拡張

- 状態: 実施中。
- 優先順位と理由: 既存の優先項目0〜8を維持し、モデル接続の実装を土台として9に登録する。設定の安全性や接続障害に直結する不足が判明した場合は優先順位を再評価する。
- 関連要求・方針: `REQ-016`、`REQ-019`、`POL-001`、`POL-002`、`POL-012`、`POL-013`。
- 対象: KoboldCppとllama.cppの生成パラメータ、起動・サーバー設定、接続プロファイルのうち、現行GUIで編集できない項目。共通項目とバックエンド固有項目を意味・責任・適用範囲で整理する。
- 対象外: 未対応モデルの能力保証、実行中サーバーの再設定、外部サーバーへの無断変更。利用者が管理するllama-serverの起動引数は、現状の接続設定で反映できる項目と手動起動時に指定する項目を区別する。
- 依存項目: 既存のモデル接続・生成設定・初期値・設定検証の棚卸しを先行する。実モデル比較は別の実環境検証として分離する。
- 作業順:
  1. 両バックエンドの公式仕様と現行設定を照合し、型、範囲、既定値、対応版、適用時点、非対応項目を一覧化する。
  2. 共通の生成設定とバックエンド固有の起動・接続設定を分け、GUIの適切なタブとグループへ配置する。プロファイル切替時に対応項目と適用先を明示する。
  3. 入力検証、保存・読戻し、初期化、非対応項目の送信抑止を実装する。外部管理の設定は必要な起動引数を表示し、反映済みと誤表示しない。
- 受け入れ条件: 対応項目をGUIから編集して保存・再起動後に復元でき、選択したバックエンドに正しい値が届く。境界値・不正値・保存失敗・切替・初期化を検査し、非対応項目が送信されない。起動時のみ有効な値と生成ごとの値を利用者が識別できる。
- 検証suite・環境: Domain・Application・HTTP契約のNodeテスト、`npm run test:all`、`npm run test:all:links`、`npm run test:ui`、Windowsの表示スモークを実行する。必須テスト成功後に `npm run package:desktop` で標準配布物を更新する。実モデル比較は明示実行の統合検証で行う。
- リスク・停止条件: バージョンによる引数差、モデル固有の制約、外部管理設定の反映不能を検出したら該当項目の適用を停止し理由を表示する。既存設定の上書きや未検証の性能優位を既定変更の根拠にしない。
- 結果・未確認範囲: HTTP送信境界で内部専用の `context_size` を除外し、llama.cpp向けの `repetition_penalty` を公式表記 `repeat_penalty` に変換する。公式仕様では前者も別名として認められる。偽HTTPで両プロファイルの送信内容と入力の不変性を検査した。参照は [llama.cpp server仕様](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) と [KoboldCpp API仕様](https://koboldcpp.dev/api/kobold/) とする。固有項目のGUI追加、対応版・適用時点の全項目照合、実モデル検証は未完了。

#### 現行生成設定の棚卸し

2026-12-19 Windows x64で通常suite 3,163成功・5スキップ、リンク専用5成功、Electron同梱Node 3,163成功・5スキップ。GUI通常suiteと非表示Electron、ソース版・配布版の表示スモーク各417検査、標準配布ビルドが成功した。通常権限の非表示起動は終了コード2147483651で失敗し、必要権限で再実行した。実モデルによる生成と他OSの確認は未実施。

以下の初期値と入力範囲はAtaraxiaの現行設定・編集規則を示す。バックエンドの全対応範囲やモデルごとの推奨値を示すものではない。生成ごとの設定は次の要求に適用する。

| 保存キー | 型・編集範囲 | 初期値 | 適用先・時点 |
|---|---|---|---|
| `context_size` | 整数 1024～16384、刻み256 | 8192 | アプリの文脈予算。KoboldCppでは起動時の `--contextsize`。外部サーバーでは別途起動設定が必要 |
| `max_tokens` | 整数 1～16384 | 2048 | 両接続の生成要求 |
| `temperature` | 数値 0～2 | 1 | 両接続の生成要求 |
| `top_p` | 数値 0～1 | 0.95 | 両接続の生成要求 |
| `top_k` | 整数 0～200 | 64 | KoboldCpp、llama.cppの生成要求 |
| `presence_penalty`、`frequency_penalty` | 数値 −2～2 | 各0 | 両接続の生成要求。サーバー側の対応は版に依存 |
| `repetition_penalty` | 数値 0～2 | 1 | 生成要求。llama.cppでは `repeat_penalty` として送信 |
| `seed` | 整数 −1～2147483647 | −1 | KoboldCpp、llama.cppの生成要求 |
| `stop` | 文字列配列 | 空配列 | 両接続の生成要求 |

起動引数はKoboldCppの `startup_parameters` で編集し、起動時に適用する。モデル、ホスト、ポート、文脈サイズは専用設定から組み立て、重複する追加引数を拒否する。llama-serverの起動は外部管理で、現在は接続先とTokenizerをプロファイルで設定する。起動引数の対応版・型・既定値の照合とGUIでの構造化編集は今後の作業に残す。

### 資料レビューの範囲と判断

- [棚卸し](DOCUMENT_INVENTORY.json)の全件について、見出し、資料の冒頭、正本への参照、状態と記録時点を照合した。指示資料、利用案内、索引、要求、仕様、設計方針、設定・監査記録をそれぞれの責務に分類した。棚卸し自身と生成物・利用者データは対象外とした。
- [要求](REQUIREMENTS.md)の状態・優先度・受け入れ条件は変更せず、[仕様](SPECIFICATION.md)の対応表から有効な要求の動作へ到達できるようにした。JSONの形式と検証規則は[JSON構造カタログ](JSON_CONTRACTS.md)に集約し、仕様書から参照する。
- [設計方針](DESIGN_PRINCIPLES.md)とUIの実務指針は役割を分け、旧WPFと現行Electronの検証範囲を区別した。設計方針の規則と安定IDは保持した。
- 統合計画と移行台帳を現在状態の確認先とし、Core、GUI、対話フロントエンドの日時別記録を履歴へ分離した。個別作業記録、障害記録、知見、調査、第三者通知は元の証拠と適用範囲を保持した。同番号の改善IDは出典資料を併記して追跡する。
- 相対リンク、見出し、表、要求対応、ID、履歴の区分を資料契約で検査した。実行環境限定の証拠はローカルパスとして識別し、Git取得時に存在するリンクとして扱わない。動的参照と意味的重複は機械集計だけでは判定できないため、本文の責務と参照先を併せて確認した。

## 依存関係と実施順

優先項目0は既存のGUI検査を基準として先行する。全項目の移行完了を他の作業の開始条件にはせず、同等性を確認した単位から切り替える。

1. 現行状態を再監査し、古い計画の候補を解決済み・未完了・対象外に分類する。
2. 移行台帳と操作契約を更新し、実装すべき不足と検証だけが残る不足を分離する。
3. 通常権限のWindows配布版起動を先に確認し、GUI受け入れを妨げる環境・製品原因を切り分ける。
4. 要求とリスクに基づき、機能差、データ移行、外部プロセス経路を小さな縦切りで実装する。
5. Core実モデル測定とOS別CIを専用laneで実施し、結果を同じ計画の作業項目へ記録する。
6. 受け入れ済み単位に限り旧基盤を段階削除する。GUI成果物に影響する変更は必要suite成功後に標準`dist/`を更新する。
7. RAGは既存検索の棚卸しから始め、索引、検索、根拠付き回答、GUI、評価の順に検証する。依存関係を満たす作業から優先順位に従って着手する。
8. UI設計ガイドラインは共有資源の棚卸し、指針の文書化、監査手順、代表画面での改善検証の順に進める。既存GUI検査の移行完了を待たず、利用可能な検査を使う。
9. 資料整理はDOC-001からDOC-006の依存順に進める。製品実装の変更を開始条件にせず、資料間の矛盾が製品判断に及ぶ場合は該当範囲を保留する。
10. バックエンド設定のGUI拡張はDEV-010の棚卸しから開始し、共通設定と固有設定の適用境界を確認してから編集・保存経路を実装する。

## 進捗の記録規則

- 新しい未完了開発計画を別ファイルに増やさず、本資料へ作業項目を追加・更新する。
- 実装時期の指定がない開発依頼は、依頼範囲を作業キューへ登録する。依存関係を満たす項目を優先順位に従って実施し、時期未指定を理由に承認待ちへ置かない。別途必要な承認と停止条件は各項目に記録する。
- 個別作業の設計・検証証拠が詳細資料に必要な場合、その資料は根拠・履歴として保持し、未完了状態と次の作業は本資料へ要約する。
- 作業項目には状態、優先順位と理由、既存の要求ID／移行ID、対象・対象外、依存関係、現状、次の実行可能な作業、受け入れ条件、検証suite・環境、リスク・停止条件、検証結果、未確認範囲を記録する。
- 計画全体の承認後は、承認済み作業を依存・優先順に続けて実装し、通常の実装判断や項目間の移動で承認を取り直さない。ブロック項目は再開条件を残し、独立作業を継続する。計画外・要求変更・別承認境界を要する作業は承認済み項目と混ぜない。
- 進捗通知は開始・重要な原因判明・検証ゲート通過・阻害・完了の節目に絞る。ユーザーがGoalを求めた大きな計画ではGoalを全体成果に対応させ、全受け入れ条件が確認されるまで完了にしない。
- 要求や設計原則の変更は本計画へ書き込まず、それぞれの正本を更新する明示指示を要する。
- テスト・CI・GUI・実プロセス・配布物の結果は実施日時と実行環境を添えて記録し、古い記録を消さずに現在状態を追記で更新する。

### 作業項目の記録形式

```markdown
### 作業名
- 状態: 候補 / 承認済み / 実施中 / 保留 / 検証済み / 完了 / 対象外
- 優先順位と理由:
- 関連要求・移行ID:
- 対象 / 対象外:
- 依存項目:
- 現状と次の作業:
- 受け入れ条件:
- 検証suite・実行環境:
- リスク・停止条件:
- 結果・未確認範囲:
```

## 旧計画の扱い

次の資料は計画の経緯、実験値、実施結果を保存する履歴・根拠資料であり、現在の未完了作業の正本ではない。記載された残作業を継続する場合は、着手前に現状を再監査して本資料へ移す。

- Electron GUI: [`ELECTRON_GUI_IMPROVEMENT_PLAN.md`](ELECTRON_GUI_IMPROVEMENT_PLAN.md)、[`GUI_HEADLESS_VALIDATION_PLAN.md`](GUI_HEADLESS_VALIDATION_PLAN.md)
- Core: [`CORE_RELIABILITY_PLAN.md`](CORE_RELIABILITY_PLAN.md)、[`CORE_COMPLEX_QUERY_PLAN.md`](CORE_COMPLEX_QUERY_PLAN.md)、[`CORE_WORKFLOW_VALIDATION_PLAN.md`](CORE_WORKFLOW_VALIDATION_PLAN.md)
- Node移行・機能: [`NODEJS_MARKDOWN_MIGRATION_PLAN.md`](NODEJS_MARKDOWN_MIGRATION_PLAN.md)、[`MCP_STDIO_PLAN.md`](MCP_STDIO_PLAN.md)、[`MODEL_PARAMETER_PRESETS_PLAN.md`](MODEL_PARAMETER_PRESETS_PLAN.md)
- 2026-12-12～14の日付付き作業記録: [`tasks/`](tasks/) 内の各計画。作業当時の検証証拠を保管し、現行の合否はこの資料と移行台帳から判断する。

## 実施履歴

過去の状態と検証結果は[実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md)を参照する。
