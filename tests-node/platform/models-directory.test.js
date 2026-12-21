import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveModelsDirectory } from '../../src/platform/models-directory.js';

test('resolves only the absolute MODELS_DIRECTORY without using user data or config paths', () => {
  assert.equal(resolveModelsDirectory({ env: { MODELS_DIRECTORY: 'C:\\Models' }, pathApi: path.win32 }), 'C:\\Models');
  assert.equal(resolveModelsDirectory({ env: {}, pathApi: path.win32 }), null);
  assert.equal(resolveModelsDirectory({ env: { MODELS_DIRECTORY: 'models' }, pathApi: path.win32 }), null);
  assert.equal(resolveModelsDirectory({ env: { MODELS_DIRECTORY: '  ' }, pathApi: path.win32 }), null);
});
