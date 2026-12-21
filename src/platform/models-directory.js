import { createNodePathAdapter } from './node-path-adapter.js';

export function resolveModelsDirectory({ env = process.env, pathApi = createNodePathAdapter().pathApi } = {}) {
  const directory = env.MODELS_DIRECTORY;
  if (typeof directory !== 'string' || !directory.trim() || !pathApi.isAbsolute(directory)) return null;
  return pathApi.resolve(directory);
}
