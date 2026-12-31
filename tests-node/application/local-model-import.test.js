import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createLocalModelImport } from '../../src/application/local-model-import.js';
import { createLocalModelImportFiles } from '../../src/platform/local-model-import-files.js';

test('検証付き配置は原本と競合を保持し登録失敗後も再利用できる', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const source = path.join(isolated.root, 'model.gguf'), root = path.join(isolated.root, 'models');
    const content = Buffer.from([0x47, 0x47, 0x55, 0x46, 3, 0, 0, 0, 1]);
    await writeFile(source, content);
    let registrations = 0;
    const files = createLocalModelImportFiles();
    const importer = createLocalModelImport({ files, getRoot: () => root, pathApi: path,
      register: async () => { if (++registrations === 1) throw new Error('conflict'); return true; } });
    const plan = await importer.preview(source, 'main');
    const first = await importer.execute(plan);
    assert.equal(first.registration, 'failed');
    assert.deepEqual(await readFile(plan.destination), content);
    assert.deepEqual(await readFile(source), content);
    const second = await importer.execute(plan);
    assert.equal(second.reused, true);
    assert.equal(second.registration, 'registered');
    const renamed = path.join(isolated.root, 'renamed.gguf');
    await writeFile(renamed, content);
    const duplicate = await importer.preview(renamed, 'main');
    assert.equal(duplicate.destination, plan.destination);
    assert.equal((await importer.execute(duplicate)).reused, true);
    await writeFile(plan.destination, 'different synthetic content');
    await assert.rejects(importer.execute(plan), { code: 'MODEL_NAME_CONFLICT' });
    assert.equal((await readFile(plan.destination)).toString(), 'different synthetic content');
    assert.equal(registrations, 3);
    assert.deepEqual(await readdir(path.dirname(plan.destination)), ['model.gguf']);
  } finally { isolated.cleanup(); }
});

test('取消と変更された入力を公開せず一時ファイルを清掃する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const source = path.join(isolated.root, 'model.gguf'), root = path.join(isolated.root, 'models');
    await writeFile(source, Buffer.from([0x47, 0x47, 0x55, 0x46, 3, 0, 0, 0, 1]));
    let registered = false;
    const importer = createLocalModelImport({ files: createLocalModelImportFiles(), getRoot: () => root, pathApi: path,
      register: async () => { registered = true; return true; } });
    const plan = await importer.preview(source, 'main');
    const controller = new AbortController(); controller.abort();
    await assert.rejects(importer.execute(plan, { signal: controller.signal }));
    await writeFile(source, 'modified');
    await assert.rejects(importer.execute(plan));
    assert.deepEqual(await readdir(path.dirname(plan.destination)), []);
    assert.equal(registered, false);
    await assert.rejects(importer.preview(source, 'main'));
  } finally { isolated.cleanup(); }
});

