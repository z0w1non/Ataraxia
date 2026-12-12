import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { resolveKoboldCppModelFile as resolveModelFile } from '../../src/domain/koboldcpp-model-file.js';
const resolveKoboldCppModelFile = (selectedPath, options = {}) => resolveModelFile(selectedPath, { pathApi: path, ...options });

test('model file selection accepts one absolute GGUF file and derives parent directory plus name', () => {
  const selectedPath = path.join(os.tmpdir(), 'Ataraxia Model', 'test-model.gguf');
  assert.deepEqual(resolveKoboldCppModelFile(selectedPath), {
    absolutePath: path.resolve(selectedPath),
    modelDirectory: path.dirname(path.resolve(selectedPath)),
    modelFile: 'test-model.gguf',
    settingsField: 'model_file',
  });
});

test('model file selection rejects nonabsolute paths, other extensions, and directory selections', () => {
  assert.throws(() => resolveKoboldCppModelFile('relative/model.gguf'), /absolute/u);
  assert.throws(() => resolveKoboldCppModelFile(path.join(os.tmpdir(), 'model.bin')), /extension/u);
  assert.throws(() => resolveKoboldCppModelFile(path.dirname(os.tmpdir())), /extension/u);
});

test('selects transcription and embedding companion files only from the shared model directory', () => {
  const modelDirectory = path.join(os.tmpdir(), 'Ataraxia Models');
  assert.deepEqual(resolveKoboldCppModelFile(path.join(modelDirectory, 'whisper.bin'), {
    kind: 'transcription', modelDirectory,
  }), {
    absolutePath: path.resolve(modelDirectory, 'whisper.bin'), modelDirectory: path.resolve(modelDirectory),
    modelFile: 'whisper.bin', settingsField: 'transcription_model_file',
  });
  assert.equal(resolveKoboldCppModelFile(path.join(modelDirectory, 'embed.gguf'), {
    kind: 'embedding', modelDirectory,
  }).settingsField, 'embedding_model_file');
  assert.throws(() => resolveKoboldCppModelFile(path.join(modelDirectory, 'whisper.wav'), {
    kind: 'transcription', modelDirectory,
  }), /extension/u);
  assert.throws(() => resolveKoboldCppModelFile(path.join(os.tmpdir(), 'outside.gguf'), {
    kind: 'embedding', modelDirectory,
  }), /shared model directory/u);
});

test('preserves model-relative subdirectories within the configured shared directory', () => {
  const root = path.resolve('model-library');
  assert.deepEqual(resolveKoboldCppModelFile(path.join(root, 'nested', 'chat.gguf'), {
    kind: 'main', modelDirectory: root,
  }), { absolutePath: path.join(root, 'nested', 'chat.gguf'), modelDirectory: root,
    modelFile: 'nested/chat.gguf', settingsField: 'model_file' });
  assert.deepEqual(resolveKoboldCppModelFile(path.join(root, 'speech', 'voice.bin'), {
    kind: 'transcription', modelDirectory: root,
  }), { absolutePath: path.join(root, 'speech', 'voice.bin'), modelDirectory: root,
    modelFile: 'speech/voice.bin', settingsField: 'transcription_model_file' });
});

test('model selection rejects unknown companion roles or missing shared model directory', () => {
  const modelDirectory = path.join(os.tmpdir(), 'Ataraxia Models');
  assert.throws(() => resolveKoboldCppModelFile(path.join(modelDirectory, 'x.gguf'), {
    kind: 'unknown', modelDirectory,
  }), /kind/u);
  assert.throws(() => resolveKoboldCppModelFile(path.join(modelDirectory, 'x.bin'), {
    kind: 'transcription', modelDirectory: '',
  }), /model directory/u);
});

test('model file selection follows the injected platform path grammar', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../../src/domain/koboldcpp-model-file.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]node:path/u);
  assert.deepEqual(resolveModelFile('/opt/models/main.gguf', { pathApi: path.posix }), {
    absolutePath: '/opt/models/main.gguf', modelDirectory: '/opt/models', modelFile: 'main.gguf', settingsField: 'model_file',
  });
});
