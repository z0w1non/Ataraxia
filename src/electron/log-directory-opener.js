import { createNodePathAdapter } from '../platform/node-path-adapter.js';

export function createLogDirectoryOpener({ directory, makeDirectory, openPath,
  pathApi = createNodePathAdapter().pathApi } = {}) {
  if (typeof directory !== 'string' || !pathApi?.isAbsolute?.(directory)
      || typeof makeDirectory !== 'function' || typeof openPath !== 'function') {
    throw new TypeError('An absolute log directory and directory/open adapters are required.');
  }
  return async function openLogDirectory() {
    await makeDirectory(directory, { recursive: true });
    return await openPath(directory);
  };
}
