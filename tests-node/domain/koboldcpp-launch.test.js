import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createKoboldCppLaunchPlan } from '../../src/domain/koboldcpp-launch.js';

const base = () => ({ server: { host: '127.0.0.1', port: 5001 }, paths: { model_file: 'main model.gguf', transcription_model_file: 'speech.bin', embedding_model_file: '' }, request_parameters: { context_size: 8192 }, startup_parameters: [{ name: 'threads', value: 8 }, { name: 'usemlock' }] });

test('KoboldCpp launch plan keeps model paths as single arguments and maps settings', () => {
  const plan = createKoboldCppLaunchPlan({ settings: base(), executablePath: 'C:\\runtime\\koboldcpp.exe', modelDirectory: 'C:\\models' });
  assert.equal(plan.args[0], '--model');
  assert.equal(plan.args[1], path.resolve('C:\\models', 'main model.gguf'));
  assert.deepEqual(plan.args.slice(2, 8), ['--port', '5001', '--contextsize', '8192', '--transcribemodel', path.resolve('C:\\models', 'speech.bin')]);
  assert.ok(plan.args.includes('--jinja'));
  assert.equal(plan.host, '127.0.0.1');
});

test('KoboldCpp launch plan rejects unsafe model paths, missing values and managed flag overrides', () => {
  const settings = base(); settings.paths.model_file = '..\\outside.gguf';
  assert.throws(() => createKoboldCppLaunchPlan({ settings, executablePath: 'C:\\runtime\\koboldcpp.exe', modelDirectory: 'C:\\models' }), /inside/u);
  const badFlag = base(); badFlag.startup_parameters.push({ name: 'port', value: 12 });
  assert.throws(() => createKoboldCppLaunchPlan({ settings: badFlag, executablePath: 'C:\\runtime\\koboldcpp.exe', modelDirectory: 'C:\\models' }), /managed/u);
  const missing = base(); missing.paths.model_file = '';
  assert.throws(() => createKoboldCppLaunchPlan({ settings: missing, executablePath: 'C:\\runtime\\koboldcpp.exe', modelDirectory: 'C:\\models' }), /required/u);
});
