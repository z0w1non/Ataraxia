import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { developmentContextDocuments, findDevelopmentContext, isDevelopmentContextId } from './find-development-context.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 指定IDに一致する全行を正本と照合する。行外の意味の保持は判定しない。
export function compareContextEvidence(documents, ids, results) {
  if (!(documents instanceof Map) || !Array.isArray(ids) || !ids.length
      || new Set(ids).size !== ids.length || !Array.isArray(results)
      || ids.some((id) => !isDevelopmentContextId(id))) {
    throw new TypeError('比較対象の識別子または資料が不正です。');
  }
  const cases = ids.map((id) => {
    const canonical = developmentContextDocuments[id.split('-')[0]];
    const historyFile = 'docs/DEVELOPMENT_EXECUTION_HISTORY.md';
    const history = documents.get(historyFile);
    const archived = typeof history === 'string' && (id.startsWith('DEV-')
      ? history.split('### 開発計画の完了・対象外記録')[1]?.split(/^#{1,3} /mu)[0]
        .split(/\r?\n/u).some(line => line.startsWith('| ' + id + ' '))
      : id.startsWith('REQ-') && history.split('## 廃止要求の記録')[1]?.split(/^#{1,3} /mu)[0]
        .split(/\r?\n/u).some(line => line.startsWith('| ' + id + ' |')));
    const file = archived ? historyFile : canonical;
    const document = documents.get(file);
    const pattern = new RegExp('(?<![A-Za-z0-9-])' + id + '(?![A-Za-z0-9-])', 'u');
    const expected = typeof document === 'string'
      ? document.split(/\r?\n/u).flatMap((text, index) => pattern.test(text) ? [{ line: index + 1, text }] : []) : [];
    const matching = results.filter((result) => result.id === id && result.file === file);
    const result = matching[0];
    const complete = expected.length > 0 && matching.length === 1 && result.total === expected.length
      && result.omitted === 0 && Array.isArray(result.matches) && result.matches.length === expected.length
      && expected.every((line, index) => result.matches[index]?.line === line.line
        && result.matches[index]?.text === line.text && result.matches[index]?.truncated === false);
    return { id, expected: expected.length, complete };
  });
  return { complete: results.length === ids.length && cases.every((entry) => entry.complete), cases };
}

export async function evaluateDevelopmentContext(ids, rounds = 3, { now = () => performance.now() } = {}) {
  if (!Number.isSafeInteger(rounds) || rounds < 1 || rounds > 5) throw new TypeError('反復数が不正です。');
  if (typeof now !== 'function') throw new TypeError('測定時計が不正です。');
  const elapsed = (start) => {
    const duration = now() - start;
    if (!Number.isFinite(duration) || duration < 0) throw new Error('測定時計が単調ではありません。');
    return Number(duration.toFixed(3));
  };
  // 識別子の検証と読取範囲の制限は既存の取得器に委ねる。
  const resolved = await findDevelopmentContext({ ids, fullLines: true, limit: 50 });
  const files = [...new Set(resolved.map(({ file }) => file))];
  const samples = [];
  for (let round = 0; round < rounds; round++) {
    let documents, selected, baselineMs, selectionMs;
    const baseline = async () => {
      const start = now();
      documents = new Map();
      for (const file of files) {
        const target = await realpath(path.join(root, file));
        if (path.relative(root, target).split(path.sep).join('/') !== file) throw new Error('比較資料の実パスが不正です。');
        const info = await stat(target);
        if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('比較資料が読取上限を超えています。');
        documents.set(file, await readFile(target, 'utf8'));
      }
      baselineMs = elapsed(start);
    };
    const selection = async () => {
      const start = now();
      selected = await findDevelopmentContext({ ids, fullLines: true, limit: 50 });
      selectionMs = elapsed(start);
    };
    if (round % 2 === 0) { await baseline(); await selection(); }
    else { await selection(); await baseline(); }
    const evidence = compareContextEvidence(documents, ids, selected);
    samples.push({ baseline_ms: baselineMs, selection_ms: selectionMs,
      baseline_bytes: [...documents.values()].reduce((sum, text) => sum + Buffer.byteLength(text), 0),
      selection_bytes: Buffer.byteLength(selected.map((entry) => JSON.stringify(entry) + '\n').join('')),
      evidence });
  }
  return { ids, samples, complete: samples.every((sample) => sample.evidence.complete),
    codex_usage: 'unavailable', task_completion: 'unmeasured' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const ids = process.argv.slice(2);
  if (!ids.length) throw new TypeError('比較する識別子を指定してください。');
  const report = await evaluateDevelopmentContext(ids);
  process.stdout.write(JSON.stringify(report) + '\n');
  if (!report.complete) process.exitCode = 1;
}
