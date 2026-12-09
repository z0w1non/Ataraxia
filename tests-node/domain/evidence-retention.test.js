import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwnedLayoutEvidencePair, planEvidenceRetention } from '../../src/domain/evidence-retention.js';

test('retains referenced evidence and identifies only known generated artifacts as removable', () => {
  const result = planEvidenceRetention({
    files: [
      { name: 'electron-gui-smoke-2026-12-07T00-00-00.000Z-aaaaaaaa.json', isFile: true, isSymbolicLink: false },
      { name: 'executor-process-smoke-2026-12-07T00-00-00.000Z-bbbbbbbb.json', isFile: true, isSymbolicLink: false },
      { name: 'koboldcpp-process-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json', isFile: true, isSymbolicLink: false },
      { name: 'workspace-embedding-loopback-2026-12-07T00-00-00.000Z-cccccccc.json', isFile: true, isSymbolicLink: false },
      { name: 'node-test-2026-12-07-current.txt', isFile: true, isSymbolicLink: false },
      { name: 'important-notes.json', isFile: true, isSymbolicLink: false },
    ],
    referencedNames: new Set(['electron-gui-smoke-2026-12-07T00-00-00.000Z-aaaaaaaa.json', 'node-test-2026-12-07-current.txt']),
  });
  assert.deepEqual(result.removable, [
    'executor-process-smoke-2026-12-07T00-00-00.000Z-bbbbbbbb.json',
    'koboldcpp-process-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json',
    'workspace-embedding-loopback-2026-12-07T00-00-00.000Z-cccccccc.json',
  ]);
  assert.deepEqual(result.retainedReferenced, ['electron-gui-smoke-2026-12-07T00-00-00.000Z-aaaaaaaa.json', 'node-test-2026-12-07-current.txt']);
  assert.deepEqual(result.retainedUnclassified, ['important-notes.json']);
});

test('never proposes symlinks or unrecognized generated evidence for deletion', () => {
  const result = planEvidenceRetention({
    files: [
      { name: 'electron-gui-smoke-old.json', isFile: true, isSymbolicLink: true },
      { name: 'custom-test-output.json', isFile: true, isSymbolicLink: false },
      { name: 'electron-gui-smoke-old.json', isFile: false, isSymbolicLink: false },
    ],
    referencedNames: new Set(),
  });
  assert.deepEqual(result.removable, []);
  assert.deepEqual(result.retainedUnclassified, ['custom-test-output.json']);
});

test('supports explicitly retained acceptance evidence independently of text references', () => {
  const result = planEvidenceRetention({
    files: [{ name: 'node-test-2026-12-07-baseline.txt', isFile: true, isSymbolicLink: false }],
    referencedNames: new Set(),
    explicitlyRetainedNames: new Set(['node-test-2026-12-07-baseline.txt']),
  });
  assert.deepEqual(result.removable, []);
  assert.deepEqual(result.retainedExplicit, ['node-test-2026-12-07-baseline.txt']);
});

test('classifies generated Electron layout captures for local cleanup', () => {
  const owner = 'a'.repeat(32);
  const image = `electron-layout-${owner}-regular.png`;
  const marker = `${image}.owner`;
  const result = planEvidenceRetention({
    files: [
      { name: image, isFile: true, isSymbolicLink: false },
      { name: marker, isFile: true, isSymbolicLink: false },
    ],
    referencedNames: new Set(),
  });
  assert.deepEqual(result.removable, [image, marker]);
  assert.equal(isOwnedLayoutEvidencePair(image, marker, owner), true);
  assert.equal(isOwnedLayoutEvidencePair(image, marker, `${owner}x`), false);
  assert.equal(isOwnedLayoutEvidencePair(image, `${image}.other`, owner), false);
  assert.equal(isOwnedLayoutEvidencePair(`${image}.owner`, marker, owner), false);
});
