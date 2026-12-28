import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { writeFile, readFile } from 'node:fs/promises';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { readSelectedAudioFile, writeSelectedAudioFile } from '../../src/platform/selected-audio-files.js';
import { createSyntheticSpeechWave } from '../../src/electron/gui-smoke-speech.js';

test('選択WAVは制限内で読み、既存の保存先を上書きしない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const input = path.join(isolated.root, 'input.wav'), output = path.join(isolated.root, 'output.wav');
    const wave = createSyntheticSpeechWave();
    await writeFile(input, wave);
    assert.deepEqual(await readSelectedAudioFile(input), Buffer.from(wave));
    assert.equal(await writeSelectedAudioFile(output, wave), 'output.wav');
    await assert.rejects(writeSelectedAudioFile(output, new Uint8Array(46)), /EEXIST/u);
    assert.deepEqual(await readFile(output), Buffer.from(wave));
    await assert.rejects(readSelectedAudioFile(input, { signal: AbortSignal.abort() }));
    await assert.rejects(writeSelectedAudioFile(path.join(isolated.root, 'bad.mp3'), wave));
  } finally { isolated.cleanup(); }
});
