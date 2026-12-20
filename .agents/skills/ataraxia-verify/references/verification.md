# 検証段階の選択

| 段階 | 適用条件と確認 |
|---|---|
| 通常検証 | 局所変更は関連テストと逆依存を確認する。最終受け入れ・影響不明時はWindowsで `npm run test:all` を実行し、リンク専用は別に実行する |
| GUI検証 | GUI変更では `npm run test:ui` で通常GUI suiteと非表示Electronを検証する。影響する可視経路は対話デスクトップで `npm run smoke:electron` を明示実行する |
| 配布ビルド | 必須テスト成功後、GUI実行物に影響する変更では `npm run package:desktop` を実行する。既存出力の更新は `ATARAXIA_PACKAGE_OVERWRITE=1` を使用する |
| 配布スモーク | 必要な配布経路は `npm run smoke:packaged-electron` で検証する。このコマンドは独立した一時配布物を作るため、標準出力の検証と区別する |

通常全件とリンク専用は別々に呼び出す。

```powershell
npm run test:all
npm run test:all:links
```

## 権限

- 通常suite全体を昇格しない。この2コマンドのうちリンク専用だけ、所有マーカー付き合成領域を対象に、必要に応じて `require_escalated` を既存機構で要求する。対象は `tests-node/EVIDENCE_RETENTION.md` に従う。
- loopback専用テストは事前にlistener、socket、HTTP fixtureと子プロセスを調べ、対象コマンドとloopback限定の接続先を確認して必要な権限を確保する。外部通信の許可にはならない。拒否後に実行主体や経路を変えて再試行しない。
- GUI実表示には対話デスクトップと該当操作の許可が必要になる。非表示検証は実DOM・IPC・配置を確認する。可視性、実フォーカス、ネイティブ操作の未実施や起動失敗は未確認と報告する。

終了コード、件数、スキップ、失敗を保持し、要約が不足する場合は詳細証拠を確認する。
