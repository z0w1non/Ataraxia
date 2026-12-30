import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { createLocalWebRequestRuntime } from '../../src/composition/local-web-request-runtime.js';

test('Web実行は既存の会話経路に接続し不明なセッションを拒否する', async () => {
  const workspace = await createOwnedWorkspace(os.tmpdir(), randomUUID().replaceAll('-', ''));
  let restricted, calls = 0, disposed = false;
  try {
    const runtime = await createLocalWebRequestRuntime({ userDataRoot: workspace.path,
      repositoryRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
      createRuntime: async (options) => {
        restricted = options.restrictedLocalWeb;
        return { getCompletionConfig: () => ({ api_server: 'http://127.0.0.1:1234' }),
          projectStore: { listProjectNames: async () => ['p'] },
          sessionApplication: { listSessions: async () => [{ id: 's' }] },
          conversationWorkflowApplication: async () => { calls++; return { complete: true }; },
          dispose: async () => { disposed = true; } };
      } });
    const input = { project: 'p', session: 's', id: randomUUID(), issuedAt: Date.now(), request: 'synthetic' };
    await assert.rejects(runtime.application.submit({ ...input, session: 'other' }));
    await runtime.application.submit(input);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(runtime.application.get({ project: 'p', session: 's', id: input.id }).status, 'completed');
    assert.equal(calls, 1); assert.equal(restricted, true);
    await runtime.dispose(); assert.equal(disposed, true);
  } finally { assert.equal(await removeOwnedWorkspace(workspace, true), true); }
});

test('Web依頼は合成応答で実際の会話ワークフローを完了して保存する', async () => {
  const { readFile, writeFile } = await import('node:fs/promises');
  const { runAtaraxiaCli } = await import('../../scripts/ataraxia-cli.js');
  const { createNodeAgentRuntime } = await import('../../src/composition/node-agent-runtime.js');
  const workspace = await createOwnedWorkspace(os.tmpdir(), randomUUID().replaceAll('-', ''));
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  let runtime, execution;
  try {
    const common = { env: { APPDATA: workspace.path }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write() {} }, stderr: { write() {} } };
    const created = await runAtaraxiaCli({ ...common, args: ['new', 'Synthetic', '--project', 'Synthetic',
      '--config', path.join(repositoryRoot, 'config.json')] });
    const userDataRoot = path.join(workspace.path, 'Ataraxia');
    const config = JSON.parse(await readFile(path.join(repositoryRoot, 'config.json'), 'utf8'));
    config.koboldcpp.connection_profiles[0].local_backend = 'llama-cpp';
    await writeFile(path.join(userDataRoot, 'config.json'), JSON.stringify(config));
    runtime = await createLocalWebRequestRuntime({ userDataRoot, repositoryRoot, createRuntime: async (options) => {
      const agent = await createNodeAgentRuntime({ ...options, countTokens: async () => 1,
        sendCompletion: async (_config, completion) => {
          const role = completion.response_format.json_schema.name.replace(/_response$/u, '');
          const value = role === 'session_namer' ? { result: 'named', role_text: '名前', title: '合成' }
            : role === 'core' ? { result: 'plan', role_text: '計画', workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } }
            : role === 'answer' ? { result: 'summary', role_text: '報告', response_text: '合成回答' }
            : { result: 'findings', role_text: '調査', findings: ['確認'], workspace_sources: [], open_questions: [] };
          return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value.workflow ? { clarification_questions: [], interpretation: { modes: ['work'], generation_style: 'balanced', answer_review: 'direct' }, ...value } : value) } }] };
        } });
      const head = await agent.conversationApplication.getConversationHead(created.project, created.session_id);
      assert.match(head, /^[a-f0-9]{64}$/u);
      assert.equal(await agent.sessionGoalControlApplication.get(created.project, created.session_id), null);
      await assert.rejects(agent.resumeGoal(created.project, created.session_id, {}),
        { code: 'GOAL_RESOURCE_UNAVAILABLE' });
      return { ...agent, conversationWorkflowApplication: (input) => {
        execution = agent.conversationWorkflowApplication(input); return execution;
      } };
    } });
    const identity = { project: created.project, session: created.session_id, id: randomUUID() };
    await runtime.application.submit({ ...identity, issuedAt: Date.now(), request: 'Synthetic question' });
    await execution;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(runtime.application.get(identity).status, 'completed');
  } finally {
    await runtime?.dispose();
    assert.equal(await removeOwnedWorkspace(workspace, true), true);
  }
});
