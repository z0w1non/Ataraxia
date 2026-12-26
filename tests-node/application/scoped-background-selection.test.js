import test from 'node:test';
import assert from 'node:assert/strict';
import { createScopedBackgroundSelection } from '../../src/application/scoped-background-selection.js';
import { defaultBackgroundView } from '../../src/domain/background-viewport.js';

test('背景の階層設定は明示的な背景なしと継承を区別し、競合を拒否する', async () => {
  const id = 'a'.repeat(64);
  let global = { image: id, view: defaultBackgroundView(), folders: [] }, project = {}, session = {};
  const app = createScopedBackgroundSelection({
    getGlobal: () => global, saveGlobal: async ({ image, ...view }) => { global = { ...global, image, view }; },
    readProject: async () => project, readSession: async () => session,
    mutateProject: async (_, update) => { project = update(project); },
    mutateSession: async (_, __, update) => { session = update(session); },
    list: async () => [{ id, name: 'sample' }], readMedia: async () => 'data:image/png;base64,AA==', folderId: x => x,
  });
  const context = { project: 'p', session: 's' };
  const before = await app.getScoped(context);
  assert.equal(before.effective.scope, 'global');
  const none = { ...before.scopes.global, image: '' };
  const hidden = await app.setScoped({ context, scope: 'project', expected: null, value: none });
  assert.equal(hidden.effective.scope, 'project');
  assert.equal(hidden.selected, '');
  await assert.rejects(app.setScoped({ context, scope: 'project', expected: null, value: none }), { code: 'BACKGROUND_SELECTION_STALE' });
  const restored = await app.setScoped({ context, scope: 'project', expected: none, value: null });
  assert.equal(restored.selected, id);
  await assert.rejects(app.setScoped({ context: { project: 'p' }, scope: 'session', expected: null, value: none }));
  await assert.rejects(app.setScoped({ context, scope: 'session', expected: null, value: { ...none, image: '../private' } }));
});
