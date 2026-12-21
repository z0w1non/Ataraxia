import { createNodePathAdapter } from './node-path-adapter.js';

export function resolveDesktopDataPaths({ platform, userDataRoot, smokeRoot } = {}) {
  const paths = createNodePathAdapter({ platform }).pathApi;
  const root = smokeRoot ?? userDataRoot;
  if (typeof root !== 'string' || !paths.isAbsolute(root)) throw new TypeError('An absolute desktop data root is required.');
  return { projects: paths.join(root, 'projects'), data: paths.join(root, 'data') };
}

