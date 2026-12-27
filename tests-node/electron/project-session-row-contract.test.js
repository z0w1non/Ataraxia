import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { inspectProjectAccordion, inspectSessionArchiveVisibility } from '../../src/electron/gui-smoke-project-accordion.js';
import * as projectSmoke from '../../src/electron/gui-smoke-project-accordion.js';
import { createGuiObservedWait, waitForGuiSmokeState } from '../../src/electron/gui-smoke-state-wait.js';
import { assessProjectLabelLayout } from '../../src/electron/gui-smoke-project-search-spacing.js';

// 同じ実行内の契約は同一のGUIソースを照合する。
const guiMainSource = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const sessionRowSource = await readFile(new URL('../../src/electron/react-session-row.js', import.meta.url), 'utf8');
const projectMenuSource = await readFile(new URL('../../src/electron/react-project-menu.js', import.meta.url), 'utf8');

test('セッションの右クリックを親プロジェクトのメニューが奪わない', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf("item.addEventListener('contextmenu'"));
  assert.match(handler, /^item\.addEventListener\('contextmenu',[\s\S]*?if \(event\.target\.closest\('\.session-row'\)\) return;[\s\S]*?event\.preventDefault\(\)/u);
  assert.match(sessionRowSource, /onContextMenu:[\s\S]*?event\.stopPropagation\(\); controller\.current\?\.openAt/u);
});

test('長いプロジェクト名の配置監査は操作ボタンとの重なりを拒否する', () => {
  const sample = { labelContained: true, actionContained: true, textReadable: true, actionUnobstructed: true, restored: true };
  assert.equal(assessProjectLabelLayout(sample), true);
  assert.equal(assessProjectLabelLayout({ ...sample, actionUnobstructed: false }), false);
  assert.equal(assessProjectLabelLayout({ ...sample, textReadable: false }), false);
});

test('キーボード操作の共通検査を表示・非表示で実行する', async () => {
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectKeyboardCommands\.toString\(\)/gu) ?? []).length >= 2);
  for (const field of ['settingsOpened', 'conversationOpened', 'searchFocused', 'requestFocused', 'boldApplied', 'inlineApplied', 'ctrlEnterSubmitted']) {
    assert.ok(main.includes(`keyboardCommands.${field}`) && runner.includes(`keyboardCommands.${field}`), field);
  }
});
import * as shortcutSmoke from '../../src/electron/gui-smoke-keyboard-shortcuts.js';

test('キーボード操作検査は実行経路を持ち失敗時に拒否する', () => {
  assert.equal(typeof shortcutSmoke.inspectKeyboardCommands, 'function');
  assert.throws(() => runInNewContext('(' + shortcutSmoke.inspectKeyboardCommands + ')()', {
    document: { querySelector: () => null },
  }), /controls missing/u);
});

test('空のプロジェクト名の検査を表示・非表示の両方で共有し結果を必須にする', async () => {
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectProjectCreateValidation\.toString\(\)/gu) ?? []).length >= 2);
  for (const field of ['invalidProjectCreateRejected', 'projectCreateDialogClosed']) {
    assert.ok(main.includes(`projectCreateValidation.${field}`) && runner.includes(`projectCreateValidation.${field}`), field);
  }
});

test('空のプロジェクト名を拒否して取消後に元の操作へ戻る', async () => {
  let projects = ['existing'];
  const open = {}, dialog = { open: false }, input = { value: '', validity: { valueMissing: true } };
  const document = { activeElement: open, querySelector: (selector) => ({
    '#project-create-open': open, '#project-create-dialog': dialog, '#project-name': input,
    '#project-create-button': { click() {} }, '#project-create-cancel': { click() { dialog.open = false; document.activeElement = open; } },
  })[selector] };
  open.click = () => { dialog.open = true; };
  const result = await runInNewContext('(' + projectSmoke.inspectProjectCreateValidation + ')()', {
    document, window: { ataraxia: { projects: { list: async () => projects } } },
  });
  assert.equal(result.invalidProjectCreateRejected, true);
  assert.equal(result.projectCreateDialogClosed, true);
  assert.deepEqual(projects, ['existing']);
});

test('最近のセッションの開閉検査は元の状態を復元する', async () => {
  for (const initiallyOpen of [true, false]) {
    const details = { open: initiallyOpen };
    const summary = { parentElement: details, checkVisibility: () => true, click: () => { details.open = !details.open; } };
    assert.equal(await runInNewContext('(' + projectSmoke.inspectRecentSessionsDisclosure + ')()', {
      document: { querySelector: () => summary, querySelectorAll: () => [{}] },
    }), true);
    assert.equal(details.open, initiallyOpen);
  }
  await assert.rejects(runInNewContext('(' + projectSmoke.inspectRecentSessionsDisclosure + ')()', {
    setTimeout: resolve => resolve(), document: { querySelector: () => null },
  }), /not visible/u);
  const details = { open: false };
  const summary = { parentElement: details, checkVisibility: () => true, click: () => { details.open = !details.open; } };
  await assert.rejects(runInNewContext('(' + projectSmoke.inspectRecentSessionsDisclosure + ')()', {
    setTimeout: resolve => resolve(), document: { querySelector: () => summary, querySelectorAll: () => [] },
  }), /entries/u);
  assert.equal(details.open, false);
});

test('最近一覧の検査は閉じたプロジェクトパネルを開き、失敗時も戻す', async () => {
  let expanded = false;
  const navigation = { hidden: false, getAttribute: () => String(expanded), click: () => { expanded = !expanded; } };
  const details = { open: false };
  const summary = { parentElement: details, checkVisibility: () => expanded, click: () => { details.open = !details.open; } };
  const document = { querySelector: selector => selector === '#workspace-project-toggle' ? navigation : summary,
    querySelectorAll: () => [{}] };
  assert.equal(await runInNewContext('(' + projectSmoke.inspectRecentSessionsDisclosure + ')()', { document }), true);
  assert.equal(expanded, false); assert.equal(details.open, false);
  document.querySelectorAll = () => [];
  await assert.rejects(runInNewContext('(' + projectSmoke.inspectRecentSessionsDisclosure + ')()', {
    document, setTimeout: resolve => resolve(),
  }), /entries/u);
  assert.equal(expanded, false); assert.equal(details.open, false);
});

test('名前変更後の再生成操作を表示・非表示の両方で検査する', async () => {
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.equal(typeof projectSmoke.inspectRecreatedProjectControls, 'function');
  assert.ok((main.match(/inspectRecreatedProjectControls\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(main, /result\.recreatedProjectControls\s*!==\s*true/u);
  assert.match(runner, /result\.recreatedProjectControls\s*!==\s*true/u);
});

test('クイックリクエストの取込取消と保存を表示・非表示で共有する', async () => {
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.equal(typeof projectSmoke.inspectQuickRequestRoundTrip, 'function');
  assert.ok((main.match(/inspectQuickRequestRoundTrip\.toString\(\)/gu) ?? []).length >= 2);
  for (const field of ['importPreviewShown', 'importPreviewCancelled', 'quickRequestPersisted']) {
    const reference = new RegExp(`quickRequests(?:\\?\\.|\\.)${field}`, 'u');
    assert.ok(reference.test(main) && reference.test(runner), field);
  }
});

test('非表示Project操作は知識メモの取消・不正入力拒否・取込保存を照合する', async () => {
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  for (const field of ['cancelPreserved', 'invalidRejected', 'imported', 'edited']) {
    assert.ok(projectSmoke.inspectKnowledgeNoteRoundTrip && main.includes(`knowledgeNotes.${field}`)
      && runner.includes(`knowledgeNotes.${field}`), field);
  }
});

test('アーカイブ往復は表示・非表示で同じ検査を使う', async () => {
  const main = guiMainSource;
  assert.equal(typeof projectSmoke.inspectSessionArchiveRoundTrip, 'function');
  assert.ok((main.match(/inspectSessionArchiveRoundTrip\.toString\(\)/gu) ?? []).length >= 2);
});

test('アーカイブ往復検査は一覧移動、検索復元、分類保持を確認する', async () => {
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  try {
    for (const changeClassification of [false, true]) {
      const session = { id: 'synthetic', title: 'Synthetic', archived: false, tags: ['test'], status: 'open', priority: 'normal', updated_at: 'fixed' };
      const actions = [];
      const button = { dataset: { sessionId: session.id }, closest: () => ({ hidden: false }) };
      const trigger = { dataset: { sessionActionsTrigger: session.id }, click() { actions.push('menu'); } };
      const action = { dataset: { sessionId: session.id }, click() {
        session.archived = !session.archived;
        if (!session.archived && changeClassification) session.status = 'changed';
        actions.push(session.archived ? 'archive' : 'restore');
      } };
      const list = { querySelectorAll(selector) {
        if (selector === '[data-session-select]') return session.archived ? [button] : [];
        if (selector === '[data-session-actions-trigger]') return [trigger];
        if (selector === '[data-session-flag="archived"]') return [action];
        return [];
      } };
      const dialog = { open: false, querySelector(selector) {
        if (selector === '[data-archived-session-list]') return list;
        if (selector === '[data-icon="dialog-close"]') return { click: () => { dialog.open = false; } };
      } };
      const row = { dataset: { projectName: 'Synthetic' }, hidden: false, querySelectorAll(selector) {
        if (selector.includes('project-sessions')) return session.archived ? [] : [button];
        if (selector === '[data-session-select]') return session.archived ? [] : [button];
        return list.querySelectorAll(selector);
      }, querySelector: () => ({ click: () => { dialog.open = true; } }) };
      const status = { textContent: '' };
      const search = { value: 'original', dispatchEvent() { status.textContent = '検索結果'; } };
      globalThis.document = { querySelectorAll: () => [row], getElementById: () => dialog,
        querySelector: (selector) => selector === '#project-session-search' ? search
          : selector === '#project-list' ? { getAttribute: () => 'false' } : status };
      globalThis.window = { ataraxia: { sessions: { list: async () => [{ ...session }] } } };
      const result = await projectSmoke.inspectSessionArchiveRoundTrip('Synthetic', session.id, inspectSessionArchiveVisibility,
        createGuiObservedWait(waitForGuiSmokeState, { root: null }));
      assert.deepEqual(result, { activeListHasNoArchivedSession: true, archiveSectionShowsSession: true,
        archivedSessionSearchable: true, classificationPreserved: !changeClassification, restored: true, archiveDialogClosed: true });
      assert.deepEqual(actions, ['menu', 'archive', 'menu', 'restore']);
      assert.equal(search.value, 'original');
      assert.equal(session.archived, false);
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
import { inspectSessionManagement } from '../../src/electron/gui-smoke-session-management.js';

test('プロジェクト開閉検査は操作と復元の両方を要求する', () => {
  for (const mode of ['normal', 'stuck', 'no-restore', 'hidden']) {
    let expanded = 'false';
    let clicks = 0;
    const group = { querySelector: () => ({ lastElementChild: { lastElementChild: { matches: () => true } } }) };
    const button = { disabled: false, checkVisibility: () => mode !== 'hidden', closest: () => group,
      getAttribute: () => expanded,
      click: () => {
        clicks++;
        if (mode !== 'stuck' && (mode !== 'no-restore' || clicks === 1)) expanded = expanded === 'false' ? 'true' : 'false';
      } };
    const run = () => runInNewContext('(' + inspectProjectAccordion.toString() + ')()', {
      document: { querySelectorAll: () => [button] },
      getComputedStyle: () => ({ backgroundColor: 'rgba(0, 0, 0, 0)', paddingBlockStart: '2px' }),
    });
    if (mode === 'normal') {
      assert.equal(run(), true);
      assert.equal(expanded, 'false');
      assert.equal(clicks, 2);
    } else assert.throws(run, /accordion|Project/i);
  }
});

test('アーカイブ検査は通常一覧と専用一覧を別々に照合する', () => {
  const row = (ids) => ({ querySelectorAll: (selector) => {
    assert.equal(selector, ':scope > .project-sessions > ul [data-session-select]');
    return ids.map((sessionId) => ({ dataset: { sessionId } }));
  } });
  const list = (ids) => ({ querySelectorAll: () => ids.map((sessionId) => ({ dataset: { sessionId } })) });
  assert.deepEqual(inspectSessionArchiveVisibility(row(['other']), list(['target']), 'target'),
    { activeListHasNoArchivedSession: true, archiveSectionShowsSession: true });
  assert.deepEqual(inspectSessionArchiveVisibility(row(['target']), null, 'target'),
    { activeListHasNoArchivedSession: false, archiveSectionShowsSession: false });
});

test('セッション管理の非表示検査は新規作成したIDだけを操作する', () => {
  const probe = inspectSessionManagement.toString();
  assert.match(probe, /const existing = new Set\([\s\S]*?!existing\.has\(session\.id\)/u);
  assert.match(probe, /item\.dataset\.sessionActionsTrigger === sessionId/u);
  assert.match(probe, /item\.dataset\.sessionActions === sessionId/u);
  assert.match(probe, /session-rename-cancel[\s\S]*session-rename-save[\s\S]*session-delete-cancel[\s\S]*session-delete-confirm/u);
});

const [renderer, styles] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
]);
const has = (source, pattern, message) => assert.ok(pattern.test(source), message);

test('セッション一覧は非アーカイブの親子順と深さを行へ反映する', () => {
  assert.match(renderer, /getSessionBranchTree\(sessions\.filter\(\(session\) => !session\.archived\)\)/u);
  assert.match(sessionRowSource, /'data-session-branch-depth': session\.branch_depth/u);
  assert.doesNotMatch(styles, /\.session-row[^{}]*::before\s*\{[^}]*border-(?:inline|block)-/su);
});

test('実GUIは分岐行の親子順と表示上の深さを検証する', async () => {
  const main = guiMainSource;
  const smoke = await readFile(new URL('../../src/electron/gui-smoke-branch-navigation.js', import.meta.url), 'utf8');
  assert.match(smoke, /branchRowHierarchyVerified/u);
  assert.match(main, /&& sessionBranchNavigationResult\.branchRowHierarchyVerified/u);
});

test('プロジェクトボタンのアイコンとラベルを含む全体は操作状態でも外周を描画しない', () => {
  const rule = styles.match(/\/\* プロジェクト操作領域の全状態 \*\/([\s\S]*?)\{([^}]*)\}/u);
  assert.ok(rule, 'プロジェクトボタン全体の状態規則を定義する');
  for (const selector of [
    '.project-row:hover', '.project-row:focus-within', '.project-accordion-trigger:active',
    '.project-actions-trigger:active', '.project-actions-trigger:focus-visible',
    '.project-accordion-trigger > [data-project-label]',
  ]) assert.ok(rule[1].includes(selector), `${selector} の外周も対象にする`);
  for (const declaration of [/border:\s*0;/u, /box-shadow:\s*none;/u, /outline:\s*0;/u]) {
    assert.match(rule[2], declaration);
  }
});

test('プロジェクト行全体はホバー時も枠線を描画しない', () => {
  const row = styles.match(/\.project-row\s*\{([^}]*)\}/u)?.[1] ?? '';
  const hover = styles.match(/\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(hover, /background:\s*var\(--icon-hover/u);
  for (const rule of [row]) {
    assert.match(rule, /border-style:\s*none;/u);
    assert.match(rule, /box-shadow:\s*none;/u);
    assert.match(rule, /outline:\s*(?:0|none);/u);
  }
});

test('実画面でプロジェクト行のホバー中の外周を検査する', async () => {
  const main = guiMainSource;
  assert.match(main, /projectButtonHoverBorderless/u);
  assert.match(main, /!projectButtonHoverBorderless/u);
});

test('プロジェクト行の外側の項目にも枠線や影を描画しない', () => {
  const rule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u)?.[2] ?? '';
  for (const declaration of ['border: 0', 'box-shadow: none', 'outline: 0']) {
    assert.ok(rule.includes(declaration), `プロジェクト項目全体に ${declaration} を適用する`);
  }
  assert.match(styles, /#project-panel #project-list > li\[data-project-row\],[\s\S]*?\{\s*background: transparent;/u);
});

test('プロジェクトボタンの外周は行と子要素を含めて描画しない', () => {
  const rule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u)?.[2] ?? '';
  for (const declaration of ['border: 0', 'border-image: none', 'box-shadow: none', 'outline: 0']) {
    assert.ok(rule.includes(declaration), `行全体の外周に ${declaration} を適用する`);
  }
});

test('プロジェクトボタンの実画面検証は外周のアウトラインと操作領域も確認する', async () => {
  const main = await readFile(new URL('../../src/electron/gui-smoke-zoom-layout.js', import.meta.url), 'utf8');
  assert.match(main, /const hasNoProjectButtonChrome = \(element\) =>/u);
  assert.match(main, /style\.outlineStyle === 'none' \|\| Number\.parseFloat\(style\.outlineWidth\) === 0/u);
  assert.match(main, /hasNoProjectButtonChrome\(button\)/u);
  assert.match(main, /hasNoProjectButtonChrome\(button\.closest\('li\[data-project-row\]'\)\)/u);
  assert.match(main, /hasNoProjectButtonChrome\(button\.parentElement\)/u);
  assert.match(main, /hasNoProjectButtonChrome\(actions\)/u);
});

test('プロジェクト行の操作ボタンもフォーカス時に外周の枠線を表示しない', () => {
  const rule = styles.match(/#project-panel \.project-row \.project-actions-trigger:focus-visible\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(rule, /outline:\s*(?:0|none);/u);
  assert.match(rule, /background:\s*var\(--icon-hover/u, 'キーボードフォーカスは背景色で示す');
});

test('プロジェクト行とそのボタンは全体に枠線や影を描画しない', () => {
  const rule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u);
  assert.ok(rule, '行と操作ボタンを共通の枠線なし規則に含める');
  assert.match(rule[1], /\.project-accordion-trigger/u);
  assert.match(rule[1], /\.project-actions-trigger/u);
  assert.match(rule[2], /border:\s*0;/u);
  assert.match(rule[2], /box-shadow:\s*none;/u);
});

test('プロジェクト行の操作アイコンを含む全体を枠線と影なしにする', async () => {
  const main = await readFile(new URL('../../src/electron/gui-smoke-zoom-layout.js', import.meta.url), 'utf8');
  const actionRule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u)?.[2] ?? '';
  assert.match(actionRule, /border:\s*0;/u);
  assert.match(actionRule, /box-shadow:\s*none;/u);
  assert.match(main, /hasNoBorder\(button\.parentElement\)/u);
  assert.match(main, /button\.querySelector\('\[data-project-label\]'\)/u);
  assert.match(main, /button\.parentElement\.querySelector\('\[data-project-actions-trigger\]'\)/u);
  assert.match(main, /hasNoBorder\(label\) && hasNoBorder\(actions\)/u);
});

test('プロジェクトボタンは操作状態にかかわらず全体とラベルの枠線を描画しない', () => {
  const rule = styles.match(/(#project-panel \.project-row > button\.ui-button\.project-accordion-trigger:hover,[\s\S]*?)\{([^}]*)\}/u);
  assert.ok(rule, '通常・ホバー・押下・フォーカスを共通規則で指定する');
  for (const state of [':hover', ':active', ':focus-visible', '[aria-expanded="true"]']) {
    assert.ok(rule[1].includes(state), `${state} に枠線なし規則を適用する`);
  }
  assert.match(rule[2], /border:\s*0/u);
  assert.match(rule[2], /box-shadow:\s*none/u);
  assert.match(styles, /\.project-accordion-trigger > \[data-project-label\]\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent;/u);
});

test('プロジェクトボタンは状態に依存しない共通規則で全周の枠線を消す', () => {
  const rule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u)?.[2] ?? '';
  for (const declaration of ['border: 0', 'border-image: none', 'box-shadow: none', 'outline: 0']) {
    assert.ok(rule.includes(declaration), `プロジェクトボタン全体に ${declaration} を適用する`);
  }
});

test('プロジェクト行全体と操作ボタンに枠線や影を描画しない', () => {
  const row = styles.match(/\.project-row\s*\{([^}]*)\}/u)?.[1] ?? '';
  const actions = styles.match(/\.project-row \.project-actions-trigger\s*\{([^}]*)\}/u)?.[1] ?? '';
  for (const rule of [row, actions]) {
    assert.match(rule, /border:\s*0;/u);
    assert.match(rule, /box-shadow:\s*none;/u);
  }
});

test('プロジェクトボタンのラベルと操作領域にも枠線を描画しない', () => {
  const rule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u)?.[2] ?? '';
  assert.match(rule, /border:\s*0;/u);
  assert.match(rule, /border-image:\s*none;/u);
  assert.match(rule, /box-shadow:\s*none;/u);
});

test('プロジェクトボタンの外周と内側の操作領域は共通の枠線なし規則を使う', () => {
  const rule = styles.match(/\/\* プロジェクトボタン共通の外周規則 \*\/([\s\S]*?)\{([^}]*)\}/u);
  assert.ok(rule, 'プロジェクトボタン全体の外周規則を定義する');
  for (const selector of ['li[data-project-row]', '.project-row', '.project-accordion-trigger',
    '.project-actions', '[data-project-label]', '.project-actions-trigger']) {
    assert.ok(rule[1].includes(selector), `${selector} を同じ外周規則に含める`);
  }
  assert.match(rule[2], /border:\s*0;/u);
  assert.match(rule[2], /box-shadow:\s*none;/u);
  assert.match(rule[2], /outline:\s*0;/u);
});

test('プロジェクトボタン全体と行は全状態で枠線を描画せず実画面でも確認する', async () => {
  const zoom = await readFile(new URL('../../src/electron/gui-smoke-zoom-layout.js', import.meta.url), 'utf8');
  assert.match(styles, /\.project-row\s*\{[^}]*border:\s*0;/u);
  assert.match(styles, /#project-panel \.project-row > button\.ui-button\.project-accordion-trigger(?:\s*,[^{}]+)*\s*\{[^}]*border-style:\s*none;[^}]*background:\s*transparent;/u);
  assert.match(zoom, /projectButtonBorderless/u);
  assert.match(zoom, /!zoomEvaluation\.projectButtonBorderless/u);
  assert.match(zoom, /projectButtonFocusBorderless/u, '実際にフォーカスしたボタンも検査する');
  assert.match(zoom, /hasNoProjectButtonChrome\(actions\.parentElement\)/u, '操作領域の外周も検査する');
});

test('プロジェクトとセッションの動的行ボタンは共通ui-buttonを保つ', () => {
  const header = projectMenuSource;
  assert.match(header, /className: 'ui-button project-accordion-trigger'/u);
  assert.match(header, /className: 'ui-button icon-button project-actions-trigger'/u);
  assert.match(sessionRowSource, /element\(UiButton,[\s\S]*?'data-session-label':[\s\S]*?'data-session-state':[\s\S]*?'data-session-tags':[\s\S]*?'data-session-workflow-status':/u,
    'セッション選択button内に名称と補助情報をまとめてください');
  assert.match(projectMenuSource, /element\('div', \{ key: 'actions', className: 'project-actions' \}/u,
    'プロジェクト行の直下に全幅アコーディオンbuttonと操作群を置いてください');
});

test('プロジェクト行がhover面を持ち、全幅アコーディオンとhover表示の操作buttonを配置する', () => {
  has(styles, /#project-list > li\s*\{[^}]*background:\s*transparent;[^}]*border:\s*0/su, 'project liは透過・枠線なしにする');
  has(styles, /\.project-row\s*\{[^}]*background:\s*transparent;[^}]*border:\s*0;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto;[^}]*width:\s*100%/su, 'project rowを全幅にして操作列を確保する');
  has(styles, /\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/su, 'hover面を共有行が受ける');
  has(styles, /\.project-row \.project-accordion-trigger\s*\{[^}]*border:\s*0;[^}]*[\s\S]*?width:\s*100%/su, '共通button枠線に上書きされないようproject accordion全体を枠線なし・全幅にする');
  has(styles, /#project-panel \.project-row > button\.ui-button\.project-accordion-trigger\s*\{[^}]*border:\s*0;[^}]*border-style:\s*none;[^}]*border-width:\s*0;[^}]*border-color:\s*transparent;[^}]*outline:\s*0;[^}]*box-shadow:\s*none/su, '共通ボタンの全状態で枠線と影を消す');
  const projectButtonOverride = styles.lastIndexOf('#project-panel .project-row > button.ui-button.project-accordion-trigger {');
  assert.ok(projectButtonOverride > styles.indexOf('button.ui-button,\ntextarea.ui-textarea'), 'プロジェクトボタンの枠線なし規則は共通ボタン枠線規則より後に置く');
  has(styles.slice(projectButtonOverride), /appearance:\s*none;[\s\S]*?border:\s*0;[\s\S]*?border-style:\s*none;[\s\S]*?box-shadow:\s*none/su, 'プロジェクトボタン全体でブラウザー既定外観・枠線・影を無効にする');
  has(styles, /\.project-accordion-trigger\[aria-expanded="false"\]::before[^}]*dialog-folder\.svg/su, '閉じたprojectは閉じたfolder iconを使う');
  has(styles, /\.project-accordion-trigger\[aria-expanded="true"\]::before[^}]*folder-open\.svg/su, '開いたprojectは開いたfolder iconを使う');
  has(styles, /\.project-row \.project-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su, 'project操作は通常時に隠す');
  has(styles, /\.project-row:is\(:hover, :focus-within\) :is\(\.project-quick-create-session, \.project-actions-trigger\)\s*\{[^}]*opacity:\s*1;[^}]*pointer-events:\s*auto/su, 'project操作を同じ条件で表示する');
  has(styles, /\.project-row \.project-accordion-trigger\s*\{[^}]*padding:\s*0\.25rem 0\.5rem 0\.25rem 0\.75rem/su, '操作列の余白をボタン内に重複させない');
  has(styles, /\.project-accordion-trigger > \[data-project-label\]\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap/su, '長い名前を操作列に重ねず省略表示する');
  has(styles, /\.icon-button\s*\{[^}]*border:\s*0;/su, '共通アイコンbuttonから枠線を除去する');
  has(styles, /button\.ui-button\.icon-button:hover\s*\{[^}]*background:\s*var\(--icon-hover/su, 'アイコンbuttonのhoverは共通背景色で示す');
  assert.ok(!/\.project-actions-trigger\[aria-expanded="true"\]\s*\{[^}]*opacity:\s*1/u.test(styles), 'menuを開いてもhoverなしで操作を常時表示しない');
});

test('セッション選択buttonが行幅全体を占め、選択状態と補助表示を継承する', () => {
  has(styles, /#project-list \.project-sessions\s*>\s*ul\s*>\s*li\s*\{[^}]*display:\s*grid;[\s\S]{0,180}gap:\s*0;[\s\S]{0,180}grid-template-columns:\s*minmax\(0,\s*1fr\);[\s\S]{0,180}padding:\s*0;[\s\S]{0,180}width:\s*100%/su, 'session rowは内側余白なしの1fr gridにする');
  has(styles, /#project-panel \.session-row > :is\([^}]*width:\s*100%[^}]*background:\s*transparent/su, '選択buttonを透過・全幅にする');
  has(styles, /\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/su, 'hover時に行全体をハイライトする');
  has(styles, /\.project-panel-list-row:has\(> :is\(\[data-session-select\], \[data-recent-session-select\]\)\[aria-pressed="true"\]\)\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--primary-text\) 12%, transparent\)[^}]*color:\s*var\(--primary-text/su, '選択行の共有色');
  has(styles, /\.project-panel-list-row:has\([^}]*:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--primary-text\) 18%/su, '選択中hoverにも前景色を少量混ぜる');
  has(styles, /\.session-row > :is\([^}]*> :is\(span, small\)\s*\{[^}]*background:\s*transparent/su, 'session名の子要素は透過する');
  has(styles, /#project-panel \.session-row small\s*\{[^}]*color:\s*var\(--secondary-text/su, '補助情報はsecondary textを使う');
  has(styles, /#project-panel \.project-panel-list-row:has\([^}]*small\s*\{[^}]*color:\s*inherit/su, '選択中の補助情報は選択前景色を継承する');
});

test('セッションの「…」buttonは行上に重ね、通常は隠してhover・focusで表示する', () => {
  has(styles, /\.session-row > \.session-actions-trigger,[^}]*grid-column:\s*2;[^}]*grid-row:\s*1/su, '操作列を行内に確保する');
  has(styles, /\.project-row \.project-actions-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*min-width:\s*2\.75rem/su, 'プロジェクト操作アイコンに44 CSS px以上の操作領域を確保する');
  has(styles, /\.session-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su, 'session操作は通常時に隠す');
  has(styles, /\.project-sessions li:hover\s*>\s*\.session-actions-trigger,[\s\S]{0,240}\.session-actions-trigger:focus-visible[\s\S]{0,100}opacity:\s*1/su, 'hoverまたはfocusでsession操作を表示する');
  has(styles, /\.session-actions-trigger\s*\{[^}]*background:\s*transparent;[^}]*color:\s*inherit/su, 'session操作の通常面を透過し前景色を継承する');
  has(styles, /button\.ui-button\.icon-button:hover\s*\{[^}]*background:\s*var\(--icon-hover/su, 'session操作iconのhover背景は共通icon規則を使う');
});

test('プロジェクトとセッション一覧の縦余白を詰めつつ文字サイズを維持する', () => {
  has(styles, /#project-list > li\s*\{[^}]*gap:\s*0;/su, 'プロジェクト項目内の不要な縦gapをなくす');
  has(styles, /\.project-row \.project-accordion-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*padding:\s*0\.25rem 0\.5rem 0\.25rem 0\.75rem/su, 'アコーディオンに44 CSS px以上の高さを確保する');
  has(styles, /\.project-row \.project-actions-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*min-width:\s*2\.75rem/su, 'プロジェクト操作アイコンに44 CSS px以上の操作領域を確保する');
  has(styles, /\.project-sessions\s*\{[^}]*row-gap:\s*0\.25rem;[^}]*padding-top:\s*0\.25rem/su, 'プロジェクト名からセッション一覧までの間隔を詰める');
  has(styles, /\.project-sessions ul\s*\{[^}]*row-gap:\s*0\.2rem/su, 'セッション項目間の縦間隔を小さくする');
  has(styles, /#project-panel \.session-row > :is\([^}]*gap:\s*0\.1rem;[^}]*padding-inline-start:\s*var\(--sidebar-label-inset/su, '名前の共有位置と余白を維持する');
  has(styles, /\.session-actions-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*min-width:\s*2\.75rem/su, 'セッション操作アイコンに44 CSS px以上の操作領域を確保する');
  const sessionButton = styles.match(/\.project-sessions button\.ui-button\[data-session-select\]\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.doesNotMatch(sessionButton, /font-size\s*:/u, '密度調整でセッション名の文字サイズを縮小しない');
});

test('アーカイブ済みセッションは通常一覧の外に置き、プロジェクト操作からだけ参照する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const renderProjects = (ui.match(/async function renderProjects\(names, refreshRevision\) \{[\s\S]*?\n\}/u)?.[0] ?? '')
    + (ui.match(/function populateProjectRow\(name, item, refreshRevision, initiallyExpanded = true\) \{[\s\S]*?\n\}/u)?.[0] ?? '');
  has(ui, /const archivedSessionsDialog = document\.getElementById\(`archived-sessions-dialog-\$\{projectName\}`\)[\s\S]{0,140}const archivedList = archivedSessionsDialog\?\.querySelector\('\[data-archived-session-list\]'\)/u,
    '共有dialog layerへ移したアーカイブ一覧をProject IDから解決する');
  has(ui, /const showArchived = includeArchived \|\| archivedSessionsDialog\?\.open === true/u,
    'アーカイブ一覧は明示参照または表示中のdialogからだけ描画する');
  const main = guiMainSource;
  const archiveProbe = inspectSessionArchiveVisibility.toString();
  has(main, /inspectSessionArchiveVisibility\.toString\(\)/u, '共有アーカイブ検査を使用する');
  has(archiveProbe, /row\.querySelectorAll\(':scope > \.project-sessions > ul \[data-session-select\]'\)/u,
    'アーカイブ専用dialog内の一覧を通常Session一覧と誤認しないでください');
  has(ui, /renderReactElements\(list, orderedSessions\.filter\(\(session\) => !session\.archived\)\.map\(row\)\);\s*renderReactElements\(archivedList, orderedSessions\.filter\(\(session\) => session\.archived\)\.map\(row\)\)/u,
    'アーカイブ状態に応じて描画先を明示的に分ける');
  has(ui, /item\.dataset\.projectRow\s*=\s*''/u, '描画先を所属プロジェクトに結び付ける');
  has(renderProjects, /sessionsSection\.append\(sessionList\)/u,
    'Project配下の通常セッション領域には通常一覧だけを置く');
  assert.ok(projectMenuGroups(String).flat().some((action) => action.id === 'profile'));
  assert.doesNotMatch(renderProjects, /sessionsSection\.append\(sessionList,\s*projectProfileDetails\)/u,
    'Project panel内にプロフィール操作を常設しない');
  has(projectMenuSource, /'data-archived-session-list': ''/u,
    'アーカイブ参照先を別の識別可能な一覧にする');
  has(projectMenuSource, /className: 'project-sessions archived-session-browser'/u,
    'アーカイブ一覧を専用dialogのスクロール領域へ置く');
  has(renderProjects, /renderReactElements\(archivedSessionsDialog, \[reactRuntime\.createElement\(reactRuntime\.ProjectArchiveFields/u,
    'アーカイブ済み一覧は専用dialogへ移す');
  assert.doesNotMatch(renderProjects, /const archivedSessions = createUiControlElement\(document,\s*'details'\)/u,
    'アーカイブ一覧を折りたたみコントロールとして保持しない');
  assert.ok(projectMenuGroups(String).flat().some((action) => action.id === 'archived'));
  has(renderProjects, /archivedSessionsButton\.addEventListener\('click',[\s\S]{0,320}refreshSessions\(name,\s*sessionList,\s*\{\s*includeArchived:\s*true\s*\}\)[\s\S]{0,240}archivedSessionsDialog\.showModal\(\)/u,
    '利用者が明示的に選択したときだけアーカイブ一覧を表示する');
  assert.ok(!renderProjects.includes('sessionsSection.append(sessionList, archivedSessions'),
    'アーカイブ一覧をProject行の配下へ配置しない');
});
