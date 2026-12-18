import test from 'node:test';
import assert from 'node:assert/strict';
import { assessContextMenuLayout } from '../../src/electron/gui-smoke-context-menu-layout.js';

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
