import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRunNodeLinkOperationCase } from '../node-test-execution-partitions.js';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAtaraxiaCli } from '../../scripts/ataraxia-cli.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tempRoot = path.join(repositoryRoot, 'tests-node', '.ataraxia-test-fixtures');
const ownerId = randomUUID();
const ownedPath = path.join(tempRoot, `cli-session-${ownerId}`);
const markerName = '.ataraxia-test-owner.json';

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function assertNoLinks(directory) {
  for (const entry of await readdir(directory)) {
    const target = path.join(directory, entry);
    const info = await lstat(target);
    assert.equal(info.isSymbolicLink(), false, `test-owned CLI path contains a link: ${target}`);
    if (info.isDirectory()) await assertNoLinks(target);
  }
}

test('Node CLI creates a real project/session through existing stores and preserves the task contract', async () => {
  await mkdir(tempRoot, { recursive: true });
  const tempRootReal = await realpath(tempRoot);
  assert.equal((await lstat(tempRootReal)).isSymbolicLink(), false);
  await mkdir(ownedPath, { recursive: false });
  await writeFile(path.join(ownedPath, markerName), JSON.stringify({ schema_version: 1, owner_id: ownerId }), { flag: 'wx' });
  try {
    const output = [];
    const result = await runAtaraxiaCli({
      args: ['new', 'Automated CLI session', '--project', `Cli-${ownerId.slice(0, 8)}`,
        '--config', path.join(repositoryRoot, 'config.json')],
      env: { APPDATA: ownedPath }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write: (value) => output.push(value) }, stderr: { write: () => {} },
    });
    assert.deepEqual(JSON.parse(output.join('')), {
      project: result.project, session_id: result.session_id, title: 'Automated CLI session',
    });
    const sessionPath = path.join(ownedPath, 'Ataraxia', 'projects', result.project, 'sessions', result.session_id);
    const metadata = JSON.parse(await readFile(path.join(sessionPath, 'session.json'), 'utf8'));
    const task = JSON.parse(await readFile(path.join(sessionPath, metadata.task_file), 'utf8'));
    assert.equal(metadata.artifact_type, 'session');
    assert.equal(metadata.id, result.session_id);
    assert.equal(metadata.title, 'Automated CLI session');
    assert.equal(task.name, result.session_id);
    assert.equal(task.working_directory, 'workspace');
    assert.equal((await lstat(path.join(sessionPath, 'workspace'))).isDirectory(), true);
    assert.equal((await lstat(path.join(ownedPath, 'Ataraxia', 'logs', 'ataraxia-startup.jsonl'))).isFile(), true);
    const exportOutput = [];
    const exported = await runAtaraxiaCli({
      args: ['export', result.session_id, 'json', '--project', result.project,
        '--config', path.join(repositoryRoot, 'config.json')],
      env: { APPDATA: ownedPath }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write: (value) => exportOutput.push(value) }, stderr: { write: () => {} },
    });
    assert.equal(exported.format, 'json');
    assert.equal(JSON.parse(JSON.parse(exportOutput.join('')).content).artifact_type, 'ataraxia_conversation_export');
    const importSource = path.join(ownedPath, 'synthetic-conversation.json');
    await writeFile(importSource, JSON.stringify({ artifact_type: 'conversation', entries: [
      { kind: 'user_query', body: 'Synthetic import question', timestamp: '2026-12-10T00:00:00.000Z' },
    ] }), { flag: 'wx' });
    const importOutput = [];
    const imported = await runAtaraxiaCli({
      args: ['import', importSource, '--project', result.project,
        '--config', path.join(repositoryRoot, 'config.json')],
      env: { APPDATA: ownedPath }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write: (value) => importOutput.push(value) }, stderr: { write: () => {} },
    });
    assert.equal(imported.status, 'imported');
    const importedConversation = JSON.parse(await readFile(path.join(ownedPath, 'Ataraxia', 'projects', result.project,
      'sessions', imported.session_id, 'conversation.json'), 'utf8'));
    assert.equal(importedConversation.entries[0].body, 'Synthetic import question');
    assert.equal(JSON.parse(importOutput.join('')).session_id, imported.session_id);
    await assertNoLinks(ownedPath);
  } finally {
    const tempRootReal = await realpath(tempRoot);
    const ownedReal = await realpath(ownedPath);
    assert.equal(isWithin(tempRootReal, ownedReal), true);
    assert.equal(path.dirname(ownedReal), tempRootReal);
    await assertNoLinks(ownedReal);
    const marker = JSON.parse(await readFile(path.join(ownedReal, markerName), 'utf8'));
    assert.deepEqual(marker, { schema_version: 1, owner_id: ownerId });
    await rm(ownedReal, { recursive: true, force: false });
  }
});

test('Node CLI runs a persisted Session through the shared Role, Workflow and Workspace Applications',
  { skip: !shouldRunNodeLinkOperationCase() }, async () => {
  const owner = randomUUID();
  const ownedRuntimePath = path.join(tempRoot, `cli-runtime-${owner}`);
  await mkdir(tempRoot, { recursive: true });
  const tempRootReal = await realpath(tempRoot);
  assert.equal((await lstat(tempRootReal)).isSymbolicLink(), false);
  await mkdir(ownedRuntimePath, { recursive: false });
  await writeFile(path.join(ownedRuntimePath, markerName), JSON.stringify({ schema_version: 1, owner_id: owner }), { flag: 'wx' });
  try {
    const common = { env: { APPDATA: ownedRuntimePath }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write() {} }, stderr: { write() {} } };
    const created = await runAtaraxiaCli({ ...common, args: ['new', 'Runtime test', '--project', `Run-${owner.slice(0, 8)}`,
      '--config', path.join(repositoryRoot, 'config.json')] });
    const roleCalls = [];
    const researcherInputs = [];
    const runtimeOptions = {
      sendCompletion: async (_config, completion) => {
        const roleId = completion.response_format.json_schema.name.replace(/_response$/u, '');
        roleCalls.push(roleId);
        if (roleId === 'researcher') researcherInputs.push(completion.messages.at(-1).content);
        const value = roleId === 'session_namer'
          ? { result: 'named', role_text: 'セッション名', title: '依頼の調査結果' }
          : roleId === 'answer_quality_requirements'
          ? { result: '確認', requirements: ['依頼に回答する'] }
          : roleId === 'answer_quality_review'
          ? { result: '確認', checks: Object.fromEntries(
            Object.keys(completion.response_format.json_schema.schema.properties.checks.properties)
              .map(id => [id, { status: 'pass', segment_ids: ['S1'], feedback: '回答を確認' }])) }
          : roleId === 'core'
          ? { result: 'plan', role_text: '調査を選択', interpretation: { modes: ['work'], generation_style: 'precise', answer_review: 'direct' },
            clarification_questions: [], workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } }
          : roleId === 'answer'
            ? { result: 'summary', role_text: '調査を報告', response_text: '実行結果' }
            : { result: 'findings', role_text: '調査結果', findings: ['確認'], workspace_sources: [], open_questions: [] };
        return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }] };
      },
      countTokens: async () => 1,
    };
    const firstOutput = [];
    const projectPath = path.join(ownedRuntimePath, 'Ataraxia', 'projects', created.project);
    await writeFile(path.join(projectPath, 'knowledge-notes.json'), JSON.stringify({ schema_version: 1,
      scan_depth: 1, recursive_scan_enabled: false, max_recursion_steps: 2, notes: [{ id: 'local-note',
        title: 'Local note', content: 'Knowledge note evidence for the requested task.', source: 'synthetic fixture',
        keywords: ['Please help with this.'], secondary_keywords: [], regex_keywords: [], secondary_regex_keywords: [],
        selective_logic: 'and_any', case_sensitive: false, match_whole_words: false, exclude_recursion: false,
        prevent_recursion: false, enabled: true }] }, null, 2), { flag: 'wx' });
    const partial = await runAtaraxiaCli({ ...common, stdout: { write: (text) => firstOutput.push(text) }, runtimeOptions,
      args: ['run', created.session_id, 'Please help with this.', '--project', created.project,
        '--steps', '1', '--capture-prompt-inspection', '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(partial.complete, false);
    assert.equal(partial.next_phase, 'Q1_Role01');
    assert.ok(partial.prompt_inspection.events.some((event) => event.event_kind === 'role_input' && event.role === 'core'));
    assert.match(partial.prompt_inspection.text, /Completion要求（送信直前）/u);
    assert.deepEqual(roleCalls, ['session_namer', 'core']);
    const output = [];
    const result = await runAtaraxiaCli({ ...common, stdout: { write: (text) => output.push(text) }, runtimeOptions,
      args: ['resume', created.session_id, '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    assert.deepEqual(roleCalls.filter(id => !['answer_quality_requirements', 'answer_quality_review'].includes(id)),
      ['session_namer', 'core', 'researcher', 'answer']);
    assert.equal(result.complete, true);
    assert.equal(result.response_text, '実行結果');
    assert.match(researcherInputs[0], /Knowledge note evidence for the requested task\./u);
    assert.deepEqual(JSON.parse(output.join('')), result);
    const sessionMetadata = JSON.parse(await readFile(path.join(projectPath, 'sessions', created.session_id, 'session.json'), 'utf8'));
    const persistedConversation = await readFile(path.join(projectPath, 'sessions', created.session_id, 'conversation.json'), 'utf8');
    const persistedEntries = JSON.parse(persistedConversation).entries;
    assert.equal(persistedEntries[0].body, 'Please help with this.');
    assert.equal(persistedEntries[0].turn_status, 'completed');
    assert.equal(persistedEntries[1].kind, 'assistant_report');
    assert.equal(persistedEntries[1].body, '実行結果');
    assert.equal(sessionMetadata.id, created.session_id);
    assert.equal(sessionMetadata.title, '依頼の調査結果');
    assert.equal(sessionMetadata.title_generated, true);
    assert.equal(sessionMetadata.title_source, 'agent');
    const historyOutput = [];
    const history = await runAtaraxiaCli({ ...common, stdout: { write: (text) => historyOutput.push(text) },
      args: ['history', created.session_id, '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(history.conversation.entries.length, 2);
    assert.equal(history.conversation.entries[0].body, 'Please help with this.');
    assert.equal(history.conversation.entries[1].body, '実行結果');
    assert.deepEqual(JSON.parse(historyOutput.join('')), history);
    const checkpointOutput = [];
    const checkpoint = await runAtaraxiaCli({ ...common, stdout: { write: (text) => checkpointOutput.push(text) },
      args: ['checkpoint-create', created.session_id, 'Before CLI restore', '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(checkpoint.checkpoints.length, 1);
    const workspacePath = path.join(projectPath, 'sessions', created.session_id, 'workspace');
    await writeFile(path.join(workspacePath, 'after-checkpoint.txt'), 'remove on restore', { flag: 'wx' });
    const restoreOutput = [];
    const restored = await runAtaraxiaCli({ ...common, stdout: { write: (text) => restoreOutput.push(text) },
      args: ['checkpoint-restore', created.session_id, 'Before CLI restore', '--confirm', '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(restored.snapshot_stage, 'checkpoint');
    await assert.rejects(readFile(path.join(workspacePath, 'after-checkpoint.txt')), { code: 'ENOENT' });
    const deleted = await runAtaraxiaCli({ ...common, args: ['checkpoint-delete', created.session_id,
      'Before CLI restore', '--confirm', '--project', created.project,
      '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(deleted.checkpoint_name, 'Before CLI restore');
    assert.equal(JSON.parse(restoreOutput.join('')).snapshot_stage, 'checkpoint');
    assert.deepEqual(JSON.parse(firstOutput.join('')), partial);
    const steppedSession = await runAtaraxiaCli({ ...common, args: ['new', 'Step runtime', '--project', created.project,
      '--config', path.join(repositoryRoot, 'config.json')] });
    const interruptedSession = await runAtaraxiaCli({ ...common, args: ['new', 'Interrupted runtime', '--project', created.project,
      '--config', path.join(repositoryRoot, 'config.json')] });
    const interruptedPath = path.join(projectPath, 'sessions', interruptedSession.session_id);
    const interruptedMetadata = JSON.parse(await readFile(path.join(interruptedPath, 'session.json'), 'utf8'));
    const initialTask = JSON.parse(await readFile(path.join(interruptedPath, interruptedMetadata.task_file), 'utf8'));
    let initialState;
    try { initialState = JSON.parse(await readFile(path.join(interruptedPath, 'state.json'), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const interruptedRun = await runAtaraxiaCli({ ...common, runtimeOptions,
      args: ['run', interruptedSession.session_id, 'Please help with this.', '--steps', '1', '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(interruptedRun.complete, false);
    const interruptedRollback = await runAtaraxiaCli({ ...common, args: ['rollback', interruptedSession.session_id,
      '--project', created.project, '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(interruptedRollback.state_restored, true);
    assert.equal(interruptedRollback.interrupted_request_restored, true);
    assert.deepEqual(JSON.parse(await readFile(path.join(interruptedPath, interruptedMetadata.task_file), 'utf8')), initialTask);
    if (initialState === undefined) await assert.rejects(readFile(path.join(interruptedPath, 'state.json')), { code: 'ENOENT' });
    else assert.deepEqual(JSON.parse(await readFile(path.join(interruptedPath, 'state.json'), 'utf8')), initialState);
    const interruptedConversation = JSON.parse(await readFile(path.join(interruptedPath, 'conversation.json'), 'utf8'));
    assert.equal(interruptedConversation.entries[0].turn_status, 'interrupted');
    const stepCalls = [];
    const stepRuntimeOptions = { ...runtimeOptions, sendCompletion: async (...args) => {
      const roleId = args[1].response_format.json_schema.name.replace(/_response$/u, '');
      stepCalls.push(roleId);
      return runtimeOptions.sendCompletion(...args);
    } };
    const stepOne = await runAtaraxiaCli({ ...common, runtimeOptions: stepRuntimeOptions,
      args: ['run', steppedSession.session_id, 'Please help with this.', '--steps', '1', '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    const stepTwo = await runAtaraxiaCli({ ...common, runtimeOptions: stepRuntimeOptions,
      args: ['step', steppedSession.session_id, '--project', created.project, '--config', path.join(repositoryRoot, 'config.json')] });
    const stepThree = await runAtaraxiaCli({ ...common, runtimeOptions: stepRuntimeOptions,
      args: ['step', steppedSession.session_id, '--project', created.project, '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(stepOne.complete, false);
    assert.equal(stepTwo.complete, false);
    assert.equal(stepThree.complete, true);
    assert.deepEqual(stepCalls, ['session_namer', 'core', 'researcher', 'answer']);
    const steppedPath = path.join(projectPath, 'sessions', steppedSession.session_id);
    const recoveryWorkspace = path.join(steppedPath, 'workspace');
    const recoveryFile = path.join(recoveryWorkspace, 'recovery.txt');
    const recoveryBefore = Buffer.from('before recovery');
    const recoveryAfter = Buffer.from('after recovery');
    const sha256 = (value) => createHash('sha256').update(value).digest('hex');
    await writeFile(recoveryFile, recoveryAfter, { flag: 'wx' });
    await writeFile(path.join(recoveryWorkspace, '.ataraxia-run-journal.json'), JSON.stringify({
      schema_version: 1, status: 'active', workspace_root: path.resolve(recoveryWorkspace), entries: [{
        path: 'recovery.txt', before_exists: true, before_base64: recoveryBefore.toString('base64'),
        before_hash: sha256(recoveryBefore), after_exists: true, after_hash: sha256(recoveryAfter),
      }],
    }), { flag: 'wx' });
    const statePath = path.join(steppedPath, 'state.json');
    const stateBeforeRollback = await readFile(statePath);
    const rollbackOutput = [];
    const rolledBack = await runAtaraxiaCli({ ...common, stdout: { write: (text) => rollbackOutput.push(text) },
      args: ['rollback', steppedSession.session_id, '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(rolledBack.status, 'rolled-back');
    assert.equal(rolledBack.journal_recovered, true);
    assert.deepEqual(rolledBack.files_restored, ['recovery.txt']);
    assert.equal(await readFile(recoveryFile, 'utf8'), 'before recovery');
    assert.deepEqual(await readFile(statePath), stateBeforeRollback,
      'rollback restores only the unfinished workspace transaction and preserves the last atomically saved Session state');
    await assert.rejects(readFile(path.join(recoveryWorkspace, '.ataraxia-run-journal.json')), { code: 'ENOENT' });
    assert.deepEqual(JSON.parse(rollbackOutput.join('')), rolledBack);
    const sessionPath = path.join(projectPath, 'sessions', created.session_id);
    const metadata = JSON.parse(await readFile(path.join(sessionPath, 'session.json'), 'utf8'));
    const task = JSON.parse(await readFile(path.join(sessionPath, metadata.task_file), 'utf8'));
    const state = JSON.parse(await readFile(path.join(sessionPath, 'state.json'), 'utf8'));
    assert.equal(task.goal, 'Please help with this.');
    assert.equal(state.phase, 'Complete');
    assert.equal(metadata.knowledge_evidence_snapshot[0].id, 'local-note');
    assert.deepEqual(state.history.map((entry) => entry.role), ['core', 'researcher', 'answer']);
    const steppedState = JSON.parse(await readFile(path.join(steppedPath, 'state.json'), 'utf8'));
    assert.equal(steppedState.phase, 'Complete');
    assert.deepEqual(steppedState.history.map((entry) => entry.role), stepCalls.filter((role) => role !== 'session_namer'));
    const continuationSession = await runAtaraxiaCli({ ...common, args: ['new', 'Reporter continuation', '--project', created.project,
      '--config', path.join(repositoryRoot, 'config.json')] });
    const continuationCalls = [];
    const continuationRuntime = { ...runtimeOptions, sendCompletion: async (...args) => {
      const roleId = args[1].response_format.json_schema.name.replace(/_response$/u, '');
      continuationCalls.push(roleId);
      return runtimeOptions.sendCompletion(...args);
    } };
    const originalRequest = 'Please report this result.';
    await runAtaraxiaCli({ ...common, runtimeOptions: continuationRuntime,
      args: ['run', continuationSession.session_id, originalRequest, '--project', created.project,
        '--config', path.join(repositoryRoot, 'config.json')] });
    continuationCalls.length = 0;
    const continued = await runAtaraxiaCli({ ...common, runtimeOptions: continuationRuntime,
      args: ['run', continuationSession.session_id, 'Please add a concise explanation.', '--continue-reporter',
        '--project', created.project, '--config', path.join(repositoryRoot, 'config.json')] });
    assert.equal(continued.complete, true);
    // 要求内容、原依頼との照合、形式、制約をそれぞれ独立して検査する。
    assert.deepEqual(continuationCalls, ['answer_quality_requirements', 'answer', ...Array(4).fill('answer_quality_review')]);
    const continuationPath = path.join(projectPath, 'sessions', continuationSession.session_id);
    const continuationMetadata = JSON.parse(await readFile(path.join(continuationPath, 'session.json'), 'utf8'));
    const continuationTask = JSON.parse(await readFile(path.join(continuationPath, continuationMetadata.task_file), 'utf8'));
    const continuationState = JSON.parse(await readFile(path.join(continuationPath, 'state.json'), 'utf8'));
    assert.equal(continuationTask.goal, originalRequest);
    assert.equal(continuationState.phase, 'Complete');
    assert.equal(continuationState.results.Q1_Role01.result, 'findings');
    await assertNoLinks(ownedRuntimePath);
  } finally {
    const tempRootReal = await realpath(tempRoot);
    const ownedReal = await realpath(ownedRuntimePath);
    assert.equal(isWithin(tempRootReal, ownedReal), true);
    assert.equal(path.dirname(ownedReal), tempRootReal);
    await assertNoLinks(ownedReal);
    const marker = JSON.parse(await readFile(path.join(ownedReal, markerName), 'utf8'));
    assert.deepEqual(marker, { schema_version: 1, owner_id: owner });
    await rm(ownedReal, { recursive: true, force: false });
  }
});

