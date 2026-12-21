import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNodeUserDataRoot } from '../../src/platform/node-user-data-path.js';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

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

test('直接起動する統合検証にも隔離ランナーを使用する', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  for (const name of ['integration:native-picker', 'integration:native-confirmation',
    'integration:windows-hidden-console', 'integration:posix-background-terminal',
    'integration:koboldcpp-workflow-e2e', 'integration:whisper-local']) {
    assert.match(scripts[name], /^node tests-node\/run-isolated-integration\.js /u, name);
  }
});

test('GUI一括検証の子プロセスも隔離環境を使う', () => {
  const runner = readFileSync('tests-node/run-ui-tests.js', 'utf8');
  assert.match(runner, /createTestUserDataEnvironment\(root\)/u);
  assert.match(runner, /\.\.\.isolated\.env/u);
  assert.match(runner, /isolated\.cleanup\(\)/u);
});
