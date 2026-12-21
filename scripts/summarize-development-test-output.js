import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { combineFailureDiagnostics } from '../tests-node/tap-failure-summary.js';

const validCount = (value) => value === null || (Number.isSafeInteger(value) && value >= 0);
const validSuite = (value) => typeof value === 'string' && /^[a-z0-9,:_-]{1,512}$/iu.test(value);
const validHash = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const validRecordId = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(value);

// テスト実行器の構造化行だけを読み、成功ログ本文を要約へ持ち込まない。
export function summarizeDevelopmentTestOutput(output, { maximumFailureLines = 8, maximumSuites = 100 } = {}) {
  if (typeof output !== 'string' || !Number.isSafeInteger(maximumFailureLines) || maximumFailureLines < 1
      || !Number.isSafeInteger(maximumSuites) || maximumSuites < 1) throw new TypeError('要約の引数が不正です。');
  const suites = [];
  const failureLines = [];
  const pendingTimings = new Map();
  const guiRuns = [];
  let guiSeen = false;
  let guiRunCount = 0;
  let guiStageCount = 0;
  let guiStages = [];
  let guiStageNames = new Set();
  let guiEvidence = [];
  let guiEvidenceCount = 0;
  let guiHiddenCount = 0;
  let incomplete = false;
  let failed = false;
  let suiteCount = 0;
  let failureLineCount = 0;
  for (const line of output.split(/\r?\n/u)) {
    const marker = ['NODE_SUITE_RESULT:', 'NODE_SUITE_TIMING:', 'NODE_SUITE_FAILURES:', 'NODE_SUITE_EVIDENCE:',
      'NODE_SUITE_DIAGNOSTICS:', 'GUI_TEST_TIMING:', 'GUI_TEST_RESULT:', 'GUI_HIDDEN_EVIDENCE:'].find((prefix) => line.startsWith(prefix));
    if (!marker) continue;
    let entry;
    try { entry = JSON.parse(line.slice(marker.length)); } catch { incomplete = true; continue; }
    if (!entry || typeof entry !== 'object') { incomplete = true; continue; }
    if (marker === 'GUI_TEST_TIMING:') {
      guiSeen = true;
      if (typeof entry.stage !== 'string' || !/^[a-z][a-z0-9-]{0,100}$/u.test(entry.stage)
          || !Number.isSafeInteger(entry.elapsed_ms) || entry.elapsed_ms < 0
          || !(entry.exit_code === null || Number.isSafeInteger(entry.exit_code))
          || !['passed', 'failed', 'timeout', 'unavailable'].includes(entry.outcome)
          || (entry.outcome === 'passed') !== (entry.exit_code === 0)
          || (entry.outcome === 'failed' && entry.exit_code === null)) { incomplete = true; continue; }
      if (entry.outcome !== 'passed') failed = true;
      guiStageCount++;
      guiStageNames.add(entry.stage);
      if (entry.stage === 'hidden-ui') guiHiddenCount++;
      if (guiStages.length < maximumSuites) guiStages.push({ stage: entry.stage, elapsed_ms: entry.elapsed_ms,
        exit_code: entry.exit_code, outcome: entry.outcome });
    } else if (marker === 'GUI_HIDDEN_EVIDENCE:') {
      guiSeen = true;
      if (typeof entry.feature !== 'string' || !/^[a-z-]{1,40}$/u.test(entry.feature)
          || !['passed', 'failed', 'timeout', 'incomplete'].includes(entry.status)
          || !/^v\d+\.\d+\.\d+$/u.test(entry.node ?? '') || !/^[a-z0-9_-]{1,24}$/u.test(entry.platform ?? '')
          || !/^[a-z0-9_-]{1,24}$/u.test(entry.arch ?? '') || !validHash(entry.ui_sha256)
          || typeof entry.stable !== 'boolean' || !validRecordId(entry.record_id)) { incomplete = true; continue; }
      if (!entry.stable || entry.status === 'incomplete') incomplete = true;
      if (entry.status === 'failed' || entry.status === 'timeout') failed = true;
      guiEvidenceCount++;
      if (guiEvidence.length < maximumSuites) guiEvidence.push({ feature: entry.feature, status: entry.status,
        node: entry.node, platform: entry.platform, arch: entry.arch, ui_sha256: entry.ui_sha256,
        stable: entry.stable, path: 'runtime/test-performance/run-' + entry.record_id + '.json' });
    } else if (marker === 'GUI_TEST_RESULT:') {
      guiSeen = true;
      if (!['all', 'focused'].includes(entry.selection) || !Number.isSafeInteger(entry.exit_code)) {
        incomplete = true; continue;
      }
      guiRunCount++;
      if (entry.exit_code !== 0) failed = true;
      if (!guiStageCount || (entry.exit_code === 0 && (!guiStageNames.has('hidden-ui')
          || !guiStageNames.has('evidence-prune') || ![...guiStageNames].some((name) => name.startsWith('gui-'))
          || guiEvidenceCount !== guiHiddenCount))) incomplete = true;
      if (guiRuns.length < maximumSuites) guiRuns.push({ selection: entry.selection, exit_code: entry.exit_code,
        stages: guiStages, omitted_stages: guiStageCount - guiStages.length, evidence: guiEvidence,
        omitted_evidence: guiEvidenceCount - guiEvidence.length });
      guiStageCount = 0;
      guiStages = [];
      guiStageNames = new Set();
      guiEvidence = [];
      guiEvidenceCount = 0;
      guiHiddenCount = 0;
    } else if (marker === 'NODE_SUITE_RESULT:') {
      if (!validSuite(entry.suite_id) || !['tests', 'pass', 'fail', 'skipped'].every((key) => validCount(entry[key]))
          || !Number.isSafeInteger(entry.exit_code) || typeof entry.timed_out !== 'boolean'
          || typeof entry.output_truncated !== 'boolean') { incomplete = true; continue; }
      suiteCount++;
      if (entry.tests !== 0 || entry.exit_code !== 0) {
        pendingTimings.set(entry.suite_id, (pendingTimings.get(entry.suite_id) ?? 0) + 1);
      }
      if (entry.exit_code !== 0 || entry.timed_out || (entry.fail ?? 0) > 0) failed = true;
      if (entry.output_truncated || [entry.tests, entry.pass, entry.fail, entry.skipped].includes(null)) incomplete = true;
      if (entry.tests === 0 || (entry.pass === 0 && entry.skipped > 0)) incomplete = true;
      if (suites.length < maximumSuites) suites.push({ suite: entry.suite_id, tests: entry.tests, pass: entry.pass,
        fail: entry.fail, skipped: entry.skipped, exit_code: entry.exit_code, timed_out: entry.timed_out,
        output_truncated: entry.output_truncated, elapsed_ms: null,
        ...(validCount(entry.test_file_count) && entry.test_file_count !== null ? { test_file_count: entry.test_file_count } : {}),
        ...(Number.isSafeInteger(entry.reused_files) && entry.reused_files > 0
          && Number.isSafeInteger(entry.reused_tests) && entry.reused_tests > 0
          ? { reused_files: entry.reused_files, reused_tests: entry.reused_tests } : {}) });
    } else if (marker === 'NODE_SUITE_TIMING:') {
      if (!validSuite(entry.suite_id) || !validCount(entry.elapsed_ms)) { incomplete = true; continue; }
      const suite = suites.findLast((item) => item.suite === entry.suite_id && item.elapsed_ms === null);
      if (suite) suite.elapsed_ms = entry.elapsed_ms;
      const pending = pendingTimings.get(entry.suite_id) ?? 0;
      if (pending > 1) pendingTimings.set(entry.suite_id, pending - 1);
      else if (pending === 1) pendingTimings.delete(entry.suite_id);
      else incomplete = true;
    } else if (marker === 'NODE_SUITE_DIAGNOSTICS:') {
      if (!validSuite(entry.suite_id)) { incomplete = true; continue; }
      const suite = suites.findLast((item) => item.suite === entry.suite_id && !Object.hasOwn(item, 'diagnostics'));
      try {
        const diagnostics = entry.diagnostics === null ? null : combineFailureDiagnostics([entry.diagnostics]);
        if (suite) suite.diagnostics = diagnostics;
        else if (suiteCount <= maximumSuites) incomplete = true;
      } catch { incomplete = true; }
    } else if (marker === 'NODE_SUITE_EVIDENCE:') {
      if (!validSuite(entry.suite_id) || !/^v\d+\.\d+\.\d+$/u.test(entry.node ?? '')
          || !/^[a-z0-9_-]{1,24}$/u.test(entry.platform ?? '') || !/^[a-z0-9_-]{1,24}$/u.test(entry.arch ?? '')
          || typeof entry.stable !== 'boolean' || !validHash(entry.test_definitions_sha256) || !validRecordId(entry.record_id)) {
        incomplete = true;
        continue;
      }
      if (!entry.stable) incomplete = true;
      const suite = suites.findLast((item) => item.suite === entry.suite_id && !item.evidence);
      if (suite) suite.evidence = { node: entry.node, platform: entry.platform, arch: entry.arch,
        test_definitions_sha256: entry.test_definitions_sha256, stable: entry.stable,
        path: 'runtime/test-performance/run-' + entry.record_id + '.json' };
      else if (suiteCount <= maximumSuites) incomplete = true;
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
  return { status: failed ? 'failed' : incomplete || !(suiteCount || guiRunCount) || pendingTimings.size || guiStageCount || guiEvidenceCount ? 'incomplete' : 'passed',
    suites, omitted_suites: Math.max(0, suiteCount - suites.length), failure_lines: failureLines,
    omitted_failure_lines: Math.max(0, failureLineCount - failureLines.length),
    ...(guiSeen ? { gui: { runs: guiRuns, omitted_runs: guiRunCount - guiRuns.length } } : {}) };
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
