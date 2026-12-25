import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rewriteRelativeModuleReferences } from '../../scripts/test-module-reference-rewrite.js';

test('変異評価の静的参照とリテラル動的参照を元の場所から解決する', () => {
  const source = "import { x } from './target.js'; const y = import('../other.js'); const z = import(name);";
  const rewritten = rewriteRelativeModuleReferences(source, 'file:///repo/tests/example.js',
    'file:///repo/tests/target.js', 'data:text/javascript,export%20const%20x%3D1');
  assert.equal(rewritten, 'import { x } from "data:text/javascript,export%20const%20x%3D1"; '
    + 'const y = import("file:///repo/other.js"); const z = import(name);');
});

test('変異一覧は通常検証に含めない高コスト評価も実行せず列挙する', () => {
  const script = fileURLToPath(new URL('../../scripts/evaluate-test-detection.js', import.meta.url));
  const list = JSON.parse(execFileSync(process.execPath, [script, '--list-mutations'], { encoding: 'utf8', timeout: 5000 }));
  assert.ok(list.some((entry) => entry.id === 'search-unread' && entry.opt_in === true));
  assert.ok(list.some((entry) => entry.id === 'retry-cancel' && entry.opt_in === true));
  assert.ok(list.some((entry) => entry.id === 'late-workflow-result' && entry.opt_in === true));
  for (const id of ['snapshot-before-cancel', 'snapshot-after-cancel']) {
    assert.ok(list.some((entry) => entry.id === id && entry.opt_in === true));
  }
  assert.ok(list.some((entry) => entry.id === 'conversation-read-route' && entry.opt_in === true));
  assert.ok(list.some((entry) => entry.id === 'conversation-write-route' && entry.opt_in === true));
  assert.ok(list.some((entry) => entry.id === 'index-write-cancel' && entry.opt_in === true));
  for (const id of ['thumbnail-stale-cache', 'thumbnail-serial', 'thumbnail-observer']) {
    assert.ok(list.some((entry) => entry.id === id && entry.opt_in === true
      && entry.module === 'src/electron/gui-background-ui.js' && entry.expect_full_fallback === false));
  }
  for (const id of ['session-stale-render', 'session-cancel-revision']) {
    assert.ok(list.some((entry) => entry.id === id && entry.opt_in === true
      && entry.module === 'src/electron/session-history-loader.js'));
  }
  for (const id of ['clarification-required', 'clarification-layer']) {
    assert.ok(list.some((entry) => entry.id === id && entry.opt_in === true
      && entry.module === 'src/electron/workflow-clarification-dialog.js'));
  }
  for (const id of ['ui-contract-duplicate', 'ui-contract-missing-gate']) {
    assert.ok(list.some((entry) => entry.id === id && entry.opt_in === true
      && entry.module === 'scripts/ui-operation-contracts.js' && entry.expect_full_fallback === false));
  }
  assert.ok(list.some((entry) => entry.id === 'ownership' && entry.opt_in === false));
});

test('変異比較の不正指定は全件実行に広げず拒否する', () => {
  const script = fileURLToPath(new URL('../../scripts/evaluate-test-detection.js', import.meta.url));
  assert.throws(() => execFileSync(process.execPath, [script, '--compare-stages', '--mutation', 'unknown'],
    { stdio: 'pipe', timeout: 5000 }));
});

test('選択した実テストは正常実装を受け入れ所有確認の変異を検出する', () => {
  const script = fileURLToPath(new URL('../../scripts/evaluate-test-detection.js', import.meta.url));
  const result = JSON.parse(execFileSync(process.execPath, [script], { encoding: 'utf8', timeout: 35000 }));
  assert.equal(result.passed, true);
  assert.deepEqual(result.results.map(({ required }) => required), [
    'domain/evidence-retention.test.js', 'domain/core-measurement-aggregation.test.js', 'domain/command-policy.test.js',
  ]);
  assert.ok(result.results.every(({ selected_count }) => selected_count > 0));
  assert.deepEqual(result.results.flatMap(({ mutants }) => mutants.map(({ id }) => id)),
    ['ownership', 'referenced', 'symlink', 'success-evidence', 'stale-approval', 'task-approval', 'argument-allowlist']);
  assert.ok(result.results.every(({ baseline, mutants }) => baseline.exit === 0
    && mutants.every(({ detected, complete, exit }) => detected && complete && exit !== 0)));
});
