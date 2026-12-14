import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSnapshotCapacityFailure, formatSnapshotManagementFailure } from '../../src/presentation/snapshot-capacity-status.js';

test('formats insufficient-space failures with the diagnostic path and log-write outcome', () => {
  assert.equal(formatSnapshotCapacityFailure({
    message: 'SNAPSHOT_DISK_SPACE_INSUFFICIENT\nC:\\Users\\user\\AppData\\Local\\Ataraxia\\logs\\ataraxia-startup.jsonl',
  }), '保存先の空き容量が不足しているため、Workflowを開始できませんでした。診断ログ: C:\\Users\\user\\AppData\\Local\\Ataraxia\\logs\\ataraxia-startup.jsonl');
  assert.match(formatSnapshotCapacityFailure({
    message: 'SNAPSHOT_DISK_SPACE_INSUFFICIENT\nC:\\logs\\ataraxia-startup.jsonl\nDIAGNOSTIC_LOG_WRITE_FAILED',
  }), /診断ログの書き込みにも失敗/u);
});

test('formats capacity-check failures and supplies a stable log location fallback', () => {
  assert.equal(formatSnapshotCapacityFailure({ message: 'SNAPSHOT_CAPACITY_CHECK_FAILED' }),
    '保存先の空き容量を確認できず、Workflowを開始できませんでした。診断ログ: logs/ataraxia-startup.jsonl');
});

test('leaves unrelated failures to the general workflow error presentation', () => {
  assert.equal(formatSnapshotCapacityFailure({ message: 'MODEL_CONNECTION_FAILED' }), null);
  assert.equal(formatSnapshotCapacityFailure(null), null);
});

test('shows a safe fixed diagnostic code for snapshot UI failures without exposing exception text', () => {
  const translate = (value) => `translated:${value}`;
  assert.equal(formatSnapshotManagementFailure(Object.assign(new Error('C:/private/project/session.json'), { code: 'EPERM' }), translate),
    'translated:復帰点または保存容量を読み込めませんでした。セッションのsnapshotデータを確認してください。 [EPERM]');
  assert.equal(formatSnapshotManagementFailure(Object.assign(new Error('private path'), { code: 'SESSION_BUSY' }), translate),
    'translated:セッション実行中は復帰点を管理できません。');
  assert.equal(formatSnapshotManagementFailure(Object.assign(new Error('private path'), { code: 'unsafe path\nsecret' }), translate),
    'translated:復帰点または保存容量を読み込めませんでした。セッションのsnapshotデータを確認してください。');
});
