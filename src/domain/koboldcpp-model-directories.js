export const modelDirectoryKinds = Object.freeze({
  main: Object.freeze({ directories: 'model_directories', file: 'model_file', extensions: ['.gguf'] }),
  transcription: Object.freeze({ directories: 'transcription_model_directories', file: 'transcription_model_file', extensions: ['.bin', '.gguf'] }),
  embedding: Object.freeze({ directories: 'embedding_model_directories', file: 'embedding_model_file', extensions: ['.gguf'] }),
});

export function getModelDirectoryKind(kind) {
  if (!Object.hasOwn(modelDirectoryKinds, kind)) throw new TypeError('Model directory kind is invalid.');
  return modelDirectoryKinds[kind];
}

export function isModelInsideDirectory(file, directory, pathApi) {
  if (typeof file !== 'string' || typeof directory !== 'string'
      || !pathApi.isAbsolute(file) || !pathApi.isAbsolute(directory)) return false;
  const relative = pathApi.relative(directory, file);
  return Boolean(relative && relative !== '..' && !relative.startsWith(`..${pathApi.sep}`) && !pathApi.isAbsolute(relative));
}

export function validateModelDirectories(directories, pathApi) {
  if (!Array.isArray(directories) || directories.length > 64) throw new TypeError('Model directories must be an array of at most 64 paths.');
  const result = [];
  for (const directory of directories) {
    if (typeof directory !== 'string' || !directory.trim() || !pathApi.isAbsolute(directory)) {
      throw new TypeError('Model directory must be an absolute path.');
    }
    const normalized = pathApi.resolve(directory);
    if (result.some((other) => pathApi.relative(other, normalized) === '')) throw new TypeError('Duplicate model directory.');
    result.push(normalized);
  }
  return result;
}

export function resolveConfiguredModelPath(file, directories, pathApi) {
  const roots = validateModelDirectories(directories, pathApi);
  if (typeof file !== 'string' || !file.trim()) throw new TypeError('Model file is required.');
  const absolute = pathApi.isAbsolute(file) ? pathApi.resolve(file)
    : roots.length === 1 ? pathApi.resolve(roots[0], file) : null;
  if (!absolute || !roots.some((root) => isModelInsideDirectory(absolute, root, pathApi))) {
    throw new TypeError('Model file must be inside a configured model directory.');
  }
  return absolute;
}
