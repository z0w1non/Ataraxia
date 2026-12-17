import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const [html, styles] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
]);
const domain = await readFile(new URL('../../src/domain/request-queue.js', import.meta.url), 'utf8');
function includesPattern(text, pattern, message) { assert.ok(pattern.test(text), message); }

test('Composer queue UI exposes per-session add, edit, remove, and FIFO dispatch operations', () => {
  includesPattern(renderer, /createRequestQueueApplication/u, 'Renderer must compose the request queue application.');
  includesPattern(renderer, /requestQueueApplication\.enqueue/u, 'The Composer must enqueue requests.');
  includesPattern(renderer, /requestQueueApplication\.update/u, 'The queue must support editing.');
  includesPattern(renderer, /requestQueueApplication\.remove/u, 'The queue must support removal.');
  includesPattern(renderer, /requestQueueApplication\.resolveDispatch/u, 'Completion must verify dispatch conditions.');
  includesPattern(renderer, /requestQueueApplication\.dequeueAfterSuccessfulRun/u, 'Queued entries must be removed only after success.');
  includesPattern(renderer, /connectDialogFocusReturn\(requestQueueEditDialog,\s*\(\)\s*=>\s*conversationRequest\)/u,
    'Closing the queue editor must return focus to the Composer even when submit is temporarily disabled.');
  includesPattern(html, /id="request-queue-list"/u, 'The queue list must be present.');
  includesPattern(html, /id="request-queue-edit-dialog"/u, 'The edit dialog must be present.');
  includesPattern(html, /id="request-queue-edit-form"/u, 'The edit form must be present.');
  includesPattern(styles, /#request-queue-panel\[hidden\]\s*\{\s*display:\s*none;/u, 'The empty queue panel must honor its hidden state.');
  includesPattern(renderer, /newId:\s*\(\)\s*=>\s*window\.crypto\.randomUUID\(\)/u, 'Renderer composition must supply a browser-native identifier provider.');
  includesPattern(renderer, /now:\s*\(\)\s*=>\s*new Date\(\)/u, 'Renderer composition must supply a clock provider.');
  assert.ok(!/from\s+['"]node:/u.test(domain), 'The queue Domain must not import Node-only modules.');
});

test('Running workflows keep only the request composer and queue controls available', () => {
  includesPattern(renderer, /conversationRequest\.disabled = false/u, 'The active Composer must accept the next request.');
  includesPattern(renderer, /conversationSubmit\.disabled = false/u, 'The queue action must stay enabled when capacity allows.');
  includesPattern(renderer, /mediaToolsFieldset\.disabled = true/u, 'Media processing must remain disabled during workflow execution.');
  includesPattern(renderer, /commandApprovalList\.disabled = true/u, 'Command approvals must remain disabled during workflow execution.');
});

test('Successful completion protects a new draft and only then schedules an eligible queued request', () => {
  includesPattern(renderer, /queuedItemId/u, 'Dispatch must track the queued item identity.');
  includesPattern(renderer, /queueMicrotask\(/u, 'Dispatch must start after releasing the active workflow state.');
  includesPattern(renderer, /draft:\s*conversationRequest\.value/u, 'Dispatch must preserve a new unsent draft.');
  includesPattern(renderer, /selectedSessionId:\s*selectedSession\?\.id/u, 'Dispatch must verify the selected session.');
});

test('GUI smoke waits for the queue editor focus-return transition before continuing', async () => {
  const smoke = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  includesPattern(smoke, /queueEditFocusReturned/u, 'The GUI acceptance gate must record the focus return.');
  includesPattern(smoke, /queueEditFocusDeadline\s*=\s*Date\.now\(\)\s*\+\s*5000/u,
    'The GUI smoke must bound the focus-return wait.');
  includesPattern(smoke, /while\s*\(Date\.now\(\)\s*<\s*queueEditFocusDeadline\s*&&\s*document\.activeElement\s*!==\s*input\)/u,
    'The GUI smoke must wait for the asynchronous focus-return transition before opening another dialog.');
});

test('Queue editor retains the selected Session identity separately from the queued item identity', () => {
  includesPattern(renderer, /editingQueuedRequest\s*=\s*\{\s*projectName:\s*selectedSession\.projectName,\s*sessionId:\s*selectedSession\.id,\s*id:\s*queued\.id\s*\}/u,
    'Editing must carry projectName, sessionId, and queue item id as separate identities.');
});

test('GUI smoke opens and cancels the queue editor to cover its cancel operation', async () => {
  const smoke = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  includesPattern(smoke, /queueEditCancelButton\?\.click\(\)/u,
    'The real GUI smoke must exercise the queue editor cancel button.');
  includesPattern(smoke, /queueEditCancelled/u,
    'The GUI acceptance gate must verify that cancelling closes the editor.');
});

test('Successful workflow delays automatic queue dispatch while a project deletion dialog is pending', () => {
  includesPattern(renderer, /pendingProjectDialog:\s*projectDeleteDialog\.open/u,
    'Automatic dispatch must honor the active project deletion dialog state.');
});

test('Windows GUI smoke completes one request and verifies its queued successor runs automatically', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  includesPattern(main, /requestQueueAutoDispatchGate/u,
    'The GUI smoke must hold the active workflow while adding a successor request.');
  includesPattern(main, /Synthetic automatically dispatched request/u,
    'The GUI smoke must identify the successor that must execute.');
  includesPattern(main, /checks\.requestQueueAutoDispatch\s*=\s*requestQueueAutoDispatchResult === true/u,
    'Automatic queue execution must be part of the GUI smoke acceptance gate.');
  includesPattern(main, /requestQueueAutoDispatch:\s*checks\.requestQueueAutoDispatch/u,
    'The GUI acceptance result must report the automatic dispatch outcome.');
});

test('順番待ちの実GUIは別セッションへの切替と両回答の画面表示・順序を検証する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = main.slice(main.indexOf('const requestQueueAutoDispatchGate'), main.indexOf('const mediaSessionSwitchGate'));
  for (const marker of ['queueHiddenInOtherSession', 'queueRestoredOnReturn', 'triggerAnswerRendered',
    'queuedAnswerRendered', 'savedOrderVerified', 'pendingClosePrevented']) assert.ok(flow.includes(marker), marker);
  assert.match(flow, /data-entry-kind="assistant_report"/u);
  assert.match(flow, /requestQueueAutoDispatchResult[\s\S]{0,1200}queuedAnswerRendered/u);
});
