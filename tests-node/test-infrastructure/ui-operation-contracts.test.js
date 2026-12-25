import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessUiOperationContracts, readUiOperationContractAudit, findUiOperationOverlapCandidates, collectUiSmokeGateChecks, collectFocusedUiSmokeChecks, collectInteractionTimingChecks, collectInteractionOperationChecks, findUnmappedUiSmokeGateCandidates } from '../../scripts/ui-operation-contracts.js';

// 正本とGUIソースは同じテスト実行内で共有し、全体監査は専用検査で行う。
const uiContractsSource = await readFile(new URL('../../docs/UI_OPERATION_CONTRACTS.json', import.meta.url), 'utf8');
const guiMainSource = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

const contract = () => ({ id: 'UIOP-001', surface: 'settings', task: '設定を保存する',
  steps: ['入力する', '保存する'], expected: ['保存値を表示する'], effects: ['設定を永続化する'],
  tests: ['electron/settings-tab-layout.test.js'], smoke: ['settingsLayoutVariants'], smokeMode: 'hidden' });

test('入力操作は各入口と結果の合否判定へ個別に対応する', () => {
  const contracts = JSON.parse(uiContractsSource);
  const expected = {
    'UIOP-048': ['markdownKeyboardShortcuts'],
    'UIOP-049': ['ctrlEnterKeyboardSubmit'],
    'UIOP-050': ['emojiPickerAccessibleAndNonSending', 'emojiPickerClosePreservesDraftAndFocus'],
    'UIOP-051': ['expandedComposerOperation', 'expandedComposerZoomCloseRestoresFocusAndDraft'],
    'UIOP-052': ['sessionDraftIsolation'],
    'UIOP-053': ['explicitReferenceSelected', 'explicitReferencePersisted', 'explicitReferenceRendered',
      'explicitReferenceComposerCleared', 'explicitReferenceReachedRole'],
    'UIOP-054': ['workspaceAudioSelectionAndRemoval', 'workspaceMediaSelected', 'workspaceMediaPersisted',
      'workspaceMediaRendered', 'workspaceMediaComposerCleared', 'workspaceMediaReachedRole'],
    'UIOP-055': ['promptAutocompleteOperation', 'promptAutocompleteRequestSafe'],
    'UIOP-056': ['promptInspectionOperation'],
  };
  const gates = collectUiSmokeGateChecks(guiMainSource);
  for (const [id, checks] of Object.entries(expected)) {
    const item = contracts.find((entry) => entry.id === id);
    assert.equal(item?.surface, 'input');
    assert.deepEqual(item.smokeChecks, checks);
    assert.ok(checks.every((check) => gates.has(check)), id);
  }
});

test('共有スモークの重複候補は画面固有の契約を保持して列挙する', () => {
  const first = contract();
  const second = { ...contract(), id: 'UIOP-002', surface: 'projects', task: '別の保存を確認する' };
  const third = { ...contract(), id: 'UIOP-003' };
  const result = findUiOperationOverlapCandidates([first, second, third]);
  assert.deepEqual(result.same_tasks, [['UIOP-001', 'UIOP-003']]);
  assert.deepEqual(result.shared_smoke, [{ key: 'settingsLayoutVariants', ids: ['UIOP-001', 'UIOP-002', 'UIOP-003'] }]);
});

test('同じスモーク内の同じ判定と別々の操作判定を区別する', () => {
  const contracts = [
    { ...contract(), smokeChecks: ['settingsLayoutVariants.saved', 'settingsLayoutVariants.restored'] },
    { ...contract(), id: 'UIOP-002', task: '表示を戻す', smokeChecks: ['settingsLayoutVariants.restored'] },
    { ...contract(), id: 'UIOP-003', task: '表示を確認する', smokeChecks: ['settingsLayoutVariants.visible'] },
  ];
  assert.deepEqual(findUiOperationOverlapCandidates(contracts).shared_checks,
    [{ key: 'settingsLayoutVariants.restored', ids: ['UIOP-001', 'UIOP-002'] }]);
});

test('契約に未対応の判定を重複なく安定した順序で報告する', () => {
  const candidates = findUnmappedUiSmokeGateCandidates([
    { smokeChecks: ['sessionSummary.saved'] }, { smokeChecks: ['sessionSummary.saved'] },
  ], new Set(['sessionSummary.saved', 'sessionSummary.restored', 'archive.restored']));
  assert.deepEqual(candidates, ['archive.restored', 'sessionSummary.restored']);
});

test('UI操作契約は参照欠落と重複を拒否し静的対応だけを報告する', () => {
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']), smokeKeys: new Set(['settingsLayoutVariants']) };
  const result = assessUiOperationContracts([contract()], references);
  assert.equal(result.operationCount, 1);
  assert.deepEqual(result.stepCounts[contract().surface], { total: contract().steps.length,
    min: contract().steps.length, max: contract().steps.length });
  assert.equal(result.scope, '静的な対応付け。実行成功は別途確認する。');
  assert.throws(() => assessUiOperationContracts([contract(), contract()], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), tests: ['missing.test.js'] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), smoke: ['missing'] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), expected: [] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), smokeMode: 'unknown' }], references));
});

test('正本の監査では共有スモークの個別判定を必須にする', () => {
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']),
    smokeKeys: new Set(['settingsLayoutVariants']), smokeChecks: new Set(['settingsLayoutVariants.saved']) };
  assert.throws(() => assessUiOperationContracts([contract()], { ...references, requireSmokeChecks: true }));
  assert.equal(assessUiOperationContracts([{ ...contract(), smokeChecks: ['settingsLayoutVariants.saved'] }],
    { ...references, requireSmokeChecks: true }).operationCount, 1);
  assert.throws(() => assessUiOperationContracts([{ ...contract(), smoke: ['settingsLayoutVariants', 'other'],
    smokeChecks: ['settingsLayoutVariants.saved'] }], { ...references, requireSmokeChecks: true,
    smokeKeys: new Set(['settingsLayoutVariants', 'other']) }));
});

test('現行のUI操作契約は実在するテストとスモーク結果へ対応する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const contracts = JSON.parse(await read('docs/UI_OPERATION_CONTRACTS.json'));
  const testFiles = new Set();
  for (const item of contracts) for (const file of item.tests) {
    assert.match(file, /^(?:electron|application)\/[\w.-]+\.test\.js$/u);
    assert.ok((await read('tests-node/' + file)).includes('test('));
    testFiles.add(file);
  }
  const main = (await read('src/electron/main.js')) + '\n' + (await read('tests-node/run-electron-gui-smoke.js'));
  const gateChecks = collectUiSmokeGateChecks(main);
  const smokeKeys = new Set(contracts.flatMap((item) => item.smoke).filter((key) =>
    main.includes('result.' + key) || main.includes('checks.' + key) || gateChecks.has(key)));
  const port = await read('src/electron/gui-smoke-feature-port.js');
  const focusedChecks = await collectFocusedUiSmokeChecks(contracts.flatMap((item) =>
    (item.focusedSmoke ?? []).map((key) => key.split(':')[0])), port);
  const measurement = await read('src/electron/gui-smoke-interaction-measurements.js');
  const timingChecks = collectInteractionTimingChecks(measurement);
  const operationChecks = collectInteractionOperationChecks(measurement);
  assert.equal(assessUiOperationContracts(contracts, { testFiles, smokeKeys, smokeChecks: collectUiSmokeGateChecks(main), focusedChecks, timingChecks, operationChecks }).operationCount, contracts.length);
  assert.equal((await readUiOperationContractAudit(process.cwd())).operationCount, contracts.length);
});

test('目標・権限・会話設定は実行可能な専用検証段階へ対応する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const port = await readFile(new URL('../../src/electron/gui-smoke-feature-port.js', import.meta.url), 'utf8');
  const checks = await collectFocusedUiSmokeChecks(['session-goal', 'permission-settings', 'settings-change', 'missing'], port);
  const expected = { 'UIOP-043': 'session-goal:session-goal', 'UIOP-044': 'permission-settings:agent-permission-settings',
    'UIOP-045': 'permission-settings:agent-permission-settings', 'UIOP-046': 'settings-change:conversation-settings-change' };
  for (const [id, key] of Object.entries(expected)) {
    assert.deepEqual(contracts.find((item) => item.id === id)?.focusedSmoke, [key]);
    assert.ok(checks.has(key));
  }
  assert.ok(!checks.has('missing:session-goal'));
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']), smokeKeys: new Set(), focusedChecks: checks,
    requireSmokeChecks: true };
  const item = { ...contract(), smoke: [], smokeChecks: [], focusedSmoke: ['settings-change:conversation-settings-change'] };
  assert.equal(assessUiOperationContracts([item], references).operationCount, 1);
  assert.throws(() => assessUiOperationContracts([{ ...item, focusedSmoke: ['settings-change:agent-permission-settings'] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...item, focusedSmoke: undefined }], references));
  assert.ok(!(await collectFocusedUiSmokeChecks(['settings-change'], '')).has('settings-change:conversation-settings-change'));
  assert.match(port, /inspectAgentApprovalRoundTrip/u);
  assert.match(port, /if \(!approval\.passed\) return \{ passed: false/u);
  assert.match(port, /if \(!proposal\.passed\) return \{ passed: false/u);
  assert.match(port, /if \(!switched\.passed\) return \{ passed: false/u);
  assert.match(port, /if \(!await boundary\.checkRevoked\(\)\) return \{ passed: false/u);
  assert.match(port, /if \(!await boundary\.checkUpper\(\)\) return \{ passed: false/u);
});

test('計測した画面遷移と行メニューの操作を契約へ対応付ける', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-interaction-measurements.js', import.meta.url), 'utf8');
  const checks = collectInteractionTimingChecks(source);
  const contracts = JSON.parse(uiContractsSource);
  for (const id of ['UIOP-010', 'UIOP-047']) {
    assert.ok(contracts.find((item) => item.id === id).interactionTimings.every((key) => checks.has(key)));
  }
  assert.equal(checks.size, 6);
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']),
    smokeKeys: new Set(['settingsLayoutVariants']), timingChecks: checks };
  assert.throws(() => assessUiOperationContracts([{ ...contract(), interactionTimings: ['unmeasured'] }], references));
  assert.equal(collectInteractionTimingChecks('').size, 0);
});

test('会話と入力の操作手数を実行測定へ対応付ける', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-interaction-measurements.js', import.meta.url), 'utf8');
  const checks = collectInteractionOperationChecks(source);
  const contracts = JSON.parse(uiContractsSource);
  for (const [id, operation] of [['UIOP-057', 'input-draft'], ['UIOP-058', 'conversation-edit-cancel']]) {
    assert.deepEqual(contracts.find((item) => item.id === id).interactionOperations, [operation]);
    assert.ok(checks.has(operation));
  }
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']),
    smokeKeys: new Set(['settingsLayoutVariants']), operationChecks: checks };
  assert.throws(() => assessUiOperationContracts([{ ...contract(), interactionOperations: ['unmeasured'] }], references));
  assert.equal(collectInteractionOperationChecks('').size, 0);
});

test('同じセッションスモーク内でも保存と取消の異なる操作を個別に追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const ids = ['UIOP-011', 'UIOP-012', 'UIOP-013', 'UIOP-014'];
  const operations = ids.map((id) => contracts.find((item) => item.id === id));
  assert.ok(operations.every((item) => item?.smoke.includes('sessionManagement')));
  assert.equal(new Set(operations.map((item) => item.effects.join(' '))).size, ids.length);
  const main = guiMainSource;
  const checks = collectUiSmokeGateChecks(main);
  for (const item of operations) {
    assert.ok(item.smokeChecks?.length, item.id);
    assert.ok(item.smokeChecks.every((key) => checks.has(key)), item.id);
  }
});

test('操作契約の判定は実行時の拒否条件に接続されている必要がある', () => {
  const checks = collectUiSmokeGateChecks('!result.sessionManagement.renameSaved; const x = result.sessionManagement.unused;');
  assert.deepEqual([...checks], ['sessionManagement.renameSaved']);
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']),
    smokeKeys: new Set(['sessionManagement']), smokeChecks: checks };
  const item = { ...contract(), smoke: ['sessionManagement'], smokeChecks: ['sessionManagement.renameSaved'] };
  assert.equal(assessUiOperationContracts([item], references).operationCount, 1);
  assert.throws(() => assessUiOperationContracts([{ ...item, smokeChecks: ['sessionManagement.unused'] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...item, smokeChecks: ['other.renameSaved'] }], references));
});

test('個別判定・集約判定・表示検証の判定を区別して収集する', () => {
  const source = ' !result.group.saved; !assessSettingsSearchSmoke(result.settingsSearch); '
    + 'checks.visibleSaved = outcome; const unused = result.group.unused;\n'
    + 'const checks = {\n      switched: outcome === true,\n    };\n      unrelated: true,';
  assert.deepEqual([...collectUiSmokeGateChecks(source)], ['group.saved', 'settingsSearch', 'visibleSaved', 'switched']);
});

test('主要操作は個別または集約の実行時判定へ対応する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  for (const item of contracts.filter(({ id }) => /^UIOP-00[1-9]$|^UIOP-010$/u.test(id))) {
    assert.ok(item.smokeChecks?.length, item.id);
  }
});

test('設定変更確認は値・取消・初期値・保存の個別判定を持つ', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const item = contracts.find((entry) => entry.id === 'UIOP-015');
  const main = guiMainSource;
  const checks = collectUiSmokeGateChecks(main);
  assert.deepEqual(item?.smokeChecks, ['configurationOperations.reviewValues', 'configurationOperations.reviewDefaultSelected',
    'configurationOperations.reviewCancelPreserved', 'configurationOperations.reviewScopeShown', 'configurationOperations.reviewSaved']);
  assert.ok(item.smokeChecks.every((key) => checks.has(key)));
});

test('要約操作は候補未保存・取消・保存・前版復元を個別に追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const item = contracts.find((entry) => entry.id === 'UIOP-016');
  const main = guiMainSource;
  const checks = collectUiSmokeGateChecks(main);
  assert.deepEqual(item?.smokeChecks, ['sessionSummary.cancelPreserved', 'sessionSummary.generatedUnsaved',
    'sessionSummary.saved', 'sessionSummary.restored']);
  assert.ok(item.smokeChecks.every((key) => checks.has(key)));
});

test('復帰点とアーカイブの復元は異なる保存結果を追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const snapshot = contracts.find(({ id }) => id === 'UIOP-017');
  const archive = contracts.find(({ id }) => id === 'UIOP-018');
  assert.ok(snapshot?.smokeChecks.includes('sessionSnapshot.restoreCancelPreservedConversation'));
  assert.ok(snapshot.smokeChecks.includes('sessionSnapshot.restoreEntriesMatch'));
  assert.ok(snapshot.smokeChecks.includes('sessionSnapshot.deletedAndRendered'));
  assert.ok(archive?.smokeChecks.includes('sessionArchive.classificationPreserved'));
  assert.ok(archive.smokeChecks.includes('sessionArchive.archivedSessionSearchable'));
});

test('知識メモの編集と形式別取込は固有の確認結果を追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const expected = {
    'UIOP-019': ['knowledgeEditPreviewShown', 'cancelPreserved', 'edited', 'knowledgeNoteSavedInUi'],
    'UIOP-020': ['invalidRejected', 'imported'],
    'UIOP-021': ['knowledgeWorldInfoPreviewShown', 'knowledgeWorldInfoPersisted'],
    'UIOP-022': ['knowledgeCharacterCardJsonPreviewShown', 'knowledgeCharacterCardJsonCancelPreserved', 'knowledgeCharacterCardJsonPersisted'],
    'UIOP-023': ['knowledgePdfPreviewShown', 'knowledgePdfPersisted'],
    'UIOP-024': ['knowledgeCharacterBookPreviewShown', 'knowledgeCharacterBookPersisted'],
  };
  for (const [id, fields] of Object.entries(expected)) {
    assert.deepEqual(contracts.find((item) => item.id === id)?.smokeChecks, fields.map((field) => 'knowledgeNotes.' + field));
  }
});

test('プロジェクトと会話の操作は取消・復元・保存を個別に追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const expected = {
    'UIOP-025': ['projectCreateValidation.invalidProjectCreateRejected', 'projectCreateValidation.projectCreateDialogClosed'],
    'UIOP-026': ['projectRename.restored', 'projectRename.renameCancelled', 'projectRename.selectionRetained'],
    'UIOP-027': ['conversationBranch.branchCreated'],
    'UIOP-028': ['queryEdit.saved', 'queryEdit.restored', 'queryEdit.reportsUnchanged'],
    'UIOP-029': ['regeneration.conversationQueryRegenerationOperation'],
    'UIOP-030': ['quickRequests.importPreviewShown', 'quickRequests.importPreviewCancelled', 'quickRequests.quickRequestPersisted'],
  };
  for (const [id, checks] of Object.entries(expected)) assert.deepEqual(contracts.find((item) => item.id === id)?.smokeChecks, checks);
});

test('モデル設定のプリセット・取込・接続プロフィールを別々に追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const expected = { 'UIOP-031': 'modelPresetManagement.passed', 'UIOP-032': 'modelPresetImport.passed',
    'UIOP-033': 'modelProfileManagement.passed' };
  for (const [id, check] of Object.entries(expected)) {
    assert.deepEqual(contracts.find((item) => item.id === id)?.smokeChecks, [check]);
  }
});

test('非表示の会話操作と孤立データ清掃は失敗時に検証を失敗させる', async () => {
  const main = guiMainSource;
  const start = main.indexOf('const failedHiddenChecks = findFailedGuiSmokeChecks([');
  const end = main.indexOf('if (failedHiddenChecks.length)', start);
  assert.ok(start >= 0 && end > start);
  const checks = collectUiSmokeGateChecks(main.slice(start, end));
  for (const key of ['conversationExport.passed', 'relatedConversation.passed',
    'orphanCleanup.enabledWithOrphans', 'orphanCleanup.orphanCleanupConfirmationShown',
    'orphanCleanup.orphanCleanupCancelPreserved', 'orphanCleanup.orphanCleanupConfirmed',
    'orphanCleanup.orphanCleanupReadback', 'orphanCleanup.dialogClosed', 'orphanCleanup.blobFileAbsent']) {
    assert.ok(checks.has(key), key);
  }
});

test('コマンド許可・MCP承認・Web調査は固有の実行判定へ対応する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  const expected = { 'UIOP-037': 'commandPolicy.passed', 'UIOP-038': 'mcpToolApproval.passed', 'UIOP-039': 'webResearch.passed' };
  for (const [id, check] of Object.entries(expected)) {
    assert.deepEqual(contracts.find((entry) => entry.id === id)?.smokeChecks, [check]);
  }
});

test('追加依頼と回答継続は独立した操作結果を追跡する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  for (const [id, check] of [['UIOP-040', 'followUpInsertion.passed'], ['UIOP-041', 'reporterContinuation.passed']]) {
    assert.deepEqual(contracts.find((entry) => entry.id === id)?.smokeChecks, [check]);
  }
});

test('設定初期化の取消と確定はそれぞれの実行経路へ対応する', async () => {
  const contracts = JSON.parse(uiContractsSource);
  assert.deepEqual(contracts.find((entry) => entry.id === 'UIOP-001')?.smokeChecks, ['configurationOperations.resetCancelledUnchanged']);
  const reset = contracts.find((entry) => entry.id === 'UIOP-042');
  assert.equal(reset?.smokeMode, 'visible');
  assert.deepEqual(reset?.smokeChecks, ['configResetVerified']);
});
