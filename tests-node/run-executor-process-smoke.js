import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createSessionExecutionStore } from '../src/application/session-execution-store.js';
import { createSessionWorkflowApplication } from '../src/application/session-workflow-application.js';
import { createWorkspaceExecutionApplication } from '../src/application/workspace-execution-application.js';
import { createTaskCommandApprovals, validateCommandPolicy } from '../src/domain/command-policy.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createNodeProcessRunner } from '../src/platform/node-process-runner.js';
import { createNodeCommandRegexMatcher } from '../src/platform/node-command-regex-matcher.js';
import { createSessionWorkspaceResolver } from '../src/platform/session-workspace-resolver.js';
import { createWorkspaceChangeAdapter } from '../src/platform/workspace-change-adapter.js';
import { createWorkspaceMediaFilePort } from '../src/platform/workspace-media-file-port.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';
import { createPdfTextExtractor } from '../src/platform/pdf-text-extractor.js';
import { createEpubTextExtractor } from '../src/platform/epub-text-extractor.js';
import { makeSyntheticPdf } from './fixtures/synthetic-pdf.js';
import { makeSyntheticEpub } from './fixtures/synthetic-epub.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempRoot = path.join(repositoryRoot, 'tests-node', '.ataraxia-test-fixtures');
const ownerId = randomUUID();
const ownedPath = path.join(tempRoot, `executor-process-${ownerId}`);
const markerName = '.ataraxia-test-owner.json';
const workspaceRelativePath = path.join('project-a', 'sessions', 'session-smoke', 'workspace');
const projectRoot = path.join(ownedPath, 'projects');
const workspacePath = path.join(projectRoot, workspaceRelativePath);
let fixtureProcessSettled = true;
let evidence;

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function verifyNoLinks(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    const info = await lstat(target);
    assert.equal(info.isSymbolicLink(), false, `test-owned path contains a link: ${target}`);
    if (info.isDirectory()) await verifyNoLinks(target);
  }
}

async function runFixtureCommand(executable, args, cwd) {
  const child = spawn(executable, args, { cwd, shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  fixtureProcessSettled = false;
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
  const code = await new Promise((resolve, reject) => {
    child.once('error', (error) => { fixtureProcessSettled = true; reject(error); });
    child.once('close', (exitCode) => { fixtureProcessSettled = true; resolve(exitCode); });
  });
  assert.equal(code, 0, `synthetic git fixture setup failed (${code}): ${stderr}`);
}

async function cleanupOwnedFixture() {
  assert.equal(fixtureProcessSettled, true, 'fixture setup process must have terminated before cleanup');
  const tempRootReal = await realpath(tempRoot);
  const ownedReal = await realpath(ownedPath);
  assert.equal(isWithin(tempRootReal, ownedReal), true, 'owned path escaped the dedicated temp root');
  assert.equal(path.dirname(ownedReal), tempRootReal, 'owned path must be a direct child of the dedicated temp root');
  await verifyNoLinks(ownedReal);
  const marker = JSON.parse(await readFile(path.join(ownedReal, markerName), 'utf8'));
  assert.deepEqual(marker, { schema_version: 1, owner_id: ownerId });
  await rm(ownedReal, { recursive: true, force: false, maxRetries: 8, retryDelay: 150 });
}

let fixtureCreated = false;
try {
  await mkdir(tempRoot, { recursive: true });
  const rootInfo = await lstat(tempRoot);
  assert.equal(rootInfo.isDirectory() && !rootInfo.isSymbolicLink(), true, 'dedicated test temp root must be a real directory');
  await mkdir(ownedPath, { recursive: false });
  fixtureCreated = true;
  await writeFile(path.join(ownedPath, markerName), JSON.stringify({ schema_version: 1, owner_id: ownerId }), { flag: 'wx' });
  await mkdir(workspacePath, { recursive: true });
  await runFixtureCommand('git', ['init', '--quiet'], workspacePath);

  const configuration = JSON.parse(await readFile(path.join(repositoryRoot, 'configs', 'agent-harness.json'), 'utf8'));
  const workflowSettings = JSON.parse(await readFile(path.join(repositoryRoot, 'configs', 'workflow-settings.json'), 'utf8'));
  const roleContracts = JSON.parse(await readFile(path.join(repositoryRoot, 'configs', 'role-contracts.json'), 'utf8'));
  const executorOutputSchema = roleContracts.schemas.agent_executor_output;
  assert.ok(executorOutputSchema, 'the process integration smoke requires the production Executor output contract');
  const commandSettings = validateCommandPolicy(configuration);
  const rule = commandSettings.allowed_commands.find((candidate) => candidate.id === 'git_status');
  assert.ok(rule, 'the integration smoke requires the existing git_status policy');
  const task = await createTaskCommandApprovals({
    settings: commandSettings,
    task: { approved_command_ids: [], approved_command_policy_hashes: {} },
    commandIds: [rule.id],
    hashText: hashUtf8Sha256,
    saveTask: async () => {},
  });

  const fileSystem = createNodeFileSystemAdapter();
  const paths = createNodePathAdapter();
  const processResults = [];
  let modifiedBytesObservedBeforeFailure = false;
  const sessionPath = path.join(projectRoot, 'project-a', 'sessions', 'session-smoke');
  await writeFile(path.join(sessionPath, 'session.json'), JSON.stringify({
    artifact_type: 'session', id: 'session-smoke', task_file: 'session.task.json',
  }), 'utf8');
  const workspaceExecution = createWorkspaceExecutionApplication({
    resolveWorkspace: createSessionWorkspaceResolver({ root: projectRoot, fileSystem, paths }),
    workspaceChanges: createWorkspaceChangeAdapter({ fileSystem, paths, extractPdfText: createPdfTextExtractor(),
      extractEpubText: createEpubTextExtractor() }),
    workspaceMediaFilePort: createWorkspaceMediaFilePort({ paths,
      fileSystem: { realpath, lstat, readFile, listEntries: (directory) => fileSystem.listEntries(directory) },
      showOpenDialog: async () => { throw new Error('Synthetic smoke must not open a dialog.'); } }),
    workspaceSettings: configuration.workspace,
    commandSettings,
    testCommandRegex: createNodeCommandRegexMatcher(),
    hashText: hashUtf8Sha256,
    processRunner: {
      async run(command, cwd) {
        if (processResults.length === 1) {
          const modified = await readFile(path.join(cwd, 'existing.txt'), 'utf8');
          modifiedBytesObservedBeforeFailure = modified.includes('temporary modified content');
        }
        const result = await createNodeProcessRunner().run(command, cwd);
        processResults.push({ command_id: result.command_id, exit_code: result.exit_code, timed_out: result.timed_out });
        return result;
      },
    },
  });

  const roleOutputSchema = {
    type: 'object', required: ['result', 'role_text'],
    properties: { result: { type: 'string' }, role_text: { type: 'string', minLength: 1 } },
    additionalProperties: true,
  };
  const roles = [
    { id: 'core', purpose: 'Select work roles', output_schema: {
      ...structuredClone(roleOutputSchema),
      required: ['result', 'role_text', 'workflow'],
      properties: { ...structuredClone(roleOutputSchema.properties), workflow: { type: 'object',
        required: ['roles'], properties: { roles: { type: 'array' } } } },
    } },
    { id: 'executor', display_name: 'Executor', purpose: 'Apply a synthetic workspace change', output_schema: executorOutputSchema },
    { id: 'reporter', display_name: 'Reporter', purpose: 'Report verified process output', output_schema: {
      ...structuredClone(roleOutputSchema),
      required: ['result', 'role_text', 'response_text'],
      properties: { ...structuredClone(roleOutputSchema.properties), response_text: { type: 'string', minLength: 1 } },
    } },
  ];
  const taskDefinition = {
    ...task,
    name: 'session-smoke', goal: 'workspace recovery checkpoint', context: '', constraints: [], roles,
    working_directory: 'workspace',
    workflow: { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
      max_core_replans_per_query: 1, stages: [{ id: 'Core', role: 'core', default_next: 'Core', transitions: [{ next: 'Core' }], allowed_next_stages: ['Core'] }] },
  };
  let observedGitStatus = false;
  let referenceContextObserved = false;
  let pdfPageProvenanceObserved = false;
  let epubSectionProvenanceObserved = false;
  const originalBytes = Buffer.from('\uFEFForiginal\r\nsecond line\r\n', 'utf8');
  const executeRole = async ({ role, input }) => {
    if (role.id === 'core') return { result: 'one-step plan', role_text: 'Executorを実行', workflow: { roles: [
      { role: 'executor', display_name: '実行' },
    ] } };
    if (role.id === 'executor') {
      if (input.goal === 'workspace recovery checkpoint') {
        referenceContextObserved = typeof input.context === 'string'
          && input.context.includes('workspace recovery checkpoint must verify restored files');
        pdfPageProvenanceObserved = input.context.includes('docs/recovery.pdf:pages 1-1');
        epubSectionProvenanceObserved = input.context.includes('docs/recovery.epub')
          && input.context.includes('OPS/recovery.xhtml') && input.context.includes('source_sections');
      }
      return {
      result: 'synthetic change and status command', role_text: '合成workspaceを変更してgit statusを実行',
      file_changes: [{ path: 'synthetic.txt', action: 'create', base_hash: createHash('sha256').update(Buffer.alloc(0)).digest('hex'),
        operations: [{ op: 'replace', count: 0, lines: ['synthetic integration fixture'] }] },
        ...(input.goal === 'synthetic rollback verification' ? [{
          path: 'existing.txt', action: 'modify', base_hash: createHash('sha256').update(originalBytes).digest('hex'),
          operations: [{ op: 'replace', count: 0, lines: ['temporary modified content'] }],
        }] : [])],
      commands: [{ command_id: 'git_status', arguments: ['status', '--short'] }],
      };
    }
    if (role.id === 'reporter') return { result: 'verified', role_text: '処理を確認', response_text: 'Executorの差分適用後に許可済みgit statusが成功しました。' };
    throw new Error(`Unexpected role: ${role.id}`);
  };
  await mkdir(path.join(workspacePath, 'docs'), { recursive: true });
  const recoveryPdf = makeSyntheticPdf(['workspace recovery checkpoint must verify restored files']);
  await writeFile(path.join(workspacePath, 'docs', 'recovery.pdf'), Buffer.concat([recoveryPdf, Buffer.from(`\n%${'x'.repeat(9000)}`, 'ascii')]));
  const recoveryEpub = makeSyntheticEpub({ chapters: {
    'OPS/recovery.xhtml': '<h1>Recovery</h1><p>workspace recovery checkpoint must verify restored files</p>',
  } });
  await writeFile(path.join(workspacePath, 'docs', 'recovery.epub'), recoveryEpub);
  await writeFile(path.join(sessionPath, 'session.task.json'), JSON.stringify(taskDefinition), 'utf8');
  const sessionExecutionStore = createSessionExecutionStore({ root: projectRoot, fileSystem, paths });
  const executeWorkflow = createSessionWorkflowApplication({
    sessionExecutionStore,
    executeRole,
    maxWorkflowRoles: workflowSettings.max_workflow_roles,
    hashText: hashUtf8Sha256,
    createRequestId: () => ownerId.replaceAll('-', '').slice(0, 32),
    now: () => new Date(),
    ...workspaceExecution,
  });
  const outcome = await executeWorkflow({ projectName: 'project-a', sessionId: 'session-smoke',
    request: 'workspace recovery checkpoint', config: {} });
  const persisted = await createSessionExecutionStore({ root: projectRoot, fileSystem, paths })
    .getExecutionData('project-a', 'session-smoke');

  const executorEntry = outcome.state.history.find((entry) => entry.role === 'executor');
  assert.equal(outcome.response_text, 'Executorの差分適用後に許可済みgit statusが成功しました。');
  assert.equal(executorEntry?.status, 'complete');
  assert.equal(referenceContextObserved, true, 'PDF.js text extracted from an owned synthetic PDF must reach the Executor input');
  assert.equal(pdfPageProvenanceObserved, true, 'the PDF page number must survive extraction, chunking, and context formatting');
  assert.equal(epubSectionProvenanceObserved, true, 'the EPUB spine member must survive extraction, chunking, and context formatting');
  assert.deepEqual(executorEntry?.files_changed, ['synthetic.txt']);
  assert.equal(executorEntry?.commands_run?.[0]?.command_id, 'git_status');
  assert.equal(executorEntry?.commands_run?.[0]?.exit_code, 0);
  assert.equal(executorEntry?.commands_run?.[0]?.timed_out, false);
  observedGitStatus = executorEntry.commands_run[0].stdout.includes('synthetic.txt');
  assert.equal(observedGitStatus, true, 'git status must observe the file created through validated Executor changes');
  assert.equal(await fileSystem.inspectPath(path.join(workspacePath, '.ataraxia-run-journal.json')), null);
  assert.equal(await fileSystem.inspectPath(path.join(workspacePath, 'synthetic.txt')) !== null, true);
  assert.equal(persisted.state.phase, 'Complete');
  assert.equal(persisted.state.history.find((entry) => entry.role === 'executor')?.status, 'complete');

  const failureSessionId = 'session-failure';
  const failureSessionPath = path.join(projectRoot, 'project-a', 'sessions', failureSessionId);
  const failureWorkspacePath = path.join(failureSessionPath, 'workspace');
  await mkdir(failureWorkspacePath, { recursive: true });
  await writeFile(path.join(failureSessionPath, 'session.json'), JSON.stringify({
    artifact_type: 'session', id: failureSessionId, task_file: 'session.task.json',
  }), 'utf8');
  await writeFile(path.join(failureSessionPath, 'session.task.json'), JSON.stringify({
    ...structuredClone(taskDefinition), name: failureSessionId, goal: 'synthetic rollback verification',
  }), 'utf8');
  await writeFile(path.join(failureWorkspacePath, 'existing.txt'), originalBytes);
  // This invalid .git file prevents Git from discovering the parent repository.
  await writeFile(path.join(failureWorkspacePath, '.git'), 'synthetic-invalid-git-marker', 'utf8');
  await assert.rejects(executeWorkflow({ projectName: 'project-a', sessionId: failureSessionId,
    request: 'synthetic rollback verification', config: {} }), { code: 'PROCESS_EXIT_UNSUCCESSFUL' });
  const failedPersisted = await createSessionExecutionStore({ root: projectRoot, fileSystem, paths })
    .getExecutionData('project-a', failureSessionId);
  assert.equal(failedPersisted.state.history.at(-1)?.role, 'executor');
  assert.equal(failedPersisted.state.history.at(-1)?.status, 'failed');
  assert.equal(failedPersisted.state.history.at(-1)?.error_code, 'PROCESS_EXIT_UNSUCCESSFUL');
  assert.equal(processResults.length, 2);
  assert.equal(processResults[0].exit_code, 0);
  assert.equal(processResults[1].exit_code !== 0, true);
  assert.equal(modifiedBytesObservedBeforeFailure, true, 'the failed command must follow a real file modification');
  assert.equal(await fileSystem.inspectPath(path.join(failureWorkspacePath, 'synthetic.txt')), null);
  assert.deepEqual(await readFile(path.join(failureWorkspacePath, 'existing.txt')), originalBytes,
    'failed command must restore the original bytes of modified files');
  assert.equal(await fileSystem.inspectPath(path.join(failureWorkspacePath, '.ataraxia-run-journal.json')), null);

  evidence = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    result: 'pass',
    platform: process.platform,
    node: process.versions.node,
    flow: 'Fake RoleのCore計画→PDF.jsとfast-xml-parserを使った合成PDF/EPUB検索→Executor出力検証→合成Workspace差分の適用→承認済みshell:false Process→Reporter→Session task/stateの永続保存と再読込',
    workspace_reference_delivered_to_executor: referenceContextObserved,
    pdf_page_provenance_observed: pdfPageProvenanceObserved,
    epub_section_provenance_observed: epubSectionProvenanceObserved,
    command_id: 'git_status',
    command_exit_code: executorEntry.commands_run[0].exit_code,
    command_timed_out: executorEntry.commands_run[0].timed_out,
    shell: false,
    process_observed_synthetic_change: observedGitStatus,
    workflow_terminal_state: persisted.state.phase,
    executor_stage_completed: executorEntry.status === 'complete',
    workspace_journal_finalized: await fileSystem.inspectPath(path.join(workspacePath, '.ataraxia-run-journal.json')) === null,
    response_persisted: persisted.state.history.some((entry) => entry.role === 'reporter' && entry.status === 'complete'),
    failed_process_marked_failed: failedPersisted.state.history.at(-1)?.status === 'failed'
      && failedPersisted.state.history.at(-1)?.error_code === 'PROCESS_EXIT_UNSUCCESSFUL',
    failed_process_exit_code: processResults[1].exit_code,
    failed_process_timed_out: processResults[1].timed_out,
    failed_process_modified_bytes_observed: modifiedBytesObservedBeforeFailure,
    failed_process_original_bytes_restored: (await readFile(path.join(failureWorkspacePath, 'existing.txt'))).equals(originalBytes),
    failed_process_workspace_rolled_back: await fileSystem.inspectPath(path.join(failureWorkspacePath, 'synthetic.txt')) === null
      && (await readFile(path.join(failureWorkspacePath, 'existing.txt'))).equals(originalBytes)
      && await fileSystem.inspectPath(path.join(failureWorkspacePath, '.ataraxia-run-journal.json')) === null,
  };
} finally {
  if (fixtureCreated) await cleanupOwnedFixture();
}

assert.ok(evidence, 'integration evidence must be produced only after the workflow and owned fixture cleanup succeed');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
await mkdir(evidenceDirectory, { recursive: true });
const evidencePath = path.join(evidenceDirectory, `executor-process-smoke-${new Date().toISOString().replaceAll(':', '-')}-${ownerId.replaceAll('-', '')}.json`);
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({ ...evidence, evidence: evidencePath, temporary_data_cleanup: true }));
