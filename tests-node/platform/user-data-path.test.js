import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveUserDataRoot } from '../../src/platform/user-data-path.js';

test('stores Windows app data and logs under LOCALAPPDATA', () => {
  assert.equal(resolveUserDataRoot({
    platform: 'win32',
    localAppData: 'C:\\Users\\sample\\AppData\\Local',
    fallbackUserData: 'C:\\Users\\sample\\AppData\\Roaming\\ataraxia',
  }), 'C:\\Users\\sample\\AppData\\Local\\Ataraxia');
});

test('ignores relative LOCALAPPDATA and requires an absolute Electron fallback', () => {
  const fallbackUserData = 'C:\\Users\\sample\\AppData\\Roaming\\ataraxia';
  assert.equal(resolveUserDataRoot({ platform: 'win32', localAppData: 'relative\\local', fallbackUserData }), fallbackUserData);
  assert.throws(() => resolveUserDataRoot({ platform: 'linux', fallbackUserData: 'relative/user-data' }),
    /absolute user-data fallback path/u);
});

test('selects Node win32 path semantics for injected Windows platforms on every host', async () => {
  const source = await readFile(new URL('../../src/platform/user-data-path.js', import.meta.url), 'utf8');
  assert.match(source, /createNodePathAdapter\(\{\s*platform\s*\}\)/u,
    'OS別のpath APIは共有Node Adapterから取得してください');
  assert.doesNotMatch(source, /node:path|path\.(?:win32|posix)/u,
    '個別のuser-data AdapterでNode path実装を選び直さないでください');
});

test('uses the runtime supplied user-data location on other platforms', () => {
  assert.equal(resolveUserDataRoot({
    platform: 'linux',
    localAppData: '/unused',
    fallbackUserData: '/home/sample/.config/ataraxia',
  }), '/home/sample/.config/ataraxia');
});

test('requires a fallback when a Windows local data path is unavailable', () => {
  assert.throws(() => resolveUserDataRoot({ platform: 'win32', localAppData: '', fallbackUserData: '' }),
    /fallback path/i);
});

test('rejects unsupported platforms before accepting a generic fallback path', () => {
  assert.throws(() => resolveUserDataRoot({ platform: 'freebsd', fallbackUserData: '/home/sample/data' }),
    { code: 'PLATFORM_UNSUPPORTED' });
});
