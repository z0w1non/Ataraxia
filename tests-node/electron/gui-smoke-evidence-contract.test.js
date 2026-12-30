import { assessRowHoverEvidence, equalRowHoverRectangles, summarizeRowHoverSamples, inspectRowHover, readRowHoverState, assessSelectedRowEvidence, assessSelectedRecentHover } from '../../src/electron/gui-smoke-row-hover.js';

test('選択行の背景は操作領域まで覆い子要素の背景で遮られない', () => {
  const row = { selected: true, background: 'rgb(10, 20, 30)', childBackground: 'rgba(0, 0, 0, 0)',
    owner: { left: 0, right: 200, top: 0, bottom: 40 },
    action: { left: 160, right: 200, top: 0, bottom: 40 } };
  assert.equal(assessSelectedRowEvidence({ project: row, recent: row }), true);
  assert.equal(assessSelectedRowEvidence({ project: row }), false);
  assert.equal(assessSelectedRowEvidence({ project: row, recent: { ...row, background: 'transparent' } }), false);
  assert.equal(assessSelectedRowEvidence({ project: { ...row, action: { ...row.action, right: 205 } }, recent: row }), false);
  assert.equal(assessSelectedRowEvidence({ project: row, recent: { ...row, childBackground: 'rgb(1, 2, 3)' } }), false);
  assert.equal(assessSelectedRecentHover({ ...row, hovered: true, actionHit: true }), true);
  assert.equal(assessSelectedRecentHover({ ...row, hovered: true, actionHit: false }), false);
});
import { runInNewContext } from 'node:vm';
import { assessSharedHoverLayouts, summarizeHoverAuditTiming, summarizeHoverPopoverMeasurements, planHoverStateChange, assessHoverObservationEquivalence, selectHoverRepresentatives, compareHoverRepresentativeDetection } from '../../src/electron/gui-smoke-shared-hover.js';
import { waitForGuiSmokeViewport } from '../../src/electron/gui-smoke-zoom-layout.js';
import { planHoverPopoverVisit } from '../../src/electron/gui-smoke-shared-hover.js';
import vm from 'node:vm';
import { inspectConversationContextVisibility } from '../../src/electron/gui-smoke-context-visibility.js';

test('文脈除外の待機は表示状態とフォーカスの両方を確認する', async () => {
  let pressed = 'true', clicks = 0;
  const button = { getAttribute: () => pressed, click() { clicks++; pressed = 'false'; } };
  const request = { dataset: { entryKind: 'user_query', entryIndex: '0' }, textContent: 'request',
    focus() {}, dispatchEvent() {}, querySelector: () => button };
  const report = { dataset: { entryKind: 'assistant_report', entryIndex: '1' }, textContent: 'answer' };
  const document = { activeElement: null, querySelectorAll: () => [request, report],
    querySelector: (selector) => selector.includes('button[') ? button : request };
  const context = vm.createContext({ document, PointerEvent: class {}, MouseEvent: class {},
    window: { ataraxia: { conversation: { get: async () => ({ entries: [{}, {}] }) } } } });
  const stop = new Error('synthetic wait reached');
  const wait = async (predicate, options) => {
    assert.equal(options.timeoutMs, 5000);
    assert.equal(predicate(), false);
    document.activeElement = button;
    assert.equal(predicate(), true);
    throw stop;
  };
  const inspect = vm.runInContext('(' + inspectConversationContextVisibility.toString() + ')', context);
  await assert.rejects(inspect('synthetic', 'session', 'request', 'answer', wait), (error) => error === stop);
  assert.equal(clicks, 1);
});

test('機能別設定準備は画面と動きの反映通知を待ってから操作し終了時に復元する', { timeout: 2000 }, async () => {
  const observers = [], events = [], timers = [], waiting = new Map();
  class Observer {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() { waiting.get(observers.length)?.(); }
    disconnect() { this.disconnected = true; }
  }
  const observed = (count) => observers.length >= count ? Promise.resolve()
    : new Promise((resolve) => waiting.set(count, resolve));
  const panel = { hidden: true }, motion = { checked: false, click() { this.checked = !this.checked; events.push('motion'); } };
  const document = { documentElement: { dataset: {} }, querySelector(selector) {
    return ({ '#settings-panel': panel, '#gui-reduce-motion': motion, '#project-create-open': {},
      '#settings-view-toggle': { click() { events.push('open'); } },
      '#settings-tab-display': { click() { events.push('display'); } },
      '#settings-close': { click() { events.push('close'); } },
    })[selector];
  } };
  const context = vm.createContext({ document, window: { ataraxia: {} }, MutationObserver: Observer,
    setTimeout(_callback, delay) { timers.push(delay); return timers.length; }, clearTimeout() {} });
  const port = createFocusedGuiPort({ webContents: { async executeJavaScript(script) {
    if (script.startsWith('(async function inspectFocusedSettingsSearch')) { events.push('search'); return true; }
    return vm.runInContext(script, context);
  } } }, {});
  const pending = port.perform('settings-search', {});
  await observed(2);
  assert.deepEqual(events, ['open']);
  panel.hidden = false; observers[1].callback();
  await observed(3);
  assert.deepEqual(events, ['open', 'display', 'motion']);
  document.documentElement.dataset.reduceMotion = 'true'; observers[2].callback();
  assert.equal((await pending).passed, true);
  assert.deepEqual(events, ['open', 'display', 'motion', 'search']);
  assert.equal(timers.length, 3);
  assert.ok(timers.every((delay) => delay >= 1000));
  assert.ok(observers.every((observer) => observer.disconnected));
  await port.close();
  assert.deepEqual(events.slice(-2), ['motion', 'close']);
  assert.equal(motion.checked, false);
});

test('補助GUI操作はDOM通知を使い表示版と非表示版で同じ待機を渡す', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-supplemental-operations.js', import.meta.url), 'utf8');
  const main = await readFileFromDisk(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = source.slice(source.indexOf('export async function inspectGuiSupplementalOperations'),
    source.indexOf('export async function inspectRoleplayProfiles'));
  assert.match(flow, /await waitForDom\(predicate/u);
  assert.doesNotMatch(flow, /setTimeout\(resolve/u);
  assert.equal((main.match(/inspectPromptInspectionToggle\.toString\(\)\}, \$\{waitForGuiDomState\.toString\(\)\}/gu) ?? []).length, 3);
});

test('セッションのサブメニューは親と対応する操作を経由して開く', () => {
  assert.deepEqual(planHoverPopoverVisit({ kind: 'session-export', parentIndex: 2, triggerKind: 'export' }),
    { parentIndex: 2, triggerKind: 'export' });
  assert.deepEqual(planHoverPopoverVisit({ kind: 'session-menu' }), { parentIndex: null, triggerKind: null });
  assert.throws(() => planHoverPopoverVisit({ kind: 'session-profile', parentIndex: null, triggerKind: 'agent-profile' }));
  assert.throws(() => planHoverPopoverVisit({ kind: 'session-preset', parentIndex: 0, triggerKind: 'export' }));
});

test('メニューのホバー費用を操作種別ごとに集計し欠測も残す', () => {
  const timing = { total_ms: 10, renderer_ms: 5, debugger_ms: 3, observation_ms: 2 };
  const summary = summarizeHoverPopoverMeasurements([
    { kind: 'session-menu', measured: 4, timing },
    { kind: 'session-menu', measured: 3, timing: null },
    { kind: 'session-export', measured: 2, timing },
  ]);
  assert.equal(summary['session-menu'].menus, 2);
  assert.equal(summary['session-menu'].controls, 7);
  assert.equal(summary['session-menu'].timing.missing, 1);
  assert.equal(summary['session-export'].timing.total_ms, 10);
});

test('セッション作成待機は翻訳文言に依存せず選択と保存先を確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('createButton.click();', main.indexOf("traceSessionSmoke('検索を確認')"));
  const end = main.indexOf('const sessionActions =', start);
  assert.ok(start >= 0 && end > start);
  const creation = main.slice(start, end);
  assert.doesNotMatch(creation, /#project-status|セッションを作成しました。/u);
  assert.match(creation, /sessions\.list\(/u);
  assert.match(creation, /data-session-select\]\[aria-pressed="true"\]/u);
});

test('隣接する操作の共有祖先はホバー状態を維持し分岐だけを更新する', () => {
  assert.deepEqual(planHoverStateChange([1, 3, 5], [2, 3, 5]), { release: [1], apply: [2] });
  assert.deepEqual(planHoverStateChange([1, 3, 5], [2, 4, 5]), { release: [1, 3], apply: [4, 2] });
  assert.deepEqual(planHoverStateChange([], [1, 3, 5]), { release: [], apply: [5, 3, 1] });
  assert.deepEqual(planHoverStateChange([1, 3, 5], []), { release: [1, 3, 5], apply: [] });
  assert.deepEqual(planHoverStateChange([1, 3], [1, 3]), { release: [], apply: [] });
  assert.throws(() => planHoverStateChange([1, 1], []));
});

test('全操作で疑似状態の集合を維持し解除後に残さない', () => {
  const chains = [[1, 4, 8], [2, 4, 8], [3, 5, 8], [6, 5, 8], [4, 8]];
  const active = new Set();
  let previous = [];
  let commands = 0;
  for (const next of [...chains, []]) {
    const { release, apply } = planHoverStateChange(previous, next);
    for (const id of release) assert.equal(active.delete(id), true);
    for (const id of apply) { assert.equal(active.has(id), false); active.add(id); }
    commands += release.length + apply.length;
    assert.deepEqual([...active].sort(), [...next].sort());
    previous = next;
  }
  assert.ok(commands < chains.reduce((sum, chain) => sum + chain.length * 2, 0));
});

test('直接観測と描画待機の検出結果を照合し欠測を拒否する', () => {
  const observation = { measured: 2, changed: [{ controlIndex: 1 }], restored: true };
  assert.equal(assessHoverObservationEquivalence(observation, observation, 1), true);
  assert.equal(assessHoverObservationEquivalence(observation, { ...observation, changed: [] }, 1), false);
  assert.equal(assessHoverObservationEquivalence(observation, observation, 0), false);
  assert.equal(assessHoverObservationEquivalence(undefined, undefined, 0), false);
});

test('共有ホバーは同じ構造の代表と個別例外を選び全件との差を報告する', () => {
  const targets = [
    { signature: 'row/select', nodeIndex: 4 }, { signature: 'row/select', nodeIndex: 8 },
    { signature: 'row/select', nodeIndex: 12, exception: true }, { signature: 'row/menu', nodeIndex: 16 },
  ];
  const selection = selectHoverRepresentatives(targets);
  assert.deepEqual(selection, [4, 12, 16]);
  assert.deepEqual(compareHoverRepresentativeDetection(selection, [{ controlIndex: 4 }, { controlIndex: 8 }]),
    { matched: false, missed: [8] });
  assert.deepEqual(compareHoverRepresentativeDetection(selection, [{ controlIndex: 12 }]), { matched: true, missed: [] });
  assert.throws(() => selectHoverRepresentatives([{ signature: '', nodeIndex: 1 }]), TypeError);
  assert.throws(() => selectHoverRepresentatives([targets[0], targets[0]]), TypeError);
});

test('GUI表示領域は要求サイズとRendererの拡大率が一致するまで待つ', async () => {
  let reads = 0;
  const window = {
    getBounds: () => ({ width: 900, height: 600 }),
    getContentSize: () => [880, 560],
    webContents: { getZoomFactor: () => 2, executeJavaScript: async () => ++reads < 3
      ? { width: 880, height: 560 } : { width: 440, height: 280 } },
  };
  await waitForGuiSmokeViewport(window, { width: 900, height: 600, yieldControl: async () => {} });
  assert.ok(reads >= 3);
  await waitForGuiSmokeViewport({ ...window, getBounds: () => ({ width: 900, height: 602 }) },
    { width: 900, height: 600, timeoutMs: 1000, yieldControl: async () => {} });
  await waitForGuiSmokeViewport({ ...window, getContentSize: () => [1266, 796],
    webContents: { getZoomFactor: () => 2.6375, executeJavaScript: async () => ({ width: 480, height: 301 }) } },
  { timeoutMs: 1000, yieldControl: async () => {} });
  await assert.rejects(waitForGuiSmokeViewport(window, { width: 100, height: 100, timeoutMs: 0 }), /viewport/u);
});

test('GUIスモークの画面遷移は固定待機を使わず状態を確認する', async () => {
  for (const file of ['gui-smoke-mcp-resources.js', 'gui-smoke-mcp-tools.js', 'gui-smoke-model-profiles.js',
    'gui-smoke-settings-search.js', 'gui-smoke-orphan-cleanup.js', 'gui-smoke-zoom-layout.js']) {
    const source = await readFile(new URL('../../src/electron/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /await new Promise\(\(?resolve\)? => setTimeout\(resolve, (?:50|100|150)\)\);/u, file);
  }
  const guard = await readFile(new URL('../../src/electron/gui-smoke-close-guard.js', import.meta.url), 'utf8');
  assert.doesNotMatch(guard, /setTimeout\(resolve, 100\)/u);
  assert.match(guard, /executeJavaScript\('document\.readyState'/u);
});

test('共有操作のホバー監査は画面欠落、矩形変化、復元失敗を拒否する', () => {
  const views = Object.fromEntries(['projects', 'conversation', 'settings', 'dialogs', 'menus']
    .map((view) => [view, { measured: 3, changed: [], restored: true }]));
  assert.equal(assessSharedHoverLayouts(views), true);
  assert.equal(assessSharedHoverLayouts({ ...views, settings: undefined }), false);
  assert.equal(assessSharedHoverLayouts({ ...views, menus: { measured: 0, changed: [], restored: true } }), false);
  assert.equal(assessSharedHoverLayouts({ ...views, dialogs: { measured: 3, changed: ['button'], restored: true } }), false);
  assert.equal(assessSharedHoverLayouts({ ...views, projects: { measured: 3, changed: [], restored: false } }), false);
});

test('操作のないポップアップも領域自体の復元を測定する', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-shared-hover.js', import.meta.url), 'utf8');
  assert.match(source, /new Set\(\[scope, \.\.\.controls\.flatMap/u);
  assert.equal(equalRowHoverRectangles([], []), false);
});

test('共有ツールチップは操作ポップアップ監査から除外し、開いた操作は識別して拒否する', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-shared-hover.js', import.meta.url), 'utf8');
  assert.match(source, /\[popover\]:not\(#shared-tooltip\)/u);
  assert.match(source, /Hover audit requires closed popovers:[\s\S]{0,200}element\.id/u);
});

test('共有ホバー監査は高拡大率のダイアログ証拠収集後に行う', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const zoom = main.indexOf('const originalDialogProbeBounds =');
  const hover = main.indexOf('sharedHoverLayouts = await inspectSharedHoverLayouts');
  assert.ok(zoom >= 0 && hover > zoom);
});
test('合成設定保存失敗は再表示と永続値の確認を再起動スモークで要求する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /settingsSaveFailureVerified/u);
  assert.match(main, /marker\.settingsSaveFailureVerified === true/u);
  assert.match(main, /syntheticConfigSaveFailure/u);
});
test('行ホバーの証拠を GUI スモークの必須判定に含める', async () => {
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(report, /projectSessionRowHover: result\.projectSessionRowHoverPassed === true/u);
  assert.match(runner, /summary\.projectSessionRowHover !== true/u);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile as readFileFromDisk } from 'node:fs/promises';

test('Web閲覧とデスクトップ比較は共有会話表示と所有確認済みスモークを使う', async () => {
  const read = (file) => readFileFromDisk(new URL('../../' + file, import.meta.url), 'utf8');
  const [entry, html, main] = await Promise.all([read('src/web/local-web-entry.js'), read('src/web/local-web.html'), read('src/electron/main.js')]);
  assert.match(entry, /projectConversationRows\(/u);
  assert.match(entry, /element\(ConversationRow,/u);
  assert.match(entry, /method:|headers: \{ Authorization:/u);
  assert.doesNotMatch(html, /https?:\/\//u);
  assert.match(main, /guiSmoke && process\.argv\.includes\('--ataraxia-local-web-compare'\)[\s\S]{0,100}getGuiSmokeDirectory\(\)/u);
});

test('セッション保存待機はDOM通知後も保存状態を再取得する', () => {
  const source = inspectSessionManagement.toString();
  assert.equal((source.match(/intervalMs: 250/gu) ?? []).length, 2);
});
import { inspectConversationQueryEdit, inspectConversationRegeneration } from '../../src/electron/gui-smoke-conversation-checks.js';
import { inspectProjectRename, inspectProjectDeletion, inspectProjectDuplicateRejection, assessProjectDuplicateRejection } from '../../src/electron/gui-smoke-project-accordion.js';

test('可視名称変更の再試行は共有違反かつ保存先が未変更の場合に限定する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /renameAttempt < 3/u);
  assert.match(main, /\['EPERM', 'EBUSY'\]\.includes\(error\.dataset\.failureCode\)/u);
  assert.match(main, /names\.includes\(originalName\) && !names\.includes\(targetName\)/u);
});
import { inspectSessionManagement } from '../../src/electron/gui-smoke-session-management.js';
import { inspectRecentSessionLimit } from '../../src/electron/gui-smoke-application-configuration.js';
import { assessConversationMarkdown } from '../../src/electron/gui-smoke-markdown.js';
import { parseFocusedGuiFeature, resolveFocusedGuiFeature, assessFocusedGuiResult, runFocusedGuiSmoke,
  createGuiSmokeMeasurements, createGuiSmokeOperationMeasurements } from '../../src/electron/gui-smoke-feature-plan.js';
import { summarizeHoverIdentities } from '../../src/electron/gui-smoke-shared-hover.js';
import { mapHoverDebuggerNodes } from '../../src/electron/gui-smoke-shared-hover.js';

test('ホバー監査は文書順の対象とデバッガー識別子を一対一で対応付ける', () => {
  assert.deepEqual([...mapHoverDebuggerNodes([3, 0, 2], [81, 82, 83])], [[3, 81], [0, 82], [2, 83]]);
  for (const [indices, nodes] of [[[0], []], [[0, 0], [1, 2]], [[0, 1], [2, 2]], [[0], [0]], [[-1], [1]]]) {
    assert.throws(() => mapHoverDebuggerNodes(indices, nodes), TypeError);
  }
});
import { createFocusedGuiPort } from '../../src/electron/gui-smoke-feature-port.js';

// この契約検査が繰り返し読む変更されないソースだけを一度読み込む。
const staticSourceRoots = [new URL('../../src/electron/', import.meta.url).href, new URL('./', import.meta.url).href];
const staticSourceReads = new Map();

test('共有ホバーの重複は同じDOM要素の再観測として数え文脈の同一性は仮定しない', () => {
  assert.deepEqual(summarizeHoverIdentities({ projects: [1, 2], conversation: [2, 3, 3] }), {
    projects: { unique: 2, repeated: 0 }, conversation: { unique: 1, repeated: 2 },
  });
  assert.throws(() => summarizeHoverIdentities({ projects: [null] }));
});

test('GUI操作時間は成功と失敗を区別し入力本文を記録しない', async () => {
  let time = 0;
  const measurements = createGuiSmokeOperationMeasurements(() => time++);
  assert.equal(await measurements.measure('ipc-handler', async () => 'secret'), 'secret');
  await assert.rejects(measurements.measure('accessibility-tree', async () => { throw new Error('secret'); }));
  await measurements.measure('page-capture', async () => true);
  assert.deepEqual(measurements.snapshot(), [
    { stage: 'ipc-handler', count: 1, failed: 0, elapsed_ms: 1 },
    { stage: 'accessibility-tree', count: 1, failed: 1, elapsed_ms: 1 },
    { stage: 'page-capture', count: 1, failed: 0, elapsed_ms: 1 },
  ]);
  await assert.rejects(measurements.measure('unknown', async () => {}));
});
function readFile(file, ...options) {
  // このテストファイルでは実行中に変更しない製品・検証ソースの読み取りだけを共有する。
  if (file instanceof URL && file.protocol === 'file:' && !file.search && !file.hash
      && options.length === 1 && options[0] === 'utf8'
      && staticSourceRoots.some((root) => file.href.startsWith(root))) {
    if (!staticSourceReads.has(file.href)) staticSourceReads.set(file.href, readFileFromDisk(file, ...options));
    return staticSourceReads.get(file.href);
  }
  return readFileFromDisk(file, ...options);
}

test('機能別GUI検証は指定した操作と共通準備だけを実行する', async () => {
  for (const [feature, expected] of [
    ['settings', ['settings-search', 'configuration', 'display-settings', 'model-profiles', 'text-model-acquisition', 'model-parameters',
      'model-presets', 'model-preset-import', 'command-policy', 'settings-drawers', 'settings-navigation']],
    ['settings-layout', ['settings-drawers', 'settings-navigation']],
    ['project', ['create-project', 'create-session', 'project-accordion', 'project-duplicate', 'project-rename', 'project-delete']],
    ['conversation', ['create-project', 'create-session', 'conversation-exchange', 'conversation-branch']],
    ['media', ['create-project', 'create-session', 'media-tools']],
    ['knowledge', ['create-project', 'knowledge-notes']],
    ['mcp', ['mcp-tools']],
  ]) {
    const calls = [];
    const result = await runFocusedGuiSmoke(feature, {
      async perform(stage, context) {
        calls.push(stage);
        if (stage === 'create-session') assert.equal(context.projectName, 'HiddenSmoke');
        return { passed: true, projectName: 'HiddenSmoke', sessionId: 'synthetic-session' };
      },
      async close() { calls.push('close'); },
    });
    assert.equal(result.passed, true);
    assert.deepEqual(calls, [...expected, 'close']);
  }
});

test('機能別GUI検証は不明な指定と失敗後の操作を拒否して終了処理を行う', async () => {
  assert.equal(parseFocusedGuiFeature([]), null);
  assert.equal(parseFocusedGuiFeature(['--feature', 'media']), 'media');
  assert.throws(() => parseFocusedGuiFeature(['--feature', 'unknown']));
  assert.throws(() => parseFocusedGuiFeature(['--feature']));
  assert.throws(() => parseFocusedGuiFeature(['--feature', 'media', '--feature', 'project']));
  assert.equal(resolveFocusedGuiFeature(['--ataraxia-gui-smoke', '--ataraxia-hidden-ui-smoke', '--ataraxia-hidden-feature=media']), 'media');
  assert.throws(() => resolveFocusedGuiFeature(['--ataraxia-hidden-feature=media']));
  assert.throws(() => resolveFocusedGuiFeature(['--ataraxia-gui-smoke', '--ataraxia-hidden-ui-smoke', '--ataraxia-hidden-feature=bad']));
  assert.equal(assessFocusedGuiResult('media', { feature: 'media', passed: true, stages: [] }), false);
  const calls = [];
  await assert.rejects(runFocusedGuiSmoke('media', {
    async perform(stage) { calls.push(stage); return { passed: false }; },
    async close() { calls.push('close'); },
  }), /create-project/);
  assert.deepEqual(calls, ['create-project', 'close']);
  await assert.rejects(runFocusedGuiSmoke('settings', {
    async perform() { throw new Error('renderer unavailable'); }, async close() {},
  }), (error) => error.message.includes('settings-search') && error.cause?.message === 'renderer unavailable');
});

test('MCP機能の検査失敗は合格にせず終了処理を行う', async () => {
  const calls = [];
  await assert.rejects(runFocusedGuiSmoke('mcp', {
    async perform(stage) { calls.push(stage); return { passed: false }; },
    async close() { calls.push('close'); },
  }), /mcp-tools/u);
  assert.deepEqual(calls, ['mcp-tools', 'close']);
});

test('機能別メディア検証は入力転送と録音検証の不足を成功にしない', async () => {
  const checks = ['active', 'imageShown', 'captionEditable', 'imageWasNotInserted', 'imageInserted', 'imageDidNotSend',
    'audioShown', 'audioWasNotInserted', 'audioInserted', 'audioDidNotSend', 'microphoneStarted', 'recordingReady',
    'microphoneNotInserted', 'microphoneTranscriptShown', 'microphoneTranscriptNotInserted', 'microphoneTranscriptInserted',
    'microphoneTranscriptDidNotSend', 'mediaResultDiscarded'];
  const scripts = [];
  const port = createFocusedGuiPort({ webContents: { async executeJavaScript(script) {
    scripts.push(script);
    return script.includes('function inspectMediaTools') ? Object.fromEntries(checks.map((key) => [key, true])) : true;
  } } }, { getMediaEvidence: () => ({ captionPromptForwarded: true, transcriptionLanguageForwarded: true,
    chromiumWaveValidated: false }) });
  assert.equal((await port.perform('media-tools', { projectName: 'HiddenSmoke', sessionId: 'synthetic' })).passed, false);
  assert.ok(scripts.some((script) => script.includes('function inspectMediaTools') && script.includes('"synthetic"')));
  await port.close();
});

test('機能別GUIはモデルとメディアの検証へ翻訳情報を渡す', async () => {
  const scripts = [];
  const guiSmokeLiteralMessages = { synthetic: 'preset-translation' };
  const profileMessages = { connection: 'profile-translation', deleting: 'delete-translation' };
  const mediaStatusTranslations = { result: 'media-translation', transcript: 'transcript-translation' };
  const port = createFocusedGuiPort({ webContents: { async executeJavaScript(script) {
    scripts.push(script);
    return { passed: true };
  } } }, { guiSmokeLiteralMessages, profileMessages, mediaStatusTranslations, getMediaEvidence: () => ({}) });
  for (const stage of ['model-preset-import', 'model-profiles', 'media-tools']) {
    await port.perform(stage, { projectName: 'Synthetic', sessionId: 'synthetic' });
  }
  for (const [name, messages] of [['inspectModelPresetImport', guiSmokeLiteralMessages],
    ['inspectModelProfileManagement', profileMessages], ['inspectMediaTools', mediaStatusTranslations]]) {
    assert.ok(scripts.some((script) => script.includes('function ' + name)
      && (name === 'inspectModelPresetImport'
        ? script.includes(JSON.stringify(messages)) && script.includes('function waitForGuiDomState')
        : script.endsWith(JSON.stringify(messages) + ')'))), name);
  }
  await port.close();
});

test('機能別GUIの失敗は安全な判定名だけを報告する', async () => {
  await assert.rejects(runFocusedGuiSmoke('media', {
    async perform(stage) {
      if (stage === 'create-project') return { passed: true, projectName: 'Synthetic' };
      if (stage === 'create-session') return { passed: true, sessionId: 'synthetic' };
      return { passed: false, failedChecks: ['persisted', 'private value'] };
    }, async close() {},
  }), (error) => error.message.includes('persisted') && !error.message.includes('private value'));
});

test('機能別設定検証は手動確認以外の保存確認を共通処理で承認する', async () => {
  const [port, audit] = await Promise.all([
    readFile(new URL('../../src/electron/gui-smoke-feature-port.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8'),
  ]);
  assert.match(port, /call\(installGuiSmokeOperationAudit, \{ reviewOnly: true \}\)/u);
  assert.match(audit, /if \(reviewOnly\) return/u);
});

test('機能別プロジェクト重複検証に非同期状態待機を渡す', async () => {
  const port = await readFile(new URL('../../src/electron/gui-smoke-feature-port.js', import.meta.url), 'utf8');
  assert.match(port, /call\(inspectProjectDuplicateRejection, projectName, waitForGuiSmokeState\)/u);
});

test('GUI段階の時間とCPU使用量は区間ごとの差分を記録する', () => {
  const samples = [
    { time: 10, cpu: 100, rss: 1000 }, { time: 30, cpu: 150, rss: 1200 }, { time: 35, cpu: 160, rss: 1100 },
  ];
  const measurements = createGuiSmokeMeasurements(() => samples.shift());
  measurements.mark('settings');
  assert.deepEqual(measurements.finish('project'), [
    { stage: 'settings', elapsed_ms: 20, cpu_us: 50, rss_bytes: 1200 },
    { stage: 'project', elapsed_ms: 5, cpu_us: 10, rss_bytes: 1100 },
  ]);
});

test('GUI詳細時間は親段階に対応し失敗時にも確定する', () => {
  let time = 0;
  const measurements = createGuiSmokeMeasurements(() => ({ time: time += 10, cpu: time * 2, rss: 100 }));
  measurements.mark('conversation');
  measurements.checkpoint('exchange');
  measurements.checkpoint('paging');
  measurements.mark('audit');
  measurements.checkpoint('accessibility');
  measurements.finish();
  assert.deepEqual(measurements.detailSnapshot().map(({ parent, stage, elapsed_ms }) => [parent, stage, elapsed_ms]), [
    ['conversation', 'exchange', 10], ['conversation', 'paging', 10], ['audit', 'accessibility', 10],
  ]);
});

test('一時・サイドチャットの履歴隔離を表示・非表示で検証する', async () => {
  const [main, shared, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-temporary-chat.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(main.split('inspectTemporaryChat.toString()').length - 1, 2);
  for (const fragment of ['getTemporaryChatBoundary', 'workflowExecutions', 'temporaryChatPreservedConversation']) {
    assert.ok(shared.includes(fragment));
  }
  assert.ok(runner.includes('temporaryChat?.passed'));
  assert.match(main, /process\.argv\.includes\('--ataraxia-hidden-ui-smoke'\) \? 'HiddenSmoke' : 'Smoke-'/u);
});

test('Markdown描画判定は危険な要素・代替表現欠落・履歴変更を拒否する', () => {
  const rendered = {
    headingCount: 1, tableCount: 1, taskCount: 1, svgCount: 3, flowchartDiamondCount: 1,
    flowchartRoundNodeCount: 1, flowchartEdgeCount: 2, flowchartArrowheadCount: 2, sequenceLifelineCount: 2,
    sequenceMessageCount: 2, sequenceDashedMessageCount: 1, classMemberCount: 1, classRelationCount: 1,
    diagramAlternativeCount: 3, diagramAlternativesMatchSource: true,
    diagramAlternativeTexts: [
      'Flowchart TD: A (rect): Start; B (diamond): Decision; C (round): Done. A --next--> B; B --> C',
      'Sequence: U: User; A: Agent. U ->> A: Request; A -->> U: Answer',
      'Class diagram: Agent: +run(); Model. Agent --> Model: calls',
    ],
    semanticListCount: 2, listItemCount: 3, looseListItemCount: 0, orderedListValues: [3, 7],
    mathCount: 4, matrixTableCount: 3, matrixRowCount: 6, matrixCellCount: 12,
    matrixTexts: ['[abcd]', 'abcd', '(abcd)'], mathAlternativeCount: 4, mathAlternativesMatchSource: true,
    alternativeCount: 7, scriptCount: 0, linkCount: 0, text: '<script>synthetic()</script> unsafe (javascript:synthetic())',
  };
  const spacing = { passed: true };
  assert.equal(assessConversationMarkdown({ rendered, spacing, unchanged: true }), true);
  for (const mutation of [{ scriptCount: 1 }, { linkCount: 1 }, { mathAlternativesMatchSource: false },
    { diagramAlternativesMatchSource: false }, { orderedListValues: [1, 2] }, { matrixTexts: [] }]) {
    assert.equal(assessConversationMarkdown({ rendered: { ...rendered, ...mutation }, spacing, unchanged: true }), false);
  }
  assert.equal(assessConversationMarkdown({ rendered, spacing: { passed: false }, unchanged: true }), false);
  assert.equal(assessConversationMarkdown({ rendered, unchanged: true }), false);
  assert.equal(assessConversationMarkdown({ rendered, spacing, unchanged: false }), false);
  assert.equal(assessConversationMarkdown(null), false);
});

test('Markdownと図表の全描画条件を表示・非表示で共有する', async () => {
  const [main, shared, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-markdown.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(main.split('inspectConversationMarkdown.toString()').length - 1, 2);
  assert.ok(shared.includes('assessConversationMarkdown') && shared.includes('mathAlternativesMatchSource'));
  assert.ok(runner.includes('conversationMarkdown?.passed'));
});

test('依頼と回答の翻訳は表示・非表示で保存しないことを検証する', async () => {
  const [main, shared, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-message-translation.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(main.split('inspectMessageTranslation.toString()').length - 1, 2);
  assert.ok(shared.includes('entriesAfterTranslation') && shared.includes('Synthetic translated answer'));
  assert.ok(runner.includes('messageTranslation?.passed'));
});

test('会話文脈の除外と復元は表示・非表示で同じ操作を検証する', async () => {
  const [main, shared, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-context-visibility.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(main.split('inspectConversationContextVisibility.toString()').length - 1, 2);
  assert.ok(shared.includes('included_in_context') && shared.includes('document.activeElement'));
  assert.ok(runner.includes('conversationContextVisibility?.passed'));
});

test('最近のセッション表示数スモークは保存値と一覧の非表示・復元を検査する', () => {
  const flow = inspectRecentSessionLimit.toString();
  for (const fragment of ['sessions.recent()', 'gui.recent_sessions_max', '#recent-session-list',
    '#recent-sessions-details', 'write(101)', 'rejected', 'finally']) assert.ok(flow.includes(fragment), fragment);
});

test('セッション名変更スモークは入力値変更を実際の入力イベントへ配送する', () => {
  const flow = inspectSessionManagement.toString();
  assert.match(flow, /renameInput\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
});

test('重複プロジェクトの拒否は翻訳文言に依存せず状態通知を待つ', async () => {
  const flow = inspectProjectDuplicateRejection.toString();
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(flow, /作成できませんでした|setTimeout\(resolve/u);
  assert.match(flow, /waitForState/u);
  assert.match(flow, /MutationObserver/u);
  assert.equal((main.match(/inspectProjectDuplicateRejection\.toString\(\)/gu) ?? []).length, 2);
});

test('非表示プロジェクト削除は所有する合成対象の取消と削除を確認する', async () => {
  const probe = inspectProjectDeletion.toString();

  assert.ok(probe.includes('projects.list()') && probe.includes('data-delete-project'));
  assert.ok(probe.includes('cancelPreserved') && probe.includes('deleted') && probe.includes('selectionRetained'));
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /inspectProjectDeletion\.toString\(\)/u);
});

test('重複プロジェクト作成の拒否を表示と非表示の両方で検証する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /inspectProjectDuplicateRejection\.toString\(\)/u);
  assert.match(main, /projectDuplicateRejected/u);
  assert.equal(typeof inspectProjectDuplicateRejection, 'function');
});

test('重複作成の拒否は全状態が明示的に成功した場合だけ合格する', () => {
  const result = { rejected: true, inputRetained: true, projectsUnchanged: true, cancelled: true };
  assert.equal(assessProjectDuplicateRejection(result), true);
  for (const key of Object.keys(result)) {
    const missing = { ...result };
    delete missing[key];
    assert.equal(assessProjectDuplicateRejection(missing), false, key);
    assert.equal(assessProjectDuplicateRejection({ ...result, [key]: false }), false, key);
  }
  assert.equal(assessProjectDuplicateRejection({}), false);
  assert.equal(assessProjectDuplicateRejection(null), false);
  assert.equal(assessProjectDuplicateRejection({ ...result, rejected: 'true' }), false);
});

test('非表示プロジェクト名変更は取消・保存・復元と選択保持を検証する', async () => {
  const probe = inspectProjectRename.toString();
  assert.ok(probe.includes('data-rename-project') && probe.includes('projects.list()'));
  assert.ok(probe.includes('renameCancelled') && probe.includes('selectionRetained') && probe.includes('restored'));
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /inspectProjectRename\.toString\(\)/u);
  assert.match(main, /!result\.projectRename\?\.restored/u);
});

test('会話分岐は表示・非表示で同じ検査を使用する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectConversationBranch\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(main, /!result\.conversationBranch\?\.branchCreated/u);
});

const smokeRunner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');

test('GUI smoke は空のプロジェクト環境で保存済みモデルの起動読込を独立検証する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('runGuiColdStartSmoke'));
  assert.ok(main.includes('coldStartSavedModelVerified'));
  assert.ok(smokeRunner.includes('--ataraxia-cold-start-smoke'));
  assert.ok(smokeRunner.includes('coldStartSavedModelVerified'));
});

test('GUI cold-start smoke は実再起動の引数保持と終了確認を要求する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('cold-start-relaunch-result.json'));
  assert.match(main, /const restartApplication = createElectronRestart\(app,/u);
  assert.match(main, /parameters\.dispatchEvent\(new Event\('input'/u);
  assert.match(main, /querySelector\('#startup-parameter-save'\)\.click\(\)/u);
  const coldStart = main.slice(main.indexOf('async function runGuiColdStartSmoke'), main.indexOf('async function runGuiLocaleSmoke'));
  assert.match(coldStart, /startup-parameter-save'\)\.click\(\)/u);
  assert.doesNotMatch(coldStart, /settings-change-review\[open\]/u,
    '再起動を伴う設定の直接保存に確認画面を要求しない');
  assert.ok(smokeRunner.includes('coldRelaunchExited'));
  assert.ok(smokeRunner.includes('coldStartRelaunchVerified'));
});

test('KoboldCpp起動引数のGUI保存は実再起動後の表示と保存値で確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('coldStartStartupParametersVerified'));
  assert.ok(smokeRunner.includes('coldStartStartupParametersVerified'));
  assert.ok(main.includes("name: 'synthetic-restart-check'"));
});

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
  assert.match(inspectEmojiPickerOperations.toString(), /\(mask\.maskImage \|\| mask\.webkitMaskImage \|\| ''\)\.includes\('emoji-picker\.svg'\)/u,
    'shared SVG mask iconの外観に合わせてemoji iconの読込を判定してください');
  assert.match(main, /targetKind: targetKind\(element\)/u,
    'native Tab移動先を利用者文字列なしの安定カテゴリで診断してください');
  assert.match(main, /composerGrouping: \{ passed:[\s\S]*?verticallySeparated:[\s\S]*?childPresence:/u,
    '会話補助操作群の親子関係と実測レイアウトを失敗証跡へ保存してください');
  assert.match(main, /layoutSamples\.filter\(\(sample\) => !sample\.name\.endsWith\('-settings'\)\s*&& sample\.elements\.conversationPanel\?\.visible === true\)/u,
    '非表示になっている別画面のlayout sampleを会話操作群の合否判定へ混入させないでください');
});

test('Chromium dialog audit opens hidden dialogs visibly and restores their original hidden state', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const audit = await readFile(new URL('../../src/electron/gui-smoke-dialog-accessibility.js', import.meta.url), 'utf8');
  assert.match(main, /captureGuiDialogAccessibilityAudit\(mainWindow\.webContents/u,
    '表示版と非表示版は共有ダイアログ監査を使用してください');
  assert.match(main, /assessGuiDialogAccessibilityAudit\(result\.dialogAccessibilityAudit, 'cancel'\)/u,
    '非表示版でも全ダイアログの監査結果を必須にしてください');
  assert.match(audit, /const hiddenBefore = dialog\.hidden[\s\S]*?dialog\.hidden = false[\s\S]*?dialog\.showModal\(\)/u,
    'hiddenなdialogも表示可能な状態でAXツリーを取得してください');
  assert.match(audit, /dialog\.close\(\)[\s\S]*?dialog\.hidden = \$\{JSON\.stringify\(hiddenBefore\)\}/u,
    '監査後はdialogのhidden状態を元に戻してください');
  const zoomStart = main.indexOf('const originalDialogProbeBounds =');
  const zoomEnd = main.indexOf('if (zoomedDialogProbe.viewport.width', zoomStart);
  const zoomProbe = main.slice(zoomStart, zoomEnd);
  assert.match(zoomProbe, /const hiddenBefore = dialog\.hidden[\s\S]*?dialog\.hidden = false[\s\S]*?finally \{[\s\S]*?dialog\.hidden = hiddenBefore/u,
    '高倍率dialog検査もhiddenを解除して開き、各dialog終了後に状態を復元してください');
});

test('GUI smokeの会話可視性4操作を最終結果へ転記し必須checkに含める', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  for (const name of ['requestContextExcluded', 'requestContextRestored', 'reportContextExcluded', 'reportContextRestored']) {
    assert.match(main, new RegExp(`${name}: conversationResult\\.${name}`, 'u'), `${name}を最終結果へ転記してください`);
    assert.match(report, new RegExp(`result\\.${name} === true`, 'u'), `${name}を必須GUI smoke checkに含めてください`);
  }
});

test('GUI smokeは会話項目の右クリックからuser queryを編集・保存・復元して回答履歴を照合する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const savedForRegeneration');
  const end = main.indexOf('return {', main.indexOf('const conversationQueryEditOperation =', start));
  const flow = inspectConversationQueryEdit.toString() + main.slice(start, end);
  assert.match(main, /inspectConversationQueryEdit\.toString\(\)/u);
  assert.ok(flow.includes("entry.dataset.tokenCountBody === from"),
    '会話Rendererがli自身に設定する本文属性から対象依頼を検索してください');
  assert.ok(flow.includes("target?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }))")
    && flow.includes("owner?.querySelector('[data-conversation-entry-context-menu=\"true\"] [data-edit-conversation-query=\"true\"]')"),
    '実際の会話項目から右クリックmenuを開いて編集操作を選んでください');
  assert.ok(flow.includes('GUI smoke conversation query operations'),
    '会話編集・再生成の各操作段階を停止時にも安全な証跡へ出してください');
  assert.ok(flow.includes("document.querySelector('.conversation-query-edit-dialog[open]')")
    && flow.includes("dialog?.querySelector('textarea.ui-textarea')"),
    '編集dialogが表示され既存本文が入力欄に読み込まれることを検査してください');
  assert.ok(flow.includes('window.ataraxia.conversation.get(') && flow.includes('conversationQueryEditOperation'),
    '保存後のIPC読戻しと元本文への復元をGUI smoke結果へ含めてください');
  assert.ok(flow.includes('editedCandidateSwitch') && flow.includes('await selectWhileEdited('),
    '依頼編集後の候補往復を実際の画面操作で確認してください');
  assert.ok(/conversationQueryEditOperation:\s*conversationResult\.conversationQueryEditOperation === true/u.test(main),
    '会話編集GUI操作を必須checkにしてください');
});

test('GUI smokeは最新依頼のコンテキスト操作から再生成し同じ依頼IDと候補履歴を維持する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /gui-smoke-regeneration-snapshot-check'[\s\S]{0,350}snapshotFound:[\s\S]{0,200}revisionMatches/u,
    'GUI再生成の拒否時はsnapshot有無とrevision照合だけを機微値なしで記録してください');
  const start = main.indexOf('const { regenerationMenuShown');
  const end = main.indexOf("console.log('GUI smoke conversation query operations", start);
  const flow = inspectConversationRegeneration.toString() + main.slice(start, end);
  assert.match(main, /inspectConversationRegeneration\.toString\(\)/u);
  assert.ok(flow.includes('button.textContent === messages.gui_regenerate_latest_request')
    && main.includes('conversationCheckTranslations(uiMessages)')
    && flow.includes("new MouseEvent('contextmenu'"), '実会話の右クリックメニューから再生成を選ぶ');
  assert.ok(flow.includes("waitForBusy('true', 3000)")
    && flow.includes("waitForBusy('false', 15000)") && flow.includes("attributeFilter: ['aria-busy']"), '再生成の開始と完了を画面状態で待つ');
  assert.ok(flow.includes('targetIsLatest: editQueryIndex === regenerationLatestQueryIndex')
    && flow.includes('candidateHasSnapshotRevision: Number.isSafeInteger(regenerationActiveCandidate?.snapshot_revision)'),
  '再生成メニューが出ないときは最新依頼・完了状態・復帰snapshotの前提を区別して記録する');
  assert.ok(flow.includes('regeneratedEntry?.entry_id === regenerationEntry?.entry_id')
    && flow.includes('=== priorCandidateIds.length + 1')
    && flow.includes('priorCandidateIds.every((candidateId)')
    && flow.includes('!priorCandidateIds.includes(regeneratedEntry.active_candidate_id)')
    && flow.includes('data-regenerate-answer') && flow.includes('borderTopWidth'), '同一依頼IDと全候補を保ち新しい候補を選択する');
  assert.match(main, /conversationQueryRegenerationOperation: conversationResult\.conversationQueryRegenerationOperation === true/u,
    'GUI再生成を必須smoke結果に含める');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.match(report, /conversationQueryRegeneration: result\.conversationQueryRegenerationOperation === true/u,
    'レポートにも再生成の実操作証跡を含める');
});

test('GUI smokeの依頼編集が失敗しても後続結果集計で例外を起こさない', async () => {
  const before = { entries: [{ kind: 'user_query', turn_status: 'completed', body: '合成依頼',
    active_candidate_id: 'candidate-a', response_candidates: [{ id: 'candidate-a', manifest: 'synthetic', snapshot_revision: 1 }] }] };
  let reads = 0;
  const inspect = runInNewContext(`(${inspectConversationQueryEdit.toString()})`, {
    window: { ataraxia: { conversation: { get: async () => { reads++; return before; } } } },
    document: { querySelectorAll: () => [], querySelector: () => null },
    MouseEvent: class {},
  });
  const result = await inspect('Synthetic', 'session-a', async (predicate) => Boolean(predicate()));
  assert.equal(result.editQueryIndex, 0);
  assert.equal(result.editQuerySaved.saved, false);
  assert.equal(result.editQueryRestored.saved, false);
  assert.equal(result.editQueryRestored.conversation, before);
  assert.equal(reads, 1);
});

test('GUI smokeの編集対象は有効なsnapshotを持つ最新完了依頼に限る', async () => {
  const candidate = { id: 'a', manifest: 'synthetic', snapshot_revision: 1 };
  const entry = (overrides = {}) => ({ kind: 'user_query', turn_status: 'completed', body: '合成依頼',
    active_candidate_id: 'a', response_candidates: [candidate], ...overrides });
  const invalid = [entry({ turn_status: 'running' }), entry({ kind: 'assistant_report' }),
    entry({ response_candidates: [{ ...candidate, snapshot_revision: null }] }),
    entry({ response_candidates: [{ ...candidate, manifest: null }] })];
  let entries = [entry(), entry(), ...invalid];
  let queries = 0;
  const inspect = runInNewContext(`(${inspectConversationQueryEdit.toString()})`, {
    window: { ataraxia: { conversation: { get: async () => ({ entries }) } } },
    document: { querySelectorAll: () => { queries++; return []; }, querySelector: () => null },
  });
  assert.equal((await inspect('Synthetic', 'session-a', async (predicate) => Boolean(predicate()))).editQueryIndex, 1);
  entries = invalid;
  const beforeQueries = queries;
  assert.equal((await inspect('Synthetic', 'session-a', async (predicate) => Boolean(predicate()))).editQueryIndex, -1);
  assert.equal(queries, beforeQueries);
});

test('GUI smokeは通常Workflowへ渡した選択メディアの保存・表示・role到達を確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const conversationStart = main.indexOf('const conversationResult = await mainWindow.webContents.executeJavaScript');
  const conversationEnd = main.indexOf("console.log('GUI smoke Session hover preview stage: locating target')", conversationStart);
  const conversationSmoke = main.slice(conversationStart, conversationEnd);
  for (const name of ['workspaceMediaSelected', 'workspaceMediaPersisted', 'workspaceMediaRendered',
    'workspaceMediaComposerCleared', 'workspaceMediaReachedRole']) {
    assert.match(main, new RegExp(`${name}: conversationResult\\.${name}`, 'u'), `${name}を最終結果へ転記してください`);
    assert.match(smokeRunner, new RegExp(`${name}: result\\.${name}`, 'u'), `${name}をスモーク証跡へ保存してください`);
  }
  assert.match(main, /workspaceMedia\.some\(\(media\) => media\.path === 'media-smoke\.png'[\s\S]{0,240}media\.byte_length > 0/u,
    '合成roleの入力からメディアbyte payloadの到達を検査してください');
  assert.match(conversationSmoke, /#conversation-attachment-pick[\s\S]{0,1200}media-smoke\.wav[\s\S]{0,600}data-remove-workspace-media-path/u,
    '通常GUI smokeでも表示中の音声選択を操作して添付を解除してください');
  assert.doesNotMatch(main, /workspaceMediaReachedRole:\s*\$\{guiSmokeWorkspaceMediaObserved\}/u,
    'role処理前にRenderer scriptへメディア到達状態を固定しないでください');
  assert.match(main, /const conversationResult = await mainWindow\.webContents\.executeJavaScript\([\s\S]*?\)\(\)`(?:,\s*true)?\);\s*(?:if \(!conversationResult\.saved\) throw new Error\([^\r\n]*\);\s*)?conversationResult\.workspaceMediaReachedRole = guiSmokeWorkspaceMediaObserved;/u,
    'RendererのWorkflow実行完了後にmain-processのrole到達観測を結果へ転記してください');
});

test('英語ロケールsmokeは表示中の画像・音声選択を操作し非同期busy状態を観測する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('async function runGuiLocaleSmoke()');
  const end = main.indexOf('\nasync function ', start + 1);
  const localeSmoke = main.slice(start, end);
  assert.match(localeSmoke, /#conversation-attachment-pick[\s\S]*?click\(\)[\s\S]*?media-smoke\.png[\s\S]*?media-smoke\.wav[\s\S]*?data-remove-workspace-media-path/u,
    '英語ロケールでも画像と音声をPickerから選んで添付を解除してください');
  assert.match(localeSmoke, /const searchBusyWhilePending = await waitFor\([\s\S]*?aria-busy/u,
    '検索busy状態は入力イベント直後ではなく非同期遷移を待って観測してください');
});

test('GUI smokeはProject既定プロフィールdialogが初期状態で非表示なことを実画面で検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const projectProfileReadyDeadline');
  const end = main.indexOf('const projectProfileSelect =', start);
  assert.ok(start >= 0 && end > start, 'Projectプロフィール操作の前後を特定してください');
  const operation = main.slice(start, end);
  assert.match(operation, /projectProfileInitiallyHidden/u,
    'Profile dialogを開く操作前の非表示状態を実測してください');
  assert.match(operation, /querySelectorAll\('\.project-agent-profile-dialog'\)[\s\S]{0,260}getComputedStyle\(dialog\)\.display\s*===\s*'none'/u,
    'closed dialogの実際のdisplay値を確認してください');
  assert.match(main, /projectAgentProfileInitiallyHidden:\s*sessionResult\.projectAgentProfileInitiallyHidden/u,
    '初期非表示の実測結果をGUI smokeの最終結果へ転記してください');
  assert.match(main, /projectAgentProfileInitiallyHidden:\s*checks\.projectAgentProfileInitiallyHidden/u,
    '初期非表示を必須boolean checkとして評価してください');
  assert.match(smokeRunner, /projectAgentProfileInitiallyHidden:\s*result\.projectAgentProfileInitiallyHidden/u,
    'プロフィールdialogの初期非表示実測を証拠JSONへ保存してください');
});

test('GUI smoke証拠JSONに未操作コントロールの状態別一覧を保存する', () => {
  assert.match(smokeRunner, /operationCoverage:\s*result\s*\?\s*createGuiSmokeSummary\(result\)\.operationCoverage\s*:\s*null/u);
  assert.match(smokeRunner, /crossLocaleOperationCoverage:\s*result\s*\?\s*createGuiSmokeSummary\(result\)\.crossLocaleOperationCoverage\s*:\s*null/u,
    'Main/English双方の操作イベントを安定コントロールIDで照合してください');
  assert.match(smokeRunner, /englishLocaleOperationCoverage:\s*result\?\.englishLocaleSmoke\?\.operationCoverage/u,
    '再読込後の英語Renderer操作台帳も同じsmoke証拠へ記録してください');
});

test('Markdown GUI gateは意味リストと全項目の親子関係を受入れ条件にする', async () => {
  const main = await readFile(new URL('../../src/electron/gui-smoke-markdown.js', import.meta.url), 'utf8');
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
  const main = await readFile(new URL('../../src/electron/gui-smoke-markdown.js', import.meta.url), 'utf8');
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
  const main = await readFile(new URL('../../src/electron/gui-smoke-markdown.js', import.meta.url), 'utf8');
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
  assert.match(runner, /englishLocaleSmoke\?\.operationCoverage\?\.unverifiedVisibleEnabledControlCount\s*!==\s*0/u,
    'English GUIで表示・有効な操作要素が未確認ならpassに含めないでください');
  assert.match(runner, /result\.operationCoverage\?\.controls/u,
    'source診断は集計後ではなく生control ledgerからgap IDを特定してください');
  assert.match(runner, /englishLocaleSmoke\?\.operationCoverage\?\.unverifiedVisibleEnabledControlCount/u,
    'Englishで利用可能な全表示controlが確認済みか確認してください');
  assert.match(runner, /crossLocaleCoverage\?\.unverifiedInteractiveStableControlCount/u,
    '言語間で対応付いた未操作かつ状態未確認のinteractive controlを受け入れないでください');
  assert.match(runner, /crossLocaleCoverage\?\.unverifiedUnkeyedControlCount/u,
    '状態確認も操作もない安定IDのないcontrolを受け入れないでください');
  assert.match(runner, /crossLocaleCoverage\?\.ambiguousStableKeyCount\s*!==\s*0/u,
    '複数controlへ衝突したstable keyを受け入れないでください');
});

test('GUI smokeは動的なProjectアコーディオンを実クリックして展開状態を往復確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const operation = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  assert.match(main, /inspectProjectAccordion\.toString\(\)/u);
  assert.match(operation, /accordion\.click\(\);[\s\S]{0,160}accordion\.getAttribute\('aria-expanded'\) !== original/u,
    '最後に残った動的accordionを実際に開閉して、操作ledgerを記録してください');
});

test('cross-locale operation ledgerは動的emojiと固定media checkboxをstable IDで対応付ける', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const audit = await readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8');
  assert.match(main.slice(main.indexOf('async function runGuiLocaleSmoke()')), /installGuiSmokeOperationAudit\.toString\(\)/u);
  const keyDeclarations = [...audit
    .matchAll(/const stableKeyFor\s*=\s*\(element\)([\s\S]{0,800}?);/gu)];
  assert.equal(keyDeclarations.length, 1);
  for (const [, implementation] of keyDeclarations) {
    assert.match(implementation, /element\.matches\('button\[data-emoji\]'\)[\s\S]{0,180}emoji:/u);
    assert.match(implementation, /element\.matches\('#model-profile-media-types input\[type="checkbox"\]'\)[\s\S]{0,180}model-profile-media:/u);
  }
});

test('Electron GUI smoke uses a bounded deadline and terminates its child', () => {
  assert.match(smokeRunner, /const guiSmokeOverallTimeoutMs = 220_000/u,
    '全設定配置の明示監査を含む内部期限を220秒に制限してください');
  assert.match(smokeRunner, /child\.kill\(\);\s*reject\(new Error\(`Electron GUI smoke exceeded \$\{guiSmokeOverallTimeoutMs \/ 1000\} seconds/u,
    '上限を超えたらElectron childを停止し診断付きで失敗させてください');
  assert.match(smokeRunner, /ATARAXIA_GUI_SMOKE_TRACE:\s*'1'/u,
    '失敗時に最後のGUI段階を把握できるよう必ず段階ログを有効にしてください');
});

test('English locale Renderer has a bounded deadline that allows the full packaged interaction flow', () => {
  assert.match(smokeRunner, /if \(localeTimedOut\) return;/u,
    '時間切れ後のexitで診断付き失敗が上書きされないようにしてください');
  assert.match(smokeRunner, /process\.stderr\.write\(.*localeStages/u,
    '英語検証の時間切れ段階を親プロセスへ伝えてください');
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
  const main = await readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8');
  assert.match(main, /const operationEvents = new Set\(\['click', 'input', 'change'\]\)/u);
  assert.match(main, /control\.events\.some\(\(event\) => operationEvents\.has\(event\)\)/u);
  assert.match(main, /'summary:'\s*\+\s*\(element\.closest\('details'\)\?\.id\s*\|\|\s*'unidentified'\)/u,
    'anonymous summaryは親details IDを使い、UI表示名を識別子へ複製しないでください');
  assert.doesNotMatch(main, /getAttribute\('aria-label'\)\s*\|\|\s*\(element\.tagName/u,
    '操作台帳へSession名などの表示名を入れないでください');
});

test('read-only表示検証は操作eventと分け、passした安定assertionだけを台帳へ記録する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const audit = await readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8');
  assert.match(main, /installGuiSmokeOperationAudit\.toString\(\)/u);
  assert.match(audit, /window\.__ataraxiaGuiSmokeMarkInspected\s*=\s*\(selector, assertionId, passed\)/u);
  assert.match(audit, /passed\s*!==\s*true[\s\S]{0,180}throw new Error\('GUI smoke inspection/u);
  for (const id of ['mcp-resource-preview-readonly-content', 'mcp-prompt-preview-readonly-content']) {
    assert.ok(main.includes(`window.__ataraxiaGuiSmokeMarkInspected(resourcePreview, '${id}', mcpResource`)
      || main.includes(`window.__ataraxiaGuiSmokeMarkInspected(promptPreview, '${id}', mcpPrompt`)
      || main.includes(`window.__ataraxiaGuiSmokeMarkInspected(localeResourcePreview, '${id}', localeResource`)
      || main.includes(`window.__ataraxiaGuiSmokeMarkInspected(localePromptPreview, '${id}', localePrompt`),
    `実GUI上の確認済みread-only controlへ${id}を付けてください`);
  }
  const conversationChecks = await readFile(new URL('../../src/electron/gui-smoke-conversation-checks.js', import.meta.url), 'utf8');
  assert.match(conversationChecks, /if \(readOnlyContent && completionRecorded\) \{[\s\S]{0,180}__ataraxiaGuiSmokeMarkInspected\?\.\(output, 'prompt-inspection-output-readonly-content', true\)/u,
    'Prompt Inspection本文を実表示・読取専用・Completion内容まで確認した後にinspection済みとして記録してください');
  assert.ok((main.match(/inspectPromptInspection\.toString\(\)/gu) ?? []).length >= 2);
});

test('未操作要素は非表示・切離しの理由をMainとEnglish Rendererの両方で報告する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const localeStart = main.indexOf('async function runGuiLocaleSmoke()');
  assert.ok(localeStart >= 0);
  const mainTracker = await readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8');
  assert.match(main.slice(0, localeStart), /installGuiSmokeOperationAudit\.toString\(\)/u);
  const localeTracker = mainTracker;
  assert.match(main.slice(localeStart), /installGuiSmokeOperationAudit\.toString\(\)/u);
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
    assert.match(source, /state:\s*connected\s*\?\s*state\s*:\s*'detached'/u);
    assert.match(source, /operationState:\s*snapshots\.get\(element\)\.state/u,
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
  const probe = await readFile(new URL('../../src/electron/gui-smoke-keyboard-shortcuts.js', import.meta.url), 'utf8');
  assert.match(main, /englishMenu \? 'Help' : 'ヘルプ'[\s\S]{0,450}id: 'keyboard-shortcuts'[\s\S]{0,220}webContents\.send\('ataraxia:menu:keyboard-shortcuts'\)/u);
  assert.match(main, /inspectKeyboardShortcutsDialog\.toString\(\)/u);
  assert.match(probe, /const close = document\.querySelector\('#keyboard-shortcuts-close'\);[\s\S]{0,100}close\?\.click\(\)/u);
  assert.match(probe, /dialog\.open && dialog\.matches\(':modal'\)/u);
});

test('モーダルのツールチップ検査は表示・非表示で共有し、属性を復元する', async () => {
  const { inspectModalTooltip } = await import('../../src/electron/gui-smoke-keyboard-shortcuts.js');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const probe = await readFile(new URL('../../src/electron/gui-smoke-keyboard-shortcuts.js', import.meta.url), 'utf8');
  assert.equal([...main.matchAll(/inspectModalTooltip\.toString\(\)/gu)].length, 2);
  assert.match(probe, /dialog\.showModal\(\)[\s\S]*?trigger\.click\(\)/u);
  const originalDocument = globalThis.document;
  const originalPointerEvent = globalThis.PointerEvent;
  let open = false;
  let topLayer = false;
  let tooltipText = '';
  const attributes = new Map([['data-tooltip', 'Original help']]);
  const tooltip = { get hidden() { return !topLayer; }, matches: () => topLayer,
    get textContent() { return tooltipText; }, getBoundingClientRect: () => ({ width: 120 }) };
  let closeClicks = 0;
  const trigger = { click() { closeClicks += 1; open = false; }, getAttribute: (key) => attributes.get(key) ?? null,
    setAttribute: (key, value) => attributes.set(key, value), removeAttribute: (key) => attributes.delete(key),
    dispatchEvent(event) { topLayer = event.type === 'pointerover'; tooltipText = attributes.get('data-tooltip'); },
    dataset: { set tooltip(value) { attributes.set('data-tooltip', value); } } };
  const dialog = { get open() { return open; }, showModal() { open = true; }, close() { open = false; },
    matches: () => open, contains: (element) => element === tooltip, querySelector: () => trigger };
  try {
    globalThis.PointerEvent = class { constructor(type) { this.type = type; } };
    globalThis.document = { querySelector: (selector) => selector === '#keyboard-shortcuts-dialog' ? dialog : tooltip };
    assert.deepEqual(await inspectModalTooltip(), { modalTooltipTopLayer: true, modalTooltipRestored: true, dialogOperated: true });
    assert.equal(attributes.get('data-tooltip'), 'Original help');
    assert.equal(open, false);
    assert.equal(closeClicks, 1);
  } finally {
    globalThis.document = originalDocument;
    globalThis.PointerEvent = originalPointerEvent;
  }
});

test('セッション検索の案内は表示・非表示で同じ内容と属性復元を検査する', async () => {
  const { inspectSessionSearchTooltip } = await import('../../src/electron/gui-smoke-tooltip.js');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.equal([...main.matchAll(/inspectSessionSearchTooltip\.toString\(\)/gu)].length, 2);
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalPointerEvent = globalThis.PointerEvent;
  let hidden = true;
  let description = 'existing-help';
  const trigger = { getAttribute: () => description, dispatchEvent(event) {
    hidden = event.type === 'pointerout';
    description = hidden ? 'existing-help' : 'existing-help shared-tooltip';
  } };
  const tooltip = { get hidden() { return hidden; }, textContent: '検索構文 · Ctrl+K' };
  try {
    globalThis.PointerEvent = class { constructor(type) { this.type = type; } };
    globalThis.document = { querySelector: (selector) => selector === '#project-session-search' ? trigger : tooltip };
    globalThis.window = { ataraxia: { ui: { getLocale: async () => ({ targetLocale: { gui_search_syntax: '検索構文' } }) } } };
    assert.deepEqual(await inspectSessionSearchTooltip(), { shown: true, restored: true, text: '検索構文 · Ctrl+K' });
    assert.equal(description, 'existing-help');
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    globalThis.PointerEvent = originalPointerEvent;
  }
});

test('キーボードのツールチップ保持と解除を表示・非表示の両方で検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const helper = await readFile(new URL('../../src/electron/gui-smoke-tooltip.js', import.meta.url), 'utf8');
  assert.match(helper, /trigger\.focus\(\)/u);
  assert.match(helper, /'pointerout'/u);
  assert.match(helper, /trigger\.blur\(\)/u);
  assert.equal([...main.matchAll(/inspectKeyboardTooltip\.toString\(\)/gu)].length, 2);
  assert.match(main, /&& keyboardTooltipOperated/u);
  assert.match(main, /!result\.keyboardTooltipOperated\?\.passed/u);
});

test('GUI smokeのフォーム入力はvalue代入で止めず、実入力イベントを経由する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const audit = await readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8');
  assert.match(audit, /window\.__ataraxiaGuiSmokeSetValue\s*=\s*\(selector,\s*value\)/u);
  assert.match(audit, /control\.dispatchEvent\(new Event\(control instanceof HTMLSelectElement \? 'change' : 'input'/u);
  assert.match(audit, /window\.__ataraxiaGuiSmokeSetChecked\s*=\s*\(selector,\s*checked\)/u);
  for (const selector of [
    '#session-tags-input', '#personal-memory-search-path', '#personal-memory-search-type',
    '#personal-memory-search-query',
    '#prompt-component-import-json', '#msty-import-json',
    '#personal-memory-catalog-json', '#agent-profile-catalog-json', '#command-policy-json',
    '#prompt-version-name', '#agent-profile-import-json']) {
    assert.ok(main.includes(`window.__ataraxiaGuiSmokeSetValue('${selector}',`), `${selector} must receive a bubbling UI input event`);
  }
  const temporaryChecks = await readFile(new URL('../../src/electron/gui-smoke-temporary-chat.js', import.meta.url), 'utf8');
  assert.ok(temporaryChecks.includes("setValue('#conversation-request',"));
  assert.ok(temporaryChecks.includes("setValue('#conversation-request', 'Branched session follow-up')"));
  const translationChecks = await readFile(new URL('../../src/electron/gui-smoke-message-translation.js', import.meta.url), 'utf8');
  assert.ok(translationChecks.includes("setValue('#message-translation-language',"));
  assert.match(translationChecks, /input\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  const refinementChecks = await readFile(new URL('../../src/electron/gui-smoke-response-refinement.js', import.meta.url), 'utf8');
  for (const selector of ['#response-refinement-instruction', '#response-refinement-text']) {
    assert.ok(refinementChecks.includes(`setValue('${selector}',`));
  }
  assert.match(refinementChecks, /control\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  const projectChecks = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  assert.match(projectChecks, /input\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  assert.match(projectChecks, /catalog\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  const modelChecks = await readFile(new URL('../../src/electron/gui-smoke-model-parameters.js', import.meta.url), 'utf8');
  const presetChecks = await readFile(new URL('../../src/electron/gui-smoke-model-presets.js', import.meta.url), 'utf8');
  const profileChecks = await readFile(new URL('../../src/electron/gui-smoke-model-profiles.js', import.meta.url), 'utf8');
  const mcpChecks = await readFile(new URL('../../src/electron/gui-smoke-mcp-resources.js', import.meta.url), 'utf8');
  const toolChecks = await readFile(new URL('../../src/electron/gui-smoke-mcp-tools.js', import.meta.url), 'utf8');
  const bearerChecks = await readFile(new URL('../../src/electron/gui-smoke-mcp-bearer.js', import.meta.url), 'utf8');
  assert.match(bearerChecks, /input\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  const oauthChecks = await readFile(new URL('../../src/electron/gui-smoke-mcp-oauth.js', import.meta.url), 'utf8');
  for (const selector of ['#mcp-oauth-client-id', '#mcp-oauth-scopes']) assert.ok(oauthChecks.includes(selector));
  assert.match(oauthChecks, /control\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  for (const selector of ['#mcp-settings-json', '#mcp-tool-arguments']) assert.ok(toolChecks.includes(`setValue('${selector}',`));
  assert.match(toolChecks, /control\.dispatchEvent\(new Event\(control instanceof HTMLSelectElement \? 'change' : 'input'/u);
  assert.match(mcpChecks, /setValue\('#mcp-prompt-arguments',/u);
  assert.match(mcpChecks, /control\.dispatchEvent\(new Event\(control instanceof HTMLSelectElement \? 'change' : 'input'/u);
  assert.match(profileChecks, /setValue\('#model-profile-token-path',/u);
  assert.match(profileChecks, /control\.dispatchEvent\(new Event\(control instanceof HTMLSelectElement \? 'change' : 'input'/u);
  assert.match(presetChecks, /setValue\('#model-parameter-preset-name',/u);
  assert.match(presetChecks, /control\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  assert.match(main, /inspectModelParameterMirror\.toString\(\)/u);
  assert.match(modelChecks, /field\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  assert.match(modelChecks, /thinking\.dispatchEvent\(new Event\('change', \{ bubbles: true \}\)\)/u);
  for (const name of ['max_tokens', 'temperature', 'stop']) assert.ok(modelChecks.includes("'" + name + "'") || modelChecks.includes(name + ':'));
  const webChecks = await readFile(new URL('../../src/electron/gui-smoke-web-research.js', import.meta.url), 'utf8');
  assert.ok(webChecks.includes("setChecked('#web-search-enabled',"));
  for (const selector of ['#web-search-endpoint', '#web-search-maximum-results']) assert.ok(webChecks.includes(`setValue('${selector}',`));
  assert.match(webChecks, /control\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  const localeSmoke = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeSmoke, /installGuiSmokeOperationAudit\.toString\(\)/u);
  assert.match(audit, /window\.__ataraxiaGuiSmokeSetValue\s*=\s*\(selector,\s*value\)/u,
    '別Renderer processで実行するEnglish smokeにも値変更helperを定義してください');
  assert.match(localeSmoke, /window\.__ataraxiaGuiSmokeSetValue\(localeProfileName,/u);
  assert.match(localeSmoke, /window\.__ataraxiaGuiSmokeSetValue\(localePromptArguments,/u);
});

test('GUI smokeはprofile編集選択と画像能力を実際に変更・保存して読み戻す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = await readFile(new URL('../../src/electron/gui-smoke-model-profiles.js', import.meta.url), 'utf8');
  assert.match(main, /inspectModelProfileManagement\.toString\(\)/u);
  assert.match(flow, /setValue\(managerSelect,\s*alternateProfile\.id\)/u,
    '別profileを選択し、編集内容が切り替わる実change経路を通してください');
  assert.match(flow, /setValue\(managerSelect,\s*profileId\)/u,
    '作成profileを再選択し、保存対象が戻ることを確認してください');
  assert.match(flow, /setChecked\('#model-profile-media-types input\[value="image"\]',\s*true\)/u,
    '画像能力checkboxを操作してください');
  assert.match(flow, /profileCreated\s*=\s*[^;]*mediaImage\.checked/u,
    '画像能力の選択をフォーム検証へ含めてください');
  assert.match(flow, /modelProfileMediaTypesRoundTrip\s*=\s*createdProfile\?\.input_media_types\?\.includes\('audio'\)[\s\S]{0,90}createdProfile\?\.input_media_types\?\.includes\('image'\)/u,
    '画像能力がprofile保存後の設定へ反映されたことを確認してください');
});

test('MCP resource/prompt smokeはclose buttonで取消し、draftとfocusを保ってから通常経路を続ける', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = await readFile(new URL('../../src/electron/gui-smoke-mcp-resources.js', import.meta.url), 'utf8');
  assert.match(main, /inspectMcpResourcePrompt\.toString\(\)/u);
  assert.match(flow, /mcpSettingsPanel\.hidden\)\s*mcpSettingsToggle\.click\(\)[\s\S]{0,1400}mcpSettingsDetailsOpened/u,
    'MCP操作前に設定画面へ移動し、常時表示の設定を確認してください');
  assert.match(flow, /resourceOpenButton\.focus\(\);\s*const resourceOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*resourceOpenButton;[\s\S]{0,1800}?resourceOpenButton\.click\(\)/u,
    'resource dialogは起動buttonにfocusしてから開いてください');
  assert.match(flow, /resourceOpenButton\.focus\(\);\s*const resourceOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*resourceOpenButton/u,
    'resource dialogを開く前に起動buttonが表示されfocus可能であることを確認してください');
  assert.match(flow, /await waitUntil\(\(\) => document\.activeElement === resourceOpenButton, resourceFocusDeadline\)/u,
    'resource取消後にnative focus復帰まで待ってください');
  assert.match(flow, /promptOpenButton\.focus\(\);\s*const promptOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*promptOpenButton;[\s\S]{0,1800}?promptOpenButton\.click\(\)/u,
    'prompt dialogは起動buttonにfocusしてから開いてください');
  assert.match(flow, /promptOpenButton\.focus\(\);\s*const promptOpenerFocusedBeforeOpen\s*=\s*document\.activeElement\s*===\s*promptOpenButton/u,
    'prompt dialogを開く前に起動buttonが表示されfocus可能であることを確認してください');
  assert.match(flow, /await waitUntil\(\(\) => document\.activeElement === promptOpenButton, promptFocusDeadline\)/u,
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
  assert.match(flow, /mcpResourceCancelClosedAndFocusReturned:\s*resourceCancelClosedAndFocusReturned/u);
  assert.match(flow, /mcpPromptCancelClosedAndFocusReturned:\s*promptCancelClosedAndFocusReturned/u);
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

test('Sessionタグのスモークは保存と一覧の再描画の両方を待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const loop = main.slice(main.indexOf('const tagsSaveDeadline'), main.indexOf('const sessionTagsUpdated'));
  assert.match(loop, /!tagsDialog\.open/u);
  assert.match(loop, /row\.textContent\.includes\(\$\{JSON\.stringify\(guiSmokeLiteralMessages\['タグ: \{0\}'\]\.replace\('\{0\}', 'smoke · Review'\)\)\}\)/u);
  assert.match(loop, /JSON\.stringify\(savedSessionTags\)/u);
});

test('Project profile失敗のGUI証拠には実測矩形と操作ごとの到達性を残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /projectProfileLayout:\s*sessionResult\.projectProfileLayout/u);
  assert.match(main, /projectProfilePlacements:\s*sessionResult\.projectProfilePlacements/u);
});

test('実Electron smokeは操作要素ごとのDOM入力イベント到達を証跡へ残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const audit = await readFile(new URL('../../src/electron/gui-smoke-operation-audit.js', import.meta.url), 'utf8');
  assert.match(main, /__ataraxiaGuiSmokeOperationCoverage/u);
  assert.match(audit, /\['click',\s*'focusin',\s*'input',\s*'change'\]/u);
  assert.match(main, /operationCoverage:\s*guiOperationCoverage/u,
    'screen全体の数ではなく対象要素単位のイベント実測を結果へ保存してください');
  assert.match(audit, /unoperatedControlCount/u,
    '実行経路で一度も操作されなかったDOM標的の数を分母付きで報告してください');
  assert.match(audit, /closedDialog\s*=\s*Boolean\(element\.closest\('dialog:not\(\[open\]\)'\)\)/u,
    '閉じたnative dialog内のDOM要素を表示中の操作分母へ含めないでください');
  const lifecycle = await readFile(new URL('../../src/electron/gui-smoke-koboldcpp-lifecycle.js', import.meta.url), 'utf8');
  const lifecycleSource = main + lifecycle;
  for (const stage of ['KoboldCppモデル選択', 'KoboldCpp合成インストール', 'KoboldCpp合成起動', 'KoboldCpp合成停止']) {
    assert.ok(lifecycleSource.includes(`reportGuiSmokeStage('${stage}')`), `停止位置を${stage}単位で特定してください`);
  }
  assert.match(main, /#koboldcpp-open-logs[\s\S]{0,500}#koboldcpp-logs-status/u,
    'GUI smokeで専用log directoryを開く実操作を行い、完了statusを確認してください');
  assert.match(main, /koboldcppLogDirectoryOpened:\s*modelSettingsResult\.logDirectoryOpened\s*&&\s*guiSmokeLogDirectoryOpened/u,
    '信頼済みIPC実行とRenderer完了表示の両方をGUI受入れへ含めてください');
  const webResearch = await readFile(new URL('../../src/electron/gui-smoke-web-research.js', import.meta.url), 'utf8');
  assert.ok(main.includes("document.querySelector('#conversation-composer-tools #web-search-open')") && webResearch.includes("document.querySelector('#conversation-composer-tools #web-search-open')"),
    '参考ツール領域の表示を確認してください');
  const disclosureClicks = main.matchAll(/agentProfileToolsDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/gu);
  assert.ok(!disclosureClicks.next().done && !disclosureClicks.next().done,
    'Agent profile Disclosureを表示するsmokeはsummaryを操作してください');
  const media = await readFile(new URL('../../src/electron/gui-smoke-media.js', import.meta.url), 'utf8');
  assert.ok(main.includes('inspectMediaTools.toString()') && media.includes("document.querySelector('#media-tools-open').click()")
    && media.includes('!mediaDialog?.open'), 'メディアダイアログを開いて検査してください');
});

test('GUI smoke受入失敗は失敗項目の短い一覧を出力する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("console.error('GUI smoke failed checks: ' + Object.keys(failedChecks).join(', '));"),
    '受け入れ失敗時に全診断JSONだけでなく失敗項目名を短く記録してください');
  assert.ok(main.includes("logger.write('gui-smoke-check-failed', createGuiSmokeFailureDiagnostics(diagnostics));")
    && main.includes("console.error('Electron GUI smoke failed checks:', Object.keys(failedChecks).join(', '));"),
    '失敗契約を短く出し、詳細は個人情報を除いたJSONL診断へ記録してください');
  assert.ok(main.includes('const diagnostics = { failedChecks,') && main.includes('displaySettings: {')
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
  assert.match(main, /const settingsSearchResult = await mainWindow\.webContents\.executeJavaScript\(settingsSearchSmokeScript, true\)/u);
  const settingsFlow = await readFile(new URL('../../src/electron/gui-smoke-settings-search.js', import.meta.url), 'utf8');
  assert.match(settingsFlow, /if \(targetIds\.length\) await waitForScrollSettled\(\(\) => \{[\s\S]*?scrollObserved[\s\S]*?settingsSearchPlacements\.push/u,
    'smooth scroll中の中間位置を最終配置と誤認しないでください');
  const selectionWait = main.indexOf('await waitForDom(sessionSelectionReady,');
  const selectionReady = main.indexOf('if (!selectionSettled) throw', selectionWait);
  const focusMeasurement = main.indexOf('const sessionSelectionFocusReturned =', selectionReady);
  const actionDisclosure = main.indexOf('const sessionActionDetails = openSessionActions', selectionReady);
  assert.ok(selectionWait >= 0 && selectionReady > selectionWait && focusMeasurement > selectionReady && focusMeasurement < actionDisclosure,
    'Session選択直後、分類disclosureを開く前のfocus復帰を測定してください');
});

test('Sessionの取込ダイアログとプロフィール操作はDOM状態の通知を待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  for (const [deadline, state] of [
    ['promptImportOpenDeadline', '!promptImportDialog?.open'],
    ['mstySaveDeadline', 'mstyDialog.open'],
    ['profileCancelDeadline', 'profileDialog.open'],
    ['sessionProfileTriggerOpenDeadline', "!sessionProfilePanel.matches(':popover-open')"],
  ]) {
    assert.ok(main.includes(`await waitForDom(() => !(${state}), { timeoutMs: Math.max(1, ${deadline} - Date.now())`));
    assert.ok(!main.includes(`while (Date.now() < ${deadline} &&`));
  }
});

test('連続するプロフィール取込は保存ボタンの再有効化を待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  for (const [start, end] of [
    ['reviewedCardProfiles[0].instructions', 'cardImportSavedDeadline'],
    ['reviewedSkillProfiles[0].instructions', 'skillsImportSavedDeadline'],
  ]) {
    const section = main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));
    assert.match(section, /await waitFor\(\(\) => !document\.querySelector\('#agent-profile-import-save'\)\.disabled\);[\s\S]*?\.click\(\);/u);
  }
});

test('MCP tools一覧の表示判定はServer切替による一覧消去より前に行う', async () => {
  const mcp = await readFile(new URL('../../src/electron/gui-smoke-mcp-tools.js', import.meta.url), 'utf8');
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
  assert.ok(flow.includes('sessionPresetSave = presetPanel?.querySelector(\'button\')'));
  assert.ok(flow.includes('trigger?.focus()'),
    'hover/focusで開くSession submenuはclickではなくfocusして操作可能状態にしてください');
  assert.ok(/while \(Date\.now\(\) < presetLoadDeadline[\s\S]*?presetPanel\?\.matches\(':popover-open'\) && personalSessionPresetOption && !sessionPresetSave\?\.disabled/u.test(flow),
    '非同期loadが操作可能になるまでクリック前に待つこと');
  assert.ok(/data-session-submenu-trigger="model-parameter-preset"[\s\S]{0,500}trigger\?\.focus\(\)/u.test(flow)
    && /presetPanel && !presetPanel\.matches\(':popover-open'\)/u.test(flow),
  'hover/focusで開くmodel preset submenuの表示完了を確認すること');
  assert.ok(flow.includes("project?.querySelectorAll('[data-session-select]')") && flow.includes('.find((item) => item.dataset.sessionId'),
    'プリセット操作は対象Sessionの選択ボタンから同じSession行へ結び付けること');
  assert.ok(flow.includes("const row = button?.closest('li')"));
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
  const main = await readFile(new URL('../../src/electron/gui-smoke-mcp-resources.js', import.meta.url), 'utf8');
  const start = main.indexOf("trace('MCP resourceを表示')");
  const end = main.indexOf('return { passed:', start);
  const flow = main.slice(start, end);
  const stages = ['MCP resource本文を表示', 'MCP resourceを挿入', 'MCP prompt一覧を表示', 'MCP prompt本文を表示', 'MCP promptを挿入'];
  let previous = -1;
  for (const stage of stages) {
    const current = flow.indexOf(`trace('${stage}')`);
    assert.ok(current > previous, `各実操作後の段階を順に記録してください: ${stage}`);
    previous = current;
  }
});

test('Session行の再描画後は現行DOMからクイック依頼管理を取得する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('inspectMcpResourcePrompt.toString()');
  const end = main.indexOf('const mstyButton =', start);
  const flow = main.slice(start, end);
  assert.ok(/const currentProjectRow = document\.querySelector\('#project-list > li\[data-project-name=/u.test(flow),
    '状態更新で差し替わったProject行を現行documentから再取得してください');
  assert.ok(flow.includes('inspectQuickRequestRoundTrip.toString()'));
  const checks = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  assert.ok(checks.includes('document.querySelectorAll(\'dialog[id^="quick-request-manager-"]\')'),
    '共有dialog layerからQuick Request dialogを解決してください');
  assert.ok(checks.includes("await waitFor(() => dialog?.open, 'open')"));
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

test('取り込み回答候補smokeは実際の候補切替と作業状態非復元を受け入れゲートに接続する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const imports = await readFile(new URL('../../src/electron/gui-smoke-conversation-import.js', import.meta.url), 'utf8');
  const start = imports.indexOf('const previousSessionButton =');
  const end = imports.indexOf('const ataraxiaJsonlImportButton', start);
  assert.ok(start >= 0 && end > start);
  const flow = imports.slice(start, end);
  assert.match(flow, /data-select-candidate-id/u);
  assert.match(flow, /aria-pressed/u);
  assert.match(flow, /__ataraxiaGuiSmokeSessionSelections/u);
  assert.match(flow, /conversation\.get/u);
  assert.match(main, /importedCandidateTranscriptOnly:\s*conversationResult\.importedCandidateTranscriptOnly/u);
  assert.match(main, /importedCandidateTranscriptOnly:\s*checks\.importedCandidateTranscriptOnly/u);
});

test('一時・サイドチャットsmokeは保存状態とワークフロー実行数を前後比較する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const preload = await readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8');
  assert.match(preload, /getTemporaryChatBoundary:.*invoke\('ataraxia:gui-smoke:temporary-chat-boundary'/u);
  assert.match(main, /temporaryChatPreservedSessionState: conversationResult\.temporaryChatPreservedSessionState/u);
  assert.match(main, /temporaryChatDidNotStartWorkflow: conversationResult\.temporaryChatDidNotStartWorkflow/u);
  assert.match(main, /ipcMain\.handle\('ataraxia:gui-smoke:temporary-chat-boundary'/u);
});

test('英語GUI smokeは復帰点の確認文と取消を実操作して検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const englishCheckpointOperation =');
  const end = main.indexOf("const referenceToolsOperated =", start);
  assert.ok(start >= 0 && end > start);
  const flow = main.slice(start, end);
  assert.match(flow, /sessions\.list\(smokeProjectName\)[\s\S]*?\.find\(\(session\) => session\.title === 'ZIP imported smoke'\)/u,
    '英語GUIでは合成インポートセッションを一覧の識別情報から選ぶ');
  assert.match(flow, /conversation\.get\(smokeProjectName, checkpointSessionId\)/u,
    '固定した一つの対象に保存済み会話があることを確認する');
  assert.doesNotMatch(flow, /for\s*\(const session of await window\.ataraxia\.sessions\.list\(smokeProjectName\)\)/u,
    '各セッションの会話本文を順番に開く探索を繰り返さない');
  for (const selector of ['#session-snapshot-create', '[data-snapshot-action="restore"]',
    '#session-snapshot-confirm-cancel', '[data-snapshot-action="delete"]', '#session-snapshot-confirm-action']) {
    assert.ok(flow.includes(selector), selector);
  }
  assert.match(main, /&& englishCheckpointOperation/u);
});

test('会話取込smokeは対象プロジェクトの新規セッションを選び本文を表示する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /importedSessionSelectedAndRendered/u);
  assert.match(main, /englishConversationImportLocalized/u);
  assert.match(main, /&& englishConversationImportLocalized/u);
});

test('英語の全設定初期化は独立した合成設定で取消・失敗・再起動まで検証する', async () => {
  const [main, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.match(main, /--ataraxia-config-reset-english-smoke/u);
  assert.match(main, /localizedVerified/u);
  assert.match(main, /status\.textContent === expectedError/u);
  assert.match(main, /settingsSaveFailureVerified: settingsSaveFailureVerified\.verified/u);
  assert.match(runner, /--ataraxia-config-reset-english-smoke/u);
  assert.match(runner, /localizedVerified/u);
  assert.match(runner, /interface_language: 'English'/u);
});


test('行ホバー検証は表示・離脱・透過・フォーカスの不足を拒否する', () => {
  const evidence = { project: { baselineHidden: true, hovered: true, rowChanged: true, childTransparent: true, geometryStable: true,
    actionShown: true, actionTransparent: true, hiddenAfterLeave: true },
  session: { baselineHidden: true, hovered: true, rowChanged: true, childTransparent: true, geometryStable: true, actionShown: true,
    actionTransparent: true, hiddenAfterLeave: true }, focusUnchanged: true };
  assert.equal(assessRowHoverEvidence(evidence), true);
  assert.equal(assessRowHoverEvidence({ ...evidence, focusUnchanged: false }), false);
  assert.equal(assessRowHoverEvidence({ ...evidence, session: { ...evidence.session, hiddenAfterLeave: false } }), false);
  assert.equal(assessRowHoverEvidence({ ...evidence, project: {} }), false);
  assert.equal(assessRowHoverEvidence({ ...evidence, project: { ...evidence.project, geometryStable: false } }), false);
});

test('行ホバーの矩形比較は位置と寸法の変化や測定欠落を拒否する', () => {
  const rect = { x: 10, y: 20, width: 100, height: 30 };
  assert.equal(equalRowHoverRectangles([rect], [{ ...rect }]), true);
  assert.equal(equalRowHoverRectangles([rect], [{ ...rect, x: 13 }]), false);
  assert.equal(equalRowHoverRectangles([rect], [{ ...rect, height: 35 }]), false);
  assert.equal(equalRowHoverRectangles([rect], []), false);
  assert.equal(equalRowHoverRectangles([rect], [{ ...rect, width: NaN }]), false);
});

test('セッションプレビューと共有したホバー標本でも表示・離脱・配置・フォーカスを検査する', () => {
  const rect = [{ x: 1, y: 2, width: 80, height: 30 }];
  const before = { rectangles: rect, hovered: false, actionOpacity: 0, actionPointer: 'none',
    background: 'white', focusUnchanged: true };
  const during = { ...before, hovered: true, hit: true, documentFocused: true, actionOpacity: 1,
    actionPointer: 'auto', actionBackground: 'transparent', childBackground: 'transparent', background: 'gray' };
  const samples = { before, during, after: { ...before } };
  const result = summarizeRowHoverSamples('session', samples);
  assert.equal(result.rowChanged && result.childTransparent && result.geometryStable && result.hiddenAfterLeave && result.focusUnchanged, true);
  assert.equal(summarizeRowHoverSamples('session', { ...samples, after: null }).geometryStable, false);
  assert.equal(summarizeRowHoverSamples('session', { ...samples, during: { ...during, hit: false } }).hovered, false);
});

test('共有したセッション標本がある場合はセッションへ再度ポインターを移動しない', async () => {
  const rect = [{ x: 1, y: 2, width: 80, height: 30 }];
  const before = { rectangles: rect, hovered: false, actionOpacity: 0, actionPointer: 'none',
    background: 'white', focusUnchanged: true };
  const during = { ...before, hovered: true, hit: true, documentFocused: true, actionOpacity: 1,
    actionPointer: 'auto', actionBackground: 'transparent', childBackground: 'transparent', background: 'gray' };
  let hovered = false;
  const inputs = [];
  const contents = {
    async executeJavaScript(script) {
      const options = JSON.parse(script.slice(script.lastIndexOf(')(') + 2, -1));
      assert.equal(options.kind, 'project');
      return { ...(hovered ? during : before), x: 10, y: 10, awayX: 100, awayY: 100 };
    },
    sendInputEvent(event) { inputs.push(event); hovered = event.x === 10; },
  };
  await assert.rejects(inspectRowHover(contents, 'project', 'session', null));
  const evidence = await inspectRowHover(contents, 'project', 'session', { before, during, after: before });
  assert.equal(assessRowHoverEvidence(evidence), true);
  assert.equal(inputs.length, 3);
});

test('行ホバー準備は表示済みならスクロールせず画面外なら表示を待つ', async () => {
  for (const initiallyVisible of [true, false]) {
    let visible = initiallyVisible, scrolls = 0, frames = 0;
    const target = {
      getBoundingClientRect: () => ({ left: 10, top: visible ? 10 : 500, right: 110, bottom: visible ? 40 : 530,
        x: 10, y: visible ? 10 : 500, width: 100, height: 30 }),
      contains: (element) => element === target,
      scrollIntoView(options) { assert.equal(options.behavior, 'instant'); scrolls++; visible = true; },
    };
    const action = { getBoundingClientRect: target.getBoundingClientRect };
    const owner = { ...target, querySelector: (selector) => selector.includes('actions-trigger') ? action : target,
      matches: () => false };
    const project = { dataset: { projectName: 'P' }, contains: () => false,
      querySelector: (selector) => selector.includes('actions-trigger') ? action : selector.includes('project-row') ? owner : target };
    target.matches = () => false;
    const document = { activeElement: null, hasFocus: () => true, querySelectorAll: () => [project],
      elementFromPoint: () => visible ? target : null };
    const read = runInNewContext('(' + readRowHoverState.toString() + ')', { document, window: {}, innerWidth: 300, innerHeight: 200,
      getComputedStyle: () => ({ opacity: '0', pointerEvents: 'none', backgroundColor: 'transparent' }),
      requestAnimationFrame: (callback) => { frames++; return setImmediate(callback); }, cancelAnimationFrame: clearImmediate,
      setTimeout, clearTimeout });
    await read({ kind: 'project', projectName: 'P', prepare: true });
    assert.equal(scrolls, Number(!initiallyVisible));
    assert.equal(frames, Number(!initiallyVisible));
  }
});
import { assessGuiControlStateSamples, summarizeGuiColorContrast } from '../../src/electron/gui-smoke-color-contrast.js';

test('配色検査の失敗要約は対象と比率を残し祖先の大量情報を省く', () => {
  const summary = summarizeGuiColorContrast({ mainView: { controlCount: 1, visibleTextNodeCount: 1,
    failures: [{ id: 'search', ratio: 2, backgroundLayers: ['large'] }], textFailures: [],
    indicatorContrast: { count: 0, failures: [] } } });
  assert.deepEqual(summary.mainView.failures[0].id, 'search');
  assert.equal(summary.mainView.failures[0].ratio, 2);
  assert.equal('backgroundLayers' in summary.mainView.failures[0], false);
});

test('共通タブ描画検査は選択・無効状態の欠落を拒否する', () => {
  const samples = { normal: { visible: true, foreground: 'rgb(1, 2, 3)', background: 'rgb(4, 5, 6)' },
    selected: { visible: true, foreground: 'rgb(7, 8, 9)', background: 'rgb(10, 11, 12)', selected: true },
    disabled: { visible: true, foreground: 'rgb(13, 14, 15)', background: 'rgba(0, 0, 0, 0)', disabled: true } };
  assert.equal(assessGuiControlStateSamples(samples), true);
  assert.equal(assessGuiControlStateSamples({ ...samples, disabled: { ...samples.disabled, disabled: false } }), false);
  assert.equal(assessGuiControlStateSamples({ ...samples, selected: null }), false);
  assert.equal(assessGuiControlStateSamples({ ...samples, selected: { ...samples.selected,
    background: 'color(srgb 0.09 0.09 0.09 / 0.12)' } }), true);
});
import { assessSettingsTabPointerSamples, runSettingsTabPointerThemes, restoreSettingsTabPointer, waitForSettingsTabPointerState } from '../../src/electron/gui-smoke-settings-tab-pointer.js';
import { createSettingsPointerInput } from '../../src/electron/gui-smoke-settings-tab-pointer.js';

test('設定のポインター入力は Chromium に送り押下と解放のボタン状態を保持する', async () => {
  const calls = [];
  const send = createSettingsPointerInput({ sendCommand: async (...args) => calls.push(args) });
  await send('move', 10, 20);
  await send('down', 10, 20);
  await send('up', 10, 20);
  assert.deepEqual(calls.map(([method, data]) => [method, data.type, data.buttons]), [
    ['Input.dispatchMouseEvent', 'mouseMoved', 0], ['Input.dispatchMouseEvent', 'mousePressed', 1],
    ['Input.dispatchMouseEvent', 'mouseReleased', 0],
  ]);
});
import { waitForGuiSmokeState, waitForGuiDomState } from '../../src/electron/gui-smoke-state-wait.js';

test('DOM変化を伴わないフォーカス通知でも待機を解除する', async () => {
  const root = new EventTarget();
  let ready = false, disconnected = false, checks = 0;
  class Observer {
    observe() {}
    disconnect() { disconnected = true; }
  }
  const pending = waitForGuiDomState(() => { checks++; return ready; }, {
    root, Observer, timeoutMs: 1000, events: ['focusin'],
  });
  ready = true;
  root.dispatchEvent(new Event('focusin'));
  assert.equal(await pending, true);
  assert.equal(disconnected, true);
  const previous = checks;
  root.dispatchEvent(new Event('focusin'));
  assert.equal(checks, previous);
  assert.throws(() => waitForGuiDomState(() => false, { root, Observer, events: [''] }), /引数/u);
});

test('会話DOM待機は変更通知で進み成功・期限・例外で監視を解除する', async () => {
  const observers = [];
  class Observer {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(root, options) { this.root = root; this.options = options; }
    disconnect() { this.disconnected = true; }
  }
  const root = {};
  let ready = false;
  const pending = waitForGuiDomState(() => ready, { root, Observer, timeoutMs: 1000 });
  assert.equal(observers[0].root, root);
  assert.equal(observers[0].options.subtree, true);
  ready = true;
  observers[0].callback();
  assert.equal(await pending, true);
  assert.equal(observers[0].disconnected, true);
  assert.equal(await waitForGuiDomState(() => false, { root, Observer, timeoutMs: 1 }), false);
  assert.equal(observers[1].disconnected, true);
  await assert.rejects(waitForGuiDomState(() => { throw new Error('synthetic'); }, { root, Observer, timeoutMs: 1000 }), /synthetic/u);
  assert.equal(observers[2].disconnected, true);
  const filtered = waitForGuiDomState(() => true, { root, Observer, attributeFilter: ['open'] });
  assert.deepEqual(observers[3].options.attributeFilter, ['open']);
  assert.equal(await filtered, true);
  await assert.rejects(waitForGuiDomState(() => Promise.resolve(false), { root, Observer }), /同期/u);
  assert.equal(observers[4].disconnected, true);
});

test('GUI状態待機は購読後の即時状態と通知を確認し購読を解除する', async () => {
  let value = 0, notify, released = 0;
  const pending = waitForGuiSmokeState(() => value, (state) => state === 1, {
    timeoutMs: 1000, intervalMs: 500,
    subscribe: (callback) => { notify = callback; return () => { released++; }; },
  });
  value = 1;
  notify();
  assert.deepEqual(await pending, { matched: true, state: 1 });
  assert.equal(released, 1);
  assert.deepEqual(await waitForGuiSmokeState(() => 2, (state) => state === 2), { matched: true, state: 2 });
});

test('GUI状態待機は期限・取消・読取失敗で後始末し停止しない読取も期限で終了する', async () => {
  let released = 0;
  const subscribe = () => () => { released++; };
  assert.deepEqual(await waitForGuiSmokeState(() => new Promise(() => {}), () => false,
    { timeoutMs: 10, subscribe }), { matched: false, state: undefined });
  const controller = new AbortController();
  const pending = waitForGuiSmokeState(() => false, Boolean, { signal: controller.signal, subscribe });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(waitForGuiSmokeState(() => { throw new Error('read failed'); }, Boolean, { subscribe }), /read failed/u);
  assert.equal(released, 3);
});

test('GUI状態待機は読取中の通知を取りこぼさず不正な設定を拒否する', async () => {
  let notify, complete, reads = 0;
  const pending = waitForGuiSmokeState(() => ++reads === 1
    ? new Promise((resolve) => { complete = resolve; }) : 1, (state) => state === 1, {
    subscribe: (callback) => { notify = callback; return () => {}; }, timeoutMs: 1000, intervalMs: 500,
  });
  notify();
  await Promise.resolve();
  complete(0);
  assert.deepEqual(await pending, { matched: true, state: 1 });
  assert.equal(reads, 2);
  assert.throws(() => waitForGuiSmokeState(() => 0, Boolean, { intervalMs: 0 }), TypeError);
});

test('設定タブの入力状態は描画反映を待ち、期限切れを成功にしない', async () => {
  let reads = 0;
  const result = await waitForSettingsTabPointerState(async () => ({ active: ++reads >= 3 }),
    (state) => state.active, { timeoutMs: 100, intervalMs: 0 });
  assert.equal(result.active, true);
  assert.ok(reads >= 3);
  const timeout = await waitForSettingsTabPointerState(async () => ({ active: false }),
    (state) => state.active, { timeoutMs: 0, intervalMs: 0 });
  assert.equal(timeout.active, false);
});

test('設定タブの入力解放が反映されてから元のタブを復元する', async () => {
  const events = [];
  let selected = 'target';
  let queuedClick = false;
  await restoreSettingsTabPointer({
    release: () => { events.push('release'); queuedClick = true; },
    settle: async () => {
      events.push('settle');
      if (queuedClick) { selected = 'target'; queuedClick = false; }
    },
    restore: () => { events.push('restore'); selected = 'original'; },
  });
  assert.equal(selected, 'original');
  assert.deepEqual(events, ['release', 'settle', 'restore', 'settle']);
});

test('設定タブの両テーマ検査は失敗時にも元の状態を復元する', async () => {
  const events = [];
  const state = { theme: 'system', page: 'mcp', hidden: true };
  await assert.rejects(() => runSettingsTabPointerThemes({
    capture: async () => state, activate: async () => events.push('open'),
    selectTheme: async (theme) => events.push(theme),
    inspect: async () => { throw new Error('pointer failed'); },
    restore: async (original) => { assert.deepEqual(original, state); events.push('restore'); },
  }), /pointer failed/u);
  assert.deepEqual(events, ['open', 'light', 'restore']);
});

test('設定タブの押下描画はホバーと区別できることを要求する', () => {
  const samples = { normal: { background: 'transparent', appearance: 'normal' },
    hover: { background: 'hover', appearance: 'hover', hovered: true },
    pressed: { background: 'pressed', appearance: 'pressed', active: true }, restored: true };
  assert.equal(assessSettingsTabPointerSamples(samples), true);
  assert.equal(assessSettingsTabPointerSamples({ ...samples, pressed: { ...samples.pressed, appearance: samples.hover.appearance } }), false);
  assert.equal(assessSettingsTabPointerSamples({ ...samples, hover: { ...samples.hover, hovered: false } }), false);
  assert.equal(assessSettingsTabPointerSamples({ ...samples, pressed: { ...samples.pressed, background: samples.hover.background } }), false);
});
import { inspectEmojiPickerOperations, assessEmojiPickerOperations } from '../../src/electron/gui-smoke-keyboard-shortcuts.js';

test('絵文字操作は表示と非表示で共通検査を実行する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const hidden = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectEmojiPickerOperations\.toString\(\)/gu) ?? []).length >= 2);
  assert.ok(main.includes('assessEmojiPickerOperations(result.emojiPicker)'));
  assert.ok(hidden.includes('assessEmojiPickerOperations(result.emojiPicker)'));
});

test('絵文字操作検査は欠落した選択結果を拒否する', () => {
  const result = { opened: true, cancelled: true, labelsMatch: true, noSubmit: true, historyUnchanged: true,
    selections: [{ inserted: true, caretRestored: true, focusReturned: true, dialogClosed: true }] };
  assert.equal(assessEmojiPickerOperations(result), false);
  result.selections = Array.from({ length: 50 }, () => ({ inserted: true, caretRestored: true, focusReturned: true, dialogClosed: true }));
  assert.equal(assessEmojiPickerOperations(result), true);
  assert.equal(assessEmojiPickerOperations({ ...result, noSubmit: false }), false);
  result.selections[49].caretRestored = false;
  assert.equal(assessEmojiPickerOperations(result), false);
  assert.equal(typeof inspectEmojiPickerOperations, 'function');
});

test('ホバー監査は段階別時間と欠測を集約する', () => {
  const samples = [
    { measured: 2, timing: { total_ms: 20, renderer_ms: 12, debugger_ms: 5, observation_ms: 8 } },
    { measured: 3, timing: { total_ms: 30, renderer_ms: 16, debugger_ms: 9, observation_ms: 10 } },
  ];
  assert.deepEqual(summarizeHoverAuditTiming(samples), { samples: 2, missing: 0,
    total_ms: 50, renderer_ms: 28, debugger_ms: 14, observation_ms: 18 });
  assert.equal(summarizeHoverAuditTiming([{}]).missing, 1);
});

test('通知を購読するGUI状態待機は定期ポーリングなしで完了する', async () => {
  let value = false;
  let notify;
  let cleaned = false;
  const result = waitForGuiSmokeState(() => value, Boolean, {
    intervalMs: null, timeoutMs: 1000,
    subscribe(callback) { notify = callback; return () => { cleaned = true; }; },
  });
  value = true;
  notify();
  assert.deepEqual(await result, { matched: true, state: true });
  assert.equal(cleaned, true);
});

test('JSON修復GUIスモークはdialogと完了通知をDOM変化待機で確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const cancelledDialogResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const jsonRepairResult = {', start);
  assert.ok(start >= 0 && end > start);
  const flow = main.slice(start, end);
  assert.equal((flow.match(/\$\{waitForGuiDomState\.toString\(\)\}/gu) ?? []).length, 3,
    'キャンセルdialog、確認dialog、修復完了を通知待機へ接続してください');
  assert.doesNotMatch(flow, /await new Promise\(\(resolve\) => setTimeout\(resolve, 20\)\)/u,
    '状態を20msごとに再確認しないでください');
});

test('起動直後の設定保存とプロジェクト作成はDOM通知を待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('themeFailureResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf("reportGuiSmokeStage('画面初期化')", start);
  assert.ok(start >= 0 && end > start);
  const flow = main.slice(start, end);
  assert.match(flow, /const waitForDom = \$\{waitForGuiDomState\.toString\(\)\}/u);
  assert.equal((flow.match(/await waitForDom\(/gu) ?? []).length, 8,
    'テーマ、設定表示、設定保存、設定終了、プロジェクト作成とfocusを状態待機へ接続してください');
  assert.match(flow, /await saveDisplayControl\(fontScale, 120\);\s*await saveDisplayControl\(conversationWidth, 75\);\s*await saveDisplayControl\(reduceMotion, true\);\s*await saveDisplayControl\(autoScroll, false\);/u,
    '各表示設定の保存完了後に次の操作へ進んでください');
  assert.match(flow, /events: \['focusin'\]/u, '作成後のfocusはfocusin通知でも再評価してください');
  assert.doesNotMatch(flow, /await new Promise\(\(resolve\) => setTimeout\(resolve, (?:20|25)\)\)/u,
    'GUI状態を短い周期で再確認しないでください');
});

test('権限設定のGUI検証は合成セッション作成後に実行する', async () => {
  const stages = [];
  const result = await runFocusedGuiSmoke('permission-settings', {
    async perform(stage) {
      stages.push(stage);
      return { passed: true, projectName: 'synthetic', sessionId: 'session-synthetic' };
    },
    async close() {},
  });
  assert.deepEqual(stages, ['create-project', 'create-session', 'agent-permission-settings']);
  assert.equal(assessFocusedGuiResult('permission-settings', result), true);
});
