import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSandboxConfiguration, buildSandboxExecArguments, sandboxExecutionMode, sandboxSourcePaths, sandboxRequiredDirectories, parseSandboxId, hasRunningSandbox, canCleanFailedSandboxLaunch, resolveGuiSandboxCommand, describeSandboxProgress, describeSandboxStartFailure, sandboxRunTimeout, selectSandboxPerformanceRecords, isTransientSandboxReadError } from '../tests-node/test-infrastructure/gui-sandbox.js';
import { savePerformanceRecord } from '../tests-node/test-infrastructure/test-performance-store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [name, ...args] = process.argv.slice(2);
const command = resolveGuiSandboxCommand(name, args);

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true });
}

async function verifyTree(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    const info = await lstat(target);
    if (info.isSymbolicLink() || (typeof info.attributes === 'number' && (info.attributes & 0x400))) {
      throw new Error('再解析ポイントを含む一時領域は削除できません。');
    }
    if (info.isDirectory()) await verifyTree(target);
  }
}

async function stageRepository(destination) {
  const paths = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...sandboxSourcePaths]).split('\0').filter(Boolean);
  const files = [...new Set(paths)].filter((file) => !file.startsWith('projects/') && file !== 'configs/config.json'
    && !file.startsWith('tests-node/evidence/') && !file.startsWith('tests-node/.ataraxia-test-fixtures/'));
  const sourceRoot = await realpath(root);
  for (const directory of sandboxRequiredDirectories) {
    const source = path.join(root, directory);
    const info = await lstat(source);
    const relative = path.relative(sourceRoot, await realpath(source));
    if (!info.isDirectory() || info.isSymbolicLink() || path.isAbsolute(relative) || relative.split(path.sep).includes('..')) {
      throw new Error('Sandboxに渡すディレクトリが不正です。');
    }
    await mkdir(path.join(destination, directory), { recursive: true });
  }
  for (let index = 0; index < files.length; index += 32) {
    await Promise.all(files.slice(index, index + 32).map(async (file) => {
      if (path.isAbsolute(file) || file.split('/').some((part) => !part || part === '.' || part === '..')) {
        throw new Error('入力パスが不正です。');
      }
      const source = path.join(root, file);
      let info;
      try { info = await lstat(source); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
      const relative = path.relative(sourceRoot, await realpath(source));
      if (!info.isFile() || info.isSymbolicLink() || path.isAbsolute(relative) || relative.split(path.sep).includes('..')) {
        throw new Error('通常ファイル以外はSandboxへ渡せません。');
      }
      const target = path.join(destination, file);
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(source, target);
    }));
  }
}

function guestCommand() {
  if (command[0] !== 'tests-node/run-ui-tests.js' || !command.includes('--changed')) return command;
  const changes = [...new Set([...git(['diff', '--name-only', 'HEAD']).split(/\r?\n/u),
    ...git(['ls-files', '--others', '--exclude-standard']).split(/\r?\n/u)].filter(Boolean))];
  return [command[0], ...command.slice(1).filter((arg) => arg !== '--changed'),
    ...changes.flatMap((file) => ['--changed-path', file])];
}

async function runSandbox() {
  const id = randomUUID();
  const temporaryRoot = await realpath(tmpdir());
  const directory = path.join(temporaryRoot, `ataraxia-gui-sandbox-${id}`);
  const marker = path.join(directory, '.ataraxia-gui-sandbox-owner');
  const input = path.join(directory, 'input');
  const output = path.join(directory, 'output');
  let sandboxId = null;
  let launchUncertain = false;
  let interrupted = false;
  const interrupt = () => { interrupted = true; };
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  let created = false;
  try {
    await mkdir(directory);
    created = true;
    await writeFile(marker, id, { flag: 'wx' });
    await mkdir(input);
    await mkdir(output);
    await stageRepository(path.join(input, 'repository'));
    await copyFile(process.execPath, path.join(input, 'node.exe'));
    if (name === 'smoke:packaged-electron') {
      // 展開用のネイティブ依存が要求する Visual C++ ランタイムを検証領域だけへ渡す。
      const runtime = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'vcruntime140.dll');
      await copyFile(runtime, path.join(input, 'vcruntime140.dll'));
    }
    // Windows PowerShell 5.1 は BOM のない UTF-8 を既定のコードページで読む。
    const bootstrap = await readFile(path.join(root, 'scripts/gui-sandbox-bootstrap.ps1'), 'utf8');
    await writeFile(path.join(input, 'bootstrap.ps1'), '\uFEFF' + bootstrap.replace(/^\uFEFF/u, ''), { flag: 'wx' });
    const lifecycleName = name === 'test:all:wsb' ? 'test:all'
      : name === 'test:all:links:wsb' ? 'test:all:links' : name;
    await writeFile(path.join(input, 'request.json'), JSON.stringify({ name: lifecycleName, arguments: guestCommand() }), { flag: 'wx' });
    const dependencies = await realpath(path.join(root, 'node_modules'));
    const gitLocation = spawnSync('where.exe', ['git'], { encoding: 'utf8', windowsHide: true }).stdout?.split(/\r?\n/u)[0];
    const gitRoot = gitLocation && /\\(?:cmd|bin)\\git\.exe$/iu.test(gitLocation) ? path.dirname(path.dirname(gitLocation)) : null;
    const config = buildSandboxConfiguration({ input, dependencies, output, git: gitRoot });
    process.stdout.write('Windows Sandboxを起動しています。\n');
    launchUncertain = true;
    const start = spawnSync('wsb', ['start', '--config', config, '--raw'], { encoding: 'utf8', timeout: 180_000, windowsHide: true });
    if (start.error || start.status !== 0) {
      if (!start.error && start.status !== null) {
        const after = spawnSync('wsb', ['list', '--raw'], { encoding: 'utf8', timeout: 15_000, windowsHide: true });
        launchUncertain = !canCleanFailedSandboxLaunch(after);
      }
      throw new Error(`Windows Sandboxを起動できません。 ${JSON.stringify(describeSandboxStartFailure(start))}`);
    }
    sandboxId = parseSandboxId(start.stdout);
    launchUncertain = false;
    const mode = sandboxExecutionMode(name);
    if (mode === 'minimized') {
      // 対話操作が必要な場合だけビューアーに接続する。System 実行では接続しない。
      const diagnosticPath = path.join(directory, 'viewer-diagnostic.log');
      const diagnostic = openSync(diagnosticPath, 'wx');
      let connection;
      try {
        connection = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
          path.join(root, 'scripts', 'connect-gui-sandbox-minimized.ps1'), '-SandboxId', sandboxId],
        { encoding: 'utf8', stdio: ['ignore', 'ignore', diagnostic], timeout: 60_000, windowsHide: true });
      } finally { closeSync(diagnostic); }
      if (connection.error || connection.status !== 0) {
        const code = (await readFile(diagnosticPath, 'utf8')).match(/SANDBOX_VIEWER_[A-Z_0-9]+/u)?.[0]
          ?? connection.error?.code ?? connection.status;
        throw new Error(`所有するSandbox画面の最小化を確認できません (${code})。`);
      }
    }
    process.stdout.write(`${mode === 'hidden' ? '非表示' : '最小化'}の Windows Sandbox で ${name} を実行します。\n`);
    let executionError = null;
    let executionFinished = false;
    const loginDeadline = Date.now() + 180_000;
    const execute = () => {
      const execution = spawn('wsb', buildSandboxExecArguments(sandboxId, mode),
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let executionOutput = '';
      for (const stream of [execution.stdout, execution.stderr]) stream.setEncoding('utf8')
        .on('data', (chunk) => { executionOutput = (executionOutput + chunk).slice(-4096); });
      execution.on('error', (error) => { executionError = error; });
      execution.on('close', (code) => {
        if (mode === 'minimized' && code === 0x80070520 && Date.now() < loginDeadline && !interrupted) {
          setTimeout(execute, 5000);
          return;
        }
        executionFinished = true;
        if (code !== 0) executionError ??= new Error(
          `wsb exec が失敗しました。${JSON.stringify(describeSandboxStartFailure({ status: code, stderr: executionOutput }))}`);
      });
    };
    execute();
    const deadline = Date.now() + sandboxRunTimeout(name, args);
    const startupDeadline = Date.now() + 180_000;
    let guestStarted = false;
    let lastStage = null;
    let lastCompleted = -1;
    let lastAnnouncedAt = 0;
    let lastProgressAt = Date.now();
    let reportedWaiting = false;
    while (!interrupted && Date.now() < deadline) {
      try {
        const stage = (await readFile(path.join(output, 'progress.txt'), 'ascii')).trim();
        guestStarted = true;
        const message = describeSandboxProgress(stage);
        if (message && stage !== lastStage) { process.stdout.write(message + '\n'); lastStage = stage; }
      } catch (error) { if (!isTransientSandboxReadError(error)) throw error; }
      try {
        const progress = JSON.parse(await readFile(path.join(output, 'test-progress.json'), 'utf8'));
        if (Number.isSafeInteger(progress.completed) && progress.completed !== lastCompleted) {
          lastCompleted = progress.completed;
          lastProgressAt = Date.now();
          reportedWaiting = false;
          if (lastProgressAt - lastAnnouncedAt >= 10_000) {
            process.stdout.write(`Sandboxの完了テストファイル ${progress.completed} 件\n`);
            lastAnnouncedAt = lastProgressAt;
          }
        } else if (!reportedWaiting && Date.now() - lastProgressAt > 15_000 && Array.isArray(progress.active)) {
          const active = progress.active.filter((file) => typeof file === 'string' && /^tests-node\/[\w./-]+\.test\.js$/u.test(file)
            && !file.includes('..')).slice(0, 8);
          process.stdout.write(`Sandboxで実行中のテスト ${JSON.stringify(active)}\n`);
          reportedWaiting = true;
        }
      } catch { /* 書き込み途中や未作成の進捗は読み飛ばす。 */ }
      let result;
      try { result = await readFile(path.join(output, 'result.json'), 'utf8'); }
      catch (error) { if (!isTransientSandboxReadError(error)) throw error; }
      if (result !== undefined) {
        const parsed = JSON.parse(result.replace(/^\uFEFF/u, ''));
        if (!Number.isSafeInteger(parsed.exit_code)) throw new Error('Sandboxの終了結果が不正です。');
        const log = await readFile(path.join(output, 'test.log'));
        let text = log[0] === 0xff && log[1] === 0xfe ? log.subarray(2).toString('utf16le') : log.toString('utf8');
        try {
          const records = selectSandboxPerformanceRecords(JSON.parse(await readFile(path.join(output, 'performance.json'), 'utf8')));
          for (const record of records) {
            const saved = await savePerformanceRecord(root, record);
            if (saved) text = text.replaceAll(record.id, saved);
          }
        } catch (error) {
          if (error.code !== 'ENOENT') process.stderr.write('Sandbox性能記録を取り込めませんでした。\n');
        }
        process.stdout.write(text.slice(-16 * 1024 * 1024));
        process.exitCode = parsed.exit_code >= 0 && parsed.exit_code <= 255 ? parsed.exit_code : 1;
        return;
      }
      if (executionError) throw executionError;
      if (executionFinished) throw new Error('Sandbox起動処理が結果を返さず終了しました。');
      if (!guestStarted && Date.now() >= startupDeadline) {
        throw new Error('Sandboxの実行処理が期限内に開始されませんでした。');
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(interrupted ? 'Sandbox検証を中断しました。' : 'Sandbox検証が期限を超過しました。');
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    let stopped = !launchUncertain;
    if (sandboxId) {
      const stop = spawnSync('wsb', ['stop', '--id', sandboxId, '--raw'], { encoding: 'utf8', timeout: 120_000, windowsHide: true });
      stopped = !stop.error && stop.status === 0;
    }
    if (created && stopped) {
      const resolved = await realpath(directory);
      if (path.dirname(resolved) !== temporaryRoot || path.basename(resolved) !== `ataraxia-gui-sandbox-${id}`
          || await readFile(marker, 'utf8') !== id) throw new Error(`清掃を拒否しました。残存先 ${directory}`);
      await verifyTree(directory);
      await rm(directory, { recursive: true });
    } else if (created) {
      process.stderr.write(`Sandboxの終了を確認できないため一時領域を保持しました ${directory}\n`);
      process.exitCode = 1;
    }
  }
}

// 保存した検証資産の明示実行専用。利用できない場合もホストへ切り替えない。
if (process.platform !== 'win32') throw new Error('Windows Sandbox は Windows でのみ利用できます。');
{
  const probe = spawnSync('wsb', ['--version'], { encoding: 'utf8', timeout: 15_000, windowsHide: true });
  if (probe.error || probe.status !== 0) throw new Error('wsb CLIの利用可否を確認できません。');
  else {
    const list = spawnSync('wsb', ['list', '--raw'], { encoding: 'utf8', timeout: 15_000, windowsHide: true });
    if (list.error || list.status !== 0) throw new Error('Sandbox一覧を確認できません。');
    if (hasRunningSandbox(list.stdout)) throw new Error('既存のWindows Sandboxが実行中です。既存セッションには接続しません。');
    await runSandbox();
  }
}
