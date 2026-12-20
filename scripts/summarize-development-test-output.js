import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const validCount = (value) => value === null || (Number.isSafeInteger(value) && value >= 0);
const validSuite = (value) => typeof value === 'string' && /^[a-z0-9,:_-]{1,120}$/iu.test(value);

// テスト実行器の構造化行だけを読み、成功ログ本文を要約へ持ち込まない。
export function summarizeDevelopmentTestOutput(output, { maximumFailureLines = 8, maximumSuites = 100 } = {}) {
  if (typeof output !== 'string' || !Number.isSafeInteger(maximumFailureLines) || maximumFailureLines < 1
      || !Number.isSafeInteger(maximumSuites) || maximumSuites < 1) throw new TypeError('要約の引数が不正です。');
  const suites = [];
  const failureLines = [];
  const pendingTimings = new Map();
  let incomplete = false;
  let failed = false;
  let suiteCount = 0;
  let failureLineCount = 0;
  for (const line of output.split(/\r?\n/u)) {
    const marker = ['NODE_SUITE_RESULT:', 'NODE_SUITE_TIMING:', 'NODE_SUITE_FAILURES:'].find((prefix) => line.startsWith(prefix));
    if (!marker) continue;
    let entry;
    try { entry = JSON.parse(line.slice(marker.length)); } catch { incomplete = true; continue; }
    if (!entry || typeof entry !== 'object') { incomplete = true; continue; }
    if (marker === 'NODE_SUITE_RESULT:') {
      if (!validSuite(entry.suite_id) || !['tests', 'pass', 'fail', 'skipped'].every((key) => validCount(entry[key]))
          || !Number.isSafeInteger(entry.exit_code) || typeof entry.timed_out !== 'boolean'
          || typeof entry.output_truncated !== 'boolean') { incomplete = true; continue; }
      suiteCount++;
      if (entry.tests !== 0 || entry.exit_code !== 0) {
        pendingTimings.set(entry.suite_id, (pendingTimings.get(entry.suite_id) ?? 0) + 1);
      }
      if (entry.exit_code !== 0 || entry.timed_out || (entry.fail ?? 0) > 0) failed = true;
      if (entry.output_truncated || [entry.tests, entry.pass, entry.fail, entry.skipped].includes(null)) incomplete = true;
      if (suites.length < maximumSuites) suites.push({ suite: entry.suite_id, tests: entry.tests, pass: entry.pass,
        fail: entry.fail, skipped: entry.skipped, exit_code: entry.exit_code, timed_out: entry.timed_out,
        output_truncated: entry.output_truncated, elapsed_ms: null });
    } else if (marker === 'NODE_SUITE_TIMING:') {
      if (!validSuite(entry.suite_id) || !validCount(entry.elapsed_ms)) { incomplete = true; continue; }
      const suite = suites.findLast((item) => item.suite === entry.suite_id && item.elapsed_ms === null);
      if (suite) suite.elapsed_ms = entry.elapsed_ms;
      const pending = pendingTimings.get(entry.suite_id) ?? 0;
      if (pending > 1) pendingTimings.set(entry.suite_id, pending - 1);
      else if (pending === 1) pendingTimings.delete(entry.suite_id);
      else incomplete = true;
    } else {
      if (!Number.isSafeInteger(entry.count) || entry.count < 0 || !Array.isArray(entry.lines)
          || entry.lines.some((item) => typeof item !== 'string')) { incomplete = true; continue; }
      if (entry.count > 0) failed = true;
      // 実行器が省略した失敗も件数に含める。
      const lines = entry.lines.filter((item) => !item.startsWith('- … '));
      failureLineCount += Math.max(entry.count, lines.length);
      for (const item of lines) if (failureLines.length < maximumFailureLines) failureLines.push(item.slice(0, 300));
    }
  }
  return { status: failed ? 'failed' : incomplete || !suiteCount || pendingTimings.size ? 'incomplete' : 'passed',
    suites, omitted_suites: Math.max(0, suiteCount - suites.length), failure_lines: failureLines,
    omitted_failure_lines: Math.max(0, failureLineCount - failureLines.length) };
}

async function readInput(args) {
  const limit = 16 * 1024 * 1024;
  if (args.length === 2 && args[0] === '--file') {
    const info = await stat(args[1]);
    if (!info.isFile() || info.size > limit) throw new Error('入力ファイルは16 MiB以下の通常ファイルにしてください。');
    return readFile(args[1], 'utf8');
  }
  if (args.length) throw new Error('引数は --file <ログ> または標準入力です。');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > limit) throw new Error('入力が16 MiBを超えました。');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = summarizeDevelopmentTestOutput(await readInput(process.argv.slice(2)));
    process.stdout.write(JSON.stringify(result) + '\n');
    process.exitCode = result.status === 'passed' ? 0 : result.status === 'failed' ? 1 : 2;
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
