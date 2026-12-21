import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createProjectStore } from '../../src/application/project-store.js';

function createMemoryProjectDependencies() {
  const directories = new Map([
    ['/data/projects', [{ name: 'Beta', isDirectory: true, isSymbolicLink: false },
      { name: 'ignored.txt', isDirectory: false, isSymbolicLink: false },
      { name: 'Linked', isDirectory: true, isSymbolicLink: true },
      { name: '../escape', isDirectory: true, isSymbolicLink: false },
      { name: 'alpha', isDirectory: true, isSymbolicLink: false }]],
  ]);
  const calls = [];
  const projectSettings = new Map();
  const migrationMarkers = new Set();
  const fileSystem = {
    async listDirectories(directory) {
      calls.push(['list', directory]);
      return directories.get(directory) ?? [];
    },
    async inspectPath(filePath) {
      return migrationMarkers.has(filePath) ? { isFile: true, isDirectory: false, isSymbolicLink: false } : null;
    },
    async createDirectory(directory) {
      calls.push(['create', directory]);
      if (directories.has(directory)) {
        const error = new Error('exists');
        error.code = 'EEXIST';
        throw error;
      }
      directories.set(directory, []);
      const parent = directory.slice(0, directory.lastIndexOf('/'));
      const name = directory.slice(directory.lastIndexOf('/') + 1);
      directories.get(parent)?.push({ name, isDirectory: true, isSymbolicLink: false });
    },
    async ensureDirectory(directory) {
      calls.push(['ensure', directory]);
      if (!directories.has(directory)) directories.set(directory, []);
    },
    async readJson(filePath) {
      calls.push(['read-json', filePath]);
      if (!projectSettings.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(projectSettings.get(filePath));
    },
    async writeJsonAtomically(filePath, value) {
      calls.push(['write-json', filePath]);
      projectSettings.set(filePath, structuredClone(value));
    },
    async renameDirectory(source, target) {
      calls.push(['rename', source, target]);
      if (!directories.has(source)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      if (directories.has(target)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      const childDirectories = [...directories.entries()]
        .filter(([directory]) => directory === source || directory.startsWith(`${source}/`));
      for (const [directory, contents] of childDirectories) {
        directories.set(`${target}${directory.slice(source.length)}`, contents);
        directories.delete(directory);
      }
      const parent = target.slice(0, target.lastIndexOf('/'));
      const name = target.slice(target.lastIndexOf('/') + 1);
      const oldName = source.slice(source.lastIndexOf('/') + 1);
      directories.set(parent, directories.get(parent).filter((entry) => entry.name !== oldName));
      directories.get(parent).push({ name, isDirectory: true, isSymbolicLink: false });
      for (const [filePath, value] of [...projectSettings.entries()]
        .filter(([file]) => file === `${source}/project.json` || file.startsWith(`${source}/`))) {
        projectSettings.delete(filePath);
        projectSettings.set(`${target}${filePath.slice(source.length)}`, value);
      }
    },
    async renameProjectDirectory(root, source, target) {
      assert.equal(root, '/data/projects');
      return this.renameDirectory(source, target);
    },
    async removeProjectDirectory(root, target) {
      calls.push(['remove-project', root, target]);
      for (const directory of [...directories.keys()]) {
        if (directory === target || directory.startsWith(`${target}/`)) directories.delete(directory);
      }
      for (const filePath of [...projectSettings.keys()]) {
        if (filePath === target || filePath.startsWith(`${target}/`)) projectSettings.delete(filePath);
      }
      const parent = target.slice(0, target.lastIndexOf('/'));
      const name = target.slice(target.lastIndexOf('/') + 1);
      if (directories.has(parent)) directories.set(parent, directories.get(parent).filter((entry) => entry.name !== name));
    },
  };
  const paths = {
    resolveProjectPath: (root, name) => `${root}/${name}`,
    resolveProjectMigrationMarkerPath: (projectPath, fileName) => `${projectPath}/${fileName}`,
    resolveProjectSettingsPath: (root, name) => `${root}/${name}/project.json`,
    isWithinDirectory: (root, candidate) => candidate.startsWith(`${root}/`)
      && !candidate.slice(root.length + 1).includes('/'),
  };
  return { directories, calls, fileSystem, paths, projectSettings, migrationMarkers,
    acquireProjectMutationLock: async () => async () => {} };
}

test('複数のProject Storeは設定の読取から保存まで同じ排他を保持する', async () => {
  const dependencies = createMemoryProjectDependencies();
  let tail = Promise.resolve();
  let entered, releaseMutation, requestedSecond;
  const mutationEntered = new Promise((resolve) => { entered = resolve; });
  const mutationReleased = new Promise((resolve) => { releaseMutation = resolve; });
  const secondRequested = new Promise((resolve) => { requestedSecond = resolve; });
  let requests = 0;
  const events = [];
  const acquireProjectMutationLock = async () => {
    if (++requests === 2) requestedSecond();
    const prior = tail;
    let unlock;
    tail = new Promise((resolve) => { unlock = resolve; });
    await prior;
    events.push('lock');
    return async () => { events.push('release'); unlock(); };
  };
  const first = createProjectStore({ root: '/data/projects', ...dependencies, acquireProjectMutationLock });
  const second = createProjectStore({ root: '/data/projects', ...dependencies, acquireProjectMutationLock });
  const firstMutation = first.mutatePromptVersionMetadata('Beta', async (value) => {
      entered();
      await mutationReleased;
      return { ...value, common_prompt: 'retained' };
    });
  await mutationEntered;
  const secondMutation = second.setProjectQuickRequests('Beta', []);
  await secondRequested;
  releaseMutation();
  await Promise.all([firstMutation, secondMutation]);
  assert.deepEqual(events, ['lock', 'release', 'lock', 'release']);
  assert.equal(dependencies.projectSettings.get('/data/projects/Beta/project.json').common_prompt, 'retained');
  assert.deepEqual(dependencies.projectSettings.get('/data/projects/Beta/project.json').quick_requests, []);
});

test('Project設定の排他拒否では保存せず、保存失敗後も解放する', async () => {
  const dependencies = createMemoryProjectDependencies();
  let released = 0;
  let deny = true;
  const store = createProjectStore({ root: '/data/projects', ...dependencies,
    acquireProjectMutationLock: async () => {
      if (deny) throw Object.assign(new Error('busy'), { code: 'PROJECT_MUTATION_BUSY' });
      return async () => { released++; };
    } });
  await assert.rejects(store.setProjectQuickRequests('Beta', []), { code: 'PROJECT_MUTATION_BUSY' });
  assert.equal(dependencies.calls.some(([kind]) => kind === 'write-json'), false);
  deny = false;
  await assert.rejects(store.mutatePromptVersionMetadata('Beta', () => { throw new Error('synthetic failure'); }), /synthetic failure/u);
  assert.equal(released, 1);
  await store.setProjectQuickRequests('Beta', []);
  assert.equal(released, 2);
});

test('lists valid project folders without following links or exposing invalid names', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  assert.deepEqual(await store.listProjectNames(), ['alpha', 'Beta']);
});

test('hides a project while its explicit migration progress marker exists and reveals it after publication', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  const marker = dependencies.paths.resolveProjectMigrationMarkerPath('/data/projects/Beta', '.ataraxia-migration-in-progress');
  dependencies.migrationMarkers.add(marker);

  assert.deepEqual(await store.listProjectNames(), ['alpha']);
  dependencies.migrationMarkers.delete(marker);
  assert.deepEqual(await store.listProjectNames(), ['alpha', 'Beta']);
});

test('prompt version metadata mutation uses the project path boundary and atomic JSON adapter', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  const initial = await store.getPromptVersionMetadata('Beta');
  assert.equal(initial.artifact_type, 'project');
  const updated = await store.mutatePromptVersionMetadata('Beta', (metadata) => ({
    ...metadata, common_prompt: 'Shared', prompt_versions: [],
  }));
  assert.equal(updated.common_prompt, 'Shared');
  assert.equal(dependencies.calls.filter(([kind]) => kind === 'write-json').length, 1);
  await assert.rejects(store.mutatePromptVersionMetadata('../escape', (metadata) => metadata), { name: 'TypeError' });
});

test('creates a project only after validating a direct child name', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  assert.deepEqual(await store.createProject('Research_01'), {
    name: 'Research_01',
    path: '/data/projects/Research_01',
  });
  assert.deepEqual(dependencies.calls.at(-1), ['create', '/data/projects/Research_01']);
});

test('rejects invalid names before filesystem effects', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  await assert.rejects(store.createProject('../escape'), /project name/i);
  assert.equal(dependencies.calls.some(([kind]) => kind === 'create'), false);
});

test('Mstyの三カタログを一回のatomic project settings更新で保存し未知設定を保持する', async () => {
  const dependencies = createMemoryProjectDependencies();
  dependencies.projectSettings.set('/data/projects/Beta/project.json', { artifact_type: 'project', extension: { keep: true } });
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  const result = await store.setPromptCatalog('Beta', {
    prompt_components: [{ id: 'component', name: 'System', content: 'Use evidence.', order: 0, enabled: true, roles: ['researcher'] }],
    quick_requests: [{ id: 'request', name: 'Request', request: 'Summarize {{request}}' }],
    response_refinements: [{ id: 'refinement', name: 'Refine', prompt: 'Check claims.' }],
  }, ['researcher']);
  assert.deepEqual(result, { prompt_component_count: 1, quick_request_count: 1, response_refinement_count: 1 });
  const writes = dependencies.calls.filter(([kind]) => kind === 'write-json');
  assert.equal(writes.length, 1);
  assert.deepEqual(dependencies.projectSettings.get('/data/projects/Beta/project.json').extension, { keep: true });
  assert.throws(() => store.setPromptCatalog('Beta', { prompt_components: [], quick_requests: [], response_refinements: [{ id: 'x', name: 'bad', prompt: '\u0000' }] }, ['researcher']));
  assert.equal(dependencies.calls.filter(([kind]) => kind === 'write-json').length, 1);
});

test('rejects an adapter-resolved path outside the root before filesystem effects', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({
    root: '/data/projects',
    ...dependencies,
    paths: {
      resolveProjectPath: () => '/data/projects-outside/Escape',
      resolveProjectMigrationMarkerPath: (projectPath, fileName) => `${projectPath}/${fileName}`,
      resolveProjectSettingsPath: (root, name) => `${root}/${name}/project.json`,
      isWithinDirectory: () => false,
    },
  });

  await assert.rejects(store.createProject('Escape'), /outside the projects directory/i);
  assert.deepEqual(dependencies.calls, []);
});

test('rejects case-only duplicate names consistently across case-sensitive filesystems', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  await assert.rejects(store.createProject('ALPHA'), { code: 'PROJECT_EXISTS' });
  assert.equal(dependencies.calls.some(([kind]) => kind === 'create'), false);
});

test('serializes concurrent project creation to prevent portable-name duplicates', async () => {
  const dependencies = createMemoryProjectDependencies();
  dependencies.directories.set('/data/projects', []);
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  const results = await Promise.allSettled([
    store.createProject('Alpha'),
    store.createProject('alpha'),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
  assert.equal(dependencies.calls.filter(([kind]) => kind === 'create').length, 1);
});

test('prompt component catalog updates preserve existing project settings and validate before writing', async () => {
  const dependencies = createMemoryProjectDependencies();
  dependencies.projectSettings.set('/data/projects/Beta/project.json', {
    schema_version: 1, artifact_type: 'project',
    quick_requests: [{ id: 'existing' }], extension: { keep: true },
  });
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  const component = { id: 'st-rule', name: 'Rule', content: 'Use evidence.', order: 0, enabled: true, roles: ['researcher'] };
  assert.deepEqual(await store.getPromptComponents('Beta'), []);
  assert.deepEqual(await store.setPromptComponents('Beta', [component], ['researcher']), { component_count: 1 });
  assert.deepEqual(await store.getPromptComponents('Beta'), [component]);
  assert.deepEqual(dependencies.projectSettings.get('/data/projects/Beta/project.json'), {
    schema_version: 1, artifact_type: 'project',
    quick_requests: [{ id: 'existing' }], extension: { keep: true }, prompt_components: [component],
  });
  const writesBeforeInvalid = dependencies.calls.filter(([kind]) => kind === 'write-json').length;
  assert.throws(() => store.setPromptComponents('Beta', [{ ...component, roles: ['core'] }], ['researcher']), { code: 'PROMPT_COMPONENTS_INVALID' });
  assert.equal(dependencies.calls.filter(([kind]) => kind === 'write-json').length, writesBeforeInvalid);
});

test('project settings do not expose Core workflow as a project-specific option', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  dependencies.projectSettings.set('/data/projects/Beta/project.json', { core_workflow_enabled: false, owner_note: 'keep' });
  assert.deepEqual(await store.getProjectSettings('Beta'), { owner_note: 'keep' });
});

test('stores validated quick request catalogs separately while preserving other project settings', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  dependencies.projectSettings.set('/data/projects/Beta/project.json', { core_workflow_enabled: false, owner_note: 'keep' });
  const templates = [{ id: 'review', name: 'Review', request: 'Review {{project}}' }];
  assert.deepEqual(await store.getProjectQuickRequests('Beta'), []);
  assert.deepEqual(await store.setProjectQuickRequests('Beta', templates), templates);
  assert.deepEqual(await store.getProjectQuickRequests('Beta'), templates);
  assert.deepEqual(dependencies.projectSettings.get('/data/projects/Beta/project.json'), {
    owner_note: 'keep', quick_requests: templates,
  });
});

test('改訂テンプレートを検証して保存し他のプロジェクト設定を保持する', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  const file = '/data/projects/Beta/project.json';
  dependencies.projectSettings.set(file, { artifact_type: 'project', owner_note: 'keep' });
  const templates = [{ id: 'concise', name: '簡潔', prompt: '重複を削除' }];
  assert.deepEqual(await store.getProjectResponseRefinements('Beta'), []);
  await store.setProjectResponseRefinements('Beta', templates);
  assert.deepEqual(await store.getProjectResponseRefinements('Beta'), templates);
  assert.deepEqual(dependencies.projectSettings.get(file), { artifact_type: 'project', owner_note: 'keep', response_refinements: templates });
  const writes = dependencies.calls.filter(([kind]) => kind === 'write-json').length;
  assert.throws(() => store.setProjectResponseRefinements('Beta', [...templates, ...templates]),
    { code: 'RESPONSE_REFINEMENT_TEMPLATES_INVALID' });
  assert.equal(dependencies.calls.filter(([kind]) => kind === 'write-json').length, writes);
});

test('invalid quick request data is isolated from other project settings and rejected before save', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });
  dependencies.projectSettings.set('/data/projects/Beta/project.json', {
    core_workflow_enabled: false, quick_requests: [{ id: '../bad', name: 'Bad', request: 'no' }],
  });
  assert.deepEqual(await store.getProjectSettings('Beta'), {
    quick_requests: [{ id: '../bad', name: 'Bad', request: 'no' }],
  });
  await assert.rejects(store.getProjectQuickRequests('Beta'), { code: 'PROJECT_QUICK_REQUESTS_INVALID' });
  const writesBefore = dependencies.calls.filter(([kind]) => kind === 'write-json').length;
  assert.throws(() => store.setProjectQuickRequests('Beta', [{ id: 'x', name: 'Bad', request: 'no\u0000' }]), /control/i);
  assert.equal(dependencies.calls.filter(([kind]) => kind === 'write-json').length, writesBefore);
});

test('rejects malformed project.json without replacing it', async () => {
  const dependencies = createMemoryProjectDependencies();
  dependencies.fileSystem.readJson = async () => { throw Object.assign(new SyntaxError('malformed'), { code: 'JSON_INVALID' }); };
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  await assert.rejects(store.getProjectSettings('Beta'), { code: 'JSON_INVALID' });
  assert.equal(dependencies.calls.some(([kind]) => kind === 'write-json'), false);
});

test('renames a project folder while preserving its settings and session content', async () => {
  const dependencies = createMemoryProjectDependencies();
  dependencies.directories.set('/data/projects/Beta', []);
  dependencies.projectSettings.set('/data/projects/Beta/project.json', { project_prompt: 'Keep me' });
  dependencies.directories.set('/data/projects/Beta/sessions', [
    { name: 'session-1', isDirectory: true, isSymbolicLink: false },
  ]);
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  assert.deepEqual(await store.renameProject('Beta', 'Gamma'), {
    previousName: 'Beta', name: 'Gamma', path: '/data/projects/Gamma',
  });
  assert.equal((await store.listProjectNames()).includes('Beta'), false);
  assert.equal((await store.listProjectNames()).includes('Gamma'), true);
  assert.deepEqual(dependencies.projectSettings.get('/data/projects/Gamma/project.json'), {
    project_prompt: 'Keep me',
  });
  assert.deepEqual(dependencies.directories.get('/data/projects/Gamma/sessions'), [
    { name: 'session-1', isDirectory: true, isSymbolicLink: false },
  ]);
});

test('rejects a project rename when the target already exists or differs only by case', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  await assert.rejects(store.renameProject('Beta', 'alpha'), { code: 'PROJECT_EXISTS' });
  await assert.rejects(store.renameProject('Beta', 'beta'), { code: 'PROJECT_EXISTS' });
  assert.equal(dependencies.calls.some(([kind]) => kind === 'rename'), false);
});

test('rejects invalid project rename names before filesystem effects', async () => {
  const dependencies = createMemoryProjectDependencies();
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  await assert.rejects(store.renameProject('Beta', '../escape'), /project name/i);
  assert.equal(dependencies.calls.some(([kind]) => kind === 'rename'), false);
});

test('deletes only the exact existing project through the guarded filesystem port', async () => {
  const dependencies = createMemoryProjectDependencies();
  dependencies.directories.set('/data/projects/Beta', []);
  dependencies.directories.set('/data/projects/Beta/sessions', []);
  dependencies.directories.set('/data/projects/alpha', []);
  dependencies.projectSettings.set('/data/projects/Beta/project.json', { data: 'synthetic' });
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  assert.deepEqual(await store.deleteProject('beta'), { name: 'Beta' });
  assert.equal(dependencies.directories.has('/data/projects/Beta'), false);
  assert.equal(dependencies.projectSettings.has('/data/projects/Beta/project.json'), false);
  assert.equal(dependencies.directories.has('/data/projects/alpha'), true);
  assert.deepEqual(await store.listProjectNames(), ['alpha']);
});

test('rejects invalid or missing project deletion before filesystem effects', async () => {
  const dependencies = createMemoryProjectDependencies();
  const calls = [];
  dependencies.fileSystem.removeProjectDirectory = async (...args) => calls.push(args);
  const store = createProjectStore({ root: '/data/projects', ...dependencies });

  await assert.rejects(store.deleteProject('../escape'), /project name/i);
  await assert.rejects(store.deleteProject('Missing'), { code: 'PROJECT_NOT_FOUND' });
  assert.deepEqual(calls, []);
});
