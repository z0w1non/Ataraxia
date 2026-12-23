import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacySessionViewSource, assessReactMigration } from './react-migration-comparison.js';

test('比較用旧描画は想定した全更新箇所だけを置き換える', () => {
  const source = [
    "import { createReactTextRenderer } from './react-text-renderer.js';",
    "import { loadReactRuntime } from './react-runtime-loader.js';",
    'const reactRuntime = await loadReactRuntime();',
    'reactRuntime.PendingWorkflowFields;',
    'const disposeReactControls = reactRuntime.mountInitialControls(document);',
    "window.addEventListener('pagehide', disposeReactControls, { once: true });",
    'const selectedSessionView = createReactTextRenderer(selectedSessionStatus, reactRuntime);',
    'selectedSessionView.update(selectedSessionStatus.textContent);',
    "window.addEventListener('pagehide', () => selectedSessionView.dispose(), { once: true });",
    'selectedSessionView.update(formatUi`名前`);',
  ].join('\n');
  const legacy = createLegacySessionViewSource(source);
  assert.match(legacy, /selectedSessionStatus\.textContent = formatUi`名前`/u);
  assert.doesNotMatch(legacy, /selectedSessionView/u);
  assert.match(legacy, /const reactRuntime = await loadReactRuntime\(\)/u);
  assert.match(legacy, /reactRuntime\.PendingWorkflowFields/u);
  assert.throws(() => createLegacySessionViewSource(source + '\nselectedSessionView.update(other);'));
});

test('React比較は欠測・負荷・劣化を成功にしない', () => {
  const sample = (mode, round) => ({ mode, round, startup_ms: 100, switch_ms: 30, render_ms: 40,
    memory_kb: 100000, busy: 0.2, passed: true, measurement_kind: 'style-layout',
    conditions: { width: 1200, height: 800, language: 'ja', theme: 'light', history: 30 } });
  const samples = [1, 2, 3].flatMap((round) => (round % 2 ? ['legacy', 'react'] : ['react', 'legacy'])
    .map((mode) => sample(mode, round)));
  assert.equal(assessReactMigration(samples).status, 'pass');
  assert.equal(assessReactMigration(samples.slice(0, 4)).status, 'hold');
  assert.equal(assessReactMigration(samples.map((x) => x.mode === 'react' ? { ...x, busy: 0.95 } : x)).status, 'hold');
  assert.equal(assessReactMigration(samples.map((x) => ({ ...x, measurement_kind: 'hidden-frame' }))).status, 'hold');
  assert.equal(assessReactMigration(samples.map((x) => x.mode === 'react' ? { ...x, conditions: { ...x.conditions, width: 800 } } : x)).status, 'hold');
  assert.equal(assessReactMigration(samples.map((x) => x.mode === 'react' ? { ...x, render_ms: 100 } : x)).status, 'retain');
});
