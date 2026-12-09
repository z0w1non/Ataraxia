import path from 'node:path';

const modelKinds = Object.freeze({
  main: { extensions: ['.gguf'], settingsField: 'model_file' },
  transcription: { extensions: ['.bin', '.gguf'], settingsField: 'transcription_model_file' },
  embedding: { extensions: ['.gguf'], settingsField: 'embedding_model_file' },
});

export function resolveKoboldCppModelFile(selectedPath, { kind = 'main', modelDirectory } = {}) {
  const contract = modelKinds[kind];
  if (!contract) throw new TypeError('KoboldCpp model selection kind is invalid.');
  if (typeof selectedPath !== 'string' || !selectedPath.trim() || !path.isAbsolute(selectedPath)) {
    throw new TypeError('KoboldCpp model file path must be absolute.');
  }
  const absolutePath = path.resolve(selectedPath);
  if (!contract.extensions.includes(path.extname(absolutePath).toLowerCase())) {
    throw new TypeError(`KoboldCpp ${kind} model selection has an unsupported extension.`);
  }
  const selectedDirectory = path.dirname(absolutePath);
  if (!path.basename(absolutePath) || selectedDirectory === absolutePath) throw new TypeError('KoboldCpp model selection is invalid.');
  if (kind === 'main' && (typeof modelDirectory !== 'string' || !path.isAbsolute(modelDirectory))) {
    return Object.freeze({ absolutePath, modelDirectory: selectedDirectory, modelFile: path.basename(absolutePath), settingsField: contract.settingsField });
  }
  if (typeof modelDirectory !== 'string' || !path.isAbsolute(modelDirectory)) {
    throw new TypeError(`KoboldCpp ${kind} model selection requires an absolute model directory.`);
  }
  const expectedDirectory = path.resolve(modelDirectory);
  const relative = path.relative(expectedDirectory, absolutePath);
  const outside = !relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  if (kind !== 'main' && outside) throw new TypeError('KoboldCpp companion models must stay inside the shared model directory.');
  if (kind === 'main' && outside) {
    return Object.freeze({ absolutePath, modelDirectory: selectedDirectory, modelFile: path.basename(absolutePath), settingsField: contract.settingsField });
  }
  const modelFile = relative.split(path.sep).join('/');
  if (!modelFile) throw new TypeError('KoboldCpp model path is invalid.');
  return Object.freeze({ absolutePath, modelDirectory: expectedDirectory, modelFile, settingsField: contract.settingsField });
}
