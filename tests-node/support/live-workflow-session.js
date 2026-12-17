import { readFile } from 'node:fs/promises';
import path from 'node:path';

export function summarizeLiveWorkflowError(error) {
  const name = ['Error', 'TypeError', 'RangeError', 'SyntaxError', 'AbortError'].includes(error?.name)
    ? error.name : 'UnknownError';
  const code = typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code)
    ? error.code : 'LIVE_WORKFLOW_FAILED';
  const locations = typeof error?.stack === 'string'
    ? [...error.stack.matchAll(/\/(src\/[a-zA-Z0-9_/-]+\.js:\d+:\d+)/gu)].map((match) => match[1]).slice(0, 6) : [];
  const schemaError = typeof error?.message === 'string' && error.message.match(
    /^(\$(?:\.[A-Za-z_][A-Za-z_0-9-]{0,63}|\[\d{1,6}\]){0,20}): (required property is missing|additional property is not allowed|expected (?:object|array|string|boolean|integer|number|null)|value is not in enum|string does not match pattern|string exceeds maxLength|string is shorter than minLength|array is shorter than minItems|array exceeds maxItems)$/u);
  return { name, code, locations, ...(schemaError ? { schema: { path: schemaError[1], reason: schemaError[2] } } : {}) };
}

export function classifyLivePatchFailure(error) {
  if (error?.code !== 'WORKSPACE_PATCH_INVALID') return null;
  const reasons = {
    'Workspace diff operation count is invalid.': 'operation_count',
    'Whole-file replacement must be the only operation and include lines.': 'replacement_invalid',
    'Workspace diff operation lines are invalid.': 'lines_invalid',
    'Workspace retain operation is invalid.': 'retain_invalid',
    'Workspace delete operation is invalid.': 'delete_invalid',
    'Workspace diff delete lines do not match the current file.': 'delete_mismatch',
    'Workspace insert operation is invalid.': 'insert_invalid',
    'Workspace diff operation is unsupported.': 'operation_unsupported',
    'Workspace diff must consume the complete base file.': 'base_not_consumed',
  };
  return Object.hasOwn(reasons, error.message) ? reasons[error.message] : null;
}

export async function loadLiveWorkflowSession(userDataRoot, projectName, sessionId, read = readFile) {
  const directory = path.join(userDataRoot, 'projects', projectName, 'sessions', sessionId);
  const readJson = async (name) => JSON.parse((await read(path.join(directory, name), 'utf8')).replace(/^\uFEFF/u, ''));
  const metadata = await readJson('session.json');
  if (typeof metadata.task_file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\.task\.json$/iu.test(metadata.task_file)) {
    throw Object.assign(new Error('Invalid session task file.'), { code: 'SESSION_TASK_FILE_INVALID' });
  }
  const task = await readJson(metadata.task_file);
  let state = null;
  try { state = await readJson('state.json'); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
  return { task, state, workspaceDirectory: path.join(directory, 'workspace') };
}
