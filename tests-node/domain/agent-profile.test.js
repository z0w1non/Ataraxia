import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAgentProfileCatalog, parseAgentProfileCatalog, setAgentProfile, removeAgentProfile, setDefaultAgentProfile,
  resolveEffectiveAgentProfile, formatAgentProfilePrompt,
} from '../../src/domain/agent-profile.js';

const profile = (id = 'writer') => ({ id, name: 'Writer', description: 'Clear prose', instructions: 'Use concise language.' });

test('作業プロフィールcatalogを正規化し既定profileの追加・更新・削除を保つ', () => {
  let catalog = createAgentProfileCatalog([profile()]);
  assert.equal(catalog.default_profile_id, '');
  catalog = setDefaultAgentProfile(catalog, 'writer');
  catalog = setAgentProfile(catalog, { ...profile(), description: 'Edited' });
  assert.equal(catalog.default_profile_id, 'writer');
  assert.equal(catalog.profiles[0].description, 'Edited');
  catalog = removeAgentProfile(catalog, 'writer');
  assert.deepEqual(catalog, { schema_version: 1, default_profile_id: '', profiles: [] });
});

test('セッションの明示選択・未選択・project既定・user既定の優先順位とsnapshotを解決する', () => {
  const user = profile('user-default'); const project = profile('project-default'); const selected = profile('selected');
  const catalog = { schema_version: 1, default_profile_id: user.id, profiles: [user, project, selected] };
  assert.equal(resolveEffectiveAgentProfile({ catalog, session: {}, project: { default_agent_profile_id: project.id } }).id, project.id);
  assert.equal(resolveEffectiveAgentProfile({ catalog, session: {}, project: {} }).id, user.id);
  assert.equal(resolveEffectiveAgentProfile({ catalog, session: { active_agent_profile_id: '', agent_profile_snapshot: null }, project: { default_agent_profile_id: project.id } }), null);
  assert.equal(resolveEffectiveAgentProfile({ catalog, session: { active_agent_profile_id: selected.id, agent_profile_snapshot: { ...selected, name: 'Historical' } }, project }).name, 'Historical');
  assert.match(formatAgentProfilePrompt(selected), /作業プロフィール: Writer/u);
});

test('作業プロフィールcatalogは重複・不正値・上限超過・未知の既定IDを拒否する', () => {
  assert.throws(() => createAgentProfileCatalog([profile('same'), profile('SAME')]));
  assert.throws(() => createAgentProfileCatalog([{ ...profile(), instructions: ' ' }]));
  assert.throws(() => createAgentProfileCatalog([{ ...profile(), instructions: 'x'.repeat(16_385) }]));
  assert.throws(() => createAgentProfileCatalog([profile('../escape')]));
  assert.throws(() => setDefaultAgentProfile(createAgentProfileCatalog(), 'missing'));
  assert.throws(() => parseAgentProfileCatalog('{bad json'));
});
