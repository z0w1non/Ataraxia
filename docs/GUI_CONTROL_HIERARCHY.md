# GUIコントロール階層

この資料はElectron版GUIのDOM上の親子関係と、画面上に重なるメニュー・ダイアログの関係を示す。製品要求は [`REQUIREMENTS.md`](REQUIREMENTS.md)、画面動作の仕様は [`SPECIFICATION.md`](SPECIFICATION.md)、実際のHTML構造は [`../src/electron/index.html`](../src/electron/index.html) を参照する。

## 基本原則

- 生成画面と設定画面は `primary-view` の子として常設し、表示切替時にDOMの親子関係を変更しない。
- 生成画面では `secondary-view` を表示し、その中で左側のプロジェクト・セッション領域と右側の会話領域を表示する。設定画面では `secondary-view` を隠して `settings-panel` だけを表示する。
- 設定タブを切り替えると、同じ `settings-panel` 内で選択した `tabpanel` だけを表示する。タブ切替のために設定項目を別の親へ移動しない。
- ダイアログとPopoverは所有する機能のDOM内に置く。表示中はブラウザーの最上位レイヤーに現れ、周囲のレイアウトを押し広げない。
- ElectronのネイティブウィンドウメニューはChromium文書のDOM外にある。ヘルプから開くキーボードショートカットの説明は、文書内のモーダルダイアログで表示する。

## ウィンドウと主作業領域

```mermaid
flowchart TD
  NativeMenu[Electronネイティブメニュー: File / Edit / View / Window / Help]
  Main[HTML main]
  Skip[skip-navigation-link]
  Workspace[app-workspace]
  Toast[操作結果通知]
  Primary[primary-view]
  Secondary[secondary-view]
  Sidebar[project-sidebar]
  Conversation[conversation-panel]
  Settings[settings-panel]
  Tabs[settings-navigation: tablist]
  Content[settings-content]
  Search[設定検索と状態表示]
  Pages[選択中のtabpanel]
  Main --> Skip
  Main --> Workspace
  Workspace --> Toast
  Workspace --> Primary
  Primary --> Secondary
  Secondary --> Sidebar
  Secondary --> Conversation
  Primary --> Settings
  Settings --> Tabs
  Settings --> Content
  Content --> Search
  Content --> Pages
```

### 表示状態

| 状態 | `secondary-view` | `project-sidebar` | `conversation-panel` | `settings-panel` |
|---|---|---|---|---|
| 生成画面 | 表示 | 表示 | 表示 | 非表示 |
| 設定画面 | 非表示 | 非表示 | 非表示 | 表示 |

設定ボタンは生成画面から設定画面へ切り替え、設定画面の閉じるボタンは生成画面へ戻る。状態切替は表示・非表示属性を変更するだけで、階層や要素の配置は変えない。画面幅に応じて生成画面内の左右領域を横並びまたは縦並びにするが、DOMの親子関係は保つ。

## 生成画面

### プロジェクト・セッション領域

```text
project-sidebar (nav)
└─ プロジェクト領域
   ├─ プロジェクト見出し
   ├─ 新しいプロジェクトボタン
   ├─ セッション検索入力
   ├─ 検索状態
   ├─ 最近のセッション (details)
   │  └─ 最近のセッション一覧 (ul)
   └─ プロジェクト一覧 (ul)
      └─ プロジェクト (li、動的生成)
         ├─ プロジェクト行 (.project-row)
         │  ├─ プロジェクトアコーディオンボタン
         │  └─ 操作ボタンとプロジェクト操作Popover
         ├─ セッション領域 (.project-sessions、アコーディオンの内容)
         │  ├─ 通常セッション一覧 (ul)
         │  │  └─ セッション行 (li、動的生成)
         │  │     ├─ セッション選択ボタン
         │  │     ├─ その他の操作ボタン
         │  │     └─ セッション操作Popover
         │  │        ├─ 状態・優先度・固定・未読などの操作群
         │  │        ├─ スナップショット、タグ、要約などの操作
         │  │        ├─ 作業プロフィールのサブメニュー
         │  │        ├─ 生成プリセットのサブメニュー
         │  │        ├─ 会話出力のサブメニュー
         │  │        └─ セッションのコマンド承認を開く操作
         │  ├─ アーカイブ済みセッション (details)
         │  │  └─ アーカイブ済みセッション一覧 (ul)
         │  └─ プロジェクト既定の作業プロフィール
         ├─ クイックリクエスト管理用要素
         └─ プロジェクト名変更ダイアログ
```

プロジェクトアコーディオンはプロジェクト行のボタンで開閉する。プロジェクトの操作Popoverは行の「…」ボタンに属し、セッション作成、名前変更、削除、インポート等を含む。プロジェクトの削除確認や名前変更はダイアログで行う。

セッション行では選択ボタン、「…」ボタン、操作Popoverは兄弟要素として配置される。操作Popover内のサブメニューはPopoverとして開き、開いても起点となった「…」ボタンと他の行要素を取り除かない。現在のセッションがない場合、会話操作群は隠される。

### 会話領域

```text
conversation-panel (section)
├─ header
│  └─ 設定を開くボタン
├─ 選択セッションの状態表示
└─ セッション操作群 (選択時のみ表示)
   ├─ ワークフロー状態
   ├─ 分岐・一時チャットなどの補助操作
   ├─ 会話履歴 (ol)
   └─ 依頼入力フォーム
      ├─ 入力補助操作群 (比較、補完、絵文字など)
      ├─ 依頼テキストと送信ボタン
      ├─ 実行後のプロンプト確認
      ├─ 順番待ちの依頼一覧 (必要時)
      ├─ 回答の続きを生成
      ├─ 参考文書の添付領域
      └─ 参考情報・メディア処理の補助領域
```

会話履歴の各メッセージや候補に付属する操作は、そのメッセージまたは候補の要素内に配置される。確認、編集、比較、プレビューなどのまとまった操作画面はダイアログとして表示する。

## 設定画面

```text
settings-panel
├─ settings-header
│  └─ 生成画面へ戻るボタン
├─ settings-navigation (vertical tablist)
│  ├─ 表示設定
│  ├─ アプリケーション
│  ├─ モデル接続
│  ├─ 生成設定
│  ├─ MCPサーバー連携
│  ├─ グローバルなコマンド許可規則
│  ├─ OpenAPI連携
│  └─ Web検索設定
└─ settings-content
   ├─ 設定検索と状態表示 (固定表示)
   └─ 選択中のtabpanel (一つだけ表示)
      ├─ 表示設定: 表示値、動き、最近のセッション数、作業プロフィール管理
      ├─ アプリケーション: リソース・言語、設定ファイル位置、全設定初期化
      ├─ モデル接続: 接続方式、モデル設定、接続プロファイル
      ├─ 生成設定: JSON・コンテキスト設定、ワークフロー、生成パラメーター
      ├─ MCP: サーバー設定、認証、tools/resources/prompts
      ├─ コマンド許可: 許可規則と設定ファイル
      ├─ OpenAPI: server設定、認証、操作の確認と実行
      └─ Web検索: 有効状態、endpoint、検索件数
```

各タブ内では、関連する設定や操作を `details`、`fieldset`、フォームでグループ化する。タブ名は設定分野の分類、グループ名はそのタブ内の責務のまとまりを示す。設定検索はタブやグループより上位の共通領域に置かれ、検索結果へ移動すると対象の親グループを展開する。

## ダイアログとPopover

ダイアログはDOM上の所有元と表示上の重なりを区別する。HTML内ではアプリケーションまたは機能領域が所有する子要素だが、開くと最上位レイヤーに表示され、親領域の寸法や配置を押し広げない。確認、作成、編集、選択、プレビューなど複数の入力を要する一時作業に使う。

Popoverはプロジェクトやセッションのメニューなど、起点となる行・ボタンを保ったまま上に重ねる一時メニューに使う。サブメニューは親Popoverの操作項目に属し、画面内に収まる位置へ配置する。ネイティブウィンドウメニューはこれらのDOM要素やPopoverとは別のElectronメニューである。

## 参照先

- 主作業領域と設定画面の切替: `src/electron/index.html`、`src/electron/project-ui.js` の `setPrimaryView` と `selectSettingsPage`
- プロジェクトアコーディオン: `src/electron/project-accordion.js`
- プロジェクト・セッション行とPopover: `src/electron/project-ui.js` の `renderProjects`、`refreshSessions`
- 設定タブ: `src/electron/index.html` の `settings-navigation` と `settings-content`
- Electronネイティブメニュー: `src/electron/main.js` の `Menu.setApplicationMenu`
