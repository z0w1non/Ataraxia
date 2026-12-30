import { createNodePathAdapter } from './node-path-adapter.js';

export function resolveModelsDirectory({ configuredDirectory = '', defaultDirectory = null, pathApi = createNodePathAdapter().pathApi } = {}) {
  const directory = configuredDirectory;
  if (typeof directory !== 'string') return null;
  if (!directory.trim()) {
    return typeof defaultDirectory === 'string' && pathApi.isAbsolute(defaultDirectory) ? pathApi.resolve(defaultDirectory) : null;
  }
  if (!pathApi.isAbsolute(directory)) return null;
  return pathApi.resolve(directory);
}
