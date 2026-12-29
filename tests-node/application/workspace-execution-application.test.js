import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorkspaceExecutionApplication } from '../../src/application/workspace-execution-application.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

const testCommandRegex = (pattern, input) => new RegExp(pattern).test(input);
const hashText = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

test('未承認コマンドは検証できた識別子だけを通知し変更を開始しない', async () => {
  const { application, calls } = setup();
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task: {},
    result: { file_changes: [], commands: [{ command_id: 'git_status', arguments: ['status'] }] } }),
  (error) => error.code === 'COMMAND_NOT_APPROVED' && error.commandApprovalRequired === 'git_status');
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task: {},
    result: { file_changes: [], commands: [{ command_id: 'git_status', arguments: ['secret'] }] } }),
  (error) => error.code === 'COMMAND_NOT_APPROVED' && !error.commandApprovalRequired);
  assert.equal(calls.some(([kind]) => ['commit', 'run'].includes(kind)), false);
});

test('未承認の予定操作は検証済みの変更概要だけを通知し副作用を起こさない', async () => {
  const { application, calls } = setup({ proposedFiles: { 'a.txt': 'PRIVATE proposed content' } });
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task: {},
    result: { file_changes: [{ path: 'a.txt', action: 'modify' }], commands: [{ command_id: 'git_status', arguments: ['status'] }] } }),
  (error) => {
    assert.equal(error.code, 'COMMAND_NOT_APPROVED');
    assert.deepEqual(error.changeReview.commandIds, ['git_status']);
    assert.equal(error.changeReview.files[0].path, 'a.txt');
    assert.equal(error.changeReview.files[0].action, 'modify');
    assert.doesNotMatch(JSON.stringify(error.changeReview), /PRIVATE|"arguments"|"stdout"/u);
    return true;
  });
  assert.deepEqual(calls.map(([kind]) => kind), ['resolve', 'prepare']);
});

function setup({ runnerResult = { command_id: 'git_status', exit_code: 0, timed_out: false }, runnerError, onUnsupportedReferenceExtensions = () => {},
  onReferenceExtractionFailures = () => {}, onReferenceEmbeddingFallback = () => {}, referenceIndex, getReferenceSettings,
  getEmbeddingProfile, embedWorkspaceTexts, getConversationEvidence, referenceFile, explicitReferences, monotonicNow,
  proposedFiles = {}, workspaceFiles = [{ path: 'a.txt', content: 'old' }], paths = createNodePathAdapter() } = {}) {
  const calls = [];
  const resolveWorkspace = async (input) => { calls.push(['resolve', input.projectName, input.sessionId]); return '/synthetic/session/workspace'; };
  const workspaceChanges = {
    async readWorkspaceFiles(root, limits) { calls.push(['read', root, limits]); return structuredClone(workspaceFiles); },
    async inspectWorkspacePaths(_root, paths) {
      return paths.map((path) => ({ path, exists: workspaceFiles.some((file) => file.path.toLowerCase() === path.toLowerCase()) }));
    },
    async readWorkspaceReferenceFiles(root, limits) {
      calls.push(['read_references', root, limits]);
      const file = referenceFile ? referenceFile() : { path: 'docs/checklist.md', sha256: 'a'.repeat(64), content_available: true,
        content: 'workspace recovery checkpoint restore', already_in_workspace_snapshot: false };
      return { files: [file], unsupported_extensions: ['.epub'],
        extraction_failures: ['.pdf'] };
    },
    async readExplicitWorkspaceAttachments(root, selection) {
      calls.push(['read_explicit', root, selection]);
      return typeof explicitReferences === 'function' ? explicitReferences() : explicitReferences ?? [{ path: 'docs/brief.md', line_start: 1, line_end: 1,
        source_sha256: 'b'.repeat(64), content_sha256: 'c'.repeat(64), source_members: [], source_pages: [],
        content: 'Attach this selected document.', already_in_workspace_snapshot: false, matched_terms: [],
        retrieval_mode: 'explicit_attachment', is_explicit_attachment: true }];
    },
    async prepareChanges(root, changes) { calls.push(['prepare', root, changes]); return changes.map((change) => {
      const beforeBytes = Buffer.from(change.action === 'create' ? '' : 'old');
      const afterBytes = change.action === 'delete' ? null : Buffer.from(proposedFiles[change.path] ?? '', 'utf8');
      return { relativePath: change.path, beforeExists: change.action !== 'create', afterExists: change.action !== 'delete',
        beforeBytes, afterBytes, beforeHash: hashText(beforeBytes.toString()), afterHash: afterBytes ? hashText(afterBytes.toString()) : '' };
    }); },
    async commitChanges(root, plan, options) { calls.push(['commit', root, plan, options]); return { files_changed: ['a.txt'] }; },
    async finalizeChanges(root) { calls.push(['finalize', root]); },
    async recoverChanges(root) { calls.push(['recover', root]); },
  };
  const commandRule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };
  const commandSettings = { allowed_commands: [commandRule] };
  return { calls, application: createWorkspaceExecutionApplication({
    resolveWorkspace, workspaceChanges, paths,
    commandSettings,
    testCommandRegex,
    processRunner: { async run(command, cwd, options) { calls.push(['run', cwd, command, options]);
      if (runnerError) throw runnerError; return structuredClone(runnerResult); } },
    getEmbeddingProfile, embedWorkspaceTexts, referenceIndex, getReferenceSettings, getConversationEvidence, monotonicNow,
    workspaceSettings: { max_file_bytes: 64, max_total_bytes: 128, reference_max_file_bytes: 1024,
      reference_max_total_bytes: 2048, reference_max_files: 10, ignored_directories: ['.git'] },
    hashText, onUnsupportedReferenceExtensions, onReferenceExtractionFailures, onReferenceEmbeddingFallback,
  }) };
}

test('参考資料取得時間は成功と失敗を本文なしで通知する', async () => {
  let tick = 0;
  const { application } = setup({ monotonicNow: () => ++tick });
  const events = [];
  await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, onReferenceTiming: (event) => events.push(event) });
  assert.deepEqual(events, [{ status: 'passed', elapsed_ms: 1 }]);
  const failure = setup({ monotonicNow: () => ++tick, getReferenceSettings: async () => { throw new Error('秘密'); } });
  await assert.rejects(failure.application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, onReferenceTiming: (event) => events.push(event) }));
  assert.deepEqual(events[1], { status: 'failed', elapsed_ms: 1 });
});

test('会話索引の根拠を有効なセッションの役割入力に渡し、障害時も生成を続ける', async () => {
  const seen = [];
  let fail = false;
  const { application } = setup({
    getReferenceSettings: async (_project, session) => ({ reference_enabled: session !== 'session-disabled' }),
    getConversationEvidence: async (request) => {
      seen.push(request);
      if (fail) throw new Error('index unavailable');
      return [{ entry_index: 0, entry_id: 'a', kind: 'user_query', part: 0, text: 'prior database decision' }];
    },
  });
  const input = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' },
    input: { goal: 'database', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["database"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } };
  const result = await application.prepareRoleInput(input);
  assert.match(result.context, /prior database decision/u);
  assert.deepEqual(seen, [{ projectName: 'Research', sessionId: 'session-a', query: 'database' }]);
  await application.prepareRoleInput({ ...input, sessionId: 'session-disabled' });
  assert.equal(seen.length, 1);
  fail = true;
  assert.doesNotMatch((await application.prepareRoleInput(input)).context ?? '', /prior database decision/u);
});

test('uses the session reference index for real role retrieval with the resolved workspace identity', async () => {
  const calls = [];
  const { application } = setup({ referenceIndex: { async getChunks(request) {
    calls.push(request);
    const { buildWorkspaceReferenceChunks } = await import('../../src/domain/workspace-reference-retrieval.js');
    return buildWorkspaceReferenceChunks(request.files, request.maximumChunkCharacters, hashText);
  } } });
  const input = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' },
    input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } };
  const result = await application.prepareRoleInput(input);
  assert.match(result.context, /docs\/checklist.md/u);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].workspaceId, hashText('/synthetic/session/workspace'));
  assert.equal(calls[0].projectName, 'Research');
  assert.equal(calls[0].sessionId, 'session-a');
});

test('honors per-session automatic retrieval settings without blocking explicit attachments', async () => {
  const seen = [];
  const { application, calls } = setup({ getReferenceSettings: async (project, session) => {
    seen.push([project, session]); return { reference_enabled: session === 'session-b', reference_max_results: 1 };
  } });
  const input = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' },
    input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, referenceAttachments: { paths: ['docs/brief.md'] } };
  const disabled = await application.prepareRoleInput(input);
  assert.match(disabled.context, /Attach this selected document/u);
  assert.equal(calls.some(([kind]) => kind === 'read_references'), false);
  const enabled = await application.prepareRoleInput({ ...input, sessionId: 'session-b', referenceAttachments: undefined });
  assert.match(enabled.context, /docs\/checklist.md/u);
  assert.equal(calls.some(([kind]) => kind === 'read_references'), true);
  assert.deepEqual(seen, [['Research', 'session-a'], ['Research', 'session-b']]);
});

test('puts only validated explicitly selected documents into user-facing role context', async () => {
  const selected = { paths: ['docs/brief.md'], expectedSourceHashes: { 'docs/brief.md': 'b'.repeat(64) } };
  const { calls, application } = setup();
  const roleInput = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'Summarize this brief.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Summarize this brief."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, referenceAttachments: selected });
  assert.match(roleInput.context, /Attach this selected document\./u);
  assert.match(roleInput.context, /"is_explicit_attachment":true/u);
  const selectionCall = calls.find(([kind]) => kind === 'read_explicit')[2];
  assert.deepEqual(selectionCall.paths, selected.paths);
  assert.deepEqual(selectionCall.expectedSourceHashes, selected.expectedSourceHashes);
  assert.equal(calls.some(([kind]) => kind === 'read_references'), true);
  for (const role of ['core', 'router', 'context_compressor', 'session_namer', 'reporter']) {
    calls.length = 0;
    const internal = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
      stage: { role }, input: { goal: 'Summarize this brief.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Summarize this brief."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, referenceAttachments: selected });
    assert.equal(internal.context, undefined);
    assert.equal(calls.some(([kind]) => kind === 'read_explicit'), false);
  }
});

test('deduplicates explicit and searched references using injected OS path identity', async () => {
  const referenceFile = () => ({ path: 'docs/guide.md', sha256: 'd'.repeat(64), content_available: true,
    content: 'case distinct handbook procedures', already_in_workspace_snapshot: false });
  const explicitReferences = [{ path: 'docs/Guide.md', line_start: 1, line_end: 1,
    source_sha256: 'b'.repeat(64), content_sha256: 'c'.repeat(64), source_members: [], source_pages: [],
    content: 'explicit selected material', already_in_workspace_snapshot: false, matched_terms: [],
    retrieval_mode: 'explicit_attachment', is_explicit_attachment: true }];
  const request = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' },
    input: { goal: 'case distinct handbook procedures', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["case distinct handbook procedures"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, referenceAttachments: { paths: ['docs/Guide.md'],
      expectedSourceHashes: { 'docs/Guide.md': 'b'.repeat(64) } } };

  const posix = setup({ paths: createNodePathAdapter({ platform: 'linux' }), referenceFile, explicitReferences });
  const posixInput = await posix.application.prepareRoleInput(request);
  assert.match(posixInput.context, /docs\/guide\.md:1-1/u,
    'POSIX must keep a case-distinct automatic reference beside the explicit attachment');
  assert.match(posixInput.context, /docs\/Guide\.md:1-1/u);

  const windows = setup({ paths: createNodePathAdapter({ platform: 'win32' }), referenceFile, explicitReferences });
  const windowsInput = await windows.application.prepareRoleInput(request);
  assert.match(windowsInput.context, /docs\/Guide\.md:1-1/u);
  assert.doesNotMatch(windowsInput.context, /docs\/guide\.md:1-1/u,
    'Windows must treat case-only path spellings as the same selected file');
});

test('fails selected attachment preparation before role execution when selection hashes are stale', async () => {
  const { application } = setup({ explicitReferences: () => { throw Object.assign(new Error('Selected document changed since selection.'), {
    code: 'WORKSPACE_REFERENCE_CHANGED',
  }); } });
  await assert.rejects(application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'executor' }, input: { goal: 'Use the selected brief.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Use the selected brief."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} },
    referenceAttachments: { paths: ['docs/brief.md'], expectedSourceHashes: { 'docs/brief.md': 'b'.repeat(64) } } }),
  { code: 'WORKSPACE_REFERENCE_CHANGED' });
});

test('projects current workspace evidence into role input and commits a validated change plan', async () => {
  const { calls, application } = setup();
  const input = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {}, input: { goal: 'change', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["change"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
  assert.deepEqual(input.workspace_files, [{ path: 'a.txt', content: 'old' }]);
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', result: {
    file_changes: [{ path: 'a.txt' }], commands: [],
  } });
  const committed = await application.commitStageResult({ validation, task: {} });
  assert.deepEqual(committed, { files_changed: ['a.txt'], file_operations: [{ path: 'a.txt', action: 'modify' }], commands_run: [] });
  assert.deepEqual(calls.map(([kind]) => kind), ['resolve', 'read', 'resolve', 'prepare', 'commit']);
});

test('矛盾する成果物操作は作業領域の解決や変更準備より前に拒否する', async () => {
  const { calls, application } = setup();
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a',
    task: { interpretation: { artifact: { actions: [{ path: 'report.md', action: 'create' }, { path: 'report.md', action: 'delete' }] } } },
    result: { file_changes: [{ path: 'report.md', action: 'create' }], commands: [] } }),
  { code: 'ARTIFACT_ACTION_CONFLICT' });
  assert.deepEqual(calls, []);
});

test('rejects an Executor plan with missing requested headings before commit and accepts complete ordered content', async () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope", "Risks", and "Recovery" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the exact headings \"Scope\", \"Risks\", and \"Recovery\" in this order."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks","Recovery"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const proposal = { file_changes: [{ path: 'brief.md', action: 'create' }], commands: [] };
  const rejected = setup({ proposedFiles: { 'brief.md': '# Scope\nText.\n# Recovery\nRollback.' } });
  await assert.rejects(rejected.application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: proposal }),
    { code: 'ARTIFACT_HEADINGS_MISSING' });
  assert.equal(rejected.calls.some(([kind]) => kind === 'commit'), false,
    '見出し検証に失敗したplanをcommitしてはいけません');

  const accepted = setup({ proposedFiles: { 'brief.md': '# Scope\nText.\n# Risks\nRisk.\n# Recovery\nRollback.' } });
  const validation = await accepted.application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: proposal });
  assert.equal(validation.plan[0].relativePath, 'brief.md');
  assert.equal(validation.changeReview.files[0].action, 'create');
  assert.equal(validation.changeReview.files[0].path, 'brief.md');
  assert.deepEqual(validation.changeReview.commandIds, []);
  assert.equal(accepted.calls.some(([kind]) => kind === 'commit'), false, '検証はcommit前に完了します');
});

test('validates structured artifact sections by converting them to the exact workspace create diff', async () => {
  const task = { goal: 'Create brief.md with the headings "Scope" and "Risks" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the headings \"Scope\" and \"Risks\" in this order.","Put exactly one bullet under each heading."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Put exactly one bullet under each heading.'] };
  const proposal = { result: 'prepared', role_text: '作成しました', commands: [],
    artifact_sections: { Scope: '- Known scope', Risks: '- Unknown risk' } };
  const { calls, application } = setup({ proposedFiles: { 'brief.md': 'Scope\n- Known scope\nRisks\n- Unknown risk' } });
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: proposal });
  assert.deepEqual(validation.normalizedResult.file_changes[0], {
    path: 'brief.md', action: 'create', base_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    operations: [{ op: 'insert', count: 0, lines: ['Scope', '- Known scope', 'Risks', '- Unknown risk'] }],
  });
  assert.deepEqual(calls.find(([kind]) => kind === 'prepare')[2], validation.normalizedResult.file_changes);
  assert.equal(calls.some(([kind]) => kind === 'commit'), false);
});

test('rejects missing paths, excess lines, and unlabeled bullets before workspace commit', async () => {
  const proposal = { file_changes: [{ path: 'brief.md', action: 'create' }], commands: [] };
  const cases = [
    { task: { goal: 'Create docs/required.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/required.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/required.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} }, content: 'content', code: 'ARTIFACT_PATH_MISSING' },
    { task: { goal: 'Create brief.md with at most 2 lines.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with at most 2 lines."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":2,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} }, content: 'one\ntwo\nthree', code: 'ARTIFACT_LINE_LIMIT_EXCEEDED' },
    { task: { goal: 'Create brief.md and prefix every bullet with "Finding:".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md and prefix every bullet with \"Finding:\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":["Finding:"],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} }, content: '- unlabeled', code: 'ARTIFACT_BULLET_LABEL_INVALID' },
    { task: { goal: 'Create brief.md with exactly 2 bullets.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with exactly 2 bullets."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":2,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} }, content: '- one\n- two\n- three', code: 'ARTIFACT_BULLET_COUNT_INVALID' },
    { task: { goal: 'Create brief.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} }, content: 'content', action: 'modify', code: 'ARTIFACT_ACTION_INVALID' },
  ];
  for (const item of cases) {
    const setupResult = setup({ proposedFiles: { 'brief.md': item.content } });
    const candidate = item.action ? { ...proposal, file_changes: [{ path: 'brief.md', action: item.action }] } : proposal;
    await assert.rejects(setupResult.application.validateStageResult({ projectName: 'Research',
      sessionId: 'session-a', task: item.task, result: candidate }), { code: item.code });
    assert.equal(setupResult.calls.some(([kind]) => kind === 'commit'), false, `${item.code}後にcommitしない`);
    if (item.code === 'ARTIFACT_ACTION_INVALID') assert.equal(setupResult.calls.some(([kind]) => kind === 'prepare'), false);
  }
});

test('参照ファイルの変更を要求せず明示された作成だけをcommit前に検証する', async () => {
  const task = { goal: 'Create docs/summary.md using docs/source.md as a reference.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/summary.md using docs/source.md as a reference."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/summary.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const proposal = { file_changes: [{ path: 'docs/summary.md', action: 'create' }], commands: [] };
  const accepted = setup({ proposedFiles: { 'docs/summary.md': 'Summary' } });
  const validation = await accepted.application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: proposal });
  assert.equal(validation.plan[0].relativePath, 'docs/summary.md');
  assert.equal(accepted.calls.some(([kind]) => kind === 'commit'), false);

  for (const changes of [[], [{ path: 'docs/summary.md', action: 'modify' }],
    [...proposal.file_changes, { path: 'docs/source.md', action: 'modify' }]]) {
    const rejected = setup();
    await assert.rejects(rejected.application.validateStageResult({ projectName: 'Research', sessionId: 'session-a',
      task, result: { file_changes: changes, commands: [] } }),
    (error) => ['ARTIFACT_CHANGE_COUNT_INVALID', 'ARTIFACT_ACTION_INVALID'].includes(error.code));
    assert.equal(rejected.calls.some(([kind]) => kind === 'prepare' || kind === 'commit'), false);
  }
});

test('変更禁止ファイルへの操作はworkspace準備前に拒否する', async () => {
  const { application, calls } = setup();
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a',
    task: { goal: 'Do not modify README.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Do not modify README.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":["README.md"]}} },
    result: { file_changes: [{ path: 'README.md', action: 'modify' }], commands: [] } }),
  { code: 'ARTIFACT_ACTION_FORBIDDEN' });
  assert.deepEqual(calls, []);
});

test('指定範囲の箇条書きラベル違反を適用前と再検証時に拒否する', async () => {
  const task = { goal: 'Create brief.md with headings "Scope", "Risks", and "Plan".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with headings \"Scope\", \"Risks\", and \"Plan\".","Put exactly one bullet under each heading.","第1〜第2見出しの箇条書きの冒頭に「提案:」を付ける。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks","Plan"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[],"scoped_labels":[{"start":1,"end":2,"labels":["提案:"]}]}},
    constraints: ['Put exactly one bullet under each heading.', '第1〜第2見出しの箇条書きの冒頭に「提案:」を付ける。'] };
  const content = '# Scope\n- 提案: 範囲\n# Risks\n- リスク\n# Plan\n- 計画';
  const { application, calls } = setup({ proposedFiles: { 'brief.md': content },
    workspaceFiles: [{ path: 'brief.md', content_available: true, content }] });
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task,
    result: { file_changes: [{ path: 'brief.md', action: 'create' }], commands: [] } }),
  { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
  assert.equal(calls.some(([kind]) => kind === 'commit'), false);
  const verified = await application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a', task,
    state: { history: [{ role: 'executor', status: 'complete', files_changed: ['brief.md'],
      file_operations: [{ path: 'brief.md', action: 'create' }] }] },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] checked brief.md',
      '[request-criterion-2] checked heading bullet labels', '[request-criterion-3] checked scope'] } });
  assert.equal(verified.verified, false);
  assert.match(verified.findings.join(' '), /Risks/u);
});

test('日本語の検証証拠に隣接する要求ファイル名を実ファイルと照合する', async () => {
  const task = { goal: 'Fix discount_pricing.py. Add test_discount_pricing.py with a regression assertion.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Fix discount_pricing.py.","Add test_discount_pricing.py with a regression assertion."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"discount_pricing.py","action":"modify"},{"path":"test_discount_pricing.py","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const { application } = setup({ workspaceFiles: [
    { path: 'discount_pricing.py', content_available: true, content: 'return subtotal_cents - subtotal_cents * discount_percent // 100' },
    { path: 'test_discount_pricing.py', content_available: true, content: 'assert discounted_cents(200, 10) == 180' },
  ] });
  const result = await application.validateVerifierResult({ task, state: { history: [{ role: 'executor', status: 'complete',
    files_changed: ['discount_pricing.py', 'test_discount_pricing.py'], file_operations: [
      { path: 'discount_pricing.py', action: 'modify' }, { path: 'test_discount_pricing.py', action: 'create' },
    ] }] }, result: { verified: true, findings: [], evidence: [
      "[request-criterion-1] `discount_pricing.py` 内の計算式が修正され、`test_discount_pricing.py` 内の 'assert discounted_cents(200, 10) == 180' を確認した。",
      '[request-criterion-2] `test_discount_pricing.py` に回帰アサーションを追加した。',
    ] } });
  assert.equal(result.verified, true, JSON.stringify(result.findings));
  assert.ok(result.evidence.some((entry) => entry.includes('test_discount_pricing.py')));
});

test('verifier local checks normalize unsupported success and append current artifact evidence', async () => {
  const committed = (path, action) => ({ history: [{ role: 'executor', status: 'complete',
    files_changed: [path], file_operations: [{ path, action }] }] });
  const task = { goal: 'Update docs/report.md with the exact heading "Summary" and at most 3 lines.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Update docs/report.md with the exact heading \"Summary\" and at most 3 lines."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Summary"],"require_order":false,"max_lines":3,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/report.md","action":"modify"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const { application } = setup({ workspaceFiles: [{ path: 'docs/report.md', content_available: true,
    content: '# Summary\nResult.\n' }] });
  const verified = await application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a', task,
    state: committed('docs/report.md', 'modify'),
    input: { phase_data: { files_changed: ['docs/report.md'], file_operations: [{ path: 'docs/report.md', action: 'modify' }] } },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] docs/report.md contains Summary in 2 lines'] } });
  assert.equal(verified.verified, true);
  assert.ok(verified.evidence.some((entry) => entry.includes('docs/report.md')));
  assert.ok(verified.evidence.some((entry) => entry.includes('Summary') && entry.includes('line 1')));
  assert.ok(verified.evidence.some((entry) => entry.startsWith('[artifact-path-1] docs/report.md:')));
  assert.ok(verified.evidence.some((entry) => entry.startsWith('[artifact-heading-1] docs/report.md:')));
  assert.ok(verified.evidence.some((entry) => entry.startsWith('[artifact-line-limit] docs/report.md:')));

  const invalid = setup({ workspaceFiles: [{ path: 'docs/report.md', content_available: true, content: '# Other\n' }] });
  const rejected = await invalid.application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a', task,
    state: committed('docs/report.md', 'modify'),
    input: { phase_data: { files_changed: ['docs/report.md'], file_operations: [{ path: 'docs/report.md', action: 'modify' }] } },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] docs/report.md contains Summary in 2 lines'] } });
  assert.equal(rejected.verified, false);
  assert.match(rejected.findings.join(' '), /Summary/u);

  const wrongOperation = setup({ workspaceFiles: [{ path: 'docs/report.md', content_available: true, content: '# Summary\nResult.\n' }] });
  const operationRejected = await wrongOperation.application.validateVerifierResult({ projectName: 'Research',
    state: committed('docs/report.md', 'create'),
    sessionId: 'session-a', task, input: { phase_data: { files_changed: ['docs/report.md'],
      file_operations: [{ path: 'docs/report.md', action: 'create' }] } },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] docs/report.md contains Summary in 2 lines'] } });
  assert.equal(operationRejected.verified, false);
  assert.match(operationRejected.findings.join(' '), /modify/u);

  const deleted = setup({ workspaceFiles: [] });
  const deletionVerified = await deleted.application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a',
    state: committed('docs/obsolete.md', 'delete'),
    task: { goal: 'Delete docs/obsolete.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Delete docs/obsolete.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/obsolete.md","action":"delete"}],"unknowns_heading":"","forbidden_paths":[]}} },
    input: { phase_data: { files_changed: ['docs/obsolete.md'],
      file_operations: [{ path: 'docs/obsolete.md', action: 'delete' }] } },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] docs/obsolete.md no longer exists'] } });
  assert.equal(deletionVerified.verified, true);
  assert.ok(deletionVerified.evidence.some((item) => item.startsWith('[artifact-operation-1] docs/obsolete.md: committed delete')));
});

test('Verifierの証拠が別ファイルだけを指す場合は実ファイルがあっても肯定しない', async () => {
  const { application } = setup({ workspaceFiles: [{ path: 'brief.md', content_available: true, content: '# Scope\n' }] });
  const result = await application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a',
    task: { goal: 'Create brief.md with heading "Scope".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with heading \"Scope\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} },
    state: { history: [{ role: 'executor', status: 'complete', files_changed: ['brief.md'],
      file_operations: [{ path: 'brief.md', action: 'create' }] }] },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] other.md contains Scope.'] } });
  assert.equal(result.verified, false);
  assert.match(result.findings.join(' '), /brief\.md/u);
});

test('Verifierの成果物証拠は同名の別パスや拡張子の追加を許可しない', async () => {
  const { application } = setup({ workspaceFiles: [{ path: 'docs/brief.md', content_available: true, content: '# Scope\n' }] });
  const task = { goal: 'Create docs/brief.md with heading "Scope".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/brief.md with heading \"Scope\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const state = { history: [{ role: 'executor', status: 'complete', files_changed: ['docs/brief.md'],
    file_operations: [{ path: 'docs/brief.md', action: 'create' }] }] };
  for (const path of ['other/docs/brief.md', 'docs/brief.md.bak', 'docs/brief.md/child', '../docs/brief.md', 'docs/brief.md2']) {
    const result = await application.validateVerifierResult({ task, state,
      result: { verified: true, findings: [], evidence: ['[request-criterion-1] ' + path + ' contains Scope'] } });
    assert.equal(result.verified, false, path);
  }
  for (const path of ['docs/brief.md.', '`./docs/brief.md`', '「docs/brief.md」', 'docs\\brief.md:']) {
    const result = await application.validateVerifierResult({ task, state,
      result: { verified: true, findings: [], evidence: ['[request-criterion-1] ' + path + ' contains Scope'] } });
    assert.equal(result.verified, true, path);
  }
});

test('Verifierは途中のReviewerを越えて同じCore実行の確定済み変更を検査する', async () => {
  const { application } = setup({ workspaceFiles: [{ path: 'docs/report.md', content_available: true, content: '# Summary\n' }] });
  const task = { goal: 'Update docs/report.md with the exact heading "Summary".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Update docs/report.md with the exact heading \"Summary\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Summary"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/report.md","action":"modify"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { verified: true, findings: [], evidence: ['[request-criterion-1] docs/report.md contains Summary'] };
  const executor = { role: 'executor', status: 'complete', files_changed: ['docs/report.md'],
    file_operations: [{ path: 'docs/report.md', action: 'modify' }] };
  const reviewer = { role: 'reviewer', status: 'complete', files_changed: [], file_operations: [] };
  const verified = await application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a', task,
    state: { history: [{ role: 'core', status: 'complete' }, executor, reviewer] },
    input: { phase_data: { files_changed: [], file_operations: [] } }, result });
  assert.equal(verified.verified, true);
  assert.ok(verified.evidence.some((item) => item.startsWith('[artifact-operation-1] docs/report.md: committed modify')));
  const stale = await application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a', task,
    state: { history: [executor, { role: 'core', status: 'complete' }, reviewer] },
    input: { phase_data: { files_changed: ['docs/report.md'], file_operations: executor.file_operations } }, result });
  assert.equal(stale.verified, false, '前のCore実行の変更を流用しない');
});

test('削除後に再作成されたファイルを削除済みとして検証しない', async () => {
  const { application } = setup({ workspaceFiles: [{ path: 'docs/obsolete.md', content_available: true, content: 'recreated' }] });
  const state = { history: [{ role: 'executor', status: 'complete', files_changed: ['docs/obsolete.md'],
    file_operations: [{ path: 'docs/obsolete.md', action: 'delete' }] }] };
  const result = await application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a',
    task: { goal: 'Delete docs/obsolete.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Delete docs/obsolete.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/obsolete.md","action":"delete"}],"unknowns_heading":"","forbidden_paths":[]}} }, state, result: { verified: true, findings: [],
      evidence: ['[request-criterion-1] docs/obsolete.md was deleted'] } });
  assert.equal(result.verified, false);
  assert.match(result.findings.join(' '), /docs\/obsolete\.md/u);
});

test('verifier cannot accept success without evidence for every supplied planner criterion', async () => {
  const { application, calls } = setup();
  const state = { history: [{ role: 'planner', status: 'complete',
    result: { success_criteria: ['Check the result', 'Check the test outcome'] } }] };
  const task = { goal: 'Review the result', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Review the result","Include sources"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}}, constraints: ['Include sources'] };
  const rejected = await application.validateVerifierResult({ task, state,
    result: { verified: true, findings: [], evidence: ['[plan-criterion-1] inspected result'] } });
  assert.equal(rejected.verified, false);
  assert.match(rejected.findings.join(' '), /plan-criterion-2/u);
  assert.equal(calls.length, 0, 'missing criterion evidence must be rejected before workspace access');
  const incomplete = await application.validateVerifierResult({ task, state,
    result: { verified: true, findings: [], evidence: ['[plan-criterion-1] inspected result', '[plan-criterion-2] exit 0'] } });
  assert.equal(incomplete.verified, false);
  assert.match(incomplete.findings.join(' '), /request-criterion-2/u);
  assert.deepEqual(calls, []);
  const accepted = await application.validateVerifierResult({ task, state,
    result: { verified: true, findings: [], evidence: ['[plan-criterion-1] inspected result', '[plan-criterion-2] exit 0',
      '[request-criterion-1] reviewed result', '[request-criterion-2] sources present'] } });
  assert.equal(accepted.verified, true);
});

test('未検証の理由だけの証拠ではVerifier成功を許可せず副作用も起こさない', async () => {
  const { application, calls } = setup();
  const task = { goal: 'Check output', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Check output"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}}, constraints: [] };
  const state = { history: [{ role: 'core', status: 'complete' }] };
  const result = await application.validateVerifierResult({ task, state,
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] Not verified: access denied'] } });
  assert.equal(result.verified, false);
  assert.match(result.findings.join(' '), /request-criterion-1/u);
  assert.deepEqual(calls, []);
});

test('verifier without a planner must cover the request and each explicit constraint', async () => {
  const { application, calls } = setup();
  const task = { goal: 'Write a report', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Write a report","Include sources"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}}, constraints: ['Include sources'] };
  const state = { history: [{ role: 'core', status: 'complete' }] };
  const rejected = await application.validateVerifierResult({ task, state,
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] report exists'] } });
  assert.equal(rejected.verified, false);
  assert.match(rejected.findings.join(' '), /request-criterion-2/u);
  assert.deepEqual(calls, []);
  const accepted = await application.validateVerifierResult({ task, state,
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] report exists',
      '[request-criterion-2] sources section exists'] } });
  assert.equal(accepted.verified, true);
});

test('adds persisted knowledge evidence only to eligible role input and propagates retrieval failures', async () => {
  const calls = [];
  const { application } = setup();
  const integrated = createWorkspaceExecutionApplication({
    resolveWorkspace: async () => '/synthetic/session/workspace',
    workspaceChanges: {
      async readWorkspaceFiles() { return []; },
      async prepareChanges() { return []; }, async commitChanges() { return { files_changed: [] }; },
    }, commandSettings: {}, testCommandRegex, processRunner: { async run() { return { timed_out: false, exit_code: 0 }; } },
    getKnowledgeEvidence: async (input) => { calls.push(input); return [{ id: 'n1', title: 'Note', content: 'Evidence',
      source: 'fixture', matched_keywords: ['topic'], activation_depth: 0, triggered_by_note_ids: [] }]; },
  });
  const roleInput = await integrated.prepareRoleInput({ projectName: 'P', sessionId: 'session-x', task: {},
    stage: { role: 'researcher' }, input: { goal: 'topic', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["topic"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
  assert.match(roleInput.context, /Evidence/u);
  assert.deepEqual(calls, [{ projectName: 'P', sessionId: 'session-x', request: 'topic' }]);
  calls.length = 0;
  await integrated.prepareRoleInput({ projectName: 'P', sessionId: 'session-x', task: {},
    stage: { role: 'reporter' }, input: { goal: 'topic', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["topic"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
  assert.equal(calls.length, 0);
  const failing = createWorkspaceExecutionApplication({
    resolveWorkspace: async () => '/synthetic/session/workspace', workspaceChanges: {
      async readWorkspaceFiles() { return []; }, async prepareChanges() { return []; }, async commitChanges() { return { files_changed: [] }; },
    }, commandSettings: {}, testCommandRegex, processRunner: { async run() {} },
    getKnowledgeEvidence: async () => { throw new Error('catalog rejected'); },
  });
  await assert.rejects(failing.prepareRoleInput({ projectName: 'P', sessionId: 'session-x', task: {},
    stage: { role: 'researcher' }, input: { goal: 'topic', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["topic"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } }), /catalog rejected/u);
  assert.equal(typeof application.prepareRoleInput, 'function');
});

test('uses selected local embeddings for semantic role context and caches identical results across roles', async () => {
  const profile = { host: 'localhost', port: 5001, embedding_model_id: 'local/embed', embedding_path: '/v1/embeddings' };
  const embedded = [];
  const { application } = setup({ getEmbeddingProfile: async () => profile,
    embedWorkspaceTexts: async (selected, texts) => {
      embedded.push({ selected, texts });
      return [[1, 0], [0.9, 0.1]];
    } });
  const first = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'recover interrupted run', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["recover interrupted run"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
  assert.match(first.context, /"retrieval_mode":"hybrid"/u);
  assert.match(first.context, /"keyword_rank":null,"embedding_rank":1/u);
  assert.match(first.context, /"similarity":0.993884/u);
  const second = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'executor' }, input: { goal: 'recover interrupted run', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["recover interrupted run"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
  assert.equal(second.context, first.context);
  assert.equal(embedded.length, 1);
  assert.equal(embedded[0].selected, profile);
  assert.deepEqual(embedded[0].texts, ['recover interrupted run', 'workspace recovery checkpoint restore']);
});

test('falls back explicitly on an unavailable local embedding service and retries on the next role', async () => {
  const events = [];
  let attempts = 0;
  const { application } = setup({ getEmbeddingProfile: async () => ({ host: '127.0.0.1', port: 5001,
    embedding_model_id: 'local/embed' }), embedWorkspaceTexts: async () => {
    attempts += 1;
    if (attempts === 1) throw Object.assign(new Error('synthetic endpoint failure'), { code: 'WORKSPACE_EMBEDDING_UNAVAILABLE' });
    return [[1, 0], [1, 0]];
  }, onReferenceEmbeddingFallback: (event) => events.push(event) });
  const input = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' },
    input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } };
  const fallback = await application.prepareRoleInput(input);
  assert.match(fallback.context, /"retrieval_mode":"bm25"/u);
  assert.match(fallback.context, /埋め込み検索を利用できない/u);
  assert.deepEqual(events, [{ projectName: 'Research', sessionId: 'session-a' }]);
  const recovered = await application.prepareRoleInput(input);
  assert.match(recovered.context, /"retrieval_mode":"hybrid"/u);
  assert.equal(attempts, 2);
});

test('意味検索必須では未設定・失敗を通知し、語彙結果をキャッシュしない', async () => {
  let required = false;
  let profile = null;
  const events = [];
  const { application } = setup({ getReferenceSettings: async () => ({ reference_semantic_required: required }),
    getEmbeddingProfile: async () => profile,
    embedWorkspaceTexts: async () => { throw Object.assign(new Error('offline'), { code: 'WORKSPACE_EMBEDDING_UNAVAILABLE' }); },
    onReferenceEmbeddingFallback: (event) => events.push(event) });
  const input = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' },
    input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } };
  assert.match((await application.prepareRoleInput(input)).context, /"retrieval_mode":"bm25"/u);
  required = true;
  const missing = await application.prepareRoleInput(input);
  assert.doesNotMatch(missing.context, /"retrieval_mode"/u);
  assert.match(missing.context, /自動検索結果は使用しません/u);
  profile = { embedding_model_id: 'local' };
  const failed = await application.prepareRoleInput(input);
  assert.doesNotMatch(failed.context, /"retrieval_mode"/u);
  assert.equal(events.length, 2);
  assert.ok(events.every((event) => event.semanticRequired === true));
});

test('rejects invalid embedding responses instead of hiding contract failures', async () => {
  const { application } = setup({ getEmbeddingProfile: async () => ({ host: '127.0.0.1', port: 5001,
    embedding_model_id: 'local/embed' }), embedWorkspaceTexts: async () => { throw new TypeError('synthetic invalid response'); } });
  await assert.rejects(application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } }), /synthetic invalid response/u);
});

test('invalidates cached semantic results when the workspace source hash changes', async () => {
  const profile = { host: 'localhost', port: 5001, embedding_model_id: 'local/embed' };
  let sourceHash = 'a'.repeat(64);
  let embeddingCalls = 0;
  const { application } = setup({ getEmbeddingProfile: async () => profile,
    referenceFile: () => ({ path: 'docs/checklist.md', sha256: sourceHash, content_available: true,
      content: 'workspace recovery checkpoint restore', already_in_workspace_snapshot: false }),
    embedWorkspaceTexts: async () => { embeddingCalls += 1; return [[1, 0], [1, 0]]; } });
  const input = { goal: 'recover interrupted run', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["recover interrupted run"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} };
  const request = { projectName: 'Research', sessionId: 'session-a', task: {}, stage: { role: 'researcher' }, input };
  await application.prepareRoleInput(request);
  await application.prepareRoleInput(request);
  assert.equal(embeddingCalls, 1);
  sourceHash = 'b'.repeat(64);
  await application.prepareRoleInput(request);
  assert.equal(embeddingCalls, 2);
});

test('retrieves bounded workspace references only for workflow roles and keeps internal prompts free of them', async () => {
  const unsupported = [];
  const extractionFailures = [];
  const { calls, application } = setup({ onUnsupportedReferenceExtensions: (event) => unsupported.push(event),
    onReferenceExtractionFailures: (event) => extractionFailures.push(event) });
  const roleInput = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
  assert.equal(roleInput.context.includes('workspace recovery checkpoint restore'), true);
  assert.match(roleInput.context, /docs\/checklist\.md:1-1/u);
  assert.deepEqual(roleInput.workspace_files, [{ path: 'a.txt', content: 'old' }]);
  assert.equal(calls.some(([kind]) => kind === 'read_references'), true);
  assert.deepEqual(unsupported, [{ projectName: 'Research', sessionId: 'session-a', extensions: ['.epub'] }]);
  assert.deepEqual(extractionFailures, [{ projectName: 'Research', sessionId: 'session-a', extensions: ['.pdf'] }]);

  for (const role of ['core', 'router', 'context_compressor', 'session_namer', 'reporter']) {
    calls.length = 0;
    const internalInput = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
      stage: { role }, input: { goal: 'workspace recovery checkpoint', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["workspace recovery checkpoint"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} } });
    assert.equal(internalInput.context, undefined, `${role} must not receive retrieved workspace references`);
    assert.equal(calls.some(([kind]) => kind === 'read_references'), false, `${role} must not trigger reference scans`);
  }
});

test('rejects unapproved commands before preparing or applying any file changes', async () => {
  const { calls, application } = setup();
  await assert.rejects(application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', result: {
    file_changes: [{ path: 'a.txt' }], commands: [{ command_id: 'git_status', arguments: [] }],
  } }), { code: 'COMMAND_NOT_APPROVED' });
  assert.deepEqual(calls.map(([kind]) => kind), []);
});

test('validates commands before file changes and executes them under the retained journal', async () => {
  const { calls, application } = setup();
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: createHash('sha256').update(JSON.stringify({ id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 })).digest('hex'),
  } };
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: {
    file_changes: [{ path: 'a.txt' }], commands: [{ command_id: 'git_status', arguments: ['status'] }],
  } });
  const committed = await application.commitStageResult({ validation, task });
  assert.deepEqual(committed, { files_changed: ['a.txt'], file_operations: [{ path: 'a.txt', action: 'modify' }],
    commands_run: [{ command_id: 'git_status', exit_code: 0, timed_out: false }] });
  assert.deepEqual(calls.map(([kind]) => kind), ['resolve', 'prepare', 'commit', 'run', 'finalize']);
  assert.deepEqual(calls[2][3], { retainJournal: true });
});

test('recovers the workspace journal and fails when an approved process exits unsuccessfully', async () => {
  const { calls, application } = setup({ runnerResult: {
    command_id: 'git_status', exit_code: 2, timed_out: false, stdout: '', stderr: 'failure',
  } });
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: hashText(JSON.stringify({
      id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5,
    })),
  } };
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: {
    file_changes: [{ path: 'a.txt' }], commands: [{ command_id: 'git_status', arguments: ['status'] }],
  } });

  await assert.rejects(application.commitStageResult({ validation, task }), { code: 'PROCESS_EXIT_UNSUCCESSFUL' });
  assert.deepEqual(calls.map(([kind]) => kind), ['resolve', 'prepare', 'commit', 'run', 'recover']);
});

test('停止信号を承認済みコマンドへ渡し、終了を確認できない場合は復元を開始しない', async () => {
  const error = Object.assign(new Error('Process tree did not close.'), { code: 'PROCESS_TERMINATION_UNCONFIRMED' });
  const { calls, application } = setup({ runnerError: error });
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: hashText(JSON.stringify({ id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 })),
  } };
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task,
    result: { file_changes: [{ path: 'a.txt' }], commands: [{ command_id: 'git_status', arguments: ['status'] }] } });
  const controller = new AbortController();
  await assert.rejects(application.commitStageResult({ validation, task, signal: controller.signal }), error);
  assert.equal(calls.find(([kind]) => kind === 'run')[3].signal, controller.signal);
  assert.equal(calls.some(([kind]) => kind === 'recover'), false);
});

test('recovers the workspace journal and fails when an approved process times out', async () => {
  const { calls, application } = setup({ runnerResult: {
    command_id: 'git_status', exit_code: null, timed_out: true, stdout: '', stderr: '',
  } });
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: createHash('sha256').update(JSON.stringify({
      id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5,
    })).digest('hex'),
  } };
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', task, result: {
    file_changes: [{ path: 'a.txt' }], commands: [{ command_id: 'git_status', arguments: ['status'] }],
  } });

  await assert.rejects(application.commitStageResult({ validation, task }), { code: 'PROCESS_EXIT_UNSUCCESSFUL' });
  assert.deepEqual(calls.map(([kind]) => kind), ['resolve', 'prepare', 'commit', 'run', 'recover']);
});

test('projects only task-approved commands into the Executor role input', async () => {
  const { application } = setup();
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: createHash('sha256').update(JSON.stringify({
      id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5,
    })).digest('hex'),
  } };
  assert.deepEqual(application.getAllowedCommands(task), [
    { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 },
  ]);
  assert.throws(() => application.getAllowedCommands({
    approved_command_ids: ['git_status'], approved_command_policy_hashes: { git_status: '0'.repeat(64) },
  }), { code: 'COMMAND_APPROVAL_STALE' });
});

test('requires explicit filesystem and validation ports', () => {
  assert.throws(() => createWorkspaceExecutionApplication({}), /workspace/i);
});

test('検証証拠の明示引用を実作業領域と照合してから成功を認める', async () => {
  const { application } = setup({ workspaceFiles: [{ path: 'brief.md', content_available: true, content: 'Actual passage' }] });
  const verify = (quote) => application.validateVerifierResult({ projectName: 'Research', sessionId: 'session-a',
    task: { goal: 'Review the report.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Review the report."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, state: { history: [] },
    result: { verified: true, findings: [], evidence: ['[request-criterion-1] reviewed [[artifact-quote]] '
      + JSON.stringify({ path: 'brief.md', quote })] } });
  assert.equal((await verify('Actual passage')).verified, true);
  await assert.rejects(verify('Invented passage'), { code: 'ARTIFACT_QUOTE_MISMATCH' });
});
