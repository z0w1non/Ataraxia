import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;

export function parseReviewOptions(args) {
  const options = { documents: false, ui: false, workflow: false, checkpoint: null };
  for (let index = 0; index < args.length; index++) {
    const key = args[index];
    if (['--documents', '--ui', '--workflow'].includes(key) && !options[key.slice(2)]) options[key.slice(2)] = true;
    else if (key === '--checkpoint' && !options.checkpoint && uuid.test(args[index + 1] ?? '')) options.checkpoint = args[++index];
    else throw new TypeError('監査指定が不正です。');
  }
  if (!Object.values(options).some(Boolean)) throw new TypeError('確認する監査を指定してください。');
  return options;
}

// 既存の読取専用検査を利用し、ログ本文や保存先は報告へ転記しない。
export async function reviewDevelopment(options, run) {
  const jobs = [];
  if (options.documents) jobs.push(['documents', 'scripts/audit-document-inventory.js', ['--check']]);
  if (options.ui) jobs.push(['ui', 'scripts/audit-ui-design.js', []]);
  if (options.workflow) jobs.push(['workflow', 'scripts/diagnose-workflow.js', []]);
  if (options.checkpoint) jobs.push(['checkpoint', 'scripts/development-checkpoint.js', ['verify', '--saved', options.checkpoint]]);
  const results = [];
  for (const [name, script, args] of jobs) {
    let execution;
    try { execution = await run(script, args); } catch { execution = { code: null, stdout: '' }; }
    let data;
    try { data = JSON.parse(execution.stdout); } catch { /* 出力が不足した検査は未確認。 */ }
    let status = 'failed', details = {};
    if (data && name === 'documents') {
      details = { documents: data.documents, unclassified: data.unclassified?.length, uninspected: data.uninspected?.length,
        unclassifiedPaths: data.unclassified?.slice(0, 100) ?? [] };
      if (execution.code === 0 && Number.isSafeInteger(data.documents) && Array.isArray(data.unclassified)
          && Array.isArray(data.uninspected) && !data.unclassified.length && !data.uninspected.length) status = 'passed';
    } else if (data && name === 'ui') {
      details = { complete: data.complete === true, stale: data.stale === true, overdue: data.overdue === true,
        pending: data.pending?.length, surfacePending: data.surface_pending?.length };
      if (execution.code === 0 && data.complete === true && data.source_checks?.every(check => check.passed)) status = 'passed';
      else if (execution.code === 2) status = 'review';
    } else if (data && name === 'workflow') {
      details = { events: data.event_count, failureRecorded: Boolean(data.failure) };
      if (execution.code === 0 && Number.isSafeInteger(data.event_count) && data.event_count > 0) status = data.failure ? 'review' : 'passed';
    } else if (data && name === 'checkpoint') {
      details = { changedFiles: data.changed_files?.length, changedItems: data.changed_items?.length,
        revalidationPaths: data.revalidation_paths?.length };
      if (execution.code === 0 && data.status === 'unchanged') status = 'passed';
      else if (execution.code === 2 && data.status === 'review') status = 'review';
    }
    results.push({ name, status, exitCode: execution.code, details });
  }
  return { status: results.length && results.every(result => result.status === 'passed') ? 'passed' : 'review', results,
    cleanup: 'テスト領域の清掃は既存の所有領域実行器が担当します。' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const report = await reviewDevelopment(parseReviewOptions(process.argv.slice(2)), async (script, args) => {
      try {
        const { stdout } = await execute(process.execPath, [script, ...args], { cwd: root, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
        return { code: 0, stdout };
      } catch (error) { return { code: typeof error.code === 'number' ? error.code : null, stdout: error.stdout ?? '' }; }
    });
    console.log(JSON.stringify(report));
    if (report.status !== 'passed') process.exitCode = 2;
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
