import { createHash } from 'node:crypto';
import { Worker } from 'node:worker_threads';

const commandIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const maximumRules = 256;
const maximumTaskCommands = 64;
const maximumArguments = 64;
const maximumArgumentLength = 4096;
const regexTimeoutMs = 1000;
const regexWorkerSource = `
  const { parentPort, workerData } = require('node:worker_threads');
  try { parentPort.postMessage({ matched: new RegExp(workerData.pattern).test(workerData.input) }); }
  catch { parentPort.postMessage({ error: true }); }
`;

function invalid(code, message) {
  return Object.assign(new TypeError(message), { code });
}

export function getCommandPolicyFingerprint(rule) {
  const canonical = {
    id: rule.id,
    executable: rule.executable,
    arguments_regex: rule.arguments_regex,
    timeout_seconds: rule.timeout_seconds,
  };
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

function validateRule(rule, ids) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)
      || typeof rule.id !== 'string' || !commandIdPattern.test(rule.id) || ids.has(rule.id)
      || typeof rule.executable !== 'string' || !rule.executable.trim() || rule.executable.length > 256
      || /[\x00-\x1f\x7f]/.test(rule.executable)
      || typeof rule.arguments_regex !== 'string' || rule.arguments_regex.length > 2048
      || !rule.arguments_regex.startsWith('^') || !rule.arguments_regex.endsWith('$')
      || !Number.isSafeInteger(rule.timeout_seconds) || rule.timeout_seconds < 1 || rule.timeout_seconds > 3600) {
    throw invalid('COMMAND_POLICY_INVALID', 'Command allowlist rule has invalid fields.');
  }
  try { new RegExp(rule.arguments_regex); }
  catch { throw invalid('COMMAND_POLICY_INVALID', 'Command allowlist regular expression is invalid.'); }
  ids.add(rule.id);
  return { id: rule.id, executable: rule.executable, arguments_regex: rule.arguments_regex, timeout_seconds: rule.timeout_seconds };
}

export function validateCommandPolicy(settings) {
  if (!settings || typeof settings !== 'object' || !Array.isArray(settings.allowed_commands)
      || settings.allowed_commands.length > maximumRules) {
    throw invalid('COMMAND_POLICY_INVALID', 'Command allowlist must be an array of at most 256 rules.');
  }
  const ids = new Set();
  return { ...structuredClone(settings), allowed_commands: settings.allowed_commands.map((rule) => validateRule(rule, ids)) };
}

export function getTaskApprovedCommandIds(settings, task) {
  const policy = validateCommandPolicy(settings);
  const ids = task?.approved_command_ids ?? [];
  const hashes = task?.approved_command_policy_hashes ?? {};
  if (!Array.isArray(ids) || ids.length > maximumTaskCommands
      || ids.some((id) => typeof id !== 'string' || !commandIdPattern.test(id))
      || new Set(ids).size !== ids.length
      || hashes === null || typeof hashes !== 'object' || Array.isArray(hashes)) {
    throw invalid('COMMAND_APPROVAL_INVALID', 'Task command approvals have an invalid shape.');
  }
  for (const id of ids) {
    const rule = policy.allowed_commands.find((item) => item.id === id);
    if (!rule) throw invalid('COMMAND_APPROVAL_INVALID', 'Task approval references a command outside the current policy.');
    if (typeof hashes[id] !== 'string' || hashes[id] !== getCommandPolicyFingerprint(rule)) {
      throw invalid('COMMAND_APPROVAL_STALE', 'Task command approval is stale and must be reviewed again.');
    }
  }
  return [...ids];
}

export async function createTaskCommandApprovals({ settings, task, commandIds, saveTask } = {}) {
  if (!task || typeof task !== 'object' || Array.isArray(task) || typeof saveTask !== 'function') {
    throw new TypeError('Command approval update requires a task and save port.');
  }
  const policy = validateCommandPolicy(settings);
  if (!Array.isArray(commandIds) || commandIds.length > maximumTaskCommands
      || commandIds.some((id) => typeof id !== 'string' || !commandIdPattern.test(id))
      || new Set(commandIds).size !== commandIds.length) {
    throw invalid('COMMAND_APPROVAL_INVALID', 'Command approval selection must contain unique valid IDs.');
  }
  const hashes = {};
  for (const id of commandIds) {
    const rule = policy.allowed_commands.find((item) => item.id === id);
    if (!rule) throw invalid('COMMAND_APPROVAL_INVALID', 'Cannot approve a command outside the current global policy.');
    hashes[id] = getCommandPolicyFingerprint(rule);
  }
  const candidate = { ...structuredClone(task), approved_command_ids: [...commandIds], approved_command_policy_hashes: hashes };
  getTaskApprovedCommandIds(policy, candidate);
  await saveTask(candidate);
  return candidate;
}

function quoteWindowsArgument(argument) {
  if (!/[\s"]/.test(argument)) return argument;
  let result = '"';
  let slashes = 0;
  for (const character of argument) {
    if (character === '\\') { slashes += 1; continue; }
    if (character === '"') { result += '\\'.repeat(slashes * 2 + 1) + '"'; slashes = 0; continue; }
    if (slashes) { result += '\\'.repeat(slashes); slashes = 0; }
    result += character;
  }
  if (slashes) result += '\\'.repeat(slashes * 2);
  return `${result}"`;
}

function testPatternWithTimeout(pattern, input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(regexWorkerSource, { eval: true, workerData: { pattern, input } });
    let completed = false;
    const timer = setTimeout(() => {
      completed = true;
      void worker.terminate();
      reject(invalid('COMMAND_POLICY_REGEX_TIMEOUT', 'Command allowlist regular expression exceeded its time limit.'));
    }, regexTimeoutMs);
    worker.once('message', (message) => {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      void worker.terminate();
      if (message?.error) reject(invalid('COMMAND_POLICY_INVALID', 'Command allowlist regular expression failed.'));
      else resolve(Boolean(message?.matched));
    });
    worker.once('error', (error) => {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      void worker.terminate();
      reject(invalid('COMMAND_POLICY_INVALID', 'Command allowlist regular expression failed.'));
    });
    worker.once('exit', () => {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      reject(invalid('COMMAND_POLICY_INVALID', 'Command allowlist regular expression worker stopped unexpectedly.'));
    });
  });
}

async function resolveCommand(settings, task, command, requireTaskApproval) {
  if (!command || typeof command !== 'object' || Array.isArray(command)
      || typeof command.command_id !== 'string' || !Array.isArray(command.arguments)) {
    throw invalid('COMMAND_ARGUMENT_INVALID', 'Command must include a command ID and argument array.');
  }
  const policy = validateCommandPolicy(settings);
  const rule = policy.allowed_commands.find((item) => item.id === command.command_id);
  if (!rule) throw invalid('COMMAND_NOT_ALLOWLISTED', 'Requested command is not in the current allowlist.');
  if (requireTaskApproval) {
    const approved = getTaskApprovedCommandIds(policy, task);
    if (!approved.includes(rule.id)) throw invalid('COMMAND_NOT_APPROVED', 'Requested command is not approved for this task.');
  }
  const args = command.arguments;
  if (args.length > maximumArguments || args.some((arg) => typeof arg !== 'string'
      || arg.length > maximumArgumentLength || /[\x00\r\n]/.test(arg))) {
    throw invalid('COMMAND_ARGUMENT_INVALID', 'Command arguments must be bounded strings without line breaks or control terminators.');
  }
  const argumentText = args.map(quoteWindowsArgument).join(' ');
  if (!await testPatternWithTimeout(rule.arguments_regex, argumentText)) {
    throw invalid('COMMAND_NOT_ALLOWLISTED', 'Command arguments do not match the allowlist rule.');
  }
  return { id: rule.id, executable: rule.executable, arguments: [...args], timeout_seconds: rule.timeout_seconds };
}

export function resolveAllowlistedCommand(settings, command) {
  return resolveCommand(settings, undefined, command, false);
}

export function resolveAllowedCommand(settings, task, command) {
  return resolveCommand(settings, task, command, true);
}
