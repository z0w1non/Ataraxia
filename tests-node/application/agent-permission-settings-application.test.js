import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAgentPermissionStore, createDefaultAgentPermissionSettings } from '../../src/application/agent-permission-store.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';
import { createAgentPermissionSettingsApplication, agentPermissionPresets } from '../../src/application/agent-permission-settings-application.js';
import { createAgentPermissionAuditStore } from '../../src/application/agent-permission-audit-store.js';

const hashText = text => createHash('sha256').update(text).digest('hex');
function fixture({ beforePermissionAudit = async () => {} } = {}) {
  let settings, audit, id = 0, time = 1000;
  const auditStore = createAgentPermissionAuditStore({ hashText,
    read: async () => { if (!audit) throw Object.assign(new Error(), { code: 'ENOENT' }); return structuredClone(audit); },
    write: async value => { audit = structuredClone(value); } });
  let permissions;
  const store = createAgentPermissionStore({
    read: async () => { if (!settings) throw Object.assign(new Error(), { code: 'ENOENT' }); return structuredClone(settings); },
    write: async value => { settings = structuredClone(value); }, onChange: () => permissions.invalidate(),
  });
  permissions = createAgentPermissionApplication({ loadPolicies: scope => store.layers(scope), now: () => time,
    createId: () => 'id-' + ++id, hashText, audit: async event => { await beforePermissionAudit(event); return auditStore.append(event); } });
  const app = createAgentPermissionSettingsApplication({ store, permissions, hashText, auditStore });
  return { app, store, permissions, audit: () => audit, advance: n => { time += n; } };
}
const session = { level: 'session', project: 'P', session: 'S' };
const request = { project: 'P', session: 'S', requestId: 'request-1', operation: 'file.edit', target: { path: 'a.txt' } };

test('上位設定の保存中に進行した承認は失効し別セッションにも適用されない', async () => {
  let started, resume;
  const ready = new Promise(resolve => { started = resolve; });
  const wait = new Promise(resolve => { resume = resolve; });
  const f = fixture({ beforePermissionAudit: async event => {
    if (event.phase === 'granted') { started(); await wait; }
  } });
  const input = { ...request, operation: 'file.delete' };
  await assert.rejects(f.permissions.preflight(input), { code: 'AGENT_PERMISSION_CONFIRM' });
  const pending = (await f.app.approvals(session)).pending[0];
  const approving = f.app.approve(pending.id, { scope: 'session', expiresAt: 2000 });
  await ready;
  const project = { level: 'project', project: session.project };
  const view = await f.app.get(project);
  await f.app.save(project, { rules: [{ operation: 'file.delete', decision: 'deny', locked: true }] }, view.revision);
  resume();
  await assert.rejects(approving, { code: 'AGENT_PERMISSION_REVOKED' });
  assert.deepEqual((await f.app.approvals(session)).grants, []);
  assert.deepEqual((await f.app.approvals({ ...session, session: 'Other' })).grants, []);
  for (const candidate of [input, { ...input, session: 'Other' }]) {
    await assert.rejects(f.permissions.run(candidate, () => assert.fail('dispatched')), { code: 'AGENT_PERMISSION_DENIED' });
  }
});

test('階層のロックを表示し、競合した設定は保存せず、継承へ戻せる', async () => {
  const f = fixture(), global = await f.app.get({ level: 'application' });
  const layer = createDefaultAgentPermissionSettings().application;
  layer.rules.find(rule => rule.operation === 'file.edit').decision = 'confirm';
  layer.rules.find(rule => rule.operation === 'file.edit').locked = true;
  await f.app.save({ level: 'application' }, layer, global.revision);
  const view = await f.app.get(session);
  const draft = { rules: [{ operation: 'file.edit', decision: 'allow' }] };
  const preview = await f.app.preview(session, draft);
  assert.deepEqual(preview.find(row => row.operation === 'file.edit'), {
    operation: 'file.edit', decision: 'confirm', source: 'locked', locked: true,
  });
  await f.app.save(session, draft, view.revision);
  await assert.rejects(f.app.save(session, null, view.revision), { code: 'AGENT_PERMISSION_STALE' });
  const updated = await f.app.get(session);
  await f.app.save(session, null, updated.revision);
  assert.equal((await f.app.get(session)).layer, null);
  assert.equal((await f.app.get({ level: 'session', project: 'P', session: 'Other' })).layer, null);
});

test('承認は表示した対象と依頼に限定され、取消と期限を監査する', async () => {
  const f = fixture();
  const global = await f.app.get({ level: 'application' });
  const layer = structuredClone(global.layer);
  layer.rules.find(rule => rule.operation === 'file.edit').decision = 'confirm';
  await f.app.save({ level: 'application' }, layer, global.revision);
  let executions = 0;
  await assert.rejects(f.permissions.run(request, () => executions++), { code: 'AGENT_PERMISSION_CONFIRM' });
  const pending = (await f.app.approvals(session)).pending[0];
  assert.equal(pending.operation, 'file.edit');
  assert.equal((await f.app.approvals({ ...session, session: 'Other' })).pending.length, 0);
  const id = await f.app.approve(pending.id, { scope: 'once', expiresAt: 2000 });
  await assert.rejects(f.permissions.run({ ...request, requestId: 'other' }, () => executions++, { grant: id }),
    { code: 'AGENT_PERMISSION_CONFIRM' });
  await f.permissions.run(request, () => executions++, { grant: id });
  assert.equal(executions, 1);
  assert.equal(JSON.stringify(f.audit()).includes('a.txt'), false);
  assert.ok((await f.app.approvals(session)).history.some(entry => entry.phase === 'completed'));
  await assert.rejects(f.permissions.run(request, () => executions++, { grant: id }), { code: 'AGENT_PERMISSION_CONFIRM' });
  const again = (await f.app.approvals(session)).pending.find(item => item.id !== pending.id);
  assert.ok(again);
  f.advance(300_001);
  await assert.rejects(f.app.approve(again.id, { scope: 'once', expiresAt: 400_000 }));
});

test('独自プリセットの保存と古い承認の失効を検証する', async () => {
  const f = fixture(), view = await f.app.get({ level: 'application' });
  assert.deepEqual(Object.keys(agentPermissionPresets()), ['conversation', 'read-only', 'cautious', 'standard', 'autonomous', 'full']);
  await f.app.savePreset('My preset', agentPermissionPresets()['read-only'], view.revision);
  const after = await f.app.get({ level: 'application' });
  assert.ok(after.customPresets.includes('My preset'));
  await assert.rejects(f.app.savePreset('full', after.layer, after.revision));
  await assert.rejects(f.permissions.run({ ...request, operation: 'file.delete' }, () => {}));
  const pending = (await f.app.approvals(session)).pending[0];
  await f.app.save(session, { rules: [] }, after.revision);
  await assert.rejects(f.app.approve(pending.id, { scope: 'once', expiresAt: 2000 }));
});

test('複数の確認が揃う前に単発承認を消費しない', async () => {
  const f = fixture(), view = await f.app.get({ level: 'application' });
  const layer = structuredClone(view.layer);
  for (const rule of layer.rules) if (['file.edit', 'file.delete'].includes(rule.operation)) rule.decision = 'confirm';
  await f.app.save({ level: 'application' }, layer, view.revision);
  const second = { ...request, operation: 'file.delete', target: { path: 'b.txt' } };
  await assert.rejects(f.permissions.preflight(request), { code: 'AGENT_PERMISSION_CONFIRM' });
  const firstPending = (await f.app.approvals(session)).pending[0];
  await f.app.approve(firstPending.id, { scope: 'once', expiresAt: 2000 });
  await f.permissions.preflight(request);
  await assert.rejects(f.permissions.preflight(second), { code: 'AGENT_PERMISSION_CONFIRM' });
  const secondPending = (await f.app.approvals(session)).pending.find(item => item.operation === 'file.delete');
  await f.app.approve(secondPending.id, { scope: 'once', expiresAt: 2000 });
  await f.permissions.preflight(request);
  await f.permissions.preflight(second);
  let writes = 0;
  await f.permissions.run(request, () => f.permissions.run(second, () => ++writes));
  assert.equal(writes, 1);
});

test('対象別例外を含む下書きの実効権限を保存せずに確認できる', async () => {
  const f = fixture(), view = await f.app.get({ level: 'application' });
  const layer = structuredClone(view.layer);
  layer.rules.push({ operation: 'file.edit', decision: 'deny', pathPrefix: 'private' });
  assert.equal((await f.app.previewTarget({ level: 'application' }, layer, 'file.edit', { path: 'private/a.txt' })).decision, 'deny');
  assert.equal((await f.app.previewTarget({ level: 'application' }, layer, 'file.edit', { path: 'public/a.txt' })).decision, 'allow');
  assert.deepEqual((await f.app.get({ level: 'application' })).layer, view.layer);
});

test('上位設定の変更は他セッションへの承認流用と変更前の承認による再実行を防ぐ', async () => {
  const f = fixture();
  const input = { ...request, operation: 'file.delete' };
  let effects = 0;
  await assert.rejects(f.permissions.preflight(input), { code: 'AGENT_PERMISSION_CONFIRM' });
  const pending = (await f.app.approvals(session)).pending[0];
  const grant = await f.app.approve(pending.id, { scope: 'session', expiresAt: 2000 });
  await assert.rejects(f.permissions.run({ ...input, session: 'Other' }, () => ++effects, { grant }),
    { code: 'AGENT_PERMISSION_CONFIRM' });
  const project = { level: 'project', project: session.project };
  const view = await f.app.get(project);
  await f.app.save(project, { rules: [{ operation: 'file.delete', decision: 'deny', locked: true }] }, view.revision);
  await assert.rejects(f.permissions.run(input, () => ++effects, { grant }), { code: 'AGENT_PERMISSION_DENIED' });
  await assert.rejects(f.app.approve(pending.id, { scope: 'session', expiresAt: 2000 }));
  assert.equal(effects, 0);
  assert.equal((await f.app.approvals(session)).grants.length, 0);
});
