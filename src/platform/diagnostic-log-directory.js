import { createNodePathAdapter } from './node-path-adapter.js';
import { resolveNodeUserDataRoot } from './node-user-data-path.js';

export function resolveDiagnosticLogDirectory({ platform, env = {}, homeDirectory } = {}) {
  const userDataRoot = resolveNodeUserDataRoot({ platform, env, homeDirectory });
  return createNodePathAdapter({ platform }).pathApi.join(userDataRoot, 'logs');
}
