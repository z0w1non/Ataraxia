# 再開時の確認事項

1. `git status --short` と差分で既存変更を識別する。対象ファイルの指紋は必要な範囲で `Get-FileHash -Algorithm SHA256` を使う。
2. 保存済み証拠は対象、依存ファイル、実行コマンドと引数、実行環境、終了コード、期待件数とスキップを照合する。欠測、依存や実行器の変更、失敗があれば再実行する。GUIやloopbackなど外部状態を伴う検証は、純粋テストの成功記録で代替しない。
3. 進捗は `node scripts/development-progress.js --json` で算定する。集計対象は統合計画の「現在の進捗」表と移行台帳である。表外の作業記録は別途確認する。集計値をテスト成功の証明には使わない。
4. `tests-node/test-infrastructure/incremental-test-reuse.js` は監査済みの純粋テストだけ再利用する。指紋、環境、成功件数と終了コードを既存実行器で照合し、独自の成功記録を作らない。
5. 利用量比較が必要な場合は `scripts/development-work-measurement.js` を使い、条件と検証範囲が一致しない記録を比較しない。読み込み量の推定と実測した利用量を区別する。
