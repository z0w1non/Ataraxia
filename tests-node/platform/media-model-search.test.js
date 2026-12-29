import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createMediaModelSearch } from '../../src/platform/media-model-search.js';

test('探索先のモデルだけを列挙し、登録時に現在の探索先から再解決する', async () => {
  const directory = path.resolve('synthetic-model-search');
  let directories = [directory];
  const calls = [];
  const search = createMediaModelSearch({ getDirectories: () => directories,
    listModelFiles: async (root, extensions) => {
      calls.push(extensions);
      return [{ name: 'sample.safetensors', path: path.join(root, 'sample.safetensors') },
        { name: 'outside.safetensors', path: path.join(root, '..', 'outside.safetensors') }];
    } });
  const files = await search.list();
  assert.equal(files.length, 1);
  assert.match(files[0].id, /^[a-f0-9]{64}$/u);
  assert.equal(await search.resolve(files[0].id), path.join(directory, 'sample.safetensors'));
  assert.deepEqual(calls, [['.safetensors'], ['.safetensors']]);
  directories = [];
  await assert.rejects(search.resolve(files[0].id));
  await assert.rejects(search.resolve('../sample'));
});
