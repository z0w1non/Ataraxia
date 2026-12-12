import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createElectronNativeThemeAdapter } from '../../src/platform/electron-native-theme-adapter.js';

test('Electron NativeTheme adapter applies validated selections and releases update subscriptions', () => {
  const nativeTheme = new EventEmitter();
  nativeTheme.shouldUseDarkColors = false;
  nativeTheme.themeSource = 'system';
  const adapter = createElectronNativeThemeAdapter(nativeTheme);
  const updates = [];
  const unsubscribe = adapter.subscribeUpdated(() => updates.push(adapter.isSystemDark()));

  nativeTheme.shouldUseDarkColors = true;
  nativeTheme.emit('updated');
  adapter.applySelection('light');
  assert.equal(nativeTheme.themeSource, 'light');
  assert.deepEqual(updates, [true]);
  assert.equal(adapter.isSystemDark(), true);
  assert.throws(() => adapter.applySelection('auto'), /selection/u);

  unsubscribe();
  nativeTheme.shouldUseDarkColors = false;
  nativeTheme.emit('updated');
  assert.deepEqual(updates, [true]);
});

test('Electron NativeTheme adapter rejects incomplete Electron ports', () => {
  assert.throws(() => createElectronNativeThemeAdapter({}), /NativeTheme/u);
  assert.throws(() => createElectronNativeThemeAdapter({
    on() {}, removeListener() {}, shouldUseDarkColors: false, themeSource: 'system',
  }, { isSystemDark: true }), /NativeTheme/u);
});

test('Electron NativeTheme adapter resolves system appearance from its injected platform reader', () => {
  const nativeTheme = new EventEmitter();
  nativeTheme.shouldUseDarkColors = false;
  nativeTheme.themeSource = 'system';
  let simulatedSystemDark = false;
  const adapter = createElectronNativeThemeAdapter(nativeTheme, { isSystemDark: () => simulatedSystemDark });
  assert.equal(adapter.isSystemDark(), false);
  simulatedSystemDark = true;
  assert.equal(adapter.isSystemDark(), true);
});
