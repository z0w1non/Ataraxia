import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwnedLayoutEvidencePair, planEvidenceRetention } from '../../src/domain/evidence-retention.js';
import { collectEvidenceReferences, collectEvidenceReferencesLazily } from '../evidence-reference-scan.js';

test('証跡がない場合は参照元を列挙せず証跡があれば全参照元を確認する', async () => {
  let listings = 0;
  const listSources = async () => { listings++; return ['source']; };
  const operations = { inspect: async () => ({ isFile: () => true, isSymbolicLink: () => false, size: 5 }),
    read: async () => 'kept' };
  assert.deepEqual(await collectEvidenceReferencesLazily([], listSources, operations), new Set());
  assert.equal(listings, 0);
  assert.deepEqual(await collectEvidenceReferencesLazily(['kept'], listSources, operations), new Set(['kept']));
  assert.equal(listings, 1);
});

const posixPathApi = { basename: (value) => value.split('/').at(-1) };

test('証跡参照の並行読込は上限を守り、リンクと大きなファイルを除外する', async () => {
  let active = 0;
  let peak = 0;
  const read = [];
  const references = await collectEvidenceReferences(['a', 'b', 'link', 'large', 'c'], ['kept', 'other'], {
    concurrency: 2,
    inspect: async (name) => ({ isFile: () => true, isSymbolicLink: () => name === 'link', size: name === 'large' ? 9_000_000 : 10 }),
    read: async (name) => {
      active += 1; peak = Math.max(peak, active);
      await new Promise((resolve) => setImmediate(resolve));
      active -= 1; read.push(name);
      return name === 'a' ? 'kept' : name === 'c' ? 'other' : '';
    },
  });
  assert.deepEqual([...references].sort(), ['kept', 'other']);
  assert.deepEqual(read.sort(), ['a', 'b', 'c']);
  assert.equal(peak, 2);
});

test('CIレーン台帳は生成名だけを識別し参照済みの結果を保持する', () => {
  const name = 'ci-lanes-12345-2-Linux-matrix-24.x.json';
  const other = 'ci-lanes-user-notes.json';
  const files = [name, other].map((entry) => ({ name: entry, isFile: true, isSymbolicLink: false }));
  const result = planEvidenceRetention({ files, pathApi: posixPathApi, referencedNames: new Set([name]) });
  assert.deepEqual(result.retainedReferenced, [name]);
  assert.deepEqual(result.retainedUnclassified, [other]);
  assert.deepEqual(planEvidenceRetention({ files, pathApi: posixPathApi, referencedNames: new Set() }).removable, [name]);
});

test('retains referenced evidence and identifies only known generated artifacts as removable', () => {
  const result = planEvidenceRetention({
    files: [
      { name: 'electron-gui-smoke-2026-12-07T00-00-00.000Z-aaaaaaaa.json', isFile: true, isSymbolicLink: false },
      { name: 'executor-process-smoke-2026-12-07T00-00-00.000Z-bbbbbbbb.json', isFile: true, isSymbolicLink: false },
      { name: 'koboldcpp-process-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json', isFile: true, isSymbolicLink: false },
      { name: 'koboldcpp-completion-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json', isFile: true, isSymbolicLink: false },
      { name: 'koboldcpp-local-model-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json', isFile: true, isSymbolicLink: false },
      { name: 'node-cli-smoke-2026-12-11T00-00-00.000Z-aaaaaaaa.json', isFile: true, isSymbolicLink: false },
      { name: 'session-execution-lock-2026-12-11T00-00-00.000Z-aaaaaaaa.json', isFile: true, isSymbolicLink: false },
      { name: 'workspace-embedding-loopback-2026-12-07T00-00-00.000Z-cccccccc.json', isFile: true, isSymbolicLink: false },
      { name: 'node-test-2026-12-07-current.txt', isFile: true, isSymbolicLink: false },
      { name: 'electron-node-test-2026-12-11T06-00-00.000Z-aaaaaaaa.json', isFile: true, isSymbolicLink: false },
      { name: 'electron-safe-storage-smoke-2026-12-11T06-00-00.000Z-aaaaaaaa.json', isFile: true, isSymbolicLink: false },
      { name: 'important-notes.json', isFile: true, isSymbolicLink: false },
    ],
    pathApi: posixPathApi,
    referencedNames: new Set(['electron-gui-smoke-2026-12-07T00-00-00.000Z-aaaaaaaa.json', 'node-test-2026-12-07-current.txt']),
  });
  assert.deepEqual(result.removable, [
    'electron-node-test-2026-12-11T06-00-00.000Z-aaaaaaaa.json',
    'electron-safe-storage-smoke-2026-12-11T06-00-00.000Z-aaaaaaaa.json',
    'executor-process-smoke-2026-12-07T00-00-00.000Z-bbbbbbbb.json',
    'koboldcpp-completion-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json',
    'koboldcpp-local-model-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json',
    'koboldcpp-process-smoke-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.json',
    'node-cli-smoke-2026-12-11T00-00-00.000Z-aaaaaaaa.json',
    'session-execution-lock-2026-12-11T00-00-00.000Z-aaaaaaaa.json',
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
    pathApi: posixPathApi,
    referencedNames: new Set(),
  });
  assert.deepEqual(result.removable, []);
  assert.deepEqual(result.retainedUnclassified, ['custom-test-output.json']);
});

test('supports explicitly retained acceptance evidence independently of text references', () => {
  const result = planEvidenceRetention({
    files: [{ name: 'node-test-2026-12-07-baseline.txt', isFile: true, isSymbolicLink: false }],
    pathApi: posixPathApi,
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
    pathApi: posixPathApi,
    referencedNames: new Set(),
  });
  assert.deepEqual(result.removable, [image, marker]);
  assert.equal(isOwnedLayoutEvidencePair(image, marker, owner), true);
  assert.equal(isOwnedLayoutEvidencePair(image, marker, `${owner}x`), false);
  assert.equal(isOwnedLayoutEvidencePair(image, `${image}.other`, owner), false);
  assert.equal(isOwnedLayoutEvidencePair(`${image}.owner`, marker, owner), false);
});

test('uses the injected Node path API to reject a non-basename evidence entry', () => {
  const checked = [];
  const pathApi = { basename(value) { checked.push(value); return 'different-name.txt'; } };
  const result = planEvidenceRetention({
    files: [{ name: 'electron-gui-smoke-old.json', isFile: true, isSymbolicLink: false }],
    pathApi,
    referencedNames: new Set(),
  });
  assert.deepEqual(checked, ['electron-gui-smoke-old.json']);
  assert.deepEqual(result.removable, []);
  assert.deepEqual(result.retainedUnclassified, []);
});
