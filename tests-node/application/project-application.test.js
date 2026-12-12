import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { createProjectApplication } from '../../src/application/project-application.js';

test('project application exposes names without leaking local filesystem paths', async () => {
  const store = {
    async listProjectNames() { return ['Alpha', 'Beta']; },
    async createProject(name) { return { name, path: 'C:/private/projects/Alpha' }; },
    async renameProject(oldName, newName) {
      return { previousName: oldName, name: newName, path: `C:/private/projects/${newName}` };
    },
    async deleteProject(name) { return { name }; },
    async getProjectSettings(name) { return { name, core_workflow_enabled: true }; },
    async updateProjectSettings(name, patch) { return { name, ...patch }; },
    async getProjectQuickRequests() { return [{ id: 'one', name: 'One', request: 'Ask' }]; },
    async setProjectQuickRequests(name, templates) { return templates; },
  };
  const application = createProjectApplication(store, { hashText: hashUtf8Sha256 });

  assert.deepEqual(await application.listProjects(), ['Alpha', 'Beta']);
  assert.deepEqual(await application.createProject('Alpha'), { name: 'Alpha' });
  assert.deepEqual(await application.renameProject('Alpha', 'Beta'), {
    previousName: 'Alpha', name: 'Beta',
  });
  assert.deepEqual(await application.deleteProject('Beta'), { name: 'Beta' });
  assert.deepEqual(await application.getProjectSettings('Alpha'), { name: 'Alpha', core_workflow_enabled: true });
  assert.deepEqual(await application.setCoreWorkflowEnabled('Alpha', false), {
    name: 'Alpha', core_workflow_enabled: false,
  });
  assert.deepEqual(await application.getQuickRequests('Alpha'), [{ id: 'one', name: 'One', request: 'Ask' }]);
  assert.deepEqual(await application.setQuickRequests('Alpha', []), []);
});

test('project application rejects incomplete store ports at composition time', () => {
  assert.throws(() => createProjectApplication({}), /project store/i);
});

test('project application previews imports without persisting and delegates typed expansion', async () => {
  const writes = [];
  const duplicateId = `owui-${createHash('sha256').update('existing').digest('hex').slice(0, 16)}`;
  const store = {
    async listProjectNames() { return ['Alpha']; },
    async createProject(name) { return { name, path: '/private' }; },
    async renameProject(oldName, newName) { return { previousName: oldName, name: newName, path: '/private' }; },
    async deleteProject(name) { return { name }; },
    async getProjectSettings() { return { core_workflow_enabled: true }; },
    async updateProjectSettings(name, patch) { return { name, ...patch }; },
    async getProjectQuickRequests() { return [{ id: duplicateId, name: 'Existing', request: 'Keep' }]; },
    async setProjectQuickRequests(name, templates) { writes.push([name, templates]); return templates; },
  };
  const app = createProjectApplication(store, { hashText: hashUtf8Sha256 });
  const preview = await app.previewOpenWebUiQuickRequestImport('Alpha', JSON.stringify({
    command: 'existing', name: 'Replaced', content: 'Replace', meta: { ignored: true },
  }));
  assert.deepEqual(preview, { templates: [{ id: duplicateId, name: 'Existing', request: 'Keep' }], imported_count: 1, added_count: 0, duplicate_count: 1 });
  assert.deepEqual(writes, []);
  const fields = app.getQuickRequestVariables('{{topic | text: required}}');
  assert.equal(app.expandQuickRequest('{{project}}: {{topic | text: required}}',
    { project: 'Alpha', session: 'S1', request: '', date: '2026-12-06', time: '10:00' }, { topic: 'Inspect' }), 'Alpha: Inspect');
  assert.equal(fields[0].name, 'topic');
});
