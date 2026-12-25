import test from 'node:test';
import { normalizeUserDataDirectoryCase } from '../../src/platform/canonical-user-data-directory.js';
import assert from 'node:assert/strict';
import { resolveNodeUserDataRoot } from '../../src/platform/node-user-data-path.js';
import { existsSync, readFileSync, writeFileSync, symlinkSync, unlinkSync, rmdirSync } from 'node:fs';
import path from 'node:path';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { shouldRunNodeLinkOperationCase } from '../node-test-execution-partitions.js';
import { runIsolatedIntegration } from '../run-isolated-integration.js';
test('既存の同名フォルダーだけを安全に正規表記へ揃える', () => {
  const calls = [];
  const options = { directory: 'C:\\Roaming\\Ataraxia', pathApi: path.win32,
    readDirectory: () => ['ataraxia'], inspect: () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
    rename: (...args) => calls.push(args) };
  assert.equal(normalizeUserDataDirectoryCase(options), true);
  assert.deepEqual(calls, [['C:\\Roaming\\ataraxia', 'C:\\Roaming\\Ataraxia']]);
  assert.equal(normalizeUserDataDirectoryCase({ ...options, readDirectory: () => ['Ataraxia'] }), false);
  assert.throws(() => normalizeUserDataDirectoryCase({ ...options,
    inspect: () => ({ isDirectory: () => true, isSymbolicLink: () => true }) }));
  assert.equal(calls.length, 1);
});

test('user data roots follow the platform application-data conventions', () => {
  assert.equal(resolveNodeUserDataRoot({ platform: 'win32', homeDirectory: 'C:\\Users\\sample',
    env: { APPDATA: 'C:\\Users\\sample\\AppData\\Roaming' } }), 'C:\\Users\\sample\\AppData\\Roaming\\Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'win32', homeDirectory: 'C:\\Users\\sample' }),
    'C:\\Users\\sample\\AppData\\Roaming\\Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'darwin', homeDirectory: '/Users/sample' }),
    '/Users/sample/Library/Application Support/Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'linux', homeDirectory: '/home/sample', env: { XDG_CONFIG_HOME: '/home/sample/.config' } }),
    '/home/sample/.config/Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'linux', homeDirectory: '/home/sample' }),
    '/home/sample/.config/Ataraxia');
});

test('ignores relative platform data environment paths and uses absolute defaults', () => {
  assert.equal(resolveNodeUserDataRoot({ platform: 'win32', homeDirectory: 'C:\\Users\\sample',
    env: { APPDATA: 'relative\\local' } }), 'C:\\Users\\sample\\AppData\\Roaming\\Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'linux', homeDirectory: '/home/sample',
    env: { XDG_CONFIG_HOME: 'relative/config' } }), '/home/sample/.config/Ataraxia');
});

test('user data root rejects unsupported platform and incomplete environment', () => {
  assert.throws(() => resolveNodeUserDataRoot({ platform: 'freebsd', homeDirectory: '/home/sample' }), { code: 'PLATFORM_UNSUPPORTED' });
  assert.throws(() => resolveNodeUserDataRoot({ platform: 'linux' }), /home directory/u);
});

test('テスト用のホーム、アプリデータ、一時領域は所有領域へ隔離する', () => {
  const isolated = createTestUserDataEnvironment(process.cwd(), { AppData: 'C:\\real', HOME: 'C:\\real', KEEP: 'yes' });
  try {
    assert.equal(isolated.env.AppData, undefined);
    assert.equal(isolated.env.KEEP, 'yes');
    for (const key of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'TEMP', 'TMPDIR']) {
      assert.equal(path.relative(isolated.root, isolated.env[key]).startsWith('..'), false, key);
      assert.equal(existsSync(isolated.env[key]), true, key);
    }
    assert.equal(resolveNodeUserDataRoot({ platform: 'win32', env: isolated.env, homeDirectory: isolated.env.HOME }),
      path.win32.join(isolated.env.APPDATA, 'Ataraxia'));
  } finally { isolated.cleanup(); }
  assert.equal(existsSync(isolated.root), false);
});

test('テスト領域はGUIDと所有マーカーが一致する場合だけ清掃する', () => {
  const isolated = createTestUserDataEnvironment(process.cwd(), {});
  const markerPath = path.join(isolated.root, '.owner');
  const marker = readFileSync(markerPath, 'utf8');
  try {
    assert.match(marker, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    assert.equal(path.basename(isolated.root), 'owned-' + marker);
    writeFileSync(markerPath, 'different-owner');
    assert.throws(() => isolated.cleanup(), /所有権/u);
    assert.equal(existsSync(isolated.root), true);
  } finally {
    writeFileSync(markerPath, marker);
    isolated.cleanup();
  }
});

test('短いGUI検証領域も専用ルートと所有マーカーを照合して清掃する', () => {
  const isolated = createTestUserDataEnvironment(process.cwd(), {}, { compact: true });
  try {
    assert.match(isolated.root, /[\\/]runtime[\\/]g[\\/]o-[a-f0-9]{32}$/u);
    assert.equal(path.basename(isolated.env.TEMP), 't');
    assert.equal(existsSync(isolated.env.TEMP), true);
  } finally { isolated.cleanup(); }
});

test('独立した合成領域の清掃は別の所有領域を変更しない', () => {
  const first = createTestUserDataEnvironment(process.cwd(), {});
  let second;
  let firstCleaned = false;
  try {
    second = createTestUserDataEnvironment(process.cwd(), {});
    const sentinel = path.join(second.root, 'sentinel');
    writeFileSync(sentinel, 'synthetic');
    assert.notEqual(first.root, second.root);
    first.cleanup();
    firstCleaned = true;
    assert.equal(existsSync(first.root), false);
    assert.equal(readFileSync(sentinel, 'utf8'), 'synthetic');
  } finally {
    if (!firstCleaned) first.cleanup();
    second?.cleanup();
  }
});

test('統合検証の確定した失敗・起動失敗では所有領域を清掃する', () => {
  for (const result of [{ status: 2 },
    { error: Object.assign(new Error('synthetic spawn failure'), { code: 'ENOENT' }) }]) {
    let root;
    const options = { root: process.cwd(), script: 'run-whisper-local-evaluation.js', args: [],
      createEnvironment(repository) {
        const isolated = createTestUserDataEnvironment(repository, {});
        root = isolated.root;
        return isolated;
      },
      spawnProcess(_executable, _args, childOptions) {
        assert.equal(childOptions.env.HOME.startsWith(root + path.sep), true);
        return result;
      } };
    if (result.error) assert.throws(() => runIsolatedIntegration(options), /synthetic spawn failure/u);
    else assert.equal(runIsolatedIntegration(options), result.status ?? 1);
    assert.equal(existsSync(root), false);
  }
});

test('統合検証の終了未確認・シグナル・子の未確認コードでは所有領域を保持する', () => {
  for (const result of [{ status: null, signal: 'SIGTERM' }, { status: 125 },
    { status: null }, { error: Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }), pid: 123 },
    { error: new Error('unknown failure') }]) {
    let cleaned = false;
    const messages = [];
    const options = { script: 'run-whisper-local-evaluation.js', root: process.cwd(),
      createEnvironment: () => ({ root: 'owned-synthetic', env: {}, cleanup() { cleaned = true; } }),
      spawnProcess: () => result, reportCleanupError: (message) => messages.push(message) };
    assert.equal(runIsolatedIntegration(options), 125);
    assert.equal(cleaned, false);
    assert.ok(messages.some((message) => /owned-synthetic/u.test(message)));
    if (result.error) assert.ok(messages.some((message) => message.includes(result.error.message)));
  }
});

test('統合検証の清掃失敗を成功にせず、起動失敗の原因も保持する', () => {
  const messages = [];
  const options = { script: 'run-whisper-local-evaluation.js', root: process.cwd(),
    createEnvironment: () => ({ root: 'synthetic-root', env: {},
      cleanup() { throw new Error('synthetic cleanup failure'); } }),
    spawnProcess: () => ({ status: 0 }), reportCleanupError: (message) => messages.push(message) };
  assert.equal(runIsolatedIntegration(options), 1);
  assert.match(messages[0], /synthetic-root.*synthetic cleanup failure/u);
  assert.equal(runIsolatedIntegration({ ...options,
    spawnProcess() { throw new Error('synthetic launch failure'); } }), 125);
  assert.ok(messages.some((message) => message.includes('synthetic launch failure')));
  assert.ok(messages.some((message) => message.includes('synthetic-root')));
  assert.throws(() => runIsolatedIntegration({ ...options, script: 'unapproved.js',
    createEnvironment() { assert.fail('拒否後に領域を作成しない'); } }), /許可/u);
});

test('テスト領域の作成はリンク先にディレクトリを作らない',
  { skip: !shouldRunNodeLinkOperationCase() }, () => {
    const repository = createTestUserDataEnvironment(process.cwd(), {});
    const target = createTestUserDataEnvironment(process.cwd(), {});
    const link = path.join(repository.root, 'runtime');
    let linked = false;
    try {
      symlinkSync(target.root, link, process.platform === 'win32' ? 'junction' : 'dir');
      linked = true;
      assert.throws(() => createTestUserDataEnvironment(repository.root, {}), /リンク/u);
      assert.equal(existsSync(path.join(target.root, 'test-user-data')), false);
    } finally {
      if (linked) {
        if (process.platform === 'win32') rmdirSync(link);
        else unlinkSync(link);
      }
      repository.cleanup();
      target.cleanup();
    }
  });

test('test user data cleanup rejects a real directory link without deleting its target',
  { skip: !shouldRunNodeLinkOperationCase() }, () => {
    const isolated = createTestUserDataEnvironment(process.cwd(), {});
    const target = createTestUserDataEnvironment(process.cwd(), {});
    const link = path.join(isolated.root, 'linked');
    const sentinel = path.join(target.root, 'sentinel');
    let linked = false;
    try {
      writeFileSync(sentinel, 'synthetic');
      symlinkSync(target.root, link, process.platform === 'win32' ? 'junction' : 'dir');
      linked = true;
      assert.throws(() => isolated.cleanup(), /リンク/u);
      assert.equal(readFileSync(sentinel, 'utf8'), 'synthetic');
    } finally {
      if (linked) {
        if (process.platform === 'win32') rmdirSync(link);
        else unlinkSync(link);
      }
      isolated.cleanup();
      target.cleanup();
    }
  });

test('直接起動する統合検証にも隔離ランナーを使用する', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  for (const name of ['integration:native-picker', 'integration:native-confirmation']) {
    assert.equal(scripts[name], 'node scripts/run-visual-test.js ' + name);
  }
  for (const name of ['integration:windows-hidden-console', 'integration:posix-background-terminal',
    'integration:koboldcpp-workflow-e2e', 'integration:whisper-local']) {
    assert.match(scripts[name], /^node tests-node\/run-isolated-integration\.js /u, name);
  }
});

test('GUI一括検証の子プロセスも隔離環境を使う', () => {
  const runner = readFileSync('tests-node/run-ui-tests.js', 'utf8');
  assert.match(runner, /createTestUserDataEnvironment\(root, process\.env, \{ compact: true,/u);
  assert.match(runner, /\.\.\.isolated\.env/u);
  assert.match(runner, /isolated\.cleanup\(\)/u);
});

test('GUI検証の入れ子の一時領域は短い所有パスを使う', () => {
  const ui = readFileSync('tests-node/run-ui-tests.js', 'utf8');
  const smoke = readFileSync('tests-node/run-smoke-and-prune.js', 'utf8');
  const hidden = readFileSync('tests-node/run-electron-hidden-ui-smoke.js', 'utf8');
  assert.match(ui, /createTestUserDataEnvironment\(root, process\.env, \{ compact: true,/u);
  assert.match(ui, /process\.platform === 'win32' \? \{ temporaryParent: realpathSync\(tmpdir\(\)\) \}/u);
  assert.match(smoke, /compact:[\s\S]{0,200}run-electron-hidden-ui-smoke\.js/u);
  assert.match(smoke, /process\.platform === 'win32' && \['run-electron-gui-smoke\.js', 'run-packaged-electron-smoke\.js'\]\.includes\(scriptName\)[\s\S]{0,100}temporaryParent: realpathSync\(tmpdir\(\)\)/u,
    'Windows表示GUIと配布GUIは所有する短い一時領域を使う');
  assert.match(hidden, /path\.join\(temporaryRoot, directoryName\)/u);
  assert.match(hidden, /ATARAXIA_SMOKE_SHORT_DIRECTORY: shortDirectory/u);
  const visible = readFileSync('tests-node/run-electron-gui-smoke.js', 'utf8');
  assert.match(visible, /path\.join\(temporaryRoot, directoryName\)/u);
  assert.match(visible, /ATARAXIA_SMOKE_COMPACT_ROOT: '1'/u);
  assert.match(visible, /path\.basename\(actualTarget\) !== directoryName/u);
  assert.equal((hidden.match(/ATARAXIA_SMOKE_COMPACT_ROOT: '1'/gu) ?? []).length, 2);
  const main = readFileSync('src/electron/main.js', 'utf8');
  assert.match(main, /getGuiSmokeDirectoryName\(smokeId/u);
  const bootstrap = readFileSync('src/electron/bootstrap.js', 'utf8');
  assert.match(bootstrap, /getGuiSmokeDirectoryName\(smokeId/u);
  assert.match(hidden, /await readFile\(marker, 'utf8'\) !== id/u);
});
