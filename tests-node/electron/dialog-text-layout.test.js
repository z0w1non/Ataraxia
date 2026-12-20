import test from 'node:test';
import assert from 'node:assert/strict';
import { assessDialogTextSamples, assessDialogScrollTextSamples, inspectDialogTextLayout } from '../../src/electron/gui-smoke-dialog-text-layout.js';

test('固定ヘッダーの背後にスクロールした本文は表示中の文字と重ならない', () => {
  const saved = Object.fromEntries(['document', 'NodeFilter', 'getComputedStyle', 'innerWidth', 'innerHeight']
    .map((key) => [key, globalThis[key]]));
  const header = { getBoundingClientRect: () => ({ left: 0, right: 100, top: 0, bottom: 40 }) };
  const dialog = { querySelector: () => header, querySelectorAll: () => [] };
  const parent = (inHeader) => ({ tagName: inHeader ? 'H3' : 'P', checkVisibility: () => true, closest: (selector) =>
    selector === '.ui-dialog-header' && inHeader ? header : null, parentElement: null,
    getBoundingClientRect: () => ({ left: 0, right: 100, top: 0, bottom: 100 }) });
  const nodes = [{ textContent: '見出し', parentElement: parent(true) }, { textContent: '本文', parentElement: parent(false) }];
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  globalThis.innerWidth = 100; globalThis.innerHeight = 100;
  globalThis.getComputedStyle = () => ({ overflowX: 'visible', overflowY: 'visible', position: 'sticky' });
  globalThis.document = { createTreeWalker: () => { let i = -1; return {
    nextNode() { this.currentNode = nodes[++i]; return Boolean(this.currentNode); },
  }; }, createRange: () => { let node; return { setStart(n) { node = n; }, setEnd() {},
    getClientRects: () => [{ left: 0, right: 80, top: node === nodes[0] ? 0 : 10, bottom: 35 }] }; } };
  try {
    assert.deepEqual(inspectDialogTextLayout(dialog), { textCount: 1, overlaps: [], controlOverlaps: [] });
  } finally { for (const [key, value] of Object.entries(saved)) globalThis[key] = value; }
});

test('独立したツールチップの文字はダイアログ本文の重なりに数えない', () => {
  const previousDocument = globalThis.document;
  const previousFilter = globalThis.NodeFilter;
  let visited = false;
  const parent = { checkVisibility: () => true, closest: (selector) => selector.includes('[role="tooltip"]') };
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  globalThis.document = { createTreeWalker: () => ({
    currentNode: { textContent: '説明', parentElement: parent },
    nextNode: () => { if (visited) return false; visited = true; return true; },
  }), createRange: () => { throw new Error('Tooltip should be excluded.'); } };
  try {
    assert.deepEqual(inspectDialogTextLayout({ querySelectorAll: () => [] }),
      { textCount: 0, overlaps: [], controlOverlaps: [] });
  } finally { globalThis.document = previousDocument; globalThis.NodeFilter = previousFilter; }
});

test('ダイアログの文字配置は全対象の測定と交差なしを要求する', () => {
  const samples = [{ dialogId: 'first', textLayout: { textCount: 2, overlaps: [], controlOverlaps: [] } },
    { dialogId: 'second', textLayout: { textCount: 0, overlaps: [], controlOverlaps: [] } }];
  assert.equal(assessDialogTextSamples(samples, ['first', 'second']), true);
  assert.equal(assessDialogTextSamples(samples, ['first', 'missing']), false);
  assert.equal(assessDialogTextSamples([{ ...samples[0], textLayout: null }], ['first']), false);
  assert.equal(assessDialogTextSamples([{ ...samples[0], textLayout: { textCount: 2, overlaps: [['a', 'b']], controlOverlaps: [] } }], ['first']), false);
  assert.equal(assessDialogTextSamples([{ ...samples[0], textLayout: { textCount: 2, overlaps: [], controlOverlaps: [['a', 'b']] } }], ['first']), false);
  assert.equal(assessDialogTextSamples([], []), false);
});

test('スクロール監査は各領域の先頭から末尾までの測定を要求する', () => {
  const layout = { textCount: 2, overlaps: [], controlOverlaps: [] };
  const sample = { dialogId: 'dialog', containers: [{ clientHeight: 100, scrollHeight: 250,
    positions: [0, 75, 150].map((top) => ({ top, layout })) }] };
  assert.equal(assessDialogScrollTextSamples([sample], ['dialog']), true);
  assert.equal(assessDialogScrollTextSamples([sample], ['missing']), false);
  assert.equal(assessDialogScrollTextSamples([{ ...sample, containers: [{ ...sample.containers[0], positions: [{ top: 0, layout }] }] }], ['dialog']), false);
  const overlap = { ...layout, overlaps: [['a', 'b']] };
  assert.equal(assessDialogScrollTextSamples([{ ...sample, containers: [{ ...sample.containers[0],
    positions: [0, 75, 150].map((top) => ({ top, layout: overlap })) }] }], ['dialog']), false);
  assert.equal(assessDialogScrollTextSamples([{ dialogId: 'dialog', containers: [] }], ['dialog']), true);
});
