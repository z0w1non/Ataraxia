---
name: ataraxia-gui
description: AtaraxiaのElectron GUIを変更し、操作不具合や共有描画を調査するときに使う。
---

# AtaraxiaのGUI開発

## 適用条件

Renderer、Main/PreloadのGUI境界、共有CSS、アイコン、操作・表示を変更するときに使う。資料だけの編集やGUIに影響しない変更には適用しない。

## 作業

1. ルートの `AGENTS.md` と該当する `POL-012`〜`POL-014`、`POL-018`〜`POL-020` を確認する。
2. 操作入口、状態、アクセシビリティ、保存やIPCの副作用を対応付ける。共有部品の利用先も確認する。
3. [テストの実施タイミング](../../../AGENTS.md#テストの実施タイミング) に沿ってDOMテストを整備する。不具合では報告経路の失敗を再現し、実イベントと最終状態を検証する。詳細は [描画と操作の確認事項](references/gui-rules.md) を参照する。
4. GUI検証と配布は `ataraxia-verify` の適用条件に従う。

## 適用しない場面

非GUIのロジックだけを変更する場合は、関連する検証だけを選ぶ。GUI自動操作に `computer-use` を使わない。
