import test from 'node:test';
import assert from 'node:assert/strict';
import { restorePromptVersion, savePromptVersion, validatePromptVersions } from '../../src/domain/prompt-versions.js';

const components = [{ id: 'tone', name: 'Tone', content: 'Be clear.', order: 1, enabled: true, roles: [] }];

test('validates named versions, scope ownership, component snapshots, and the 50-version bound', () => {
  const versions = [{ name: 'Baseline', scope: 'project', created_at: '2026-01-01T00:00:00.000Z',
    common_prompt: 'Shared instructions', prompt_components: components }];
  assert.deepEqual(validatePromptVersions(versions, 'project'), versions);
  assert.throws(() => validatePromptVersions([{ ...versions[0], scope: 'session' }], 'project'), { code: 'PROMPT_VERSIONS_INVALID' });
  assert.throws(() => validatePromptVersions([{ ...versions[0], prompt_components: [{ ...components[0], enabled: 'yes' }] }], 'project'), { code: 'PROMPT_VERSIONS_INVALID' });
  assert.throws(() => validatePromptVersions(Array.from({ length: 51 }, (_, i) => ({ ...versions[0], name: `v${i}` })), 'project'), { code: 'PROMPT_VERSIONS_INVALID' });
});

test('saves an immutable named snapshot and rejects duplicate names case-insensitively', () => {
  const target = { scope: 'session', metadata: { common_prompt: 'Before', prompt_components: components, marker: true } };
  const saved = savePromptVersion({ ...target, versions: [], name: 'Stable', now: () => '2026-01-02T03:04:05.000Z' });
  assert.equal(saved.version.scope, 'session');
  assert.equal(saved.version.created_at, '2026-01-02T03:04:05.000Z');
  target.metadata.prompt_components[0].content = 'Changed';
  assert.equal(saved.version.prompt_components[0].content, 'Be clear.');
  assert.throws(() => savePromptVersion({ ...target, versions: [saved.version], name: 'stable' }), { code: 'PROMPT_VERSIONS_INVALID' });
});

test('restores only the saved common prompt and components while retaining other metadata and history', () => {
  const version = { name: 'Before', scope: 'project', created_at: '2026-01-01T00:00:00.000Z', common_prompt: 'Earlier', prompt_components: components };
  const metadata = { common_prompt: 'Current', prompt_components: [], prompt_versions: [version], unrelated: { retained: true } };
  const restored = restorePromptVersion({ metadata, versions: [version], scope: 'project', name: 'before' });
  assert.equal(restored.common_prompt, 'Earlier');
  assert.deepEqual(restored.prompt_components, components);
  assert.deepEqual(restored.prompt_versions, [version]);
  assert.deepEqual(restored.unrelated, { retained: true });
  assert.throws(() => restorePromptVersion({ metadata, versions: [version], scope: 'project', name: 'missing' }), { code: 'PROMPT_VERSIONS_INVALID' });
});
