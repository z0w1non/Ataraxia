import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { summarizeDevelopmentTestOutput } from './summarize-development-test-output.js';

const executeFile = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));

export function parseValidationOptions(args) {
  let scope, pack = false;
  const files = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--scope' && !scope) scope = args[++index];
    else if (arg === '--package' && !pack) pack = true;
    else if (arg === '--file') {
      const file = args[++index];
      if (!file || !/^(?:src|scripts|tests-node|docs|locales|assets)\/[\w./-]+$/u.test(file)
          || file.split('/').some(part => !part || part === '.' || part === '..')) throw new TypeError('変更ファイルの相対パスが不正です。');
      files.push(file);
    } else throw new TypeError('検証引数が不正です。');
  }
  if (!['local', 'gui', 'all'].includes(scope) || (scope === 'local' ? !files.length : files.length > 0)
      || (pack && scope === 'local') || new Set(files).size !== files.length) throw new TypeError('検証範囲または配布指定が不正です。');
  return { scope, pack, files };
}

export function validationSteps({ scope, pack, files }) {
  const steps = scope === 'local' ? [{ name: 'local', args: ['run', 'test:node-suite', '--', ...files.flatMap(file => ['--changed-path', file])] }]
    : scope === 'gui' ? [{ name: 'gui', args: ['run', 'test:ui'] }]
    : [{ name: 'all', args: ['run', 'test:all'] }, { name: 'links', args: ['run', 'test:all:links'] }];
  if (pack) steps.push({ name: 'package', args: ['run', 'package:desktop'] });
  return steps;
}

export async function runDevelopmentValidation(options, run) {
  const results = [];
  for (const step of validationSteps(options)) {
    let execution;
    try { execution = await run(step); }
    catch { execution = { code: null, stdout: '' }; }
    const summary = step.name === 'package' ? null : summarizeDevelopmentTestOutput(execution.stdout ?? '');
    const packageResult = step.name === 'package' ? (execution.stdout ?? '').split(/\r?\n/u).flatMap(line => {
      try { const value = JSON.parse(line); return value?.result === 'pass' && Array.isArray(value.directories) ? [value] : []; }
      catch { return []; }
    }).at(-1) : null;
    const passed = execution.code === 0 && (summary ? summary.status === 'passed'
      && (step.name === 'gui' ? Boolean(summary.gui?.runs.length) : summary.suites.length > 0)
      : Boolean(packageResult?.directories.length));
    results.push({ step: step.name, status: passed ? 'passed' : 'failed', exitCode: execution.code,
      ...(summary ? { summary } : { package: packageResult ?? null }) });
    if (!passed) return { status: 'failed', results };
  }
  return { status: 'passed', results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = parseValidationOptions(process.argv.slice(2));
    const npm = process.env.npm_execpath;
    if (!npm) throw new Error('npm run verify:development から実行してください。');
    const report = await runDevelopmentValidation(options, async step => {
      try {
        const { stdout } = await executeFile(process.execPath, [npm, ...step.args], { cwd: root, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
        return { code: 0, stdout };
      } catch (error) { return { code: typeof error.code === 'number' ? error.code : null, stdout: error.stdout ?? '' }; }
    });
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.status !== 'passed') process.exitCode = 1;
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 2; }
}
