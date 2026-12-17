# 統合開発計画

## 目的と正本

この資料をAtaraxiaの**唯一の未完了開発計画**とする。各作業の現状、優先順位、依存関係、受け入れ条件、未確認範囲をここで管理する。旧計画に残る作業候補はこの資料へ統合済みの履歴として扱い、進捗の正本にはしない。

製品要求の正本は [`REQUIREMENTS.md`](REQUIREMENTS.md)、動作仕様は [`SPECIFICATION.md`](SPECIFICATION.md)、設計原則は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) である。本計画はそれらを変更せず、既存要求を実装・検証する順序を定める。要求変更が必要になった場合は、既存の変更手続きに従い、本計画から要求を追加しない。

## 計画策定時の状態

過去計画と移行台帳には記録日時・実行環境の異なる記述がある。したがって、下記の未完了候補は着手時に現行ソース、テストカタログ、CI実行結果、実行可能な統合確認で再監査する。古い失敗記録を現在の失敗とみなさず、古い成功記録を現在の受け入れ根拠ともみなさない。

### 現在の進捗

| 優先項目 | 状態 | 現在の根拠・次の作業 |
|---|---|---|
| 0. 既存GUIテストの非表示実行への段階的移行 | 実施中 | 設定、プロジェクト・セッション操作、会話、モデル比較、プロンプト編集を共通検査へ移した。残る表示専用操作と実画面固有の検査を個別に照合する。 |
| 1. 現行状態の再監査と移行証跡 | 実施中 | crosswalk 392件はcovered 364・partial 13・retired 15・unreviewed 0。LTC-0001は子プロセス・ファイル・通信境界と変更パスの間接依存を検査し、実行時に組み立てる依存と旧基盤参照の監査を継続する。 |
| 2. Windows通常権限GUI受け入れ | 実施中 | 標準distのGUIプロセス自身が対話セッションの非昇格・中整合性であることを確認した。safeStorage、runtime、専用native pickerのファイル・フォルダー選択と取消が成功。2026-12-16のソース版・配布版GUI smokeは対話デスクトップで各416チェック成功。通常の実行環境では0x80000003で終了した記録がある。ユーザーによる独立した起動操作と実モデル接続は別途確認する。 |
| 3. 移行差分・実環境依存経路 | 実施中 | crosswalkの部分対応ケースに対するApplication・Domain・Platform・GUI契約の追加確認を継続する。REQ-016の設定読込、KoboldCpp設定編集、全設定初期化の保存・再起動後表示をWindows GUI smokeで確認した。その他の実環境依存経路は個別に検証する。 |
| 4. Core信頼性評価 | 実施中 | 決定的機械ヒントは開発集合86/86一致。12Bの計画・適用ケースは再測定で受入合格。独立保留集合は未確立。Coreの提案・正規化・完走・回答品質を分け、残るケースと独立保留集合を確認する。 |
| 5. OS別CIと旧基盤整理 | 実施中 | Windows/macOS/Linux・Node 22/24の6組をworkflowに定義。Windows Node 22とElectron同梱Node 24は各2,465件中2,460成功・5スキップ、リンク専用5件と旧PowerShell 392件成功。Electron Nodeの通常partitionは継承されたリンク許可を無効化する。公開最新run #7は旧commit 856cf8aの失敗で、macOS/Ubuntuは通常suite工程で失敗。現行差分のmacOS/Linux・remote CIと旧基盤の機能別削除監査が残る。 |

本計画の実施はユーザー承認済み。承認済み作業は依存順に進め、受け入れ条件・権限境界を越える変更は別途停止する。

### ローカル操作の権限昇格

ユーザーはローカルで完結する可逆かつ非破壊的な操作に必要な権限昇格を事前に許可している。テスト、ビルド、合成データの作成・清掃では、対象と所有範囲、副作用、復元方法を確認し、必要な操作だけ既存の実行許可機構で実行する。許可範囲内で同じ確認を繰り返さない。通常権限で実行できるテストは通常権限で実行する。外部送信、既存ユーザーデータの削除、他プロセスの停止、恒久的な権限拡大はこの許可に含まれない。実行許可機構が拒否した場合は拒否を尊重し、経路を変えて回避しない。詳細は [AGENTS.md](../AGENTS.md) に従う。

### 2026-12-16 ローカル実モデル評価

- Windows x64、KoboldCpp実行ファイルSHA-256 `7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9`。版文字列は取得できていない。seed 123、temperature 0.2、context 8192、max tokens 2048。通信は127.0.0.1の一時ポートに限定した。
- 12BモデルSHA-256 `8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b` の読み取り専用レビューは生提案・正規化ともreviewer、Core→Reviewer→Reporter完走、回答条件成功。初回は未作成の状態ファイルを要求して失敗し、評価ハーネスを修正した。[成功証拠](../runtime/koboldcpp/measurements/intent-measurements-read-only-review-benchmark-8cfe39c9-2026-12-15T21-10-39.605Z-6d3946f2-3a68-4ddd-abfc-2c64468df69c.json)
- 同12Bの複合2件は生提案2/2一致、完走1/2、回答条件0/2。レビュー計画の回帰テスト提案が欠け、適用ケースでは成果物数検査が失敗した。[測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-15T21-12-53.994Z-373c602c-bffc-4ce9-b12d-a4c61b2bdd26.json)
- E4BモデルSHA-256 `a4c4177f9fd7e3f56522675afb742f079a53f9226195b7db5e9888c872f053da` でも複合2件の生提案は2/2一致、回答条件0/2。[比較証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-20-41.849Z-c649c2c6-2f3e-40ad-b90f-671f4f79d42f.json)
- 現行版では修正・作成の操作判定、要求パスと基準ハッシュのスキーマ対応、全置換の再試行指示を追加した。E4Bの適用ケースはCore→Improver→Executor→Verifier→Reporterまで到達したが、回答条件は不合格。生成テストのimport先と実ファイル名の不一致があり、Verifierも必要な基準証拠を満たさず未完了とした。[現行測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-39-44.738Z-81d1ffc8-8a47-42f4-b342-1e004f255a55.json)
- 測定プロセス停止と最終測定の一時領域削除を確認した。初期の2回の削除失敗は所有マーカーと再解析ポイントを検査して回収し、一時的な使用中エラーの限定再試行を追加した。少数の開発ケースから一般的な成功率は推定しない。独立保留集合、複合回答の品質、意味検証は未達とする。
- 最終検証は通常suite 447 files / 2485 tests（2480成功、5 skipped、失敗0）、リンク専用5件成功。Windows x64 / Electron 45.6.1のsource・標準配布GUI smokeは各415 checks成功。`ATARAXIA_PACKAGE_OVERWRITE=1 npm run package:desktop`で標準配布先を更新した。
- 合成Python fixtureのハイフン付きファイル名は通常のimportと整合しないため、`discount_pricing.py`へ変更し、回帰テストのimport先も検査するようにした。新しい集合でE4B適用ケースはロール列一致・全工程完走、回答条件不合格。Verifierの`request-criterion-1`証拠欠落を拒否した。[新しい測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-48-09.317Z-210313c6-1906-4c48-b34b-85c29f1b6403.json)。旧集合の結果と混合しない。
- 合成評価の更新後、通常suite 2486件（2481成功、5 skipped、失敗0）とリンク専用5件が成功した。配布済み実行コードは変更していない。
- 12Bの開発用`free-007`を同一seedで2回測定した。生提案・正規化・実行列は2/2一致し、両方完走した。回答は熱伝導の説明を含むが、同じ温度という条件を明示せず回答gateは0/2。独立標本の成績として扱わない。[反復測定証拠](../runtime/koboldcpp/measurements/intent-measurements-core-workflow-free-judgment-challenge-2026-12-8cfe39c9-2026-12-15T21-51-36.880Z-797a488e-87e3-4e8d-ad66-b9dacd6d89ba.json)
- Verifierが成功を主張して証拠IDを欠く場合、モデルへ不足IDを返して再試行するよう修正した。合成評価器は中間変数を使う計算・テストと未実行の受動表現を検査できるようにした。E4B、seed 123で修正ケースを再実行し、生提案・正規化・実行列・全工程・回答条件が各1/1成功。両ファイルの内容とハッシュ、Verifier証拠を保存し、テストコマンドは未実行。[成功証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-58-55.179Z-5d500f6a-131b-470e-b1b2-0e87bbcc60ff.json)。以前の不合格記録は変更していない。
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

## 優先順位と受け入れ条件

### 0. 既存GUIテストの非表示実行への段階的移行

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

### 1. 現行状態の再監査と移行証跡の整理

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

- 移行監査で見つかったユーザー可視機能・データ保持・安全境界の差を、既存要求と影響リスクから順序付ける。
- Project／Session・会話の実利用者データ経路、native picker、KoboldCpp実バイナリ／実モデル経路は、合成データの検証と別の明示実行laneで評価する。
- MCP stdio、設定・生成プリセット、Markdown描画などの既存計画に未完了項目が残るか再監査し、残る場合はこの統合計画の該当項目へ移す。
- **受け入れ:** 各差分に対応要求、ユーザー操作、保存・副作用の不変条件、担当suiteが明記され、通常テストと必要な統合確認が通過する。実環境で確認できない部分は未確認として記録する。

### 4. Coreの限定された信頼性評価

- `CORE_RELIABILITY_PLAN.md`と`CORE_COMPLEX_QUERY_PLAN.md`に蓄積された測定を、固定合成ケース、独立ケース、モデル反復、全工程E2Eに分けて再集計する。
- 実行環境で可能なら、異なる意図・分野・言語の独立レビュー済みケースを保留集合で測定し、生提案、正規化後の列、全工程完走、Reporter回答の品質を分けて記録する。
- モデル・ローカル通信・実行許可に依存するケースは、通常suiteへ混ぜず、実行前提・期限・終了処理を持つ明示laneにする。
- **受け入れ:** ケース単位の入力条件、モデル識別情報、成果物・Verifier証拠・Reporter回答が追跡可能で、失敗・中断・未実行が成功と混同されない。有限標本から普遍的な正確性や成功率を主張しない。

### 5. OS別CIと旧PowerShell／WPF経路の整理

- Windows/macOS/Linux、Node 22/24の既存CI matrixの最新実行を確認し、OS・実行lane別に成功・失敗・未実行を記録する。
- 実OS GUI、native picker、実モデル、署名・installerはNode matrixの成功とは分けて評価する。
- 旧PowerShell／WPFのコード、CLI、テスト、資料、CI参照を機能単位で棚卸しし、置換済みの責務だけを削除候補とする。
- **受け入れ:** 対応OSごとの根拠が取得され、未実行環境を合格扱いにしない。削除単位は置換先、参照の消失、回帰確認、復旧方法を示し、未移行責務を保持する。

## 依存関係と実施順

優先項目0は既存のGUI検査を基準として先行する。全項目の移行完了を他の作業の開始条件にはせず、同等性を確認した単位から切り替える。

1. 現行状態を再監査し、古い計画の候補を解決済み・未完了・対象外に分類する。
2. 移行台帳と操作契約を更新し、実装すべき不足と検証だけが残る不足を分離する。
3. 通常権限のWindows配布版起動を先に確認し、GUI受け入れを妨げる環境・製品原因を切り分ける。
4. 要求とリスクに基づき、機能差、データ移行、外部プロセス経路を小さな縦切りで実装する。
5. Core実モデル測定とOS別CIを専用laneで実施し、結果を同じ計画の作業項目へ記録する。
6. 受け入れ済み単位に限り旧基盤を段階削除する。GUI成果物に影響する変更は必要suite成功後に標準`dist/`を更新する。

## 進捗の記録規則

- 新しい未完了開発計画を別ファイルに増やさず、本資料へ作業項目を追加・更新する。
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
- 2026-12-16にローカル実行ファイルとE4Bモデルを指定して全2ケースを再評価した。PowerShellのnpm引数転送ではCLI引数が欠落したため、同じ専用runnerへ直接引数を渡して実行した。生提案・正規化・実行列・全工程は2/2、回答と成果物のシナリオ判定は0/2。`review-to-improve` は原本を保ち未適用案を回答したがシナリオ契約を満たさず、`review-to-apply` は2ファイルを生成したものの評価器の検証証拠・回答条件を満たさなかった。ランタイムエラーはなく、KoboldCpp停止と所有GUID一時作業域の削除も成功した。[測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T23-40-02.807Z-44d427ff-fcb3-443a-b665-ee6c668d02d9.json)。LTC-0342・0343はpartialを維持する。
- 同条件で12Bモデルも実行した。生提案2/2一致だが正規化・実行列・完走は1/2、回答条件0/2。計画ケースでは回帰テストの提案が出ず、適用ケースは`VERIFIER_CRITERION_EVIDENCE_MISSING`でVerifier後に停止した。プロセス停止と所有GUID一時作業域削除は成功した。[比較測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-15T23-45-37.423Z-a9bb6102-4075-4f81-8331-20c67b97b119.json)。
- LTC-0342・0343の評価器を理由ID付きの詳細判定へ変更し、測定artifact保存時に理由配列も再計算して一致を要求する。さらにVerifierの検証拒否診断へ限定した検証コード・criterion IDを渡し、runnerがケース別artifactへ本文なしで記録する。仕様書へ診断イベントの保存範囲を明記した。通常suite 450 files / 2,512 tests（2,507成功、5 skipped、失敗0）、リンク専用5件成功。E4Bは完走2/2・受入0/2で、計画ケースは`improvement.regression_test_proposal_missing`と`report.priority_order_missing`、適用ケースは`application.regression_assertion_invalid`。[E4B診断証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T23-52-45.436Z-07370937-81a4-4c80-b201-db4dab77311f.json)。12B全2ケースは完走1/2・受入0/2で、計画ケースは回帰テスト案・優先順・テスト計画が不足し、適用ケースは`VERIFIER_CRITERION_EVIDENCE_MISSING`で停止した。[12B全ケース証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-15T23-55-30.906Z-9c63e522-7e34-4646-81fd-671703fa7b4b.json)。失敗条件IDが実行時判定と保存時の再計算で一致し、Verifierの再試行依頼にcriterion IDが含まれることもテストで固定した。TDD・全通常suite・リンクsuiteを通過した。Windows x64 / Electron 45.6.1の標準配布先も上書き更新した。
- 12B適用ケースを診断付きで再実行し、Verifier拒否2回の各々に`request-criterion-1`と`invalid-evidence`、`VERIFIER_CRITERION_EVIDENCE_MISSING`を保存した。拒否後にworkflowが停止したこと、測定artifactの判定とロール履歴が一致すること、KoboldCpp停止・所有GUID作業域削除も確認した。[Verifier拒否証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T00-06-17.401Z-dccc6356-f9c6-4a78-95f2-93c2408d0520.json)。`role-execution-application`とworkflowの合成テストで、required criteriaのID・説明入力、拒否後の再試行本文、修正後の成功条件、本文なしの検証拒否診断を照合した。次は実モデルが同じIDを再拒否する原因を、合成応答の再現と実行記録で調べ、Verifier入力契約・再試行回数・回復経路のどれを修正するか判断する。LTC-0342・0343はpartialのままとする。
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
- 通常suiteは449ファイル・2,496件（2,491成功、5スキップ、失敗0）、リンク専用5件成功。127.0.0.1限定のプロセスsmokeとE4Bの合成レビュー修正E2E 1/1が成功し、プロセスと作業域の終了を確認した。[測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T22-44-31.523Z-537a098e-7800-4972-901e-a73b480f7418.json)。Windows x64のソース版・配布版GUI smokeは各415チェック成功し、標準distを更新した。旧GUIの有効化補償の全経路照合は継続する。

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
- Reporterの改善計画回答は修正案と回帰テスト案を正しい順に列挙していたが、「まず」などの語を含まないため評価器が不合格にしていた。語句の有無ではなく修正案節での順序を検証するよう変更し、単体テストを追加した。12Bの `review-to-improve` は完走・受入1/1。証拠は[成功測定](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T00-37-46.948Z-a487027a-cb88-46ac-b872-8103065b48e0.json)。
- `review-to-apply` は12Bで1回再実行したが、Executorの構造化出力契約拒否がattempt 0〜3で続き、全工程未完了。KoboldCpp停止と所有GUID作業域削除は成功した。これは不合格として記録し、LTC-0343はpartialを維持する。[適用ケース診断](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T00-40-39.892Z-820ad92e-590a-4f3f-bf13-7821134d65b2.json)。実モデルでExecutor拒否の詳細を再現・診断することが再開条件。
- 検証段階と限定エラーコードを本文なしで記録するよう変更した。12B適用ケースを1024 tokenと4096 tokenで再診断したところ、`model_response`段階のJSON不正と`workflow_policy`段階の拒否が混在した。4096 token上限だけでは安定しなかった。新しい固定検証コード記録を有効にした実モデル再実行が必要。
- 固定コードの記録を有効にした4096 token・再試行3回の実行では、JSON不正3回、`ARTIFACT_CHANGE_COUNT_INVALID` 1回を観測した。拒否コードに合わせて必須artifact pathを一度ずつ返す再試行指示を追加したが、次の12B実行もJSON不正3回と変更数不一致1回で未完了だった。プロセス停止・所有GUID作業域削除は成功。単一の失敗測定から広く一般化せず、LTC-0343はpartialを維持する。[再試行後の診断](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T01-13-30.277Z-ecf138a9-81bc-4b6f-b156-12c7629e1c25.json)。
- 通常suiteは450ファイル・2,515件（2,510成功、5スキップ、失敗0）、リンク専用suiteは4ファイル・5件成功。Windows x64 / Electron 45.6.1の標準出力先 `dist/electron-windows-x64/Ataraxia-win32-x64` を、公式runtime取得の許可後に上書き更新した。新しい配布階層は作成していない。
- Executor向け必須パス再試行指示とLTC-0001監査を含む最新suiteは、通常450ファイル・2,517件（2,512成功、5スキップ、失敗0）、リンク4ファイル・5件成功。Windows x64 / Electron 45.6.1の標準配布先のみを最新化した。
- 12B `review-to-improve` の成功実測（1/1）に基づき、LTC-0342をcoveredへ更新した。固定ケースの完走・原本保持・未適用計画の採点合格を示す単一runの証拠であり、他モデルや反復の成功率は示さない。LTC-0343は実モデル適用ケースが未完了のためpartialを維持する。
- 12B `review-to-apply` を同条件で再実行し、Core生提案・正規化列・実行列、全工程、回答、実ファイル・回帰アサーション、Verifier検査が各1/1受入合格した。再試行拒否は本文なしで `MODEL_RESPONSE_INVALID_JSON`、`WORKSPACE_PATCH_INVALID`、`VERIFIER_CRITERION_EVIDENCE_MISSING` と段階を記録し、KoboldCpp停止とGUID所有作業域削除も成功した。[適用成功証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-16T01-37-41.760Z-f562b3a8-28ca-4297-9406-2eb7bf6d9b35.json)。固定した適用ケースの単一runとしてLTC-0343をcoveredへ更新した。一般的な成功率や他の依頼への汎化は主張しない。
- 同じ2ケースのE4B測定は当初0/2受入となった。artifact監査で、適用ケースの変数を使うPython `assert` と日本語受動態の変更報告を評価器が誤って拒否したと判明。再現テストを追加して評価器を修正し、保存済みartifactの再評価で適用ケースだけ合格することを確認した後、モデルを再測定した。最新runは生提案・正規化・実行列・全工程2/2、回答受入1/2。計画ケースは回帰テスト案不足で不合格、適用ケースは合格。KoboldCpp停止とGUID所有作業域削除も成功した。[修正後E4B証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-16T01-51-09.564Z-f8f893f0-32e1-4041-826e-e40f674bc0fc.json)。別の依頼や一般的成功率への汎化は主張しない。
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
- 再測定は生提案・正規化・実行列・全工程・回答受入が各1/1成功。整数除算の修正と200/10の回帰アサーションの実体、Verifierの成功、Reporterの説明、外部コマンド未実行、プロセス終了・所有作業域削除を確認した。[測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T00-07-43.822Z-e311cfb8-6e7e-4acb-ba48-682892bf485c.json)
- 12Bの単一開発ケースの結果であり、独立保留集合や他モデルへの一般化は未確認。通常Node 2,636成功・5スキップ、リンク専用5成功、GUI一式とWindows x64配布ビルド・配布GUIスモークが成功した。

### 2026-12-17 実測証跡による移行項目の再照合

- LTC-0057・0062・0090・0091をcoveredへ更新した。名前付きベンチマーク選択、モデルと実行ファイルのハッシュ、生成条件・seed・所要時間、Core提案と実行列、Verifier根拠、Reporter回答、成果物の内容とハッシュを[実測結果](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T00-07-43.822Z-e311cfb8-6e7e-4acb-ba48-682892bf485c.json)と照合した。12Bのreview-to-apply 1件に限る。全ケースの成功率は未評価。

- LTC-0092をcoveredへ更新した。検証条件を満たさなかった[実測結果](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-a4c4177f-2026-12-15T21-39-44.738Z-81d1ffc8-8a47-42f4-b342-1e004f255a55.json)で失敗状態、全ロール結果、Reporterの未完了回答、プロセス停止と作業域削除を確認した。

### 2026-12-17 日本語引継ぎレビューの検証準備

- LTC-0341の旧依頼を使う専用ベンチマークと、原本保持・Reviewer→Reporter順・二つの解釈と未確定性を検査する評価器を追加した。単体テストは成功。実モデル評価は別途許可待ちで、partialを維持する。
- 通常suite 2,638成功・5スキップ、リンク専用5成功。今回の変更はテスト・資料のみで、GUI配布物は変更していない。

- LTC-0060は[算術の実モデル実測](../runtime/koboldcpp/measurements/workflow-e2e-implicit-information-049276F4-seed42-20261204T180602Z-215db1cf4948413e87e58653028ce8d0.json)でCore→Researcher→Reporterと日本語の加算理由を照合し、coveredへ更新した。

- LTC-0341は[引継ぎレビュー実測](../runtime/koboldcpp/measurements/workflow-e2e-document-review-8CFE39C9-seed42-20261202T025834Z-6c25f7b33f04435d98689e4fb7eab361.json)を現行評価器で再照合した。原本内容とSHA256、Reviewer→Reporter、曖昧さと未確定性、無変更の回答が一致したためcoveredへ更新した。

- 再監査でLTC-0060・0341の実測は旧PowerShell経路と判明したためpartialに戻した。現行評価器による回答の再採点は成功。Node版runnerの実モデル完走を別途確認する。

- LTC-0092は採点失敗とワークフロー途中失敗を区別してpartialに戻した。途中失敗時の部分ロール保存は合成テスト済みで、実モデル経路は未確認。

- LTC-0060は旧依頼の専用ベンチマークを追加し、Researcher→Reporter、作業領域無変更、コマンド未実行、日本語の説明を検査する。実モデル評価は未実施のためpartialを維持する。
- 3シナリオの保存時再採点と改変拒否を検証した。通常suite 2,644成功・5スキップ、リンク専用5成功。GUI配布対象の変更はない。

### 2026-12-17 Node実モデル評価の照合

- LTC-0060は[算術](../runtime/koboldcpp/measurements/intent-measurements-implicit-information-benchmark-8cfe39c9-2026-12-17T00-57-53.254Z-b2b3279d-f708-4df3-9c8d-16def8958d97.json)、LTC-0340は[承認期限レビュー](../runtime/koboldcpp/measurements/intent-measurements-read-only-review-benchmark-8cfe39c9-2026-12-17T00-59-06.307Z-3af31e5d-8161-4d51-a6a1-ae74ece492f3.json)、LTC-0341は[引継ぎレビュー](../runtime/koboldcpp/measurements/intent-measurements-handoff-review-benchmark-8cfe39c9-2026-12-17T00-56-51.443Z-c74d301d-6308-444c-a97d-adad255c8d28.json)でNode版の全工程と回答を確認した。
- LTC-0344・0345は[コマンド評価](../runtime/koboldcpp/measurements/intent-measurements-command-workflow-benchmark-8cfe39c9-2026-12-17T00-43-34.150Z-01226799-23dc-4781-ab8d-3ad0e496cf6d.json)で許可コマンド、実行結果、成果物、Verifier、Reporter、高優先度設定を照合した。各評価は12B、seed 123、温度0.2の各1ケースで、プロセス終了と所有作業域の削除を確認した。
- レビュー所見の英語が日本語回答を上書きする経路と、自然な未定義・無変更表現を採点できない問題を修正した。LTC-0346は[実測](../runtime/koboldcpp/measurements/intent-measurements-security-workflow-live-benchmark-8cfe39c9-2026-12-17T01-00-35.015Z-88e9fdd2-24d8-40cc-a80b-9447a22d82e1.json)で観測根拠の検証を通過できず、partialを維持する。再開時は拒否された所見の根拠・リスク水準・入力証拠を合成再現し、検証条件を維持して再測定する。
- LTC-0089はコマンド評価の成功時とセキュリティ評価の失敗時に、所有作業域の削除とプロセス終了を確認したためcoveredへ更新した。通常Node 2,648成功・5スキップ、リンク専用5成功、GUI非表示統合、Windows x64 / Electron 45.6.1標準配布更新、ソース版・配布版GUI各416チェックが成功した。
- LTC-0346は提示されたコードブロックも実装証拠として検査し、実在する引用による要求元の確認と自然な内包表現の採点を追加した。観測所見、リスク、対処、未確認事項、回答、無変更を[再測定](../runtime/koboldcpp/measurements/intent-measurements-security-workflow-live-benchmark-8cfe39c9-2026-12-17T01-17-38.982Z-cb7c8249-66ca-4c37-b92a-2cdd1e7148b7.json)で確認し、coveredへ更新した。開発集合の陽性1件に限定する。
- LTC-0055は英日5対照の静的契約、全件を実行する行列、保存時の再採点を追加した。[全件測定](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T01-30-53.547Z-8bb70d44-e206-4840-8785-b8b7aa70478d.json)は5件実行、2件合格、3件不合格。静的な対照と計測経路をcoveredとし、モデル品質の全件合格は未達とする。英語の証拠内の計画語による余分なPlanner、陽性の根拠検証、共用端末の所見不足を次の調査対象とする。
- 証拠内の「We plan to」を計画依頼と誤認する分類を修正した。[再測定](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T01-38-15.068Z-05a12892-383d-4159-97c9-ec14cd9bbef7.json)は3/5合格。報告済み挙動の指示を追加した試行は[2/5](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T01-44-40.165Z-dc01a762-78d1-4381-b343-92dc9548366c.json)となり、指示追加を取り消した。日本語の陽性例の根拠検証と共用端末の対処不足が残る。
- 最終検証で通常Node 2,651成功・5スキップ、リンク専用5成功、GUI非表示統合とWindows x64標準配布更新、ソース版・配布版GUI各416チェックが成功した。統合計画全体は未完了。

### 2026-12-17 セキュリティレビューの拒否理由の追跡

- レビューとReporterの拒否を、入力本文を含まない固定識別子で記録する。コード記法の検査は引用・所見・条件・要約・操作のどこで失敗したかを区別し、再試行時に該当箇所の修正指示を渡す。拒否条件は維持した。
- [5件の再測定](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T02-05-00.575Z-8616e16d-ade5-4f9f-9ab0-a5bb04437852.json)は3/5成功。日本語の正例は引用、共有端末の正例はReporterの所見記載で拒否された。
- 日本語の正例は引用と操作の書式に個別の修正指示を追加した後も[再測定](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T02-18-34.661Z-4db8b1ce-038f-42a1-9a3c-f5a8103b3a7b.json)で引用と操作書式の拒否を交互に繰り返した。12B、seed 123、温度0.2。プロセス停止と所有作業域削除を確認した。検証条件を維持して原因を調査する。
- 通常Node 2,653成功・5スキップ、リンク専用5成功、GUI非表示統合が成功。Windows x64 / Electron 45.6.1の標準配布先を更新し、ソース版・配布版GUI各416チェックが成功した。実モデル品質と統合計画全体は未完了。

### 2026-12-17 レビュー証拠の原文参照と対処の具体化

- 提示資料の行から上限付きの原文候補を作り、レビューは候補IDを引用できる。保存前に同じ入力の原文へ解決し、未知IDと架空引用を拒否する。操作の単独識別子に付いた片側のバッククォートを除去し、未完のコードブロックは拒否する。
- 直接示されたコマンド処理と未確認の認可条件を区別する。報告済みの共有端末セッション残存には終了・再認証の対処を補い、直接パス読取には正規化と内包確認を明記する。代替回答は具体的な内包対処を優先する。
- [5件測定](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T02-48-18.854Z-c91a2c77-7433-4a67-a982-534f40e77fce.json)は2/5成功。日本語のコマンド処理は観測条件・未裏付け攻撃面の検証で失敗した。共有端末は必要所見の一部が不足した。全件成功は未達。
- 対処補足後の[パス読取1件](../runtime/koboldcpp/measurements/intent-measurements-security-review-live-matrix-8cfe39c9-2026-12-17T03-04-30.327Z-10e83b6a-31d6-427d-ae2b-81b3198c4a10.json)は12B・seed 123・温度0.2で全工程と回答条件に合格した。プロセス停止と所有作業域削除を確認した。全件の再合格は未確認。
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
- [12B実測](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T05-03-11.831Z-e8a5c6f2-a607-406c-8ed6-c85357c0f31e.json)でVerifier直前に意図的な障害を注入し、Core・Improver・Executorの結果、作業成果物、未完了状態、プロセス停止、作業域削除を確認した。評価結果のfailは注入した障害による想定結果。自然発生するすべての障害経路の網羅を意味しない。
- 通常Node 2,679成功・5スキップ、リンク専用5成功。評価ランナー・テスト・資料の変更で、GUI配布対象の変更はない。

### 2026-12-17 複雑なワークフローの実モデル検証

- LTC-0088の旧移行計画・データ取込を現行ランナーの独立ケースへ移した。全ロール順、成果物構造、監査水準、回答、必須内容を検査し、保存時に再採点する。
- [移行計画](../runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T05-17-35.729Z-2855f7ad-5910-4f90-a92e-9314a9932151.json)と[データ取込](../runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T05-20-18.359Z-e097b73f-f7d5-4d13-9f7e-0d888d2f34b0.json)で全ロールと最終回答を確認した。移行計画は影響評価の記述不足、両ケースは実装資料不足の明示不足で採点不合格。partialを維持し、内容生成を改善して再評価する。
- 実測で発見した日本語の節ごとの箇条書き数、ファイル作成指示、節範囲の解析を修正した。証拠限定回答では検証済み見出し順を保持する。
- 通常Node 2,686成功・5スキップ、リンク専用5成功、GUI suite成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版スモーク各416検査成功。

### 2026-12-17 複数文の依頼条件の検証

- Executorの実プロンプトで要求内容と先行評価を各節に対応付け、資料不足を明示するよう指示を強化した。検証条件を日本語の文単位に分け、引用とコード内の句点は保持する。
- [12B再実測](../runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T05-40-06.399Z-e8a57dd8-16f0-4d6c-ab7a-c69216c8f2df.json)では全ロール完走後も移行計画の影響評価と資料不足の記載が不足した。Verifierの肯定は意味上の充足を保証しない。LTC-0088はpartialを維持する。
- 通常Node 2,689成功・5スキップ、リンク専用5成功、GUI suite成功。Windows x64 / Electron 45.6.1標準配布先を更新し、ソース版・配布版スモーク各416検査成功。

### 2026-12-17 複雑な実測の影響評価と未確認事項

- LTC-0088の評価器は影響評価が一項目だけでも合格可能だった。依頼ごとの影響評価対象と、成果物の最終節における実装資料不足の明示を別々に検査する回帰テストを追加した。
- 検査は日本語・英語の記述を対象とする。語句の存在だけでは評価の妥当性を保証できないため、成果物の意味上の未達は引き続き実測で確認する。LTC-0088はpartialを維持する。
- 通常Node 2,690成功・5スキップ、リンク専用5成功。保存済み移行計画の実測を再採点し、実装資料不足・未確認事項・移行内容の不足を検出した。新しい実モデル実行は行っていない。

### 2026-12-17 生成基準と構造化検証の実測

- Executorへ依頼・制約・計画の基準を個別に渡し、先行ロールの所見と成果物の各節を照合する指示を追加した。Verifierの応答スキーマは基準IDごとの根拠を要求し、既存の証拠一覧に変換する。根拠の内容検査は引き続き必要。
- 大きなtokenizer応答でコンテキスト判定前に失敗する経路に対し、応答上限を1 MiBへ変更した。明示上限の拒否も合成テストで確認した。実測の応答本文は保存していないため、上限超過の内訳は未確認。
- [12B再実測](../runtime/koboldcpp/measurements/intent-measurements-complex-workflow-benchmark-8cfe39c9-2026-12-17T06-14-28.102Z-a7613df8-0991-4036-b150-a166503608f7.json)では両ケースが全ロールを完走した。移行は影響内容・資料不足、取込は資料不足の明示が未達。移行のReporterは監査ラベルの再試行も失敗した。LTC-0088はpartialを維持する。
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

- 許可された同一のreview-to-apply 1件を127.0.0.1:5001で再測定した。12B・seed 123・温度0.2で、生提案・正規化・実行列・完走・回答条件は各1/1成功。[測定証拠](../runtime/koboldcpp/measurements/intent-measurements-review-improvement-benchmark-8cfe39c9-2026-12-17T10-07-25.475Z-e3aa5684-3129-4212-a0fd-59d13d3208d8.json)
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
