import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuiThemeApplication } from '../../src/application/gui-theme-application.js';

const light = { app_background: '#F5F5F5', surface: '#FFFFFF', panel: '#E8E8E8', drawer: '#EEEEEE',
  primary_text: '#171717', secondary_text: '#505050', border: '#808080', accent: '#303030', accent_text: '#FFFFFF',
  icon: '#505050', icon_hover: '#DBDBDB', accent_icon_hover: '#292929', accent_pressed: '#000000' };
const dark = { app_background: '#171717', surface: '#242424', panel: '#303030', drawer: '#1D1D1D',
  primary_text: '#F5F5F5', secondary_text: '#C2C2C2', border: '#808080', accent: '#D0D0D0', accent_text: '#171717',
  icon: '#D0D0D0', icon_hover: '#323232', accent_icon_hover: '#C4C4C4', accent_pressed: '#AAAAAA' };
const catalog = { schema_version: 1, themes: { light, dark } };

test('表示密度は対応値だけを保存し、失敗時は確定値を維持する', async () => {
  let fail = false;
  const app = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
    saveDisplaySettings: async () => { if (fail) throw new Error('save failed'); } });
  assert.equal(app.getDisplaySettings().density, 'standard');
  for (const density of ['compact', 'standard', 'comfortable']) {
    assert.equal((await app.setDisplaySettings({ density })).density, density);
  }
  await assert.rejects(app.setDisplaySettings({ density: 'tiny' }), /invalid/i);
  fail = true;
  await assert.rejects(app.setDisplaySettings({ density: 'compact' }), /save failed/u);
  assert.equal(app.getDisplaySettings().density, 'comfortable');
});

test('背景面の変更は検証して保存し、失敗時は確定値を保持する', async () => {
  let fail = false;
  const writes = [];
  const app = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
    saveDisplaySettings: async (settings) => { if (fail) throw new Error('disk full'); writes.push(settings); } });
  const surface = { opacityPercent: 45, blurPixels: 12, blurDisabled: false };
  await app.setDisplaySettings({ panelSurface: surface });
  assert.deepEqual(app.getDisplaySettings().panelSurface, surface);
  await assert.rejects(app.setDisplaySettings({ panelSurface: { opacityPercent: 101 } }), /invalid/i);
  fail = true;
  await assert.rejects(app.setDisplaySettings({ panelSurface: { ...surface, blurPixels: 5 } }), /disk full/u);
  assert.deepEqual(app.getDisplaySettings().panelSurface, surface);
  assert.equal(writes.length, 1);
  const persisted = writes[0].panelSurface;
  const restarted = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
    displaySettings: { panelSurface: persisted }, saveDisplaySettings: async () => {} });
  assert.deepEqual(restarted.getDisplaySettings().panelSurface, surface);
  restarted.getDisplaySettings().panelSurface.opacityPercent = 99;
  assert.equal(restarted.getDisplaySettings().panelSurface.opacityPercent, 45);
});

test('テーマ保存失敗は診断へ渡し、確定済みテーマとOS設定を変更しない', async () => {
  const failures = [];
  const native = [];
  const failure = new Error('disk full');
  const app = createGuiThemeApplication({ catalog, selection: 'dark', isSystemDark: () => false,
    saveSelection: async () => { throw failure; }, saveDisplaySettings: async () => {},
    applyNativeThemeSelection: (value) => native.push(value), onSelectionSaveFailed: (error) => failures.push(error) });
  await assert.rejects(app.setTheme('light'), /disk full/u);
  assert.equal(app.getTheme().selection, 'dark');
  assert.deepEqual(native, ['dark']);
  assert.deepEqual(failures, [failure]);
});

test('GUI theme application persists only supported selection and resolves system through injected OS port', async () => {
  let saved;
  const nativeSelections = [];
  const app = createGuiThemeApplication({ catalog, selection: 'system', isSystemDark: () => true,
    saveSelection: async (selection) => { saved = selection; }, saveDisplaySettings: async () => {},
    applyNativeThemeSelection: (selection) => nativeSelections.push(selection) });
  assert.equal(app.getTheme().resolved, 'dark');
  assert.equal(app.getTheme().palette.app_background, '#171717');
  assert.equal((await app.setTheme('light')).resolved, 'light');
  assert.equal(saved, 'light');
  await app.setTheme('system');
  assert.deepEqual(nativeSelections, ['system', 'light', 'system']);
  await assert.rejects(app.setTheme('ultraviolet'), /selection/i);
  assert.equal(app.getTheme().selection, 'system');
});

test('failed theme persistence leaves current selection unchanged', async () => {
  const app = createGuiThemeApplication({ catalog, selection: 'dark', isSystemDark: () => false,
    saveSelection: async () => { throw new Error('disk full'); }, saveDisplaySettings: async () => {} });
  await assert.rejects(app.setTheme('light'), /disk full/);
  assert.equal(app.getTheme().selection, 'dark');
});

test('display preferences validate ranges and update only after persistence succeeds', async () => {
  let persisted;
  const app = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
    saveDisplaySettings: async (settings) => { persisted = settings; } });
  const settings = await app.setDisplaySettings({ fontScalePercent: 120, conversationWidthPercent: 75, reduceMotion: true, autoScroll: false });
  assert.deepEqual(settings, persisted);
  assert.equal(app.getDisplaySettings().fontScalePercent, 120);
  await assert.rejects(app.setDisplaySettings({ ...settings, fontScalePercent: 121 }), /invalid/i);
  assert.equal(app.getDisplaySettings().fontScalePercent, 120);
});

test('conversation width rejects values outside both bounds without changing width or font preferences', async () => {
  const writes = [];
  const app = createGuiThemeApplication({ catalog, selection: 'light', isSystemDark: () => false,
    displaySettings: { fontScalePercent: 130, conversationWidthPercent: 50, reduceMotion: true, autoScroll: false },
    saveSelection: async () => {}, saveDisplaySettings: async (settings) => writes.push(structuredClone(settings)) });
  const atMinimum = await app.setDisplaySettings({ fontScalePercent: 130, conversationWidthPercent: 25,
    reduceMotion: true, autoScroll: false });
  assert.equal(atMinimum.conversationWidthPercent, 25);
  assert.equal(atMinimum.fontScalePercent, 130);
  const atMaximum = await app.setDisplaySettings({ ...atMinimum, conversationWidthPercent: 100 });
  assert.equal(atMaximum.conversationWidthPercent, 100);
  assert.equal(atMaximum.fontScalePercent, 130);
  for (const width of [20, 105]) {
    await assert.rejects(app.setDisplaySettings({ ...atMaximum, conversationWidthPercent: width }), /invalid/i);
    assert.deepEqual(app.getDisplaySettings(), atMaximum);
  }
  assert.equal(writes.length, 2, '拒否された境界外値は永続化しない');
});

test('reduced-motion and auto-scroll updates preserve unrelated display preferences', async () => {
  const writes = [];
  const app = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
    displaySettings: { fontScalePercent: 130, conversationWidthPercent: 65, reduceMotion: false, autoScroll: true },
    saveDisplaySettings: async (settings) => writes.push(structuredClone(settings)) });
  const reduced = await app.setDisplaySettings({ reduceMotion: true });
  assert.deepEqual(reduced, { density: 'standard', fontFamily: 'accessible', fontScalePercent: 130, conversationWidthPercent: 65, roleplayIconSize: 32, reduceMotion: true, autoScroll: true,
    panelSurface: { opacityPercent: 80, blurPixels: 0, blurDisabled: false } });
  const noScroll = await app.setDisplaySettings({ autoScroll: false });
  assert.deepEqual(noScroll, { density: 'standard', fontFamily: 'accessible', fontScalePercent: 130, conversationWidthPercent: 65, roleplayIconSize: 32, reduceMotion: true, autoScroll: false,
    panelSurface: { opacityPercent: 80, blurPixels: 0, blurDisabled: false } });
  for (const candidate of [{ reduceMotion: 'true' }, { autoScroll: null }, { fontFamily: 'unknown' }]) {
    await assert.rejects(app.setDisplaySettings(candidate), /invalid/i);
    assert.deepEqual(app.getDisplaySettings(), noScroll);
  }
  assert.equal(writes.length, 2, '無効なbooleanは保存しない');
});

test('ペルソナとキャラクターの共通アイコンサイズを保存し範囲外を拒否する', async () => {
  let saved;
  const app = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
    saveDisplaySettings: async (settings) => { saved = settings; } });
  await app.setDisplaySettings({ roleplayIconSize: 64 });
  assert.equal(saved.roleplayIconSize, 64);
  for (const size of [0, 31, 136, null]) await assert.rejects(app.setDisplaySettings({ roleplayIconSize: size }), /invalid/i);
  assert.equal(app.getDisplaySettings().roleplayIconSize, 64);
});

test('同時の表示設定更新は直前の保存結果を基準に部分変更を適用する', async () => {
  for (const failFirst of [false, true]) {
    const writes = [];
    let release;
    const started = new Promise((resolve) => { release = resolve; });
    let finish;
    const gate = new Promise((resolve) => { finish = resolve; });
    const app = createGuiThemeApplication({ catalog, isSystemDark: () => false, saveSelection: async () => {},
      saveDisplaySettings: async (settings) => {
        writes.push(settings);
        if (writes.length === 1) {
          release();
          await gate;
          if (failFirst) throw new Error('save failed');
        }
      } });
    const first = app.setDisplaySettings({ reduceMotion: true });
    const firstResult = first.then(() => true, () => false);
    await started;
    const change = { autoScroll: false, panelSurface: { blurPixels: 4 } };
    const second = app.setDisplaySettings(change);
    change.autoScroll = true;
    finish();
    assert.equal(await firstResult, !failFirst);
    const saved = await second;
    assert.equal(saved.reduceMotion, !failFirst);
    assert.equal(saved.autoScroll, false);
    assert.equal(saved.panelSurface.blurPixels, 4);
    assert.deepEqual(app.getDisplaySettings(), saved);
    assert.deepEqual(writes[1], saved);
  }
});
test('確認済み設定の同期は再保存せずテーマと表示値を更新する', () => {
  let saves = 0;
  const selections = [];
  const app = createGuiThemeApplication({ catalog, selection: 'system',
    isSystemDark: () => false, saveSelection: async () => { saves++; },
    saveDisplaySettings: async () => { saves++; }, applyNativeThemeSelection: value => selections.push(value) });
  app.synchronizeConfiguration({ theme: 'dark', font_scale: 110, conversation_width: 90,
    roleplay_icon_size: 40, reduce_motion: true, auto_scroll: false, panel_opacity: 70,
    panel_blur: 4, panel_blur_disabled: true });
  assert.equal(app.getTheme().selection, 'dark');
  assert.equal(app.getDisplaySettings().fontScalePercent, 110);
  assert.equal(app.getDisplaySettings().panelSurface.opacityPercent, 70);
  assert.deepEqual(selections, ['system', 'dark']);
  assert.equal(saves, 0);
});
