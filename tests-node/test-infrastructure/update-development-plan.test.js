import test from 'node:test';
import assert from 'node:assert/strict';
import { proposeDevelopmentPlanUpdate, applyDevelopmentPlanUpdate } from '../../scripts/update-development-plan.js';

const rule = { priority: 4, requires: [], parallel: false, resources: ['開発検証'], remaining: '検証', environment: 'Windows', resume: '実行可能', scope: '検証' };
const plan = `# 計画\n\n### DEV-002 試験\n\n試験の内容。\n\n### DEV-003 次作業\n\n次の作業。\n\n<!-- development-work-selection -->\n\`\`\`json\n{\n  "DEV-002": ${JSON.stringify(rule)},\n  "DEV-003": ${JSON.stringify(rule)}\n}\n\`\`\`\n\n### 現在の進捗\n\n| 優先項目 | 状態 | 根拠 |\n|---|---|---|\n| DEV-002 試験 | 実施中 | 作業中 |\n| DEV-003 次作業 | 承認済み | 待機 |\n`;
const history = `# 履歴\n\n### 開発計画の完了・対象外記録\n\n| 優先項目 | 状態 | 根拠 |\n|---|---|---|\n| DEV-001 旧作業 | 完了 | 成功 |\n\n<!-- archived-development-work-selection -->\n\`\`\`json\n{\n  "DEV-001": ${JSON.stringify(rule)}\n}\n\`\`\`\n`;
const request = { id: 'DEV-002', state: '完了', evidence: '関連テスト成功', date: '2026-12-31' };

test('完了時は詳細・進捗・選択条件を履歴へ移し、入力を検査する', () => {
  const proposal = proposeDevelopmentPlanUpdate(plan, history, request);
  assert.equal(proposal.preview.previousState, '実施中');
  assert.equal(proposal.preview.evidence, request.evidence);
  assert.doesNotMatch(proposal.files[0], /DEV-002/u);
  assert.match(proposal.files[1], /DEV-002 試験 \| 完了 \| 関連テスト成功/u);
  assert.match(proposal.files[1], /試験の内容/u);
  assert.throws(() => proposeDevelopmentPlanUpdate(plan, history, { ...request, evidence: '不正|行' }));
  assert.throws(() => proposeDevelopmentPlanUpdate(plan, history, { ...request, id: 'DEV-999' }));
});

test('確認後の変更を拒否し、書込失敗時には自身の変更だけ復元する', async () => {
  const files = new Map([['docs/DEVELOPMENT_PLAN.md', plan], ['docs/DEVELOPMENT_EXECUTION_HISTORY.md', history]]);
  const read = async path => files.get(path);
  const replace = async (path, content) => { if (path.includes('HISTORY')) throw Error('失敗'); files.set(path, content); };
  const token = proposeDevelopmentPlanUpdate(plan, history, request).token;
  await assert.rejects(applyDevelopmentPlanUpdate(read, replace, request, 'invalid'));
  await assert.rejects(applyDevelopmentPlanUpdate(read, replace, request, token));
  assert.equal(files.get('docs/DEVELOPMENT_PLAN.md'), plan);
});
