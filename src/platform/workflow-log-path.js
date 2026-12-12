import { createNodePathAdapter } from './node-path-adapter.js';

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
  if (!root) {
    if (platform === 'win32') {
      const localAppData = typeof env.LOCALAPPDATA === 'string' && pathApi.isAbsolute(env.LOCALAPPDATA)
        ? env.LOCALAPPDATA : pathApi.join(homeDirectory, 'AppData', 'Local');
      root = pathApi.join(localAppData, 'Ataraxia');
    }
    else if (platform === 'darwin') root = pathApi.join(homeDirectory, 'Library', 'Application Support', 'Ataraxia');
    else {
      const configRoot = typeof env.XDG_CONFIG_HOME === 'string' && pathApi.isAbsolute(env.XDG_CONFIG_HOME)
        ? env.XDG_CONFIG_HOME : pathApi.join(homeDirectory, '.config');
      root = pathApi.join(configRoot, 'Ataraxia');
    }
  }
  return [pathApi.join(root, 'logs', 'ataraxia-startup.jsonl')];
}

export function getWorkflowLogCandidates({ platform, env, homeDirectory, userDataRoot } = {}) {
  return getWorkflowLogCandidatesForPlatform({ platform, env, homeDirectory, userDataRoot });
}
