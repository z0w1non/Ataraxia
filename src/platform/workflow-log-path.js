import path from 'node:path';

function getWorkflowLogCandidatesForPlatform({ platform, env = {}, homeDirectory, userDataRoot } = {}) {
  if (typeof platform !== 'string' || typeof homeDirectory !== 'string' || !homeDirectory) {
    throw new TypeError('Workflow log platform and home directory are required.');
  }
  let root = userDataRoot;
  if (typeof root !== 'string' || !root) {
    if (platform === 'win32') root = path.join(env.LOCALAPPDATA || path.join(homeDirectory, 'AppData', 'Local'), 'Ataraxia');
    else if (platform === 'darwin') root = path.join(homeDirectory, 'Library', 'Application Support', 'Ataraxia');
    else root = path.join(env.XDG_CONFIG_HOME || path.join(homeDirectory, '.config'), 'Ataraxia');
  }
  const current = path.join(root, 'logs', 'ataraxia-startup.jsonl');
  if (platform !== 'win32') return [current];
  return [current, path.join(root, 'logs', 'gui-workflow-debug.jsonl')];
}

export function getWorkflowLogCandidates({ explicitPath, platform, env, homeDirectory, userDataRoot } = {}) {
  if (typeof explicitPath === 'string' && explicitPath.trim()) return [path.resolve(explicitPath)];
  return getWorkflowLogCandidatesForPlatform({ platform, env, homeDirectory, userDataRoot });
}
