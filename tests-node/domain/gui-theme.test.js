import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveGuiTheme, validateGuiThemeCatalog } from '../../src/domain/gui-theme.js';

const colorKeys = ['app_background', 'surface', 'panel', 'drawer', 'primary_text', 'secondary_text', 'border',
  'accent', 'accent_text', 'icon', 'icon_hover', 'accent_icon_hover', 'accent_pressed'];
const light = { app_background: '#F5F5F5', surface: '#FFFFFF', panel: '#E8E8E8', drawer: '#EEEEEE',
  primary_text: '#171717', secondary_text: '#505050', border: '#808080', accent: '#303030', accent_text: '#FFFFFF',
  icon: '#505050', icon_hover: '#DBDBDB', accent_icon_hover: '#292929', accent_pressed: '#000000' };
const dark = { app_background: '#171717', surface: '#242424', panel: '#303030', drawer: '#1D1D1D',
  primary_text: '#F5F5F5', secondary_text: '#C2C2C2', border: '#808080', accent: '#D0D0D0', accent_text: '#171717',
  icon: '#D0D0D0', icon_hover: '#323232', accent_icon_hover: '#C4C4C4', accent_pressed: '#AAAAAA' };
const catalog = { schema_version: 1, themes: { light, dark } };

test('GUI theme catalog requires exact versioned light and dark palettes', () => {
  assert.deepEqual(validateGuiThemeCatalog(catalog), catalog);
  assert.throws(() => validateGuiThemeCatalog({ ...catalog, schema_version: 2 }), /schema/i);
  assert.throws(() => validateGuiThemeCatalog({ schema_version: 1, themes: { light } }), /dark/i);
  const invalid = structuredClone(catalog);
  invalid.themes.dark.extra = '#fff';
  assert.throws(() => validateGuiThemeCatalog(invalid), /keys/i);
  const malformed = structuredClone(catalog);
  malformed.themes.light.accent = 'red';
  assert.throws(() => validateGuiThemeCatalog(malformed), /color/i);
  const lowContrast = structuredClone(catalog);
  lowContrast.themes.light.primary_text = lowContrast.themes.light.app_background;
  assert.throws(() => validateGuiThemeCatalog(lowContrast), /contrast/i);
  const lowBoundaryContrast = structuredClone(catalog);
  lowBoundaryContrast.themes.light.border = lowBoundaryContrast.themes.light.drawer;
  assert.throws(() => validateGuiThemeCatalog(lowBoundaryContrast), /boundary contrast/i);
  const lowDarkBoundaryContrast = structuredClone(catalog);
  lowDarkBoundaryContrast.themes.dark.border = lowDarkBoundaryContrast.themes.dark.panel;
  assert.throws(() => validateGuiThemeCatalog(lowDarkBoundaryContrast), /boundary contrast/i);
});

test('focus-visibleの輪郭色はライト・ダーク両テーマの全隣接面に3対1以上で区別される', () => {
  const unreadableLightFocus = structuredClone(catalog);
  Object.assign(unreadableLightFocus.themes.light, {
    accent: '#EEEEEE', accent_text: '#000000', accent_icon_hover: '#777777', accent_pressed: '#888888',
  });
  assert.throws(() => validateGuiThemeCatalog(unreadableLightFocus), /focus indicator contrast/u);
  const unreadableDarkFocus = structuredClone(catalog);
  Object.assign(unreadableDarkFocus.themes.dark, {
    accent: '#303030', accent_text: '#FFFFFF', accent_icon_hover: '#505050', accent_pressed: '#404040',
  });
  assert.throws(() => validateGuiThemeCatalog(unreadableDarkFocus), /focus indicator contrast/u);
});

test('checked-in GUI theme catalog satisfies the production palette contract', async () => {
  const contents = await readConfigurationSection('gui_themes');
  const actualCatalog = JSON.parse(contents.replace(/^\uFEFF/, ''));
  assert.deepEqual(validateGuiThemeCatalog(actualCatalog), actualCatalog);
});

test('GUI pressed accent stays distinct and readable against its foreground', () => {
  const unreadable = structuredClone(catalog);
  unreadable.themes.light.accent_pressed = '#FFFFFF';
  assert.throws(() => validateGuiThemeCatalog(unreadable), /accent button states/u);
  const indistinct = structuredClone(catalog);
  indistinct.themes.dark.accent_pressed = indistinct.themes.dark.accent_icon_hover;
  assert.throws(() => validateGuiThemeCatalog(indistinct), /accent button states/u);
  const unreadableHover = structuredClone(catalog);
  unreadableHover.themes.dark.accent_icon_hover = '#171717';
  assert.throws(() => validateGuiThemeCatalog(unreadableHover), /accent button states/u);
  const unreadableNeutralHover = structuredClone(catalog);
  unreadableNeutralHover.themes.light.icon_hover = '#171717';
  assert.throws(() => validateGuiThemeCatalog(unreadableNeutralHover), /button text contrast/u);
});

test('disabled control text remains readable against the shared disabled surface', () => {
  const unreadable = structuredClone(catalog);
  unreadable.themes.light.secondary_text = '#747474';
  assert.throws(() => validateGuiThemeCatalog(unreadable), /disabled control text contrast/u);
  const unreadableDark = structuredClone(catalog);
  unreadableDark.themes.dark.secondary_text = '#909090';
  assert.throws(() => validateGuiThemeCatalog(unreadableDark), /disabled control text contrast/u);
});

test('GUI theme resolves explicit and system selection without mutating catalog', () => {
  const before = structuredClone(catalog);
  assert.deepEqual(resolveGuiTheme(catalog, 'light', false), { selection: 'light', resolved: 'light', palette: light });
  assert.equal(resolveGuiTheme(catalog, 'system', true).resolved, 'dark');
  assert.equal(resolveGuiTheme(catalog, 'system', false).resolved, 'light');
  assert.deepEqual(catalog, before);
  assert.throws(() => resolveGuiTheme(catalog, 'blue', false), /selection/i);
});
