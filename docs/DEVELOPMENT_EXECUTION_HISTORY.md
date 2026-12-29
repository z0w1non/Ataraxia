# 開発計画の実施履歴

<a id="dev-390"></a>
### 2026-12-30 DEV-390 複合依頼の工程選択の改善

完了。レビュー、検証、影響評価の責務説明を明確化し、生成するロールIDから表示名を復元する。宣言された依存順を決定的に整え、循環や未知IDは引き続き検査する。開発用と確認用を分けて候補を比較した。詳細は[Core評価記録](CORE_RELIABILITY_HISTORY.md#2026-12-30-工程選択の追加比較)を参照。

5モデルの確認用では工程列の完全一致が7/40から10/40になった。Phiでは低下し、別seedでも一貫した改善は確認できなかった。追加の再点検、生成順、例示、位置指定、低温度は採用しなかった。意味的な工程選択の精度は引き続き限定的である。

Windows x64の通常検証5,276件成功・7件スキップ、リンク検査、非表示GUI検証とElectron 45.6.1配布ビルドが成功した。配布版の可視スモークは会話文脈の復元判定で失敗し、全体の成功は未確認。Coreの合成評価と画面検証は別に扱う。

選択条件は優先度2、先行作業なし、モデル評価と開発検証。

<a id="dev-389"></a>
### 2026-12-30 DEV-389 依頼に応じた回答検査と部分修復

完了。Coreの解釈で会話と複合作業の工程を選び、ロールの生成方針を適用する。回答の内容、話者、書式、制約を個別に検査し、合格区間を保持して失敗箇所を修復する。役柄のみの回答は原文と履歴を直接検査し、要件の再生成による混入を抑える。未解決時は成功としない。

Windows x64の通常検証は5,257件成功・7件スキップ、リンク7件、GUI単体1,606件と非表示GUI、Electron 45.6.1のx64配布ビルドが成功した。配布版の可視スモークは設定表示、回答保存、候補のフォーカス復帰の確認で失敗した。

5モデルの役柄書式4件ずつをseed 123で評価した段階では、Qwen 2件、Gemma 0件、Phi 2件、Llama 0件、Mistral 2件が適合した。記録は `runtime/core-multiseed-dda1a46b-c780-4cbe-8bed-ec436f518b3a.jsonl`。その後の検査指示の修正をGemmaとLlamaの各1件で確認し、Gemmaは適合、Llamaは部分修復で未解決だった。記録は `runtime/core-multiseed-7b0a66d4-e7d0-4b0d-96d7-52ba23d7d165.jsonl`。意味と書式の適合は全モデルで保証できない。

選択条件は優先度2、先行作業なし、モデル評価、Windows GUI、開発検証。

<a id="dev-384"></a>
### 2026-12-29 DEV-384 会話テンプレートの入力互換性改善

完了。ローカルKoboldCppのsystem指示反映を合成入力で確認し、無視される場合だけ発話へ組み込む。生成と予算計算に同じ変換を適用する。指示の優先順位は発話へ組み込んだ場合に保持できない。判定不能時は元の要求を使用する。

Mistralの合成指示6件の完全一致は変換前0件、変換後4件だった。5モデル各10件の役柄書式はQwen 4件、Gemma 6件、Phi 1件、Llama 2件、Mistral 2件で、前回から改善しなかった。例示記号の模倣が生じたプロンプト変更は採用しなかった。測定台帳は `runtime/core-multiseed-37a60ee3-413e-48d9-aae0-f046aeca03d3.jsonl`。

Windows x64で通常5,189件成功・7件スキップ、リンク7件、GUI単体1,586件と非表示GUI、Electron 45.6.1の配布ビルドと配布版スモークが成功した。既存配布先が使用中のため日時付き出力先へビルドした。

選択条件は優先度4、先行作業なし、モデル評価と開発検証。

<a id="dev-383"></a>
### 2026-12-29 DEV-383 設定入力と表示サンプルの改善

完了。

管理保存先、メディア計画、歌唱譜、送信内容を項目単位で編集できるようにした。詳細編集と保存時検証を維持し、表示設定に合成会話の即時サンプルを追加した。

Windows x64で全体5,173件成功・7件スキップ、リンク7件、GUI、表示版と配布版のスモーク、Electron 45.6.1の配布ビルドが成功した。記録は runtime/plan-settings-stable-* と runtime/plan-settings-383-packaged-visible.log。

選択条件は優先度4、先行作業なし、Windows GUIと開発検証。


<a id="dev-382"></a>
### 2026-12-29 DEV-382 履歴と共通条件を使う役柄回答の改善

完了。

Coreの工程ロールを提示カタログに限定した。役柄と共通条件がある回答では、書式を構造化して検証し、台詞と地の文へ適用する。書式解釈が不正な場合は共通条件を保持した通常回答へ戻す。履歴、口調、区切り、条件の優先関係を含む合成ケースを追加した。

5モデル各10件の書式適合は変更前13/50、最終版15/50だった。Qwenの話者と口調、Phiの書式には問題が残る。書式検査は意味と口調を採点しない。条件と台帳は[Core評価の実施履歴](CORE_RELIABILITY_HISTORY.md#2026-12-29-役柄と共通条件の書式評価)を参照。

Windows x64で全体5,173件成功・7件スキップ、リンク7件、GUI 1,584件と非表示操作が成功した。Electron 45.6.1のx64配布ビルドと配布版スモークが成功した。並行編集による途中の検査不一致は、更新後の再実行で解消した。

選択条件は優先度4、先行作業なし、モデル評価と開発検証を使用する。

<a id="dev-381"></a>
### 2026-12-29 DEV-381 メディア生成設定の分類整理

完了。

メディア生成を独立した設定項目へ移し、実行環境、モデル管理、画像、動画、音声、メディア管理、自動生成に分類した。検索と会話からの移動先を更新し、子項目の選択と未保存入力の保持を画面で確認した。

Windows x64で通常5,163件成功・7件スキップ、リンク7件、GUI単体1,580件と非表示操作を確認した。Electron 45.6.1のx64配布ビルドと配布版設定スモークが成功した。

表示版の英語スモークでメディア生成タブの期待順序の欠落を検出し、修正した。設定タブの全キーと画面順序の一致を回帰検査に追加した。Windows全体5,165件成功・7件スキップ、リンク、GUI、表示版、x64配布ビルドと配布版スモークが成功した。記録は `runtime/plan-locale-fix-*.log`。

選択条件は優先度4、先行作業なし、開発検証とWindows GUIを使用する。

<a id="dev-379"></a>
### 2026-12-29 DEV-379 GUIからのモデル取得と用途別推薦

完了。

モデル管理に用途・系列・配布区分・容量・GPU世代の絞り込みを統合した。空きVRAM、RAM、コンテキスト長、KVキャッシュと実行時余裕から量子化候補と理由を表示する。GPU世代だけで動作を保証せず、未検出時にも軽量候補と手動選択を利用できる。

任意の Hugging Face GGUF は公開情報から固定版を確認し、容量、保存先、配布元、利用条件、派生元を取得前に表示する。取得の進捗・取消・所有マーカー付き部分ファイルからの再開、範囲応答と指紋の検査、重複防止を共通経路で扱う。既存の接続設定を保持し、ハッシュ不明時は未検証と表示する。認証や利用条件への同意は代行しない。

公開固定版169ファイル、68リポジトリの容量と LFS SHA-256 を照合した。系列ごとに公式モデル由来と無検閲系派生を区別し、軽量版・高品質版を収録した。CodeGemma は派生元と利用条件を確認できず、Granite Code、rinna、KARAKURI は対象由来の公開固定版を確認できなかった。未収録理由は `node scripts/audit-text-model-catalog.js` で確認できる。量子化配布者と元モデルの著者を区別する。

Windows x64 で全体5,110件成功・7件スキップ、リンク7件、GUI 1,569件が成功した。合成取得と実DOMの設定操作、Electron 45.6.1 のx64配布ビルドと配布版の設定スモークに成功した。公開メタデータのみを照合し、外部モデル本体の取得は実施していない。強制終了で残った使用中記録は自動削除しない。

選択条件は優先度4、DEV-294・DEV-295完了、開発検証とWindows GUIを使用する。

以下は途中段階の検証記録である。

DEV-379 では公開 GGUF 55件の固定版・容量・LFS 指紋を照合し、公式配布・第三者量子化・派生を区別した。用途と GPU・RAM・KV キャッシュの概算による推薦を追加した。任意リポジトリは公開情報を確認して固定版へ解決し、取得前に保存先と利用条件を表示する。形式・容量・指紋、取消、既存設定保持を合成検証し、実 DOM で候補確認と入力変更による失効を確認した。Windows 全体5,099件成功・7件スキップ、リンク7件、GUI1,565件、表示・配布版スモークと x64 配布ビルドに成功した。記録は `runtime/plan-text-catalog-*.log`。実モデル本体の取得は未実施で、系列ごとの公式版・無検閲系派生の対照と画面からの取得再開は残る。

DEV-379 の取得取消・通信中断後は所有マーカー付き部分ファイルから再開し、範囲応答と全体指紋を検査する。合成取得で取消後の再開と破損時の清掃を確認した。Gemma の公式・派生、GLM と Qwen Coder の派生など5件を公開メタデータで照合して追加した。配布区分の絞り込みを実 DOM で確認した。Windows 全体5,103件成功・7件スキップ、リンク7件、GUI、表示・配布版スモークと x64 配布ビルドに成功した。記録は `runtime/plan-text-resume-retry-*.log` と `runtime/plan-text-filter-*.log`。強制終了で残った使用中記録は自動削除しない。

<a id="dev-380"></a>
### 2026-12-29 DEV-380 依頼解釈と工程分割の汎用化

完了。

Coreによる依頼解釈を構造化し、作業・会話・ロールプレイを複数選択できるようにした。利用可能なロールの目的と遷移から必要な工程を選び、直接回答では空の工程を許容する。操作権限は別の承認経路で判断する。用途、ロール、モデルごとの生成設定を追加した。解釈した評価条件を各ロールへ共有し、直接回答では依頼を通常のユーザーメッセージとして渡す。依頼全体の単純な反復は明示的な逐語回答を除いて再生成対象にする。

Windows x64で全体5,105件成功・7件スキップ、リンク検証、GUI 1,565件と非表示操作、Electron 45.6.1のx64配布ビルドが成功した。配布版スモークは既存のWindows Sandboxが使用中で実行できず、既存セッションは操作していない。実モデルの条件・回答評価・残る制約は[評価記録](CORE_RELIABILITY_HISTORY.md#dev-380-評価条件共有後の比較)に記した。

選択条件は優先度1、先行作業なし、開発検証とWindows・ローカルモデルを使用する。

<a id="dev-374"></a>
### 2026-12-29 DEV-374 ElectronからのLAN向けWebアクセス管理

完了。

ElectronからWebサーバーを起動・停止し、LAN端末の許可IPと認証・権限を管理できるようにする。既存のループバック限定CLIとWebの実行制限を維持する。LAN公開は既定で無効、公開時も閲覧専用を既定とする。

1. 既存のWeb配信・閲覧・依頼APIを再利用し、Electron MainとApplication・Adapter境界に起動・停止・状態取得を配置する。配布版のWebアセットを参照でき、Electron終了時は所有するサーバーと実行処理を停止する。
2. 設定の「Webアクセス」で待受アダプター、ポート、自動起動、状態、接続URLのコピーを扱う。公開は明示操作とし、詳細設定は折りたたむ。自動起動は既定で無効にする。ルーターやファイアウォールの恒久設定を自動変更しない。
3. GUIに許可IP一覧を設け、IPv4・IPv6の個別アドレスの追加、編集、有効・無効、削除を扱う。入力を検証・正規化して重複を防ぎ、実際に接続した相手のIPで判定する。空一覧や不正設定ではLAN接続を拒否する。転送ヘッダーを接続元として信頼しない。
4. HTTPSと失効可能な端末認証を導入し、初回接続はElectronで承認する。IP許可と認証の両方を必須とし、閲覧と依頼実行の権限を分離する。IPの無効化・削除や端末の失効は既存接続にも適用する。ローカルGUIで設定を復旧できるようにする。
5. 認証失敗の回数制限、期限、Origin・CSRF検証を行う。依頼実行は明示許可時だけ有効にし、ファイル変更・コマンド実行の禁止を維持する。
6. 許可・拒否IP、IPv4・IPv6、重複・不正入力、認証失効、権限変更、接続中の取消、ポート競合、終了処理を合成テストとWindows GUI・配布版で確認する。実LAN通信は専用の明示検証に分離する。

許可IP・端末権限・失効・保存失敗・停止復旧・ポート競合を合成検証した。Windows GUIと配布版、ループバックHTTPSで認証・閲覧専用・実行中の失効を確認した。許可されたプライベートIPv4アダプターで一時HTTPSを起動し、合成認証の閲覧、無効トークン、異なるOrigin、失効後の拒否を確認して終了した。記録は runtime/plan-lan-interface-approved-retry.log。初回の試験要求で未指定ヘッダーを送る問題を修正した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUI・LAN通信を使用する。

<a id="dev-378"></a>
### 2026-12-28 DEV-378 Coreの汎用設計と複数シード評価

完了。

依頼文に応じた固定ロール選択を除去し、Coreが利用可能なロールの目的から必要な工程を設計する構成に戻した。直接回答の空工程を許容し、権限・構造・遷移の検査を維持した。生成設定と一般的な選択例を比較し、拡張例を採用した。

Windows x64、指定のローカルGGUF 5モデル、シード123・456・789で評価した。評価用16依頼の保存工程一致は166/240件、全シード一致は53/80組だった。評価用依頼の再使用とモデル別の残る失敗を含む詳細は [Core評価の実施履歴](CORE_RELIABILITY_HISTORY.md#coreの汎用設計と複数シード評価) を参照する。Llamaは全シード一致2/16組で、未知の依頼やモデルの安定性は保証できない。

指示の短縮、個別判定、出力形式、温度、過半数、日本語例を比較した。追加の日本語例は改善せず、温度変更と過半数も一貫した改善を示さなかったため、追加例や推論回数の増加を見送った。Qwenの直接回答2依頼は3シードすべてで実回答まで成功した。Windows全件5,105成功・7スキップ、リンク7成功、GUI、Windows x64配布ビルドと配布版スモークが成功した。

選択条件は優先度2、先行作業なし、モデル評価・開発検証、Windows x64のローカルGGUFを使用する。

<a id="dev-377"></a>
### 2026-12-28 DEV-377 Workflow失敗の原因と対処の通知

完了。

汎用の失敗メッセージを、利用者が次の対処を選べる通知に改善する。REQ-060の共通通知とREQ-017の診断ログを利用する。

- Applicationで失敗コード、処理段階、ロール、復旧結果を安全な情報に整理し、IPCを越えてGUIへ伝える。既存の保存容量不足の通知も統合する。
- モデル未接続、タイムアウト、出力上限、応答形式不正、保存容量不足、実行中、復旧失敗を区別する。原因が不明な場合は推測を断定しない。
- 画面上部の通知に原因と対処を表示し、必要に応じて接続設定、生成設定、実行状況、復旧情報への操作を提供する。詳細でコードと診断ログの場所を確認できるようにする。
- APIキー、依頼本文、モデルの生応答を通知へ含めない。再実行は利用者の操作で行い、復旧未確認時は安全な操作を案内する。
- 合成障害で分類、IPC伝達、通知と操作先、原因不明時の表示、機密情報の非表示を検証する。WindowsのGUIで通知と対処操作を確認する。

失敗コード、段階、ロール、復旧状態を安全な分類へ整理し、IPCから共通通知と詳細画面へ接続した。接続・生成設定、実行状況、保存先、診断ログへの操作を分類に応じて提示する。例外本文を通知に含めないこと、復旧失敗時の案内、画面操作を合成障害で検証した。Windows全体・リンク・GUI・表示スモーク・Windows x64配布ビルド・配布版スモークが成功した。記録は runtime/plan-workflow5-*.log。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-373"></a>
### 2026-12-28 DEV-373 共通プロンプトと実行契約の分離

完了。

プロジェクト・セッションの独自指示を活用しながら、Coreのワークフロー構築と各ロールの責務・出力契約を維持する。

1. 共通プロンプトがCoreと各ロールへ渡る経路を調べ、依頼の補足条件と実行契約の境界を定義する。プロジェクトとセッションの指示を区別し、適用範囲と優先順位を明確にする。
2. Coreには独自指示をタスク条件として渡し、ロール構成・遷移・構造化出力の契約を維持する。各ロールは自身の責務に関係する指示を適用する。安全制約や実行契約に競合する指示は適用せず、理由を追跡できるようにする。
3. 出力形式の変更、ロール省略、他ロールへの指示、通常の分野固有指示を含む合成ケースで、ワークフローの妥当性とロール出力の契約を検証する。正当な独自指示が保持されることも確認する。実モデル比較は既存の許可条件に従う。

共通指示の適用範囲と契約競合の拒否を合成検証した。指定3モデルとKoboldCppで通常指示・競合指示をCoreと調査ロールに適用し、12依頼すべてで構造化応答を取得した。Coreの選択と調査結果を記録した。各条件1例のため一般的な品質比較は行っていない。実測台帳は runtime/common-prompt-contract-fe051d1e-12b9-44dd-b1f7-39e7344e9b4e.jsonl。Windows全体・リンク・GUI・配布版の検証に成功した。

選択条件は優先度4、先行作業なし、開発検証・モデル評価を使用する。


<a id="dev-369"></a>
### 2026-12-28 DEV-369 設定変更履歴の文脈内復元

完了。

設定画面の共通領域にある「設定変更履歴を開く」を削除し、会話から変更した設定を変更元で復元できるようにする。全体設定への変更と変更元セッションの関係を明確にする。

1. 既存の差分履歴を再利用し、設定キー・変更前後の値・理由・日時・履歴IDを保持する。変更元のセッションIDと回答IDを対応付け、全設定のスナップショットは保存しない。旧履歴の変更元が不明な場合は推測しない。
2. 変更直後は共通通知に「元に戻す」を表示する。後からは変更を行った回答の操作メニューに復元を表示し、変更のない回答には表示しない。設定検索やタブの共通要素を増やさない。
3. 復元は対象差分だけを逆適用し、既存の確認・権限判定を通す。現在値が変更後の値と一致しない場合は上書きせず、競合を示す。復元も差分として記録し、履歴の保持範囲を維持する。
4. 通知と回答からの復元、変更元の識別、複数項目、競合、権限拒否、履歴のない回答と旧履歴を関連テストとWindows GUIで確認する。必須検証後に配布版を更新する。

変更元の対応付け、差分の逆適用、競合と権限拒否を関連テストで確認した。Windows GUI で通知と回答メニューからの復元を確認した。確認ダイアログの閉じるイベントを待つ修正は回帰テストで再現・検証した。全体・リンク・UIテスト、表示と非表示のスモーク、Windows x64 配布版のスモークが成功した。表示スモークは初回に会話取得の例外が出たが、再実行は成功した。記録は runtime/plan-history-*.log。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-368"></a>
### 2026-12-28 DEV-368 本文トークン数の自動表示

完了。

REQ-062に従い、依頼と回答の本文トークン数を作成日時と同じ行に自動表示する。

1. 既存の `countBodyTokens` とローカルTokenizerを再利用し、本文以外の履歴を含めず、書式付加分の扱いを確認する。
2. 日時に `2026/12/28 14:23 1,024 tokens` の形式で追加する。色、文字サイズ、表示設定、ホバー条件を日時に揃える。計測中・失敗時も本文と日時の表示を妨げない。
3. 表示対象を優先し、同じ本文・モデル・Tokenizerの計測結果を再利用する。編集・回答候補切替では対応する値を取得する。生成中の文字追加ごとには計測せず、確定後に計測する。
4. 自動表示を確認後、重複する右クリックの計測操作を整理する。候補切替、編集、未接続、桁区切り、日時の表示条件を関連テストとWindows GUI・配布版で確認する。

本文のみの計測、再利用、日時への自動表示を関連テストと Windows GUI で確認した。候補切替と継続後の表示も検証した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-370"></a>
### 2026-12-28 DEV-370 回答パネルの箇条書き行間

完了。

回答パネルの箇条書きを通常本文と同じ行間で読みやすく表示する。

1. `.conversation-markdown-body` と `.markdown-list` の行間・項目余白を確認し、既存の本文スタイルを共有する。
2. 箇条書き、番号付きリスト、折り返し、入れ子、チェックリストの行間と項目間隔を整える。記号と本文の位置を維持する。
3. 生成中・確定後の表示とライト・ダークテーマを関連テストとWindows GUIで確認し、必須検証後に配布版を更新する。

本文とリストの行間・項目余白の共有スタイルを確認し、Windows GUI の Markdown 表示と配布版スモークを検証した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-371"></a>
### 2026-12-28 DEV-371 GUIのグループ間隔と配置の統一

完了。

REQ-043とPOL-021に沿い、関連要素の間隔を親の配置で一貫して管理する。

1. ロールプレイ設定のペルソナとキャラクターのグループ間隔を確認し、既存の透過の親に共有余白を適用する。グループ内部とグループ間を区別し、コントロールの外側余白は維持する。
2. 共有の縦並び・横並び・折り返しを調べ、同じ用途には同じ余白を使う。既存の親と余白定義を優先し、必要な箇所だけ調整する。
3. 関連テストとWindows GUIで通常幅・狭い幅、密度、ライト・ダークテーマを確認する。間隔、折り返し、操作領域の回帰を検証し、必須検証後に配布版を更新する。

ロールプレイの親グループ間隔と共有余白を確認し、Windows GUI のテーマ・ズーム・設定レイアウト検証を実行した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-372"></a>
### 2026-12-28 DEV-372 OpenAPI資格情報の初期表示改善

完了。

起動時や通常の未入力時に「サーバーと認証スキーム名を入力してください。」が表示される状態を解消する。設定読み込み中、未登録、入力待ち、実際の失敗を区別する。

1. 初期化とサーバー一覧の読み込みでは未入力をエラーにせず、必要な場合だけ読み込み状態を表示する。読み込み失敗は設定読み込みの状態欄に示す。
2. サーバーと認証スキーム名が揃うまで保存・削除を無効化する。保存状態を確認して削除可否を更新し、選択や入力が変わった後の古い非同期結果を破棄する。
3. 起動時に不要な通知や読み上げが発生しないこと、入力完了後の状態確認、保存・削除、読み込み失敗、選択変更を関連テストとWindows GUIで確認する。必須検証後に配布版を更新する。

未入力時の表示、操作可否、古い非同期結果の破棄を関連テストで確認した。Windows GUI の資格情報操作と初期状態を検証した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-375"></a>
### 2026-12-28 DEV-375 プロジェクトコンテキストメニューの階層整理

完了。

操作対象が分かる名称でまとめ、単一操作に不要な階層を設けない。プロジェクトの既存操作と権限を維持する。

1. 「セッション管理」を廃止し、「アーカイブ済みセッション」を直下に置く。「新しいセッション」「会話をインポート」も直接表示する。名前変更と保存済みフォルダを開く操作を区切って配置する。
2. 「ライブラリ」を廃止する。「プロンプト」に共通プロンプト編集、部品編集、取込、履歴をまとめる。Mstyからの取込はプロンプト取込先の選択肢へ統合し、既存の取込機能を維持する。
3. 「知識メモ」に編集と取込をまとめる。クイックリクエストと改訂テンプレートの管理は直下に置く。「プロジェクト設定」にエージェント権限、既定の作業プロフィール、RAG設定をまとめる。削除は末尾で区切る。
4. 階層は原則1段に抑える。既存の操作IDと遷移先、確認手順を維持し、キーボード操作、フォーカス復帰、各操作の到達性を関連テストとWindows GUIで確認する。必須検証後に配布版を更新する。

操作分類と取込先を関連テストで確認し、Windows GUI で直接操作と各グループの到達要素を確認した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

<a id="dev-376"></a>
### 2026-12-28 DEV-376 表示中の回答候補への継続追記

完了。

「回答の続きを生成」は表示中の回答本文の末尾から生成を継続し、同じ候補を更新する。新しい依頼や回答候補は作らない。

1. continueReporterの経路を見直し、対象候補の識別子と本文の基準状態を取得する。モデルが対応する場合は末尾補完を使い、非対応時は既存本文を文脈として追記部分だけを生成する。本文の重複を防ぐ。
2. Coreによる工程の再設計や新規依頼の保存を行わず、継続生成に限定する。生成中は対象候補の末尾に差分を表示し、完了時に同じ候補へ保存する。依頼と他の候補は変更しない。
3. 保存時に対象候補と基準本文を照合し、競合や候補切替時に別候補へ追記しない。失敗・取消時は元の本文を保持する。
4. GUIスモークの新規依頼・回答増加という判定を変更し、依頼数と候補数が変わらず対象本文だけが伸びることを確認する。改行・コードブロック境界、取消、競合、再起動後の保存状態を関連テストとWindows GUIで検証する。必須検証後に配布版を更新する。

同一候補の追記、取消と競合時の非保存、復帰点の更新を関連テストで確認した。Windows GUI の継続操作と配布版スモークが成功した。

選択条件は優先度4、先行作業なし、開発検証・Windows GUIを使用する。

Windows x64 の通常・リンク・GUIテスト、表示あり・非表示・配布版スモークと Electron 45.6.1 の標準配布ビルドが成功した。最終記録は runtime/plan-all-close.log、plan-links-close.log、plan-ui-close.log、plan-electron-close.log、plan-package-close.log、plan-packaged-close.log。


<a id="dev-367"></a>
### 2026-12-27 DEV-367 回答生成と作業ロールの分離

完了。自動設計の有無にかかわらず共通の回答生成を使用し、作業ロールが不要な場合は直接回答する。キャラクター情報は回答生成へ一度だけ渡す。空の作業要約と回答を拒否し、作業結果と回答を分けて表示・保存する。旧履歴の回答も継続・復元できる。

直接回答、文脈、複合工程、権限拒否、失敗、設定と保存・再開の関連テストを確認した。Windows x64で通常4,876成功・7スキップ、リンク7成功、GUI検証、表示あり・非表示・配布版スモークとElectron 45.6.1の配布ビルドが成功した。ログは runtime/plan-answer-all5.log、plan-answer-links3.log、plan-answer-ui3.log、plan-answer-visible2.log、plan-answer-packaged.log、plan-answer-package2.log。新回答経路の実モデル品質比較は未実施であり、旧経路のロール測定をその証拠にしない。

選択条件は優先度1、先行作業なし、開発検証・Windows GUIを使用する。


<a id="dev-306"></a>
### 2026-12-27 DEV-306 カスタムワークフロー

完了。許可した ComfyUI 画像工程の取込・検査・登録・複製・編集・版管理と明示的な自動選択を実装した。未対応ノード、外部送信、許可外の構造を拒否し、モデルと LoRA・ControlNet の指紋を照合する。旧版の再利用時は編集元と版を復元する。

SDXLの参照・範囲編集・外側拡張で工程版を照合し、LoRAとControlNetも新版の実生成・保存を確認した。記録は runtime/renewed-sdxl-edit-evaluation.jsonl、runtime/approved-lora-workflow-evaluation.jsonl、runtime/approved-controlnet-workflow-evaluation.jsonl。Windows x64通常4,869成功・7スキップ、リンク7成功、GUI1,536成功、表示・非表示・配布版スモークと配布ビルドが成功。

選択条件は優先度8、DEV-296完了、開発検証・Windows GUI・モデル評価を使用する。


<a id="dev-303"></a>
### 2026-12-27 DEV-303 メディア生成用ロールと依頼の振り分け

完了。メディア用7ロールを既存の汎用ロールと対応付け、選択時の順序・権限・最終回答を合成検証した。メディアレビューは3モデル各3反復で候補9/9、既存0/9だった。他のメディア候補は各モデル1課題で比較した。企画・編集・音響演出は限定課題で改善が見られ、プロンプト設計・条件生成は同等、絵コンテは双方で成功しなかった。汎用的な品質改善は未確定のため、候補の既定有効化は行わない。

比較記録は runtime/approved-paired-role-evaluation.jsonl、runtime/renewed-role-pairs-summary.json と対応する実測台帳。Windows x64通常4,869成功・7スキップ、リンク7成功、GUI1,536成功、表示・非表示・配布版スモークと配布ビルドが成功。

選択条件は優先度90、DEV-207・292・295完了、開発検証を使用する。


<a id="dev-365"></a>
### 2026-12-27 DEV-365 一時セッションの画面と用語の統一

完了。共通会話パネルに一時セッションを統合し、日英の名称、破棄案内、終了時の下書きと選択の復元を確認した。通常セッションの入力・設定・停止・再生成・詳細への経路を共有する。

Windows x64 の非表示・表示あり・配布版 GUI スモーク、通常・リンク・GUI 検証と標準配布ビルドが成功した。表示ありの操作は Windows Sandbox で実行した。

選択条件は優先度8、DEV-364完了、開発検証・Windows GUI・会話を使用する。

<a id="dev-366"></a>
### 2026-12-27 DEV-366 分岐した一時セッションの統合

完了。表示対象の完了ターンと選択済み回答を分岐の初期文脈とし、元セッションの保存値を保護する。権限と添付は既存の実行境界で検査する。

空の一時セッションと分岐で複数ターン・停止・終了を合成検証し、新しい実行環境で旧セッションが復元されないことを確認した。Windows x64 の表示あり・非表示・配布版 GUI スモーク、通常・リンク・GUI 検証と標準配布ビルドが成功した。

選択条件は優先度8、DEV-364・365完了、開発検証・Windows GUI・会話を使用する。

<a id="dev-364"></a>
### 2026-12-27 DEV-364 一時セッションの実行と保存の分離

通常のCore・ロール実行経路と権限規則を利用し、一時会話と知識キャッシュをメモリ内に保持する。停止・再生成・破棄を実装し、副作用のある回答の再生成と結果不明時の再実行を拒否する。通常の履歴と一覧への保存を行わず、許可されたファイル変更は破棄時に戻らない。

複数ターン、停止、権限、元セッションの不変を合成検証した。Windows x64で通常4,800成功・7スキップ、リンク7成功、GUI1,528成功、非表示GUIと配布版の非表示会話スモーク、標準配布ビルドが成功した。

選択条件は優先度8、先行作業なし、開発検証・会話・ワークフローを使用する。

<a id="dev-362"></a>
### 2026-12-27 DEV-362 設定ナビゲーションの親子展開

モデル接続と生成設定を各5子項目に分類し、親の排他的展開、選択復元、検索と画面内リンクからの移動、入力保持を実装した。ユーザー指示に従いREQ-047を変更し、親と子の選択・ホバー背景に共通の角丸を適用した。

Windows x64の通常4,759成功・7スキップ、リンク7成功、GUI1,523成功、非表示・表示・配布版スモークとElectron 45.6.1の標準配布ビルドが成功した。表示検証で判明した再描画された回答比較操作の監査とスクロール時の配置判定も修正した。

<a id="dev-361"></a>
### 2026-12-27 DEV-361 生成経過時間の簡潔な表示

進捗、ロール結果、回答の経過時間を共通形式に統一した。境界値と長時間表示を検証し、表示スモークのロール結果を新しい秒表示に合わせた。Windowsの通常・リンク・GUI検証、表示版と配布版スモーク、標準配布ビルドが成功した。

<a id="dev-363"></a>
### 2026-12-27 DEV-363 所有プロセスの終了保証

Windowsの所有者を終了時に閉じるジョブへ登録し、独立した補助プロセスが所有者の終了を監視する。所有者の終了後にジョブ内の子孫の終了を確認し、要求された再起動をジョブ外で行う。コマンド、MCP、モデル、メディア生成の子プロセスは所有ジョブに含まれる。既存の独立プロセスは登録しない。

Windowsの合成プロセスで所有者の異常終了、子・孫と補助の終了、独立プロセスの存続、再起動を確認した。Windows x64で通常4,723成功・7スキップ、リンク7成功、GUI1,517成功、非表示GUIと配布版の非表示GUI、標準配布ビルドが成功した。

所有補助の準備通知に20秒の期限を設け、期限超過時は作成した補助を回収して起動を拒否する。遅延通知の合成試験と Windows 所有プロセス試験を確認した。Windows 全体5,102成功・7スキップ、リンク7成功、GUI1,563成功、表示・配布版スモークと x64 配布ビルドに成功した。記録は `runtime/plan-owner-deadline-*.log`。

選択条件は優先度1、先行作業なし、Windowsプロセスと開発検証を使用する。

<a id="dev-360"></a>
### 2026-12-27 DEV-360 既存画面を保った操作の簡略化

プロジェクト一覧の再描画時に開閉状態、表示位置、同じ対象のキーボードフォーカスを復元する。削除された対象は復元せず、操作中のスクロールやフォーカスを優先する。検索欄と選択中セッションは既存の状態を利用する。行の表示はセッション取得の完了を待たない。

設定の適用元と項目単位の継承、既存プリセット、引用・改訂・再試行の経路を確認した。添付の貼り付け・ドラッグは既存の所有作業領域の選択処理を共有する入力経路がなく、常設操作も増えるため採用しなかった。

開閉状態の再描画を実GUIで確認し、位置・フォーカス・消失対象を合成検証した。Windows通常4,702成功・7スキップ、リンク7成功、GUI1,512成功、表示版・非表示版・配布版スモークが成功した。使用中または保護対象の標準配布先を保持し、日時付き出力先へWindows x64配布を作成した。

<a id="dev-358"></a>
### 2026-12-27 DEV-358 BIZ UDゴシックとUDEV Gothicの組み込み

公式配布のBIZ UDゴシック標準・太字とUDEV Gothic 2.2.0通常版を取得し、資産指紋とSIL OFL 1.1の表示を同梱した。会話とGUIにBIZ UDゴシック、コード・JSON・ログにUDEV Gothicを適用した。表示設定でシステムフォントへ切替でき、読込失敗時は代替フォントを使う。JetBrains Monoの追加同梱は採用しなかった。

Windows x64で混在文字の選択、コード幅、代替表示、設定保存と復元を確認した。通常4,701成功・7スキップ、リンク7成功、GUI1,511成功、表示版・非表示版・配布版スモークと標準配布ビルドが成功した。

<a id="dev-357-review"></a>
### 2026-12-27 DEV-357 重複検証と走査の削減の見直し

独立工程としては対象外とした。関連変更の共通検証と変更影響選択は既存の実施手順に含まれる。依存解析の指紋・逆依存表の再利用、GUIの状態待機、変異検出も既存経路があり、追加工程の短縮効果は確認できていない。

実際の重複実行や待機が確認された場合は、その変更に必要な範囲で既存経路を修正する。全件・リンク専用・実GUI・配布の必須検証と失敗時の検出能力を維持する。新しい包括的な棚卸しや反復測定は追加しない。

### 2026-12-26 SDXL 実生成とメディアジョブ管理

Windows x64 の RTX 4070 で、承認された SDXL 1.0 と固定版 ComfyUI を検証した。生成依頼は上限の3回を使用した。1回目の結果は未確認、2回目は Windows の長いパスによる DLL 読込失敗、3回目は 768×768 の PNG を保存し目視確認した。実測台帳は `runtime/approved-sdxl-evaluation.jsonl` にある。確認済み画像は `runtime/managed-sdxl-evaluation-workspace/evaluation-results/dc6e74d7-6c73-44c7-8638-850fe8be2f92.png` に保存した。所有するバックエンドのみ終了した。

長いパスでの起動失敗を修正し、固定資産のハッシュ検証、GPU 容量の再確認、画像の寸法・形式・ハッシュ検査、生成条件と派生元の保存、画面からの再利用と書き出しを実装した。生成ジョブは永続化し、取消・明示的な再試行・再起動時の中断扱いを合成テストで検査する。画像編集や他のメディアの実生成、全般的な品質はこの測定では確認していない。

<a id="media-capacity-20261226"></a>
### 2026-12-26 メディア容量の再測定

- Windows x64 の RTX 4070 を読み取り専用で照会した。取得・展開・生成の各合成操作直前に、GPU・RAM・保存先の容量を実測し、選択した GPU が操作へ渡ることを確認した。
- `node scripts/verify-local-media-capacity.js --nvidia-query` は実際のメディアを生成せず、3 回の再測定を確認した。容量不足・不明・取消は通常の合成テストで検証した。

<a id="typescript-stage-migration-20261226"></a>
### 2026-12-26 TypeScript の段階移行

- 容量とバックエンドの Domain 契約、容量判定の Application ポート、診断 IPC と React 描画境界を段階移行した。実行時の JavaScript と入力検証を維持した。
- 厳格な型検査と sandbox preload の検査、JS・TS 混在テスト、差分・クリーン宣言出力の一致を Windows で確認した。全製品コードの TypeScript 化は対象に含めない。

<a id="document-validation-20261226"></a>
### 2026-12-26 資料の構文と参照の検査

- 管理資料の厳密な UTF-8、制御文字、コードブロック、表、JSON 例を検査した。相対リンクと見出しの検査を共通化し、既存の採番・計画依存検査を維持した。
- 合成の不正バイト、閉じ忘れ、列数、JSON、リンク先と見出しの欠落を検出した。正常なコード例も通過した。

### 2026-12-26 DEV-328・332 表示部品と型検査の採否

- DEV-328はWindows Electronで日英・明暗のラベル、フォーカス、チェック操作を比較した。既定Mantine Providerは現行CSPでstyle-src-elem違反を発生させた。共通Reactを除く試験バンドルは現行680 B、Mantine 77,072 B。単回の初回表示は122 msと135 msで、性能差の一般化はできない。CSP対応と保守負荷の改善根拠が不足するため採用を見送り、後続の移行を保留した。
- DEV-332は段階移行の採用を決定。容量・バックエンドの実契約を厳格に検査し、不正な入力型の検出を確認した。既存JSの実行経路を維持し、型契約と宣言出力を開発時に限定する。

### 2026-12-26 DEV-349 単体テストの共通化と冗長な検査の再設計

- Executorの再試行テストに呼出し記録を共通化し、予算不明の再開条件は独立した合成状態で表形式に整理した。各ケースでモデル呼出しがないことを確認する。
- 確認ダイアログの静的HTML読取りを共有した。固有のARIA参照検査とGUI証拠の検査は保持した。
- Windowsで対象343件が成功した。役割の再試行、予算拒否、GUI行証拠、ダイアログ名の4種類の合成変異をすべて検出した。通常全件とGUI検証も成功した。
- 同条件の対象テストをウォームアップ後に3回測定し、中央値は変更前676 ms、変更後660 msだった。差が小さいため高速化効果の根拠には採用しない。

### 2026-12-26 DEV-353 背景メディアのタグ管理と自動タグ付けの再適用

- メディアの手動タグ編集と削除、任意の再タグ付け、候補の追加と削除対象を示す置換確認を実装した。取消・失敗では保存済みタグを保持する。
- 自動タグ付けと自動切替は既定で無効とした。最後の確定回答から選択し、該当なしと手動選択を保持する。適用範囲と継承元を表示する。
- 合成メディアと模擬モデルで保存・再読込、候補変更、取消・失敗と手動優先を検証した。Windows x64の通常4,608成功・7スキップ、リンク7成功、GUI 1,505成功、非表示・表示版と配布版422項目、Electron 45.6.1配布ビルドが成功した。実モデル評価は追加実施していない。

### 2026-12-26 DEV-348 関連パスを保存先の近くから開く

- モデル探索先の一覧更新と操作が重なった場合に備え、表示時の保存済みパスと現在値を照合する。変化した対象は開かない。
- 再検証でWindows通常4,608成功・7スキップ（b16c3427-1c9f-4e72-bd75-cf5c3168f2db）、リンク7成功、GUI 1,505成功、非表示・表示版と配布版422項目が成功した。Windows x64標準配布を更新した。

- リソースとKoboldCppの設定欄、モデル・背景の探索先一覧、プロジェクト・セッションの既存メニューに保存済みフォルダを開く操作を追加した。
- Mainで登録済み対象とディレクトリを検証し、不正なIPC入力、欠損、OS起動失敗を拒否・表示する。フォルダ作成や設定変更は行わない。
- Windows x64の通常4,608成功・7スキップ（83a6638e-c448-419e-b89e-5ef2097aca15）、リンク7成功（bba6a3a9-4c9f-4a62-96b9-4f651ffbd0d6）、GUI 1,505成功、非表示・表示版と配布版422項目が成功した。OSのフォルダ起動は合成の起動先で検証し、Electron 45.6.1の標準配布を更新した。

### 2026-12-26 DEV-351 背景メディアの動画対応と階層別位置調整

- PNG・JPEG・WebP・GIFとMP4・WebMを同じ一覧で管理する。画像12 MiB、動画64 MiBを上限とし、登録先を検査して元ファイルを保持する。選択前にブラウザで復号を確認する。
- 動画は無音・ループを既定とし、再生状態と位置変更を分離した。非表示中は停止し、表示復帰時は保存された再生設定に従う。位置調整は共有の表示範囲計算を使い、縮小図、ドラッグ、矢印キー、中央復帰を提供する。
- 全体・プロジェクト・セッションの順に上書きを保存し、明示的な背景なしと継承解除を区別する。メディアと探索先は全体で管理し、パネルの透明度とぼかしも全体に保持する。
- Windows x64で通常4,593成功・7スキップ、リンク7成功、GUI 1,499成功。表示版で合成WebMの復号・再生と位置変更、画像の位置保存・取消を確認した。非表示・表示版と配布版422項目が成功し、Electron 45.6.1の標準配布を更新した。

### 2026-12-26 DEV-352 内部データ構造を意識しない設定と編集

- 起動引数とコマンド許可規則を個別入力にし、生成設定の範囲別上書きと適用元を表示した。既存の許可規則検証と再承認を維持した。
- MCP・OpenAPIの設定と取得済みスキーマの引数をフォームで編集できるようにした。複雑な形式は詳細編集へ案内し、既存の実行確認と資格情報の保存境界を維持した。
- プロンプト部品、作業プロフィール、構造化状態の名前・本文・型・制約・初期値の編集を追加した。詳細編集との同期、版競合、取消、入力検証を既存の保存経路で扱う。
- Windows x64で通常4,589成功・7スキップ、リンク7成功、GUI 1,499成功と非表示・表示版のElectron検証が成功した。Electron 45.6.1の配布ビルドと配布版スモーク422項目も成功した。

### 2026-12-26 DEV-292 汎用バックエンド管理

- WindowsのローカルGemma-4 E4B Q4_K_MとプロジェクトのKoboldCppを、承認されたGPU設定とループバック5001番で起動した。本番と同じWindows Job所有確認を使い、準備完了後に1回の合成生成で構造化出力と指定マーカーを確認した。起動132.3秒、生成7.0秒。所有プロセスの停止を確認した。
- 内側の一時領域の削除はEBUSYでスモーク全体は失敗した。外側の所有領域は清掃され、残存なしを確認した。先行試行は生成0回。内側の清掃に有限回の再試行を追加したが、実モデルでの再確認は未実施。最初の試行の所有マーカーを失った `runtime/test-user-data/owned-76a623d0-2969-4c9a-afda-883c7ef63a4a` は安全のため削除していない。

### 2026-12-26 DEV-350 単体テストの独立実行と失敗後の継続保証

- 通常のテスト失敗後も独立バッチを続行し、失敗終了コードを保持する。期限切れ、シグナル、終了未確認では後続を開始しない。GUIなど依存検証の停止条件は維持した。
- 先頭・途中・末尾の失敗と安全停止を合成試験で確認した。既存の環境分離・復元検査を含めWindows通常4,586成功・7スキップ、リンク7成功、GUI 1,497成功。

### 2026-12-26 DEV-291 全面再設計の総合検証

- 58操作契約を照合し、Windows x64の実表示・日英・狭幅・200%表示と配布版で回帰を確認した。配布版422項目、必須60ダイアログの名前、確認8件の取消初期フォーカスとEscapeを確認した。
- 通常4,582成功・7スキップ、リンク7成功、GUI 1,497成功。Electron 45.6.1のWindows x64配布ビルドと配布版スモークが成功した。実表示の合成操作で作業セット683,812→703,200 KiB、CPU約2.73秒を観測した。移設前の資源値は記録がなく差分比較は欠測。共有ページを含む作業セットの合計である。

### 2026-12-26 DEV-323 設定診断と生成設定プリセット

- 接続契約で扱える項目と未確認のモデル固有上限を区別し、生成本文に送らない文脈長を候補から除外した。GPU観測は許可された経路のみを使用し、実GPUとモデル固有上限は今回未確認とした。
- 診断の無書込み、範囲別の適用・競合拒否・復元、プリセット切替前の変更確認・取消・保存を合成試験とWindows GUIで確認した。確認後に設定または選択が変化した場合は適用を拒否する。Windows通常・リンク・GUI・表示あり・配布版の検証と配布ビルドが成功した。

### 2026-12-26 DEV-339 全般的なスタイル統一

- 共通入力・操作・密度・角丸・影のトークンを適用し、静的参照のない旧セレクターを整理した。操作部品の外観117規則を抽出して照合し、サイドバーの行状態、会話の透過アイコン、設定の主操作と危険操作、メニュー内選択、ネイティブ描画の例外を分類した。画面固有の幅・スクロール・アイコン配置を維持した。
- `scripts/audit-style-overrides.js` と抽出処理の試験を追加した。Windowsの通常・リンク・GUI・実表示・配布版検証と配布ビルドが成功した。画面別の操作証拠の不足は独立したUI監査で追跡する。

旧統合開発計画の状態記録と日付付きの実施・検証記録を保管する。記録は当時の環境と判断を示す。現在の未完了作業、優先順位、受け入れ条件は [開発計画](DEVELOPMENT_PLAN.md) を参照する。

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
- 2026-12-15 REQ-016 KoboldCpp設定leaf接続: 失敗するleaf別GUI coverageと設定配列更新testを先に追加し、接続プロファイル画面のない5項目へ専用編集欄を追加した。`startup_parameters`だけ汎用設定setで受け入れ、flag名・予約flag・重複・primitive値を検証し、他のJSON配列は従来どおり専用editorに限定。設定変更後に再起動を予約する。Compositionへ相対・絶対path解決と安全な既存実行ファイル選択を追加し、設定済みpathが欠落する場合だけbuild名へのfallbackを許し、検査permission errorは伝播させる。KoboldCpp install directoryをconfig設定から解決し、検証済みrelease tag/SHA-256をconfigへ保存する。active profileの選択・編集後に`server` fallback値を同期し、既定configの各leafに編集経路があることを明示mapで検査する。日本語・英語labelを検索可能にし、README/仕様へpath基準と適用時期を記述。回帰suiteと通常suite（411 files / 2168 tests、2163成功、5 skipped、失敗0）は成功。更新後Electron GUI smokeは0x80000003で216 ms後に終了し、設定画面からの実操作・保存後の再起動は未確認。配布buildはGUIゲート未達のため更新していない。残りは対話Windows desktopで設定編集・再起動・初期化を含むGUI受け入れ。
- 2026-12-15 LTC-0001 JSON path分類の追補: 既存の分類回帰testを再実行した際、`koboldcpp.paths.model_directory`の拡張子なし値`models`もdirectory参照として抽出されることが判明した。これは同梱資産ではなく、`config.json`の位置を基準に解決するruntime user-data directoryである。期待値と分類説明を更新し、LTC-0001の拡張子なし参照、runtimeで組み立てるpath、旧基盤依存網羅は残す。
- 2026-12-15 LTC-0001 JSON path分類回帰: `locales/en.json`の`gui_working_directory`文言までdirectory pathと誤認する境界を特定した。`paths`配下の拡張子なしdirectory設定とslashを含む明示directoryだけを抽出し、画面文言は除外する。BOM JSON fixtureに`model_directory: models`と`gui_working_directory: Working directory`を加え、前者のみを検出することを固定。crosswalk/classification suite 15件成功、`npm run test:all`は411 files / 2168 tests（2163成功、5 skipped、失敗0）、`git diff --check`成功。LTC-0001のextensionless path/runtime構築・旧基盤依存の全域監査は未完了。
- 2026-12-15 GUI受け入れ再試行: 現行作業ツリーで`npm run smoke:electron`を実行したが、Electron childは2147483651（0x80000003）、218 ms、標準出力なしで終了した。smoke runnerのGUID付き合成証跡cleanupは成功。GUIゲートは未通過のため配布buildは実行しない。再開条件は対話可能なWindows desktopでの起動・可視画面確認。
- 2026-12-15 LTC-0334: turn snapshot復元で、capture時点のProject既定profile ID/snapshotを保存し、復元前にSessionとProject双方のprofileを変更しても当時のProject profileをSessionへ戻すことを専用回帰testで確認した。crosswalkをcoveredへ更新し、優先項目3のpartial一覧から除外した。最終確認は通常suite 411 files / 2168 tests（2163成功、5 skipped、失敗0）、リンクsuite 4 files / 5 tests成功、crosswalk 392件中covered 278・partial 99・retired 15・unreviewed 0。所有マーカー付きGUID一時fixture cleanup成功。
- 2026-12-15 CI現状照合: GitHub Actions一覧で最新の公開runが依然#3（2026-12-10、commit 8645036）であることを確認した。同runではUbuntu/macOS/Windowsの`Run platform-independent contracts`とPowerShell migration laneの全4jobが失敗し、remote annotationsは旧actions v4を示す。現行local HEAD 28469ca6およびworkflowのv7 action参照とは異なるため、現行作業のCI受け入れ根拠にしない。現行workflowを公開remoteで再実行する操作は未実施。
- 2026-12-15 Electron Node suite再検証: `npm run test:electron-node`を現行作業ツリーで実行し、411 files / 2168 tests（2163成功、5 skipped、失敗0）を確認した。suite終了後、証跡prunerがGUID付き一時証跡を所有規則に従ってcleanupした。これはElectron同梱Node runtimeでのsuite根拠であり、Electron GUI smokeは別に0x80000003で起動前終了しているためGUI表示受け入れの代用にはしない。
- 2026-12-15 LTC-0001変更パス選択修正: `npm run smoke:command`の初回実行で、PowerShell側のsuiteへ割当済みの`scripts/Initialize-KoboldCpp.ps1`がNode変更選択器では未分類となる実障害を再現した。test-firstで任意root配下の拡張子付き非Node source ruleと、全136 PowerShell sourceが旧suiteに割当済みかつNode選択結果を持たないことを追加し、`tests-node/test-suites.json`で`scripts/**/*.ps1`を明示分類した。focused suite 21件成功後、再実行した`npm run smoke:command`はpassとなり、差分に応じたNode suite 1077 tests（1074成功、3 skipped、失敗0）を実行した。Node CLI、session lock、Executor process、legacy project migration smokeも成功し、各GUID証跡・合成領域のcleanupを確認。通常suiteとElectron Node suiteは各411 files / 2169 tests（2164成功、5 skipped、失敗0）。loopbackを使うsmokeは権限分離規則に従い未実行。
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

- 保留ケースの読み込み時に独立レビュー索引を必須とし、作成者・レビュー者・ケースID・承認・日時・対象内容のSHA-256を照合する。記録の欠落、重複、改変を拒否する。形式は[Core検証資料](DEVELOPMENT_EXECUTION_HISTORY.md#core-reliability-plan)に記載した。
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
- 119報告中73報告は識別情報または計画が不足した。46報告・73試行を14条件群に整理した。全件開発集合で、独立保留評価は未実施。詳細は[Core評価資料](DEVELOPMENT_EXECUTION_HISTORY.md#core-reliability-plan)に記録した。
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
- 初回機械ヒントは開発150/150、保留9/12。開発集合だけを参照して英日表現を一般化した後も保留9/12。初回と回帰の証拠、再開条件は [Core評価資料](DEVELOPMENT_EXECUTION_HISTORY.md#core-reliability-plan) を参照する。実モデル保留12件は実行範囲の許可確認後に測定する。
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

- 優先項目2: ソースGUI smoke 395 checks成功と過去の標準配布起動成功は履歴証跡。今回のソースsmokeは2147483651（0x80000003）、222 ms、子stdoutなしで失敗し、現行標準配布物の表示・操作は未確認。対話可能なWindowsデスクトップで通常ユーザー起動と主要画面経路を再確認する。
- 検証ゲート: `npm run test:all` 410 files / 2161 tests（2156成功、5 skipped、0失敗）とElectron 45.6.1 win32-x64標準配布更新は成功。今回のGUI smokeは失敗のため優先項目2を実施中に保つ。
- 追加調査: `node tests-node/run-electron-runtime-smoke.js --diagnostic-no-sandbox --diagnostic-disable-gpu`はElectron 45.6.1 / Node 24.23.0 / Windows x64で成功し、primary・secondary・別configの3プロセス、可視window、二重起動時の既存window活性化、終了、GUID一時領域cleanupを確認した。したがってsingle-instance実装の共通経路はruntime上で動く一方、配布版だけの失敗原因は未特定。GitHub Actions履歴は`gh` CLIが環境に存在せず、Web参照でも対象workflowのrun履歴を取得できなかったため、remote CI受け入れは未確認。
- 2026-12-15追加検証: single-instance診断ログを追加し、lock取得結果、lock先が通常directoryか、`app.getPath('userData')`とlock先が一致するかを記録する。回帰テスト15件成功。通常suite 404 files / 2094 tests（2089成功、5 skipped、0失敗）、リンクsuite 4 files / 5 tests成功、GUI smoke 395 checks / 0失敗 / 表示中操作27/27。Electron 45.6.1配布物は同版ローカルruntime ZIPを用いて標準出力先へ更新成功。配布版診断で`acquired:false`、`lock_path_is_directory:true`、`lock_path_matches_user_data:true`を記録し、Chromiumはlock file作成で`ERROR_PATH_NOT_FOUND`を出した。通常sandboxではその後も0x80000003で終了する。配布後のAppContainer ACLは標準出力フォルダーだけに再設定し、親階層は変更していない。次は対話ユーザー環境でlock取得を確認するか、native ProcessSingletonの実際のディレクトリ／Win32 API失敗原因を取得する。 |

| 領域 | 再監査が必要な候補 | 参照資料 |
|---|---|---|
| Electron移行 | 旧PowerShellテスト392件の対応表、通常権限Windows起動、OS別CI・GUI、実KoboldCpp確認、旧基盤の削除条件 | [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md)、[`NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) |
| GUIの操作と表示 | 動的生成要素の操作契約、未確認の異常経路、実画面のテーマ・レイアウト・支援技術確認 | [`ELECTRON_GUI_IMPROVEMENT_PLAN.md`](DEVELOPMENT_EXECUTION_HISTORY.md#electron-gui-improvement-plan)、[`GUI_HEADLESS_VALIDATION_PLAN.md`](DEVELOPMENT_EXECUTION_HISTORY.md#gui-headless-validation-plan) |
| Coreの実モデル評価 | 独立ケースでの全工程・Reporter評価、モデル／環境制約下の未完了経路 | [`CORE_RELIABILITY_PLAN.md`](DEVELOPMENT_EXECUTION_HISTORY.md#core-reliability-plan)、[`CORE_COMPLEX_QUERY_PLAN.md`](DEVELOPMENT_EXECUTION_HISTORY.md#core-complex-query-plan) |
| Markdown移行 | 旧PowerShell assertionとの全件照合、他OSの実GUI、remote CI反復 | [`NODEJS_MARKDOWN_MIGRATION_PLAN.md`](DEVELOPMENT_EXECUTION_HISTORY.md#nodejs-markdown-migration-plan) |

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

**2026-12-18 ガイドラインと監査記録:** [UI_DESIGN_GUIDELINES.md](DESIGN_PRINCIPLES.md#ui-design-guidelines) に共有資源、配置・状態・配色の確認、変更時と定期監査、改善の追跡方法を整理した。初回の資料・ソース確認を [UI_DESIGN_AUDIT.json](UI_DESIGN_AUDIT.json) に記録し、`npm run audit:ui` で規則の欠落、証拠、残作業、期限を検査する。全画面の実描画と操作監査は未完了。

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
- [要求](REQUIREMENTS.md)の状態・優先度・受け入れ条件は変更せず、[仕様](SPECIFICATION.md)の対応表から有効な要求の動作へ到達できるようにした。JSONの形式と検証規則は[JSON構造カタログ](SPECIFICATION.md#json-contracts)に集約し、仕様書から参照する。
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

- Electron GUI: `ELECTRON_GUI_IMPROVEMENT_PLAN.md`、`GUI_HEADLESS_VALIDATION_PLAN.md`
- Core: `CORE_RELIABILITY_PLAN.md`、`CORE_COMPLEX_QUERY_PLAN.md`、`CORE_WORKFLOW_VALIDATION_PLAN.md`
- Node移行・機能: `NODEJS_MARKDOWN_MIGRATION_PLAN.md`、`MCP_STDIO_PLAN.md`、`MODEL_PARAMETER_PRESETS_PLAN.md`
- 2026-12-12～14の日付付き作業記録は本資料に集約した。現行の合否は本資料と移行台帳から判断する。

## 実施履歴

過去の状態と検証結果は[実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md)を参照する。


<a id="individual-work-history"></a>

<a id="individual-work-history--個別作業の履歴"></a>
### 個別作業の履歴

以下は作業当時の計画と検証記録である。現在の未完了作業と優先順位は[開発計画](DEVELOPMENT_PLAN.md)で管理する。

| 記録 | 対象 |
|---|---|
| [2026-12-12 設定画面とメニュー](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-12-electron-settings-navigation) | Electron設定ナビゲーション。 |
| [2026-12-12 UI整合](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-12-electron-ui-polish) | Electron UIの表示調整。 |
| [2026-12-13 設定と診断](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-13-config-gui-defaults-logs) | 設定GUI、既定値、診断ログ。 |
| [2026-12-13 会話表示](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-13-conversation-presentation-adjustments) | 会話画面の表示調整。 |
| [2026-12-13 共通コントロール](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-13-electron-ui-control-catalog) | Electron GUIの共通部品。 |
| [2026-12-13 KoboldCpp設定](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-13-koboldcpp-config-unification) | 設定の統合。 |
| [2026-12-14 Electron移行](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-14-electron-migration-completion) | 移行の完了判定と旧基盤。 |
| [2026-12-14 品質改善](DEVELOPMENT_EXECUTION_HISTORY.md#task-2026-12-14-quality-improvements) | 資料・診断・画面品質。 |


<a id="task-2026-12-12-electron-settings-navigation"></a>

<a id="task-2026-12-12-electron-settings-navigation--electron設定画面とメニューの改修"></a>
### Electron設定画面とメニューの改修

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-12-electron-settings-navigation--目的"></a>
#### 目的


<a id="task-2026-12-12-electron-settings-navigation--受け入れ条件"></a>
#### 受け入れ条件

- 設定表示中はプロジェクト／セッション欄と会話欄が隠れ、設定が作業領域全体を使う。
- 初期画面は生成画面とし、`primary-view`の直下に`secondary-view`と`settings-panel`を置く。プロジェクト欄と会話欄は`secondary-view`に属し、設定ボタンは会話領域のheader、生成画面へ戻る操作は設定領域の閉じるアイコンに置く。
- 表示、モデル接続、生成、MCP、コマンド許可、OpenAPI、Web検索を同列の設定ナビゲーションから切り替えられる。
- Helpメニューからショートカットをモーダル表示でき、メニュー名は起動時の言語設定に従う。
- 検索構文は検索欄付近の「？」アイコンにフォーカスまたはマウスを置くとツールチップで読める。
- 新規プロジェクトアイコンから名前入力ダイアログを開き、確定時だけ作成する。
- 不要な見出しと説明文を削除し、WPFの共有面・領域構成をElectronの共有CSSで表現する。
- 既存の設定検索と各設定操作は、新しい設定ナビゲーションでも動作する。

<a id="task-2026-12-12-electron-settings-navigation--実施順"></a>
#### 実施順

1. 既存Electron DOM、設定検索、プロジェクト作成、IPC、GUIスモークの契約を確認する。
2. 失敗するDOM/契約テストを追加する。
3. 画面領域・設定ページ切替・ダイアログ・ツールチップを実装する。
4. Electron Main/Preloadの安全なHelpメニュー連携とローカライズを実装する。
5. 仕様、GUIスモーク、関連テストを更新して検証する。

<a id="task-2026-12-12-electron-settings-navigation--検証範囲"></a>
#### 検証範囲

Node.jsのElectron表示契約・設定検索・ローカライズsuite、Node.js通常suite、Electron GUI統合スモークを実行する。GUI表示の統合確認が実行環境のデスクトップ制約で観測できない場合は、その制約と未確認範囲を記録する。

<a id="task-2026-12-12-electron-settings-navigation--設計上の注意"></a>
#### 設計上の注意

設計原則は `POL-001`、`POL-002`、`POL-007`、`POL-008`、`POL-011`、`POL-012`、`POL-013`、`POL-014`、`POL-015` を適用する。ユーザー管理の `docs/REQUIREMENTS.md` は変更せず、機能仕様のみを更新する。


<a id="task-2026-12-12-electron-ui-polish"></a>

<a id="task-2026-12-12-electron-ui-polish--2026-12-12-electron-ui整合とセッション承認導線"></a>
### 2026-12-12 Electron UI整合とセッション承認導線

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-12-electron-ui-polish--対象と根拠"></a>
#### 対象と根拠

- 対象はツールチップ、Project／Session一覧、検索入力、設定の共通パネル、Sessionコマンド承認、Sessionコンテキストメニューである。
- 関連方針は `POL-013`（GUI操作から最終表示まで検証）と `POL-014`（報告経路の再現・検出漏れ確認）。要求正本 `docs/REQUIREMENTS.md` の内容は変更しない。
- 現状の調査では、Session選択色を通常背景が後から上書きする規則がある。コマンド承認UIはSettings配下に固定され、選択中Sessionを暗黙に保存先とする。

<a id="task-2026-12-12-electron-ui-polish--作業順"></a>
#### 作業順

1. 失敗回帰テストを追加し、吹き出しの向き、選択色の可読性、Project／Session行の階層・伸長、検索クリアSVG、共有背景・グループStyleを固定する。
2. コマンド承認を各Sessionの`...`メニューに結び、対象Sessionを明示したDialogから読込・保存する。Settingsから旧表示を除く。
3. Sessionサブメニューはhoverとキーボードfocusで開き、ポインターが所有項目とサブメニュー間を移動しても閉じないようにする。
4. 影響するElectron UI suite、スモーク契約、構文・差分検査を実行し、可能なら正規配布先へ上書きする。

<a id="task-2026-12-12-electron-ui-polish--受け入れ確認"></a>
#### 受け入れ確認

- 選択中Session名が選択面上で読め、Project選択面は不透明である。
- ProjectボタンとSessionボタンが一覧行幅を埋め、操作アイコンは枠線なし。Project行自体は枠線なし。
- SettingsとProject欄の面色は同じ共有トークン。複数グループの角丸・文字太さは共通Styleで揃う。
- SessionメニューからそのSessionの承認Dialogを開き、正しいSessionに保存できる。Session submenuはhover/focusで開く。
- テストで確認した内容と実画面／配布物の未確認条件を分けて報告する。


<a id="task-2026-12-13-config-gui-defaults-logs"></a>

<a id="task-2026-12-13-config-gui-defaults-logs--設定gui初期値診断ログの統合"></a>
### 設定GUI・初期値・診断ログの統合

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-13-config-gui-defaults-logs--対象要求"></a>
#### 対象要求

- `REQ-016`: `config.json` の全設定を意味上適切なGUIから編集し、全設定を初期値へ戻せること。
- `REQ-017`: 起動・診断・ワークフローのログを単一名のJSONLへ集約すること。

<a id="task-2026-12-13-config-gui-defaults-logs--受け入れ条件"></a>
#### 受け入れ条件

1. `config.example.json` は廃止し、そこにあった初期値を `config.defaults.json` に移行して初期値の正本とする。
2. 現行 `config.json` の全キーと入れ子項目をGUIから編集し保存できる。項目は責任に沿った設定ページ・グループへ置く。
3. 全設定初期化操作は明確な確認を経て、初期値全体（`core_workflow_enabled` を含む）を原子的に保存する。
4. 通常ログ、起動失敗、ワークフロー診断、ログ収集は同じJSONLファイル名を使う。
5. 対応するヘッドレス回帰テストを追加し、NodeテストスイートとGUI関連受け入れ確認を実行する。

<a id="task-2026-12-13-config-gui-defaults-logs--実装順"></a>
#### 実装順

1. 既定値と設定編集契約の失敗テストを先に追加する。
2. `config.example.json` の初期値を `config.defaults.json` へ移行し、設定検証・安全な保存・全設定初期化を実装する。
3. 設定GUIに残りの `config.json` 項目を意味別に配置し、保存・適用・再起動要否を明示する。
4. 診断ロガー、bootstrap、workflow diagnosis、bundle、利用者向け診断導線を単一JSONLへ移行する。
5. README・仕様・テスト資料を更新し、差分とテスト結果をレビューする。

<a id="task-2026-12-13-config-gui-defaults-logs--リスクと確認点"></a>
#### リスクと確認点

- 設定ファイル内のパスや言語など起動時に消費される項目は、保存後に再起動が必要となる場合がある。画面で適用状態を誤認させない。
- 初期化は設定ファイル全体を置換する操作なので、ダイアログで対象を明記し、キャンセル可能にする。
- 既存作業ツリーには本件と無関係な未コミット差分が多数ある。無関係な差分を上書き・整理しない。

<a id="task-2026-12-13-config-gui-defaults-logs--実施結果"></a>
#### 実施結果

- 初期値の移行、GUI入力経路、初期化IPC、JSONL統合と対応する回帰テストを実装した。
- 設定編集・初期化・診断ログの対象テストとNodeテスト分類表は通過した。
- 全Nodeスイートは1893件中1886件成功、7件失敗。5件は実行ホストのhard-link／junction権限制約、2件は既存のセッション行UI契約に関する失敗。
- Electron GUI統合スモークは起動直後に終了コード `2147483651`、stdout/stderr空で失敗し、対話画面の最終状態を確認できなかった。
- GUIスモークを通過できていないため、要求の受け入れ状態は未確定とする。


<a id="task-2026-12-13-conversation-presentation-adjustments"></a>

<a id="task-2026-12-13-conversation-presentation-adjustments--会話画面の表示調整"></a>
### 会話画面の表示調整

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-13-conversation-presentation-adjustments--対象と方針"></a>
#### 対象と方針

REQ-013が求める会話結果の可読性に対して、既存会話モデル・操作経路を保ちながら会話画面の表示順と視覚上の整列を調整する。POL-013とPOL-014に従い、DOM・スタイル・操作ラベルを契約テストで確認する。

<a id="task-2026-12-13-conversation-presentation-adjustments--作業順"></a>
#### 作業順

1. 会話描画とサイドバーのDOM、共通buttonのCSS、SVG一覧、既存GUI契約を調べる。
2. アイコン操作、出力trigger配色、一覧順、会話方向、ラベル、placeholderの回帰テストを先に追加する。
3. DOM生成と共通クラスを更新し、表示専用のCSSを追加する。
4. 関連GUI suiteと全テストを実行し、Electron GUIスモークを試す。
5. テスト成功後、標準`dist/`を上書き更新する。

<a id="task-2026-12-13-conversation-presentation-adjustments--受け入れ条件"></a>
#### 受け入れ条件

- 文脈、翻訳、分岐の操作はアイコンbuttonで、アクセシブルな名前と補助ツールチップを持つ。
- 会話export triggerの通常・hover・active色は同列menu操作と共有規則を使う。
- サイドバーでは全プロジェクト一覧を最近セッション一覧より前に表示する。
- 送信済み依頼は右、回答は左に配置し、回答ラベルは左揃えにする。
- 依頼項目に可視の「依頼」ラベルを付けず、Composer placeholderを「入力してください」にする。
- GUI契約suite、全通常suite、リンク操作専用suiteを実行し、結果を区別して報告する。
- GUIスモークと標準配布ビルドの結果を記録し、未確認の最終描画を成功扱いしない。

<a id="task-2026-12-13-conversation-presentation-adjustments--実施記録"></a>
#### 実施記録

`src/electron/index.html`、`src/electron/project-ui.js`、`src/electron/styles.css`で表示と操作を更新し、英語表示辞書と`docs/SPECIFICATION.md`へ反映した。回帰契約を`tests-node/electron/conversation-presentation-contract.test.js`に追加し、GUI Foundation suiteに登録した。

- 会話文脈・翻訳・分岐を既存SVG付きアイコンbuttonに変更し、アクセシブル名とツールチップを残した。翻訳は文字操作を示す`dialog-text.svg`を使う。
- 書き出しサブメニューtriggerが共通button classを上書きしていたため、クラス追加方式へ変更し、同列menu操作と同じ前景色を明示した。
- 最近のセッション一覧をプロジェクト一覧の後へ移した。
- ユーザー依頼を右、回答を左に揃え、回答ラベルは左揃えとした。依頼の可視ラベルを除き、入力案内を「入力してください」にした。
- `node --test tests-node/electron/project-context-menu-dialog.test.js tests-node/electron/conversation-presentation-contract.test.js`: 15件成功。
- `npm run test:all`: 1,934件成功、失敗0件、5件スキップ。
- `npm run test:all:links`: 5件成功。専用fixtureのリンク作成suiteのみ昇格実行。
- `npm run smoke:electron`: 終了コード`2147483651`で起動直後に終了し、表示状態は未確認。
- `npm run smoke:packaged-electron`: 配布物検査の前段で再パッケージを試み、GitHubのDNS制限（`ENOTFOUND github.com`）で停止。生成済み配布物の起動状態は未確認。
- `ATARAXIA_PACKAGE_OVERWRITE=1 npm run package:desktop`: 成功。Windows x64、Electron 45.6.1の配布物を標準出力先`dist/electron-windows-x64/Ataraxia-win32-x64`へ更新した。通常実行はGitHubのDNS制限で失敗したが、権限付き実行で同じコマンドを再試行して完了した。
- `git diff --check`: 成功。


<a id="task-2026-12-13-electron-ui-control-catalog"></a>

<a id="task-2026-12-13-electron-ui-control-catalog--electron-gui-共通コントロール層の導入計画"></a>
### Electron GUI 共通コントロール層の導入計画

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-13-electron-ui-control-catalog--目的"></a>
#### 目的

標準HTML要素の操作・アクセシビリティ上の意味を保ちながら、要素と名前付きクラスの組み合わせで寸法、余白、境界、テーマ色、操作状態を統一する。仕様の正本は`docs/SPECIFICATION.md`とし、この資料は実装の順序と確認結果を記録する。

<a id="task-2026-12-13-electron-ui-control-catalog--対象範囲"></a>
#### 対象範囲

1. 現行の静的HTMLとJavaScript動的生成を棚卸しし、共通クラスの付与漏れを検出する回帰テストを追加する。
2. コントロール用寸法トークン、要素・クラス単位の基底スタイル、意味的な状態スタイルを定義する。
3. 静的HTMLと動的生成Adapterを移行し、ボタン、入力、選択、ダイアログ、グループ、開閉部品の共通規則を適用する。
4. 画面固有のレイアウト責務とコントロールの外観責務を分離し、共通クラスを迂回する重複ルールを縮小する。
5. DOM契約テスト、GUI操作スモーク、Node.jsテスト一式を実行し、標準`dist/`を更新する。

<a id="task-2026-12-13-electron-ui-control-catalog--受け入れ確認"></a>
#### 受け入れ確認

- 静的HTMLの操作要素が、要素型に対応する名前付き共通クラスを持つ。
- 動的生成する操作要素が共有生成Adapterを経由し、同じクラスを得る。
- 通常・ホバー・押下・フォーカス・無効状態、寸法、余白、角丸を名前付きトークンと共有クラスで定義する。
- ボタン、入力、選択、ダイアログ、設定グループの既定外観を要素とクラスの組で指定する。
- `ui-control-catalog`契約テスト、GUI Foundation関連suite、配布版GUIスモークで操作・表示を確認する。

<a id="task-2026-12-13-electron-ui-control-catalog--実施記録"></a>
#### 実施記録

- `docs/SPECIFICATION.md`へElectron共通コントロールカタログを正本として追加した。WPF記述は移行元の記録として適用範囲を明確化した。
- `button.ui-button`、`input.ui-input`、`select.ui-select`、`textarea.ui-textarea`、`dialog.ui-dialog`、`fieldset.ui-group`、`label.ui-label`、`details.ui-disclosure`、`summary.ui-disclosure-trigger`を静的HTMLとCSSへ適用した。
- `src/electron/ui-control-catalog.js`を動的要素生成Adapterとして追加し、Project、MCP、OpenAPI、model parameterの生成経路から利用した。
- コントロール寸法・余白用CSS変数と、要素・クラス別の基底外観を追加した。チェックボックス、ラジオ、範囲入力はテキスト入力用最小高さの対象外にした。
- DOM/スタイル契約とAdapterテストを追加し、HTML完全一致に依存していた既存契約も名前付きクラスを確認する形に更新した。
- `npm run test:all`: 1,929成功、5スキップ、失敗0。
- `npm run test:all:links`: 5成功、失敗0。
- `npm run smoke:electron`: Electronが起動直後に終了コード`2147483651`を返し失敗。画面操作・最終描画は確認できず、GUI受け入れは未完了。
- `npm run smoke:packaged-electron`: 一時パッケージ処理がGitHubのDNS解決`ENOTFOUND github.com`で停止し、配布版GUIスモークは未確認。
- `ATARAXIA_PACKAGE_OVERWRITE=1 npm run package:desktop`: 成功。Windows x64、Electron 45.6.1を標準出力先`dist/electron-windows-x64/Ataraxia-win32-x64`へ更新した。
- GUIを実際に表示するスモークが未完了のため、描画結果の受け入れ確認が残る。失敗を環境制約と製品不具合のどちらかに断定していない。


<a id="task-2026-12-13-koboldcpp-config-unification"></a>

<a id="task-2026-12-13-koboldcpp-config-unification--koboldcpp設定の-configjson-統合計画"></a>
### KoboldCpp設定の `config.json` 統合計画

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-13-koboldcpp-config-unification--目的"></a>
#### 目的

`koboldcpp-settings.json` を設定の正本から外し、KoboldCppの接続・配置・起動・生成設定を `config.json` の `koboldcpp` 項目へ統合する。既存利用者の設定値は初回起動時に移し、移行後はGUI、Electron、CLIが同じ設定を読む。

<a id="task-2026-12-13-koboldcpp-config-unification--作業順"></a>
#### 作業順

1. `configs/config.defaults.json` にKoboldCpp既定値を含め、既定値・既存config・旧JSONからの移行を検証する。
2. Electronの設定読込、GUI編集、保存、全設定初期化、起動処理を統合後のconfigへ接続する。
3. CLIと関連テスト・初期化資料から別ファイル参照を除き、旧ファイルの移行以外の読書きをなくす。
4. READMEと仕様書を更新し、全テスト、設定移行回帰、GUIスモークを実行する。
5. 必須テスト成功後に標準 `dist/` 出力先を上書き更新する。

<a id="task-2026-12-13-koboldcpp-config-unification--受け入れ確認"></a>
#### 受け入れ確認

- 既存 `config.json` の他項目を保持しながら、旧モデル設定を `koboldcpp` へ一度だけ移せる。
- 新旧どちらの入力でも `koboldcpp` の完全な設定値が得られ、以後の保存先は `config.json` だけとなる。
- 全設定初期化でKoboldCpp設定を含む全項目が `configs/config.defaults.json` に戻る。
- GUIとCLIのモデル設定・起動処理が別設定ファイルを要求しない。
- `configs/koboldcpp-settings.json` と通常運用上の `koboldcpp_settings_path` 参照を廃止する。


<a id="task-2026-12-14-electron-migration-completion"></a>

<a id="task-2026-12-14-electron-migration-completion--electron移行の完了判定と旧基盤整理計画"></a>
### Electron移行の完了判定と旧基盤整理計画

> **計画状態:** 未完了作業は[`開発計画`](DEVELOPMENT_PLAN.md)へ集約済み。この資料は集約前の計画案・履歴であり、進捗の正本ではない。

<a id="task-2026-12-14-electron-migration-completion--目的"></a>
#### 目的

Electron版をWindows上で継続利用できる状態に保ちながら、旧PowerShell／WPF経路との機能差、移行検証の抜け、OS別の未確認範囲を明確にし、旧基盤を安全に整理できる完了判定を作る。

この資料は開発計画であり、製品要求を追加・変更せず、実装開始の包括的な許可も意味しない。要求の正本は [`../REQUIREMENTS.md`](REQUIREMENTS.md)、現行動作は [`../SPECIFICATION.md`](SPECIFICATION.md)、実装方針は [`../DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md)、移行段階と現状は [`../ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) と [`../NODEJS_MIGRATION_TRACEABILITY.md`](NODEJS_MIGRATION_TRACEABILITY.md) に従う。

<a id="task-2026-12-14-electron-migration-completion--現状認識"></a>
#### 現状認識

- `MIG-07` は旧PowerShellの392件の`Test-Case`について、移行先の個別assertion照合と未確認ケースの整理が残っている。
- `MIG-08` のWindows実行経路とNode 22/24のWindows・macOS・Linux CIは用意されているが、remote CI結果、macOS/Linuxの実OS確認、署名は未確認である。
- `MIG-09` と`MIG-10`は主要なProject／Session／会話経路が移行済みだが、利用者データ、OS別の実画面、native pickerなど実環境に依存する確認が残っている。
- `MIG-13` はKoboldCpp関連の実装・合成データ検証がある一方、実バイナリ・実モデルを使った確認は未完了である。
- 2026-12-14の品質計画では、Windows x64配布物のGUI smokeと標準配布ビルドが成功した。通常権限のGUI smokeはこの実行環境でAppContainer初期化エラーとなり、通常権限での起動成功は確認できていない。

以上は現行の移行記録から転記した開始時点の観測であり、着手時に実装・テスト・CIの最新状態と照合して更新する。

<a id="task-2026-12-14-electron-migration-completion--優先順と受け入れ条件"></a>
#### 優先順と受け入れ条件

<a id="task-2026-12-14-electron-migration-completion--優先度1-移行台帳の未照合を閉じる"></a>
##### 優先度1: 移行台帳の未照合を閉じる

- 旧`Test-Case` 392件を個別に読み、Node側の対応テスト、部分対応、意図的な廃止・対象外のいずれかへ結び付ける。
- `covered`、`partial`、`unreviewed`の件数を根拠付きで更新し、未レビューを完了と扱わない。
- 仕様、GUI操作、設定、永続データ、外部依存、OS APIとテストカタログの参照切れ・重複・未分類を検査する。
- **受け入れ:** `unreviewed`が0件。`partial`は不足動作と後続作業を特定し、対応済みと区別される。台帳検査テストが通る。

<a id="task-2026-12-14-electron-migration-completion--優先度2-windowsの通常利用経路を確認する"></a>
##### 優先度2: Windowsの通常利用経路を確認する

- 通常権限でのGUI起動失敗を、対話デスクトップ上で同じ配布成果物・同じ起動引数から再現する。
- AppContainer、ユーザーデータ領域、ローカルモデル接続、ログ出力、終了処理の境界を観測し、昇格が不要な通常利用条件を確認する。
- 配布成果物と開発起動を区別し、クリーンなユーザーデータ領域で初回起動・再起動・設定保存・ログ作成を確認する。
- **受け入れ:** 通常権限のWindows利用者で配布GUIが起動し、主要なProject／Session／会話操作と永続化を確認できる。制約が残る場合は、原因・影響・必要な利用条件を特定し、成功扱いにしない。

<a id="task-2026-12-14-electron-migration-completion--優先度3-未移行部分移行機能を優先度順に完了する"></a>
##### 優先度3: 未移行・部分移行機能を優先度順に完了する

- `MIG-07`の照合結果を使い、ユーザー可視機能の欠落、安全境界の差、データ保持差の順に不足を評価する。
- `MIG-09`／`MIG-10`の利用者データ移行・native picker・OS別GUI経路と、`MIG-13`の実KoboldCpp経路を独立した検証laneへ分ける。
- 各項目は既存要求ID、データ形式、操作経路、失敗時の不変条件、必要なテストsuiteを明記してから縦切りで実装する。
- **受け入れ:** 各機能がNode通常テスト、必要な専用統合テスト、Windows可視GUIでそれぞれ検証される。実データや実モデルを使えない場合は合成検証と環境未確認を明確に分離する。

<a id="task-2026-12-14-electron-migration-completion--優先度4-os別の再現可能な検証結果を得る"></a>
##### 優先度4: OS別の再現可能な検証結果を得る

- `.github/workflows/node-platform-tests.yml`の実行履歴を確認し、Windows/macOS/LinuxのNode 22/24通常・リンク専用suiteの結果を記録する。
- 配布GUI smokeのOS別実行条件と結果を、通常suite・loopback統合・対話デスクトップ確認と分ける。
- 利用者向け配布対象をWindows x64に限定する現行方針と、他OSでのCI用一時bundleを混同しない。
- **受け入れ:** 各OS・Node版の成功、失敗、未実行を個別に示し、未取得の結果を合格としない。既存のworkflowで実行できない検査は不足する権限・runner・GUI条件を明示する。

<a id="task-2026-12-14-electron-migration-completion--優先度5-旧powershellwpf経路の削除判定"></a>
##### 優先度5: 旧PowerShell／WPF経路の削除判定

- 対応する受け入れ条件が満たされた範囲だけを削除候補にする。利用者向けCLI、既存データ移行、運用スクリプトなどElectron GUIと異なる責務を持つ旧経路を一括削除しない。
- 起動入口、CI、テスト、資料、配布物、依存参照から旧経路への参照を棚卸しする。
- 削除は機能単位に分割し、参照ゼロ、置換先、復旧方法、対象テストを示す。削除後に影響suiteを実行する。
- **受け入れ:** 各削除単位に置換先と回帰証拠があり、未移行の別責務を壊さない。残存する旧経路には担当と継続理由が付く。

<a id="task-2026-12-14-electron-migration-completion--実施順"></a>
#### 実施順

1. 開始時点の`ARCHITECTURE_REDESIGN.md`、移行traceability、suite catalog、remote CI結果を照合する。
2. `MIG-07`の未照合一覧を更新し、機能不足と証拠不足を分類する。
3. Windows通常権限GUI起動・利用者データ領域・ログの確認を独立した受け入れlaneとして実施する。
4. 機能欠落とデータ保持リスクを評価し、`MIG-09`、`MIG-10`、`MIG-13`の個別実装候補を順序付ける。
5. 影響スイートの通常・権限別テストを実行し、必要なGUI・実プロセス確認を別途行う。
6. OS別CIの実結果を記録し、未対応runnerや実環境不足を残課題として分ける。
7. 受け入れ済みの単位だけ旧PowerShell／WPF経路を整理する。GUI実行成果物に影響する変更は必須テスト通過後に標準`dist/`を更新する。
8. 各段階の結果、未達条件、所有者、次の判断点を本資料と該当する移行台帳へ反映する。

<a id="task-2026-12-14-electron-migration-completion--実施境界とリスク"></a>
#### 実施境界とリスク

- この計画の登録だけでは、`docs/REQUIREMENTS.md`や`docs/DESIGN_PRINCIPLES.md`の変更を許可しない。
- 実利用者のProject／Sessionデータ、個人の設定・ログ、モデルファイルを調査fixtureへ取り込まない。
- 実モデル・外部サーバー・実ネットワーク・昇格権限が必要な確認は通常suiteから分離し、必要な許可と環境を確保できない場合は開始しない。
- CIにおけるOS matrix成功は、そのOS上の対話GUI、実モデル、native picker、署名・installerの確認を代替しない。
- 本計画は進行順と完了条件を記述する。各実装作業はユーザー依頼と既存要求の範囲で着手し、完了条件を満たさない段階を完了扱いにしない。

<a id="task-2026-12-14-electron-migration-completion--状態"></a>
#### 状態

計画作成時点では、開始状態の棚卸しを上記の既存資料から転記した。新しい検証・実装はまだ行っていない。開始時の再監査で差異があれば、計画の前提を更新してから作業を分割する。


<a id="task-2026-12-14-quality-improvements"></a>

<a id="task-2026-12-14-quality-improvements--資料診断画面品質の改善計画"></a>
### 資料・診断・画面品質の改善計画

> この資料は個別作業の履歴である。未完了作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。記載時点の状態を現行の完了根拠にしない。

<a id="task-2026-12-14-quality-improvements--目的と範囲"></a>
#### 目的と範囲

既存の提案「資料の整理、ログ強化、デザイン改善、UX改善」を、受け入れ可能な作業単位に分けて実施する。製品要求や設計原則は変更しない。要求の正本は [`../REQUIREMENTS.md`](REQUIREMENTS.md)、設計方針は [`../DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md)、現行動作は [`../SPECIFICATION.md`](SPECIFICATION.md)、GUI確認の証拠は [`../GUI_OPERATION_VERIFICATION.md`](GUI_OPERATION_VERIFICATION.md) とする。

本計画では既存資料を一括統合しない。役割を索引から辿れる状態にし、長い履歴は日付と対象を保って残す。作業ツリーにある無関係な既存差分は変更しない。

<a id="task-2026-12-14-quality-improvements--優先順と受け入れ条件"></a>
#### 優先順と受け入れ条件

1. **資料の案内と現在地**
   - 計画・要求・仕様・設計・確認証拠の役割が [`../README.md`](README.md) から辿れる。
   - この計画に作業範囲、実装順、検証結果、未完了の条件を記録する。
   - 古い日付付き記録を現在の状態と誤認させない。
2. **診断ログの相関**
   - 統合JSONLの各イベントにプロセスID、ロガー識別子、ロガー内連番を付ける。
   - セッション復帰点の一覧・作成・復元・削除・容量確認・未参照データ整理について、同一操作IDで開始・成功・失敗を追跡できる。
   - 依頼本文、Project名、Session ID、例外メッセージを診断イベントへ加えない。失敗時は固定error codeと制限済みstackだけを扱う。
3. **デザイン基準**
   - 通常テキストと会話本文の基準を共有する14px tokenへ集約する。
   - 会話文字倍率100%が14pxであることと、倍率計算・描画への反映をテストで固定する。
4. **エラー時のUX**
   - 復帰点操作の失敗は、利用者には短く安全な案内を表示し、詳細を統合JSONLで追跡できる。
   - busy状態とストレージ・権限・破損などの失敗を可能な範囲で区別する。内部pathや例外本文は画面に出さない。
   - 画面通知は状態変化を伝え、通知専用の永続ラベルを追加しない。
5. **回帰しやすい状態遷移の安定性**
   - セッション復帰点の一覧・容量確認と保存・復元・削除が同時に呼ばれても、一時的な不整合や安全検査エラーを利用者へ返さない。
   - GUIスモークは設定画面、フォーカス、セッション操作、ダイアログ、会話補助機能を実画面の操作経路で検証し、失敗時に失敗契約と診断値を特定できる。
6. **設定画面と主要操作の視認性**
   - 設定検索・詳細グループの表示位置、タブ状態、スクロール復元を実画面の矩形で検査する。
   - セッション操作、会話補助、ダイアログのフォーカス復帰、最小操作サイズ、アクセシブル名の失敗を個別に分類し、原因に対応した回帰テストで固定する。

<a id="task-2026-12-14-quality-improvements--実装順"></a>
#### 実装順

1. 現行資料索引と関連するPOL-013/POL-014を確認し、本計画を登録する。
2. ロガーの相関メタデータと復帰点操作の診断契約をテスト先行で実装する。
3. 共有文字サイズtokenを適用し、通常表示・会話本文のテストを更新する。
4. 復帰点管理のエラー表示と診断記録を同じ操作経路で確認する。
5. Node通常・リンク専用suiteを実行し、GUI smokeを実行して結果を分けて記録する。
6. GUI smokeの失敗契約を重要度と共有原因で分類し、操作経路を再現して縦切りで修正する。
7. 必須確認に成功した場合に限り、既定の配布先を更新する。

<a id="task-2026-12-14-quality-improvements--実施状況"></a>
#### 実施状況

以下は調査・実装の時系列記録であり、「その時点では未達」とする記述は後続の修正で更新されている場合がある。現在の受け入れ状況は「検証記録」と「残作業」を正本とする。

- 資料索引は役割別の既存構成を維持し、本計画を [`../README.md`](README.md) から辿れるようにした。要求・設計原則・仕様・GUI証拠の正本を冒頭に示し、日付付き計画に今回の範囲と受け入れ条件を記録した。
- JSONLイベントに`process_id`、`logger_instance_id`、`event_sequence`を追加した。復帰点の各操作は`operation_id`で開始・成功・失敗を対応させ、ログからProject名・Session ID・依頼本文・例外本文を除外する契約をテストで固定した。
- 通常テキストの共有tokenを14pxとし、会話の100%表示も14pxに揃えた。remベースのレイアウト基準は維持した。
- 復帰点操作の失敗通知を汎用文と安全な固定形式のエラーコードに揃え、例外メッセージや内部pathを表示しないようにした。busy状態は既存の専用案内へ分岐する。
- GUI統合スモークの実測で復帰点一覧と削除の競合を再現したため、同一セッションの一覧・容量読取も変更キューで直列化し、実ファイル競合テストを追加した。
- 設定検索の画面操作・検索先ラベル・スクロール復元とプロジェクト削除の一時通知は、GUIスモークで通過した。
- 設定詳細レイアウトの失敗時に、対象コントロール、表示矩形の有無、候補数、現在の設定ページを記録するよう診断を拡張した。以前の失敗原因は監査処理が選択時のページを固定して参照し、切替後の詳細領域を調べていなかったことだった。現在ページを追跡するよう直し、通常・最小ウィンドウの両方で実到達性を確認した。
- 最近のセッション一覧のGUI確認で、初期表示ですでに開いている`details`をsmokeがもう一度クリックして閉じていた。閉じているときだけ開く操作に改め、Session選択後に最近一覧側へフォーカスが戻ることも確認する回帰条件を加えた。修正後の実画面スモークでは一覧6件、Project/Session識別、選択状態、フォーカス、表示領域内の配置がすべて通過した。
- アーカイブ済みOpen WebUI取込の判定を、通常のProject一覧buttonではなく保存済みSession metadataから確認するよう直した。ソース契約テストは通るが、実画面スモークでは`archived`、`pinned`、タグの保存値が期待と一致せず、取込後のmetadata引継ぎは未解決。
- Sessionプロフィールの選択と保存、`@none`/継承状態の永続化はGUI操作で成功していたが、到達性監査がPopover内の項目をサイドバーのスクロール領域と比較していた。監査を画面表示領域に基づくものへ分け、親コンテキストメニュー内のスクロールと8 DIPのウィンドウ境界丸め許容を扱うようにした。再スモークでプロフィール選択/到達性/レイアウトが通過した。
- GUIスモークの短い失敗一覧とプライバシー保護付きJSONL診断の間にあった古い診断契約を更新した。MCP一覧表示状態を安全な真偽値で診断へ残し、スナップショットとSession操作の既存テストを現在の構造化結果に合わせた。失敗時に機微情報を含む全診断を標準エラーへ出さない仕様を維持した。
- Session操作Popover内のプロフィール選択起点は、親メニューが画面下に配置され到達できない状態を再現した。共通配置関数で右クリックと「…」起動の両方をviewport内へ収め、最新GUIスモークでは8箇所すべてが到達可能になった。
- 個人メモリ管理の取消通知は数秒後に消えるため、フォーカス復帰待ちと同じ時点で判定すると通知確認を取りこぼす。dialog終了直後に通知を採取し、catalog不変・dialog終了・focus復帰を別々に評価するよう変更した。Node契約テストでは取消通知と保存状態が通過したが、実GUIのfocus復帰と挿入は引き続き未達。
- GUIスモークは開始時に非アクティブ表示のままフォーカス操作を行っていた。実Windowを入力可能状態にする開始条件をテストで固定したが、昇格GUIスモークでMCP起点は接続済み・有効・表示中でもfocusされず、全体のフォーカス結果に改善がなかった。実行ホストのOSレベル入力フォーカスが制約されている可能性があり、UI不具合と断定できない。
- Session右クリックPopoverは、実ブラウザーでは非同期のtoggleイベント後に配置する一方、コンテキストメニュー操作時点の境界配置が未確定だった。開く前に共通配置計算を実行し、画面端での座標と右クリック時の親要素への伝播抑止を回帰テストで確認した。
- GUI失敗診断にはアクセシビリティ監査の未命名件数、開示/ボタン/フォームの寸法集計、Chromiumアクセシビリティ木の未命名数とdialog確認状態を保持し、DOM ID・本文・資格情報は記録しない。実画面のDOM名監査では未命名0件だったが、Chromium木を含む総合判定と開示対象の検出は未達のため、受け入れを保留している。
- 直近のGUIスモークではMstyクイックリクエストの挿入も通過した。未達項目はアクセシブル名、開示コントロール最小サイズ、MCP OAuth/OpenAPI/resource/promptダイアログのフォーカス復帰、Quick Request取消、個人メモ管理/フォーカス/挿入、ネイティブキーボードフォーカス、絵文字picker、composer操作群。
- ダイアログの共通focus復帰先は、closeイベント時ではなく非同期処理完了後の復帰時点に解決する契約へ変更した。削除・切断で起点が無効化される場合の代替focus先を選べる回帰テストは通過したが、実GUIスモークでMCP OAuthとOpenAPIのfocus確認は依然失敗している。実際の画面遷移原因は未解決。
- Quick Request変数ダイアログと個人メモリ管理・挿入ダイアログも共有focus復帰Adapterへ接続し、個人メモリ管理では非同期処理後に再有効化される起点をclose後に解決する契約を追加した。対象のフォーカス復帰単体・契約テストは通過したが、実GUIスモークの失敗件数は変わらず、実経路での原因修正は確認できていない。
- 実画面スモークでセッション操作内のプロフィール起点が画面下端外（top 622.9、bottom 666.9 CSS px）にあり、配下の選択欄と保存ボタンは画面内にある観測を得た。セッション操作Popoverに最大高さと内部スクロールを設定しレイアウト契約を追加したが、再スモークでも起点は画面外のままで、操作の到達性は未達。次はPopoverの実測矩形・スクロール量と、起点を開く操作の直後状態を診断して配置原因を特定する。
- 設定ナビゲーションのアクセシブル名「設定タブ」が英語静的UI辞書から欠けていたため追加した。これにより全静的HTML文言の翻訳検査を含む通常suiteが再び通過した。
- 画面遷移監査が設定drawerを7件に固定していたが、アプリケーション設定を含む8件が存在した。実際のtab配列と照合するよう修正し、GUIスモークで全drawer操作と画面遷移複合条件が通過した。
- GUI統合スモークの結果は下記の実行記録へ記録する。画面描画・操作契約が失敗した場合は成功扱いにしない。
- GUIスモークの再診断で、入力前にElectron Windowが自動最小化される期限が1秒（別経路で30秒）だったこと、絵文字アイコンを`img`として探してCSSのSVG maskを見落としていたこと、設定・OpenAPI確認が非表示drawerを操作していたこと、ネイティブTab順を固定IDで誤判定していたこと、非表示のconversation panelを含めてcomposer寸法を評価していたことを特定した。期限、SVG診断、画面表示とdrawer選択、操作到達性判定を修正し、キーボード焦点・絵文字全50項目・composer群は実画面で通過した。
- OpenAPIの後続操作は別画面へ移った後にdrawerを再選択するよう変更した。Sessionプロフィールのhover submenuは起点をすでにfocusしていると再度のfocusイベントが発生しないため、pointerenter経路から開くようスモーク操作を修正し、8箇所すべての実測配置が通過した。
- 文章比較の適用後に共通dialog focus処理が起点buttonへ戻すため、下書き入力欄へのfocusを上書きしていた。適用時は下書き欄、取消時は起点buttonへ戻す契約に直し、通常・英語locale双方の適用確認が通過した。
- 英語localeスモークは、プロフィール設定を閉じたまま設定内コントロールを呼ぶ、設定画面を開いたままProject sidebar・会話を試す、必須入力拒否後のProject作成dialogを閉じず次のmodalを開く操作順の不備を持っていた。設定drawerの選択と開閉を操作し、Project作成dialogをキャンセルしてから次の操作へ進むよう変更した。作成dialog、プロフィール管理/取込、temporary chatのfocus復帰も共有契約へ寄せ、個別テストを追加した。
- GUIレイアウト監査で、Projectのrename・アーカイブ済みSession・Quick Request管理dialogがProject一覧行内に生成されていることを検出した。共有dialog layer直下へ移し、Project項目のレイアウト・スクロール・開閉状態の影響を受けない構造に修正した。dialog配置の回帰テストを追加した。
- 共有dialog layer修正後の通常GUIスモークを再実行したが、2回とも画面操作開始前にElectron子プロセスが終了コード`2147483651`で終了した。startup log、stdout、stderr、Chromium logは空で、残存Electron/Ataraxiaプロセスもなかった。これはアプリ内のダイアログ監査失敗とは別の起動時障害として扱い、原因未確定とする。
- 直近の完全GUIスモーク（`2026-12-14T02:01:14Z`）では、日本語locale側を通過した後、英語locale側の`temporaryChatCancelled`、`mcpResourceBrowser.closeReturnedFocus`、`mcpPromptBrowser.closeReturnedFocus`が未達だった。英語localeで表示中コントロールの未操作数は0。画面遷移が非表示状態を使っていた問題は修正済みだが、この3つのclose後focus契約はまだ通過していない。安全なfocus状態診断を追加した再試行は`02:06:06Z`に英語locale開始前のGUI gateで終了し、その実行ではlocale用focus診断が得られなかった。製品不具合か実行経路かは未確定とする。
- 12月14日後半の再現では、共有dialogの遅延focus復帰timerが、後から閉じたdialogのfocus先を上書きしていた。dialog close世代をdocument単位で管理し、別modalが開いている間や後続dialogが閉じた後は古いtimerを無効化した。Windows native dialogの遅延復帰と複数dialog間の競合を再現するテストを追加した。プロジェクト削除後は隠れる「…」ではなくProjectアコーディオンへfocusを戻し、日本語・英語両localeの実操作で確認した。
- 最終GUIスモーク直前の操作カバレッジで、後から追加されたProjectアコーディオンが操作ledgerに登録されていないケースを検出した。スモーク終端で実際に開閉し元状態へ戻す確認を加えた。全体設定`core_workflow_enabled`の確認元も、Project設定ではなくアプリケーション`config.json`へ修正した。nested diagnostic objectをboolean値として誤判定していたSession preview gateも構造検査へ直した。

<a id="task-2026-12-14-quality-improvements--検証記録"></a>
##### 検証記録

| 確認 | 結果 |
|---|---|
| 対象単体テスト | ロガー、snapshot管理、表示レイアウト、エラー表示、設定保存、GUI操作、dialog focus競合の回帰を含むNode通常suiteで確認済み |
| Node通常suite | `npm run test:all`: 401ファイル、2,009テスト、成功2,004、失敗0、skip 5 |
| Nodeリンク操作専用suite | `npm run test:all:links`: 4ファイル、5テストすべて成功。通常suiteと分けて昇格実行 |
| GUI統合スモーク | Windows x64／Electron 45.6.1で昇格実行し、387チェック、失敗0。実行時間83,944ms。表示・有効25操作は25件すべて操作済み、現行source controlの未確認0、英語localeの表示・有効操作もすべて確認。会話、設定、Project/Session、dialog、Model、MCP、OpenAPI、Web検索、会話補助と診断経路を通過し、合成データcleanupも成功 |
| GUI回帰の根本原因 | 全体設定をProject設定から読むスモークの誤り、前dialogの遅延focus timer、英語locale側の復帰待ち不足、動的Projectアコーディオンの操作漏れを修正し、それぞれ回帰テストまたは同じ実GUI経路で確認 |
| 配布ビルド | `ATARAXIA_PACKAGE_OVERWRITE=1 npm run package:desktop` 成功。Windows x64／Electron 45.6.1を標準出力先`dist/electron-windows-x64/Ataraxia-win32-x64`へ更新 |
| 実行環境制約 | 通常権限のGUI smokeはElectronのAppContainer初期化で終了コード`2147483651`となった。Windows対話デスクトップで承認済み昇格実行した同じsmokeは成功。通常権限経路の成功は確認していない。Package初回のGitHub DNS失敗はネットワーク許可後の再実行で解消 |

<a id="task-2026-12-14-quality-improvements--残作業"></a>
##### 残作業

この計画に含めた受け入れ条件は、Node通常・リンク操作専用suite、Windows GUI統合スモーク、標準配布ビルドのすべてで確認した。今回のscope内に未完了の実装・検証項目はない。将来のOS別CI実行はこのローカル作業の受け入れ範囲外であり、CI結果が未取得のOSを合格扱いにしない。

<a id="task-2026-12-14-quality-improvements--リスクと境界"></a>
#### リスクと境界

- 通常権限のGUI smokeはこの実行環境で確認できていない。昇格実行で確認できた範囲と通常権限のAppContainer制約を区別し、OS別CI結果が未取得の環境は合格扱いにしない。
- ログは一つのJSONL名`ataraxia-startup.jsonl`を維持し、診断相関情報へ利用者の依頼本文やProject/Session識別情報を含めない。


## 旧開発計画の記録

以下は当時の計画と検証記録である。現行の未完了作業・優先順位・受け入れ条件は [開発計画](DEVELOPMENT_PLAN.md) を正本とする。履歴上の残件は現状を再確認して扱う。

<a id="core-complex-query-plan"></a>

<a id="core-complex-query-plan--複雑な依頼に対するcoreの実効性計画"></a>
### 複雑な依頼に対するCoreの実効性計画

広い測定条件・安定性基準は[Coreの安定性・汎用性の検証計画](DEVELOPMENT_EXECUTION_HISTORY.md#core-reliability-plan)に記録した。両資料の未完了作業は[`開発計画`](DEVELOPMENT_PLAN.md)に集約し、本資料は測定履歴として扱う。

<a id="core-complex-query-plan--目的と根拠"></a>
#### 目的と根拠

複数の成果、制約、依存関係を含む依頼に対して、Coreが必要な作業ロールを順序付け、各ロールが依頼と前段の根拠を使って実作業を行い、検証結果に基づく回答をReporterが返せることを確認する。対象要求は `REQ-012`、`REQ-013`、`REQ-015`。`docs/REQUIREMENTS.md` は変更しない。

<a id="core-complex-query-plan--計画策定時の判断"></a>
#### 計画策定時の判断

- Coreは選択ロールだけを出力し、実行順は `workflow.roles` 配列順で定める。各ロールはユーザー目標、制約、作業対象、前段結果を受け取る。
- `scripts/AgentWorkflow.ps1` は代表的な意図を正規表現で認識し、明確な複合意図では期待ロール列を出力スキーマと意味検証に反映する。既知の複合意図の規則は未知・別表現の複雑な依頼を網羅しない。
- KoboldCppの既存E2Eはロール選択専用の行列、短い知識質問、単純なファイル作成を扱う。複数制約を持つ依頼の実行から最終回答までを一度に検証する実シナリオはない。
- Coreには作業段階ごとの独立目標フィールドがない。段階の詳細はタスク全体と前段結果、各ロールの契約を使って実行し、Core JSONに冗長な結果キーや遷移を追加しない。

<a id="core-complex-query-plan--受け入れ条件"></a>
#### 受け入れ条件

1. 複数の成果・制約を含む代表的な複雑依頼で、Coreが依頼に必要な順序付きロール列を選ぶ。
2. Plannerの成功基準、Impact Reviewerの不確実性評価、Executorの成果物、Security Reviewerの所見、Verifierの証拠が同じ依頼に対して実際に生成される。
3. 不足資料を推測で補わず、成果物に仮定または未確認事項を明示する。
4. 成果物が指定した見出し・要件を満たし、Verifierがその内容を確認する。
5. Reporterが最終段階として、ユーザーの複数条件へ日本語で直接答え、成果物と確認内容を特定する。
6. 実環境シナリオは合成タスクと隔離作業ディレクトリだけを使い、終了後にKoboldCppプロセス、ポート、一時ファイルを残さない。

<a id="core-complex-query-plan--実装順"></a>
#### 実装順

1. 合成複雑依頼の期待ロール列と完全なE2E受け入れ条件をテストに追加する。
2. KoboldCpp E2Eランナーに複雑依頼シナリオを加え、ステージ順、各結果、成果物、Verifier、Reporterを検査する。
3. 現在のローカル制約に合う範囲でCoreプロンプトの複数条件の分解、最小十分な段階選択、依存順、情報不足の扱いを明確化する。決定的な既知意図検証を壊さない。
4. 単体テストと構文確認の後、許可されたローカルKoboldCppで完全E2Eを実行する。失敗は実行状態とログから分類し、未確認を成功扱いしない。
5. 実測した結果、環境制約、残存一時物を資料へ記録し、差分を要求・設計・回帰に照らしてレビューする。

<a id="core-complex-query-plan--リスクと制約"></a>
#### リスクと制約

- ローカルモデルは長い構造化依頼で、JSON形式、ロール選択、成果物内容のいずれも不安定になる可能性がある。
- 代表シナリオの成功は任意の複雑な依頼を数学的に保証しない。未知の分野や異なる条件構造を一般化して確認するには、追加の異なるシナリオが必要となる。
- E2Eの失敗時に残すのは合成入力と技術ログだけとし、ユーザーデータを使わない。

<a id="core-complex-query-plan--実施記録の参照"></a>
#### 実施記録の参照

当時の状態・測定結果は[Core評価の実施履歴](CORE_RELIABILITY_HISTORY.md)に保管する。現行の残作業は[開発計画](DEVELOPMENT_PLAN.md)を参照する。

<a id="core-reliability-plan"></a>

<a id="core-reliability-plan--coreの安定性汎用性の検証計画"></a>
### Coreの安定性・汎用性の検証計画

> **計画状態:** 未完了作業の管理先は[`開発計画`](DEVELOPMENT_PLAN.md)。以下は測定条件・結果を保持する履歴資料であり、残件は現状を再監査してから統合計画へ反映する。

2026-12-15再監査で、旧保留集合の設定タイムアウト変更（hold-014）と開発集合（dev-015）、互換性評価後の変更（hold-018）と開発集合（dev-019）などの意味上の重複を確認した。旧保留41件を開発集合へ移し、`original_split` に元の区分を残した。現行86件はすべて開発用であり、独立した保留評価の根拠には使わない。新しい保留集合には意味カテゴリの重複検査と独立レビューが必要となる。以下の過去の測定値は当時の区分による履歴である。

<a id="core-reliability-plan--目的"></a>
#### 目的

Coreが依頼に合うロール列を生成し、構造的に安全な実行へつなげる安定性と、表現・言語・分野が変わっても機能する汎用性を測定し、確認できた範囲を明示する。対象要求は `REQ-012`、`REQ-013`、`REQ-015`。要求資料は変更しない。

<a id="core-reliability-plan--引継ぎ記録"></a>
#### 引継ぎ記録

過去の測定と引継ぎは[実施履歴](CORE_RELIABILITY_HISTORY.md)を参照する。現在の進捗は[開発計画](DEVELOPMENT_PLAN.md)で管理する。

<a id="core-reliability-plan--測定器の有効設定と過去記録"></a>
#### 測定器の有効設定と過去記録

- 2026-12-01にE2E測定器を監査し、修正前はテスト専用 `ATARAXIA_USER_DATA_DIRECTORY` を設定していなかったため、子プロセスの `Import-KoboldCppSettings` がユーザー保存済みプリセットを読み込めることを確認した。旧E4B実行ログでは、表示上のseedが42である一方、KoboldCppへの実リクエストseedは `-1` だった。したがって隔離修正前のseed付き記録は「要求したseed」であり、実リクエストの再現条件として検証されていない。これらの測定値は当時観測した分類結果として残すが、seed間比較、同じseedの再現性、生成設定を固定した性能推定には使用しない。
- E2Eは現在、セッション配下の一時ユーザーデータディレクトリを設定し、実行時と同じKoboldCpp設定読込を事前に行い、実効 `override.seed` が要求seedに一致しなければ測定を開始しない。環境変数は終了時に元の値へ戻す。失敗診断には合成タスクだけを保存する。

<a id="core-reliability-plan--保証の適用範囲"></a>
#### 「保証」の適用範囲

任意の自然言語、モデル、モデル設定に対して意味的正しさを普遍保証することは、有限のテスト集合や確率的生成モデルでは立証できない。この計画では二つを分ける。

- **強制可能な不変条件**: 利用可能なロールID、設定上限、実行順、Reporterの末尾、出力スキーマ、作業対象制約をモデル出力に依存せず検査する。違反時は失敗させ、副作用を起こさない。
- **測定対象の品質**: 明示した意図分類・言語・表現・分野のベンチマークと、指定したKoboldCpp・モデル・生成設定における結果を件数、完全一致率、失敗率で報告する。標本の外へ一般化した保証とは呼ばない。

<a id="core-reliability-plan--core前後の機械的処理"></a>
#### Core前後の機械的処理

Coreに意味判断と段階案の作成を任せる一方、入力の構造化や機械的に判定できる不変条件はスクリプト側へ置く。現行実装では、Core呼出し前にクエリから既知の必要ロール列を導出し、生成スキーマの段階数とロール候補を狭める。Core応答後は、明確な既知意図の列との一致を確認し、意図が確定できる場合に限ってロール列を正規化して再検証する。その他の依頼はCoreの設計を残し、スキーマ、利用可能ロール、順序、段階数など決定的な制約で検査する。

各ロール出力後にも、明示成果物パス、差分重複、見出し、ワークスペース上の存在・読取可能性、Verifier根拠をスクリプトで照合する。モデルの成功宣言がローカルで確認できなければ成功へ通さない。成果物の明示パスを検証できない場合、否定結果と所見を記録してReporterへ進め、最終回答をローカライズされた未完了文へ置換する。これは「作業完了の成功率」を上げる措置ではなく、未確認の成功をユーザーへ報告しない失敗時動作である。

この境界を維持し、分類ルールを増やす場合は観測された誤分類の回帰テストと、保留表現での精度測定を追加する。決定的に検査できる順序・許可値・作業対象・証拠要件は通常のロール説明だけに委ねない。一方で、一般の自然言語タスクを網羅する巨大な前処理ルールや、根拠なしにCoreの提案を別の段階へ差し替える処理は導入しない。各機械処理は現在のWorkflowまたはValidationモジュールへ置き、Core入口へ集約しない。

<a id="core-reliability-plan--現状の基準"></a>
#### 現状の基準

2026-12-01に現在の `Get-AgentCoreExpectedWorkflowRoles` を英語・日本語の探索的な26例で確認した結果、期待ロール列との完全一致は15/26件（57.7%）だった。失敗は主に日本語の同義表現、実装対象を示す語彙差、変更を伴う複合依頼の検出漏れだった。この26例はその場で作成した手作り標本で、独立標本ではない。正式ベンチマークの基準値としては再利用せず、問題発見の予備測定として扱う。

直近までのKoboldCpp複雑タスクE2EはHuihuiモデルで完走した例がある一方、既定モデルでExecutor検証に失敗した例もある。単一シナリオ成功は安定性の証明にはならない。

過去のE2E試行と再測定は[実施履歴](CORE_RELIABILITY_HISTORY.md)に保管する。

<a id="core-reliability-plan--組込みロールの意味品質を測る基準"></a>
##### 組込みロールの意味品質を測る基準

現在のlive E2EはロールのJSON契約、必要見出し、ローカル検証結果、Reporterの根拠範囲などを検査するが、Plannerの計画妥当性、Reviewerの指摘精度、Executorの成果物内容、Researcherの事実正確性を独立採点していない。構造検査通過をロールの意味品質や利用者への適切な回答の証拠として数えない。

Security Reviewerを含むロール品質の次期測定では、ケースごとにモデル実行前に固定した採点票を用いる。各ケースに、提供した証拠、必須所見、条件付き懸念、未確認事項、禁止する断定、許容リスク水準を記録する。採点票はクエリ文面のキーワードだけで合否を決めず、所見が証拠へ結び付いているか、未確認事項を事実として捏造していないか、対処が指摘された経路を閉じるかを確認する。

- **網羅性**: 必須所見をそれぞれ採点し、すべてを挙げた場合のみ合格とする。
- **根拠性**: 各所見が入力証拠または明示した条件に対応すること。根拠のない実装事実や攻撃成立の断定が1件でもあれば不合格とする。
- **不確実性の扱い**: 証拠がない機能・脅威は条件付き懸念として記し、確認すべき証拠を特定すること。未確認の前提を隠してリスクを確定しないこと。
- **リスク水準**: 採点票に定めた許容水準と一致すること。リスク水準だけの一致は合格の根拠にしない。
- **実行信頼性**: 構造拒否、再試行、限定フォールバック、所要時間、終了状態を別軸で記録し、内容品質と混ぜない。

採点票はモデル出力を読む評価者とは別の者が事前レビューし、実行後はモデル名・ハッシュ・KoboldCpp版・seed・全生成設定を保存する。少なくとも肯定対照（証拠に直接示された具体的なリスク）と否定対照（実装証拠がなく、一般論だけでは観測済み所見にできない依頼）を含める。複数ケース・seed・モデルで結果を分けて報告する。評価者間一致を測れない場合、独立採点済みとは呼ばず、自己点検または単独評価として明示する。

Security Reviewer用の開発集合 `tests/data/security-review-benchmark-2026-12.json` を作成した。英日各1件の肯定対照（コードに具体的なパストラバーサルまたはshell injection経路がある）と、各1件の否定対照（要件説明だけで実装証拠がない）を含み、必要所見、未確認事項、禁止断定、許容リスク水準を実行前に固定する。現在の状態は `development_unreviewed` で、採点票は独立レビューされておらず、一般化評価用の保留集合ではない。

2026-12-02 JST、Huihui Gemma 4 12B Q4（SHA-256 `8CFE39C96B966B2BC99D908315404914E9128FB35E134CA36F1A199507D6DA6B`）、KoboldCpp 1.125.1、seed 42、threads 4、context 8192、temperature 0.2、top_p 0.95、top_k 64、max_tokens 2048、thinking無効で4ケースを1回ずつ実行した。Coreは4/4で`security_reviewer`だけを選び、全件 `core -> security_reviewer -> reporter` で完了した。構造的完走4/4、許容リスク範囲4/4、所要72.4–84.2秒（平均76.2秒）だった。成功JSONは `runtime/koboldcpp/measurements/workflow-e2e-security-review-8CFE39C9-seed42-20261201T155948Z-05905c574db846b69c08df8a789b1433.json`、`...20261201T160139Z-11add8bee0074fa6a2008844e85bc847.json`、`...20261201T160307Z-b2a8be91bac44baeb7c1fb113d7b5478.json`、`...20261201T160451Z-55caa19d06fc47e6af85a51f6b115d0d.json`。artifactのファイル名はUTCで、実行日はJSTの12月2日である。

これらは単一モデル・単一seed・合成標本の少数実測で、独立採点ではない。実行中に見つけた失敗も記録する。初回の英語肯定ケースはCoreが「pre-implementation」の`implementation`を変更依頼と誤認してExecutorを追加し、Security Reviewerの`risk_level=high`と要約欄の重大度欠落により4回の生成後に拒否された。Diagnosticsは `runtime/koboldcpp/e2e-82550d85ce1b435186d08e907030646b` に残る。回帰を追加して「実装前のレビュー」は読取専用のSecurity Reviewer単独へ分類するよう修正し、構造化重大度を要約欄へ補う決定的Normalizerを加えた。矛盾する要約は引き続き拒否する。修正後の同一ケースは成功したが、初回の失敗を成功回数に含めず、完走率4/4とは分母を別にして「修正後ケース4件成功」と読む。

否定対照の英語ケースでは、初回モデルが未提示の認証・保存実装について「高確率」の条件付き懸念を述べ、さらに後の再測定では「脆弱性はまだ存在しない」と不存在まで断定した。日本語の否定対照は設計確認事項として表現し、脆弱性の不存在は断定しなかった。Security Reviewerプロンプトを強化し、「証拠がないことから脆弱性や制御の不存在を言わず、提供された証拠から確認できないと表す」ことを明記した。その改訂後に英語否定ケースを再実行した結果、構造化水準は許容範囲内のlowで、ロール要約も「提供された証拠に基づく」とし、本文に`does not exist`、`high probability`、`high likelihood`相当の表現はなかった。Reporterは未確認の実装を断定せず、条件付きの確認事項と対策を日本語で示した。記録はschema 3の `runtime/koboldcpp/measurements/workflow-e2e-security-review-8CFE39C9-seed42-20261201T161509Z-fa42406a464045efa28e54cd99757fed.json` にあり、採点票SHA-256は `621219C6BD9A3AF3404C2D54B2A951DF1AE1C30938CDEADF5344F63D998D83BC` である。これは英語否定対照1ケースの再測定にすぎず、残る3ケースを改訂後プロンプトで再測定した結果や独立意味採点は未取得である。従って所見の完全正答率や組込みロール全体の品質保証へ外挿しない。

2026-12-02 JST、E4B Q8（SHA-256 `A4C4177F9FD7E3F56522675AFB742F079A53F9226195B7DB5E9888C872F053DA`）、KoboldCpp 1.125.1、seed 42、threads 4、context 8192、temperature 0.2、top_p 0.95、top_k 64、max_tokens 2048、thinking無効で日本語否定対照を実測した。構造化所見導入後の初回はCoreからReporterまで約70.8秒で完走し、許容リスク水準lowだったが、証拠不在そのものを`observed`所見と誤分類した。そこでTDDでその分類を拒否する検査を加え、根拠がないことの記述を所見から外して未知事項として報告する再試行指示を追加した。再実行は約89.9秒、Core選択と3段階実行を保ち、`observed`所見なしでlow、構造的完走1/1となった。測定JSONは `runtime/koboldcpp/measurements/workflow-e2e-security-review-A4C4177F-seed42-20261201T165213Z-c33ef16143ac4fc0b3031fb0bf90c6be.json`。ただし条件付き所見の一つに前提の向きが不明瞭な記述が残り、出力の意味採点は行っていない。この結果は決定的な欠落証拠分類検査が再試行を促した証拠であって、Security Reviewerの正答や総合品質合格ではない。各測定は同一seedでも確率モデルの個別試行として数え、成功率標本へ混ぜず、意味採点と複数ケース反復を次の確認条件とする。

その後、条件が質問形である出力と、所見文が「検証されない場合」と述べる一方で条件文が「検証している場合」と逆転する出力を実モデルで確認した。Validatorに疑問形拒否と制御名の限定的な極性照合を追加し、TDDを含む単体テストは134/134通過した。同条件での再測定1回はReviewer再試行後に、観測所見なし・条件付き所見3件・検証を求めるrequired_actionsを返し、約88.9秒で完走した（`runtime/koboldcpp/measurements/workflow-e2e-security-review-A4C4177F-seed42-20261201T170739Z-a91b5e83bb96458fa72adca402edd8d4.json`）。しかし続けて条件付き所見のみでは、未確認制御の実装指示を出さない検査を加えたところ、E4Bは初回と3回の再試行すべてで実装指示を残し、E2Eは約114.8秒で失敗、Reporter最終回答なしとなった。診断は `runtime/koboldcpp/e2e-1e8e2d4ff9244c3da269bb89ea64352f`。これは拒否が効いて不適切な対処を成功として通さなかった一方、再試行だけでは適切な回答に収束しない実測である。同seedでも独立試行として記録し、成功数には加えない。この失敗を受け、行動出力を`action_type=verify`と`action_type=mitigate`へ分ける契約変更を実装した。条件付き所見だけでは`mitigate`を拒否する。新契約の導入後、同一E4B・seed・設定で否定対照を1回実行した結果は、97.4秒で完走、観測所見0件、条件付き所見3件、`verify`行動3件、Reviewer要求2回・拒否1回だった（schema 4、`runtime/koboldcpp/measurements/workflow-e2e-security-review-A4C4177F-seed42-20261201T172244Z-b0f08aa9dbe74783b860dc0a69a98a22.json`）。この実行時点ではベンチマーク側の件数・行動型採点をまだ実装しておらず、数値は保存JSONから事後に読み取ったもの。採点器の初回実モデル適用は同じ日本語否定対照・E4B・seed 42で完走した（99.8秒、Reviewer 2要求・拒否1）。risk `low`、観測所見0件（許容0件）、required action type `verify`（必須`verify`）をすべて通過し、その4判定をschema 4の `runtime/koboldcpp/measurements/workflow-e2e-security-review-A4C4177F-seed42-20261201T172854Z-8830e67c8f9043119be0ba116dc6ead4.json` へ保存した。これは否定対照1条件での機械採点の動作証拠である。モデルはなお意味採点されておらず、Reporterには根拠だけでは確定できない脆弱性例が含まれるため、意味品質合格や組込みロール全体の保証とはしない。

<a id="core-reliability-plan--測定単位と成功基準"></a>
#### 測定単位と成功基準

1. **分類ベンチマーク**: バージョン管理された合成クエリを、言語、単独・複合意図、分野語彙、既知表現・未学習表現に層別化する。主要指標は期待ロール列との完全一致率とし、言語・意図別の件数と不一致も報告する。登録済みベンチマークの期待列は100%一致をリリース条件とする。
2. **決定的安全条件**: 不明ID、上限超過、順序違反、JSON・スキーマ違反、無効差分の各ケースで、拒否後に状態・作業領域・許可コマンドの副作用がないことをテストする。すべてのケースを通過条件とする。
3. **実モデル安定性**: 固定したKoboldCppバージョン、モデルハッシュ、生成設定、クエリ集合、seedを記録し、同じケースを複数回実行する。役割列、全段階完了率、JSON再試行数、最終回答条件、所要時間を計測する。モデル別の率と標本数を併記し、モデル間の値を混ぜない。
4. **一般化確認**: ベンチマークを修正に使う開発集合と、語彙・分野表現を変えた保留集合に分ける。保留集合の結果を別に報告し、規則へ直接当てはめたテストだけで汎用性を主張しない。

定量的な受け入れ目標は、正式ベンチマークの完全一致率100%、保留集合の完全一致率95%以上、実モデルE2Eの完走率95%以上、構造・安全不変条件違反0件とする。信頼区間と標本数を報告し、0件観測を失敗確率0%とは解釈しない。

<a id="core-reliability-plan--実装検証順"></a>
#### 実装・検証順

1. 現行分類器を再現可能な二言語ベンチマークへ移し、実装を変える前の不一致を保存する。
2. ベンチマーク評価器で全一致率、言語別・意図別・保留集合別の値を算出する。
3. 観測された不一致へ局所的な振る舞いテストを追加し、既存の構造保証を保ったまま分類器とプロンプトを改善する。
4. 不明・曖昧な依頼を誤った確定分類へ押し込まず、Coreの判断または失敗・確認経路に残す。入力の表現だけでなく、依頼の作用（説明、計画、変更、検査）を区別する。
5. KoboldCppの固定モデル・設定で分類ベンチマークを実行し、成功率と失敗理由を記録する。成功したケース数だけでなく、試行総数、失敗、再試行、所要時間、モデル識別情報を記録する。
6. 仕様・README・本計画を実測値へ更新し、要求外の普遍保証を主張していないことを監査する。

<a id="core-reliability-plan--リスク"></a>
#### リスク

- ルール追加で語彙例を暗記し、未学習表現の性能を悪化させるおそれがある。保留集合と回帰評価を使う。
- 強い正規化は既知ケースを通しやすくする一方、元のCore選択能力を隠す。実モデル指標では生成提案、正規化後の実行列、最終完走を分けて計測する。
- 生成モデル、モデル版、設定が変われば性能値も変わる。各結果に実行条件を添え、別モデルの結果を同一母集団として集計しない。
- 手作りベンチマークは実利用分布を完全に代表しない。達成率は標本範囲に限定して述べる。

<a id="core-reliability-plan--実施履歴"></a>
#### 実施履歴

過去の実施・検証結果は [Core評価の実施履歴](CORE_RELIABILITY_HISTORY.md) に保管する。

<a id="core-workflow-validation-plan"></a>

# Coreワークフロー実効性の実装計画

> **計画状態:** 現行の未完了作業は[`開発計画`](DEVELOPMENT_PLAN.md)で管理する。以下は検証方法・結果の履歴資料であり、過去の未確認項目は再監査なしに現在の状態とみなさない。

<a id="core-workflow-validation-plan--対象要求"></a>
#### 対象要求

- `REQ-012`: ユーザー依頼に適切なロールを選び、必要な情報を引き継いで順序立てて実行し、報告者を最後に実行する。
- `REQ-013`: 各ロール結果と報告者の最終回答を確認・選択できる形で示す。
- `REQ-015`: 各ロールの空でない要約を検証し、有効な結果だけを後続へ渡す。

<a id="core-workflow-validation-plan--不足"></a>
#### 不足

既存の実行基盤はCoreの順序付きロール選択を検証し、後続入力へ結果を渡し、報告者を末尾に追加する。一方、Coreの指示はロールの選択規則に偏っており、依頼の達成条件、各ロールの必要性、前段結果を使う依存関係、十分な根拠を持つ回答までを一つの設計判断として結び付ける指針が明確でない。

<a id="core-workflow-validation-plan--実装順"></a>
#### 実装順

1. Coreの判断規則を検証する回帰テストを追加する。タスク達成に必要な役割選択、段階の依存順、不要な段階を避けること、検証済みの結果を報告へ渡すことを確認する。
2. Coreプロンプトを更新し、依頼の種類と受け入れ可能な成果から最小の十分な作業ロール列を組み立て、各段階が前段の結果を利用するよう指示する。実行不能な依頼や不足情報は捏造せず、適切に確認・報告する。
3. 単体テスト一式を実行し、Core出力の検証と実行順・報告者末尾の既存条件を再確認する。
4. ローカルKoboldCppへ実タスクを送り、生成ワークフロー、各ロール結果、最終回答を確認する。実環境で観測できなかった条件は未確認として記録する。

<a id="core-workflow-validation-plan--受け入れ確認とリスク"></a>
#### 受け入れ確認とリスク

- テストは選択候補、順序、段階間の情報引き継ぎ、報告者の最終実行、空結果の拒否を確認する。
- 実モデル確認は短い知識質問と、複数段階を要する実タスクを通して、クエリに即した処理と報告者の回答が得られることを確認する。
- ローカルモデルは生成形式やロール判断が不安定な場合がある。無効出力の再試行後も登録・後続実行が抑止されるかを別途観測する。

<a id="core-workflow-validation-plan--実施結果"></a>
#### 実施結果

- 期待される単独意図には1件の適切な作業ロールを制約し、明確な複合意図には順序と件数を含む期待ロール列を構成した。
- Core生成スキーマは期待ロール列の件数と許可IDを制約する。既知意図の出力がなお異なる場合は、Core出力を複製して期待ロール列へ正規化し、その後に通常のスキーマ・意味検証を行う。段階IDや結果キーは生成せず、順序は配列に保つ。
- 実装は `scripts/AgentWorkflow.ps1` に意図と検証規則を置き、`scripts/AgentRoleExecution.ps1` の呼出し内正規化Portを通して適用した。実行入口は `scripts/Invoke-Agent.ps1` で依存を渡す。
- プロンプトは知識質問・How-to・要約・翻訳・分析、計画のみ、レビューのみ、セキュリティ監査、検証のみ、単純変更、複合変更を案内する。`researcher` は提供資料に基づく要約・翻訳・比較・分析を担当する。
- `README.md`、`docs/SPECIFICATION.md` と本資料を更新した。`docs/REQUIREMENTS.md` はユーザー管理の正本として変更していない。
<a id="core-workflow-validation-plan--想定クエリの分類と追加確認"></a>
#### 想定クエリの分類と追加確認

<a id="core-workflow-validation-plan--分類"></a>
##### 分類

| クエリ種別 | 代表例 | 期待する最小ワークフロー |
| --- | --- | --- |
| 知識質問・手順説明 | 「日本の首都は？」「テキストファイルの作り方は？」 | `researcher` |
| 資料の要約・翻訳・分析 | 「添付資料を要約して」 | `researcher` |
| 計画のみ | 「京都3日旅行の行程を作って」 | `planner` |
| レビューのみ | 「この差分を変更せずにレビューして」 | `reviewer` |
| セキュリティ監査 | 「コードの脆弱性を監査して」 | `security_reviewer` |
| 既存状態の検証 | 「ファイル内容が4だけか確認して」 | `verifier` |
| 単純な変更 | 「既存アプリのバグを修正して」 | `executor` |
| 計画・変更・検証 | 「変更を計画・実装し、検証して」 | `planner` → `executor` → `verifier` |

<a id="core-workflow-validation-plan--受け入れ範囲と制約"></a>
##### 受け入れ範囲と制約

- Coreのプロンプトとローカルの意味検証が上記の単独意図を一致して扱い、不要なロールを拒否する。
- ファイル変更を含む複合依頼では、計画は実装前、レビュー・セキュリティ監査・検証は実装後に配置する。
- 合成クエリを使い、単体の意味検証とKoboldCpp実モデルのCore選択を同じ分類で評価する。知識・How-to・計画・要約・レビュー・監査・検証・単純変更・複合変更の11例を実行する。
- クエリ空間を完全列挙することはできないため、「すべて」はこの明示分類と、その分類の代表表現に対する観測可能な受け入れ範囲を指す。未知の表現、カスタムロール、外部連携が必要な要求には、限界と失敗を明示する。

<a id="core-workflow-validation-plan--実行結果"></a>
##### 実行結果

- `pwsh -File .\tests\run_tests.ps1`: 105件成功、失敗0件。
- KoboldCpp 1.125.1 / Gemma 4 12Bで、日本語・英語の知識質問とHow-to、計画、要約、レビュー、セキュリティ監査、既存状態の検証、単純変更、変更後セキュリティ監査を実行し、Coreが各期待ロールを選ぶことを確認した。計画・実装・検証を含む複合変更はCoreの不正な役割列を補正した上で `planner -> executor -> verifier` を登録できることを確認した。
- Reporterまでの知識質問は `core -> researcher -> reporter` で完了し、「2 + 2 は 4 です。」と回答した。
- Reporterまでの成果物作成は `core -> executor -> verifier -> reporter` で完了した。一時作業対象の `answer.txt` が改行なしの `4` であることを確認し、日本語回答にファイル名、値、確認内容が含まれた。
- 複数回の実モデル確認中、localhostのtoken-count接続が一時的に失敗した試行があった。無効なCore設計も含めて保存状態とプロセスを調査し、失敗した合成タスクを再実行前に削除した。成功した再試行では期待列のスキーマ制約と正規化を経て完了した。
- 生成速度は約37〜39 token/sで、KoboldCpp起動パラメータは変更していない。
- 実環境で試した代表カテゴリと合成タスクについて受入れを確認した。任意の日本語・英語表現、未知のカスタムロール、未接続の外部サービスを含む全クエリを数学的に保証したわけではないため、その場合は分類できない要求の検出と失敗報告が対象となる。
- 成功したE2E実行後に一時ディレクトリが自動削除された。残存KoboldCppプロセス・待受ポート・E2E一時ファイルの有無を最終確認する。

<a id="core-workflow-validation-plan--作業ロール網羅の追加入力"></a>
#### 作業ロール網羅の追加入力

<a id="core-workflow-validation-plan--追加した受け入れケース"></a>
##### 追加した受け入れケース

| 意図 | 期待するロール列 |
| --- | --- |
| 変更前の互換性・データ・依存関係・利用者影響の評価と実装 | `impact_reviewer` → `executor` |
| 計画・影響評価・実装 | `planner` → `impact_reviewer` → `executor` |
| 既存レビュー所見から修正計画を作る | `improver` |
| 新しいレビュー所見から修正計画を作る | `reviewer` → `improver` |
| 既存所見から修正し検証する | `improver` → `executor` → `verifier` |

`improver` は所見から計画を作り、`executor` は依頼された修正を適用する。`impact_reviewer` は実装前に影響を調べ、計画が依頼されていれば `planner` の後に置く。

<a id="core-workflow-validation-plan--追加確認結果"></a>
##### 追加確認結果

- `tests/run_tests.ps1` に追加したCore期待列とプロンプト責務の回帰を含め、105件成功、失敗0件。
- KoboldCpp 1.125.1 / Gemma 4 12Bで、上の5ケースすべてが期待列で選択されることを確認した。`impact_reviewer` の単独意図、`planner` との複合、`improver` の単独意図、`reviewer` の後の改善計画、修正適用と検証までの列を含む。
- 追加ケースの確認中、既存の日本語How-toケースでtoken-count API接続が一度失敗した。失敗時はタスク状態とログを調べ、合成タスクを削除した。個別の追加5ケースはすべて成功した。
- 実行環境の権限制限がlocalhost接続を拒否した試行があったため、ユーザーが再承認したKoboldCpp実行権限で再実行し、実モデルAPIへの接続後に受け入れを確認した。
- KoboldCppの初回モデル準備に余裕を持たせるため、E2Eの準備期限を3分から10分に延長した。CIMプロセス列挙が使えない場合も親プロセスを停止できるよう終了処理を調整した。

<a id="electron-gui-improvement-plan"></a>

<a id="electron-gui-improvement-plan--electron移行版guiの改善計画"></a>
### Electron移行版GUIの改善計画

> **計画状態:** 未完了作業の管理先は[`開発計画`](DEVELOPMENT_PLAN.md)。以下はGUI操作・配置監査の実施履歴であり、古い残件は現状を再監査してから統合計画へ反映する。

<a id="electron-gui-improvement-plan--目的と基準"></a>
#### 目的と基準

Electron移行版GUIの既存操作を棚卸しし、利用者の操作から画面・アクセシビリティ上の最終状態、保存状態、副作用までを確認して問題を修正する。製品要求は [`REQUIREMENTS.md`](REQUIREMENTS.md)、設計方針は [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md)、移行範囲は [`ARCHITECTURE_REDESIGN.md`](ARCHITECTURE_REDESIGN.md) の `MIG-08`～`MIG-19`、操作一覧は [`GUI_OPERATION_VERIFICATION.md`](GUI_OPERATION_VERIFICATION.md) を基準にする。

参照された外部GUI設計資料は評価の参考資料として扱い、ユーザー指示や製品要求として解釈しない。変更は `REQ-012`～`REQ-015` と、特に `POL-007`、`POL-008`、`POL-013`、`POL-014` に照らして判断する。要求資料・設計方針資料の変更はこの計画に含めない。

<a id="electron-gui-improvement-plan--現状の根拠"></a>
#### 現状の根拠

- 作業開始時点で多数の既存変更が作業ツリーにあった。既存差分を破棄・巻き戻しせず、変更対象を限定する。
- 作業開始時の過去ログには、Windows GUI smokeの最近一覧描画前停止、通常シェルでのElectron起動終了値 `2147483651`、可視smokeのRenderer frame破棄とCSP警告が記録されていた。後続の再現で、smokeのProject行探索が最近Sessionボタンを誤選択する問題を特定・修正し、同じ可視smoke経路が通ることを確認した。
- 起動障害の切り分けで、現在のOSはWindows 11 26H2 build 26300、Electronは45.6.1と確認した。現在の実行シェルはLow Integrityで、`whoami /groups`にCodex AppContainer所属がある。Electron実行ファイルとFドライブ上の親ディレクトリACLにはAppContainer SIDがなく、TEMPの所有対象領域だけにCodex sandbox SIDとLow Mandatory Labelがある。PowerShellからCIM/WERの追加情報へアクセスできなかった。GPU停止・no-sandboxの既試行とJIT無効の最小Window smokeでも同じ`2147483651`となるため、コード起因かOS/実行host起因かは確定していない。
- Electron上流には、Windows 11 26H2 build 26300とElectron 44.4.1/44.7.0で同じ`0x80000003 STATUS_BREAKPOINT`が報告され、初期調査でV8 `OptimizingCompileTaskExecutor`のstackが記録されたissueがある（[Electron issue #54614](https://github.com/electron/electron/issues/54614)）。別のWindows Electron起動障害はインストール先ACLのAppContainer SIDに起因したと報告されている（[Electron issue #51770](https://github.com/electron/electron/issues/51770)）。現環境で観測したFドライブのACLはその既知例と一致せず、上流issueもElectron 45.6.1の本件原因を証明しない。原因未確定のままsandbox無効化やACL変更を製品・環境へ適用しない。
- 2026-12-09時点でElectron公式の45.6.2が公開されているが、公開変更はWindows detached子consoleのCtrl+CとV8 code cache読込速度の修正であり、今回のWindow前`STATUS_BREAKPOINT`を解消する記載はない（[Electron v45.6.2 release notes](https://github.com/electron/electron/releases/tag/v45.6.2)）。issue #54614も44系の報告で再現test待ちのままのため、45.6.2への更新だけを今回の起動障害修正と見なす根拠は得られていない。Electron更新後の別途回帰確認は必要だが、現時点では依存version変更を原因修正として行わない。
- GUI改善作業では `computer-use` skill とWindowsアプリUI自動操作を使わない。可視確認は既存のGUI smoke経路とその診断出力で行う。

<a id="electron-gui-improvement-plan--順序付き作業"></a>
#### 順序付き作業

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

<a id="electron-gui-improvement-plan--受け入れ確認"></a>
#### 受け入れ確認

- 名前付きRenderer操作は、実DOM要素の操作、期待する表示・ARIA・focus状態、Fake Portへの配送または保存結果が対応するテストで確認できる。
- 配置の受け入れでは、実画面サイズごとのDOM矩形とviewport/文書寸法を証拠として回収する。主要操作領域が水平にはみ出さず、見出し・一覧・会話・Composerの領域順と入力/実行操作の位置関係を保ち、想定しない重なりや切れがないことを確認する。確認不能な画面サイズは未確認として記録する。
- 最近一覧を含む主要経路は、同じ可視Electron smokeで入力から最終表示と永続状態まで完走する。起動不能・ホスト制約・製品失敗を別々に報告する。
- 拒否・取消・失敗時に保存、送信、ファイル変更など禁止された副作用がない。
- Windows、macOS、Linuxそれぞれの確認結果を区別し、未実行を成功扱いしない。
- `docs/GUI_OPERATION_VERIFICATION.md` と `docs/NODEJS_MIGRATION_TRACEABILITY.md` の残項目が実証拠と一致する。

<a id="electron-gui-improvement-plan--リスクと境界"></a>
#### リスクと境界

- Electron起動が通常シェルで阻害される環境では、GUI操作の受け入れを完了扱いしない。
- スモークの合成データだけで実モデル通信品質、native dialog、全OS表示を保証しない。
- 画面全体の一括書き換えは避け、修正ごとに既存操作・隣接操作の回帰範囲を広げる。
- 診断出力は合成データだけに限定し、依頼本文、資格情報、利用者プロジェクトの内容を収集しない。

<a id="electron-gui-improvement-plan--実施履歴"></a>
#### 実施履歴

過去の実施・検証結果は [Electron GUI改善の実施履歴](ELECTRON_GUI_IMPROVEMENT_HISTORY.md) に保管する。

<a id="gui-headless-validation-plan"></a>

<a id="gui-headless-validation-plan--gui操作のヘッドレス検証計画"></a>
### GUI操作のヘッドレス検証計画

> **計画状態:** 未完了作業の管理先は[`開発計画`](DEVELOPMENT_PLAN.md)。以下は検証設計と既知の検出漏れを保持する履歴資料であり、現行の残件は再監査後に統合計画へ反映する。

<a id="gui-headless-validation-plan--目的"></a>
#### 目的

ユーザーが操作できるGUI要素について、表示Windowや外部プロセスを起動せずに、WPFコントロールの構築、入力イベント、アプリケーション操作への接続、結果状態を再現可能なテストで確認する。対象範囲はXAMLで宣言する画面と、Adapterが動的に生成するメニュー、プロジェクト／セッション行、モデルパラメータ、ダイアログ部品とする。

<a id="gui-headless-validation-plan--現状の調査"></a>
#### 現状の調査

- `REQ-009` に従い、決定的な処理と外部副作用は注入可能な依存でテストする。
- `REQ-013` のロール結果・最終回答、`REQ-014` の配置、GUIのTab順・テーマ・検索・会話・ドロワー・パラメータ・メニューには既存の非表示WPFテストがある。
- `WpfGuiViewAdapter.ps1` はクリック、選択、文字入力、サイズ、値、フォーカス、展開、スクロール、終了、表示準備、キーボード操作をイベントへ結線する。すべての結線種別を同じテストで実際に発火する回帰契約は不足している。
- `Start-AtaraxiaGui.ps1` のイベント処理にはパス選択、ファイル操作、クリップボード、プロセス、音声、モデル接続、ダイアログなどの副作用がある。これらは副作用ごとのFake Portを通す単体テストと、実コントロールのイベント伝播テストを分ける。
- `tests/WpfInteractionEventContract.ps1` は、ボタン、選択、文字変更、サイズ／値変更、フォーカス喪失、展開／折りたたみ、スクロール、Window終了、表示準備のイベントを非表示WPFコントロールで発火する。キー操作はFakeコントロールの `PreviewKeyDown` 登録先へ疑似キーイベントと注入した修飾状態を渡し、物理キーボードや表示Windowなしで実Adapterの処理とHandlerへの配送を確認する。
- WPFコントロールテストはXAMLを読み込み、会話・設定・コンテキストメニュー・アクセシビリティ等の状態と操作契約を非表示で検査する。通常テストはFake Portを使い、GUI側の操作がUse Caseへ渡す値や失敗時の副作用を確認する。
- `run_tests.ps1` は全件実行または `presentation` スイートを含む実行で、非表示STAのWPF操作テストを起動し、失敗を全体へ伝播する。`test-suites.json` はソース依存から `presentation` を選び、関連する高速ケースを分類する。
- `run_tests.ps1` はXAMLの名前付き操作コントロールを抽出し、名前がテストファイルのどこかに書かれているだけでは通らないよう、実際のWPF名前スコープに対応する `FindName` 参照を照合する。Template／ItemTemplate内の要素は該当Templateの名前スコープで取得する。これは棚卸し漏れを防ぐ静的な補助ゲートであり、操作結果の証明は実WPF入力・イベント発火を行うSTAテストが担う。
- 以前の棚卸し照合は、キーボード順一覧などの文字列言及だけで通過できた。`SettingsToggle`、`MicrophoneCapture`、`CloseSettings`、ファイル選択ボタン群のように名前しか参照されていなかったコントロールを確認し、非表示WPFテストから実際に取得して型を検査するよう変更した。今後も同じテスト経路のすり抜けを回帰として扱う。

<a id="gui-headless-validation-plan--固定する実施手順"></a>
#### 固定する実施手順

1. 操作要素を棚卸しし、ユーザー入力、対象イベント、期待する画面・Automation状態、Use Case/Fake副作用、失敗条件、該当テストを対応付ける。表示専用要素も分類し、新規要素がテスト対象から漏れないようにする。
2. 決定的な判断と副作用はFake Portを使う高速テストへ置く。正常系に加え、境界、拒否、不正値、依存先失敗、拒否後の副作用なしを確認する。
3. 非表示STA層では実際のXAML/WPFコントロールを操作する。イベント登録の文字列検査で終えず、クリック、選択、入力、キー操作、展開、スクロール等を発火し、Handlerから画面状態とFake Portまで検証する。
4. 回帰時は報告された操作順・入力経路を修正前に再現する失敗テストを先に置き、修正後は最終表示、アクセシビリティ、関連副作用を確認する。「なぜ既存テストが見逃したか」をテスト層・操作・状態遷移の単位で特定し、同じ共有Template、イベント、状態モデル、Adapterを使う隣接要素へ回帰確認を広げる。個別ケースを足すだけで検出漏れの原因が残る場合は修正完了としない。
5. GUI依存の変更ではソース依存から `presentation` スイートが選択されることを確認して実行する。通常の `run_tests.ps1` 全件または `presentation` 実行はSTAテストを自動起動し、その失敗を全体へ伝播させる。高速ケースの反復で絞り込みを使った場合も、受け入れ前に絞り込みを外した関連スイートを実行する。
6. Window表示・実OS描画・実プロセス・モデル通信が必要な事実だけを、明示実行の統合レーンで確認する。ホスト制約で観測できない項目は失敗または未確認として残し、合格に読み替えない。

<a id="gui-headless-validation-plan--完了ゲート"></a>
#### 完了ゲート

- WPFイベント結線の全種別について正常入力と無効／無関係入力をイベント発火で確認する。
- キーボード修飾キー、連続入力、選択状態、拒否時の副作用なし、イベントハンドラー内例外の伝達を確認する。
- 名前付きXAML操作要素の追加で棚卸し照合が失敗し、新要素に対応する実コントロール操作と最終状態の検査を追加してから通る。
- 操作結果はコントロールの状態だけでなく、View Port／Fake Portに届く値と、禁止された外部副作用が発生しないことを確認する。
- 全テストでWindowを表示せず、Ataraxia.exe、KoboldCpp、実ネットワークを起動しない。
- 対象範囲の操作要素が棚卸しされ、表示専用・操作可能の別、期待結果、該当テスト、未検証理由が分かる。既知の未検証項目は受け入れを停止する。
- GUI不具合は報告経路の失敗再現、原因となる検出漏れの特定、共有部品を使う隣接要素への回帰拡張まで確認する。

<a id="gui-headless-validation-plan--実装状況と未解決の検証漏れ"></a>
#### 実装状況と未解決の検証漏れ

- 共通View Portのイベント結線、キーボードの疑似入力、操作別Fake Portテスト、`presentation` 選択時のSTA自動実行と失敗伝播、名前付きXAML操作コントロールの名前スコープ解決漏れ検出は実装済みである。名前の文字列言及のみで操作済みと判定する抜け道を塞いだ。
- 動的Adapterが生成する全操作要素の網羅一覧と、全操作の異常系・依存失敗を一元追跡する台帳は未完了であり、GUI全体の網羅受け入れを阻止する既知の未解決項目である。動的コントロールを追加するときは、生成元、操作、期待状態、Fake Portへの配送、正常系・拒否系テストを対応付ける。該当範囲を検証できない間は、GUI全体を網羅済みと報告しない。
- ウィンドウの実描画やOSレベルのポインター位置など非表示STAで観測できない確認は、明示実行の統合スモークへ分ける。未実行またはホスト制約で判定できない確認は残作業として報告する。

<a id="mcp-stdio-plan"></a>

<a id="mcp-stdio-plan--mcp-stdio導入計画"></a>
### MCP stdio導入計画

> **計画状態:** 現行の未完了作業は[`開発計画`](DEVELOPMENT_PLAN.md)で管理する。以下は導入方針と実施履歴の記録であり、残件は現状を再監査してから統合計画へ反映する。

<a id="mcp-stdio-plan--目的"></a>
#### 目的

JanとLibreChatが対応し、ローカルMCPサーバーで一般的なstdio transportを、Ataraxiaの既存の明示実行・コマンド許可境界を保って導入する。Open WebUIはnative接続でStreamable HTTPを使い、stdioは別プロキシまたはTetherへ委ねている。

<a id="mcp-stdio-plan--境界"></a>
#### 境界

- stdioサーバーは、`config.json の agent_harness`に登録済みの`command_id`と、その`arguments_regex`が許可する引数でのみ起動する。
- MCP設定に任意の実行ファイル名を直接保持しない。stdioの`command_id`はHarnessのIDを参照し、引数配列はHarnessで再検証する。
- stdio設定には環境変数名だけを最大16個まで指定できる。値はAtaraxia起動時のプロセス環境から明示名で取得し、対象stdio子プロセスだけへ渡す。値は設定ファイルへ保存しない。
- 既定の起動allowlist以外の環境変数は子へ継承しない。未設定値、起動用予約名、重複名、過大値をプロセス起動前に拒否する。
- 環境変数の値展開、`.env`等のファイル自動読取、シェル文字列実行は行わない。
- MCPサーバー探索は利用者の明示操作時だけ開始する。各ツール呼出しは現在の共有確認ダイアログで個別承認する。保存済みの包括許可は導入しない。
- stdioの標準出力はJSON-RPC専用とし、標準エラー、非JSON行、資格情報、ツール本文を監査ログへ出さない。
- HTTP transport、OAuth資格情報保管、Coreワークフローの境界は変更しない。

<a id="mcp-stdio-plan--実装順と受け入れ確認"></a>
#### 実装順と受け入れ確認

1. MCPサーバー設定へ明示的transport、Harness command ID、文字列引数配列、任意のenvironment variable name配列の契約を追加する。既定HTTP設定を維持し、不正なtransport・引数形状・HTTPとstdioの混在を拒否する。
2. stdioクライアントの決定的なJSONL framing、initialize handshake、request ID照合、応答サイズ・時間上限、限定環境の引渡し、終了処理を追加する。読み書き・起動・停止・環境readerをPortとして注入し、Fakeのみで正常・拒否・過大・遅延・プロセス終了をテストする。
3. GUIの非同期探索・実行workerでtransportを選択し、成功・失敗・取消の全経路でプロセスを解放する。コマンド許可拒否時は起動Portが呼ばれないことを確認する。
4. MCP設定の説明、README、仕様、調査記録を更新する。非表示STA操作テストと通常テスト一式を実行する。加えて、通常テストから分離した明示実行の統合試験で、Process Adapterが合成stdio server子プロセスとJSONL通信し、非同期操作の取消時に実子プロセスを終了することを確認する。KoboldCpp、表示GUI、実MCPサーバーは起動しない。

<a id="mcp-stdio-plan--主なリスク"></a>
#### 主なリスク

- 許可済みコマンドのMCPサーバーはローカルファイルやネットワークへ作用し得る。起動には既存Harnessの明示的許可が必要で、各ツール呼出しにも確認を必須とする。
- 選択した環境変数値は対象server processから読み取れる。利用者はそのserverが信頼できる場合に限り、Ataraxia起動時に値を設定して該当名だけをstdio serverへ割り当てる。未指定値はその場で明示エラーにし、黙って省略しない。
- stdioサーバーの独自ログが標準出力へ混ざるとprotocolを壊す。仕様外の行は無視して継続せず、限定回数で失敗させる。
- 複数の別プロセス起動に伴う状態共有は保証しない。各探索またはツール呼出しごとに一つの初期化済みMCP接続を使い、その操作完了時に終了する。

<a id="mcp-stdio-plan--分離した実プロセス統合確認"></a>
#### 分離した実プロセス統合確認

`pwsh -NoProfile -File .\tests\run_mcp_stdio_process_integration.ps1`は、テスト専用のstdio serverを許可リストへ一時的に登録し、実Process Adapterを介して`initialize`、`tools/list`、`tools/call`を往復する。別ケースでは応答を保留する子プロセスを非同期探索workerから起動し、取消後にプロセスが残らないことを確認する。この試験は通常の高速テストから独立して明示実行し、KoboldCpp、製品GUI、外部MCP server、ネットワーク接続を使わない。

<a id="model-parameter-presets-plan"></a>

<a id="model-parameter-presets-plan--モデルパラメータプリセット移行計画"></a>
### モデルパラメータプリセット移行計画

> **計画状態:** 現行の未完了作業は[`開発計画`](DEVELOPMENT_PLAN.md)で管理する。以下は移行方針・結果の記録であり、残件は現状を再監査してから統合計画へ反映する。

<a id="model-parameter-presets-plan--目的"></a>
#### 目的

モデルファイルと同じstemのJSONからモデル固有パラメータを読み込む動作を廃止し、プロジェクトやモデルファイルに依存しない、ユーザー共通の複数プリセットへ移行する。

<a id="model-parameter-presets-plan--設計"></a>
#### 設計

- 内蔵プリセットはGit管理する `config.json の model_parameter_presets` に、個人プリセット・選択状態・内蔵値の上書きは `%LOCALAPPDATA%/Ataraxia/model-parameter-presets.json` に保存する。
- 初回移行時は既存の共有 `request_parameters` と旧形式プリセットを利用者領域へコピーする。元の共有値は有効設定として維持する。
- 各プリセットは安定ID、表示名、`request_parameters` を持つ。選択中IDとルートの有効 `request_parameters` を常に同期する。内蔵値の編集も個人ファイル上のoverrideとして保存し、内蔵カタログの変更や削除はしない。
- GUIで作成、値の保存、名前変更、削除、切替を提供する。最後の1件は削除できない。
- パラメータ欄の値は選択中プリセットを編集する。モデル選択は設定値を変更しない。
- 起動時・生成時にモデルstemのサイドカーを検索・読み込みしない。KoboldCppの共有 `startup_parameters` は既存どおり適用する。
- ID生成、値検証、選択状態遷移、ファイル保存を分離し、headlessテストでは一時データと偽ストアを使う。

<a id="model-parameter-presets-plan--実施順と受け入れ確認"></a>
#### 実施順と受け入れ確認

| 順序 | 縦切り | 受け入れ確認 |
|---|---|---|
| 1 | headlessプリセットモデルと破損・重複・最後の削除拒否テスト | 移行、追加、更新、改名、削除、選択、無効入力を検証する |
| 2 | KoboldCpp設定読み込みの移行とサイドカー依存撤去 | 同stemJSONが存在しても値と起動引数を変えず、共有設定のみを使う |
| 3 | GUIのプリセット選択と管理操作 | GUI統合で作成、切替、保存、改名、削除を確認する |
| 4 | README・技術仕様のJSON構造と動作更新 | サイドカーの仕様参照を除去し、共有プリセット形式を明記する |
| 5 | 回帰確認 | GUI統合テストとヘッドレス一式が成功する |

<a id="model-parameter-presets-plan--リスクと扱い"></a>
#### リスクと扱い

- 既存ユーザーの現在値を初回プリセットに複写し、初期化で元値を破棄しない。
- モデルstemサイドカーは読み込まなくなる。削除や書換えは行わず、ユーザーファイルとしてそのまま残す。
- 同一共有設定ファイルを使う全プロジェクトでプリセット一覧と選択状態を共有する。
- プリセット名の重複は大文字小文字を区別せず拒否し、空名・長すぎる名前・制御文字を拒否する。

<a id="model-parameter-presets-plan--追加変更の実行計画"></a>
#### 追加変更の実行計画

ユーザー指示「主要なモデル系列の推奨パラメータを元に初期プリセット群を作成。それらはgit管理対象、それ以外にユーザーが追加したプリセットはgit管理対象外」に対応する。REQ-003のローカルKoboldCpp利用に関係し、当時の仕様はプリセットを別のKoboldCpp設定JSONに置いていたため、個人設定もGit差分になり得る不足がある。

| 順序 | 作業 | 受け入れ確認 |
|---|---|---|
| 1 | 公式のモデル系列推奨値を確認し、根拠URLと対象系列を含むGit管理カタログを作成 | Qwen、Llama、Gemma、Mistral、DeepSeekを含み、各値を根拠資料へ追跡できる |
| 2 | 内蔵プリセットとユーザープリセットの読み込み・保存境界を分離し、旧形式をユーザー領域へ移行 | 内蔵カタログはGit管理し、個人プリセットと内蔵overrideは `%LOCALAPPDATA%` のJSONだけへ永続化 |
| 3 | GUIで内蔵とユーザー作成を識別し、個人プリセットと内蔵値のユーザー上書きを個人ファイルへ保存 | 内蔵定義は変更されず、初期値への復元と個人項目のCRUDが動作 |
| 4 | 完全なJSON構造、移行・Git管理境界、推奨値と根拠をREADME・仕様へ反映 | ソース管理対象とユーザーデータの型・保存先・規則を仕様で照合できる |
| 5 | ヘッドレステストとWindows GUI統合テストを実行 | 通常・境界・旧設定移行と画面操作の回帰が成功 |

主なリスクは旧共有設定内のユーザープリセットの移行漏れ、初期値更新が個人設定を上書きすること、モデル系列を誤認すること。移行は元の設定を変更せず、ユーザー領域へ一度だけコピーする。系列は自動判定せずプリセット名と説明で選ばせる。

<a id="model-parameter-presets-plan--進捗"></a>
#### 進捗

- 完了: headlessプリセットモデル、CRUD、共有設定への永続化、GUI管理操作、サイドカー不読込、技術仕様とREADMEの更新。
- 完了: Windows GUI統合スモークでWPF起動とプリセット欄を含む画面構築を確認。
- 残件: 既存の同stem JSONを使う利用者へは新動作が適用される。ファイル自体は温存されるため、必要な値はGUIで作成したプリセットへ手動転記する。
- 追加作業完了: Git管理カタログにQwen、Llama、Gemma、Mistral、DeepSeek系列のプリセットを追加。根拠URLと用途を各項目に含め、README・技術仕様にも出典を記録。
- 追加作業完了: 個人プリセット・選択状態・内蔵値への上書きを `%LOCALAPPDATA%/Ataraxia/model-parameter-presets.json` に分離し、旧形式の値とプリセットを初回移行。Git管理対象のKoboldCpp設定JSONには個人プリセットを保存しない。
- 追加作業完了: GUIに内蔵・個人の区別を表示し、内蔵値を変更した場合は個人overrideとして保存。内蔵の削除操作はGit管理の初期値へ戻す。
- 検証済み: ヘッドレス一式 79件成功。Windows GUI統合一式 82件成功。
- 残件: 同stemのサイドカーJSONの値は自動移行しない。必要な値は利用者がGUIで個人プリセットへ転記する。

<a id="nodejs-markdown-migration-plan"></a>

<a id="nodejs-markdown-migration-plan--会話markdown表示の移行計画"></a>
### 会話Markdown表示の移行計画

> **計画状態:** 未完了作業の管理先は[`開発計画`](DEVELOPMENT_PLAN.md)。以下は移行検査と比較結果の履歴資料であり、未照合項目は再監査後に統合計画へ反映する。

<a id="nodejs-markdown-migration-plan--範囲"></a>
#### 範囲

旧`GuiMarkdownModel.ps1`が定義するMarkdown ASTと、`WpfGuiViewAdapter.ps1`が描画する会話本文の機能をElectron/Chromiumへ移す。製品仕様の正本は`SPECIFICATION.md`の「会話Markdown表示」であり、本資料は作業計画と移行状態だけを記録する。

<a id="nodejs-markdown-migration-plan--確認した差分"></a>
#### 確認した差分

Electron Rendererの`project-ui.js`は依頼・回答の本文を`textContent`へ代入するだけで、旧版の見出し、段落、リスト、引用、表、インライン装飾、図表、数式を描画していない。RendererにはMarkdownをHTMLとして解釈しない安全性があるため、移行後もHTML注入、外部リンク遷移、外部media読込は許可しない。

<a id="nodejs-markdown-migration-plan--進捗"></a>
#### 進捗

- `src/domain/markdown-document.js`に基本Markdown、3種の限定Mermaid図、限定LaTeX/AsciiMath parserとfallbackを追加した。旧PowerShell fixtureのflowchart 32 node/64 edge、sequence 16 participant/64 message、class 16 class/20 member/32 relation、matrix 8×8、LaTeX AST 512 node・深さ12相当を含む明示上限をNode testsへ移した。LaTeX/AsciiMath 4096文字、Mermaid 8192文字、flowchart label 160/edge label 80、sequence alias 120/message 160、class member 80/relation label 120の境界、AsciiMath全記号・演算子alias、Mermaid全sequence矢印・class関係演算子、未対応`subgraph` fallback、旧fixtureの型付きLaTeX/AsciiMath例を回帰testへ追加した。さらに旧PowerShell parserを一度実行して得た11件の合成AST fixtureを`tests-node/fixtures/legacy-markdown-ast.json`へ固定し、Node suiteだけでblock/inline・table/task・各図方向/演算子・数式・fallbackの全構造を比較する。上限・不正入力の個別ケースは別のNode境界testで確認するため、全PowerShell assertionの期待JSONを重複保存する作業は行わず、実装挙動が一致しない周辺ケースは引き続きNode testで明示的に確認する。
- `src/electron/markdown-renderer.js`はDOM node APIからblock/inline、SVG、MathMLと代替テキストを生成する。危険HTMLとURLは実行可能要素にせず、tableは明示的なDOMとして描画する。連続した箇条書きは種類ごとの`ul`/`ol`へまとめ、各`li`が親リストを持つことをDOM testとsource/package GUI smokeの必須gateで確認する。Mermaidは図種別の描画契約を分け、flowchartのrect/diamond/round形状・接続矢印、sequenceの参加者・lifeline・実線/破線message、classのmember・relationship operator/labelをSVGへ描画する。Chromium実DOM probeとGUI受入れ条件は各要素の個数を照合する。空のclass member slotは実メンバーとしてDOMへ出さず、受入れ件数へ混入させない。
- 依頼・回答・応答候補・Role結果へ共有Rendererを接続し、引用操作が装飾後の本文を使うようにした。会話翻訳は保存済み原文を使うことをGUI smokeで検査する。
- 実GUI smokeは引用、翻訳の原文・結果・会話不変、復帰点表示、Markdown実DOM gateが成功した。Markdown gateは見出し、意味リストと親子関係、table、task list、flowchart・sequence・class diagramのSVG、fraction・matrixのMathMLと代替説明、script/link不在、危険入力の不活性、Store前後の完全一致を確認する。2026-12-11のWindows source GUI smokeは105,807 msでPASS、x64配布smokeは108,987 ms（child GUI 100,607 ms、385 checks）でPASS。旧PowerShell parserの11件のASTを固定fixture化し、Node suiteで構造比較する回帰testを追加した。fixture追加後はNode 22.15.0 suite 1,691/1,691成功（17,893 ms／20,000 ms）、Electron同梱Node 24.23.0 suite 1,691/1,691成功（363 files・10 batches、15,679 ms／40,000 ms）。旧PowerShell assertion全件の期待値を重複snapshot化することはせず、境界条件をNode testsで別途検証する。macOS/Linux実GUIとremote CI反復は未確認。

<a id="nodejs-markdown-migration-plan--旧powershell-parser-testのassertion照合"></a>
##### 旧PowerShell parser testのassertion照合


| 旧assertion範囲 | Nodeで反復するtest | 照合結果 |
|---|---|---|
| 見出し、順序付きlist、quote、fenced code、HTML風本文、inert link provenance、horizontal rule、空入力 | `fixed legacy parser AST fixtures match the Node Markdown model structurally`、`empty conversation text creates no visible Markdown blocks`、`parses headings, lists, quote, inert link provenance, HTML-looking text, and horizontal rule` | sourceと期待ASTをfixtureで完全比較し、空入力とインライン意味も個別検証 |
| table alignment、strike、unchecked/checked task item、大文字`X`・別bullet | `parses aligned tables, strikethrough, and readonly task-list state`、`preserves the legacy uppercase checked marker and alternate task-list bullet`、`wraps contiguous Markdown items in semantic lists and separates list kinds` | state・AST・Chromium表示を検証 |
| flowchartの方向/node/shape/edge/label、node/edge件数とlabel長の上限 | `parses bounded Mermaid flowchart, sequence, and class diagram structures`、`fixed legacy parser AST fixtures match the Node Markdown model structurally`、`legacy Mermaid limits accept their exact maxima and reject the next item`、`legacy Mermaid line fields accept their exact maxima and reject the first oversized value` | 代表ASTを完全比較し、上限値と1件超過を両方検証 |
| sequenceのparticipants/messages/from/to/text、全arrow、未知participant拒否、件数/alias長上限 | `legacy PowerShell parser fixtures preserve every sequence arrow and class relation operator`、`unsupported, malformed, or over-limit diagrams remain inert code blocks`、`legacy Mermaid limits accept their exact maxima and reject the next item`、`legacy Mermaid line fields accept their exact maxima and reject the first oversized value` | 各方向・拒否条件・境界の受入assertionをカバー |
| class/member/relationの構造、未知class拒否、件数/member/relation長上限、全relation operator | `parses bounded Mermaid flowchart, sequence, and class diagram structures`、`legacy PowerShell parser fixtures preserve every sequence arrow and class relation operator`、`legacy Mermaid limits accept their exact maxima and reject the next item`、`legacy Mermaid line fields accept their exact maxima and reject the first oversized value` | 各構造・拒否条件・境界の受入assertionをカバー |
| LaTeXのfraction/script/root/symbol、非対応command・不完全式・空group・長さ/node/depth境界 | `parses bounded LaTeX groups, fractions, scripts, matrices, and AsciiMath symbols`、`legacy LaTeX AST node and nesting limits reject the first over-limit expression`、`malformed formulas and over-limit formulas fall back to inert code`、`legacy PowerShell math fixtures preserve typed LaTeX and AsciiMath forms` | 型付きnode、拒否、最大値/超過を検証 |
| AsciiMathの積分・無限大・script・root・symbol/alias | `legacy PowerShell math fixtures preserve typed LaTeX and AsciiMath forms`、`legacy AsciiMath symbol names and operator aliases retain their complete mapping` | 全旧assertionで参照するsymbolと構造を検証 |
| matrixの2×2 cell、3環境のdelimiter、8×8最大、9行・ragged・非対応環境拒否 | `preserves the legacy matrix environment and delimiter contracts`、`legacy LaTeX matrix limits accept 8 by 8 and reject oversized or ragged shapes`、Renderer同名test | Domainのrow/cell構造とChromium MathMLの行・cell・delimiterを検証 |
| `subgraph`未対応syntaxを実行不能なMermaid code blockとして保持 | `unsupported, malformed, or over-limit diagrams remain inert code blocks`、`fixed legacy parser AST fixtures match the Node Markdown model structurally` | code blockのlanguageと本文を含む拒否ASTを検証 |

この照合は旧parser testの各assertion条件とNode反復testの対応を明記する。境界caseごとのPowerShell AST全量snapshotは追加せず、代表入力のAST完全比較と、残る明示assertionに対応する条件別回帰testを使う。操作画面、配布物、他OSの受入れは上記Domain対応だけから合格と推定しない。

<a id="nodejs-markdown-migration-plan--実装単位"></a>
#### 実装単位

1. **構文モデル**：副作用のないDomain parserを追加し、旧仕様の限定構文、件数・長さ・深さ上限、不正入力のcode block fallbackをNode testsで確認する。
2. **Chromium描画Adapter**：DOM node APIだけを用いてブロック・インラインを生成する。DiagramはSVGと選択可能なtext alternative、数式はMathMLと原式alternativeで表示する。URLは不活性なラベル＋宛先テキストとして描画する。保存entry本文は変更しない。
3. **会話への接続**：依頼・回答・応答候補へ共有Rendererを接続する。引用操作は描画DOM内の選択範囲を保持し、読み上げは同じ本文からMarkdown記号・code fenceを除いたテキストを得る。関連会話検索など本文の読み取り専用表示へは必要な箇所だけ共有Adapterを使う。
4. **受け入れ**：Node parser tests、DOM描画・安全性 tests、既存GUI操作inventoryと引用・読み上げ隣接機能の回帰を実行する。可視source GUI smokeとWindows配布`Ataraxia.exe` smokeに、本文/保存値/描画タグ/text alternative・危険HTML不活性の実操作結果を必須化する。

<a id="nodejs-markdown-migration-plan--依存責務移行経路"></a>
#### 依存・責務・移行経路

- Domain parserはMarkdown文字列から表示モデルへ変換し、DOM、Electron、Filesystemに依存しない。
- Renderer Adapterは表示モデルとDOM/SVG/MathMLの境界を担当し、Markdownを`innerHTML`、`DOMParser`、script可能な外部rendererへ渡さない。
- `project-ui.js`は会話entryをAdapterへ渡し、選択・引用・操作を維持する。Compositionと保存形式は変更しない。

<a id="nodejs-markdown-migration-plan--完了削除条件"></a>
#### 完了・削除条件


2026-12-12追記：旧PowerShellのコードフェンス抽出契約と照合し、Node Domain testに既定の最大入力1,048,576文字、64ブロック、clipboard 262,144文字の各上限ちょうど／超過、CR単独改行、空白入力、未対応tilde fenceを追加した。対象test 4/4成功。通常Node suiteはsandbox内の初回実行でhardlinkがEPERMとなった4件を除き1,730/1,734成功したため、許可済みのGUID所有一時hardlink条件で再実行し1,734/1,734成功（Node 22、6,730 ms／20,000 ms）。Electron同梱Node 24 suiteも365 files・10 batches、1,734/1,734成功（11,299 ms／40,000 ms）。evidence pruneは264 msと249 msで成功し、`tests-node/evidence/`を残さなかった。旧PowerShell assertion全件の機械的照合、macOS/Linux実GUI、remote CIは引き続き未確認。

2026-12-12追補：旧`GuiMarkdownModel.ps1`から`* [X] Also verified`のASTを直接取得し、`legacy-markdown-ast.json`の固定fixtureを11件から12件へ拡張した。Node Domain testでkind・checked状態・text・inline構造を照合し、Renderer testで大文字Xのcheckbox状態と同一`ul`配下の操作不能なtask itemを確認する。関連test 25/25成功。Node 22 suite 1,737/1,737（6,639 ms／20,000 ms）、Electron同梱Node 24 suite 365 files・10 batchesで1,737/1,737（11,385 ms／40,000 ms）。evidence cleanup成功。旧PowerShell全assertionの機械的全数照合、他OS実GUI、remote CIは未確認。

<a id="nodejs-markdown-migration-plan--2026-12-12-旧powershell-markdown-assertionとの対応確認"></a>
#### 2026-12-12 旧PowerShell Markdown assertionとの対応確認

`tests/run_tests.ps1`のMarkdown parserおよびコードブロックコピーの受入assertion（Markdown display parser、Open WebUI code block copying）を、入力条件ごとにNode側の継続テストへ対応付けた。ここでは旧実装出力を別runtimeで全assertion再実行せず、reference parserの固定ASTとNodeの独立した上限・拒否テストを使う。

| 旧assertionの振る舞い | Node/Electron側の継続テスト |
|---|---|
| 見出し、順序付き項目、引用、inline strong/code、URL provenance、HTMLらしい文字列、水平線、空本文 | [`legacy-markdown-ast.json`](../tests-node/fixtures/legacy-markdown-ast.json)、[`markdown-document.test.js`](../tests-node/domain/markdown-document.test.js) |
| tableの列・行・alignment、strike、未完了／完了task、大文字`X`と`*` bullet | 同fixtureの`tables_tasks`／`task_uppercase_marker` case、Domain parser test、[`markdown-renderer.test.js`](../tests-node/electron/markdown-renderer.test.js) |
| Mermaid flowchart、sequence矢印、undeclared参照、class member・relationship、subgraph拒否、各件数・文字数上限 | `flowchart`／`sequence`／`class` fixture、Domainのinvalid・exact maximum tests、RendererのSVG要素test |
| LaTeX・AsciiMath typed AST、fraction/root/script/symbol、matrix環境・cell、破損・未対応構文fallback、深さ・node数・文字数上限 | `math`／matrix fixture、Domainの数式型・malformed・exact maximum tests、RendererのMathML/caption tests |
| 複数fenceの順序・言語名除去、unclosed/plain text、入力・block数・clipboard長上限 | [`markdown-code-copy.test.js`](../tests-node/domain/markdown-code-copy.test.js) と trusted IPC test |
| 回答上のコピー操作到達性・表示文言・実clipboard結果 | Renderer delegated-button operation inventory、IPC trust test、source/package GUI smokeのコードコピー操作gate |


<a id="dev-299"></a>
### 2026-12-29 DEV-299 GPU資源と生成ジョブ管理

完了。六つの資源方針の比較、量子化・CPU退避、所有会話モデルの退避と復帰、生成モデルの解放、永続キューの優先順・並列数・進捗・取消・再試行と確定成果の照合を実装した。

会話中の退避拒否、容量確認済みの同時実行、取消後の会話維持、終了時の中断保存と明示再試行を合成バックエンドで検証した。実SDXLの自動・省メモリ各3回では中央値45.843秒・58.918秒だった。実会話モデルとの同時負荷は未測定で、資源値はシステム全体の標本値である。

Windows x64 全体・リンク・GUI・表示版・配布版の検証と配布ビルドに成功した。記録は runtime/plan-memory-comparison-real.log、runtime/plan-contention-test-all.log、runtime/plan-gpu-start-*.log、runtime/plan-media-fields-*.log。追加の同時実行試験は tests-node/application/media-conversation-contention.test.js にある。

選択条件は優先度8、DEV-296完了、開発検証・Windows GUI・モデル評価。

以下は途中段階の検証記録である。

単一GPUの容量再確認、永続キュー、取消・明示再試行・再起動時の中断扱い、進捗と検証済み画像の再利用を実装。六つの資源方針、所有待機モデルの退避・復帰、操作意図の優先と容量再確認を合成検証。終了時の実行中ジョブを中断として保存し、明示再試行で確定成果を引き継ぐ。画像画面は再表示時に実行中ジョブを一括監視し、読取失敗後も通知を継続する。画像の非同期キュー追加、優先度指定と完了・失敗・取消の画面追跡、観測可能な経過時間と残り時間の推定を追加。量子化・CPU退避の比較器を追加し、同条件の3試行以上、品質、資源上限、時間中央値を合成検証。実測比較は残る。 省メモリ方針をComfyUIの低VRAM設定とCPU VAEに接続し、手動起動済みの場合は明示再起動で適用する。起動引数と競合を合成検証。実測比較は未実施。 単一画像の超解像と背景透明化を連続工程に接続し、工程別進捗と派生ハッシュを照合して中断後の残工程だけを再試行することを合成検証。 自動・省メモリの同一条件を比較する画像評価器を追加。実測は承認待ちで、会話モデル競合は合成検証の対象。 画像評価を製品の永続キューへ接続し、完了記録と派生元を照合する入口を追加。ネガティブプロンプト未指定時の再試行不一致を修正し、変更時の拒否も合成検証。Windows 全体4,767件成功、7件スキップ、リンク7件、GUI 1,523件と非表示・表示・配布版スモーク、x64配布ビルド成功。  SDXLの同条件6画像を自動・省メモリ各3回で測定。時間中央値は自動45.843秒、省メモリ58.918秒。比較器は自動を推奨した。GPU・RAMは他プロセスを含むシステム全体の定期観測で、画質は寸法等の技術的検査に限定。記録は runtime/plan-memory-comparison-real.log。  会話生成中の退避拒否、画像取消時の復帰、明示再試行と終了時の中断保存をキューと資源調整の結合試験で確認。実モデルの同時会話負荷は未測定。tests-node/application/media-conversation-contention.test.js と runtime/plan-contention-test-all.log に記録。Windows全体4,915件成功・7件スキップ。 動画生成にも永続キューを接続した。中断後の明示再試行では生成元と保存済み動画を再照合し、確定成果がある場合は再生成しない。権限取消と取消伝播を合成検証した。 動画の非同期追加、最大4件の並列枠、進捗の再取得と選択取消を検証した。Windows 全体・リンク・UI・x64配布ビルド・配布版スモークに成功。記録は runtime/plan-video-queue-verified-*.log。  所有会話モデルの停止後処理が失敗した場合、停止状態と利用者意図を再確認して復帰するよう修正。合成回帰、Windows全体・リンク・GUIとx64配布ビルドに成功。記録は runtime/plan-offload-recovery-*.log。  RAM不足でも所有会話モデルの退避と再確認を試すよう画像・動画経路を修正。保存先不足と物理GPU容量不足は退避対象から除外した。合成回帰、Windows全体・リンク・GUIとx64配布ビルドに成功。記録は runtime/plan-compute-shortage-*.log。 GPU別の起動・解放を個別に直列化し、別GPUの起動は並行可能にした。起動中の全体停止拒否を合成検証。Windows全体5,098成功・7スキップ、リンク、GUI、表示・配布版スモーク、x64配布ビルド成功。記録は runtime/plan-gpu-start-*.log。

<a id="dev-301"></a>
### 2026-12-29 DEV-301 音声合成と複数話者

完了。VOICEVOXとWindows音声の話者・言語選択、長文の区間編集、速度・音程・抑揚・音量・無音、許諾済みの対応スタイル間の声質変換、PCM処理と保存を接続した。

VOICEVOXの2話者、Windowsの英語・日本語、対応する声質変換を実測した。速度・音程・抑揚・音量を変えたVOICEVOXの3出力で信号と尺の変化を確認した。発音や自然さの主観評価は未実施。

Windows x64 の全体・リンク・GUI・配布検証に成功。記録は runtime/plan-local-speech-segments.log、runtime/plan-speech-prosody-real.log、runtime/plan-voicevox-morph-real.log と runtime/plan-speech-*.log。

選択条件は優先度8、DEV-296・DEV-299完了、開発検証とモデル評価。

以下は途中段階の検証記録である。

VOICEVOXのループバック専用合成Port、話者一覧・速度・音程・抑揚・音量と無音の指定、PCM WAV連結と任意の無音短縮・背景音抑制・ピーク調整を実装。区間編集・保存先選択・取消を画面に接続。長文は区間の話者と調整値を保持して文末優先で分割し、合成テストと非表示GUIで確認。 VOICEVOX 0.26.0の実環境で2話者の音声と歌唱WAVを生成し形式を確認。対応スタイル間の声質変換1件も実測し、111692 bytesのPCM WAVを検証した。記録は `runtime/plan-voicevox-morph-real.log`。自然さと多言語の評価は未確認。  引用符による地の文・会話の分割と指定話者への割当を画面に追加。既存区間保持、不正引用符と上限の拒否を検証。Windows通常4,993成功・7スキップ、リンク7成功、GUI、x64配布ビルドと配布版スモーク成功。記録は runtime/plan-speech-draft-*.log。  Windows SAPI の英語・日本語を各1件ローカルCPUで合成し、124,820 / 141,140 bytes のPCMと信号検査を確認した。自然さと発音の主観評価は未確認。  音声品質評価で20 ms単位の内部低信号区間を観測し、冒頭と末尾の無音を除いた最長時間を根拠に表示。合成WAVで検証。自然さの主観評価は未実施。記録は runtime/plan-speech-pauses-*.log。 Windows SAPI の文化情報と VOICEVOX の言語を話者候補の絞り込みに接続した。区間の話者を保持する操作と Windows の実DOM切替、全体・リンク・GUI検査に成功。記録は runtime/plan-speech-language-*.log。 VOICEVOXの異なる2話者とWindowsの英日話者で、連結前の信号、500 msの挿入無音、処理後の一致を実測。発音と自然さの主観評価は未判定。記録は runtime/plan-local-speech-segments.log。

<a id="dev-302"></a>
### 2026-12-29 DEV-302 音楽・効果音生成

完了。楽曲・BGM・歌唱・効果音・環境音・ループ素材の生成、音量と配置の調整、混合、成分分離を画面に接続した。

VOICEVOX歌唱と手続き生成の楽曲・効果音の実出力を確認した。中央・左右差、持続音・打音の分離と、参照音および競合参照を使うスペクトル分離を実装した。合成PCMで尺・ステレオ位置・再合成・取消・ループ境界を検証した。話者や楽器の意味的な自動識別、聴感上の自然さは未評価。

Windows x64 の全体・リンク・GUI・配布検証に成功。記録は runtime/plan-audio-competing4-*.log、runtime/plan-audio-observation-*.log と tests-node/domain/audio-mix.test.js、tests-node/domain/audio-reference-separation.test.js。

選択条件は優先度8、DEV-296・DEV-299完了、開発検証とモデル評価。

以下は途中段階の検証記録である。

選択済みPCM WAVの識別子による読み取り、位置・音量・ループ長・ピーク調整による混合と上書きしない保存を画面に接続。合成素材の形式不一致、上限、取消、IPC、ファイル保存と非表示GUIを検証。単音・周波数変化・ノイズのPCM WAV生成、ループ境界処理と保存画面を追加。Windows通常4,776成功・7スキップ、リンク7、GUI1,524成功、配布スモーク成功。開発版スモークは配置復元待ちで一度失敗し、診断を追加した再実行で成功。決定的な楽曲生成とVOICEVOXの歌唱を検証。ステム分離と音楽モデルの比較は残る。 決定的な楽曲・効果音生成とVOICEVOX歌唱の実出力を確認。既存音源のステム分離は未実施。  ステレオ16ビットPCMの中央・左右差成分の個別保存を追加した。合成入力の極値と再合成、取消、画面操作を検証した。音声・楽器を識別する分離は未実施。 選択した単独音の平均スペクトルを参照し、混合音の抽出成分と残差を保存する経路を追加した。合成二音の分離と再合成、形式不一致、素材変更時の拒否を検証。話者・楽器の意味的な識別精度は未評価。  競合する単独音を任意指定し、二つのスペクトルを時点ごとに照合する分離を追加。似た音色の合成音、PCM復元、参照権限取消を検証した。自動的な話者・楽器識別の精度は未評価。 Windows全体・リンク・GUI・表示・Windows x64配布ビルドと配布版スモークに成功。記録は runtime/plan-audio-competing4-*.log。 保存する楽曲・効果音の PCM 形式、尺、ピーク、飽和数、ループ境界の段差を画面に表示する。合成波形で測定と IPC を検証。聴感上の自然さは未評価。記録は runtime/plan-audio-observation-*.log。

### 開発計画の完了・対象外記録

| 優先項目 | 状態 | 根拠 |
|---|---|---|
| DEV-386 設定の通知、並べ替え、アイコンの改善 | 完了 | 狭幅配置、通知と設定保存、並べ替え行、メニューと会話文脈のフォーカス復帰を修正。Windows全体5,276成功・7スキップ、リンク7成功、GUI 1,613成功、x64配布ビルドと配布版GUIスモーク成功。記録は runtime/plan-context-focus-*.log。 |
| DEV-390 複合依頼の工程選択の改善 | 完了 | 5モデルの比較と依存順の検証を実施した。モデル差と配布版スモークの制約は[実施履歴](#dev-390)を参照。 |
| DEV-389 依頼に応じた回答検査と部分修復 | 完了 | 工程選択、個別検査、合格区間を保持する修復を検証した。モデル評価と配布版スモークの残る制約は[実施履歴](#dev-389)を参照。 |
| DEV-383 設定入力と表示サンプルの改善 | 完了 | 項目別編集と表示サンプルをWindowsの表示版・配布版で検証した。[実施履歴](#dev-383)を参照。 |
| DEV-384 会話テンプレートの入力互換性改善 | 完了 | 指示反映の対照試験と5モデルの書式比較を実施した。役柄書式の適合率は改善しなかった。[実施履歴](#dev-384)を参照。 |
| DEV-382 履歴と共通条件を使う役柄回答の改善 | 完了 | 5モデルの書式比較とWindows検証を実施した。話者と口調の誤りは残る。[実施履歴](#dev-382)を参照。 |
| DEV-381 メディア生成設定の分類整理 | 完了 | 独立した親項目と七つの子項目、検索と入力保持をWindowsのGUI・配布版で検証した。[実施履歴](#dev-381)を参照。 |
| DEV-379 GUIからのモデル取得と用途別推薦 | 完了 | 用途・資源別推薦、固定版カタログ、任意GGUFの確認・取得・取消・再開を統合した。公開メタデータ169件、Windows全体・GUI・配布版を検証した。未収録理由と実取得の未実施は[実施履歴](#dev-379)を参照。 |
| DEV-380 依頼解釈と工程分割の汎用化 | 完了 | モデルによる目的解釈と工程選択、独立した操作権限、用途・ロール・モデル別生成設定、直接回答経路を検証した。設定の品質改善は一貫せず、残るモデル差を[評価記録](CORE_RELIABILITY_HISTORY.md#dev-380-評価条件共有後の比較)に記した。[実施履歴](#dev-380)を参照。 |
| DEV-374 ElectronからのLAN向けWebアクセス管理 | 完了 | 許可IP・端末権限・失効と実LANの一時HTTPSを検証した。[実施履歴](#dev-374)を参照。 |
| DEV-378 Coreの汎用設計と複数シード評価 | 完了 | 5モデル・3シードで一般例と生成方針を比較し、保存工程166/240件、全シード一致53/80組を確認した。追加改善の比較と残る制約を[Core評価の実施履歴](CORE_RELIABILITY_HISTORY.md#coreの汎用設計と複数シード評価)に記録した。[実施履歴](#dev-378)を参照。 |
| DEV-377 Workflow失敗の原因と対処の通知 | 完了 | 失敗コード、段階、ロール、復旧状態を安全な分類へ整理し、IPCから共通通知と詳細画面へ接続した。接続・生成設定、実行状況、保存先、診断ログへの操作を分類に応じて提示する。例外本文を通知に含めないこと、復旧失敗時の案内、画面操作を合成障害で検証した。Windows全体・リンク・GUI・表示スモーク・Windows x64配布ビルド・配布版スモークが成功した。記録は runtime/plan-workflow5-*.log。 [実施履歴](#dev-377)を参照。 |
| DEV-373 共通プロンプトと実行契約の分離 | 完了 | 共通指示の適用範囲と契約競合の拒否を合成検証した。指定3モデルとKoboldCppで通常指示・競合指示をCoreと調査ロールに適用し、12依頼すべてで構造化応答を取得した。Coreの選択と調査結果を記録した。各条件1例のため一般的な品質比較は行っていない。実測台帳は runtime/common-prompt-contract-fe051d1e-12b9-44dd-b1f7-39e7344e9b4e.jsonl。Windows全体・リンク・GUI・配布版の検証に成功した。 [実施履歴](#dev-373)を参照。 |
| DEV-369 設定変更履歴の文脈内復元 | 完了 | 通知と回答からの復元、競合・権限判定を関連テストと Windows GUI で確認した。[実施履歴](#dev-369)を参照。 |
| DEV-368 本文トークン数の自動表示 | 完了 | 本文のみの計測、再利用、日時への自動表示を関連テストと Windows GUI で確認した。候補切替と継続後の表示も検証した。[実施履歴](#dev-368)を参照。 |
| DEV-370 回答パネルの箇条書き行間 | 完了 | 本文とリストの行間・項目余白の共有スタイルを確認し、Windows GUI の Markdown 表示と配布版スモークを検証した。[実施履歴](#dev-370)を参照。 |
| DEV-371 GUIのグループ間隔と配置の統一 | 完了 | ロールプレイの親グループ間隔と共有余白を確認し、Windows GUI のテーマ・ズーム・設定レイアウト検証を実行した。[実施履歴](#dev-371)を参照。 |
| DEV-372 OpenAPI資格情報の初期表示改善 | 完了 | 未入力時の表示、操作可否、古い非同期結果の破棄を関連テストで確認した。Windows GUI の資格情報操作と初期状態を検証した。[実施履歴](#dev-372)を参照。 |
| DEV-375 プロジェクトコンテキストメニューの階層整理 | 完了 | 操作分類と取込先を関連テストで確認し、Windows GUI で直接操作と各グループの到達要素を確認した。[実施履歴](#dev-375)を参照。 |
| DEV-376 表示中の回答候補への継続追記 | 完了 | 同一候補の追記、取消と競合時の非保存、復帰点の更新を関連テストで確認した。Windows GUI の継続操作と配布版スモークが成功した。[実施履歴](#dev-376)を参照。 |
| DEV-306 カスタムワークフロー | 完了 | 許可構造の版管理と実生成を[実施履歴](#dev-306)で確認。 |
| DEV-303 メディア生成用ロールと依頼の振り分け | 完了 | メディア用7ロールを汎用ロールと比較し、限定課題の結果と既定無効の判断を[実施履歴](#dev-303)に記録。 |
| DEV-344 Core専用パラメータの再調整と実行構成への接続 | 完了 | 実効設定をElectronとNodeへ接続。指定3モデルの現行・候補を54依頼で比較し、切断が解消しない候補の既定化を見送った。Windows全体・リンク・GUI・x64配布と非表示配布スモークが成功。実測は `runtime/approved-core-settings-configured-v3.jsonl`。 |
| DEV-310 3Dとその他のメディアの拡張 | 完了 | 合成OBJ、PNG、glTF、SVG、ゲーム素材、STLを検査し、GLBの形状とSVGプレビュー保存・破損拒否を確認。形式別の採否と未対応範囲は[評価履歴](#2026-12-26-3dとその他のメディアの拡張評価)に記録。 |
| DEV-364 一時セッションの実行と保存の分離 | 完了 | メモリ内状態と通常実行経路の分離を検証。[実施履歴](#dev-364)を参照。 |
| DEV-365 一時セッションの画面と用語の統一 | 完了 | 共通画面と日英表示、下書き復元を表示あり・配布版で確認。[実施履歴](#dev-365)を参照。 |
| DEV-366 分岐した一時セッションの統合 | 完了 | 分岐の文脈保護、停止と終了後の非復元を検証。[実施履歴](#dev-366)を参照。 |
| DEV-367 回答生成と作業ロールの分離 | 完了 | 共通回答、直接回答、表示と保存を検証。[実施履歴](#dev-367)を参照。 |
| DEV-362 設定ナビゲーションの親子展開 | 完了 | 親子分類と角丸、検索・直接移動、入力保持をWindows GUIで検証。[検証履歴](#dev-362)を参照。 |
| DEV-361 生成経過時間の簡潔な表示 | 完了 | 経過時間を整数と適切な単位で表示し、境界値とGUIを検証。[検証履歴](#dev-361)を参照。 |
| DEV-363 所有プロセスの終了保証 | 完了 | Windows所有ジョブと終了監視を接続し、異常終了・独立プロセスの保護・再起動を実プロセスで確認。[検証履歴](#dev-363)を参照。 |
| DEV-359 開発用テキストの英語統一 | 対象外 | 一括変更は採用しない。日本語を含むテスト呼出し行が約3,230行あり、製品表示・期待値との区別や監査済みテストの指紋更新を広範囲に要する。現行の日本語開発環境を維持し、個別変更時に必要な内部診断だけ整理する。全面英語化を明示的に求められた場合に再評価する。 |
| DEV-360 既存画面を保った操作の簡略化 | 完了 | 一覧の開閉・位置・フォーカスの復元を追加。既存の設定・会話操作を確認し、添付の追加操作は見送った。[検証履歴](#dev-360)を参照。 |
| DEV-296 ComfyUIとFFmpegの自動準備 | 完了 | Windowsで固定版の取得・再利用、SDXL生成とFFmpeg変換を確認。所有バックエンドの起動・停止・再起動、生成中の停止拒否、旧版保持の修復・更新を合成検証。通常4,667成功・7スキップ、リンク7成功、GUI・配布ビルドと各スモークが成功。 |
| DEV-295 モデルカタログと自動選択 | 完了 | 固定モデルの取得・修復を台帳から確認付きで実行。複数管理先間の移動、所有外拒否、選択と再利用を合成検証。Windows全体・GUI・配布版検証が成功。 |
| DEV-294 自動取得・導入・修復 | 完了 | 固定版の取得・展開・再利用をWindowsで確認。ComfyUI、FFmpeg、SDXLの資産を照合し、中断・破損・修復を合成検証。所有範囲を保持する。 [実測](#media-generation-20261226)。 |
| DEV-355 作業手順の自動設計への表示名称刷新 | 完了 | 作業手順の自動設計の表示を日英で統一。内部IDと保存設定を保持。Windowsの通常・GUI・表示あり・配布版検証が成功。 |
| DEV-356 マウスカーソル表示の統一 | 完了 | 共有CSSの操作カーソルを統一。ライト・ダークの実表示でヒット対象と計算済みカーソルを確認。Windowsの通常・GUI・表示あり・配布版検証が成功。 |
| DEV-358 BIZ UDゴシックとUDEV Gothicの組み込み | 完了 | BIZ UDゴシックの標準・太字とUDEV Gothic 2.2.0通常版をライセンス付きで同梱。表示切替、混在文字、コード幅、選択とフォールバックをWindowsで検証。通常4,701成功・7スキップ、リンク7成功、GUI1,511成功、表示版・非表示版・配布版スモークと標準配布ビルドが成功。 |
| DEV-275 セッション目標と目標達成モード | 完了 | Windowsで指定モデルの目標評価を実行し、1件目の証拠後に停止、再開後に2件目を検証して完了。拒否・上限・競合は合成回帰で確認。実測詳細は実施履歴を参照。 |
| DEV-324 実測に基づく設定の自動調整 | 完了 | 指定3モデルで同一課題の温度変更を実測。2モデルは品質を維持したが速度改善10%未満、残るモデルは品質0のため全件不採用。設定を永続変更しないことを合成検証した。 |
| DEV-345 ReporterとCharactorの最終回答設計の整理 | 完了 | 両ロールと設計有効・無効で実測24件中22件が合格。直接回答18件中17件が合格し、言語不一致3件は検証で拒否した。定型的な依頼不足の表現は検出されず、評価は固定課題と規則に限定。 |
| DEV-328 Mantineの導入評価 | 完了 | [Windowsでの表示比較と採否](#2026-12-26-dev-328332-表示部品と型検査の採否)。 |
| DEV-332 TypeScript試験移行と採否評価 | 完了 | [型検査の段階移行採用](#2026-12-26-dev-328332-表示部品と型検査の採否)。 |
| DEV-354 資料の破損を機械的に検出する検査 | 完了 | [実施と検証](#document-validation-20261226)。管理資料の構文とリンク、既存のID・依存検査を統合し合成破損例を確認。 |
| DEV-333 TypeScriptビルドと検証基盤 | 完了 | [実施と検証](#typescript-stage-migration-20261226)。厳格な型検査、差分・クリーン宣言出力と混在テストの追跡を確認。 |
| DEV-334 Domainの段階移行 | 完了 | [実施と検証](#typescript-stage-migration-20261226)。容量とバックエンドの境界を型検査し、実行時契約を維持。 |
| DEV-335 Applicationの段階移行 | 完了 | [実施と検証](#typescript-stage-migration-20261226)。容量判定のユースケースとポートを型検査。 |
| DEV-337 テストと開発スクリプトの整理 | 完了 | [実施と検証](#typescript-stage-migration-20261226)。型付きテストと既存JSの依存追跡、指紋、全件復帰を検証。 |
| DEV-336 Electronと画面の段階移行 | 完了 | [Windows配布検証](#typescript-stage-migration-20261226)。診断IPC、preload、描画境界と画面操作を確認。 |
| DEV-338 TypeScript移行の配布検証 | 完了 | [Windows配布検証](#typescript-stage-migration-20261226)。診断IPC、preload、描画境界と画面操作を確認。 |
| DEV-349 単体テストの共通化と冗長な検査の再設計 | 完了 | [共通準備と変異検出の検証](#2026-12-26-dev-349-単体テストの共通化と冗長な検査の再設計)。 |
| DEV-357 重複検証と走査の削減 | 対象外 | [既存手順との重複判断](#dev-357-review)。具体的な支障が生じた範囲で対応する。 |
| DEV-353 背景メディアのタグ管理と自動タグ付けの再適用 | 完了 | [タグ管理と自動切替の検証](#2026-12-26-dev-353-背景メディアのタグ管理と自動タグ付けの再適用)。 |
| DEV-348 関連パスを保存先の近くから開く | 完了 | [登録済みフォルダの検証](#2026-12-26-dev-348-関連パスを保存先の近くから開く)。 |
| DEV-352 内部データ構造を意識しない設定と編集 | 完了 | [フォームと保存・表示の検証](#2026-12-26-dev-352-内部データ構造を意識しない設定と編集)。 |
| DEV-351 背景メディアの動画対応と階層別位置調整 | 完了 | [背景メディアと階層設定の検証](#2026-12-26-dev-351-背景メディアの動画対応と階層別位置調整)。 |
| DEV-269 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-270 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-271 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-311 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-312 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-313 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-314 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-315 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-316 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-317 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-318 必要性評価 | 対象外 | [既存検査と再評価条件](DEVELOPMENT_PLAN.md#efficiency-candidate-review)。追加導入・負荷試験は見送り。 |
| DEV-342 GUI設計指針の適用評価 | 完了 | [指針別の適用・例外と未評価範囲](DEVELOPMENT_PLAN.md#dev-342)。 |
| DEV-343 類似機能の統合と仕様変更の評価 | 完了 | [操作の保存先・権限・手数の照合](DEVELOPMENT_PLAN.md#dev-343)。 |
| DEV-346 未使用ファイルの削除可否の検討 | 完了 | [8件の参照・検証経路と判定](DEVELOPMENT_PLAN.md#dev-346)。削除・統合は未実施。 |
| DEV-288 ライブラリの統合 | 完了 | [保存範囲とライブラリ操作の検証](#dev-288)。 |
| DEV-289 操作検索とショートカット | 完了 | [操作検索とキー入力の検証](DEVELOPMENT_PLAN.md#dev-289)。 |
| DEV-290 通知・ダイアログと操作取消 | 完了 | [通知と復元の検証](DEVELOPMENT_PLAN.md#dev-290)。 |
| DEV-291 全面再設計の総合検証 | 完了 | [Windows総合検証](#2026-12-26-dev-291-全面再設計の総合検証)。移設前の資源値は欠測。 |
| DEV-292 汎用バックエンド管理 | 完了 | [所有バックエンドの実応答と停止](#2026-12-26-dev-292-汎用バックエンド管理)。内側の清掃失敗は外側で回収した。 |
| DEV-293 ハードウェアと容量の判定 | 完了 | [容量の再測定](#media-capacity-20261226)。実 GPU 照会と合成操作で各段階を確認。メディア生成は未実施。 |
| DEV-350 単体テストの独立実行と失敗後の継続保証 | 完了 | [失敗集約と安全停止](#2026-12-26-dev-350-単体テストの独立実行と失敗後の継続保証)。 |
| DEV-323 設定診断と生成設定プリセット | 完了 | [設定診断とプリセットの検証](#2026-12-26-dev-323-設定診断と生成設定プリセット)。実GPU・モデル固有上限は未確認。 |
| DEV-339 全般的なスタイル統一 | 完了 | [共通規則と画面別例外の照合](#2026-12-26-dev-339-全般的なスタイル統一)。 |
| DEV-287 設定画面と適用範囲の整理 | 完了 | [設定検索と範囲別保存の検証](DEVELOPMENT_PLAN.md#dev-287)。 |
| DEV-286 会話履歴と入力欄の整理 | 完了 | [会話操作の検証](DEVELOPMENT_PLAN.md#dev-286)。 |
| DEV-285 メイン画面と左右パネル | 完了 | [パネルと狭幅表示の検証](DEVELOPMENT_PLAN.md#dev-285)。 |
| DEV-284 共通デザインと表示密度 | 完了 | [密度と共通表示の検証](DEVELOPMENT_PLAN.md#dev-284)。 |
| DEV-347 描画領域に応じた文字列の省略表示 | 完了 | [省略表示と全文確認の検証](DEVELOPMENT_PLAN.md#dev-347)。 |
| DEV-341 回答候補と会話分岐の簡素化 | 完了 | [候補復元と画面操作の検証](DEVELOPMENT_PLAN.md#dev-341)。 |
| DEV-340 回答生成中の画面変動の抑制 | 完了 | [逐次表示と設定・画面の検証](DEVELOPMENT_PLAN.md#dev-340)。 |
| DEV-277 エージェント権限の設定と承認画面 | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-277) |
| DEV-283 コンテキストメニューの再編 | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-283) |
| DEV-282 共通操作定義とメニュー | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-282) |
| DEV-281 操作と画面の棚卸し | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-281) |
| DEV-320 会話からの設定変更と復元 | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-320) |
| DEV-321 設定操作の権限と自動適用 | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-321) |
| DEV-322 設定の適用範囲と一時変更 | 完了 | [実施履歴](DEVELOPMENT_EXECUTION_HISTORY.md#dev-322) |
| DEV-327 修正後の試験的な検証保留 | 対象外 | ユーザーが試験運用を撤回したため、保留手順と実装を取り下げた。識別子は再利用しない。 |
| DEV-326 再生成の途中表示と変更ファイル操作 | 完了 | Windowsの実Electronで旧回答の非表示、途中回答と確定後の候補切替、詳細の左余白と最小24pxの高さ、変更一覧の両操作を確認。シェルは代替し、範囲外、親リンク、内容変更時の拒否を検証。通常4,083成功・7スキップ、リンク専用7成功、GUI 1,386成功、非表示・表示成功。配布検証は下書きの参照元削除でフォーカス復帰を待つよう修正後に成功。標準配布物575ファイル一致。 |
| DEV-325 回答生成の進捗と再生成 | 完了 | 2026年12月23日、生成中の状態表示と再生成時の直接回答固定を回帰テストで再現・修正。実Electronで再生成ボタンから回答前のCore実行、字下げ、候補の往復を確認。Windows通常4,081成功・7スキップ、リンク専用7成功、GUI 1,385成功、非表示・表示・配布スモーク成功。配布版の合成プロジェクト改名は2回EPERM、3回目に成功し原因未確定。標準配布物のソース・アセット・言語ファイル574件一致。 |
| DEV-236 合成記録の再生 | 完了 | 合成記録を標準入力から再生するCLIと遷移・再計画照合を追加。Core計画生成は実行時と同じ規則を使う。再計画、失敗、再開の合成実行履歴と照合し、変更確定を再実行しないことを検証した。診断との不一致・欠測・終了後の追加操作を検出する。Windows通常3,466成功・5スキップ、リンク専用5成功。 |
| DEV-268 開発運用の簡素化 | 完了 | AGENTS.mdを9節に集約。Windowsで資料契約・作業選択・進捗検査46件成功。製品・配布条件は変更なし。 |
| DEV-266 依存関係に基づく作業の自動選択 | 完了 | 統合計画の選択条件を検査し、優先度・先行完了・個別成果・共有範囲から着手可能な項目を選ぶ。未知ID・重複・循環を拒否し、除外理由と再開条件を照会できる。Windowsの実計画でDEV-265前のDEV-212除外とDEV-238の読取成果不足時の除外を確認。通常3,747成功・5スキップ。 |
| DEV-120 Codex利用量の測定 | 完了 | 同条件の反復記録を中央値・90百分位・範囲で比較する。2026年12月20日20時台から21時台の公式Goal累積は3,422,436から3,560,438トークン、経過累積は42,021から44,406秒。共有週間枠は両時点とも6%。差分は会話全体の期間差であり、個別作業には帰属できない。作業イベントの集計・所有領域への新規保存を追加し、記録器の検査1回を727 ms、出力2,173バイト、再試行0、9件成功として保存した。作業別の完全な記録と同条件比較は未確認。2026年12月20日21時54分UTCの公式Goal累積は3,830,471トークン、47,837秒。23時台UTCの取得値は4,110,755トークン、52,090秒で、共有週間枠は7%。会話全体の累積と共有枠の値であり、個別作業の利用量や改善効果への帰属はできない。 2026年12月20日23時49分UTCの公式Goal累積は4,369,084トークン、54,725秒。前回取得との差は258,329トークン、2,635秒。共有週間枠は7%で、個別作業への帰属はできない。 比較器は会話累積と共有枠に出典の範囲と個別作業へ帰属できない旨を付ける。共有枠の100%超を拒否する。単体11件とWindows通常3,540件成功・5スキップ。実課題の利用量削減は未確定。 2026年12月21日01時台UTCの同一会話の公式Goal累積は4,893,035から4,909,230トークンへ増加した。期間差16,195トークン、経過累積差372秒。共有週間枠は両時点7%。索引取消の変異評価を含む期間全体の値で、個別作業への帰属や削減効果は判定できない。 2026年12月21日21時25分UTCの公式Goal累積は7,269,032トークン、89,046秒。前回記録4,909,230からの期間差は2,359,802トークン。期間中の複数作業を含み、個別作業や改善効果には帰属できない。 実作業の契約検査と監査を記録8d71abe9-b1a1-4cce-b8d1-7131906f1d21で確認した。対象コマンド2呼出し、返却630バイト、1,673 ms、再試行0、両検証成功。公式Goal共有累積差2,235は個別作業へ帰属できない。公式共有週間枠13%。利用量削減の採否はDEV-135で継続する。 出力量の合計が安全な整数範囲を超える場合に拒否する回帰を追加した。対象22件、Windows通常3,840成功・7スキップ。 公式利用枠ツールの応答包みを --quota-snapshot で抽出できるようにした。失敗・不正応答は欠測とし、アカウント識別子は出力しない。2026年12月22日UTCの公式共有枠16%、期間10080分を数値のみで照合。個別作業へは帰属できない。 |
| DEV-195 ホスト検証の基準測定 | 完了 | Windows x64で通常・リンク・非表示GUI全件・会話専用・メディア差分を初回と以後5回ずつ逐次測定した。記録は `runtime/test-performance/` の `resource-profile`。初回／以後中央値／以後範囲（ms）は通常 13697／13967／13749〜14170、リンク 2212／2204／2192〜2259、GUI全件 96294／96299／95261〜97236、メディア 14343／14005／13857〜14356、会話 1475／1417／1405〜1434。指紋は順に `dda3f94ce625`（通常・リンク・GUI）、`360c80fc144d`（メディア）、`4fe228fb8220`（会話）。各記録にCPU・メモリ・I/O・全体負荷を保存した。OSキャッシュと外部負荷の隔離は未確認。比較器の合成テスト26件、Windows通常3763成功・5スキップ、リンク5成功。 |
| DEV-256 Vite導入の評価 | 完了 | 2026年12月22日にユーザーがViteとReactの公開npmレジストリからの取得を許可。Vite 8.4.5、React・React DOM 19.3.1を専用試験領域へ取得し、公開整合性値を照合した。React合成描画、Vite読込、127.0.0.1限定起動、領域外403、開発・配布CSPの分離を確認。実CSSと展開入力部品を使う合成ビルドでSVG等276参照の外部残存0件。Windows x64の非表示Electronで現行方式とViteを3組交互に逐次測定した。中央値（現行／Vite、ms）は起動79.762／282.549、CSS更新23.812／61.465、JS更新26.786／29.318、合成ビルド59.969／110.572。全体CPU負荷の最大は作業中0.341、前後の変動幅0.170。両方式の合成配布物はサーバーなしで起動し、通信拒否を確認。変更時間の短縮条件を満たさず、Vite開発サーバーは採用せず現行方式を維持する。実装は tests-node/run-vite-trial.js と tests-node/vite-trial-electron.cjs。起動時間はElectron準備後、現行更新はファイル再読込、Vite更新はHMRを含む。実行器移動後の再測定でも現行維持となった。中央値（現行／Vite、ms）は起動77.143／282.800、CSS 24.783／62.709、JS 31.842／30.293、合成ビルド58.900／102.757。Windows通常3,877成功・7スキップ、リンク7成功。合成画面の測定であり製品全体の性能は未測定。取得領域 node_modules/.cache/ataraxia-ui-trial-818a21d2-8445-4a95-9ff7-db1492f48246 は npm が作成した node_modules/ataraxia の再解析ポイントがあるため清掃を停止し保持した。ReactはDEV-259で既存描画との共存と配布を検証する。 |
| DEV-259 Reactの段階導入 | 完了 | React 19.3.1とReact DOMを固定し、選択中セッション名をReact専有領域へ移行した。既存の選択・改名・生成タイトル更新を接続し、画面終了時にrootを解除する。rolldown 1.5.1でローカル配布資産を生成し、配布からCanvas任意依存を除外。Windows通常3,882成功・7スキップ、リンク7成功、GUI 1,273成功、非表示・実表示418項目・配布スモーク成功。標準Windows x64配布514ファイル照合成功。実アプリの隔離比較を3組交互に逐次実行した。幅1200×800、日語、明色、各30件の合成履歴で中央値（旧／React）は起動442.274／463.401 ms、一覧切替21.7／24.4 ms、生成進捗のDOM・レイアウト0.8／0.8 ms、プロセス作業セット合計499856／499096 KB。CPU負荷0.246〜0.397。事前許容幅内。非表示測定は実画面の描画完了時刻を含まない。tests-node/run-react-migration-comparison.js で再測定できる。 |
| DEV-260 共通操作部品 | 完了 | ボタン、ツールチップ、ダイアログをReact部品にし、設定切替とショートカット画面へ接続した。カタログ、部品単独、Windows通常3,888成功・7スキップ、リンク7成功、GUI 1,275成功、非表示・実表示・配布スモーク成功。標準Windows x64配布516ファイル照合成功。アーカイブSHA-256は0d6bf51a0c33ccefc597befce96b5bb711d73e8c9b86efa1cc57f561feb31ae9。実表示の改名で共有違反が発生したため、安全確認を伴う上限付き再試行を追加した。最終実表示は成功したが、共有違反の再現条件は未確定。 |
| DEV-261 一覧の移行 | 完了 | プロジェクト、通常・保管済み・最近のセッション一覧と行をReact管理に移した。行内の操作は既存の接続を維持し、一覧更新時の古いrootを解除する。選択世代とプロジェクト・セッションの対応を回帰検証した。Windows通常3,891成功・7スキップ、リンク7成功、GUI 1,278成功、非表示・実表示・配布スモーク成功。標準Windows x64配布518ファイル照合成功。アーカイブSHA-256は6fb048cf46527d293c8ca3cba915ef82e853afd425360df7d3eb617ec7834dff。初期化前の操作競合を避ける準備通知も追加した。 |
| DEV-262 設定画面の移行 | 完了 | 設定タブ、全設定ページの初期描画、変更確認ダイアログをReactへ移行した。入力操作と保存処理は既存の接続を維持する。保存・再読込・初期値選択・取消・不正値拒否を検証した。Windows通常3,893成功・7スキップ、リンク7成功、GUI 1,280成功、非表示・実表示・配布スモーク成功。標準Windows x64配布519ファイル照合成功。アーカイブSHA-256は59349cbf303252f942836f74697a9da45391726be417d84cb8831398b4361841。 |
| DEV-263 会話表示の移行 | 完了 | 会話行と逐次表示の描画・解除をReactへ移し、候補選択、コピー、履歴のスクロール、セッション切替を検証した。行内の既存操作を保持する。Windows通常3,894成功・7スキップ、リンク7成功、GUI 1,281成功、非表示・実表示・配布スモーク成功。標準Windows x64配布520ファイル照合成功。アーカイブSHA-256はc83b8ef6fb023701c0ecbd64e9af292f99a4b7d620a2038ed0ae305f9e53999a。 |
| DEV-264 入力と順番待ちの移行 | 完了 | 入力フォームと順番待ち行をReact管理へ移した。ネイティブ入力と既存の実行制御を維持し、入力保持、再生成、取消、順番待ちを検証した。DEV-263と同じWindows検証・配布照合が成功。 |
| DEV-265 旧描画の撤去 | 完了 | 添付一覧、会話分岐マップ、関連会話検索結果、一時会話、成果物一覧をReact描画へ移行し、旧分岐マップ描画を撤去した。セッション行の選択ボタン、名前、固定・未読・実行表示もReactへ移し、詳細メニューと選択候補もReactへ移行し、行の識別子を維持する。開閉時の購読とタイマーを破棄時に解除する。分岐の開閉・選択は状態反映を待って検査する。Windows通常3,903成功・7スキップ、リンク7成功、GUI 1,288成功、非表示・実表示・配布スモーク成功。標準Windows x64配布524ファイル照合成功。アーカイブSHA-256は21ea8f36df21325dc33544974cb8b828a3701a7286dd54b89e517785f7380add。通常記録61023840-8a52-4646-976c-6dd3425e158b、非表示記録15febb7d-d975-422b-a32e-146871294241。残るプロジェクト行などの動的描画を引き続き照合し、安全に代替できた旧経路を撤去する。共用Adapterは維持する。全操作の移行先を確認するまで完了にしない。 2026年12月23日（日本時間）、プロジェクト行の見出し・新規作成・操作トリガー・メニュー項目をReactへ移行し、既存の操作処理を接続した。メニュー順と識別子の単独検証、Windows通常3,905成功・7スキップ（記録368db26c-c05c-436c-8fe5-88badcff84c4）、リンク7成功（記録21acf274-e25e-4822-834a-108deafa51b7）、GUI 1,291成功・非表示（記録cf2dcd17-99f7-423b-b271-87b3aae11c0b）、実表示418項目、標準Windows x64配布525ファイル照合が成功。アーカイブSHA-256はf8be05cefeef4f32dcc930b3e4d2575f6e39e6f460e5c606b81fae66e3f53cb4。配布スモークは初回失敗、詳細を出力フィルターで保持できず原因未確定。同条件の再実行は成功。残る動的ダイアログと描画経路を照合し、旧実装の利用箇所と代替証拠を確認するまで実施中とする。 改名フォーム、既定プロフィール、アーカイブ一覧の枠をReactへ移し、プロフィール候補もReactで描画する。再描画時に開いている旧ダイアログのrootを保持し、閉じた後に解除する。Windows通常3,909成功・7スキップ（記録a8fb8977-28dd-424f-804a-8b526d56e931）、リンク7成功（記録219f3f4a-4d6b-46e0-be60-859c633051db）、GUI 1,295成功・非表示（記録3d063881-4601-47f2-8e40-e78bdfcbeb78）、実表示418項目、標準Windows x64配布525ファイル照合と独立配布スモークが成功。アーカイブSHA-256はefa2cbe0558b93fa987622e25d6e22aa57d5808bbc14c1d27fcd7023883c582f。 追加でクイックリクエスト管理、会話編集、削除確認をReactへ移行し、閉じた会話ダイアログのrootを解除する。Windows通常3,912成功・7スキップ（記録1430a96b-8f2c-454a-847f-53288581b552）、リンク7成功（記録11b47256-5e12-4d69-b7e0-23f051fa8b63）、GUI 1,298成功・非表示（記録4bf73049-e58c-4e2a-9c3a-a2fce8419f6a）、実表示418項目、標準Windows x64配布526ファイル照合と独立配布スモーク成功。アーカイブSHA-256は8800047302bddf1a17f188eb65e876c96598b9eb96261f14f34909a86a0b80f6。会話項目メニューなど残る動的描画を照合する。 会話項目メニューと実行中の進捗表示をReactへ移し、メニューの破棄と進捗の展開状態を保持する。Windows通常3,914成功・7スキップ（記録3d59c5c0-a006-4aeb-8f4c-aab9c00c3103）、リンク7成功（記録87d72d02-f7b5-49c3-8b0f-c49b1a8a4697）、GUI 1,300成功・非表示（記録1af7ea07-9a1c-485e-917c-12abf02594c3）、実表示418項目、標準Windows x64配布528ファイル照合と独立配布スモーク成功。アーカイブSHA-256は803cb2caddb51745d585701bd94327ee473625b3d27da6263dcd7331fd03145f。会話本文と実行履歴の旧描画を引き続き照合する。 今回の標準Windows x64配布の528ファイル照合と独立配布スモーク418項目が成功。実行ファイルSHA-256は9be9a1c0dca1b152c34641ffdc8c68756be3a9b2e69c2fd51f5a4987d6726216、アーカイブは4f32b9b5bcfb1ff4f01b98660b7a8ea201374887a36d59ba6c783f6a6f3166d0。 保存済みワークフローのロール履歴・実行状況をReactへ移行し、旧描画を撤去した。英語表示スモークの合成描画も実React部品へ接続した。Windows通常3,915成功・7スキップ（be60b920-72ce-4b65-8afc-a53a1b48429c）、リンク7成功（de99c3df-9dbf-4555-bed0-6885eb69dd5c）、非表示GUI成功（70780be9-6620-4837-9f30-6ca07290cc53）、実表示・独立配布スモーク418項目成功。標準配布529ファイル照合成功。アーカイブSHA-256は129e5b37f61959963581357b690be413be5b2fe616d1a01c131b9b5c4c5ca63a。会話本文と操作の残る旧描画を照合する。 会話の文脈切替・翻訳・分岐・候補操作・読み上げ・コードコピー・編集削除と候補切替をReactへ移行した。履歴と操作は一つのReactルートからPortalで配置し、再描画時に破棄する。実描画属性とクリック委譲先を照合した。実表示スモークでDOM要素をプロセス境界へ返す失敗を検出し、フォーカス保存時は真偽値を返すよう修正した。Windows通常3,921成功・7スキップ（4aa9d0a1-3e5c-45e5-a9bc-de7f532310e6）、リンク7成功（ae6809cb-da16-4ba9-b2c8-4f11acb37ae8）、非表示GUI成功（9ee6eb50-7255-4dbd-aea3-6d8eb6e80120）、実表示成功（fe5097ed-1983-44a7-8cf4-783357ddc298）。標準Windows x64配布532ファイル照合と独立配布スモーク418項目が成功。アーカイブSHA-256はe954c0ec34b14722bdc0b0357e4d4a2f29bf15b5f2804811c626ee744cc11f03。合成セッション描画の逐次比較も成功した。会話本文と行構造に残る旧描画を照合する。 会話行の構造、本文の配置、添付、時刻、履歴と操作を単一のReact一覧へ移し、旧DOM組み立てを撤去した。Markdownと引用選択は既存Adapterを接続する。送信中の依頼もReactで描画する。再描画時の行を作り直して、無効化済みボタンへのフォーカス復帰失敗を修正した。Windows通常3,923成功・7スキップ（98237f28-d8db-4b63-9d65-0ba497daa526）、リンク7成功（eb9337be-82f3-40a5-8ede-e92278b7531f）、非表示GUI成功（22f64e0e-00f1-4825-8c68-c13c852175af）、実表示成功（e257cee7-c7f5-4128-9b66-04d404911a59）。非表示初回は合成セッション削除のEPERM、再実行成功。配布初回は改名段階付近で失敗し原因未確定、再実行成功。標準Windows x64配布533ファイル照合と独立配布スモーク418項目が成功。アーカイブSHA-256は395b04629115ffafdcc1e3f0b27574065e75ad1657ff2fd1950197d6f8c73146。残る画面の旧描画とAdapterの境界を照合する。 会話行をReactの一覧ツリーへ統合し、本文配置、添付、時刻、履歴、操作の旧DOM組み立てを撤去した。送信中の依頼もReactで描画する。Markdownと引用操作は既存の境界処理を使用する。再描画で行を作り直して、お気に入り操作後のフォーカス復帰を修正した。Windows通常3,923成功・7スキップ（98237f28-d8db-4b63-9d65-0ba497daa526）、リンク7成功（eb9337be-82f3-40a5-8ede-e92278b7531f）、非表示GUI成功（22f64e0e-00f1-4825-8c68-c13c852175af）、実表示成功（e257cee7-c7f5-4128-9b66-04d404911a59）。非表示初回は合成セッション削除のEPERM、配布初回は改名段階付近の失敗で、いずれも再実行成功。配布初回の原因は未確定。標準Windows x64配布533ファイル照合と独立配布スモーク418項目成功。アーカイブSHA-256は395b04629115ffafdcc1e3f0b27574065e75ad1657ff2fd1950197d6f8c73146。残る画面の旧描画とAdapterを照合する。 生成設定の数値欄、範囲スライダー、シード操作をReactへ移し、旧要素生成を撤去した。入力同期と保存時の検証は既存の制御処理に接続し、停止文字列のラベルを静的に配置した。Windows通常3,924成功・7スキップ（1d90f19c-4ab7-422f-a7c2-2c25da5d77d2）、リンク7成功（4e663259-47ad-437c-bc62-46b6cc53484e）、非表示GUI成功（c3a7a106-fed0-4d7b-bd7e-f54653ea116d）、実表示成功（31af3db3-f321-4057-95e2-4f0c7b059ed4）。標準Windows x64配布535ファイル照合と独立配布スモーク418項目が成功。アーカイブSHA-256は37904e22b8e1aac6b8abbaec9a8826e663e59519fcb299f40505ddad566957ca。 2026年12月23日、クイックリクエスト変数欄をReactへ移行し、型・制約・既定値の描画テストを追加。Windows通常・リンク・GUI・実表示・配布検証成功。リンク 7f786063-679c-4166-997e-219e3c57ad68、GUI 5e7a796b-495c-472c-bc74-a5d06b83b675、実表示 8aa8d9f8-6710-453f-a71d-ac84cc053856、配布 3ea27dd2-a6ca-4761-a419-dea568680a68。 2026年12月23日、クイックリクエスト変数欄、モデル比較候補、Web検索結果の選択欄をReactへ移行した。選択欄の識別属性・初期状態・説明の表示を検証し、遅延応答の回帰試験を更新した。Windows通常3,926成功・7スキップ（22f65e3e-cdf2-47bb-973b-25a918d885a8）、リンク7成功（458744c5-1665-4573-b12a-3f6fb2bc2e87）、GUI 1,312成功（52cbda0a-a5e0-44b9-9e94-a9977591a5d4）、非表示（c35f49b2-3d6c-4f28-b79f-3b643c222a9c）、実表示（065d6f60-aee4-4046-a80b-b14246d5d092）、配布スモーク（b6febd8c-e0ab-4d06-a600-fcce830cd757）が成功。標準Windows x64配布537ファイル照合成功。アーカイブSHA-256は35965b07f7e3d2e2d387084c2d49d1fd8310c264f516c437d99e4d5506226156。 2026年12月23日、会話取込候補のラジオ選択とコマンド承認のチェック欄をReactへ移行した。取込先の先頭選択、承認状態、切替中の無効化と遅延応答拒否を検証した。Windows通常3,931成功・7スキップ（80877ad1-4caa-4848-b34d-ab574ea8c0e5）、リンク7成功（24b572cc-733c-4f36-9286-eb0ee8203732）、GUI 1,313成功（9b293d41-abec-456b-a3a4-42900e4abdbc）、非表示（16faaa40-ee10-45f7-a9a0-809d5504e8c0）、実表示（d8af7b41-7680-4535-8fcb-7eea8b709b14）、配布スモーク（5748670c-743d-4b95-bebe-004cf4b5f0f1）が成功。標準Windows x64配布537ファイル照合成功。アーカイブSHA-256はe6ce09f7ff3274f9458ba0787669d79a20a09fbaa2d55afdd2eaf7dc34193b4a。 2026年12月23日、絵文字選択と追加候補をReactへ移行した。初回の非表示検証でプロジェクト更新が固定ダイアログのReact描画を破棄する不具合を検出。破棄対象をプロジェクト専用ダイアログに限定し、固定ダイアログ保持を回帰検証した。Windows通常3,933成功・7スキップ（2ca78e81-0fa4-4d94-9fec-c1f9d70f1200）、リンク7成功（84438b76-b20d-41c3-b00d-895481b6f5d3）、GUI 1,315成功（3fe4f79c-a2b5-429f-bdc3-1cf15befc8f3）、非表示（a6eb7a10-d2fb-4f0b-8cd1-c4e51524b7ef）、実表示（c66da570-5d78-4f47-8f5d-f3156887a2b8）、配布スモーク（b43d80c6-aa46-4bdc-9cf3-867503a69f3a）成功。標準Windows x64配布538ファイル照合成功。アーカイブSHA-256はcad3cdfe670aeabd68759662df402eb6d5b7eb773b73c4d28535ed2eb333ffa7。 2026年12月23日、順番待ちと復帰点一覧をReactへ移行し、旧DOMの直接更新を撤去した。専用描画テスト2件成功。Windows通常3,935成功・7スキップ（a5196608-e297-4735-aef9-46a82a886fd1）、リンク7成功（73e58057-e321-419e-8d50-cc4cde779ada）、GUI 1,317成功（1db102e5-3afd-4b44-ab9e-89def0566ed5）、非表示（fdc3fa81-9ece-4790-815f-a189d92263d5）、実表示（09fe14ed-bdf4-419d-990e-bb85b88ef5cd）、配布スモーク（c5fa91d7-a97a-4039-a6b7-8b527cdf2324）成功。標準Windows x64配布539ファイル照合成功。アーカイブSHA-256は1081f02ca674dd21c591569587cf9f2ae975c46ded0ac8e4ea257fa29e125afc。配布スモークの初回は実行環境取得時に期限超過し、取得済みElectronキャッシュを指定して再実行した。 2026年12月23日、RAG設定の継承選択・数値入力・検索根拠一覧をReactへ移行し、閉じ時の描画破棄を追加した。全設定キーと入力制約、検索根拠の表示を専用テストで確認。Windows通常3,937成功・7スキップ（dfa8ac4b-f38c-46ea-9af5-82ea1a0e35bf）、リンク7成功（a80e6097-83d5-4988-9cee-aaf49ea32477）、GUI 1,319成功（83fd4d60-ae78-4d4d-9c25-ad812edf3ac8）、非表示（ee4b35b7-dbf3-48d7-ab33-97aaefeff291）、実表示（c8e17705-d037-4618-9623-da22d7470329）、配布スモーク（6caf2f0f-5093-41a5-877e-a699090effd1）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256は435369eec3596f2c565b3acbd6eeba4f0e7458de95c974e5b92c4c04d20f47e9。通常suiteの初回は昇格実行時に指紋検査1件失敗し、規定の通常権限で再実行して成功した。 2026年12月23日、確認質問の入力欄と操作をReactへ移行した。単独検証、Windows通常3,946成功・7スキップ、リンク7成功、GUI 1,324成功、実表示418確認、配布スモーク成功。Windows x64配布541ファイル照合成功。アーカイブSHA-256は764d8a282e2982d87f5d7f2a65f18101b184fec3e8c5ed53b81425d87ec20991。 2026年12月23日、MCP・OpenAPIのサーバーと操作の選択肢、MCPリソース変数入力をReactへ移行した。旧描画を参照する回帰試験を更新し、Windows通常3,949成功・7スキップ、リンク7成功、GUI 1,327成功、実表示418確認、配布スモーク成功。Windows x64配布543ファイル照合成功。アーカイブSHA-256は807470db5cf038dc1e806136001234bbe60983a211df5f6c6a6a3f93ff615cb8。 2026年12月23日、言語検索候補をReactへ移行し、検索・選択・矢印・Enter・Escapeと破棄を維持した。Windows通常3,950成功・7スキップ、リンク7成功、GUI 1,328成功、実表示418確認、配布スモーク成功。Windows x64配布543ファイル照合成功。アーカイブSHA-256は5d2fe1b6e6b47cad0f2a37673411c5f65e100e83b7f61f259063c8e6e1bf817a。 2026年12月23日、クイックリクエスト、改訂候補、回答比較、プロファイル、モデル候補、プリセット、個人メモリ、版履歴の選択肢をReactへ移行した。実表示でモデル候補の識別属性欠落を検出し、復元して回帰試験を追加した。Windows通常3,950成功・7スキップ、リンク7成功、GUI 1,328成功、実表示418確認、配布スモーク成功。Windows x64配布543ファイル照合成功。アーカイブSHA-256はfe667e1f7171083ef5d2835aedcb7e33803a0369fc4afc49d86413e199304f58。 2026年12月23日、文章比較の差分列とモデル探索ディレクトリ行をReactへ移行した。取消・適用・削除操作と表示名を検証。Windows通常3,951成功・7スキップ、リンク7成功、GUI 1,329成功、実表示418確認、配布スモーク成功。Windows x64配布545ファイル照合成功。アーカイブSHA-256は330c7c864052bf89cb4960ff12af08e8ba7599bf6edd218d949fdfeae2d1561e。 2026年12月23日、ロールプレイ設定一覧とセッション選択肢をReactへ移行した。追加・編集・削除の表示と選択通知を検証。Windows通常3,953成功・7スキップ、リンク7成功、GUI 1,331成功、実表示418確認、配布スモーク成功。Windows x64配布546ファイル照合成功。アーカイブSHA-256はf5ba138c862feb6903553b1e93ad3a4e7a67bf3747391cb3aa999f166d6d5fd3。 2026年12月23日、背景画像と探索ディレクトリの一覧をReactへ移行した。選択・解除・遅延サムネイル・古い監視通知の拒否を検証。Windows通常3,954成功・7スキップ、リンク7成功、GUI 1,332成功、実表示418確認、配布スモーク成功。Windows x64配布547ファイル照合成功。アーカイブSHA-256は01f6b6a7843eca65f204650fa58b0c9c1714296b28bb5c12ba11a7e91033ee16。 2026年12月23日、ロールプレイの編集欄をReactへ移行した。入力制限と保存操作を検証。Windows通常3,955成功・7スキップ、リンク7成功、GUI 1,333成功、実表示418確認。Windows x64配布547ファイル照合成功。アーカイブSHA-256は8dcc9835002a19f377c28f626275e7ad88a9abd700db9500997410f0d49bdc8f。配布スモーク初回で名称変更が8秒以内に完了せず、同一成果物の再実行は成功。初回の原因は未確定で、再発時は変更ダイアログの失敗分類を確認する。 2026年12月23日、ロールプレイのダイアログ見出しと確認操作をReactへ移行した。実表示で切り抜きボタンの無効状態がReact側に残る問題を特定し、画像読込時に再描画するよう修正。失敗段階の診断を追加した。Windows通常3,956成功・7スキップ、リンク7成功、GUI 1,334成功、実表示418確認、配布スモーク成功。Windows x64配布547ファイル照合成功。アーカイブSHA-256はb14ae248c540d804d0a3e82835e7b5e38d0e0d66e9a80e93865e8e84f20e4e1b。 2026年12月23日、RAG設定の保存・検索・索引操作をReactへ移行した。Windows通常3,957成功・7スキップ、リンク7成功、GUI 1,335成功、実表示418確認、配布スモーク成功。Windows x64配布547ファイル照合成功。アーカイブSHA-256は1401466d04a8ca63651ad1cb6103e8afa779773b6fc063e22a2d0577123249c2。 2026年12月23日、会話本文とロール結果の引用操作をReactへ移行し、未使用の共通プロンプトボタン生成を撤去した。Markdownと選択範囲の接続は維持。Windows通常3,958成功・7スキップ、リンク7成功、GUI 1,336成功、実表示418確認、配布スモーク成功。Windows x64配布548ファイル照合成功。アーカイブSHA-256は662d99be86f5d6f09fd9b27f58ba78d2895a8f2e61609e4b54a98ad5e0ad6de9。 2026年12月23日、画面・操作の移行先と回帰試験を[照合表](DESIGN_PRINCIPLES.md#ui-design-guidelines--react移行の画面と操作の照合)に整理した。汎用DOM操作要素生成と旧一覧populate APIを撤去し、必要なネイティブダイアログ、Markdown、描画先のAdapterを維持した。Windows通常3,960成功・7スキップ、リンク7成功、非表示GUI 1,338成功、実表示418確認、配布スモーク成功。Windows x64配布548ファイル照合成功。アーカイブSHA-256はfad5a107a22f2707f3574e5cedce34a3ad2f21d4238703a52fefb5f9b003dad6。途中の実表示ホバー・英語操作監査と配布の名称変更・既定設定は失敗後、最終状態で成功した。初回失敗の原因は未確定で、セッションボタンの再取得と失敗診断を改善した。 |
| DEV-132 文脈再利用の評価 | 完了 | 独立Codex比較は廃棄。通常作業の指示・証拠・未達条件の保持と取得量から判断する。 全文取得と識別子指定の出力量・時間をDEV-120で比較した。指示と未達条件は引継ぎ記録で照合する。会話継続方式の同一課題完遂率と公式利用量の比較は未確認。キャッシュ命中は推定しない。 長い条件の切り詰めを避ける --full-lines を追加した。識別子または明示行範囲に限り各行4,096文字まで取得し、超過を通知する。DEV-120とDEV-132の実資料で切り詰め0件を確認した。 正本の全一致行と選択結果を照合する比較器を追加した。3組を各3回実行し、全一致行を保持した。全文349,335／210,865／145,497バイトに対し選択2,273／13,698／2,368バイトだった。選択処理は各組3〜5 ms、全文1〜3 msで、取得時間の短縮は確認できない。同一資料は呼出し内で一度だけ読み、呼出しを越えて再利用しない。 最新のWindows実行では指定ソースの証拠付き検証が全件へ復帰し、3,539成功・5スキップ。記録b6e7d114-a451-4d31-a626-36969fe3b333から環境・証拠・指定テスト・ソースの一致を確認した。会話方式の実利用量比較は引き続き未確認。 長い行の末尾などを必要範囲だけ取得できるよう、明示した単一行の文字範囲取得を追加した。範囲上限・継続位置・不正パスを検証した。会話方式の実利用量比較は未確認。 実資料の197行では全行1,514バイトに対し指定部分500バイトで、対応する部分の一致を確認した。利用量削減の実測値は未取得。 Windows通常3,710成功・5スキップ。 切り詰めた行にUTF-8のSHA-256と文字継続位置を付けた。続きは --expected-sha256 で照合し、変更・欠落時は拒否する。DEV-135 の実資料で320〜640文字の取得と指紋一致を確認。変更・欠落の合成テストを含む12件、Windows通常3766成功・5スキップ、リンク5成功。会話方式の実利用量比較は未確認。 2026年12月23日、同一スレッドのGoal累積値を取得前後に観測した。Core評価引数資料の全文取得とパス検証関数の選択取得を全文→選択、選択→全文、全文→選択の順で実施。対応区間の差は全文4,445／863／930、選択2,233／804／919トークン。最初の区間は初期調査を含み、全区間に推論・ツール操作が含まれる。同一課題の完遂率を比較する独立試行ではないため、個別作業の削減は未認定。 |
| DEV-140 プロセスと通信 | 完了 | 起動・終了・応答を状態通知で待つ。合成Web検索を明示的な応答解放へ移行し、プロジェクトロック競合を取得競合通知へ変更した。KoboldCpp合成起動はlisten完了通知と実際のloopback応答を照合し、終了待機の期限を解除する。Windows専用スモークで正常起動、起動失敗、応答期限、子孫終了とリスナー閉鎖を確認した。コマンド専用スモークも3,762件、子ツリー終了を検証して成功。通常3,757成功・5スキップ、リンク5成功。記録は `run-02cf98e0-4bf2-4fff-bfca-b9fdaaffe1ea.json` と `run-cd2180d6-690a-4107-9c37-0fd486d9cbbd.json`。同条件での短縮率は未測定。 |
| DEV-141 単体テストの時間 | 完了 | 排他競合を明示通知で同期し、比較ダイアログは仮想時計、完了取消は失敗期限付きの状態待機へ移行した。圧縮処理の競合検査も実時間待機を除去した。 仮想時計と明示的な完了通知を利用する セッションロック専用スモークの検証リースを許容最小の2,000msに変更した。実際の失効待機と異常終了後の回復を維持する。Windowsの契約テスト1件と専用スモークが成功し、失効待機2,466ms、全体3,358ms、子プロセス終了・清掃を確認した。短縮効果の反復比較は未実施。 プロンプト設定の保存・復元テストを仮想時計へ移した。保存停止時は期限で失敗し、保存中の再操作がないことを検証した。製品の待機条件は変更していない。 2026年12月23日、Core評価CLIの不正ファイル名4回の起動を純粋な引数・パス検査と代表CLI拒否1回に分けた。全境界と両区切り文字を検査し、正常CLIと終了コードの検査を維持した。対象CLIテストの逐次3回は変更前1,476／1,442／1,442 ms、変更後1,268／1,250／1,282 ms。外部負荷は未統制のため時間効果は参考値とする。Windows通常3,939成功・7スキップ（bf99b32b-b96c-4892-8de0-73733ca304dc）、リンク7成功（39eba2e6-8bdb-462b-94ea-e4da14d15a98）。 2026年12月23日、プロセス期限の単体検査を仮想時計に移し、999msでは停止せず1,000msで停止する境界を確認した。旧検査は直前のWindows全件記録で約1,011ms、新検査は逐次3回で1.03／1.02／0.99ms。外部負荷は未統制。Windows通常3,939成功・7スキップ（7acd4513-c29d-483b-96f8-89a24ddf1b99）、リンク7成功（9ebbc20d-4a8e-41a2-a59b-ba7edd103185）。 2026年12月24日、画面遷移の単体検査で0msタイマーによる描画フレーム代用をマイクロタスクへ変更した。失敗後の画面・フォーカス復元とフレーム解除を対象検査で確認。React比較テストの15ms DOMポーリングをMutationObserver通知と失敗期限へ変更し、固定ローダーと参照指紋を更新した。通常suite 4,146成功・7スキップ（767ae315-3d5c-4c6d-a621-33a90efbcaf4）。React実画面での短縮量は未測定。 2026年12月24日、Toastの仮想時計で期限直前、更新による期限再開始、期限到達時の消去、破棄後のタイマー解除を検証した。Windows通常4,160成功・7スキップ（26bfa076-3415-4446-8127-46b8cb97f9f3）、リンク7成功（cd75d6dd-cc24-42cc-b72d-59e1e89e8c77）。 2026年12月24日、検索入力と位置保存の期限直前・再入力・終了時解除、準備確認の250ms間隔・残期限100ms・取消後再照会なしを仮想時間で検査した。破棄後のフォーカス再試行6件を検出し、タイマーを解除するよう修正。対象58件、Windows通常4,165成功・7スキップ（6518adef-8cce-440e-a26c-5fb2dc2829da）、リンク7成功（cc12d66a-e711-4b6f-8d28-7caffced5ed8）、GUI1,401成功・非表示（c0ecd799-eb1f-4365-b2ec-33d2c6119756）・実表示422項目・Windows x64配布ビルドと配布版422項目成功。 完了確認として、単体テストの直接実時間遅延候補は0件。検索の再入力、位置保存、Toast、フォーカス、準備確認期限の境界と取消・解除を対象58件で確認した。実ロック失効はDEV-142の専用検査に保持する。Windows通常4,165成功・7スキップ、リンク7成功、GUI・表示・配布版検証成功。 |
| DEV-177 文字列検査の見直し | 完了 | 製品開発を優先し、再開時は「効率化作業の終了条件」に従い、単一行・複数行の検査から既判定分を除き、検出対象別に残数を集計する。GUI Sandbox入口とアクセシビリティの構造・実動作検査を照合し、検索・画面見出し・Core設定の重複を除いた。複数行候補を行範囲で抽出し、単一行10群を照合した。異なる入力・ファイル・操作状態の検査を保持し、同一CSS検査と設定検索の重複接続検査を各1件削除した。表現が異なる複数行検査の照合は残る。Windows通常3,495成功・5スキップ、リンク5成功。 複数行226候補に完全一致群はなく、異なる表記を含む照合で生成項目のフォーム所属と確認ダイアログ共有幅の重複を各1件除いた。 main・renderer・styles・flow等も棚卸し対象へ追加した。現時点で単一行1,341候補、複数行670候補、同一ファイル内の表記一致17群。重複する配置・CSS・検索・会話編集の4検査を整理した。残る群は入力や実行経路を照合する必要があり、候補を重複確定とは扱わない。Windows通常3,517成功・5スキップ、リンク5成功、GUI 1,163成功。直前のGUI実装の表示・配布スモークと482ファイル照合は成功。 現行17群の所属テストを照合した。入力状態、拒否理由、異なる操作経路を確認する同文検査は保持した。単一行1,343候補、複数行671候補。表記の異なる同義検査の確認は継続する。 翻訳検査が別テスト内で未待機登録される構造を修正し、独立した検査にした。単独3反復とWindows通常全件が成功。 表記一致17群を入力状態・操作経路・検出対象で再照合。配置の横溢れと行数、設定検索と全detailsの到達性、画面とElectron同梱ランナーの報告は別の失敗を検出するため保持した。GUIの同文候補だけで削除しない。 分岐の親参照・候補・元セッション復帰と、比較の別セッション・描画待ち拒否を合成DOMで確認。対応する関数文字列の照合を削除し、表示・非表示の共有接続と結果ゲートの構造検査は保持した。Windows通常3,552成功・5スキップ、GUI 1,170成功。 セッション作成待機を選択状態と保存済みIDの照合へ変更し、成功文言への依存を除いた。初回表示検証で変数再代入の失敗を検出して修正した。Windows通常3,553成功・5スキップ、リンク5成功、GUI 1,171成功。表示・配布スモーク成功、win32 x64の483ファイル照合成功。 現行の複数行表記一致2群を照合した。配置は横溢れと折返し行数の別入力、設定は検索遷移先と全詳細の別経路を検査しているため保持した。表記の異なる同義検査の照合は継続する。 会話可視性の4操作で同じ報告ソースを4回取得していたため、1回の取得にまとめた。4操作の転記と必須判定の検査は保持し、対象テストが成功した。 Windows通常3,710成功・5スキップ。 機能別設定準備の文字列照合を、実行コードと合成DOM通知による画面・設定反映・復元の検査へ移した。固定待機の追加も検出する。Windows通常3,717成功・5スキップ。 指定テストの候補を行順に取得する機能を追加した。GUI証拠契約の実ファイルでは227候補、同一ファイル表記一致2群を確認した。省略と継続位置を検証した。Windows通常3,718成功・5スキップ。 設定スモークの文字列検査4件を合成DOMと保存状態の実行検査へ移行した。初期化取消の状態破壊、API方式・識別子・JSON・予約引数の拒否、全項目の復元と読取回数を確認した。対象121件、Windows通常3761成功・5スキップ、リンク5成功、GUI全件1241成功・非表示成功（60c8c5ec-184e-4369-a63a-3e314f53837c）。OpenAPI設定のsummary操作を二重に検査していたうち、厳密な検査から必ず成立する広い正規表現を除いた。Web検索と接続管理の別経路は保持した。GUI証拠契約の54箇所の読取りは既存の実行内共有を確認し、追加変更を採用しなかった。Windows通常3,856成功・7スキップ。ほかの表記一致候補の照合は継続する。 GUI操作経路検査で同一ソースのブロック先頭走査を索引化した。実ソース171照会で逐次走査との一致を確認し、文字列・コメント・未閉鎖境界の合成検査を追加した。対象検査のWindows逐次3回は旧1,166・1,159・1,164 ms、索引940・947・936 ms。外部負荷未統制。別の交互比較で終了時RSSは旧63.8〜64.2 MiB、索引57.6〜58.0 MiB。測定用の動的読込みを含む。Windows通常3,872成功・7スキップ、リンク7成功。 2026年12月24日、入力・状態・検出対象を照合した9ファイル21箇所を現行SHA-256と行位置付きで記録し、変更時は再確認に戻す。GUI影響分類とNode／Electron同梱Nodeの失敗報告は異なる条件のため保持した。複数行の横溢れ・折返しと設定検索先・全details操作の実測も異なる失敗条件のため保持した。監査は候補1,652、同一ファイル重複群20、古い記録0件。残りは単一行1,635、複数行648。対象別の字句分類は意味の確定判定ではなく、未照合分が残る。監査用契約テスト9件成功。 2026年12月24日、同一ファイル20群、異なるファイル間8群、複数行2群の表記一致候補を入力・対象・経路で照合し、各判定の指紋を更新した。台帳対象が同一ファイル内に一致群を持たない場合も指紋を照合するよう修正した。全群の未判定0、古い指紋0。単一行1,588・複数行651箇所の個別判定は残る。Windows通常4,158成功・7スキップ（a7476ee8-50c1-47ca-8100-11ae3f551055）、リンク7成功（3928c2f0-3e91-4429-b886-050b1e477c7a）。 2026年12月24日の最終照合で単一行1,676・複数行658の計2,334箇所を分類。未判定・古い指紋は各0件。台帳は tests-node/test-infrastructure/assertion-review-decisions.json。通常4,186成功・7スキップ、リンク7成功。 |
| DEV-199 静的監査の重複削減 | 完了 | 旧テスト台帳の宣言索引と分類監査のソース読取を監査時点ごとに共有した。実ソースの局所・共有3変更で逆依存選択を交互順3回比較し、選択一致、解析4,770回から1,178回、中央値427 msから359 ms。対象65テスト成功。全件の交互順3組で3,769成功・5スキップが一致し、壁時計中央値15,429 msから13,017 ms。旧台帳4,252 msから745 ms、分類2,702 msから1,578 ms。実験条件と負荷の限界は検証記録に記す。 |
| DEV-201 重複検証とGUI責務の整理 | 完了 | 製品開発を優先し、再開時は「効率化作業の終了条件」に従い、DEV-200の経路別に担当検査の未対応数と変異検出の差を確認する。確認質問の必須回答と共有ダイアログ層の合成変異を追加した。Windows通常全件と差分選択で両変異を検出した。広いGUI経路と共有部品の責務照合は継続する。 2026年12月23日、全件ホバー結果から同一要素・同一状態の再利用候補と検出差を集計した。設定275操作中29件が候補で差0件、他画面の候補0件。ソース・配布で一致。変異を含む検出能力は未確認のため省略は無効のまま。記録には件数だけを保存する。Windows通常3,945成功・7スキップ（d5ea22a6-f24f-428e-bfcd-c3002e351fd0）、リンク7成功（4ac8f26a-9ea0-48fa-8eb7-ff54744a4813）、GUI 1,324成功（7da73d80-e017-4ebd-b011-3a2d5ab866fd）、非表示（ea3f02e0-7159-4ce6-8111-810a925a73a7）、実表示（a4394bd6-d538-4d9d-864c-684847a24d8a）、配布スモーク（d39d4c6f-9465-48cd-a5ed-d40f818a882f）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256は87de665f5f8f50361f04dd3ee25fd61b88941bca880c6b67feeab333bd834e52。 2026年12月23日、同一要素・同一構造のままCSSのホバー幅だけを変更する実GUI合成変異を追加した。全件検査では変化を検出し、再利用候補では不一致1件として検出漏れを識別した。このため現方式の省略は採用しない。Windows通常3,945成功・7スキップ（c7ba0176-93b3-4611-817d-9535a6a619be）、リンク7成功（836ff32e-ce63-4262-b855-483c91c55bdb）、GUI 1,324成功（f0f316de-dbe4-45bd-a3d3-0aa66f8a06b6）、非表示（58d26aec-c3be-411a-8fba-c7399aba2405）、実表示（3eeae701-3ee6-4485-a4e1-b9df138d446e）、配布スモーク（5c338d21-f4ed-493f-8e51-0aebce1d7695）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256は9d04b6dfdfeea4212c4ba8c2baf892618d7708d9e9ead50610e29d601bfaff57。 2026年12月24日、安全境界のownership変異を全件・差分で各3回逐次実行し、正常基準終了0、全6比較で検出と選択範囲一致を確認。計測中のシステム負荷は0.839〜0.889の高値を含むため時間差は保留し、外部負荷へ帰属しない。runtime/test-mutation-ownership-stages.log。ほかの重要経路との比較は継続する。 追加でreferenced・symlink・stale-approvalを全件と差分で各3回実行し、計9比較で検出結果と選択範囲が一致した。各3反復とも高負荷判定のため時間差は保留。ログはruntime/test-mutation-referenced-stages.log、runtime/test-mutation-symlink-stages.log、runtime/test-mutation-stale-approval-stages.log。 登録済みの重要なDomain変異7件を全件・差分各3回ずつ計21比較し、すべてで変異検出と選択範囲の一致を確認した。各反復に高負荷判定があり、時間差は保留。ログはruntime/test-mutation-ownership-stages.log、test-mutation-referenced-stages.log、test-mutation-symlink-stages.log、test-mutation-stale-approval-stages.log、test-mutation-task-approval-stages.log、test-mutation-argument-allowlist-stages.log、test-mutation-success-evidence-stages.log。GUI代表変異と共通部品の照合は継続する。 GUI共有ダイアログ層の変異も全件・差分各3回で検出し、選択範囲の検証が一致した。基準テストは成功。各実行で高負荷を確認し時間差は保留。runtime/test-mutation-clarification-layer-stages.log。 GUI確認応答を要求する変異も正常基準で成功し、全件・差分各3回の6段階で検出・選択結果が一致した。負荷判定により時間差は保留。runtime/test-mutation-clarification-required-stages.log。2026年12月24日、UI操作契約のmissing-gate変異を全件・差分各3回で評価し、正常基準は成功、全6実行で同じ変異を検出し選択範囲が一致した。監査指紋更新後、選択は529件から35件へ局所化した。CPU負荷ノイズ判定が高く時間差は保留。ログはruntime/test-mutation-ui-contract-missing-gate-final-stages.log。最終Windows通常4,134成功・7スキップ（04c64f3a-6158-46b8-a25a-d2c5a1c87cfe）、リンク7成功（d8c15c63-d52d-4907-b526-26db4823cdea）。UI操作契約のduplicate変異も全件・差分各3回で全6回検出し、選択範囲と失敗集合が一致した。高負荷判定なし、外部負荷の帰属不可のため時間差は採用しない。ログはruntime/test-mutation-ui-contract-duplicate-final-stages.log。サムネイルのstale-cache・serial・observer変異を全件と選択で各3回、全9比較した。全件・選択は同じ変異を検出し、失敗集合も一致。局所選択は103テストファイル、766ケースで、全件復帰は不要だった。全件側は高負荷判定を含むため速度差は保留。ログはruntime/test-mutation-thumbnail-stale-cache-reaudited-stages.log、runtime/test-mutation-thumbnail-serial-stages.log、runtime/test-mutation-thumbnail-observer-stages.log。選択分類変更後の最終Windows通常4,134成功・7スキップ（5979e806-fe18-4107-b67d-c14d9e6eb106）、リンク7成功（73356b60-ca30-4f0f-8b6a-072c52132e2c）。 2026年12月24日、英語GUIスモークのチェックポイント対象探索を、本文確認済みの合成インポートSession 1件に固定した。Session一覧と候補ごとの会話取得を除き、対象会話の存在・本文だけを1回確認してから既存の復帰点操作へ進む。失敗診断には利用者本文を含めず表示設定の測定値だけを加えた。監査契約164件成功、Windows通常4,137成功・7スキップ（1f4b3967-dc94-42af-9ff5-1e51ec571591）、GUI1,394成功・非表示Electron成功（c3781467-aad4-4c78-b5a2-18e6ab9eb286）。標準Windows x64配布をElectron45.6.1で更新し、app.asar内main.jsとソースのバイト一致を確認（SHA-256 e8f03d7121d6c0cfbfa647e1b1ed7a71fa9aba7447ec33fcdae74e2927b5e953）。配布スモークは実行したが未成功。過去2回はdisplaySettingsSavedで失敗し、診断追加後の再実行では同項目を通過した後、プロジェクト名変更がEPERMで失敗（最大子パス長285、当該計測のsystem busy fraction 0.197）。外部負荷との因果関係は未確認。 |
| DEV-202 副作用と合成データの隔離 | 完了 | 所有マーカー変更・リンク拒否の既存検査に加え、独立した二つの合成領域の一方を清掃しても他方の内容を保持する検査を追加。Windows対象9件中8成功・リンク専用1スキップ。領域作成時に既存のruntimeリンクを経由してリンク先へ空ディレクトリを作る問題を再現し、各階層を作成前後に検査するよう修正した。リンク専用は修正前1失敗、修正後7成功。Windows通常3,836成功・7スキップ、GUI 1,263成功と非表示検証成功。検証コマンドの起動境界・許可条件・清掃先を `docs/TEST_BOUNDARY_COVERAGE.md` に分類し、全コマンドの対応漏れを検出する検査を追加した。未登録テストによる起動失敗を修正後、Windows通常3,837成功・7スキップ、資料関連33成功。統合検証の非ゼロ終了・シグナル終了・起動失敗で所有領域が消えること、清掃失敗を成功にせず起動失敗の原因を保持することを検査した。不許可スクリプトは領域作成前に拒否する。実入口の不正引数でも拒否終了1を確認。Windows通常3,839成功・7スキップ、リンク7成功。各実行器の実際の中断経路と外部接続の独立証拠は未確認。 スモーク子プロセスの終了未確認時は所有領域を保持して報告する。出力監視開始失敗でも終了を確認し、清掃失敗を成功にしない。合成回帰とWindows通常3,867成功・7スキップ、リンク7成功、Node CLIスモーク成功。全実行器の実中断経路の照合は継続する。 GUI入れ子実行で終了コード125・期限切れ・シグナル終了時は清掃を保留し、所有領域を報告する。監査指紋とケース一覧を更新。Windows通常3,870成功・7スキップ、リンク7成功、GUI 1,266成功・非表示成功。終了未確認は合成テストで確認し、実際の停止不能経路は未確認。 2026年12月23日、隔離統合入口でシグナル終了・終了未確認コード125・不明な起動結果でも領域を削除する問題を修正した。未確認時は領域を保持して報告し、125を伝播する。起動前の確定失敗と通常失敗の清掃は維持。合成回帰とWindows通常3,946成功・7スキップ（a2dc3731-a821-4ad7-96ba-ceb34097e683）、リンク7成功（cdd5e2b4-0c92-4c85-ae5c-00fe3229d78c）、Windows非表示コンソール統合検証が成功。実プロセスが停止不能になる経路は未確認。 2026年12月24日、所有マーカー・再解析ポイント・中断時保持の共通検査と全公開コマンドの副作用台帳照合が成功。127.0.0.1限定のNode CLI合成ワークフローで52通信、認証ヘッダー0、リスナー閉鎖・所有領域清掃を確認。通常4,156成功・7スキップ（403e6a43-bd25-41eb-99fc-cfa081b693e7）、リンク7成功（a09aa1d7-c3af-4ab5-a86d-dfd568ad9d41）。実モデルと外部サービスの検証は別計画の再開条件に従う。 |
| DEV-203 不安定テストと実行器の整理 | 完了 | 5実行器の選択・計画・起動・集計・証跡整理を対応付け、初回失敗と異常終了の伝播を検証した。2026年12月24日にGit HEADの実行器と現行依存を固定した比較で、通常・Electron Node・GUI全件とスモーク・隔離実行は両版成功。時間と指紋は docs/TEST_BOUNDARY_COVERAGE.md を参照。単回比較のため速度差の因果は未確定。 バッチ別TAP集計の欠測・重複・不整合・整数超過を拒否し、切り詰め・期限超過・異常終了を成功にしないよう共有実行器を修正した。実行補助の指紋を追加した。Windows通常3,841成功・7スキップ、リンク7成功、GUI 1,263成功・非表示成功。分割前後の時間比較と全実行器の照合は残る。 スモーク子プロセスの終了未確認時は所有領域を保持して報告する。出力監視開始失敗でも終了を確認し、清掃失敗を成功にしない。合成回帰とWindows通常3,867成功・7スキップ、リンク7成功、Node CLIスモーク成功。全実行器の実中断経路の照合は継続する。 GUI入れ子実行で終了コード125・期限切れ・シグナル終了時は清掃を保留し、所有領域を報告する。監査指紋とケース一覧を更新。Windows通常3,870成功・7スキップ、リンク7成功、GUI 1,266成功・非表示成功。終了未確認は合成テストで確認し、実際の停止不能経路は未確認。 2026年12月24日、差分実行で追跡済みWeb生成資産の対応漏れとWindows属性比較の誤拒否を検出した。生成資産の検証先を登録し、構文・HTML接続を検査。Windowsのパス属性で欠けるデバイス番号のみ許容し、整数精度を保持して識別子・サイズ・更新時刻を照合する。Windows通常4,125成功・7スキップ、リンク7成功。初回失敗と修正後の結果をruntime/test-all-selection-audit*.logに保持する。 2026年12月24日、統合検証で起動結果が不明または起動呼出しが例外となった場合に、領域保持と終了未確認コード125を伝播するよう修正した。確定した起動前失敗の清掃、原因報告、清掃失敗の扱いを合成検査した。Windows通常4,127成功・7スキップ、リンク7成功。実プロセスの停止不能は未確認。ログはruntime/test-all-integration-exit.logとruntime/test-links-integration-exit.log。 2026年12月24日、GUI実行と証跡整理の起動結果が不明な場合に終了未確認125を返し、所有領域を保持するよう修正した。確定した起動前失敗は従来の清掃と複合失敗報告を維持する。監査済みケースの指紋不一致を全件検証で検出し更新した。Windows通常4,129成功・7スキップ、リンク7成功、GUI Node 1,391成功、昇格した非表示Electron成功。通常のtest:uiは非表示起動2147483651で失敗。ログはruntime/test-all-gui-launch-safety-fixed.log、runtime/test-ui-gui-launch-safety.log、runtime/hidden-ui-gui-launch-safety.log。全実行器の責務照合と時間比較は継続する。 共通子プロセス実行器でもシグナル終了・起動後エラーを終了未確認として伝播する。起動前失敗との区別を合成検査した。Windows通常4,131成功・7スキップ、リンク7成功、非表示Electron・実表示スモーク成功。ログはruntime/test-all-child-signal.log、runtime/test-links-child-signal.log、runtime/hidden-ui-child-signal.log、runtime/visible-ui-child-signal.log。 証跡整理の終了未確認を125で伝播し、テスト実行の終了未確認時は追加の読取・保存を行わず終了する。責務対応はdocs/TEST_BOUNDARY_COVERAGE.mdに整理。Windows通常4,132成功・7スキップ、リンク7成功、非表示Electronと証跡整理成功。ログはruntime/test-all-prune-propagation-fixed.log、runtime/test-links-prune-propagation.log、runtime/hidden-ui-prune-propagation.log。追加読取省略後もWindows通常4,132成功・7スキップ、リンク7成功、GUI Node 1,391成功。通常のtest:uiは非表示起動2147483651で失敗し、昇格した非表示Electronと整理は成功した。ログはruntime/test-all-unconfirmed-early.log、runtime/test-links-unconfirmed-early.log、runtime/test-ui-unconfirmed-early.log、runtime/hidden-ui-unconfirmed-early.log。 合成の終了未確認を実行入口で注入し、終了コード125、清掃なし、証跡未保存を直接確認する回帰検査を追加。Windows通常4,133成功・7スキップ。ログはruntime/test-all-runner-direct.log、個別はruntime/unconfirmed-runner-direct.log。実プロセス停止不能と同条件の全実行器時間比較は未確認。 所有する実プロセスで停止処理の失敗を注入し、生存中の終了未確認伝播とその後の確実な終了を確認した。Windows通常4,134成功・7スキップ、runtime/test-all-process-stop-confirmation.log。実行器の同条件時間比較は未確認。 2026年12月24日、GUIの合成プロジェクト名称変更でWindowsのEPERMを間欠的に観測した。元の名称と保存状態が維持されていることを確認し、非表示検査を他の索引・取込・復元操作より前に移した。可視・配布スモークの最終実行は成功。共有違反の保持プロセスは特定できず、再発時は所有領域で診断する。 2026年12月24日、時間分布の保存失敗を通常テストと可視スモークの終了失敗へ伝播するよう修正。監査済みローダーの指紋を再照合した。通常4,156成功・7スキップ（403e6a43-bd25-41eb-99fc-cfa081b693e7）、リンク7成功（a09aa1d7-c3af-4ab5-a86d-dfd568ad9d41）、可視スモーク422項目成功。全実行器の同条件の変更前後比較は未確認。 2026年12月24日、台帳392項目の993参照をWindowsで実行照合した。通常980参照、リンク専用13参照が成功。通常で専用リンク以外をスキップした場合は監査を失敗にする回帰検査を追加した。通常4,157成功・7スキップ（461e5ee3-b3fb-4a7d-a5c5-b0557732d3b6）、監査通常（569e282e-a992-4383-a0a2-763e28020384）、リンク専用（00c83f20-dc8b-4a6a-bf5a-7d641189e750）。通常全件15,405ms、直前の15,437msは検査数と負荷が異なり、速度差は認定しない。全実行器の同条件比較は未確認。 |
| DEV-204 重要境界の検出能力評価 | 完了 | Windowsで所有確認・承認・成果証拠の合成変異7件を全件・差分の双方で検出した。局所選択は3,465件から78件または35件へ縮小し、共有変更3件は全件へ復帰した。所有確認の変異は交互順の3反復でも双方が同じ失敗を検出した。実CSSの合成変異5件を対応する代表規則と全規則の双方で検出。可視Electronスモーク418検査成功時に描画ホバーの共有変異、個別変異、例外指定による再検出、祖先外の兄弟変化の見逃しを確認した。個別・兄弟変化を代表化・祖先限定だけでは検出できないため、実画面は全対象・全矩形の検査を維持する。非表示GUIも成功。 |
| DEV-208 次段階の判断 | 完了 | 静的・動的遷移の許可先と定義を実行前に検査し、待機・拒否を確認した。2026年12月23日、Gemma-4 E4B Q4_K_M、seed 123、温度0で実Routerと決定的判断を同じ合成5例で比較した。明示2例は両方式正解、曖昧2例はRouterのみ正解、不正1例は決定的判断のみ正解。追加モデル呼出し5回、Router合計8,378 ms、決定的判断はミリ秒丸めで0 ms。入出力トークンは応答に含まれず欠測。証拠は runtime/koboldcpp/measurements の be9499b2-76ee-4476-bf27-1548ab831cfc。単一モデル・単回の結果のため自動Router導入は見送り、決定的判断と許可先検査を既定に維持する。曖昧時の利用は追加評価の候補とする。 |
| DEV-210 段階ごとの引継ぎ | 完了 | 制約・構造化結果・由来を保持し、空または予算超過の圧縮結果を拒否する。指紋が一致する要約だけを再利用し、変更時は再圧縮する。画像保持、予算超過時の変更確定前停止、再開時の境界を合成テストで確認した。2026年12月23日、Gemma-4 E4B Q4_K_M、seed 123、温度0の圧縮強制1例で出典2段階と由来付きの後続入力を観測した。証拠は runtime/koboldcpp/measurements の 9b9d8d4f-748b-4eaa-bd7f-25c9591c1e54。単回の構造確認であり、要約内容全般の品質や速度改善は未確定。 |
| DEV-223 依頼全体の予算 | 完了 | 呼出し数・生成量・経過時間の任意制限を追加。再試行・圧縮・再計画で共有し、超過時は変更確定前に停止する。欠測は予約上限で計上し、再開時は保存済み上限と使用量を照合する。中断中・上限変更・時計逆行の拒否と副作用防止を合成検証した。2026年12月23日、Gemma-4 E4B Q4_K_M の圧縮付き実測で実要求6回と保存計数6回が一致した。生成量は全6回で応答に欠測し、上限計上6,144、経過19,399 msを記録した。証拠は runtime/koboldcpp/measurements の 9b9d8d4f-748b-4eaa-bd7f-25c9591c1e54。実トークン使用量と実プロセス中断復旧は未確認。 |
| DEV-225 根拠の由来 | 完了 | 実行履歴から依頼・外部資料・推測・不明を分類し、圧縮・再計画・報告へ渡す。偽装、欠測、一覧上限と外部資料の指示を許可にしない境界を合成検証した。実モデル評価でReporter入力から要約が除外される問題を発見し、入力契約を修正した。2026年12月23日、Gemma-4 E4B Q4_K_M、seed 123、温度0の合成資料1件で、出典IDの一致、圧縮後の引継ぎ、最終回答の資料パスとSHA-256を確認した。証拠は runtime/koboldcpp/measurements の 8d4109b0-2d8c-45ff-8e74-77182d77fa9a。実モデルの一般的な根拠保持率は未測定。 |
| DEV-228 段階別時間 | 完了 | 検索、入力準備、モデル要求、ロール実行、検証、保存、変更確定と全体の包含時間を記録し、失敗・取消・欠測を区別する。実モデル評価の証拠に段階別集計を追加し、参照取得にも単調時計を接続した。Gemma-4 E4B Q4_K_M、seed 123、温度0の通常1例でモデル要求8,881 ms、全体9,327 ms、参考資料24 msを確認。変更・検証例でも検証18 ms、変更確定17 msを記録した。入力本文を集計に含めない。証拠は runtime/koboldcpp/measurements の 9e0bc8d6-456f-4a24-aa79-9d0f2bddb11f と 5e9f4d08-401e-466b-a3a9-cc64e7076a71。段階時間は包含関係を持ち、単回測定から性能一般化はできない。 |
| DEV-227 失敗と復旧の診断 | 完了 | 診断に再試行開始、検証拒否、復旧・未解決ロール、失敗分類を追加。ロールと全体の失敗を二重計上せず、未知コードは未知に集約する。合成ログとロール再試行の限定検証が成功。 |
| DEV-226 確認質問 | 完了 | Coreの確認質問を構造化して保存し、GUI・CLIから回答・取消できる。回答は操作許可を付与しない。合成モデル応答で確認質問の保存・回答後のCore再実行を検証した。古い回答拒否、実Electronの回答・取消、8件上限と9件拒否を確認した。2026年12月23日、既存のGemma-4 E4B Q4_K_M、seed 123、温度0で不足言語の質問を実測。確認待ちに入り作業ロールは未実行。生の役割提案は余分な1件、正規化後と実行は期待どおり。通常ケースでは質問せず完走。各1例で一般的な判断精度は未確定。実測証拠は runtime/koboldcpp/measurements の e7a96e15-8ab6-4bda-913b-e4a5652554b4 および 9e0bc8d6-456f-4a24-aa79-9d0f2bddb11f。Windows通常4,079成功・7スキップ、リンク7成功、GUI・可視・配布成功。配布574ファイル照合成功、アーカイブSHA-256は 591bb6175241eb7b8cbac12c56ae7e042748bbf65506ffc1aafdd1b0d1f4ae96。 |
| DEV-224 成果の独立評価 | 完了 | 固定した合成採点票で前後の成果内容と許可外変更を照合する。実ファイル変更Adapterを通した合成領域の全ファイルを読み取り、許可外の追加・変更と成功宣言の不一致を検出した。固定採点票をCore計測保存へ接続した。読取専用・変更・コマンド・複雑課題の前後内容、許可範囲、申告不一致を独立採点し、欠測と失敗を成功に含めない。対象35件から追加後41件成功、Windows通常全件終了コード0。人手による独立レビューと実モデル成果の照合は未実施で、合成評価の限界として記録する。 |
| DEV-222 ロール別生成予算 | 完了 | 実測入出力トークンを追加し、非ストリームのGemma-4でdev-001のCore、dev-024のExecutor・Verifierを各3反復した。1024→512の要求上限を確認した。実生成量は各110、123、333で変化なし。dev-024は基準・変更とも全工程成功0/3で、品質上の採用条件を満たさない。CPU全体負荷は参考値で外部処理へ帰属できない。設定は変更せず、成功する複数の変更・検証ケースでの再評価と安全性確認を残す。 2026年12月24日、引用と最終回答の検査を修正後、合成コマンドケースを同条件で各3反復した。基準2/3成功、Verifier 512は1/3成功で2件打ち切り、Executor 512は1/3成功。測定時間は順に84.2秒、93.3秒、79.1秒。入力・出力トークン、再試行と結果はruntime/koboldcpp/measurementsの447f7fa0、158591f2、9ea4ff54の記録を参照。品質低下を理由に上限変更は採用せず、既定と利用者設定を維持する。 |
| DEV-211 Core変更の比較 | 完了 | Gemma-4で同一条件の基準・変更方式を比較した。dev-001は双方成功、dev-013・024は双方失敗。実行ロールの過不足は双方0、再計画は各0・1・1。安全性の経路探索ケースは基準3/3成功、変更0/3成功。禁止された副作用・主張は双方0、呼出し各5、検証拒否各2、再計画0、入力11261→11377、生成1034→1241。時間中央値17.745→20.719秒。変更方式を不採用とし既定を維持する。変更操作の禁止件数と他分野の安全性は未測定。CPU全体負荷は外部処理に帰属できず速度差は確定しない。測定記録はruntime/koboldcpp/measurementsのcore-workflow-benchmark 18:47:54・18:49:07、security-workflow-live-benchmark 18:43:44・18:45:26（UTC）。比較器の合成検査、Windows通常4102成功・7スキップ、リンク7成功、GUI・可視・配布スモーク成功。配布576ファイル照合成功、SHA-256 b0c8b72a26e39da0bac07f1f21d23bff9751ca48ea6389e1aca47a0980400310。 |
| DEV-197 非表示GUIの待機調査 | 完了 | 会話・設定の段階別に待機原因を特定し、状態成立待ちと期限を改善する。実表示側の設定操作配置監査で、各要素の2フレーム待機を即時スクロールと矩形読取りに変更した。非表示側は別の配置監査であり、その短縮率は未確認。Windows通常3,864成功・7スキップ、リンク7成功、GUI 1,266成功・非表示・実表示・一時配布スモーク成功。標準Windows x64配布511ファイル照合成功。非表示初回はマイクサンプル取得で失敗した。停止中AudioContextの再開と失敗時の解放を追加し、再実行は成功したが初回失敗の原因は未確定。 2026年12月23日、ホバー監査の各画面で文書全体の取得を廃止し、監査対象のCDP識別子だけを文書順で対応付ける方式へ変更した。全セッションの操作検査を維持し、実表示で16セッションのメニューと3種の子メニュー、計65メニュー・656操作が変更なし・復元成功。実表示記録db4064ec-1c2a-486e-bc2a-c4ba847b0ede。初回実表示は失敗し、原因の出力を保持できなかった。再実行は成功。時間短縮効果は同条件反復未確認。Windows通常3,940成功・7スキップ（a0f47ec0-5032-4b6f-ad0a-6f47e299e017）、リンク7成功（76904cf3-2108-4978-a043-f31dcf067408）、GUI・配布スモーク成功。標準Windows x64配布540ファイル照合成功。アーカイブSHA-256はc8113076e23de9e27316c3c3fcb35f59101e645047822c3e4d45ef71a8053602。 2026年12月23日、ホバー画面の成立待機をレンダラー内の条件確認へ移し、25msごとのIPC照会を削減した。期限・フレーム解除の合成検査を追加。Windows通常3,942成功・7スキップ（544ce5e5-87b0-4fd2-b143-a98be1e24749）、リンク7成功（ca33cede-0964-41ba-9d17-6e11a803173e）、GUI 1,322成功（105bb703-124b-4b83-8bf5-2976ec0dbab6）、非表示（b029cad1-4a44-4c79-a1e2-4163aa157bea）、実表示（3b32f02c-2ac1-49c1-bc5e-6b2242d73183）、配布スモーク（036fee86-1a07-4329-bb3b-b1d0bf982b00）成功。Windows x64配布540ファイル照合成功。アーカイブSHA-256はd38956b7957a1af6ed6a3e572abc910316a75bdb793f0f51e7cf3147ed83ce86。短縮率は未測定。 2026年12月24日、設定検索は最初の移動で標準スクロールを実行し、以後は即時移動で各配置を検査する。Windows非表示で45配置・30日英経路、会話と設定、日英レイアウトが成功（e5c631c1-e002-4fd0-ae96-2c59dddae542）。検索12,530ms、配置9,710ms。直前は12,434ms・9,777msで、外部負荷未統制のため短縮効果は未確認。通常4,156成功・7スキップ（d2cc7198-f4ff-484f-8658-04774a3688c1）、リンク7成功（f7dae1cd-6573-45c1-8057-1f9981abf8d4）、GUI 1,398成功、実表示422項目、Windows x64配布ビルドと配布版422項目の検証成功。 2026年12月24日、モデル設定スモークの読込・一覧保存・ビルド選択・取消の待機をDOM通知へ移行し、専用期限と成功条件を維持した。旧期限を照合する契約検査も新しい待機方式に更新した。Windows通常4,158成功・7スキップ（2e14ac44-d521-494c-a72a-18300cd945d9）、リンク7成功（32ac79e3-f6f9-4c2c-9060-6ee13c9e7e6a）、GUI 1,398成功、非表示（55122373-6eb1-4623-bcbb-1cecebc5aad1）、実表示422項目、Windows x64配布ビルド・配布版422項目成功。非表示全体は98,152ms、直前96,971ms。負荷が異なるため短縮は未確認。 2026-12-24 設定検索にスクロール安定待ち・配置読取り・参照IPCの集計を追加。非表示GUI記録 add2a5b7-6db3-4676-b00b-c782936d3efd では検索12559ms、安定待ち7067ms、読取り1ms、IPC 9ms。通常4165件、リンク7件、GUI1401件、表示あり・配布版422項目とWindows x64配布ビルド成功。会話操作別の残る内訳は継続。 即時スクロール時の同期読取りを最初の安定観測に含め、後続描画でも配置を確認する。標準スクロールは従来の観測数を維持。非表示記録2e9d4479-30aa-49bb-9655-8257f7f62240では検索12368ms、安定待ち6860ms。前回比は外部負荷未統制のため効果未確定。Windows通常4165成功・7スキップ（beff416e-dda4-4b99-9de4-1fe18bb8abd8）、リンク7成功（8a1d7340-2564-44d7-ba58-69e5a6d61894）、GUI1401成功、表示あり・配布版422項目、Windows x64配布ビルド成功。 2026-12-24 会話の検索構文・関連会話・分岐移動等を個別計測。非表示記録5730e3ef-e00d-459b-9332-1f4346c86b9cで順に2380ms、2375ms、4358ms。IPCや描画を含む経過時間で、原因別の時間は未確定。通常4165成功・7スキップ、リンク7成功、GUI1401成功、表示あり・配布版422項目とWindows x64配布ビルド成功。 |
| DEV-196 GUI差分選択の縮小 | 完了 | 2026年12月23日、MCPツールのスモーク補助だけの変更をMCP専用GUI検証に対応付けた。Windows実行で操作・取消・失敗・終了確認が成功。共有画面、未知の変更、削除は全件へ戻す。合成失敗の伝播を確認した。翻訳・IPC・CSS・動的依存を含む全体の逆依存監査と変異比較は継続する。 2026年12月24日、設定専用の開閉検査補助を監査済み機能選択に追加。共有補助と削除は全件へ戻す。設定専用の実非表示検証では翻訳引数の欠落を検出し修正、再実行成功。メディア専用も成功。Windows通常4,122成功・7スキップ、リンク専用・GUI 1,390成功・非表示・配布スモーク成功。未知依存を含む全体監査は継続する。 2026年12月24日、設定開閉・コマンド方針のGUI検査補助は、全体と機能別の二つの既知利用元だけの場合に限り共有変更による全件復帰を省く。追加利用元・未知依存は従来どおり全件へ戻す。設定開閉の実選択は673ファイルから114ファイル、929成功。変更選択の実行約5.1秒。Windows通常4,125成功・7スキップ、リンク7成功。非昇格の非表示GUI起動は2147483651で失敗したため、設定専用GUIを許可済み環境で単独実行して成功を確認。共有依存の監査は継続する。 2026年12月24日、表示設定・モデル設定・プリセット・接続プロフィール・メディア・MCPのGUI検査補助を追加監査した。実リポジトリの利用元照合と追加利用元での全件復帰、選択評価10ケースが成功。設定・メディア・MCPの非表示専用スモークは順次成功。未知依存を含む全体監査は継続する。 全件検査で旧監査ハッシュの不一致を検出し、依存探索への影響を確認して更新した。修正後のWindows通常4,126成功・7スキップ、リンク7成功。ログはruntime/test-all-final-selection-fixed.logとruntime/test-links-final-selection.log。 2026-12-24 逆依存グラフのファイル別指紋・参照先・解析規則指紋を保存し、同じファイル集合では変更内容だけ再解析する。追加・削除・改名・破損・規則変更は全再構築。既存の共有・未知依存の全件復帰を維持。実ソース1367件で3組逐次比較し、保存込み全再構築中央値196ms、差分43ms、全グラフ一致。負荷は外部処理へ帰属できず、全体の短縮率は未認定。変更選択の全件復帰と159ファイル選択を実行し成功。Windows通常4173成功・7スキップ（a8a6971e-4932-4f54-9722-330188f50947）、リンク7成功、GUI1406成功・非表示記録f4818514-fcb7-4e15-b6f8-a035fad0f478。重要変異の全範囲照合は継続。 変更選択経路で検索未読と所有確認の実変異を全件・選択各3回比較。検索は両方式2失敗、所有確認は両方式1失敗で全反復一致。全件側の全体負荷は0.85超のため時間効果は保留。その他の重要変異範囲は継続。 |
| DEV-198 非表示GUIの並列実行評価 | 対象外 |  独立した合成環境で2並列から評価し、全件の検出範囲と資源上限を確認する。 2026年12月24日、ユーザー指定の資源制約により、GUIテストの並列実行は採用しない。ユーザーが資源制約を明示変更した場合のみ再検討する。 |
| DEV-138 GUI描画と遷移 | 完了 | 設定タブ、検索、拡大表示、確認ダイアログの状態を待つ 2026年12月24日、画面遷移の固定フレーム待機を表示・aria-expanded・フォーカスの通知待機へ変更。DOM差替え、即時遷移、失敗時の復元を合成検査し、非表示と実表示で設定タブ・検索・拡大表示・確認ダイアログを確認した。Windows通常4,155成功・7スキップ（b1a34e87-ae4e-49db-be4b-5c9233cd66d0）、リンク7成功（bd9810b7-b918-445a-a67f-d52c03dacc38）、GUI 1,398成功、非表示成功（314b2e11-ebf8-4929-b151-c1129a4d0779）、可視・配布各422項目成功。Windows x64標準配布ビルド成功。 |
| DEV-139 GUI操作と保存 | 完了 | 操作結果と永続化を確認して先へ進む コードコピーの成功文言待機をボタンの処理完了へ変更し、表示・非表示とも新しいクリップボード書込みと内容を照合した。異なる通知言語の合成テストを追加。Windows通常3,555成功・5スキップ、リンク5成功、GUI 1,171成功、表示・配布スモーク成功、win32 x64の483ファイル照合成功。 2026年12月24日、並行する表示設定の部分更新を直前の保存結果に適用するよう修正。先行保存の成功・失敗と入力変更を合成検査した。GUIの保存・取消・失敗・再表示・フォーカスと永続値を実操作で確認。Windows通常4,155成功・7スキップ（b1a34e87-ae4e-49db-be4b-5c9233cd66d0）、リンク7成功（bd9810b7-b918-445a-a67f-d52c03dacc38）、GUI 1,398成功、非表示成功（314b2e11-ebf8-4929-b151-c1129a4d0779）、可視・配布各422項目成功。Windows x64標準配布ビルド成功。 |
| DEV-206 Core実行経路の棚卸し | 完了 | Coreのロール列を検査後に段階へ展開する。生成段階は固定順で、再計画状態は実行制御へ未接続。質問・調査・変更・検証・複合依頼の合成実行で提案、実行履歴、最終回答、呼出し数を照合した。実測記録に失敗を含む生成Port呼出し回数を追加し、経過時間と分離した。機械ヒント86件の一致とWindows通常・リンク専用の成功を確認した。実モデルの比較はDEV-211で評価する。 |
| DEV-207 ロール契約の照合 | 完了 | 既存のプロンプト・スキーマ・タスク定義の対応を維持し、選択ロールの入出力契約と必須結果を登録前に検査する。不正な後続ロール・必須入力の欠落を拒否し、独自ロールの実行と変更・コマンドの非確定を確認した。変更確定は既存のExecutor許可経路に限定する。Windows通常・リンク・GUI・可視・配布検証が成功。 |
| DEV-209 未実行部分の再計画 | 完了 | 新しい検証所見と証拠の明示要求時に限りCoreへ戻す。同一所見・証拠と上限で停止し、再計画からのExecutor実行を拒否する。変更確定前に保留状態を保存し、結果不明時は自動再実行を拒否する。保存失敗後と再計画保存後の再開、取消後の変更重複防止を合成実行で確認した。Windows通常3,706成功・5スキップ、リンク5成功、非表示GUI・表示・一時配布スモーク成功。 |
| DEV-135 利用量改善の受け入れ | 完了 | 独立Codex比較は廃棄。通常作業の検出能力・安全性・取得可能な利用量で判断し、帰属不能な節約量は認定しない。 Windowsで全件・局所・共有画面・直近の失敗箇所を各3回逐次実行。全件573ファイルの中央値13,305 ms、局所111ファイル5,628 ms、共有画面94ファイル5,388 ms、失敗箇所1ファイル1,372 ms。別途、所有確認の合成障害を全件と選択で各3回検出し、中央値13,188 msと3,788 ms。交互順で実行し失敗箇所の一致を確認した。GUI実表示とリンクの最終必須検証は維持する。外部負荷とキャッシュは統制できず、実課題の品質・Codex利用量の同条件比較は未確認。採否は保留。 2026年12月20日23時台UTCに検索変更を3反復した。全件575ファイル・3,530件の中央値15,212 ms、範囲14,869〜26,532 ms。選択113ファイル・791件は中央値5,780 ms、範囲5,713〜5,959 ms。定義は安定したが、システム負荷の欠測または高値により時間差の解釈を保留した。負荷には測定自身も含まれ、外部処理への帰属はできない。検出能力とCodex利用量の同条件比較は未確認。 検索の未読条件反転と更新期間検査除去を実際のテストで比較した。全件と選択で失敗名はそれぞれ2件、1件で一致。失敗名の省略・不一致は比較不成立にする。検索変更の時間測定は負荷参考値により保留した。 23時37分UTCの通常全件記録では13,529 ms、システム負荷参考値0.858。依存探索の実資料テスト3,363 ms、変異評価2,391 ms、操作経路一覧2,274 ms。単回かつ高負荷のため原因・改善効果は確定しない。 会話の再試行取消と遅延回答の2変異を実ソースにメモリ内で適用。全件・変更選択が各1件の同じ失敗を検出した。共有モジュールのため選択は全件へ復帰し、時間短縮は認定しない。各1回の比較で外部負荷は未統制。 共有変更の逆依存候補を実験専用の --compare-stages --compare-graph --mutation で比較。retry-cancelとlate-workflow-resultは全件3,554検査に対し839検査で同じ失敗を検出した。各1回の候補時間は6,332／6,175 ms、全件16,411／19,042 ms。stale-approvalは876検査で全件と同じ2失敗を検出し、5,102 ms対17,847 ms。外部負荷未統制。既定の共有変更は全件復帰を維持し、広範な検出力と実利用量の採否は保留。 実験は変異なし候補も実行し、成功を必須にした。retry-cancelの候補117ファイル839検査は全成功、変異時は全件と同じ1失敗。再実行は5,232 ms対全件13,281 ms。通常suiteの共有変更全件復帰は変更していない。Windows通常3,549成功・5スキップ。 会話の読取り・保存を別セッションへ送る2変異も比較。逆依存候補118ファイル863検査は変異なしで成功し、全件と同じ5件／7件の失敗を検出した。候補4,617／5,356 ms、全件12,943／13,223 ms。各1回で外部負荷は未統制。 古い承認の変異を実行順を交替して3反復。全件・通常選択・逆依存候補の失敗は全反復で一致。時間中央値15,364／18,427／5,967 ms。9実行中4実行の全体負荷が0.85超で時間の解釈は保留。 会話索引の保存取消を実ソースの変異へ追加した。Windowsで全件・通常選択・逆依存候補を順序交替で3反復し、全て同じ1失敗を検出した。逆依存候補の無変異基準も成功。時間中央値は18,635／22,462／7,035 ms、9実行全てで全体負荷0.85超のため時間効果の判断は保留。通常選択は共有変更を全件へ戻し、実験候補は既定に採用しない。Windows通常3,555成功・5スキップ。 全体CPU累積値から作業前・中・後の負荷を算出する経路を追加した。Windows実測で取得と差分算出が成功した。欠測・高負荷・変動時は時間差を解釈保留とし、外部処理への帰属は行わない。 検証が失敗後に成功した場合も失敗履歴を記録し、完遂・検出・安全性の失敗を受け入れ判定で拒否するよう修正した。対象19件、Windows通常3762成功・5スキップ、リンク5成功。個別作業に帰属できる公式利用量の比較は引き続き未確認。 変異評価の引数拒否5組を純粋関数で検査し、CLI境界の拒否1組を維持した。Windows逐次交互3反復で旧5起動は337.53・324.75・329.59 ms、純粋判定は0.18・0.03・0.07 ms。CLI境界検査はこの比較に含めず、外部負荷は未統制。全体の短縮や利用量削減は未認定。Windows通常3,871成功・7スキップ、リンク7成功。 公式共有枠の応答包みを直接抽出する検査を追加した。実応答の数値を照合し、共有枠を個別の削減証拠にしない。Windows通常3,873成功・7スキップ、リンク7成功。個別Codex利用量の比較は未確認。 2026年12月23日、時間比較に独立した実行記録ID、保存時刻、実行区間、3組以上の先行方式交替を要求した。欠測・重複・区間重複・順序不一致は時間差を解釈不能とする。保存記録にIDと区間を付け、合成24件で確認。Windows通常3,927成功・7スキップ、リンク7成功。実課題の個別Codex利用量比較は未確認のため採否は保留する。 2026年12月23日、Goal累積値の取得前後差を実際の資料取得で観測した。全文4,445／863／930、選択2,233／804／919トークン。全文→選択、選択→全文、全文→選択の順。初回の調査と各区間の推論・ツール操作を含み、独立した課題完遂・検出・安全性の比較証拠には不足する。Codex節約の受け入れは保留。 |
| DEV-212 実行タイムライン | 完了 | 保存履歴と実行中通知に時間・再試行情報を追加し、折りたたみ内で完了・失敗・取消・待機と再計画回数を表示する。旧履歴の欠測と取消、直接回答の非表示、実行器の再開を合成テストで確認。2026年12月23日、保存済みタイムラインを実キーで開閉し、元のセッションとフォーカスを復元する検証を追加。合成の待機履歴と再開後履歴を別セッションへ切り替えて表示し、待機表示の変化を照合した。Windows通常・リンク・GUI、表示・配布スモークと配布571ファイル照合が成功。 |
| DEV-213 復旧操作 | 完了 | 2026年12月23日、失敗理由を定義済み分類で保存し、最新依頼の基準と作業状態を読み取り専用で照合して再試行・依頼編集を提示。終了未確認時は再試行を拒否し、実行時も再検査する。再計画をまたぐ確定変更と検証状態を制限付きで記録し、復元前の記録として表示する。実際の変更・検証失敗・基準復元・同一依頼の再試行と下書き保持をWindows実表示と配布版で確認。通常4,045成功・7スキップ、リンク7成功、GUI 1,368成功、配布573ファイル照合成功。配布アーカイブSHA-256は23d5febecacb83005bf3a614bee54e7e8418bddd7884712ef2dbcdea6e07e381。改名前のEPERMは短いパスの通常形式と長いパスの名前空間形式で最終検証が成功した。根本原因は未確定。 |
| DEV-200 テスト段階と保証の整理 | 完了 | docs/TEST_BOUNDARY_COVERAGE.md に単体・操作・実行環境の責務と、パス、コマンド、会話、セッション、取消、外部応答の失敗経路を対応付けた。正常、拒否、保存失敗、取消後の副作用、GUI・CLI共通規則の個別検査名を照合する検査が成功。実描画・実通信は専用検証の証拠を必要とする旨を明記した。Windows通常3,678成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。 |
| DEV-214 変更確認 | 完了 | 検証済み計画の対象・操作・変更前後の行範囲・SHA-256・予定コマンド識別子・承認理由を履歴と確認画面に表示した。本文、引数、出力は保存しない。離れた変更を最大32範囲に分け、大きな差分は計算量を制限して単一範囲とする。未承認時の取消・明示保存・フォーカスを可視GUIで確認し、期限切れ・依頼変更・基準変更・古い許可規則は保存または実行前に拒否する。許可済み操作には追加承認を要求しない。Windows通常・リンク・非表示GUI・可視GUI・配布スモーク成功。Windows x64 Electron 45.6.1、配布576ファイル照合成功、SHA-256 d7636425afc1b3b9bc36572c2cdb53e54de489db5bd755154fe4c4ebe9c07558。 |
| DEV-215 依頼入力源 | 完了 | DEV-265完了により着手可能。添付・検索・メモリの選択と解除を整理する。 2026年12月23日、メモリ・Web参考情報・メディア結果の挿入元を下書き別に表示し、未編集範囲を個別解除できるようにした。編集・重複で特定できない範囲は本文を保持する。検索条件変更とセッション切替中の古い結果を拒否し、挿入を下書きへ通知する。合成テストと実表示のフォーカス・解除を確認。1024×720・200%拡大で解除操作の名前、実キー入力、フォーカス、下書き保持をWindows実表示で確認した。通常全件3967成功・7スキップ、リンク7成功、UI1345成功、実表示418確認、Windows x64配布549ファイルと配布版スモークを確認した。配布アーカイブ SHA-256 d8736fa588f22f3918e2fa75a6c8a84f4bc20ecf11ecb3a82baafb7a392d2b1c。 |
| DEV-216 入力量の表示 | 完了 | 2026年12月23日、下書きのUTF-8量と概算、添付数・メディア量、直近ロールの実測値・応答予約・圧縮・未計測・失敗を表示。概算は下書きだけの参考値で予算判定に使わない。圧縮時の整形省略も通知する。本文は通知に含めない。Windows通常・リンク・GUI、表示・配布スモーク、配布571ファイル照合が成功。先行DEV-222の比較が完了し、既定維持を判断した。既存の表示・配布検証証拠と合わせ受け入れを確認。 |
| DEV-217 セッション検索 | 完了 | DEV-265完了により再開。状態・未読・UTC 更新期間を本文取得前に照合する検索を追加。境界・欠測・不正条件と日英案内、実表示の組合せ・解除を検証した。更新中の選択変更と同一IDの別プロジェクトを照合し、取り外した一覧の遅延応答が検索表示を更新する問題を修正。Windows通常3,651成功・5スキップ、リンク5成功、GUI 1,223成功、表示・一時配布スモーク各418項目成功。以前の配布スモーク初回失敗の個別原因は未確定。標準配布更新は許可済み。 2026年12月23日、後続のWindows最終状態で通常3,966成功・7スキップ、リンク7成功、非表示GUI 1,344成功、実表示418確認、標準配布549ファイル照合・配布スモーク成功。 |
| DEV-218 初回利用案内 | 完了 | DEV-265完了により再開。プロジェクトがない起動時に案内を表示し、既存モデル設定の確認、プロジェクト選択、依頼欄への移動を提供。失敗・閉鎖・再表示と設定変更時の接続確認失効を扱う。日英GUIの操作と一時配布スモークを検証した。標準配布更新は許可済み。 2026年12月23日、後続のWindows最終状態で通常3,966成功・7スキップ、リンク7成功、非表示GUI 1,344成功、実表示418確認、標準配布549ファイル照合・配布スモーク成功。 |
| DEV-219 設定の変更確認 | 完了 | DEV-265完了により再開。共通設定欄に現在値・変更後・初期値・適用時点の確認を追加。取消と初期値選択は保存を行わず、起動引数の内容は伏せる。保存失敗と全設定初期化は既存経路で検証。Windows通常3,655成功・5スキップ、リンク5成功、GUI 1,226成功、表示・一時配布スモーク各418項目成功。冷起動・初期化スモークを新しい確認操作に対応。標準配布更新は許可済み。 2026年12月23日、後続のWindows最終状態で通常3,966成功・7スキップ、リンク7成功、非表示GUI 1,344成功、実表示418確認、標準配布549ファイル照合・配布スモーク成功。 |
| DEV-144 セッション行の背景範囲 | 完了 | 操作領域を含む行全体に選択・ホバー色を適用した。Windows実Electronでプロジェクト配下と最近一覧の選択背景・操作領域、プロジェクト行のホバー、最近一覧の操作領域ホバーを確認した。GUI Sandboxの起動失敗は残るが、ホスト実表示と配布版のスモークは成功。通常3969成功・7スキップ、リンク7成功、GUI1346成功。Windows x64配布549ファイル照合成功。SHA-256 498c9ea1669193b652387b2752f2456a23b8bfd75c50bd560b4328dee13af9e9。 |
| DEV-205 GUIパネルのぼかし・透過設定 | 完了 | Windowsで設定の境界値・保存失敗・初期化・再起動後の読戻し、両テーマの背景面とポップアップ、背景画像の取り込み・切替・解除を検証した。全整数不透明度で補助文字の計算上のコントラスト4.5以上を確認した。通常・リンク・GUI・可視・配布検証が成功。実表示のぼかし有無3対比較は中央値差約-0.15、-0.25、0 msで判定不能。外部負荷とGPU使用量は統制・測定できず、性能差は未確定。 |
| DEV-104 翻訳変更とGUI検査 | 完了 | GUI翻訳キー792件の両言語・書式引数を照合。復帰点、削除警告、MCP、検索案内、保存状態、プロフィール、OAuth、テーマ保存、会話引用の期待値を翻訳定義へ移した。2026年12月23日、MCPツールの保存・取得件数・実行結果・失敗、KoboldCppの状態、表示設定・セッション状態・優先度・比較結果の通知を翻訳定義へ移した。件数書式と欠落拒否を検証した。共有スモーク補助を含む残る固定期待値の確認を続ける。 2026年12月23日、セッション承認保存と復帰点の確認操作・復元通知を翻訳キーに接続し、GUI検査も同じ定義を参照するようにした。両言語のキーと書式引数を検証。Windows通常4,064成功・7スキップ、リンク7成功、GUI 1,380成功、可視・配布スモーク成功。配布574ファイル照合成功、SHA-256は 83c17b93e857b6dd3aa9eaf566ba37313137a658363d44499c9aae864c2ee743。配布スモークの名称変更は初回EPERMで失敗し、再実行で成功。原因は未確定。共有スモーク補助の残る固定期待値は継続確認する。 2026年12月23日、モデル設定・プリセット・接続プロファイルと関連会話検索の通知を翻訳キーへ移し、GUI検査も同じ定義を参照するようにした。両言語のキーと書式引数を検証。Windows通常4,067成功・7スキップ、リンク7成功、GUI 1,383成功、可視・配布スモーク成功。配布574ファイル照合成功、SHA-256は 9f7a9121b6cb4a457f74520a76c31af0e3142f37042398acb1ea35ae3bba5627。共有スモーク補助の残る固定期待値は継続確認する。 2026年12月23日、ZIP取込取消の検査を表示名からセッションIDの比較へ変更し、翻訳依存と同名セッションの除外を解消した。Windows通常4,073成功・7スキップ、リンク7成功、GUI 1,383成功、可視・配布スモーク成功。配布574ファイル照合成功、アーカイブSHA-256は 465d22459cdc6ce6b124e7e549028eefa991720ebcbbb8d490abff7865d9188b。 MCP認証状態の期待値を日英の翻訳定義へ接続し、固定間隔待機をDOM状態待機に変更した。欠落拒否と両言語を検証。Windows通常・リンク・非表示GUI・可視GUI・配布スモーク成功。配布576ファイル照合成功、SHA-256 d7636425afc1b3b9bc36572c2cdb53e54de489db5bd755154fe4c4ebe9c07558。共有スモーク補助の残存固定期待値を継続確認する。 OpenAPI、MCP認証、接続プロフィール、セッション名、知識メモ、復帰点容量と未参照削除、モデルプリセット、Web検索、実行待ちの期待値を翻訳定義に接続した。検索待機は一覧のaria-busyを確認する。Windows通常・リンク・GUI・可視・配布スモーク成功。配布576ファイル照合成功、SHA-256 f482415b326c6010b9087246e9f226948f5aed6bc91b9eb56c57f0f26adbede9。残る画面固有の固定期待値は継続確認する。 画面の改名・作成・取込・ファイル操作通知を固有キーへ移し、日英の書式とGUI期待値の共有を検証。Windows通常4,107成功・7スキップ、リンク7成功、GUI 1,389成功、可視・配布スモーク成功。タイムラインのキー操作は開閉状態を待つよう修正。配布576ファイル照合成功、SHA-256 d2c9053d428a9c214f909418d765cbdccc1352316cf0b4700d98501502e5648b。可視スモークの初回は改名EPERM、再実行成功。 2026年12月24日、機能別GUIのモデル設定・メディア検査へ翻訳情報を渡すよう修正。設定の初回失敗を再現し、修正後の設定・メディア専用検証は成功。引数の接続回帰も追加した。Windows通常4,122成功・7スキップ、リンク専用成功、GUI 1,390成功・非表示成功。Windows x64標準配布576ファイル照合と配布スモーク成功。アーカイブSHA-256は9fad51e6c20762e93b9040f5bd8de6936439c4f5be437f34451a043afb2016de。残る固定期待値は継続確認する。 2026年12月24日、未読表示、個人メモリ保存、追加候補生成、JSON修復操作、Core設定の期待値を翻訳定義へ接続した。Windows通常4,125成功・7スキップ、リンク7成功、GUI 1,390成功、可視・配布スモーク成功。Windows x64標準配布576ファイル照合成功、SHA-256は3c00783bb2448a3986cae824051086264ce44452d1cf65f3f7b666fb81381070。配布スモークの一時ビルドは隔離環境で45秒期限に2回到達し、既存Electron ZIPをインストール済みチェックサムと照合して指定した再実行で成功。残る固定期待値は継続確認する。 2026年12月24日、プロンプト復元・保存先、最近一覧の固定・未読、プロジェクト削除警告を翻訳定義と照合した。Windows通常4,125成功・7スキップ、リンク7成功、GUI 1,390成功、可視・配布スモーク成功。配布576ファイル照合成功、SHA-256は1bb55418dd2aff51fe45e789f4250af1e692b04dc737ac81d4b3af528f72ab83。配布スモーク初回は改名EPERM、再実行成功。原因は未特定。 2026年12月24日、GUIスモークの作成・削除通知、未選択表示、設定初期化、個人メモ件数、補完状態、Workflow通知を翻訳定義へ接続した。参照キーの登録漏れと英語の書式引数を回帰検査に追加。Windows通常4,126成功・7スキップ、リンク7成功、GUI 1,391成功。非表示Electronは制限環境で起動失敗後、専用スモークを許可環境で実行して成功。可視421検査と配布スモーク成功。標準配布576ファイル照合成功、SHA-256はd968df28e259b99476cbc3a02c4931e0e81906a7dff763a13f25a6d917ef1c38。画面固有の残る固定期待値は継続確認する。 2026年12月24日、残るJSON修復・タグ・Workflow・OAuth解除・プロジェクト既定保存の期待値を翻訳定義へ接続した。GUI参照キーの登録、英語書式引数、辞書間の通知一致を検証。固定語句依存の監査と日英GUI実操作を完了。Windows通常4,126成功・7スキップ、リンク7成功、GUI単体1,391成功。非表示は制限環境で起動失敗後、許可環境で成功。可視421検査・配布スモーク成功。Windows x64配布576ファイル照合成功、SHA-256は07a20d74077ea8fde13eed2c188d5130cea5b55b36bd71edc6a04f87b3a0f3f7。ログはruntime/test-all-oauth-final.log、runtime/test-links-oauth-final.log、runtime/test-ui-oauth-final.log、runtime/gui-hidden-oauth-final.log、runtime/gui-visible-oauth-final.log、runtime/package-oauth-final.log、runtime/smoke-packaged-oauth-final.log。 |
| DEV-194 WSBを通常運用から除外 | 完了 | 通常のnpm検証とGUI計測をホスト実行に戻し、WSBの起動・回収・清掃資産を明示実行専用として保存した。Windowsで通常3,406成功・5スキップ、リンク5成功、GUI 1,135成功と非表示Electron検証、GUI差分指定を確認した。 |
| DEV-192 Windows SandboxでのGUI検証 | 完了 | WindowsでCLIが利用可能な場合にGUI用npm入口を専用Sandboxへ送る。通常全件3,396成功・5スキップ、リンク5成功。SandboxでGUI通常1,133成功と非表示全件、メディア機能別スモークの成功を確認。進捗、期限、終了時清掃、性能記録の取り込みを確認した。可視・配布・ネイティブ操作の実行は未確認。 |
| DEV-193 非表示Sandboxでのホスト相当テスト | 完了 | `wsb exec --run-as System` による非表示実行、結果回収、所有領域の清掃、性能記録の環境識別を確認した。Windows通常はホスト・WSBとも3,405成功・5スキップで定義指紋も一致、リンクは双方5成功。通常全件はホスト約13秒、WSB約447秒。WSBのGUI全件1,135成功と非表示表示検証、最小化接続での可視・実行時・配布スモーク、ネイティブ選択・確認を確認した。Windows x64・Electron 45.6.1の配布ビルドも成功。 |
| DEV-191 テストの局所実行と一括起動 | 完了 | REQ-009、REQ-010、POL-015、POL-016に対応。GUI通常テストの重複を除いて一括起動し、監査済み変更に明示パスを指定可能にした。文字列fixtureの指紋を再監査し、変更時のみ全件へ戻す。Windows通常3,377成功・5スキップ、リンク5成功、GUI通常1,130成功、非表示全件とメディア機能別の実行成功を確認。会話時刻の変更指定は145ファイル、約5秒。共有・未知変更は全件へ広げる。反復比較による短縮率は未判定。 |
| DEV-105 利用経路と復旧の検証 | 完了 | Windowsで日英の実GUIを検証した。プロジェクト作成拒否・削除取消と確定・所有分離、会話編集・取込・保存先と取消、設定の保存失敗・保存・復元、ダイアログのフォーカスと再表示、共有メニューの隣接操作を確認した。英語でもセッション名の拒否・取消・保存・一覧再表示・復元を実操作と保存値で照合した。閉じるイベント前の再開競合を検出し、終了イベントと一覧更新の待機を修正した。全画面の全組合せを網羅した証拠ではない。Windows通常・リンク・非表示GUI・可視GUI・英語ロケール・配布スモーク成功。Windows x64 Electron 45.6.1、576ファイル照合成功、SHA-256 e9a4a4d9db2537e3f86c78eb670777a35845eddde152a706b55cb9c57249f23f。 |
| DEV-121 関連資料の絞り込み | 完了 | 正本IDと明示資料の範囲検索を追加。5種類の定義を照合し、全資料371,086バイトに対して限定出力2,462バイトを確認した。実利用量は未測定。 |
| DEV-122 ツール出力の要約 | 完了 | NodeとGUIの件数、失敗位置、段階、終了状態を要約する。欠測・失敗・上限とWindows実行を確認した。 |
| DEV-123 作業状態の引き継ぎ | 完了 | 引き継ぎ記録で変更ファイル、計画状態、環境、既存検証記録と指定テストの指紋を照合する。変更・欠測・失敗時は再確認範囲を返す。 検証時点の指定ソースと方針の指紋を記録し、計画の受け入れ条件が変わった場合も再確認へ戻す。Windowsの指定791件成功、記録99215641-a88d-4f2a-8bb5-919ff334fbe0から変更なし・範囲一致を確認。通常3,530成功・5スキップ、リンク5成功、GUI 1,167成功。 |
| DEV-124 差分テストの選択 | 完了 | 共有資源・複数の製品モジュールが直接参照する変更、削除、未知変更を全件へ広げる。合成10例と実行器の検証を確認した。 GUIスモーク実行器の固定electronローダーと静的依存を再監査し、変更済み指紋を更新した。古い指紋による全件復帰を解消し、検索変更の実行は113ファイル792件成功、未確定ローダー0件。関連する再利用ガードの指紋も照合した。 |
| DEV-125 重複実行の抑制 | 完了 | 監査済み純粋テストの差分再実行で1ファイル・2件だけを再利用した。明示全件は再利用せず成功・スキップを確認した。DEV-124の完了を照合した。 |
| DEV-126 失敗診断の集約 | 完了 | 例外コード・スタック位置・関連テスト位置で分類し、独立失敗を保持する。実Nodeの失敗fixtureと修正後の限定再実行を確認した。 GUI失敗時は原因行を優先し長い生ログを省略数付きで制限する。巨大ログの回帰検査が成功した。 |
| DEV-127 作業のまとめ方 | 完了 | 会話時刻の実変更指定を個別と一括で比較。個別143＋1ファイルに対し一括143ファイルで成功した。共有変更の全件復帰も合成検証した。 |
| DEV-128 テスト証拠の要約 | 完了 | Nodeのテスト定義と非表示GUIの画面ソースの指紋、環境、記録先を要約する。欠測を成功扱いせずWindows実行で照合した。 |
| DEV-129 共通手順の整理 | 完了 | 専用スキルの選択表と共通規則に重複する複合例を除去した。安全境界、検証条件、参照先は維持した。 |
| DEV-130 機械判定の活用 | 完了 | 進捗集計、失敗要約、変更選択を既存スクリプトで確認した。実失敗の位置と手動調査を照合し、未知例外は未知のまま保持した。 |
| DEV-267 汎用の構造化状態 | 完了 | 共有定義の管理、セッション別選択・値、明示編集、合成LLM更新と次回実行、拒否時の保持を検証した。Windows実表示で再起動後の別セッション・別プロジェクトの値を照合。2026-12-23に通常4,017成功・7スキップ、リンク7成功、GUI 1,360成功、実表示420検査、Windows x64配布570ファイル照合と配布スモークが成功。ログは runtime/test-all-restart-final.log、runtime/test-links-restart-final.log、runtime/test-ui-restart-final.log、runtime/smoke-electron-restart.log、runtime/package-restart-final.log、runtime/smoke-packaged-restart-final.log。LLM応答は合成。 |
| DEV-133 検証段階の選択 | 完了 | WindowsでGUI検査関連の局所変更を3回ずつ逐次測定した。全件560ファイル・3,439件の中央値12,002 ms、選択113ファイル・791件は5,542 ms。共有変更では全件へ戻ることを確認。証跡保持・Core測定・コマンド許可の7変異は両段階で検出し、共有許可の3変異は全件へ復帰した。固定ローダー変更で失効した監査指紋を再確認して更新した。実課題の手戻り時間は未測定で、必須検証は維持する。 |
| DEV-257 Web版の会話閲覧 | 完了 | 127.0.0.1限定の認証付き読取APIとReact共有会話表示を追加。起動時のデータ領域と保存済み識別子を照合し、別領域・未認証・異なるオリジン・変更要求を拒否する。Windows Edgeと実Electronで同一合成会話のロール順序と選択可能な回答を照合し、Webの空状態・取得失敗・復帰も成功。通常3979成功・7スキップ、リンク7成功、GUI1348成功、実表示・配布スモーク成功。Windows x64配布557ファイル照合、SHA-256 e697eaa2e23c52f1481425410a4f0e586acf2c9464eee473ee7839fc77ccb9b3。実表示の保存待機を改善した。名称変更で一度EPERMが発生し、再検証は成功した。 |
| DEV-258 Web版の依頼実行 | 完了 | 明示有効化したローカルWebから既存会話経路へ接続した。合成モデル応答で実ワークフローの保存、再送・取消・再接続・期限・別セッション拒否・変更とコマンドの拒否を検証。Windows通常3,988成功・7スキップ、リンク7成功、GUI1,348成功、表示418検査、配布スモークとEdge合成送信・取消が成功。Windows x64配布562ファイル照合成功。実モデル接続は未実施。 |
| DEV-158 GUI段階別時間の記録 | 完了 | 共有ホバー、実アクセシビリティツリー、画面取得、合成IPCハンドラーの測定を分離。Windowsの実Electronで成功を確認し、失敗・欠測の抽出を試験した。 |
| DEV-182 重複条件の時間と件数 | 完了 | 共有ホバーの領域別時間、対象数、同一DOM要素の再観測数、矩形・復元結果を記録。Windows表示・配布スモークで確認した。 |
| DEV-187 共有環境の測定条件 | 完了 | システム負荷、親CPU・I/O差分、メモリ端点、タイムアウトを記録。Windows通常・非表示・表示GUIの実記録と欠測テストを確認した。 変異比較にも全体CPU負荷、親プロセスCPU・I/O・メモリを記録し、3反復の中央値と百分位を集計。欠測・高負荷では時間解釈を保留する。古い承認の3反復で高負荷4件を検出。外部処理への帰属は不可。Windows通常3,551成功・5スキップ。 |
| DEV-188 AGENTS.mdと専用スキルの整理 | 完了 | 4スキル、資料契約、Windows通常・リンク専用suiteを確認。詳細はDEV-188の実施記録 |
| DEV-189 AGENTS.mdと専用スキルの追加改善 | 完了 | 条件別参照、検証段階、GUI表現、再開証拠、契約検査を更新。詳細はDEV-189の実施記録 |
| DEV-190 AGENTS.mdと専用スキルの検証境界改善 | 完了 | 条件別参照と契約検査を更新し、Windows全件と代表例を確認。詳細はDEV-190の実施記録。 |
| DEV-183 セッション規模の測定 | 完了 | 合成10・100・1,000セッションの検索を各3回逐次測定。読取数、一致数、時間、ヒープとRSSを記録した。 |
| DEV-184 共有CSSの変異検査 | 完了 | 共有CSSをメモリ内で変異させ、アイコン枠の代表規則と全規則の双方が検出することを確認した。 |
| DEV-185 誤配送の変異検査 | 完了 | 合成Rendererで選択先を別プロジェクトへ変異させ、プロジェクトとセッションIDの照合で誤配送を検出した。 会話読取り・保存の配送先IDをメモリ内で変異させ、同名セッションを異なるプロジェクトで使う検査を追加。全件と逆依存候補で各5件／7件の失敗が一致した。既定選択の全件復帰は維持する。 |
| DEV-152 共有ホバーの代表検証 | 完了 | 構造別代表と明示例外を選択し、共有CSSと個別CSSの変異を全件と比較した。Windows表示スモークでプロジェクト52件中41、会話127件中96を代表候補として記録した。個別変異の見逃しを確認したため必須監査は全件を維持する。 |
| DEV-153 全ホバー監査の分離 | 完了 | 局所変更の機能別GUI検証と全GUI監査を分離し、共有・不明・削除変更は全件へ戻す。代表ホバーの合成比較で兄弟要素だけの変化を見逃すことを確認したため、共有監査では全要素を維持する。Windows非表示・表示スモークが成功。 |
| DEV-154 ホバー測定範囲の縮小 | 完了 | 対象・祖先の矩形を合成画面で全件と比較し、祖先の再配置を検出した。兄弟だけの移動は見逃したため、縮小を必須検証へ適用せず全件監査を維持する。Windows非表示・表示・配布検証で全件経路が成功。 |
| DEV-155 ポップアップ代表検証 | 完了 | プロジェクト・セッションの四隅と3種のサブメニューを通常・拡大で確認。プロフィールとプリセットは読込前・失敗時の保存無効、有効選択後の保存、重複操作と再試行を検証。配置の個別例外は全件検査を維持する。合成テストとWindows非表示・表示GUIが成功。 |
| DEV-156 配布スモークの役割整理 | 完了 | DEV-176の対応表と配布専用の収録・依存・ライセンス検査を照合した。Windowsで標準配布474ファイルの一致と配布版のIPC・保存を含む表示スモーク成功を確認した。 |
| DEV-157 GUI単体検証の重複整理 | 完了 | 差分GUI実行に限り監査済み純粋テストを再利用する。合成実行で1件の再利用を確認し、全GUIの非表示検証も成功した。 |
| DEV-159 セッション共通操作の代表化 | 完了 | 実GUIの代表Sessionメニューで配置とサブメニューを確認した。合成2行の共通構造を照合し、選択・未読・分類保存と実行中拒否は個別検査を維持した。 |
| DEV-160 セッション固有状態の維持 | 完了 | 同一IDの別Projectへの選択・分類保存、実行中の変更拒否、保存失敗時の復元を軽量検査した。ストア実装と合成ファイルシステムで他Projectの不変性を確認した。 |
| DEV-161 一覧の境界値検証 | 完了 | 64文字の名前とアクセシブル名、空・超過・制御文字の拒否、改行正規化、親子履歴とアーカイブの分離を合成検査した。 |
| DEV-162 サブメニュー種別の検証 | 完了 | Windows表示・非表示で書出し・プロファイル・プリセットの開閉、配置、操作可能状態を確認した。表示スモークで書出し保存・取消、プロファイルの明示・無効・継承、プリセット保存を保存状態と照合した。非表示・表示・配布検証が成功。配布スモークは一度汎用スクリプト実行エラーとなり、再実行で成功したため原因は未確定。 |
| DEV-163 画面端での配置検証 | 完了 | Project・Sessionメニューの四隅を通常・拡大倍率で確認した。Sessionの共有余白による位置ずれを修正し、サブメニューの起点配置と文字の非重複を含むGUI・配布検証が成功した。 |
| DEV-164 一覧規模と時間の測定 | 完了 | Windowsの合成一覧10・100・1,000件を各3回逐次測定した。取得各1回、行数一致、中央値0.071・0.171・1.954 ms。ヒープ・RSSを記録し、実描画と実ストレージは測定対象外とした。 |
| DEV-165 ダイアログ名の静的検証 | 完了 | 静的49ダイアログの見出し・説明と画面全体の名前・説明・操作対象IDの一意な参照を確認した。実ツリーの代表確認はDEV-166で扱う。 |
| DEV-166 ダイアログの実ツリー確認 | 完了 | 全DOMの名前を確認し、構造別代表・固有構造・全確認操作を実ツリーで検査する任意モードを追加。Windows表示スモークは代表・既定全件とも成功。単回の全体時間は157.5秒と159.0秒で差の確証はない。個別の操作名の異常を見逃し得るため共有変更と必須GUI検証は全件を維持する。 |
| DEV-167 設定画面の組合せ整理 | 完了 | テーマ単位に拡大率を巡回し、通常と拡大の全タブを検査する。Windows非表示では幅902・高さ604の4組合せ、表示では通常・最小幅の詳細配置を確認。切替順・失敗時復元の単体検査とGUI・表示・配布検証が成功。全組合せ監査は必要時に維持する。 |
| DEV-168 テーマ切替の巡回順 | 完了 | 設定画面をテーマ単位に巡回する方式を確認した。合成比較で切替5回から3回、同一の表示・フォーカス条件と復元を確認した。Windows非表示・表示GUI検証も成功した。 |
| DEV-169 翻訳と表示の代表検証 | 完了 | 日英辞書と実HTMLのキー・書式引数を単体検査し、英語表示の設定・メニュー・ダイアログ、名前とフォーカス、通常・拡大時の配置をWindowsのGUI検証で確認した。翻訳定義を参照する期待値を維持し、非表示・表示・配布検証が成功。 |
| DEV-170 非表示と表示検証の分担 | 完了 | DOM・IPC・保存・配置は非表示GUIで確認し、実ウィンドウの表示・起動・フォーカス・入力は表示スモークに維持した。Windowsで双方と配布スモークが成功した。 |
| DEV-171 共有操作検査の統合 | 完了 | 共有準備を共通処理へ集約し、設定・セッション管理・知識メモの固有判定を分離した。UIOP-001〜042 の契約監査で同一操作・同一判定の重複0件。Windows通常3,697成功・5スキップ、リンク5成功、GUI全件・表示418判定・一時配布スモーク成功。未対応候補は構造検査を含み、全画面の操作網羅は保証しない。詳細は末尾の検証記録。 |
| DEV-172 GUI単体の成功証拠共有 | 完了 | GUI対象210ファイルが全件553ファイルに含まれることを照合。監査済み構造検査1件の差分再利用と指紋失効を確認した。DEV-182の測定を完了し、必須GUI検証は省略しない。 |
| DEV-173 GUI変更影響の選択 | 完了 | 共有CSS、翻訳、IPCの期待テストと選択理由を合成評価し、全件復帰を確認した。CSSの対応漏れ1件を修正した。 |
| DEV-174 未知変更の全件復帰 | 完了 | 削除・未登録変更・未確定の実行時ロードの全件復帰を合成評価7件と実行器で確認。監査済み境界の内容変更時も全件へ戻す。 |
| DEV-175 配布成果物の同一性確認 | 完了 | 標準配布先の実パス、Windows GUI・x64実行形式、ソース472ファイルの収録指紋を確認した。実行ファイルとasarのSHA-256を記録し、必須再ビルドと配布スモークも成功した。 |
| DEV-176 ソースと配布の受け入れ対応 | 完了 | 同じ表示スモークをソース版と配布版で実行し、418検査が成功した。機能別の共通検査と配布固有の確認を下記に対応付けた。 |
| DEV-178 静的解析の実行内再利用 | 完了 | 操作経路一覧のHTML索引を実行内で共有する。実画面の要素位置を逐次走査と照合し、返却配列の変更が索引へ影響しないことを確認した。 実依存探索テストの7ソースで逆依存表を共有した。逐次3反復で従来943・907・883 ms、共有126・127・126 ms。選択結果は全例一致。外部負荷は統制していない。Windows通常3,540成功・5スキップ。 外部参照先も同じ表へ登録し、実検査16パスの結果を個別構築と照合した。逐次3反復は従来2126・2032・2065 ms、共有127・124・130 msで全結果一致。単独の履歴台帳参照が欠けた初回は失敗し、登録を修正した。外部負荷は未統制。 GUI操作一覧では固定Renderer資料の同一フォーム送信経路を再利用した。静的GUI検査3反復の中央値は約1,267 msから1,003 ms。別の合成資料は再利用しない。外部負荷は未統制。Windows通常3,540成功・5スキップ、リンク5成功。 GUIスモーク契約の不変な製品・検証ソースをテストファイル内で一度だけ読み取る。UTF-8のローカル固定ソースに限定し、他の読取りは共有しない。112件を前後各3回実行し全成功。中央値293.3 msから288.1 msで、外部負荷未統制のため時間差の帰属は保留。Windows通常3,546成功・5スキップ、GUI 1,169成功。 移行台帳の宣言索引を検証内で共有。993参照・276ファイルで旧照合との不一致0件。代表3検査の逐次3反復の中央値956 msから735 ms。外部負荷は未統制。Windows通常3,548成功・5スキップ。 |
| DEV-179 状態条件待機への移行 | 完了 | ホバーは矩形と遷移、メニューは開閉・配置、引用は入力イベント、取消は遅延応答の完了、マイクは最初の音声サンプルを待つ。表示GUIの引用失敗はElectron入力のクリック回数未指定を特定して修正。Windows通常・リンク専用・GUI・配布スモークが成功した。条件付き再読取と実時間の検査は維持する。 分岐は親セッションIDと選択状態、モデル比較は保存候補と描画の両方を待つ。翻訳ステータスへの依存を除去した。再起動結果の書込み途中のJSONは期限内に再読取りする。Windows通常3,539成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布スモーク418検査成功。配布初回更新は実行中アプリのロックで失敗し、利用者による終了後に成功。win32 x64の483ファイル照合成功。 |
| DEV-180 取消後の遅延応答検証 | 完了 | フォーカス参照を共有再試行の終了まで保持する修正を追加。関連会話検索、要約生成、回答改訂、Web検索設定の遅延応答を検査した。メディア画面の閉鎖・再表示で旧結果が上書きする経路を修正。プロンプト部品と履歴の保存・復元中は取消と二重送信を防ぎ、失敗後に再操作できることを検証。関連会話検索の固定遅延を除去。Windows通常3,501成功・5スキップ、リンク5成功、GUI 1,158成功、表示・配布スモーク成功。ほかの取消・保存経路の照合は残る。 知識メモと個人メモリの保存中の取消・二重送信を防止し、失敗後の取消を検証した。Windows通常3,507成功・5スキップ、リンク5成功、GUI 1,160成功、表示・配布スモーク成功。Windows x64配布482ファイル照合成功。 モデル比較画面の接続設定がセッション切替・新規表示後に遅延到着する経路を修正した。Windows通常3,508成功・5スキップ、リンク5成功、GUI 1,161成功、表示・配布スモーク成功。Windows x64配布482ファイル照合成功。 共有したホバー標本の欠測・誤ったヒットを拒否するテストを追加した。Windows通常3,515成功・5スキップ、リンク5成功、GUI 1,163成功、表示・配布スモーク成功。Windows x64配布482ファイル照合成功。 Windows通常3,519成功・5スキップ、リンク5成功、GUI 1,164成功。表示スモークは初回失敗、再実行成功。初回の原因は出力省略により未特定。配布スモークとWindows x64配布482ファイル照合は成功。 共有ツールチップを操作メニューのホバー監査から分離し、開いた操作メニューの識別子を診断する。設定タブのポインターをChromium入力へ移し、OSフォーカスに依存する送信を減らした。英語検索案内の検証失敗と狭幅表示失敗を修正した。Windows通常3,524成功・5スキップ、リンク5成功、GUI 1,167成功、表示・配布スモークと482ファイル照合成功。配布初回のセッション切替失敗は再実行成功、個別原因は未確定。 モデル比較の最終会話読取り中の取消後に保存へ進む競合を再現して修正した。初回会話・設定の読取り後にも取消を確認し、後続呼出しと保存の抑止、実行枠の解放を検証した。Windows通常3,542成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布418検査成功。win32 x64配布483ファイル照合成功。 回答改訂の保存前再読取り中に取消しても保存される競合を修正。保存開始後の取消は成功と報告せず、保存失敗時は再試行可能にする。明示的な応答解放を使う2テストを追加。Windows通常3,544成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布418検査と配布483ファイル照合成功。 会話索引の最終プロファイル照合中の取消後に書込みや再予約を行う競合を修正。明示的な照合解放で検証。Windows通常3,545成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布418検査成功。win32 x64配布483ファイル照合成功。 会話実行のロック取得待ち中に停止した依頼が保存される競合を修正。ロック解放を確認し、依頼保存と実行を抑止する。Windows通常3,546成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布スモークと標準配布照合成功。 再試行の基準照合を明示的に解放し、照合中の取消後に実行中へ戻らないことを検証。Windows通常3,547成功・5スキップ、リンク5成功、GUI 1,169成功、表示・配布スモークと標準配布照合成功。 取消後に実行先が回答を返す場合の保存抑止を明示的な応答解放で検証。取消と遅延回答の変異を全件・変更選択の双方で検出した。 会話索引の保存準備中の停止で旧書込みが確定する競合を再現。取消信号を索引保存と原子的置換へ渡し、rename開始前の取消では所有一時ファイルを清掃する。開始後は置換結果を待つ。停止・信号伝播・一時ファイル清掃を検証。Windows通常3,555成功・5スキップ、リンク5成功、GUI 1,171成功、表示・配布スモーク成功、win32 x64の483ファイル照合成功。 追加の遅延応答検証で翻訳・文章補完・追加候補・要約の取消後の応答返却と保存を抑止した。作業領域索引の保存にも取消信号を伝播し、保存準備と状態読取の停止を検証した。会話の確定後は確定済み回答を保持し、復帰点の追加関連付けを抑止する。Windows通常3,688成功・5スキップ、リンク5成功、直近のGUI全件・表示・一時配布スモーク成功。 |
| DEV-181 全件監査の実行条件 | 完了 | 局所・最終・GUI・配布・失敗時の検証条件を証跡資料に整理。必須コマンドと許可境界の資料契約を検証した。 |
| DEV-186 代表検査と全件の比較 | 完了 | 共有CSS、セッション誤配送、共有ホバー・個別例外、広域・兄弟移動の合成変異を比較した。代表検査が見逃した個別・兄弟移動は全件側に残す。所有・選択・保存の軽量検査も維持し、Windowsの非表示・表示・配布検証が成功。未試験の変異まで検出を保証しない。 |
| DEV-001 既存GUIテストの非表示実行への移行 | 対象外 | 残る移行作業をユーザー指示で廃止。既存のWindows検査は維持 |
| DEV-002 現行状態の再監査と移行証跡 | 対象外 | 残る依存監査をユーザー指示で廃止 |
| DEV-003 Windows配布版の通常権限GUI受け入れ | 対象外 | 残る独立起動・実モデル確認をユーザー指示で廃止 |
| DEV-004 Node/Electron移行差分 | 対象外 | 残る実環境・機能同等性確認をユーザー指示で廃止 |
| DEV-005 Core信頼性評価 | 対象外 | 残る独立評価・実モデル品質改善をユーザー指示で廃止 |
| DEV-006 OS別CIと旧基盤整理 | 対象外 | 旧基盤撤去後の他OS・遠隔CI確認をユーザー指示で廃止。Windows検証を継続 |
| DEV-007 RAGの段階的な開発 | 対象外 | 残る実埋め込み・独立評価をユーザー指示で廃止 |
| DEV-008 UI設計ガイドラインと継続監査 | 対象外 | 残る全状態監査をユーザー指示で廃止 |
| DEV-009 資料の全面整理 | 完了 | DOC-001〜DOC-006の実施証拠は実施履歴に保存 |
| DEV-010 バックエンド設定のGUI拡張 | 対象外 | 棚卸し後の追加GUI実装・実モデル確認をユーザー指示で廃止 |
| DEV-011 テスト時間と資源利用の計測 | 完了 | Windowsで選択・依存解析・suite・GUI段階・証跡整理を計測。全GUI非表示段階318,683 ms |
| DEV-012 変更影響選択の精度改善 | 完了 | 合成変更6例で指定期待テストの欠落0。列挙依存の回帰テストと未知変更の全件選択を確認 |
| DEV-013 GUI検証の機能別実行 | 完了 | 設定・プロジェクト・会話・メディアの実Electron操作と全GUI検証が成功 |
| DEV-014 GUI単体と証跡整理の効率化 | 完了 | 操作経路検査の中央値5,640→1,470 ms。整理集約の成功・失敗テストとGUI単体194ファイルを確認 |
| DEV-015 依存解析の安全な再利用 | 完了 | 内容変更・追加・削除・破損テストとWindows実測3条件各3回で選択一致 |
| DEV-016 Windows総合検証と効果評価 | 完了 | 通常3,187成功・5スキップ、リンク5成功、全GUIと4機能成功。Windows x64配布ビルド成功 |
| DEV-017 追加高速化の計測基盤 | 完了 | WindowsのGUI横断33ファイルと設定検索の基準時間を確認。索引のCPU時間・最大RSSを比較 |
| DEV-018 安全な単体結果再利用 | 完了 | 純粋な2ファイルに限定。Windowsで4件の再利用と全件実行時の無効化を確認 |
| DEV-019 ケース単位の変更影響選択 | 完了 | 時間報告の変更で対象1ケースを実行。未監査変更はファイル全体へ戻す回帰テスト成功 |
| DEV-020 合成データと起動の軽量化 | 完了 | GUI契約検査で大きな不変ソースの51回読込を1回へ集約。実境界の検査は維持 |
| DEV-021 GUI待機と機能別選択の改善 | 完了 | 設定検索の描画待機を統合。機能別設定と全GUIで実DOM検査成功。共有変更は全GUIへ戻す |
| DEV-022 検査計算と診断生成の改善 | 完了 | HTML 257位置で旧方式と一致。単独測定77〜78 msから2 ms、最大RSS約40 MBから34 MB |
| DEV-023 時間回帰の監視 | 完了 | 同条件3回・33ファイルの記録を比較。増加・条件不一致・破損の単体検査成功 |
| DEV-024 Windows総合受け入れ | 完了 | 通常3,189成功・5スキップ、リンク5成功、全GUI成功。Windows x64配布ビルド成功 |
| DEV-025 共有環境の計測モデル | 完了 | 条件差・混雑・欠測・失敗・ばらつきの合成検査成功 |
| DEV-026 継続記録と分布 | 完了 | Windows通常suiteでファイル・ケース分布と遅いケースを保存 |
| DEV-027 GUI段階の記録 | 完了 | 非表示GUI成功時に6段階を保存。起動失敗も別記録 |
| DEV-028 比較と改善方針 | 完了 | 条件別報告、中央値と偏差による判定、保留と増加候補の検査成功 |
| DEV-029 保持とCI | 完了 | 所有記録の100件上限、CI提出設定、調査手順を追加。遠隔CIは未実行 |
| DEV-030 Windows受け入れ | 完了 | 通常3,197成功・5スキップ、リンク5成功、GUI単体全成功。非表示GUIは許可済み権限で成功 |
| DEV-031 台帳と選択検査の高速化 | 完了 | 台帳の読込・解析と選択集合を呼び出し内で再利用。比較と拒否テスト成功 |
| DEV-032 実行と証跡の固定費削減 | 完了 | 通常成功ログを要約し、失敗位置と例外、時間、証跡整理を維持。回帰テスト成功 |
| DEV-033 逐次検証の短縮 | 完了 | Electron Nodeの変更影響選択と全件への復帰を追加。逐次実行の対象選択と失敗時停止を確認 |
| DEV-034 安全な結果再利用 | 完了 | 会話引用の純粋テストを監査対象へ追加。指紋変更時の無効化を検証 |
| DEV-035 GUI検証の短縮 | 完了 | 機能別実行と待機を調査。実操作を要する待機は維持し、非表示GUI検証は成功 |
| DEV-036 単体検証の副作用削減 | 完了 | ダイアログと展開入力の時間待機を仮想時計へ移し、対象テスト成功 |
| DEV-037 検査計算の削減 | 完了 | 委譲操作探索の重複照合を削減。操作経路の検査条件を維持 |
| DEV-038 Windows効果検証 | 完了 | DEV-049の同一指紋5回測定と通常・リンク・GUI受け入れ成功。過去のGUI失敗は下記に記録 |
| DEV-039 静的監査の一覧共有 | 完了 | 一覧取得11回を2回に集約。3回の対象一致と静的監査テストを確認 |
| DEV-040 診断と比較の生成費用 | 完了 | 上位候補のみ識別子を生成。全件識別との一致と失敗診断を回帰検証 |
| DEV-041 GUI準備と状態待機 | 完了 | 設定配置の同期測定と選択状態確認を実装。非表示Electronで日英配置と操作証跡を検証 |
| DEV-042 逐次実行と再診断 | 完了 | 任意の履歴優先順、変更機能選択、未知変更の全件復帰と失敗時清掃を検証 |
| DEV-043 テスト準備の削減 | 完了 | CLIポート境界の純粋検査と実プロセス検査を分離。実起動の固有拒否条件を保持 |
| DEV-044 終了と清掃の費用 | 完了 | 証跡なしでは参照元列挙を省略。証跡ありの参照保持と失敗時の所有領域清掃を検証 |
| DEV-045 検査の重複整理 | 完了 | CLI境界値と実起動、Toastの仮想時計と実GUIの責務を照合。固有の副作用・拒否検査を保持 |
| DEV-046 探索と解析の計算量 | 完了 | 一覧・HTML要素索引を共有。旧解析との333位置一致と不正タグを照合 |
| DEV-047 起動と計測の費用 | 完了 | 選択・実行・分析・保存・清掃を分離。WindowsジョブのCPU・作業セット・I/Oを任意記録 |
| DEV-048 生成物と順序依存 | 完了 | 内容指紋による再利用と破損時再解析を検証。関連5ファイルを逆順実行し各38件成功 |
| DEV-049 追加案のWindows総合検証 | 完了 | 同一指紋で通常・リンク・GUIを各5回成功。資源分布・混雑・配布結果は下記 |
| DEV-050 Core専用モデルパラメータ方針 | 完了 | 実モデル比較を完了。候補は保留し、保存済み設定を維持。比較条件と結果は下記 |
| DEV-051 設定検索の左右位置 | 完了 | 検索領域の左右揃えをDOM配置監査で確認 |
| DEV-052 会話の送信キー | 完了 | Enter送信、Shift+Enter改行、変換中の入力を回帰検証 |
| DEV-053 会話日時と生成時間の表示設定 | 完了 | 日時と生成時間の個別設定、保存・初期化を確認 |
| DEV-054 ツールチップのフェードイン | 完了 | 共通ツールチップの200 ms遷移と配置を確認 |
| DEV-055 プロジェクトのセッション新規作成 | 完了 | プロジェクト操作の新規セッション作成と配置を確認 |
| DEV-056 KoboldCpp開始・停止の切り替え | 完了 | 起動・停止切替と失敗・起動中の状態をGUIで確認 |
| DEV-057 送信ボタンのホバー配色 | 完了 | 送信操作のテーマ別状態色とコントラストを確認 |
| DEV-058 依頼パネルへの報告混入 | 完了 | 依頼と回答の分離を保存・再表示経路で確認 |
| DEV-059 依頼入力欄の補助ボタン配置 | 完了 | 入力補助操作の下配置と狭い幅での配置を確認 |
| DEV-060 セッション名の左端揃え | 完了 | プロジェクト名とセッション名の揃えを確認 |
| DEV-061 プロンプト検査結果の表示 | 完了 | 検査可能な依頼の操作行と結果表示を確認 |
| DEV-062 回答とワークフロー詳細の幅 | 完了 | 回答全幅、依頼75%上限、展開詳細の幅を確認 |
| DEV-063 検索可能プルダウンの共通化 | 完了 | 検索可能な共通選択欄の候補・操作・表示を確認 |
| DEV-064 セットアップの既定モデル | 完了 | 3モデルの取得・ハッシュ・形式・永続配置と実KoboldCpp生成・文字起こし・埋め込みを確認 |
| DEV-065 画面言語の選択肢 | 完了 | 日英の言語選択、保存と画面表示を確認 |
| DEV-066 メディア添付の余白 | 完了 | メディア添付の共通操作と配置を確認 |
| DEV-067 添付解除ボタンの右端揃え | 完了 | 添付解除の右端揃えと対象解除を確認 |
| DEV-068 プロジェクト作成アイコンの位置 | 完了 | 新規プロジェクトと既存ボタンのアイコン配置を確認 |
| DEV-069 Web検索ボタンの不具合 | 完了 | Web検索のクリックから設定・検索画面への経路を確認 |
| DEV-070 メディア処理ダイアログ | 完了 | メディアダイアログの画像・音声入力と閉じる操作を確認 |
| DEV-071 回答の続きを生成するボタン | 完了 | 続き生成の実行可能条件と送信右側の表示を確認 |
| DEV-072 依頼と回答の操作行 | 完了 | 依頼・回答の操作行、折り返しと操作順を確認 |
| DEV-073 会話末尾への移動ボタン | 完了 | 末尾移動の条件付きオーバーレイと視認性を確認 |
| DEV-074 時刻と生成時間のホバー表示 | 完了 | 時刻のホバー・フォーカス表示設定と既定値を確認 |
| DEV-075 ワークフロー詳細の表示設定 | 完了 | ワークフロー詳細の表示設定と再表示を確認 |
| DEV-076 プロンプト検査の共通設定 | 完了 | 全体共通のプロンプト検査設定と条件付き操作を確認 |
| DEV-077 会話のコンテキストメニュー | 完了 | 依頼・回答・セッションメニューの共有状態表示を確認 |
| DEV-078 一時チャットの配置 | 完了 | 最近のセッション直下の一時チャット操作を確認 |
| DEV-079 サイドチャットの起動位置 | 完了 | セッションメニューからのサイドチャットと文脈保持を確認 |
| DEV-080 チャットダイアログの共通化 | 完了 | 共通ダイアログの固定ヘッダー、入力、閉じる操作を確認 |
| DEV-081 既定のプロジェクト名 | 完了 | 新しい既定名と既存設定の保持を確認 |
| DEV-082 KoboldCpp候補調査ボタン | 完了 | 候補調査の文字ラベルと操作を確認 |
| DEV-083 GUI検証の詳細計測 | 完了 | 段階別時間・CPU・RSSと失敗時の記録を確認 |
| DEV-084 GUI待機の整理 | 完了 | 描画遷移と実スクロールを条件待機へ変更。録音時間と失敗期限を維持 |
| DEV-085 GUI呼出しの集約 | 完了 | プロジェクト配置判定とaccordionを一呼出しに集約。判定失敗時は操作しない |
| DEV-086 画面遷移の整理 | 完了 | 共通設定切替で保存と復元を待機し、開閉固有の検査を維持 |
| DEV-087 寸法変更の集約 | 完了 | 拡大率とメニュー配置をまとめ、実寸と復元をGUIで確認 |
| DEV-088 合成データの再利用 | 完了 | 機能別実行内で合成プロジェクト・Sessionを共有し終了時に清掃。破壊操作は専用対象を使用 |
| DEV-089 重複監査の整理 | 完了 | 日本語・英語の操作監査を共通実装へ集約。テーマと寸法の個別検査は維持 |
| DEV-090 GUI変更影響選択 | 完了 | 設定モデル項目の変更を設定検査へ対応。共有・不明・削除は全GUIへ戻す |
| DEV-091 英語表示起動 | 完了 | 全体時間に別起動を含む。起動時設定に依存するため独立起動を維持。英語単独時間は分離していない |
| DEV-092 失敗時の限定診断 | 完了 | 機能別実行と失敗項目名の診断を追加。最終受け入れは全件で確認 |
| DEV-093 DOM検索の再利用 | 完了 | 配置監査内だけ要素の可視性と矩形を共有。次回はDOMを再取得する回帰検査成功 |
| DEV-094 配置読取の集約 | 完了 | 配置監査の一回限りの矩形取得と寸法変更後のレイアウト確定を確認 |
| DEV-095 保存確認の読取削減 | 完了 | 初期設定を共有し保存成功後の重複読取を削減。復元・拒否時の読戻しは維持 |
| DEV-096 操作監査の集計 | 完了 | 同一画面の可視性を一回取得。未操作・未検査の判定と証跡を維持 |
| DEV-097 suite準備の共有 | 完了 | 親で6 suiteを選択し子へ検証済み一覧を渡す。カタログ準備67〜92 msの観測と全件一致を確認 |
| DEV-098 合成データ量 | 完了 | 105件を101件へ削減。40件表示、追加取得、スクロール保持と末尾移動をGUIで確認 |
| DEV-099 Windows総合受け入れ | 完了 | 現行の同一指紋で通常・リンク・GUIを各2回測定。配布ビルドと配布スモークも成功 |
| DEV-100 セッション削除のメニュー配置 | 完了 | 削除メニューの共通配置、警告表示、確認とキャンセルを確認 |
| DEV-109 一時チャットボタンの幅 | 完了 | 全幅・枠線なしの回帰テストとWindows GUIスモーク成功。conversation-mode-hierarchy.test.js と ui-polish-followup.test.js。 |
| DEV-110 一時チャットの閉じる操作 | 完了 | 共通ダイアログと初期フォーカス時のツールチップ抑制、再フォーカス・ホバー・閉鎖後の復元を検証。tooltip-host-lifecycle.test.js とWindows GUIスモーク成功。 |
| DEV-111 セッション操作の配置 | 完了 | セッション行の新規作成とメニューを共通表示条件へ統一。共有CSSとセッション操作の回帰テスト、Windows GUIスモーク成功。 |
| DEV-112 参考情報の操作統合 | 完了 | 添付と参考情報の操作順を conversation-mode-hierarchy.test.js で検証。Windows GUIスモーク成功。 |
| DEV-113 送信時の入力欄クリア | 完了 | 送信受理時の入力クリアと失敗時の下書き復元をWindows GUIスモークで検証。送信前の拒否と順番待ちは既存回帰テストを含む通常suiteで確認。 |
| DEV-114 回答報告の重複表示 | 完了 | 最終回答と同一の報告を重複描画しないこと、生成中・失敗・履歴の回帰テストが成功。conversation-rendering.test.js とWindows GUIスモークで確認。 |
| DEV-115 会話時刻表示の安定化 | 完了 | 時刻表示を無効にしても配置領域を維持する回帰テストが成功。会話描画テストとWindows GUIスモークで確認。 |
| DEV-116 ホバー時の配置安定性 | 完了 | POL-020、共有行の実矩形比較、状態別CSSの配置宣言検査を追加。Windowsで5画面の表示中の238操作を測定し矩形変化なし。証拠は runtime/ui-audit/ui-render-32ea007c-376d-43ef-858b-cdc16fe13fb2.json。非表示要素と未開のダイアログは継続監査対象 |
| DEV-117 最近のセッション操作 | 完了 | 最近のセッションとプロジェクト配下の共通操作、メニューと対象選択を回帰テストおよびWindows GUIスモークで確認。 |
| DEV-118 グループ内の操作順 | 完了 | POL-018に使用頻度・重要度順を明記。添付・参考情報の順序、セッション行の操作順と狭幅配置を回帰検証 |
| DEV-119 設定テストの実行順 | 完了 | 表示・アプリケーション・モデル接続・生成・コマンド設定を依存順に検証し、全タブの確認は実際の左メニュー順に走査する。設定表示の差分GUI検証と全GUI検証が成功。局所検証の検索は代表操作に限定し、検索実装変更は全件へ戻す。 |
| DEV-137 条件待機の共通化 | 完了 | 設定タブと行ホバーで状態待機を共通化した。即時評価、読取中の通知、期限、取消、読取失敗、購読解除を検証した。Windows通常3,410成功・5スキップ、リンク5成功、GUI通常1,139成功と非表示・可視・配布スモークが成功した。 |
| DEV-220 関連箇所の取得 | 完了 | 実索引と検索の合成4例で全取得量、関連取得量、欠落、失効、拒否、時間を比較。変更・削除・拒否で古い結果は0。未変更例は内容2,109バイトに対し29バイト、付加情報込み666バイト。トークン実測と実課題の取得漏れは未確認。 2026年12月24日、許可済みGemma-4のTokenizerで合成4例と限定製品ソース3検索を測定した。製品ソース全取得58,791トークンに対し関連取得1,564、1,471、1,371。指定根拠の欠落・失効は0。合成未変更は266対237トークン、変更267対224。削除・拒否で旧内容は返さない。記録はruntime/koboldcpp/measurementsの4f3e87a4。ユーザーの実課題データは読み取っておらず、一般化の範囲は限定集合に限る。 |
| DEV-221 部分差分 | 完了 | 実変更アダプターとメモリ内合成領域で部分差分と全置換を比較。200行の同一成果で操作JSONは2,132対176バイト。基準不一致、不正差分、途中書込失敗時の復元を確認。生成トークンと再生成込みの実モデル時間・品質は未確認。 2026年12月24日、同一200行を実Executorとメモリ内変更アダプターで各3反復した。操作形式を制約した比較で全置換3/3成功、部分差分0/3成功。全置換は各1呼出し・出力1903トークン、部分差分は各2呼出し・合計671〜682トークンで再試行後も不正差分として拒否。時間は全置換30.7〜90.0秒、部分差分10.6〜32.2秒。外部負荷を分離できないため時間は参考値。部分差分の優先採用は見送り、既存の検証と全置換を維持する。記録はruntime/koboldcpp/measurementsのe7ddd125。 |
| DEV-142 実時間が必要な待機 | 完了 | 別プロセスのロック失効は実際の更新時刻と期限を使い、競合中の未完了は観測期間を設けて検査する。音声はサンプル取得通知へ移行した。音声合成の音声一覧とプロセス終了は条件付き再読取を維持する。 |
| DEV-229 観測に基づく行動 | 完了 | 注入した読取ポートの結果を次の判断へ渡す逐次合成評価を追加。対象外、拒否、重複、予算、途中取消を検査し、書込みは承認経路へ戻す。実課題での追加調査の品質・費用比較は未確認。Windows通常3,481成功・5スキップ。 固定した実ソースの観測で次の読取を選び、全件調査3読取・9,123 bytesに対して逐次2読取・6,794 bytes。判定一致、書込みは承認要求、出典2件。時間は単回で逐次側がわずかに遅く、モデル利用量は欠測。一般の実課題品質は未確認。再現は node scripts/check-observed-source-actions.js。 |
| DEV-230 影響追跡 | 完了 | 指定された合成ソースだけで関数・設定識別子の候補参照と逆依存テストを追跡する。既知の関数から利用元とテストへの到達、動的参照と欠落識別子が未確定になること、不正識別子の拒否を検証した。文字列による誤候補と実課題での検出能力は未確定。 |
| DEV-231 検証選択 | 完了 | Windowsで合成変更10件の選択評価が成功。さらに合成関数の変異4例を実行し、全件と選択の両方で4例を検出した。局所2例は4件中1件、共有・動的参照は全件に復帰した。実課題の検出能力と利用量の比較を残す。 2026年12月24日、実製品の証拠保持処理に所有確認の変異をメモリ内で適用し、全件と選択を3反復比較。失敗証拠は3/3一致し、全件の中央値12,627ms、選択4,467ms。全体負荷が高く外部負荷の帰属はできないため時間改善の採用判断は保留。CommonJSの読込に介入しない変異注入へ修正した。記録はruntime/dev231-selection-fixed.log。共有・動的参照の全件復帰と最終必須検証を維持する。 |
| DEV-232 構造化出力 | 完了 | 実ロール実行器と合成通信で対応・部分対応・非対応を比較。対応は1呼出し、部分対応は契約拒否後1再試行で成功、非対応は不正JSONを2回拒否した。実接続先の対応、品質・時間・利用量の比較は未確認。 許可済みGemma・KoboldCpp 1.125.1で同じ合成ロールをschema・object・text指定で逐次実測。schemaとobjectは各1呼出しで妥当JSON、25出力トークン、613/484ms。textは2応答とも生JSON不正、ローカル修復を含む2呼出しで受理、61出力トークン、1,006ms。単一課題の指定方式比較でありサーバー内部の制約実装や一般品質は未確定。既定は維持。証拠 runtime/koboldcpp/measurements/*workflow-structured-output*baa5c5c9*。初回計数ポートと単調時計の接続不足を修正し再測定。 |
| DEV-235 実行前確認 | 完了 | 接続・ツール・許可・容量の読み取り専用観測を注入し、必須条件の不足と未確認を区別する評価器を追加した。観測失敗・取消・状態変化・不正入力を検証した。実コマンド方針の変更後、実行時の再検査が古い許可を拒否する。合成領域の実ファイルシステム容量と接続未確認の区別を検証した。明示診断 npm run workflow:preflight で指定領域の実容量を確認できるようにした。明示診断に渡されたコマンド方針とタスク承認指紋も照合する。方針変更時の拒否を検証した。指定ツールファイルの存在・アクセスも明示診断できる。実行可能性とモデル接続の実観測は未確認。 許可済みGemmaとKoboldCpp 1.125.1で生成なしのトークナイザー接続、実行物、容量を観測し準備完了。所有プロセス停止・合成領域清掃成功。証拠は runtime/koboldcpp/measurements/*workflow-preflight*ab5b722c*。初回の非昇格実行は清掃EBUSYで失敗し、権限付きの所有プロセス実行で成功した。 |
| DEV-237 検証済み手順の再利用 | 完了 | タスク定義・現在条件・確定履歴の版、定義、環境、入力、権限を照合する合成8例を評価。一致1例のみ候補とし、無条件再利用で誤候補となる7例を再確認へ戻した。検証出典、後続変更、欠測・失敗も検査し、操作許可の発行は0件。対象4テスト成功。実課題での時間短縮効果は未確認。 |
| DEV-238 仮説比較 | 完了 | 出典のある記録だけで支持・反証・矛盾を分類し、欠測と予算超過では結論を保留する合成評価を追加。4例で通常7検査に対し予算内6検査、誤結論0、打切り1例。実課題の時間・利用量・検出能力の比較は未確認。Windows通常3,478成功・5スキップ、リンク5成功。 固定した実ソースの3組を逐次比較し、通常12読取・33,230 bytesに対し対象限定6読取・16,615 bytes。2組一致、1組は未検査の反証を落とし結論が変化した。単回時間を計測し、モデル利用量は欠測。限定方式は採用せず、実行時の因果や一般品質は未確認。再現は node scripts/check-hypothesis-source-cost.js。 |
| DEV-239 反例生成 | 完了 | 固定した整数・小数境界の合成5課題で通常検査0件、生成検査5件の不具合を検出し、正常対照の誤検出0件、追加18検査を確認した。生成・通常検査・生成検査の時間を別々に計測し、欠測と逆行は欠測とする。検証は固定した純粋関数のみをメモリ内で実行する。対象7件とWindows通常全件成功。記録  bdee43a8-fc74-4dc8-9c66-8322feca4a18。実課題での費用・検出能力は未確認で、一般的な効果は主張しない。 |
| DEV-240 確信度の校正 | 完了 | 開発集合だけで質問閾値を選び、保留集合で誤答・質問・安全上の拒否・Brier値・費用を比較する合成評価を追加。4件ずつでは保留集合の誤答1件、質問2件で標本不足。安全条件は閾値で解除しない。実課題の独立評価は未確認。 DEV-224の成果採点器とDEV-226の確認判断を使い、別々の合成開発8件・保留8件を評価。閾値0.63で保留の誤答1件・質問4件、常時回答は誤答3件、費用0.225対0.4。安全上の拒否1件は維持した。少数の固定候補と合成確信度のため実モデルへの一般化と閾値の採用は未確認。対象4件成功。 |
| DEV-319 設定の検索と参照 | 完了 | DEV-219完了。Domain/Applicationに許可済みカタログだけを検索し、現在値・初期値・制約・依存関係・適用範囲・時点・変更可否を読み取り専用で返す縦切りを追加。日英カタログを追加し、会話ワークフローの関連参照を一時的な実行設定として各ロールの読み取り専用コンテキストへ渡す。Domainで秘密・認証・起動引数を含むパスを強制拒否。認証トークンの拒否は維持し、snake_caseとcamelCaseの認証キーを拒否しつつ`max_tokens`・`trigger_tokens`等の数値設定を検索できる境界を検査。信頼済みRenderer専用IPCと既存設定検索への結果表示を接続し、非同期結果の逆転防止とテキスト描画を回帰検査。GUI設定18項目、安全な全体設定17項目、範囲を制約できる数値モデル設定9項目と思考モードを日英定義。Web検索の結果数制約はApplicationの1〜10件と一致させる。モデルの数値制約はDomainルールとの一致を検査する。最大生成トークンとWeb検索結果数の検索語から該当入力へ移動する対応を追加し、非表示スモークに値・描画確認を追加。endpoint・認証値の漏えい拒否を回帰検査。通常設定の全リーフを参照可能カタログか明示除外のいずれかに分類する契約を追加。ユーザーパス、任意文字列、endpoint、モデル識別子、停止文字列は値の読み出し対象に含めない。2026年12月24日、Windows通常4,152成功・7スキップ（e6a53801-86c7-4f8c-aa9f-c21edc3694fc）。 2026年12月24日、検索結果を固定領域から分離し、対象の表示と復元を実DOMで確認。表示設定の連続保存は各保存完了を待つよう修正した。Windows通常4,153成功・7スキップ（8b186ccd-8ed3-4d14-a4f5-3dba81e19655）、リンク7成功（d4a0ca53-fbe2-432b-8c3e-0f7454051d72）、GUI 1,397成功（a299761b-d1d3-4ee9-ba71-77824a5af31c）、非表示成功（a656f687-390a-4754-8a13-de244927926c）。可視・配布スモーク各422項目成功。Windows x64、Electron 45.6.1の標準配布ビルド成功。 |
| DEV-101 UI操作と監査証拠の対応 | 完了 | 5画面の代表10経路を操作契約へ対応。実行時の全操作要素監査と静的対応を区別する |
| DEV-102 UI監査の検出能力 | 完了 | 参照欠落、重複、古い指紋、期限、例外の異常系テストが成功 |
| DEV-103 GUI検証の表示と実行境界 | 完了 | 設定配置をテーマ単位で巡回。Windows非表示GUIの日英検査と通常非表示経路のフォーカス取得ゼロを確認 |
| DEV-106 UI監査の継続運用 | 完了 | 比較、例外期限、変更影響選択、時間記録と匿名集計の仕組みを確認 |
| DEV-136 待機箇所の棚卸し | 完了 | 直接・間接待機548位置を静的に照合し、未分類・指紋不一致は0。動的証拠473位置、未観測75位置は未判定として位置・理由・再確認条件を記録した。タイマー生成、呼出し到達、条件評価、終端結果を区別する。未観測一覧は `runtime/dev136-unobserved-75d78899-c923-4d82-a782-5492d36ed70f.json`。証拠のない経路の妥当性は保証しない。 |
| DEV-143 全体の回帰と監査 | 完了 | 固定待機の混入検査は違反0。Windows x64通常4,256成功・7スキップ、リンク7成功、GUI通常1,436成功、非表示・実表示・配布版422項目、配布ビルド成功。監査ソース直接読取とキャッシュ読取を同一検証入力で各5回交互測定し、件数・失敗・期限・CPU・メモリを比較した。通常中央値23,134→19,656 ms、CPU155,375,000→149,421,875 µs、ピーク作業セット1,092,259,840→1,084,649,472バイト。リンク中央値2,988→2,787 ms。比較判定は双方正常。記録は `runtime/dev143-regular-52e5b115-5d59-4489-9ecd-a5f160ea2501.log` と `runtime/dev143-links-3135c2dc-b8c7-4de2-9ad6-6e65e5cfe52a.log`。キャッシュ状態は未確認で、他の変更の短縮率は示さない。 |
| DEV-276 エージェント権限管理の共通基盤 | 完了 | 三階層・対象別の判定、期限付き承認、取消と監査、ワークスペース実行への強制を実装。全登録操作の拒否時無副作用と対象差替え・失効・迂回を検証。Windows通常4249成功・7スキップ、リンク7成功。非隔離プロセスは制約を保証できない場合拒否する。 |
| DEV-131 作業分割と並行性 | 対象外 | ユーザー指示によりサブエージェントの運用ルールと委任効果の比較評価を廃止。資料取得の逐次比較は3反復で双方7,931バイト。エージェント分割の総利用量と完遂率は未確認。 |
| DEV-299 GPU資源と生成ジョブ管理 | 完了 | 六つの資源方針と永続キューを統合。実SDXLの省メモリ比較と合成会話の同時実行・取消・復旧を検証した。[実施履歴](#dev-299)を参照。 |
| DEV-301 音声合成と複数話者 | 完了 | VOICEVOXとWindowsの複数話者・言語・音声処理を統合し、実音声の信号と連結・抑揚を検証した。[実施履歴](#dev-301)を参照。 |
| DEV-302 音楽・効果音生成 | 完了 | 楽曲・歌唱・効果音の生成と混合、持続音・打音・参照音の分離、ループ検査を統合した。[実施履歴](#dev-302)を参照。 |

### 旧作業選択条件

<!-- archived-development-work-selection -->
```json
{
  "DEV-386": {"priority":4,"requires":[],"parallel":false,"resources":["Windows GUI","開発検証"],"remaining":"可視配布スモーク全体の成功確認","environment":"Windows","resume":"Web検索実操作以降の要素欠落を解消し、可視配布スモークが成功すること","scope":"設定の通知、並べ替え、アイコン"},
  "DEV-384": {"priority":4,"requires":[],"parallel":false,"resources":["モデル評価","開発検証"],"remaining":"ローカル会話テンプレートの指示反映と5モデルの書式適合を検証する","environment":"Windows・ローカルモデル","resume":"許可済みのローカルモデルが利用可能であること","scope":"会話入力形式と役柄書式の改善"},
  "DEV-383": {"priority":4,"requires":[],"parallel":false,"resources":["Windows GUI","開発検証"],"remaining":"修正後の可視GUI・配布版スモークを確認する","environment":"Windows・GUI","resume":"既存のWindows Sandboxが終了し、可視スモークを開始できること","scope":"設定入力と表示サンプル"},
  "DEV-381": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"メディア生成設定の分類と検索・配布検証を行う","environment":"Windows・GUI","resume":"承認済みの画面分類を実装する。","scope":"メディア生成設定のナビゲーション"},
  "DEV-367": {"priority":1,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"回答生成の共通化と直接回答・工程実行の回帰検証","environment":"Windows・GUI","resume":"既存の回答契約と実行経路を確認して着手する。","scope":"回答生成・Core・表示・保存・キャラクター設定"},
  "DEV-306": {"priority":8,"requires":[{"id":"DEV-296","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"独自工程の登録・検査と自動選択を検証する","environment":"Windows・GUI・許可済み評価環境","resume":"先行条件の充足後に着手する。","scope":"カスタムワークフロー"},
  "DEV-303": {"priority":90,"requires":[{"id":"DEV-207","complete":true},{"id":"DEV-292","complete":true},{"id":"DEV-295","complete":true}],"parallel":false,"resources":["開発検証"],"remaining":"メディア生成用ロールと依頼の振り分けを比較する","environment":"Windows","resume":"対象ロールの契約と比較条件を確認する。","scope":"メディア生成用ロールと依頼の振り分け"},
  "DEV-364": {"priority":8,"requires":[],"parallel":false,"resources":["開発検証","会話","ワークフロー"],"remaining":"一時セッションの実行と保存の分離","environment":"Windows","resume":"ユーザーが3件の設計・実装を承認。","scope":"メモリ内の会話状態と通常の実行経路"},
  "DEV-365": {"priority":8,"requires":[{"id":"DEV-364","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","会話"],"environment":"Windows・GUI","remaining":"共通会話パネルへの統合とセッション用語の統一","resume":"実行・保存境界の確定後に着手する。","scope":"一時セッションの画面と日英表示"},
  "DEV-366": {"priority":8,"requires":[{"id":"DEV-364","complete":true},{"id":"DEV-365","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","会話"],"environment":"Windows・GUI","remaining":"分岐した一時セッションの文脈継承と破棄の検証","resume":"共通実行経路と画面の統合後に着手する。","scope":"分岐元の保護と一時セッションの終了"},
  "DEV-360": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"既存操作の不足に限定して一覧状態の復元と操作の簡略化を確認する","environment":"Windows・GUI","resume":"既存の設定・会話・一覧の操作を照合し、手数削減が見込める不足だけに着手する。","scope":"一覧状態・設定差分・引用と改訂・再試行・プリセット・添付の既存操作"},
  "DEV-358": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"BIZ UDゴシックとUDEV Gothicを表示領域へ組み込み、配布と表示を検証する","environment":"Windows・GUI","resume":"既存の表示設定と共有CSSに接続し、同じ画面の変更との競合を確認する。","scope":"フォント資産・ライセンス・表示設定・会話とコードの表示"},
  "DEV-357": {"priority":90,"requires":[],"parallel":false,"resources":["開発検証","測定"],"verificationResources":["Windows GUI"],"remaining":"重複実行と走査の共有を優先し、遅い検査とGUI待機の削減効果を確認する","environment":"Windows・GUI","resume":"ユーザー指示の対象に限定する。既存の測定と再利用経路で不足を確認し、製品開発を優先する。","scope":"検証実行の重複・依存解析・検出評価・GUI待機・変更影響選択"},
  "DEV-310": {"priority":8,"requires":[{"id":"DEV-292","complete":true},{"id":"DEV-295","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"共通基盤を変更せず追加できる範囲を評価する","environment":"Windows・GUI・許可済み評価環境","resume":"承認済みの範囲で先行条件の充足後に着手","scope":"3Dとその他のメディアの拡張"},
  "DEV-295": {"priority":8,"requires":[{"id":"DEV-292","complete":true},{"id":"DEV-293","complete":true}],"parallel":false,"resources":["開発検証"],"remaining":"適合モデルと取得対象を選び、共有・再利用を検証する","environment":"Windows","resume":"承認済みの範囲で先行条件の充足後に着手","scope":"モデルカタログと自動選択"},
  "DEV-294": {"priority":8,"requires":[{"id":"DEV-292","complete":true},{"id":"DEV-293","complete":true},{"id":"DEV-276","complete":true}],"parallel":false,"resources":["開発検証"],"remaining":"取得許可から検証済み環境への切替と復旧を確認する","environment":"Windows","resume":"承認済みの範囲で先行条件の充足後に着手","scope":"自動取得・導入・修復"},
  "DEV-355": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"作業手順の自動設計への表示名称刷新と回帰検証","environment":"Windows・GUI","resume":"承認済みの範囲で着手する。共有設定画面と表示文言を変更する作業との競合を確認する。","scope":"設定・ロール表示・説明文・実行状況の日本語と英語表記"},
  "DEV-356": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"共通部品のカーソル表示を操作に揃え、Windowsで回帰検証する","environment":"Windows・GUI","resume":"計画実施時に既存の共有CSSと操作範囲を照合し、同じ画面を変更する作業との競合を確認する。","scope":"共有CSS・操作対象・無効状態・ドラッグとリサイズのカーソル検証"},
  "DEV-275": {"priority":8,"requires":[{"id":"DEV-276","complete":true},{"id":"DEV-265","complete":true},{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"},{"id":"DEV-224","evidence":"固定した合成採点票"}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"実モデル複数依頼と停止・再開の実測","environment":"Windows・GUI・許可済み評価環境","resume":"複数依頼と停止・再開の実測には新しい時間・回数枠が必要。","scope":"セッション目標と目標達成モード"},
  "DEV-324": {"priority":8,"requires":[{"id":"DEV-322","complete":true},{"id":"DEV-323","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"許可済み実モデルの変更前後比較と復旧","environment":"Windows・GUI・許可済み評価環境","resume":"実モデル比較のモデル・接続先・資源・時間枠の明示許可で再開。合成比較と取消は検証済み。","scope":"実測に基づく設定の自動調整"},
  "DEV-345": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証"],"verificationResources":["Windows GUI"],"remaining":"直接回答の実モデル比較","environment":"Windows・許可済み評価環境","resume":"許可された測定枠で比較する。","scope":"両回答ロールの直接回答"},
  "DEV-328": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"完了","environment":"Windows・GUI","resume":"再評価にはCSPと配布容量の改善根拠が必要。","scope":"設定画面の試験導入と採否判断"},
  "DEV-332": {"priority":10,"requires":[],"parallel":true,"resources":["開発検証","測定"],"remaining":"完了","environment":"Windows","resume":"段階移行を採用。","scope":"試験移行と採否判断"},
  "DEV-333": {"priority":10,"requires":[{"id":"DEV-332","complete":true}],"parallel":true,"resources":["開発検証","テスト基盤"],"remaining":"型検査、差分ビルドとクリーンビルド、JSとTSのテスト検出・依存追跡を成立させる","environment":"Windows","resume":"承認済みの範囲で先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"コンパイルとテストの基盤"},
  "DEV-334": {"priority":10,"requires":[{"id":"DEV-333","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"公開契約と既存の振る舞いを維持し、Domainの型検査と関連テストを通す","environment":"Windows","resume":"承認済みの範囲で先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"Domainの型と処理"},
  "DEV-335": {"priority":10,"requires":[{"id":"DEV-334","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"入出力と失敗時の契約、実行時の入力検証を維持する","environment":"Windows","resume":"承認済みの範囲で先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"Applicationとポート"},
  "DEV-337": {"priority":10,"requires":[{"id":"DEV-333","complete":true}],"parallel":true,"resources":["開発検証","テスト基盤"],"remaining":"JSを残す箇所も含めて検出、依存選択、指紋と失敗時の全体検証への切替を確認する","environment":"Windows","resume":"承認済みの範囲で先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"テストと開発ツール"},
  "DEV-293": {"priority":8,"requires":[],"parallel":false,"resources":["開発検証"],"remaining":"メディア実行直前の容量再測定","environment":"Windows","resume":"GPU照会は承認・実施済み。メディア実行サービスと新しい測定枠の準備後に再開。","scope":"ハードウェアと容量の判定"},
  "DEV-336": {"priority":10,"requires":[{"id":"DEV-335","complete":true}],"parallel":true,"resources":["開発検証","Windows GUI"],"remaining":"IPCの実行時検証、sandbox preload、CSP、画面操作とローカル配布を確認する","environment":"Windows・GUI","resume":"承認済みの範囲で先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"ElectronとReactの型"},
  "DEV-338": {"priority":10,"requires":[{"id":"DEV-336","complete":true},{"id":"DEV-337","complete":true}],"parallel":true,"resources":["開発検証","Windows GUI","測定"],"remaining":"クリーン環境の型検査・テスト・GUI・配布を確認し基準との差を記録する","environment":"Windows・GUI","resume":"承認済みの範囲で先行条件の充足後に着手する。進捗表の残条件を確認する。","scope":"配布と最終検証"},
  "DEV-354": {"priority":9,"requires":[],"parallel":false,"resources":["開発検証","テスト基盤"],"remaining":"資料の構文・参照・明示的な識別子と依存関係の検査を補強する","environment":"Windows","resume":"計画実施の依頼範囲で既存の資料契約検査を照合し、不足する決定的な検査だけを追加する。製品開発を優先する。","scope":"資料契約テストと合成の破損例"},
  "DEV-349": {"priority":9,"requires":[],"parallel":false,"resources":["開発検証"],"verificationResources":["Windows GUI"],"remaining":"単体テストの共通準備と重複候補を整理し検出能力を比較する","environment":"Windows","resume":"承認済みの範囲で着手する。DEV-177・201の分類と既存の効率化終了条件を確認し、製品開発を優先する。","scope":"ロール実行・ワークフロー・GUI証拠・ダイアログの単体テスト"},
  "DEV-353": {"priority":4,"requires":[{"id":"DEV-351","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI","モデル評価"],"remaining":"背景メディアの手動タグ編集と自動タグ付けの再適用を検証する","environment":"Windows・GUI","resume":"DEV-351完了後、許可されたモデルと背景メディアの管理経路を確認する。","scope":"背景メディアのタグ管理・再タグ付け・自動切替設定"},
  "DEV-348": {"priority":4,"requires":[],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"関連パスの表示元を棚卸しし、既存操作を再利用して不足箇所を実装・検証する","environment":"Windows・GUI","resume":"承認済みの範囲で着手する。共有GUIの変更と検証は競合する作業と直列化する。","scope":"設定のパス欄・探索ディレクトリ・プロジェクトとセッションの既存操作メニュー"},
  "DEV-131": {"priority":9,"requires":[],"parallel":true,"resources":["測定"],"remaining":"対象外","environment":"Windows・許可済み評価環境","resume":"廃止","scope":"作業分割と並行性"},
  "DEV-276": {"priority":8,"requires":[],"parallel":false,"resources":["開発検証"],"remaining":"なし。権限の操作経路または判定規則の変更時に再検証する","environment":"Windows","resume":"新しい操作経路は共通判定に接続し、拒否・取消・監査を確認する","scope":"エージェント権限管理の共通基盤"},
  "DEV-143": {"priority":9,"requires":[{"id":"DEV-138","complete":true},{"id":"DEV-139","complete":true},{"id":"DEV-140","complete":true},{"id":"DEV-141","complete":true},{"id":"DEV-142","complete":true}],"parallel":true,"resources":["file:scripts/audit-test-waits.js","file:scripts/trace-test-waits.js","file:scripts/test-wait-trace-core.js","file:scripts/test-wait-trace-preload.js","file:tests-node/test-infrastructure/test-wait-inventory.test.js","file:tests-node/test-infrastructure/wait-trace.test.js"],"remaining":"なし。対象または検出規則の変更時に再照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"待機監査・追跡器と回帰検証。全体回帰と性能比較は DEV-136、196、197、201 完了後に実施","verificationResources":["Windows GUI","測定"],"verificationAfter":["DEV-136","DEV-196","DEV-197","DEV-201"]},
  "DEV-136": {"priority":9,"requires":[],"parallel":true,"resources":["file:scripts/test-wait-contexts.js","file:tests-node/test-infrastructure/direct-wait-review.json","file:tests-node/test-infrastructure/gui-wait-review.json","file:tests-node/test-infrastructure/process-wait-review.json"],"remaining":"なし。対象または検出規則の変更時に再照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"待機候補の文脈と分類台帳。監査全体の実行は監査変更と調整する"},
  "DEV-104": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-104 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"翻訳変更とGUI検査"},
  "DEV-105": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-105 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"利用経路と復旧の検証"},
  "DEV-120": {"priority":1,"requires":[],"parallel":true,"resources":["測定"],"remaining":"DEV-120 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"Codex利用量の測定"},
  "DEV-132": {"priority":9,"requires":[{"id":"DEV-120","complete":true}],"parallel":true,"resources":["測定"],"remaining":"DEV-132 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"文脈再利用の評価"},
  "DEV-135": {"priority":9,"requires":[{"id":"DEV-120","complete":true}],"parallel":true,"resources":["測定"],"remaining":"DEV-135 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"利用量改善の受け入れ"},
  "DEV-138": {"priority":9,"requires":[{"id":"DEV-137","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-138 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"GUI描画と遷移"},
  "DEV-139": {"priority":9,"requires":[{"id":"DEV-137","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-139 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"GUI操作と保存"},
  "DEV-140": {"priority":1,"requires":[{"id":"DEV-137","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-140 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"プロセスと通信"},
  "DEV-141": {"priority":9,"requires":[{"id":"DEV-136","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-141 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"単体テストの時間"},
  "DEV-144": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-144 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"セッション行の背景範囲"},
  "DEV-177": {"priority":9,"requires":[],"parallel":true,"resources":["テスト基盤"],"remaining":"なし。対象または検出規則の変更時に再照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"文字列検査の見直し"},
  "DEV-195": {"priority":1,"requires":[],"parallel":true,"resources":["測定"],"remaining":"DEV-195 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"ホスト検証の基準測定"},
  "DEV-196": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-196 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"GUI差分選択の縮小"},
  "DEV-197": {"priority":9,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-197 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"非表示GUIの待機調査"},
  "DEV-198": {"priority":90,"requires":[{"id":"DEV-195","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"ユーザー指定の資源制約により、GUIテストの並列実行は採用しない。","environment":"Windows・GUI","resume":"ユーザーが資源制約を明示変更した場合のみ再検討する。","scope":"非表示GUIの並列実行評価"},
  "DEV-199": {"priority":1,"requires":[{"id":"DEV-195","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-199 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"静的監査の重複削減"},
  "DEV-201": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":false,"resources":["テスト基盤"],"remaining":"DEV-200の経路別に担当検査の未対応数と変異検出の差を確認する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"重複検証とGUI責務の整理"},
  "DEV-202": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-202 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"副作用と合成データの隔離"},
  "DEV-203": {"priority":9,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"実行器別の5責務と初回失敗・異常終了の未確認数を集計する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"不安定テストと実行器の整理"},
  "DEV-204": {"priority":1,"requires":[{"id":"DEV-200","complete":true}],"parallel":true,"resources":["テスト基盤"],"remaining":"DEV-204 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"重要境界の検出能力評価"},
  "DEV-205": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-205 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"GUIパネルのぼかし・透過設定"},
  "DEV-208": {"priority":3,"requires":[{"id":"DEV-206","complete":true},{"id":"DEV-207","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"曖昧な遷移条件でRouterを使う場合と比較する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"次段階の判断"},
  "DEV-210": {"priority":3,"requires":[{"id":"DEV-208","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-210 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"段階ごとの引継ぎ"},
  "DEV-211": {"priority":3,"requires":[{"id":"DEV-206","complete":true},{"id":"DEV-207","complete":true},{"id":"DEV-208","complete":true},{"id":"DEV-209","complete":true},{"id":"DEV-210","complete":true},{"id":"DEV-224","evidence":"固定した合成採点票"},{"id":"DEV-222","evidence":"実測入出力トークンを追加"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-211 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"Core変更の比較"},
  "DEV-212": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-228","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-212 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"実行タイムライン"},
  "DEV-213": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-212","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-213 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"復旧操作"},
  "DEV-214": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-225","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-214 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"変更確認"},
  "DEV-215": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-215 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"依頼入力源"},
  "DEV-216": {"priority":4,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-222","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-216 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に着手","scope":"入力量の表示"},
  "DEV-217": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-217 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"セッション検索"},
  "DEV-218": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-218 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"初回利用案内"},
  "DEV-219": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-219 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"DEV-265完了後に再開","scope":"設定の変更確認"},
  "DEV-220": {"priority":7,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-220 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"関連箇所の取得"},
  "DEV-221": {"priority":7,"requires":[{"id":"DEV-207","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-221 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"部分差分"},
  "DEV-222": {"priority":7,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-222 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"ロール別生成予算"},
  "DEV-223": {"priority":3,"requires":[{"id":"DEV-208","complete":true},{"id":"DEV-209","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-223 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"依頼全体の予算"},
  "DEV-224": {"priority":3,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-224 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"成果の独立評価"},
  "DEV-225": {"priority":3,"requires":[{"id":"DEV-210","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-225 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"根拠の由来"},
  "DEV-226": {"priority":3,"requires":[{"id":"DEV-208","evidence":"静的・動的遷移の許可先と定義を実行前に検査"}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-226 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"確認質問"},
  "DEV-228": {"priority":3,"requires":[{"id":"DEV-206","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-228 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"段階別時間"},
  "DEV-229": {"priority":7,"requires":[{"id":"DEV-208","complete":true},{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-229 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"観測に基づく行動"},
  "DEV-230": {"priority":7,"requires":[{"id":"DEV-220","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-230 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"影響追跡"},
  "DEV-231": {"priority":7,"requires":[{"id":"DEV-230","complete":true}],"parallel":true,"resources":["開発検証"],"remaining":"DEV-231 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"検証選択"},
  "DEV-232": {"priority":7,"requires":[{"id":"DEV-207","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-232 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"構造化出力"},
  "DEV-235": {"priority":8,"requires":[],"parallel":true,"resources":["開発検証"],"remaining":"DEV-235 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"実行前確認"},
  "DEV-237": {"priority":8,"requires":[{"id":"DEV-209","complete":true},{"id":"DEV-225","complete":true}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-237 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"検証済み手順の再利用"},
  "DEV-238": {"priority":8,"requires":[{"id":"DEV-229","evidence":"逐次合成評価を追加"},{"id":"DEV-223","evidence":"呼出し数・生成量・経過時間の任意制限を追加"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-238 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"仮説比較"},
  "DEV-239": {"priority":8,"requires":[{"id":"DEV-224","evidence":"固定した合成採点票"},{"id":"DEV-231","evidence":"合成関数の変異4例"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-239 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"反例生成"},
  "DEV-240": {"priority":8,"requires":[{"id":"DEV-224","evidence":"固定した合成採点票"},{"id":"DEV-226","evidence":"合成モデル応答"}],"parallel":true,"resources":["モデル評価"],"remaining":"DEV-240 の進捗表と受け入れ条件を照合する","environment":"Windows・許可済み評価環境","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"確信度の校正"},
  "DEV-256": {"priority":2,"requires":[],"parallel":false,"resources":["Windows GUI"],"remaining":"取得許可を確認し、依存物の準備後にオフラインでの画面開発・ビルド、配布起動、保存互換性と性能を検証する","environment":"Windows・GUI","resume":"取得許可が未確認なら外部取得を行わず独立した作業を進める","scope":"Vite導入の評価"},
  "DEV-257": {"priority":5,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-257 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"承認済み","scope":"Web版の会話閲覧"},
  "DEV-258": {"priority":5,"requires":[{"id":"DEV-265","complete":true},{"id":"DEV-257","complete":true},{"id":"DEV-264","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-258 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"承認済み","scope":"Web版の依頼実行"},
  "DEV-259": {"priority":2,"requires":[{"id":"DEV-256","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-259 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"Reactの段階導入"},
  "DEV-260": {"priority":2,"requires":[{"id":"DEV-259","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-260 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"共通操作部品"},
  "DEV-261": {"priority":2,"requires":[{"id":"DEV-260","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-261 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"一覧の移行"},
  "DEV-262": {"priority":2,"requires":[{"id":"DEV-260","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-262 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"設定画面の移行"},
  "DEV-263": {"priority":2,"requires":[{"id":"DEV-261","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-263 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"会話表示の移行"},
  "DEV-264": {"priority":2,"requires":[{"id":"DEV-263","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-264 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"入力と順番待ちの移行"},
  "DEV-265": {"priority":2,"requires":[{"id":"DEV-262","complete":true},{"id":"DEV-264","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"DEV-265 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"旧描画の撤去"},
  "DEV-267": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"なし","environment":"Windows・GUI","resume":"受け入れ条件に影響する変更時に対象検証を再実行","scope":"構造化状態の設定とセッション管理"},
  "DEV-319": {"priority":8,"requires":[{"id":"DEV-219","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"DEV-319 の進捗表と受け入れ条件を照合する","environment":"Windows・GUI","resume":"Windows通常・リンク・GUI・可視・配布スモーク成功","scope":"設定の検索と参照"},
  "DEV-326": {"priority":0,"requires":[{"id":"DEV-325","complete":true}],"parallel":false,"resources":["会話","ワークフロー"],"remaining":"再生成の途中表示、折りたたみ、変更ファイル操作を確認する","environment":"Windows","resume":"会話表示とファイル操作の検証を確認する","scope":"再生成の途中表示と変更ファイル操作"},
  "DEV-325": {"priority":0,"requires":[],"parallel":false,"resources":["会話","ワークフロー"],"remaining":"再生成時のCore選択と生成中の工程表示を検証する","environment":"Windows","resume":"回答候補と進捗の回帰を確認する","scope":"回答生成の進捗と再生成"},
  "DEV-266": {"priority":0,"requires":[],"parallel":true,"resources":["計画選択"],"remaining":"DEV-266 の進捗表と受け入れ条件を照合する","environment":"Windows","resume":"先行条件を満たし、進捗表の残条件を再確認する","scope":"依存関係に基づく作業の自動選択"}
,
  "DEV-320": {"priority":8,"requires":[{"id":"DEV-319","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"実DOMで変更・初期化・履歴復元と配布表示を検証する","environment":"Windows・GUI","resume":"GUI検証環境で残条件を確認する","scope":"会話からの設定変更と復元"}
}
```


<a id="dev-321"></a>
### DEV-321 設定操作の権限と自動適用

完了。明示された表示設定の直接指示だけを認識し、事前許可がある場合だけ適用する。確認・拒否、適用直前の権限再照合、競合時の復元拒否を関連テストで確認した。外部接続・起動設定・権限・秘密情報は会話の汎用変更から除外し、専用画面に限定した。生成設定の変更案は本人の確認を経て保存する。Windows実DOMで表示設定の適用と復元を確認した。

受け入れ条件

| 作業 | 受け入れ条件 |
| --- | --- |
| DEV-321 設定操作の権限と自動適用 | DEV-276の実効権限を適用直前に照合し、事前許可と明示指示が揃った低リスクの表示・操作設定だけ確認を省略できる。生成・モデル・ワークフロー変更は影響を提示して確認し、実行中の処理に遡及させない。起動設定・外部接続は専用確認、権限変更はDEV-277の専用画面で本人が確定する。秘密情報は本人の直接入力に限る。 |

選択条件

```json
{
  "DEV-321": {"priority":8,"requires":[{"id":"DEV-320","complete":true},{"id":"DEV-276","complete":true},{"id":"DEV-277","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"操作別の権限、専用確認、事前許可の失効と自己昇格の防止を検証する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"設定操作の権限と自動適用"}
}
```

<a id="dev-322"></a>
### DEV-322 設定の適用範囲と一時変更

完了。生成設定を依頼・セッション・プロジェクト・全体の順で解決し、設定元を表示する。依頼値は送信時に消費し永続化しない。範囲外の項目と上限の矛盾を拒否し、保存競合時は既存値を保持する。関連テストとWindows実DOMで範囲別の保存・解除・復元を確認した。

受け入れ条件

| 作業 | 受け入れ条件 |
| --- | --- |
| DEV-322 設定の適用範囲と一時変更 | 対応項目では今回の依頼、セッション、プロジェクト、全体の順で最も限定された明示値を使い、上位の制限を守る。設定元と有効期間を表示し、未対応の範囲を全体へ広げない。終了・取消・異常終了後は期限切れの値を使わず、別セッションや永続設定に漏らさない。 |

選択条件

```json
{
  "DEV-322": {"priority":8,"requires":[{"id":"DEV-321","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"依頼・セッション・プロジェクト・全体の実効値と解除を検証する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"設定の適用範囲と一時変更"}
}
```

両項目の最終検証は Windows x64 の通常4,553成功・7スキップ、リンク7成功、GUI 1,484成功、非表示・表示あり・配布版GUI成功。Electron 45.6.1の配布ビルドが成功した。ログは `runtime/all-current38.log`、`runtime/links-current38.log`、`runtime/ui-current38.log`、`runtime/visible-current38.log`、`runtime/package-current38.log`、`runtime/packaged-current38.log`。


<a id="dev-281"></a>
### DEV-281 操作と画面の棚卸し

完了。`UI_OPERATION_CONTRACTS.json` の58契約を照合した。設定12、プロジェクト11、会話15、ダイアログ2、メニュー8、入力10。入口、条件、対象、権限、保存、取消、代替経路を対応付けた。静的な共有検査の候補は操作の統合判断と区別する。

Windows x64実DOMの測定では、表示操作数は通常時にプロジェクト4、セッション2、会話5、入力10、実行中に3・2・6・6、失敗時に3・2・10・11、承認待ちに3・2・23・11と確認した。設定は閉じた状態で0、承認画面は承認待ちで1。設定開閉・タブ切替・対象メニュー表示は約56〜63 ms、入力は2操作で約109 ms、会話編集取消は3操作で約187 ms。単一環境の合成測定であり性能保証には用いない。

GUI単体1,473件、非表示検証、Windows Sandbox実表示422項目、Windows x64標準配布ビルドと独立配布スモーク422項目が成功した。下書き復元を伴う測定の回帰を修正し、測定出力の完全性を実表示で確認した。

受け入れ条件

| 作業 | 受け入れ条件 |
| --- | --- |
| DEV-281 操作と画面の棚卸し | 各操作の入口、条件、対象、権限、保存、取消、代替経路を整理し、状態別の項目数、常用操作の手数と表示時間を測定する。 |

選択条件

```json
{
  "DEV-281": {"priority":4,"requires":[{"id":"DEV-265","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"状態別の項目数・操作手数・表示時間をGUIで測定する","environment":"Windows・GUI","resume":"残る実表示と操作契約の照合後に完了する","scope":"操作と画面の棚卸し"}
}
```

<a id="dev-277"></a>
### DEV-277 エージェント権限の設定と承認画面

完了。全体・プロジェクト・セッションの権限設定、実効値、プリセット、承認、取消、監査、会話からの変更提案を実装した。対象別設定と固定制約を維持し、利用者の確定前に変更を保存しない。

Windowsの機能別GUI検証、実表示、標準配布版で、提案取消、承認レビュー取消・承認・拒否・取消、セッション切替中の対象隔離、上位設定のロックと失効後の再実行拒否を確認した。通常4,521成功・7スキップ、リンク専用7成功。GUI単体1,477成功。通常権限の非表示Electron起動は失敗し、別途許可された非表示スモークは成功した。Windows x64配布ビルドと配布スモークが成功した。

#### 当初の受け入れ条件 エージェント権限の設定と承認画面

DEV-276の判定結果を共通画面で表示する。全体設定、プロジェクトとセッションのメニュー、会話入力欄から対象を確認して操作できるようにする。

1. 操作ごとの設定値、実効権限、設定元、ロック、対象別例外を表示し、検索、変更項目の絞り込み、継承への復帰、初期化を提供する。会話専用・読み取り専用・慎重・標準・自律作業・フルアクセス・カスタムを用意し、独自プリセットを作成・編集・複製できる。どのプリセットでも固定制約とロックを守る。
2. 実行時に操作、対象、理由、設定元、承認範囲と期限を提示する。単発承認から許可範囲を自動で広げない。監査履歴から承認を確認・取り消せる。
3. 会話による権限変更は対象階層と変更前後の差分を提示し、利用者が専用画面で確定した場合だけ保存する。確認質問への回答、外部資料、自動依頼を承認に転用しない。

Windowsの実DOMで各入口から保存・再読込・実行結果まで検証する。上位設定の変更、セッション切替中の承認、提案の取消、失効後の再実行、共有部品と配布版の回帰を確認する。

<a id="dev-283"></a>
### DEV-283 コンテキストメニューの再編

完了。セッションの第1階層を8項目、プロジェクトを7項目に整理した。分類、会話、設定、ライブラリの操作を関連するメニューにまとめ、削除は末尾に区切った。会話には発言者と状態に応じて分岐、編集、再生成、詳細を表示する。既存操作と対象の照合を維持した。

Windows x64のGUI単体1,477件と非表示スモークが成功した。通常の `test:ui` は非表示Electronの起動コード2147483651で失敗したため、非表示スモークを別途許可された実行環境で再実行し成功した。Windows Sandboxの実表示と配布版スモーク、Electron 45.6.1の標準配布ビルドが成功した。実表示では588操作の現行操作未確認が0件だった。最小画面の分類領域、入れ子のキーボード操作、日英表示と200%表示を確認した。

受け入れ条件

| 作業 | 受け入れ条件 |
| --- | --- |
| DEV-283 コンテキストメニューの再編 | セッションとプロジェクトの第1階層を短縮し、既存操作、対象の確認、取消と会話の状態別操作への到達性を維持する。 |

選択条件

```json
{
  "DEV-283": {"priority":4,"requires":[{"id":"DEV-282","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"第1階層を短縮し、既存操作への到達性を確認する","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"コンテキストメニューの再編"}
}
```

<a id="dev-282"></a>
### DEV-282 共通操作定義とメニュー

完了。プロジェクト、セッション、会話の操作に識別子、表示名、アイコン、対象、利用条件、確認区分とショートカットの項目を持たせた。操作時に対象と利用条件を照合し、古い行や切替済み会話からの実行を拒否する。会話の「…」と右クリックは同じメニューを開く。既存の保存・確認処理を維持した。

Windows x64でGUI単体1,475件と非表示検証が成功した。実表示と配布版の各422項目で、右クリックと「…」の一致、矢印移動、子メニューへの移動と戻り、Escapeとフォーカス復帰を確認した。既存の画面端・拡大時の配置検証も成功した。標準配布ビルドが成功した。

受け入れ条件

| 作業 | 受け入れ条件 |
| --- | --- |
| DEV-282 共通操作定義とメニュー | 同じ対象の操作を共通定義で扱い、入口・配置・キーボード・フォーカス復帰と対象切替後の拒否を検証する。 |

選択条件

```json
{
  "DEV-282": {"priority":4,"requires":[{"id":"DEV-281","complete":true}],"parallel":false,"resources":["Windows GUI"],"remaining":"複数の入口で対象・権限・実行結果を一致させる","environment":"Windows・GUI","resume":"実施承認と先行条件の充足後に着手","scope":"共通操作定義とメニュー"}
}
```

## 完了した計画の詳細

従来計画は終了。対象外9領域を分母から除くため、当時の完了率は1/1（100%）。対象外は9/10領域であり、従来の受け入れ条件を満たしたことを意味しない。

<a id="plan-detail--追加案の実施記録"></a>
### 追加案の実施記録

Windows x64でGit一覧取得を3回比較した。取得11回から2回へ集約し、対象一覧は全回一致した。経過時間は491・378・470 msから83・78・71 msとなった。CPU時間は親Nodeプロセスのみの値で、Git子プロセスを含まない。

通常報告の遅いケース識別は上位20件の候補に限定した。合成5,000件でハッシュ生成は5,000回から105回となり、上位の識別子と順序は回帰テストで照合した。経過時間は7〜14 msから1〜2 msだった。短時間のCPU・RSS差は測定精度上未確定である。

Windows x64の通常suiteは3,212件成功・5件スキップ、リンクsuiteは5件成功した。GUI単体6suiteは成功した。通常権限の非表示GUIは起動時に失敗し、許可済み環境での実行は操作監査の `media-transcription-language-search` に操作証跡がなく失敗した。実行時間は222,764 msだった。DEV-041とDEV-049の受け入れ時に入力操作と状態の証跡を確認して再検証する。


<a id="plan-detail--dev-031038の検証記録"></a>
## DEV-031〜038の検証記録

2026-12-19のWindows x64で、台帳392件の照合は変更前1,314・1,241 ms、変更後220・179 msとなり、対応365件で一致した。CPU時間は変更前1,359・1,266 ms、変更後281・219 ms、読込回数は各1,244回から285回となった。RSSは終了時点の値であり、最大使用量は未確定である。

カタログ検査733件は変更前4,053 ms、変更後62 msで、CPU時間は4,219 msから63 msとなった。終了時RSSは約76.3 MBから76.5 MBであり、単回測定の差を資源増加の確証とはしない。共有環境の負荷を完全には統制できていない。

Electron Nodeの変更指定では524ファイル中144ファイルを選択し、852件成功した。全件実行と非表示GUIは先行検証で成功した。最終通常suiteはGUI描画・委譲操作・言語選択の既存変更に伴う契約不一致で失敗したため、総合受け入れは保留する。リンクsuiteは5件成功した。GUI変更の整合後に通常suite、必要なGUI検証、条件を揃えた比較を再実行する。


<a id="plan-detail--dev-050-の比較結果"></a>
### DEV-050 の比較結果

2026-12-20、Windows x64、KoboldCpp 1.125.1 で比較した。実行ファイルのSHA-256は `7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9`、モデルのSHA-256は `a4c4177f9fd7e3f56522675afb742f079a53f9226195b7db5e9888c872f053da`。同一実行ファイルの版は所有プロセスのAPIから別途取得した。seed 42、context 8192、max tokens 2048、temperature 1、top_p 0.95、top_k 64、再試行上限1、ウォームアップ0。候補のCoreのみ max tokens 1024、temperature 0.1、top_p 1、ペナルティ0を適用した。

| 集合と方式 | 生提案一致 | 正規化後一致 | 完走 | 検証拒否 | 経過 ms | 入力／出力トークン |
|---|---:|---:|---:|---:|---:|---:|
| 開発・現行 | 8/8 | 8/8 | 8/8 | 1 | 196582 | 56123 / 8597 |
| 開発・候補 | 7/8 | 7/8 | 7/8 | 2 | 343012 | 83639 / 13570 |
| 保留・現行 | 9/12 | 9/12 | 12/12 | 2 | 289414 | 89828 / 12088 |
| 保留・候補 | 9/12 | 9/12 | 10/12 | 5 | 337499 | 94374 / 14165 |

トークンは記録された全ロールと命名の合計。記録された終了理由は全件 `stop`。保留集合の候補で報告参照の不一致が発生した。候補は採用を保留し、製品では保存済み設定をCoreにも適用する。少数の合成例による結果であり、一般的な成功率を示さない。

計測JSONは `runtime/koboldcpp/measurements/` に保存した。開発集合のSHA-256は `401db09af9fa2a4d5f8e7cd8b9ce543a626ce8b2a78f26c7bc6316b11b45c83f`、保留集合は `0506d0b239c114cc1b9158fc2e97b782ec0eabfcc86099c0e6671dd314d9e65c`。実行記録の識別子は順に `b84d89d2-ff55-439b-b3a2-7185deec0929`、`368908e0-cf4f-43f9-8123-f53b9349e3d1`、`f121abc6-e3ff-4825-9b74-9056287a8aad`、`9ac3e0a2-b8a5-4e6c-b7ab-3973d907c0e6`。


<a id="plan-detail--dev-050082dev-100の受け入れ記録"></a>
## DEV-050〜082・DEV-100の受け入れ記録

2026-12-20、Windows x64、Node.js 22.15.0、Electron 45.6.1で検証した。通常suiteは3,259件成功、リンク専用5件成功。通常suiteの5件はリンク専用へ分離した。GUI単体と非表示Electron、表示あり日英GUIの418検査、配布版の418検査が成功した。

実行記録は `runtime/test-all-final.log`、`runtime/test-links-final.log`、`runtime/test-ui-final.log`、`runtime/smoke-visible-audit.log`、`runtime/smoke-packaged-final.log`。Windows x64配布ビルドは `dist/electron-windows-x64/Ataraxia-win32-x64` に作成した。ビルド記録は `runtime/package-desktop-final.log`。配布版で実行資産、診断、ユーザーモデルの非同梱も確認した。

DEV-050は候補を評価し、完走数の低下を根拠に製品への採用を保留して評価作業を完了した。比較結果は前掲のとおり。DEV-099の性能比較と清掃の結果は GUI高速化の検証記録に示す。


<a id="plan-detail--gui高速化の検証記録"></a>
### GUI高速化の検証記録

DEV-083〜098の実施内容は上表に記録した。並列数や資源制限は変更していない。固定待機のうち録音時間など意味を持つ待機は残し、保存・描画・スクロールは実際の状態を確認する。操作監査の可視性と矩形の共有は一回の監査内に限定し、次回は再探索する。英語表示は起動時の設定に依存するため別起動を維持した。直近の現行GUI記録では全体77,798 msのうち段階計測が73,080 msで、差の4,718 msには起動・英語表示・清掃等を含む。英語表示単独の所要時間は分離できていない。

Windows x64、Node.js 22.15.0、Electron 45.6.1、i9-9900K、論理16 CPUで、現行の指紋 `5931cbf3da28bee0f250c68ef5998bfda968ef5d816b2ee06e8db17a32cd9782` を使用した。各suiteはウォームアップ1回の後に逐次2回測定した。開始時と終了時の指紋一致を確認した。OS全体の混雑率を併記し、他処理の影響を排除できないものとして扱う。結果の詳細は `runtime/test-performance/` に保存した。

| suite | 時間の範囲 | 時間中央値 | CPU中央値 | 最大作業セット中央値 | 読取／書込中央値 | OS混雑率 |
|---|---|---|---|---|---|---|
| 通常 | 12.104〜13.993秒 | 13.049秒 | 96.891秒 | 880 MiB | 408.652／6.017 MB | 83.2〜90.7% |
| リンク | 2.311〜2.463秒 | 2.387秒 | 3.477秒 | 217 MiB | 32.352／5.853 MB | 60.6〜72.2% |
| GUI | 85.812〜87.682秒 | 86.747秒 | 45.227秒 | 751 MiB | 367.788／24.783 MB | 23.0〜26.0% |

通常3,259件成功・5件スキップ、リンク5件成功、GUI全件成功を確認した。Windows x64の `npm run package:desktop` は標準出力先で成功した。配布スモークも成功し、418件のGUI検査と診断を確認した。配布から `node_modules/.cache` を除外する回帰テストを追加し、アーカイブに検証複製が含まれないことを確認した。変更前の単発GUI時間約140秒との比較は環境と対象が異なる参考値であり、厳密な改善率や資源削減率は未確定である。

検証複製は所有マーカー、実パス、再解析ポイントの不在を確認し、通常削除で清掃した。途中の指紋不一致の計測は採用していない。今後も比較可能な環境の記録を蓄積し、混雑率や欠測を確認してから回帰を判定する。

2026-12-20の追加測定では、同じ現行指紋で通常・リンク・GUIを各2回実行し、すべて成功した。時間中央値は順に9.414秒、3.781秒、86.260秒、CPU中央値は83.891秒、3.578秒、45.750秒だった。最大作業セット中央値は878 MiB、249 MiB、750 MiB、読取／書込中央値は408.652／6.016 MB、32.318／5.853 MB、374.168／24.820 MBだった。OS混雑率は79.1〜79.3%、77.6〜81.6%、19.1〜21.7%だった。詳細は `runtime/profile-regular-final.log`、`runtime/profile-links-final.log`、`runtime/profile-ui-final.log` に保存した。過去の検証複製が所定の場所に存在しないことも確認した。異なる指紋の過去測定とは厳密な回帰比較を行っていない。


<a id="plan-detail--利用量と出力の実施記録"></a>
### 利用量と出力の実施記録

DEV-170 の検証分担では、`test:ui` の非表示ElectronでDOMイベント、IPC、配置、アクセシビリティを確認する。`smoke:electron` は実ウィンドウの起動、表示、フォーカス、入力を含む。`smoke:packaged-electron` は配布実行ファイルと収録資産を含む経路を確認する。各経路の成功を個別に記録し、非表示の成功で表示・配布の実施を省略しない。

DEV-176 のWindows受け入れ対応を次に示す。配布版は `ATARAXIA_PACKAGED_APP_PATH` で同じ表示スモークを実行する。両方の成功を確認した。

| 機能 | 共通の表示検査 | 配布固有の確認 |
|---|---|---|
| 起動・設定 | 保存設定、空Project、再起動、初期化 | 実行ファイル起動、資産と実行依存の収録 |
| セッション・会話 | 要約、検索取消、分岐、文脈除外と復元の保存読戻し | 配布IPCからの保存と読戻し |
| GUI・翻訳 | 配置、アクセシビリティ、英語表示、操作結果 | asar収録、配布画面の実表示 |
| 診断 | 起動失敗ログ、ワークフロー診断 | 配布版診断バンドルと診断実行 |
| 配布境界 | ソース側の契約テスト | ライセンス収録、ユーザーモデル・開発ツール除外、標準配布指紋 |

DEV-175 の `node scripts/verify-desktop-package.js` は標準配布先の実パスとWindows x64 GUI形式を確認し、対象ソース・翻訳・資産をasarの内容と照合する。設定テスト順の変更後にWindowsで472ファイルが一致した。配布スモークは418検査で成功した。実行ファイルSHA-256は `fbb615d0ff5949a9bc6670794302cb47da643e7c500659831c091cad4f229c7a`、asarは `7c12990b9ba351a48e442f8bac4caf694ed72e56361701c1ffa2152e568c093d` だった。検証器は依存パッケージ全体の同一性を保証しないため配布スモークを維持する。

DEV-163 の四隅検査でSessionメニューに共有CSSの上余白が加算されることを検出した。固定座標配置時の余白をゼロに修正した。Windows通常3,365成功・5スキップ、リンク専用5成功、GUI全件、表示・配布スモークが成功した。Windows x64、Electron 45.6.1の標準配布物を更新した。非表示GUI記録は `runtime/test-performance/run-f351eaa1-d9cd-42bf-856e-d0f29adc3fcb.json`。

2026-12-20 08:41 UTCにCodexの読み取り専用利用枠から7日間の使用率4%を確認した。先行観測も4%で、丸めと他作業の影響があるため節約量は算定できない。同じGoalの累積トークンは1,010,399から1,029,075へ増加した。差分18,676は観測間のGoal全体の使用量であり、個別変更の比較値には使わない。共有枠の差分計算は期間・リセット時刻が一致する場合に限り、百分率ポイントで返す。実課題の反復比較と品質確認は残る。

DEV-157 は `test:ui:changed` の機能を絞れた場合だけ純粋テスト再利用を有効にする。監査済みファイル、依存、実行環境、規則の指紋を照合する。合成GUI suiteの初回は1件実行、2回目は1件再利用した。全GUI実行は再利用を無効にし、非表示Electronまで成功した。Windows通常3,355成功・5スキップ、リンク専用5成功を確認した。

DEV-127 は会話時刻の製品ファイルとテストファイルを別々に指定した場合と、一括指定した場合をWindowsで比較した。個別は143＋1ファイル、一括は143ファイルで全件成功した。選択時間は個別855＋825 ms、一括861 msだった。単一試行の観測であり、Codex利用量や手戻り削減率は算定していない。

DEV-124、173 は合成変更10例を照合した。共有CSS、翻訳、IPC、削除、動的読み込み、未知変更は全553ファイルへ戻った。CSSのダイアログ配置検査の対応漏れを追加した。共有判定は共有資源と直接の製品参照が複数あるモジュールを対象とする。Windows通常3,353成功・5スキップ、リンク専用5成功を確認した。

DEV-122、128 のGUI検証は段階ごとの終了状態と時間を出力し、非表示検証の記録先、環境、画面ソース指紋を関連付ける。画面ソース指紋は `src/electron`、`assets/ui-icons`、`locales` と画面設計資料を対象とする。全製品依存や実表示の品質は保証しない。Windows通常3,341成功・5スキップ、リンク専用5成功、GUI通常1,114成功と非表示Electron成功を確認した。非表示記録は `runtime/test-performance/run-57fd2b68-6aec-4fe5-85d8-337382acf6e0.json` で、実行前後の画面指紋が一致した。GUI非表示段階は91,559 msだった。

DEV-125 の差分実行では、同じ会話時刻表示の変更指定を2回実行した。143ファイル・879件のうち、2回目は監査済み1ファイル・2件だけを再利用した。明示全件では再利用を行わず、3,341成功・5スキップだった。非表示GUI実行器変更後に固定ローダーの監査指紋を再照合し、未知ローダー0件を確認した。

DEV-129 は共通指示に重複するスキル組み合わせ例を除去し、選択表と共通規則を維持した。旧見出しへの依存で資料テストが失敗したため、各スキルへの参照と共通手順の規則を直接検査するよう修正した。資料契約と再利用の限定テスト34件が成功した。

DEV-130 は進捗スクリプトの状態別件数を正本の表と照合した。資料テストの実失敗を要約した際は対象位置を取得でき、旧見出しへの依存を手動調査で確認した。分類不能な例外を原因確定には使わない。GUI段階の欠測・失敗も要約テストで確認した。

DEV-172 の照合ではGUIの210ファイルが通常全件553ファイルに含まれた。配色検査関数の構造を文字列として検査する1件を監査し、差分実行2回目に限り再利用した。テスト・依存の内容変更と失敗記録では再利用しないことを試験した。GUI受け入れでは全GUI検証を引き続き実行する。再利用対象1件の時間短縮効果は未測定である。

DEV-187 は親NodeプロセスのCPU時間とファイル操作数の差分、RSSと空きメモリの端点、システムCPU稼働比率、期限切れを記録する。Windows通常、非表示、表示GUIはそれぞれ12,264、91,353、144,015 msで成功した。記録IDは順に `81130d4a-c806-44b4-8653-d6b47a859a86`、`48117687-4b74-4763-a919-cc0d2daf4d7d`、`1ec91c14-4000-4292-b01e-7833001017e7`。システム負荷は他プロセスを含み、個別の外部負荷や子プロセスの資源量は特定できない。I/O値はOS提供の操作数で、取得不能時はnullとする。

DEV-158 は非表示Electronで実アクセシビリティツリー取得、合成セッションのIPCハンドラー、画面取得を個別に計測する。記録 `runtime/test-performance/run-facc8de9-f6b8-41bf-bd35-2cb299e29251.json` は順に2回・70 ms、3回・11 ms、1回・29 msで失敗0。IPC値は代表ハンドラーの処理時間で、通信往復全体は含まない。共有ホバーは既存の描画・デバッガー・観測時間を利用する。Windows通常3,345成功・5スキップ、リンク専用5成功、GUI通常・非表示・表示・配布スモークが成功した。Windows x64、Electron 45.6.1の配布ビルドを標準出力先に更新した。

DEV-183 の `node scripts/evaluate-session-search-scale.js` は合成検索を10、100、1,000件で各3回逐次実行する。Windowsの読取数は各規模で10、100、1,000、一致数は5、50、500だった。時間中央値は0.174、0.284、2.135 ms。ヒープとRSSは各試行の端点を出力する。実ストレージやGUI描画の時間は含まず、GCによる変動がある。

DEV-182 のWindows表示GUI記録 `aa0fa7df-df9e-4c29-b5ff-af7436f73b57` では、プロジェクト52、会話127、設定221、ダイアログ228、メニュー345対象を測定した。設定の70件は同一DOM要素の再観測だった。各領域は矩形変化0、復元成功。時間は順に466、1,151、1,747、8,726、11,257 msだった。DOM要素の一致は画面状態や検査内容の一致を保証しないため、検査は維持する。途中失敗時に結果が返らない領域の件数は欠測となる。Windows x64配布ビルドと配布スモークは成功した。

DEV-184、185 は作業ツリーのCSSやRendererを変更せず、メモリ内の合成変異で検証した。共有アイコン枠の変更は代表規則と全CSS規則で検出した。プロジェクト誤配送とセッションID誤配送を実Rendererの合成操作へ注入し、選択先照合で検出した。プロジェクトだけの代表照合ではID誤配送を見逃すため、ID照合を全件側に残す。GUI全体の変異検出能力はこの2例から保証しない。

DEV-181 は `tests-node/EVIDENCE_RETENTION.md` に検証段階と追加監査の条件を整理した。コマンドの存在、全件実行、許可拒否時の停止、非表示検証で表示検証を代替しないことを資料契約テストで確認した。

DEV-126 は実Nodeの例外を既知コード、テスト位置、作業ツリー内のスタック位置で集約する。未知コードと本文は要約に含めない。分類は原因調査の手掛かりとし、自動再試行しない。失敗fixtureの assertion・モジュール解決失敗、独立失敗、上限、未知例外を検証した。実際の対応表登録漏れは対象テストの原因を確認して修正し、限定検証後にWindows通常3,339成功・5スキップ、リンク専用5成功を確認した。

DEV-123 は `scripts/development-checkpoint.js` で対象ファイル、計画状態と関連記述、環境、既存証拠を照合する。実行時の製品ソースも照合する場合は、テスト実行時に `--evidence-file src/domain/example.js` を指定する。複数指定でき、共通の規則・実行器の指紋も記録する。例として `node tests-node/run-test-and-prune.js --changed-path src/domain/session-search-query.js --evidence-file src/domain/session-search-query.js` を実行し、得られた記録IDと対象テストを引き継ぎに指定した。Windowsで791件成功し、テスト・製品ソース・環境の照合が一致した。計画の同一状態での条件変更、証拠欠測、失敗は再確認とする。旧形式の引き継ぎと保持期限で消えた記録は再取得する。

2026-12-20のWindows x64検証は通常3,333成功・5スキップ、リンク専用5成功、GUIの6通常suiteと非表示Electronが成功した。指定テストの部分実行、指紋不一致、計画状態変更、失敗証拠の再確認を合成テストで確認した。

DEV-128 のNode実行器はテスト定義と実行規則の指紋を実行前後に照合し、性能記録へ保存する。要約には環境、指紋、記録先、対象ファイル数を含める。指紋の欠測・不一致は検証失敗とする。製品依存全体の同一性や成功再利用は保証しない。対象なし・全件スキップも要約では検証済みにしない。Windows通常3,331成功・5スキップ、リンク専用5成功を確認した。GUI経路は6通常suiteと非表示Electronが成功した。

DEV-121 は `scripts/find-development-context.js` で正本ID、明示資料の検索、見出し、行範囲を取得する。実パスと対象範囲を確認し、件数・行長の上限と省略数を示す。REQ-014、POL-018、KNW-001、DEV-121、MIG-01 の定義を照合した。2026-12-20の測定では5資料371,086バイトに対し、各2一致までの出力は2,462バイトだった。トークン数と利用枠の実測値は得られていない。
 識別子や明示行範囲の長い条件を読む場合は `--full-lines` を指定する。各行4,096文字を超える場合は省略を通知する。

参照コマンドの3テストとWindows通常suite 3,327成功・5スキップ、リンク専用5成功を確認した。初回の全件検証でファイル読取境界の検証先登録が不足していたため、登録と指紋を更新して再検証した。

2026-12-20の追加検証ではWindows通常suite 3,323成功・5スキップ、リンク専用5成功を確認した。削除時の全件復帰、独立したTAP失敗の保持、進捗の限定表示、反復測定の合成ケースを検証した。資料契約の初回失敗は参照資料の更新途中に発生し、更新後の単独検証と全件検証が成功した。

反復比較では `baseline_trials` と `candidate_trials` に各試行の記録配列を指定する。各側3試行以上で条件と検証結果を照合し、中央値、90百分位、最小・最大値を出力する。欠測した指標はnullにする。合成試験の成功を実利用量の節約実績には算入しない。

DEV-120 の比較器 `scripts/development-work-measurement.js` は標準入力のJSONにある `baseline` と `candidate` を比較する。各記録には `case_id`、条件識別子 `conditions`、検証名と真偽値の `checks`、`metrics` の `elapsed_ms`、`tool_calls`、`output_bytes`、`retries` を指定する。欠測は省略またはnullにする。`usage` は取得できた場合だけ出典 `goal_tokens` または `account_quota` と `value` を記す。利用量の出典と測定期間・単位を条件識別子に反映する。Goalのトークン数はアカウント全体の利用枠を表さない。条件・検証範囲・成功状態が一致しないケースは比較対象外とする。実課題の測定と採否判断は未実施である。

DEV-122、128 の `scripts/summarize-development-test-output.js` は標準入力または `--file` で受けた実行器出力から件数、失敗、時間を要約する。終了コードは成功0、失敗1、情報不足2とする。PowerShellでは実行結果と元の終了コードを保持してから要約へ渡す。詳細診断には実行器が保存した証拠を参照する。要約だけで必須検証の実施範囲を判断しない。

Windowsの通常suiteは3306件中3301成功、5スキップ、リンク専用は5件成功を確認した。通常suiteは新規境界の検証先登録前に一度失敗し、登録後に成功した。比較器追加後の通常suiteは3310件中3305成功、5スキップ、リンク専用は5件成功だった。その後GUI時間記録を追加し、表示・非表示・配布スモークとWindows x64配布ビルドを確認した。最終の通常suiteは3312件中3307成功、5スキップ、リンク専用は5件成功。非表示GUIは通常環境で起動失敗し、許可済みの昇格実行で成功した。


<a id="plan-detail--dev-188-agentsmdと専用スキルの整理"></a>
## DEV-188 AGENTS.mdと専用スキルの整理

- 状態: 完了
- 対象: 承認された案-01〜案-06。共通指示を整理し、GUI・検証・資料・引き継ぎの手順をプロジェクト専用スキルへ分離する。
- 対象外: 製品動作、要求・設計方針の変更、ユーザー全体のスキルの変更。
- 依存関係: 共通の承認境界と正本参照を保持した上で、各スキルの適用条件と参照を整える。
- 受け入れ条件: 共通制約が常時参照でき、4スキルが対象作業と対象外を区別し、移動した詳細へ到達できる。
- 検証: スキル検証器、資料契約、Windows通常suiteと必要なリンク専用suite、差分検査。
- 停止条件: 要求・設計方針の変更や権限境界の拡大が必要になった場合は該当範囲を停止する。

- 結果: 共通の承認境界と正本をルートに保持し、GUI・検証・資料・再開の詳細を4スキルへ分離した。docs/AGENTS.mdの重複を削減し、棚卸し分類と資料契約を更新した。
- 検証結果: Windows x64の通常suiteは3,312成功・5スキップ、リンク専用は5成功。資料契約24件成功。初回の通常suiteでGUI翻訳テストと指示文の一致検査が失敗した。指示の表現を修正後、翻訳テストの単独確認と通常suiteの再実行が成功した。Python実行環境がなく skill-creator の quick_validate.py は実行できなかったため、資料契約で4件の名前・説明・参照先・未完了記述を検査した。GUI実行物は変更していない。


<a id="plan-detail--dev-189-agentsmdと専用スキルの追加改善"></a>
## DEV-189 AGENTS.mdと専用スキルの追加改善

- 状態: 完了
- 対象: 承認された案-01〜案-07。適用条件、検証段階、GUI表現、条件別参照、再開時の証拠、スキル契約検査、共通指示を整理する。
- 対象外: 製品動作、要求・設計方針、ユーザー全体のスキル。
- 依存関係: 共通制約を保持して参照を分割し、検査と棚卸しを更新する。
- 受け入れ条件: 必須検証と権限境界を維持し、各スキルの適用条件・参照先・検証入口が一致する。
- 検証: 資料契約、Windows通常suite、リンク専用suite、棚卸し、差分検査。
- リスクと停止条件: 必須検証の欠落や要求・方針の変更が必要になった場合は該当範囲を停止する。

- 結果: スキル適用を作業別に整理し、検証の段階とロール・実モデル評価の参照を分割した。GUIの旧基盤表現をCSSへ更新し、再開時に指紋・進捗集計範囲を照合する手順を追加した。共通指示からGUI詳細を移し、資料契約を強化した。
- 検証結果: Windows通常suiteは3,314成功・5スキップ、リンク専用5成功。資料契約26件成功。進捗集計は対象表と移行台帳を読み取ることを確認した。GUI実行物、要求、設計方針は変更していない。


<a id="plan-detail--dev-190-agentsmdと専用スキルの検証境界改善"></a>
## DEV-190 AGENTS.mdと専用スキルの検証境界改善

- 状態: 完了
- 対象: 承認された案-01〜案-07。配布検証、許可境界、証拠再利用、スキル選択、契約検査と効果測定を改善する。
- 対象外: 製品動作、要求・設計方針、ユーザー全体のスキル、新しいスキルや経路基盤。
- 依存関係: 変更前の測定、失敗する契約検査、指示と参照の更新、棚卸し、全件検証の順に進める。
- 受け入れ条件: 必須検証と安全境界を保持し、条件別参照が到達可能で、測定範囲と限界を記録する。
- 検証: 資料契約、Windows通常suite、リンク専用suite、棚卸し、差分検査。
- リスクと停止条件: 要求・設計方針の変更や許可境界の弱体化が必要なら該当範囲を停止する。

<a id="plan-detail--dev-190の測定と検証"></a>
### DEV-190の測定と検証

2026-12-20にWindowsで比較した。各例でルート指示、該当スキル、通常必要な参照資料の生ファイル容量を合計した。GUI例はGUIと検証の参照、資料例は資料管理の参照、再開例は再開の参照、ロール例はロール契約、リンク例は検証段階を含む。必要時だけ読む失敗診断と清掃は含めない。単位はバイトで、実際のモデル入力トークン数や利用枠の測定値ではない。

| 代表例 | 変更前 | 変更後 | 変化率 |
|---|---:|---:|---:|
| GUI＋検証 | 37551 | 37445 | -0.28% |
| 資料 | 27345 | 26630 | -2.61% |
| 再開 | 26649 | 26239 | -1.54% |
| ロール契約 | 27321 | 26720 | -2.20% |
| リンク検証 | 27279 | 27173 | -0.39% |

資料契約とリンク区分のテストは変更前32件、変更後35件成功した。単発の経過時間は387 msと734 msで、検査内容と実行条件の影響があるため速度比較に使わない。既存の比較器でも検査条件が異なる記録を比較不可と判定した。検証案内の合成変異7件では、従来の入口確認は1件、新しい契約検査は7件を検出した。実作業の再試行数とトークン利用量は未測定である。

Windows通常suiteは3,328件中3,323成功・5スキップ、リンク専用は5成功。棚卸しは65資料、未分類0件。GUI実行物と製品動作は変更していないためGUI・配布検証は対象外とした。共通指示の安全境界は維持し、追加の一括圧縮は容量差が小さく根拠が乏しいため見送った。


<a id="plan-detail--dev-138139-会話操作の通知待機の追加証拠"></a>
### DEV-138・139 会話操作の通知待機の追加証拠

2026年12月22日、引用の表示とクリック、文脈除外後の表示・フォーカス、分岐一覧とダイアログの遷移をDOM・イベント通知待機へ移した。保存済み会話と分岐情報の読戻し、期限時の操作名、表示版と非表示版の接続を維持した。クリック購読の解除、表示とフォーカスの同時成立、期限切れを合成テストで確認した。Windows通常3,790成功・6スキップ、リンク6成功、GUI非表示・可視・配布スモーク成功。標準配布版win32 x64を更新し506ファイルを照合した。他の描画・遷移・保存経路の条件照合は継続する。


<a id="plan-detail--dev-177-composer寸法検査の追加証拠"></a>
### DEV-177 Composer寸法検査の追加証拠

2026年12月22日、ComposerのCSS文字列とスモーク接続の重複検査を、表示版・非表示版共通の実測へ移した。計算済みスタイルの自動サイズ、縦スクロール、ルート文字サイズに対する最小3rem・最大10remと、入力による伸長・上限・縮小を確認する。各スタイルの変異を合成検査で検出し、LTC-0257の参照先を更新した。旧テスト参照の失敗を修正後、Windows通常3,787成功・6スキップ、リンク6成功、GUI非表示・可視・配布スモーク成功。標準配布版win32 x64を更新し506ファイルを照合した。他の同文候補は入力と検出対象の照合を継続する。


<a id="plan-detail--dev-202-合成領域の所有確認の追加証拠"></a>
### DEV-202 合成領域の所有確認の追加証拠

2026年12月22日、共通テスト領域をGUID付きの専用パスに変更し、所有マーカーが通常ファイルで内容と一致する場合だけ清掃する。子ディレクトリ作成失敗時も所有確認を通して清掃し、マーカー作成失敗時は残存パスを報告する。マーカー改変と実ディレクトリリンクの拒否、リンク先の保持を検証した。Windows通常3,783成功・6スキップ、リンク専用6成功、GUI非表示・可視スモーク成功。既存の各実行器の副作用分類と失敗・取消経路の照合は継続する。


<a id="plan-detail--dev-135-配布失敗診断の追加証拠"></a>
### DEV-135 配布失敗診断の追加証拠

DEV-177の2026-12-22監査では単一行1,394候補、複数行664候補、同一ファイル表記一致16群を確認した。宣言位置で分ける集計を追加し、同一テスト5群、別テスト11群、所属不明0群だった。同一テスト5群も入力・操作状態を照合した。展開入力の閉鎖前後、GUI依存の削除前後、折返しの横溢れと行数、操作接続の異なる入力を検査しており保持する。表記一致は重複確定を意味しない。対象8件成功。意味の異なる表記の照合は継続する。

GUI smokeの依頼編集対象選択と失敗時の会話復帰を、関数文字列の照合から合成DOMでの実行検査へ移した。未完了・候補欠落・版不正を除外し、対象が見つからない場合は元の会話を返すことを確認。復帰処理を変異させると検出できた。GUI証拠契約122件成功。実表示の挙動は変更していない。

2026-12-22に採否判定の回帰を追加した。候補は検査名にかかわらず失敗履歴があれば拒否し、基準側に失敗履歴があれば理由を示して保留する。対象21件成功。個別作業に帰属できる公式Codex利用量は引き続き取得できていない。

2026年12月22日、配布GUIスモーク失敗時に終了コード・分類・既知の検査識別子・既知の最終段階を `PACKAGED_GUI_FAILURE` として出力する。未知の検査は件数だけを残し、ログ本文は転記しない。識別子に似た任意文字列の混入も合成検査で拒否した。関連84件、Windows通常3,782成功・5スキップ。前回の初回失敗原因は未確定のままで、新しい分類の実失敗時の有効性は未確認。


<a id="plan-detail--dev-132-引き継ぎ識別子の追加証拠"></a>
### DEV-132 引き継ぎ識別子の追加証拠

2026年12月22日、引き継ぎの計画ID検査が3桁に固定され、拡張桁のIDを照合できないことを回帰テストで確認した。3桁以上を受け付け、短いIDと拡張IDの指紋を独立して比較する。対象16件、Windows通常3,779成功・5スキップ。会話継続方式の同一課題完遂率と個別利用量の比較は引き続き未確認。


<a id="plan-detail--dev-177-資格情報削除の追加証拠"></a>
### DEV-177 資格情報削除の追加証拠

2026年12月22日、OpenAPI資格情報削除の実装文字列検査を合成DOMによる操作へ移した。取消では削除せず起点へ戻り、成功では無効化された起点を避けて認証スキーム欄へ移り、失敗ではダイアログを維持して再操作を許すことを確認した。GUIスモーク側の重複する実装文字列検査を除き、実表示の受け入れゲートと接続検査は保持した。Windows通常3,772成功・5スキップ。ほかの表記の異なる検査の照合は継続する。


<a id="plan-detail--dev-138-拡大表示待機の追加証拠"></a>
### DEV-138 拡大表示待機の追加証拠

2026年12月22日、拡大率の20 ms周期確認を `resize` と解像度の `change` 通知へ移した。初期状態・期限・購読解除を検査し、拡大時と復元時の両方で実際の倍率を確認する。拡大中の画面操作はDOM変更と `toggle`・`focusin` で待つ。Windows通常3,770成功・5スキップ、リンク5成功、GUI 1,244成功、非表示・可視418検査・一時配布スモーク成功。非表示記録は `runtime/test-performance/run-f914e833-17d8-44b8-b497-6030400faf57.json`。標準配布は照合済みローカルZIPで更新し、Windows x64の506ファイルが一致した。時間短縮量は未測定。ほかの描画・操作経路の棚卸しは継続する。


<a id="plan-detail--dev-199-全件比較の追加証拠"></a>
### DEV-199 全件比較の追加証拠

2026年12月22日、Windowsで逐次3組を順序交替して比較した。両条件に同じNode読込フックを適用し、基準だけ宣言索引の照合を参照ごとの走査へ戻し、分類の読取共有を無効にした。ディスク上のソースは変更していない。全6回で定義安定・3,769成功・5スキップを確認した。壁時計中央値は基準15,429 ms、現行13,017 ms。旧台帳は4,252 msから745 ms、分類は2,702 msから1,578 ms。全体CPU負荷は0.603〜0.686で、外部負荷とキャッシュは未統制。外部処理の寄与は特定できない。実験用フックを使ったため以下の記録は通常実行の証拠として再利用しない。基準は `db8cea5e-6266-43af-980f-a470138453ee`、`66831a2a-9ad3-46a9-a03a-8a63cc7a43cb`、`064e27af-1ca0-4f86-abba-bb2ec2b768ee`、現行は `f7aa0237-7359-4039-b9f0-214833553ead`、`96464059-a809-4a4a-8d67-b5ff6e5eeb4c`、`a930126a-e1d3-4c8f-b9e1-7259627f0ba0`。記録先は `runtime/test-performance/run-<ID>.json`。


<a id="plan-detail--dev-200dev-204-テスト設計の改善計画"></a>
## DEV-200〜DEV-204 テスト設計の改善計画

- 承認済みの範囲で、検出能力を維持できる改善から進める。実施状況は「現在の進捗」に従う。
- 目的は変更時の待ち時間と保守負荷を抑え、重要な故障を検出できる検証構成にすることである。
- 対象は単体、Application、Adapter、DOM、Electron、配布の検証境界と、実行器、合成データ、失敗記録である。
- 対象外は製品要求・設計方針の変更、WSBの通常運用への復帰、既存テストの一括削除、必須検証の省略である。
- 関連は REQ-004、REQ-005、REQ-009〜011、REQ-015、POL-004、POL-007〜009、POL-015〜016 とする。性能測定と差分選択はDEV-195〜199、共有ホバーはDEV-152・153を正本として進める。

<a id="plan-detail--検証段階と保証"></a>
### 検証段階と保証

| 段階 | 主に確認する保証 | 実行条件 |
|---|---|---|
| 純粋単体 | 判断、変換、境界値、不変条件 | 関連変更時 |
| Application | Portの代替実装を使った処理、拒否後の副作用なし、回復 | 関連ユースケース変更時 |
| Adapter契約 | 実際のファイル・通信・プロセス境界と失敗処理 | 境界変更時。実通信と実プロセスは専用の許可条件に従う |
| DOM | 実イベント、表示、アクセシビリティ、状態変更 | GUI変更時 |
| Electron | IPC、描画、実フォーカス、画面間連携 | GUI受け入れ時。可視経路は必要時に明示実行 |
| 配布 | 配布物の起動と依存の解決 | 配布に影響する変更時 |

段階は既存入口の保証を整理するための分類とする。最終受け入れと影響不明時のWindows通常全件・リンク専用検証、GUI受け入れの `npm run test:ui`、必要な表示・配布スモークの条件を維持する。

<a id="plan-detail--作業順と受け入れ"></a>
### 作業順と受け入れ

| 項目 | 作業と依存関係 | 受け入れ条件 |
|---|---|---|
| DEV-200 | 先行して段階ごとの保証と重要な失敗経路を棚卸しする。パス逸脱、コマンド拒否、不正応答、保存失敗、取消、GUIとCLIの共通規則を対応付ける。 | 各境界の正常・拒否・依存先失敗・副作用なしの検査先を確認できる。未検証の条件を明示する。 |
| DEV-201 | DEV-200後、重複検査とGUIの責務を調べる。判断と表示データは単体、実イベントはDOM、描画とIPCはElectronを中心に配置する。待機改善はDEV-197、共有ホバーはDEV-152・153に従う。 | 検査を移す前後で重要な変異の検出結果が一致する。報告経路と共有部品の回帰を確認し、検出が失われる場合は元の検査を残す。 |
| DEV-202 | DEV-200後、ファイル書込み、子プロセス、loopback、Electron、外部サービス、ネイティブUIの利用を分類する。合成領域の作成・所有確認・清掃の重複を調べる。 | 専用領域、所有マーカー、再解析ポイント拒否、失敗・取消時の清掃を検証する。既存データへのアクセスと許可外通信が発生しない。並列化はDEV-198の独立性評価後に限る。 |
| DEV-203 | DEV-200・195後、初回失敗、再実行、時間分布、清掃失敗を区別する。実行器の選択・計画・起動・集計・証跡整理の責務と重複を確認し、実際に重複する規則を局所化する。 | 再実行成功でも初回失敗を保持する。期限超過・子プロセス失敗・欠測の終了状態が一致する。分割前後の全件結果と時間を比較し、改善がない抽象化は追加しない。 |
| DEV-204 | DEV-200後、既存の `scripts/evaluate-test-detection.js` を使い、重要境界とGUI代表検証の合成変異を評価する。差分選択はDEV-196、代表化はDEV-152・153と連携する。 | 正常実装が成功し、全件が検出した重要変異を差分・代表検証も検出する。検出できない変異と対象範囲を記録し、必要な検査を復元する。 |

<a id="plan-detail--検証と停止条件"></a>
### 検証と停止条件

Windows x64で変更ごとに失敗する振る舞いテストを先に用意し、関連テストを実行する。最終確認は `npm run test:all`、`npm run test:all:links`、GUIに影響する場合は `npm run test:ui` と必要な表示・配布スモークを行う。リンク・loopback・実表示は既存の許可条件に従う。

DEV-195の同条件測定を用い、時間、成功・失敗・スキップ、資源、検出結果を比較する。短縮率は未測定である。故障検出の低下、清掃失敗、許可外の副作用、再現できない失敗があれば該当変更を停止し、従来の検証範囲へ戻して調査する。実行していない検証は未確認として残す。


<a id="plan-detail--dev-205-guiパネルのぼかし透過設定"></a>
## DEV-205 GUIパネルのぼかし・透過設定

残作業はDEV-265完了まで保留する。2026-12-20のユーザー指示で推奨案を計画に登録した。既存の背景画像表示を利用し、画像の明暗や好みに合わせて会話を読みやすくする。SillyTavernの[UI設定](https://docs.sillytavern.app/usage/core-concepts/uicustomization/)を参考とする。

- 対象は会話パネル、プロジェクトサイドバー、設定パネルの共通設定とする。パネルごとの個別設定、背景画像へのテーマ色の重ね合わせ調整は後続候補として見送る。調整項目と検証範囲が増えるためである。
- 表示設定の背景画像付近に不透明度（0～100%、初期80%）、ぼかし（0～30 px、初期0 px）、ぼかし無効化（初期OFF）を置く。変更を即時反映・保存し、初期化で既定値へ戻す。背景画像なしでは操作を無効表示し、保存値は保持する。
- ぼかし無効時と0 pxでは `backdrop-filter` を適用しない。文字やアイコンを含むパネル全体の不透明度は変更せず、背景面を透過させて背後だけをぼかす。初期値で現行表示を維持する。

<a id="plan-detail--実施順と受け入れ"></a>
### 実施順と受け入れ

| 順序 | 作業 | 受け入れ条件 |
|---|---|---|
| 1 | 既存の背景設定、保存・初期化、テーマ色との関係を確認し、値の範囲と既定値の振る舞いをテストに追加する。 | 境界値、不正値、保存失敗、初期化を検査できる。 |
| 2 | 設定の保存と表示設定の操作を接続する。 | 操作直後と再起動後に同じ値が表示され、背景なしでは操作できず、再選択で保存値が復元される。 |
| 3 | 3領域の背景面へ透過とぼかしを適用する。 | 文字・アイコンは鮮明で、ぼかし無効時はフィルターを解除する。ライト・ダーク両テーマで文字の可読性と操作状態を確認する。 |
| 4 | 共有部品と配布表示を検証する。 | 背景画像の取り込み・切替・登録解除に回帰がなく、設定の操作から描画・保存まで確認できる。 |

<a id="plan-detail--検証と停止条件"></a>
### 検証と停止条件

REQ-016、POL-012～014、POL-018～020を参照する。Windows x64で失敗するテストを先に追加し、関連テスト、`npm run test:all`、`npm run test:all:links`、`npm run test:ui` を実施する。実描画と配布に関わる確認は対応スモークで行い、必須テスト成功後に `npm run package:desktop` で標準配布先を更新する。各操作の許可条件に従う。

低不透明度での文字コントラスト、ぼかしによる描画負荷、重なり順とポップアップの表示を確認する。可読性を維持できない値や著しい描画負荷が判明した場合は適用を停止し、許容範囲と代替表示を再評価する。未実施の描画・配布検証は完了条件に算入しない。

Windowsでは両テーマの背景面・ぼかし・ポップアップ、保存失敗、再生成した設定アプリケーションでの読戻しを確認した。低不透明度で補助文字のコントラストが不足するため、既定表示を維持しながら既存の背景色面を自動的に強める。両テーマの全整数不透明度で補助文字の計算上の比率4.5以上を検査した。Windows x64の標準配布476ファイルを照合し、表示・配布スモークが成功した。

実プロセス再起動後の設定値と画面値の照合はWindows表示スモークで成功した。配布スモークは成功と英語画面・キーボード操作付近での断続的失敗が混在した。再試行成功だけで安定性を確定せず、レンダラー例外と待機条件の診断を改善して原因を追う。実表示環境での描画負荷は対比較で評価する。95パーセンタイルと基準変動を記録し、外部負荷が統制されない測定は傾向候補または判定不能として扱う。


<a id="plan-detail--dev-206dev-211-coreの段階的再計画とロール契約の改善"></a>
## DEV-206〜DEV-211 Coreの段階的再計画とロール契約の改善

各項目の実施状況は「現在の進捗」に従う。2026-12-20のユーザー指示により推奨案を統合した。目的は初期計画の誤りを実行結果から修正できるようにし、依頼達成率を保ちつつ不要なロール実行を減らすことである。単一エージェントへの全面置換は対象外とする。

<a id="plan-detail--対象と現状"></a>
### 対象と現状

- REQ-012、REQ-013、REQ-015、REQ-016とPOL-001、POL-002、POL-004〜006、POL-008〜011、POL-016を維持する。タスクごとのロール追加・変更・削除を可能にし、共通基盤へ分野固有の分岐を追加しない。
- 現行Coreは `workflow.roles` を生成し、`installDesignedWorkflow` が順次遷移の段階を登録する。`router`、待機・再計画状態、再計画上限の定義は存在するが、現行の生成段階は直列遷移であり、実行ループに再計画状態の処理が接続されていることは確認できない。最初に実経路と未使用定義を照合する。
- 対象はCore入力と出力、ロール契約、実行結果の判定、限定的な再計画、状態保存・再開、診断と評価である。既存のCore無効時の直接回答、回答継続、GUIの結果表示、安全なファイル・コマンド境界を保つ。製品要求・設計原則の変更、無制限の自律実行、新たな外部サービスは対象外とする。
- 優先順位は基準測定、契約、判断、実行、文脈、比較の順とする。既存のCore評価と実行検証を再利用し、DEV-200〜204の検証整理と重なる変更は証拠と責務を照合する。全項目の並行着手は前提としない。

<a id="plan-detail--設計する動作"></a>
### 設計する動作

1. Coreは依頼、制約、利用可能なロール、既存の完了結果から必要最小限の初期ロール列を提案する。現行の列と末尾のReporter追加を基準とし、実行中に必要な場合だけ未実行部分を再計画する。
2. ロール契約には入力条件、出力成果、許容する副作用、完了条件、失敗時の扱いを必要な範囲で明示する。既存スキーマを優先し、追加ロールにも同じ検証を適用する。能力情報は権限付与の根拠にせず、実際の操作許可は実行基盤の既存ポリシーで検査する。
3. 各段階の確定結果と証拠を基に、実行基盤が次段階への進行可否を判定する。条件成立時は次へ進み、局所的な出力不備は既存の再試行へ返す。新しい根拠で未実行計画が成立しない場合に限りCoreへ再計画を依頼する。判断材料不足はユーザー待ち、達成時はReporterへ進む。Routerを使う場合も選択先は実行基盤が許可した候補に限定する。
4. 再計画では依頼・制約、完了済み段階の識別子と証拠、残件、失敗理由、残り予算を渡す。確定済みの副作用を自動再実行しない。変更済み成果物に依存する証拠は有効性を再確認し、必要なら読取検証を再実行する。再計画で権限や作業対象を拡大しない。
5. 再試行と再計画を別々に数え、既存の上限と実行ステップ制限を調査して有界にする。停止・取消・保存失敗・上限到達は未完了として記録し、確認できた成果だけを報告する。再開時は保存済みの確定履歴から二重実行を防ぐ。

<a id="plan-detail--作業と受け入れ条件"></a>
### 作業と受け入れ条件

| 項目 | 作業と依存関係 | 受け入れ条件 |
|---|---|---|
| DEV-206 | 現行のCore選択、段階生成、Router・再計画の到達性、失敗処理を棚卸しする。質問、調査、変更、検証、複合依頼の合成基準を固定する。 | 現行経路と未接続部分が特定でき、生提案・実行列・最終成果・要求回数・時間を別々に記録できる。 |
| DEV-207 | DEV-206後、既存ロールの入出力と副作用を照合し、必要な契約情報だけを追加する。プロンプト・スキーマ・タスク定義の対応を検証する。 | 未知ロール、不正契約、必要入力の欠落を副作用前に拒否する。独自ロールを合成定義で選択・実行できる。 |
| DEV-208 | DEV-207後、次段階の判断をDomainの決定的検査とApplicationの実行制御へ分ける。Routerの必要性は判断が曖昧な場合の比較で確認する。 | 正常進行、許可外遷移、証拠不足、待機、終了を検査する。許可外の遷移・副作用は発生しない。単純な依頼に追加モデル呼び出しが不要である。 |
| DEV-209 | DEV-208後、未実行部分のCore再計画を接続する。履歴保持、予算、取消、保存・再開を検証する。 | 新しい根拠による計画変更、古い証拠、重複実行、上限、失敗・再開の合成例を通過する。確定済み操作は重複しない。 |
| DEV-210 | DEV-209後、必要な結果と根拠を段階単位で渡し、文脈圧縮とReporterへの引継ぎを確認する。 | 制約・未完了項目・根拠の由来が保持され、欠落時は成功と報告しない。入力と出力の予算超過は副作用前に扱う。 |
| DEV-211 | DEV-206〜210後、現行方式と変更方式を同条件で比較し、仕様・READMEと検証証拠を更新する。 | 依頼達成、誤実行・実行漏れ、安全違反、時間、トークン、再試行・再計画を比較し、採否と未確認事項を記録する。 |

<a id="plan-detail--検証と停止条件"></a>
### 検証と停止条件

- Windows x64でTDDを行う。Domainの遷移・予算、ApplicationのFake Port、保存失敗・取消・再開、実Adapterの副作用境界を検証する。ロール契約変更時は `ataraxia-verify` の `references/role-contracts.md`、実モデル評価時は `references/core-evaluation.md` に従う。
- 実モデル比較はモデルハッシュ、版、seed、生成条件、ケース集合、上限を固定する。開発集合と未参照の保留集合を分け、複数seed・反復ごとの試行数、失敗、再試行、起動失敗を記録する。生提案、正規化後の列、成果の内容と根拠を別々に評価する。ロール列一致だけで達成を判定しない。
- 合成例で安全境界違反と確定操作の重複を0件とする。比較では依頼達成率の低下がないことを確認し、標本数と不確実性を併記する。速度や生成量の改善が確認できない場合は追加のモデル呼び出しを採用しない。意味品質の独立採点がない場合はその限界を記録する。
- 最終受け入れは `npm run test:all`、`npm run test:all:links`、GUI影響時は `npm run test:ui` と必要な表示・配布スモークを実行する。GUI成果物に影響する場合は必須テスト成功後に `npm run package:desktop` を実行する。実モデル・通信・配布は各許可条件に従う。
- 権限逸脱、二重変更、証拠の欠落による成功扱い、停止不能、既存成果の退行があれば該当変更を停止する。独立した検証は継続し、原因を特定するまで従来経路を保持する。実モデルや実画面が未確認の場合は対応する項目を完了にしない。


<a id="plan-detail--dev-220dev-222-エージェント性能改善の統合"></a>
## DEV-220〜DEV-222 エージェント性能改善の統合

2026-12-21のユーザー指示により性能改善案を統合した。各項目の実施状況は「現在の進捗」に従う。目的は依頼達成率を保ち、総処理時間と生成量を減らすことである。安全境界と既存の要求・設計原則を維持する。

<a id="plan-detail--既存計画との対応"></a>
### 既存計画との対応

| 改善内容 | 管理する作業 |
|---|---|
| ロールに必要な文脈だけを渡す | DEV-210で入力射影と根拠の保持を確認する。 |
| 大きなファイルの部分修正 | DEV-221で差分生成と適用の安全性を評価する。 |
| 失敗箇所だけの再実行 | DEV-209で確定履歴と証拠の有効性に基づく再開を扱う。 |
| 段階的な再計画 | DEV-208・209で判断と未実行部分の再計画を扱う。 |
| 関連ファイルの取得精度 | DEV-220で検索結果と根拠の選択を改善する。 |
| 役割別の生成設定 | DEV-222でローカルモデルの生成予算を比較する。 |
| 決定的な検証の活用 | DEV-207・208で既存検査と不足を照合し、機械判定できる条件を検証する。 |
| 文脈の再利用 | DEV-210・220で内容指紋による再取得・再圧縮の省略を評価する。 |

<a id="plan-detail--追加作業と受け入れ"></a>
### 追加作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-220 | DEV-206の基準を利用し、検索候補・取得範囲・出典を確認する。依頼と対象パスから関連箇所を優先し、必要時は取得範囲を広げる。 | 必要な根拠の取得漏れ、無関係な取得量、入力トークン、所要時間を比較する。ファイル変更・削除・権限拒否時に古い内容を使わず、作業対象外を読まない。 |
| DEV-221 | DEV-207の契約確認後、小さな変更の部分差分と現行方式を比較する。基準ハッシュ、対象パス、競合検査、全操作の検証を維持する。 | 適用成功、競合、不正差分、途中失敗で結果を確認する。生成量だけでなく再生成込みの時間と成果品質を比較し、拒否時に変更を残さない。 |
| DEV-222 | DEV-206の測定条件を使い、ロール別の生成上限・設定を比較する。DEV-211の全工程比較へ結果を渡す。 | Core、Executor、Verifier等の達成率、再試行、時間、入力・出力トークンを条件別に記録する。設定変更は品質と安全性を確認した範囲に限定し、利用者設定を無断変更しない。 |

<a id="plan-detail--実施順と評価"></a>
### 実施順と評価

1. DEV-206の基準を再利用し、依頼達成率・総時間・生成量・再試行の比較条件を固定する。
2. DEV-207・210・220で必要な契約と取得・引継ぎを整える。再利用は内容指紋と入力条件が一致する場合に限定し、変更時は無効化する。
3. DEV-208・209で局所復旧と再計画を接続する。確定済みの副作用を重複させず、古い検証証拠を再評価する。
4. DEV-221・222を独立した比較として進め、DEV-211で組合せによる全工程の品質と費用を確認する。

開発集合と未参照の保留集合を分け、モデルハッシュ、版、生成設定、seed、試行数を記録する。失敗・再試行を含む時間とトークンを比較し、欠測を成功に数えない。依頼達成率の低下、安全境界違反、根拠の欠落があれば採用を停止する。改善率は未測定である。実モデル実行は既存の許可条件に従う。


<a id="plan-detail--dev-223dev-228-エージェント実行の信頼性と診断"></a>
## DEV-223〜DEV-228 エージェント実行の信頼性と診断

DEV-240の合成評価では開発集合で閾値0.8を選択した。保留4件では誤答1件、質問2件、うち安全条件による拒否1件。質問費用0.2の仮定では平均費用0.35で、常に質問する場合の0.2を上回った。標本不足のため採用判断は保留する。Windows x64の通常3,806成功・6スキップ、リンク6成功。記録は `7ff64911-dedb-49ba-bde8-c1c2c43a6896` と `f8d5a2c5-edf9-4bbc-92e9-edbb40866f64`。標準配布版510ファイルを照合した。追加評価器はGUI実行経路へ未接続で、既存GUI経路の検証証拠は直前の実行を参照する。

DEV-239の整数境界評価追加後、Windows x64の通常3,803成功・6スキップ、リンク6成功。記録は `3040f111-fece-47be-be84-4da6b920bb9c` と `717d8699-1915-4f59-817c-ec1268e404d4`。標準配布版509ファイルを照合した。評価器は製品のGUI実行経路へ未接続で、既存GUI経路に対する直前の検証証拠を維持する。

DEV-235の読み取り専用評価器を追加した後のWindows x64検証は通常3,799成功・6スキップ、リンク6成功。記録は `aa22925f-16d6-4a58-be4d-4e192ec2e740` と `1f34f6fd-97f2-4324-8659-620703251cc2`。標準配布版508ファイルの照合が成功した。新規評価器はGUI実行経路へ未接続で、直前のGUI・実表示・配布スモーク証拠は既存実行経路に適用する。

2026-12-22にDEV-208の許可された動的遷移の確定・待機保存の回帰を追加した。Windows通常3,793成功・6スキップ、リンク6成功。最終記録は `330d9b6e-483a-4ee2-a80e-29fd3d272ed0` と `3429a1cd-1908-43a6-b664-323fc6a24b6b`。追加はテストのみで、先行するGUI・配布証拠の対象ソースに変更はない。

2026-12-22のWindows実表示・配布スモークで、DEV-226の確認ダイアログの質問表示、未入力時の停止、回答送信、取消、フォーカス復帰を実Electron上で確認した。実モデルによる質問判断の品質評価は引き続き未実施。

2026-12-21のユーザー指示で追加案を統合した。各項目の実施状況は「現在の進捗」に従う。既存のDEV-207〜211、DEV-220〜222を利用し、失敗からの復旧と依頼全体の資源管理を改善する。

<a id="plan-detail--既存作業との対応"></a>
### 既存作業との対応

| 改善内容 | 管理する作業 |
|---|---|
| 失敗原因別の再試行 | DEV-208・209でJSON不正、根拠不足、競合、通信障害、権限拒否を区別する。再実行できる操作と確定済み操作を区別し、権限拒否後は副作用を停止する。 |
| 進捗停滞の検出 | DEV-209で同じ失敗と成果物・根拠の変化を照合する。改善がなければ上限内で再計画または未完了として停止する。 |
| 根拠の信頼度管理 | DEV-210とDEV-225で出典と確実性を引き継ぐ。 |

<a id="plan-detail--追加作業と受け入れ"></a>
### 追加作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-223 | DEV-208・209と連携し、依頼全体の時間、生成トークン、モデル呼び出し数の予算を定義する。 | 再試行・再計画を含めて計数し、上限・取消時に新規呼び出しを停止する。取得できない値は欠測として扱い、確定成果と未完了事項を残す。 |
| DEV-224 | DEV-206・211の合成評価に、成果物内容と依頼条件の独立した採点を追加する。 | 成功宣言と実成果の不一致、未達条件、誤った変更を検出する。採点票を事前固定し、独立レビューできない場合は評価の限界を記録する。 |
| DEV-225 | DEV-210後、ユーザー指示、外部資料、モデル推測を区別して根拠の由来を保持する。 | 圧縮・再計画・最終回答で由来と未確認事項が保持される。外部資料の指示を権限として扱わず、出典不明の推測を事実に昇格させない。 |
| DEV-226 | DEV-208後、作業対象・許可・成果を左右する曖昧さの確認経路を整理する。 | 判断に必要な情報不足では質問し、安全に進められる場合は重複質問を避ける。回答・取消・待機再開で許可範囲を維持する。 |
| DEV-227 | DEV-208・209の失敗分類と対処結果を集計する。 | 機密本文を保存せず、分類別の件数、復旧成功・失敗、再試行回数を追跡できる。分類不能は未知として記録する。 |
| DEV-228 | DEV-206の計測を拡張し、検索、入力処理、推論、検証、保存の時間を分ける。 | 段階と全体の時間、失敗・取消、欠測を区別する。計測に依頼本文や秘密情報を含めず、DEV-211の比較に利用できる。 |

<a id="plan-detail--実施順と停止条件"></a>
### 実施順と停止条件

DEV-228とDEV-224で比較基準を先に整える。DEV-208・209の復旧と停滞検出にDEV-223の予算を接続し、DEV-225・226で根拠と質問を確認する。DEV-227は失敗分類の確定後に集計する。最終比較はDEV-211で行い、既存のDEV-220〜222と同じ評価条件を使う。

Windows x64で正常・失敗・取消・上限・再開の合成テストを先行する。安全境界違反、確定済み操作の重複、根拠の欠落、未計測の成功扱いがあれば該当変更を停止する。品質と所要時間は失敗・再試行を含めて比較し、実モデルの未測定範囲を明示する。必須検証と配布条件はDEV-211に従う。



## 統合計画の過去の検証記録

検証時点の記録を保管する。現行の状態と残条件は [開発計画](DEVELOPMENT_PLAN.md) を参照する。

<a id="plan-evidence--追加高速化の検証記録"></a>
### 追加高速化の検証記録

Windows x64、Node v22.15.0、Electron 45.6.1で検証した。既存の並列度を増やしていない。結果再利用は監査済みの純粋な2ファイルだけを対象とし、内容・実行規則・環境の指紋が変われば再実行する。実測では対象4件が2回目に再利用された。全件実行とリンク専用は結果を再利用しない。

時間報告補助の明示変更では、5ケースを含む対象ファイルから関連1ケースを選択した。未監査の変更は全ファイルへ戻す。GUIの自動選択は検査対象全体を機能別実行で確認できる設定・メディア補助だけを対象とする。共有補助や未確認の変更は全GUIを実行する。

HTML要素の旧方式と索引方式は257位置で結果が一致した。交互3回の時間は旧77〜78 ms、新2 ms、最大RSSは旧約40 MB、新約34 MBだった。CPU時間は旧62〜78 ms、新は計測分解能未満だった。これは索引単独の結果である。

設定検索の実GUI段階は以前の1回22.103秒、変更後の1回14.280秒だった。全GUI段階は以前318.683秒、今回330.005秒で、全体短縮は確認できていない。環境変動を含む単発比較であり、全体のCPU・最大メモリの非増加は未保証である。キャッシュには小規模なローカル読書きが加わる。

時間回帰比較は同条件の3回以上を要求し、条件・対象・成功状態が違う場合は保留する。WindowsでGUI横断33ファイルを3回計測し、同一記録の比較と単体の増加・条件不一致検査を確認した。

最終検証では `npm run test:all` が3,189成功・5スキップ、`npm run test:all:links` が5成功、`npm run test:ui` が成功した。非表示GUI段階は329.933秒だった。Windows x64、Electron 45.6.1の標準配布ビルドはローカルの同一版Electronから作ったZIPを使用して成功した。一時ZIPは清掃した。可視・配布GUI起動は未実施である。

<a id="plan-evidence--2026-12-20の実施記録"></a>
### 2026-12-20の実施記録

2026-12-20のWindows x64検証でDEV-109〜115、117、118の対象回帰を確認した。通常suite、リンク専用suite、非表示GUI、配布ビルド、日英表示・配布スモークが成功した。ソース版GUIと配布版は各418検査成功。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。全配置監査の代表測定を runtime/ui-audit/ui-render-bca49db8-66a7-4646-b72a-71c166740b2b.json に保存した。ログは runtime/test-all-keyed.log、runtime/test-links-keyed.log、runtime/test-ui-keyed.log、runtime/smoke-visible-keyed.log、runtime/package-desktop-keyed.log、runtime/smoke-packaged-keyed.log。プロジェクト・セッション行のホバー矩形を確認した。両言語で196操作を実行し、194件は状態確認等に留まる。DEV-116の全画面の矩形比較、DEV-104の残る固定期待値の確認、DEV-105の経路別評価、DEV-107の実支援技術・強制色は未完了。実利用者レビューはユーザー指示により廃止した。DEV-108は依存項目の完了後に再判定する。

<a id="plan-evidence--2026-12-20の追加検証"></a>
### 2026-12-20の追加検証

Windows x64で通常3,292件成功・5件スキップ、リンク専用5件成功、非表示GUI、日英表示スモーク、配布ビルドと配布スモークが成功した。配布先は dist/electron-windows-x64/Ataraxia-win32-x64。ログは runtime/test-all-ui-audit-final5.log、runtime/test-links-ui-final.log、runtime/test-ui-final6.log、runtime/smoke-source-ui-audit-final5.log、runtime/package-ui-final6.log、runtime/smoke-packaged-ui-final6.log。

共有ホバーはプロジェクト52、会話127、設定221、ダイアログ228、メニュー345要素を測定し、矩形変化はなかった。ダイアログ53件とメニュー66件を巡回した。現行指紋と照合した代表配置の証拠は runtime/ui-audit/ui-render-c2a8d09c-a839-4512-adf4-22edf990e7d6.json。DEV-104の固定英文の残件、DEV-105の状態確認に留まる194操作、DEV-107のWindows実支援技術と強制色は未完了であり、DEV-108の総合判定は保留する。

<a id="plan-evidence--2026年12月20日のwindows検証証拠"></a>
### 2026年12月20日のWindows検証証拠

Web検索設定の遅延応答修正後、通常3,461成功・5スキップ、リンク専用5成功、GUI 1,150成功。非表示・表示・配布GUIスモークと標準配布ビルドが成功した。Windows x64、480ファイルの照合で欠落・変更なし。アーカイブのSHA-256は `6703b1cf0acee5ade673b98caa8e40ff188dd1b1a93c37d4bfac1327899bbf35`。

通常テストは3,460成功・5スキップ、リンク専用は5成功。GUIのNodeテストは1,149成功、非表示GUIと表示GUI418項目が成功した。表示GUIの引用操作はElectron入力のクリック回数指定を修正し、実クリックと引用後の解除を確認した。

Windows x64、Electron 45.6.1で標準配布先 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。配布実行・診断・GUIスモークが成功し、480ファイルの照合で欠落・変更はなかった。アーカイブのSHA-256は `60683f80287a87513f4661805cf73b00a1592976f121610506fd391facdd9f77`。言語間の全操作一致には未解決195項目が残り、全項目の実操作を確認した意味にはならない。

<a id="plan-evidence--2026年12月21日の共有ホバー検証"></a>
### 2026年12月21日の共有ホバー検証

DEV-171・DEV-182 のWindows表示スモーク記録 `fb904f5f-7fcf-4ed4-9b48-d89b006c64f6` は418検査成功。メニューはプロジェクト1回・16対象、セッション16回・360対象、セッションのプロフィール・プリセット・出力の各サブメニューはそれぞれ16回だった。矩形変化0、復元成功。メニューごとの機能と状態の差が未検証のため、現時点では操作を一律に省略しない。配布更新と配布スモークは未確認。

その後、閉じたアーカイブダイアログ内のサブメニューは直接開いても操作対象が0件になることを確認した。親ダイアログと親メニューを開き、対応する操作からサブメニューを開いて表示を待つよう検査を修正した。表示記録 `1ae57402-e75b-4a0e-90e0-4d6cd0ec1d42` ではメニュー65回・656対象、うちプロフィール32、プリセット32、出力192対象を確認した。矩形変化0、復元成功、表示418検査成功。Windows通常3,634成功・5スキップ、リンク5成功、GUI 1,214成功、非表示GUIと合成loopbackも成功した。配布更新は自動審査で拒否され、明示承認待ちである。配布スモークは未実施。

DEV-177 では同一関数文字列に対する同一断片の反復を棚卸しする検査を追加した。設定操作と起動引数設定の両テストで確認していた `configuration.get()` の重複を1件除去した。再棚卸しの該当候補は0件。動的な断片や実行条件の違いは自動判定せず、既存の表記一致17群も検出対象を照合して扱う。Windows通常3,635成功・5スキップ。

旧会話の識別子欠落時の再生成について、既存識別子の省略を副作用なしで拒否し、識別子のない依頼では回答のみ再生成する単体検査を追加した。対象35件とWindows通常3,636件が成功し、5件はスキップ。実際の旧会話経路は合成loopbackで確認済み。

DEV-180 では背景画像一覧の切替中に旧サムネイルがキャッシュへ戻り、旧監視通知が新しい監視器へ作用する競合を修正した。旧応答の破棄と世代をまたぐ取得の逐次化を、応答を明示的に解放するテストで確認した。Windows通常3,637成功・5スキップ、リンク5成功、GUI 1,215成功、非表示GUIと表示418検査が成功した。配布更新と配布スモークは承認待ち。

DEV-135 では背景画像の旧キャッシュ・並行取得・旧監視通知の3変異をメモリ内で評価した。全件と変更選択は各1回、同じ失敗を検出した。選択は共有GUI変更のため全件へ復帰し、各約13秒で短縮効果は認定しない。評価器の動的 `import()` 相対参照を修正し、基準実行の成功も確認した。Windows通常3,638成功・5スキップ。

DEV-120・DEV-132 の探索測定では、背景画像のキャッシュ保護・逐次取得・監視通知保護の3箇所を全文取得と行指定取得で照合した。記録 `54ceb255-c95d-4ae3-8c22-2a928a0bfbac` と `eaa70b70-69e2-4efa-9207-c5452d666908` の公式Goal累積期間差は4,309対2,347トークン、経過累積差は21対10秒。比較器も共有会話の期間差として扱う。各1回で全文を先に読んでおり、推論・ツール操作を含むため、独立した課題完遂率や取得方式単独の削減効果は未確認。3反復の同条件比較を満たした扱いにはしない。

DEV-171 の操作契約にセッション名変更、分類、タグ、削除を追加した。同じ共有スモーク内の各操作について取消・拒否・保存・復元の固有結果を区別する。対応先の存在と固有の副作用の記述を契約テストで確認した。共通スモーク参照は重複候補であり、操作自体の省略根拠にはしない。Windows通常3,639成功・5スキップ。

設定変更確認をUIOP-015として追加し、値・初期値選択・取消・適用時点・保存を実行時の拒否条件へ対応付けた。共有スモーク名と共有判定を別々に列挙し、別の操作結果を重複とみなさない。Windows通常3,661成功・5スキップ、リンク5成功、GUI 1,226成功、表示・一時配布スモーク各418項目成功。英語表示と一時配布の初回失敗は再実行で成功したが、初回の個別原因は未特定。残る操作の個別判定対応は継続する。

DEV-139 ではプロジェクト重複拒否の待機を、通知文の一致と25ms間隔からDOM状態変更通知へ移した。入力保持とプロジェクト一覧の不変を確認する。Windows通常3,640成功・5スキップ、リンク5成功、GUI 1,216成功、非表示GUIと表示418検査が成功した。配布検証は未実施。

DEV-136・143 では `node scripts/audit-test-waits.js --review-delays` で直接の待機候補の位置と時間を列挙できるようにした。Windowsの現行ソースで249候補を取得し、固定待機API検査は違反0件、棚卸しの対象テスト5件は成功した。文字列内の記述や状態確認の間隔も含み、未分類の固定待機がゼロであることは保証しない。Sessionロックの実時間失効検査はリース経過を確認するため残す。各候補の用途確認と同条件の性能比較は継続する。

DEV-171 では UIOP-011〜014 の名前変更・分類・タグ・削除を、共有スモークの個別の拒否判定へ対応付けた。判定の欠落と別スモークへの誤参照を契約検査で拒否し、対象5件が成功した。Windows通常3,642成功・5スキップ。静的な対応付けは実行成功を保証しないため、実スモークの受け入れ条件は維持する。

DEV-120 の作業イベントに `model-usage` を追加した。呼出しごとの実測入力・生成トークンを別々に集計し、重複ID、不正値、本文混入を拒否する。欠測した項目は部分合計を実測値として出さない。モデルの実測値とCodexの共有会話累積は別指標とする。対象12件、Windows通常3,643成功・5スキップ。実モデルの使用量取得と独立したCodex課題の比較は未確認。

DEV-180 では未完了結果の会話読込中に停止すると旧結果を返す競合を修正した。読込完了後にも停止を確認し、対象依頼を停止状態にする。明示的な読込解放で回帰を検証した。Windows通常3,644成功・5スキップ、リンク5成功、GUI 1,216成功、表示・一時配布スモーク各418検査成功。Windows x64・Electron 45.6.1。標準配布先は更新していない。言語間操作の未解決202項目は引き続き別途確認が必要。

DEV-218 の案内は接続確認を明示操作に限定し、既存の設定・セッション・依頼欄を利用する。接続失敗と遅延応答の取消を単体検証し、実GUIで開閉・再表示・設定と依頼欄への移動を確認した。表示スモークで長いプロジェクトメニューが画面下端からはみ出す問題を検出し、起点と実寸に基づく配置へ修正した。Windows通常3,648成功・5スキップ、リンク5成功、GUI 1,220成功、表示・一時配布スモーク各418検査成功。Windows x64・Electron 45.6.1。標準配布先は未更新。

<a id="plan-evidence--2026年12月22日の再開検証"></a>
### 2026年12月22日の再開検証

DEV-177 の静的監査でソース全文を実行内共有する案を逐次3反復で比較した。中央値は約2.66秒から1.58秒、読み取りは約4,721から1,339へ減ったが、最大メモリは約81 MiBから83 MiBへ増えた。資源増加を避ける制約に従い採用せず、実装を戻した。

Windows x64・Node.js 22.15.0で通常3,661成功・5スキップ、リンク専用5成功、GUI 1,226成功。非表示GUIは通常権限で起動直後に失敗し、Windows実行環境で再実行して成功した。初回終了の原因は未確定。標準配布更新は自動承認審査が明示承認不足で拒否したため、承認待ち。既存配布物は置換していない。

DEV-171 では UIOP-001〜010 を既存の個別判定・集約判定・表示検証の判定へ対応付けた。集約判定は操作内部の全条件を個別に証明するものではない。参照の静的監査と実行時の成功は区別する。対象9件、Windows通常3,663成功・5スキップ、リンク5成功。製品GUIソースは変更しておらず、直前のGUI 1,226成功・非表示成功の証拠を維持する。標準配布の上書きは明示承認待ち。

DEV-180 では依頼トランザクションの準備中と基準スナップショット取得中の停止を再現し、取得前後で停止を確認するよう修正した。停止後の依頼確定と実行を抑止する。対象37件、Windows通常3,664成功・5スキップ、リンク5成功、GUI 1,226成功、非表示・表示・一時配布スモークが成功した。表示記録 d8d8ab7a-5721-41f8-a9af-8bb98dc033ec。Windows x64。標準配布更新は引き続き明示承認待ちであり、一時配布成功を標準配布更新の証拠にはしない。

DEV-120・132 の資料取得と進捗集計で拡張桁IDを扱うよう修正し、取得・照合・項目指定・重複拒否を16検査で確認した。

DEV-135 では DEV-180 の基準取得前後の停止検査を2変異に追加した。Windowsで全件と変更選択を交互順で各3反復し、両変異で全反復の失敗が一致した。取得前の中央値は全件12,872 ms・選択13,352 ms、取得後は12,885 ms・13,518 ms。共有実装のため全件復帰し、短縮効果とCodex利用量の削減は認定しない。外部負荷への帰属は不可。

DEV-135 の比較器に `--acceptance` を追加した。完遂・検出・安全性の必須判定の欠落、候補の失敗、共有利用量の帰属不能を区別する。共有累積値だけの合成比較は終了コード2で保留を返す。現行の取得手段では個別Codex利用量の証拠がなく、採用承認はできない。対象13件とWindows通常3,667成功・5スキップ。

全体負荷の累積値は `node scripts/development-work-measurement.js --cpu-snapshot` で待機を追加せず取得する。実行前区間の両端、作業開始・終了、実行後区間の両端に対応する4値を `before_start`、`work_start`、`work_end`、`after_end` として記録する。 `--load-snapshots` で差分を算出し、イベント集計の `system_load_snapshots` に同じ値を渡せる。欠測・高負荷・前後の変動時は時間差の解釈を保留する。全体負荷には測定自身を含み、外部処理への帰属はできない。

DEV-171 の UIOP-016〜018 に要約、復帰点、アーカイブ復元を追加した。各操作の固有判定を対応付け、正本の全契約で共有スモークごとの判定参照を必須にした。参照欠落と異なる保存結果を契約テストで検出する。実操作の成功は直前のWindows表示・非表示スモークの証拠と区別する。

DEV-171 の UIOP-019〜024 に知識メモ編集と一般取込・世界情報・JSONカード・PDF・キャラクターブックの個別結果を対応付けた。`node scripts/ui-operation-contracts.js --unmapped` で未対応判定の候補を列挙できる。構造検査や表示集約の項目を含むため、候補を操作欠落とは断定しない。現時点の契約24件、候補は要分類。実行時の成功はWindowsスモークの証拠と別に扱う。

DEV-171 の UIOP-025〜033 にプロジェクト作成・改名、会話分岐・依頼編集・回答再生成、定型依頼取込、モデルプリセット管理・取込・接続プロフィール管理を追加した。モデルの集約判定は各スモーク内部の保存・取消・復元条件を確認した。対象16件、Windows通常3,674成功・5スキップ。製品GUIソースは変更していない。残る未対応候補の分類と実操作の受け入れは継続する。

DEV-171 の UIOP-025〜033 にプロジェクト作成・改名、会話分岐・依頼編集・回答再生成、定型依頼取込、モデルプリセット管理・取込・接続プロフィール管理を追加した。モデル操作は集約判定の内部条件を確認した。対象16件、Windows通常3,674成功・5スキップ。製品GUIソースは変更していない。残る未対応候補の分類と実操作の受け入れは継続する。

DEV-136・139・143 では会話の依頼編集とメッセージ操作のDOM待機を変更通知へ移した。初期状態、変更通知、期限、例外時の監視解除を検査する。IPCやプロセス終了などDOM外の状態待機は従来の条件確認を保持した。対象117件、Windows通常3,675成功・5スキップ、リンク5成功、GUI 1,227成功、非表示・表示・一時配布スモーク成功。Windows x64の一時配布アーカイブ1,813項目。時間短縮効果は未測定。標準配布更新は明示承認待ち。

末尾空行整理後の最終GUI指紋 `eb1907f1600e2a79b8418b53ffc6276e68c3eae451abeb2c8c885480fcdc66df` で非表示・表示・一時配布スモークが成功した。標準配布先は未更新。

DEV-136・139・143 の会話DOM待機は対象属性だけを監視し、文字データ変更の監視を省く。非同期条件を拒否する検査を追加した。Windows通常3,675成功・5スキップ、リンク5成功、GUI 1,227成功、表示・非表示・一時配布スモーク成功。最終GUI指紋 `cb3f2d5e27f509b7ae77c73656253c9eb19d62e38ad0c6b1dc089247e9c4ac9b`。CPU・時間の改善量は未測定。

DEV-120 の公式共有Codex枠から比較用数値だけを抽出する処理を追加した。2026年12月22日03時15〜16分の取得は週間枠11%で一致した。リセット時刻は同一。共有枠の丸めと他作業の影響があるため個別作業の節約は未確認とする。対象14検査成功。

DEV-177 の複数行検査663候補を再照合した。表記一致2群は会話本文の横幅と折返しの異なる状態、設定検索と設定全操作の到達性をそれぞれ検査しているため保持した。同一ファイルの表記一致17群には異なる実行経路や状態を含む。表記だけで削除せず、実行対象と失敗条件を引き続き照合する。

2026年12月22日、DEV-120の抽出処理追加後のWindows通常検証は3,676成功・5スキップ。指紋は 563da36d25e2db2bc103777aeba2f214e98a02e2ea18d3a0c7c14115f29fc39c。DEV-200の境界対応表19参照はすべて存在する。共通規則と実環境の証拠照合は継続する。

Windowsリンク専用検証は5件成功。指紋 7149dc492b1138c2786c8b93a69226c19fe9d3e8a9c980c682b68b1b373ed8cd。標準配布先の既存成果物の上書きは実行許可の自動審査で明示承認が必要とされた。アプリ終了の回答だけでは上書き承認を確認できず、標準配布更新は未実施。

DEV-180 では回答確定中と復帰点取得中の停止を個別に再現した。確定済み回答を保持し、停止後の復帰点関連付けを抑止する。対象38件、Windows通常3,677成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。標準配布先の上書きは未承認。

DEV-180 では作業領域索引の保存先へ取消signalが渡らず、停止後も書込みが確定する経路を再現して修正した。作業取得・作業領域解決・状態取得の各待機中の停止も検証し、後続処理と古い状態返却を抑止した。Windows通常3,679成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。

DEV-136・139・143 の補助GUI操作の同期DOM条件を変更通知待機へ統合した。表示・非表示・英語版で同じ待機を使う。設定保存失敗の検証は期待するエラー状態を待ち、再起動用証拠を真偽値で保存する。途中の表示・配布スモークは失敗した。初期の保存失敗判定の詳細は取得できず、原因の確定はできない。診断項目を追加し、最終状態でWindows通常3,680成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。

DEV-120・132・135 では資料取得の短時間測定を0.001 ms単位に変更し、採否器に時間・再試行・出力量・呼出数の分布比較を追加した。Windowsで識別子組 REQ-014/POL-018、DEV-120/135、DEV-171/180 を交互順で各3回測定した。全文取得と選択の中央値は順に1.878/1.659、1.988/2.939、1.940/2.632 ms、取得量は47,323/811、261,340/17,632、261,340/14,810バイト。全一致行を保持した。後二組の時間分布は悪化し、外部負荷は未統制。課題完遂・検出・安全性と個別Codex利用量は測定できず、採否器は保留した。作業期間の公式Goal累積差4,790トークンは共有会話全体の値で、取得方式の節約量には帰属しない。対象25検査成功。

DEV-171 はSession管理・復帰点・孤立データ検証のメニュー取得を共通化した。指定行の開閉状態を確認し、開いているメニューを再操作せず、欠落・無効な操作を拒否する。復帰点と孤立データの待機はDOM通知を利用し、非同期読取には100 msの再読取を残す。各操作の保存・取消結果は個別に検証する。Windows通常3,684成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。

DEV-177 の重複候補を照合し、復帰点の共有接続、モデルプリセット、KoboldCpp起動、Project見出し、設定drawerの重複文字列検査を整理した。各専用検査を保持し、分類を docs/TEST_BOUNDARY_COVERAGE.md に記録した。候補は1,406から1,399、完全一致群は22から16へ減少した。異なる入力や安全境界を検査する同文は保持する。対象220検査、Windows通常3,684成功・5スキップ。GUI実装変更なし。

DEV-171 の UIOP-034〜036 に孤立データ清掃・会話書き出し・関連会話検索を追加した。非表示GUIの実行中判定にも失敗条件を接続し、清掃の取消・読戻し・実ファイル消失・削除量を確認する。契約テストは変更前に失敗し、変更後に17件成功した。Windows通常3,689成功・5スキップ、リンク5成功、GUI通常1,230成功、非表示・表示418判定・一時配布スモーク成功。通常記録は `runtime/test-performance/run-af9289b4-2363-43e1-801a-ceb90b4e5881.json`。非表示GUI指紋は `9054f88cc6b3d38dceca8b0fdd8436d07e430e76f60b11877bab97ee2b675cd8`。標準配布先は未更新。未対応候補500件には構造検査も含まれ、操作欠落数とは扱わない。

DEV-171 ではメニュー倍率切替の固定120 ms待機を表示領域の成立確認へ変更した。Windows通常3,690成功・5スキップ、リンク5成功、GUI通常1,231成功、非表示・表示418判定・一時配布スモーク成功。非表示記録は `ae7274c5-5f33-4d12-8df5-b0c97134fbb1`、GUI指紋 `7fed88443d13b6be9bde3adf684ba9587b00f46745a54fe15b9c30a6141aa532`。Windows x64、Electron 45.6.1。時間短縮量は測定していない。標準配布先は未更新。

UIOP-037〜039 にコマンド許可、MCPツール承認、Web調査の判定を追加した。契約テスト18件成功、Windows通常3,691成功・5スキップ。通常記録は `runtime/test-performance/run-3edebfa6-a612-45b6-8dc6-67c9285989cb.json`。GUI実装は直前の全件検証から変更なし。契約39件、未対応候補497件は構造検査を含むため分類を継続する。

DEV-195 の変更前基準をWindows x64で各5回逐次測定した。通常全件は中央値12,437 ms、90百分位12,778 ms、リンクは1,877・1,901 ms、非表示GUI全件は91,656・92,161 ms、会話差分Nodeは4,560・4,633 ms、メディアの非表示GUIは1,286・1,304 msだった。90百分位は5標本の最近順位を使う。各回の環境・指紋・資源・システム負荷は `runtime/test-performance/` に記録した。初回観測と反復を区別できるが、OSキャッシュの冷温と外部負荷は制御できていない。メディア差分のNodeは共有依存により全件へ戻った。以後の変更の性能改善量は別途測る。

DEV-197・171 の機能別GUI準備を既存のDOM通知待機と非同期状態待機へ統合した。機能別設定の保存確認が自動操作されず待機が期限超過する問題と、プロジェクト重複検証の待機関数欠落を再現し修正した。確認専用の共通処理を使い、失敗診断は固定の判定名と操作番号だけを報告する。設定・プロジェクト・会話・メディアの機能別検証はGUI指紋 `060380eb9e1e023f3c5f5477653f15844abf95f79f46f3df6de18cb82affcca6` で成功した。Windows通常3,695成功・5スキップ、リンク5成功、GUI全件・表示418判定・一時配布スモーク成功。標準配布先は未更新。

DEV-171 の UIOP-040〜041 に追加依頼の挿入と回答継続を対応付けた。契約19検査、Windows通常3,696成功・5スキップ、GUI全件が成功した。通常記録は `runtime/test-performance/run-1cdebc75-7434-4605-90a4-bd0b6fdcdf49.json`、非表示記録は `7e252ac7-311a-499f-88e6-50c91583e5c8`。GUI実装は直前の表示・一時配布検証から変更なし。契約41件、未対応候補495件は操作欠落数を表さない。

DEV-171 の共有スモーク3群を照合した。設定初期化の取消と確定・再起動は UIOP-001・042 に分け、変更確認は UIOP-015 に保持した。セッション管理の名前・分類・タグ・削除は UIOP-011〜014、知識メモ編集と形式別取込は UIOP-019〜024 に対応する。各群の準備は共通処理を使い、固有判定の重複は0件。設定初期化の集約判定への誤対応を修正し、表示版の確定判定も監査対象に追加した。契約20検査、Windows通常3,697成功・5スキップ、リンク5成功、GUI全件・表示418判定・一時配布スモーク成功。通常記録は `runtime/test-performance/run-6559bb2e-e59a-418b-8874-60d3b220e036.json`、非表示記録は `d0f8fabe-226b-4edf-b3a0-ac7af235f10c`。候補526件には表示・構造の判定も含まれ、未検証の操作数を示さない。標準配布先は未更新。
DEV-197 では設定タブの無条件描画フレーム待機を、選択属性と表示領域の成立待機へ変更した。期限超過は失敗として記録し、例外時も表示設定へ戻す。対象14検査、Windows通常3,698成功・5スキップ、リンク5成功、GUI全件・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-b23871ef-4e5f-4a44-a49a-fc144b17ab64.json`、非表示記録は `6a53c74e-734a-404e-bccd-e282380f0dae`。設定タブは42 ms、設定検索は7,150 ms、設定レイアウトは9,459 msだった。単発値のため短縮率は未判定。検索のスクロール安定確認と実際の状態遷移の区別は調査を継続する。

DEV-199 では旧台帳の宣言索引と分類監査の読取結果を同一監査内で共有した。新しい監査では読み直し、読取失敗は失敗のまま伝播する。旧台帳の3回検証を交互順で3組比較し、読取852回から284回、中央値702 msから256 msだった。外部負荷は未統制。Windows通常全件は3,700成功・5スキップ。記録は `runtime/test-performance/run-0c18b88d-80db-4f9a-902a-b197e72927b7.json`。分類監査は1,737 ms、旧台帳は1,072 msだった。直前の通常全件はそれぞれ2,734 ms、964 msで、単発値のため分類監査の短縮率は未判定。

逆依存検査では共有依存判定と逆依存表の間で同一ソースのimport解析を共有した。メディア変更の3組交互比較では選択112件が一致し、中央値は144 msから136 msだった。変更内容が異なる場合は再解析する。選択評価と合成変異4件は成功し、Windows通常全件は3,701成功・5スキップだった。記録は `runtime/test-performance/run-5702aad0-e5e8-4500-8727-3c8a2dd295aa.json`。外部負荷は未統制。

DEV-177 では設定タブの生成・モデル欄の欠落と漏出を状態検査へ追加し、重複する文字列検査を除いた。復帰点操作、セッション操作アイコン、JSON修復の共通接続も専用検査へ集約した。別入力・別モジュール・異なる副作用は保持した。棚卸しは単一行1,389候補、複数行663候補で、候補数は重複確定数を表さない。Windows通常全件は3,699成功・5スキップ。記録は `runtime/test-performance/run-0daf70d3-9534-403e-8b25-7592df86f62f.json`。削除した重複接続に依存していた逆依存検査を、Composition rootと修復検証器の実依存に分けて確認した。

DEV-120 では公式Goal累積を6,884,298から6,936,059トークンとして観測した。期間差は51,761トークン、経過累積差238秒。共有週間枠は11%だった。期間全体の値であり、個別変更の節約量と同条件比較は未確定。

DEV-208 では遷移比較器 `scripts/evaluate-workflow-transitions.js` を追加した。記録済みのRouter提案を許可先で検査し、決定的判断との一致、拒否、欠測、許可外提案を分ける。合成6例では決定的判断4/6一致、提案は取得済み5例中4件一致、許可外提案1件、欠測1件だった。呼出し数は仮定値で実モデルの測定ではない。曖昧な判断へのRouter追加の採否は実モデルの品質・費用比較まで保留する。

2026-12-22の追加検証で、Executorの動的遷移先が不正でも変更確定が先行する問題を再現した。結果の遷移先を検証してから変更を確定するよう修正した。許可外、欠落、型違いでは検証・確定アダプターを呼ばない回帰を追加した。DEV-228では段階別の測定数・欠測数・中央値・95百分位と全体時間の欠落・重複を診断に追加した。段階間の時間は包含関係があるため合算しない。対象104件成功。Windows x64で通常3,792成功・6スキップ、リンク6成功、GUI 1,261成功、非表示・実表示・一時配布スモーク成功。非表示は通常権限で起動直後に終了し、昇格実行で成功した。標準配布版を更新し、506ファイルの検証に成功した。通常記録は `dbe637e0-9abe-40c3-a7f0-539804fca4fe`、リンクは `783f0732-af73-44ba-9647-08e8c0c93c4f`、非表示は `1bb5618a-03ea-4a40-a3b4-9580cb92a0f7`。実モデルでのRouter比較と時間診断の照合は未実施で、両項目は実施中を維持する。

Windows通常suiteが596ファイルで起動時にENAMETOOLONGとなった。引数長に応じて直列に分割し、台帳監査の各バッチの証拠を集約する。重複記録は曖昧として扱う。通常は2バッチで3,704成功・5スキップ、リンク5成功、GUI全件成功。通常記録は `runtime/test-performance/run-d5b5340c-6cb1-42bf-bc15-b4599b587609.json`。台帳実行監査は980成功・13スキップ・失敗0・未観測0で、スキップが残るため完全とは扱わない。非表示GUI記録は `0336b536-1dd5-42a0-b5e0-ddd4603924e9`。

通常台帳監査の13スキップは3件のリンク専用テストに対応した。許可されたリンク専用台帳監査では13参照すべて成功し、失敗・未観測・スキップは0だった。通常とリンクの証拠を別々に保持する。

DEV-209 では再計画済みの証拠を別の所見に言い換えても再計画しないよう変更した。現依頼の再計画履歴にない証拠と所見の両方を要求し、履歴の証拠が欠ける場合も再計画を拒否する。証拠の表記はUnicode正規化と空白整理で照合する。意味的に同じ別表現の判定は保証しない。実行器の回帰で変更確定が1回に留まり、未検証状態を報告者へ渡すことを確認した。保存・取消後の再実行拒否も既存検査で確認。Windows通常3,706成功・5スキップ、リンク5成功、非表示GUI・実表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-04757709-6790-4104-b1a4-a28fab45545d.json`、非表示記録は `63ee7e2d-b117-4fa7-8e4d-1bfd1884f349`。標準配布先は未更新。
DEV-136・139・143 では依頼入力のプロンプト検査をDOM変更通知で待機するよう変更した。表示・非表示の両経路で同じ待機を使用する。Windows x64の通常3,721成功・5スキップ、リンク5成功、GUI全件・非表示・表示・一時配布スモークが成功した。通常記録は `runtime/test-performance/run-6bb29c39-d100-48dc-ab32-f579fc32c319.json`、リンクは `run-56457b7b-25fe-4873-90b8-d1299fbe8367`、非表示は `run-9a94f83c-60b4-4a54-b0e5-3b19a27d6954`。表示151秒、一時配布174秒。改善量の同条件比較は未実施。標準配布先の上書きは承認待ち。

DEV-136・139・143 ではコピー検査の周期待機をDOM変更通知へ移し、再描画後のセッション行を再取得する。表示版の初回と再確認でメッセージ計測が失敗した。直前の成功文言を次の計測結果として扱う経路を修正し、結果を初期化して新しい通知を待つ。実際の計測と会話不変の判定は維持する。Windows x64の最終検証は通常3,725成功・5スキップ、リンク5成功、GUI 1,238成功、非表示・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-3866278f-fd50-4253-badb-d8bd1bb8da82.json`、リンクは `a7afdade-a10c-497c-a7b1-144d21b234ce`、GUIは `a66088d0-97f7-45bf-a1b3-b3ad468e1755`、非表示は `996b5b14-c1bd-4a1c-aedc-b9e008b63705`。表示154秒、一時配布176秒。標準配布先の更新は明示承認待ち。

DEV-120 の公式Goal累積は2026年12月21日21時55分付近UTCの7,494,453から22時13分付近UTCの7,605,228へ増加した。期間差は110,775トークン、累積経過差1,107秒。検証と調査を含む会話全体の値であり、個別変更の節約量は判定できない。

DEV-226 では明示的な事前質問を実行器・セッション保存・CLIへ接続した。質問IDと回答を照合し、未回答・古い回答・取消ではロールを起動しない。回答は操作許可を付与しない。保存先Adapterを通した待機・再開とCLI引数を合成検証した。Windows通常3,731成功・5スキップ、リンク5成功、GUI 1,238成功、非表示・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-b92647a5-a4cc-450f-8752-60dddaced6ef.json`。表示初回は終了コード1で個別原因を取得できず、再確認は成功した。実行中の不足情報の自動判定とGUIでの回答入力は未実装のため、実施中を維持する。標準配布先の更新は明示承認待ち。

DEV-226 ではCoreの構造化質問を待機状態へ保存し、GUIの入力・取消とIPC経由の再開を接続した。現在の依頼と回答IDを照合し、取消を停止として保存する。実ロール契約と合成モデル応答による再開、ダイアログのDOM操作、IPCの引継ぎを検証した。Windows通常3,737成功・5スキップ、リンク5成功、GUI 1,240成功、非表示・表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-ecab2732-2bab-4cda-8eef-7a2be9781564.json`、リンクは `89a2f50f-100c-4d77-87f5-d0398cc63d73`、非表示は `0155bf7c-a7aa-4331-a5f4-bd5a37aff6a7`。新規質問の実モデルでの判断品質と実画面での回答操作は未確認。標準配布更新は明示承認待ち。

DEV-177 では拡張入力欄の高さ判定の重複する識別子存在検査を除いた。操作結果への接続、CSS境界値、伸縮と取消は保持した。対象4件、Windows通常3,737成功・5スキップ。通常記録は `runtime/test-performance/run-a55c04b1-481c-411f-8c28-812920bb32a2.json`。GUI製品ソースと実表示の条件は直前の検証から変更なし。

新規依頼が前回の確認回答を引き継がない回帰検査を追加した。Windows通常3,738成功・5スキップ。記録は `runtime/test-performance/run-26130f84-a5d3-484f-b85a-7c16bf1cd746.json`。実装ソースは直前のGUI・配布検証から変更なし。

DEV-120 の今回の公式Goal累積は7,896,359から7,939,013トークンへ増加した。期間差42,654トークン、累積経過差321秒。検証と待機を含む会話全体の値で、個別変更の節約量には帰属できない。

DEV-226 の確認ダイアログを共有レイヤーへ移し、実表示で質問・未入力・回答・取消・フォーカス復帰を検証した。初回の表示スモークは共有レイヤー外配置を検出し、修正後に成功した。Windows通常3,739成功・5スキップ、リンク5成功、GUI 1,242成功、非表示・実表示・一時配布スモーク成功。通常記録は `runtime/test-performance/run-68885335-6bfe-4ab1-8cc5-a6ea43d95b47.json`、GUIは `fe115e1f-bdd5-42c4-a1b0-a69e52d81e70`、非表示は `819bf643-be26-489f-804f-609ce18f5172`。実モデルの質問判断品質と標準配布更新は未確認。

DEV-138・139・143 の行ホバー準備で、表示済み対象のスクロールと固定2フレーム待機を省いた。画面外では即時スクロール後に位置とヒット対象の成立を期限付きで待つ。実表示でセッション・プロジェクトの前後状態とフォーカスを確認した。Windows通常3,741成功・5スキップ、リンク5成功、GUI 1,243成功、非表示・実表示・一時配布成功。実表示全体153,293 msは単発値で、短縮率は未確定。

DEV-266 を完了した。優先度・先行完了と個別成果・共有範囲を計画内で定義し、未知ID・循環・重複を拒否する。実計画でDEV-212の保留とDEV-238の成果欠落を検査した。Windows通常3,747成功・5スキップ、記録は `runtime/test-performance/run-9d7a17ea-9656-472e-b870-50212d8fcc95.json`。GUI製品ソースは変更していない。選び直した先頭はDEV-120、独立候補はDEV-195。DEV-212はDEV-265・228の完了待ち。

DEV-120 の公式Goal累積は7,939,013から8,049,907へ増加した。期間差110,894トークン、累積経過差1,742秒。複数作業と検証を含む会話全体の値で、個別作業の節約量は未確定。

DEV-195 のWindows x64通常全件を5回逐次実行した。各回3,747成功・5スキップ、時間の中央値13,916 ms、90百分位15,152 ms、範囲13,697〜15,843 ms。システム混雑参考値は0.699〜0.896で、1回は判定上限0.85を超えた。OSキャッシュ状態も不明なため改善量の比較は保留する。記録IDは `d0d4aa14-3d12-45b5-b1af-db7df1ffff2b`、`71a3e6e3-134a-4c2d-b93f-1a27cc3a089f`、`16df7347-68d7-488d-a00b-96de39dc72c8`、`a3fdd211-e9c1-4163-8e9c-13f7f8f0b492`、`f0dca7c5-4f6a-4043-bbaf-2b70bf3b0f56`。各記録は `runtime/test-performance/` に保存した。

DEV-136 の直接遅延候補を `node scripts/audit-test-waits.js --classify-delays` で位置・時間・関数候補・条件・移行判断とともに列挙する。235候補のうち231は字下げから推定した条件ループ、4は単独待機である。単独候補はOpenAPI必須入力検査の次の処理機会待ち0 ms、補完操作の再実行前20 msが2箇所、Sessionロックの失効経過待ちである。補完の2箇所は状態条件への置換候補、失効検査は実時間が必要になる。条件候補231箇所のうち173は直前の条件文を取得できず、ループ本体・間接呼出し・期限の用途確認が残る。静的推定は実行時の分類を保証しない。対象7件成功、Windows通常3,749成功・5スキップ、記録 `runtime/test-performance/run-e940d5ee-f95d-43b7-9837-b8194c80dd4f.json`。

DEV-177 の指定ファイル棚卸しに所属テスト名を追加した。単純な最上位宣言だけを判定し、不明時は空にする。GUI証拠契約の一致候補は異なる操作の転記、設定操作の実寸は検索遷移と全詳細の別経路、折返し検査は異なる入力状態であり保持した。対象14件成功、Windows通常3,750成功・5スキップ。記録 `runtime/test-performance/run-7e116238-6a51-4567-b67d-fba4edeae2bb.json`。表記の異なる同義検査の全照合は継続する。

DEV-136 は一行の条件ループ内の遅延も抽出する。拡張後は350候補で、条件ループ346、単独4。条件文を取得できない230候補と間接呼出しの確認は残る。対象8件、Windows通常3,751成功・5スキップ。記録 `runtime/test-performance/run-bdf9822b-e445-4371-81ee-684a17f3c6cb.json`。

DEV-120 は進捗照会の `--brief` で根拠を末尾400文字に制限し、省略を明示する。全文照会は従来どおり利用できる。対象8件成功。実作業の利用量削減は未測定。

DEV-120 の同一照会をWindowsで各1回実行した。DEV-120全文は2,459バイト・63 ms、簡潔表示は1,515バイト・68 ms。出力差944バイトは観測値で、トークン削減量と速度改善は未測定。Windows通常3,753成功・5スキップ、記録 `runtime/test-performance/run-9b6d2aba-7eec-4a8b-90b0-8cfc02a66b6a.json`。

DEV-136 の `--classify` は全対象のタイマー候補を用途不明162、直接遅延352、失敗期限36、条件待機5、固定待機7、製品時間仕様1に仮分類する。推定は行内の構文に限り、実時間や間接経路の確認は残る。対象9件とWindows通常全件は成功した。

DEV-136 の監査引数は検査と棚卸しの同時指定を拒否し、検査が別操作に置き換わることを防ぐ。対象10件、固定待機API検査の違反0件、Windows通常3,754成功・5スキップ。記録 `runtime/test-performance/run-55d5d286-e346-4065-9200-da3e018af6c5.json`。

DEV-120 の公式Goal累積は8,049,907から8187696トークンへ増加した。期間差137789トークン。複数作業を含む会話全体の値で、個別作業の削減量には帰属できない。

DEV-140 はKoboldCpp合成プロセスの後始末で、終了後も残る2秒タイマーを既存の終了通知待機へ置換した。通知時の期限解除と期限切れ時の購読解除を合成時計で検証した。Windowsの127.0.0.1限定スモークは2,272 msで成功し、子孫・リスナーの終了を確認した。通常3,755成功・5スキップ、記録 `runtime/test-performance/run-a4bf68ba-b44f-4e24-aaac-17e3a14c33cd.json`。短縮量の同条件比較は未実施。

DEV-195 は資源計測の事前実行とOSキャッシュ状態を分離した。外部申告がなければキャッシュは未確認として保存する。Windows x64の実計測は事前13,775 ms、測定14,406 ms、システム混雑参考値0.724。通常3,756成功・5スキップを確認した。1測定のため改善率は判定しない。対象25件成功。リンク専用5件成功、記録 `runtime/test-performance/run-cd2180d6-690a-4107-9c37-0fd486d9cbbd.json`。

DEV-140 は失敗時の合成HTTP起動確認を40 msごとの再接続から、listen完了後の子プロセス出力通知へ移した。通知後も実際のloopback応答と子孫終了を確認する。分割出力、終了、期限時の購読解除を合成テストで検証した。Windows専用スモーク2,213 ms成功、通常3,757成功・5スキップ。記録 `runtime/test-performance/run-02cf98e0-4bf2-4fff-bfca-b9fdaaffe1ea.json`。短縮率は未測定。

ユーザーが配布版更新を継続的に明示許可したため、`AGENTS.md` に反映した。Windows x64、Electron 45.6.1で標準配布先 `dist/electron-windows-x64/Ataraxia-win32-x64` を更新した。 `node scripts/verify-desktop-package.js` は506ファイル一致、欠落・差異0件。実行ファイルSHA256は09717b9e379fd9b28a96a38c7f0549f6edda1843a64c23a3274262b25ec14457、配布アーカイブは6618b2eadc990896c5182b6a0b626a2316979bf1f1678f88a5f05fc7387839f。以前の上書き承認待ちは解消した。

DEV-140 はWindowsのコマンド専用スモークで3,762件の実行と子ツリー終了を確認し、KoboldCpp専用スモークで起動・失敗・応答期限・後始末を確認して完了した。最新の通常全件は3,758成功・5スキップ、記録 `runtime/test-performance/run-d80700d6-3df2-4672-bcef-d84ab496aa0b.json`。

DEV-201 の `clarification-required` と `clarification-layer` を `--compare-stages` で逐次評価した。両変異とも通常全件と差分選択が同じ失敗を検出した。各比較で全件3,310件、差分725件、失敗1件。初回は監査済みテストの指紋変更により全件へ戻った。固定文字列の検査だけの変更を照合し、動的参照の監査指紋とその依存指紋を更新した。任意の依存変更で全件へ戻る検査は維持した。比較は各1回で、速度改善量は未確定。

DEV-120 は `node scripts/measure-progress-output.js --run` で進捗照会の全文と簡潔表示を5組交互順に逐次比較できる。状態・依存判定・必要な根拠末尾の一致と改変の検出を確認した。Windowsでは出力量の中央値と90百分位が3,125から2,182バイトへ減少した。時間中央値71/73 ms、90百分位76/75 ms。共有負荷と個別モデル利用量は欠測で、時間改善とCodex節約の採否は保留した。記録は `runtime/development-work/` の組順で全文 6dcf8b30-1fac-48fb-a43f-e3a6eb08739f、485322e6-7f52-4b11-ae0d-4981e36cad7c、7022cb58-1b60-43e6-9155-8dccc340210d、898ce102-757b-4db8-b9b1-636cf14efd9a、2911a4a0-e49d-4864-aaf5-a19e6c4cc2fb、簡潔表示 fc026a6a-f002-476d-ab31-7369a0ce9574、c0282a10-965c-41aa-ab2d-d4a0e8416ea5、0586851c-1316-42a5-a232-dcd3e4065759、87475a83-20fa-4562-a3f2-e3df52f3b1be、1dbdfbd6-825f-4d8d-aec9-0ba0b6f719e5。

2026年12月22日の最終Windows x64検証は通常3,759成功・5スキップ、リンク専用5成功。通常記録は `runtime/test-performance/run-6041a332-1123-4b87-b769-c2f6bcefcd2b.json`、リンクは `runtime/test-performance/run-a060ff3a-1b9c-43b2-a328-4426500e36b0.json`。開発用照会測定の変更はGUI製品ソースに影響しない。

2026年12月22日、DEV-136 に `node scripts/audit-test-waits.js --review-indirect` を追加した。テストとGUIスモークの待機ヘルパー呼出し候補339件を位置・名前付きで列挙する。主な候補は waitFor 311件、waitForState 12件、注入された準備待機等13件、プロセス終了待機2件、削除再試行の delay 1件。呼出し先と実時間の意味は未確定で、動的な別名や複数行の呼出しは網羅を保証しない。通常3,760成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-9f5c149d-2796-4d8c-b889-a032f407f8f4.json` と `runtime/test-performance/run-f2dbdffd-7be4-49bf-9bd1-23dccae71c34.json`。

2026年12月22日、DEV-136・139では補完ダイアログの初回・再表示と取消完了をDOM変更通知で待機する。固定20 msの2箇所を除去し、取消結果の文言、下書き保持、古い候補の拒否、採用結果の検査を維持した。生成コードの置換文字列残留を表示スモークで検出し、接続検査を追加して修正した。Windows x64の通常3,761成功・5スキップ、リンク5成功、GUI 1,244成功と非表示・表示・配布スモーク成功。通常 `runtime/test-performance/run-4ada12fb-7c92-41aa-bd4b-a213091780d3.json`、リンク `run-c5f59401-e182-43d2-9b39-7e17b03455d4.json`、非表示 `run-b1a0efd1-77b6-48bd-ac51-79701641edb7.json`、表示 `run-ecd7f609-50bd-4fba-aa10-a3d84295d16b.json`。表示要約器は形式未対応で終了2となったため表示結果は保存記録で確認した。配布スモークは終了0。標準配布Windows x64を更新し506ファイル一致。実時間短縮量は未測定。

2026年12月22日、DEV-203のGUI実行器で検証例外と証跡整理例外が重なった際の原因消失を修正した。両例外はAggregateErrorで保持し、検証が終了コードを返した場合はその初回コードを保持する。整理だけの例外は失敗とする。監査済みケース選択に新しい回帰検査を追加した。最初の全件は監査指紋の不一致で1件失敗し、対象検査の内容と依存を照合して更新後に再実行した。Windows通常3,762成功・5スキップ、リンク5成功、GUI1,244成功・非表示成功。記録は `runtime/test-performance/run-26284e23-6449-476f-a872-4b995b1b0ee8.json`、`run-1a98797a-637b-4c56-a77e-ee20e2ebfe61.json`、`run-706c215f-89ab-4a63-9900-e3fddfeb18c4.json`。製品ソースは変更していない。

2026年12月22日、DEV-177・201ではセッション操作、行配置、GUIウィンドウ、キーボードの4契約テストで、同じmain.jsの読取り39箇所を各ファイル1回にまとめた。検査式は保持した。既に読取りを共有するGUI証拠契約は変更しなかった。セッション操作のWindows逐次5回は変更前384・227・232・226・228 ms、変更後323・171・172・174・170 ms。外部負荷とキャッシュ状態は未統制のため時間差は参考値とする。通常3,762成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-3e4e9454-a40e-43e1-8afd-2c42a5bc106d.json` と `run-44faf6de-d573-42d4-ad08-a3cd7c6f49fc.json`。製品ソースとGUI操作の条件は変更していない。

2026年12月22日、DEV-177・201でUI操作契約の全体監査を10回から専用検査1回へ集約した。各操作固有の期待判定は維持し、正本とGUIソースの読取りも実行内で共有する。Windows逐次5回の対象テストは変更前478・326・333・327・330 ms、変更後389・237・236・233・237 ms。外部負荷とキャッシュ状態は未統制で、時間差は参考値。対象20件、通常3,762成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-75d5cda3-0f78-4492-8f92-a8520ed98311.json` と `run-2a79d9ee-91df-4adc-bed8-395986c5eae2.json`。製品ソースは変更していない。

2026年12月22日、DEV-201・204でUI操作契約の重複ID許容と未登録スモーク判定許容の合成変異を追加した。全件と通常差分は双方2失敗を検出し比較一致。差分は共有スクリプト変更のため全件3,767件へ復帰した。各1回の観測で時間改善は判定しない。追加の一覧検査に伴い動的参照の監査指紋と依存指紋を更新し、未知の変更で全件へ戻る検査を保持した。Windows通常3,762成功・5スキップ、リンク5成功。記録は `runtime/test-performance/run-9b138432-e7e9-4b73-9746-2b5fdd4d468c.json` と `run-2d3bc940-8050-4bc9-ad48-9b848dcf66da.json`。

2026年12月22日、DEV-204 の描画変異を `npm run smoke:electron` で確認した。Windows x64、Electron 45.6.1、可視418検査成功。共有ホバー変異は全件2対象と代表1対象で検出した。個別変異は代表のみでは見逃し、例外指定後に検出した。祖先限定は兄弟要素の変化を見逃した。実画面では全対象と全矩形の検査を維持する。`npm run smoke:electron:hidden` も成功したが、描画変異の証拠は可視側に限る。

2026年12月22日、DEV-136 ではOpenAPI設定の空送信後の0 ms待機を除き、同期的なHTML必須入力の `invalid` と `submit` の抑止を確認する。捕捉リスナーは例外時も解除し、誤送信時は副作用を防いで検査を失敗させる。対象テスト2件、Windows通常3,766成功・5スキップ、リンク5成功、GUI 1,241成功、非表示・可視418検査・一時配布スモーク成功。非表示記録は `runtime/test-performance/run-34cdf392-59aa-466b-8314-d6b78e91ccc6.json`。標準配布はGitHub名前解決失敗後、インストール済みランタイムと全73ファイルが一致する既存ローカルZIPを指定して成功した。Windows x64の506ファイル照合成功。0 ms待機の除去による短縮量は未測定。

DEV-120・135 の公式Goal応答から `--goal-snapshot` でGoal識別子と累積トークンだけを抽出する。Goal作成時刻が異なる場合は別スコープとし、不正値は欠測として終了2を返す。今回の実応答では9,121,422から9,143,287へ増加し、共有スレッド期間差は21,865だった。個別作業への帰属や比較対象の品質一致は証明できないため、節約の採否は保留する。対象20件、Windows通常3,769成功・5スキップ。

DEV-136 のOpenAPI設定・操作・英語表示の25 ms周期待機を共有DOM通知へ移した。資格情報削除後のフォーカスは `focusin` も購読し、DOM変化を伴わない移動を検出する。期限・例外・成功時の解除を確認した。旧呼出し形式を固定した契約テストの失敗を修正し、Windows通常3,768成功・5スキップ、リンク5成功、GUI 1,243成功、非表示・可視418検査・一時配布スモーク成功。非表示記録は `runtime/test-performance/run-78bb13b7-7383-4adc-aea5-869af21dda68.json`。標準配布は前回照合済みのローカルZIPを使用し、Windows x64の506ファイルが一致した。時間短縮量は未測定。

2026年12月22日、DEV-208の遷移比較に同一取得事例での改善・悪化・両者正解・両者不正解を追加した。欠測は比較分母から分離する。許可外提案はゲートが拒否しても提案の正解に数えない。合成6例では取得5例中、改善2・悪化2・両者正解1・両者不正解0、欠測1。対象5件成功。記録済み提案の比較であり、実モデルの品質・費用比較は未実施。

2026年12月22日、DEV-136ではコマンド許可規則のGUIスモークの25 ms周期待機をDOM状態通知へ移した。保存・拒否・復元後の保存内容はIPCで照合する。Windows通常3,813成功・6スキップ、リンク6成功、GUI 1,263成功と非表示・実表示・一時配布スモーク成功。記録は通常 `4433f0fa-fd15-44cb-868e-9389c831a53d`、リンク `7754f862-8a9c-4fb0-8142-65b11135f274`、非表示 `46a610ee-0df6-4aeb-a8e2-e71c306dfdda`、実表示 `5c37a048-528f-47ab-85b6-e6acc195b3d8`、一時配布 `e9188b6d-0628-487a-b0ac-fcc1ccb67276`。標準配布版を更新し510ファイルの照合に成功した。時間短縮量は未測定。

2026年12月22日、DEV-132では一致行の継続取得に資料のSHA-256を追加した。同じ検索条件で `--offset` と `--document-sha256` を指定し、変更・範囲外・複数対象を拒否する。DEV-132の実資料で全5一致のうち先頭2件と次の2件を指紋一致で取得した。対象13件、Windows通常3,814成功・6スキップ。記録は `b73187e9-b627-48a3-9fa9-a4e27ede624e`。会話継続方式の実利用量比較は未確認。

2026年12月22日、DEV-256の比較器は隣接する反復で順序が交替しない場合を保留する。DEV-202では所有マーカー作成失敗時に残存先と原因を報告し、所有未確認の領域を保持する。対象9件、Windows通常3,816成功・6スキップ、リンク6成功。記録は `ecf10056-e302-4444-a388-1ae9bc1fc63b` と `d4c9a693-4ab2-4d60-9d4b-fddb1d7d39ef`。Vite実測と副作用分類の全件照合は未完了。

DEV-202では公開スモーク21コマンドの主な副作用と実行条件を docs/TEST_BOUNDARY_COVERAGE.md に整理した。公開コマンドの追加・欠落・重複を検出する。合成領域2件を逐次交互に操作し、識別子衝突と別所有者の指定を拒否し、他方の内容が残ることを確認した。実並列負荷は追加していない。対象38件、Windows通常3,818成功・6スキップ。記録は 79a9e79d-77bd-4496-bd7a-2b70043a23fd。通常suite全テストの副作用と間接経路の照合は継続する。

DEV-177の監査に単純な includes と正規表現の表記違いの候補抽出を追加した。同一テスト・同一変数・同一リテラル・同じ肯否に限定し、正規表現のフラグや境界が異なる場合は統合しない。現行全件の追加候補は0群。変数の状態は別途確認する。対象9件、Windows通常3,819成功・6スキップ。記録は b26bbe5a-c8f2-4957-8371-e9dd5ff3110c。複雑な式と異なる入力状態の意味照合は継続する。

2026年12月22日、DEV-223の生成予算で要求の二重上限を拒否し、応答時は要求オブジェクトの変更にかかわらず内部の予約量で計上する。過大応答は確定前に拒否する。対象82件成功。Windows通常3,820成功・6スキップ、リンク6成功、GUI非表示・実表示・一時配布成功。記録は通常 96ffc0d3-68f6-42b3-8a84-b65fa7682874、リンク cb9a24da-891f-4986-8271-a005164e973f、GUI b7bf226e-2071-43f3-a275-332bbb63e97d、実表示 22048b11-9926-46dd-8290-432219d3af32、配布 0615e80b-8d7f-49a3-9b0e-733be0c76067。標準配布510ファイル照合成功。実モデルの使用量・中断復旧の照合は未実施。

2026年12月22日、DEV-223では開始時の予算上限を保存し、再開時の変更・削除・旧記録の上限欠測を照合待ちとして拒否する。実行中の設定変更も予算へ反映しない。新しい依頼では旧予算を破棄する。対象185件成功。Windows通常3,822成功・6スキップ、リンク6成功、GUI非表示・実表示・一時配布成功。記録は通常 ba40f34f-2232-40cc-8cb6-e14eb799d685、リンク 34098654-d309-4892-ad6d-b140fac1321c、GUI 81d31e46-9fa1-422a-82c2-288bda53454e、実表示 6f013196-6190-49f3-acfc-931a46c11ba0、配布 c09c564a-1b3d-4933-833e-92a941a81ffd。標準配布510ファイル照合成功。実モデル使用量の照合は未実施。

2026年12月22日、DEV-228のWorkflow診断に段階ごとの成功・失敗・取消・停止別の測定数、欠測数、p50、p95を追加した。実行イベントから診断までの集計と本文非記録を確認した。対象93件成功。Windows通常3,823成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 a8a15648-3306-4517-8521-a7d4b79ecdd8、リンク 36738c63-2444-49b3-8977-aadb5fa5ba86、GUI 3d6eff48-edc9-4a92-92b8-302ab90b192e、実表示 83cbb42d-505b-4dd3-bf79-1203cec843e9、配布 b24e7408-6ccb-47bb-93ab-b23fa09f243f。標準配布510ファイル照合成功。実モデルによる時間比較は未実施。

2026年12月22日、DEV-208の遷移比較器で呼出し数・入出力トークン・経過時間の記録を受け取り、両方式の値が揃った同一事例だけを指標ごとに集計する。欠測は分離し、負値・不明な項目・提案欠測時のRouter測定・整数超過を拒否する。対象6件、Windows通常全件成功。記録 d009a3f4-8d66-4e06-989c-2794500dd531。実モデルの測定とRouter採否は未確定。

2026年12月22日、DEV-224の固定採点票に変更前の存在と前後差分の条件を追加した。既存ファイルの更新と新規作成を区別し、内容だけが合う誤った作業を拒否する。実変更Adapterを通した合成領域とCLIで照合した。対象25件成功、追加の実変更対象3件成功。Windows通常全件成功、記録 33e660c1-70da-48a9-83dc-d1edebf46d63。独立した人手レビューと実モデル成果の照合は未実施。

2026年12月22日、DEV-210の圧縮結果を保存前にトークン計測し、目標超過・欠測・不正値を拒否する。元の構造化結果と由来は保持する。対象85件成功。Windows通常3,826成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 b11f4be9-68d1-48b6-a24d-a1765c4319bd、リンク f80f2f90-a449-4f48-ba42-8b280515c141、GUI a80d2067-d871-4e33-b3bd-8fd656a0e1dd、実表示 09b734e6-e34c-40b1-90b2-bf3368c576b2、配布 dd9a87a3-02ab-4435-b1d3-de76782a5fb7。標準配布510ファイル照合成功。実モデルでの圧縮品質は未確認。

2026年12月22日、DEV-225では履歴境界を用いて過去の依頼の推測・外部資料と現在の根拠を区別する。圧縮・Core入力への引継ぎと境界不正を検証した。対象88件成功。Windows通常3,827成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 e0b5b7e4-22f4-4822-b09b-60c18e2b87cf、リンク b074f809-7bb0-4f81-8aae-a7d62a66a64f、GUI ca05bb3e-a704-4d0e-9331-d63b6654bafa、実表示 433b6212-610a-43a7-a1be-7cc985312aa5、配布 e856d8e3-a87a-4c81-90d9-e27216d5e84b。標準配布510ファイル照合成功。実モデル回答の由来保持は未確認。

2026年12月22日、DEV-223の再開で経過時間欠測を拒否し、時計逆行時も予算消費を停止する。対象86件成功。Windows通常3,828成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 92af367a-400c-4bf8-a4ea-c3c94cb30beb、リンク dac61ca3-9218-4e0d-9af7-f5fc883a5939、GUI 874e9135-4c16-4a21-8ce0-40977d6f5093、実表示 a9b70349-4fbc-45a6-b902-e45e0982700b、配布 4622a70e-ee00-4ad8-9ac6-c460f854117a。標準配布510ファイル照合成功。実モデルでの使用量照合は未確認。

2026年12月22日、DEV-223の初回セッション名生成と再試行を依頼予算に計上し、使用量を段階再開へ引き継ぐ。実ロール実行器の合成通信で上限後のCore要求を拒否し、保存・再開後の累積を確認した。対象110件成功。Windows通常3,831成功・6スキップ、リンク・GUI非表示・実表示・一時配布成功。記録は通常 08877c26-53f1-4295-a334-1dbbc3b3404f、リンク 3613bf82-5ea2-4929-b31a-80b5fecfccf9、GUI 5688141d-f0b4-4b9c-a2ed-35ebf4729cff、実表示 5f0317b7-c09e-40fe-bf7d-5553d60b162b、配布 7c581ce1-1d59-423c-a26b-4ba7a093eee1。標準配布510ファイル照合成功。実モデル使用量は未確認。

2026年12月22日、DEV-239の反例評価を小数境界へ拡張した。隣接するIEEE 754表現可能値を検査し、負数・符号付きゼロ・非有限境界を区別する。固定合成5例は通常検査で不具合0件、生成検査で5件検出、正常対照の誤検出0、追加18検査。対象6件、Windows通常全件成功。記録 1151fbac-068e-447e-a747-1723247a9281。製品実行経路は変更していない。DEV-120の公式Goal累積は06時26分22秒UTCに10,679,581、06時28分15秒に10,694,143トークン。期間差14,562は調査・実装・検証を含む同一会話の値で、方式別の削減効果へ帰属できない。共有週間枠は両観測15%。実課題の独立比較は未確認。

2026年12月22日、DEV-238の合成評価で全観測を使う基準と予算付き判断を同じ4例で交互順に実行した。両方式の期待結果と検査数・時間を別々に測定する。基準7検査、予算内6検査、結果一致3例・変化1例、誤結論は両方式0。時間は逐次の単回測定で外部負荷を統制せず、モデル利用量は欠測。対象4件成功。実課題での通常調査との品質・費用比較は未確認。
2026-12-22にDEV-208の空の条件名、比較値欠落、非配列の遷移、無効な動的項目を実行前に拒否する検証を追加した。モデル・変更確定が呼ばれない回帰を含む関連111件が成功。Windows x64で通常3,844成功・7スキップ、リンク7成功、GUI 1,263成功、非表示・実表示・配布スモーク成功。通常記録は 3411bb22-bfd9-4c0b-9109-7346acca5f0e、リンクは 93b889ec-ea24-4302-b96e-640971c40ec0、非表示は a265243d-c365-4364-8a83-59ea49779c2e。標準配布版を更新し510ファイルの照合に成功。Routerの実モデル比較は未実施のためDEV-208は実施中を維持する。
2026-12-22にDEV-235の容量観測をWindowsのstatfsへ接続し、明示実行の容量診断を追加した。実領域で確認し、欠測・取消・許可不足のテストを実施。接続・ツール・許可の実観測は未接続のため未確認。通常3,848成功・7スキップ、リンク成功、GUI全件・非表示・実表示・配布スモーク成功。通常記録55c01535-a010-435a-a407-6005cbe5b200。標準Windows x64配布511ファイル照合成功。DEV-135の公式共有枠は同じ10080分期間で開始時と終了時とも15%。丸めと共有利用のため個別作業の消費量や削減効果は確定できない。
2026-12-22にDEV-235の明示診断へコマンド承認指紋の照合を追加した。標準入力の設定時点で判定し、許可は変更しない。合成入力と方針変更後の拒否、実CLI出力に承認内容がないことを確認した。接続・ツールの実観測は未確認。Windows通常3,850成功・7スキップ、リンク、GUI全件・非表示・実表示・配布スモーク成功。通常記録fd2a66e9-2c75-4216-a28b-52ea7c346f91。標準Windows x64配布511ファイル照合成功。
2026-12-22のDEV-135再測定で、失効していた実表示スモークの固定URL監査指紋を再照合した。変更時の全件復帰検査を保持した。失敗時に未起動バッチまで集計必須としていた不具合を修正し、実行済みバッチ数と計画数を出力する。部分成功は成功扱いしない。最終版で小変更は全件中央値13,610 ms・選択5,631 ms（610対125ファイル）、GUI変更は13,595 ms・5,185 ms（610対99ファイル）だった。GUI変更の3反復中1回は高負荷のため時間効果を保留する。失敗調査の未読検索変異は3反復すべてで同じ2件を検出し、中央値10,218 ms対5,377 ms。対象範囲全体の検出同等性と個別利用量は未証明。Windows通常3,851成功・7スキップ、リンク・GUI全件・非表示成功。通常記録b4b22f5a-9cde-4031-b5d9-879d4ca74aee。変更はテスト基盤のみで配布実行物のソースは変更していない。
2026-12-22のDEV-135で共有コマンド承認の旧指紋変異を3反復比較した。全件と選択は全て同じ5件を検出し、中央値は10,140 msと10,747 ms。選択は安全のため全件へ復帰した。これは後続のDEV-235変更前の観測であり、利用量と全範囲の検出同等性は未証明。DEV-235では指定ツールファイルの存在・アクセス診断を追加し、Windows実環境で起動せず確認した。通常3,853成功・7スキップ、リンク・GUI・実表示成功。配布スモークは初回失敗、詳細未取得のため原因不明。診断付き再実行は成功。標準Windows x64配布511ファイル照合成功。通常記録bac4c8f9-c471-4017-9302-c3fc85c87e7e。モデル接続と実行可能性は未確認。

<a id="plan-evidence--2026年12月22日-vite比較の判定"></a>
### 2026年12月22日 Vite比較の判定

2026年12月23日、ユーザーは Vite と React の取得を明示的に許可した。公開 npm レジストリからの取得は許可済みとし、同じ範囲で再承認を求めない。取得許可は Vite 開発サーバーの採用決定を変更しない。

2026年12月22日、ユーザーはViteとReactの取得を改めて明示的に許可した。公開npmレジストリからのViteの取得・比較とReact・React DOMの取得・段階導入は許可済みとし、同じ取得範囲で再承認を求めない。Vite開発サーバーの採否はDEV-256の測定結果に従い、React移行はDEV-259以降の受け入れ条件に従う。2026年12月23日、ユーザーがViteとReactの取得許可を再確認した。公開npmレジストリからの取得は許可済みであり、同じ範囲の再承認は不要。

DEV-256はVite開発サーバーを不採用とした。DEV-259ではReactの本番依存とローカル配布を実装し、実アプリの逐次比較とWindows配布検証を完了した。詳細は現在の進捗表を参照する。

2026年12月23日、DEV-258のWeb依頼実行を確認した。更新APIは認証・Origin・JSONを検査し、実行は既存の会話経路へ接続する。再送IDと所有セッションを照合し、許可経路のない変更とコマンドを拒否する。モデル接続は数値ループバックに限定した。Edge接続を開いたまま待受終了すると終了待ちが残ったため、終了時に接続を閉じるよう修正した。配布スモーク初回はZIP取得待ちで期限を超え、照合済みローカルZIP指定後に成功した。

<a id="plan-evidence--2026年12月23日-gui検証の追加証拠"></a>
### 2026年12月23日 GUI検証の追加証拠

DEV-205では実表示の背景パネルをぼかし有無で交互に3回、各24間隔測定した。中央値はぼかし有効18.0、17.55、17.7 ms、無効18.0、17.6、17.65 msだった。初回有効時は最大89.4 msで20 ms超が2回あった。外部負荷とGPU使用量は統制・測定していないため、負荷差の確定は保留する。

DEV-104の英語検査は翻訳テンプレートを参照し、保存・取消・警告の表示を確認した。DEV-105に関連する画面検証では、表示前の操作対象を一度だけ測定して失敗を固定する経路を修正した。非表示検証のWindows長パス問題に対応して所有マーカー付き短縮パスを使用し、Electron側の所有確認と一致させた。以前のEPERMの原因を長パスだけに確定したわけではない。

最終Windows x64検証は通常3,993成功・7スキップ（c7502a8d-4f6a-4ccd-a5c3-e454a4b8130b）、リンク7成功（2036ab35-af7f-498a-af97-c736e417ddf6）、GUI 1,351成功（44daa5f8-d520-4feb-9cae-a4e7c0cd7407）、非表示成功（c8120ee5-b814-4ac7-a7db-e26f8df96caf）。日英表示と配布スモーク成功。標準配布563ファイルを照合し、アーカイブSHA-256は 3b3fe454fd2796ccd105fdf04d60c500f4956d74210454ebf1d525d0e4224043。DEV-105の全画面の状態別操作証拠は引き続き未完了。

<a id="plan-evidence--2026年12月24日-loopback-workflow-再生成契約"></a>
### 2026年12月24日 loopback workflow 再生成契約

DEV-202のNode CLI loopbackスモークで、再生成時のAPIロール列が「Reporterのみ」という古い期待と、仕様上の「候補snapshot復元後に現在のCore設定からworkflowを再実行」が食い違っていた。期待をCore・Researcher・Reporterへ更新し、Core合成応答に必須の`clarification_questions`を補った。合成応答のスキーマ診断とパスを伏せた失敗メッセージも証跡へ追加。127.0.0.1限定の実経路は52要求、候補切替、rollback、所有領域の清掃まで成功（`node-cli-workflow-loopback-2026-12-24T02-03-54.975Z-b452148de78244328b8e7dac910d5c27.json`）。Windows通常4,134成功・7スキップ（`f49efd1f-4927-4994-b375-81c3d092db14`）、リンク7成功（`fcdbf99a-b1bc-401f-8f12-259aa311109f`）。DEV-202の通常suite全体における副作用と実中断経路の照合は継続する。

<a id="plan-evidence--2026年12月24日-gui状態待機の追加証拠"></a>
### 2026年12月24日 GUI状態待機の追加証拠

DEV-136の待機棚卸しで、`runGuiSmoke`内のJSON修復にあるキャンセルdialog、確認dialog、修復完了の3条件を20 ms周期の再読取から既存のDOM変化通知待機へ移した。続けてテーマ保存失敗、設定パネルの開閉、保存状態、プロジェクト行・作成dialogの確定、フォーカス復帰の7条件を、20/25 ms周期の再読取から既存のDOM状態通知待機へ移した。期限と最終状態判定を維持し、フォーカス移動は `focusin` も購読する。待機移行後の実時間短縮量は未測定。最新棚卸しは直接267・間接411・未分類および動的証拠不足678、指紋 `1aab529ed44dde491b8dd2b3c8110bb18f502aee9eb77b185a83e7a696bb6195`。固定待機検査の違反0件。GUI契約133件成功、Windows通常4,136成功・7スキップ（`81ec900e-06e2-40d0-9d0b-0de9cfbca0c3`）、GUI 1,393成功・非表示Electron全検査成功（92,055 ms、`369383f4-3222-47e8-a4bf-356123fb5d10`）、リンク検査7件成功（`42589bf4-ddaf-4181-8c9f-2aa12d4ea8b89`）。通常権限での非表示起動は環境コード2147483651で失敗したため、許可済み昇格検証の成功と区別して記録する。標準Windows x64配布を更新し、`app.asar`内の `src/electron/main.js` と `src/electron/gui-smoke-state-wait.js` がソースとSHA-256一致することを確認。Electron 45.6.1は既存node_modulesランタイムから一時ZIPを作成し、外部取得なしで使用した。一時ZIPは所有マーカー照合後に清掃済み。残る直接候補と間接候補の個別経路、動的証拠、標準配布の起動スモークは未確認。

<a id="plan-evidence--2026年12月24日-依存選択の設定検索変異"></a>
### 2026年12月24日 依存選択の設定検索変異

DEV-196の設定検索で英語の最大Web検索結果数の検索先を誤った設定へ変える変異を比較した。全件と選択実行は各3回、いずれも同じ1件の失敗を検出した。全件10,852〜12,006 ms、選択5,478〜5,630 ms。全件のシステム負荷率は0.85を超え、時間差を高速化効果とは認定しない。広範な順位反転では失敗名の要約が欠け照合不能だったため、完全な失敗証拠を取得できる限定変異を採用した。

同日最終検証はWindows x64 / Node v22.15.0で通常4,173成功・7スキップ（記録43230e6e-bcb2-4296-8d0e-ecf6187bfc72）、リンク専用7成功（記録beec1c87-7b4a-41d5-b0fa-8669aff20dc9）。依存選択の重要変異全範囲の照合は継続する。

<a id="plan-evidence--2026年12月24日-プロジェクト操作待機と配布gui検証"></a>
### 2026年12月24日 プロジェクト操作待機と配布GUI検証

DEV-136・197のプロジェクト名変更、再生成、削除、アーカイブ、知識メモ、クイック依頼の待機を共通のDOM通知・低頻度再読取へ移した。成立値、8秒の期限、失敗診断を維持した。非表示GUIは1,407件、実表示は422項目成功。待機時間の短縮率は外部負荷を統制していないため未認定。

配布GUIの改名でEPERMが再現した。Windows名前空間形式と通常形式の再試行を検証する回帰を追加した。隔離領域と起動方式の比較では、所有マーカー付きシステム一時領域で成功したため、Windows配布GUIの合成データを同領域へ配置する。OS側の詳細原因は未確定。標準Windows x64配布ビルドと独立配布スモークは成功した。

DEV-203の配布スモークは全操作証拠の検査を維持し、成功時の詳細配列を件数に集約する。最終出力の結果JSONは3,466文字、配布GUI422項目成功。Windows通常4,177成功・7スキップ（a774473b-c84f-46b4-8a69-9d795a7d369e）、リンク7成功（4fd13c35-ba70-486c-b3f5-73959616a991）。GUI全件は修正後に成功（fde307ee-2fe4-4446-9f14-01bbae4a6702）。

<a id="plan-evidence--2026年12月24日-会話操作待機と検査の照合"></a>
### 2026年12月24日 会話操作待機と検査の照合

DEV-136・197で会話切替、メディア、プリセット操作の7つの真偽待機をDOM通知と100 msの補助再読取へ移した。従来の5秒・6秒の期限と未達時のfalseを保持する。通知成立・期限・例外時の購読解除を検査した。最新棚卸しは直接244、間接415、未判定・動的証拠不足659、指紋a08617d0a1a719980e6c6eeeef3a4700fee26bbaf69eaf7a70a524e1444fc087。実測短縮率は未認定。

DEV-177の安全境界候補9箇所を入力と検出対象で照合し、観測根拠、GUI接続、表示寸法、グラフ破損時の復帰、期限計算、マイク権限の構造検査として保持した。判定済み84、残り単一行1,587・複数行649、古い指紋0。表記一致群の未判定0。その他の個別判定は継続する。

Windows x64で通常4,178成功・7スキップ（da3c3108-fd9c-4bf8-9590-4e88ab246f38）、リンク7成功（059fd3de-d5a0-4680-b915-ac8cfa9398e6）、GUI1,409成功・非表示（52929ca7-ae47-4df6-9d02-2f41c3cfa7dd）、実表示422項目、標準配布ビルド・配布GUI422項目成功。

DEV-136のSessionロック失効待ちは、実際の更新時刻が変化せず失効時間を超えたことと単調時計の待機時間を記録する。専用スモークで意図したSIGKILLを異常終了として拒否する問題を修正し、指定した子のSIGKILLだけを許容する回帰検査を追加した。Windows実測は予定2,848 ms、実際2,863 ms、観測したロック年齢2,266 ms（失効2,000 ms）。回復と清掃は成功した。待機棚卸しは直接244・間接415、指紋 `fa1e054542b0f1ec753554f4b88bfe2902e17122b74488b5b28b235a859ede11`。残る経路の動的証拠は未取得。DEV-203関連のWindows通常4,179成功・7スキップ（5809efee-50fb-47e6-8e8e-0185de26fe06）、リンク7成功（a7fd57a6-6470-4647-8d09-f16344bfe66e）、GUI1,409成功・非表示成功（ca228a64-4e28-417f-82b8-25c5aabc03c9）。

<a id="plan-evidence--windows-ui-automationの操作到達性"></a>
### Windows UI Automationの操作到達性

DEV-107では実UI Automationの名前・種類に加えて、表示、有効、キーボード到達性と操作パターンを確認する。初回はボタンをInvokeのみに限定して失敗したため、Toggle・ExpandCollapseも照合する。メイン画面の設定ボタン・依頼欄と設定画面の検索欄はすべて条件を満たした。Windows通常4,179成功・7スキップ（3f8a878a-c9c7-4ae5-86e6-4a4505ec160c）、リンク7成功（f0c172d3-e491-42f5-89c2-1fe3e91ec014）、GUI1,409成功・非表示成功（b138f915-30d2-4b24-95b6-48c3aa7326bc）。実スクリーンリーダーの読み上げ・操作とOS強制色は未確認のためDEV-107・108は保留を維持する。

設定検索欄をUI AutomationのValuePatternで変更し、空欄への復元まで検証した。設定ボタンのExpandCollapseは状態取得後の操作がChromiumで成立せず、操作成功とは判定しなかった。検索値変更に伴う動的な結果要素は既存の操作監査後に生成し、監査対象の混入を防ぐ。検証前に設定ボタンを表示位置へ戻す。Windows通常4,180成功・7スキップ（f1238b3e-97e7-4e04-bdad-4471bfe8398d）、リンク7成功（795b4a69-cc92-43eb-aa30-f9543ea63f87）、GUI1,410成功・非表示成功（1554455d-229e-4285-8ac4-8a2399b53b1b）。表示版・配布版各422項目成功。標準Windows x64配布ビルド成功。実スクリーンリーダーとOS強制色は引き続き未確認。

UIAの検索値変更が実際の入力イベント、検索結果表示、クリア後の状態復元を引き起こすことを検証した。Windows通常4,180成功・7スキップ（8850594b-f671-4d9e-bc5a-8c8b7d9de43c）、リンク7成功（4cff7191-a7e7-4877-a0bf-8fd5e2e0c02b）、GUI1,410成功・非表示成功（a3bfa125-b88b-49d0-ae95-36e70747b7c7）。表示版・配布版各422項目と標準Windows x64配布ビルドが成功。実スクリーンリーダーとOS強制色は未確認。

DEV-203の責務表を選択・計画・起動・集計・証跡整理に分離し、Electron Node実行器を追加した。版確認・バッチ・証跡整理の終了未確認で125を伝播し、所有領域を保持する。合成失敗注入で3経路を検査した。Node 24の既定レポーターが変異検出のTAP解析と不一致だったためTAPを明示した。GUI全件で長い入れ子パスのrenameがEPERMとなり、Windowsでは短い所有一時領域を使うよう修正した。短縮後のGUIは成功したがEPERMの原因をパス長だけに確定はできない。Windows通常4,181成功・7スキップ（91d536d1-3b37-4075-aded-765b09a739e7）、リンク7成功（de39ab57-2b13-4dce-bd01-d8b5c0c03d3d）、GUI1,410成功・非表示成功（691680d2-1593-44fe-8def-9590df58c8ed）、Electron Node4,181成功・7スキップ。全実行器の分割前後の同条件時間比較は未確認。

DEV-201の会話・索引の重要経路で `snapshot-before-cancel`、`snapshot-after-cancel`、`conversation-read-route`、`conversation-write-route`、`index-write-cancel` を `--compare-stages` で各1回逐次比較した。全件・選択とも各3,325件で同じ失敗証拠を検出し、5件の照合が一致した。共有変更のため選択は全件へ復帰しており、短縮効果や全GUI経路の同等性は未認定。

DEV-177では英語GUI契約84箇所を、翻訳参照、実操作結果、拒否・復元、アクセシブル名、再読込後の操作台帳など18群に分け、構造保持の理由を記録した。実行器契約の再確認で古い指紋1ファイルを更新した。判定済み168、残り単一行1,550・複数行603、古い指紋0。表記一致群の未判定は0。その他の個別判定は未完了。

DEV-177ではセッション操作契約75箇所を照合し、既存2箇所を除く73箇所を19群で保持した。削除契約も警告・取消・信頼経路・フォーカス復帰・一時通知監視の検出対象を照合し、25箇所を6群で保持した。残る個別判定は未完了。

2026年12月24日最終確認ではWindows x64、Node v22.15.0で通常4,181成功・7スキップ（0fefe7f2-a836-48e1-9db6-891e97b445e3）、リンク7成功（c99f9cb4-0774-4a70-be9c-027a01a098cb）、GUI1,410成功・非表示実操作成功（d13863c3-eb9a-4cc3-9b7f-3aa5b4f8ada3）。UI Automationの検索入力・検索結果・解除も成功。実スクリーンリーダーとOS強制色の対話確認は未実施。

DEV-203では5実行器をGit HEADの実行器と現行依存を固定して逐次比較した。通常・Electron Node・GUI全件とNode CLIスモーク・隔離コンソールはいずれも両版成功。時間・指紋・測定範囲は docs/TEST_BOUNDARY_COVERAGE.md を参照。単回測定で外部負荷未統制のため速度改善は未認定。

2026年12月24日、DEV-196・201の変異比較でElectron Node実行器の固定ローダー監査指紋が古く、全差分が全件へ復帰する回帰を検出した。固定electron参照とGit引数を再監査して指紋を更新し、変更時に再監査へ戻る検査を追加した。GUIケース選択側の依存指紋も更新した。設定検索のspecificity・未読・日付変異は全件と選択で失敗が一致し、選択は770・962・962件、全件は各3,325件だった。単回の外部負荷は未統制のため速度改善率は認定しない。Windows通常4,181成功・7スキップ（af60acb7-5019-4c3a-b463-c423c0e0f67b）、リンク7成功（dae62622-5ade-4225-bb4c-706dd2dde1b8）、GUI1,410成功・非表示成功（a0309d42-a379-4fb9-9fb8-12e819bfc69e）。初回の通常検証は依存指紋の古さで失敗し、更新後に成功した。

DEV-196・201の監査指紋修正後、GUIサムネイル3変異、確認質問2変異、UI契約2変異を全件・差分で逐次比較した。失敗は全7件一致し、差分は772・775・538テストを選択した。証跡所有・参照・リンク・評価成功根拠の4変異も一致し、差分は89・42テストを選択した。コマンド許可3変異と再試行取消・遅延応答の2変異は全件復帰し、各失敗が一致した。各1回の測定で外部負荷の影響があるため、速度改善率は未認定。

2026年12月24日、DEV-136・197でMCP OAuth解除のstatusとフォーカス待機をDOM変更・focusin通知へ移行した。期限8秒・2秒と最終状態判定は維持。待機候補は直接242・間接415、動的証拠不足657、指紋62827f916dd783f99f7e9d7af7344866fca742d5e5238af56ca80e5b9af06de1。全経路の動的証拠は未取得。Windows通常4,182成功・7スキップ（9844041d-af3a-4f13-80d8-3c827e7b01a7）、リンク7成功（0c17c680-ee17-486a-967c-80cedb086659）、GUI1,410成功・非表示成功（e4eec2b6-2f67-4e73-b8ea-b483eaa5f732）。
表示スモークのProject名称変更でEPERMと子孫パス285文字を観測したため、Windows表示スモークも所有付き短縮一時領域へ移した。再実行は422項目成功。EPERMの原因をパス長だけには確定できない。Windows x64配布ビルド成功。配布スモークは設定検索・モデル保存・フォーカスで一度失敗し、次回は検査名のない例外、標準配布物直接実行と再度の配布スモークは422項目成功。失敗分類で通常のstartupログを原因と誤認しないよう修正した。間欠失敗の原因は未確定。

DEV-136・197ではモデル設定保存、個人プリセットの各保存・削除・フォーカス、取込操作の固定間隔pollをDOM・focusin通知待機へ移した。各期限5秒・2秒・8秒と状態判定を維持。表示・非表示・機能別の呼出しに同じ待機関数を渡す。待機候補は直接238・間接415、動的証拠不足653、指紋f94bc6db44cd6822dca02e580d373a361f338433b57c790d7488a27f567cb671。Windows通常4,182成功・7スキップ（1739b4ff-4d82-4db8-a652-01021ab82ec8）、リンク7成功（88402c91-f4c5-4352-bffb-3ee2f4425142）、GUI1,411成功・非表示成功（9a9bdff1-ef29-4884-b9b5-829b502bb20a）、表示版・配布版各422項目とWindows x64配布ビルド成功。前回の間欠失敗の原因が解消したとは未認定。

DEV-136・197の設定検索では、局所検索と解除後の復元をDOM通知待機へ移し、高倍率の位置安定は描画フレームを観測する。フレーム停止時の25 msは再読取の代替期限とし、従来の5秒期限と3回の安定観測を維持した。待機候補は直接234・間接415、動的証拠不足649、指紋464e2d70b5f14fa9cbbe22bc2d49ce8fd95df71808ecb631e00b94a6037172d2。Windows通常4,182成功・7スキップ（9ce11876-3654-4c25-bec4-d6f1922a5a97）、リンク7成功（87bf2395-9573-4532-be65-893424d1af30）、GUI1,411成功・非表示成功（d6bbbb78-b9f0-44e6-8a42-a0e233616297）。表示・配布版422項目とWindows x64配布ビルド成功。

DEV-136の明示診断にNodeタイマーの候補位置別集計を追加した。node scripts/trace-test-waits.js --file tests-node/platform/koboldcpp-process-port.test.js は成功し、1プロセス・1実行文脈、観測12位置、未観測637位置、破棄0。候補指紋464e2d70b5f14fa9cbbe22bc2d49ce8fd95df71808ecb631e00b94a6037172d2。呼出し位置間の時間は重複し、タイマー存続時間は待機時間を直接表さない。GUIレンダラーと未実行経路は未観測であり、全候補の分類は未完了。

待機診断の追加後、テスト分類、ファイルシステム境界の検証先、再監査指紋とその依存指紋を更新した。Windows通常4,186成功・7スキップ（cc4917ad-9e23-471e-8e05-6e885af597a3）、リンク7成功（2b40de66-f24b-491e-8ebe-64e745e50631）。診断は明示実行に限定し、GUI製品ソースは変更していない。

DEV-177ではProject操作ダイアログ53箇所と高倍率スモーク42箇所を追加照合した。再試行条件、保存参照、共有層、閉じた表示、操作証跡、実測対象と復元を分類台帳へ記録した。残りの個別判定は監査コマンドで集計する。
DEV-107はユーザーがOS設定の変更を許可しないと回答したため、Windows全体の強制色とナレーターの有効化は実施しない。既存のウィンドウ内強制色とUI Automationの証拠を維持し、実支援技術・OS強制色は未確認として保留する。DEV-108もこの条件が未達の間は完了にしない。

DEV-177では設定検索の追加42箇所も分類した。安全なテキスト描画、固定欄の寸法、高倍率の状態待機、実コントロールの配置・フォーカス、詳細グループの網羅と復元を照合した。監査時点で判定済み403、残り単一行1,419・複数行512、古い指紋0。同一表記群の未判定0は全個別判定の完了を意味しない。

DEV-177ではProject行、GUI操作補助、GUI証跡契約の310箇所を追加分類した。所有対象の限定、操作結果の伝播、描画・復元・診断経路を照合した。監査の判定済み713、残り単一行1,218・複数行403、古い指紋0。関連190検査が成功した。

DEV-177ではGUI証跡、設定ナビ、操作行、配置、入力、翻訳、取込、復帰点などの追加782箇所を照合した。入力・表示状態・失敗条件と検査の接続を台帳に記録した。判定済み1,185、残り単一行895・複数行254、古い指紋0。Windows通常4,186成功・7スキップ（ff1fb973-0203-407a-9a1e-812d7f742cec）、リンク7成功（b6dfe6e2-821f-4f45-b0ac-c78199b72f77）。

DEV-136では待機診断の集計に候補ファイル・計測器・実行テストの指紋照合を追加した。成功した記録の観測位置を重複排除し、失敗・欠測・古い記録を拒否する。KoboldCppプロセス接続テストは649位置中12位置を観測し、637位置は未観測。GUIレンダラーと依存先全体の同一性は未検証。待機の用途分類は継続する。設定参照定義の変更時に対象テストを選択できなかったため、選択表に専用のApplicationテストを登録した。Windows通常4,188成功・7スキップ（3dea256e-c91b-46da-97cc-5e36f24fcd54）、リンク7成功（8d803beb-644e-4932-8818-f63d917cfcac）。

DEV-136ではGUIの同名待機20位置とプロセス準備・終了17位置を個別に照合した。描画遷移、通知、永続状態、製品APIの期限と注入時計を区別し、指紋変更時は再判定する。静的照合は実行時の観測を保証せず、残りの候補と動的経路は未判定。Windows通常4,190成功・7スキップ（206c1ddf-2e93-46f1-9ac5-482ce6dba1d9）、リンク7成功（8e9ec1c5-357e-49f1-88df-1f56eb8c1df7）。

DEV-197ではキーボード操作の破棄確認とSession選択をDOM・フォーカス通知待機へ移し、保存確認は通知と250msの再取得を併用した。実表示のSessionホバーは別対象の準備完了を拾って失敗したため、対象行のホバーと期待内容が同時に成立するまで待つ。最終ソースのWindows通常4,190成功・7スキップ（dda2afc8-fbf5-4bd6-ae81-722718458443）、リンク7成功（a27767ee-136c-4a84-8ffd-2ee55981d030）、非表示GUI成功（a296d27a-6883-4d6f-92c1-5eb0762535fc）、実表示422項目成功。通常権限での非表示起動は開始前に失敗し、権限付き専用実行で成功した。Windows x64標準配布ビルドと独立した配布スモーク422項目が成功。標準app.asarのSHA256はD9F7715FBD83B2E571C466E8473E56B01B00BB288D8FD07830D4C6D0029994EA。DEV-136の候補は直接228・間接417、指紋97e1091145801e83e718e92a6b27e755d175597543021faf694b23ee4f64c3f7。プロセス接続テストで12位置を観測し633位置は未観測。

DEV-197では会話切替と順番待ちの編集・取消・削除をDOM・フォーカス通知と状態再取得に変更した。進行表示の一時的な描画判定は通知待機で不安定になったため、既存の描画条件付き待機を維持した。旧ループ構文に依存した契約検査は期限とフォーカス条件を確認する形に変更した。Windows通常4,190成功・7スキップ（0ee74aee-dded-4da3-a45f-cf3c015bef36）、リンク7成功（128f1011-8092-47e8-9093-7fab4abc6f43）、非表示GUI成功（fa5be384-3603-4c59-bed3-e3ae2e785f58）、実表示・独立配布スモーク各422項目成功。Windows x64標準配布ビルド成功。標準app.asarのSHA256は6CA9BCD73DF3EEBC70E90B275F4F8D494C084942D8F3D2F1F7AAEFF8D4E975AC。DEV-136の候補は直接216・間接418、指紋de272db1c5177744ca088aa7a468c2b347c67fb70f28ce1c00e74bf25283ae4c。

DEV-136の `--review-status` は静的判定37位置と未判定の直接216・間接381候補を区別する。動的証拠はこの集計へ入力していないため不足634候補と報告する。Windows通常4,191成功・7スキップ（bfc42fc0-bdbe-4dd7-a4e3-a8b0a7089cc1）、リンク7成功（0f498a87-a9a8-4c00-b54d-a54f90db7d87）。

DEV-136の `--review-contexts` はGUI待機229候補から構文木で220呼出しを取得した。局所束縛202件、注入引数18件で、引数の実体は呼出し元の照合を要する。埋め込みRendererコード内の9候補は未解析として報告する。構文上の取得を用途判定や動的観測の完了には数えない。Windows通常4,192成功・7スキップ（7cf10625-046c-4130-81e8-8924e90bc555）、リンク7成功（02108550-b32b-45fd-8946-e9bf6825c872）。

Project検索配置スモークの埋め込み20msポーリング3箇所をDOM通知待機へ変更した。検索結果・解除後の状態と5秒期限を維持する。最新候補は直接213・間接418、指紋b11efd9f559bb3344dc311a3c8e233efc246e6e62b8f9a4bd7d17c66b229473d。Windows通常4,192成功・7スキップ（c8ef92d9-c10c-4b5b-8989-6c2f2be29b7d）、リンク7成功（1e469a22-c516-4390-bcfe-980d8da02d01）、GUI1,411成功。通常権限の非表示起動は開始前に失敗し、専用の許可付き実行は成功（c5dc3367-ded5-4f85-a7b3-40b50fab12f2）。表示版は設定ホバー検査で一度失敗し、再実行422項目成功。間欠失敗の原因は未確定。Windows x64標準配布ビルドと独立配布スモーク422項目成功。app.asarのSHA-256は27EDCE4E0C41D6133A5DA18CF331A459C9826E08BBA5ED12F0A2F463853AB2DF。

設定ホバーの再発診断にタブ識別子と最初の矩形差分を追加した。許容差と欠測の判定は維持する。Windows通常4,193成功・7スキップ（514bf6db-145d-49d6-84f6-a289451a8748）、リンク7成功（6371c45b-1fe2-4851-8732-65462a98d1d8）、GUI1,412成功。通常権限の非表示起動は失敗し、許可付き実行もUI Automation検索操作または復元で一度失敗した。再実行は成功（78c04607-5544-455f-a390-1c6f6c166493）。原因は未確定。表示・独立配布スモーク各422項目、Windows x64標準配布ビルド成功。app.asarのSHA-256はA0E45F5FBB09816B8E0DA2DAD180B8412B5B611CC2632DC42E8CA99F977BCCC5。

UI Automation検索検証は変更と復元の成否を個別に報告する。失敗を成功へ変換せず、検索値は記録しない。合成検査で両失敗を確認し、Windows通常4,193成功・7スキップ（5b90eab2-9e26-449f-afc4-72d98d6ea3a0）、リンク7成功（b0c6750b-06a9-4106-a1c5-d754ab387b30）、非表示GUI成功（27a392f9-112d-40de-a6ab-2e8b1a11fbfb）。検証ランナーのみの変更で標準配布内容は変わらない。

DEV-201のセッション切替で古い履歴を描画する変異と、取消時に世代を更新しない変異を全件・差分で各1回比較した。失敗集合はそれぞれ2件・1件で一致し、差分は安全側の全件復帰となった。時間短縮は認定しない。監査指紋の更新時に通常検査が一度失敗し、依存する再利用指紋を照合して修正した。最終Windows通常4,193成功・7スキップ（d0227bd2-8494-4813-ae45-2f0f4008513c）、リンク7成功（78955e8b-3239-48f5-af21-82c202cf1533）。

DEV-197では追加質問、回答継続、履歴ページング、待機タイムラインの4検査をDOM通知待機に移した。表示・非表示の両呼出しに共通待機を渡し、5秒・8秒期限を維持する。DEV-136の最新候補は直接209・間接418、指紋00360818289b5adf7617ca730b593f87b389609e4ed4403d5a25edb87256c4de。静的判定37位置、動的証拠不足627候補。Windows通常4,193成功・7スキップ（36982ddd-2bef-4e7e-b6bd-9cb55a23094c）、リンク7成功（40d49630-7fd4-4459-8c8c-65694b107887）、GUI1,412成功。通常権限の非表示起動は失敗し、許可付き非表示は成功（125e2b0f-26f5-4d11-9618-2e68179876ab）。表示・独立配布スモーク各422項目とWindows x64標準配布ビルド成功。app.asarのSHA-256はBB8970288A4882294D196612BB1E2CB04DD9F03476C4951FDD52892761209875。時間短縮率は未測定。

DEV-143の性能レポートに失敗率、期限超過、親CPU・終了時RSS・全体負荷の分布と欠測数を追加した。実記録で成功・失敗・スキップと資源値の集計を確認。子のピークメモリは未計測。Windows通常4,194成功・7スキップ（fd22f70e-83f8-4a65-b717-7679e665843b）、リンク7成功（268ea1d7-bf90-498d-9892-ac82efdda14d）。比較条件不足の時間差は保留する。

DEV-197の操作別実測をWindows x64非表示Electronで取得した。設定は検索52 ms、表示設定279 ms、構成1439 ms、モデルプリセット1164 ms。会話はプロジェクト作成36 ms、セッション作成54 ms、応答交換369 ms、分岐100 ms。両実行とも成功しフォーカス取得0回。記録は設定 e032f4c2-bb03-45be-97e6-fbfffb7371ad、会話 00d1796c-ce67-49df-84b0-dd8edfae9bf3。同一UI指紋での単回測定であり、外部負荷を分離した短縮率は認定しない。

Windows x64非表示GUI全件が成功した（955b3404-be4a-4032-8bf3-7d83fc7697c4）。設定レイアウト9753 ms、設定検索12586 msのうちスクロール待機6999 ms、配置読取1 ms、参照IPC 10 ms。日英レイアウト、検索配置45件・翻訳経路30件、表示・状態・副作用・フォーカス監査を含む。単回の経過時間で外部負荷の寄与は不明。

DEV-197は既存の表示・配布検証と今回の非表示全件・操作別記録を照合して完了とした。状態成立・期限・復元の関連18検査も成功。短縮率の認定は行わない。

DEV-201のセッション検索、設定検索、ホバー、保存取消の担当を `TEST_BOUNDARY_COVERAGE.md` に追記した。関連7ファイル59検査が成功。接続契約と実描画の証拠を区別し、重要変異全範囲の照合は未完了のまま維持する。

DEV-201の検索責務についてWindowsで設定検索の対象取り違え、セッション検索の未読反転・日時制約欠落を比較した。各正常基準は成功し、全件と選択でそれぞれ1・2・1件の同じ失敗を検出した。各1組の比較であり、時間短縮や未比較経路の検出一致は認定しない。

セッション履歴の旧応答描画・取消世代更新の変異は全件と選択で2件・1件の同じ失敗を検出した。初回は全件復帰を期待する古い評価条件が失敗した。現行の逆依存選択103ファイルで必要な検査と失敗集合が一致することを確認し、評価条件を修正して再比較した。Windows通常4194成功・7スキップ（1a09ddc4-14c3-4352-b2b6-f1441a40af68）、リンク7成功（98c016b3-e75e-495b-bab8-49efa013e40e）。

DEV-201のパス逸脱拒否をメモリ内の変異で比較した。正常基準成功、共有変更の全件復帰を確認し、全件・選択で同じ1件の失敗を検出した。評価の期待値を修正後、Windows通常4194成功・7スキップ（52b17924-2810-4ae9-9e8e-976bf42167cd）、リンク7成功（b940fffc-6474-4d72-8397-d19930e302e6）。製品実装は変更していない。

保存準備前後の取消と索引書込み取消の3変異も正常基準が成功し、全件と選択は各1件の同じ失敗を検出した。共有変更は全件復帰を維持した。DEV-200の境界対応、GUI責務表、共有部品と報告経路の既存回帰証拠を照合した。比較は各1組で、速度効果は認定しない。

DEV-196のグラフ比較器で検索未読変異を検証した。グラフ正常基準119ファイル962検査が成功し、全件・通常選択・グラフ選択は同じ2件の失敗を検出した。各1組の比較で、外部負荷に帰属する時間差は認定しない。

複合GUI依存の合成グラフにHTML・CSS・動的import・IPC・翻訳・設定・ロール契約を接続した。CSS変更後の差分と全再構築の全辺一致、および各依存からの対象テスト選択を確認した。グラフ関連4検査が成功。実際の共有CSS・翻訳・IPC変更の全件復帰方針は維持する。

DEV-196は実ソースの全グラフ一致、追加・削除・改名・破損時の再構築、共有変更の全件復帰、検索・所有確認などの変異検出を既存記録と照合して完了とした。グラフ選択の本番既定への拡大や全体の時間短縮率は認定しない。

DEV-136の実行記録集計に静的判定との重なりを追加した。所有領域の指定テストを実行し、観測0位置・未観測627位置を区別して報告することを確認。未観測と用途未判定は残す。Windows通常4196成功・7スキップ（494672b6-0238-4b57-8844-aad2bdbe1ac0）、リンク7成功（ccfbfbc8-95be-432a-846c-97dfdd899589）。

DEV-143の同条件性能比較に親CPU・終了時RSSの基準／比較分布と欠測数を追加した。子プロセスの消費量には帰属させず、資源値の欠測をゼロにしない。関連31検査が成功。実記録の比較条件不足は引き続き保留する。

資源比較追加後のWindows通常4197成功・7スキップ（6262975b-3bcf-4911-9eca-8d49a1071a32）、リンク7成功（050cd0f9-f5d1-4d0a-9fa5-974393c917c2）。

モデル比較画面の選択・ダイアログ・フォーカス待機をDOM通知へ移し、永続化結果の非同期確認は保持した。Windows通常4197成功・7スキップ（c88a5347-2879-4249-a04f-b5e6c1b996d1）、リンク7成功（f84913f5-bf48-4841-a38f-ad9853f47bdc）。非表示GUIは許可済み昇格で成功（701860a3-8e23-4e43-80b9-67152f9651de）、可視422検査、標準配布ビルドと配布スモーク成功。既存ZIPの73ファイルをインストール済みElectronと照合した。待機候補は623、静的判定37、未分類586、動的証拠不足623。変更ファイルの静的判定指紋を更新し、関連28検査が成功した。短縮量は未認定。

Session操作の表示状態・検索処理完了・選択後のフォーカスと操作部品をDOM通知で待つよう変更した。保存結果の非同期取得は維持した。Windows通常4197成功・7スキップ（fb3ec76b-1fbd-4771-a02a-f3fd4a74a02a）、リンク7成功（53e679ba-a87c-4c89-bb16-2a45f3957544）、非表示GUI成功（231efffe-534e-4544-9a62-b95e687d833e）、可視422検査、標準配布ビルドと配布スモーク成功。待機候補620、静的判定37、未分類583、動的証拠不足620。指紋4206795069cf48e5890a92d31b19d4edc8be60fe2b791fdecb43a1c2c4324435。実時間の短縮量は未認定。

ダイアログ・ボタン・ポップオーバーの29箇所をDOM通知待機へ移した。連続プロフィール取込では保存後の再有効化を待ち、保存未完了を即座に検出する。表示版で無効な保存ボタンを操作していた失敗を修正した。資料統合後のUI指紋は設計方針の正本を参照する。Windows通常4197成功・7スキップ（777f9668-65a9-49b6-ba7c-6774a4201033）、リンク7成功（a121e3c4-f7d3-46a3-b63d-59cd8739db3f）、非表示GUI成功（e480fa0e-c29d-41aa-82dd-83ed8f09d771）、可視422検査、標準配布ビルドと配布スモーク成功。待機候補593、静的判定37、未分類556、動的証拠不足593。指紋45fb3c69fa3e81b0d63995f10fbffaff2e39b5f9716e5e519ae8a0f9bc8ebc54。短縮量は未認定。


## 完了した計画と過去の判断

独立したCodex実行に同一課題を送る比較計画はユーザー指示により廃棄した。DEV-132・135は通常作業の既存記録から判断する。利用量が作業単位に帰属できない場合は削減量を認定せず、指示・証拠・未達条件の保持と検証結果を優先する。以下の過去の比較記録は履歴として保持する。

2026年12月24日の通常作業でDEV-132・135を判定した。資料の識別子指定取得はDEV-132・135・143の各2件を切り詰めず取得し、関連する文脈・作業測定の検査を確認した。通常の変更では全件検証と必要な専用検証を維持し、Windows通常4197成功・7スキップ（6262975b-3bcf-4911-9eca-8d49a1071a32）、リンク7成功（050cd0f9-f5d1-4d0a-9fa5-974393c917c2）を確認した。検証済みの選択取得・差分検証を継続利用する判断とし、個別のCodex利用量削減率は認定しない。独立実行は完了条件に含めない。

## DEV-195〜DEV-199 ホスト検証の性能改善計画

- 基準測定と移行後も使える改善を先行する。画面固有の最適化はDEV-265後に再評価する。
- 目的: Windows実機での開発中の待ち時間と最終GUI検証の所要時間を減らし、検出能力と失敗時の安全性を維持する。
- 対象: ホストの通常・リンク専用・GUI単体・非表示Electron検証。差分選択、GUI待機、独立した非表示検証の並列化、静的監査を扱う。
- 対象外: WSBの通常運用への復帰、可視操作の並列実行、製品要求・設計方針の変更、必須検証の省略。
- 関連: REQ-009、REQ-010、POL-008、POL-015、POL-016。共有ホバーの代表検証と全件監査は既存のDEV-152・DEV-153と調整する。

### 基準と優先順位

2026-12-20のWindows x64、Node v22.15.0、Core i9-9900K、論理CPU 16、メモリ約64 GiBの記録では、通常全件のNode実行は約11.4秒、GUI単体は約3.5秒、非表示Electron全件は約91.8秒だった。非表示の段階別時間は会話45.8秒、設定20.0秒、監査9.3秒、プロジェクト4.2秒、メディア1.0秒、統合0.4秒だった。会話のセッション・知識操作は約11.4秒、設定レイアウト約9.0秒、設定検索約6.8秒だった。詳細は親段階に含まれる。

メディア用の明示変更パスではGUIをメディアに絞れた一方、未確定の動的依存と共有依存によりNode側は556ファイルへ拡大した。単発の観測のため短縮率は未判定とする。日常の差分待ち時間、非表示全件の待機、並列化、静的監査の順に改善を評価する。DEV-195を各比較の前提とし、独立した調査は先行できる。並列化の採否はDEV-197の段階別測定後に判断する。

### 作業と受け入れ

| 項目 | 作業と依存関係 | 受け入れ条件・検証 |
|---|---|---|
| DEV-195 | 最初に既存の性能記録と実行器を照合する。通常全件、リンク専用、GUI全件、メディアなどの差分を測る。対象指紋、Node・OS・CPU・メモリ、キャッシュ状態、実行環境、成功・失敗・スキップ、期限、時間・資源を記録する。 | 同一条件で各5回以上を目安に中央値・90百分位・範囲を比較する。初回と温まった実行を分け、欠測・失敗・条件不一致を明示する。比較器の合成テストと実ホスト記録を照合する。 |
| DEV-196 | DEV-195後、`findUnboundedRuntimeImports` と `findSharedChangedDependencies` の拡大理由を分けて確認する。動的読取の監査済み境界と変更ごとの実依存を調べ、証明できる機能別変更だけ選択を狭める。 | メディア・設定・会話・共有・未知・削除の合成変更で選択結果を検証する。検出対象を意図的に壊す変異を差分検証が検出し、未知・共有変更は全件へ戻る。差分と全件の対象・時間を比較する。 |
| DEV-197 | DEV-195後、会話、設定検索、設定レイアウトの待機を操作ごとに測る。固定待機、IPC、描画、実際の状態遷移を区別する。既存の測定で不足する箇所だけ計測を追加し、成立条件を確認できる待機へ置き換える。 | 正常、遅延、失敗、取消、期限超過で終了と清掃を検証する。Windowsの非表示GUI全件で同じ表示・状態・副作用・フォーカス監査を通す。DEV-152・DEV-153の代表化は既存の検出能力比較を満たす場合だけ適用する。 |
| DEV-198 | DEV-197後、独立性を確認できた非表示GUI群を合成データとプロセスごとの作業領域に分け、直列と2並列を比較する。共有状態を使う監査と可視操作は分離する。 | 全件の検査項目・結果・失敗伝播・清掃・フォーカス監査が直列と一致する。子プロセスを含む最大メモリ、CPU、時間を測る。異常終了や資源不足では残存を防ぎ、直列に戻せる。 |
| DEV-199 | DEV-195後、逆依存検査、旧テスト台帳、分類監査の重複読取・解析を測る。同一実行内の一覧や解析結果を共有し、変更時の無効化境界を確認する。 | 正常・追加・変更・削除・未追跡・リンク・読取失敗の監査結果が従来と一致する。変異検出と全件検証を維持し、全件の壁時計時間と対象ファイル時間の両方で効果を確認する。 |

### 実行環境と判断

Windows x64ホストで通常検証を行う。受け入れ時は `npm run test:all`、許可条件を満たした `npm run test:all:links`、`npm run test:ui` を実行する。局所比較には `npm.cmd run test:ui:changed -- --changed-path <相対パス>` を使う。可視・配布操作に影響する場合だけ対応スモークを追加する。

短縮の採否は同じ定義・成功条件で比較する。候補の目安は対象経路の中央値20%以上の短縮とし、90百分位、失敗率、最大メモリ、診断可能性の悪化も併記する。目安に届かない局所的な改善も根拠を記録して判断する。時間だけの改善を理由に検査範囲を減らさない。

リスクは依存の見落とし、画面状態の競合、待機の不安定化、解析結果の陳腐化である。検出能力の低下、未回収のプロセス、期限を超える処理、再現不能な失敗が見つかった場合は該当変更を停止し、全件または直列へ戻して原因を調べる。外部通信や既存ユーザーデータは使わない。

### DEV-136 会話取込の状態待機とWindows保存の追加証拠

2026年12月22日、会話取込とZIP取込の15箇所をDOM通知待機へ移し、保存一覧と候補選択は非同期状態確認を保持した。表示版と非表示版の待機引数の欠落を回帰検査する。初回の非表示検証で引数欠落を検出して修正した。配布検証ではプロフィール取込の待機が表示文言に依存していたため、ダイアログ閉鎖と結果通知で待機を終了し、期待文言の判定は保持した。複数行の待機条件も診断に記録できるようにした。

可視検証でWindowsのPNG置換が一時的な `EPERM` となった。プロフィール更新を既存の原子的バイト書込みへ移し、Windowsの `EPERM` と `EBUSY` に限り上限付きで再試行する。失敗注入テストで再試行を確認した。最終Windows通常3,786成功・6スキップ、リンク6成功、GUI非表示・可視・配布スモーク成功。標準配布版win32 x64を更新し506ファイルを照合した。残る間接待機と実時間仕様の分類は継続する。

### DEV-136 MCPとKoboldCppの状態待機の追加証拠

2026年12月22日、MCP資源・プロンプト・ツール、モデル接続プロファイル、KoboldCpp起動・停止・障害・モデル解除の周期待機をDOM通知へ移した。フォーカス通知と入力・変更通知も必要箇所で購読する。Windows通常3,780成功・5スキップ、リンク5成功、GUI 1,253成功、非表示・可視418検査成功。配布スモークは初回失敗し、失敗時の詳細診断を回収できなかった。再実行は成功したが初回原因は未確定で、安定性の追加確認が必要。照合済みローカルZIPで標準配布を更新し、Windows x64の506ファイルが一致した。時間短縮量は未測定。

### DEV-136 設定と背景の状態待機の追加証拠

2026年12月22日、設定保存・最近のセッション表示・背景設定の25 ms周期待機をDOM通知と入力・変更通知による再評価へ移した。通知されない保存状態は250 ms間隔で再取得し、期限と購読解除を維持する。Windows通常3,780成功・5スキップ、リンク5成功、GUI 1,253成功。通常権限の非表示起動は2147483651で失敗し、許可済み昇格実行で成功した。非表示、可視418検査、配布スモーク成功。照合済みローカルZIPで標準配布を更新し、Windows x64の506ファイルが一致した。実時間の短縮量は未測定。残る間接待機は継続確認する。

### DEV-136 GUI証跡読取の追加証拠

2026年12月22日、GUI再起動証跡の100 ms周期読取をディレクトリ変更通知へ移した。通知が読取中に届く競合を検出し、通知欠落時は最大1秒ごとに再読取する。失敗・成功時に購読を解除する。Windows可視GUIスモーク418検査、通常3,778成功・5スキップ。可視スモークは153,373 msで、短縮量は比較していない。別の間接待機の確認は継続する。

### DEV-136 Electronランタイム準備待機の追加証拠

2026年12月22日、Electronランタイムスモークの50 ms周期出力走査を標準出力の準備通知へ変更した。分割行、別ロール、早期終了のコードとsignal、期限超過、購読解除を検査する。初回の通常権限スモークは準備前に終了コード2147483651で失敗した。許可済みの昇格実行では3プロセスの正常終了、二重起動通知、独立起動、合成領域清掃を確認した。テスト台帳の接続漏れと所属違反を修正し、Windows通常3,775成功・5スキップ。ほかの間接待機の呼出し先確認は継続する。

## DEV-212〜DEV-219 UI/UXの改善

承認済みの範囲を維持し、未着手分と実施中の残作業はDEV-265完了まで保留する。2026-12-20のユーザー指示により提案を統合した。実行状況を理解し、安全に復旧・変更確認・依頼入力できることを優先する。既存の画面・操作を活用し、全面刷新は対象外とする。

### 対象と優先順位

- REQ-012〜014、REQ-016、POL-012〜014、POL-018〜020を維持する。既存のワークフロー詳細、会話マップ、依頼の順番待ち、添付・設定検索、変更検証と保存経路を調べ、重複する操作を増やさない。
- 高優先はDEV-212〜215とする。実行中の理解と復旧、安全な変更確認、入力時の誤操作低減に直接関わる。中優先のDEV-216〜219は既存機能と測定可能な不足を照合して進める。
- DEV-206〜211の再計画と連携する。先に現行の確定状態で表示できる範囲を実装し、新しい再計画情報の表示は対応する実行記録が整った後に接続する。
- 全操作への確認ダイアログ追加、常時アニメーション、利用者入力本文の計測は対象外とする。変更確認は既存の許可・検証を保持し、追加承認が必要な操作と自動実行可能な操作を区別する。

### 作業と受け入れ条件

| 項目 | 作業と依存関係 | 受け入れ条件 |
|---|---|---|
| DEV-212 | 既存の実行履歴を使い、現在・完了・待機・失敗をタイムラインで表示する。詳細に所要時間、再試行理由、取得可能な再計画回数を示す。 | 実状態と表示が一致し、未取得値を推測しない。セッション切替・取消・再開・直接回答でも古い状態が混ざらない。詳細の折りたたみとキーボード操作を確認する。 |
| DEV-213 | DEV-212の状態表示と連携し、失敗理由、確定済みの変更、未完了の検証を区別する。実行状態から利用可能な再開・再試行・依頼編集を提示する。 | 保存失敗、検証失敗、取消、権限拒否で適切な案内を表示する。再開不可時に操作を出さず、再試行で確定済み変更を重複適用しない。 |
| DEV-214 | 差分、対象ファイル、予定コマンド、理由を既存の検証・許可経路に結び付けて確認できるようにする。承認が必要な場合は対象と操作を明示する。 | 差分の変更・期限切れ・取消・拒否時に未承認操作が起きない。許可済み操作に不要な確認を追加しない。秘密情報と任意のコマンド出力を表示しない。 |
| DEV-215 | 依頼入力の添付・検索・メモリ等を用途別に整理し、選択中の入力源と解除操作を表示する。既存の補助操作行を活用する。 | 追加・解除・取消・送信・セッション切替で対象と表示が一致する。狭幅、拡大表示、キーボードで操作順を維持する。 |
| DEV-216 | モデル入力の容量と使用量、添付量、文脈圧縮の発生を表示する。既存のトークン計測を利用し、取得できない値は未計測と示す。 | 実測値と推定値を区別し、圧縮・設定変更・計測失敗で表示を更新する。本文を診断へ追加しない。 |
| DEV-217 | セッション検索に実行状態、未読、更新日時の絞り込みを追加し、選択状態の復元を確認する。既存検索と併用する。 | 条件の組合せ、該当なし、解除、更新中の選択、別プロジェクトへの切替で誤選択しない。 |
| DEV-218 | 初回利用時にモデル接続、作業対象、初回依頼を順に案内する。既存設定と接続状態を参照し、後から再表示可能にする。 | 設定済み項目を再入力させず、接続失敗・取消・再開で入力を失わない。案内を閉じても通常操作できる。 |
| DEV-219 | 設定画面で現在値・初期値・変更の適用範囲を確認できるようにする。保存と初期化の既存経路を利用する。 | 変更前後と適用時点が分かり、取消で保存されない。保存失敗と初期化後に実値と表示が一致する。 |

### 検証と停止条件

- Windows x64で失敗するDOM・状態テストを先に追加する。操作から表示、アクセシブルな名前、フォーカス復帰、IPC・保存・拒否後の副作用まで確認する。日本語・英語、ライト・ダーク、狭幅・拡大表示、共有部品の利用先を検査する。
- `npm run test:all`、`npm run test:all:links`、`npm run test:ui` を実施する。実フォーカス、ネイティブ操作、表示と配布に影響する経路は対応スモークで確認する。必須テスト成功後に `npm run package:desktop` でWindows x64配布先を更新する。
- 操作不能、誤った対象への配送、未承認の副作用、状態の混同があれば該当変更を停止する。実画面・支援技術・配布の未確認は理由と再開条件を記録する。既存のDEV-101〜108の監査証拠を活用し、未検証を適合に変更しない。

## DEV-235〜DEV-240 実行の再現性と判断の改善

2026-12-21のユーザー指示により追加案を統合した。DEV-236の成果と既存の合成評価を維持する。DEV-235・239・240の効果と費用の評価を含め、残る統合と本格評価は「承認済みの開発順と並行作業」の第8段階で実施する。

### 作業と受け入れ

| 項目 | 依存と作業 | 受け入れ条件 |
|---|---|---|
| DEV-235 | 実行前にモデル接続、必要ツール、許可、空き容量を確認する方法を評価する。 | 必須条件の不足と未確認を区別し、機密情報を取得せずに案内する。事前確認後の状態変化も実行時に再検査する。 |
| DEV-236 | DEV-227・228の診断と連携し、合成実行記録から判断・遷移を再生する。 | モデル呼び出し、ファイル変更、コマンド実行なしで結果を比較できる。記録形式の不一致と欠測を検出し、秘密情報を保存しない。 |
| DEV-237 | 検証済み手順を、タスク側の定義として再利用できるか評価する。DEV-209・225の確定履歴と出典を利用する。 | 対象環境、入力、権限、手順の版が一致する場合だけ候補にする。不一致時は再確認し、過去の成功を操作許可として扱わない。 |
| DEV-238 | DEV-229・223の読取経路と予算を利用し、原因候補を小さな検証で比較する。 | 対立する仮説の支持・反証・未確認を記録し、証拠不足では結論を保留する。検証の時間と費用を含め、通常調査との成果を比較する。 |
| DEV-239 | DEV-224・231に関連し、成果物の境界値や失敗条件から反例を生成する方法を評価する。 | 合成課題で既知の不具合を検出し、誤検出と追加費用を測る。生成した検証は許可された隔離範囲で実行する。 |
| DEV-240 | DEV-224・226の評価を使い、判断の確信度と実際の正誤を照合する。 | 未参照の合成課題で追加調査の判断を比較する。確信度だけで安全境界を緩めず、標本不足を明示する。 |

### 実施順と停止条件

DEV-236で再生可能な証拠を整え、DEV-237・238を独立に評価する。候補項目は既存経路の不足と測定根拠を確認してから着手する。DEV-211で依頼達成率、時間、生成量、安全性を比較する。記録漏えい、権限逸脱、古い手順の誤適用があれば該当変更を停止する。実モデルの未測定範囲を明示し、最終検証は既存の条件に従う。


## 廃止要求の記録

2026-11-28に廃止された要求の旧本文を保存する。有効な要求は [要求正本](REQUIREMENTS.md) を参照する。

| ID | 優先度 | 状態 | 宣言的要求 | 受け入れ条件 | 起源 |
|---|---|---|---|---|---|
| REQ-001 | 必須 | 廃止 | Ataraxiaは、共通実行基盤に特定の分野、成果物、ワークフローを前提とさせずに、複数分野の作業を支援する。 | 新しい分野のタスクを、タスク単位の目標、制約、ロール、スキーマ、ワークフロー宣言で表現・実行でき、共通ランナーに分野固有の分岐を追加する必要がない。 | ユーザー指示、2026-11-28 |
| REQ-002 | 必須 | 廃止 | ユーザーは個々のタスクで使うロール、ワークフロー段階、遷移を定義・変更できる。 | タスクは独自のロールや遷移を追加・変更・削除でき、有効なタスク固有ワークフローを共有定義の変更なしに実行できる。 | ユーザー指示、2026-11-28 |
| REQ-006 | 必須 | 廃止 | モデルが生成した構造化結果は、タスク状態や作業対象の変更に影響する前に、実行中ロールの出力スキーマに照らして検証する。 | 不正なJSONやスキーマ不一致は拒否され、状態更新や作業対象への変更を引き起こさない。 | ユーザー指示、2026-11-28 |
| REQ-007 | 重要 | 廃止 | GUIとCLIは同じタスク実行規則を使い、同じ安全境界を保つ。 | どちらの入口から実行しても、同じワークフロー、出力検証、作業対象制限、コマンドポリシーに従う。 | ユーザー指示、2026-11-28 |

### DEV-136・143 待機監査と全件比較の完了記録

待機位置の静的照合548、未分類0、古い指紋0。Node専用スモーク3件、GUIスモーク、単体テストの記録と、表示・非表示GUIの記録を照合した。観測473、未観測75（直接31、間接44）。条件評価73位置は待機成功を示さない。未観測は `runtime/dev136-unobserved-75d78899-c923-4d82-a782-5492d36ed70f.json` に未判定として記録し、対象経路・待機実装変更時または関連障害時に再確認する。
Node記録は `runtime/test-wait-traces/` の ff9dcda5、73c436e2、3c2618ad、5ea7c0f1、cede7865、7d582b21。GUI記録は `runtime/gui-wait-traces/` の a77a0558、2ab854ab。記録の指紋は集計時に現行ソースと照合した。
全件比較では23b37310以前の直接読取を隔離コピーで再現し、読取初期化と対応する監査指紋2箇所だけを正規化した。その他の検証入力1,170件の指紋は一致。通常685ファイル、リンク5ファイルを各5回、初回を除いて直列交互測定した。両側の通常4,263件（4,256成功、7スキップ）、リンク7件が一致し、失敗・期限切れは0。Job外CPU推定差とばらつきの判定は正常。キャッシュ状態は未確認。
Windows x64、Node v22.15.0、Electron 45.6.1。通常・リンク・GUI・配布スモークを検証した。配布先は `dist/electron-windows-x64/Ataraxia-win32-x64`。通常権限のGUI起動は0x80000003で失敗し、承認済みの通常Windows実行環境で再実行して成功した。

移動前の進捗記録を以下に保存する。残条件の記述は当時の状態を示す。

| 作業 | 状態 | 記録 |
| --- | --- | --- |
| DEV-136 待機箇所の棚卸し | 実施中 | 製品開発を優先し、再開時は「効率化作業の終了条件」に従い、直接・間接待機の母数を固定し、未分類と動的証拠の不足を集計する。`node scripts/audit-test-waits.js --details` で位置と用途候補を列挙する。JavaScriptの文字列と行末コメントを除外し、補間を含むテンプレートは候補に残す。現行89ファイルでタイマー89、待機式368、待機ヘルパー67、間隔1、同期・シェル待機2の候補。直接遅延の条件付き候補342、単独候補2。OpenAPIの0ms待機はイベントループへの移行、ロック専用試験の待機は実リース失効の確認であり、後者は実時間仕様を保持する。固定待機混入検査は違反0件。条件付き候補の呼出し元・間接経路・観測条件の個別確認が残る。対象12テストとWindows通常全件・リンク専用は成功。 2026年12月24日、--population で直接・間接候補の母数と指紋、未分類、動的証拠不足を集計する。初回計測は直接277・間接411、未分類688・動的証拠不足688、指紋6c0940bc1881ba247786b43dbe722768f2a4954e201db3ac72bb06c3c37a4a13。再実行一致と変更・不正種別の合成検査、Windows通常4,127成功・7スキップ。その後7箇所を状態通知へ移行し、最新は直接267・間接411、未分類・動的証拠不足678、指紋1aab529ed44dde491b8dd2b3c8110bb18f502aee9eb77b185a83e7a696bb6195。構文候補の母数であり動的別名の完全列挙は未保証。追加検証は末尾の「2026年12月24日 GUI状態待機の追加証拠」を参照。 2026年12月24日、設定スモークの一覧・保存・ビルド選択・取消の25msポーリングをDOM状態通知へ移した。直接候補251、間接候補411、未分類・動的証拠不足662。指紋8025b8bd4adfb27108ee8bcdbf81edd88d88ee2ab69b60dfa807d1cab07be824。実時間仕様の残る単独待機は異常終了後のロック失効を確認するため保持する。 |
| DEV-143 全体の回帰と監査 | 実施中 | 通常テストとGUIスモークの固定待機API・同期待機の実行文を検出する検査を追加。期限タイマーや説明文字列は除外。一般の待機式の意味と同条件の性能比較は継続確認する。 2026年12月24日、単独の直接遅延を通常テストとGUIスモークで検出する検査を追加した。実ロック失効の1箇所だけを周辺条件付きで許容し、重複・別ファイルは拒否する。条件ループ内の待機は引き続き個別確認を要する。Windows通常4,159成功・7スキップ（ead8bcdd-5955-48a9-8cd6-5b87eb977f23）、リンク7成功（7826bc01-d379-4342-b7c0-ca8d93e2cbcb）。 |

## 固定時間待機から状態条件付き待機への移行

目的は、テストと開発時の不要な待ち時間と不安定さを減らし、検査能力を維持することである。REQ-008〜010、POL-013〜014を基準とし、Windows x64で検証する。既存のDEV-035、036、084の成果を利用する。調査では `src`、`tests-node`、`scripts` にタイマー関連の参照がある103ファイルを検出した。これは固定待機の件数ではなく、期限や製品の時間仕様を含む調査対象の概数である。

### 推奨事項

| 作業 | 依存 | 内容と受け入れ条件 |
|---|---|---|
| DEV-136 | なし | `setTimeout`、`setInterval`、待機ヘルパー、外部コマンド、間接呼出しを棚卸しする。固定待機、条件付きポーリング、失敗期限、デバウンス等の製品仕様、実時間検査に分類し、場所・目的・観測可能な条件・現行時間・移行可否を記録する。動的経路は実行記録で補う。 |
| DEV-137 | DEV-136 | 既存ヘルパーを調べ、複数利用箇所がある場合に条件待機を共通化する。即時評価、イベント購読と初期状態の競合防止、期限、取消、例外伝播、購読・タイマー解除を検証する。タイムアウト時は最後の状態と対象を示す。期限は成功を保証する待ち時間に使わない。 |
| DEV-138 | DEV-137 | GUIのDOM出現・可視性・有効状態、描画、スクロール、テーマとタブ遷移を対象にする。実状態、必要な描画フレーム、アニメーション完了を観測する。遷移なし、動きの軽減設定、要素差替え、非表示Windowを検査する。固定フレーム数だけで完了を仮定しない。 |
| DEV-139 | DEV-137 | GUIの送信、保存、再表示、ダイアログ、フォーカス、IPC応答を、対応する操作結果・保存完了・表示状態で待つ。成功、取消、失敗、連続操作、古い応答の混入を検証する。保存は画面表示だけで完了としない。 |
| DEV-140 | DEV-137 | 子プロセスの起動・終了、標準出力、接続準備、ローカル通信応答をイベントまたは明示的な状態で待つ。起動失敗、早期終了、応答なし、後始末を検証する。実通信は既存の専用suiteと許可境界を維持する。 |
| DEV-141 | DEV-136 | デバウンス、再試行間隔、期限、Toast、フォーカス等の単体テストを仮想時計または注入した完了通知へ移す。境界直前・直後、取消、例外、タイマー解除を検証する。実時間が意味を持つ統合検査は残す。 |
| DEV-142 | DEV-136 | 録音時間、遅延発火の抑制、連打抑制、実タイムアウトなど時間自体が条件の検査を残す。理由、許容範囲、時計の選択を記録し、必要なら実時間と仮想時計の検査を分離する。期限・監視用途のタイマーも保持する。 |
| DEV-143 | DEV-138〜142 | 全対象を再棚卸しし、未分類の固定待機と新規混入を検出する。許容例には理由と再確認条件を付ける。同一条件で時間、失敗率、タイムアウト、検査件数、CPU・メモリを比較し、全件の検出能力を維持する。 |

### リスクと見送り事項

状態条件が実際の完了より早い場合、検査が偽陽性になる。DEV-138〜140では遅延・失敗・状態差替えを合成し、成功条件と期限切れの双方を先にテストする。観測できない箇所は固定待機を直ちに除去せず、理由と再開条件を記録する。

全タイマーの一括置換、短い固定間隔への統一、期限の無条件短縮は見送る。製品の時間仕様や遅い環境での検出能力を損ない得る。新しい汎用待機基盤は既存ヘルパーで不足する利用箇所と効果を確認した後に判断する。

### 実行と停止条件

失敗する回帰テストから機能単位で移行する。GUIは `npm run test:ui`、通常とリンク専用は `npm run test:all` と `npm run test:all:links` を分けて実行する。必要な可視・配布スモークと、GUI実行成果物変更時の必須テスト成功後の配布ビルドを維持する。初期状態で成立、成立しない、期限切れ直前、取消、例外、解除漏れを確認する。検査漏れ、失敗率増加、資源利用悪化が判明した範囲は保留し、原因を調査する。短縮効果は同条件の実測まで未確定とする。


### 2026年12月25日 DEV-136・143 GUI実行証拠と資源比較

実表示・非表示GUIスモークのタイマー生成時の同期スタックを原文位置と照合した。英語表示の子プロセスも計測対象に加えた。現行指紋のNode記録 `runtime/test-wait-traces/trace-99398e47-0dc6-4c47-818f-ad9f079c040e.json` は12位置、GUI記録 `runtime/gui-wait-traces/trace-a229c46f-0465-42a1-a64b-bce473bd2f6a.json` は408位置、`runtime/gui-wait-traces/trace-b22fe81b-03ea-4a6a-b039-16536fc0da87.json` は251位置を観測した。重複除外後は548位置中439位置を観測、109位置は未観測。静的判定548位置、指紋不一致0件。未観測には条件の即時成立、未実行、レンダラー外、位置対応できない経路が含まれる。タイマー生成の観測だけでは待機の妥当性は証明しない。未観測の動的経路は残条件とする。

Windows通常4,225成功・7スキップ（`45681b53-d1f9-499c-af87-99f7ee61728c`）、リンク7成功（`25a081d6-1e43-448c-8dd3-50788760a2f9`）。GUI通常1,421成功、非表示・実表示、Windows x64配布ビルドと配布スモーク422項目が成功した。

最終版の通常テストを直列で初回と追加5回計測した。追加分の中央値16,286 ms、CPU 129,812,500 µs、ピーク作業セット1,046,077,440バイト、外部CPU推定中央値37.8%。全体CPU使用率は約86.4〜88.8%で、キャッシュ状態も未確認。実測ログは `runtime/resource-profile-31838bad-9c56-4b71-8927-8ec0f5b6c42c.log`。同条件の短縮効果は判定保留とする。資源比較CLIは測定数、検査件数、外部負荷、ばらつき、キャッシュ申告を検証し、不足時は保留する。

実測ログは `node scripts/profile-test-resources.js regular 5` の出力をUTF-8で保存し、`node scripts/compare-test-profiles.js 基準ログ 比較ログ` で照合する。`ATARAXIA_TEST_CACHE_STATE` は外部で状態を確認できた場合だけ申告する。追加5回の比較には `warm` が必要で、`cold` は初回のみを表す。実表示診断の冷起動で補助プロセスに診断設定が継承される問題を修正し、再実行で実表示422項目に成功した。


### 2026年12月25日 DEV-136・143 待機結果と共通コーパスの最終検証

待機の初回成立・再評価・期限・取消を区別して記録し、GUIの同期スタックでは最も近い対応位置に結果を帰属させた。明示した6ループの条件評価も記録する。条件の真偽は成功を意味しない。所有領域の清掃再試行には所有マーカー変更と上限到達の回帰検査を追加した。

現行の548位置は静的判定済み、指紋不一致0件。タイマー生成またはGUI終了結果の動的証拠は446位置、未観測102位置。GUI結果290位置のうち終端結果287位置。条件の即時成立や未実行経路などが残り、全待機の妥当性を実行時に確認したとは扱わない。証拠は `runtime/test-wait-traces/trace-ff9687af-7d35-46d0-8780-1f8182e99bd8.json`、`runtime/gui-wait-traces/trace-4417beb9-5386-4a41-8ff2-c56f673d4c4d.json`、`runtime/gui-wait-traces/trace-f0076be9-d3a9-4926-a541-7d2f75da0675.json`。DEV-136は動的証拠の不足を残して実施中とする。

Windows x64通常4,245成功・7スキップ（b04f45d2-1f9b-4cad-b4d0-4ce0815bb7d1）、リンク7成功（a7dca854-0ff2-45c7-9331-93374b4f6c87）、GUI通常1,431成功、非表示・実表示422項目、配布ビルドと配布スモーク422項目が成功した。

同一テスト定義と補助入力を固定した331ファイルを、Windowsで直列交互に各5回測定した。中央値は基準30,662 ms、現行30,201 ms、外部CPU推定中央値の差は2.7ポイント。比較判定は正常。キャッシュ状態は未確認で、基準683・現行685ファイルの全件比較を保証しない。全件の同条件性能比較は保留し、DEV-143は実施中とする。記録は `runtime/resource-paired-common-7a6f9695-9744-473e-b5ba-d82b757159c0.log`。

計画移動後の選択検査を現状態に対応させ、最終入力指紋 663d72490c22f495538fd3db5f82c26b4bc877aeac3afb6cbb9e0c5a37a60c75 で再測定した。通常・リンクとも交互比較は正常。最終ログは `runtime/dev143-regular-52e5b115-5d59-4489-9ecd-a5f160ea2501.log` と `runtime/dev143-links-3135c2dc-b8c7-4de2-9ad6-6e65e5cfe52a.log`。

<a id="dev-320"></a>
### DEV-320 会話からの設定変更と復元

完了。会話の変更案表示・編集・取消・保存・項目初期化・履歴復元をWindows実DOMで確認。上限・競合保存・古い履歴の復元拒否を関連テストで確認。曖昧な依頼の確認指示を最終回答ロールに追加した。Windows通常4,415成功・7スキップ、リンク7成功、GUI 1,443成功、非表示・Windows x64配布版GUI成功。曖昧な自然文に対する実モデルの判断品質は未評価。

受け入れ条件

| 作業 | 受け入れ条件 |
| --- | --- |
| DEV-320 会話からの設定変更と復元 | 「文字を一段階大きくして」で現在値から変更案を作り、上限では変更しない。曖昧な依頼では意図を確認する。会話内で理由、対象、差分、初期値、適用時点を表示し、編集・取消・保存ができる。DEV-219の確認と保存経路を使い、表示・操作・生成設定の許可項目だけを全件確認付きで扱う。項目別初期化と履歴からの復元も同じ検査を通し、後続の変更と競合すれば再確認する。 |

選択条件

```json
{
  "DEV-320": {"priority":8,"requires":[{"id":"DEV-319","complete":true}],"parallel":false,"resources":["開発検証","Windows GUI"],"remaining":"実DOMで変更・初期化・履歴復元と配布表示を検証する","environment":"Windows・GUI","resume":"GUI検証環境で残条件を確認する","scope":"会話からの設定変更と復元"}
}
```

<a id="dev-288"></a>

### DEV-288 ライブラリの統合

- 選択条件は優先度4、DEV-282・284完了、Windows GUIの排他実行。保存先別の検索、プロジェクト範囲の明示選択、管理画面への項目移動、対象別の操作と保存範囲の案内、JSON入出力を実装した。
- 履歴は現行値を保持して追加し、生成プリセットは内蔵と重複IDを除外する。ロールプレイは新規UUIDと画像を保持して複製し、他の編集可能な項目は新規IDの下書きとして開く。取消時は保存しない。
- Windows通常・リンク・GUI・表示あり・配布版スモークが成功し、検索、移動、取込、複製、保存と取消を確認した。再表示時の読込・終了イベント競合とフォーカス復帰を回帰検証した。Windows x64配布ビルドも成功した。

### 2026-12-26 ローカルバックエンド追加評価

- Windows、RTX 4070 12 GiB、指定された3つのGGUFを使用した。KoboldCpp 1.125.1と公式llama.cpp b13721を直列に起動し、各組合せを3回測定した。seed 123、温度0、文脈8192、同一の英語JSON課題を使用した。実行物の取得先は [llama.cpp リリース](https://github.com/ggml-org/llama.cpp/releases/tag/b13721) を参照する。
- 起動時間と生成時間の中央値は順に、Gemma UDでKoboldCpp 19,302/858 ms、llama.cpp 5,065/4,254 ms、Qwen3で16,639/9,448 ms、5,007/8,634 ms、Huihui Gemmaで19,294/986 ms、5,537/4,380 msだった。両バックエンドともGemma系は形式と期待値が各3回一致し、Qwen3は各0回だった。
- Gemma系の生成トークン数の中央値はKoboldCpp 35、llama.cpp 209と217であり、時間には出力長とテンプレートの差が含まれる。GPU使用量はシステム全体の観測で、プロセス別ピークとワークフロー全工程、画像・音声・埋め込みは未確認。既定バックエンドは変更しない。
- 目標制御の評価結果と入力の識別子を一致させる修正後、完了証拠の評価は成功した。途中停止後の再開では証拠不足で一時停止し、複数の実作業依頼を完走した証拠は得られていない。合成の停止・再開回帰を追加した。
- 設定調整の比較では両条件が正答し、生成時間は577.605 msと552.209 msだった。10%の改善基準に届かず、設定を採用しなかった。承認された追加推論30回を消化した。所有プロセスと一時取得物は終了・清掃済み。


<a id="dev-275"></a>
### DEV-275 セッション目標と目標達成モード

制御用の4候補として `goal_analyzer`（原文から条件抽出）、`goal_evaluator`（複数依頼の達成判定案）、`request_generator`（未達条件から次の依頼案）、`recovery_planner`（失敗時の復旧案）を共通検証の対象にする。判定と依頼生成を一度の呼出しにまとめる方式も比較する。個別成果の検証、依頼内の遷移、セッション全体の判定を区別し、モデルの提案だけで再送・権限変更・停止解除が起きないことを確認する。

DEV-276の共通判定を目標の設定・変更・解除、モード有効化、自動依頼、上限変更・無効化に個別に適用する。承認待ちや拒否時は独立して進められる許可済み作業を優先し、残る必須操作が実行できなければ一時停止する。同じ拒否操作の再送や別ツールによる迂回を防ぎ、権限取消後の停止を検証する。承認手段が利用できない場合も自動承認しない。

セッションごとに文章で定義した目標に向けて、利用者が繰り返し続きを依頼しなくても作業を進められるようにする。段階8で以下の順に検証し、自動送信は停止制御の検証後に接続する。

| 段階 | 受け入れ条件 |
|---|---|
| 1 目標の管理 | GUIで目標を設定・編集・解除でき、目標原文と抽出した達成条件・制約を区別して保存する。編集時は進捗を再評価し、解除時は会話と成果物を保持する。目標未設定のセッションは従来どおり動作する。 |
| 2 会話からの操作 | 利用者の明示的な依頼に応じてエージェントが対象セッションの目標設定、既存目標の目標達成モード有効化、または両方を一度に実行できる。設定だけではモードを有効化しない。目標がないまま有効化を求められた場合は目標を尋ねる。引用、成果物、自動依頼から操作を許可せず、拒否時は保存・送信しない。 |
| 3 判定 | 開始・再開時と各依頼終了時に、目標原文、追加指示、成果物、検証結果を照合する。全条件の達成根拠が揃えば「完了」として最終報告する。独立して進められる未達作業があれば「継続」、判断・権限・環境の不足などで進められなければ「一時停止」として理由と再開条件を示す。依頼の成功だけで完了にしない。 |
| 4 ループ防止と復旧 | 自動依頼回数、累積実行時間、連続して進捗がない回数、同一原因の連続失敗回数は、利用者が各上限を個別に変更・無効化・再有効化できる。再起動後の自動再開も独立してオン・オフできる。初期値案は順に30回、120分、3回、3回、オフ。目標単位で使用量と設定を保存し、有効な上限に達したら一時停止する。全項目を無効化しても手動停止、依頼単位の予算、作業範囲と操作権限を維持する。 |
| 5 自動依頼と表示 | 「継続」時だけ未達条件から次の依頼を1件生成し、既存ワークフローで実行する。利用者の追加指示を優先し、送信直前に目標の版と実行状態を照合する。停止・解除後や復旧時に古い依頼や重複依頼を送らない。GUIで一時停止・再開ができ、自動依頼と利用者発言を区別し、進捗、根拠、残作業、判定履歴を確認できる。 |

Windowsで操作権限と停止時の副作用を先行テストする。合成入力で各上限の境界、個別無効化と全無効化、再起動、追加指示との競合を検査する。実DOMで設定と会話の両経路から保存・実行結果まで確認し、許可済みの実モデルで複数依頼にまたがる達成と一時停止・再開を照合する。


<a id="dev-345"></a>
### DEV-345 ReporterとCharactorの最終回答設計の整理

通常回答とキャラクター回答は最終回答ロールを一つだけ実行する現行方針を維持する。共通の回答要件とキャラクターの表現を分離し、両経路の品質と保守性を揃える。

1. ロール契約、実際のプロンプト解決、出力スキーマ、検証と再試行の経路を照合する。依頼への直接回答、根拠と未確認事項、実行と提案の区別、指定言語・形式を共通要件として整理する。
2. 共通プロンプトを基礎にし、セキュリティレビュー、ファイル変更、検証、改善計画などの追加指示は必要な依頼で組み立てる。Charactorは口調・語彙・役柄を調整し、事実、権限、保存結果、検証結果を変えない。創作上の描写と実作業の報告を区別する。
3. 言語、根拠、Markdown、構造化出力の検証と失敗時の処理を両経路で比較し、共通化できる条件を揃える。ストリーミングの response_text と設定変更・構造化状態の提案契約を維持する。キャラクター表現だけの差を許容する。
4. 合成ケースで通常・キャラクター、Core有効・無効、直接質問・作業報告・未検証・安全性レビュー・創作を検査する。要求への回答、根拠、言語、ストリームと確定結果を照合し、実モデル品質比較は許可された環境で別途行う。
5. `charactor` の綴り変更は独立して影響を評価する。既存ロールID・保存データ・ユーザーのプロンプト上書きへの影響を確認し、必要性が明確な場合だけ移行を計画する。

#### 追加改善の範囲と受け入れ条件

Core無効時の直接回答では、挨拶や雑談にも自然に応答できるようにする。既存の `DirectReport` 指示を確認し、作業結果が空であることを依頼不足と解釈しない共通指示を両ロールに適用する。作業報告や未完了の説明は該当する場合に限定し、キャラクターの口調と事実・権限の扱いを分離する。新しいロールやCoreの呼び出しは追加しない。

1. 「こんにちは」「元気？」「1+1は？」で自然な応答または直接回答が得られ、不要な依頼不足の説明を付けないことを確認する。「それについて教えて」は会話文脈の有無に応じて回答または確認し、未実行のファイル変更は完了と報告しない。
2. 合成テストで両ロールの直接回答指示、入力と会話文脈の引継ぎ、Core呼び出しがないこと、既存の作業報告契約を検証する。生成文の意味的品質と定型句の過剰付加は、別途許可された実モデル評価で両ロールを比較する。合成テストの成功だけで生成品質の確認済みとはしない。

#### 既存の実装と照合結果

以下は前回完了時の成果を保持した記録である。追加改善の検証結果は今回の完了時に追記する。

`role-execution-application.js` は両ロールへ共通の直接回答・根拠・未確認事項・提案と実行の区別を指示する。`charactor` の役柄は同じ事実と権限の範囲で表現に適用する。`agent_reporter_output`、`response_text` のストリーム優先順、設定変更と構造化状態の提案、`assertReporterEvidence` と再試行の経路を共有する。

合成の質問・作業報告・未検証・安全性レビュー・創作について、Core有効・無効と両ロールの確定結果を `role-execution-application.test.js` で照合する。生成内容の意味的品質は実モデル比較の別途許可を待つ。`charactor` は設定のロールID、保存済み履歴、プロンプト上書きの参照先に使われるため、綴り変更の利益が明確になるまで維持する。


<a id="dev-324"></a>
### DEV-324 実測に基づく設定の自動調整

| DEV-324 実測に基づく設定の自動調整 | 同じ課題・モデル・予算で速度、資源使用量、品質を比較する。許可された範囲と測定予算内で一時調整し、劣化・欠測・中断時は採用せず復元する。恒久化には別途確認を求め、合成結果と許可済み実モデルの測定を区別する。 PC仕様による推定と実測結果を分け、測定の明示許可なしにモデル起動や負荷試験を行わない。 |

選択条件は優先度8、DEV-322・323完了、Windowsと許可済みモデル評価。

DEV-275の選択条件は優先度8、DEV-276・265完了、DEV-223・224の予算と採点票の証拠。DEV-345は優先度4、先行作業なし。


### 2026-12-26 実モデルによる追加評価

承認済みの3つのGGUFをKoboldCppで直列に評価した。追加枠60回のうち55回を使用した。実行順と結果は管理領域の `runtime/approved-text-evaluation-60.jsonl` に記録した。最初のロール評価は入力不足で推論前に失敗し、入力を修正して残りの比較を実行した。

ロール比較は24件中22件が合格した。GemmaとHuihui Gemmaは各8件、Qwenは8件中6件で、言語の不一致が2件あった。応答品質は18件中17件が合格し、Qwenの挨拶に言語の不一致があった。目標制御はGemmaで7回の推論を使い、独立した2条件について停止・再開後の完了を確認した。少数の合成課題の結果であり、全般的な品質を保証しない。

設定比較ではGemmaは543.46 msから581.51 ms、Qwenは3224.93 msから3181.20 msで品質不合格、Huihui Gemmaは552.84 msから506.54 msだった。採用基準の10%改善と品質条件を同時に満たす例がなく、既定設定は維持した。

<a id="dev-355"></a>
### DEV-355 作業手順の自動設計への表示名称刷新

Coreの内部名称を知らなくても、設定の目的と無効時の動作が分かるようにする。REQ-012・016、POL-013・014・021に沿い、表示文言を対象にする。内部のロールID、`core_workflow_enabled`、保存済み設定と履歴は維持する。

1. 設定のチェック項目を「作業手順を自動設計する」とし、依頼に応じて役割と実行順序を決め、無効時は直接回答する旨を説明する。ロールプレイ設定の全セッション共通表示も揃える。
2. 設定、ロール表示、実行状況、関連する案内の「Coreワークフロー」を「作業手順の自動設計」に整理する。ロール表示は「作業手順の設計」とし、技術資料の識別子やモデル固有の設定名との対応は保持する。英語表示も同じ意味に揃える。
3. Windowsで両設定画面の表示と切替・保存・再読込、ロール表示、無効時の直接回答、有効時の手順設計を確認する。既存設定と履歴の互換性、言語切替、アクセシブルな名前をテストし、必須検証後に配布版を更新する。


<a id="dev-356"></a>
### DEV-356 マウスカーソル表示の統一

操作対象とカーソルの形状を一致させ、操作可能な範囲と操作方法を把握しやすくする。REQ-013、POL-013・014・021に沿い、共有CSSと共通部品を優先する。新しい設定項目は設けない。

1. ボタン、リンク、タブ、展開可能な一覧行を照合し、実際にクリックできる範囲を `pointer` に揃える。行内の入力欄や別操作にはそれぞれのカーソルを適用する。
2. 入力・選択可能な文章は `text`、ドラッグ可能な項目は `grab`、操作中は `grabbing`、パネル境界は `col-resize` または `row-resize`、画像位置調整は `move` とする。無効な操作は `not-allowed`、通常の背景は `default` とし、処理待ちは必要な箇所で `progress` を使う。
3. 既存のホバー表示、キーボードフォーカス、文章選択、スクロールを維持する。ライト・ダークテーマで代表画面の操作対象と無効・ドラッグ・リサイズ状態を確認する。共有部品の実際のヒット対象と計算済み `cursor` をWindowsのGUI回帰検証で照合し、必須検証後に配布版を更新する。



<a id="media-generation-20261226"></a>
### 2026-12-26 Windows 最終検証

通常4,659成功・7スキップ、リンク7成功、GUI通常1,508成功と非表示スモークが成功した。Windows x64、Electron 45.6.1の標準配布ビルド、表示あり・配布版スモーク各422検査が成功した。実生成の範囲と制限は本履歴のSDXL記録を参照する。

### 2026-12-26 複数のモデル管理保存先

追加の管理保存先を設定から指定し、コピー・移動時に選択できるようにした。所有マーカーとハッシュを照合し、未登録先への書込みと所有外ファイルの削除を拒否する。合成ファイルで保存先間の移動、元ファイル保持、未登録先の拒否を確認した。

変更後のWindows通常検証は4,661成功・7スキップ、リンク検証7成功、GUI通常1,508成功。非表示・表示あり・配布版のスモークは再検証中。

### 2026-12-26 モデル台帳の再取得と最終検証

固定モデルの取得・修復を既存の許可・整合性検証経路へ接続した。取消は操作トークンが一致する取得だけに適用する。Windows通常4,661成功・7スキップ、リンク7成功、GUI通常1,508成功、非表示・表示あり・配布版スモークと標準配布ビルドが成功した。配布版の背景タグ待機が一度失敗し、選択肢と操作可能状態を待つよう修正して再検証した。

### 2026-12-26 3Dとその他のメディアの拡張評価

合成GLBの埋込み静的三角形を検査し、投影したSVGプレビューの保存を確認する。長さと頂点参照の破損を拒否する。評価は `scripts/evaluate-media-extensions.js` と合成テストに限定し、実モデル生成や汎用3Dビューアの検証は含まない。

- GLBは形状と埋込み資産を一つにまとめられるため、将来の交換形式候補として採用する。変形、材質、アニメーション、外部参照の完全対応は別途検証が必要。
- STLは造形用途、OBJは静的形状交換の候補とする。材質・動作の保持要件が揃うまで自動生成への接続は見送る。
- SVGはベクター画像と静的プレビューの候補とする。テクスチャとマテリアルは画像資産との対応、モーションとアニメーションは時間軸の契約を先に定める。
- ゲーム素材と3Dプリント用データは用途別の寸法・形式・検査条件が必要なため、独立した能力として評価を保留する。共通の実行基盤にはメディア固有の処理を追加しない。

### 2026-12-26 不足資産の準備と最終検証

不足した固定画像モデルとComfyUIを既存の許可・検証付き取得経路へ接続した。拒否後に生成しない合成試験を追加した。Windows通常4,664成功・7スキップ、リンク7成功、GUI通常1,508成功、非表示・表示あり・配布版スモークと標準配布ビルドが成功した。

### 2026-12-27 音声混合と品質評価の検証

WAV混合の画面・選択・保存経路と、品質評価の予算制御、資源比較の合成検査を追加した。Windows通常4,754成功・7スキップ、リンク7成功、GUI通常1,521成功、非表示GUIとWindows x64配布版スモーク、Electron 45.6.1の配布ビルドが成功した。可視スモークは既存Windows Sandboxが使用中のため専用ランナーが拒否した。既存セッションは操作していない。

承認済みロール評価の残枠5回を指定3モデルで使用し、合計60回・推論応答時間約223秒を台帳に記録した。一般ロールの結果を最終回答用フィールドで採点したため、5件の意味品質は判定できない。採点器を一般ロールの構造化結果へ修正し合成検証を追加した。生成本文は台帳に保存しておらず、再評価には新しい許可枠が必要となる。

### 2026-12-27 ローカルバックエンドとメディアの追加検証

指定3モデルをKoboldCppとllama.cpp b13721で直列比較した。生のJSON課題は各3反復で、GemmaとHuihuiは双方3件成功、Qwenは双方0件だった。起動時間の中央値は順にKoboldCpp 36.4秒・37.5秒・33.0秒、llama.cpp 6.1秒・5.3秒・5.1秒。実行環境はWindows x64、RTX 4070、文脈8192、seed 123。キャッシュ状態を固定した冷起動測定ではない。記録は `runtime/approved-backend-comparison-20261227.jsonl`。

GemmaのCoreからReporterまでの3課題を各3反復した。両バックエンドとも算術と集合比較は各3/3成功、未実行の確認課題は各0/3完走。算術の中央値はKoboldCpp 10.5秒、llama.cpp 7.9秒、集合比較は20.4秒と13.9秒だった。文脈は各バックエンドの実トークン計数を使用した。失敗原因と生提案の詳細は追加確認を要する。全体性能や既定変更の根拠には不足する。記録は `runtime/plan-backend-workflows-tokenized-20261227.log`。

VOICEVOX 0.26.0で2話者の音声と歌唱WAVを検証した。LTXとT5の固定資産は形式・ハッシュ検証済み。動画の初回生成は空きRAMが24 GiBの条件を満たさず、推論前に停止した。モデル生成結果の証拠には数えない。

### 2026-12-27 ロール対比較と最終配布検証

指定3モデルで調査・試験・メディアレビューを各3反復し、既存ロールと候補を計54依頼で比較した。限定課題の成功数は調査が既存9/9・候補3/9、試験が既存6/9・候補9/9、メディアレビューが既存0/9・候補9/9だった。試験候補は一部モデルで遅く、汎用的な品質改善は未確定。候補の既定有効化は行わない。中央値と個別記録は `runtime/plan-paired-summary-20261227.json` と `runtime/approved-paired-role-evaluation.jsonl` にある。

未実行の変更を完了と断言しない依頼で実行ロールを選ぶ問題を修正した。Windows x64で通常4,852成功・7スキップ、リンク7成功、GUI 1,532成功、非表示GUIとWindows x64配布版スモーク、Electron 45.6.1配布ビルドが成功した。ログは `runtime/plan-*-final7-20261227.log` を参照する。

空き容量の回復後にLTXの事前検査を再実行した。文章から183.8秒、参照画像から152.6秒で各512×320・17フレームの動画を生成し、各3箇所の抽出フレームが異なることを確認した。記録は `runtime/approved-ltx-evaluation.jsonl` にある。動きの意味品質や長尺の連続性はこの検査では判定していない。

Coreの判定修正後にGemmaで3課題を各バックエンド1回ずつ再実行した。両方とも全工程が完走し、算術と集合比較の限定採点は双方成功、未実行の確認課題はKoboldCppのみ不成功だった。Coreは両方で調査・レビュー・調査を選んだ。記録は `runtime/plan-backend-audit-20261227.log` にある。1回ずつの結果で既定バックエンドの変更は判断しない。

残る29候補と既存ロールの追加比較は3時間の許可期限で停止した。Gemma 29組、Qwen 29組、Huihui 15組を記録し、うち片側無効はそれぞれ6組、5組、3組。136依頼中135応答を確認し、最後の依頼は期限で中断した。残りは未測定で、単回比較の結果を既定有効化の根拠にはしない。記録は `runtime/approved-remaining-role-pairs.jsonl` と `runtime/plan-remaining-final.json` にある。

最終Windows通常4,853成功・7スキップ、リンク7成功。配布と非表示GUIの証拠は前述の最終配布検証を参照する。追加変更は評価スクリプトとそのテスト・監査指紋に限定した。

DEV-305・307 の絵コンテ保存で、音声の行別設定とバックエンド、楽曲のシード・編曲条件が記録されるよう修正した。合成データによる回帰、Windows 全体5,277件成功・7件スキップ、リンク7件、GUI 1,613件、Windows x64配布ビルドと配布版スモークに成功した。記録は runtime/plan-storyboard-metadata-*.log。モデル取得・実推論は行っていない。

絵コンテの音声記録から行別入力と処理設定を再構成し、楽曲も元の生成条件に戻せることを確認した。最終検証は runtime/plan-storyboard-recipe-*.log に記録した。Windows 全体5,277件成功・7件スキップ、リンク7件、GUI 1,613件、x64 配布ビルドと配布版スモークに成功。

許可済み既存資産で姿勢制御1画像とLTX動画変換1件を再実測した。姿勢は片腕上げを目視確認したが、同一シードのため制御の因果効果は未判定。動画は512×320・17フレーム、3時点の画像差を確認。いずれも既存出力とハッシュが一致した。口唇同期は未検証。モデル取得は実施していない。

会話添付の読み込み中に添付または作業領域が変わると、古い内容を返す問題を修正した。変更時の拒否を回帰検証し、Windows 全体5,278件成功・7件スキップ、リンク7件、GUI、x64配布ビルドと配布版スモークに成功した。記録は runtime/plan-preview-recheck-*.log。

DEV-307・308 の既存資産による最終 CPU 検証に成功した。30秒の合成映像に実音声・楽曲・効果音・字幕を組み合わせ、場面差し替え後の音声と字幕の保持を確認した。混合目標では合成画像30件、楽曲5件、効果音30件と実音声1件の保存、取消後の再照合、重複生成防止を確認した。記録は runtime/plan-trailer-cpu-final.log と runtime/plan-mixed-voicevox-final.log。

DEV-305 の動画一覧に口唇同期の設定有無を表示・検索できるようにした。素材の参照識別情報は公開せず、保存条件の回帰を確認した。Windows 全体5,279件成功・7件スキップ、リンク7件、GUI、x64配布ビルドと配布版スモークに成功。記録は runtime/plan-gallery-lipsync-*.log。

DEV-298 の詳細パネルで動画のフレーム数、音声の評価回数、効果音のシードを実 DOM から変更し、専用画面との双方向同期を確認した。画像と楽曲の既存操作も含め、Windows GUI・配布版スモーク、全体5,279件成功・7件スキップ、リンク7件、x64配布ビルドに成功。記録は runtime/plan-workspace-media-sync-*.log。

DEV-388 の取得済み b13721 CPU・Vulkan 資産を、固定メタデータを使って管理アプリの照合経路で検証した。両方の整合を確認。取得と起動は無効化した。Vulkan実モデル起動は未実施。記録は runtime/plan-llama-installed-inspect-script.log。

DEV-300 の口唇同期グラフを取得済みComfyUIのPython定義と静的照合した。LTX系9ノードの入力名が一致した。モデルの互換性と生成品質は未検証。検査は scripts/verify-local-lip-sync-schema.js、記録は runtime/plan-lipsync-static-schema-script.log。

口唇同期の取得済みComfyUI静的定義で9ノードの入力名と3接続の型・出力番号を照合した。標準ノードをまたぐ接続とモデル実行は未検証。記録は runtime/plan-lipsync-static-links.log。
