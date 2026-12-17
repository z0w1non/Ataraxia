import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadLiveWorkflowSession } from '../support/live-workflow-session.js';
import { classifyLivePatchFailure, summarizeLiveWorkflowError } from '../support/live-workflow-session.js';

test('実モデル失敗診断は本文と絶対パスを含めず製品コード位置を残す', () => {
  const error = { name: 'TypeError', message: 'private request', code: 'WORKFLOW_INVALID',
    stack: 'TypeError: private request\n    at run (file:///F:/private/src/application/workflow.js:42:9)\n    at other (file:///F:/private/secret.js:1:2)' };
  assert.deepEqual(summarizeLiveWorkflowError(error), {
    name: 'TypeError', code: 'WORKFLOW_INVALID', locations: ['src/application/workflow.js:42:9'],
  });
  assert.deepEqual(summarizeLiveWorkflowError(null), { name: 'UnknownError', code: 'LIVE_WORKFLOW_FAILED', locations: [] });
  assert.deepEqual(summarizeLiveWorkflowError(new TypeError('$.commands: required property is missing')).schema,
    { path: '$.commands', reason: 'required property is missing' });
  assert.equal(summarizeLiveWorkflowError(new TypeError('private request')).schema, undefined);
});

test('評価証拠には既知のパッチ失敗分類だけを記録する', () => {
  assert.equal(classifyLivePatchFailure({ code: 'WORKSPACE_PATCH_INVALID', message: 'Workspace diff must consume the complete base file.' }), 'base_not_consumed');
  assert.equal(classifyLivePatchFailure({ code: 'WORKSPACE_PATCH_INVALID', message: 'private content' }), null);
  assert.equal(classifyLivePatchFailure({ code: 'OTHER', message: 'Workspace diff must consume the complete base file.' }), null);
});

test('新規セッションは状態ファイルがなくても作業領域を参照できる', async () => {
  const root = path.resolve('synthetic-root');
  const read = async (file) => {
    const name = path.basename(file);
    if (name === 'session.json') return JSON.stringify({ task_file: 'sample.task.json' });
    if (name === 'sample.task.json') return JSON.stringify({ name: 'sample' });
    throw Object.assign(new Error('missing'), { code: 'ENOENT' });
  };
  const result = await loadLiveWorkflowSession(root, 'project', 'session', read);
  assert.equal(result.task.name, 'sample');
  assert.equal(result.state, null);
  assert.equal(result.workspaceDirectory, path.join(root, 'projects', 'project', 'sessions', 'session', 'workspace'));
});

test('状態読み取りの他の失敗は隠さない', async () => {
  const read = async (file) => {
    if (path.basename(file) === 'session.json') return JSON.stringify({ task_file: 'sample.task.json' });
    if (path.basename(file) === 'sample.task.json') return '{}';
    throw Object.assign(new Error('denied'), { code: 'EACCES' });
  };
  await assert.rejects(loadLiveWorkflowSession(path.resolve('synthetic-root'), 'project', 'session', read), { code: 'EACCES' });
});
