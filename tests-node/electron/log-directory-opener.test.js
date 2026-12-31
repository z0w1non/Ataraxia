import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createLogDirectoryOpener } from '../../src/electron/log-directory-opener.js';
import { createRelatedDirectoryOpener } from '../../src/electron/related-directory-opener.js';

test('保存済みの対象だけを解決して開き、不正な対象や失敗では開かない', async () => {
  const calls = [];
  const paths = {
    resolveProjectPath: (root, name) => path.win32.join(root, name),
    resolveSessionRoot: project => path.win32.join(project, 'sessions'),
    resolveSessionPath: (root, id) => path.win32.join(root, id),
    isWithinDirectory: (root, child) => child.toLowerCase().startsWith(root.toLowerCase() + '\\'),
  };
  const config = { resources_root: 'C:\\resources', koboldcpp: { paths: { install_directory: 'C:\\kobold' } },
    gui: { background_folders: ['C:\\background'] } };
  let available = true;
  let failure = '';
  const open = createRelatedDirectoryOpener({ pathApi: path.win32, repositoryRoot: 'C:\\repo',
    configurationRoot: 'C:\\config', projectRoot: 'C:\\projects', paths, getConfig: () => config,
    getModelSettings: () => ({ model_directories: ['C:\\models'] }), folderId: () => 'folder',
    listProjects: async () => ['project'], listSessions: async () => [{ id: 'session' }],
    inspectPath: async () => available ? { isDirectory: true } : null,
    openPath: async directory => { calls.push(directory); return failure; } });
  for (const target of [{ kind: 'resources' }, { kind: 'koboldcpp' }, { kind: 'model', modelKind: 'main', index: 0, directory: 'C:\\models' },
    { kind: 'background', id: 'folder' }, { kind: 'project', projectName: 'project' },
    { kind: 'session', projectName: 'project', sessionId: 'session' }]) {
    assert.deepEqual(await open(target), { status: 'opened' });
  }
  assert.deepEqual(calls, ['C:\\resources', 'C:\\kobold', 'C:\\models', 'C:\\background',
    'C:\\projects\\project', 'C:\\projects\\project\\sessions\\session']);
  for (const target of [null, { kind: 'resources', path: 'C:\\other' }, { kind: 'model', modelKind: 'main', index: -1 },
    { kind: 'model', modelKind: 'main', index: 0, directory: 'C:\\old-models' },
    { kind: 'background', id: 'unknown' }, { kind: 'project', projectName: '..' },
    { kind: 'session', projectName: 'project', sessionId: 'unknown' }]) await assert.rejects(open(target));
  available = false;
  await assert.rejects(open({ kind: 'resources' }));
  assert.equal(calls.length, 6);
  available = true;
  failure = 'access denied';
  await assert.rejects(open({ kind: 'resources' }));
});

test('opens the preselected log directory after creating it on the active platform', async () => {
  for (const [pathApi, directory] of [[path.win32, 'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs'],
    [path.posix, '/home/sample/.config/ataraxia/logs']]) {
    const calls = [];
    const open = createLogDirectoryOpener({ directory, pathApi,
      makeDirectory: async (...args) => calls.push(['mkdir', ...args]),
      openPath: async (...args) => { calls.push(['open', ...args]); return ''; },
    });
    assert.equal(await open(), '');
    assert.deepEqual(calls, [
      ['mkdir', directory, { recursive: true }],
      ['open', directory],
    ]);
  }
});

test('メディア探索先は現在登録された標準と追加先だけを開く', async () => {
  const opened = [];
  const open = createRelatedDirectoryOpener({ pathApi: path.win32,
    getConfig: () => ({ media_model_search_directories: ['D:\\Media'] }),
    getModelStorageDirectory: () => 'C:\\Models', inspectPath: async () => ({ isDirectory: true }),
    openPath: async directory => { opened.push(directory); return ''; } });
  await open({ kind: 'media-model', index: -1, directory: 'C:\\Models' });
  await open({ kind: 'media-model', index: 0, directory: 'D:\\Media' });
  await assert.rejects(open({ kind: 'media-model', index: 0, directory: 'E:\\Other' }));
  await assert.rejects(open({ kind: 'media-model', index: -2, directory: 'C:\\Models' }));
  assert.deepEqual(opened, ['C:\\Models', 'D:\\Media']);
});

test('validates the log directory through the injected Node Path Adapter', () => {
  const calls = [];
  const open = createLogDirectoryOpener({ directory: '/home/sample/logs',
    pathApi: { isAbsolute(value) { calls.push(value); return true; } },
    makeDirectory: async () => {}, openPath: async () => '' });
  assert.equal(typeof open, 'function');
  assert.deepEqual(calls, ['/home/sample/logs']);
});

test('rejects nonabsolute paths and propagates platform open errors', async () => {
  assert.throws(() => createLogDirectoryOpener({ directory: 'relative/logs',
    makeDirectory: async () => {}, openPath: async () => '' }), /absolute log directory/u);
  const failure = 'The operating system could not open the folder.';
  const open = createLogDirectoryOpener({ directory: '/home/sample/logs', pathApi: path.posix,
    makeDirectory: async () => {}, openPath: async () => failure });
  assert.equal(await open(), failure);
});
