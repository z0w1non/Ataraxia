import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveLocalModelDestination } from '../../src/domain/local-model-import.js';

test('用途ごとの配置先を限定し分割モデルと不正な名前を拒否する', () => {
  const root = path.resolve('synthetic-model-root');
  assert.equal(resolveLocalModelDestination(root, 'main', 'model.gguf', path), path.join(root, 'llm', 'checkpoints', 'model.gguf'));
  for (const name of ['../model.gguf', 'model-00001-of-00002.gguf', 'CON.gguf', 'model.bin']) {
    assert.throws(() => resolveLocalModelDestination(root, 'main', name, path));
  }
  assert.throws(() => resolveLocalModelDestination(root, '__proto__', 'model.gguf', path));
});

