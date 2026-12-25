import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import process from 'node:process';
import { classifyKoboldCppPortOwnership, createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';

// Explicit Windows integration check. It only reads netstat output and never
// creates a listener, connects to a port, starts a model, or stops a process.
if (process.argv.length !== 3 || process.argv[2] !== '--read-only') {
  throw new Error('Run explicitly with --read-only.');
}
if (process.platform !== 'win32') throw new Error('Windows is required.');

let output, executionError;
const inspect = createKoboldCppPortOwnershipInspector({ run(executable, args, options, callback) {
  return execFile(executable, args, options, (error, stdout) => {
    executionError = error;
    if (Buffer.isBuffer(stdout)) {
      try { output = new TextDecoder('utf-8', { fatal: true }).decode(stdout); }
      catch { output = new TextDecoder('shift_jis', { fatal: true }).decode(stdout); }
    } else output = stdout;
    callback(error, stdout);
  });
} });
const status = await inspect({ port: 65535 });
if (executionError) throw Object.assign(new Error('Read-only netstat execution failed.'), { code: executionError.code });
assert.ok(['unbound', 'foreign'].includes(status), 'The OS output must be classifiable.');
assert.equal(typeof output, 'string');

// Exercise PID matching with an existing listener only when one is present.
// This is a parser check against a captured listing, not an ownership claim.
let matched = false;
for (const line of output.split(/\r?\n/u)) {
  const row = /^\s*TCP\s+(?:127\.0\.0\.1|0\.0\.0\.0|\[::\]):(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/iu.exec(line);
  if (!row) continue;
  const port = Number(row[1]), pid = Number(row[2]);
  if (classifyKoboldCppPortOwnership(output, port, pid) !== 'owned') continue;
  assert.equal(classifyKoboldCppPortOwnership(output, port), 'foreign');
  matched = true;
  break;
}
process.stdout.write(JSON.stringify({ platform: process.platform, probe: status, existingListenerPidMatch: matched }) + '\n');
