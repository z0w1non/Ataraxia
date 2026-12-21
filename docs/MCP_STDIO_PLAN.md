# MCP stdio導入計画

> **計画状態:** 現行の未完了作業は[`統合開発計画`](DEVELOPMENT_PLAN.md)で管理する。以下は導入方針と実施履歴の記録であり、残件は現状を再監査してから統合計画へ反映する。

## 目的

JanとLibreChatが対応し、ローカルMCPサーバーで一般的なstdio transportを、Ataraxiaの既存の明示実行・コマンド許可境界を保って導入する。Open WebUIはnative接続でStreamable HTTPを使い、stdioは別プロキシまたはTetherへ委ねている。

## 境界

- stdioサーバーは、`config.json の agent_harness`に登録済みの`command_id`と、その`arguments_regex`が許可する引数でのみ起動する。
- MCP設定に任意の実行ファイル名を直接保持しない。stdioの`command_id`はHarnessのIDを参照し、引数配列はHarnessで再検証する。
- stdio設定には環境変数名だけを最大16個まで指定できる。値はAtaraxia起動時のプロセス環境から明示名で取得し、対象stdio子プロセスだけへ渡す。値は設定ファイルへ保存しない。
- 既定の起動allowlist以外の環境変数は子へ継承しない。未設定値、起動用予約名、重複名、過大値をプロセス起動前に拒否する。
- 環境変数の値展開、`.env`等のファイル自動読取、シェル文字列実行は行わない。
- MCPサーバー探索は利用者の明示操作時だけ開始する。各ツール呼出しは現在の共有確認ダイアログで個別承認する。保存済みの包括許可は導入しない。
- stdioの標準出力はJSON-RPC専用とし、標準エラー、非JSON行、資格情報、ツール本文を監査ログへ出さない。
- HTTP transport、OAuth資格情報保管、Coreワークフローの境界は変更しない。

## 実装順と受け入れ確認

1. MCPサーバー設定へ明示的transport、Harness command ID、文字列引数配列、任意のenvironment variable name配列の契約を追加する。既定HTTP設定を維持し、不正なtransport・引数形状・HTTPとstdioの混在を拒否する。
2. stdioクライアントの決定的なJSONL framing、initialize handshake、request ID照合、応答サイズ・時間上限、限定環境の引渡し、終了処理を追加する。読み書き・起動・停止・環境readerをPortとして注入し、Fakeのみで正常・拒否・過大・遅延・プロセス終了をテストする。
3. GUIの非同期探索・実行workerでtransportを選択し、成功・失敗・取消の全経路でプロセスを解放する。コマンド許可拒否時は起動Portが呼ばれないことを確認する。
4. MCP設定の説明、README、仕様、調査記録を更新する。非表示STA操作テストと通常テスト一式を実行する。加えて、通常テストから分離した明示実行の統合試験で、Process Adapterが合成stdio server子プロセスとJSONL通信し、非同期操作の取消時に実子プロセスを終了することを確認する。KoboldCpp、表示GUI、実MCPサーバーは起動しない。

## 主なリスク

- 許可済みコマンドのMCPサーバーはローカルファイルやネットワークへ作用し得る。起動には既存Harnessの明示的許可が必要で、各ツール呼出しにも確認を必須とする。
- 選択した環境変数値は対象server processから読み取れる。利用者はそのserverが信頼できる場合に限り、Ataraxia起動時に値を設定して該当名だけをstdio serverへ割り当てる。未指定値はその場で明示エラーにし、黙って省略しない。
- stdioサーバーの独自ログが標準出力へ混ざるとprotocolを壊す。仕様外の行は無視して継続せず、限定回数で失敗させる。
- 複数の別プロセス起動に伴う状態共有は保証しない。各探索またはツール呼出しごとに一つの初期化済みMCP接続を使い、その操作完了時に終了する。

## 分離した実プロセス統合確認

`pwsh -NoProfile -File .\tests\run_mcp_stdio_process_integration.ps1`は、テスト専用のstdio serverを許可リストへ一時的に登録し、実Process Adapterを介して`initialize`、`tools/list`、`tools/call`を往復する。別ケースでは応答を保留する子プロセスを非同期探索workerから起動し、取消後にプロセスが残らないことを確認する。この試験は通常の高速テストから独立して明示実行し、KoboldCpp、製品GUI、外部MCP server、ネットワーク接続を使わない。
