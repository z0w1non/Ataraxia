# 会話Markdown表示の移行計画

> **計画状態:** 未完了作業の管理先は[`統合開発計画`](DEVELOPMENT_PLAN.md)。以下は移行検査と比較結果の履歴資料であり、未照合項目は再監査後に統合計画へ反映する。

## 範囲

旧`GuiMarkdownModel.ps1`が定義するMarkdown ASTと、`WpfGuiViewAdapter.ps1`が描画する会話本文の機能をElectron/Chromiumへ移す。製品仕様の正本は`SPECIFICATION.md`の「会話Markdown表示」であり、本資料は作業計画と移行状態だけを記録する。

## 確認した差分

Electron Rendererの`project-ui.js`は依頼・回答の本文を`textContent`へ代入するだけで、旧版の見出し、段落、リスト、引用、表、インライン装飾、図表、数式を描画していない。RendererにはMarkdownをHTMLとして解釈しない安全性があるため、移行後もHTML注入、外部リンク遷移、外部media読込は許可しない。

## 進捗

- `src/domain/markdown-document.js`に基本Markdown、3種の限定Mermaid図、限定LaTeX/AsciiMath parserとfallbackを追加した。旧PowerShell fixtureのflowchart 32 node/64 edge、sequence 16 participant/64 message、class 16 class/20 member/32 relation、matrix 8×8、LaTeX AST 512 node・深さ12相当を含む明示上限をNode testsへ移した。LaTeX/AsciiMath 4096文字、Mermaid 8192文字、flowchart label 160/edge label 80、sequence alias 120/message 160、class member 80/relation label 120の境界、AsciiMath全記号・演算子alias、Mermaid全sequence矢印・class関係演算子、未対応`subgraph` fallback、旧fixtureの型付きLaTeX/AsciiMath例を回帰testへ追加した。さらに旧PowerShell parserを一度実行して得た11件の合成AST fixtureを`tests-node/fixtures/legacy-markdown-ast.json`へ固定し、Node suiteだけでblock/inline・table/task・各図方向/演算子・数式・fallbackの全構造を比較する。上限・不正入力の個別ケースは別のNode境界testで確認するため、全PowerShell assertionの期待JSONを重複保存する作業は行わず、実装挙動が一致しない周辺ケースは引き続きNode testで明示的に確認する。
- `src/electron/markdown-renderer.js`はDOM node APIからblock/inline、SVG、MathMLと代替テキストを生成する。危険HTMLとURLは実行可能要素にせず、tableは明示的なDOMとして描画する。連続した箇条書きは種類ごとの`ul`/`ol`へまとめ、各`li`が親リストを持つことをDOM testとsource/package GUI smokeの必須gateで確認する。Mermaidは図種別の描画契約を分け、flowchartのrect/diamond/round形状・接続矢印、sequenceの参加者・lifeline・実線/破線message、classのmember・relationship operator/labelをSVGへ描画する。Chromium実DOM probeとGUI受入れ条件は各要素の個数を照合する。空のclass member slotは実メンバーとしてDOMへ出さず、受入れ件数へ混入させない。
- 依頼・回答・応答候補・Role結果へ共有Rendererを接続し、引用操作が装飾後の本文を使うようにした。会話翻訳は保存済み原文を使うことをGUI smokeで検査する。
- 実GUI smokeは引用、翻訳の原文・結果・会話不変、復帰点表示、Markdown実DOM gateが成功した。Markdown gateは見出し、意味リストと親子関係、table、task list、flowchart・sequence・class diagramのSVG、fraction・matrixのMathMLと代替説明、script/link不在、危険入力の不活性、Store前後の完全一致を確認する。2026-12-11のWindows source GUI smokeは105,807 msでPASS、x64配布smokeは108,987 ms（child GUI 100,607 ms、385 checks）でPASS。旧PowerShell parserの11件のASTを固定fixture化し、Node suiteで構造比較する回帰testを追加した。fixture追加後はNode 22.15.0 suite 1,691/1,691成功（17,893 ms／20,000 ms）、Electron同梱Node 24.23.0 suite 1,691/1,691成功（363 files・10 batches、15,679 ms／40,000 ms）。旧PowerShell assertion全件の期待値を重複snapshot化することはせず、境界条件をNode testsで別途検証する。macOS/Linux実GUIとremote CI反復は未確認。
- 2026-12-12の旧WPF control test照合で、`matrix`・`bmatrix`・`pmatrix`のそれぞれの区切り文字、2行2列のセル契約をNode側のDomain/Renderer testsに追加した。この確認中、MathML `mtable`の各行に`mtd`を生成せず、セル内容の`mrow`を直接追加していた不正構造を発見した。回帰testを先に失敗させ、各セルを`mtd`で包む修正を行った。GUI smokeのChromium実DOM gateにも3環境のfixture、table/row/cell数、区切り文字を追加し、matrix表示が欠ければ失敗するようにした。関連テスト45/45、Node 22 suite 1,705/1,705、Electron同梱Node 24 suite 1,705/1,705、Windows source GUI smoke 98,667 ms、Windows x64配布smoke 105,994 ms（386 checks）で成功。証跡・一時packageはrunnerで回収した。OS別の実GUI、remote CI、旧PowerShell test全assertionとの機械的な全数照合は引き続き未確認。
- 同日、旧WPF testが数式ごとに選択可能な原式説明を求める一方、Chromium GUI gateは`math`と`figcaption`の件数だけを見ていて両者の対応を検査していない差を補った。Node Renderer testは各`math[aria-label]`と同じfigureの`figcaption.markdown-math-source`が一致することを確認し、GUI probeは4数式それぞれの一致を実Chromium DOMで必須にした。関連Renderer/GUI gate 45/45、Node 22 suite 1,705/1,705（6,828 ms／20,000 ms）、Electron同梱Node 24 suite 1,705/1,705（364 files・10 batches、11,910 ms／40,000 ms）、source GUI smoke 98,598 ms／110,000 ms、Windows x64配布smoke 105,982 ms・386 checks／150,000 msで成功。原式captionは選択可能なテキストとして維持し、math accessible nameとの一致、startup failure記録、操作・layout・配布notice各gateも通過した。証跡と所有一時packageは回収済み。
- 同日、Mermaid図の説明文を旧WPFのselectable description契約と照合し、無ラベルflowchart辺を`---->`とする誤表記、および空メンバーのないclassへ余分な`:`を表示する表記を発見した。説明文からSVG accessible nameへ同一文が渡ること、3図すべてでノード/参加者/辺・メンバーと方向が保持されること、説明文が正しく選択可能なcaptionに残ることをNodeテストとGUI gateへ追加し、辺表記と空class名を修正した。関連テスト45/45、Node 22 suite 1,705/1,705（6,673 ms／20,000 ms）、Electron同梱Node 24 suite 1,705/1,705（364 files・10 batches、11,969 ms／40,000 ms）、source GUI 98,790 ms、Windows x64配布smoke 105,958 ms（386 checks）で成功。`tests-node/evidence/`とGUID所有一時data・packageは回収済み。全旧WPF assertionとの機械的照合、macOS/Linux実GUI、remote CIは未確認。

### 旧PowerShell parser testのassertion照合

`tests/run_tests.ps1`の`Markdown display parser preserves block structure and treats links and HTML as inert text`（2339行付近）にある各受入assertionを、実行対象のNode testへ対応付けた。以下はこの一つのparser testの照合結果であり、他の旧PowerShell/WPF test suite全体の移行完了を意味しない。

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

## 実装単位

1. **構文モデル**：副作用のないDomain parserを追加し、旧仕様の限定構文、件数・長さ・深さ上限、不正入力のcode block fallbackをNode testsで確認する。
2. **Chromium描画Adapter**：DOM node APIだけを用いてブロック・インラインを生成する。DiagramはSVGと選択可能なtext alternative、数式はMathMLと原式alternativeで表示する。URLは不活性なラベル＋宛先テキストとして描画する。保存entry本文は変更しない。
3. **会話への接続**：依頼・回答・応答候補へ共有Rendererを接続する。引用操作は描画DOM内の選択範囲を保持し、読み上げは同じ本文からMarkdown記号・code fenceを除いたテキストを得る。関連会話検索など本文の読み取り専用表示へは必要な箇所だけ共有Adapterを使う。
4. **受け入れ**：Node parser tests、DOM描画・安全性 tests、既存GUI操作inventoryと引用・読み上げ隣接機能の回帰を実行する。可視source GUI smokeとWindows配布`Ataraxia.exe` smokeに、本文/保存値/描画タグ/text alternative・危険HTML不活性の実操作結果を必須化する。

## 依存・責務・移行経路

- Domain parserはMarkdown文字列から表示モデルへ変換し、DOM、Electron、Filesystemに依存しない。
- Renderer Adapterは表示モデルとDOM/SVG/MathMLの境界を担当し、Markdownを`innerHTML`、`DOMParser`、script可能な外部rendererへ渡さない。
- `project-ui.js`は会話entryをAdapterへ渡し、選択・引用・操作を維持する。Compositionと保存形式は変更しない。
- PowerShell parserとWPF Adapterは新Rendererと並存する間の比較資料とし、既存PowerShell参照テストは移行完了を宣言するまでは保持する。

## 完了・削除条件

旧仕様で列挙された構文と拒否条件がNode testsで確認され、Electronの実DOM操作・選択・accessibility状態がsourceおよび配布smokeで合格した後に本縦切りを受け入れる。WPF版資産の削除はMIG-19の旧基盤撤去受入れまで行わない。2026-12-11追記：図種別ごとの描画へ置換し、空member slotの件数誤算もGUI実行で検出・修正した。11件の旧parser AST fixtureを固定してNodeだけで構造比較する回帰testを追加し、fixture追加後のNode 22/Electron同梱Node 24 suiteは各1,691/1,691成功。Windows source GUI smokeは105,807 msでPASS、配布GUI smokeはchild 100,607 ms・lane 108,987 msでPASS、385 checks、Markdown gate true。途中の実行では受入れ件数不一致、snapshot検査失敗、timeoutを検出し修正・再実行した。旧PowerShell assertion全件の期待値をsnapshot化する差分比較は対象外とし、限定構文・明示境界test・固定AST fixtureを受入れ根拠とする。macOS/Linux実GUI、remote CI反復は未確認。実モデル品質や任意Markdown/Mermaid互換性は完了条件に含めず、限定構文以外は安全なcode block fallbackとする。

2026-12-12追記：旧PowerShellのコードフェンス抽出契約と照合し、Node Domain testに既定の最大入力1,048,576文字、64ブロック、clipboard 262,144文字の各上限ちょうど／超過、CR単独改行、空白入力、未対応tilde fenceを追加した。対象test 4/4成功。通常Node suiteはsandbox内の初回実行でhardlinkがEPERMとなった4件を除き1,730/1,734成功したため、許可済みのGUID所有一時hardlink条件で再実行し1,734/1,734成功（Node 22、6,730 ms／20,000 ms）。Electron同梱Node 24 suiteも365 files・10 batches、1,734/1,734成功（11,299 ms／40,000 ms）。evidence pruneは264 msと249 msで成功し、`tests-node/evidence/`を残さなかった。旧PowerShell assertion全件の機械的照合、macOS/Linux実GUI、remote CIは引き続き未確認。

2026-12-12追補：旧`GuiMarkdownModel.ps1`から`* [X] Also verified`のASTを直接取得し、`legacy-markdown-ast.json`の固定fixtureを11件から12件へ拡張した。Node Domain testでkind・checked状態・text・inline構造を照合し、Renderer testで大文字Xのcheckbox状態と同一`ul`配下の操作不能なtask itemを確認する。関連test 25/25成功。Node 22 suite 1,737/1,737（6,639 ms／20,000 ms）、Electron同梱Node 24 suite 365 files・10 batchesで1,737/1,737（11,385 ms／40,000 ms）。evidence cleanup成功。旧PowerShell全assertionの機械的全数照合、他OS実GUI、remote CIは未確認。

## 2026-12-12 旧PowerShell Markdown assertionとの対応確認

`tests/run_tests.ps1`のMarkdown parserおよびコードブロックコピーの受入assertion（Markdown display parser、Open WebUI code block copying）を、入力条件ごとにNode側の継続テストへ対応付けた。ここでは旧実装出力を別runtimeで全assertion再実行せず、reference parserの固定ASTとNodeの独立した上限・拒否テストを使う。

| 旧assertionの振る舞い | Node/Electron側の継続テスト |
|---|---|
| 見出し、順序付き項目、引用、inline strong/code、URL provenance、HTMLらしい文字列、水平線、空本文 | [`legacy-markdown-ast.json`](../tests-node/fixtures/legacy-markdown-ast.json)、[`markdown-document.test.js`](../tests-node/domain/markdown-document.test.js) |
| tableの列・行・alignment、strike、未完了／完了task、大文字`X`と`*` bullet | 同fixtureの`tables_tasks`／`task_uppercase_marker` case、Domain parser test、[`markdown-renderer.test.js`](../tests-node/electron/markdown-renderer.test.js) |
| Mermaid flowchart、sequence矢印、undeclared参照、class member・relationship、subgraph拒否、各件数・文字数上限 | `flowchart`／`sequence`／`class` fixture、Domainのinvalid・exact maximum tests、RendererのSVG要素test |
| LaTeX・AsciiMath typed AST、fraction/root/script/symbol、matrix環境・cell、破損・未対応構文fallback、深さ・node数・文字数上限 | `math`／matrix fixture、Domainの数式型・malformed・exact maximum tests、RendererのMathML/caption tests |
| 複数fenceの順序・言語名除去、unclosed/plain text、入力・block数・clipboard長上限 | [`markdown-code-copy.test.js`](../tests-node/domain/markdown-code-copy.test.js) と trusted IPC test |
| 回答上のコピー操作到達性・表示文言・実clipboard結果 | Renderer delegated-button operation inventory、IPC trust test、source/package GUI smokeのコードコピー操作gate |

この対応確認では列挙した2つの旧test case内の振る舞いを移行先へ対応付けた。`tests/run_tests.ps1`全体、他featureからのMarkdown利用、旧WPFと任意入力の全出力機械比較を完了扱いにはしない。macOS/Linuxの実GUIとremote CIも別途未確認である。
