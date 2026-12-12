import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { createNodePathAdapter, arePathsEqualForPlatform } from '../../src/platform/node-path-adapter.js';

test('resolves project folders under a normalized root without sibling-prefix escapes', () => {
  const paths = createNodePathAdapter();
  const root = path.resolve(os.tmpdir(), 'Ataraxia Projects');
  const project = paths.resolveProjectPath(root, 'Research_01');
  const sibling = `${root}-outside`;

  assert.equal(paths.isWithinDirectory(root, project), true);
  assert.equal(paths.isWithinDirectory(root, root), false);
  assert.equal(paths.isWithinDirectory(root, path.resolve(root, '..', 'escape')), false);
  assert.equal(paths.isWithinDirectory(root, sibling), false);
});

test('applies the injected platform path case rule independently of the host process', () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const posixPaths = createNodePathAdapter({ platform: 'darwin' });
  assert.equal(windowsPaths.pathsEqual('C:\\Models\\Main.gguf', 'c:\\models\\MAIN.GGUF'), true);
  assert.equal(posixPaths.pathsEqual('/models/Main.gguf', '/models/MAIN.GGUF'), false);
});

test('uses the injected platform path grammar for resolution and containment', () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const posixPaths = createNodePathAdapter({ platform: 'linux' });

  assert.equal(windowsPaths.resolveWorkspaceFilePath('C:\\Users\\sample\\workspace', 'notes\\plan.txt'),
    'C:\\Users\\sample\\workspace\\notes\\plan.txt');
  assert.equal(windowsPaths.isWithinDirectory('C:\\Users\\sample\\workspace', 'C:\\Users\\sample\\workspace\\notes\\plan.txt'), true);
  assert.equal(windowsPaths.isWithinDirectory('C:\\Users\\sample\\workspace', 'C:\\Users\\sample\\workspace-old\\notes\\plan.txt'), false);
  assert.equal(windowsPaths.isWithinDirectory('C:\\Users\\sample\\workspace', 'C:\\Users\\sample\\outside.txt'), false);
  assert.equal(windowsPaths.isWithinDirectory('C:\\Users\\sample\\workspace', 'D:\\Users\\sample\\workspace\\notes\\plan.txt'), false);
  assert.equal(windowsPaths.resolveWorkspaceFilePath('\\\\server\\share\\workspace', 'notes/plan.txt'),
    '\\\\server\\share\\workspace\\notes\\plan.txt');
  assert.equal(windowsPaths.isWithinDirectory('\\\\server\\share\\workspace',
    '\\\\server\\share\\workspace\\notes\\plan.txt'), true);

  assert.equal(posixPaths.resolveWorkspaceFilePath('/home/sample/workspace', 'notes/plan.txt'),
    '/home/sample/workspace/notes/plan.txt');
  assert.equal(posixPaths.resolveWorkspaceFilePath('/home/sample/workspace', 'notes\\plan.txt'),
    '/home/sample/workspace/notes\\plan.txt');
  assert.equal(posixPaths.isWithinDirectory('/home/sample/workspace', '/home/sample/workspace/notes/plan.txt'), true);
  assert.equal(posixPaths.isWithinDirectory('/home/sample/workspace', '/home/sample/workspace-old/notes/plan.txt'), false);
  assert.equal(posixPaths.isWithinDirectory('/home/sample/workspace', '/home/sample/outside.txt'), false);
});

test('exposes Node normalize through the injected platform path API', () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const posixPaths = createNodePathAdapter({ platform: 'linux' });
  assert.equal(windowsPaths.pathApi.normalize('C:\\synthetic\\models\\..\\model.gguf'), 'C:\\synthetic\\model.gguf');
  assert.equal(posixPaths.pathApi.normalize('/synthetic/models/../model.gguf'), '/synthetic/model.gguf');
});

test('exposes the same injected path grammar to Application and Domain path contracts', () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const posixPaths = createNodePathAdapter({ platform: 'linux' });
  assert.equal(windowsPaths.pathApi.isAbsolute('C:\\models\\main.gguf'), true);
  assert.equal(windowsPaths.pathApi.extname('C:\\models\\main.gguf'), '.gguf');
  assert.equal(windowsPaths.pathApi.basename('C:\\models\\system.md', '.md'), 'system');
  assert.equal(posixPaths.pathApi.isAbsolute('/models/main.gguf'), true);
  assert.equal(posixPaths.pathApi.isAbsolute('C:\\models\\main.gguf'), false);
  assert.equal(windowsPaths.pathApi.resolve('C:\\models', 'nested\\main.gguf'), 'C:\\models\\nested\\main.gguf');
  assert.equal(posixPaths.pathApi.resolve('/models', 'nested/main.gguf'), '/models/nested/main.gguf');
  assert.equal(windowsPaths.resolveProjectMigrationMarkerPath('C:\\data\\projects\\Alpha', '.marker'),
    'C:\\data\\projects\\Alpha\\.marker');
  assert.equal(windowsPaths.resolveSnapshotBlobEntryPath('C:\\session\\turn-snapshots\\blobs', 'a'.repeat(64) + '.blob'),
    `C:\\session\\turn-snapshots\\blobs\\${'a'.repeat(64)}.blob`);
});

test('rejects unsupported platforms instead of silently using POSIX path semantics', () => {
  for (const platform of ['freebsd', '', null]) {
    assert.throws(() => createNodePathAdapter({ platform }), /Unsupported platform/u);
  }
});

test('classifies a single path segment with the injected platform separators', () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const posixPaths = createNodePathAdapter({ platform: 'linux' });
  assert.equal(posixPaths.isSinglePathSegment('notes\\..'), true);
  assert.equal(windowsPaths.isSinglePathSegment('notes\\..'), false);
  assert.equal(windowsPaths.isSinglePathSegment('notes/..'), false);
  for (const paths of [windowsPaths, posixPaths]) {
    assert.equal(paths.isSinglePathSegment('..'), false);
    assert.equal(paths.isSinglePathSegment('notes/plan.txt'), false);
    assert.equal(paths.isSinglePathSegment('notes\0plan.txt'), false);
  }
});

test('joins migration inventory keys with portable separators on every platform', () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const macPaths = createNodePathAdapter({ platform: 'darwin' });
  const linuxPaths = createNodePathAdapter({ platform: 'linux' });

  for (const paths of [windowsPaths, macPaths, linuxPaths]) {
    assert.equal(paths.joinPortableRelativePath('', 'project.json'), 'project.json');
    assert.equal(paths.joinPortableRelativePath('sessions/session-a', 'plan.md'), 'sessions/session-a/plan.md');
    assert.throws(() => paths.joinPortableRelativePath('sessions', '../outside'), /single path segment/u);
    assert.throws(() => paths.joinPortableRelativePath('sessions', 'nested/file.md'), /single path segment/u);
  }

  assert.equal(linuxPaths.joinPortableRelativePath('', 'notes\\..'), 'notes\\..');
  assert.throws(() => windowsPaths.joinPortableRelativePath('', 'notes\\..'), /single path segment/u);
});

test('compares normalized paths with the injected platform case semantics', () => {
  assert.equal(arePathsEqualForPlatform('C:\\Models\\..\\Models\\Main.gguf', 'c:\\models\\main.GGUF', 'win32'), true);
  assert.equal(arePathsEqualForPlatform('/models/../models/Main.gguf', '/models/main.GGUF', 'linux'), false);
  assert.throws(() => arePathsEqualForPlatform('/a', '/a', 'freebsd'), /Unsupported platform/u);
});

test('normalizes relocated legacy Session workspace paths through the Node path adapter', () => {
  const paths = createNodePathAdapter({ platform: 'linux' });
  const sessionId = 'session-a';
  assert.equal(paths.normalizeLegacySessionWorkspace('F:\\old-root\\projects\\Renamed\\sessions\\session-a\\workspace', sessionId), 'workspace');
  assert.equal(paths.normalizeLegacySessionWorkspace('/old-root/projects/Renamed/sessions/session-a/workspace', sessionId), 'workspace');
  assert.equal(paths.normalizeLegacySessionWorkspace('\\\\server\\share\\projects\\Renamed\\sessions\\session-a\\workspace', sessionId), 'workspace');
  assert.equal(paths.normalizeLegacySessionWorkspace('C:\\old-root\\projects\\Renamed\\sessions\\SESSION-A\\workspace', sessionId), 'workspace');
  for (const value of ['../outside', '\\projects\\x\\sessions\\session-a\\workspace', 'C:\\outside', '/outside', '/projects/x/sessions/session-b/workspace',
    '/projects/x/sessions/session-a/task.json', 'C:\\projects\\x\\sessions\\session-a\\workspace\0escape']) {
    assert.equal(paths.normalizeLegacySessionWorkspace(value, sessionId), null, value);
  }
});
