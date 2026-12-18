import test from 'node:test';
import assert from 'node:assert/strict';
import { assessSettingsInteractionEvidence } from '../../scripts/settings-interaction-evidence.js';

test('設定操作証拠は両言語の取消・失敗・保存・再表示を要求する', () => {
  const record = { locale: 'ja', cancelled: true, failureVerified: true, settingsSaveFailureVerified: true,
    defaultsPersisted: true, defaultsDisplayed: true, coreRestored: true, localizedVerified: true };
  const records = [record, { ...record, locale: 'en' }];
  assert.equal(assessSettingsInteractionEvidence(records).valid, true);
  for (const invalid of [records.slice(0, 1), [record, record], [record, { ...records[1], settingsSaveFailureVerified: false }]]) {
    assert.equal(assessSettingsInteractionEvidence(invalid).valid, false);
  }
});
