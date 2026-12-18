import test from 'node:test';
import assert from 'node:assert/strict';
import { assessDialogTextSamples, assessDialogScrollTextSamples } from '../../src/electron/gui-smoke-dialog-text-layout.js';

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
