import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createWindowsSpeechPort } from '../../src/platform/windows-speech-port.js';
import { buildWindowsSpeechHelper } from '../../src/platform/windows-speech-build.js';
import { joinSpeechWaves } from '../../src/domain/speech-plan.js';

test('Windows音声は固定コマンドと標準入力を使いPCM WAVを返す', async () => {
  const requests = [], commands = [];
  const spawn = (_exe, args) => {
    commands.push(args);
    const child = new EventEmitter();
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    let input = '';
    child.stdin.on('data', chunk => { input += chunk; });
    child.stdin.on('end', () => {
      const request = JSON.parse(input); requests.push(request);
      child.stdout.end(request.operation === 'voices' ? JSON.stringify([{ name: 'Synthetic voice', culture: 'en-US' }])
        : Buffer.from([1, 0, 2, 0]).toString('base64'));
      child.emit('close', 0);
    });
    return child;
  };
  const port = createWindowsSpeechPort({ spawn, platform: 'win32', resolveExecutable: () => 'C:\\Windows\\speech.exe' });
  const [voice] = await port.list();
  assert.equal(voice.culture, 'en-US');
  const text = 'Synthetic input; not a command.';
  const bytes = await port.synthesize({ backend: 'windows', speaker: voice.id, text, settings: { speed: 1.5 } });
  assert.equal(joinSpeechWaves([{ bytes, pauseMs: 0 }]).length, 48);
  assert.equal(requests.at(-1).text, text);
  assert.equal(requests.at(-1).rate, 5);
  assert.ok(commands.every(args => args.length === 0));
  await assert.rejects(port.synthesize({ backend: 'windows', speaker: voice.id, text, settings: { pitch: 0.1 } }));
  await assert.rejects(port.synthesize({ backend: 'windows', speaker: -1, text }));
});

test('Windows音声のビルドは相対出力先を拒否する', () => {
  assert.throws(() => buildWindowsSpeechHelper({ outputPath: 'relative.exe' }), /absolute Windows paths/u);
});
