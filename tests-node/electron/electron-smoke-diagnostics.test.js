import test from 'node:test';
import assert from 'node:assert/strict';

test('プロファイル操作位置の診断を失敗報告に残す', () => {
  const output = summarizeGuiSmokeFailure('GUI smoke failed checks: sessionProfileLayoutValid\n'
    + 'GUI smoke profile layout diagnostics:{"reachable":false,"layout":{"valid":false}}\n');
  assert.match(output, /GUI smoke profile layout diagnostics:.*"reachable":false/u);
  assert.match(formatElectronSmokeFailure({ code: 1, stdout:
    'GUI smoke profile layout diagnostics:{"none":false}\n' }), /profile layout diagnostics:.*"none":false/u);
});

test('プロフィールの到達性診断を失敗報告に残す', () => {
  const line = 'GUI smoke profile reachability diagnostics:{"placements":[{"name":"session-profile-trigger","reachable":false}]}';
  assert.match(summarizeGuiSmokeFailure('GUI smoke failed checks: sessionProfileControlsReachable\n' + line),
    /session-profile-trigger/u);
  assert.match(formatElectronSmokeFailure({ code: 1, stderr: line }), /session-profile-trigger/u);
});

test('セッション切替の診断は真偽値だけを保持する', () => {
  const detail = formatElectronSmokeFailure({ code: 1, stdout:
    'GUI smoke session switch diagnostics: {"gateStarted":true,"start":{"started":true,"text":"private"},"completion":{"completed":false}}\n' });
  assert.match(detail, /GUI session switch states:.*"completion":\["completed"\]/u);
  const stateLine = detail.split('\n').find(line => line.startsWith('GUI session switch states:'));
  assert.doesNotMatch(stateLine, /private/u);
});

test('GUI失敗時に依頼キューの段階別診断を保持する', () => {
  const detail = formatElectronSmokeFailure({ code: 1, stderr:
    'GUI smoke failed checks: requestQueueAutoDispatch\nGUI smoke request queue failure: {"gate":false}\n' });
  assert.match(detail, /GUI smoke request queue failure: \{"gate":false\}/u);
});
import { readFile } from 'node:fs/promises';
import { summarizePackagedGuiFailure } from '../electron-smoke-diagnostics.js';
import { summarizeColdStartEvents } from '../electron-smoke-diagnostics.js';

test('冷起動診断は対象プロセスのイベント識別子だけを返す', () => {
  const log = [
    JSON.stringify({ process_id: 12, event: 'renderer-ui-ready-failed', error: { code: 'EACCES', stack: 'private' } }),
    JSON.stringify({ process_id: 13, event: 'application-start-failed' }),
    JSON.stringify({ process_id: 12, event: 'private path', error: { code: 'private path' } }),
    'invalid',
  ].join('\n');
  assert.deepEqual(summarizeColdStartEvents(log, 12), [{ event: 'renderer-ui-ready-failed', code: 'EACCES' }]);
  assert.deepEqual(summarizeColdStartEvents(log, 0), []);
});

test('配布GUI失敗は検査名と既知段階を記録し任意の本文を除外する', () => {
  const result = summarizePackagedGuiFailure({
    code: 1, signal: null,
    stdout: 'GUI smoke stage: MCP resourceを表示 (minimized=true)\nGUI smoke stage: private synthetic text\n',
    stderr: 'Error: GUI smoke failed required checks: modelSettingsSaved, mcpResourcePrompt\nprivate synthetic text',
  });
  assert.equal(result.category, 'required-checks');
  assert.deepEqual(result.failed_checks, ['modelSettingsSaved', 'mcpResourcePrompt']);
  assert.equal(result.last_known_stage, 'MCP resourceを表示');
  assert.doesNotMatch(JSON.stringify(result), /private synthetic text/u);
});

test('配布GUI失敗の不明な出力を診断本文に転記しない', () => {
  const result = summarizePackagedGuiFailure({ code: 2147483651, signal: null,
    stdout: 'private input', stderr: 'private secret' });
  assert.equal(result.category, 'unknown');
  assert.deepEqual(result.failed_checks, []);
  assert.equal(result.last_known_stage, null);
  assert.doesNotMatch(JSON.stringify(result), /private/u);
  const injected = summarizePackagedGuiFailure({ code: 1,
    stderr: 'GUI smoke failed required checks: privateSecret, modelSettingsSaved' });
  assert.deepEqual(injected.failed_checks, ['modelSettingsSaved']);
  assert.equal(injected.unknown_check_count, 1);
  assert.doesNotMatch(JSON.stringify(injected), /privateSecret/u);
});

test('配布GUIのキーボード診断には検査の真偽値だけを残す', () => {
  const result = summarizePackagedGuiFailure({ code: 1,
    stderr: 'GUI smoke failed checks: nativeKeyboardFocusWorks, skipNavigationWorks\n'
      + 'GUI smoke native keyboard focus: {"passed":false,"first":{"focusVisible":true,"accessibleName":"private"},'
      + '"skipNavigation":{"passed":false,"enterReceived":false}}' });
  assert.deepEqual(result.failed_checks, ['nativeKeyboardFocusWorks', 'skipNavigationWorks']);
  assert.equal(result.keyboard_audit.skip.enterReceived, false);
  assert.equal(result.keyboard_audit.first.focusVisible, true);
  assert.doesNotMatch(JSON.stringify(result), /private/u);
});

test('通常の起動ログを失敗原因と誤認せずGUI例外を報告する', () => {
  const result = summarizePackagedGuiFailure({ code: 1,
    stdout: 'startup ready\nGUI smoke stage: キーボード操作 (minimized=false)\n',
    stderr: 'Electron GUI smoke failed: private synthetic detail' });
  assert.equal(result.category, 'exception');
  assert.equal(result.last_known_stage, 'キーボード操作');
  assert.doesNotMatch(JSON.stringify(result), /private synthetic detail/u);
  assert.equal(summarizePackagedGuiFailure({ code: 1,
    stderr: 'Electron failed before creating the main window' }).category, 'startup');
});
import { appendElectronSmokeOutput, buildElectronRuntimeSmokeArguments, buildElectronSmokeArguments, formatElectronSmokeFailure,
  summarizeGuiSmokeFailure } from '../electron-smoke-diagnostics.js';

test('設定移動の失敗は省略されたページを含め失敗項目だけを診断する', () => {
  const audit = { pages: [{ page: 'display', selected: false }], modelConnectionFields: { savedUnchanged: false }, restored: true };
  const output = formatElectronSmokeFailure({ code: 1, stderr: 'Error: Settings navigation smoke failed: ' + JSON.stringify(audit) });
  assert.match(output, /GUI settings navigation diagnostic:.*savedUnchanged.*display/u);
  assert.match(summarizeGuiSmokeFailure('Electron GUI smoke failed: Settings navigation smoke failed\n' + output), /savedUnchanged/u);
});

test('配布GUI失敗時は設定検索とモデル設定の失敗項目を残す', () => {
  const startupLog = JSON.stringify({ event: 'gui-smoke-check-failed', details: {
    failedChecks: { settingsSearchWorks: false, modelSettingsSaved: false },
    settingsSearch: { available: true, cleared: false },
    modelSettings: { saved: false, profileSwitched: true, status: 'synthetic private value' },
  } });
  const output = formatElectronSmokeFailure({ code: 1, startupLog });
  assert.match(output, /Settings search diagnostic:.*cleared/u);
  assert.match(output, /Model settings diagnostic:.*saved/u);
  const summaries = output.split('\n').filter((line) => /^(?:Settings search|Model settings) diagnostic:/u.test(line));
  assert.doesNotMatch(summaries.join(' '), /synthetic private value/u);
  assert.match(summarizeGuiSmokeFailure(output), /Model settings diagnostic:.*saved/u);
});

test('runtime diagnostics keep secure defaults and apply only explicitly requested switches', () => {
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app'), ['--enable-logging=stderr', 'app']);
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app', { disableGpu: true, noSandbox: true, jitless: true }),
    ['--enable-logging=stderr', '--no-sandbox', '--disable-gpu', '--js-flags=--jitless', 'app']);
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app', { jitless: true }),
    ['--enable-logging=stderr', '--js-flags=--jitless', 'app']);
});

test('GUIスモークは大きい失敗証跡を切らずに末尾ログから読み取る', async () => {
  const source = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.ok(source.includes("startupLog = (await readFile(path.join(userDataDirectory, 'logs', 'ataraxia-startup.jsonl'), 'utf8')).slice(-262144);"),
    '最後の診断イベント全体を読み取れるようJSONL tailを256 KiB確保してください');
});

test('runtime smoke minimizes its window after recording visibility and restores it for second-instance activation', async () => {
  const source = await readFile(new URL('../run-electron-runtime-smoke.js', import.meta.url), 'utf8');
  assert.match(source, /window\.showInactive\(\);\s*console\.log\(JSON\.stringify\(\{ runtimeSmoke: 'ready',[\s\S]*?window\.minimize\(\);/u,
    '初期Windowの可視結果を保存してから最小化し、待機中にデスクトップを占有しないでください');
  assert.match(source, /if \(window\?\.isMinimized\(\)\) window\.restore\(\);\s*window\?\.show\(\);\s*window\?\.focus\(\);[\s\S]*?second-instance-activated/u,
    '二重起動時は最小化を解除してから可視・focus状態を検査してください');
  assert.match(source, /secondInstanceActivated = activation\?\.visible === true && activation\?\.minimized === false/u,
    '最小化中ではなく二重起動通知後の復元可視性を受入れ条件にしてください');
  assert.match(source, /minimizedDuringIdle = primaryIdle\?\.minimized === true && independentIdle\?\.minimized === true/u,
    'Windows/macOSでは待機中の最小化状態を結果に記録してください');
  assert.match(source, /\['win32', 'darwin'\]\.includes\(process\.platform\) && !minimizedDuringIdle/u,
    '実Window managerがあるWindows/macOSでは最小化失敗を通さないでください');
});

test('配布GUIの英語検査失敗は段階ログより原因を優先して報告する', () => {
  const stderr = 'Error: Electron English locale smoke failed (exit=1, signal=none).\n'
    + 'GUI locale stage: project deletion\nElectron English locale smoke failed: rename did not complete\nstack';
  assert.equal(summarizeGuiSmokeFailure(stderr),
    'Electron English locale smoke failed: rename did not complete');
  assert.equal(summarizeGuiSmokeFailure('Error: Electron English locale smoke failed (exit=1, signal=none).\nstack'),
    'Electron English locale smoke failed (exit=1, signal=none).');
});

test('配布GUIの失敗項目には対応する設定診断を添える', () => {
  const stderr = 'GUI smoke failed checks: settingsSearchWorks, modelSettingsSaved\n'
    + 'GUI smoke settings search: {"failures":["modelOpened"]}\n'
    + 'Display settings diagnostic: {"fontSizePx":16}\n'
    + 'GUI smoke model settings: {"saved":false}\nGUI smoke unrelated: noise';
  assert.equal(summarizeGuiSmokeFailure(stderr), 'GUI smoke failed checks: settingsSearchWorks, modelSettingsSaved\n'
    + 'GUI smoke settings search: {"failures":["modelOpened"]}\nDisplay settings diagnostic: {"fontSizePx":16}\n'
    + 'GUI smoke model settings: {"saved":false}');
});

test('GUI smoke keeps the Windows AppContainer sandbox enabled unless diagnostics explicitly override it', () => {
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32', true),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--no-sandbox', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32', false, true),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-gpu', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'linux'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
});

test('GUI smoke enables Chromium fake media device and permission UI only for its explicit test process', () => {
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'linux'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
});

test('keeps both child output streams when reporting an Electron startup failure', () => {
  const detail = formatElectronSmokeFailure({
    code: 7, stdout: 'renderer bootstrap marker', stderr: 'chromium startup marker',
  });
  assert.match(detail, /exited with 7/);
  assert.match(detail, /Child stdout:\nrenderer bootstrap marker/);
  assert.match(detail, /Child stderr:\nchromium startup marker/);
});

test('設定と表示の失敗診断を上限付きで保持する', () => {
  const detail = formatElectronSmokeFailure({ code: 1, stderr: 'GUI smoke model settings: {"saved":false}\nprivate text' });
  assert.match(detail, /GUI smoke model settings: \{"saved":false\}/u);
});

test('reports a signal when the child has no exit code and omits empty streams', () => {
  assert.equal(formatElectronSmokeFailure({ code: null, signal: 'SIGABRT' }),
    'Electron GUI smoke exited with SIGABRT.');
});

test('retains Chromium startup diagnostics with the exit status and child streams', () => {
  const detail = formatElectronSmokeFailure({ code: 0x80000003, chromiumLog: 'sandbox initialization diagnostic' });
  assert.match(detail, /exited with 2147483651/);
  assert.match(detail, /Chromium log:\nsandbox initialization diagnostic/);
});

test('retains the application startup log when Electron exits before the GUI smoke starts', () => {
  const detail = formatElectronSmokeFailure({ code: 0x80000003, startupLog: 'application-bootstrap-start' });
  assert.match(detail, /Application startup log:\napplication-bootstrap-start/);
});

test('extracts Reporter continuation diagnostics from application logs on a GUI smoke failure', () => {
  const log = '{"event":"gui-smoke-reporter-continuation-result","initiallyEnabled":false,"remoteAvailable":false}';
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Reporter continuation diagnostic:.*"remoteAvailable":false/u);
});

test('extracts conversation translation diagnostics from application logs on a GUI smoke failure', () => {
  const log = JSON.stringify({ event: 'gui-smoke-conversation-translation-result', requestTranslation: { sourceShown: false } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Conversation translation diagnostic:.*"sourceShown":false/u);
});

test('extracts Markdown DOM acceptance diagnostics from application logs on a GUI smoke failure', () => {
  const log = JSON.stringify({ event: 'gui-smoke-markdown-dom-result', passed: false, scriptCount: 1 });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Conversation Markdown DOM diagnostic:.*"scriptCount":1/u);
});

test('extracts failed interaction names from the structured GUI failure event', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: { failedChecks: {
    modelSettingsSaved: false, sessionCreated: true, modelFieldsPersisted: false,
  }, focusDiagnostics: { resource: { openerFocusedBeforeOpen: false, dialogClosed: true,
    composerUnchanged: true, focusReturned: false } } } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.ok(detail.includes('GUI smoke failed checks: modelSettingsSaved, modelFieldsPersisted'));
  assert.match(detail, /Dialog focus diagnostic:.*"openerFocusedBeforeOpen":false.*"focusReturned":false/u);
});

test('reports bounded display-setting measurements when the packaged GUI save check fails', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: {
    failedChecks: { displaySettingsSaved: false },
    displaySettings: { statusMatches: true, fontSizePx: 16, parentFontSizePx: 14,
      conversationWidthPx: 700, reducedMotionApplied: true, savedFontScalePercent: 120,
      savedConversationWidthPercent: 75, savedReduceMotion: true, savedAutoScroll: false },
  } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Display settings diagnostic:.*"fontSizePx":16.*"savedAutoScroll":false/u);
});

test('keeps Project and Session profile geometry when a GUI acceptance gate fails', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: {
    failedChecks: { projectProfileControlsReachable: false },
    projectProfileLayout: { valid: false, placements: [{ name: 'select', reachable: false, scrollport: { height: 0 } }] },
    sessionProfileLayout: { valid: false, controlsDoNotOverlap: false },
  } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Project Agent Profile diagnostic:.*"height":0/u);
  assert.match(detail, /Session Agent Profile diagnostic:.*"controlsDoNotOverlap":false/u);
});

test('extracts settings search, focus, and notification evidence from failed GUI acceptance logs', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: {
    failedChecks: { settingsSearchWorks: false, viewTransitionFocusValid: false, projectDeleteSuccessAnnounced: false },
    accessibleNameAudit: { projectPanelHiddenInSettings: true, settingsDrawersOperated: false,
      settingsDrawerStates: [{ pageId: 'generation', selected: true, pageVisible: true,
        searchAlwaysVisible: true, generationVisible: false }], viewTransitionFocus: {
      settings: { expectedId: 'settings-search', actualId: 'settings-close', focused: false },
      conversation: { expectedId: 'conversation-request', actualId: 'project-session-search', focused: false },
    } },
    settingsSearch: { settingsViewVisible: true, valid: false, labelRoutesPassed: false,
      labelRoutes: [{ name: 'theme', opened: true, competingGroupClosed: true, keyboardTargetFocused: false }],
      scrollRestored: true, placements: [{ name: 'theme', reachable: false, rect: { top: -20 }, scrollTop: 400, maxScrollTop: 800 }] },
    settingsDetailLayout: { available: false, valid: false, samples: [{ name: 'regular', viewport: { width: 1200 },
      available: false, panelPresent: true, panelHidden: true, scrollportPresent: true, detailCount: 13,
      valid: false, sections: [{ id: 'mcp', targetCount: 4, reachableCount: 3,
        unreachableTargets: ['mcp-settings-json'] }, { id: '', targetCount: 0, hasNestedDetails: false,
        pageState: { id: 'model-connection', hidden: true, rectCount: 0, activeTab: 'display' },
        candidateTargets: [{ id: 'config-api-type', tag: 'SELECT', hidden: false, display: 'none', rectCount: 0 }] }] }] },
    projectDeleteUiEvidence: { successAnnounced: false, selectionDiagnostics: {
      projectStatusVisible: true, projectStatusContainsSuccess: true,
    } },
  } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Settings search diagnostic:.*"settingsViewVisible":true.*"failedLabelRoutes":\["theme"\]/u);
  assert.match(detail, /Settings detail layout diagnostic:.*"panelHidden":true.*"detailCount":13/u);
  assert.match(detail, /Settings detail layout diagnostic:.*"unreachableTargets":\["mcp-settings-json"\]/u);
  assert.match(detail, /Settings detail layout diagnostic:.*"candidateTargets":\[\{"id":"config-api-type"/u);
  assert.match(detail, /Settings detail layout diagnostic:.*"pageState":\{"id":"model-connection","hidden":true,"rectCount":0,"activeTab":"display"\}/u);
  assert.match(detail, /View transition focus diagnostic:.*"actualId":"settings-close"/u);
  assert.match(detail, /View transition details diagnostic:.*"settingsDrawersOperated":false.*"generationVisible":false/u);
  assert.match(detail, /Project deletion notification diagnostic:.*"successAnnounced":false.*"projectStatusVisible":true/u);
});

test('summarizes the session state behind conversation and preset GUI smoke failures', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: {
    failedChecks: { sessionFlagsUpdated: false, recentSessionListRendered: false,
      sessionParameterPresetSaved: false, conversationImported: false },
    sessionFlags: { pinnedRendered: true, pinnedTimestampPreserved: true,
      unreadRendered: false, unreadClearedOnOpen: false, activeListHasNoArchivedSession: true,
      archiveSectionShowsSession: false, restoredToActiveList: true },
    recentSessionNavigation: { rowCount: 0, selectedRowVisible: false },
    sessionParameterPreset: { saved: false, expectedId: 'preset-a', selectedId: '@default',
      roleOverrides: [{ role: 'Core' }], snapshot: null, persisted: null,
      branchSelection: { selected_id: null } },
    sessionPresetOptionFound: false, sessionPresetSaveEnabled: false, sessionPresetStatus: '',
    conversationImport: { choiceShown: true, choiceSelected: true, metadata: { source_format: 'openwebui_export_json' },
      entryBodies: ['Synthetic imported conversation'], sillyTavernJsonl: { uiImported: false },
      ataraxiaJsonl: { uiImported: false }, libreChatJson: { uiImported: false } },
    importedSessionTags: ['smoke', 'imported'], importedSessionPinned: true, importedSessionArchived: true,
  } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Session flags diagnostic:.*"unreadRendered":false/u);
  assert.match(detail, /Recent session diagnostic:.*"rowCount":0/u);
  assert.match(detail, /Session preset diagnostic:.*"saved":false.*"expectedSelected":false.*"roleOverrideCount":1/u);
  assert.match(detail, /Conversation import diagnostic:.*"openWebUiSource":"openwebui_export_json".*"sillyTavernJsonlImported":false/u);
});

test('extracts concise failed interaction names from GUI smoke diagnostics', () => {
  assert.equal(summarizeGuiSmokeFailure('Error: Electron GUI smoke exited with 1.\nChild stderr:\nElectron GUI smoke failed: sample failed\nstack'),
    'Electron GUI smoke failed: sample failed');
  assert.equal(summarizeGuiSmokeFailure('renderer noise\nGUI smoke failed checks: sessionSelection, sessionRename\nstack'),
    'GUI smoke failed checks: sessionSelection, sessionRename');
  assert.equal(summarizeGuiSmokeFailure('Error: Electron GUI smoke exited with 1.\nChild stderr:\nError: locale view did not load\nstack'),
    'Error: locale view did not load');
  assert.equal(summarizeGuiSmokeFailure('Error: locale smoke timed out\nstack'), 'Error: locale smoke timed out');
  assert.equal(summarizeGuiSmokeFailure(''), '');
});

test('preserves the underlying hidden locale smoke failure', () => {
  const stderr = 'Error: Hidden English zoom failed: 1\n\nHidden locale zoom failed: Error: English zoom session did not render.\nstack';
  assert.equal(summarizeGuiSmokeFailure(stderr), 'Hidden locale zoom failed: Error: English zoom session did not render.');
});

test('extracts the branch-navigation failure reason from the packaged GUI startup log', () => {
  const stderr = `Error: Electron GUI smoke exited with 1.\nApplication startup log:\n${JSON.stringify({
    event: 'gui-smoke-branch-navigation-failed', message: 'dialog did not become visible',
  })}`;
  assert.equal(summarizeGuiSmokeFailure(stderr), 'GUI smoke branch navigation failed: dialog did not become visible');
});

test('extracts the snapshot phase failure reason from the packaged GUI startup log', () => {
  const stderr = `Error: Electron GUI smoke exited with 1.\nApplication startup log:\n${JSON.stringify({
    event: 'gui-smoke-session-snapshot-failed', message: 'checkpoint list did not refresh',
  })}`;
  assert.equal(summarizeGuiSmokeFailure(stderr), 'GUI smoke session snapshot failed: checkpoint list did not refresh');
});

test('keeps a complete GUI result line larger than the former 1 MiB capture limit', () => {
  const output = `{"result":"pass","layoutSamples":[${' '.repeat(2 * 1024 * 1024)}]}`;
  const captured = appendElectronSmokeOutput('', output);
  assert.equal(captured, output);
  assert.ok(captured.includes('"result":"pass"'));
});

test('大量のGUI失敗ログは原因行と省略数を残し端末出力を制限する', () => {
  const stdout = 'synthetic progress '.repeat(20000);
  const stderr = 'noise '.repeat(1000) + '\nElectron GUI smoke failed: target missing\n' + 'tail '.repeat(1000);
  const output = formatElectronSmokeFailure({ code: 1, stdout, stderr, startupLog: 'log '.repeat(20000) });
  assert.ok(output.length < 12000);
  assert.match(output, /Electron GUI smoke failed: target missing/u);
  assert.match(output, /省略/u);
});
import { readCompleteSmokeJson } from '../support/read-complete-smoke-json.js';

test('GUI証跡の変更通知で再読取し周期待機を省く', async () => {
  let notify;
  let reads = 0;
  let closed = false;
  const result = await readCompleteSmokeJson('fixture', {
    subscribe: (_file, callback) => { notify = callback; return () => { closed = true; }; },
    read: async () => {
      reads++;
      if (reads === 1) {
        queueMicrotask(() => notify());
        throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      }
      return '{"processId":42}';
    },
    timeoutMs: 1000,
  });
  assert.deepEqual(result, { processId: 42 });
  assert.equal(reads, 2);
  assert.equal(closed, true);
});

test('GUI証跡の読取失敗でも変更通知の購読を解除する', async () => {
  let closed = false;
  await assert.rejects(readCompleteSmokeJson('fixture', {
    subscribe: () => () => { closed = true; },
    read: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  }), /denied/u);
  assert.equal(closed, true);
});

test('GUI証跡の待機開始後の通知で再読取する', async () => {
  let notify;
  let reads = 0;
  const result = await readCompleteSmokeJson('fixture', {
    subscribe: (_file, callback) => { notify = callback; return () => {}; },
    read: async () => {
      if (++reads === 1) {
        setImmediate(() => notify());
        return '{';
      }
      return '{"ready":true}';
    },
    timeoutMs: 5000,
  });
  assert.deepEqual(result, { ready: true });
  assert.equal(reads, 2);
});

test('GUI再起動結果は書込途中のJSONと未作成を期限内だけ再読取する', async () => {
  let now = 0;
  const reads = [Object.assign(new Error('missing'), { code: 'ENOENT' }), '', '{"processId":', '{"processId":42}'];
  const result = await readCompleteSmokeJson('fixture', {
    read: async () => { const value = reads.shift(); if (value instanceof Error) throw value; return value; },
    subscribe: () => () => {},
    now: () => now, wait: async () => { now += 10; }, timeoutMs: 50,
  });
  assert.deepEqual(result, { processId: 42 });
  await assert.rejects(readCompleteSmokeJson('fixture', {
    read: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  }), /denied/u);
  now = 0;
  await assert.rejects(readCompleteSmokeJson('fixture', {
    read: async () => '{', subscribe: () => () => {}, now: () => now, wait: async () => { now += 10; }, timeoutMs: 20,
  }), /期限/u);
});

test('配布GUIの未達条件は診断に残す', () => {
  assert.match(summarizeGuiSmokeFailure('Error: Electron GUI smoke failed: incomplete acceptance conditions {"defaultConfigUntouched":false}\nstack'),
    /defaultConfigUntouched/u);
});
