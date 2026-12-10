import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GUI smoke checks refined candidate snapshot on the Reporter continuation it edited', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const gate = source.match(/checks\.responseRefinementSnapshotReferencePersisted\s*=\s*([^;]+);/u)?.[1] ?? '';
  assert.match(gate, /persistedSmokeOperationCandidates\.some/u,
    'Snapshot acceptance must inspect the same continuation request used for response refinement.');
  const published = source.match(/responseRefinementSnapshotReferencePersisted:\s*([^,\n]+)/u)?.[1] ?? '';
  assert.match(published, /persistedSmokeOperationCandidates/u,
    'The reported GUI result must preserve the audited continuation candidate reference.');
});
