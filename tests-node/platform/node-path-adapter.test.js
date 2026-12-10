import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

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
