import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { verifyDefaultModelSignature } from '../support/default-model-file-signature.js';

test('モデル形式検査は種類ごとの署名を確認する', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    const file = path.join(workspace.path, 'synthetic.bin');
    await writeFile(file, 'GGUFsynthetic', { flag: 'wx' });
    await verifyDefaultModelSignature(file, 'main');
    await verifyDefaultModelSignature(file, 'embedding');
    await assert.rejects(verifyDefaultModelSignature(file, 'transcription'), /signature/u);
    await writeFile(file, 'lmggsynthetic');
    await verifyDefaultModelSignature(file, 'transcription');
    await assert.rejects(verifyDefaultModelSignature(file, 'unknown'), TypeError);
  } finally { await removeOwnedWorkspace(workspace, true); }
});
