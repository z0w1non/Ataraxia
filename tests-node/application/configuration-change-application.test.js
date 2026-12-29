import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfigurationSettings } from '../../src/application/configuration-settings.js';
import { createConfigurationSettingReferenceApplication } from '../../src/application/configuration-setting-reference.js';
import { createConfigurationChangeApplication } from '../../src/application/configuration-change-application.js';

function fixture() {
  const initial = { gui: { font_scale: 100, theme: 'system' }, streaming_enabled: true };
  const saves = [];
  let journal = null, sequence = 0, failSave = false, failJournalAt = 0, journalWrites = 0;
  const settings = createConfigurationSettings({ initial, defaults: initial, save: async value => {
    if (failSave) throw new Error('disk failure');
    saves.push(structuredClone(value));
  } });
  const entry = (path, constraints, referenceable = true) => ({ path, label: path, purpose: path,
    keywords: [], constraints, dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true, referenceable });
  const catalog = [entry('gui.font_scale', { minimum: 80, maximum: 140, step: 10 }),
    entry('gui.theme', { allowed: ['system', 'light', 'dark'] }), entry('streaming_enabled', { type: 'boolean' }),
    entry('koboldcpp.server.api_key', {}, false)];
  const references = createConfigurationSettingReferenceApplication({ getCatalog: () => catalog,
    getCurrent: () => settings.get(), getDefaults: () => initial });
  const app = createConfigurationChangeApplication({ settings, references, createId: () => String(++sequence),
    now: () => '2026-12-25T00:00:00.000Z', loadHistory: async () => structuredClone(journal),
    saveHistory: async value => {
      if (++journalWrites === failJournalAt) throw new Error('journal failure');
      journal = structuredClone(value);
    } });
  return { app, settings, saves, references, journal: () => journal, failSave: () => { failSave = true; },
    failJournalAt: n => { failJournalAt = n; } };
}
const change = (path, current, value) => ({ path, current, value, reason: 'Requested by user' });
const font = () => change('gui.font_scale', 100, 110);

test('変更と復元の履歴に変更元を保持し、旧履歴には推測で付与しない', async () => {
  const f = fixture();
  const source = { project: 'p', session: 's', answerId: 'a' };
  const entry = await f.app.apply([font()], source);
  assert.deepEqual(entry.source, source);
  const restored = await f.app.restore(entry.id, source);
  assert.deepEqual(restored.source, source);
  const legacy = await f.app.apply([font()]);
  assert.equal(Object.hasOwn(legacy, 'source'), false);
});

test('専用画面の設定は参照カタログが編集可能でも会話から変更しない', async () => {
  const f = fixture();
  for (const path of ['integrations.web_search.enabled', 'agent_harness.enabled', 'koboldcpp.startup_parameters',
    'koboldcpp.server.api_key', 'role_contracts.reporter']) {
    await assert.rejects(f.app.apply([change(path, false, true)]), { code: 'CONFIGURATION_CHANGE_INVALID' });
  }
  assert.equal(f.saves.length, 0);
});

test('明示確定した変更だけを一括保存し履歴から復元する', async () => {
  const f = fixture();
  assert.equal(f.settings.get().gui.font_scale, 100);
  assert.deepEqual(await f.app.list(), []);
  const saved = await f.app.apply([font(), change('gui.theme', 'system', 'dark')]);
  assert.equal(f.saves.length, 1);
  assert.deepEqual(f.settings.get().gui, { font_scale: 110, theme: 'dark' });
  assert.equal((await f.app.list())[0].id, saved.id);
  const restored = await f.app.restore(saved.id);
  assert.equal(restored.restoredFrom, saved.id);
  assert.deepEqual(f.settings.get().gui, { font_scale: 100, theme: 'system' });
  assert.equal((await f.app.list()).length, 2);
});

test('競合や許可外の値は全件を保存せず、後続変更を復元で上書きしない', async () => {
  const f = fixture();
  await assert.rejects(f.app.apply([font(), change('gui.theme', 'light', 'dark')]), { code: 'CONFIGURATION_CHANGE_STALE' });
  for (const item of [change('gui.font_scale', 100, 145), change('gui.font_scale', 100, 115),
    change('gui.theme', 'system', 'arbitrary'), change('koboldcpp.server.api_key', 'x', 'y')]) {
    await assert.rejects(f.app.apply([item]), { code: 'CONFIGURATION_CHANGE_INVALID' });
  }
  assert.equal(f.saves.length, 0);
  const saved = await f.app.apply([font()]);
  await f.settings.set('gui.font_scale', 120);
  await assert.rejects(f.app.restore(saved.id), { code: 'CONFIGURATION_CHANGE_STALE' });
  assert.equal(f.settings.get().gui.font_scale, 120);
});

test('保存失敗は保留を解消し、確定後の履歴保存失敗は次回照合で回復する', async () => {
  const failed = fixture();
  failed.failSave();
  await assert.rejects(failed.app.apply([font()]), /disk failure/u);
  assert.equal(failed.journal().pending, null);
  assert.deepEqual(await failed.app.list(), []);
  const recovered = fixture();
  recovered.failJournalAt(2);
  await assert.rejects(recovered.app.apply([font()]), /journal failure/u);
  assert.equal(recovered.settings.get().gui.font_scale, 110);
  assert.equal((await recovered.app.list()).length, 1);
  assert.equal(recovered.journal().pending, null);
});

test('同じ基準値の同時確定は先行分だけ保存し、復元時も後続値を保持する', async () => {
  const f = fixture();
  const [first, second] = await Promise.allSettled([
    f.app.apply([font()]),
    f.app.apply([change('gui.font_scale', 100, 120)]),
  ]);
  assert.equal(first.status, 'fulfilled');
  assert.equal(second.status, 'rejected');
  assert.equal(second.reason.code, 'CONFIGURATION_CHANGE_STALE');
  assert.equal(f.saves.length, 1);
  await f.settings.set('gui.font_scale', 130);
  await assert.rejects(f.app.restore(first.value.id), { code: 'CONFIGURATION_CHANGE_STALE' });
  assert.equal(f.settings.get().gui.font_scale, 130);
  assert.equal((await f.app.list()).length, 1);
});
