import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const smokeRunner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');

test('GUI smoke failure evidence identifies focus destination and splits keyboard, emoji, composer checks', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /activeElementKind, activeElementTag/u,
    'OAuth/OpenAPI focus failures need privacy-safe active-element categories');
  assert.match(main, /firstExpected:[\s\S]*?secondExpected:[\s\S]*?reverseExpected:/u,
    'native keyboard focus evidence must identify each expected transition independently');
  assert.match(main, /emojiPicker: \{ passed:[\s\S]*?openedAccessibly:[\s\S]*?everyOptionWorks:[\s\S]*?noSubmit:/u,
    'emoji picker failures must distinguish access, insertion, and accidental submission');
  assert.match(main, /composerGroup: await mainWindow\.webContents\.executeJavaScript/u,
    'composer grouping failure must include the live DOM group diagnostics');
  assert.match(main, /emojiIconMask\.includes\('emoji-picker\.svg'\)/u,
    'shared SVG mask iconの外観に合わせてemoji iconの読込を判定してください');
  assert.match(main, /targetKind: targetKind\(element\)/u,
    'native Tab移動先を利用者文字列なしの安定カテゴリで診断してください');
  assert.match(main, /composerGrouping: \{ passed:[\s\S]*?verticallySeparated:[\s\S]*?childPresence:/u,
    '会話補助操作群の親子関係と実測レイアウトを失敗証跡へ保存してください');
  assert.match(main, /layoutSamples\.filter\(\(sample\) => !sample\.name\.endsWith\('-settings'\)\s*&& sample\.elements\.conversationPanel\?\.visible === true\)/u,
    '非表示になっている別画面のlayout sampleを会話操作群の合否判定へ混入させないでください');
});

test('GUI smokeの会話可視性4操作を最終結果へ転記し必須checkに含める', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  for (const name of ['requestContextExcluded', 'requestContextRestored', 'reportContextExcluded', 'reportContextRestored']) {
    assert.match(main, new RegExp(`${name}: conversationResult\\.${name}`, 'u'), `${name}を最終結果へ転記してください`);
    const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
    assert.match(report, new RegExp(`result\\.${name} === true`, 'u'), `${name}を必須GUI smoke checkに含めてください`);
  }
});

test('GUI smoke証拠JSONに未操作コントロールの状態別一覧を保存する', () => {
  assert.match(smokeRunner, /operationCoverage:\s*result\s*\?\s*createGuiSmokeSummary\(result\)\.operationCoverage\s*:\s*null/u);
  assert.match(smokeRunner, /crossLocaleOperationCoverage:\s*result\s*\?\s*createGuiSmokeSummary\(result\)\.crossLocaleOperationCoverage\s*:\s*null/u,
    'Main/English双方の操作イベントを安定コントロールIDで照合してください');
  assert.match(smokeRunner, /englishLocaleOperationCoverage:\s*result\?\.englishLocaleSmoke\?\.operationCoverage/u,
    '再読込後の英語Renderer操作台帳も同じsmoke証拠へ記録してください');
});

test('Markdown GUI gateは意味リストと全項目の親子関係を受入れ条件にする', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /semanticListCount:\s*container\.querySelectorAll\('ul, ol'\)\.length/u);
  assert.match(ui, /looseListItemCount:/u);
  assert.match(ui, /orderedListValues:\s*\[\.\.\.container\.querySelectorAll\('ol > li'\)\]\.map\(\(item\) => item\.value\)/u,
    'ordered list markers must be read from rendered Chromium list items');
  assert.match(main, /conversationMarkdownDom\.semanticListCount\s*===\s*2/u);
  assert.ok(main.includes("conversationMarkdownDom.orderedListValues?.join(',') === '3,7'"),
    'GUI smoke must fail if Chromium resets explicit ordered-list numbers');
  assert.match(main, /conversationMarkdownDom\.looseListItemCount\s*===\s*0/u);
});

test('Markdown図のGUI gateはflowchart・sequence・classの意味要素を実DOMで確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /diagramAlternativeCount:\s*container\.querySelectorAll\('figure\.markdown-diagram > figcaption\.markdown-diagram-alternative'\)\.length/u);
  assert.match(ui, /svg\.getAttribute\('aria-label'\) === svg\.parentElement\?\.querySelector\('figcaption\.markdown-diagram-alternative'\)\?\.textContent/u);
  assert.match(main, /conversationMarkdownDom\.diagramAlternativeCount === 3/u);
  assert.match(main, /conversationMarkdownDom\.diagramAlternativesMatchSource === true/u);
  for (const text of ['A --next--> B; B --> C', 'U ->> A: Request; A -->> U: Answer', 'Agent --> Model: calls']) {
    assert.ok(main.includes(text), `accessible diagram alternative is missing ${text}`);
  }
  for (const feature of ['flowchartDiamondCount', 'flowchartRoundNodeCount', 'flowchartEdgeCount', 'flowchartArrowheadCount',
    'sequenceLifelineCount', 'sequenceMessageCount', 'sequenceDashedMessageCount', 'classMemberCount', 'classRelationCount']) {
    assert.match(ui, new RegExp(`${feature}: container\\.querySelectorAll\\(`, 'u'), `${feature}を実DOMから数えてください`);
    assert.match(main, new RegExp(`conversationMarkdownDom\\.${feature} === [12]`, 'u'), `${feature}をGUI smoke必須条件にしてください`);
  }
});

test('Markdown GUI gateは3種のLaTeX行列をChromium実DOMのMathMLセルと区切り文字で確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(main, /\\\\begin\{matrix\}a & b/u, 'matrix fixtureを実GUI probeへ含めてください');
  assert.match(main, /\\\\begin\{pmatrix\}a & b/u, 'pmatrix fixtureを実GUI probeへ含めてください');
  assert.match(ui, /querySelectorAll\('math mtable mtr mtd'\)\.length/u,
    'MathML table cellを実DOMから数えてください');
  assert.match(ui, /mathAlternativeCount:\s*container\.querySelectorAll\('figure\.markdown-math > figcaption\.markdown-math-source'\)\.length/u,
    '数式ごとの選択可能な原式captionを実DOMから数えてください');
  assert.match(ui, /math\.getAttribute\('aria-label'\) === math\.parentElement\?\.querySelector\('figcaption\.markdown-math-source'\)\?\.textContent/u,
    'MathML accessible nameと選択可能な原式captionの一致を実DOMで確認してください');
  assert.match(main, /matrixTableCount === 3 && conversationMarkdownDom\.matrixRowCount === 6/u);
  assert.match(main, /matrixCellCount === 12/u);
  assert.match(main, /conversationMarkdownDom\.mathAlternativeCount === 4/u);
  assert.match(main, /conversationMarkdownDom\.mathAlternativesMatchSource === true/u);
  assert.ok(main.includes("conversationMarkdownDom.matrixTexts?.join('|') === '[abcd]|abcd|(abcd)'"),
    'matrix/bmatrix/pmatrixの描画差と区切り文字を必須化してください');
});

test('GUI smoke failure evidence records exact Electron launch context and process boundary', () => {
  assert.match(smokeRunner, /electronLaunchContext:/u);
  assert.match(smokeRunner, /electronExecutable/u);
  assert.match(smokeRunner, /electronArguments/u);
  assert.match(smokeRunner, /electronChildPid/u);
  assert.match(smokeRunner, /runnerParentPid/u);
  assert.match(smokeRunner, /runnerWorkingDirectory/u);
});

test('英語localeの操作失敗でsource GUI smoke全体を成功扱いしない', () => {
  assert.match(smokeRunner, /if\s*\(localeSmokeResult\.passed\s*!==\s*true\)\s*\{\s*throw new Error/u,
    '子rendererが終了code 0でもlocale受け入れ条件がfalseならsource GUI smokeを失敗にしてください');
});

test('session hover preview gateがfalseならsource GUI smokeをPASS扱いしない', () => {
  assert.match(smokeRunner, /if\s*\(summary\.sessionHoverPreview\s*!==\s*true\)\s*\{\s*throw new Error\(`GUI smoke session hover preview gate failed/u,
    '個別ゲートの失敗を巨大なchecks一覧へ埋没させず、PASS出力前に拒否してください');
});

test('conversation quote gateがfalseならsource GUI smokeをPASS扱いしない', () => {
  assert.match(smokeRunner, /if\s*\(summary\.conversationQuoteInsertion\s*!==\s*true\)\s*\{\s*throw new Error\(`GUI smoke conversation quote gate failed/u,
    '引用挿入の実GUI結果をsource smokeの合格条件に含めてください');
});

test('source GUI smokeはsummaryのfalse必須checkが一つでもあればPASSしない', () => {
  assert.ok(/if\s*\(summary\.checks\.failed\.length\s*>\s*0\)\s*\{\s*throw new Error\(`GUI smoke failed required checks:/u.test(smokeRunner),
    '機能ごとのboolean結果を集めた共通summary gateをPASS前に確認してください');
});

test('GUI smokeはsource/Englishの現行未確認操作が残る場合に失敗する', async () => {
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /sourceCoverage\?\.unverifiedCurrentControlCount\s*!==\s*0/u,
    'source GUIの未確認current controlをpassに含めないでください');
  assert.match(runner, /englishLocaleSmoke\?\.operationCoverage\?\.unoperatedVisibleEnabledControlCount\s*!==\s*0/u,
    'English GUIで表示・有効な操作要素が未操作ならpassに含めないでください');
  assert.match(runner, /result\.operationCoverage\?\.controls/u,
    'source診断は集計後ではなく生control ledgerからgap IDを特定してください');
  assert.match(runner, /englishLocaleSmoke\?\.operationCoverage\?\.unoperatedVisibleEnabledControlCount/u,
    'Englishで利用可能な全表示controlが操作済みか確認してください');
  assert.match(runner, /crossLocaleCoverage\?\.unverifiedInteractiveStableControlCount/u,
    '言語間で対応付いた未操作かつ状態未確認のinteractive controlを受け入れないでください');
  assert.match(runner, /crossLocaleCoverage\?\.unverifiedUnkeyedControlCount/u,
    '状態確認も操作もない安定IDのないcontrolを受け入れないでください');
  assert.match(runner, /crossLocaleCoverage\?\.ambiguousStableKeyCount\s*!==\s*0/u,
    '複数controlへ衝突したstable keyを受け入れないでください');
});

test('GUI smokeは動的なProjectアコーディオンを実クリックして展開状態を往復確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("const accordion = [...document.querySelectorAll('#project-list [data-project-accordion]')]");
  const end = main.indexOf('const guiOperationCoverage = await mainWindow.webContents.executeJavaScript', start);
  const operation = main.slice(start, end);
  assert.match(operation, /accordion\.click\(\);[\s\S]{0,160}accordion\.getAttribute\('aria-expanded'\) === original/u,
    '最後に残った動的accordionを実際に開閉して、操作ledgerを記録してください');
});

test('cross-locale operation ledgerは動的emojiと固定media checkboxをstable IDで対応付ける', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const keyDeclarations = [...main.matchAll(/const stableKeyFor\s*=\s*\(element\)([\s\S]{0,800}?);/gu)];
  assert.equal(keyDeclarations.length, 2);
  for (const [, implementation] of keyDeclarations) {
    assert.match(implementation, /element\.matches\('button\[data-emoji\]'\)[\s\S]{0,180}emoji:/u);
    assert.match(implementation, /element\.matches\('#model-profile-media-types input\[type="checkbox"\]'\)[\s\S]{0,180}model-profile-media:/u);
  }
});

test('Electron GUI smoke uses a measured 180-second deadline and terminates its child', () => {
  assert.match(smokeRunner, /const guiSmokeOverallTimeoutMs = 180_000/u,
    '全13の設定詳細を実測する追加時間を確保しつつ内部期限を180秒に制限してください');
  assert.match(smokeRunner, /child\.kill\(\);\s*reject\(new Error\(`Electron GUI smoke exceeded \$\{guiSmokeOverallTimeoutMs \/ 1000\} seconds/u,
    '上限を超えたらElectron childを停止し診断付きで失敗させてください');
  assert.match(smokeRunner, /ATARAXIA_GUI_SMOKE_TRACE:\s*'1'/u,
    '失敗時に最後のGUI段階を把握できるよう必ず段階ログを有効にしてください');
});

test('English locale Renderer has a bounded deadline that allows the full packaged interaction flow', () => {
  assert.match(smokeRunner, /English locale smoke exceeded 75 seconds/u,
    '英語UIの可視コントロール検査全体に余裕を持たせつつ75秒で停止してください');
  assert.match(smokeRunner, /\}, 75000\);\s*localeChild\.once\('error'/u,
    'English locale childに有限時間の終了待ちを設定してください');
  assert.match(smokeRunner, /localeSmokeResult\.elapsedMs\s*=\s*Math\.max\(0, Math\.round\(performance\.now\(\) - localeStartedAt\)\)/u,
    'English locale childの実経過時間をGUI smoke結果へ記録してください');
});

test('English locale progress checkpoints identify the last interaction group without displaying task data', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /mainWindow\.webContents\.on\('console-message', localeStageConsoleListener\)/u);
  assert.match(main, /message\.startsWith\('GUI locale stage: '\)\)\s*process\.stdout\.write\(`\$\{message\}\\n`\)/u,
    'Renderer段階名だけをMain stdoutへ転送し、その他のconsole本文は記録しないでください');
  assert.match(main, /const reportLocaleSmokeStage = \(stage\) => console\.log\('GUI locale stage: ' \+ stage\)/u);
  for (const stage of ['renderer ready', 'session search completed', 'session classification and tags completed',
    'MCP resource and prompt interactions completed', 'profile imports and duplicate cleanup completed',
    'navigation and dialog checks completed', 'workspace reference interaction completed', 'workspace and emoji interactions completed']) {
    assert.ok(main.includes(`reportLocaleSmokeStage('${stage}')`), `locale smoke checkpoint missing: ${stage}`);
  }
});

test('操作到達率はfocusだけを数えずclick・input・changeを要求する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /const operationEvents = new Set\(\['click', 'input', 'change'\]\)/u);
  assert.match(main, /control\.events\.some\(\(event\) => operationEvents\.has\(event\)\)/u);
  assert.match(main, /'summary:'\s*\+\s*\(element\.closest\('details'\)\?\.id\s*\|\|\s*'unidentified'\)/u,
    'anonymous summaryは親details IDを使い、UI表示名を識別子へ複製しないでください');
  assert.doesNotMatch(main, /getAttribute\('aria-label'\)\s*\|\|\s*\(element\.tagName/u,
    '操作台帳へSession名などの表示名を入れないでください');
});

test('read-only表示検証は操作eventと分け、passした安定assertionだけを台帳へ記録する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.equal((main.match(/window\.__ataraxiaGuiSmokeMarkInspected\s*=\s*\(selector, assertionId, passed\)/gu) ?? []).length, 2);
  assert.match(main, /passed\s*!==\s*true[\s\S]{0,180}throw new Error\('GUI smoke inspection/u);
  for (const id of ['mcp-resource-preview-readonly-content', 'mcp-prompt-preview-readonly-content']) {
    assert.ok(main.includes(`window.__ataraxiaGuiSmokeMarkInspected(resourcePreview, '${id}', mcpResource`)
      || main.includes(`window.__ataraxiaGuiSmokeMarkInspected(promptPreview, '${id}', mcpPrompt`)
      || main.includes(`window.__ataraxiaGuiSmokeMarkInspected(localeResourcePreview, '${id}', localeResource`)
      || main.includes(`window.__ataraxiaGuiSmokeMarkInspected(localePromptPreview, '${id}', localePrompt`),
    `実GUI上の確認済みread-only controlへ${id}を付けてください`);
  }
  assert.match(main, /__ataraxiaGuiSmokeMarkInspected\(promptInspectionOutput, 'prompt-inspection-output-readonly-content',\s*promptInspectionHasRequestText\s*&&\s*promptInspectionHasCompletionEvent\)/u,
    'Prompt Inspection本文を実表示・読取専用・Completion内容まで確認した後にinspection済みとして記録してください');
});

test('未操作要素は非表示・切離しの理由をMainとEnglish Rendererの両方で報告する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const localeStart = main.indexOf('async function runGuiLocaleSmoke()');
  assert.ok(localeStart >= 0);
  const mainTracker = main.slice(0, localeStart);
  const localeTracker = main.slice(localeStart);
  for (const [label, source] of [['Main', mainTracker], ['English Renderer', localeTracker]]) {
    assert.match(source, /const stableKeyFor\s*=\s*\(element\)\s*=>\s*element\.id\s*\?\s*'id:'\s*\+\s*element\.id/u,
      `${label}で言語間に共通する安定IDを付与してください`);
    assert.match(source, /const stableKeyFor\s*=\s*\(element\)\s*=>[\s\S]{0,700}:\s*null;/u,
      `${label}で言語間の対応を保証できない要素に構造推測キーを付けないでください`);
    assert.match(source, /stableKey:\s*stableKeys\.get\(element\)\s*\?\?\s*stableKeyFor\(element\)/u,
      `${label}で未操作の無ID要素を接続中に決めたキーで他Rendererと対応付けてください`);
    assert.doesNotMatch(source, /stablePathKey|nthOfType/u,
      `${label}でRenderer間のDOM構造差を同一コントロールと誤認しないでください`);
    assert.match(source, /const stableKeys\s*=\s*new WeakMap\(\)/u,
      `${label}でDOM要素が接続中の安定キーを保存してください`);
    assert.match(source, /for\s*\(const element of document\.querySelectorAll\(selector\)\)\s*rememberElement\(element\)/u,
      `${label}の初期操作要素を再描画より前に識別してください`);
    assert.match(source, /rememberElement\(target\)/u,
      `${label}で動的操作標的を切離し前に識別してください`);
    assert.match(source, /readOnly:\s*Boolean\(element\.readOnly\)/u,
      `${label}で読み取り専用表示を操作コントロールから区別してください`);
    assert.match(source, /operationState:\s*!element\.isConnected\s*\?\s*'detached'/u,
      `${label}で再描画により切り離された要素を識別してください`);
    for (const state of ['disabled', 'hidden-attribute', 'closed-dialog', 'collapsed-disclosure', 'css-hidden', 'visible']) {
      assert.ok(source.includes(`'${state}'`), `${label}で${state}状態を区別してください`);
    }
    assert.match(source, /operationContext:\s*element\.closest\('dialog\[id\], form\[id\], details\[id\], \[data-view\]\[id\]'\)\?\.id\s*\?\?\s*null/u,
      `${label}で未操作要素を含むdialogやformなどの所有領域を識別してください`);
    assert.match(source, /operationPath:\s*\(\(\)\s*=>\s*\{\s*const path\s*=\s*\[\];\s*for\s*\(let node\s*=\s*element;/u,
      `${label}で切離し要素の祖先構造を操作せず本文なしで記録してください`);
    assert.match(source, /classes:\s*\[\.\.\.node\.classList\]/u,
      `${label}で静的CSS classを使って動的要素の部品種別を識別してください`);
    assert.match(source, /dataAttributes:\s*node\.getAttributeNames\(\)\.filter\(\(name\)\s*=>\s*name\.startsWith\('data-'\)\)/u,
      `${label}で値を含めずdata属性名だけを記録し、切離し要素の意味を識別してください`);
  }
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.match(report, /operationState:\s*control\.operationState\s*\?\?\s*'unknown'/u,
    '未操作要素の要約へ状態理由を保存してください');
  assert.match(report, /operationContext:\s*control\.operationContext\s*\?\?\s*null/u,
    '未操作要素の要約へ所有領域IDを保存してください');
  assert.match(report, /operationPath:\s*control\.operationPath\s*\?\?\s*\[\]/u,
    '未操作要素の要約へ所有領域の階層を保存してください');
  assert.match(report, /readOnly:\s*control\.readOnly\s*===\s*true/u,
    '未操作フォームのread-only状態を要約へ保存してください');
});

test('キーボード説明はHelpメニューからモーダルを開閉する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /englishMenu \? 'Help' : 'ヘルプ'[\s\S]{0,450}id: 'keyboard-shortcuts'[\s\S]{0,220}webContents\.send\('ataraxia:menu:keyboard-shortcuts'\)/u);
  assert.match(main, /const dialog = document\.querySelector\('#keyboard-shortcuts-dialog'\);[\s\S]{0,240}dialog\.close\(\)/u);
});

test('GUI smokeのフォーム入力はvalue代入で止めず、実入力イベントを経由する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\s*=\s*\(selector,\s*value\)/u);
  assert.match(main, /control\.dispatchEvent\(new Event\(control instanceof HTMLSelectElement \? 'change' : 'input'/u);
  assert.match(main, /window\.__ataraxiaGuiSmokeSetChecked\s*=\s*\(selector,\s*checked\)/u);
  for (const selector of ['#model-parameter-max_tokens', '#model-parameter-temperature', '#model-parameter-stop', '#model-parameter-preset-name', '#model-profile-token-path',
    '#mcp-settings-json', '#mcp-bearer-token', '#mcp-tool-arguments', '#mcp-oauth-client-id', '#mcp-oauth-scopes',
    '#mcp-prompt-arguments', '#session-tags-input', '#personal-memory-search-path', '#personal-memory-search-type',
    '#personal-memory-search-query', '#response-refinement-instruction', '#message-translation-language',
    '#web-search-endpoint', '#web-search-maximum-results', '#prompt-component-import-json', '#msty-import-json',
    '#personal-memory-catalog-json', '#agent-profile-catalog-json', '#command-policy-json',
    '#temporary-chat-request', '#prompt-version-name', '#response-refinement-text', '#agent-profile-import-json']) {
    assert.ok(main.includes(`window.__ataraxiaGuiSmokeSetValue('${selector}',`), `${selector} must receive a bubbling UI input event`);
  }
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(quickImport,/u);
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(quickCatalog,/u);
  assert.ok(main.includes("window.__ataraxiaGuiSmokeSetChecked('#model-thinking-enabled',"));
  assert.ok(main.includes("window.__ataraxiaGuiSmokeSetChecked('#web-search-enabled',"));
  const localeSmoke = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeSmoke, /window\.__ataraxiaGuiSmokeSetValue\s*=\s*\(selector,\s*value\)/u,
    '別Renderer processで実行するEnglish smokeにも値変更helperを定義してください');
  assert.match(localeSmoke, /window\.__ataraxiaGuiSmokeSetValue\(localeProfileName,/u);
  assert.match(localeSmoke, /window\.__ataraxiaGuiSmokeSetValue\(localePromptArguments,/u);
});

test('GUI smokeはprofile編集選択と画像能力を実際に変更・保存して読み戻す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("const manager = document.querySelector('#model-profile-manager')");
  const end = main.indexOf('const profileDeleteEnabled', start);
  const flow = main.slice(start, end);
  assert.match(flow, /__ataraxiaGuiSmokeSetValue\(managerSelect,\s*alternateProfile\.id\)/u,
    '別profileを選択し、編集内容が切り替わる実change経路を通してください');
  assert.match(flow, /__ataraxiaGuiSmokeSetValue\(managerSelect,\s*profileId\)/u,
    '作成profileを再選択し、保存対象が戻ることを確認してください');
  assert.match(flow, /__ataraxiaGuiSmokeSetChecked\('#model-profile-media-types input\[value="image"\]',\s*true\)/u,
    '画像能力checkboxを操作してください');
  assert.match(flow, /profileCreated\s*=\s*[^;]*mediaImage\.checked/u,
    '画像能力の選択をフォーム検証へ含めてください');
  assert.match(flow, /modelProfileMediaTypesRoundTrip\s*=\s*createdProfile\?\.input_media_types\?\.includes\('audio'\)[\s\S]{0,90}createdProfile\?\.input_media_types\?\.includes\('image'\)/u,
    '画像能力がprofile保存後の設定へ反映されたことを確認してください');
});

test('MCP resource/prompt smokeはclose buttonで取消し、draftとfocusを保ってから通常経路を続ける', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("const resourceOpenButton = document.querySelector('#mcp-resources-open')");
  const end = main.indexOf("const currentProjectRow =", start);
  const flow = main.slice(start, end);
  assert.match(flow, /mcpSettingsPanel\.hidden\)\s*mcpSettingsToggle\.click\(\)[\s\S]{0,650}mcpSettingsSummary\?\.click\(\)[\s\S]{0,420}mcpSettingsDetailsOpened/u,
    'MCP操作前に設定画面へ移動し、MCP disclosureを実際のsummary操作で開いてください');
  assert.match(flow, /resourceOpenButton\.focus\(\);\s*const resourceOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*resourceOpenButton;[\s\S]{0,1800}?resourceOpenButton\.click\(\)/u,
    'resource dialogは起動buttonにfocusしてから開いてください');
  assert.match(flow, /resourceOpenButton\.focus\(\);\s*const resourceOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*resourceOpenButton/u,
    'resource dialogを開く前に起動buttonが表示されfocus可能であることを確認してください');
  assert.match(flow, /resourceFocusDeadline[\s\S]{0,140}document\.activeElement\s*!==\s*resourceOpenButton/u,
    'resource取消後にnative focus復帰まで待ってください');
  assert.match(flow, /promptOpenButton\.focus\(\);\s*const promptOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*promptOpenButton;[\s\S]{0,1800}?promptOpenButton\.click\(\)/u,
    'prompt dialogは起動buttonにfocusしてから開いてください');
  assert.match(flow, /promptOpenButton\.focus\(\);\s*const promptOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*promptOpenButton/u,
    'prompt dialogを開く前に起動buttonが表示されfocus可能であることを確認してください');
  assert.match(flow, /promptFocusDeadline[\s\S]{0,140}document\.activeElement\s*!==\s*promptOpenButton/u,
    'prompt取消後にnative focus復帰まで待ってください');
  assert.match(flow, /resourceCancelButton\.click\(\)[\s\S]{0,1500}resourceCancelClosedAndFocusReturned/u,
    'resource dialogのClose button取消とfocus復帰を確認してください');
  const resourceCancelAt = flow.indexOf('resourceCancelButton.click()');
  const resourceReopenAt = flow.indexOf('resourceOpenButton.click()', resourceCancelAt + 1);
  assert.ok(resourceReopenAt > resourceCancelAt && resourceReopenAt < flow.indexOf('resourceDiscoverButton.click()', resourceCancelAt),
    '取消後にresource dialogを再び開き、本来の取得操作を実行してください');
  assert.match(flow, /promptCloseButton\.click\(\)[\s\S]{0,1500}promptCancelClosedAndFocusReturned/u,
    'prompt dialogのClose button取消とfocus復帰を確認してください');
  const promptCancelAt = flow.indexOf('promptCloseButton.click()');
  const promptReopenAt = flow.indexOf('promptOpenButton.click()', promptCancelAt + 1);
  assert.ok(promptReopenAt > promptCancelAt && promptReopenAt < flow.indexOf("document.querySelector('#mcp-prompt-discover').click()", promptCancelAt),
    '取消後にprompt dialogを再び開き、本来の取得操作を実行してください');
  assert.match(main, /mcpResourceCancelClosedAndFocusReturned:\s*resourceCancelClosedAndFocusReturned/u);
  assert.match(main, /mcpPromptCancelClosedAndFocusReturned:\s*promptCancelClosedAndFocusReturned/u);
  assert.match(flow, /if\s*\(!mcpSettingsPanel\.hidden\)\s*document\.querySelector\('#settings-close'\)\.click\(\)[\s\S]{0,120}mcpSettingsReturnedToConversation/u,
    'MCP操作後は設定画面の閉じるボタンで会話へ戻ってください');
});

test('実配置証跡に画面配置とdialog配置のaudit結果を両方保存する', () => {
  assert.match(smokeRunner, /layoutEvaluation:\s*result\.layoutEvaluation/u);
  assert.match(smokeRunner, /searchInputLayoutEvaluation:\s*result\.searchInputLayoutEvaluation/u);
  assert.match(smokeRunner, /dialogLayoutEvaluation:\s*result\.dialogLayoutEvaluation/u);
});

test('設定検索のscroll復元と入力別キーボード遷移を証拠JSONへ保存する', () => {
  assert.match(smokeRunner, /settingsSearchWorks:\s*result\.settingsSearchWorks[\s\S]{0,420}settingsSearchScrollRestored:\s*result\.settingsSearchScrollRestored[\s\S]{0,160}settingsSearchInitialScrollTop:\s*result\.settingsSearchInitialScrollTop[\s\S]{0,160}settingsSearchFinalScrollTop:\s*result\.settingsSearchFinalScrollTop/u);
  assert.match(smokeRunner, /settingsSearchMcpTokenOpened:\s*result\.settingsSearchMcpTokenOpened/u);
  assert.match(smokeRunner, /settingsSearchGenericTokenDisambiguated:\s*result\.settingsSearchGenericTokenDisambiguated/u);
  assert.match(smokeRunner, /settingsSearchConnectionProfileOpened:\s*result\.settingsSearchConnectionProfileOpened/u);
  assert.match(smokeRunner, /settingsSearchLabelRoutesPassed:\s*result\.settingsSearchLabelRoutesPassed/u);
  assert.match(smokeRunner, /settingsSearchLabelRoutes:\s*result\.settingsSearchLabelRoutes/u);
  assert.match(smokeRunner, /sessionSearchKeyboard:\s*result\.sessionSearchKeyboard[\s\S]{0,160}newSessionCancelStayedInSettings:\s*result\.newSessionCancelStayedInSettings/u);
});

test('Windows GUI smokeはsandbox ACL付与の同期process adapterを明示importする', async () => {
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /import\s*\{[^}]*\bspawnSync\b[^}]*\}\s*from\s*'node:child_process'/u);
  assert.match(runner, /run:\s*\(command,\s*args\)\s*=>\s*spawnSync\(command,\s*args/u);
});

test('応答改稿のsnapshot判定は本文を特定した同一requestの保存候補から算出する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const response = main.slice(main.lastIndexOf('responseRefinementSnapshotReferencePersisted:'));
  const summary = response.slice(0, response.indexOf('responseRefinementCancelFocused:'));
  assert.match(summary, /persistedSmokeOperationCandidates\s*\.some\(/u);
  assert.match(summary, /snapshot-completed-\\d\{8\}-\[a-f0-9\]\{32\}/u);
  assert.doesNotMatch(summary, /conversationAfterRename\.entries\.find\(/u);
});

test('GUI smoke失敗は会話smokeの早期終了状態とMCP一覧の判定を診断へ残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/composerUnavailable:\s*\{[\s\S]{0,700}inputPresent:[\s\S]{0,700}submitDisabled:/u.test(main));
  assert.ok(/mcpToolsListDisplayed:\s*mcpSettingsResult\.discovered\s*&&\s*mcpSettingsResult\.toolRendered/u.test(main));
  const failureDiagnosticsStart = main.indexOf('const diagnostics = { failedChecks,');
  const failureDiagnosticsEnd = main.indexOf("logger.write('gui-smoke-check-failed'", failureDiagnosticsStart);
  assert.ok(failureDiagnosticsStart >= 0 && failureDiagnosticsEnd > failureDiagnosticsStart
    && /mcpToolsListDisplayed:\s*mcpSettingsResult\.discovered\s*&&\s*mcpSettingsResult\.toolRendered/u.test(main.slice(failureDiagnosticsStart, failureDiagnosticsEnd)),
  '失敗ログにはMCP一覧表示の安全な真偽値を残してください');
  assert.ok(/const diagnostics = \{ failedChecks,/u.test(main),
    '失敗項目はチェック名ごとの真偽値として構造化ログへ渡してください');
  assert.ok(/sessionParameterPresetSaved:\s*conversationResult\.sessionPresetSaved/u.test(main));
  assert.ok(/sessionSwitchDuringWorkflow:\s*conversationResult\.sessionSwitchDuringWorkflow\s*===\s*true/u.test(main));
});

test('Session分類操作は一覧の再描画と選択完了を待ってから入力する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const tagSaveTrace = main.indexOf("traceSessionSmoke('Sessionタグを保存')");
  const sessionSelectionActionStart = main.indexOf('sessionButton = row.querySelector(', tagSaveTrace);
  const sessionSelectionActionEnd = main.indexOf('const selectedSessionTitle', sessionSelectionActionStart);
  const sessionSelectionAction = main.slice(sessionSelectionActionStart, sessionSelectionActionEnd);
  assert.ok(sessionSelectionAction.indexOf('sessionButton.focus()') >= 0
    && sessionSelectionAction.indexOf('sessionButton.click()') > sessionSelectionAction.indexOf('sessionButton.focus()'),
  'タグdialog終了後の選択操作でも実利用者のfocus状態を経由してください');
  const sessionFlow = main.slice(main.indexOf("const sessionResult = await mainWindow.webContents.executeJavaScript"),
    main.indexOf("const conversationResult = await mainWindow.webContents.executeJavaScript"));
  const selectionWait = sessionFlow.slice(sessionFlow.indexOf('const sessionSelectionDeadline'),
    sessionFlow.indexOf('const initialClassification'));
  assert.match(selectionWait, /#selected-session/u,
    'aria-pressedが先に切り替わるため、完了表示まで選択待ちしてください');
  assert.match(selectionWait, /data-session-status[\s\S]{0,180}data-session-priority/u,
    '選択Sessionの新しい分類コントロールを取得してから保存してください');
  assert.match(selectionWait, /document\.activeElement\s*===\s*row\.querySelector\('\[data-session-select/u,
    'Session一覧を再描画した後、選択buttonへkeyboard focusが戻るまで待ってください');
  assert.ok(/sessionSelectionFocusReturned\s*=\s*document\.activeElement\s*===\s*row\.querySelector/u.test(main)
    && main.includes('sessionSelectionFocusReturned,')
    && main.includes('sessionSelectionFocusReturned: sessionResult.sessionSelectionFocusReturned'),
    'GUI smoke結果に選択後focus復帰を保存してください');
  const checksStart = main.indexOf('const checks = {');
  const checksEnd = main.indexOf('const failedChecks = Object.fromEntries', checksStart);
  assert.ok(checksStart >= 0 && checksEnd > checksStart
    && /sessionSelectionFocusReturned:\s*sessionResult\.sessionSelectionFocusReturned\s*===\s*true/u.test(main.slice(checksStart, checksEnd)),
  '選択後focus復帰を記録するだけでなく、GUI smokeの受入れ条件へ接続してください');
  const classificationFlow = sessionFlow.slice(sessionFlow.indexOf('const sessionActionDetails = openSessionActions'),
    sessionFlow.indexOf('const statusSelect = row.querySelector'));
  assert.match(classificationFlow, /sessionActionDetails\?\.matches\(':popover-open'\)[\s\S]*?getClientRects\(\)\.length === 0/u,
    '分類操作は共有Popoverを開き、実表示を確認してから使ってください');
  assert.match(main, /currentSessionDetails\?\.querySelector\('\[data-session-status\]'\)/u,
    '英語smokeもSession行直下ではなく操作Disclosureから状態selectを取得してください');
});

test('Project profile失敗のGUI証拠には実測矩形と操作ごとの到達性を残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /projectProfileLayout:\s*sessionResult\.projectProfileLayout/u);
  assert.match(main, /projectProfilePlacements:\s*sessionResult\.projectProfilePlacements/u);
});

test('実Electron smokeは操作要素ごとのDOM入力イベント到達を証跡へ残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /__ataraxiaGuiSmokeOperationCoverage/u);
  assert.match(main, /\['click',\s*'focusin',\s*'input',\s*'change'\]/u);
  assert.match(main, /operationCoverage:\s*guiOperationCoverage/u,
    'screen全体の数ではなく対象要素単位のイベント実測を結果へ保存してください');
  assert.match(main, /unoperatedControlCount/u,
    '実行経路で一度も操作されなかったDOM標的の数を分母付きで報告してください');
  assert.match(main, /!element\.closest\('dialog:not\(\[open\]\)'\)/u,
    '閉じたnative dialog内のDOM要素を表示中の操作分母へ含めないでください');
  for (const stage of ['KoboldCppモデル選択', 'KoboldCpp合成インストール', 'KoboldCpp合成起動', 'KoboldCpp合成停止']) {
    assert.ok(main.includes(`reportGuiSmokeStage('${stage}')`), `停止位置を${stage}単位で特定してください`);
  }
  assert.match(main, /#koboldcpp-open-logs[\s\S]{0,500}#koboldcpp-logs-status/u,
    'GUI smokeで専用log directoryを開く実操作を行い、完了statusを確認してください');
  assert.match(main, /koboldcppLogDirectoryOpened:\s*modelSettingsResult\.logDirectoryOpened\s*&&\s*guiSmokeLogDirectoryOpened/u,
    '信頼済みIPC実行とRenderer完了表示の両方をGUI受入れへ含めてください');
  assert.ok((main.match(/referenceToolsDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/gu) ?? []).length >= 2,
    '参考ツールDisclosureを表示するsmokeはsummaryを操作してください');
  assert.ok((main.match(/agentProfileToolsDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/gu) ?? []).length >= 2,
    'Agent profile Disclosureを表示するsmokeはsummaryを操作してください');
  assert.ok(main.includes("mediaDisclosure.querySelector(':scope > summary')?.click()"),
    'Media Disclosureを表示するsmokeはsummaryを操作してください');
});

test('GUI smoke受入失敗は失敗項目の短い一覧を出力する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("console.error('GUI smoke failed checks: ' + Object.keys(failedChecks).join(', '));"),
    '受け入れ失敗時に全診断JSONだけでなく失敗項目名を短く記録してください');
  assert.ok(main.includes("logger.write('gui-smoke-check-failed', createGuiSmokeFailureDiagnostics(diagnostics));")
    && main.includes("console.error('Electron GUI smoke failed checks:', Object.keys(failedChecks).join(', '));"),
    '失敗契約を短く出し、詳細は個人情報を除いたJSONL診断へ記録してください');
  assert.ok(main.includes('failedChecks, projectDeleteUiEvidence: checks.projectDeleteUiEvidence')
    && main.includes('mcpToolsListDisplayed: mcpSettingsResult.discovered && mcpSettingsResult.toolRendered'),
    '構造化ログへ安全な失敗契約とMCP表示状態を含めてください');
});

test('実GUI smokeは最近Session選択でfocusを再現しsmooth scroll完了後に設定配置を測る', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const recentStart = main.indexOf('conversationResult.recentSessionNavigation = await mainWindow.webContents.executeJavaScript');
  const recentEnd = main.indexOf("reportGuiSmokeStage('最近一覧・選択')", recentStart);
  const recentFlow = main.slice(recentStart, recentEnd);
  assert.ok(recentFlow.indexOf('selected?.focus(') >= 0
    && recentFlow.indexOf('selected?.click()') > recentFlow.indexOf('selected?.focus('),
  '実クリック前にselected Recent Sessionへfocusしてください');
  const settingsStart = main.indexOf('const settingsSearchResult = await mainWindow.webContents.executeJavaScript');
  const settingsEnd = main.indexOf('const settingsAuditOriginalWindowBounds', settingsStart);
  const settingsFlow = main.slice(settingsStart, settingsEnd);
  assert.match(settingsFlow, /if \(targetIds\.length\) \{\s*await waitForScrollSettled\(\);[\s\S]*?settingsSearchPlacements\.push/u,
    'smooth scroll中の中間位置を最終配置と誤認しないでください');
  const selectionReady = main.indexOf('if (!sessionSelectionReady()) throw');
  const focusMeasurement = main.indexOf('const sessionSelectionFocusReturned =', selectionReady);
  const actionDisclosure = main.indexOf('const sessionActionDetails = openSessionActions', selectionReady);
  assert.ok(selectionReady >= 0 && focusMeasurement > selectionReady && focusMeasurement < actionDisclosure,
    'Session選択直後、分類disclosureを開く前のfocus復帰を測定してください');
});

test('MCP tools一覧の表示判定はServer切替による一覧消去より前に行う', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const mcpSettingsResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const credentialIdentity =', start);
  const mcp = main.slice(start, end);
  const renderCheck = mcp.indexOf("const toolRendered = result.textContent.includes('合成ツール');");
  const serverChange = mcp.indexOf("select.dispatchEvent(new Event('change', { bubbles: true }));");
  assert.ok(renderCheck >= 0, 'MCP tools表示の観測値があること');
  assert.ok(serverChange >= 0, '次Server切替の実際の変更イベントがあること');
  assert.ok(renderCheck < serverChange, '一覧DOMを消すServer変更より先に表示を観測すること');
});

test('Sessionプリセットsmokeは一覧取得だけでなく保存buttonの再有効化も待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const conversationResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const globalPresetBeforeSessionSelection', start);
  const flow = main.slice(start, end);
  assert.ok(flow.includes('const sessionPresetSave = presetPanel?.querySelector(\'button\')'));
  assert.ok(flow.includes('presetTrigger?.focus()'),
    'hover/focusで開くSession submenuはclickではなくfocusして操作可能状態にしてください');
  assert.ok(/while \(Date\.now\(\) < presetLoadDeadline[\s\S]*?sessionPresetSave\?\.disabled/u.test(flow),
    '非同期loadが操作可能になるまでクリック前に待つこと');
  assert.ok(/data-session-submenu-trigger="model-parameter-preset"[\s\S]{0,500}presetTrigger\?\.focus\(\)/u.test(flow)
    && /presetPanelOpenDeadline[\s\S]{0,220}matches\(':popover-open'\)/u.test(flow),
  'hover/focusで開くmodel preset submenuの表示完了を確認すること');
  assert.ok(flow.includes('const sessionPresetButton = [...(selectedSessionRow?.querySelectorAll(\'[data-session-select]\') ?? [])]'),
    'プリセット操作は対象Sessionの選択ボタンから同じSession行へ結び付けること');
  assert.ok(flow.includes('const sessionPresetRow = sessionPresetButton?.closest(\'li\')'));
});

test('会話smokeのrenderer script内でsessionRowを重複宣言しない', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const conversationResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const reporterContinuationState', start);
  const script = main.slice(start, end);
  const declarations = script.match(/const sessionRow\s*=/gu) ?? [];
  assert.equal(declarations.length, 1,
    '同じrenderer scriptでconstを再宣言すると、会話smoke全体がSyntaxErrorで停止します');
});

test('MCP resource／prompt smokeは各読込・挿入後に段階を記録して失敗位置を特定する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("traceSessionSmoke('MCP resourceを表示')");
  const end = main.indexOf('const promptImportDialog =', start);
  const flow = main.slice(start, end);
  const stages = ['MCP resource本文を表示', 'MCP resourceを挿入', 'MCP prompt一覧を表示', 'MCP prompt本文を表示', 'MCP promptを挿入'];
  let previous = -1;
  for (const stage of stages) {
    const current = flow.indexOf(`traceSessionSmoke('${stage}')`);
    assert.ok(current > previous, `各実操作後の段階を順に記録してください: ${stage}`);
    previous = current;
  }
});

test('Session行の再描画後は現行DOMからクイック依頼管理を取得する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("traceSessionSmoke('MCP promptを挿入')");
  const end = main.indexOf('const mstyButton =', start);
  const flow = main.slice(start, end);
  assert.ok(/const currentProjectRow = document\.querySelector\('#project-list > li\[data-project-name=/u.test(flow),
    '状態更新で差し替わったProject行を現行documentから再取得してください');
  assert.ok(flow.includes('const quickManager = document.querySelector(\'#quick-request-manager-${smokeName}\')'),
    '共有dialog layerへ移したQuick Request dialogをdocumentから解決してください');
  assert.ok(flow.includes("const quickStatus = quickManager?.querySelector('[role=\"status\"]')"));
  assert.ok(/if \(!currentProjectRow \|\| !quickManager\?\.open \|\| !quickStatus\)\s*\{/u.test(flow),
    '必要な操作要素がない時にnullのtextContent参照で失敗しないでください');
});

test('Msty取込Quick Requestを保存後に実Pickerから下書き挿入し送信しない', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flowStart = main.indexOf("const mstyQuickRequest = (await window.ataraxia.quickRequests.get(");
  const flowEnd = main.indexOf("traceSessionSmoke('Quick Request pickerを開く')", flowStart);
  const flow = main.slice(flowStart, flowEnd);
  assert.ok(flowStart >= 0 && flowEnd > flowStart, 'Msty Quick Request実操作smokeを取得できること');
  assert.match(flow, /openQuickPicker\(\)[\s\S]*?quickPicker\.options[\s\S]*?quickPicker\.value\s*=\s*mstyQuickRequest\.id/u,
    '保存済みMstyテンプレートを実Quick Request pickerから選択してください');
  assert.match(flow, /quickPicker\.dispatchEvent\(new Event\('change',[\s\S]*?conversationAfterMstyQuickRequest\.entries\.length\s*===\s*conversationBeforeMstyQuickRequest\.entries\.length/u,
    'Composer下書きへの挿入と会話未送信を同一経路で確認してください');
  assert.match(main, /mstyQuickRequestInsertedWithoutSending:\s*sessionResult\.mstyQuickRequestInserted\s*===\s*true/u,
    'Msty Quick Requestの利用可能性をGUI smoke受入れへ接続してください');
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /mstyQuickRequestInsertedWithoutSending:\s*result\.mstyQuickRequestInsertedWithoutSending/u,
    'GUI smoke証跡へMsty Quick Request挿入結果を残してください');
});

test('回答お気に入りsmokeは更新後の同じrequest/candidateを追跡して保存とfocusを判定する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('const findUpdatedFavoriteButton = () => [...document.querySelectorAll(\'#conversation-entries button[data-favorite-request-id]\')]'),
    '再描画後に一覧先頭でなく対象お気に入りbuttonを取り直してください');
  assert.ok(main.includes('candidate.dataset.favoriteRequestId === favoriteRequestId'));
  assert.ok(main.includes('candidate.dataset.favoriteCandidateId === favoriteCandidateId'));
});
