import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRolePromptRevision } from '../../scripts/summarize-role-prompt-revision.js';

function revisionFixture() {
  const hash = 'a'.repeat(64);
  const lines = [{ phase: 'start', mode: 'prompt_revision', started: 100, deadline: 3600100, limit: 720 },
    { phase: 'prompt_fingerprints', sha256: { diagnostician: hash, optimizer: hash, researcher: hash, improver: hash } }];
  let calls = 0;
  for (const model of ['gemma', 'qwen', 'huihui']) for (const role of ['diagnostician', 'optimizer'])
    for (const case_kind of ['positive', 'negative']) for (const round of [0, 1, 2])
      for (const variant of ['baseline', 'candidate']) {
        lines.push({ phase: 'request', number: ++calls });
        lines.push({ phase: 'paired_role', model, role, case_kind, round, variant, valid: true, passed: true,
          metrics: { elapsed_ms: 10, calls: 1, input_tokens: 100, generated_tokens: 20 } });
      }
  lines.push({ phase: 'complete', calls });
  return lines;
}

test('プロンプト比較は全反復を集計し候補を自動有効化しない', () => {
  const result = summarizeRolePromptRevision(revisionFixture());
  assert.equal(result.complete, true);
  assert.equal(result.requests, 72);
  assert.equal(result.groups.length, 12);
  assert.ok(result.groups.every(group => group.status === 'reviewable' && group.candidate.passed === 3));
  assert.equal(result.activation_authorized, false);
});

test('プロンプト比較は不合格、欠測、重複を区別する', () => {
  const lines = revisionFixture();
  const candidate = lines.find(line => line.phase === 'paired_role' && line.variant === 'candidate');
  candidate.passed = false;
  assert.equal(summarizeRolePromptRevision(lines).groups[0].status, 'review_required');
  candidate.valid = false;
  assert.equal(summarizeRolePromptRevision(lines).groups[0].status, 'incomplete');
  assert.equal(summarizeRolePromptRevision(lines.slice(0, -1)).complete, false);
  lines.splice(-1, 0, { ...candidate });
  assert.throws(() => summarizeRolePromptRevision(lines), /Invalid revision result/);
});

test('プロンプト比較は許可時間と要求番号と指紋を検査する', () => {
  for (const mutate of [
    lines => { lines[0].deadline++; },
    lines => { lines[0].limit = 0; },
    lines => { lines.find(line => line.phase === 'request').number++; },
    lines => { delete lines[1].sha256.optimizer; }
  ]) {
    const lines = revisionFixture();
    mutate(lines);
    assert.throws(() => summarizeRolePromptRevision(lines));
  }
});
