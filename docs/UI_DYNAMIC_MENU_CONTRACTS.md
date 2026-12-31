# 動的メニューの操作契約

DEV-281 のコード上の棚卸し。以下は表示条件と実行経路の対応であり、GUI 上の表示時間や状態別件数の実測結果は未確認。表示されることは実行権限の付与を意味しない。

## 権限の境界

- [プロジェクト IPC](../src/electron/project-ipc.js) の `assertTrustedSender` はメインウィンドウの送信元、URL、トップフレームを照合する。各ハンドラーは対象識別子を Application に渡す。直接の利用者操作にエージェントの権限設定を流用しない。
- [エージェント権限](../src/application/agent-permission-application.js) は要求、対象、ポリシー、確認の有効期限と失効を実行直前に検証する。[ワークスペース実行](../src/application/workspace-execution-application.js) は権限ポートを通じて操作を検証する。[Node構成](../src/composition/node-agent-runtime.js) と [Electron構成](../src/electron/main.js) はともに権限ポートを注入する。メニューの表示やプロフィール選択は権限の付与を意味しない。
- 会話変更は [会話 Application](../src/application/conversation-application.js) が実行中のセッションを拒否し、保存時に対象の識別子と期待本文をストアへ渡す。UI の状態が古い場合はエラーを表示し、会話の再読込を案内する。

## プロジェクトとセッション

表示元は [プロジェクトメニュー](../src/electron/react-project-menu.js)、[セッションメニュー](../src/electron/react-session-menu.js)、[操作の組立て](../src/electron/project-ui.js) の `createSessionMenuBindings`。プロジェクト行またはセッション行のメニューを開くと、その行の識別子を使用する。

| 操作 | 表示条件・対象 | 保存・取消・代替 |
| --- | --- | --- |
| プロジェクト名変更・削除 | 各行の `rename`、`delete`、対象名 | 名前は変更フォームの送信、削除は確認後に IPC。取消で送信しない。失敗時は状態を表示する。 |
| 新規・アーカイブ・会話インポート | `create`、`archived`、`import`、対象プロジェクト | 新規作成とインポートは対象名を渡す。アーカイブ一覧は取得結果がある場合に開き、空なら通知する。選択やファイル操作を取り消せる。 |
| 共通プロンプト・部品・履歴・取り込み | `common`、`edit-prompt`、`versions`、`import-prompt`、プロジェクトまたはセッションのスコープ | 各編集・履歴・取り込み画面で対象を指定。保存・取り込み前に閉じれば変更しない。 |
| プロフィール・RAG・知識・クイックリクエスト・改訂 | `profile`、`rag`、`knowledge`、`import-knowledge`、`msty`、`quick`、`refinement`、対象プロジェクト | 各管理画面で保存する。プロフィールはカタログと設定の取得成功後に保存可能。読み込み失敗時は保存を無効化する。 |
| セッション名・状態・優先度・固定・既読・アーカイブ | 各行の `rename`、`status`、`priority`、`pinned`、`unread`、`archived`。フラグの表示と保存値は現在値の反転 | `sessions` IPC から [セッション Application](../src/application/session-application.js) に渡し、状態・優先度・フラグを正規化する。分類保存失敗時は元の値に戻す。 |
| セッションの会話操作 | `side-chat`、`related`、`summary`、`restore`、`tags`、`export`。対象のプロジェクト名とセッション ID | サイドチャットと検索は閲覧用。要約・タグは編集画面で保存、復元は直前の要約を使用。書き出しは形式ごとにコピーとファイル保存を提供し、保存先選択の取消を通知する。 |
| 復帰点・プロンプト・設定・削除 | `snapshots`、プロンプト群、`memories`、`roleplay`、`structured-state`、`approvals`、`rag`、`delete` | 対象画面で確認・保存する。個人メモリは利用者単位。削除は確認画面を経由し、取消時は削除しない。 |
| 作業プロフィール・モデルプリセット | セッションのサブメニュー展開時に候補を取得。プロフィールは継承・適用なし・登録済み候補、プリセットは保存済み候補 | 読込済みで有効な候補かつ処理中でない場合だけ明示保存する。失敗時は通知し、再選択できる。プロフィールの保存時は [Application](../src/application/agent-profile-application.js) が登録済み ID を再確認する。 |
| 書き出し | `json`、`jsonl`、`training_jsonl`、`text`、`markdown`、`csv` の各形式 | 対象セッションをコピーまたは保存する。[書き出し Application](../src/application/conversation-export-application.js) に形式を渡す。ファイル選択の取消は保存しない。 |

## 会話項目と成果物

| 操作 | 表示条件・対象 | 強制点・取消・代替 |
| --- | --- | --- |
| 比較・回答候補選択 | 選択セッションに保存済み比較がある場合。取り込み回答の空でない候補を列挙し、選択中は無効化 | 候補 ID と項目 ID を渡す。実行中の変更は会話 Application が拒否する。比較は閲覧のみ。 |
| 編集 | 未取り込みの選択セッションのユーザークエリ | 編集画面で保存時に選択世代と対象を照合する。Application は実行中を拒否し、期待本文を渡す。取消は保存せず、失敗時は再読込を案内する。 |
| 再試行・再生成 | 最新の依頼が失敗・停止・中断なら再試行候補。最新依頼に対応する完了回答が末尾なら再生成候補 | 再試行は復旧条件の確認完了まで無効。基準状態なし・変更ありなら編集を案内する。実行時も選択セッションと実行中状態を照合する。取消時は下書きを復元する。 |
| 文脈への包含・トークン計測 | ユーザークエリまたは回答の文脈切替ボタン。本文と出所がある場合は計測 | 文脈変更は項目番号・種別・期待本文を IPC に渡す。実行中は拒否し、失敗時は再読込を案内する。計測失敗は通知し、会話を変更しない。 |
| 変更確認・コマンド承認 | 非同期の復旧条件取得で変更確認または承認 ID がある場合 | 対象セッションを再照合して確認画面を開く。承認は利用者の操作を要し、取消や失効は実行許可にならない。 |
| 変更ファイル | 保存済みの成果物リンクの右クリックまたはキーボード操作。プレビュー可否と関連付け対応で項目を有効化 | [成果物 Application](../src/application/workspace-artifact-preview-application.js) が snapshot 所属、対象パス、現行候補を確認する。読み取り専用表示、場所の表示、既定アプリを選べる。失敗は通知し、外部アプリ操作を自動実行しない。 |

表示条件の純粋関数は [会話メニュー](../src/electron/conversation-menu-availability.js) と [セッション選択](../src/electron/session-selection-menu.js) に分離し、状態の組合せをヘッドレステストで確認する。GUI の実測と全状態での表示件数は別途必要。
