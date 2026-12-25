import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLibrarySnapshot, LIBRARY_SNAPSHOT_CATEGORIES, PROJECT_LIBRARY_CATEGORIES } from '../../src/domain/library-snapshot.js';

test('library snapshots preserve category and scope while rejecting invalid envelopes', () => {
  for (const category of Object.keys(LIBRARY_SNAPSHOT_CATEGORIES)) {
    const scope = PROJECT_LIBRARY_CATEGORIES.includes(category) ? { kind: 'project', name: 'Synthetic' }
      : { kind: category === 'memory' ? 'personal' : 'global' };
    const snapshot = { format: 'ataraxia-library', version: 1, category, scope, entries: category === 'common' ? ['text'] : [] };
    assert.deepEqual(parseLibrarySnapshot(JSON.stringify(snapshot)), snapshot);
    assert.throws(() => parseLibrarySnapshot(JSON.stringify({ ...snapshot, version: 2 })));
    assert.throws(() => parseLibrarySnapshot(JSON.stringify({ ...snapshot, scope: { kind: 'invalid' } })));
  }
  assert.throws(() => parseLibrarySnapshot('{'));
  assert.throws(() => parseLibrarySnapshot('x'.repeat(2097153)));
});
