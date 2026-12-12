const modelKinds = Object.freeze({
  main: { extensions: ['.gguf'], settingsField: 'model_file' },
  transcription: { extensions: ['.bin', '.gguf'], settingsField: 'transcription_model_file' },
  embedding: { extensions: ['.gguf'], settingsField: 'embedding_model_file' },
});

export function resolveKoboldCppModelFile(selectedPath, { kind = 'main', modelDirectory, pathApi } = {}) {
  if (!pathApi || typeof pathApi.isAbsolute !== 'function' || typeof pathApi.resolve !== 'function'
      || typeof pathApi.extname !== 'function' || typeof pathApi.dirname !== 'function'
      || typeof pathApi.basename !== 'function' || typeof pathApi.relative !== 'function'
      || typeof pathApi.sep !== 'string') throw new TypeError('KoboldCpp model selection requires a path adapter.');
  const contract = modelKinds[kind];
  if (!contract) throw new TypeError('KoboldCpp model selection kind is invalid.');
  if (typeof selectedPath !== 'string' || !selectedPath.trim() || !pathApi.isAbsolute(selectedPath)) {
    throw new TypeError('KoboldCpp model file path must be absolute.');
  }
  const absolutePath = pathApi.resolve(selectedPath);
  if (!contract.extensions.includes(pathApi.extname(absolutePath).toLowerCase())) {
    throw new TypeError(`KoboldCpp ${kind} model selection has an unsupported extension.`);
  }
  const selectedDirectory = pathApi.dirname(absolutePath);
  if (!pathApi.basename(absolutePath) || selectedDirectory === absolutePath) throw new TypeError('KoboldCpp model selection is invalid.');
  if (kind === 'main' && (typeof modelDirectory !== 'string' || !pathApi.isAbsolute(modelDirectory))) {
    return Object.freeze({ absolutePath, modelDirectory: selectedDirectory, modelFile: pathApi.basename(absolutePath), settingsField: contract.settingsField });
  }
  if (typeof modelDirectory !== 'string' || !pathApi.isAbsolute(modelDirectory)) {
    throw new TypeError(`KoboldCpp ${kind} model selection requires an absolute model directory.`);
  }
  const expectedDirectory = pathApi.resolve(modelDirectory);
  const relative = pathApi.relative(expectedDirectory, absolutePath);
  const outside = !relative || relative === '..' || relative.startsWith(`..${pathApi.sep}`) || pathApi.isAbsolute(relative);
  if (kind !== 'main' && outside) throw new TypeError('KoboldCpp companion models must stay inside the shared model directory.');
  if (kind === 'main' && outside) {
    return Object.freeze({ absolutePath, modelDirectory: selectedDirectory, modelFile: pathApi.basename(absolutePath), settingsField: contract.settingsField });
  }
  const modelFile = relative.split(pathApi.sep).join('/');
  if (!modelFile) throw new TypeError('KoboldCpp model path is invalid.');
  return Object.freeze({ absolutePath, modelDirectory: expectedDirectory, modelFile, settingsField: contract.settingsField });
}
