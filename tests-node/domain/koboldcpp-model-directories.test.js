import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { getModelDirectoryKind, validateModelDirectories, isModelInsideDirectory, resolveConfiguredModelPath } from '../../src/domain/koboldcpp-model-directories.js';
import { createKoboldCppLaunchPlan } from '../../src/domain/koboldcpp-launch.js';

test('探索先は絶対パスに正規化し重複と範囲外のモデルを拒否する', () => {
  const api = path.win32;
  assert.equal(getModelDirectoryKind('embedding').directories, 'embedding_model_directories');
  assert.throws(() => getModelDirectoryKind('other'));
  assert.deepEqual(validateModelDirectories(['C:/Models', 'D:/Models'], api), ['C:\\Models', 'D:\\Models']);
  for (const roots of [null, ['relative'], ['C:/Models', 'c:/models'], Array(65).fill('C:/Models')]) {
    assert.throws(() => validateModelDirectories(roots, api));
  }
  assert.equal(isModelInsideDirectory('C:/Models/nested/a.gguf', 'C:/Models', api), true);
  assert.equal(isModelInsideDirectory('C:/Models-other/a.gguf', 'C:/Models', api), false);
  assert.throws(() => resolveConfiguredModelPath('../outside.gguf', ['C:/Models'], api));
  assert.throws(() => resolveConfiguredModelPath('a.gguf', ['C:/Models', 'D:/Models'], api));
  assert.throws(() => resolveConfiguredModelPath('a.gguf', ['C:/Models'], api));
  assert.equal(resolveConfiguredModelPath('C:/Models/a.gguf', ['C:/Models'], api), 'C:\\Models\\a.gguf');
});

test('起動引数はモデル種別ごとの探索先だけを許可する', () => {
  const settings = {
    server: { port: 5001, host: '127.0.0.1' }, request_parameters: { context_size: 8192 }, startup_parameters: [],
    paths: { model_directories: ['C:/generation', 'D:/generation'], transcription_model_directories: ['C:/speech'],
      embedding_model_directories: ['E:/embedding'], model_file: 'D:/generation/a.gguf',
      transcription_model_file: 'C:/speech/speech.bin', embedding_model_file: 'E:/embedding/b.gguf' },
  };
  const options = { settings, executablePath: 'C:/runtime/koboldcpp.exe', pathApi: path.win32 };
  const { args } = createKoboldCppLaunchPlan(options);
  assert.equal(args[1], 'D:\\generation\\a.gguf');
  assert.equal(args[args.indexOf('--transcribemodel') + 1], 'C:\\speech\\speech.bin');
  assert.equal(args[args.indexOf('--embeddingsmodel') + 1], 'E:\\embedding\\b.gguf');
  settings.paths.embedding_model_file = 'D:/generation/a.gguf';
  assert.throws(() => createKoboldCppLaunchPlan(options), /inside/u);
});
