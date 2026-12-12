import { Worker } from 'node:worker_threads';

const workerSource = `
  const { parentPort, workerData } = require('node:worker_threads');
  try { parentPort.postMessage({ matched: new RegExp(workerData.pattern).test(workerData.input) }); }
  catch { parentPort.postMessage({ error: true }); }
`;

function matcherError(code, message) {
  return Object.assign(new TypeError(message), { code });
}

export function createNodeCommandRegexMatcher({ timeoutMs = 1000 } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 1000) {
    throw new RangeError('Command regex timeout must be from 1 to 1000 milliseconds.');
  }
  return function testCommandRegex(pattern, input) {
    if (typeof pattern !== 'string' || typeof input !== 'string') throw new TypeError('Command regex inputs must be strings.');
    return new Promise((resolve, reject) => {
      let worker;
      try { worker = new Worker(workerSource, { eval: true, workerData: { pattern, input } }); }
      catch { reject(matcherError('COMMAND_POLICY_INVALID', 'Command allowlist regular expression worker could not start.')); return; }
      let completed = false;
      const terminate = () => { void worker.terminate(); };
      const timer = setTimeout(() => {
        completed = true;
        terminate();
        reject(matcherError('COMMAND_POLICY_REGEX_TIMEOUT', 'Command allowlist regular expression exceeded its time limit.'));
      }, timeoutMs);
      worker.once('message', (message) => {
        if (completed) return;
        completed = true;
        clearTimeout(timer);
        terminate();
        if (message?.error) reject(matcherError('COMMAND_POLICY_INVALID', 'Command allowlist regular expression failed.'));
        else resolve(Boolean(message?.matched));
      });
      worker.once('error', () => {
        if (completed) return;
        completed = true;
        clearTimeout(timer);
        terminate();
        reject(matcherError('COMMAND_POLICY_INVALID', 'Command allowlist regular expression failed.'));
      });
      worker.once('exit', () => {
        if (completed) return;
        completed = true;
        clearTimeout(timer);
        reject(matcherError('COMMAND_POLICY_INVALID', 'Command allowlist regular expression worker stopped unexpectedly.'));
      });
    });
  };
}
