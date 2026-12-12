import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createSessionExecutionStore } from '../../src/application/session-execution-store.js';

function setup(overrides = {}) {
  const root = '/projects';
  const files = new Map([
    ['/projects/Research/sessions/session-a/session.json', {
      artifact_type: 'session', id: 'session-a', task_file: 'session-a.task.json',
    }],
    ['/projects/Research/sessions/session-a/session-a.task.json', {
      name: 'session-a', goal: '', workflow: { stages: [{ id: 'Core', role: 'core' }] }, roles: [],
    }],
  ]);
  const fileSystem = {
    async listDirectories(directory) {
      if (directory === root) return [{ name: 'Research', isDirectory: true, isSymbolicLink: false }];
      if (directory === '/projects/Research/sessions') return [{ name: 'session-a', isDirectory: true, isSymbolicLink: false }];
      return [];
    },
    async readJson(filePath) {
      if (!files.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(files.get(filePath));
    },
    async writeJsonAtomically(filePath, value) { files.set(filePath, structuredClone(value)); },
    ...overrides.fileSystem,
  };
  const pathBasenames = [];
  const paths = {
    pathApi: { basename(value) { pathBasenames.push(value); return path.posix.basename(value); } },
    resolveProjectPath: (base, name) => `${base}/${name}`,
    resolveSessionRoot: (project) => `${project}/sessions`,
    resolveSessionPath: (sessions, id) => `${sessions}/${id}`,
    resolveSessionFilePath: (session, name) => `${session}/${name}`,
    isWithinDirectory: (base, child) => child.startsWith(`${base}/`) && child.length > base.length + 1,
    ...overrides.paths,
  };
  return { store: createSessionExecutionStore({ root, fileSystem, paths }), files, fileSystem, paths, pathBasenames };
}

test('loads session task and an initial Core state when state.json is absent', async () => {
  const { store, pathBasenames } = setup();
  const loaded = await store.getExecutionData('Research', 'session-a');
  assert.equal(loaded.task.name, 'session-a');
  assert.deepEqual(loaded.state, { cycle: 0, phase: 'Core', history: [], results: {} });
  assert.deepEqual(pathBasenames, ['session-a.task.json']);
});

test('reads and atomically saves task and state only beneath the resolved session', async () => {
  const { store, files } = setup();
  const task = { name: 'session-a', goal: 'new goal', workflow: { stages: [{ id: 'Core', role: 'core' }] }, roles: [] };
  const state = { cycle: 1, phase: 'Core', history: [], results: {} };
  await store.saveExecutionData('Research', 'session-a', { task, state });
  assert.deepEqual(files.get('/projects/Research/sessions/session-a/session-a.task.json'), task);
  assert.deepEqual(files.get('/projects/Research/sessions/session-a/state.json'), state);
  assert.deepEqual(await store.getExecutionData('Research', 'session-a'), { task, state });
});

test('rejects traversal and unsafe metadata before task or state writes', async () => {
  const { store, files } = setup();
  await assert.rejects(store.getExecutionData('Research', '../other'), /session ID/i);
  const sessionPath = '/projects/Research/sessions/session-a/session.json';
  files.set(sessionPath, { artifact_type: 'session', id: 'session-a', task_file: '../outside.task.json' });
  await assert.rejects(store.getExecutionData('Research', 'session-a'), /task_file/i);
  assert.equal(files.has('/projects/Research/sessions/../outside.task.json'), false);
});

test('rejects missing sessions, mismatched task IDs, and invalid state before writes', async () => {
  const { store, files } = setup();
  await assert.rejects(store.getExecutionData('Research', 'session-b'), /does not exist/i);
  const data = await store.getExecutionData('Research', 'session-a');
  await assert.rejects(store.saveExecutionData('Research', 'session-a', {
    task: { ...data.task, name: 'other' }, state: data.state,
  }), /task name/i);
  await assert.rejects(store.saveExecutionData('Research', 'session-a', {
    task: data.task, state: { ...data.state, phase: '' },
  }), /state/i);
  assert.equal(files.has('/projects/Research/sessions/session-a/state.json'), false);
});
