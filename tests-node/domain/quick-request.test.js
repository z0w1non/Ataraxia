import test from 'node:test';
import assert from 'node:assert/strict';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import {
  expandQuickRequestTemplate,
  getQuickRequestVariables,
  mergeQuickRequestImports,
  parseOpenWebUiQuickRequests,
  validateQuickRequestTemplates,
} from '../../src/domain/quick-request.js';

test('quick request catalog validates identifiers, visible names, plain text, and aggregate size', () => {
  const templates = validateQuickRequestTemplates([{ id: 'review-1', name: ' Review ', request: 'Check {{project}}' }]);
  assert.deepEqual(templates, [{ id: 'review-1', name: 'Review', request: 'Check {{project}}' }]);
  assert.throws(() => validateQuickRequestTemplates([{ id: 'A', name: 'A', request: 'x' }, { id: 'a', name: 'B', request: 'y' }]), /unique/i);
  assert.throws(() => validateQuickRequestTemplates([{ id: '../escape', name: 'A', request: 'x' }]), /identifier/i);
  assert.throws(() => validateQuickRequestTemplates([{ id: 'a', name: 'A', request: 'bad\u0000text' }]), /control/i);
  assert.throws(() => validateQuickRequestTemplates(Array.from({ length: 65 }, (_, index) => ({
    id: `id-${index}`, name: `Name ${index}`, request: 'x',
  }))), /64/);
});

test('quick request variables parse typed declarations and reject unsupported or conflicting syntax', () => {
  const fields = getQuickRequestVariables('For {{project}}, ask {{audience | select: options=["team","user"]:required:label="Audience"}} about {{count | number: min=1: max=9: default=3}}.');
  assert.deepEqual(fields.map(({ name, type, required, default: defaultValue }) => ({ name, type, required, defaultValue })), [
    { name: 'audience', type: 'select', required: true, defaultValue: '' },
    { name: 'count', type: 'number', required: false, defaultValue: '3' },
  ]);
  assert.deepEqual(fields[0].options, ['team', 'user']);
  assert.throws(() => getQuickRequestVariables('{{CLIPBOARD}}'), /Unsupported quick request system variable/i);
  assert.throws(() => getQuickRequestVariables('{{topic | select}}'), /requires 1 to 32 options/i);
  assert.throws(() => getQuickRequestVariables('{{topic}} {{topic | email}}'), /conflicting declarations/i);
  assert.throws(() => getQuickRequestVariables('{{broken'), /Malformed/i);
});

test('quick request expansion validates typed values and substitutes runtime context without persisting values', () => {
  const template = '{{project}}/{{session}} {{date}} {{CURRENT_TIME}} {{audience | select: options=["team","user"]:required}} {{count | number: min=1: max=9: step=2: default=3}} {{enabled | checkbox}}';
  const context = { project: 'Research', session: 'Session-1', request: 'previous request', date: '2026-12-06', time: '09:30' };
  assert.equal(expandQuickRequestTemplate(template, context, { audience: 'team', count: '5', enabled: true }),
    'Research/Session-1 2026-12-06 09:30 team 5 true');
  assert.throws(() => expandQuickRequestTemplate(template, context, { count: '4', enabled: false }), /required/i);
  assert.throws(() => expandQuickRequestTemplate(template, context, { audience: 'team', count: '4', enabled: false }), /step/i);
  assert.throws(() => expandQuickRequestTemplate('{{site | url: required}}', context, { site: 'file:///secret' }), /HTTP/i);
  assert.throws(() => expandQuickRequestTemplate('{{email | email}}', context, { email: 'not-an-email' }), /email/i);
  assert.throws(() => expandQuickRequestTemplate('{{day | date}}', context, { day: '2026-02-31' }), /yyyy-MM-dd/i);
  assert.throws(() => expandQuickRequestTemplate('{{topic | text: default="prefilled":required}}', context, {}), /required/i);
});

test('Open WebUI prompt import ignores metadata and creates deterministic safe IDs', () => {
  const json = JSON.stringify([{ command: '/summarize', name: '要約', content: 'Summarize {{request}}', is_active: false, meta: { secret: true } }]);
  const imported = parseOpenWebUiQuickRequests(json, hashUtf8Sha256);
  const digest = hashUtf8Sha256('summarize').slice(0, 16);
  assert.deepEqual(imported, {
    templates: [{ id: `owui-${digest}`, name: '要約', request: 'Summarize {{request}}' }],
    commands: ['summarize'],
  });
  assert.deepEqual(parseOpenWebUiQuickRequests('{"command":"Write","name":"Name","content":"Text"}', hashUtf8Sha256).commands, ['Write']);
  assert.throws(() => parseOpenWebUiQuickRequests('[{"command":"same","name":"A","content":"x"},{"command":"SAME","name":"B","content":"y"}]', hashUtf8Sha256), /unique/i);
  assert.throws(() => parseOpenWebUiQuickRequests('{"command":"../run","name":"bad","content":"x"}', hashUtf8Sha256), /command/i);
  assert.throws(() => parseOpenWebUiQuickRequests('null', hashUtf8Sha256), /root/i);
  assert.throws(() => parseOpenWebUiQuickRequests(' '.repeat(4 * 1024 * 1024 + 1), hashUtf8Sha256), /4 MiB/i);
  assert.throws(() => parseOpenWebUiQuickRequests('{"command":"x","name":"X","content":"Y"}'), /SHA-256 port/i);
  assert.throws(() => parseOpenWebUiQuickRequests('{"command":"x","name":"X","content":"Y"}', () => 'bad'), /invalid digest/i);
});

test('quick request import merge preserves existing entries and excludes duplicate IDs', () => {
  const existing = [{ id: 'owui-keep', name: 'Existing', request: 'Keep me' }];
  const merged = mergeQuickRequestImports(existing, [
    { id: 'owui-keep', name: 'Replacement', request: 'Replace me' },
    { id: 'owui-new', name: 'New', request: 'Add me' },
  ]);
  assert.deepEqual(merged, [existing[0], { id: 'owui-new', name: 'New', request: 'Add me' }]);
  assert.throws(() => mergeQuickRequestImports(existing, [{ id: 'bad', name: 'bad', request: 'bad\u0000' }]), /control/i);
});
