import test from 'node:test';
import assert from 'node:assert/strict';
import { findDevelopmentContext, parseContextArguments } from '../../scripts/find-development-context.js';
import { compareContextEvidence, evaluateDevelopmentContext } from '../../scripts/evaluate-development-context.js';

test('完了した計画IDは履歴を参照し未完了IDは開発計画を参照する', async () => {
  const files = new Map([
    ['docs/DEVELOPMENT_PLAN.md', '### 現在の進捗\n| DEV-002 次 | 実施中 | 条件 |'],
    ['docs/DEVELOPMENT_EXECUTION_HISTORY.md', '### 開発計画の完了・対象外記録\n| DEV-001 済 | 完了 | 証拠 |'],
  ]);
  const results = await findDevelopmentContext({ ids: ['DEV-001', 'DEV-002'], read: async file => files.get(file) });
  assert.deepEqual(results.map(({ file }) => file), ['docs/DEVELOPMENT_EXECUTION_HISTORY.md', 'docs/DEVELOPMENT_PLAN.md']);
});

test('一致行の続きを資料の指紋を照合して取得し変更後の継続を拒否する', async () => {
  const read = async () => '# 計画\nDEV-123 一\nDEV-123 二\nDEV-123 三';
  const [first] = await findDevelopmentContext({ ids: ['DEV-123'], limit: 2, read });
  assert.deepEqual(first.matches.map(({ line }) => line), [2, 3]);
  assert.equal(first.continuation.offset, 2);
  assert.match(first.continuation.document_sha256, /^[a-f0-9]{64}$/u);
  const options = parseContextArguments(['--id', 'DEV-123', '--limit', '2', '--offset', '2',
    '--document-sha256', first.continuation.document_sha256]);
  const [last] = await findDevelopmentContext({ ...options, read });
  assert.deepEqual(last.matches.map(({ line }) => line), [4]);
  assert.equal(last.continuation, undefined);
  await assert.rejects(findDevelopmentContext({ ...options, read: async () => (await read()) + '変更' }), /指紋/u);
  await assert.rejects(findDevelopmentContext({ ...options, offset: 3, read }), /範囲外/u);
  await assert.rejects(findDevelopmentContext({ ...options, offset: null, read }), /継続/u);
  assert.throws(() => parseContextArguments(['--id', 'DEV-123', '--offset', '2']));
  assert.throws(() => parseContextArguments(['--id', 'DEV-123', '--id', 'DEV-124', '--offset', '2',
    '--document-sha256', first.continuation.document_sha256]));
});

test('長文の続きは同じ行の指紋を照合し変更・欠落を拒否する', async () => {
  const file = 'docs/example.md';
  const line = '| DEV-123 | ' + '条件'.repeat(3000);
  const read = async () => '# 見出し\n' + line;
  const [first] = await findDevelopmentContext({ ids: ['DEV-123'], fullLines: true, read });
  const match = first.matches[0];
  assert.equal(match.character_range.next, 4096);
  assert.match(match.line_sha256, /^[a-f0-9]{64}$/u);
  const options = { files: [file], lines: [2, 2], characters: [4096, 8192], expectedSha256: match.line_sha256 };
  const [last] = await findDevelopmentContext({ ...options, read });
  assert.equal(match.text + last.matches[0].text, line);
  await assert.rejects(findDevelopmentContext({ ...options, read: async () => '# 見出し\n' + line + '変更' }), /指紋/u);
  await assert.rejects(findDevelopmentContext({ ...options, read: async () => '# 見出し' }), /指紋/u);
  assert.deepEqual(parseContextArguments(['--file', file, '--lines', '2:2', '--characters', '4096:8192',
    '--expected-sha256', match.line_sha256]).expectedSha256, match.line_sha256);
  assert.throws(() => parseContextArguments(['--id', 'DEV-123', '--expected-sha256', match.line_sha256]));
});

test('識別子を正本へ解決し一致行と見出しを限定して返す', async () => {
  const contents = new Map([
    ['docs/REQUIREMENTS.md', '# 要求\n| REQ-001 | 内容 |\n| REQ-0010 | 別 |'],
    ['docs/DESIGN_PRINCIPLES.md', '# 方針\n### POL-001 配置\n本文'],
  ]);
  const result = await findDevelopmentContext({ ids: ['REQ-001', 'POL-001'], read: async (file) => contents.get(file) });
  assert.deepEqual(result.map(({ file, matches }) => [file, matches.length]), [
    ['docs/REQUIREMENTS.md', 1], ['docs/DESIGN_PRINCIPLES.md', 1],
  ]);
  assert.equal(result[1].matches[0].heading, '### POL-001 配置');
});

test('拡張桁の識別子を取得と証拠照合で完全一致させる', async () => {
  const document = '| DEV-1000 | 計画 |\n| DEV-10000 | 別 |';
  const migration = '### MIG-100 移行';
  const results = await findDevelopmentContext({ ids: ['DEV-1000', 'MIG-100'],
    fullLines: true, read: async (file) => file.includes('REDESIGN') ? migration : document });
  assert.deepEqual(results.map(({ total }) => total), [1, 1]);
  const documents = new Map([['docs/DEVELOPMENT_PLAN.md', document], ['docs/ARCHITECTURE_REDESIGN.md', migration]]);
  assert.equal(compareContextEvidence(documents, ['DEV-1000', 'MIG-100'], results).complete, true);
  await assert.rejects(findDevelopmentContext({ ids: ['DEV-01'], read: async () => document }));
});

test('明示した資料の検索と行範囲は上限を設け危険なパスを拒否する', async () => {
  const read = async () => '# 見出し\n対象一\n対象二\n対象三';
  const [result] = await findDevelopmentContext({ files: ['docs/example.md'], query: '対象', limit: 2, read });
  assert.equal(result.total, 3);
  assert.equal(result.matches.length, 2);
  const [range] = await findDevelopmentContext({ files: ['docs/example.md'], lines: [2, 3], read });
  assert.deepEqual(range.matches.map((entry) => entry.line), [2, 3]);
  await assert.rejects(findDevelopmentContext({ files: ['../projects/private.md'], query: 'x', read }));
  await assert.rejects(findDevelopmentContext({ files: ['projects/private.md'], query: 'x', read }));
  assert.throws(() => parseContextArguments(['--file', 'docs/a.md', '--lines', '1:1000']));
});

test('実際の正本で要求・方針・知見・計画・移行の定義を見つける', async () => {
  const ids = ['REQ-014', 'POL-018', 'KNW-001', 'DEV-121', 'MIG-01'];
  const results = await findDevelopmentContext({ ids });
  for (const [index, result] of results.entries()) {
    const id = ids[index];
    assert.ok(result.matches.some(({ text }) => text.startsWith('| ' + id + ' ') || text.startsWith('| ' + id + ' |')
      || text.startsWith('### ' + id + ' ')), id + ' の定義が必要です');
  }
});

test('指定した識別子の長い条件は明示操作で取得し上限超過を通知する', async () => {
  const line = '| DEV-123 | ' + '条件'.repeat(300) + ' |';
  const read = async () => line;
  const [short] = await findDevelopmentContext({ ids: ['DEV-123'], read });
  assert.equal(short.matches[0].truncated, true);
  assert.equal(short.matches[0].character_range.next, 320);
  assert.match(short.matches[0].line_sha256, /^[a-f0-9]{64}$/u);
  const options = parseContextArguments(['--id', 'DEV-123', '--full-lines']);
  const [full] = await findDevelopmentContext({ ...options, read });
  assert.equal(full.matches[0].text, line);
  assert.equal(full.matches[0].truncated, false);
  const [large] = await findDevelopmentContext({ ...options, read: async () => line + '長'.repeat(5000) });
  assert.equal(large.matches[0].text.length, 4096);
  assert.equal(large.matches[0].truncated, true);
  assert.throws(() => parseContextArguments(['--id', 'DEV-123', '--full-lines', '--full-lines']));
});

test('長い計画行の指定範囲だけを取得し続きと欠落を明示する', async () => {
  const options = parseContextArguments(['--file', 'docs/example.md', '--lines', '2:2', '--characters', '3:7']);
  const [result] = await findDevelopmentContext({ ...options, read: async () => '# 見出し\nabcdefghij' });
  assert.deepEqual(result.matches[0].character_range, { start: 3, end: 7, total: 10, next: 7 });
  assert.equal(result.matches[0].text, 'defg');
  assert.equal(result.matches[0].truncated, true);
  const [last] = await findDevelopmentContext({ ...options, characters: [7, 30], read: async () => '# 見出し\nabcdefghij' });
  assert.deepEqual(last.matches[0].character_range, { start: 7, end: 10, total: 10, next: null });
  assert.equal(last.matches[0].text, 'hij');
  for (const args of [
    ['--id', 'DEV-120', '--characters', '0:3'],
    ['--file', 'docs/example.md', '--lines', '2:3', '--characters', '0:3'],
    ['--file', 'docs/example.md', '--lines', '2:2', '--characters', '3:3'],
    ['--file', 'docs/example.md', '--lines', '2:2', '--characters', '0:4097'],
    ['--file', '../projects/private.md', '--lines', '2:2', '--characters', '0:3'],
  ]) assert.throws(() => parseContextArguments(args));
});

test('資料取得の比較は欠落・切り詰め・誤った行を成功扱いしない', () => {
  const documents = new Map([['docs/DEVELOPMENT_PLAN.md', '# 計画\n| DEV-123 | 条件 |\n| DEV-1234 | 別 |']]);
  const result = { id: 'DEV-123', file: 'docs/DEVELOPMENT_PLAN.md', total: 1, omitted: 0,
    matches: [{ line: 2, text: '| DEV-123 | 条件 |', truncated: false }] };
  assert.equal(compareContextEvidence(documents, ['DEV-123'], [result]).complete, true);
  for (const changed of [{ ...result, omitted: 1 }, { ...result, matches: [] },
    { ...result, matches: [{ ...result.matches[0], truncated: true }] },
    { ...result, matches: [{ ...result.matches[0], text: '違う' }] }]) {
    assert.equal(compareContextEvidence(documents, ['DEV-123'], [changed]).complete, false);
  }
  assert.equal(compareContextEvidence(documents, ['DEV-123', 'DEV-124'], [result]).complete, false);
  assert.equal(compareContextEvidence(documents, ['DEV-123'], [result, result]).complete, false);
  assert.equal(compareContextEvidence(documents, ['DEV-123'], [{ ...result, file: 'docs/REQUIREMENTS.md' }]).complete, false);
});

test('資料取得の比較は反復数と識別子を検証する', async () => {
  await assert.rejects(evaluateDevelopmentContext(['DEV-123'], 0));
  await assert.rejects(evaluateDevelopmentContext(['../projects/private.md']));
});

test('資料取得の比較は実際の正本と照合し利用量を未計測と報告する', async () => {
  const report = await evaluateDevelopmentContext(['REQ-014', 'DEV-132'], 1);
  assert.equal(report.complete, true);
  assert.equal(report.samples.length, 1);
  assert.ok(report.samples[0].baseline_bytes > report.samples[0].selection_bytes);
  assert.equal(report.codex_usage, 'unavailable');
  assert.equal(report.task_completion, 'unmeasured');
});

test('短い資料取得の測定はミリ秒未満の差を保持する', async () => {
  let time = 0;
  const report = await evaluateDevelopmentContext(['REQ-014'], 1, { now: () => (time += 0.1234) });
  assert.equal(report.samples[0].baseline_ms, 0.123);
  assert.equal(report.samples[0].selection_ms, 0.123);
});

test('同じ資料の複数識別子は一回の取得内容を共有し呼出しを越えて再利用しない', async () => {
  let reads = 0;
  const read = async () => { reads++; return '| DEV-120 | 一 |\n| DEV-132 | 二 |'; };
  const results = await findDevelopmentContext({ ids: ['DEV-120', 'DEV-132'], read });
  assert.equal(reads, 1);
  assert.deepEqual(results.map((entry) => entry.total), [1, 1]);
  await findDevelopmentContext({ ids: ['DEV-120'], read });
  assert.equal(reads, 2);
});
