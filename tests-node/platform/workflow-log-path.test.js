import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkflowLogCandidates } from '../../src/platform/workflow-log-path.js';

test('workflow diagnosis reads the unified JSONL log', () => {
  const localAppData = 'C:\\Users\\sample\\AppData\\Local';
  const resolved = getWorkflowLogCandidates({ platform: 'win32', env: { LOCALAPPDATA: localAppData }, homeDirectory: 'C:\\Users\\sample' });
  assert.deepEqual(resolved, [
    'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs\\ataraxia-startup.jsonl',
  ]);
});

test('uses the unified log instead of a separate workflow log path', () => {
  const explicitPath = 'D:\\Ataraxia\\logs\\explicit-workflow.jsonl';
  assert.deepEqual(getWorkflowLogCandidates({ explicitPath, platform: 'win32', env: {}, homeDirectory: 'C:\\Users\\sample' }),
    ['C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs\\ataraxia-startup.jsonl']);
});

test('uses the Electron runtime user-data log as the default on non-Windows platforms', () => {
  const result = getWorkflowLogCandidates({ platform: 'linux', env: { XDG_CONFIG_HOME: '/home/sample/.config' },
    homeDirectory: '/home/sample' });
  assert.deepEqual(result, ['/home/sample/.config/Ataraxia/logs/ataraxia-startup.jsonl']);
});

test('uses POSIX path grammar for macOS and Linux regardless of the host platform', () => {
  assert.deepEqual(getWorkflowLogCandidates({ platform: 'darwin', env: {}, homeDirectory: '/Users/sample' }),
    ['/Users/sample/Library/Application Support/Ataraxia/logs/ataraxia-startup.jsonl']);
  assert.deepEqual(getWorkflowLogCandidates({ platform: 'linux', env: { XDG_CONFIG_HOME: '/var/lib/ataraxia-config' },
    homeDirectory: '/home/sample' }), ['/var/lib/ataraxia-config/Ataraxia/logs/ataraxia-startup.jsonl']);
});

test('ignores relative platform data environment paths for workflow logs', () => {
  assert.deepEqual(getWorkflowLogCandidates({ platform: 'win32', env: { LOCALAPPDATA: 'relative\\local' },
    homeDirectory: 'C:\\Users\\sample' }), [
    'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs\\ataraxia-startup.jsonl',
  ]);
  assert.deepEqual(getWorkflowLogCandidates({ platform: 'linux', env: { XDG_CONFIG_HOME: 'relative/config' },
    homeDirectory: '/home/sample' }), ['/home/sample/.config/Ataraxia/logs/ataraxia-startup.jsonl']);
});

test('ignores a relative explicit user-data root and falls back to the platform default', () => {
  assert.deepEqual(getWorkflowLogCandidates({ platform: 'linux', env: {}, homeDirectory: '/home/sample',
    userDataRoot: 'relative/user-data' }), ['/home/sample/.config/Ataraxia/logs/ataraxia-startup.jsonl']);
});

test('rejects an unsupported log path platform instead of treating it as Linux', () => {
  assert.throws(() => getWorkflowLogCandidates({ platform: 'unknown-os', env: {}, homeDirectory: '/home/sample' }),
    { code: 'PLATFORM_UNSUPPORTED' });
});
