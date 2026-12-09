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
