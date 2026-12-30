import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createKoboldCppLaunchPlan as createLaunchPlan } from '../../src/domain/koboldcpp-launch.js';
const createKoboldCppLaunchPlan = (options) => createLaunchPlan({ ...options, pathApi: options.pathApi ?? path.win32 });

const base = () => ({ server: { host: '127.0.0.1', port: 5001 }, paths: { model_file: 'C:/models/main model.gguf', model_directories: ['C:/models'], transcription_model_file: 'C:/models/speech.bin', transcription_model_directories: ['C:/models'], embedding_model_file: '', embedding_model_directories: [] }, request_parameters: { context_size: 8192 }, startup_parameters: [{ name: 'threads', value: 8 }, { name: 'usemlock' }] });

test('KoboldCpp binds explicitly to loopback and rejects host overrides', () => {
  const options = { executablePath: 'C:\\runtime\\koboldcpp.exe', modelDirectory: 'C:\\models' };
  const plan = createKoboldCppLaunchPlan({ ...options, settings: base() });
  const hosts = plan.args.flatMap((arg, i) => arg === '--host' ? [plan.args[i + 1]] : []);
  assert.deepEqual(hosts, ['127.0.0.1']);
  const overridden = base(); overridden.startup_parameters.push({ name: 'HOST', value: '0.0.0.0' });
  assert.throws(() => createKoboldCppLaunchPlan({ ...options, settings: overridden }), /managed/u);
  const unsafe = base(); unsafe.server.host = '0.0.0.0';
  assert.throws(() => createKoboldCppLaunchPlan({ ...options, settings: unsafe }), /loopback/u);
  for (const name of ['routermode', 'autoswapmode', 'RPCMODE']) {
    const settings = base(); settings.startup_parameters.push({ name, value: 'host' });
    assert.throws(() => createKoboldCppLaunchPlan({ ...options, settings }), /managed/u);
  }
});

test('KoboldCpp launch plan keeps model paths as single arguments and maps settings', () => {
  const plan = createKoboldCppLaunchPlan({ settings: base(), executablePath: 'C:\\runtime\\koboldcpp.exe', modelDirectory: 'C:\\models' });
  assert.equal(plan.args[0], '--model');
  assert.equal(plan.args[1], path.win32.resolve('C:/models', 'main model.gguf'));
  assert.deepEqual(plan.args.slice(2, 8), ['--port', '5001', '--contextsize', '8192', '--transcribemodel', path.win32.resolve('C:/models', 'speech.bin')]);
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

test('KoboldCpp launch plan uses the injected platform path grammar', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../../src/domain/koboldcpp-launch.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]node:path/u);
  const settings = base();
  settings.paths.model_file = '/models/nested/main model.gguf'; settings.paths.model_directories = ['/models']; settings.paths.transcription_model_file = '';
  const plan = createKoboldCppLaunchPlan({ settings, executablePath: '/opt/koboldcpp', modelDirectory: '/models', pathApi: path.posix });
  assert.equal(plan.args[1], '/models/nested/main model.gguf');
  assert.equal(plan.cwd, '/opt');
});

test('KoboldCpp launch treats backslashes as ordinary POSIX filename characters', () => {
  const settings = base();
  settings.paths.model_file = '/models/model\\..\\literal.gguf'; settings.paths.model_directories = ['/models']; settings.paths.transcription_model_file = '';
  const plan = createKoboldCppLaunchPlan({ settings, executablePath: '/opt/koboldcpp',
    modelDirectory: '/models', pathApi: path.posix });
  assert.equal(plan.args[1], '/models/model\\..\\literal.gguf');
});
