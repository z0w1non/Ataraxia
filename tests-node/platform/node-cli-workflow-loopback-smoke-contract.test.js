import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const packagePath = new URL('../../package.json', import.meta.url);
const runnerPath = new URL('../run-smoke-and-prune.js', import.meta.url);
const evidencePath = new URL('../../src/domain/evidence-retention.js', import.meta.url);
const workflowPath = new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url);
const smokePath = new URL('../run-node-cli-workflow-loopback-smoke.js', import.meta.url);
const wrapperPath = new URL('../run-smoke-and-prune.js', import.meta.url);

test('Node CLI Workflow loopback smoke is isolated, bounded, and repeated in platform CI', async () => {
  const [manifest, runner, retention, workflow, smoke, wrapper] = await Promise.all([
    readFile(packagePath, 'utf8').then(JSON.parse), readFile(runnerPath, 'utf8'),
    readFile(evidencePath, 'utf8'), readFile(workflowPath, 'utf8'), readFile(smokePath, 'utf8'), readFile(wrapperPath, 'utf8'),
  ]);
  assert.equal(manifest.scripts['smoke:node-cli-workflow-loopback'],
    'node tests-node/run-smoke-and-prune.js run-node-cli-workflow-loopback-smoke.js');
  assert.match(runner, /'run-node-cli-workflow-loopback-smoke\.js'/u);
  assert.match(retention, /\^node-cli-workflow-loopback-\.\+\\\.json\$/u);
  assert.match(workflow, /- name: Run Node CLI Workflow loopback integration\s+if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' \}\}\s+run: npm run smoke:node-cli-workflow-loopback\s+timeout-minutes:\s*1/u);
  assert.match(smoke, /listen\(0,\s*'127\.0\.0\.1'/u);
  assert.match(smoke, /scripts',\s*'ataraxia-cli\.js'/u);
  assert.match(smoke, /'run'/u);
  assert.match(smoke, /'history'/u);
  assert.match(smoke, /failedTurnRecovery/u, 'loopback smoke must summarize the end-to-end failed-turn recovery path');
  assert.match(smoke, /Verifier/u, 'failure fixture must reach verifier validation');
  assert.match(smoke, /requestRetained/u, 'failure fixture must prove the retryable request remains saved');
  assert.match(smoke, /explicitAttachmentWorkflow/u, 'loopback smoke must execute explicit attachments through the composed Node runtime');
  assert.match(smoke, /config\.json/u, 'loopback runtime fixture must use the integrated configuration');
  assert.match(smoke, /getMaxWorkflowRoles:\s*async\s*\(\)\s*=>\s*maxWorkflowRoles/u,
    'loopback smoke must inject the role limit into the live runtime');
  assert.match(smoke, /maxWorkflowRoles\s*=\s*1[\s\S]*maxWorkflowRoles\s*=\s*2/u,
    'loopback smoke must change the role limit before retrying');
  assert.match(smoke, /workflowSettingsReloaded/u, 'loopback smoke must summarize the role-limit retry');
  assert.match(smoke, /roleLimitApiRequests/u, 'loopback smoke must prove rejection and retry at the changed role limit');
  assert.match(smoke, /attachmentRequestsChecked/u, 'loopback smoke must inspect actual Researcher and Reporter HTTP requests');
  assert.match(smoke, /OPS\/guide\.xhtml/u, 'loopback smoke must audit ePUB section provenance');
  assert.match(smoke, /source_pages/u, 'loopback smoke must audit PDF page provenance');
  assert.match(smoke, /reporter/u);
  assert.match(smoke, /if \(roleId === 'session_namer'\) return \{ result:/u);
  assert.match(smoke, /'session_namer', 'core', 'researcher', 'reporter', 'session_namer', 'core', 'researcher', 'reporter'/u);
  assert.match(smoke, /authorization_header_present/u);
  assert.match(smoke, /content-length/u);
  assert.match(wrapper, /NODE_CLI_WORKFLOW_SMOKE_TIMEOUT_MS\s*=\s*15_000/u);
  assert.match(wrapper, /run-node-cli-workflow-loopback-smoke\.js'\s*\?\s*NODE_CLI_WORKFLOW_SMOKE_TIMEOUT_MS/u);
  assert.match(smoke, /last_command_stderr_present/u);
  assert.match(smoke, /cli_failure_message/u, 'loopback failure evidence must preserve the bounded, path-redacted error message');
  assert.match(smoke, /response_schema_diagnostics/u, 'loopback evidence must compare each synthetic response with the request schema');
  assert.doesNotMatch(smoke, /last_command_stderr_first_line/u);
  assert.doesNotMatch(smoke, /request_body:\s*body|conversation_body:/u);
});
