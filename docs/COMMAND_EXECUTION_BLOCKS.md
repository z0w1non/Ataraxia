# 実行を阻害されたコマンドの記録

## 目的

開発・検証中に実行が拒否または妨げられたコマンドについて、後から原因と経緯を調査できる事実を蓄積する。将来の開発者は記録を参考情報として参照できる。

この資料は新しい承認手順、実行許可、例外経路を作らない。過去の許可・成功・拒否を、別の実行や将来の実行へ引き継がない。許可の判断が必要になった場合も、その時点で有効な既存の承認機構だけに従う。拒否された実行は停止し、別の実行主体・シェル・endpoint・環境・引数へ切り替えて同じ操作を通す手順を設けない。自動レビュー、実行環境の権限、安全な作業対象、`config.json の agent_harness` の製品コマンド許可範囲を迂回する根拠にしない。

## 記録ルール

- 拒否されたコマンドを実行前に記録できる場合は記録し、事後記録ではその旨を明記する。実行されていないコマンドを実行済みと書かない。
- `CMD-BLOCK-NNNN` を恒久IDとして採番し、変更・再利用しない。拒否、OS上の失敗、ツールの自動レビュー拒否を区別する。
- コマンドと引数、作業ディレクトリ、実行主体、対象プロセス・endpoint、目的、実行日時とタイムゾーン、結果、拒否理由、理由の根拠、発生から解決までの経緯、再実行結果、証拠の場所を記録する。
- 正確なargv・時刻・拒否文が記録されていない場合は「未記録」とする。テスト資料や推定した標準コマンドで欠損情報を埋めず、推定は観察事実と分けて示す。
- 既存の承認機構を通じて実行可否が決まった場合は、どの機構が判断したか、その判断が適用された一回の実行範囲、日時、結果を記録する。判断機構や範囲が分からない場合は未記録とし、開発者が独自に補完・推定しない。
- 秘密情報、認証情報、ユーザーのタスク本文・プロジェクト内容は保存しない。必要な場合は値を伏せ、調査に必要な最小の識別子・エラーだけを残す。

## 許可に関する境界

この台帳への登録・参照・追記は、コマンドの許可申請や承認を意味しない。許可の有無は、実行時の既存機構の応答だけで判断する。既存機構が拒否した場合は停止し、実行経路や権限を変更して通過させない。個々の例外や恒久的な許可リストをこの資料から作らない。

## 記録一覧

### CMD-BLOCK-0001: Fake APIを使うプロセスE2Eのループバック接続拒否

| 項目 | 記録 |
|---|---|
| 分類 | 実行サンドボックス／ローカルネットワーク境界 |
| 発生日時 | 個々の失敗試行の時刻は未記録。証拠artifactの記録時刻は2026-12-05 04:21:12.858 JST（2026-12-04 19:21:12.858 UTC）。artifact時刻を試行時刻として扱わない |
| コマンド | 試行記録に完全なargvは保存されていない。失敗が記録されたE2Eスクリプトは `tests/run_core_chain_disabled_e2e.ps1`、`tests/run_reporter_continuation_e2e.ps1`、`tests/run_explicit_reference_attachment_e2e.ps1`。標準実行例は各スクリプト名に `-RepositoryRoot (Get-Location).Path` を渡す形式だが、これが当時の完全なargvだったとは確認できない |
| 目的 | 合成セッションと同一プロセスのFake APIを使い、実CLIプロセス境界でCore無効経路、Reporter継続、明示添付フローを検証する。実モデルや外部サービスへ接続しない |
| 実行環境 | 制限付き実行環境。子プロセスがFake APIへ接続するための `127.0.0.1` loopback socket／HTTP通信 |
| 拒否・失敗結果 | 並列初回はCore無効E2Eがtoken-count socketで失敗。Reporter継続はcompletion要求を受け取らず、明示添付E2Eは要求を捕捉したがCLI HTTP応答に失敗。制限付き逐次再試行でもCore無効E2Eのloopback要求が失敗 |
| 拒否理由 | 保存済み記録からは、制限付き実行環境で子プロセスのloopback通信が許可されなかったことが分かる。個々のコマンドに対する完全な拒否文、OS error code、自動レビュー結果は未記録。自動レビューが拒否した事例としては分類しない |
| 経緯と解決 | 並列実行の一部失敗後、制限付き逐次実行でもloopback要求の失敗を確認。その後のloopback通信が成功した逐次実行でCore無効、Reporter継続、非Reporter失敗回復、明示添付の4件が成功。合成プロジェクトは終了後に削除された。環境条件の変更内容・変更者・判断根拠は保存されていないため、この成功を許可済みの前例や再実行経路として扱わない |
| 承認情報 | 既存の承認機構による個別判断の有無、判断者、適用範囲は未記録。製品のHarness許可リスト変更は証拠で確認されていない |
| 証拠 | `current-validation-20261205-4e1d7f668f064fa0a5fb5c5ae6ff14a6.json` `runtime/local-agent-frontend/current-validation-20261205-4e1d7f668f064fa0a5fb5c5ae6ff14a6.json` の `retry_history` と `process_e2e`。試行ごとの標準出力・完全argv・正確な拒否文はこのartifactに含まれない |

### CMD-BLOCK-0002: スナップショットテスト内のJunction作成拒否

| 項目 | 記録 |
|---|---|
| 分類 | OS／制限実行ホストによるファイルシステム操作拒否（拒否主体の詳細は未特定） |
| 発生日時 | 2026-12-05（Asia/Tokyo）。時刻は未記録 |
| コマンド | `pwsh -NoProfile -File .\tests\run_tests.ps1 -NamePattern 'Workspace artifact preview reads exact content from the completed session snapshot'`。テスト内で `New-Item -ItemType Junction -Path $junctionPath -Target $targetBlobs` を実行 |
| 作業ディレクトリ・実行主体 | `F:\ChatGPT\Ataraxia`／開発エージェントがテストランナー経由で実行 |
| 目的 | テスト自身が一時領域へ作成したセッションスナップショットからBlob本文を読み、Junctionを使ったblob保存先の逸脱を拒否することを確認する |
| 対象・影響範囲 | GUID付き所有マーカーを持つテスト専用一時ルート内の合成プロジェクト。実ユーザーデータ、KoboldCpp、外部プロセスは対象外 |
| 拒否・失敗結果 | テストは `アクセスが拒否されました。` で失敗した。複数ファイル操作を一行へまとめていたため初回の出力では操作箇所を識別できなかった。行を分割した後、失敗箇所は実Junction作成であると確認した。スナップショットBlobの読み取りは通過していた |
| 拒否理由と根拠 | OS／制限実行ホストがJunction作成を拒否したことは観察事実。ポリシー・権限・ホスト制約のどれが直接原因かは未特定。テスト生成ファイルの読書き許可があっても、再解析ポイントの作成許可までは確認されていない |
| 経緯 | Junction作成を別の実行主体・シェル・権限へ切り替えて再試行していない。Session Storeのファイル属性取得を注入可能にし、テストでは通常ディレクトリへ `Directory \| ReparsePoint` 属性を返すFakeを渡して拒否分岐を検証する形に変更した。製品の既定経路は引き続き実ファイル属性を読む |
| 既存の承認機構 | 自動レビューや別の承認機構による個別判断は未記録。権限変更・昇格は要求せず、実施していない |
| 再実行結果 | 属性Fakeを使う対象テストは成功。全テストは332件成功、0件失敗。実ファイルシステム上のJunction作成・拒否動作は未検証 |
| 証拠 | `tests/run_tests.ps1` の `Workspace artifact preview reads exact content from the completed session snapshot`、`scripts/SessionStore.ps1` の `Get-AtaraxiaSessionSnapshotBlobPath`、2026-12-05の通常テスト実行結果 |

### CMD-BLOCK-0003: 非表示Electronの起動失敗と昇格再実行の拒否

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-19 |
| コマンド | `npm run test:ui` |
| 目的・対象 | GUI受け入れ。合成の所有マーカー付き一時領域で非表示Electronを起動 |
| 観測結果 | GUI単体6 suite成功。非表示Electronはstartupで2147483651を返した。原因は未確定 |
| 追加診断 | Windows Applicationイベントログの限定読取はOSの権限エラーで失敗した。クラッシュ記録の有無は未確認 |
| 自動レビュー | 同じコマンドの昇格再実行を拒否。通常権限の失敗直後に実行主体を変える操作はAGENTS.mdの制限に該当するとの判断 |
| 影響範囲 | GUI受け入れ全体は未確認。昇格実行は行われていない |
| 再開条件 | ユーザーが拒否理由を確認し、許可される検証方法と実行環境を明示する。拒否を回避する経路変更は行わない |
| 追加経緯 | ユーザーが権限昇格を明示的に許可した後、既存の実行許可機構へ再申請した。申請が許可され、Windows x64の `npm run test:ui` は成功した。拒否時の操作は実行していない |
| 再実行結果 | GUI単体と非表示Electronの全検証が成功。設定・プロジェクト・会話・メディアの機能別検証も成功した。設定の初回機能別検証は検索の初期状態不足で失敗し、全件と同じ初期状態に合わせて再検証した |

### CMD-BLOCK-0004: Windows Applicationイベントログの読取拒否

| 項目 | 記録 |
|---|---|
| 分類 | OS |
| 発生日時 | 2026-12-20、正確な時刻は未記録。事後記録 |
| コマンド | `Get-WinEvent -FilterHashtable @{LogName='Application'; StartTime=(Get-Date).AddMinutes(-12)} -ErrorAction SilentlyContinue`。後続の表示処理は省略 |
| 作業ディレクトリ・実行主体 | `F:\ChatGPT\Ataraxia`、Codexの通常実行 |
| 目的・対象 | 非表示Electronの起動終了に関する直近のApplicationイベントを確認 |
| 拒否・失敗結果 | OSが `Attempted to perform an unauthorized operation.` を返した |
| 拒否理由と根拠 | イベントログ読取の権限エラー。クラッシュ記録の有無は未確認 |
| 経緯 | イベントログ取得は停止。プロジェクトのGUIスモークの結果を確認した |
| 既存の承認機構 | OSによる拒否。自動レビュー拒否は観測していない |
| 判断の適用範囲 | 当該イベントログ読取 |
| 再実行結果 | イベントログ読取は再実行していない |
| 証拠 | コマンド出力。永続ログは未保存 |

### CMD-BLOCK-0005: 配布ビルドのElectron取得先名前解決失敗

| 項目 | 記録 |
|---|---|
| 分類 | アプリケーション・名前解決 |
| 発生日時 | 2026-12-20、正確な時刻は未記録。事後記録 |
| コマンド | `npm.cmd run package:desktop --silent`、`ATARAXIA_PACKAGE_OVERWRITE=1` |
| 作業ディレクトリ・実行主体 | `F:\ChatGPT\Ataraxia`、Codexの通常実行 |
| 目的・対象 | Windows x64配布ビルド。Electron取得先 `github.com` |
| 拒否・失敗結果 | 終了コード1、`getaddrinfo ENOTFOUND github.com` |
| 拒否理由と根拠 | 名前解決失敗を観測。DNS失敗の根本原因は未確定 |
| 経緯 | 外部取得は停止。インストール済みの同版Electronから所有一時ZIPを作り、既存のローカルZIP指定で配布物を再構築した |
| 既存の承認機構 | 自動レビューによる拒否は観測していない |
| 判断の適用範囲 | 当該ビルドの名前解決 |
| 再実行結果 | ローカルZIP指定でWindows x64、Electron 45.6.1の配布ビルド成功 |
| 証拠 | ビルド出力。所有一時ZIPは終了後に清掃 |

### CMD-BLOCK-0006: スキル作成と検証環境の制約

| 項目 | 記録 |
|---|---|
| 分類 | サンドボックス・OS・アプリケーション。事後記録 |
| 発生日時 | 2026-12-20、時刻未記録 |
| 作業ディレクトリ・実行主体 | Ataraxia、Codex |
| 観測結果 | .agents/skills への通常のファイル作成は親ディレクトリ作成に失敗。WindowsAppsの python 起動はファイルアクセスエラー。uv python list --only-installed はキャッシュ書込時にOSアクセス拒否を繰り返したため停止 |
| 経緯 | スキル作成は既存の実行許可機構で対象を限定して申請し、許可後に新規作成した。Pythonの検証器は未実行。資料契約テストでスキルの構造と参照を確認した |
| 判断の範囲 | スキル作成の昇格実行のみ。Python環境の変更や外部取得は行っていない |
| 理由 | OSエラーの詳細な原因は未確定。自動レビューによる拒否は観測していない |

### CMD-BLOCK-0007: 専用worktreeの索引ロック書込拒否

| 項目 | 記録 |
|---|---|
| 分類 | サンドボックス |
| 発生日時 | 2026-12-25T09:42:00+09:00（分単位） |
| コマンド | `git -C runtime/worktrees/typescript-migration-candidates restore -- docs/README.md` |
| 作業ディレクトリ・実行主体 | Ataraxia、Codex |
| 目的 | 今回の専用worktreeで作成したREADME変更を戻す |
| 対象・影響範囲 | 専用worktreeのGit索引とREADME |
| 拒否・失敗結果 | 終了コード128、索引ロック作成時にPermission denied |
| 拒否理由と根拠 | Gitが索引ロックの書込拒否を報告した。権限設定の詳細は未確認 |
| 経緯 | 通常実行が失敗したため、既存の昇格機構で対象を限定して再実行した |
| 既存の承認機構 | コマンド実行の昇格機構 |
| 判断の適用範囲 | 上記restoreの再実行1回 |
| 再実行結果 | 成功 |
| 証拠 | 実行結果のエラーメッセージと再実行結果 |

### CMD-BLOCK-0008: 計画用worktreeの参照ロック書込拒否

| 項目 | 記録 |
|---|---|
| 分類 | サンドボックス |
| 発生日時 | 2026-12-25T12:42:00+09:00（分単位） |
| コマンド | `git worktree add -b codex/plan-stream-layout-20261225 runtime/worktrees/plan-stream-layout-20261225 main` |
| 作業ディレクトリ・実行主体 | Ataraxia、Codex |
| 目的 | 計画追加を既存の変更から分離する |
| 対象・影響範囲 | Gitのブランチ参照ロックと専用worktree |
| 拒否・失敗結果 | 終了コード1、参照ロック作成時にPermission denied |
| 拒否理由と根拠 | Gitが参照ロックの書込拒否を報告した。管理環境では.gitは読取専用と指定されている |
| 経緯 | 通常実行後、対象を限定して昇格再実行した |
| 既存の承認機構 | コマンド実行の昇格機構 |
| 判断の適用範囲 | 上記worktree作成の再実行1回 |
| 再実行結果 | 成功。共有領域への追加反映後、一時worktreeと未使用ブランチを整理した |
| 証拠 | コマンド実行結果のPermission deniedと昇格後の作成・整理結果 |

### CMD-BLOCK-0009: 共有Electron変更の統合ガード

| 項目 | 記録 |
|---|---|
| 分類 | アプリケーション |
| 発生日時 | 2026-12-25T12:45:00+09:00頃 |
| コマンド | `node runtime/goal-integration/integrate-ready.mjs codex/integrate-dev292-01a2a292 runtime/worktrees/integrate-dev292-01a2a292 e7fade7b` |
| 作業ディレクトリ・実行主体 | Ataraxia、Codex |
| 目的・対象 | DEV-292をmainに統合する際の既存差分保護 |
| 拒否・失敗結果 | 終了1、Target paths have existing changes。mainは未変更 |
| 拒否理由と根拠 | 統合先のElectron main.jsに既存差分があった |
| 経緯・再実行結果 | 基点・作業中・統合先の三者差分を照合し、既存差分を保持して統合。関連132件成功 |
| 既存の承認機構・適用範囲 | 統合ガード。権限の変更なし |
| 証拠 | runtime/goal-integration/dev292-root-tests.log |

### CMD-BLOCK-0010: 非表示Electronの起動失敗

| 項目 | 記録 |
|---|---|
| 分類 | アプリケーション |
| 発生日時 | 2026-12-25T12:42:32+09:00〜12:42:46、別担当の試行は12:46頃 |
| コマンド | `npm run test:ui`、別担当は `npm run smoke:electron:hidden -- settings-change` |
| 作業ディレクトリ・実行主体 | DEV-292・DEV-320専用worktree、Codex |
| 目的・対象 | GUI回帰と設定変更の非表示DOM検証 |
| 拒否・失敗結果 | 統合後のGUI単体1,432件成功。非表示Electronはstartupで2147483651、標準出力・標準エラーなし。設定変更、目標追加指示、操作棚卸しの試行でも同コード |
| 拒否理由と根拠 | Windows子プロセスの終了コードを観測。原因は未確定 |
| 経緯 | 別担当の昇格再実行は開始後に指示で中断。成功証拠なし。以後の昇格再実行は行わない |
| 既存の承認機構・適用範囲 | 昇格実行の許可詳細は未記録。GUIの昇格を一般化しない |
| 再実行結果 | 未確認 |
| 証拠 | runtime/goal-final-ui.log、runtime/goal275-ui-integrated.log、runtime/goal-integration/goal-instructions-ui.log、runtime/goal-integration/dev281-ui.log、runtime/goal-integration/gpu-query-ui.log、runtime/goal-integration/dev281-frame-ui.log、runtime/goal-integration/dev275-instruction-smoke-ui.log、DEV-320のローカル証拠 e3f58e83-70a6-474f-86ad-280796eea9ae |

### CMD-BLOCK-0011: 統合済みworktreeの削除残り

| 項目 | 記録 |
|---|---|
| 分類 | OS・自動レビュー |
| 発生日時 | 2026-12-25T12:57+09:00頃 |
| コマンド | `git worktree remove runtime/worktrees/dev320-settings-change-20261225` と残存先の再帰削除要求 |
| 作業ディレクトリ・実行主体 | Ataraxia、Codex |
| 目的・対象 | 統合済みDEV-320専用worktreeの整理 |
| 拒否・失敗結果 | Gitは長いファイル名で削除に失敗。登録は消えたがディレクトリが残った。再帰削除要求は自動レビューが拒否した |
| 拒否理由と根拠 | 所有不明の未コミット・未追跡ファイルを削除する危険があるとの判定。残存内容の所有は確認できていない |
| 経緯 | 再帰削除は再試行しない。統合済みブランチのみ削除。残存先は保持する |
| 既存の承認機構・適用範囲 | 統合済みブランチの整理。残存データ削除の承認はない |

## 新しい記録のひな型

### CMD-BLOCK-NNNN: 簡潔な事象名

| 項目 | 記録 |
|---|---|
| 分類 | 自動レビュー／サンドボックス／OS／アプリケーション／その他 |
| 発生日時 | ISO 8601、タイムゾーンを含める。取得できない場合は未記録 |
| コマンド | 完全なargvまたは未記録。秘密値は伏せる |
| 作業ディレクトリ・実行主体 |  |
| 目的 |  |
| 対象・影響範囲 | プロセス、endpoint、ファイル範囲など |
| 拒否・失敗結果 | 終了コード、エラー要約、拒否された副作用 |
| 拒否理由と根拠 | 観察したメッセージと推定を分ける |
| 経緯 | 試行順、停止した理由、回復策 |
| 既存の承認機構 | 判断があった場合の機構名と記録先。なければ未記録 |
| 判断の適用範囲 | 実際に適用された一回の実行範囲。なければ該当なし／未記録 |
| 再実行結果 | 実行した場合だけ記録。未実行なら未実行 |
| 証拠 | ログ、artifact、関連テストへのリンク |

### CMD-BLOCK-0012: Electron診断用イベントログの読み取り拒否

| 項目 | 記録 |
|---|---|
| 分類 | OS |
| 発生日時 | 2026-12-25 14:25 JST頃。直後の時計は14:25:49 |
| コマンド | `Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000,1001;StartTime=(Get-Date).AddHours(-6)} -MaxEvents 100 -ErrorAction SilentlyContinue \| Where-Object { $_.Message -match '(?i)electron\.exe\|ataraxia' } \| Select-Object -First 8 TimeCreated,Id,ProviderName,Message \| Format-List` |
| 作業ディレクトリ・実行主体 | Ataraxia、Codex |
| 目的・対象 | Electron起動失敗の原因を既存のApplicationイベントから調査 |
| 拒否・失敗結果 | Get-WinEvent: Attempted to perform an unauthorized operation. |
| 拒否理由と根拠 | OSが通常権限の読み取りを拒否。起動失敗の原因は未確定 |
| 経緯 | 昇格なし。再試行しない |
| 既存の承認機構・適用範囲 | 昇格なし |
| 再実行結果 | 未実施 |
| 証拠 | 担当の実行結果 |

### CMD-BLOCK-0013: リンク専用検証の通常権限での拒否

| 項目 | 記録 |
|---|---|
| 分類 | OS |
| 発生日時 | 2026-12-25 14:35 JST頃 |
| コマンド | `npm run test:all:links` |
| 作業ディレクトリ・実行主体 | DEV-293専用worktree、Codex |
| 目的・対象 | 所有合成領域のリンク専用検証 |
| 拒否・失敗結果 | 7件すべてEPERM |
| 拒否理由と根拠 | リンク作成時の権限拒否。詳細原因は未確定 |
| 経緯 | 既存の許可機構に従いリンク専用の所有合成領域で昇格実行 |
| 既存の承認機構・適用範囲 | AGENTSのリンク専用検証に限定 |
| 再実行結果 | 統合ブランチで7件成功 |
| 証拠 | runtime/dev293-gpu-query-links.log |

### CMD-BLOCK-0014: 権限境界 GUI の通常権限起動失敗

| 項目 | 記録 |
|---|---|
| 分類 | アプリケーション起動失敗。直接原因は未特定 |
| 発生日時 | 2026-12-25 18:54 JST頃。個別試行の正確な時刻は未記録 |
| コマンド | `npm run smoke:electron:hidden -- permission-settings` |
| 作業ディレクトリ・実行主体 | `runtime/worktrees/dev277-boundary-smoke-01a2a292`、Codex通常権限 |
| 目的・対象 | 所有合成セッションで上位設定変更、切替中の承認、失効後再実行、会話提案取消を検証 |
| 拒否・失敗結果 | Electronが終了コード2147483651で起動直後に終了。標準出力・標準エラーに原因の記載なし。GUI操作には未到達 |
| 拒否理由と根拠 | 起動失敗は観測事実。OS権限、サンドボックス、その他の原因は未確定。自動レビュー拒否は観測していない |
| 経緯 | 通常権限の失敗後は再昇格・別経路での再試行を行っていない。先行した昇格実行の成功は通常権限の成功証拠として扱わない |
| 既存の承認機構・適用範囲 | 通常権限試行では昇格申請なし。先行実行の許可はその実行に限定 |
| 再実行結果 | 通常権限での GUI 検証は未完了。原因と実行環境が確認できた時点で再評価 |
| 証拠 | GUI_HIDDEN_EVIDENCE 記録 `2662881d-a7b3-4d10-b57b-691f02b1e9e7` |

### CMD-BLOCK-0015: 作業 worktree 作成時の Git ref ロック作成拒否

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `git worktree add -b codex/commit-rule-20261225-7c31 runtime/worktrees/commit-rule-20261225-7c31 HEAD` |
| 作業ディレクトリ・主体 | `F:\ChatGPT\Ataraxia`、Codex 通常権限 |
| 目的 | コミット承認ルール変更を専用 worktree に分離する |
| 観測結果 | `cannot lock ref`、ref の `.lock` 作成が `Permission denied` で失敗 |
| 原因 | Git ref の書き込み拒否を確認。拒否を行った層の詳細は未特定 |
| 経緯 | 既存の昇格承認機構で同じコマンドの実行が許可され、worktree 作成に成功 |
| 承認範囲 | 当該 worktree 作成の一回の実行。将来の実行許可を意味しない |
| 証拠 | Codex の当該コマンド実行結果 |

### CMD-BLOCK-0016: リンク専用テストの通常権限での失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `npm run test:all:links` |
| 作業・目的 | `resolve-worktree-20261225-91e4` の所有合成領域でリンク操作を検証 |
| 観測結果 | 通常権限で7件が失敗し、診断は権限エラー `EPERM` を報告 |
| 原因 | リンク操作の権限拒否を確認。OSと実行環境のどの層による拒否かは未特定 |
| 経緯 | 既存の昇格機構でリンク専用検証を実行し、7件成功 |
| 証拠 | `runtime/resolve-91e4-links.log`、`runtime/resolve-91e4-links-approved.log` |

### CMD-BLOCK-0017: 非表示 Electron の起動失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `npm run test:ui`、`npm run smoke:electron` |
| 作業・目的 | `resolve-worktree-20261225-91e4` のGUI変更を検証 |
| 観測結果 | GUI単体1,468件成功。非表示検証とcold-start smokeは起動時に終了コード2147483651で失敗。操作段階には未到達 |
| 原因 | 標準出力・標準エラーに原因の記載なし。権限不足を含め原因は未確定 |
| 経緯 | ユーザーが所有合成領域のElectron検証を初回から権限付きで行うよう指示。既存承認機構で許可された `test:ui` は非表示操作を含め成功。通常権限での失敗原因の詳細は未特定 |
| 証拠 | `runtime/resolve-91e4-ui.log`、`runtime/resolve-91e4-smoke.log`、`runtime/resolve-91e4-ui-authorized.log` |

### CMD-BLOCK-0018: 配布ビルドの取得先と作業領域の失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `npm run package:desktop` |
| 観測結果 | 通常権限では `github.com` の名前解決が `ENOTFOUND`。専用 worktree の権限付き実行はローカルの `node_modules/electron/package.json` 不在で終了 |
| 経緯 | 依存関係があるルートで専用の新規出力先を使い、既存承認機構の許可後に Windows x64 ビルド成功 |
| 証拠 | `runtime/resolve-91e4-package.log`、`runtime/resolve-91e4-package-approved.log`、`runtime/resolve-91e4-package-main.log`、`runtime/resolve-91e4-package-main-approved.log` |

### CMD-BLOCK-0019: DEV-293 専用 worktree の参照書き込み拒否

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `git worktree add -b codex/01a2acae-dev293-capacity runtime/worktrees/01a2acae-dev293-capacity b417df83` |
| 作業・観測結果 | 通常実行は Git ref ロック作成で Permission denied |
| 経緯 | 既存の承認機構で同じコマンドを実行し作成成功 |
| 証拠 | Codex のコマンド実行結果 |

### CMD-BLOCK-0020: DEV-277 の worktree 作成要求中断

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `git worktree add -b codex/dev277-invalidation-01a2acae runtime/worktrees/dev277-invalidation-01a2acae b417df83` |
| 観測結果 | 通常実行は ref ロック作成で Permission denied。権限付き実行はユーザー中断で終了 |
| 経緯 | 再要求と書き込みは未実施 |
| 証拠 | 担当の実行報告 |

### CMD-BLOCK-0021: DEV-275 の worktree 作成要求中断

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `git worktree add -b codex/dev275-multi-request-01a2acae runtime/worktrees/dev275-multi-request-01a2acae b417df83` |
| 観測結果 | 権限付き実行はユーザー中断で終了。対象ブランチと worktree は再確認時に存在しなかった |
| 経緯 | 再要求と書き込みは未実施 |
| 証拠 | 担当の実行報告 |

### CMD-BLOCK-0022: DEV-292 の worktree 作成要求中断

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `git worktree add -b codex/dev292-listener-01a2acae runtime/worktrees/dev292-listener-01a2acae b417df83` |
| 観測結果 | 通常実行は ref ロック作成で Permission denied。権限付き実行はユーザー中断で終了 |
| 経緯 | 対象ブランチと worktree は再確認時に存在せず、再要求していない |
| 証拠 | 担当の実行報告 |

### CMD-BLOCK-0023: 容量表示の非表示 Electron 起動失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `npm run test:ui` |
| 観測結果 | GUI 単体1,446件成功。非表示 Electron は startup で終了コード2147483651、画面操作未到達 |
| 原因 | 標準出力・標準エラーからは未特定 |
| 経緯 | 昇格や別経路での再試行は行っていない |
| 証拠 | `GUI_HIDDEN_EVIDENCE` 記録 `15e9b6e2-f238-409e-b642-658613703624` |

### CMD-BLOCK-0024: 検証用 worktree の Git index 書き込み拒否

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | `git restore --source=10c10bf --worktree` による DEV-293 の7ファイルの復元 |
| 観測結果 | worktree の `index.lock` 作成が Permission denied |
| 経緯 | 既存の権限機構で同じ復元を実行し成功 |
| 証拠 | Codex のコマンド実行結果 |

### CMD-BLOCK-0025: 通常権限のプロセス起動失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | DEV-293 の Git 状態確認と関連 Node テスト |
| 観測結果 | 2回、MXC launcher が `CreateProcessSecurityEnvironment 0x800705AA` で起動失敗 |
| 原因 | プロセスのセキュリティ環境作成失敗。詳細原因は未特定 |
| 経緯 | 既存の権限機構で同じ検証を実行し27件成功 |
| 証拠 | Codex のコマンド実行結果 |

### CMD-BLOCK-0026: 運用ルール調査時の起動失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | Git 状態確認と `Get-Content AGENTS.md -TotalCount 32` |
| 観測結果 | MXC launcher が `CreateProcessSecurityEnvironment 0x800705AA` を返し、コマンドは未実行 |
| 原因 | セキュリティ環境の作成失敗。ディスク不足かどうかは未確定 |
| 経緯 | 既存の実行許可機構で状態確認に成功。Git メタデータ書き込み拒否とは別事象 |
| 証拠 | Codex の運用ルール調査時のコマンド実行結果 |

### CMD-BLOCK-0027: DEV-281 の表示スモーク起動失敗

| 項目 | 記録 |
|---|---|
| 発生日時 | 2026-12-25 JST |
| コマンド | 専用 worktree で通常権限の npm run smoke:electron |
| 観測結果 | cold-start が 2147483651 で終了。標準エラーに詳細なし |
| 原因 | 未特定。権限不足を示す証拠は得られていない |
| 経緯 | 昇格再試行なし。test:ui は非表示操作を含め成功。実表示の確認は未完了 |
| 証拠 | Codex のコマンド実行結果 |

### CMD-BLOCK-0028: WSB CLIの通常権限での起動失敗

| 項目 | 記録 |
|---|---|
| 分類 | OSのファイルアクセス失敗。事後記録 |
| 発生日時 | 2026-12-25 07時44分頃、日本時間 |
| 作業ディレクトリ・実行主体 | Ataraxiaの可視テスト方針用worktree、Codex |
| コマンド・目的 | `wsb --version` と `wsb list --raw`。WSBの利用可否と既存環境の確認 |
| 観測結果 | WindowsAppsのwsb.exe起動時に「ファイルにアクセスできません」と表示。両コマンドとも起動できなかった |
| 理由と経緯 | 詳細なOS原因は未確定。自動レビュー拒否は観測していない。実WSB検証は未実施で、実行主体を変えた再試行も行っていない |

### CMD-BLOCK-0029: 専用worktreeのコミット時にGit書き込みが拒否

| 項目 | 記録 |
|---|---|
| 分類 | OSのアクセス拒否 |
| 発生日時 | 2026-12-25 08:41頃、日本時間 |
| コマンド | `git add -- docs/SPECIFICATION.md scripts/visual-test-policy.js tests-node/test-infrastructure/gui-sandbox.test.js`、`git commit -m "Adjust Windows Sandbox weekday usage hours"` |
| 作業ディレクトリ・実行主体 | `runtime/worktrees/wsb-off-hours-policy`、Codex |
| 目的・影響範囲 | WSB時間設定の変更を専用ブランチに記録する |
| 観測結果 | Gitのworktree用 `index.lock` 作成が Permission denied。ステージングとコミットは失敗した |
| 理由と経緯 | OSの拒否を観測した。詳細な権限設定の原因は未確定。対象変更に限定して既存の昇格機構を使用する |
| 既存の承認機構・適用範囲 | 初回は未使用。再実行結果は未記録 |

### CMD-BLOCK-0030: 非表示 UI スモークのフォーカス検査失敗

| 項目 | 記録 |
|---|---|
| 分類 | アプリケーションの検査失敗 |
| 発生日時 | 2026-12-25 JST |
| コマンド | 専用 worktree の `npm run test:ui` |
| 観測結果 | 単体テスト1473件成功後、非表示ウィンドウのフォーカス回数が1となり検査失敗 |
| 理由と経緯 | OSフォーカス取得の発生元は未確定。非表示スモークのウィンドウをフォーカス不可にして回帰検証する |

### CMD-BLOCK-0031: 配布ビルドの Electron 取得時の DNS 失敗

| 項目 | 記録 |
|---|---|
| 分類 | ネットワーク名前解決失敗 |
| 発生日時 | 2026-12-25 JST |
| コマンド | `npm run package:desktop` |
| 観測結果 | 通常実行で github.com の ENOTFOUND。既存の実行許可機構による同コマンドの再実行で Windows x64 配布ビルド成功 |
| 理由と経緯 | DNS 失敗の詳細原因は未確定。公式 Electron 配布物の取得に必要な範囲で再実行した |

### CMD-BLOCK-0032: 統合済み worktree の長いパスによる削除失敗

| 項目 | 記録 |
|---|---|
| 分類 | Git の Windows パス制限 |
| 発生日時 | 2026-12-25 JST |
| コマンド | 統合済み専用 worktree の `git worktree remove` |
| 観測結果 | Filename too long。Git メタデータは削除済みで専用ディレクトリが残った |
| 理由と経緯 | 未登録・統合済み・再解析ポイントなしを確認し、所有する残存物を拡張パスで整理。ローカルブランチを削除した |

### CMD-BLOCK-0033: DEV-281・292・293 の専用 worktree 作成拒否

| 項目 | 記録 |
|---|---|
| 分類 | 実行許可機構による拒否 |
| 発生日時 | 2026-12-25 JST |
| コマンド・目的 | DEV-281 の名前変更取消測定、DEV-292 の readiness 取消、DEV-293 の GPU 照会共有修正を分離する `git worktree add -b` |
| 観測結果 | 各担当の昇格実行が `Rejected("rejected by user")` で拒否された。worktree 作成・変更・検証・コミットは未実施 |
| 理由と経緯 | 追加の拒否理由は返されていない。読み取り調査で残件を特定した。別経路での再試行は行っていない |
| 再開条件 | 対象 worktree 作成の実行許可が利用可能になった時点で再評価する |
