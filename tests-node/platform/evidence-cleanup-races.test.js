import test from 'node:test';
import assert from 'node:assert/strict';
import { ifEvidencePresent } from '../evidence-cleanup-races.js';

test('他の清掃が先に消した証跡だけをスキップし権限エラーは伝播する', async () => {
  const missing = Object.assign(new Error('missing'), { code: 'ENOENT' });
  const denied = Object.assign(new Error('denied'), { code: 'EACCES' });
  assert.equal(await ifEvidencePresent(async () => { throw missing; }), undefined);
  await assert.rejects(ifEvidencePresent(async () => { throw denied; }), (error) => error === denied);
  assert.equal(await ifEvidencePresent(async () => 'present'), 'present');
});
