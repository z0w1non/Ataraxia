import { createNodePathAdapter } from './node-path-adapter.js';
import { resolveNodeUserDataRoot } from './node-user-data-path.js';

function getPathApi(platform) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw Object.assign(new Error('Workflow log paths are not supported on this platform.'), { code: 'PLATFORM_UNSUPPORTED' });
  }
  return createNodePathAdapter({ platform }).pathApi;
}

function getWorkflowLogCandidatesForPlatform({ platform, env = {}, homeDirectory, userDataRoot } = {}) {
  if (typeof platform !== 'string' || typeof homeDirectory !== 'string' || !homeDirectory) {
    throw new TypeError('Workflow log platform and home directory are required.');
  }
  const pathApi = getPathApi(platform);
  let root = typeof userDataRoot === 'string' && pathApi.isAbsolute(userDataRoot) ? userDataRoot : undefined;
  if (!root) root = resolveNodeUserDataRoot({ platform, env, homeDirectory });
  return [pathApi.join(root, 'logs', 'ataraxia-startup.jsonl')];
}

export function getWorkflowLogCandidates({ platform, env, homeDirectory, userDataRoot } = {}) {
  return getWorkflowLogCandidatesForPlatform({ platform, env, homeDirectory, userDataRoot });
}
