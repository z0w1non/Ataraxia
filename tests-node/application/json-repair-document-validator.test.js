import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJsonRepairDocumentValidator } from '../../src/application/json-repair-document-validator.js';
import { createJsonRepairApplication } from '../../src/application/json-repair-application.js';
import { hashBytesSha256 } from '../../src/platform/node-sha256.js';
import { validateModelRequestParameters } from '../../src/application/model-settings-application.js';
import { createJsonRepairSeed } from '../../src/domain/json-repair-seeds.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const templateSeeds = {
  config: JSON.parse(readFileSync(path.join(repositoryRoot, 'config.json'), 'utf8')),
  kobold_settings: JSON.parse(readFileSync(path.join(repositoryRoot, 'config.json'), 'utf8')).koboldcpp,
};
const validator = createJsonRepairDocumentValidator({ templateSeeds, validateParameters: validateModelRequestParameters, pathApi: path });
const template = async (name) => {
  const config = JSON.parse(await readFile(path.join(repositoryRoot, 'config.json'), 'utf8'));
  return name === 'config' ? config : config.agent_harness;
};

test('validates every explicitly repairable user document kind and rejects malformed nested candidates', async () => {
  const settings = (await template('config')).koboldcpp;
  const config = await template('config');
  const harness = await template('harness');
  const sessionPath = 'C:/projects/P/sessions/session-a/session.json';
  const taskPath = 'C:/projects/P/sessions/session-a.task.json';
  const valid = [
    ['conversation', createJsonRepairSeed('conversation'), ''],
    ['session', createJsonRepairSeed('session', { identity: 'session-a', now: () => new Date('2026-12-04T00:00:00Z') }), sessionPath],
    ['project', createJsonRepairSeed('project'), ''],
    ['config', config, 'C:/user/config.json'],
    ['kobold_settings', settings, 'C:/user/koboldcpp-settings.json'],
    ['model_parameter_presets', createJsonRepairSeed('model_parameter_presets'), ''],
    ['task', createJsonRepairSeed('task', { identity: 'session-a.task.json' }), taskPath],
    ['state', createJsonRepairSeed('state'), ''],
    ['agent_profiles', createJsonRepairSeed('agent_profiles'), ''],
    ['personal_memories', createJsonRepairSeed('personal_memories'), ''],
    ['harness', harness, 'C:/user/agent-harness.json'],
  ];
  for (const [kind, value, filePath] of valid) assert.equal(validator(kind, value, filePath), true, `${kind} shipped seed`);

  const rejected = [
    ['conversation', { artifact_type: 'other', entries: [] }, ''],
    ['agent_profiles', { schema_version: 1, profiles: [{ id: 'p', name: '', instructions: '' }] }, ''],
    ['personal_memories', { schema_version: 1, entries: [{ id: 'm', type: 'user', path: '../escape', text: '' }] }, ''],
    ['model_parameter_presets', { schema_version: 1, active_preset_id: '', presets: [{ id: '', name: '', request_parameters: {} }], overrides: [] }, ''],
    ['task', { ...createJsonRepairSeed('task', { identity: 'session-a.task.json' }), workflow: { terminal_state: [], stages: [] } }, taskPath],
    ['state', { cycle: 0, phase: 'Core', history: [{ status: 'unknown' }], results: {} }, ''],
    ['project', { schema_version: 1, artifact_type: 'project', core_workflow_enabled: 1 }, ''],
    ['config', { ...config, integrations: { ...config.integrations, mcp_servers: [{}] } }, 'C:/user/config.json'],
    ['kobold_settings', { ...settings, server: { ...settings.server, port: 90000 } }, 'C:/user/koboldcpp-settings.json'],
    ['harness', { allowed_commands: [{ id: 'bad', arguments_regex: '(.*)', timeout_seconds: 0 }] }, 'C:/user/agent-harness.json'],
  ];
  for (const [kind, value, filePath] of rejected) assert.equal(validator(kind, value, filePath), false, `${kind} invalid candidate`);
  assert.equal(validator('journal', {}, 'C:/user/run-changes.json'), false);
});

test('validates path-bound repair records with the injected Node path grammar', () => {
  const windowsValidator = createJsonRepairDocumentValidator({ templateSeeds,
    validateParameters: validateModelRequestParameters, pathApi: path.win32 });
  const posixValidator = createJsonRepairDocumentValidator({ templateSeeds,
    validateParameters: validateModelRequestParameters, pathApi: path.posix });
  const session = createJsonRepairSeed('session', { identity: 'session-nested', now: () => new Date('2026-12-04T00:00:00Z') });

  assert.equal(windowsValidator('session', session,
    'C:\\projects\\P\\sessions\\session-nested\\session.json'), true);
  assert.equal(posixValidator('session', session,
    '/projects/P/sessions/session-a\\session-nested/session.json'), false,
  'POSIX path basename must preserve backslash as a filename character');
});

test('Electron passes the single document validator into the repair Application', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  assert.match(main, /import \{ createJsonRepairDocumentValidator \} from '\.\.\/application\/json-repair-document-validator\.js';/u);
  assert.match(main, /const validateRepairDocument = createJsonRepairDocumentValidator\(/u);
  assert.match(main, /validateDocument: validateRepairDocument,/u,
    '修復ApplicationへfilePathも受け取る同一validatorを渡してください');
  assert.match(main, /validateRepairDocument\('agent_profiles', persistedAgentProfiles\)/u,
    'Electron smokeはComposition rootで使う修復validatorからプロフィールを再検証してください');
  assert.doesNotMatch(main, /validateAgentProfileCatalog\(persistedAgentProfiles\)/u,
    '分割前validatorの参照をGUI smokeへ残さないでください');
});

test('passes the actual Session file path through approval and atomically repairs its path-bound identity', async () => {
  const sessionPath = path.join(repositoryRoot, 'synthetic-project', 'sessions', 'session-a', 'session.json');
  const original = Buffer.from('{');
  const files = new Map([[sessionPath, original]]);
  const application = createJsonRepairApplication({
    hashBytes: hashBytesSha256,
    fileSystem: {
      async inspectPath(filePath) { return files.has(filePath) ? { isFile: true, isSymbolicLink: false, size: original.length } : null; },
      async readBytes(filePath) { if (!files.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); return Buffer.from(files.get(filePath)); },
      async writeBytesExclusive(filePath, bytes) { files.set(filePath, Buffer.from(bytes)); },
      async replaceFileAtomically(temporaryPath, targetPath) { files.set(targetPath, Buffer.from(files.get(temporaryPath))); files.delete(temporaryPath); },
      async removeFile(filePath) { files.delete(filePath); },
    },
    requestApproval: async (proposal) => proposal.repairable === true,
    seedFor: (kind, filePath) => createJsonRepairSeed(kind, {
      now: () => new Date('2026-12-11T00:00:00.000Z'),
      identity: kind === 'session' ? path.basename(path.dirname(filePath)) : path.basename(filePath),
    }),
    validateDocument: validator,
    createId: () => 'a'.repeat(32), now: () => new Date('2026-12-11T00:00:00.000Z'), maximumBytes: 4096,
  });
  const result = await application.repairFile(sessionPath, { kind: 'session' });
  assert.equal(result.applied, true);
  assert.equal(JSON.parse(files.get(sessionPath).toString()).id, 'session-a');
});

