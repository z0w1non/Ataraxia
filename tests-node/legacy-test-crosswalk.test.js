import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('PowerShell legacy cases are all recorded once with explicit audit state', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const source = await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8');
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const cases = readLegacyCases(source);
  assert.equal(cases.length, 392);
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, crosswalk, root), {
    total: 392, unreviewed: 0, partial: 141, covered: 236, retired: 15,
  });
});

test('PowerShell/WPF専用のテスト起動・表示機構は移行理由を付けて個別に廃止記録する', async () => {
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const byId = new Map(crosswalk.cases.map((entry) => [entry.id, entry]));
  assert.equal(byId.get('LTC-0262').audit_state, 'retired');
  assert.match(byId.get('LTC-0262').gap, /PowerShell旧版は使用しない/u);
  for (const id of ['LTC-0264', 'LTC-0265', 'LTC-0266', 'LTC-0267']) {
    assert.equal(byId.get(id).audit_state, 'retired', `${id}のWPF専用経路を復活させない`);
    assert.match(byId.get(id).gap, /Electron/u, `${id}の移行後の扱いを記録してください`);
  }
  assert.equal(byId.get('LTC-0263').audit_state, 'covered');
  assert.equal(byId.get('LTC-0263').test_refs.length, 2);
});

test('legacy case source changes cannot silently drift the crosswalk', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = readLegacyCases(await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8'));
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  crosswalk.cases[0].source_line += 1;
  await assert.rejects(validateLegacyTestCrosswalk(cases, crosswalk, root), /stale/u);
});

test('partial and retired legacy cases require explicit reasons', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = readLegacyCases(await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8'));
  const baseline = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const partial = structuredClone(baseline);
  partial.cases[1].audit_state = 'partial';
  partial.cases[1].gap = 'one explicit missing behavior';
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, partial, root), {
    total: 392, unreviewed: 0, partial: 142, covered: 235, retired: 15,
  });
  delete partial.cases[1].gap;
  await assert.rejects(validateLegacyTestCrosswalk(cases, partial, root), /gap or retirement reason/u);

  const retired = structuredClone(baseline);
  retired.cases[1].audit_state = 'retired';
  retired.cases[1].gap = 'user-facing behavior was intentionally removed';
  delete retired.cases[1].test_refs;
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, retired, root), {
    total: 392, unreviewed: 0, partial: 141, covered: 235, retired: 16,
  });
});

test('covered GUI cases require an existing explicit integration smoke gate', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = readLegacyCases(await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8'));
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const entry = crosswalk.cases[8];
  entry.audit_state = 'covered';
  entry.test_refs = [{
    path: 'tests-node/electron/media-prompt-language-gui-smoke-contract.test.js',
    title: 'メディア補助入力は実GUIからcaption・transcription adapterまで届く',
  }];
  entry.smoke_refs = [{
    command: 'npm run smoke:electron', path: 'src/electron/main.js',
    gate: 'workspaceAudioTranscriptShownAndExplicitlyInserted',
  }];
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, crosswalk, root), {
    total: 392, unreviewed: 0, partial: 141, covered: 236, retired: 15,
  });
  entry.smoke_refs[0].gate = 'missing-gui-smoke-gate';
  await assert.rejects(validateLegacyTestCrosswalk(cases, crosswalk, root), /smoke.*gate/u);
});
