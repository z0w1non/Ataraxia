import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoleplayApplication } from '../../src/application/roleplay-application.js';

test('選択は独立し、削除済みのキャラクターは最終回答に使わない', async () => {
  const profiles = [
    { id: '123e4567-e89b-12d3-a456-426614174000', kind: 'persona', name: '葵', description: '{{char}}と話す', has_icon: false },
    { id: '123e4567-e89b-12d3-a456-426614174001', kind: 'character', name: '花', description: '{{user}}の友人', has_icon: false },
  ];
  let selection = {};
  const app = createRoleplayApplication({ store: { list: async () => profiles },
    getSelection: async () => selection, setSelection: async (_project, _session, value) => { selection = value; } });
  await app.setSession('project', 'session', { persona: profiles[0].id, character: profiles[1].id });
  assert.deepEqual(await app.promptForSession('project', 'session'), {
    persona: { name: '葵', description: '花と話す' }, character: { name: '花', description: '葵の友人' },
  });
  await assert.rejects(app.setSession('project', 'session', { character: profiles[0].id }));
  profiles.pop();
  assert.deepEqual(await app.promptForSession('project', 'session'), {
    persona: { name: '葵', description: '{{char}}と話す' }, character: null,
  });
});
