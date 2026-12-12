import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorkspaceExecutionApplication } from '../../src/application/workspace-execution-application.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

const testCommandRegex = (pattern, input) => new RegExp(pattern).test(input);
const hashText = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

function setup({ runnerResult = { command_id: 'git_status', exit_code: 0, timed_out: false }, onUnsupportedReferenceExtensions = () => {},
  onReferenceExtractionFailures = () => {}, getEmbeddingProfile, embedWorkspaceTexts, referenceFile, explicitReferences,
  paths = createNodePathAdapter() } = {}) {
  const calls = [];
  const resolveWorkspace = async (input) => { calls.push(['resolve', input.projectName, input.sessionId]); return '/synthetic/session/workspace'; };
  const workspaceChanges = {
    async readWorkspaceFiles(root, limits) { calls.push(['read', root, limits]); return [{ path: 'a.txt', content: 'old' }]; },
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
    async prepareChanges(root, changes) { calls.push(['prepare', root, changes]); return [{ relativePath: changes[0]?.path ?? '' }]; },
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
    processRunner: { async run(command, cwd) { calls.push(['run', cwd, command]); return structuredClone(runnerResult); } },
    getEmbeddingProfile, embedWorkspaceTexts,
    workspaceSettings: { max_file_bytes: 64, max_total_bytes: 128, reference_max_file_bytes: 1024,
      reference_max_total_bytes: 2048, reference_max_files: 10, ignored_directories: ['.git'] },
    hashText, onUnsupportedReferenceExtensions, onReferenceExtractionFailures,
  }) };
}

test('puts only validated explicitly selected documents into user-facing role context', async () => {
  const selected = { paths: ['docs/brief.md'], expectedSourceHashes: { 'docs/brief.md': 'b'.repeat(64) } };
  const { calls, application } = setup();
  const roleInput = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'Summarize this brief.' }, referenceAttachments: selected });
  assert.match(roleInput.context, /Attach this selected document\./u);
  assert.match(roleInput.context, /"is_explicit_attachment":true/u);
  const selectionCall = calls.find(([kind]) => kind === 'read_explicit')[2];
  assert.deepEqual(selectionCall.paths, selected.paths);
  assert.deepEqual(selectionCall.expectedSourceHashes, selected.expectedSourceHashes);
  assert.equal(calls.some(([kind]) => kind === 'read_references'), true);
  for (const role of ['core', 'router', 'context_compressor', 'session_namer', 'reporter']) {
    calls.length = 0;
    const internal = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
      stage: { role }, input: { goal: 'Summarize this brief.' }, referenceAttachments: selected });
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
    input: { goal: 'case distinct handbook procedures' }, referenceAttachments: { paths: ['docs/Guide.md'],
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
    stage: { role: 'executor' }, input: { goal: 'Use the selected brief.' },
    referenceAttachments: { paths: ['docs/brief.md'], expectedSourceHashes: { 'docs/brief.md': 'b'.repeat(64) } } }),
  { code: 'WORKSPACE_REFERENCE_CHANGED' });
});

test('projects current workspace evidence into role input and commits a validated change plan', async () => {
  const { calls, application } = setup();
  const input = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {}, input: { goal: 'change' } });
  assert.deepEqual(input.workspace_files, [{ path: 'a.txt', content: 'old' }]);
  const validation = await application.validateStageResult({ projectName: 'Research', sessionId: 'session-a', result: {
    file_changes: [{ path: 'a.txt' }], commands: [],
  } });
  const committed = await application.commitStageResult({ validation, task: {} });
  assert.deepEqual(committed, { files_changed: ['a.txt'], commands_run: [] });
  assert.deepEqual(calls.map(([kind]) => kind), ['resolve', 'read', 'resolve', 'prepare', 'commit']);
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
    stage: { role: 'researcher' }, input: { goal: 'topic' } });
  assert.match(roleInput.context, /Evidence/u);
  assert.deepEqual(calls, [{ projectName: 'P', sessionId: 'session-x', request: 'topic' }]);
  calls.length = 0;
  await integrated.prepareRoleInput({ projectName: 'P', sessionId: 'session-x', task: {},
    stage: { role: 'reporter' }, input: { goal: 'topic' } });
  assert.equal(calls.length, 0);
  const failing = createWorkspaceExecutionApplication({
    resolveWorkspace: async () => '/synthetic/session/workspace', workspaceChanges: {
      async readWorkspaceFiles() { return []; }, async prepareChanges() { return []; }, async commitChanges() { return { files_changed: [] }; },
    }, commandSettings: {}, testCommandRegex, processRunner: { async run() {} },
    getKnowledgeEvidence: async () => { throw new Error('catalog rejected'); },
  });
  await assert.rejects(failing.prepareRoleInput({ projectName: 'P', sessionId: 'session-x', task: {},
    stage: { role: 'researcher' }, input: { goal: 'topic' } }), /catalog rejected/u);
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
    stage: { role: 'researcher' }, input: { goal: 'recover interrupted run' } });
  assert.match(first.context, /"retrieval_mode":"local_embeddings"/u);
  assert.match(first.context, /"similarity":0.993884/u);
  const second = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'executor' }, input: { goal: 'recover interrupted run' } });
  assert.equal(second.context, first.context);
  assert.equal(embedded.length, 1);
  assert.equal(embedded[0].selected, profile);
  assert.deepEqual(embedded[0].texts, ['recover interrupted run', 'workspace recovery checkpoint restore']);
});

test('fails semantic reference retrieval instead of silently falling back to keyword search', async () => {
  const { application } = setup({ getEmbeddingProfile: async () => ({ host: '127.0.0.1', port: 5001,
    embedding_model_id: 'local/embed' }), embedWorkspaceTexts: async () => { throw new Error('synthetic endpoint failure'); } });
  await assert.rejects(application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
    stage: { role: 'researcher' }, input: { goal: 'workspace recovery checkpoint' } }), /synthetic endpoint failure/u);
});

test('invalidates cached semantic results when the workspace source hash changes', async () => {
  const profile = { host: 'localhost', port: 5001, embedding_model_id: 'local/embed' };
  let sourceHash = 'a'.repeat(64);
  let embeddingCalls = 0;
  const { application } = setup({ getEmbeddingProfile: async () => profile,
    referenceFile: () => ({ path: 'docs/checklist.md', sha256: sourceHash, content_available: true,
      content: 'workspace recovery checkpoint restore', already_in_workspace_snapshot: false }),
    embedWorkspaceTexts: async () => { embeddingCalls += 1; return [[1, 0], [1, 0]]; } });
  const input = { goal: 'recover interrupted run' };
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
    stage: { role: 'researcher' }, input: { goal: 'workspace recovery checkpoint' } });
  assert.equal(roleInput.context.includes('workspace recovery checkpoint restore'), true);
  assert.match(roleInput.context, /docs\/checklist\.md:1-1/u);
  assert.deepEqual(roleInput.workspace_files, [{ path: 'a.txt', content: 'old' }]);
  assert.equal(calls.some(([kind]) => kind === 'read_references'), true);
  assert.deepEqual(unsupported, [{ projectName: 'Research', sessionId: 'session-a', extensions: ['.epub'] }]);
  assert.deepEqual(extractionFailures, [{ projectName: 'Research', sessionId: 'session-a', extensions: ['.pdf'] }]);

  for (const role of ['core', 'router', 'context_compressor', 'session_namer', 'reporter']) {
    calls.length = 0;
    const internalInput = await application.prepareRoleInput({ projectName: 'Research', sessionId: 'session-a', task: {},
      stage: { role }, input: { goal: 'workspace recovery checkpoint' } });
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
  assert.deepEqual(committed, { files_changed: ['a.txt'], commands_run: [{ command_id: 'git_status', exit_code: 0, timed_out: false }] });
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
