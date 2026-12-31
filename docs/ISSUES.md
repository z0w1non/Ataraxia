# 既知の制約

本資料は観測された製品上の制約を記録する。未完了の開発作業と優先順位は [開発計画](DEVELOPMENT_PLAN.md) で管理する。

- KoboldCppの公式バイナリ選択はWindows x64、Linux x64、macOS arm64を対象とする。他のOS・アーキテクチャには対応するバイナリを自動選択しない。選択・取得の契約は合成テストで確認できる。各OSでの実行確認は別途必要となる。
- リリースAPIから検証可能なSHA-256ダイジェストを取得できない場合、KoboldCppの自動取得を中止する。
- GGUFモデルごとにライセンス、ハードウェア要件、提供状況が異なるため、ユーザーが個別に確認する必要がある。
- ワークフロー実行は、同一セッションの同時実行をセッション単位の排他ロックで拒否する。作業対象を共有する別セッションや、Ataraxia外からの編集は調整されない。
- 文脈圧縮には、選択した接続プロファイルのトークン計数経路が有効な値を返す必要がある。[計数Adapter](../src/platform/local-model-token-count-adapter.js) は llama.cpp、KoboldCpp、LM Studio の契約を扱う。

## 検証と改善の管理

KoboldCppを模した応答によるワークフロー検証は、専用の統合テストで扱う。実モデルや各OSの実バイナリによる確認とは区別する。未完了の横断的な作業は[開発計画](DEVELOPMENT_PLAN.md)で管理する。

取得・起動対象の選択規則は[リリース選択](../src/domain/koboldcpp-release.js)、取得時の検証は[取得Adapter](../src/platform/koboldcpp-download-port.js)を参照する。排他制御の範囲は[実行ロック](../src/platform/node-session-execution-lock.js)で確認する。
