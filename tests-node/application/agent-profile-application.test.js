import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentProfileApplication } from '../../src/application/agent-profile-application.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

const writer = { id: 'writer', name: 'Writer', description: '', instructions: 'Use concise language.' };

test('application resolves and formats session profile snapshots and persists project/session selection', async () => {
  let catalog = { schema_version: 1, default_profile_id: '', profiles: [writer] };
  let session = {}; let project = {};
  const app = createAgentProfileApplication({ loadCatalog: async () => catalog,
    saveCatalog: async (value) => { catalog = structuredClone(value); },
    getSessionSelection: async () => session, setSessionSelection: async (_p, _s, value) => { session = value ? { active_agent_profile_id: value.id, agent_profile_snapshot: value } : { active_agent_profile_id: '', agent_profile_snapshot: null }; return session; },
    getProjectSettings: async () => project, setProjectSelection: async (_p, value) => { project = value ? { default_agent_profile_id: value.id, default_agent_profile_snapshot: value } : {}; return project; },
    hashText: hashUtf8Sha256,
  });
  await app.setDefault('writer');
  assert.match(await app.promptForSession('p', 's'), /Use concise language/u);
  await app.setProject('p', 'writer');
  await app.setSession('p', 's', 'writer');
  const result = await app.resolve('p', 's');
  assert.equal(result.profile.id, 'writer');
  await app.setSession('p', 's', '');
  assert.equal(await app.promptForSession('p', 's'), '');
});

test('application rejects selecting profiles that do not exist', async () => {
  const app = createAgentProfileApplication({ loadCatalog: async () => ({ schema_version: 1, default_profile_id: '', profiles: [] }),
    saveCatalog: async () => {}, getSessionSelection: async () => ({}), setSessionSelection: async () => {},
    getProjectSettings: async () => ({}), setProjectSelection: async () => {}, hashText: hashUtf8Sha256,
  });
  await assert.rejects(app.setProject('p', 'missing'), { code: 'AGENT_PROFILE_NOT_FOUND' });
});
