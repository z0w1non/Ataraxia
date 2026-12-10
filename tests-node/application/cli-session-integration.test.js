import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
        '--config', path.join(repositoryRoot, 'configs', 'config.example.json')],
      env: { LOCALAPPDATA: ownedPath }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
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

test('Node CLI runs a persisted Session through the shared Role, Workflow and Workspace Applications', async () => {
  const owner = randomUUID();
  const ownedRuntimePath = path.join(tempRoot, `cli-runtime-${owner}`);
  await mkdir(tempRoot, { recursive: true });
  const tempRootReal = await realpath(tempRoot);
  assert.equal((await lstat(tempRootReal)).isSymbolicLink(), false);
  await mkdir(ownedRuntimePath, { recursive: false });
  await writeFile(path.join(ownedRuntimePath, markerName), JSON.stringify({ schema_version: 1, owner_id: owner }), { flag: 'wx' });
  try {
    const common = { env: { LOCALAPPDATA: ownedRuntimePath }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write() {} }, stderr: { write() {} } };
    const created = await runAtaraxiaCli({ ...common, args: ['new', 'Runtime test', '--project', `Run-${owner.slice(0, 8)}`,
      '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    const roleCalls = [];
    const researcherInputs = [];
    const runtimeOptions = {
      sendCompletion: async (_config, completion) => {
        const roleId = completion.response_format.json_schema.name.replace(/_response$/u, '');
        roleCalls.push(roleId);
        if (roleId === 'researcher') researcherInputs.push(completion.messages.at(-1).content);
        const value = roleId === 'core'
          ? { result: 'plan', role_text: '調査を選択', workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } }
          : roleId === 'reporter'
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
        '--steps', '1', '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    assert.equal(partial.complete, false);
    assert.equal(partial.next_phase, 'Q1_Role01');
    assert.deepEqual(roleCalls, ['core']);
    const output = [];
    const result = await runAtaraxiaCli({ ...common, stdout: { write: (text) => output.push(text) }, runtimeOptions,
      args: ['resume', created.session_id, '--project', created.project,
        '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    assert.deepEqual(roleCalls, ['core', 'researcher', 'reporter']);
    assert.equal(result.complete, true);
    assert.equal(result.response_text, '実行結果');
    assert.match(researcherInputs[0], /Knowledge note evidence for the requested task\./u);
    assert.deepEqual(JSON.parse(output.join('')), result);
    assert.deepEqual(JSON.parse(firstOutput.join('')), partial);
    const steppedSession = await runAtaraxiaCli({ ...common, args: ['new', 'Step runtime', '--project', created.project,
      '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    const stepCalls = [];
    const stepRuntimeOptions = { ...runtimeOptions, sendCompletion: async (...args) => {
      const roleId = args[1].response_format.json_schema.name.replace(/_response$/u, '');
      stepCalls.push(roleId);
      return runtimeOptions.sendCompletion(...args);
    } };
    const stepOne = await runAtaraxiaCli({ ...common, runtimeOptions: stepRuntimeOptions,
      args: ['run', steppedSession.session_id, 'Please help with this.', '--steps', '1', '--project', created.project,
        '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    const stepTwo = await runAtaraxiaCli({ ...common, runtimeOptions: stepRuntimeOptions,
      args: ['step', steppedSession.session_id, '--project', created.project, '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    const stepThree = await runAtaraxiaCli({ ...common, runtimeOptions: stepRuntimeOptions,
      args: ['step', steppedSession.session_id, '--project', created.project, '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    assert.equal(stepOne.complete, false);
    assert.equal(stepTwo.complete, false);
    assert.equal(stepThree.complete, true);
    assert.deepEqual(stepCalls, ['core', 'researcher', 'reporter']);
    const sessionPath = path.join(projectPath, 'sessions', created.session_id);
    const metadata = JSON.parse(await readFile(path.join(sessionPath, 'session.json'), 'utf8'));
    const task = JSON.parse(await readFile(path.join(sessionPath, metadata.task_file), 'utf8'));
    const state = JSON.parse(await readFile(path.join(sessionPath, 'state.json'), 'utf8'));
    assert.equal(task.goal, 'Please help with this.');
    assert.equal(state.phase, 'Complete');
    assert.equal(metadata.knowledge_evidence_snapshot[0].id, 'local-note');
    assert.deepEqual(state.history.map((entry) => entry.role), ['core', 'researcher', 'reporter']);
    const steppedPath = path.join(projectPath, 'sessions', steppedSession.session_id);
    const steppedState = JSON.parse(await readFile(path.join(steppedPath, 'state.json'), 'utf8'));
    assert.equal(steppedState.phase, 'Complete');
    assert.deepEqual(steppedState.history.map((entry) => entry.role), stepCalls);
    const continuationSession = await runAtaraxiaCli({ ...common, args: ['new', 'Reporter continuation', '--project', created.project,
      '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    const continuationCalls = [];
    const continuationRuntime = { ...runtimeOptions, sendCompletion: async (...args) => {
      const roleId = args[1].response_format.json_schema.name.replace(/_response$/u, '');
      continuationCalls.push(roleId);
      return runtimeOptions.sendCompletion(...args);
    } };
    const originalRequest = 'Please report this result.';
    await runAtaraxiaCli({ ...common, runtimeOptions: continuationRuntime,
      args: ['run', continuationSession.session_id, originalRequest, '--project', created.project,
        '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    continuationCalls.length = 0;
    const continued = await runAtaraxiaCli({ ...common, runtimeOptions: continuationRuntime,
      args: ['run', continuationSession.session_id, 'Please add a concise explanation.', '--continue-reporter',
        '--project', created.project, '--config', path.join(repositoryRoot, 'configs', 'config.example.json')] });
    assert.equal(continued.complete, true);
    assert.deepEqual(continuationCalls, ['reporter']);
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
