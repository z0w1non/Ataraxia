import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createSessionStore } from '../../src/application/session-store.js';

const nodePaths = createNodePathAdapter();

function createSessionDependencies() {
  const directories = new Map([
    ['/data/projects', [{ name: 'Alpha', isDirectory: true, isSymbolicLink: false }]],
    ['/data/projects/Alpha', []],
  ]);
  const files = new Map();
  const calls = [];
  const fileSystem = {
    async listDirectories(directory) { return directories.get(directory) ?? []; },
    async listEntries(directory) {
      const childDirectories = (directories.get(directory) ?? []).map((entry) => ({ ...entry, isFile: false, size: 0 }));
      const prefix = `${directory}/`;
      const childFiles = [...files.entries()].filter(([filePath]) => filePath.startsWith(prefix)
        && !filePath.slice(prefix.length).includes('/')).map(([filePath, value]) => ({
        name: filePath.slice(prefix.length), isDirectory: false, isFile: true, isSymbolicLink: false,
        size: Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value)),
      }));
      return [...childDirectories, ...childFiles];
    },
    async inspectPath(target) {
      if (directories.has(target)) return { isDirectory: true, isFile: false, isSymbolicLink: false, size: 0 };
      if (!files.has(target)) return null;
      const value = files.get(target);
      return { isDirectory: false, isFile: true, isSymbolicLink: false,
        size: Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value)) };
    },
    async ensureDirectory(directory) {
      const missing = [];
      let cursor = directory;
      while (!directories.has(cursor)) {
        missing.unshift(cursor);
        cursor = cursor.slice(0, cursor.lastIndexOf('/'));
      }
      for (const created of missing) {
        directories.set(created, []);
        const parent = created.slice(0, created.lastIndexOf('/'));
        directories.get(parent).push({
          name: created.slice(created.lastIndexOf('/') + 1), isDirectory: true, isSymbolicLink: false,
        });
      }
    },
    async createDirectory(directory) {
      if (directories.has(directory)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      directories.set(directory, []);
      const parent = directory.slice(0, directory.lastIndexOf('/'));
      directories.get(parent).push({
        name: directory.slice(directory.lastIndexOf('/') + 1), isDirectory: true, isSymbolicLink: false,
      });
    },
    async readJson(filePath) {
      if (!files.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(files.get(filePath));
    },
    async writeJsonAtomically(filePath, value) {
      calls.push(['write-json', filePath]);
      if (filePath.endsWith('/session.json') && failSessionMetadataWrite) throw new Error('synthetic metadata failure');
      files.set(filePath, structuredClone(value));
    },
    async copyFileAtomically(sourcePath, targetPath) {
      calls.push(['copy-file', sourcePath, targetPath]);
      if (!files.has(sourcePath)) throw Object.assign(new Error('missing source'), { code: 'ENOENT' });
      const parent = targetPath.slice(0, targetPath.lastIndexOf('/'));
      await this.ensureDirectory(parent);
      if (files.has(targetPath)) throw Object.assign(new Error('target exists'), { code: 'EEXIST' });
      const sourceContents = files.get(sourcePath);
      files.set(targetPath, structuredClone(sourceContents));
      const bytes = Buffer.from(typeof sourceContents === 'string' ? sourceContents : JSON.stringify(sourceContents));
      return { sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length };
    },
    async writeTextExclusive(filePath, value) {
      if (files.has(filePath)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      files.set(filePath, value);
    },
    async deleteFile(filePath) { files.delete(filePath); },
    async renameDirectory(source, target) {
      if (directories.has(target)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      const dirs = [...directories.entries()].filter(([entry]) => entry === source || entry.startsWith(`${source}/`));
      for (const [entry, children] of dirs) {
        directories.set(`${target}${entry.slice(source.length)}`, children);
        directories.delete(entry);
      }
      const parent = target.slice(0, target.lastIndexOf('/'));
      directories.get(parent).push({
        name: target.slice(target.lastIndexOf('/') + 1), isDirectory: true, isSymbolicLink: false,
      });
      const oldParent = source.slice(0, source.lastIndexOf('/'));
      directories.set(oldParent, directories.get(oldParent).filter((entry) => entry.name !== source.slice(source.lastIndexOf('/') + 1)));
      for (const [entry, value] of [...files.entries()].filter(([file]) => file.startsWith(`${source}/`))) {
        files.delete(entry);
        files.set(`${target}${entry.slice(source.length)}`, value);
      }
    },
    async removeOwnedDirectory(root, directory, markerName, ownerId) {
      assert.equal(directory.slice(0, directory.lastIndexOf('/')), root);
      assert.equal(files.get(`${directory}/${markerName}`), ownerId);
      const dirs = [...directories.keys()].filter((entry) => entry === directory || entry.startsWith(`${directory}/`));
      for (const entry of dirs) directories.delete(entry);
      directories.set(root, directories.get(root).filter((entry) => entry.name !== directory.slice(directory.lastIndexOf('/') + 1)));
      for (const entry of [...files.keys()].filter((file) => file.startsWith(`${directory}/`))) files.delete(entry);
    },
    async removeSessionDirectory(root, directory) {
      assert.equal(directory.slice(0, directory.lastIndexOf('/')), root);
      const dirs = [...directories.keys()].filter((entry) => entry === directory || entry.startsWith(`${directory}/`));
      for (const entry of dirs) directories.delete(entry);
      directories.set(root, directories.get(root).filter((entry) => entry.name !== directory.slice(directory.lastIndexOf('/') + 1)));
      for (const entry of [...files.keys()].filter((file) => file.startsWith(`${directory}/`))) files.delete(entry);
    },
  };
  let failSessionMetadataWrite = false;
  const paths = {
    pathApi: nodePaths.pathApi,
    resolveProjectPath: (root, name) => `${root}/${name}`,
    resolveSessionRoot: (projectPath) => `${projectPath}/sessions`,
    resolveSessionPath: (sessionsRoot, sessionId) => `${sessionsRoot}/${sessionId}`,
    resolveSessionFilePath: (sessionPath, fileName) => `${sessionPath}/${fileName}`,
    resolveWorkspacePath: (sessionPath) => `${sessionPath}/workspace`,
    resolveWorkspaceFilePath: (workspacePath, relativePath) => `${workspacePath}/${relativePath}`,
    isWithinDirectory(root, candidate) {
      return candidate.startsWith(`${root}/`) && !candidate.slice(root.length + 1).split('/').includes('..');
    },
    pathsEqual: (left, right) => left === right,
    normalizeLegacySessionWorkspace: nodePaths.normalizeLegacySessionWorkspace,
  };
  return {
    directories, files, calls, fileSystem, paths,
    failMetadataWrite(value) { failSessionMetadataWrite = value; },
  };
}

function createTestStore(dependencies, overrides = {}) {
  return createSessionStore({
    root: '/data/projects',
    ...dependencies,
    roleContracts: {
      schemas: { io: { type: 'object' } },
      generic_agent: { roles: [{
        id: 'core', system_prompt: 'Core instruction', purpose: 'Plan work',
        input_schema_ref: 'io', output_schema_ref: 'io',
        message_structure: { roles: ['system', 'user'] },
      }] },
    },
    locale: { gui_role_core: 'ワークフロー設計' },
    now: () => new Date('2026-12-06T07:00:00.000Z'),
    createId: () => '12345678-90ab-cdef-1234-567890abcdef',
    validateParameterPreset: (parameters) => {
      if (!parameters || typeof parameters !== 'object' || !Number.isSafeInteger(parameters.context_size) || parameters.context_size < 1024) throw new TypeError('invalid preset');
      return structuredClone(parameters);
    },
    ...overrides,
  });
}

test('Session prompt components are atomically stored without changing activity metadata', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'Prompt components');
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  const before = dependencies.files.get(metadataPath);
  before.extension_data = { retained: true };
  dependencies.files.set(metadataPath, before);
  const component = { id: 'st-rule', name: 'Rule', content: 'Use evidence.', order: 0, enabled: true, roles: ['researcher'] };
  assert.deepEqual(await store.setPromptComponents('Alpha', session.id, [component], ['researcher']), { component_count: 1 });
  assert.deepEqual(await store.getPromptComponents('Alpha', session.id), [component]);
  const saved = dependencies.files.get(metadataPath);
  assert.deepEqual(saved.extension_data, { retained: true });
  assert.equal(saved.updated_at, before.updated_at);
  assert.throws(() => store.setPromptComponents('Alpha', session.id, [{ ...component, roles: ['core'] }], ['researcher']), {
    code: 'PROMPT_COMPONENTS_INVALID',
  });
});

test('persists bounded knowledge evidence while a workflow owns the session and preserves other metadata', async () => {
  const dependencies = createSessionDependencies();
  const active = new Set();
  const store = createTestStore(dependencies, { activeSessionRegistry: active });
  const session = await store.createSession('Alpha', 'Knowledge evidence');
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  dependencies.files.set(metadataPath, { ...dependencies.files.get(metadataPath), custom_field: 'preserve' });
  active.add(`alpha\0${session.id}`);
  const evidence = [{ id: 'note', title: 'Fixture', content: 'Evidence', source: 'test',
    matched_keywords: ['topic'], activation_depth: 0, triggered_by_note_ids: [] }];
  const saved = await store.setKnowledgeEvidence('Alpha', session.id, {
    knowledge_evidence_query_sha256: 'a'.repeat(64), knowledge_evidence_snapshot: evidence,
  });
  assert.deepEqual(saved.knowledge_evidence_snapshot, evidence);
  assert.equal(saved.custom_field, 'preserve');
  assert.throws(() => store.setKnowledgeEvidence('Alpha', session.id, {
    knowledge_evidence_query_sha256: 'bad', knowledge_evidence_snapshot: [],
  }), { code: 'KNOWLEDGE_EVIDENCE_INVALID' });
});

test('Session model parameter preset selection stores an immutable snapshot and inherits on default', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'Preset snapshot');
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  const before = dependencies.files.get(metadataPath);
  before.extension_data = { retained: true };
  dependencies.files.set(metadataPath, before);
  const preset = { id: 'removed-from-library', name: 'Portable old preset', request_parameters: { context_size: 8192, temperature: 0.3 } };
  const updated = await store.setModelParameterPresetSelection('Alpha', session.id, preset);
  assert.deepEqual(updated, preset);
  const saved = dependencies.files.get(metadataPath);
  assert.equal(saved.active_parameter_preset_id, preset.id);
  assert.deepEqual(await store.getModelParameterPresetSelection('Alpha', session.id), preset);
  assert.deepEqual(saved.extension_data, { retained: true });
  assert.equal(saved.updated_at, before.updated_at);
  const inherited = await store.setModelParameterPresetSelection('Alpha', session.id, null);
  assert.equal(inherited, null);
  const inheritedMetadata = dependencies.files.get(metadataPath);
  assert.equal(Object.hasOwn(inheritedMetadata, 'active_parameter_preset_id'), false);
  assert.equal(Object.hasOwn(inheritedMetadata, 'parameter_preset_snapshot'), false);
  assert.deepEqual(inheritedMetadata.extension_data, { retained: true });
});

test('Session model parameter preset selection rejects malformed snapshots and changes during an active workflow', async () => {
  const dependencies = createSessionDependencies();
  const activeSessionRegistry = new Set();
  const store = createTestStore(dependencies, { activeSessionRegistry });
  const session = await store.createSession('Alpha', 'Preset guard');
  const preset = { id: 'preset', name: 'Preset', request_parameters: { context_size: 4096 } };
  await assert.rejects(store.setModelParameterPresetSelection('Alpha', session.id, { ...preset, request_parameters: { context_size: 2 } }), /invalid preset/i);
  assert.equal(await store.getModelParameterPresetSelection('Alpha', session.id), null);
  activeSessionRegistry.add(`alpha\0${session.id}`);
  await assert.rejects(store.setModelParameterPresetSelection('Alpha', session.id, preset), { code: 'SESSION_ACTIVITY_ACTIVE' });
  assert.equal(await store.getModelParameterPresetSelection('Alpha', session.id), null);
});

test('Session prompt version metadata mutation preserves unrelated fields and uses atomic persistence', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'Prompt version');
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  const before = dependencies.files.get(metadataPath);
  before.extension_data = { retained: true };
  dependencies.files.set(metadataPath, before);
  const changed = await store.mutatePromptVersionMetadata('Alpha', session.id, (metadata) => ({
    ...metadata, prompt_versions: [], common_prompt: 'Shared prompt',
  }));
  assert.equal(changed.common_prompt, 'Shared prompt');
  assert.deepEqual(changed.extension_data, { retained: true });
  assert.deepEqual(await store.getPromptVersionMetadata('Alpha', session.id), changed);
  assert.equal(dependencies.calls.filter(([kind, file]) => kind === 'write-json' && file === metadataPath).length, 1);
});

test('Session prompt history refuses mutation while its workflow owns the session', async () => {
  const dependencies = createSessionDependencies();
  const activeSessionRegistry = new Set();
  const store = createTestStore(dependencies, { activeSessionRegistry });
  const session = await store.createSession('Alpha', 'Active prompt version');
  activeSessionRegistry.add(`alpha\0${session.id}`);
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  const before = structuredClone(dependencies.files.get(metadataPath));
  await assert.rejects(store.mutatePromptVersionMetadata('Alpha', session.id, (metadata) => ({ ...metadata, prompt_versions: [] })), {
    code: 'SESSION_ACTIVITY_ACTIVE',
  });
  assert.deepEqual(dependencies.files.get(metadataPath), before);
});

test('prompt import role scope includes shared workflow roles and the selected session or project task roles', async () => {
  const dependencies = createSessionDependencies();
  const role = (id) => ({ id, system_prompt: `${id} system`, purpose: `${id} purpose`,
    input_schema_ref: 'io', output_schema_ref: 'io', message_structure: { roles: ['system', 'user'] } });
  let idSequence = 1;
  const store = createTestStore(dependencies, { roleContracts: {
    schemas: { io: { type: 'object' } }, generic_agent: { roles: [role('core'), role('researcher')] },
  }, createId: () => `${String(idSequence++).padStart(8, '0')}-0000-4000-8000-000000000001` });
  const first = await store.createSession('Alpha', 'First');
  const second = await store.createSession('Alpha', 'Second');
  for (const [session, extraRole] of [[first, 'reviewer'], [second, 'auditor']]) {
    const taskPath = `/data/projects/Alpha/sessions/${session.id}/${session.id}.task.json`;
    const task = dependencies.files.get(taskPath);
    task.roles.push({ id: extraRole });
    dependencies.files.set(taskPath, task);
  }
  assert.deepEqual(await store.getPromptComponentRoleIds('Alpha', 'session', first.id), ['researcher', 'reviewer']);
  assert.deepEqual(await store.getPromptComponentRoleIds('Alpha', 'project'), ['auditor', 'researcher', 'reviewer']);
});

function addBranchSource(dependencies, workingDirectory = 'workspace') {
  const sessionRoot = '/data/projects/Alpha/sessions';
  const sourceId = 'session-source-20261206';
  const sourcePath = `${sessionRoot}/${sourceId}`;
  const workspacePath = `${sourcePath}/workspace`;
  dependencies.directories.set(sessionRoot, [{ name: sourceId, isDirectory: true, isSymbolicLink: false }]);
  dependencies.directories.set(sourcePath, [{ name: 'workspace', isDirectory: true, isSymbolicLink: false }]);
  dependencies.directories.set(workspacePath, []);
  dependencies.files.set(`${sourcePath}/session.json`, {
    artifact_type: 'session', id: sourceId, title: 'Source', task_file: 'source.task.json', tags: ['review'],
    status: 'in_progress', priority: 'high',
  });
  dependencies.files.set(`${sourcePath}/source.task.json`, {
    name: sourceId, goal: 'fork request', working_directory: workingDirectory, roles: [], workflow: { stages: [{ id: 'Core', role: 'core' }] },
  });
  dependencies.files.set(`${sourcePath}/state.json`, { cycle: 1, phase: 'Complete', history: [], results: {} });
  dependencies.files.set(`${sourcePath}/conversation.json`, { artifact_type: 'conversation', schema_version: 1, entries: [
    { entry_id: '11111111-1111-4111-8111-111111111111', kind: 'user_query', body: 'fork request', timestamp: '2026-12-06T06:00:00Z' },
  ] });
  dependencies.files.set(`${workspacePath}/notes.txt`, 'source workspace');
  return { sourceId, sourcePath, workspacePath };
}

test('lists only safe valid sessions and omits local filesystem paths', async () => {
  const dependencies = createSessionDependencies();
  dependencies.directories.set('/data/projects/Alpha/sessions', [
    { name: 'session-20261205-100000-11111111', isDirectory: true, isSymbolicLink: false },
    { name: 'session-20261206-100000-22222222', isDirectory: true, isSymbolicLink: false },
    { name: 'invalid-name', isDirectory: true, isSymbolicLink: false },
    { name: 'linked-session', isDirectory: true, isSymbolicLink: true },
  ]);
  dependencies.files.set('/data/projects/Alpha/sessions/session-20261205-100000-11111111/session.json', {
    artifact_type: 'session', id: 'session-20261205-100000-11111111', title: 'Earlier',
    created_at: '2026-12-05T10:00:00.000Z', updated_at: '2026-12-05T10:00:00.000Z',
    task_file: 'earlier.task.json',
  });
  dependencies.files.set('/data/projects/Alpha/sessions/session-20261206-100000-22222222/session.json', {
    artifact_type: 'session', id: 'session-20261206-100000-22222222', title: 'Later',
    created_at: '2026-12-06T10:00:00.000Z', updated_at: '2026-12-06T10:00:00.000Z',
    task_file: 'later.task.json',
  });
  const store = createTestStore(dependencies);

  assert.deepEqual(await store.listSessions('Alpha'), [
    {
      id: 'session-20261206-100000-22222222', title: 'Later',
      created_at: '2026-12-06T10:00:00.000Z', updated_at: '2026-12-06T10:00:00.000Z',
      pinned: false, archived: false, unread: false, tags: [], status: '', priority: '',
    },
    {
      id: 'session-20261205-100000-11111111', title: 'Earlier',
      created_at: '2026-12-05T10:00:00.000Z', updated_at: '2026-12-05T10:00:00.000Z',
      pinned: false, archived: false, unread: false, tags: [], status: '', priority: '',
    },
  ]);
});

test('creates a complete session through a hidden staging directory', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);

  const created = await store.createSession('Alpha');

  assert.equal(created.id, 'session-20261206-070000-12345678');
  assert.equal(created.title, 'New session');
  assert.deepEqual(await store.listSessions('Alpha'), [created]);
  const finalPath = `/data/projects/Alpha/sessions/${created.id}`;
  const task = dependencies.files.get(`${finalPath}/${created.id}.task.json`);
  const metadata = dependencies.files.get(`${finalPath}/session.json`);
  assert.equal(task.name, created.id);
  assert.equal(task.working_directory, 'workspace');
  assert.equal(task.roles[0].display_name, 'ワークフロー設計');
  assert.deepEqual(metadata, {
    schema_version: 1, artifact_type: 'session', id: created.id, title: 'New session',
    title_generated: false, title_source: 'pending',
    created_at: '2026-12-06T07:00:00.000Z', updated_at: '2026-12-06T07:00:00.000Z',
    task_file: `${created.id}.task.json`, pinned: false, archived: false, unread: false, tags: [], status: '', priority: '',
  });
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
  assert.equal([...dependencies.files.keys()].some((entry) => entry.endsWith('.ataraxia-session-owner')), false);
});

test('renames a session title and deletes only the requested inactive session', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'Original title');
  const renamed = await store.renameSession('Alpha', session.id, '  New   title  ');
  assert.equal(renamed.title, 'New title');
  const metadata = dependencies.files.get(`/data/projects/Alpha/sessions/${session.id}/session.json`);
  assert.equal(metadata.title_source, 'user');
  assert.equal(metadata.extension_data, undefined);
  await store.deleteSession('Alpha', session.id);
  assert.deepEqual(await store.listSessions('Alpha'), []);
});

test('refuses to delete a session owned by an active workflow', async () => {
  const dependencies = createSessionDependencies();
  const activeSessionRegistry = new Set();
  const store = createTestStore(dependencies, { activeSessionRegistry });
  const session = await store.createSession('Alpha', 'Active session');
  activeSessionRegistry.add(`alpha\0${session.id}`);
  await assert.rejects(store.deleteSession('Alpha', session.id), { code: 'SESSION_ACTIVITY_ACTIVE' });
  assert.equal((await store.listSessions('Alpha')).length, 1);
});

test('generated Session title is saved once with agent provenance and preserves unrelated metadata', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'New session');
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  const original = dependencies.files.get(metadataPath);
  original.extension_data = { retained: true };
  dependencies.files.set(metadataPath, original);
  assert.deepEqual(await store.getSessionNamingState('Alpha', session.id), { title_generated: false });
  assert.equal(await store.setGeneratedSessionTitle('Alpha', session.id, 'A concise generated title'), true);
  assert.equal(await store.setGeneratedSessionTitle('Alpha', session.id, 'Replacement title'), false);
  const updated = dependencies.files.get(metadataPath);
  assert.equal(updated.title, 'A concise generated title');
  assert.equal(updated.title_generated, true);
  assert.equal(updated.title_source, 'agent');
  assert.equal(updated.updated_at, '2026-12-06T07:00:00.000Z');
  assert.deepEqual(updated.extension_data, { retained: true });
  assert.deepEqual(await store.getSessionNamingState('Alpha', session.id), { title_generated: true });
});

test('generated Session title rejects invalid text without writing metadata', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'New session');
  const metadataPath = `/data/projects/Alpha/sessions/${session.id}/session.json`;
  const before = structuredClone(dependencies.files.get(metadataPath));
  await assert.rejects(store.setGeneratedSessionTitle('Alpha', session.id, `bad\n${'x'.repeat(50)}`),
    { code: 'SESSION_TITLE_INVALID' });
  assert.deepEqual(dependencies.files.get(metadataPath), before);
});

test('updates Session tags atomically and preserves unrelated metadata', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const created = await store.createSession('Alpha', 'Tagged');
  const sessionPath = `/data/projects/Alpha/sessions/${created.id}`;
  dependencies.files.set(`${sessionPath}/session.json`, {
    ...dependencies.files.get(`${sessionPath}/session.json`), custom_field: 'preserve me',
  });
  const updated = await store.setSessionTags('Alpha', created.id, ['focus', 'review']);
  assert.deepEqual(updated.tags, ['focus', 'review']);
  assert.equal(updated.custom_field, 'preserve me');
  assert.equal(updated.updated_at, '2026-12-06T07:00:00.000Z');
  assert.deepEqual((await store.listSessions('Alpha'))[0].tags, ['focus', 'review']);
  assert.equal(dependencies.calls.filter(([kind, path]) => kind === 'write-json' && path.endsWith('/session.json')).length, 2);
});

test('Session状態と優先度を原子的に保存し、更新時刻と無関係なmetadataを維持する', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const created = await store.createSession('Alpha', 'Classified');
  const sessionPath = `/data/projects/Alpha/sessions/${created.id}`;
  dependencies.files.set(`${sessionPath}/session.json`, {
    ...dependencies.files.get(`${sessionPath}/session.json`), updated_at: '2020-01-02T03:04:05.000Z', custom_field: 'preserve',
  });
  const status = await store.setSessionStatus('Alpha', created.id, 'in_progress');
  const priority = await store.setSessionPriority('Alpha', created.id, 'high');
  assert.equal(priority.status, 'in_progress');
  assert.equal(priority.priority, 'high');
  assert.equal(priority.updated_at, '2020-01-02T03:04:05.000Z');
  assert.equal(priority.custom_field, 'preserve');
  assert.equal((await store.listSessions('Alpha'))[0].status, 'in_progress');
  assert.equal((await store.listSessions('Alpha'))[0].priority, 'high');
  assert.equal(dependencies.calls.filter(([kind, path]) => kind === 'write-json' && path.endsWith('/session.json')).length, 3);
  assert.equal(status.updated_at, '2020-01-02T03:04:05.000Z');
  const writesBeforeActiveAttempt = dependencies.calls.length;
  const activeStore = createTestStore(dependencies, { activeSessionRegistry: new Set([`alpha\0${created.id}`]) });
  await assert.rejects(activeStore.setSessionStatus('Alpha', created.id, 'done'), { code: 'SESSION_ACTIVITY_ACTIVE' });
  assert.equal(dependencies.calls.length, writesBeforeActiveAttempt);
});

test('Sessionの固定・アーカイブ・未読を保存し、活動時刻と他metadataを維持する', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const created = await store.createSession('Alpha', 'Flags');
  const sessionPath = `/data/projects/Alpha/sessions/${created.id}`;
  const metadataPath = `${sessionPath}/session.json`;
  dependencies.files.set(metadataPath, { ...dependencies.files.get(metadataPath), updated_at: '2020-01-02T03:04:05.000Z', custom_field: 'keep' });
  await store.setSessionPinned('Alpha', created.id, true);
  await store.setSessionUnread('Alpha', created.id, true);
  const archived = await store.setSessionArchived('Alpha', created.id, true);
  assert.equal(archived.pinned, true);
  assert.equal(archived.unread, true);
  assert.equal(archived.archived, true);
  assert.equal(archived.updated_at, '2020-01-02T03:04:05.000Z');
  assert.equal(archived.custom_field, 'keep');
  const listed = (await store.listSessions('Alpha'))[0];
  assert.equal(listed.pinned, true);
  assert.equal(listed.unread, true);
  assert.equal(listed.archived, true);
});

test('Session固定・アーカイブ・未読は不正型を拒否し、一覧から不正metadataを除外する', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const created = await store.createSession('Alpha', 'Bad flags');
  const path = `/data/projects/Alpha/sessions/${created.id}/session.json`;
  const before = dependencies.calls.length;
  await assert.rejects(store.setSessionPinned('Alpha', created.id, 'true'), { code: 'SESSION_PINNED_INVALID' });
  await assert.rejects(store.setSessionUnread('Alpha', created.id, 1), { code: 'SESSION_UNREAD_INVALID' });
  await assert.rejects(store.setSessionArchived('Alpha', created.id, null), { code: 'SESSION_ARCHIVED_INVALID' });
  assert.equal(dependencies.calls.length, before);
  dependencies.files.set(path, { ...dependencies.files.get(path), unread: 'false' });
  assert.deepEqual(await store.listSessions('Alpha'), []);
});

test('Session一覧は不正なstatusまたはpriority metadataを含む項目を除外する', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const created = await store.createSession('Alpha', 'Invalid classification');
  const sessionPath = `/data/projects/Alpha/sessions/${created.id}`;
  dependencies.files.set(`${sessionPath}/session.json`, {
    ...dependencies.files.get(`${sessionPath}/session.json`), status: 'completed',
  });
  assert.deepEqual(await store.listSessions('Alpha'), []);
});

test('creates imported conversation inside the staged Session before publishing it', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: '00000000-0000-4000-8000-000000000001', kind: 'user_query', body: 'Imported', timestamp: '2026-12-06T00:00:00.000Z', imported: true },
  ] };
  const metadata = { tags: ['research', 'review'], pinned: true, archived: true };
  const created = await store.createSession('Alpha', 'Imported conversation', { conversation, metadata });
  assert.deepEqual(dependencies.files.get(`/data/projects/Alpha/sessions/${created.id}/conversation.json`), conversation);
  assert.deepEqual({ tags: dependencies.files.get(`/data/projects/Alpha/sessions/${created.id}/session.json`).tags,
    pinned: dependencies.files.get(`/data/projects/Alpha/sessions/${created.id}/session.json`).pinned,
    archived: dependencies.files.get(`/data/projects/Alpha/sessions/${created.id}/session.json`).archived }, metadata);
  assert.equal(dependencies.files.has(`/data/projects/Alpha/sessions/${created.id}/session.json`), true);
});

test('rejects invalid imported data before creating staging directories', () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  assert.throws(() => store.createSession('Alpha', 'Imported', { conversation: { artifact_type: 'wrong', entries: [] } }),
    { code: 'CONVERSATION_INVALID' });
  const validConversation = { schema_version: 1, artifact_type: 'conversation', entries: [] };
  assert.throws(() => store.createSession('Alpha', 'Imported', { conversation: validConversation,
    metadata: { tags: ['duplicate', 'DUPLICATE'] } }), { code: 'SESSION_INITIAL_DATA_INVALID' });
  assert.throws(() => store.createSession('Alpha', 'Imported', { conversation: validConversation,
    metadata: { tags: ['invalid\ttag'] } }), { code: 'SESSION_INITIAL_DATA_INVALID' });
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
});

test('creates a branch session from the selected latest request without changing the source session', async () => {
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies);
  const store = createTestStore(dependencies, { snapshotStore: { getTurnSnapshot: async () => null } });

  const branch = await store.createSessionBranch('Alpha', source.sourceId, 0, 'branch-review');

  const branchPath = `/data/projects/Alpha/sessions/${branch.id}`;
  assert.equal(branch.parent_session_id, source.sourceId);
  assert.equal(branch.branch_id, 'branch-review');
  assert.equal(branch.fork_entry_index, 0);
  assert.deepEqual(branch.tags, ['review']);
  assert.equal(branch.status, 'in_progress');
  assert.equal(branch.priority, 'high');
  assert.equal(dependencies.files.get(`${branchPath}/${branch.id}.task.json`).name, branch.id);
  assert.equal(dependencies.files.get(`${branchPath}/${branch.id}.task.json`).working_directory, 'workspace');
  assert.equal(dependencies.files.get(`${branchPath}/state.json`).phase, 'Complete');
  assert.equal(dependencies.files.get(`${branchPath}/workspace/notes.txt`), 'source workspace');
  assert.equal(dependencies.files.get(`${branchPath}/conversation.json`).branch_id, 'branch-review');
  assert.equal(dependencies.files.get(`${branchPath}/conversation.json`).fork_entry_id,
    '11111111-1111-4111-8111-111111111111');
  assert.equal(dependencies.files.get(`${source.sourcePath}/source.task.json`).name, source.sourceId);
  assert.equal(dependencies.files.get(`${source.workspacePath}/notes.txt`), 'source workspace');
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
});

test('branches a legacy absolute workspace task after project relocation without rewriting the source task', async () => {
  const legacyWorkspace = 'F:\\ChatGPT\\Ataraxia\\projects\\OldProject\\sessions\\session-source-20261206\\workspace';
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies, legacyWorkspace);
  const store = createTestStore(dependencies, { snapshotStore: { getTurnSnapshot: async () => null } });

  const branch = await store.createSessionBranch('Alpha', source.sourceId, 0, 'legacy-workspace-branch');

  const branchPath = `/data/projects/Alpha/sessions/${branch.id}`;
  assert.equal(dependencies.files.get(`${branchPath}/${branch.id}.task.json`).working_directory, 'workspace');
  assert.equal(dependencies.files.get(`${source.sourcePath}/source.task.json`).working_directory, legacyWorkspace);
  assert.equal(dependencies.files.get(`${branchPath}/workspace/notes.txt`), 'source workspace');
});

test('rejects a POSIX workspace path that differs only by case before writing a branch', async () => {
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies, '/data/projects/Alpha/sessions/session-source-20261206/Workspace');
  const store = createTestStore(dependencies, { snapshotStore: { getTurnSnapshot: async () => null } });
  const writesBefore = dependencies.calls.length;

  await assert.rejects(store.createSessionBranch('Alpha', source.sourceId, 0, 'case-mismatch'), {
    code: 'SESSION_WORKSPACE_INVALID',
  });
  assert.equal(dependencies.calls.length, writesBefore);
  assert.deepEqual((await store.listSessions('Alpha')).map(({ id }) => id), [source.sourceId]);
});

test('rejects a branch while session journals exist and leaves all data unchanged', async () => {
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies);
  dependencies.files.set(`${source.sourcePath}/request-transaction.json`, { active: true });
  const before = structuredClone(dependencies.files.get(`${source.sourcePath}/source.task.json`));
  const store = createTestStore(dependencies, { snapshotStore: { getTurnSnapshot: async () => null } });

  await assert.rejects(store.createSessionBranch('Alpha', source.sourceId, 0, 'blocked-branch'), { code: 'SESSION_ACTIVITY_ACTIVE' });
  assert.deepEqual((await store.listSessions('Alpha')).map(({ id }) => id), [source.sourceId]);
  assert.deepEqual(dependencies.files.get(`${source.sourcePath}/source.task.json`), before);
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
});

test('shares the workflow activity registry and rejects a concurrent branch before any session write', async () => {
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies);
  const activeSessionRegistry = new Set([`alpha\0${source.sourceId}`]);
  const store = createTestStore(dependencies, { activeSessionRegistry,
    snapshotStore: { getTurnSnapshot: async () => null } });
  const initialWriteCount = dependencies.calls.length;

  await assert.rejects(store.createSessionBranch('Alpha', source.sourceId, 0, 'active-branch'), { code: 'SESSION_ACTIVITY_ACTIVE' });
  assert.equal(dependencies.calls.length, initialWriteCount);
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
});

test('branches an older request from its verified snapshot task, state, workspace and prompt metadata', async () => {
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies);
  const sourceConversationPath = `${source.sourcePath}/conversation.json`;
  const firstRequestId = '11111111-1111-4111-8111-111111111111';
  const reportId = '22222222-2222-4222-8222-222222222222';
  const latestRequestId = '33333333-3333-4333-8333-333333333333';
  dependencies.files.set(sourceConversationPath, { artifact_type: 'conversation', schema_version: 1, entries: [
    { entry_id: firstRequestId, kind: 'user_query', body: 'older request', timestamp: '2026-12-06T05:00:00Z',
      active_candidate_id: 'a'.repeat(32), response_candidates: [{ id: 'a'.repeat(32), response_text: 'older response' }] },
    { entry_id: reportId, parent_entry_id: firstRequestId, kind: 'assistant_report', body: 'older response', timestamp: '2026-12-06T05:01:00Z' },
    { entry_id: latestRequestId, parent_entry_id: reportId, kind: 'user_query', body: 'latest request', timestamp: '2026-12-06T06:00:00Z' },
  ] });
  const snapshotTaskPath = `${source.sourcePath}/turn-snapshots/task.blob`;
  const snapshotStatePath = `${source.sourcePath}/turn-snapshots/state.blob`;
  const snapshotWorkspacePath = `${source.sourcePath}/turn-snapshots/old-notes.blob`;
  dependencies.files.set(snapshotTaskPath, {
    name: source.sourceId, goal: 'older request', working_directory: source.workspacePath, roles: [],
    workflow: { stages: [{ id: 'Core', role: 'core' }] },
  });
  dependencies.files.set(snapshotStatePath, { cycle: 1, phase: 'Complete', history: [], results: { old: true } });
  dependencies.files.set(snapshotWorkspacePath, 'historical workspace');
  const workspaceBytes = Buffer.from('historical workspace');
  let selectedSnapshot;
  const snapshotStore = { async getTurnSnapshot(input) {
    selectedSnapshot = input;
    return {
      task_path: snapshotTaskPath, state_path: snapshotStatePath,
      workspace_files: [{ source_path: snapshotWorkspacePath, relative_path: 'notes.txt',
        sha256: createHash('sha256').update(workspaceBytes).digest('hex'), byte_length: workspaceBytes.length }],
      manifest: { session_common_prompt: 'prompt at branch point', project_common_prompt: 'project prompt',
        session_prompt_components: [], project_prompt_components: [], knowledge_evidence_query_sha256: null,
        knowledge_evidence_snapshot: null },
    };
  } };
  const store = createTestStore(dependencies, { snapshotStore });

  const branch = await store.createSessionBranch('Alpha', source.sourceId, 0, 'historical-branch');
  const branchPath = `/data/projects/Alpha/sessions/${branch.id}`;

  assert.deepEqual(selectedSnapshot, { sessionPath: source.sourcePath, queryEntryIndex: 0,
    stage: 'completed', candidateId: 'a'.repeat(32) });
  assert.equal(dependencies.files.get(`${branchPath}/${branch.id}.task.json`).goal, 'older request');
  assert.deepEqual(dependencies.files.get(`${branchPath}/state.json`), dependencies.files.get(snapshotStatePath));
  assert.equal(dependencies.files.get(`${branchPath}/workspace/notes.txt`), 'historical workspace');
  assert.equal(dependencies.files.get(`${branchPath}/session.json`).common_prompt, 'prompt at branch point');
  assert.equal(dependencies.files.get(`${branchPath}/conversation.json`).entries.length, 1);
});

test('cleans the owned staging session when workspace copy fails during branch creation', async () => {
  const dependencies = createSessionDependencies();
  const source = addBranchSource(dependencies);
  dependencies.fileSystem.copyFileAtomically = async () => { throw new Error('synthetic workspace copy failure'); };
  const store = createTestStore(dependencies, { snapshotStore: { getTurnSnapshot: async () => null } });

  await assert.rejects(store.createSessionBranch('Alpha', source.sourceId, 0, 'copy-failure'), /synthetic workspace copy failure/);
  const sessions = await store.listSessions('Alpha');
  assert.deepEqual(sessions.map((session) => session.id), [source.sourceId]);
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
  assert.equal([...dependencies.files.keys()].some((entry) => entry.includes('.pending-')), false);
  assert.equal(dependencies.files.get(`${source.workspacePath}/notes.txt`), 'source workspace');
});

test('does not create session files for a missing project', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);

  await assert.rejects(store.createSession('Missing'), { code: 'PROJECT_NOT_FOUND' });
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.endsWith('/sessions')), false);
  assert.deepEqual(dependencies.calls, []);
});

test('cleans an owned staging directory and exposes no partial session after a write failure', async () => {
  const dependencies = createSessionDependencies();
  dependencies.failMetadataWrite(true);
  const store = createTestStore(dependencies);

  await assert.rejects(store.createSession('Alpha'), /synthetic metadata failure/);
  assert.deepEqual(await store.listSessions('Alpha'), []);
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.includes('.pending-')), false);
  assert.equal([...dependencies.files.keys()].some((entry) => entry.includes('.pending-')), false);
});

test('rejects invalid session titles before creating a sessions directory', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);

  await assert.rejects(store.createSession('Alpha', ' bad\nname '), { code: 'SESSION_TITLE_INVALID' });
  assert.equal([...dependencies.directories.keys()].some((entry) => entry.endsWith('/sessions')), false);
});

test('stores summaries in a bounded separate file, restores one prior revision, and protects active workflows', async () => {
  const dependencies = createSessionDependencies();
  const activeSessions = new Set();
  const store = createTestStore(dependencies, { activeSessionRegistry: activeSessions });
  const session = await store.createSession('Alpha', 'Summary session');
  const summaryPath = `/data/projects/Alpha/sessions/${session.id}/summary.json`;
  assert.deepEqual(await store.getSessionSummary('Alpha', session.id), {
    schema_version: 1, summary: '', history: [], updated_at: '',
  });
  await store.setSessionSummary('Alpha', session.id, 'First summary');
  await store.setSessionSummary('Alpha', session.id, 'Second summary');
  assert.deepEqual(await store.getSessionSummary('Alpha', session.id), {
    schema_version: 1, summary: 'Second summary', history: [{ summary: 'First summary', saved_at: '2026-12-06T07:00:00.000Z' }],
    updated_at: '2026-12-06T07:00:00.000Z',
  });
  assert.equal(Object.hasOwn(dependencies.files.get(`/data/projects/Alpha/sessions/${session.id}/session.json`), 'summary'), false);
  assert.equal(dependencies.files.has(summaryPath), true);
  activeSessions.add(`alpha\0${session.id}`);
  await assert.rejects(store.setSessionSummary('Alpha', session.id, 'Blocked'), { code: 'SESSION_ACTIVITY_ACTIVE' });
  activeSessions.clear();
  assert.equal((await store.restorePreviousSessionSummary('Alpha', session.id)).summary, 'First summary');
});

test('rejects linked or oversized session summary files', async () => {
  const dependencies = createSessionDependencies();
  const store = createTestStore(dependencies);
  const session = await store.createSession('Alpha', 'Summary session');
  const summaryPath = `/data/projects/Alpha/sessions/${session.id}/summary.json`;
  const inspect = dependencies.fileSystem.inspectPath;
  dependencies.fileSystem.inspectPath = async (target) => target === summaryPath
    ? { isDirectory: false, isFile: true, isSymbolicLink: true, size: 10 } : inspect(target);
  await assert.rejects(store.getSessionSummary('Alpha', session.id), { code: 'SESSION_SUMMARY_STORE_INVALID' });
  await assert.rejects(store.setSessionSummary('Alpha', session.id, 'Blocked'), { code: 'SESSION_SUMMARY_STORE_INVALID' });
  dependencies.fileSystem.inspectPath = async (target) => target === summaryPath
    ? { isDirectory: false, isFile: true, isSymbolicLink: false, size: 1_048_577 } : inspect(target);
  await assert.rejects(store.getSessionSummary('Alpha', session.id), { code: 'SESSION_SUMMARY_STORE_INVALID' });
});
