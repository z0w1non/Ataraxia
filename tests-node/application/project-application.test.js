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
    async getProjectSettings(name) { return { name }; },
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
  assert.deepEqual(await application.getProjectSettings('Alpha'), { name: 'Alpha' });
  assert.deepEqual(await application.getQuickRequests('Alpha'), [{ id: 'one', name: 'One', request: 'Ask' }]);
  assert.deepEqual(await application.setQuickRequests('Alpha', []), []);
});

test('project application rejects incomplete store ports at composition time', () => {
  assert.throws(() => createProjectApplication({}), /project store/i);
});

test('プロジェクト改名は既定設定を更新し、失敗時は元の名前へ戻す', async () => {
  const calls = [];
  const store = {
    listProjectNames() {}, createProject() {}, deleteProject() {}, getProjectSettings() {},
    getProjectQuickRequests() {}, setProjectQuickRequests() {},
    async renameProject(from, to) {
      calls.push(['rename', from, to]);
      return { previousName: from, name: to };
    },
  };
  const app = createProjectApplication(store, { hashText: hashUtf8Sha256,
    renameProjectReference: async (from, to) => { calls.push(['reference', from, to]); throw new Error('save failed'); } });
  await assert.rejects(app.renameProject('Alpha', 'Beta'), (error) =>
    error.code === 'PROJECT_REFERENCE_UPDATE_FAILED' && error.cause?.message === 'save failed');
  assert.deepEqual(calls, [['rename', 'Alpha', 'Beta'], ['reference', 'Alpha', 'Beta'], ['rename', 'Beta', 'Alpha']]);
});

test('プロジェクト改名の補償失敗は元の失敗とともに報告する', async () => {
  const store = {
    listProjectNames() {}, createProject() {}, deleteProject() {}, getProjectSettings() {},
    getProjectQuickRequests() {}, setProjectQuickRequests() {},
    async renameProject(from, to) {
      if (from === 'Beta') throw new Error('rollback failed');
      return { previousName: from, name: to };
    },
  };
  const app = createProjectApplication(store, { hashText: hashUtf8Sha256,
    renameProjectReference: async () => { throw new Error('save failed'); } });
  await assert.rejects(app.renameProject('Alpha', 'Beta'), (error) =>
    error.code === 'PROJECT_RENAME_COMPENSATION_FAILED' && error.errors[0].message === 'save failed'
      && error.errors[1].message === 'rollback failed');
});

test('project application previews imports without persisting and delegates typed expansion', async () => {
  const writes = [];
  const duplicateId = `owui-${createHash('sha256').update('existing').digest('hex').slice(0, 16)}`;
  const store = {
    async listProjectNames() { return ['Alpha']; },
    async createProject(name) { return { name, path: '/private' }; },
    async renameProject(oldName, newName) { return { previousName: oldName, name: newName, path: '/private' }; },
    async deleteProject(name) { return { name }; },
    async getProjectSettings() { return {}; },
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
