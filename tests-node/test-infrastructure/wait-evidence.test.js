import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWaitTraceReports, summarizeReviewedWaitTrace } from '../../scripts/test-wait-trace-core.js';
import { describeDirectWaitContexts, describeEmbeddedDirectWaitContexts, describeEmbeddedGuiWaitCallContexts, describeGuiWaitCallContexts } from '../../scripts/test-wait-contexts.js';
import { reviewDirectWaitContracts, reviewGuiDelegatedWaitContracts, reviewGuiWaitContracts, reviewProcessWaitContracts, summarizeWaitReviews } from '../../scripts/audit-test-waits.js';

const population = [{ file: 'tests-node/a.test.js', line: 3 }, { file: 'tests-node/b.test.js', line: 5 }];

test('DOM委譲の判定は呼出し元と待機実装の変更で失効する', () => {
  const file = 'src/electron/gui-smoke-example.js', main = 'src/electron/main.js';
  const wait = 'src/electron/gui-smoke-state-wait.js', sha = 'a'.repeat(64);
  const sites = [{ file, line: 3, type: 'indirect', helper: 'waitFor' }];
  const ledger = { dependencies: { [main]: sha, [wait]: sha },
    files: { [file]: { sha256: sha, entries: [[3, '表示確認', 'dialog.open', '5秒期限', 'DOM通知へ委譲']] } } };
  const hashes = { [file]: sha, [main]: sha, [wait]: sha };
  assert.equal(reviewGuiDelegatedWaitContracts(sites, ledger, hashes).reviewed, 1);
  const stale = reviewGuiDelegatedWaitContracts(sites, ledger, { ...hashes, [wait]: 'b'.repeat(64) });
  assert.equal(stale.reviewed, 0);
  assert.deepEqual(stale.stale, [wait]);
  assert.equal(stale.remaining.length, 1);
});

test('直接待機の条件と終了理由を近接するループだけから取得する', () => {
  const source = [
    'async function operation() {',
    '  while (Date.now() < deadline) {',
    '    if (ready) break;',
    '    if (failed) throw error;',
    '    await new Promise(resolve => setTimeout(resolve, 20));',
    '  }',
    '  await new Promise(resolve => setTimeout(resolve, 50));',
    '}',
  ].join('\n');
  const [conditional, standalone] = describeDirectWaitContexts('example.js', source, [{ line: 5 }, { line: 7 }]);
  assert.equal(conditional.functionName, 'operation');
  assert.equal(conditional.loop.condition, 'Date.now() < deadline');
  assert.deepEqual(conditional.loop.exits.map(({ conditions, exit }) => [conditions, exit]), [
    [['ready'], 'BreakStatement'], [['failed'], 'ThrowStatement'],
  ]);
  assert.equal(standalone.loop, null);
  assert.match(standalone.expression, /50/u);
});

test('実行用テンプレートの補間を評価せず待機位置と条件を取得する', () => {
  const source = [
    'async function run() {',
    '  await window.executeJavaScript(`(async () => {',
    '    const expected = ${dangerousOperation("😀")};',
    '    while (Date.now() < deadline) {',
    '      if (ready === expected) break;',
    '      await new Promise(resolve => setTimeout(resolve, 20));',
    '    }',
    '  })()`, true);',
    '}',
  ].join('\n');
  const result = describeEmbeddedDirectWaitContexts('main.js', source, [{ line: 6 }]);
  assert.deepEqual(result.failures, []);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].line, 6);
  assert.equal(result.entries[0].loop.line, 4);
  assert.equal(result.entries[0].loop.exits[0].line, 5);
  assert.deepEqual(result.entries[0].loop.exits[0].conditions, ['ready === expected']);
});

test('GUI実行用テンプレート内の待機述語と局所束縛を取得する', () => {
  const source = [
    'await window.executeJavaScript(`(async () => {',
    '  const waitFor = predicate => waitForState(predicate, ${timeout()});',
    '  await waitFor(() => dialog.open);',
    '})()`, true);',
  ].join('\n');
  const result = describeEmbeddedGuiWaitCallContexts('example.js', source, [{ line: 3, helper: 'waitFor' }]);
  assert.deepEqual(result.failures, []);
  assert.equal(result.entries[0].line, 3);
  assert.deepEqual(result.entries[0].arguments, ['() => dialog.open']);
  assert.equal(result.entries[0].binding.kind, 'local');
});

test('待機の観測と静的判定を別々に集計する', () => {
  const summary = { locations: 2, unobservedLocations: 1, observedKeys: ['tests-node/a.test.js:3'] };
  const reviews = [{ entries: [{ file: 'tests-node/b.test.js', line: 5 }] }];
  const result = summarizeReviewedWaitTrace(summary, reviews, { staticallyReviewed: 1, stale: [] });
  assert.equal(result.reviewedAndObserved, 0);
  assert.equal(result.dynamicEvidenceMissing, 1);
  assert.equal(result.reviewRequired, true);
  reviews[0].entries.push({ file: 'tests-node/a.test.js', line: 3 });
  assert.equal(summarizeReviewedWaitTrace(summary, reviews, { staticallyReviewed: 2, stale: [] }).reviewedAndObserved, 1);
});

test('直接と間接の判定を区別し観測位置を重複計上しない', () => {
  const file = 'tests-node/example.js';
  const sites = [{ file, line: 3, type: 'direct' }, { file, line: 3, type: 'indirect' }];
  const sha256 = 'a'.repeat(64);
  const ledger = { files: { [file]: { sha256, entries: [[3, '終了確認', 'PID終了', '40ms', '通知へ移行可能']] } } };
  const direct = reviewDirectWaitContracts(sites, ledger, { [file]: sha256 });
  const indirect = { entries: [{ file, line: 3 }], stale: [] };
  assert.equal(direct.entries[0].type, 'direct');
  assert.deepEqual(summarizeWaitReviews(sites, [direct, indirect]).remaining, { direct: 0, indirect: 0 });
  assert.equal(summarizeReviewedWaitTrace({ observedKeys: [file + ':3'], locations: 1, unobservedLocations: 0 },
    [direct, indirect], { staticallyReviewed: 2, stale: [] }).reviewedAndObserved, 1);
  assert.deepEqual(reviewDirectWaitContracts(sites, ledger, {}).stale, [file]);
});
const sample = (file) => ({ file, populationSha256: 'fixed', stable: true, exitCode: 0, timedOut: false,
  dropped: 0, processes: 1, contexts: 1, unobservedLocations: 1,
  observed: [{ key: 'tests-node/a.test.js:3', fired: 1, cancelled: 0, pending: 0, totalDelayMs: 4, maxDelayMs: 4 }] });

test('待機記録は複数実行で同じ位置を重複計上しない', () => {
  const result = summarizeWaitTraceReports(population, 'fixed', [sample('tests-node/a.test.js'), sample('tests-node/b.test.js')]);
  assert.equal(result.observedLocations, 1);
  assert.equal(result.unobservedLocations, 1);
  assert.equal(result.reports, 2);
});

test('待機式への到達はタイマー生成と区別し候補外や重複を拒否する', () => {
  const sites = [...population, { file: 'tests-node/c.js', line: 7, type: 'indirect' }];
  const key = 'tests-node/c.js:7';
  const report = { ...sample('tests-node/a.test.js'), entered: [key], unobservedLocations: 2 };
  const result = summarizeWaitTraceReports(sites, 'fixed', report);
  assert.equal(result.observedLocations, 2);
  assert.deepEqual(result.timerObservedKeys, ['tests-node/a.test.js:3']);
  assert.deepEqual(result.enteredKeys, [key]);
  for (const entered of [[key, key], ['tests-node/missing.js:1']]) {
    assert.throws(() => summarizeWaitTraceReports(sites, 'fixed', { ...report, entered }), TypeError);
  }
});

test('古い記録、失敗、重複、欠測を含む記録を拒否する', () => {
  const valid = sample('tests-node/a.test.js');
  for (const patch of [{ populationSha256: 'old' }, { exitCode: 1 }, { timedOut: true }, { dropped: 1 },
    { stable: false }, { processes: 0 }, { contexts: 0 }, { unobservedLocations: 0 },
    { observed: [...valid.observed, ...valid.observed] }, { observed: [{ ...valid.observed[0], key: 'outside:1' }] },
    { observed: [{ ...valid.observed[0], fired: -1 }] }, { observed: [{ ...valid.observed[0], totalDelayMs: NaN }] }]) {
    assert.throws(() => summarizeWaitTraceReports(population, 'fixed', { ...valid, ...patch }));
  }
  assert.throws(() => summarizeWaitTraceReports(population, 'fixed', [valid, valid]));
});

test('GUI待機の判定は候補の追加とファイル変更を未判定へ戻す', () => {
  const file = 'src/electron/gui-smoke-example.js';
  const sites = [{ file, line: 1, helper: 'waitForState' }, { file, line: 2, helper: 'waitForState' }];
  const sha256 = 'a'.repeat(64);
  const group = { sha256, entries: [[1, '操作', '条件', '期限', '保持']] };
  const result = reviewGuiWaitContracts(sites, { files: { [file]: group } }, { [file]: sha256 });
  assert.deepEqual(result.remaining, [file + ':2']);
  assert.deepEqual(reviewGuiWaitContracts(sites, { files: { [file]: group } }, {}).stale, [file]);
  assert.throws(() => reviewGuiWaitContracts(sites, { files: { [file]: { ...group,
    entries: [...group.entries, ...group.entries] } } }, { [file]: sha256 }));
});

test('プロセス準備APIと終了待機を別名の補助関数から区別する', () => {
  const file = 'tests-node/example.test.js';
  const sites = [{ file, line: 1, helper: 'port.waitUntilReady' },
    { file, line: 2, helper: 'waitUntilDead' }, { file, line: 3, helper: 'waitFor' }];
  const sha256 = 'b'.repeat(64);
  const group = { sha256, entries: [[1, '準備', '応答', '期限', '保持']] };
  const result = reviewProcessWaitContracts(sites, { files: { [file]: group } }, { [file]: sha256 });
  assert.equal(result.candidates, 2);
  assert.deepEqual(result.remaining, [file + ':2']);
});

test('静的判定は動的証拠を代替せず同一行の曖昧な候補を拒否する', () => {
  const file = 'tests-node/example.test.js';
  const sites = [{ file, line: 1, type: 'indirect' }, { file, line: 1, type: 'direct' },
    { file, line: 2, type: 'indirect' }];
  const review = { entries: [{ file, line: 1 }], stale: [] };
  const result = summarizeWaitReviews(sites, [review]);
  assert.equal(result.staticallyReviewed, 1);
  assert.deepEqual(result.remaining, { direct: 1, indirect: 1 });
  assert.equal(result.dynamicEvidenceMissing, 3);
  assert.throws(() => summarizeWaitReviews([...sites, sites[0]], [review]));
  assert.throws(() => summarizeWaitReviews(sites, [review, review]));
});

test('待機呼出しは引数と局所束縛を区別し文字列を除外する', () => {
  const program = [
    'const waitFor = outer;',
    'function operation(waitFor) {',
    '  waitFor(',
    '    ready, { timeout: 20 });',
    '  const label = "waitFor(ignored)";',
    '  { const waitFor = inner; waitFor(done); }',
    '}',
    'waitFor(final);',
  ].join('\n');
  const candidates = [3, 5, 6, 8].map((line) => ({ line, helper: 'waitFor' }));
  const result = describeGuiWaitCallContexts('example.js', program, candidates);
  assert.deepEqual(result.map(({ line, purpose, binding }) => [line, purpose, binding.kind, binding.value]), [
    [3, 'operation', 'parameter', 'waitFor'], [6, 'operation', 'local', 'inner'], [8, null, 'local', 'outer'],
  ]);
  assert.deepEqual(result[0].arguments, ['ready', '{ timeout: 20 }']);
  assert.throws(() => describeGuiWaitCallContexts('example.js', 'function {', candidates));
});
