import assert from 'node:assert/strict';
import { createMcpOAuthLoopbackListener } from '../src/platform/mcp-oauth-loopback-listener.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const listener = createMcpOAuthLoopbackListener();
const ownerId = randomUUID();
const result = { schemaVersion: 1, generatedAt: new Date().toISOString(), platform: process.platform,
  operation: '127.0.0.1だけで待受けるOAuth callback listenerのsingle-use経路を検証する',
  observed: { started: false, boundToLoopback: false, callbackReceived: false, replayRejected: false, stopped: false },
  passed: false };
let binding;
try {
  binding = await listener.start({ serverId: 'smoke', host: '127.0.0.1', path: '/oauth/callback', lifetimeMs: 30_000 });
  result.observed.started = true;
  const redirect = new URL(binding.redirectUri);
  result.observed.boundToLoopback = redirect.hostname === '127.0.0.1' && Number(redirect.port) > 1024
    && redirect.pathname === '/oauth/callback';
  assert.equal(result.observed.boundToLoopback, true);
  const callbackPromise = listener.wait(binding.handle, { timeoutMs: 5000 });
  const callbackOutcome = callbackPromise.then((url) => ({ url }), (error) => ({ error: error?.code ?? error?.name ?? 'Error' }));
  const first = await fetch(`${binding.redirectUri}?code=synthetic&state=synthetic-state`, { redirect: 'manual' });
  const callbackResult = await callbackOutcome;
  result.observed.callbackStatus = first.status;
  result.observed.callbackReceived = first.status === 200 && callbackResult.url === `${binding.redirectUri}?code=synthetic&state=synthetic-state`;
  if (callbackResult.error) result.observed.callbackError = callbackResult.error;
  const replay = await fetch(`${binding.redirectUri}?code=replay&state=synthetic-state`, { redirect: 'manual' });
  result.observed.replayRejected = replay.status === 410;
  result.passed = result.observed.started && result.observed.boundToLoopback
    && result.observed.callbackReceived && result.observed.replayRejected
    && result.observed.callbackStatus === 200;
} catch (error) {
  result.failure = { name: error?.name ?? 'Error', code: error?.code ?? '',
    causeCode: error?.cause?.code ?? '', message: String(error?.message ?? '').slice(0, 240) };
} finally {
  if (binding) {
    try { await listener.stop(binding.handle); result.observed.stopped = true; }
    catch { result.observed.stopped = false; }
  }
  result.passed = result.passed && result.observed.stopped;
  await mkdir(evidenceDirectory, { recursive: true });
  const evidencePath = path.join(evidenceDirectory, `mcp-oauth-loopback-smoke-${result.generatedAt.replaceAll(':', '-')}-${ownerId}.json`);
  await writeFile(evidencePath, `${JSON.stringify(result, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  process.stdout.write(`${result.passed ? 'PASS' : 'FAIL'}: ${JSON.stringify(result)}\nEvidence: ${evidencePath}\n`);
}
if (!result.passed) process.exitCode = 1;
