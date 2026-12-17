import test from 'node:test';

test('成果物パスの大小文字が異なるファイルを要求された成果物として認めない', () => {
  const task = { goal: 'Create docs/Report.md.' };
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'docs/report.md', content: 'example' }]),
    { code: 'ARTIFACT_PATH_MISSING' });
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'docs/report.md', action: 'create' }]),
    { code: 'ARTIFACT_PATH_MISSING' });
  assert.throws(() => assertRequiredArtifactChanges({ goal: 'Do not modify README.md.' },
    [{ path: 'readme.md', action: 'modify' }]), { code: 'ARTIFACT_ACTION_FORBIDDEN' });
});

test('コードフェンス内の見出しや箇条書きを成果物の構造として数えない', () => {
  const task = { goal: 'Create brief.md with headings "Scope" and "Risks" in this order.',
    constraints: ['Put exactly one bullet under each heading.'] };
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '```md\n# Scope\n- example\n# Risks\n- example\n```' }]),
  { code: 'ARTIFACT_HEADINGS_MISSING' });
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '# Scope\n~~~text\n- example\n~~~\n# Risks\n- actual' }]),
  { code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID' });
});

test('成果物の正規化はコード例の見出しや本文を変更しない', () => {
  const task = { goal: 'Create brief.md with headings "Scope" and "Risks" in this order.',
    constraints: ['Put exactly one bullet under each heading.'] };
  const lines = ['# Scope', '```md', '# Riskz', '- example', '```', 'actual scope', '# Risks', 'actual risk'];
  const normalized = normalizeRequiredArtifactChanges(task, { file_changes: [
    { path: 'brief.md', action: 'create', operations: [{ op: 'insert', count: 0, lines }] },
  ] });
  assert.deepEqual(normalized.file_changes[0].operations[0].lines,
    ['# Scope', '```md', '# Riskz', '- example', '```', '- actual scope', '# Risks', '- actual risk']);
});
import assert from 'node:assert/strict';
import { getRequiredArtifactHeadings, assertRequiredArtifactHeadings, assertRequiredArtifactChanges,
  normalizeRequiredArtifactChanges } from '../../src/domain/workspace-artifact-contract.js';
import { getRequiredArtifactContract, assertRequiredArtifactContract } from '../../src/domain/workspace-artifact-contract.js';
import { createRequiredArtifactEvidence } from '../../src/domain/workspace-artifact-contract.js';
import { mentionsExactArtifactPath } from '../../src/domain/workspace-artifact-contract.js';

test('日本語の見出しごとの箇条書き数を文書全体の数に誤認しない', () => {
  for (const instruction of ['見出しごとに箇条書き1件', '各見出しに箇条書きを1件', '各見出しの下に箇条書きを1件']) {
    const task = { goal: 'brief.md を作成してください。「範囲」「復旧」の見出しをこの順で含めてください。', constraints: [instruction] };
    const contract = getRequiredArtifactContract(task);
    assert.equal(contract.bulletsPerHeading, 1, instruction);
    assert.equal(contract.bulletCount, 0, instruction);
    assert.doesNotThrow(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
      content: '# 範囲\n- 対象\n# 復旧\n- 手順' }]));
    assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
      content: '# 範囲\n- 対象\n- 追加\n# 復旧\n- 手順' }]), { code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID' });
  }
  assert.equal(getRequiredArtifactContract({ goal: 'brief.md に箇条書き2件を記載してください。' }).bulletCount, 2);
});

test('日本語のファイル名に続くファイル作成の指示を成果物として認識する', () => {
  const contract = getRequiredArtifactContract({ goal: '移行計画書 migration-brief.md ファイルを作成してください。' });
  assert.deepEqual(contract.pathActions, [{ path: 'migration-brief.md', action: 'create' }]);
});

test('見出しの項番号で指定された提案ラベルを他の節に要求しない', () => {
  const task = { goal: 'brief.md を作成。「互換性」「検証」「未確認事項」の見出しをこの順で含める。',
    constraints: ['第1〜第2項の箇条書きの冒頭に「提案:」を付ける。', '各見出しの下に1件の箇条書きを置く。'] };
  assert.deepEqual(getRequiredArtifactContract(task).bulletLabels, []);
  assert.doesNotThrow(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '互換性\n- 提案: 対応\n検証\n- 提案: 確認\n未確認事項\n- 資料なし' }]));
});

test('日本語の助詞が続く証拠でも要求ファイル名を認識し別パスは拒否する', () => {
  const path = 'discount_pricing.py';
  assert.equal(mentionsExactArtifactPath('discount_pricing.py内の計算式を確認した。', path), true);
  assert.equal(mentionsExactArtifactPath('discount_pricing.pyの内容を確認した。', path), true);
  assert.equal(mentionsExactArtifactPath("discount_pricing.py内の 'return value' を確認した。", path), true);
  for (const other of ['other/discount_pricing.py', 'discount_pricing.py.bak',
    'discount_pricing.pyc', 'discount_pricing.py/child', 'prefix_discount_pricing.py', 'discount_pricing.pyのコピー']) {
    assert.equal(mentionsExactArtifactPath(other, path), false, other);
  }
});

test('修正と新規作成の両方を明示した依頼の操作を区別する', () => {
  const task = { goal: 'Fix discount-pricing.py and add test_discount_pricing.py with a regression assertion.' };
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [
    { path: 'discount-pricing.py', action: 'modify' }, { path: 'test_discount_pricing.py', action: 'create' },
  ]);
  assert.equal(assertRequiredArtifactChanges(task, [
    { path: 'discount-pricing.py', action: 'modify' }, { path: 'test_discount_pricing.py', action: 'create' },
  ]), true);
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'test_discount_pricing.py', action: 'create' }]), { code: 'ARTIFACT_CHANGE_COUNT_INVALID' });
});

test('required artifact change diagnostics distinguish count mismatches from duplicate paths without exposing paths', () => {
  const task = { goal: 'Create a.md and b.md.' };
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'a.md', action: 'create' }]), (error) => {
    assert.equal(error.code, 'ARTIFACT_CHANGE_COUNT_INVALID');
    assert.equal(error.expectedCount, 2);
    assert.equal(error.actualCount, 1);
    return true;
  });
  assert.throws(() => assertRequiredArtifactChanges(task, [
    { path: 'a.md', action: 'create' }, { path: 'a.md', action: 'create' },
  ]), (error) => {
    assert.equal(error.code, 'ARTIFACT_CHANGE_DUPLICATE_PATH');
    assert.equal(error.duplicateCount, 1);
    return true;
  });
});

test('extracts only explicitly named artifact headings and recognizes requested order', () => {
  assert.deepEqual(getRequiredArtifactHeadings({
    goal: 'Create brief.md with the exact headings 「Scope」「Risks」「Recovery」 in this order.',
    constraints: ['Preserve all three headings exactly.'],
  }), { headings: ['Scope', 'Risks', 'Recovery'], requireOrder: true });
  assert.deepEqual(getRequiredArtifactHeadings({ goal: 'Use the headings "背景", "判断", and "対応" in this order.' }),
    { headings: ['背景', '判断', '対応'], requireOrder: true });
  assert.deepEqual(getRequiredArtifactHeadings({ goal: 'Use the quoted words "Scope" and "Risks" in the answer.' }),
    { headings: [], requireOrder: false });
});

test('rejects missing required headings before workspace commit and accepts a complete artifact', () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope", "Risks", and "Recovery" in this order.' };
  assert.throws(() => assertRequiredArtifactHeadings(task, [{ path: 'brief.md', content: '# Scope\nText.\n# Recovery\nRollback.' }]),
    /Risks/u);
  assert.equal(assertRequiredArtifactHeadings(task, [{ path: 'brief.md', content: '# Scope\nText.\n# Risks\nRisk.\n# Recovery\nRollback.' }]), true);
});

test('enforces order only when the task explicitly requests it and requires all headings in one artifact', () => {
  assert.throws(() => assertRequiredArtifactHeadings({ goal: 'Use the headings "Scope" and "Risks" in this order.' }, [
    { path: 'a.md', content: '# Risks\nRisk.\n# Scope\nScope.' },
  ]), /order/u);
  assert.throws(() => assertRequiredArtifactHeadings({ goal: 'Include headings "Scope" and "Risks".' }, [
    { path: 'a.md', content: '# Scope\nScope.' }, { path: 'b.md', content: '# Risks\nRisk.' },
  ]), /same artifact|missing/u);
  assert.equal(assertRequiredArtifactHeadings({ goal: 'Use the words "Scope" and "Risks".' }, [
    { path: 'a.md', content: '# Risks\nRisk.\n# Scope\nScope.' },
  ]), true);
});

test('extracts explicit line and bullet-label limits and rejects invalid content before apply', () => {
  const task = { goal: 'Create report.md with at most 4 lines. Prefix every bullet with "Finding:" or "Action:".' };
  assert.deepEqual(getRequiredArtifactContract(task), { headings: [], requireOrder: false, maxLines: 4,
    bulletLabels: ['Finding:', 'Action:'], bulletCount: 0, bulletsPerHeading: 0, paths: ['report.md'], pathActions: [{ path: 'report.md', action: 'create' }] });
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'report.md',
    content: '- Finding: one\n- Unlabeled item' }]), { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'report.md',
    content: '- Finding: one\n- Action: two\n- Finding: three\n- Action: four\n- Finding: five' }]),
  { code: 'ARTIFACT_LINE_LIMIT_EXCEEDED' });
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'report.md',
    content: '- Finding: one\n- Action: two' }]), true);
});

test('enforces an explicitly requested bullet count', () => {
  const task = { goal: 'Create notes.md with exactly 2 bullets.' };
  assert.equal(getRequiredArtifactContract(task).bulletCount, 2);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'notes.md', content: '- one\n- two\n- three' }]),
    { code: 'ARTIFACT_BULLET_COUNT_INVALID' });
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'notes.md', content: '- one\n- two' }]), true);
});

test('normalizes a unique one-character heading typo and formats one bullet under each requested heading', () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope" and "Risks" in this order.',
    constraints: ['Put exactly one bullet under each heading, in this order.'] };
  const candidate = { file_changes: [{ path: 'brief.md', action: 'create', operations: [{ op: 'insert', count: 0,
    lines: ['# Scop', 'Defined scope.', '# Risk', 'One risk.'] }] }] };
  const normalized = normalizeRequiredArtifactChanges(task, candidate);
  assert.deepEqual(normalized.file_changes[0].operations[0].lines,
    ['# Scope', '- Defined scope.', '# Risks', '- One risk.']);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: normalized.file_changes[0].operations[0].lines.join('\n') }]), true);
});

test('rejects multiple bullets under a heading and leaves multi-character heading errors unchanged', () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope" and "Risks".',
    constraints: ['Put exactly one bullet under each heading.'] };
  assert.equal(getRequiredArtifactContract(task).bulletsPerHeading, 1);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '# Scope\n- first\n- second\n# Risks\n- one' }]), { code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID' });
  const candidate = { file_changes: [{ path: 'brief.md', action: 'create', operations: [{ op: 'insert', count: 0,
    lines: ['# Scope', '# Rzxx', 'text'] }] }] };
  assert.deepEqual(normalizeRequiredArtifactChanges(task, candidate).file_changes[0].operations[0].lines,
    ['# Scope', '# Rzxx', 'text']);
});

test('converts exact artifact section objects into the same validated create diff shape', () => {
  const task = { goal: 'Create brief.md with the headings "Scope" and "Risks".',
    constraints: ['Use exactly the two headings, in order, with one bullet under each. Keep the file within 4 lines.'] };
  const proposal = { commands: [], status: 'completed', role_text: 'Created the brief.', result: 'Prepared two sections.',
    artifact_sections: { Scope: '- Known scope', Risks: '- Unknown condition' } };
  const converted = normalizeRequiredArtifactChanges(task, proposal);
  assert.equal(converted.artifact_sections, undefined);
  assert.deepEqual(converted.file_changes, [{ path: 'brief.md', action: 'create',
    base_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    operations: [{ op: 'insert', count: 0, lines: ['Scope', '- Known scope', 'Risks', '- Unknown condition'] }] }]);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: converted.file_changes[0].operations[0].lines.join('\n') }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...proposal,
    artifact_sections: { Scope: '- Known scope' } }), { code: 'ARTIFACT_SECTIONS_MISSING' });
});

test('extracts explicitly requested artifact paths and rejects a missing deliverable', () => {
  const task = { goal: 'Create docs/summary.md and update src/result.json.' };
  assert.deepEqual(getRequiredArtifactContract(task).paths, ['docs/summary.md', 'src/result.json']);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'docs/summary.md', content: 'ok' }]),
    { code: 'ARTIFACT_PATH_MISSING' });
  assert.equal(assertRequiredArtifactContract(task, [
    { path: 'docs/summary.md', content: 'ok' }, { path: 'src/result.json', content: '{}' },
  ]), true);
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [
    { path: 'docs/summary.md', action: 'create' }, { path: 'src/result.json', action: 'modify' },
  ]);
  assert.throws(() => assertRequiredArtifactChanges(task, [
    { path: 'docs/summary.md', action: 'modify' }, { path: 'src/result.json', action: 'modify' },
  ]), { code: 'ARTIFACT_ACTION_INVALID' });
  assert.throws(() => assertRequiredArtifactChanges(task, [
    { path: 'docs/summary.md', action: 'create' }, { path: 'src/result.json', action: 'modify' }, { path: 'extra.txt', action: 'create' },
  ]), { code: 'ARTIFACT_CHANGE_COUNT_INVALID' });
  assert.equal(assertRequiredArtifactChanges(task, [
    { path: 'docs/summary.md', action: 'create' }, { path: 'src/result.json', action: 'modify' },
  ]), true);
});

test('distinguishes referenced input files from explicitly requested output operations', () => {
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'Create docs/summary.md using docs/source.md as a reference.',
  }).pathActions, [{ path: 'docs/summary.md', action: 'create' }]);
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'Read docs/source.md and create docs/summary.md.',
  }).paths, ['docs/summary.md']);
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'Update docs/a.md and docs/b.md.',
  }).pathActions, [{ path: 'docs/a.md', action: 'modify' }, { path: 'docs/b.md', action: 'modify' }]);
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'docs/summary.mdを作成し、docs/source.mdを参照する。',
  }).pathActions, [{ path: 'docs/summary.md', action: 'create' }]);
  const restricted = { goal: 'Do not modify README.md; create answer.txt.' };
  assert.deepEqual(getRequiredArtifactContract(restricted).pathActions, [{ path: 'answer.txt', action: 'create' }]);
  assert.equal(assertRequiredArtifactChanges(restricted, [{ path: 'answer.txt', action: 'create' }]), true);
  assert.throws(() => assertRequiredArtifactChanges({ goal: 'Do not modify README.md.' },
    [{ path: 'README.md', action: 'modify' }]), { code: 'ARTIFACT_ACTION_FORBIDDEN' });
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'README.mdを変更しない。answer.txtを作成する。',
  }).pathActions, [{ path: 'answer.txt', action: 'create' }]);
  assert.throws(() => assertRequiredArtifactChanges({ goal: 'README.mdを変更しない。' },
    [{ path: 'README.md', action: 'delete' }]), { code: 'ARTIFACT_ACTION_FORBIDDEN' });
  assert.equal(assertRequiredArtifactChanges({ goal: 'Do not delete README.md.' },
    [{ path: 'README.md', action: 'modify' }]), true);
});

test('treats an explicitly deleted path as operation evidence rather than a required present artifact', () => {
  const task = { goal: 'Delete obsolete.md.' };
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [{ path: 'obsolete.md', action: 'delete' }]);
  assert.equal(assertRequiredArtifactContract(task, [], { excludedPaths: ['obsolete.md'] }), true);
  assert.deepEqual(createRequiredArtifactEvidence(task, [], { excludedPaths: ['obsolete.md'] }), []);
});

test('見出し範囲を指定した箇条書きラベルを範囲内だけで検証する', () => {
  const task = { goal: 'Create brief.md with headings "Scope", "Risks", "Plan", and "Unknowns".',
    constraints: ['Put exactly one bullet under each heading, in this order.', '第1〜第3見出しの箇条書きの冒頭に「提案:」を付ける。'] };
  const content = '# Scope\n- 提案: 範囲\n# Risks\n- 提案: リスク\n# Plan\n- 提案: 計画\n# Unknowns\n- 未確認';
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: content.replace('- 提案: リスク', '- リスク') }]), { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
  assert.deepEqual(createRequiredArtifactEvidence(task, [{ path: 'brief.md', content }])
    .filter(({ criterionId }) => criterionId.startsWith('artifact-scoped-bullet-label'))
    .map(({ criterionId }) => criterionId), [
    'artifact-scoped-bullet-label-1-1', 'artifact-scoped-bullet-label-1-2', 'artifact-scoped-bullet-label-1-3',
  ]);
  const withExtraHeading = '# Scope\n- 提案: 範囲\n# Notes\n- 提案: 注記\n# Risks\n- 提案: リスク\n# Plan\n- 計画\n# Unknowns\n- 未確認';
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content: withExtraHeading }]), true);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: withExtraHeading.replace('- 提案: 注記', '- 注記') }]), { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
});

test('creates one path-specific evidence record for every machine-checkable artifact criterion', () => {
  const task = { goal: 'Create docs/report.md with the exact headings "Scope" and "Risks" in this order and at most 4 lines.',
    constraints: ['Put exactly one bullet under each heading.', 'Prefix every bullet with "Finding:".'] };
  const records = createRequiredArtifactEvidence(task, [{ path: 'docs/report.md',
    content: '# Scope\n- Finding: bounded scope\n# Risks\n- Finding: no runtime claim' }]);
  assert.deepEqual(records.map(({ criterionId }) => criterionId), [
    'artifact-path-1', 'artifact-heading-1', 'artifact-heading-2', 'artifact-heading-order',
    'artifact-line-limit', 'artifact-bullet-labels', 'artifact-section-bullets-1', 'artifact-section-bullets-2',
  ]);
  assert.ok(records.every(({ evidence }) => evidence.includes('docs/report.md')));
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-heading-1').evidence, /"Scope".*line 1/u);
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-heading-order').evidence, /line 1.*line 3/u);
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-line-limit').evidence, /4 lines.*at most 4/u);
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-section-bullets-2').evidence, /Risks.*1 bullet/u);
});
