import test from 'node:test';
import assert from 'node:assert/strict';
import { assessContextMenuLayout, assessContextMenuLayoutSamples } from '../../src/electron/gui-smoke-context-menu-layout.js';

test('メニュー配置は両端と全サブメニューの表示を要求する', () => {
  const textLayout = { textCount: 1, overlaps: [], controlOverlaps: [] };
  const sample = () => ({ restored: true, cases: ['project-start', 'project-end', 'session-start', 'session-end']
    .map((id) => ({ id, contained: true, opened: true, textLayout })), submenus: ['export', 'agent-profile', 'model-parameter-preset']
    .map((id) => ({ id, contained: true, opened: true, anchored: true, textLayout })) });
  assert.equal(assessContextMenuLayout(sample()), true);
  const missing = sample(); missing.submenus.pop(); assert.equal(assessContextMenuLayout(missing), false);
  const outside = sample(); outside.cases[1].contained = false; assert.equal(assessContextMenuLayout(outside), false);
  const detached = sample(); detached.submenus[0].anchored = false; assert.equal(assessContextMenuLayout(detached), false);
  const overlap = sample(); overlap.submenus[0].textLayout = { ...textLayout, overlaps: [['a', 'b']] };
  assert.equal(assessContextMenuLayout(overlap), false);
  assert.equal(assessContextMenuLayout({ ...sample(), restored: false }), false);
});

test('メニュー配置は通常と拡大の両方を一度ずつ検証する', () => {
  const layout = { restored: true, cases: ['project-start', 'project-end', 'session-start', 'session-end']
    .map((id) => ({ id, opened: true, contained: true, textLayout: { textCount: 1, overlaps: [], controlOverlaps: [] } })),
  submenus: ['export', 'agent-profile', 'model-parameter-preset'].map((id) => ({ id, opened: true, contained: true,
    anchored: true, textLayout: { textCount: 1, overlaps: [], controlOverlaps: [] } })) };
  const samples = [1, 2].map((zoom) => ({ ...layout, zoom }));
  assert.equal(assessContextMenuLayoutSamples(samples), true);
  assert.equal(assessContextMenuLayoutSamples(samples.slice(0, 1)), false);
  assert.equal(assessContextMenuLayoutSamples([samples[0], samples[0]]), false);
  assert.equal(assessContextMenuLayoutSamples([samples[0], { ...samples[1], restored: false }]), false);
});
