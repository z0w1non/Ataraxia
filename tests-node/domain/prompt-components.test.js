import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRolePromptComponentText, validatePromptComponents } from '../../src/domain/prompt-components.js';

const roles = ['researcher', 'reporter'];
const valid = { id: 'evidence-rules', name: 'Evidence rules', content: 'Use traceable evidence.', order: 10, enabled: true, roles: ['researcher'] };

test('prompt componentを検証してunknown extension fieldsを保持する', () => {
  assert.deepEqual(validatePromptComponents([{ ...valid, extension: { source: 'import' } }], roles), [
    { ...valid, extension: { source: 'import' } },
  ]);
  assert.deepEqual(validatePromptComponents([{ ...valid, roles: [] }], roles)[0].roles, []);
});

test('prompt componentのID、本文、順序、ロール、合計サイズを拒否する', () => {
  const invalidCases = [
    [[{ ...valid, id: 'unsafe id' }], roles],
    [[valid, { ...valid, id: 'EVIDENCE-RULES' }], roles],
    [[{ ...valid, name: 'bad\nname' }], roles],
    [[{ ...valid, content: '   ' }], roles],
    [[{ ...valid, content: 'x'.repeat(16_385) }], roles],
    [[{ ...valid, order: 1.5 }], roles],
    [[{ ...valid, roles: ['core'] }], roles],
    [[{ ...valid, roles: ['other'] }], roles],
    [[{ ...valid, roles: ['researcher', 'RESEARCHER'] }], roles],
    [Array.from({ length: 65 }, (_, index) => ({ ...valid, id: `rule-${index}` })), roles],
    [Array.from({ length: 5 }, (_, index) => ({ ...valid, id: `rule-${index}`, content: 'x'.repeat(16_000) })), roles],
  ];
  for (const [components, availableRoles] of invalidCases) {
    assert.throws(() => validatePromptComponents(components, availableRoles), { code: 'PROMPT_COMPONENTS_INVALID' });
  }
});

test('実行中のroleに割り当てた有効promptだけをorderとID順で組み立てる', () => {
  const components = [
    { ...valid, id: 'later', name: 'Later', order: 20, roles: ['researcher'] },
    { ...valid, id: 'report-only', name: 'Report only', order: 1, roles: ['reporter'] },
    { ...valid, id: 'disabled', name: 'Disabled', order: 0, enabled: false, roles: [] },
    { ...valid, id: 'all-role', name: 'All roles', order: 10, roles: [] },
    { ...valid, id: 'earlier', name: 'Earlier', order: 20, roles: ['researcher'] },
  ];
  assert.equal(buildRolePromptComponentText({ components, roleId: 'researcher', availableRoleIds: roles }),
    '## All roles\nUse traceable evidence.\n\n## Earlier\nUse traceable evidence.\n\n## Later\nUse traceable evidence.');
  assert.equal(buildRolePromptComponentText({ components, roleId: 'reporter', availableRoleIds: roles }),
    '## Report only\nUse traceable evidence.\n\n## All roles\nUse traceable evidence.');
});
