import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateJsonRepairSettingsDocument } from '../../src/domain/json-repair-document.js';
import { validateModelRequestParameters } from '../../src/application/model-settings-application.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readTemplate = async (name) => JSON.parse(await readFile(path.join(repositoryRoot, 'configs', name), 'utf8'));

test('accepts shipped settings templates while rejecting semantically invalid recovered configuration values', async () => {
  const config = await readTemplate('config.defaults.json');
  assert.equal(validateJsonRepairSettingsDocument('config', config, config), true);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, project_name: '../outside' }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, api_type: 'unknown' }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, gui: { ...config.gui, font_scale: 1000 } }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, gui: { ...config.gui, font_scale: 85 } }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, gui: { ...config.gui, conversation_width: 26 } }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, context_compression: {
    ...config.context_compression, trigger_tokens: 0,
  } }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, integrations: { ...config.integrations, mcp_servers: [{}] } }, config), false);
  assert.equal(validateJsonRepairSettingsDocument('config', { ...config, koboldcpp: {
    ...config.koboldcpp, server: { ...config.koboldcpp.server, port: 70000 },
  } }, config, { validateParameters: validateModelRequestParameters }), false);
});

test('validates KoboldCpp endpoint, startup arguments, and numeric parameter invariants', async () => {
  const settings = (await readTemplate('config.defaults.json')).koboldcpp;
  const validateSettings = (candidate) => validateJsonRepairSettingsDocument('kobold_settings', candidate, settings,
    { validateParameters: validateModelRequestParameters });
  assert.equal(validateSettings(settings), true);
  assert.equal(validateSettings({ ...settings, server: { ...settings.server, host: '0.0.0.0' } }), false);
  assert.equal(validateSettings({ ...settings, startup_parameters: [{ name: 'HOST', value: '0.0.0.0' }] }), false);
  for (const name of ['routermode', 'autoswapmode', 'rpcmode']) {
    assert.equal(validateSettings({ ...settings, startup_parameters: [{ name, value: 'host' }] }), false);
  }
  assert.equal(validateSettings({ ...settings, server: { ...settings.server, port: 70000 } }), false);
  assert.equal(validateSettings({ ...settings, startup_parameters: [{ name: 'bad flag', value: 1 }] }), false);
  assert.equal(validateSettings({ ...settings, request_parameters: { ...settings.request_parameters, context_size: 0 } }), false);
  assert.equal(validateSettings({ ...settings, request_parameters: { ...settings.request_parameters, temperature: 8 } }), false);
  assert.equal(validateSettings({ ...settings, connection_profiles: [] }), false);
});

test('Electron composition routes configuration repair candidates through the strict validator', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const application = await readFile(path.join(repositoryRoot, 'src', 'application', 'json-repair-document-validator.js'), 'utf8');
  assert.match(main, /import \{ createJsonRepairDocumentValidator \} from '\.\.\/application\/json-repair-document-validator\.js';/u);
  assert.match(application, /validateJsonRepairSettingsDocument\(kind, value, seed, \{ validateParameters \}\)/u);
});

