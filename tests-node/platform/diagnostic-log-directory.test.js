import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveDiagnosticLogDirectory } from '../../src/platform/diagnostic-log-directory.js';

test('diagnostic log directory follows Node user-data conventions on Windows and POSIX', () => {
  assert.equal(resolveDiagnosticLogDirectory({ platform: 'win32', homeDirectory: 'C:\\Users\\sample',
    env: { LOCALAPPDATA: 'C:\\Users\\sample\\AppData\\Local' } }),
  'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs');
  assert.equal(resolveDiagnosticLogDirectory({ platform: 'darwin', homeDirectory: '/Users/sample' }),
    '/Users/sample/Library/Application Support/Ataraxia/logs');
  assert.equal(resolveDiagnosticLogDirectory({ platform: 'linux', homeDirectory: '/home/sample',
    env: { XDG_CONFIG_HOME: '/var/lib/config' } }), '/var/lib/config/Ataraxia/logs');
});

test('diagnostic log directory ignores relative platform environment paths', () => {
  assert.equal(resolveDiagnosticLogDirectory({ platform: 'win32', homeDirectory: 'C:\\Users\\sample',
    env: { LOCALAPPDATA: 'relative\\local' } }), 'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs');
  assert.equal(resolveDiagnosticLogDirectory({ platform: 'linux', homeDirectory: '/home/sample',
    env: { XDG_CONFIG_HOME: 'relative/config' } }), '/home/sample/.config/Ataraxia/logs');
});

test('diagnostic collector delegates its default directory to the shared Node resolver', async () => {
  const source = await readFile(new URL('../../scripts/collect-diagnostics.js', import.meta.url), 'utf8');
  assert.match(source, /import \{ resolveDiagnosticLogDirectory \} from '\.\.\/src\/platform\/diagnostic-log-directory\.js'/u);
  assert.match(source, /logDirectory:\s*option\('--log-directory',\s*resolveDiagnosticLogDirectory\(/u);
  assert.doesNotMatch(source, /process\.platform\s*===|LOCALAPPDATA|XDG_CONFIG_HOME/u);
});
