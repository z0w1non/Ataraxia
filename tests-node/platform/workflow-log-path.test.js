import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { getWorkflowLogCandidates } from '../../src/platform/workflow-log-path.js';

test('prefers the Electron workflow log and falls back to the legacy WPF workflow log', () => {
  const localAppData = 'C:\\Users\\sample\\AppData\\Local';
  const resolved = getWorkflowLogCandidates({ platform: 'win32', env: { LOCALAPPDATA: localAppData }, homeDirectory: 'C:\\Users\\sample' });
  assert.deepEqual(resolved, [
    path.join(localAppData, 'Ataraxia', 'logs', 'ataraxia-startup.jsonl'),
    path.join(localAppData, 'Ataraxia', 'logs', 'gui-workflow-debug.jsonl'),
  ]);
});

test('uses explicit path even when neither default log exists', () => {
  const explicitPath = path.resolve('fixture-workflow-log.jsonl');
  assert.deepEqual(getWorkflowLogCandidates({ explicitPath, platform: 'win32', env: {}, homeDirectory: 'C:\\Users\\sample' }), [explicitPath]);
});

test('uses the Electron runtime user-data log as the default on non-Windows platforms', () => {
  const result = getWorkflowLogCandidates({ platform: 'linux', env: { XDG_CONFIG_HOME: '/home/sample/.config' },
    homeDirectory: '/home/sample' });
  assert.deepEqual(result, [path.join('/home/sample/.config', 'Ataraxia', 'logs', 'ataraxia-startup.jsonl')]);
});
