# 差替候補の比較メモ

対象は `replacements-2026-12.json`。作成者表記は Codex。独立した人による承認は未実施で、評価集合には登録していない。開発186件を読み、役割契約と語彙類似パケットを照合した。以下は意味比較の補助記録であり、独立性の証明にはならない。

| 候補 | 比較した既存IDと根拠 | ロールと言語 |
|---|---|---|
| replacement-bell-resource-conflict | fg-en-02、fg-ja-02 は検査後の設置と並行準備。今回はクレーン共有と作業員数による資源制約を解く。工程計画という構造は重なる。 | planner、英語 |
| replacement-rink-capacity | holdout-003、holdout-004 は期限までの準備順序。今回は90分・60分・整氷15分と180分の容量を照合し、代案を示す。時間割計画の構造は近い。 | planner、日本語 |
| replacement-irrigation-priority | fg-en-03、fg-ja-03 は時刻変更の部署影響。今回は面積配分と作物生存需要の差による受益・不利益を扱う。変更前の影響評価は共通。 | impact_reviewer、英語 |
| replacement-ferry-weight | holdout-007、holdout-008 は変更時の調整先。今回は耐荷重低下による利用制約と代替手段を比較する。担当別の影響評価は共通。 | impact_reviewer、日本語 |
| replacement-weather-signing-key | challenge-011、hold-011 は認証状態の不正利用。今回は失効済み署名鍵による更新受入れと失効証拠を扱う。権限逸脱の監査という構造は近い。 | security_reviewer、英語 |
| replacement-meter-calibration-history | fg-ja-05、challenge-012 は前利用者のアクセス残存。今回は校正値と監査記録の同時上書きによる改ざん検知不能を扱う。監査対象の状態は異なる。 | security_reviewer、日本語 |

いずれも役割は期待する作業に整合する。題材が異なるだけで独立とは判断できない。とくに計画、影響評価、セキュリティ監査の構造的な重なりについて、独立した確認者が採否を判断する必要がある。

比較対象186件は読み込んだコーパスの `development` 区分である。別エージェントによる読取レビューでも、失効署名鍵と既存認証状態の再利用には強い類似が残った。クレーンとリンクの候補には資源制約の差があり、影響評価の2件には担当別評価の共通構造がある。英日各3件は題材も異なるため、言語差だけの効果は評価できない。独立した確認者が重複の扱いを決めるまで登録しない。

次のコマンドは契約検査と語彙類似の根拠を出力する。承認記録は作らない。

`node scripts/prepare-core-workflow-review.js tests/data/core-review-candidates/replacements-2026-12.json`
