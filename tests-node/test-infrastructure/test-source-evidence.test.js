import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { parseTestSourceEvidenceArguments, snapshotTestSourceEvidence } from './test-source-evidence.js';

test('証拠対象の引数は許可範囲だけを受け付け他の引数を維持する', () => {
  assert.deepEqual(parseTestSourceEvidenceArguments(['--suite', 'all', '--evidence-file', 'src/domain/a.js']),
    { args: ['--suite', 'all'], files: ['src/domain/a.js'] });
  for (const file of ['../projects/a', 'projects/a', 'src/../a.js', 'src/a.js', '']) {
    const args = ['--evidence-file', file];
    if (file === 'src/a.js') assert.doesNotThrow(() => parseTestSourceEvidenceArguments(args));
    else assert.throws(() => parseTestSourceEvidenceArguments(args));
  }
  assert.throws(() => parseTestSourceEvidenceArguments(['--evidence-file', 'src/a.js', '--evidence-file', 'src/a.js']));
});

test('実行証拠は合成ファイルの内容を記録し消失を欠測にする', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    await mkdir(path.join(workspace.path, 'src'));
    await writeFile(path.join(workspace.path, 'src', 'a.js'), 'original');
    const a = await snapshotTestSourceEvidence(workspace.path, ['src/a.js', 'src/missing.js']);
    await writeFile(path.join(workspace.path, 'src', 'a.js'), 'changed');
    const b = await snapshotTestSourceEvidence(workspace.path, ['src/a.js', 'src/missing.js']);
    assert.notEqual(a['src/a.js'], b['src/a.js']);
    assert.equal(a['src/missing.js'], null);
  } finally { await removeOwnedWorkspace(workspace, true); }
});
