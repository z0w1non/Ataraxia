import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyNativeConfirmationEvidence, verifyNativePickerEvidence } from '../native-picker-evidence.js';

test('ネイティブ選択は合成本文と取消結果の両方が一致した場合だけ成功する', () => {
  const events = [{ event: 'selected', format: 'json', content: '{"synthetic":true}' }, { event: 'canceled', value: null },
    { event: 'directory-selected', files: [{ relative_path: 'sample/system.md', content: 'Synthetic prompt' }] },
    { event: 'directory-canceled', value: null },
    { event: 'background-file-selected', names: ['synthetic.png'] }, { event: 'background-file-canceled', value: [] },
    { event: 'background-directory-selected', name: 'library' }, { event: 'background-directory-canceled', value: '' }];
  assert.equal(verifyNativePickerEvidence(events, '{"synthetic":true}'), true);
  assert.equal(verifyNativePickerEvidence(events.slice(0, 1), '{"synthetic":true}'), false);
  assert.equal(verifyNativePickerEvidence(events.slice(0, 4), '{"synthetic":true}'), false);
  assert.equal(verifyNativePickerEvidence([...events.slice(0, 7), { event: 'background-directory-canceled', value: 'library' }], '{"synthetic":true}'), false);
  assert.equal(verifyNativePickerEvidence([...events].reverse(), '{"synthetic":true}'), false);
  assert.equal(verifyNativePickerEvidence(events, 'different'), false);
  assert.equal(verifyNativePickerEvidence([...events, events[1]], '{"synthetic":true}'), false);
  assert.equal(verifyNativePickerEvidence([...events.slice(0, 2), { event: 'directory-selected', files: [] }, events[3]],
    '{"synthetic":true}'), false);
});

test('ネイティブ破棄確認は両言語の取消と確定を区別する', () => {
  const events = [
    { event: 'confirmation', locale: 'ja', action: 'cancel', discarded: false },
    { event: 'confirmation', locale: 'ja', action: 'close', discarded: false },
    { event: 'confirmation', locale: 'ja', action: 'escape', discarded: false },
    { event: 'confirmation', locale: 'ja', action: 'default', discarded: false },
    { event: 'confirmation', locale: 'ja', action: 'discard', discarded: true },
    { event: 'confirmation', locale: 'en', action: 'cancel', discarded: false },
    { event: 'confirmation', locale: 'en', action: 'close', discarded: false },
    { event: 'confirmation', locale: 'en', action: 'escape', discarded: false },
    { event: 'confirmation', locale: 'en', action: 'default', discarded: false },
    { event: 'confirmation', locale: 'en', action: 'discard', discarded: true },
  ];
  assert.equal(verifyNativeConfirmationEvidence(events), true);
  assert.equal(verifyNativeConfirmationEvidence(events.slice(0, 9)), false);
  assert.equal(verifyNativeConfirmationEvidence(events.map((event) => ({ ...event, discarded: false }))), false);
  assert.equal(verifyNativeConfirmationEvidence([...events].reverse()), false);
});
