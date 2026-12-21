import { createHash } from 'node:crypto';
import { inspect } from 'node:util';
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { createSandboxTestProgress } from './gui-sandbox-progress.js';
import { summarizeCaseEvents } from './test-performance-observation.js';
import { summarizeFailureDiagnostics } from '../tap-failure-summary.js';

export function normalizeTestFile(file, root = process.cwd()) {
  const relative = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  return relative.startsWith('tests-node/') && !relative.split('/').includes('..') ? relative : null;
}

export function createSlowCaseIdentifier({ limit = 20, normalizeFile = normalizeTestFile,
  digest = (name) => createHash('sha256').update(name).digest('hex').slice(0, 16) } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('記録件数が不正です。');
  const durations = [];
  return (data) => {
    const elapsed = data?.details?.duration_ms;
    if (!Number.isFinite(elapsed) || elapsed < 0 || (durations.length === limit && elapsed <= durations.at(-1))
        || typeof data?.file !== 'string' || !Number.isSafeInteger(data.line) || data.line < 1
        || typeof data.name !== 'string' || !normalizeFile(data.file)) return null;
    durations.push(elapsed);
    durations.sort((a, b) => b - a);
    if (durations.length > limit) durations.pop();
    return digest(data.name);
  };
}

export default async function* report(source) {
  const progressFile = process.env.ATARAXIA_GUI_SANDBOX_PROGRESS_FILE;
  const progress = progressFile ? createSandboxTestProgress({
    normalize: (file) => typeof file === 'string' ? normalizeTestFile(file) : null,
    write: (record) => writeFileSync(progressFile, JSON.stringify(record)),
  }) : () => {};
  const events = [];
  const summaries = new Map();
  const failedFiles = new Set();
  const diagnostics = new Map();
  const failureDiagnostics = [];
  let diagnosticOverflow = 0;
  let finalSummary;
  let failureNumber = 0;
  const identifySlowCase = createSlowCaseIdentifier();
  for await (const event of source) {
      progress(event);
      const { type, data } = event;
      if (type === 'test:summary' && typeof data?.file === 'string' && Number.isFinite(data.duration_ms)) {
        const file = normalizeTestFile(data.file);
        if (file) summaries.set(file, { elapsed_ms: data.duration_ms, passed: data.success === true,
          skipped: Number.isSafeInteger(data.counts?.skipped) ? data.counts.skipped : null });
      }
      if (type === 'test:summary' && !data?.file) finalSummary = data?.counts;
      if (['test:stdout', 'test:stderr', 'test:diagnostic'].includes(type) && typeof data?.file === 'string') {
        const previous = diagnostics.get(data.file) ?? '';
        if (previous.length < 8192) diagnostics.set(data.file, (previous + String(data.message ?? '') + '\n').slice(0, 8192));
      }
      if (['test:pass', 'test:fail'].includes(type) && typeof data?.file === 'string'
          && Number.isFinite(data.details?.duration_ms) && data.details?.type !== 'suite') {
        events.push({ type, data: { file: data.file, line: data.line, column: data.column,
          case_id: identifySlowCase(data),
          details: { duration_ms: data.details.duration_ms } } });
      }
      if (type === 'test:fail') {
        if (data?.details?.error?.failureType !== 'subtestsFailed') {
          if (failureDiagnostics.length < 1000) failureDiagnostics.push({
            file: typeof data?.file === 'string' ? normalizeTestFile(data.file) : null,
            line: data?.line, error: data?.details?.error,
          });
          else diagnosticOverflow++;
        }
        failedFiles.add(data?.file);
        const name = String(data?.name ?? 'unknown').replace(/[\r\n]/gu, ' ');
        yield 'not ok ' + (++failureNumber) + ' - ' + name + '\n';
        if (data?.file) yield "  location: '" + String(data.file).replace(/[\r\n']/gu, '_') + ':'
          + (data.line ?? 1) + ':' + (data.column ?? 1) + "'\n";
        if (data?.details?.error) yield '# failure: ' + inspect(data.details.error, { depth: 4, breakLength: Infinity })
          .replace(/[\r\n]+/gu, '\n# ') + '\n';
      }
  }
  for (const file of failedFiles) if (diagnostics.has(file)) {
    yield '# diagnostics: ' + diagnostics.get(file).replace(/[\r\n]+/gu, '\n# ') + '\n';
  }
  if (failureDiagnostics.length || diagnosticOverflow) {
    const summary = summarizeFailureDiagnostics(failureDiagnostics);
    summary.count += diagnosticOverflow;
    summary.omitted += diagnosticOverflow;
    yield '# TEST_FAILURE_DIAGNOSTICS:' + JSON.stringify(summary) + '\n';
  }
  if (!finalSummary) throw new Error('Node.jsテストの最終集計がありません。');
  for (const [label, key] of [['tests', 'tests'], ['pass', 'passed'], ['fail', 'failed'], ['skipped', 'skipped']]) {
    if (!Number.isSafeInteger(finalSummary[key])) throw new Error('Node.jsテスト集計が不正です。');
    yield '# ' + label + ' ' + finalSummary[key] + '\n';
  }
  const result = summarizeCaseEvents(events, normalizeTestFile);
  result.files = result.files.map((entry) => ({ ...entry, ...summaries.get(entry.file) }));
  yield '# TEST_PERFORMANCE_CASES:' + JSON.stringify(result) + '\n';
}
