import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCommonProfileCorpus, selectCommonProfileCorpus, validateCommonProfileCorpus,
  verifyCommonProfileCorpus } from './common-profile-corpus.js';

const bytes = (entries) => new Map(Object.entries(entries).map(([name, value]) => [name, Buffer.from(value)]));
const deps = (name) => name.endsWith('.test.js') ? ['tests-node/helper.js', 'src/product.js'] : [];
const original = { 'tests-node/a.test.js': 'test a', 'tests-node/b.test.js': 'test b',
  'tests-node/helper.js': 'helper', 'src/product.js': 'old', 'tests/data/input.json': '{}' };

test('追加テストと製品変更を除外し同一のテスト定義と補助を固定する', () => {
  const left = bytes(original), right = bytes({ ...original, 'src/product.js': 'new', 'tests-node/new.test.js': 'new' });
  const manifest = selectCommonProfileCorpus(left, right, deps, new Set(), ['tests/data/input.json']);
  assert.deepEqual(manifest.tests, ['a.test.js', 'b.test.js']);
  assert.equal(manifest.baseline_test_count, 2);
  assert.equal(manifest.current_test_count, 3);
  assert.equal(validateCommonProfileCorpus(manifest), true);
  assert.equal(validateCommonProfileCorpus({ ...manifest, tests: ['../outside.test.js'] }), false);
});

test('補助の差、動的ローダー、fixtureの差は比較に混ぜない', () => {
  const left = bytes(original), right = bytes({ ...original, 'tests-node/helper.js': 'changed' });
  assert.throws(() => selectCommonProfileCorpus(left, right, deps), /同一の通常テスト/);
  assert.throws(() => selectCommonProfileCorpus(left, left, deps, new Set(['tests-node/helper.js'])), /同一の通常テスト/);
  assert.throws(() => selectCommonProfileCorpus(left, bytes({ ...original, 'tests/data/input.json': '[]' }),
    deps, new Set(), ['tests/data/input.json']), /共有テスト入力/);
});

test('改行変換のみを許容し両側の実バイト指紋を保持する', () => {
  const a = bytes({ ...original, 'tests-node/a.test.js': 'a\r\nb' });
  const b = bytes({ ...original, 'tests-node/a.test.js': 'a\nb' });
  const manifest = selectCommonProfileCorpus(a, b, deps);
  const [, baseline, current] = manifest.inputs.find(([name]) => name === 'tests-node/a.test.js');
  assert.notEqual(baseline, current);
});

test('実ファイルから固定コーパスを作り変更を拒否する', async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'ataraxia-common-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const roots = ['baseline', 'current'].map((name) => path.join(temp, name));
  for (const root of roots) {
    for (const dir of ['src', 'scripts', 'tests-node', 'tests/data']) await mkdir(path.join(root, dir), { recursive: true });
    const files = { 'package.json': '{}', 'package-lock.json': '{}', 'tests-node/test-suites.json': '{}',
      'tests/data/input.json': '{}', 'src/product.js': root === roots[0] ? 'export const x = 1;' : 'export const x = 2;',
      'tests-node/helper.js': 'export const helper = 1;',
      'tests-node/a.test.js': "import './helper.js'; import '../src/product.js';" };
    for (const [name, contents] of Object.entries(files)) await writeFile(path.join(root, name), contents);
  }
  const manifest = await createCommonProfileCorpus(...roots);
  assert.deepEqual(manifest.tests, ['a.test.js']);
  await verifyCommonProfileCorpus(roots[0], manifest, 'baseline');
  await writeFile(path.join(roots[1], 'tests-node/helper.js'), 'changed');
  await assert.rejects(verifyCommonProfileCorpus(roots[1], manifest, 'current'), /共通テスト入力が変化/);
});


test('共通実行器は指紋付きコーパスの指定を要求する', () => {
  const runner = fileURLToPath(new URL('../../scripts/profile-common-test-runner.js', import.meta.url));
  const env = { ...process.env };
  delete env.ATARAXIA_PROFILE_CORPUS_FILE;
  delete env.ATARAXIA_PROFILE_CORPUS_SHA256;
  const result = spawnSync(process.execPath, [runner], { env, encoding: 'utf8', timeout: 5000 });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /共通コーパスの指定がありません/u);
});
