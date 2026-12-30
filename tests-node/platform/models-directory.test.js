import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveModelsDirectory } from '../../src/platform/models-directory.js';
import { readModelStorageDirectory } from '../../scripts/model-storage-directory.js';

test('設定された絶対パスを優先し、未指定時は利用者データの既定値を使う', () => {
  const options = { defaultDirectory: 'C:\\Ataraxia\\models', pathApi: path.win32 };
  assert.equal(resolveModelsDirectory(options), 'C:\\Ataraxia\\models');
  assert.equal(resolveModelsDirectory({ ...options, configuredDirectory: 'D:\\Models' }), 'D:\\Models');
  assert.equal(resolveModelsDirectory({ ...options, configuredDirectory: 'relative' }), null);
  assert.equal(resolveModelsDirectory({ pathApi: path.win32 }), null);
});

test('設定されたモデル取得先を読み、未指定と不正な設定を区別する', () => {
  const options = { userDataRoot: path.resolve('synthetic-user-data') };
  const selected = path.resolve('synthetic-models');
  assert.equal(readModelStorageDirectory({ ...options, readFile: () => JSON.stringify({ model_storage_directory: selected }) }), selected);
  assert.equal(readModelStorageDirectory({ ...options, readFile: () => '{}' }), path.join(options.userDataRoot, 'models'));
  assert.throws(() => readModelStorageDirectory({ ...options, readFile: () => '{"model_storage_directory":"relative"}' }));
  assert.throws(() => readModelStorageDirectory({ ...options, readFile: () => '{' }));
});
