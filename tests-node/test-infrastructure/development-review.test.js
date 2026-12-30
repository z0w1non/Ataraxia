import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReviewOptions, reviewDevelopment } from '../../scripts/development-review.js';
import { formatDevelopmentReport } from '../../scripts/format-development-report.js';

test('監査は明示指定し、未知の引数を拒否する', () => {
  assert.throws(() => parseReviewOptions([]));
  assert.throws(() => parseReviewOptions(['--checkpoint', '../secret']));
  assert.throws(() => parseReviewOptions(['--ui', '--ui']));
  assert.equal(parseReviewOptions(['--documents', '--ui']).documents, true);
});

test('未確認と失敗を成功にせず、診断本文を転記しない', async () => {
  const result = await reviewDevelopment(parseReviewOptions(['--documents', '--ui', '--workflow']), async script => {
    if (script.includes('inventory')) return { code: 0, stdout: '{"documents":2,"unclassified":[],"uninspected":[]}' };
    if (script.includes('ui-design')) return { code: 2, stdout: '{"complete":false,"stale":true,"pending":[]}' };
    return { code: 0, stdout: '{"event_count":3,"failure":{"secret":"private"}}' };
  });
  assert.equal(result.status, 'review');
  assert.deepEqual(result.results.map(item => item.status), ['passed', 'review', 'review']);
  assert.doesNotMatch(JSON.stringify(result), /private/u);
  assert.match(formatDevelopmentReport(result), /資料棚卸し 成功\nUI監査 要確認/u);
  assert.throws(() => formatDevelopmentReport({ status: 'passed', results: [] }));
});
